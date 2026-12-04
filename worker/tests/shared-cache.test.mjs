import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../src/index.mjs';
import {importCatalog} from '../src/store.mjs';
import {fixtureEnv,fixtureCatalog,fixtureGame,request,NOW} from './helpers.mjs';
import {REVISION_KEY,SHARED_PREFIX,DEFER_MS,invalidatePublicCache,flushDeferred,readRevision,pruneShared} from '../src/public-cache.mjs';

function memoryCache(){
  const entries=new Map();
  return {entries,async match(key){return entries.get(key.url)?.clone();},async put(key,response){entries.set(key.url,response.clone());}};
}
function memoryBucket(){
  const objects=new Map();
  return {objects,
    async get(key){return objects.has(key)?{body:objects.get(key)}:null;},
    async put(key,body){objects.set(key,typeof body==='string'?body:await new Response(body).text());},
    async delete(keys){for(const key of [keys].flat())objects.delete(key);},
    async list({prefix='',cursor,limit=1000}={}){
      const names=[...objects.keys()].filter(name=>name.startsWith(prefix)).sort(),start=cursor?Number(cursor):0,page=names.slice(start,start+limit);
      return {objects:page.map(key=>({key})),truncated:start+limit<names.length,cursor:String(start+limit)};
    }};
}
const pages=bucket=>[...bucket.objects.keys()].filter(name=>name.startsWith(SHARED_PREFIX));

test('a second colo reads the shared copy instead of rebuilding the page from D1',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket});
  await importCatalog(env.DB,fixtureCatalog());
  const first=await createWorker({cache:memoryCache(),now:()=>NOW}).fetch(request('/catalog'),env);
  assert.equal(first.status,200);const payload=await first.json();
  assert.equal(pages(bucket).length,1);
  const reads=env.DB.statementCount;
  const otherColo=createWorker({cache:memoryCache(),now:()=>NOW});
  const second=await otherColo.fetch(request('/catalog'),env);
  assert.deepEqual(await second.json(),payload);assert.equal(env.DB.statementCount,reads);
  assert.equal(second.headers.get('Cache-Control'),'public, max-age=60');
  env.DB.close();
});
test('the edge keeps a revision-keyed copy for a day but browsers keep a short max-age',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket}),cache=memoryCache(),worker=createWorker({cache,now:()=>NOW});
  await importCatalog(env.DB,fixtureCatalog());
  await worker.fetch(request('/catalog'),env);
  assert.equal([...cache.entries.values()][0].headers.get('Cache-Control'),'public, max-age=86400');
  const again=await worker.fetch(request('/catalog'),env);
  assert.equal(again.headers.get('Cache-Control'),'public, max-age=60');
  assert.equal(again.headers.get('X-Playtrace-Client-Cache'),null);
  env.DB.close();
});
test('routine changes are coalesced, then the next built page starts a fresh revision',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket});
  const start=await invalidatePublicCache(env,{now:NOW});
  assert.equal((await invalidatePublicCache(env,{now:NOW+60000,defer:true})).revision,start.revision);
  const pending=await readRevision(env);assert.equal(pending.pending,true);assert.equal(pending.revision,start.revision);
  // Not old enough yet: the coalesced change keeps waiting.
  assert.equal((await flushDeferred(env,NOW+DEFER_MS-1)).revision,start.revision);
  const flushed=await flushDeferred(env,NOW+DEFER_MS);
  assert.notEqual(flushed.revision,start.revision);assert.equal(flushed.pending,false);
  // Immediate invalidation never waits.
  assert.notEqual((await invalidatePublicCache(env,{now:NOW+DEFER_MS+1})).revision,flushed.revision);
  env.DB.close();
});
test('a pending change never mixes into pages already built for the old revision',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket});
  await importCatalog(env.DB,fixtureCatalog([fixtureGame('abc12'),fixtureGame('def34','OtherMaker')]));
  await invalidatePublicCache(env,{now:NOW});
  const worker=createWorker({cache:memoryCache(),now:()=>NOW+1000});
  const first=await (await worker.fetch(request('/catalog?pageSize=1'),env)).json();
  const before=await readRevision(env);
  await invalidatePublicCache(env,{now:NOW+2000,defer:true});
  // The first page is still served from the old revision without D1.
  const reads=env.DB.statementCount;
  assert.deepEqual(await (await createWorker({cache:memoryCache(),now:()=>NOW+3000}).fetch(request('/catalog?pageSize=1'),env)).json(),first);
  assert.equal(env.DB.statementCount,reads);
  // The second page is not built yet, so it starts the next revision instead.
  const cursor=encodeURIComponent(first.pagination.nextCursor);
  assert.equal((await worker.fetch(request(`/catalog?pageSize=1&cursor=${cursor}`),env)).status,200);
  const after=await readRevision(env);
  assert.notEqual(after.revision,before.revision);assert.equal(after.pending,false);
  env.DB.close();
});
test('scheduled maintenance prunes shared pages of earlier revisions',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket});
  bucket.objects.set(`${SHARED_PREFIX}old/a.json`,'{}');bucket.objects.set(`${SHARED_PREFIX}keep/b.json`,'{}');bucket.objects.set(REVISION_KEY,'{"revision":"keep"}');
  assert.equal(await pruneShared(env,'keep'),1);
  assert.deepEqual(pages(bucket),[`${SHARED_PREFIX}keep/b.json`]);
  assert.ok(bucket.objects.has(REVISION_KEY));
  env.DB.close();
});
test('legacy revision records without a timestamp publish routine changes at once',async()=>{
  const bucket=memoryBucket(),env=fixtureEnv(undefined,{PREVIEWS:bucket});
  bucket.objects.set(REVISION_KEY,JSON.stringify({revision:'legacy'}));
  const next=await invalidatePublicCache(env,{now:NOW,defer:true});
  assert.notEqual(next.revision,'legacy');assert.equal(next.pending,false);
  env.DB.close();
});
test('the hourly repost pass skips the full scan until something is published or edited',async()=>{
  const {scheduledReposts}=await import('../src/duplicates.mjs');
  const env=fixtureEnv();await importCatalog(env.DB,fixtureCatalog());
  assert.equal((await scheduledReposts(env.DB,{now:()=>NOW})).merged,0);
  const reads=env.DB.statementCount;
  assert.equal((await scheduledReposts(env.DB,{now:()=>NOW+3600000})).skipped,true);
  assert.equal(env.DB.statementCount,reads+2);
  // A day later the pass runs again even without changes.
  assert.equal((await scheduledReposts(env.DB,{now:()=>NOW+86400000})).skipped,undefined);
  const newer=fixtureCatalog([fixtureGame('def34','OtherMaker')]);newer.games[0].updatedAt=newer.games[0].firstSeenAt=newer.games[0].posts[0].createdAt='2026-10-09T11:00:00.000Z';
  await importCatalog(env.DB,newer);
  assert.equal((await scheduledReposts(env.DB,{now:()=>NOW+86400000+60000})).skipped,undefined);
  env.DB.close();
});
