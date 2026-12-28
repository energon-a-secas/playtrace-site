import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,rm,access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';
import { atomFeed } from '../scripts/landing-pages.mjs';
import { searchUpdates,submittedUrls,INDEXNOW_KEY } from '../scripts/search-updates.mjs';
import { gamePageTitle } from '../js/game-page-view.js';
import { fixtureCatalog,fixtureGame } from '../worker/tests/helpers.mjs';

const games=(count,change)=>Array.from({length:count},(_,i)=>{
  const id=`abc1${i}`,game=fixtureGame(),old=game.posts[0];
  game.id=`g_${id}`;game.posts=[{...old,id,url:old.url.replace(old.id,id)}];game.preview={...game.preview,sourceUrl:game.posts[0].url};delete game.redditScore;
  return {...game,...change};
});
test('genre and platform pages list their games, reach the sitemap and are linked from the home page',async()=>{
  const out=await mkdtemp(path.join(os.tmpdir(),'playtrace-landing-'));
  try{
    const list=games(6,{category:'puzzle',stage:'playable',platforms:['Browser'],projectUrl:'https://example.com/play'});list[0].title='A <b>bold</b> puzzle';
    await buildSite({catalog:fixtureCatalog(list),submitted:['https://playtrace.neorgon.com/'],out});
    const read=file=>readFile(path.join(out,file),'utf8');
    const page=await read('games/puzzle/index.html'),sitemap=await read('sitemap.xml');
    assert.match(page,/<h1>Puzzle games made with AI<\/h1>/);assert.match(page,/<strong>6<\/strong> projects/);assert.equal((page.match(/<h1\b/g)||[]).length,1);
    assert.match(page,/<header class="masthead index-masthead" data-genre="puzzle">/);assert.match(page,/href="\/css\/directory\.css\?v=/);
    assert.equal((page.match(/class="landing-card landing-card--lead"/g)||[]).length,1);assert.match(page,/href="\/shuffle\/"/);assert.match(page,/href="\/browse\/\?cat=puzzle"/);
    assert.match(page,/class="landing-doors"[\s\S]*href="\/games\/browser\/" data-field="teal"/);assert.doesNotMatch(page.slice(page.indexOf('class="landing-doors"')),/href="\/games\/puzzle\/"/);
    const directory=await read('games/index.html');
    assert.equal((directory.match(/<h1\b/g)||[]).length,1);assert.match(directory,/<h1>Community game directory<\/h1>/);assert.match(directory,/class="landing-doors"[\s\S]*href="\/games\/puzzle\/" data-genre="puzzle"/);
    assert.equal((directory.match(/<li data-genre="puzzle"><span class="directory-thumb">/g)||[]).length,6);assert.match(directory,/Page 1 of 1/);assert.match(directory,/rel="canonical" href="https:\/\/playtrace.neorgon.com\/games\/"/);
    assert.match(page,/A &lt;b&gt;bold&lt;\/b&gt; puzzle/);assert.equal((page.match(/href="\/games\/g_abc1\d\/"/g)||[]).length,6);
    assert.match(page,/rel="canonical" href="https:\/\/playtrace.neorgon.com\/games\/puzzle\/"/);assert.match(page,/"@type":"CollectionPage"/);
    assert.match(sitemap,/games\/puzzle\//);assert.match(sitemap,/games\/browser\//);
    await assert.rejects(access(path.join(out,'games/steam/index.html')));
    assert.match(await read('index.html'),/href="\/games\/puzzle\/"/);assert.match(await read('games/g_abc10/index.html'),/More Puzzle games made with AI/);
    assert.match(await read('feed.xml'),/<feed xmlns/);
    const updates=JSON.parse(await read('data/search-updates.json'));
    assert.ok(updates.urlList.includes('https://playtrace.neorgon.com/games/puzzle/'));assert.ok(!updates.urlList.includes('https://playtrace.neorgon.com/'));
    assert.equal(await read(`${INDEXNOW_KEY}.txt`),INDEXNOW_KEY);
  }finally{await rm(out,{recursive:true,force:true});}
});
test('search engines get every page once, then only new ones, and nothing when the live site is unreadable',async()=>{
  const urls=['https://playtrace.neorgon.com/','https://playtrace.neorgon.com/new/'];
  const live=async url=>url.includes('.txt?check=')?new Response(INDEXNOW_KEY):new Response('<urlset><url><loc>https://playtrace.neorgon.com/</loc></url></urlset>');
  assert.deepEqual(searchUpdates(urls,await submittedUrls(async()=>new Response('',{status:404}))).urlList,urls);
  assert.deepEqual(searchUpdates(urls,await submittedUrls(live)).urlList,[urls[1]]);
  assert.deepEqual(searchUpdates(urls,await submittedUrls(async()=>{throw new Error('down');})).urlList,[]);
  assert.deepEqual(searchUpdates(urls,await submittedUrls(async()=>new Response('',{status:503}))).urlList,[]);
});
test('page titles say what kind of game it is when there is room',()=>{
  const game=fixtureGame(),catalog=fixtureCatalog([game]);
  const title=change=>gamePageTitle({...game,title:'Etherfall',platforms:[],...change},catalog);
  assert.equal(title({category:'action',platforms:['Browser']}),'Etherfall: action browser game | Playtrace');
  assert.equal(title({category:'rpg'}),'Etherfall: RPG | Playtrace');
  assert.equal(title({category:'other'}),'Etherfall | Playtrace');
  assert.equal(title({category:'action',title:'x'.repeat(60)}),`${'x'.repeat(60)} | Playtrace`);
});
test('a character that XML forbids cannot break the feed',()=>{
  const [game]=games(1,{title:'Lantern \uffff\ufffe\u0001\ud800Keep 🚀',summary:'Fine'});
  const feed=atomFeed([game],'2026-10-10T12:00:00.000Z');
  assert.match(feed,/<title>Lantern Keep 🚀<\/title>/);assert.doesNotMatch(feed,/[\u0001\ufffe\uffff]|\p{Cs}/u);
});
