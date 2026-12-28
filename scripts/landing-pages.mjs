import { makerLabel } from '../js/maker-submissions.js';
// Static pages for the ways people look for these games: by genre and by where
// they can be played. Plain HTML, so search engines read them without scripts.
import { escHtml as e } from '../js/utils.js';
import { categoryLabel, dateLabel, label, sourceOnlySummary } from '../js/collection.js';
import { previewUrl } from '../js/game-page-view.js';
import { playLink } from '../js/icons.js';
import { projectPath } from '../js/project-url.js';
import { linkBroken } from '../js/link-health.js';

import { titleCard } from '../js/title-card.js';
import { traceLine } from '../js/trace-line.js';

const MINIMUM=5,LIMIT=60;
const origin='https://playtrace.neorgon.com';
const playable=game=>['playable','released'].includes(game.stage)&&Boolean(game.projectUrl)&&!linkBroken(game);
// A platform page opens on one of the stripe colours; a genre page on its genre's.
const places=[
  {id:'browser',field:'teal',name:'Browser games',title:'Browser games made with AI you can play now',matches:game=>playable(game)&&game.platforms.includes('Browser'),
    intro:'Playable in a web browser, with nothing to install.',browse:'/browse/?stage=playable'},
  {id:'steam',field:'tangerine',name:'On Steam',title:'AI-made games on Steam',matches:game=>game.distribution?.id==='steam'&&!linkBroken(game),
    intro:'Community games with a Steam store page, including demos and upcoming releases.',browse:'/browse/?platform=steam'},
  {id:'itch',field:'rose',name:'On itch.io',title:'AI-made games on itch.io',matches:game=>game.distribution?.id==='itch'&&!linkBroken(game),
    intro:'Community games published on itch.io, many of them playable in the browser.',browse:'/browse/?platform=itch'},
];
const nouns={rpg:'RPGs',action:'Action games',adventure:'Adventure games',arcade:'Arcade games',clicker:'Clicker and idle games',puzzle:'Puzzle games',simulation:'Simulation games',strategy:'Strategy games','card-game':'Card games',platformer:'Platformers',survival:'Survival games',racing:'Racing games',horror:'Horror games',sports:'Sports games',rhythm:'Rhythm games','party-game':'Party games','board-game':'Board games',educational:'Educational games','social-deduction':'Social deduction games','creature-collector':'Creature collectors'};

export function landingPages(catalog){
  const genres=catalog.categories.filter(category=>category.id!=='other').map(category=>{
    const name=nouns[category.id]||`${categoryLabel(category.id,catalog)} games`;
    return {id:category.id,genre:category.id,name,title:`${name} made with AI`,matches:game=>game.category===category.id,
      intro:'Shared by their makers on r/aigamedev.',browse:`/browse/?cat=${encodeURIComponent(category.id)}`};
  });
  // Playable games first: a visitor from a search wants something to open.
  return [...places,...genres].map(page=>({...page,route:`/games/${page.id}/`,
    games:catalog.games.filter(page.matches).sort((a,b)=>Number(playable(b))-Number(playable(a))||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id))}))
    .filter(page=>page.games.length>=MINIMUM&&/^[a-z][a-z0-9-]*$/.test(page.id)&&!/^page-\d+$/.test(page.id));
}
export function landingNav(pages,current=''){
  return pages.length?`<nav class="landing-nav" aria-label="Games by genre and platform"><ul>${pages.map(page=>`<li><a href="${page.route}"${page.route===current?' aria-current="page"':''}>${e(page.name)}</a></li>`).join('')}</ul></nav>`:'';
}
const field=page=>page.genre?`data-genre="${e(page.genre)}"`:`data-field="${e(page.field)}"`;
const count=number=>number.toLocaleString('en-US');
// The same links as landingNav, as doors in each page's own colour. The page
// being read is left out.
export function landingDoors(pages,current=''){
  const doors=pages.filter(page=>page.route!==current);
  return doors.length?`<nav class="landing-doors" aria-label="Games by genre and platform"><ul>${doors.map(page=>`<li><a href="${page.route}" ${field(page)}><strong>${e(page.name)}</strong><small>${count(page.games.length)} projects</small></a></li>`).join('')}</ul></nav>`:'';
}
// The site's stripes, drawn inline so they can take the colours of any field.
const stripes=`<svg class="index-stripes" viewBox="0 0 3200 400" aria-hidden="true" focusable="false">${[[41,2983.8,2715.8],[67,2994.6,2726.6],[93,3005.4,2737.4],[119,3016.2,2748.2]].map(([y,from,to])=>`<path d="M3200 ${y}H${from}L${to} ${y+268}H0"/>`).join('')}</svg>`;
const short=text=>text.length>180?`${text.slice(0,text.lastIndexOf(' ',180)>100?text.lastIndexOf(' ',180):180)}…`:text;
export function landingDescription(page){
  const ready=page.games.filter(playable).length;
  return `${page.title}: ${page.games.length} projects from r/aigamedev${ready&&ready<page.games.length?`, ${ready} with a playable build`:''}. See screenshots, makers and each project’s history.`;
}
// The first two playable games with artwork lead the page, large. The second
// takes the sixth place, on the right, so it needs four cards after it to fill the left.
function arranged(page){
  const shown=page.games.slice(0,LIMIT),leads=shown.filter(game=>playable(game)&&previewUrl(game)).slice(0,shown.length>=10?2:1);
  const rest=shown.filter(game=>!leads.includes(game));
  return {leads,shown:leads.length?[leads[0],...rest.slice(0,4),...leads.slice(1),...rest.slice(4)]:shown};
}
function card(game,index,page,catalog,lead){
  const posts=game.posts.length,meta=[page.genre?'':categoryLabel(game.category,catalog),label(game.stage),dateLabel(game.updatedAt)].filter(Boolean).join(' · ');
  return `<li class="landing-card${lead?' landing-card--lead':''}" data-genre="${e(game.category)}"><div class="landing-card__art">${previewUrl(game)?`<img src="${e(previewUrl(game))}" alt="" width="480" height="270" ${index<3?'':'loading="lazy" '}decoding="async" referrerpolicy="no-referrer">`:titleCard(game)}</div>
    <div class="landing-card__body"><h2><a href="${projectPath(game)}">${e(game.title)}</a></h2><small>${e(makerLabel(game))} · ${e(meta)}</small>
    ${sourceOnlySummary(game)?'':`<p>${e(short(game.summary))}</p>`}${posts>1?`<span class="landing-card__trace">${traceLine(game,{width:120,minDays:1})}<span aria-hidden="true">${posts} posts</span></span>`:''}${playable(game)?playLink(game):''}</div></li>`;
}
export function landingContent(page,pages,catalog){
  const ready=page.games.filter(playable).length,traced=page.games.filter(game=>game.posts.length>1).length,{shown,leads}=arranged(page);
  const newest=page.games.reduce((max,game)=>game.updatedAt>max?game.updatedAt:max,'');
  const cards=shown.map((game,index)=>card(game,index,page,catalog,leads.includes(game))).join('');
  const counts=[[page.games.length,'projects'],ready&&ready<page.games.length?[ready,'with a playable build']:null,traced?[traced,'with follow-up posts']:null].filter(Boolean);
  return `<header class="masthead index-masthead" ${field(page)}>${stripes}<div class="masthead__inner">
    <nav class="index-crumb" aria-label="Breadcrumb"><a href="/games/">Game directory</a><span aria-hidden="true">/</span><span>${e(page.name)}</span></nav>
    <h1>${e(page.title)}</h1><ul class="index-counts">${counts.map(([number,text])=>`<li><strong>${count(number)}</strong> ${text}</li>`).join('')}</ul>
    <p class="landing-intro">${e(page.intro)} Latest update ${e(dateLabel(newest))}.</p>
    <p class="index-actions"><a class="btn" href="${e(page.browse)}">Filter in Browse</a><a class="btn btn--ghost" href="/shuffle/">Shuffle a game</a></p></div></header>
    <div class="index-body"><ol class="landing-list">${cards}</ol>
    <p class="landing-more">${shown.length<page.games.length?`Showing ${shown.length} of ${page.games.length}. `:''}<a class="text-link" href="${e(page.browse)}">Search and filter the collection</a></p>
    <section class="index-section"><h2>More ways in</h2>${landingDoors(pages,page.route)}</section></div>`;
}
export function landingSchema(page){
  const url=origin+page.route;
  return {'@context':'https://schema.org','@graph':[
    {'@type':'CollectionPage','@id':url,url,name:page.title,description:landingDescription(page),mainEntity:{'@type':'ItemList',numberOfItems:Math.min(page.games.length,LIMIT),
      itemListElement:arranged(page).shown.map((game,index)=>({'@type':'ListItem',position:index+1,name:game.title,url:origin+projectPath(game)}))}},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Playtrace',item:origin+'/'},{'@type':'ListItem',position:2,name:'Games',item:origin+'/games/'},{'@type':'ListItem',position:3,name:page.name,item:url}]}]};
}
// Newest projects for feed readers and the services that follow feeds.
// XML forbids these characters even when escaped; one would break the whole feed.
const xmlSafe=value=>value.replace(/[^\t\n\r\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]/gu,'');
export function atomFeed(games,updated){
  const entries=games.slice(0,40).map(game=>`<entry><id>${origin}${projectPath(game)}</id><title>${e(game.title)}</title><link href="${origin}${projectPath(game)}"/><published>${game.firstSeenAt}</published><updated>${game.updatedAt}</updated><author><name>${e(makerLabel(game))}</name></author><summary>${e(short(game.summary))}</summary></entry>`).join('');
  return xmlSafe(`<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${origin}/</id><title>Playtrace: games made with AI</title><subtitle>New projects and updates from the r/aigamedev community</subtitle><link href="${origin}/"/><link rel="self" type="application/atom+xml" href="${origin}/feed.xml"/><updated>${updated}</updated>${entries}</feed>\n`);
}
