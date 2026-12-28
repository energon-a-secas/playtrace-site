import { makerLabel } from '../js/maker-submissions.js';
import { readFile, writeFile, appendFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateCatalog, categoryLabel } from '../js/collection.js';
import { titleCard } from '../js/title-card.js';
import { escHtml as e } from '../js/utils.js';
import { gamePageContent, gameDescription, gamePageTitle, gameStructuredData, previewUrl } from '../js/game-page-view.js';
import { compactCatalog, searchText } from '../js/catalog-compact.js';
import { shufflePool } from './shuffle-pool.mjs';
import { landingPages, landingNav, landingDoors, landingContent, landingDescription, landingSchema, atomFeed } from './landing-pages.mjs';
import { searchUpdates, submittedUrls, INDEXNOW_KEY } from './search-updates.mjs';
import { homeSections } from './home-sections.mjs';
import { projectPath } from '../js/project-url.js';
import { label, dateLabel } from '../js/collection.js';
import { highlightPanels, highlightImageHints } from '../js/highlight-view.js';
import { collectInsightPages } from '../js/insight-snapshot.js';
import { buildWeeklyBrief, fetchPreviousInsights } from './weekly-brief.mjs';
import { weeklyBriefView } from '../js/weekly-brief-view.js';
import { ApiUnavailable, retryingFetch, unavailableStatus, deployedSources } from './publish-sources.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const origin='https://playtrace.neorgon.com',api='https://playtrace-api.neorgon.workers.dev/api/v1';
export const pageRoutes={'browse.html':'/browse/','research.html':'/feedback/','insights.html':'/insights/','about.html':'/about/','admin.html':'/admin/','submit.html':'/submit/','quiz.html':'/quiz/','profile.html':'/favorites/','shuffle.html':'/shuffle/'};
const jsonScript=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
async function versionAssets(out){
  const hash=createHash('sha256');
  const files=[];
  for(const dir of ['js','css'])for(const file of (await readdir(path.join(out,dir))).sort()){
    if(!/\.(js|css)$/.test(file))continue;
    const name=path.join(out,dir,file),source=await readFile(name,'utf8');hash.update(dir+'/'+file+'\n'+source);files.push({name,source});
  }
  const version=hash.digest('hex').slice(0,12);
  for(const file of files)if(file.name.endsWith('.js'))await writeFile(file.name,file.source.replace(/((?:from\s*|import\s*)['"])(\.{1,2}\/[^'"?]+\.js)(['"])/g,`$1$2?v=${version}$3`));
  async function stamp(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())await stamp(file);
      else if(entry.name.endsWith('.html')){
        const html=await readFile(file,'utf8');
        await writeFile(file,html.replace(/\b(src|href)="((?:\/|\.\/)?(?:js|css)\/[^"?]+\.(?:js|css))"/g,`$1="$2?v=${version}"`));
      }
    }
  }
  await stamp(out);return version;
}
export function indexable(game){
  return game.title.length<=120 && game.summary.length>=40 && Boolean(game.reviewStatus==='reviewed'||game.steam||game.availability?.metadataVersion===2||
    (game.projectUrl&&game.title.length<=80&&game.posts.every(post=>post.title.toLowerCase()!==game.title.toLowerCase())));
}
export async function fetchCatalog(fetcher=fetch){
  const pages=[],ids=new Set(),cursors=new Set();let cursor='',revision,total;
  do{
    const response=await fetcher(`${api}/catalog?pageSize=200${cursor?`&cursor=${encodeURIComponent(cursor)}`:''}`,{signal:AbortSignal.timeout(30000),headers:{'User-Agent':'Playtrace static publisher','Accept':'application/json'}});
    unavailableStatus(response,'Catalogue');
    if(!response.ok)throw new Error(`Catalogue returned HTTP ${response.status}; keeping the existing deployment.`);
    const value=validateCatalog(await response.json());
    if(revision&&revision!==value.generatedAt)throw new Error('Catalogue changed while publishing. Retry with a consistent snapshot.');
    revision=value.generatedAt;
    if(!value.pagination||!Number.isSafeInteger(value.pagination.total)||value.pagination.total<1||(total!==undefined&&total!==value.pagination.total))throw new Error('Incomplete catalogue snapshot.');
    total=value.pagination.total;
    for(const game of value.games){if(ids.has(game.id))throw new Error('Duplicate project in catalogue pages.');ids.add(game.id);}
    pages.push(value);cursor=value.pagination.nextCursor;
    if(cursor&&(typeof cursor!=='string'||cursors.has(cursor)||!value.games.length))throw new Error('Invalid catalogue pagination.');
    if(cursor)cursors.add(cursor);
    if(pages.length>100||ids.size>total)throw new Error('Catalogue exceeds publication bounds.');
  }while(cursor);
  if(ids.size!==total)throw new Error('Catalogue is missing projects.');
  const {pagination,...head}=pages[0];
  return {...head,games:pages.flatMap(page=>page.games),snapshotAt:new Date().toISOString()};
}
const metadata={
 'index.html':['Playtrace | Discover games made with AI','Discover games shared by the r/aigamedev community. Explore weekly highlights, follow development and help makers with feedback.'],
 'browse.html':['Browse community games | Playtrace','Find community games by genre, platform and maker. Explore demos, browser games and prototypes, save favorites and follow each project’s history.'],
 'about.html':['About Playtrace | Sources, feedback and privacy','How Playtrace collects community game showcases, credits their creators, checks store information and handles feedback and privacy.'],
 'submit.html':['Add your AI game | Playtrace','Made a game with AI? Send it to Playtrace. No account or Reddit post needed; every game is reviewed before it is listed.'],
 'research.html':['Submit game feedback | Playtrace','Choose a community game to leave a public note or answer optional questions about your experience. No account needed.'],
 'shuffle.html':['Shuffle: what should I play next? | Playtrace','One community game at a time, picked at random from the ones you can open right now. Play it, save it or deal the next.'],
 'quiz.html':['Name that game | Playtrace','Recognize five community games from their screenshots and discover what to play next.'],
 'insights.html':['Community Insights | Playtrace','Explore game genres, art styles, platforms and AI model mentions through time, with linked sources, store release dates and transparent coverage.'],
};
export function metaPage(html,{title,description,url,image=origin+'/og-preview.jpg',schema=null,noindex=false}){
  html=html.replace(/<title>[\s\S]*?<\/title>/,`<title>${e(title)}</title>`)
    .replace(/<meta (?:name|property)="(?:description|og:title|og:description|og:url|og:image(?::[^" ]+)?|og:site_name|twitter:title|twitter:description|twitter:image|robots)"[^>]*>\s*/g,'')
    .replace(/<link rel="canonical"[^>]*>\s*/g,'').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g,'');
  const tags=`<meta name="description" content="${e(description)}"><link rel="canonical" href="${e(url)}"><meta name="robots" content="${noindex?'noindex, follow':'index, follow'}"><meta property="og:site_name" content="Playtrace"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(url)}"><meta property="og:image" content="${e(image)}"><meta property="og:image:alt" content="${e(title)}"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(description)}"><meta name="twitter:image" content="${e(image)}">${schema?`<script type="application/ld+json">${jsonScript(schema)}</script>`:''}`;
  return html.replace('</head>',tags+'\n</head>');
}
export async function buildSite({catalog,highlights,insights,savedHistory,priorSnapshot,submitted,out=path.join(root,'_site')}={}){
  const checked=validateCatalog(catalog),snapshotAt=catalog.snapshotAt||catalog.generatedAt;
  if(!checked.games.length)throw new Error('Refusing to publish an empty collection.');
  if(insights&&(insights.generatedAt!==checked.generatedAt||insights.games.length!==checked.games.length||new Set(insights.games.map(game=>game.id)).size!==checked.games.length||insights.games.some(game=>!checked.games.some(item=>item.id===game.id))))throw new Error('Catalogue and insights must describe the same complete revision.');
  const weekly=insights?buildWeeklyBrief(insights,savedHistory,priorSnapshot):null;
  out=path.resolve(out);
  if(out===root||out===path.parse(out).root||root.startsWith(out+path.sep))throw new Error('Refusing an unsafe publication directory.');
  // Explicit allowlist: credentials, editorial reports and worker code never enter the artifact.
  await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
  for(const dir of ['css','js','assets'])await cp(path.join(root,dir),path.join(out,dir),{recursive:true,filter:source=>!source.endsWith('.md')});
  for(const file of await readdir(root))if(/\.(html|png|jpe?g|svg|ico|webmanifest)$/.test(file)||['robots.txt','llms.txt'].includes(file))await cp(path.join(root,file),path.join(out,file));
  await mkdir(path.join(out,'data'),{recursive:true});
  // The publisher rebuilds from the full export during an API outage; visitors
  // load the smaller browse index and one file per project they open.
  await writeFile(path.join(out,'data/public-catalog.json'),JSON.stringify({...checked,snapshotAt}));
  await writeFile(path.join(out,'data/browse-catalog.json'),JSON.stringify(compactCatalog({...checked,snapshotAt})));
  await writeFile(path.join(out,'data/search-text.json'),JSON.stringify(searchText(checked)));
  await writeFile(path.join(out,'data/shuffle.json'),JSON.stringify(shufflePool(checked)));
  // Insights thumbnails: art by project ID. Uploads stay out, so a chart never adds API reads.
  await writeFile(path.join(out,'data/insight-art.json'),JSON.stringify(Object.fromEntries(checked.games.map(game=>[game.id,previewUrl(game)]).filter(([,url])=>url&&!url.includes('playtrace-api')))));
  await mkdir(path.join(out,'data/games'),{recursive:true});
  for(const game of checked.games)await writeFile(path.join(out,'data/games',`${game.id}.json`),JSON.stringify(game));
  if(insights)await writeFile(path.join(out,'data/community-insights.json'),JSON.stringify(insights));
  if(weekly){
    await writeFile(path.join(out,'data/weekly-brief.json'),JSON.stringify(weekly.brief));
    await writeFile(path.join(out,'data/insight-history.json'),JSON.stringify(weekly.history));
    const page=await readFile(path.join(out,'insights.html'),'utf8');
    await writeFile(path.join(out,'insights.html'),page.replace('<!-- weekly-brief -->',weeklyBriefView(weekly.brief)));
  }
  for(const name of ['catalog.json','highlights.json'])await cp(path.join(root,'data',name),path.join(out,'data',name));
  const picks=highlights||JSON.parse(await readFile(path.join(root,'data/highlights.json'),'utf8'));
  const items=(picks.items||[]).map(item=>({...item,game:checked.games.find(game=>game.id===item.game.id)})).filter(item=>item.game);
  const editorGame=checked.games.find(game=>game.id===(picks.editorPick?.gameId||picks.editorPick?.game?.id));
  const editorPick=editorGame?{gameId:editorGame.id,game:editorGame}:null;
  if(items.length){
    const home=await readFile(path.join(out,'index.html'),'utf8');
    await writeFile(path.join(out,'index.html'),home.replace('<!-- highlight-image-hints -->',highlightImageHints(items,editorPick)).replace(/(<ol id="weeklyHighlights"[^>]*>)[\s\S]*?<\/ol>/,`$1${highlightPanels(items,editorPick)}</ol>`).replace('aria-busy="true"','aria-busy="false"').replace('>Community highlights</span>',`>Week of ${e(dateLabel(picks.week+'T12:00:00Z'))}</span>`));
    await writeFile(path.join(out,'data/highlights.json'),JSON.stringify({...picks,items,editorPick}));
  }
  const browse=await readFile(path.join(root,'browse.html'),'utf8');
  const head=browse.slice(0,browse.indexOf('</head>')+7).replace(/\b(href|src)="(?!https?:|\/|#|data:)([^"]+)"/g,(_,attr,url)=>`${attr}="/${url.replace(/^\.\//,'')}"`);
  const header=browse.match(/<header class="header-bar"[\s\S]*?<\/header>/)[0].replace('<h1>Playtrace</h1>','<span class="header-site-name">Playtrace</span>').replace(/href="\.\/"/g,'href="/"').replace(/\b(href|src)="(?!https?:|\/|#|data:)([^"]+)"/g,'$1="/$2"');
  const feedback=browse.slice(browse.indexOf('    <section class="project-feedback"'),browse.indexOf('\n  </div>\n</dialog>',browse.indexOf('    <section class="project-feedback"'))).replace('class="project-feedback"','id="gameFeedback" class="project-feedback"');
  const footer='<footer class="neo-footer" data-footer-mode="minimal"><p class="neo-footer-note">Playtrace · <a href="/about/">Sources &amp; privacy</a> · <a href="/games/">Game directory</a> · <a href="/admin/">Admin</a></p></footer>';
  const shell=(main,data='')=>`${head.replace('</head>','<link rel="stylesheet" href="/css/game-page.css"></head>')}<body data-page="game"><a class="skip-link" href="#main">Skip to content</a>${header}<main id="main" class="game-page" tabindex="-1">${main}</main>${footer}<div id="app-toast" class="toast" role="status" aria-live="polite"></div>${data}<script type="module" src="/js/art-fallback.js"></script><script type="module" src="/js/usage.js"></script></body></html>`;
  // Genre, platform and directory pages run edge to edge under their own masthead.
  const indexShell=main=>shell(main).replace('data-page="game"','data-page="directory"').replace('class="game-page"','class="game-page game-page--index"').replace('</head>','<link rel="stylesheet" href="/css/directory.css"></head>');
  const urls=[{path:'/'},{path:'/browse/'},{path:'/about/'},{path:'/insights/'},{path:'/submit/'},{path:'/shuffle/'}],manifest=[];
  const ordered=[...checked.games].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
  const landings=landingPages(checked),landingFor=new Map(landings.filter(page=>page.genre).map(page=>[page.genre,page]));
  for(const game of ordered){
    const route=projectPath(game),others=ordered.filter(other=>other.id!==game.id),byMaker=others.filter(other=>other.author.name===game.author.name);
    const related=[...byMaker,...others.filter(other=>game.category!=='other'&&other.category===game.category&&!byMaker.includes(other))].slice(0,3);
    const relatedHtml=`<section class="game-page-related" aria-labelledby="gameRelatedTitle"><h2 id="gameRelatedTitle">Keep exploring</h2><ul>${related.map(other=>`<li><a href="${projectPath(other)}"><span class="game-page-related__art" data-genre="${e(other.category)}">${previewUrl(other)?`<img src="${e(previewUrl(other))}" alt="" width="480" height="270" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:titleCard(other)}</span><strong>${e(other.title)}</strong><small>${byMaker.includes(other)?`Also by ${e(makerLabel(other))}`:`${e(categoryLabel(other.category,checked))} · ${e(makerLabel(other))}`}</small></a></li>`).join('')}<li><a class="game-page-related__shuffle" href="/shuffle/"><span class="game-page-related__art" aria-hidden="true"></span><strong>Shuffle</strong><small>Open a game at random</small></a></li></ul>${landingFor.has(game.category)?`<p><a class="text-link" href="${landingFor.get(game.category).route}">More ${e(landingFor.get(game.category).title)}</a></p>`:''}</section>`;
    const html=metaPage(shell(`<p id="gameFreshness" class="field__hint" role="status"></p><div id="gameContent">${gamePageContent(game,checked)}</div>${relatedHtml}${feedback}`,
      `<script type="application/json" id="gameData">${jsonScript({...checked,games:[game],snapshotAt})}</script><script type="module" src="/js/game-page.js"></script>`),
      {title:gamePageTitle(game,checked),description:gameDescription(game),url:origin+route,image:previewUrl(game)||undefined,schema:gameStructuredData(game,checked),noindex:!indexable(game)});
    await mkdir(path.join(out,route),{recursive:true});await writeFile(path.join(out,route,'index.html'),html);
    if(indexable(game))urls.push({path:route});
    manifest.push({id:game.id,path:route,title:game.title,indexable:indexable(game)});
    for(const alias of game.aliases||[]){
      const oldRoute=projectPath(alias);
      const redirect=metaPage(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Project moved</title><meta http-equiv="refresh" content="5;url=${route}"><script type="module" src="/js/alias-redirect.js"></script></head><body><main><h1>Project history combined</h1><p>This showcase is part of <a id="canonicalProject" href="${route}">${e(game.title)}</a>. Opening the complete project history…</p></main></body></html>`,{title:`${game.title} | Playtrace`,description:'This showcase is now part of the complete project history.',url:origin+route,noindex:true});
      await mkdir(path.join(out,oldRoute),{recursive:true});await writeFile(path.join(out,oldRoute,'index.html'),redirect);
    }
  }
  for(const page of landings){
    const html=metaPage(indexShell(landingContent(page,landings,checked)),{title:`${page.title} | Playtrace`,description:landingDescription(page),url:origin+page.route,schema:landingSchema(page)});
    await mkdir(path.join(out,page.route),{recursive:true});await writeFile(path.join(out,page.route,'index.html'),html);urls.push({path:page.route});
  }
  await writeFile(path.join(out,'feed.xml'),atomFeed(ordered.filter(indexable),snapshotAt));
  const pageSize=75,totalPages=Math.ceil(ordered.length/pageSize);
  for(let page=0;page<totalPages;page++){
    const route=page?`/games/page-${page+1}/`:'/games/';
    const href=i=>i?`/games/page-${i+1}/`:'/games/';
    const links=ordered.slice(page*pageSize,(page+1)*pageSize).map((game,index)=>`<li data-genre="${e(game.category)}"><span class="directory-thumb">${previewUrl(game)?`<img src="${e(previewUrl(game))}" alt="" width="96" height="54" ${index<8?'':'loading="lazy" '}decoding="async" referrerpolicy="no-referrer">`:''}</span><a href="${projectPath(game)}">${e(game.title)}</a><small>${e(makerLabel(game))} · ${e(label(game.stage))}${game.distribution?` · ${e(game.distribution.label)}`:''}</small><time datetime="${e(game.updatedAt.slice(0,10))}">${e(dateLabel(game.updatedAt))}</time></li>`).join('');
    const nav=Array.from({length:totalPages},(_,i)=>`<li><a href="${href(i)}"${i===page?' aria-current="page"':''}>${i+1}</a></li>`).join('');
    const step=`${page?`<a class="btn" rel="prev" href="${href(page-1)}">Previous</a>`:''}<span>Page ${page+1} of ${totalPages}</span>${page<totalPages-1?`<a class="btn btn--primary" rel="next" href="${href(page+1)}">Next</a>`:''}`;
    const html=metaPage(indexShell(`<header class="masthead index-masthead" data-tone="night"><div class="masthead__inner"><h1>Community game directory</h1><p>${ordered.length.toLocaleString('en-US')} source-linked projects, newest update first.${page?` Page ${page+1} of ${totalPages}.`:''}</p><p class="index-actions"><a class="btn btn--primary" href="/browse/">Browse with filters</a><a class="btn btn--ghost" href="/shuffle/">Shuffle a game</a></p></div></header>
      <div class="index-body">${page?'':`<section class="index-section"><h2>By genre and platform</h2>${landingDoors(landings)}</section>`}<section class="index-section"><h2>${page?`Page ${page+1}`:'Latest updates'}</h2><ol class="directory-list" start="${page*pageSize+1}">${links}</ol></section>
      <nav class="directory-pagination" aria-label="Directory pages"><p class="directory-pagination__step">${step}</p><ol>${nav}</ol></nav></div>`),{title:`Game directory${page?` · Page ${page+1}`:''} | Playtrace`,description:`${page?`Page ${page+1} of ${totalPages}. `:''}Explore the community’s games, with links to project pages, creators and original source posts.`,url:origin+route});
    await mkdir(path.join(out,route),{recursive:true});await writeFile(path.join(out,route,'index.html'),html);urls.push({path:route});
  }
  for(const [file,[title,description]]of Object.entries(metadata)){
    const source=await readFile(path.join(out,file),'utf8');
    const html=metaPage(source,{title,description,url:origin+(pageRoutes[file]||'/'),noindex:['research.html','quiz.html'].includes(file),schema:file==='index.html'?{'@context':'https://schema.org','@type':'WebSite',name:'Playtrace',url:origin+'/',description}:null});
    await writeFile(path.join(out,file),html);
  }
  const submitOut=await readFile(path.join(out,'submit.html'),'utf8');
  await writeFile(path.join(out,'submit.html'),submitOut.replace(/(<select id="submitCategory"[^>]*><option value="">[^<]*<\/option>)[\s\S]*?<\/select>/,(_,start)=>`${start}${checked.categories.map(category=>`<option value="${e(category.id)}">${e(category.label)}</option>`).join('')}</select>`));
  const homeOut=await readFile(path.join(out,'index.html'),'utf8');
  await writeFile(path.join(out,'index.html'),homeOut.replace('<!-- home-sections -->',homeSections({catalog:checked,landings,decent:indexable,skip:[...items.map(item=>item.game.id),editorPick?.gameId]})).replace('</head>','<link rel="alternate" type="application/atom+xml" title="Playtrace: new games" href="/feed.xml">\n</head>'));
  const browseOut=await readFile(path.join(out,'browse.html'),'utf8');
  await writeFile(path.join(out,'browse.html'),browseOut.replace('<div class="collection-footer">','<div class="collection-footer"><a class="text-link" href="/games/">Game directory</a>'));
  // GitHub Pages serves directory indexes. Keep legacy filenames as redirects
  // so shared study links, filters, fragments and bookmarks survive the move.
  for(const [file,route] of Object.entries(pageRoutes)){
    const source=await readFile(path.join(out,file),'utf8');
    await mkdir(path.join(out,route),{recursive:true});await writeFile(path.join(out,route,'index.html'),source);
    const redirect=metaPage(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page moved</title><meta http-equiv="refresh" content="5;url=${route}"><script type="module" src="/js/page-redirect.js"></script></head><body><main><h1>Opening Playtrace</h1><p><a id="canonicalPage" href="${route}">Continue to the page</a></p></main></body></html>`,{title:'Page moved | Playtrace',description:'This Playtrace page has a shorter address.',url:origin+route,noindex:true});
    await writeFile(path.join(out,file),redirect);
  }
  // lastmod is omitted rather than pretending every fetch changes the content.
  await writeFile(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url=>`<url><loc>${e(origin+url.path)}</loc></url>`).join('')}</urlset>\n`);
  await writeFile(path.join(out,`${INDEXNOW_KEY}.txt`),INDEXNOW_KEY);
  await writeFile(path.join(out,'data/search-updates.json'),JSON.stringify(searchUpdates(urls.map(url=>origin+url.path),submitted)));
  await writeFile(path.join(out,'data/page-manifest.json'),JSON.stringify({generatedAt:snapshotAt,games:manifest}));
  const assetVersion=await versionAssets(out);
  return {games:ordered.length,indexableGames:manifest.filter(game=>game.indexable).length,directoryPages:totalPages,sitemapUrls:urls.length,assetVersion,out};
}
// Live data by default. PLAYTRACE_API_OUTAGE decides what an unavailable API
// means: "skip" publishes nothing (a scheduled refresh), "deployed" rebuilds
// from the data already live (a code push), anything else fails the run.
export async function liveSources(fetcher=fetch){
  const read=async(route,what)=>{const response=await fetcher(api+route,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json','User-Agent':'Playtrace public insights publisher'}});unavailableStatus(response,what);if(!response.ok)throw new Error(`${what} could not be read. Keeping the previous deployment.`);return response.json();};
  const catalog=await fetchCatalog(fetcher);
  const highlights=await read('/highlights','Weekly highlights');
  const insights=await collectInsightPages(route=>read(route,'Public insights'));
  return {catalog,highlights,insights};
}
async function output(name,value){if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,`${name}=${value}\n`);}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const arg=process.argv.indexOf('--catalog'),outArg=process.argv.indexOf('--out'),insightsArg=process.argv.indexOf('--insights');
  const fetcher=retryingFetch(),outage=process.env.PLAYTRACE_API_OUTAGE||'fail';
  let catalog,highlights,insights,source='live';
  if(arg>=0){
    catalog=JSON.parse(await readFile(process.argv[arg+1],'utf8'));
    if(insightsArg>=0)insights=JSON.parse(await readFile(process.argv[insightsArg+1],'utf8'));
  } else {
    try{({catalog,highlights,insights}=await liveSources(fetcher));}
    catch(error){
      if(!(error instanceof ApiUnavailable)||!['skip','deployed'].includes(outage))throw error;
      if(outage==='skip'){
        console.log(`::notice title=Playtrace API unavailable::${error.message} Nothing new to publish; the current deployment stays live.`);
        await output('publish','false');process.exit(0);
      }
      console.log(`::warning title=Playtrace API unavailable::${error.message} Rebuilding from the data already deployed so this change still ships.`);
      ({catalog,highlights,insights}=await deployedSources(fetcher));source='deployed';
    }
  }
  const history=insights&&arg<0?await fetchPreviousInsights(fetcher):{};
  const submitted=arg<0?await submittedUrls():null;
  const result=await buildSite({catalog,highlights,insights,submitted,...history,...(outArg>=0?{out:path.resolve(process.argv[outArg+1])}:{})});
  console.log(JSON.stringify({...result,source},null,2));
  await output('publish','true');
}
