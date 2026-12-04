// Cache only anonymous, public discovery reads. Personal and editable data
// always go through their normal authorization and database paths.
//
// Three layers keep D1's daily row-read quota for work that needs it:
// 1. A revision record in R2 names the current public data. Every cache key
//    carries it, so an edge entry can live for a day without going stale.
// 2. The colo's edge cache (Cache API) answers repeat visits near the visitor.
// 3. A shared R2 copy of each catalogue-derived page answers the first visit in
//    every other colo, so one revision is built from D1 once, not once per colo.
// Routine scheduled changes are coalesced (see invalidatePublicCache), editor
// and operator changes, and withdrawn sources, publish immediately.
const PUBLIC_ACTIONS = ['catalog', 'status', 'highlights', 'game', 'insights', 'feedbackPatterns'];
// Derived only from catalogue tables, which every writer invalidates. Status and
// feedback patterns also change without a revision bump, so they keep short TTLs.
const SHARED_ACTIONS = new Set(['catalog', 'highlights', 'game', 'insights']);
export const EDGE_TTL_SECONDS = 86400;
export const REVISION_KEY = 'discovery/revision.json';
export const SHARED_PREFIX = 'discovery/pages/';
// The longest a routine scheduled change (archive refresh, store metadata,
// scores, link checks) waits before visitors see it.
export const DEFER_MS = 3 * 3600000;
const CLIENT_HEADER = 'X-Playtrace-Client-Cache';

export function publicCacheKey(request, action) {
  if (request.method !== 'GET' || !PUBLIC_ACTIONS.includes(action)
    || ['Authorization','X-Feedback-Key','Cookie'].some(header=>request.headers.has(header))) return null;
  const input=new URL(request.url),key=new URL(input.pathname,input.origin);
  if(action==='catalog') {
    key.searchParams.set('pageSize',input.searchParams.get('pageSize')||'200');
    if(input.searchParams.has('cursor'))key.searchParams.set('cursor',input.searchParams.get('cursor'));
  }
  if(['insights','feedbackPatterns'].includes(action)&&input.searchParams.has('cursor'))key.searchParams.set('cursor',input.searchParams.get('cursor'));
  return new Request(key);
}
export const sharedAction = action => SHARED_ACTIONS.has(action);

function parseRevision(value) {
  // Records written before coalescing were {revision} (R2) or a bare string (D1).
  if (typeof value === 'string') return { revision: value, at: 0, pending: false };
  if (!value || typeof value.revision !== 'string') return null;
  return { revision: value.revision, at: Number.isFinite(value.at) ? value.at : 0, pending: value.pending === true };
}
// Returns null when the record cannot be read; callers then skip every cache.
export async function readRevision(env) {
  if(env.PREVIEWS) {
    // R2 reads are strongly consistent. A warm edge cache must not depend on
    // D1's daily read quota; a storage failure falls back to a fresh DB read.
    try {
      const record=await env.PREVIEWS.get(REVISION_KEY);
      if(!record)return { revision: '0', at: 0, pending: false };
      return parseRevision(await new Response(record.body).json());
    } catch { return null; }
  }
  if(env.DB) {
    const row=await env.DB.prepare("SELECT value_json FROM app_meta WHERE key='public_cache_revision'").first();
    return row ? parseRevision(JSON.parse(row.value_json)) : { revision: '0', at: 0, pending: false };
  }
  return { revision: '0', at: 0, pending: false };
}
async function saveRevision(env, value) {
  if(env.PREVIEWS)await env.PREVIEWS.put(REVISION_KEY,JSON.stringify(value),{httpMetadata:{contentType:'application/json'}});
  else if(env.DB)await env.DB.prepare("INSERT INTO app_meta(key,value_json) VALUES('public_cache_revision',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json").bind(JSON.stringify(value)).run();
  return value;
}
export function bumpRevision(env, now = Date.now()) {
  return saveRevision(env, { revision: crypto.randomUUID(), at: now, pending: false });
}
// `defer` is for routine scheduled maintenance. Within DEFER_MS of the last
// revision it only marks the record pending: pages already built keep serving,
// and the next page that has to be built from D1 starts a new revision first
// (see publicResponse), so one revision never mixes data from two moments.
export async function invalidatePublicCache(env, { now = Date.now(), defer = false } = {}) {
  if (defer) {
    const current = await readRevision(env);
    if (current && current.at && now >= current.at && now - current.at < DEFER_MS) {
      return current.pending ? current : saveRevision(env, { ...current, pending: true });
    }
  }
  return bumpRevision(env, now);
}
// Each scheduled tick publishes a coalesced change once it is old enough.
export async function flushDeferred(env, now = Date.now()) {
  const current = await readRevision(env);
  return current?.pending && now - current.at >= DEFER_MS ? bumpRevision(env, now) : current;
}
export function versionedKey(key, revision) {
  if(!key||typeof revision!=='string')return null;
  const url=new URL(key.url);url.searchParams.set('__revision',revision);return new Request(url);
}
// Kept for callers that only need the edge key.
export async function versionedPublicKey(env,key) {
  if(!key)return null;
  const record=await readRevision(env);
  return record?versionedKey(key,record.revision):null;
}
export async function readPublicCache(cache,key) {
  if(!cache||!key)return null;
  try {
    const hit=await cache.match(key);if(hit?.status!==200)return null;
    const response=new Response(hit.body,hit),client=response.headers.get(CLIENT_HEADER);
    if(client){response.headers.set('Cache-Control',client);response.headers.delete(CLIENT_HEADER);}
    return response;
  }
  catch { return null; }
}
const cacheable = response => response.status===200&&!response.headers.has('Set-Cookie')&&response.headers.get('Cache-Control')?.includes('public');
// Browsers keep their own short max-age. The edge copy may live longer because
// its key names the revision it was built from.
export async function writePublicCache(cache,key,response,{edgeTtl}={}) {
  if(!cache||!key||!cacheable(response))return;
  try {
    const copy=response.clone();
    if(edgeTtl){
      const stored=new Response(copy.body,copy);
      stored.headers.set(CLIENT_HEADER,response.headers.get('Cache-Control'));
      stored.headers.set('Cache-Control',`public, max-age=${edgeTtl}`);
      await cache.put(key,stored);
    } else await cache.put(key,copy);
  } catch { /* Cache failure must not break discovery. */ }
}
async function sharedName(revision, key) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(new URL(key.url).pathname + new URL(key.url).search)));
  return `${SHARED_PREFIX}${revision}/${[...digest].map(byte => byte.toString(16).padStart(2, '0')).join('')}.json`;
}
export async function readShared(env, revision, key) {
  if(!env.PREVIEWS||!key)return null;
  try {
    const object=await env.PREVIEWS.get(await sharedName(revision,key));
    if(!object)return null;
    return new Response(object.body,{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=60'}});
  } catch { return null; }
}
export async function writeShared(env, revision, key, response) {
  if(!env.PREVIEWS||!key||!cacheable(response))return;
  try { await env.PREVIEWS.put(await sharedName(revision,key),await response.clone().text(),{httpMetadata:{contentType:'application/json'}}); }
  catch { /* A missing shared copy only costs one rebuild. */ }
}
// Remove shared pages of every revision but the current one. Runs on the
// scheduled path, never while a visitor waits.
export async function pruneShared(env, keep) {
  const bucket=env.PREVIEWS;
  if(!bucket||typeof bucket.list!=='function'||typeof keep!=='string')return 0;
  let removed=0,cursor;
  do {
    const listing=await bucket.list({prefix:SHARED_PREFIX,cursor,limit:1000});
    const stale=listing.objects.map(object=>object.key).filter(name=>!name.startsWith(`${SHARED_PREFIX}${keep}/`));
    if(stale.length){await bucket.delete(stale);removed+=stale.length;}
    cursor=listing.truncated?listing.cursor:undefined;
  } while(cursor);
  return removed;
}
