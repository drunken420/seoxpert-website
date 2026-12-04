import { stripeFetch } from './checkout.js';

const rank = new Set(['trial', 'basic', 'plus', 'pro', 'elite']);
const vip = new Set(['vip', 'owners_vip']);
const foresight = new Set(['fs_trial', 'fs_basic', 'fs_plus', 'fs_pro', 'fs_elite']);
const codeFormat = /^[A-Z0-9][A-Z0-9-]{2,18}[A-Z0-9]$/;
const attempts = new Map();
const maxAttempts = 10;
let currentHour;

export function normaliseCode(raw) {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return codeFormat.test(code) ? code : '';
}

function hasCoupon(value, id, depth = 0) {
  if (value === id) return true;
  return !!value && typeof value === 'object' && depth < 9 && Object.values(value).some(v => hasCoupon(v, id, depth + 1));
}

export async function findPromotion(env, code) {
  const query = new URLSearchParams({ code, active: 'true', limit: '1' });
  const response = await stripeFetch(env, '/promotion_codes?' + query, { method: 'GET' });
  if (!response.ok) throw new Error('Stripe lookup failed');
  const { data } = await response.json();
  const promo = data?.[0];
  if (!promo) {
    console.log('code: not found');
    return null;
  }
  const pkg = promo.metadata?.pkg;
  const coupon = pkg === 'any' ? 'seoxpert-free-test' : 'seoxpert-free-test-' + pkg;
  if (!(pkg === 'any' || rank.has(pkg) || vip.has(pkg) || foresight.has(pkg))
    || promo.active !== true || promo.max_redemptions !== 1 || promo.times_redeemed !== 0
    || !(promo.expires_at == null || (Number.isSafeInteger(promo.expires_at) && promo.expires_at > Date.now() / 1000))
    || !/^promo_[A-Za-z0-9_]+$/.test(promo.id)
    || !hasCoupon(promo, coupon)) {
    console.log('code: rejected: promotion rules');
    return null;
  }
  return { id: promo.id, pkg };
}

export function pickItem(pkg, selection) {
  if (vip.has(pkg)) return { fragment: 'vip-code' };
  if (foresight.has(pkg)) return { fragment: 'code' };
  if (rank.has(pkg)) return { id: pkg };
  if (pkg !== 'any') return null;
  if (selection == null || selection === '') return { pick: true };
  return rank.has(selection) ? { id: selection } : null;
}

export async function allowAttempt(request, kv) {
  if (!kv) throw new Error('CHAT_KV missing');
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const hour = Math.floor(Date.now() / 3600000);
  if (hour !== currentHour) {
    attempts.clear();
    currentHour = hour;
  }
  let local = attempts.get(ip);
  if (!local) {
    if (attempts.size >= 5000) return false;
    local = { keys: new Set(), pending: 0 };
    attempts.set(ip, local);
  }
  if (local.keys.size + local.pending >= maxAttempts) return false;

  // Bound concurrent reads, then merge shared keys with this isolate's own reservations.
  // One key per attempt lets a saved code be applied immediately without hitting KV's per-key write limit.
  const prefix = 'code:ip:' + ip + ':' + hour + ':';
  local.pending++;
  let recent;
  try { recent = await kv.list({ prefix, limit: maxAttempts }); }
  finally { local.pending--; }
  const counted = new Set([...local.keys, ...recent.keys.map(({ name }) => name)]);
  if (!recent.list_complete || counted.size >= maxAttempts) return false;
  const key = prefix + crypto.randomUUID();
  local.keys.add(key);
  await kv.put(key, '1', { expirationTtl: 3700 });
  return true;
}
