// IndexNow (indexnow.org): the key file on the site proves who sent the list.
const origin='https://playtrace.neorgon.com';
export const INDEXNOW_KEY='b7d1c4e09f3a4c62a58e6d20c9f41b73';
// The addresses the live site already announced: its sitemap, once the key file
// is published. null means nothing was announced yet; undefined means unknown.
export async function submittedUrls(fetcher=fetch){
  try{
    const options={signal:AbortSignal.timeout(20000),headers:{'User-Agent':'Playtrace static publisher'}};
    const key=await fetcher(`${origin}/${INDEXNOW_KEY}.txt`,options);
    if(key.status===404)return null;
    const sitemap=await fetcher(`${origin}/sitemap.xml`,options);
    if(!key.ok||!sitemap.ok)return undefined;
    return [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
  }catch{return undefined;}
}
export function searchUpdates(urls,submitted){
  const known=new Set(submitted||[]);
  // Unknown is treated as nothing new, so an outage never resubmits the site.
  const urlList=submitted===undefined?[]:urls.filter(url=>!known.has(url)).slice(0,10000);
  return {host:new URL(origin).host,key:INDEXNOW_KEY,keyLocation:`${origin}/${INDEXNOW_KEY}.txt`,urlList};
}
