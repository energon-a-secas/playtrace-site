import { apiConfigured, request } from './api.js';
import { editKey } from './guest-key.js';
import { createQuizImages } from './quiz-images.js';
import { safeUrl } from './collection.js';
import { titleCard } from './title-card.js';
import { $, escHtml as e } from './utils.js';

let info=null, round=null, result=null, answers=[], index=0, busy=false, roundId=null;
let ready=false, failed=false, imageRun=0, expired=false, saveFailed=false, lockTimer=0;
const images=createQuizImages();
const gameId=/^g_[a-z0-9]{5,12}$/;
const imageHosts=['preview.redd.it','external-preview.redd.it','i.redd.it','img.itch.zone','demos.tahazsh.com'];
function validRound(value) {
  try {
    return value?.id===roundId && Number.isFinite(Date.parse(value.expiresAt)) && Array.isArray(value.questions) && value.questions.length===5
      && value.questions.every((q,i)=>q.index===i && imageHosts.includes(new URL(safeUrl(q.image)).hostname)
        && (!q.fallbackImage || imageHosts.includes(new URL(safeUrl(q.fallbackImage)).hostname))
        && Number.isFinite(q.trimTop) && q.trimTop>=0 && q.trimTop<=0.15
        && typeof q.alt==='string' && q.alt.length<=300 && Array.isArray(q.choices) && q.choices.length===4
        && new Set(q.choices.map(c=>c.id)).size===4 && q.choices.every(c=>gameId.test(c.id) && typeof c.title==='string' && c.title.length>0 && c.title.length<=48));
  } catch { return false; }
}
function validResult(value) {
  try {
    return value?.id===roundId && value.saved===true && Number.isInteger(value.score) && Number.isInteger(value.answered)
      && value.score>=0 && value.score<=value.answered && value.answered<=5 && value.answered>=0
      && Array.isArray(value.results) && value.results.length===5 && value.results.every((r,i)=>r.index===i && gameId.test(r.gameId)
        && typeof r.title==='string' && r.title.length<=48 && safeUrl(r.projectUrl) && (r.choice===null || typeof r.choice==='string' && r.choice.length<=48)
        && typeof r.correct==='boolean' && Number.isInteger(r.recognition?.attempts) && Number.isInteger(r.recognition?.correct)
        && r.recognition.correct>=0 && r.recognition.correct<=r.recognition.attempts);
  } catch { return false; }
}
function message(text) { $('quizMessage').textContent=text; }
// index 0 to 4 is a screenshot; 5 is the check of all five picks before the one-way reveal.
const reviewing=()=>index===5;
function stage(phase) {
  $('name-game').dataset.phase=phase;
  const bars=$('quizProgress').children, done=phase==='result';
  for(let i=0;i<5;i++) bars[i].dataset.state=done?'done':i===index?'current':!answers[i]?'todo':answers[i].choiceId?'done':'skipped';
  const label=done?'Results':reviewing()?'Your five picks':`Screenshot ${index+1} of 5`;
  $('quizProgress').setAttribute('aria-label',label);$('quizStep').textContent=label;
}
function controls() {
  const start=$('quizStart');
  start.disabled=busy || !info?.available; start.setAttribute('aria-busy',String(busy&&!round));
  start.textContent=result ? 'See your results' : round ? 'Continue round' : 'Play five screenshots';
  $('quizDelete').hidden=!editKey(); $('quizDelete').disabled=busy;
  $('quizClose').disabled=busy;
  const next=$('quizNext'), skip=$('quizSkip'), back=$('quizBack');
  if(next) {
    next.disabled=busy || expired;
    next.textContent=busy ? 'Saving your round…' : saveFailed ? 'Try again' : 'Reveal my score';
    for(const button of document.querySelectorAll('[data-change]')) button.disabled=busy || expired;
  }
  if(back) back.disabled=busy || expired || index===0;
  if(skip) {
    skip.disabled=busy || expired;
    $('quizSkipLabel').textContent=failed ? 'Skip unavailable image' : 'Skip this one';
    for(const key of document.querySelectorAll('.quiz-key')) key.disabled=busy || !ready || expired;
    $('quizImageRetry').disabled=busy;
  }
}
async function loadInfo() {
  if(!apiConfigured) { message('The screenshot game needs a connection. You can still explore the collection.'); return; }
  try {
    const value=await request('/quiz');
    if(!Number.isInteger(value.poolSize)||value.poolSize<0||value.poolSize>20||value.roundSize!==5||typeof value.available!=='boolean') throw new Error('The game selection could not be loaded.');
    info=value; $('quizPoolNote').textContent=`Five screenshots, ${info.poolSize} playable community games. Which names ring a bell?`;
    message(info.available ? '' : 'The next set of games is being prepared. Check back soon.');
  } catch { message('The screenshot game could not connect. Try again.'); $('quizConnectRetry').hidden=false; }
  controls();
}
function open() {
  $('quizPanel').hidden=false;
  if(result)paintResult();else paint();
  $('name-game').scrollIntoView({block:'start'});
}
async function start() {
  if(busy||!info?.available)return;
  if(round){open();return;}
  busy=true; expired=false; saveFailed=false; roundId ||= crypto.randomUUID(); controls(); message('Shuffling five screenshots…');
  try {
    const value=await request('/quiz/rounds',{method:'POST',feedbackKey:editKey(true),body:{id:roundId}});
    if(!validRound(value))throw new Error('The screenshots could not be read. Try again.');
    round=value;document.dispatchEvent(new CustomEvent('quiz-started'));answers=[];index=0;message('');open();
  } catch(error) {
    if([409,410].includes(error.status))roundId=null;
    message(error.message);
  } finally {busy=false;controls();}
}
// A small copy of a clue. The trim hides the same in-game title header as the large one.
// A small copy of a clue. Before the reveal the trim hides the same in-game title header as the
// large one; after it, the game's title card stands behind the image in case it cannot load.
const thumb=(question,game)=>`<span class="quiz-thumb${game?' quiz-thumb--fill':''}">${game?titleCard({id:game.gameId,title:game.title,category:''}):''}<img src="${e(question.image)}"${question.fallbackImage?` data-fallback="${e(question.fallbackImage)}"`:''} alt="${e(question.alt)}" width="320" height="200" loading="lazy" decoding="async" referrerpolicy="no-referrer"${game?'':` style="--clue-trim-top:${question.trimTop*100}%"`}></span>`;
function thumbFailed(event) {
  const image=event.target;
  if(!image.matches?.('.quiz-thumb img'))return;
  if(image.dataset.fallback){const next=image.dataset.fallback;delete image.dataset.fallback;image.src=next;}else image.hidden=true;
}
const paint=()=>reviewing()?paintReview():paintQuestion();
function go(to) { clearTimeout(lockTimer);message('');index=to;paint(); }
function forward() {
  let to=5;
  for(let i=4;i>=0;i--)if(!answers[i]&&i!==index)to=i;
  for(let i=4;i>index;i--)if(!answers[i])to=i;
  go(to);
}
function pick(id) {
  const question=round?.questions[index];
  if(!question||reviewing()||!ready||busy||expired||$('quizAnswer')?.dataset.locked||!question.choices.some(choice=>choice.id===id))return;
  answers[index]={index,choiceId:id,skippedReason:null};
  $('quizAnswer').dataset.locked='true';
  for(const key of document.querySelectorAll('.quiz-key'))key.setAttribute('aria-pressed',String(key.dataset.choice===id));
  // Long enough to see the key go down, and the same for every choice.
  lockTimer=setTimeout(forward,180);
}
function skip() {
  if(!round||reviewing()||busy||expired||$('quizAnswer')?.dataset.locked)return;
  answers[index]={index,choiceId:null,skippedReason:failed?'image-unavailable':'skip'};forward();
}
function paintQuestion(retry=false) {
  if(!round)return;
  const current=++imageRun;ready=false;failed=false;
  const question=round.questions[index];
  $('quizBody').innerHTML=`<div class="quiz-round"><figure class="quiz-frame"><div id="quizImageSlot"></div><figcaption id="quizImageStatus" role="status">Loading screenshot…</figcaption><button id="quizImageRetry" type="button" class="btn" hidden>Retry image</button></figure>
    <div class="quiz-answer" id="quizAnswer" role="group" aria-labelledby="quizQuestion"><h3 id="quizQuestion" tabindex="-1">Which game is this?</h3><p class="quiz-hint">One pick. The names are revealed after all five.</p>
    <div class="quiz-keys">${question.choices.map((choice,i)=>`<button type="button" class="quiz-key" data-choice="${e(choice.id)}" aria-pressed="${answers[index]?.choiceId===choice.id}"><kbd aria-hidden="true">${i+1}</kbd><span class="quiz-key__name">${e(choice.title)}</span><span class="quiz-key__picked">Your pick</span></button>`).join('')}</div>
    <div class="quiz-tools"><button class="btn btn--ghost" id="quizBack" type="button"><span aria-hidden="true">←</span> Back</button><button class="btn btn--ghost" id="quizSkip" type="button"><span id="quizSkipLabel">Skip this one</span> <kbd aria-hidden="true">S</kbd></button></div></div></div>`;
  const entry=images.get(question,{retry});
  const image=entry.image;
  image.id='quizImage';image.alt=question.alt;image.style.setProperty('--clue-trim-top',`${question.trimTop*100}%`);
  image.hidden=false;$('quizImageSlot').replaceWith(image);
  const loaded=()=>{
    if(current!==imageRun)return;
    ready=true;failed=false;image.hidden=false;$('quizImageStatus').hidden=true;$('quizImageRetry').hidden=true;controls();
    images.preload(round.questions[index+1]);
  };
  const failure=()=>{
    if(current!==imageRun)return;
    failed=true;ready=false;image.hidden=true;$('quizImageStatus').hidden=false;
    $('quizImageStatus').textContent='This screenshot couldn’t load. You can retry or skip it without affecting recognition stats.';
    $('quizImageRetry').hidden=false;controls();
  };
  if(entry.state==='ready')loaded();else entry.loaded.then(loaded,failure);
  $('quizImageRetry').addEventListener('click',()=>paintQuestion(true));
  $('quizAnswer').addEventListener('click',event=>{const key=event.target.closest('.quiz-key');if(key)pick(key.dataset.choice);});
  $('quizBack').addEventListener('click',()=>{if(!busy&&!expired&&index>0)go(index-1);});
  $('quizSkip').addEventListener('click',skip);
  stage('play');$('quizQuestion').focus({preventScroll:true});controls();
}
function paintReview() {
  imageRun++;
  $('quizBody').innerHTML=`<div class="quiz-review"><div class="quiz-review__head"><h3 id="quizQuestion" tabindex="-1">Five picks in.</h3><p class="quiz-hint">Change any of them now. Answers can’t be changed after the reveal.</p></div>
    <ol class="quiz-picks">${round.questions.map((question,i)=>{const choice=question.choices.find(choice=>choice.id===answers[i]?.choiceId);
      return `<li>${thumb(question)}<p>${choice?e(choice.title):answers[i]?.skippedReason==='image-unavailable'?'Image unavailable; skipped':'Skipped'}</p><button class="btn btn--ghost" type="button" data-change="${i}" aria-label="Change your pick for screenshot ${i+1}">Change</button></li>`;}).join('')}</ol>
    <div class="quiz-review__actions"><button class="btn btn--primary" id="quizNext" type="button">Reveal my score</button><button class="btn btn--ghost" id="quizBack" type="button"><span aria-hidden="true">←</span> Back</button></div></div>`;
  $('quizBody').querySelector('.quiz-picks').addEventListener('click',event=>{const button=event.target.closest('[data-change]');if(button&&!busy&&!expired)go(Number(button.dataset.change));});
  $('quizNext').addEventListener('click',save);
  $('quizBack').addEventListener('click',()=>{if(!busy&&!expired)go(4);});
  stage('play');$('quizQuestion').focus({preventScroll:true});controls();
}
async function save() {
  if(busy||expired||!reviewing())return;
  message('');busy=true;controls();
  try {
    const value=await request(`/quiz/rounds/${round.id}`,{method:'PUT',feedbackKey:editKey(),body:{answers}});
    if(!validResult(value))throw new Error('Your results could not be read. Try saving the round again.');
    result=value;saveFailed=false;document.dispatchEvent(new CustomEvent('quiz-completed'));paintResult();message('Round saved. Your guesses are included in the recognition counts.');
  } catch(error) {
    saveFailed=true;
    if([409,410,404].includes(error.status)){expired=true;$('quizFresh').hidden=false;}
    message(error.message);
  } finally{busy=false;controls();}
}
function paintResult() {
  imageRun++;
  const scoreLine=result.answered ? `You recognized <strong>${result.score} of ${result.answered}</strong> screenshots you answered.${result.answered<5?` ${5-result.answered} skipped.`:''}` : 'All five skipped. Meet the games below, or try another round.';
  $('quizBody').innerHTML=`<div class="quiz-reveal"><div class="quiz-score">${result.answered?`<p class="quiz-score__number" aria-hidden="true"><b>${result.score}</b><span>of ${result.answered}</span></p>`:''}<div><h3 id="quizResultTitle" tabindex="-1">${result.score===5?'Five for five.':result.score===0?'Five games to get to know.':`${result.score} right. A few new names to remember.`}</h3><p>${scoreLine}</p>
    <div class="quiz-score__actions"><button class="btn btn--primary" id="quizAgain" type="button">Play another five</button><a class="btn" href="/shuffle/">Shuffle the collection</a></div></div></div>
    <ol class="quiz-results">${result.results.map((r,i)=>`<li class="quiz-result" data-outcome="${r.correct?'right':r.choice?'missed':'skipped'}">${thumb(round.questions[i],r)}<span class="quiz-result__mark">${r.correct?'Right':r.choice?'Missed':'Skipped'}</span>
      <div class="quiz-result__text"><h4><a href="/browse/?game=${e(r.gameId)}">${e(r.title)}</a></h4><p>${r.correct?'You got it.':r.choice?`You picked ${e(r.choice)}.`:r.skippedReason==='image-unavailable'?'Image unavailable; skipped.':'Skipped.'}</p><p class="quiz-recognition">${r.recognition.attempts?`${r.recognition.correct} of ${r.recognition.attempts} community guesses recognized this game.`:'No guesses for this game yet.'}</p></div>
      <div class="quiz-result__actions"><a class="btn" href="${e(r.projectUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Try ${e(r.title)} (opens in a new tab)">Try it <span aria-hidden="true">↗</span></a><a class="btn btn--ghost" href="/browse/?game=${e(r.gameId)}" aria-label="${e(r.title)} on Playtrace">On Playtrace</a></div></li>`).join('')}</ol><p class="quiz-fine-print">These are screenshot guesses, not reviews or ratings. Counts include completed rounds and exclude skipped images.</p></div>`;
  $('quizAgain').addEventListener('click',fresh);stage('result');$('quizResultTitle').focus({preventScroll:true});
}
function reset() { clearTimeout(lockTimer);imageRun++;images.clear();round=null;roundId=null;result=null;answers=[];index=0;expired=false;saveFailed=false;$('quizFresh').hidden=true; }
function close() { clearTimeout(lockTimer);imageRun++;$('quizPanel').hidden=true;$('quizBody').replaceChildren();stage('intro');controls(); }
function fresh(){if(busy)return;reset();close();start();}
async function removeData() {
  if(busy||!editKey())return;busy=true;controls();
  try{
    await request('/quiz/rounds/mine',{method:'DELETE',feedbackKey:editKey()});
    reset();close();
    message('Your quiz answers from this browser have been removed from the counts.');$('quizStart').focus();
  }catch(error){message(error.message);}finally{busy=false;controls();}
}
function shortcut(event) {
  if(event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey||$('quizPanel').hidden||!round||result||reviewing())return;
  if(event.target.closest?.('input, textarea, select, dialog, [contenteditable]'))return;
  const choice=round.questions[index].choices['1234'.indexOf(event.key)];
  if(event.key.length===1&&choice)pick(choice.id);else if(event.key.toLowerCase()==='s')skip();
}
export function bindQuiz() {
  $('quizStart').addEventListener('click',start);$('quizFresh').addEventListener('click',fresh);
  $('quizClose').addEventListener('click',()=>{if(busy)return;close();message('');$('quizStart').focus();});
  $('quizConnectRetry').addEventListener('click',()=>{$('quizConnectRetry').hidden=true;loadInfo();});
  // Image errors do not bubble.
  $('quizBody').addEventListener('error',thumbFailed,true);
  document.addEventListener('keydown',shortcut);
  $('quizDelete').addEventListener('click',removeData);controls();loadInfo();
}
