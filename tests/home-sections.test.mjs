import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSite,indexable } from '../scripts/build-site.mjs';
import { homeSections,railGames,tracedGames } from '../scripts/home-sections.mjs';
import { landingPages } from '../scripts/landing-pages.mjs';
import { fixtureCatalog,fixtureGame } from '../worker/tests/helpers.mjs';

const day=index=>`2026-10-${String(index+1).padStart(2,'0')}T10:00:00.000Z`;
const game=(index,change={})=>{
  const id=`abc1${index}`,base=fixtureGame(),old=base.posts[0];
  return {...base,id:`g_${id}`,title:`Game number ${index}`,updatedAt:day(index),firstSeenAt:day(index),
    posts:[{...old,id,url:old.url.replace(old.id,id),createdAt:day(index)}],preview:{...base.preview,sourceUrl:old.url.replace(old.id,id)},...change};
};
const history=(item,count)=>({...item,firstSeenAt:day(0),updatedAt:day(count-1),posts:Array.from({length:count},(_,i)=>{const post=item.posts[0],id=`${post.id}x${i}`;return {...post,id,url:post.url.replace(post.id,id),createdAt:day(i)};}),preview:{...item.preview,sourceUrl:item.posts[0].url.replace(item.posts[0].id,`${item.posts[0].id}x0`)}});

test('the rail is newest first, skips the weekly picks and weak titles, and keeps projects without artwork',()=>{
  const games=Array.from({length:16},(_,i)=>game(i));
  games[15].title='A raw post headline that goes on far too long to be the name of any game at all';
  games[13].preview={...games[13].preview,kind:'none',url:null};
  const rail=railGames(games,{decent:item=>item.id!=='g_abc112',skip:['g_abc114']});
  assert.deepEqual(rail.map(item=>item.id).slice(0,3),['g_abc113','g_abc111','g_abc110']);assert.equal(rail.length,12);
  const html=homeSections({catalog:fixtureCatalog(games),skip:['g_abc114'],decent:item=>item.id!=='g_abc112'});
  assert.equal((html.match(/class="rail-card"/g)||[]).length,12);
  assert.match(html,/href="\/games\/g_abc113\/"><span class="card-art" data-genre="puzzle"[^>]*><span class="title-card"/);
  assert.match(html,/<img src="https:\/\/preview\.redd\.it\/test\.png" alt="" width="480" height="300" loading="lazy"/);
  assert.match(html,/<strong>16<\/strong><span>projects in the collection/);assert.match(html,/class="rail-nav" hidden/);
  assert.doesNotMatch(html,/g_abc114|g_abc112|raw post headline/);
  assert.equal(homeSections({catalog:fixtureCatalog(games.slice(0,3))}),'');
});
test('longest traces rank projects by their source posts and draw each history',()=>{
  const games=[game(0),history(game(1),3),history(game(2),6),history(game(3),2),game(4)];
  assert.deepEqual(tracedGames(games).map(item=>item.id),['g_abc12','g_abc11','g_abc13']);
  const html=homeSections({catalog:fixtureCatalog(games)});
  assert.match(html,/<li class="trace-lead"><a class="trace-row" href="\/games\/g_abc12\/">/);
  assert.match(html,/aria-label="6 posts over 5 days"/);assert.match(html,/<b>6<\/b> posts/);assert.match(html,/<time datetime="2026-10-01T10:00:00.000Z">Oct 1, 2026<\/time>/);
  assert.equal((html.match(/class="trace-row"/g)||[]).length,3);assert.equal((html.match(/class="trace" viewBox/g)||[]).length,3);
  assert.doesNotMatch(homeSections({catalog:fixtureCatalog([history(game(1),3),game(2)])}),/home-traces/);
});
test('genre doors carry real counts and every landing page link, with strangers’ text escaped',()=>{
  const games=[...Array.from({length:7},(_,i)=>game(i,{category:'puzzle',stage:'playable',platforms:['Browser'],projectUrl:'https://example.com/play'})),
    ...Array.from({length:5},(_,i)=>game(i+7,{category:'horror'}))];
  games[0].title='A <b>bold</b> puzzle';games[0].author={...games[0].author,name:'Maker"><script>'};
  const catalog={...fixtureCatalog(games),categories:[{id:'horror',label:'Horror'},{id:'puzzle',label:'Puzzle'},{id:'other',label:'Other'}]};
  const landings=landingPages(catalog),html=homeSections({catalog,landings});
  for(const page of landings)assert.ok(html.includes(`href="${page.route}"`),page.route);
  assert.ok(landings.some(page=>page.id==='browser'));
  assert.match(html,/data-genre="puzzle" href="\/games\/puzzle\/"><span class="door__count">7<\/span> <span class="door__name">Puzzle games<\/span>/);
  assert.ok(html.indexOf('/games/puzzle/')<html.indexOf('/games/horror/'));
  assert.match(html,/<strong>Browser games<\/strong> <span>7 projects<\/span>/);
  assert.match(html,/A &lt;b&gt;bold&lt;\/b&gt; puzzle/);assert.doesNotMatch(html,/<b>bold|<script>/);
});
test('the published home page has its sections without scripts and keeps the wall and actions',async()=>{
  const out=await mkdtemp(path.join(os.tmpdir(),'playtrace-home-'));
  try{
    const games=Array.from({length:8},(_,i)=>game(i,{summary:'A puzzle about folding paper cranes until the room is full.',reviewStatus:'reviewed'}));
    games[2]=history(games[2],3);games[5]=history(games[5],2);
    assert.ok(games.every(indexable));
    await buildSite({catalog:fixtureCatalog(games),highlights:{week:'2026-10-05',items:[{game:{id:'g_abc17'},basis:'community'}]},submitted:[],out});
    const html=await readFile(path.join(out,'index.html'),'utf8'),main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
    assert.doesNotMatch(html,/<!-- home-sections -->/);
    const order=['id="weeklyHighlights"','id="homeStatement"','id="railTitle"','id="tracesTitle"','id="doorsTitle"','id="makersTitle"'].map(mark=>main.indexOf(mark));
    assert.ok(order.every((at,i)=>at>0&&(!i||at>order[i-1])),String(order));
    assert.match(main,/data-highlight-id="g_abc17"/);assert.equal((main.match(/class="rail-card" href="\/games\/g_abc17\/"/g)||[]).length,0);
    assert.equal((main.match(/class="rail-card"/g)||[]).length,7);
    for(const route of ['/browse/','/shuffle/','/submit/','/insights/','/games/puzzle/'])assert.ok(main.includes(`href="${route}"`),route);
    assert.match(main,/id="editHighlights"[^>]*hidden/);assert.doesNotMatch(main,/<script|onerror=|onclick=/);
  }finally{await rm(out,{recursive:true,force:true});}
});
