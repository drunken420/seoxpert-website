// The team command's way to the internet (2026-12-25). Same shape as fetch(): (address, { headers, signal }) -> Response. It never follows a redirect.
// This command runs inside a home or office network, so a public-looking name must never lead back into it:
//   1. the address filter (src/lib/site-address.js) reads the address again,
//   2. a name is looked up ONCE for the whole check, and ONE private, shared or reserved address in the answer refuses the whole name,
//   3. only IPv4 answers are used. In a network with IPv6 every printer and router can have a public-looking address, and no rule can tell those apart;
//      an address of this computer itself is refused as well,
//   4. the connection gets that checked answer and does no lookup of its own, so a second, different answer can't be used,
//   5. the address the socket really reached is checked once more.
// `lookup`, `send` and `own` are handed in by the tests. `avoid`: more addresses to refuse, such as the public address of the server or office this runs in.
// No option switches a check off. One makeFetch() is for one check: it keeps the answers of that check.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import os from 'node:os';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { checkAddress, blockedIp } from '../src/lib/site-address.js';

const fail = (code, message) => Object.assign(new Error(message || code), { code });
// The certificate can't be followed up to a company we know. Mostly the website left out a middle part, and browsers fill that in by themselves. So the page is
// read, and the report says that this part was not checked. A certificate that doesn't even say where its middle part is, is refused.
const CHAIN = ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'];
// A page whose last bytes are missing is still a page, as in a browser: hence the flush settings.
const gunzip = () => zlib.createGunzip({ finishFlush: zlib.constants.Z_SYNC_FLUSH });
const UNPACK = new Map([['gzip', gunzip], ['x-gzip', gunzip], ['br', () => zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH })]]);

const ROOM = 2.5 * 1024 * 1024; // packed bytes for one answer: more than any real page of 1 MB takes, so a pack that never fills up is hung up on
const HINTS = 5; // "wait, there is more to come" answers (1xx) in front of the real one

/** Wait for `work`, or stop when the caller's time is up (a name lookup can't be stopped by itself). */
const orStop = (work, signal) => new Promise((done, stop) => {
  const late = () => stop(signal.reason);
  work.then(done, stop).finally(() => signal?.removeEventListener('abort', late));
  if (signal?.aborted) late(); else signal?.addEventListener('abort', late, { once: true });
});

const ownAddresses = () => Object.values(os.networkInterfaces()).flat().map((a) => a?.address);

export function makeFetch({ lookup = dns.lookup, send = { 'http:': http.request, 'https:': https.request }, own = ownAddresses, avoid = [] } = {}) {
  const known = new Map(); // name -> the checked addresses, for the whole check: a name can't move halfway

  async function addressesOf(name, signal) {
    if (known.has(name)) return known.get(name);
    const found = await orStop(Promise.resolve(lookup(name, { all: true, verbatim: true })), signal);
    if (!Array.isArray(found) || !found.length) throw fail('ENOTFOUND');
    const mine = new Set([...own(), ...avoid]);
    if (found.some((a) => blockedIp(a?.address) || mine.has(a.address))) throw fail('ADDRESS_REFUSED');
    const checked = found.filter((a) => !a.address.includes(':')).map((a) => ({ address: a.address, family: 4 }));
    if (!checked.length) throw fail('ONLY_IPV6');
    known.set(name, checked);
    return checked;
  }

  return async function siteFetch(address, { headers = {}, signal } = {}) {
    const seen = checkAddress(address);
    if (!seen.ok) throw fail('ADDRESS_REFUSED');
    const u = new URL(seen.url);
    const checked = await addressesOf(u.hostname, signal);
    const pinned = (name, options, done) => (options?.all ? done(null, checked) : done(null, checked[0].address, checked[0].family));

    const ask = (relaxed) => new Promise((done, stop) => {
      const req = send[u.protocol](u, {
        method: 'GET', headers: { ...headers, 'accept-encoding': 'gzip, br' }, agent: false, lookup: pinned, signal, maxHeaderSize: 65536,
        ...(u.protocol === 'https:' ? { servername: u.hostname, rejectUnauthorized: !relaxed } : {}),
      });
      req.on('socket', (s) => {
        s.on('connect', () => { if (s.remoteAddress && blockedIp(s.remoteAddress)) req.destroy(fail('ADDRESS_REFUSED')); });
        if (relaxed) s.on('secureConnect', () => { // the name and the dates must still be right
          const cert = s.getPeerCertificate(), wrong = tls.checkServerIdentity(u.hostname, cert);
          if (wrong) req.destroy(wrong);
          else if (!(Date.now() >= Date.parse(cert.valid_from) && Date.now() <= Date.parse(cert.valid_to))) req.destroy(fail('CERT_HAS_EXPIRED'));
          else if (!cert.infoAccess?.['CA Issuers - URI']?.length) req.destroy(fail('CERT_UNTRUSTED'));
        });
      });
      let hints = 0;
      req.on('information', () => { if (++hints > HINTS) req.destroy(fail('TOO_MUCH')); });
      req.on('error', stop);
      req.on('response', (res) => { res.on('error', () => {}); done(res); });
      req.end();
    });

    let res, chain = true;
    try { res = await ask(false); }
    catch (error) {
      if (!CHAIN.includes(error?.code)) throw error;
      chain = false; res = await ask(true);
    }

    // Whatever happens from here on, the line to the website is closed when the page was read, when it is too big, and when something goes wrong.
    try {
      const out = new Headers();
      for (let i = 0; i < res.rawHeaders.length; i += 2) {
        const name = res.rawHeaders[i];
        let value = res.rawHeaders[i + 1];
        if (/^location$/i.test(name)) value = value.replace(/[^\x21-\x7e]/g, (c) => '%' + (c.charCodeAt(0) & 255).toString(16).padStart(2, '0')); // raw UTF-8 bytes in a redirect
        try { out.append(name, value); } catch { /* a header no browser would accept either */ }
      }
      const status = res.statusCode;
      if (!(status >= 200 && status <= 599)) throw Object.assign(fail('ODD_STATUS'), { status });
      const empty = [204, 205, 304].includes(status);
      let body = res;
      const coding = String(res.headers['content-encoding'] || '').trim().toLowerCase();
      if (empty) { res.destroy(); body = null; }
      else if (coding && coding !== 'identity') {
        if (!UNPACK.has(coding)) throw fail('ODD_CODING'); // we asked for gzip or br
        body = UNPACK.get(coding)();
        res.on('error', (e) => body.destroy(e));
        for (const over of ['end', 'close']) body.on(over, () => res.destroy()); // bytes behind the packed page are not waited for
        body.on('error', () => res.destroy());
        let packed = 0;
        res.on('data', (d) => { packed += d.length; if (packed > ROOM) res.destroy(fail('TOO_MUCH')); });
        res.pipe(body);
        out.delete('content-encoding'); out.delete('content-length');
      }
      const response = new Response(body && Readable.toWeb(body), { status, headers: out });
      if (!chain) response.chain = 'incomplete';
      return response;
    } catch (error) { res.destroy(); throw error; }
  };
}
