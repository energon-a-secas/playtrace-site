import { request } from './api.js';
import { projectPath } from './project-url.js';
const match=/^\/games\/(g_[a-z0-9]{5,12})\/?$/.exec(location.pathname);
if(match){
  const status=document.getElementById('missingStatus');
  if(status)status.textContent='Checking whether this project moved…';
  try{
    const result=await request(`/games/${match[1]}/resolve`);
    if(result.gameId&&result.gameId!==match[1])location.replace(projectPath(result.gameId)+location.search+location.hash);
    else if(result.gameId)location.replace(`/browse/?game=${result.gameId}`);
    else if(status)status.textContent='';
  }catch(error){
    // Withdrawn and unknown entries keep a real 404 response. An outage is not proof of either.
    if(status)status.textContent=[404,410].includes(error.status)?'This project is no longer listed.':'';
  }
}
