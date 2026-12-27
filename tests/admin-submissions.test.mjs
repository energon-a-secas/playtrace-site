import test from 'node:test';
import assert from 'node:assert/strict';

const nodes={},node=id=>nodes[id]??={id,value:'open',innerHTML:'',textContent:'',hidden:false,disabled:false,dataset:{},on:{},replaceChildren(){this.innerHTML='';},addEventListener(type,run){this.on[type]=run;},focus(){}};
globalThis.document={getElementById:node};
const {initSubmissions,loadSubmissions}=await import('../js/admin-submissions.js');
const entry={id:'0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',title:'Lantern Keep',maker:'Blue Fox Games',projectUrl:'https://example.com/',summary:'A lantern game.',aiUse:'Claude wrote it.',category:'puzzle',stage:'playable',platforms:['Browser'],createdAt:'2026-10-10T12:00:00.000Z',status:'open',gameId:null,adminNote:''};
let notice='',reply;const sent=[];
initSubmissions({request:async(path,options)=>{sent.push([path,options]);return reply;},notice:text=>{notice=text;}});

test('one unreadable link does not hide the other submitted games or their buttons',async()=>{
  reply={accepting:true,entries:[{...entry,projectUrl:`https://example.com/${'%C3%A9'.repeat(1000)}`},{...entry,projectUrl:'javascript:alert(1)',title:'<img src=x>'},entry]};
  await loadSubmissions();const html=nodes.submissionEntries.innerHTML;
  assert.equal(notice,'');assert.equal((html.match(/<article/g)||[]).length,3);assert.equal((html.match(/data-submission-status="rejected"/g)||[]).length,3);
  assert.equal((html.match(/<a class="text-link"/g)||[]).length,1);assert.doesNotMatch(html,/href="javascript|<img/);
});
test('the form switch shows the current state and sends the opposite one',async()=>{
  reply={accepting:true,entries:[]};await loadSubmissions();
  assert.equal(nodes.submissionSwitch.hidden,false);assert.equal(nodes.submissionSwitch.textContent,'Close the form');
  reply={accepting:false};await nodes.submissionSwitch.on.click();
  assert.deepEqual(sent.at(-1),['/admin/submissions',{method:'PUT',body:{open:false}}]);
  assert.equal(nodes.submissionSwitch.textContent,'Open the form');assert.match(nodes.submissionSwitchState.textContent,/closed/);
  reply={entries:[]};await loadSubmissions();assert.equal(nodes.submissionSwitch.hidden,true);
});
