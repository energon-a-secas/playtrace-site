// Home below the weekly wall, written at build time from the catalogue: it
// costs visitors no API reads and reads without scripts.
import { escHtml as e } from '../js/utils.js';
import { makerLabel } from '../js/maker-submissions.js';
import { categoryLabel, dateLabel } from '../js/collection.js';
import { previewUrl } from '../js/game-page-view.js';
import { projectPath } from '../js/project-url.js';
import { titleCard } from '../js/title-card.js';
import { traceLine } from '../js/trace-line.js';

const RAIL=12,RAIL_MINIMUM=4,TRACES=5,TITLE=60;
const newest=(a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id);
const count=value=>value.toLocaleString('en-US');
// The wrapper carries what js/home-rail.js needs to draw a title card if the image fails.
const art=(game,width,height)=>`<span class="card-art" data-genre="${e(game.category)}" data-id="${e(game.id)}" data-title="${e(game.title)}">${previewUrl(game)
  ?`<img src="${e(previewUrl(game))}" alt="" width="${width}" height="${height}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:titleCard(game)}</span>`;
const arrow=d=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true"><path d="${d}"/></svg>`;

// Newest first, with or without artwork. `decent` keeps out raw post headlines
// standing in for a game's name; a short rail is better than a padded one.
export function railGames(games,{decent=()=>true,skip=[]}={}){
  const shown=new Set(skip);
  return games.filter(game=>!shown.has(game.id)&&game.title.length<=TITLE&&decent(game)).sort(newest).slice(0,RAIL);
}
export function tracedGames(games){
  return games.filter(game=>game.title.length<=TITLE&&traceLine(game)).sort((a,b)=>b.posts.length-a.posts.length||newest(a,b)).slice(0,TRACES);
}
function rail(games,total,catalog){
  if(games.length<RAIL_MINIMUM)return '';
  const cards=games.map(game=>`<li><a class="rail-card" href="${projectPath(game)}">${art(game,480,300)}<h3>${e(game.title)}</h3><span class="rail-card__meta">${e(makerLabel(game))}</span><span class="rail-card__meta">${e([game.category==='other'?'':categoryLabel(game.category,catalog),dateLabel(game.updatedAt)].filter(Boolean).join(' · '))}</span></a></li>`).join('');
  return `<section class="home-band home-rail" aria-labelledby="railTitle">
    <div class="home-band__head"><h2 id="railTitle">Just updated</h2><div class="rail-nav" hidden><button type="button" data-rail="-1" aria-label="Previous projects">${arrow('M14 5l-7 7 7 7')}</button><button type="button" data-rail="1" aria-label="Next projects">${arrow('M10 5l7 7-7 7')}</button></div></div>
    <ol class="rail" aria-labelledby="railTitle">${cards}<li class="rail-more"><a href="/browse/"><strong>${count(total)}</strong><span>projects in the collection</span><span class="rail-more__go">Browse them all ${arrow('M10 5l7 7-7 7')}</span></a></li></ol>
  </section>`;
}
function traces(games){
  if(games.length<2)return '';
  const rows=games.map((game,index)=>{
    const times=game.posts.map(post=>post.createdAt).filter(value=>Number.isFinite(Date.parse(value))).sort();
    return `<li${index?'':' class="trace-lead"'}><a class="trace-row" href="${projectPath(game)}">${index?'':art(game,640,360)}
      <div class="trace-row__name"><h3>${e(game.title)}</h3><span>${e(makerLabel(game))}</span></div>
      <span class="trace-row__line">${traceLine(game,index?{width:360,height:40}:{width:360,height:110})}<span class="trace-row__dates"><time datetime="${e(times[0])}">${e(dateLabel(times[0]))}</time><time datetime="${e(times.at(-1))}">${e(dateLabel(times.at(-1)))}</time></span></span>
      <span class="trace-row__count" aria-hidden="true"><b>${times.length}</b> posts</span></a></li>`;
  }).join('');
  return `<section class="home-band home-traces" aria-labelledby="tracesTitle">
    <div class="home-band__head"><h2 id="tracesTitle">Longest traces</h2><p>Every post a maker shares about a game joins its history. Each step on a line is one of them.</p></div>
    <ol class="trace-list">${rows}</ol>
  </section>`;
}
function doors(landings){
  const genres=landings.filter(page=>page.genre).sort((a,b)=>b.games.length-a.games.length||a.name.localeCompare(b.name)),places=landings.filter(page=>!page.genre);
  if(!landings.length)return '';
  return `<section class="home-band home-doors" aria-labelledby="doorsTitle">
    <div class="home-band__head"><h2 id="doorsTitle">${genres.length?'Pick a genre':'Where to play'}</h2></div>
    <nav aria-label="Games by genre and platform">${genres.length?`<ul class="door-grid">${genres.map(page=>`<li><a class="door" data-genre="${e(page.genre)}" href="${page.route}"><span class="door__count">${count(page.games.length)}</span> <span class="door__name">${e(page.name)}</span></a></li>`).join('')}</ul>`:''}
    ${places.length?`<ul class="door-places">${places.map(page=>`<li><a href="${page.route}"><strong>${e(page.name)}</strong> <span>${count(page.games.length)} projects</span></a></li>`).join('')}</ul>`:''}</nav>
  </section>`;
}
export function homeSections({catalog,landings=[],decent,skip}){
  return rail(railGames(catalog.games,{decent,skip}),catalog.games.length,catalog)+traces(tracedGames(catalog.games))+doors(landings);
}
