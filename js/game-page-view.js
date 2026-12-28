import { makerLabel, directGame, directPost } from './maker-submissions.js';
import { escHtml as e } from './utils.js';
import { categoryLabel, dateLabel, label, sourceHeadline, sourceOnlySummary, money } from './collection.js';
import { icon, playLink, relatedSteamLink } from './icons.js';
import { verifiedSteamDemo } from './steam-demo.js';
import { projectPath } from './project-url.js';
import { linkBroken } from './link-health.js';
import { linkCheckMarkup } from './link-check-view.js';
import { traceLine } from './trace-line.js';

export const previewUrl = game => game.preview.posterUrl || (game.preview.kind === 'image' ? game.preview.url : null);
// "Etherfall: action browser game" says what the page is in a result list.
export function gamePageTitle(game,catalog) {
  const kind=[game.category==='other'?'':categoryLabel(game.category,catalog),game.platforms.includes('Browser')?'browser':''].filter(Boolean).join(' ').replace(/ game\b/i,'');
  const phrase=kind==='RPG'?kind:`${kind.replace(/^(?!RPG)./,letter=>letter.toLowerCase())} game`;
  const title=`${game.title}: ${phrase} | Playtrace`;
  return kind&&title.length<=65?title:`${game.title} | Playtrace`;
}
export function gameDescription(game) {
  const description = !sourceOnlySummary(game) && game.summary?.trim();
  return (description || `${game.title}, shared by ${makerLabel(game)}. Explore its screenshots, development history and player feedback on Playtrace.`).replace(/\s+/g,' ').slice(0,170);
}
export function gameStructuredData(game,catalog) {
  const url=`https://playtrace.neorgon.com${projectPath(game)}`,image=previewUrl(game);
  return {'@context':'https://schema.org','@graph':[
    {'@type':'WebPage','@id':url,url,name:gamePageTitle(game,catalog),description:gameDescription(game),mainEntity:{'@id':url+'#game'},breadcrumb:{'@id':url+'#breadcrumbs'}},
    {'@type':'VideoGame','@id':url+'#game',name:game.title,url,description:gameDescription(game),...(image?{image}:{}),
      ...(game.category!=='other'?{genre:categoryLabel(game.category,catalog)}:{}),...(game.platforms.length?{operatingSystem:game.platforms}:{}),
      ...(game.projectUrl?{sameAs:[game.projectUrl]}:{}),subjectOf:game.posts.filter(post=>!directPost(post.id)).map(post=>({'@type':'SocialMediaPosting',url:post.url,headline:post.title,datePublished:post.createdAt,author:{'@type':'Person',name:`u/${game.author.name}`,url:game.author.url}}))},
    {'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:[{'@type':'ListItem',position:1,name:'Playtrace',item:'https://playtrace.neorgon.com/'},{'@type':'ListItem',position:2,name:'Games',item:'https://playtrace.neorgon.com/games/'},{'@type':'ListItem',position:3,name:game.title,item:url}]}
  ]};
}
function storeFacts(game,catalog) {
  const steam=game.steam,itch=game.availability?.provider==='itch'&&game.availability.metadataVersion===2?game.availability:null;
  const facts=[['Genre',game.category==='other'?(steam?.genres||itch?.genres||[]).join(', '):categoryLabel(game.category,catalog)],['Runs on',game.platforms.join(', ')]];
  if(steam){
    facts.push(['Build',steam.type==='demo'?'Demo':steam.releaseKind==='early-access'?'Early Access':steam.state==='coming-soon'?verifiedSteamDemo(steam)?'Demo available · full game coming soon':'Coming soon':'Full game']);
    if(steam.type!=='demo'&&Date.now()-Date.parse(steam.checkedAt)<36*3600000&&steam.priceCents!==null)facts.push(['US store price',steam.isFree?'Free to play':`${money(steam.priceCents)} USD`]);
    if(steam.releaseDateLabel)facts.push([steam.state==='coming-soon'?'Expected release':'Store release',steam.releaseDateLabel]);
    facts.push(['Store checked',dateLabel(steam.checkedAt)]);
  }
  if(itch){
    for(const [name,key]of [['Made with','engines'],['Inputs','inputs'],['Languages','languages'],['AI disclosure','aiDisclosure']])facts.push([name,itch[key]?.join(', ')]);
    facts.push(['Creator status',itch.releaseStatus],['Listing checked',dateLabel(itch.storeCheckedAt)]);
  }
  return `<dl class="game-page-facts">${facts.filter(([,value])=>value).map(([name,value])=>`<div><dt>${e(name)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>${relatedSteamLink(steam)}`;
}
// Three stripes run along the hero's foot, turn 45° and leave at the right,
// keeping their width through the bend. The history rail ends in the same turn.
const stripes=(x,y,width,run,rise)=>[0,1,2].map(k=>`<path d="M${-run} ${y-k*width}H${(x-k*width*.414).toFixed(1)}l${rise} ${-rise}"/>`).join('');
const heroStripes=`<svg class="game-hero__stripes" viewBox="0 0 900 520" aria-hidden="true">${stripes(380,498,18,3000,640)}</svg>`;
const railBend=`<svg class="game-history-bend" viewBox="0 0 44 40" aria-hidden="true">${[0,1,2].map(k=>`<path d="M${2+k*4} 40V${(26+k*4*.414).toFixed(1)}l30 -30"/>`).join('')}</svg>`;
const arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export function gamePageContent(game,catalog) {
  const image=previewUrl(game),posts=[...game.posts].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),latest=posts[0],headline=sourceHeadline(game);
  const assets=[...(game.steam?.screenshots||[]).map(url=>({url,source:game.steam.url,label:'Steam store'})),...(game.availability?.screenshots||[]).map(url=>({url,source:game.availability.sourceUrl,label:'itch.io listing'})),...game.posts.flatMap(post=>(post.assets||[]).filter(asset=>asset.kind==='image').map(asset=>({url:asset.url,source:post.url,label:'Original post'})))];
  const seen=new Set(),shots=assets.filter(asset=>asset.url!==image&&!seen.has(asset.url)&&seen.add(asset.url)).slice(0,8);
  const summary=game.summary&&!sourceOnlySummary(game)?game.summary:'',play=playLink(game),trace=traceLine(game,{width:480,height:56});
  const size=game.title.length>60?' data-size="xlong"':game.title.length>26?' data-size="long"':'';
  return `<article class="game-page-record" data-genre="${e(game.category)}" aria-labelledby="gameTitle">
    <header class="game-hero"${image?'':' data-card'}${size}>${heroStripes}<div class="game-hero__inner">
      <nav class="game-breadcrumb" aria-label="Breadcrumb"><a href="/browse/">Browse games</a><span aria-hidden="true">/</span><span>${e(game.title)}</span></nav>
      ${image?`<div class="game-page-art"><img src="${e(image)}" alt="${e(game.preview.alt||game.title)}" width="1280" height="720" fetchpriority="high" decoding="async" referrerpolicy="no-referrer"></div>`:''}
      <div class="game-hero__copy">
        <div class="game-page-meta"><a class="genre-chip" href="/browse/?cat=${encodeURIComponent(game.category)}">${e(categoryLabel(game.category,catalog))}</a><span>${e(label(game.stage))}</span></div>
        <h1 id="gameTitle">${e(game.title)}</h1>${headline?`<p class="project-headline">${e(headline)}</p>`:''}
        <p class="game-page-credit">Shared by <a href="/browse/?author=${encodeURIComponent(game.author.name)}">${e(makerLabel(game))}</a> · <time datetime="${game.updatedAt}">${e(dateLabel(game.updatedAt))}</time></p>
        <div class="game-hero__actions">${play?`<span class="game-hero__play">${play}</span>`:''}<nav class="game-page-shortcuts" aria-label="Project actions"><button class="project-icon favorite-star" id="pageFavorite" type="button" aria-pressed="false" aria-label="Save to favorites" title="Save to favorites">${icon('star')}</button>${directGame(game.id)?'':`<a class="project-icon brand-action" data-brand="reddit" href="${e(latest.url)}" target="_blank" rel="noopener noreferrer" aria-label="Latest Reddit post" title="Latest Reddit post">${icon('reddit')}</a>`}<button class="project-icon" id="pageShare" type="button" title="Copy project link" aria-label="Copy project link">${arrow('m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m4 2 1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0')}</button><a class="project-icon" href="/browse/?game=${game.id}&change=1" aria-label="Request a change" title="Request a change"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.01"/></svg></a><a id="pageEdit" class="project-icon" href="/browse/?game=${game.id}&edit=1" aria-label="Edit entry" title="Edit entry" hidden>${icon('edit')}</a></nav></div>
        <p id="gameActionMessage" class="field__hint" role="status"></p>
      </div></div></header>
    <div class="game-page-body">
      <section class="game-page-about"${summary?'':' data-facts-only'} aria-label="About this game">
        ${summary?`<p class="game-page-description">${e(summary)}</p>`:''}
        <aside class="game-page-side" aria-label="Rating and facts"><div id="ratingControl" class="rating-control"></div>
          ${linkBroken(game)?'<p class="link-health-note">The project link needs attention. Its source history is still available below.</p>':''}
          ${storeFacts(game,catalog)}
          <div id="pageLinkChecks">${linkCheckMarkup(game)}</div>
          ${game.repositoryUrl?`<p><a class="text-link" href="${e(game.repositoryUrl)}" target="_blank" rel="noopener noreferrer">${icon('github')} Source code ↗</a></p>`:''}</aside>
      </section>
      ${shots.length?`<section class="game-page-gallery" aria-labelledby="gameShotsTitle"><div class="game-section-head"><h2 id="gameShotsTitle">Screenshots</h2><span>${shots.length}</span></div><ul class="game-shots" data-count="${shots.length}">${shots.map((shot,index)=>`<li><a href="${e(shot.url)}" data-shot data-source="${e(shot.source)}" data-label="${e(shot.label)}" target="_blank" rel="noopener noreferrer" aria-label="Screenshot ${index+1} of ${shots.length}, from the ${e(shot.label.toLowerCase().replace('steam','Steam'))}"><img src="${e(shot.url)}" alt="Screenshot of ${e(game.title)}" loading="lazy" decoding="async" width="640" height="360" referrerpolicy="no-referrer"></a></li>`).join('')}</ul>
        <dialog class="game-shot-viewer" id="shotViewer" aria-label="Screenshots of ${e(game.title)}"><img id="shotImage" alt="" referrerpolicy="no-referrer"><div class="game-shot-viewer__bar"><button type="button" id="shotPrev" aria-label="Previous screenshot">${arrow('m15 5-7 7 7 7')}</button><span id="shotCount" aria-live="polite"></span><button type="button" id="shotNext" aria-label="Next screenshot">${arrow('m9 5 7 7-7 7')}</button><a id="shotSource" href="${e(shots[0].source)}" target="_blank" rel="noopener noreferrer"></a><form method="dialog"><button aria-label="Close screenshots">${arrow('M6 6l12 12M18 6 6 18')}</button></form></div></dialog></section>`:''}
      <section class="game-page-history" aria-labelledby="gameHistoryTitle"><div class="game-section-head"><h2 id="gameHistoryTitle">Project history</h2><span>${posts.length} source ${posts.length===1?'post':'posts'}</span></div>
        ${trace?`<div class="game-history-trace">${trace}<p><span>First post <time datetime="${posts.at(-1).createdAt}">${e(dateLabel(posts.at(-1).createdAt))}</time></span><span>Latest <time datetime="${latest.createdAt}">${e(dateLabel(latest.createdAt))}</time></span></p></div>`:''}
        ${railBend}<ol class="timeline">${posts.map(post=>`<li><div class="timeline__date"><time datetime="${post.createdAt}">${e(dateLabel(post.createdAt))}</time><span>${e(label(post.kind))}</span></div><h3><a href="${e(post.url)}" target="_blank" rel="noopener noreferrer">${e(post.title)} ↗</a></h3>${post.excerpt?`<p>${e(post.excerpt)}</p>`:''}</li>`).join('')}</ol></section>
      <section id="pageReview" class="published-review" hidden></section>
      <p class="game-page-provenance">A community listing with links to its sources. ${game.reviewStatus==='reviewed'?'Editorially reviewed.':'Source-described; details may need review.'} <a href="/about/">About the index</a></p>
    </div>
    ${play?`<div class="game-play-bar"><strong>${e(game.title)}</strong>${play}</div>`:''}</article>`;
}
