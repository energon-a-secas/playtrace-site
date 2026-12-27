import { makerLabel } from '../js/maker-submissions.js';
// Static pages for the ways people look for these games: by genre and by where
// they can be played. Plain HTML, so search engines read them without scripts.
import { escHtml as e } from '../js/utils.js';
import { categoryLabel, dateLabel, label, sourceOnlySummary } from '../js/collection.js';
import { previewUrl } from '../js/game-page-view.js';
import { playLink } from '../js/icons.js';
import { projectPath } from '../js/project-url.js';
import { linkBroken } from '../js/link-health.js';

const MINIMUM=5,LIMIT=60;
const origin='https://playtrace.neorgon.com';
const playable=game=>['playable','released'].includes(game.stage)&&Boolean(game.projectUrl)&&!linkBroken(game);
const places=[
  {id:'browser',name:'Browser games',title:'Browser games made with AI you can play now',matches:game=>playable(game)&&game.platforms.includes('Browser'),
    intro:'Playable in a web browser, with nothing to install.',browse:'/browse/?stage=playable'},
  {id:'steam',name:'On Steam',title:'AI-made games on Steam',matches:game=>game.distribution?.id==='steam'&&!linkBroken(game),
    intro:'Community games with a Steam store page, including demos and upcoming releases.',browse:'/browse/?platform=steam'},
  {id:'itch',name:'On itch.io',title:'AI-made games on itch.io',matches:game=>game.distribution?.id==='itch'&&!linkBroken(game),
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
const short=text=>text.length>180?`${text.slice(0,text.lastIndexOf(' ',180)>100?text.lastIndexOf(' ',180):180)}…`:text;
export function landingDescription(page){
  const ready=page.games.filter(playable).length;
  return `${page.title}: ${page.games.length} projects from r/aigamedev${ready&&ready<page.games.length?`, ${ready} with a playable build`:''}. See screenshots, makers and each project’s history.`;
}
export function landingContent(page,pages,catalog){
  const ready=page.games.filter(playable).length,shown=page.games.slice(0,LIMIT);
  const newest=page.games.reduce((max,game)=>game.updatedAt>max?game.updatedAt:max,'');
  const cards=shown.map((game,index)=>`<li>${previewUrl(game)?`<img src="${e(previewUrl(game))}" alt="" width="480" height="270" ${index<3?'':'loading="lazy" '}decoding="async" referrerpolicy="no-referrer">`:'<span class="landing-blank" aria-hidden="true"></span>'}
    <h2><a href="${projectPath(game)}">${e(game.title)}</a></h2><small>${e(makerLabel(game))} · ${e([page.genre?'':categoryLabel(game.category,catalog),label(game.stage),dateLabel(game.updatedAt)].filter(Boolean).join(' · '))}</small>
    ${sourceOnlySummary(game)?'':`<p>${e(short(game.summary))}</p>`}${playable(game)?playLink(game):''}</li>`).join('');
  return `<nav class="game-breadcrumb" aria-label="Breadcrumb"><a href="/games/">Game directory</a><span aria-hidden="true">/</span><span>${e(page.name)}</span></nav>
    <h1>${e(page.title)}</h1><p class="landing-intro">${page.games.length} projects${ready&&ready<page.games.length?`, ${ready} with a playable build`:''}. ${e(page.intro)} Latest update ${e(dateLabel(newest))}.</p>
    <ol class="landing-list">${cards}</ol>
    <p>${shown.length<page.games.length?`Showing ${shown.length} of ${page.games.length}. `:''}<a class="text-link" href="${e(page.browse)}">Search and filter the collection</a></p>${landingNav(pages,page.route)}`;
}
export function landingSchema(page){
  const url=origin+page.route;
  return {'@context':'https://schema.org','@graph':[
    {'@type':'CollectionPage','@id':url,url,name:page.title,description:landingDescription(page),mainEntity:{'@type':'ItemList',numberOfItems:Math.min(page.games.length,LIMIT),
      itemListElement:page.games.slice(0,LIMIT).map((game,index)=>({'@type':'ListItem',position:index+1,name:game.title,url:origin+projectPath(game)}))}},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Playtrace',item:origin+'/'},{'@type':'ListItem',position:2,name:'Games',item:origin+'/games/'},{'@type':'ListItem',position:3,name:page.name,item:url}]}]};
}
// Newest projects for feed readers and the services that follow feeds.
// XML forbids these characters even when escaped; one would break the whole feed.
const xmlSafe=value=>value.replace(/[^\t\n\r\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]/gu,'');
export function atomFeed(games,updated){
  const entries=games.slice(0,40).map(game=>`<entry><id>${origin}${projectPath(game)}</id><title>${e(game.title)}</title><link href="${origin}${projectPath(game)}"/><published>${game.firstSeenAt}</published><updated>${game.updatedAt}</updated><author><name>${e(makerLabel(game))}</name></author><summary>${e(short(game.summary))}</summary></entry>`).join('');
  return xmlSafe(`<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${origin}/</id><title>Playtrace: games made with AI</title><subtitle>New projects and updates from the r/aigamedev community</subtitle><link href="${origin}/"/><link rel="self" type="application/atom+xml" href="${origin}/feed.xml"/><updated>${updated}</updated>${entries}</feed>\n`);
}
