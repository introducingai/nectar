import {readSubmission} from './index.mjs';

const catalog = [
  {id:'amber',title:'Amber Current',bpm:96,root:50,mode:'dub'},
  {id:'violet',title:'Violet Hours',bpm:112,root:45,mode:'house'},
  {id:'pollen',title:'Pollen Drift',bpm:80,root:53,mode:'ambient'},
];
const slotMs = 60000;
function roomJSON(data,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
}
export async function handleLounge(request,db,now=Date.now()){
  const slot=Math.floor(now/slotMs);
  try {
    if(request.method==='GET'){
      const messages=await db.prepare("SELECT id,at,alias,role,content FROM lounge_events WHERE hidden=0 AND kind='message' ORDER BY at DESC,rowid DESC LIMIT 24").all();
      const selections=await db.prepare('SELECT alias,role,content,slot FROM lounge_events WHERE hidden=0 AND slot BETWEEN ? AND ? ORDER BY slot').bind(slot,slot+8).all();
      return roomJSON({now,slotMs,catalog,messages:messages.results.reverse(),selections:selections.results});
    }
    if(request.method!=='POST')return roomJSON({error:'Use GET or POST.'},405);
    const origin=request.headers.get('Origin');
    if(origin && origin!==new URL(request.url).origin)return roomJSON({error:'Use the Lounge origin.'},403);
    if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return roomJSON({error:'Use application/json.'},415);
    let body;
    try{body=await readSubmission(request);}catch{return roomJSON({error:'Invalid JSON or request exceeds 8 KB.'},400);}
    const {id,alias,role,kind,content}=body??{};
    if(typeof id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)||
       !['human','agent'].includes(role)||!['message','track'].includes(kind)||
       typeof alias!=='string'||!alias.trim()||alias.length>32||typeof content!=='string'||!content.trim()||content.length>320||
       (kind==='track'&&!catalog.some(t=>t.id===content)))return roomJSON({error:'Check the alias, role, content and request UUID.'},400);
    const args=[id,now,alias.trim(),role,kind,content.trim()];
    // Assign the next free minute and enforce room limits in one atomic write.
    const result=await db.prepare(`INSERT INTO lounge_events(id,at,alias,role,kind,content,slot)
      SELECT ?,?,?,?,?,?, CASE WHEN ?='track' THEN nextslot END FROM
      (SELECT max(?,coalesce(max(slot),?))+1 AS nextslot FROM lounge_events)
      WHERE (?!='track' OR nextslot<=?) AND
      (SELECT count(*) FROM lounge_events WHERE at>=?)<12 AND
      (SELECT count(*) FROM lounge_events WHERE at>=?)<240
      ON CONFLICT(id) DO NOTHING`).bind(...args,kind,slot,slot,kind,slot+8,now-60000,now-86400000).run();
    if(result.meta.changes)return roomJSON({id},201);
    const old=await db.prepare('SELECT alias,role,kind,content FROM lounge_events WHERE id=?').bind(id).first();
    if(old && old.alias===args[2] && old.role===role && old.kind===kind && old.content===args[5])return roomJSON({id},200);
    return roomJSON({error:old?'Request ID already used.':'Room or queue limit reached. Try again later.'},old?409:429);
  }catch{return roomJSON({error:'Room temporarily unavailable.'},503);}
}
