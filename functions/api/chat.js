// AI chat helper (Cloudflare Pages Function, runs at /api/chat). Suhen asked 2026-11-16: "make the chatbot smarter".
// The chat window (end of public/js/ui.js) sends the conversation here; we ask Claude, grounded ONLY on our own
// website facts (src/lib/chat-ai.js: packages.ts + /llms.txt + the FAQ), and send back a short answer.
// When anything is missing or goes wrong, the browser falls back to the old instant FAQ answers, so the chat never breaks.
//
// Settings live in the Cloudflare Pages project (Settings > Variables and Secrets), never in this repo:
//   ANTHROPIC_API_KEY  required, from console.anthropic.com. Without it the chat keeps the instant FAQ answers only.
//   CHAT_MODEL         optional, default claude-haiku-5-5 (Suhen 2026-11-16). claude-opus-5-5 gives sharper answers at about 40 times the cost.
//   CHAT               optional, "off" turns the AI off (FAQ answers only) without a rebuild.
//   CHAT_DAILY         optional, most AI answers a day for the whole site (default 500); after that FAQ answers only.
//   CHAT_KV            optional KV binding: makes the limits below exact across Cloudflare's servers.
//   RESEND_API_KEY     already set for the contact form: used to email us the chat when a visitor leaves their email.
// Hard money cap: set a monthly spend limit on the API key's workspace in console.anthropic.com.
import Anthropic from '@anthropic-ai/sdk';
import { systemPrompt, replySchema, cleanHistory, findEmail, unsureEmail, checkReply } from '../../src/lib/chat-ai.js';
import { teamMail } from '../../src/lib/team-mail.js';

const TO = 'contact@seoxpert.my';
const FROM = 'SEOXpert <orders@seoxpert.my>'; // Suhen 2026-12-08: never hello@ ("i dont really like the email hello"); he picked orders@
const PER_HOUR = 30; // AI answers per visitor (IP) per hour
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let brief = null, briefUntil = 0;
export async function getBrief(env, request) {
  if (brief && Date.now() < briefUntil) return brief;
  const get = async (path) => {
    const u = new URL(path, request.url);
    const r = env.ASSETS ? await env.ASSETS.fetch(new Request(u)) : await fetch(u);
    if (!r.ok) throw new Error('asset ' + path);
    return r;
  };
  const [llms, chat] = await Promise.all([get('/llms.txt').then((r) => r.text()), get('/chat.json').then((r) => r.json())]);
  // Kept for an hour, and never past midnight in Malaysia: the facts begin with today's date, and the launch prices end at a midnight.
  const now = Date.now(), day = 864e5, malaysia = 8 * 3600e3;
  brief = systemPrompt({ llms, faqs: chat.faqs }, new Date(now));
  briefUntil = Math.min(now + 3600e3, (Math.floor((now + malaysia) / day) + 1) * day - malaysia);
  return brief;
}

// Limits. With the CHAT_KV binding they hold across Cloudflare's servers; without it, per server (rougher, still useful).
const mem = new Map();
async function bump(env, key, ttl) {
  if (env.CHAT_KV) {
    const n = Number((await env.CHAT_KV.get(key)) || 0) + 1;
    await env.CHAT_KV.put(key, String(n), { expirationTtl: ttl });
    return n;
  }
  const now = Date.now(), e = mem.get(key);
  const n = e && e.until > now ? e.n + 1 : 1;
  mem.set(key, { n, until: e && e.until > now ? e.until : now + ttl * 1000 });
  if (mem.size > 5000) mem.clear();
  return n;
}

/** Same website only: seoxpert.my, our previews and local testing. */
function sameSite(request) {
  const o = request.headers.get('origin');
  if (!o) return true;
  try { return new URL(o).host === new URL(request.url).host; } catch { return false; }
}

export async function onRequestPost({ request, env }) {
  if (!sameSite(request)) return json({ ok: false, error: 'origin' }, 403);
  if (!env.ANTHROPIC_API_KEY || env.CHAT === 'off') return json({ ok: false, error: 'off' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad' }, 400); }
  const messages = cleanHistory(body && body.messages);
  if (!messages) return json({ ok: false, error: 'bad' }, 400);
  const page = String((body && body.page) || '').slice(0, 120);

  const rawIp = request.headers.get('CF-Connecting-IP') || 'local';
  const ip = rawIp.includes(':') ? rawIp.split(':').slice(0, 4).join(':') : rawIp;
  const hour = new Date().toISOString().slice(0, 13), day = hour.slice(0, 10);
  if ((await bump(env, `ip:${ip}:${hour}`, 3700)) > PER_HOUR) return json({ ok: false, error: 'limit' }, 429);
  if ((await bump(env, `day:${day}`, 90000)) > Number(env.CHAT_DAILY || 500)) return json({ ok: false, error: 'busy' }, 429);

  // A visitor who types their email gets a real person: we email the chat to our inbox (once per email, per chat).
  const last = messages[messages.length - 1].content;
  const email = findEmail(last);
  let lead = false;
  const sent = Array.isArray(body.sent) ? body.sent.slice(-20).map(String) : []; // never trust the shape the browser sends
  let known = !!email && sent.includes(email.toLowerCase());
  if (email && env.RESEND_API_KEY && !known) {
    const result = await sendLead(env, email, messages, page, body.chat).catch(() => false);
    lead = result === true; known = result === 'known';
  }
  const told = { lead, known, ...(env.RESEND_API_KEY ? {} : { mail: 'off' }) }; // what every answer tells the browser about the email
  // Website notes go after the visitor's message (a mid-conversation system message), so the cached brief stays the same for everyone.
  // The currency the visitor's page shows (picked by their country or their own switch; Suhen 2026-11-16), else their country.
  const country = String((request.cf && request.cf.country) || request.headers.get('CF-IPCountry') || '').toUpperCase();
  const usd = body.cur ? body.cur === 'USD' : !!country && !['MY', 'XX', 'T1'].includes(country);
  const notes = [usd
    ? 'Website note: this visitor sees prices in USD (outside Malaysia, or they chose USD). Write EVERY price with US$ first and RM after it in brackets.'
    : 'Website note: show prices in RM (add US$ only if the visitor asks).'];
  if (email) notes.push(lead
    ? 'Website note: the visitor\'s email was passed to the SEOXpert team together with this chat. A real person will reply by email. Later messages in this chat are not sent on, so do not ask if there is anything to add: to add something, they can use the contact page (/contact/).'
    : known ? 'Website note: our team already has this visitor\'s email from earlier in this chat. This new message was not sent on. To add something, they can use the contact page (/contact/).'
    : 'Website note: the visitor typed an email address, but it could not be passed on automatically. Ask them to use the contact page (/contact/) so a real person can reply. Do not ask for an email address in this chat.');
  else if (env.RESEND_API_KEY && body.mail !== 'down' && unsureEmail(last)) notes.push('Website note: the visitor typed something that looks like an email address, but we could not read it for certain, so nothing was passed on. Ask them to type only their email address, or to use the contact page (/contact/). Do not say that a person will reply.');
  // The browser remembers when an email could not be passed on, until one arrives.
  else if (!env.RESEND_API_KEY || body.mail === 'down') notes.push('Website note: this chat cannot pass messages or email addresses to our team right now. Do not ask for an email address here, and do not say that a person will reply. To reach a person, point to the contact page (/contact/).');
  const extra = [{ role: 'system', content: notes.join('\n') }];

  let brief;
  try { brief = await getBrief(env, request); } catch { return json({ ok: false, error: 'brief', ...told }, 503); }

  const model = env.CHAT_MODEL || 'claude-haiku-5-5'; // Suhen picked Haiku 5.5 (cheapest) on 2026-11-16
  const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY).trim(), baseURL: env.CHAT_API || 'https://api.anthropic.com', maxRetries: 1, timeout: 25000 }) // CHAT_API: a stand-in for local tests only;
  const params = {
    model,
    max_tokens: 3000,
    system: [{ type: 'text', text: brief, cache_control: { type: 'ephemeral' } }], // the facts are the same for everyone: cached
    messages: [...messages, ...extra],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: replySchema } },
  };
  // Opus, Sonnet and Fable can hand a declined answer to another model on the server (Haiku cannot).
  if (/opus|sonnet|fable/.test(model)) Object.assign(params, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });

  const ask = async (p) => {
    const msg = await client.beta.messages.create(p);
    if (msg.stop_reason === 'refusal') return null;
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    try { return JSON.parse(text); } catch { return { reply: text, suggestions: [] }; }
  };
  let out;
  try {
    out = await ask(params);
    // Fact check (2026-11-16): a price that is not in packages.ts, or a build described with the wrong page count, gets one more try with the problems named.
    const problems = out ? checkReply(out.reply) : [];
    if (problems.length) {
      console.log('chat fact check: asked again'); // logs hold fixed words and status numbers only, never an answer or anything a visitor typed
      const fix = `Website note: a draft of this answer had mistakes: ${problems.join(' ')} Avoid them, and copy every number exactly from the WEBSITE FACTS.`;
      params.system[0].text = await getBrief(env, request);
      const again = await ask({ ...params, messages: [...messages, { role: 'system', content: `${extra[0].content}\n${fix}` }] });
      if (again && checkReply(again.reply).length) {
        // Still wrong: better the instant FAQ answers (the browser falls back to them) than a wrong price.
        console.log('chat fact check: failed twice');
        return json({ ok: false, error: 'facts', ...told }, 502);
      }
      out = again;
    }
  } catch (e) {
    const status = e instanceof Anthropic.RateLimitError ? 'busy' : e instanceof Anthropic.AuthenticationError ? 'key' : 'ai';
    console.log('chat error:', status, Number(e?.status) || 'no status');
    return json({ ok: false, error: status, ...told }, 502);
  }
  if (!out) return json({ ok: true, ...told, reply: 'I can only help with questions about SEOXpert, our websites and our SEO service. What would you like to know?', suggestions: ['How much does a website cost?', 'What is XpertRank?'] });
  const reply = String(out.reply || '').trim().slice(0, 2000);
  if (!reply) return json({ ok: false, error: 'ai', ...told }, 502);
  const suggestions = (Array.isArray(out.suggestions) ? out.suggestions : []).map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 3);
  return json({ ok: true, ...told, reply, suggestions });
}

export const onRequest = () => json({ ok: false, error: 'post_only' }, 405);

/** Emails the chat to our inbox, with Reply-To the visitor, so pressing Reply answers them.
 *  true: accepted. 'known': an earlier try of this chat already reached us (the browser may have stopped waiting), so no second email. */
async function sendLead(env, email, messages, page, chat) {
  const key = /^[\w-]{16,64}$/.test(String(chat || '')) ? await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${chat} ${email.toLowerCase()}`)) : null;
  const r = await fetch(`${env.RESEND_API || 'https://api.resend.com'}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json',
      ...(key && { 'Idempotency-Key': 'sx-chat-' + [...new Uint8Array(key)].map((b) => b.toString(16).padStart(2, '0')).join('') }) },
    body: JSON.stringify({
      from: FROM, to: [env.CONTACT_TO || TO], reply_to: email,
      subject: `Chat lead: ${email}`,
      text: `A visitor left their email in the website chat.\nEmail: ${email}\nPage: ${page || 'unknown'}\n\n` + messages.map((m) => `${m.role === 'user' ? 'Visitor' : 'Assistant'}: ${m.content}`).join('\n\n'),
      html: teamMail({
        tone: 'chat', kicker: 'New chat lead', title: email, sub: 'Left their email in the website chat. A real person should reply.', chip: page ? `On ${page}` : 'Website chat',
        actions: [[`mailto:${email}?subject=${encodeURIComponent('Your question on seoxpert.my')}`, 'Reply by email'], page ? [`https://seoxpert.my${page.startsWith('/') ? page : '/'}`, 'Open that page'] : null],
        rows: [['Email', email, `mailto:${email}`], ['Page', page || 'unknown'], ['Messages', String(messages.length)]],
        chat: messages.map((m) => ({ role: m.role, content: m.content })),
        foot: "Our assistant's answers come from the website's own facts. Pressing Reply in your email app also answers the visitor.",
      }),
    }),
  });
  // Resend answers this 409 only when an email with the same key was accepted before.
  if (r.status === 409 && (await r.json().catch(() => ({}))).name === 'invalid_idempotent_request') return 'known';
  return r.ok;
}
