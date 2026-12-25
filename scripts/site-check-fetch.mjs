// The team command's way to the internet (2026-12-25). Same shape as fetch(): (address, { headers, signal }) -> Response. It never follows a redirect.
// This command runs inside a home or office network, so a public-looking name must never lead back into it:
//   1. the address filter (src/lib/site-address.js) reads the address again,
//   2. the name is looked up ONCE, and ONE private, shared or reserved address in the answer refuses the whole name,
//   3. the connection gets that checked answer and does no lookup of its own, so a second, different answer can't be used,
//   4. the address the socket really reached is checked once more.
// `lookup` and `send` are handed in by the tests. No option switches a check off.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { checkAddress, blockedIp } from '../src/lib/site-address.js';

const fail = (code, message) => Object.assign(new Error(message || code), { code });
// The website left out a middle part of its certificate. Browsers usually fill that in by themselves, so it is read anyway and noted.
const CHAIN = ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'];
const unpack = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };

/** Wait for `work`, or stop when the caller's time is up (a name lookup can't be stopped by itself). */
const orStop = (work, signal) => new Promise((done, stop) => {
  const late = () => stop(signal.reason);
  if (signal?.aborted) return late();
  signal?.addEventListener('abort', late, { once: true });
  work.then(done, stop).finally(() => signal?.removeEventListener('abort', late));
});

export function makeFetch({ lookup = dns.lookup, send = { 'http:': http.request, 'https:': https.request } } = {}) {
  return async function siteFetch(address, { headers = {}, signal } = {}) {
    const seen = checkAddress(address);
    if (!seen.ok) throw fail('ADDRESS_REFUSED');
    const u = new URL(seen.url);
    const found = await orStop(Promise.resolve(lookup(u.hostname, { all: true, verbatim: true })), signal);
    if (!Array.isArray(found) || !found.length) throw fail('ENOTFOUND');
    if (found.some((a) => blockedIp(a?.address))) throw fail('ADDRESS_REFUSED');
    const checked = found.map((a) => ({ address: a.address, family: a.address.includes(':') ? 6 : 4 }));
    const pinned = (name, options, done) => (options?.all ? done(null, checked) : done(null, checked[0].address, checked[0].family));

    const ask = (relaxed) => new Promise((done, stop) => {
      const req = send[u.protocol](u, {
        method: 'GET', headers: { ...headers, 'accept-encoding': 'gzip, deflate, br' }, agent: false, lookup: pinned, signal, maxHeaderSize: 65536,
        ...(u.protocol === 'https:' ? { servername: u.hostname, rejectUnauthorized: !relaxed } : {}),
      });
      req.on('socket', (s) => {
        s.on('connect', () => { if (s.remoteAddress && blockedIp(s.remoteAddress)) req.destroy(fail('ADDRESS_REFUSED')); });
        if (relaxed) s.on('secureConnect', () => { // the name and the dates must still be right
          const cert = s.getPeerCertificate(), wrong = tls.checkServerIdentity(u.hostname, cert);
          if (wrong) req.destroy(wrong);
          else if (!(Date.now() >= Date.parse(cert.valid_from) && Date.now() <= Date.parse(cert.valid_to))) req.destroy(fail('CERT_HAS_EXPIRED'));
        });
      });
      req.on('error', stop);
      req.on('response', (res) => done(res));
      req.end();
    });

    let res, chain = true;
    try { res = await ask(false); }
    catch (error) {
      if (!CHAIN.includes(error?.code)) throw error;
      chain = false; res = await ask(true);
    }

    const out = new Headers();
    for (let i = 0; i < res.rawHeaders.length; i += 2) {
      const name = res.rawHeaders[i];
      let value = res.rawHeaders[i + 1];
      if (/^location$/i.test(name)) value = value.replace(/[^\x21-\x7e]/g, (c) => '%' + (c.charCodeAt(0) & 255).toString(16).padStart(2, '0')); // raw UTF-8 bytes in a redirect
      try { out.append(name, value); } catch { /* a header no browser would accept either */ }
    }
    const status = res.statusCode;
    if (!(status >= 200 && status <= 599)) { res.destroy(); throw Object.assign(fail('ODD_STATUS'), { status }); }
    let body = res;
    const coding = String(res.headers['content-encoding'] || '').trim().toLowerCase();
    if (unpack[coding]) {
      body = unpack[coding]();
      res.on('error', (e) => body.destroy(e));
      body.on('close', () => res.destroy()); // the reader stops early on a big page: hang up as well
      res.pipe(body);
      out.delete('content-encoding'); out.delete('content-length');
    }
    const empty = [204, 205, 304].includes(status);
    if (empty) res.resume();
    const response = new Response(empty ? null : Readable.toWeb(body), { status, headers: out });
    if (!chain) response.chain = 'incomplete';
    return response;
  };
}
