import { makerLabel } from './maker-submissions.js';
import { request } from './api.js';
import { editKey } from './guest-key.js';
import { $, escHtml as e } from './utils.js';
import { validateCatalog, safeUrl } from './collection.js';
import { questionFlow } from './question-flow.js';
import { searchSelect } from './search-select.js';
import { projectPath } from './project-url.js';
import { loadCurrentCatalog } from './catalog-snapshot.js';
import { NeoAuth } from './neorgon-auth.js';
import { titleCard } from './title-card.js';

const params=new URL(location.href).searchParams;
let forms=[],games=[],current=null,loaded=false,epoch=0,booting=false;
const picker=searchSelect($('researchGamePicker'),selectedGame);
const embedded=params.get('embed')==='1';
const poster=game=>game.preview.posterUrl||(game.preview.kind==='image'?game.preview.url:null);
// The research service sends no genre; the catalogue has it once it is loaded.
const card=game=>titleCard({id:game.id,title:game.title,category:game.category||games.find(item=>item.id===game.id)?.category||'other'});
function choiceArt(game){
  const root=$('researchChoiceArt'),url=poster(game);
  root.innerHTML=url?`<img src="${e(safeUrl(url))}" alt="" width="320" height="200" loading="lazy">`:card(game);
  root.querySelector('img')?.addEventListener('error',()=>{root.innerHTML=card(game);});
}
if(embedded)document.body.classList.add('research-embedded');else NeoAuth.start();
function options(){
  const category=$('researchCategory').value;
  const selected=$('researchFormSelect').value||params.get('form')||'playtest';
  $('researchFormSelect').innerHTML=forms.filter(form=>!category||form.category===category).map(form=>`<option value="${e(form.id)}">${e(form.title)}${form.gameId?' · Project study':''}</option>`).join('');
  if([...$('researchFormSelect').options].some(option=>option.value===selected))$('researchFormSelect').value=selected;
}
function gameOptions(){
  const form=forms.find(form=>form.id===$('researchFormSelect').value);
  const matching=games.filter(game=>!form?.gameId||form.gameId===game.id);
  const selected=form?.gameId||$('researchGame').value||params.get('game')||'';
  picker.setOptions(matching.map(game=>({value:game.id,label:game.title,description:makerLabel(game)})),selected);
  $('researchGameCount').textContent=`${matching.length.toLocaleString()} projects available`;
}
function selectedGame(){
  const game=games.find(game=>game.id===$('researchGame').value);
  $('startResearch').disabled=!game||!$('researchFormSelect').value;
  $('researchChoice').hidden=!game;
  $('publicFeedbackLink').hidden=!game;
  if(game)$('publicFeedbackLink').href=projectPath(game)+'#gameFeedback';
  if(game){choiceArt(game);$('researchChoiceMaker').textContent=`by ${makerLabel(game)}`;$('researchChoiceTitle').textContent=game.title;$('researchTry').hidden=!game.projectUrl;if(game.projectUrl)$('researchTry').href=safeUrl(game.projectUrl);}
}
async function loadGames(){
  if(loaded)return;
  // The export plus the live first page avoids walking every catalogue page.
  try{const current=await loadCurrentCatalog(request);if(current){games=current.games;loaded=true;gameOptions();return;}}catch{}
  // A new archive revision mid-walk restarts the walk once before failing.
  try{await walkGames();}catch(error){if(error.code!=='CATALOG_CHANGED')throw error;await walkGames();}
}
const changed=()=>Object.assign(new Error('The collection changed while loading. Please try again.'),{code:'CATALOG_CHANGED'});
async function walkGames(){
  let cursor='',revision,total;const all=[],seen=new Set(),ids=new Set();
  do{
    const page=validateCatalog(await request(`/catalog?pageSize=200${cursor?`&cursor=${encodeURIComponent(cursor)}`:''}`));
    if(revision&&revision!==page.generatedAt)throw changed();
    revision=page.generatedAt;
    const count=page.pagination?.total??page.games.length;
    if(!Number.isInteger(count)||count<0||(total!==undefined&&count!==total))throw changed();
    total=count;
    for(const game of page.games){if(ids.has(game.id))throw changed();ids.add(game.id);all.push(game);}
    cursor=page.pagination?.nextCursor;
    if(cursor&&(typeof cursor!=='string'||seen.has(cursor)||!page.games.length))throw new Error('The next page could not be loaded.');
    if(cursor)seen.add(cursor);
    if(all.length>total||(!cursor&&all.length!==total))throw new Error('The collection could not be fully loaded.');
  }while(cursor);
  games=all;loaded=true;gameOptions();
}
// focus: a visitor's own action started this, and the control they used is about to go.
async function start(formId,gameId,focus=false){
  if(!formId||!gameId)return;
  const version=++epoch;$('startResearch').disabled=true;$('researchMessage').textContent='Loading questions…';
  try{
    current=await request(`/research/${encodeURIComponent(formId)}?game=${encodeURIComponent(gameId)}`);
    if(version!==epoch)return;
    const {game,questionnaire}=current;
    $('researchPicker').hidden=true;$('researchSession').hidden=false;$('researchTitle').textContent=questionnaire.title;$('researchIntro').hidden=true;
    $('researchProject').textContent=game.title;
    $('researchVisit').hidden=!game.projectUrl;if(game.projectUrl)$('researchVisit').href=safeUrl(game.projectUrl);
    $('researchProjectLink').href=projectPath(game);
    const img=poster(game);
    $('researchCard').innerHTML=img?'':card(game);
    $('researchImage').hidden=!img;if(img){$('researchImage').src=safeUrl(img);$('researchImage').alt=game.preview.alt;}
    $('researchMessage').textContent='';
    document.dispatchEvent(new CustomEvent('research-started',{detail:{gameId:game.id}}));
    let own;try{own=await request(`/research/${questionnaire.id}/responses?game=${game.id}`,{feedbackKey:editKey(false)});}catch{}
    if(version!==epoch)return;
    $('removeResearch').hidden=!own?.answers;
    if(!questionnaire.active){
      $('questionFlow').innerHTML='<div class="research-thanks"><h3>This playtest has closed.</h3><p>It no longer accepts answers. You can still remove a response saved from this browser.</p></div>';
      return;
    }
    questionFlow($('questionFlow'),{questions:questionnaire.questions,answers:own?.revision===questionnaire.revision?own.answers:{},onComplete:async answers=>{
      await request(`/research/${questionnaire.id}/responses`,{method:'PUT',feedbackKey:editKey(true),body:{gameId:game.id,revision:questionnaire.revision,answers}});
      if(version!==epoch)return;
      document.dispatchEvent(new CustomEvent('research-completed',{detail:{gameId:game.id}}));
      $('questionFlow').innerHTML='<div class="research-thanks" tabindex="-1"><span aria-hidden="true">✓</span><h3>That helps the next version.</h3><p>Your answers are saved for the editorial team. Thanks for taking a closer look.</p><button id="editResearchAnswers" type="button" class="btn btn--secondary">Edit my answers</button></div>';
      $('questionFlow').firstElementChild.focus();$('removeResearch').hidden=false;$('editResearchAnswers').onclick=()=>start(questionnaire.id,game.id,true);
    }});
    if(focus)$('questionFlow').querySelector('legend').focus();
    const url=new URL(location.href);url.searchParams.set('form',questionnaire.id);url.searchParams.set('game',game.id);history.replaceState(null,'',url);
  }catch(error){if(version===epoch){$('researchMessage').textContent=error.message;$('retryResearch').hidden=false;$('researchUnavailable').hidden=false;if($('researchSession').hidden)$('researchPicker').hidden=true;}}
  finally{if(version===epoch)selectedGame();}
}
$('researchImage').addEventListener('error',()=>{$('researchImage').hidden=true;if(current)$('researchCard').innerHTML=card(current.game);});
$('researchPicker').addEventListener('submit',event=>{event.preventDefault();start($('researchFormSelect').value,$('researchGame').value,true);});
$('researchCategory').addEventListener('change',()=>{options();gameOptions();});
$('researchFormSelect').addEventListener('change',gameOptions);
$('changeResearch').addEventListener('click',()=>{epoch++;$('researchSession').hidden=true;const url=new URL(location.href);url.searchParams.delete('game');history.replaceState(null,'',url);params.delete('game');boot(false).then(()=>$('researchGameSearch').focus());});
$('removeResearch').addEventListener('click',async event=>{const {game,questionnaire}=current;event.currentTarget.disabled=true;try{await request(`/research/${questionnaire.id}/responses?game=${game.id}`,{method:'DELETE',feedbackKey:editKey(false)});$('removeResearch').hidden=true;await start(questionnaire.id,game.id);$('researchMessage').textContent='Your answers were removed.';}catch(error){$('researchMessage').textContent=error.message;}finally{$('removeResearch').disabled=false;}});
async function boot(direct=true){
  if(booting)return;booting=true;$('researchPicker').hidden=false;$('researchPickerFields').disabled=true;$('researchPicker').setAttribute('aria-busy','true');$('researchUnavailable').hidden=true;$('retryResearch').disabled=true;$('researchMessage').textContent='Loading feedback options…';
  $('researchTitle').textContent='Share feedback on a game.';$('researchIntro').hidden=false;
  try{
    // Public notes remain accessible when no study is open or the optional
    // questionnaire service is unavailable.
    let result;try{result=await request('/research');}catch{result={questionnaires:[],categories:[]};}
    forms=result.questionnaires;
    $('researchCategory').innerHTML='<option value="">All topics</option>'+result.categories.map(category=>`<option>${e(category)}</option>`).join('');options();
    if(direct&&params.get('game')&&forms.length)await start(params.get('form')||'playtest',params.get('game'));
    else {await loadGames();$('researchMessage').textContent='';}
    if(!forms.length)$('researchMessage').textContent='Questionnaires are unavailable right now. You can still choose a game and leave a public note.';
    $('researchPickerFields').disabled=false;
  }catch(error){$('researchPicker').hidden=true;$('researchUnavailable').hidden=false;$('researchMessage').textContent=error.code==='SERVICE_UNAVAILABLE'?'':error.message;}
  finally{booting=false;$('researchPicker').setAttribute('aria-busy','false');$('retryResearch').disabled=false;}
}
$('retryResearch').addEventListener('click',()=>boot());
await boot();
if(embedded&&window.parent!==window){
  let origin=location.origin;
  try{const value=params.get('parentOrigin');if(value&&new URL(value).protocol==='https:')origin=new URL(value).origin;}catch{}
  new ResizeObserver(()=>window.parent.postMessage({type:'playtrace:research-height',height:document.documentElement.scrollHeight},origin)).observe(document.body);
}
