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
