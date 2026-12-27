import test from 'node:test';
import assert from 'node:assert/strict';
import {trafficLine} from '../src/traffic-log.mjs';
test('traffic lines keep network and agent, never the address or secrets',()=>{
  const request=new Request('https://api.test/api/v1/catalog',{headers:{'User-Agent':'x'.repeat(300),'Origin':'https://playtrace.neorgon.com','CF-Connecting-IP':'203.0.113.9',Authorization:'Bearer secret','X-Feedback-Key':'k'}});
  Object.defineProperty(request,'cf',{value:{asn:16509,asOrganization:'Amazon.com',country:'GB'}});
  const line=trafficLine(request,'catalog');
  assert.deepEqual({...line,ua:line.ua.length},{traffic:'catalog',method:'GET',asn:16509,org:'Amazon.com',country:'GB',origin:'https://playtrace.neorgon.com',ua:160,lang:null});
  assert.doesNotMatch(JSON.stringify(line),/203\.0\.113|secret|"k"/);
});
test('requests without cf data still log',()=>{
  assert.equal(trafficLine(new Request('https://api.test/'),'status').asn,null);
});
import {fixtureEnv,fixtureWorker,request,ORIGIN} from './helpers.mjs';
test('headless scrapers are refused before any read, browsers and publishers are not',async()=>{
  const worker=fixtureWorker(),env=fixtureEnv();
  const as=ua=>{const r=request('/status');r.headers.set('User-Agent',ua);return r;};
  const blocked=await worker.fetch(as('Lightpanda/1.0'),env);
  assert.equal(blocked.status,403);assert.equal(blocked.headers.get('Access-Control-Allow-Origin'),ORIGIN);
  assert.equal((await worker.fetch(as('Mozilla/5.0 (Macintosh) Chrome/145.0.0.0 Safari/537.36'),env)).status,200);
  assert.equal((await worker.fetch(as('Playtrace static publisher'),env)).status,200);
});
