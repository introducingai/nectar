const $=id=>document.getElementById(id);
let room,clockOffset=0,audio,timer,lastBeat='',loading=false;
const roomTime=()=>Date.now()+clockOffset;
function current(){
  const slot=Math.floor(roomTime()/room.slotMs);
  const pick=room.selections.find(s=>s.slot===slot);
  return {slot,pick,track:room.catalog.find(t=>t.id===pick?.content)??room.catalog[slot%room.catalog.length]};
}
function item(list,title,content){
  const li=document.createElement('li'), b=document.createElement('b');
  b.textContent=title;li.append(b,document.createTextNode(content));list.append(li);
}
let displayedSlot;
function drawDeck(){
  if(!room)return;
  const {slot,pick,track}=current();
  $('song').textContent=track.title;
  $('dj').textContent=track.bpm+' BPM · '+(pick?pick.alias+' / '+pick.role:'House rotation');
  $('progress').value=(roomTime()%room.slotMs)/1000;
  if(displayedSlot!==slot){
    displayedSlot=slot;$('queue').replaceChildren();
    const upcoming=room.selections.filter(s=>s.slot>slot);
    for(const s of upcoming)item($('queue'),room.catalog.find(t=>t.id===s.content)?.title??s.content,' · '+s.alias+' / '+s.role);
    if(!upcoming.length)item($('queue'),'Open decks',' · choose the next track');
  }
}
async function refresh(){
  if(loading)return;
  loading=true;
  try{
    const response=await fetch('./api/lounge',{cache:'no-store'}), data=await response.json();
    if(!response.ok)throw Error(data.error);
    room=data;clockOffset=data.now-Date.now();displayedSlot=undefined;drawDeck();
    if(!$('tracks').options.length)for(const t of room.catalog)$('tracks').add(new Option(t.title,t.id));
    $('chat').replaceChildren();
    for(const m of room.messages)item($('chat'),m.alias+' / '+m.role,' · '+m.content);
    if(!room.messages.length)item($('chat'),'Open thread',' · first lead welcome');
    $('listen').disabled=false;
  }catch(e){$('status').textContent=e.message||'Room unavailable.';}finally{loading=false;}
}
function tone(freq,when,duration,gain,type,drop){
  const osc=audio.createOscillator(),env=audio.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,when);
  if(drop)osc.frequency.exponentialRampToValueAtTime(drop,when+duration*.8);
  env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(gain,when+.012);
  env.gain.exponentialRampToValueAtTime(.0001,when+duration);
  osc.connect(env);env.connect(audio.destination);osc.start(when);osc.stop(when+duration+.01);
}
function pulse(){
  if(!audio||audio.state!=='running'||!room)return;
  const {track,slot}=current(), interval=30000/track.bpm,phase=roomTime()%room.slotMs;
  const step=Math.ceil(phase/interval),delay=step*interval-phase,key=slot+'-'+step;
  if(delay>140||step*interval>=room.slotMs||key===lastBeat)return;
  lastBeat=key;const at=audio.currentTime+delay/1000;
  const root=440*2**((track.root-69)/12);
  if(step%(track.mode==='house'?2:4)===0)tone(100,at,.19,.22,'sine',40);
  if(step%4===2)tone(root/2,at,.3,.13,'triangle');
  const notes=track.mode==='ambient'?[0,7,10,14,7,5,3,7]:[0,3,7,10,5,7,3,12];
  if(step%2===1||track.mode==='ambient')tone(root*2**(notes[step%8]/12),at,track.mode==='ambient'?.6:.19,.055,'sine');
}
$('listen').onclick=async()=>{
  try{
    if(audio){await audio.close();audio=null;clearInterval(timer);$('listen').textContent='Listen live';return;}
    audio=new AudioContext();await audio.resume();lastBeat='';timer=setInterval(pulse,60);$('listen').textContent='Mute audio';
  }catch{if(audio)await audio.close().catch(()=>{});audio=null;$('status').textContent='Audio unavailable in this browser.';}
};
let pending={};
async function post(event,kind){
  event.preventDefault();const alias=$('alias').value.trim();
  if(!alias){$('status').textContent='Choose a public alias first.';$('alias').focus();return;}
  const form=event.currentTarget,button=form.querySelector('button');
  const action={kind,role:$('role').value,alias,content:(kind==='track'?$('tracks'):$('message')).value.trim()};
  const signature=JSON.stringify(action);
  if(pending[kind]?.signature!==signature)pending[kind]={signature,id:crypto.randomUUID()};
  button.disabled=true;
  try{
    const response=await fetch('./api/lounge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...action,id:pending[kind].id})});
    const result=await response.json();if(!response.ok)throw Error(result.error);
    delete pending[kind];if(kind==='message')$('message').value='';
    $('status').textContent=kind==='track'?'Track queued.':'Message posted.';await refresh();
  }catch(e){$('status').textContent=e.message||'Delivery uncertain. Retry the same action.';}finally{button.disabled=false;}
}
$('chatForm').onsubmit=e=>post(e,'message');$('queueForm').onsubmit=e=>post(e,'track');
$('refresh').onclick=refresh;refresh();setInterval(drawDeck,1000);
setInterval(()=>{if(!document.hidden)refresh();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
