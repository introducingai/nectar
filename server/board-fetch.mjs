import {handleLounge} from './lounge.mjs';
import {handleIntake} from './index.mjs';

export function serveBoard(request, env, assets) {
  const path=new URL(request.url).pathname;
  if (path === '/api/lounge') return handleLounge(request,env.DB);
  if (path === '/api/integration-requests') return handleIntake(request,env.DB);
  if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
  const key=path==='/' ? '/index.html' : path;
  const entry=Object.hasOwn(assets,key) ? assets[key] : assets[key.replace(/\/$/,'')+'.html'];
  if (!entry) return new Response('Page not found',{status:404});
  return new Response(request.method==='HEAD'?null:entry[1],{headers:{
    'Content-Type':entry[0]+'; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache',
  }});
}
