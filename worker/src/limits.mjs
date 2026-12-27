import { ApiError, invalid, challengeFailed, unavailable, strongSecret } from './http.mjs';
import { query } from './store.mjs';

const encode = new TextEncoder();
const hex = buffer => [...new Uint8Array(buffer)].map(x => x.toString(16).padStart(2, '0')).join('');
export function signalProtection(env) {
  const mode = env.SIGNAL_PROTECTION ?? 'turnstile';
  if (mode === 'account-rate-limit') return mode;
  if (mode === 'turnstile' && env.TURNSTILE_SECRET_KEY && env.TURNSTILE_HOSTNAME) return mode;
  return 'unconfigured';
}
export async function digest(value) { return hex(await crypto.subtle.digest('SHA-256', encode.encode(value))); }
export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encode.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encode.encode(value)));
}
export async function take(db, key, limit, expires, now) {
  const result = await query(db, `INSERT INTO rate_limits(bucket_key,count,expires_at) VALUES(?,1,?)
    ON CONFLICT(bucket_key) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<=? THEN 1 ELSE rate_limits.count+1 END,
      expires_at=excluded.expires_at WHERE rate_limits.expires_at<=? OR rate_limits.count<? RETURNING count`, key, expires, now, now, limit).first();
  return Boolean(result);
}
export async function mutationLimit(db, env, subject, request, kind, nowMs) {
  if (!strongSecret(env.RATE_LIMIT_SECRET)) throw unavailable();
  const now = Math.floor(nowMs / 1000), hour = Math.floor(now / 3600), expires = (hour + 1) * 3600;
  const account = await hmac(env.RATE_LIMIT_SECRET, `account:${subject}`);
  const buckets = [[`${kind === 'privacy' ? 'privacy' : 'account'}:${account}:${hour}`, kind === 'privacy' ? 60 : 30]];
  if (kind === 'price' || kind === 'quiz') {
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip || ip.length > 64 || !/^[0-9a-fA-F:.]+$/.test(ip)) throw unavailable();
    const day = new Date(nowMs).toISOString().slice(0, 10);
    const network = await hmac(env.RATE_LIMIT_SECRET, `network:${day}:${ip}`);
    buckets.push([`${kind}:${account}:${hour}`, 10], [`${kind === 'quiz' ? 'quiz-' : ''}network:${network}:${hour}`, 60]);
  }
  await query(db, 'DELETE FROM rate_limits WHERE expires_at<=?', now).run();
  for (const [key, limit] of buckets) {
    if (!await take(db, key, limit, expires, now)) throw new ApiError('RATE_LIMITED', 'Please wait before trying again.', 429, expires - now);
  }
}
// One IPv6 connection owns a whole /64, so its addresses count as one network.
export function clientNetwork(ip) {
  if (!ip || !/^[\da-fA-F:.]{1,64}$/.test(ip)) return null;
  if (!ip.includes(':')) return ip;
  let host;
  try { host = new URL(`http://[${ip}]/`).hostname.slice(1, -1); } catch { return null; }
  const [head, tail] = host.split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  if (groups.slice(0, 5).every(group => group === '0') && groups[5] === 'ffff') {
    const [high, low] = groups.slice(6).map(group => parseInt(group, 16));
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}
// Hourly limits for forms that need no account: one bucket per browser and one per network.
export async function guestWriteLimit(db, env, request, reporter, scope, { browser, network }, nowMs, message) {
  const ip = clientNetwork(request.headers.get('CF-Connecting-IP'));
  if (!ip) throw invalid('This request could not be verified.');
  const now = Math.floor(nowMs / 1000), hour = Math.floor(now / 3600), expires = (hour + 1) * 3600;
  const source = await hmac(env.RATE_LIMIT_SECRET, `${scope}:${new Date(nowMs).toISOString().slice(0, 10)}:${ip}`);
  await query(db, 'DELETE FROM rate_limits WHERE expires_at<=?', now).run();
  for (const [key, limit] of [[`${scope}-browser:${reporter}:${hour}`, browser], [`${scope}-network:${source}:${hour}`, network]]) {
    if (!await take(db, key, limit, expires, now)) throw new ApiError('RATE_LIMITED', message, 429, expires - now);
  }
}
export async function verifyChallenge(db, env, token, deps) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_HOSTNAME) throw unavailable();
  if (typeof token !== 'string' || token.length < 1 || token.length > 2048) throw challengeFailed();
  const now = Math.floor(deps.now() / 1000);
  if (!await take(db, `challenge:${await digest(token)}`, 1, now + 600, now)) throw challengeFailed();
  try {
    const response = await deps.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(10000), redirect: 'manual',
    });
    if (!response.ok) { await response.body?.cancel(); throw challengeFailed(); }
    const result = await response.json();
    const timestamp = Date.parse(result.challenge_ts);
    if (result.success !== true || result.action !== 'price_signal' || result.hostname !== env.TURNSTILE_HOSTNAME ||
      !Number.isFinite(timestamp) || timestamp > deps.now() + 30000 || deps.now() - timestamp > 300000) throw challengeFailed();
  } catch { throw challengeFailed(); }
}
