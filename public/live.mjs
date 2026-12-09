export function accounting(held,liabilities){return {balanced:held===liabilities,solvent:held>=liabilities,surplus:held>liabilities?held-liabilities:0n,deficit:held<liabilities?liabilities-held:0n,liabilities};}
export const CURVE='0x76c0ff0b2bc0c14fb8a67f8e2c5f26856418ce76';
const ZERO='0'.repeat(64);
const MAX_BLOCK_AGE_MS=300_000;
export function word(a){if(!/^0x[0-9a-f]{40}$/i.test(a))throw Error('Enter a valid public address.');return a.slice(2).toLowerCase().padStart(64,'0');}
export function decode(s,n){if(!new RegExp('^0x[0-9a-fA-F]{'+n*64+'}$').test(s))throw Error('Invalid contract response.');return Array.from({length:n},(_,i)=>BigInt('0x'+s.slice(2+i*64,66+i*64)));}
export function eth(v){const s=v.toString().padStart(19,'0');return s.slice(0,-18)+'.'+s.slice(-18);}
function freshExpiresAt(header){
 const blockTime=Number(BigInt(header.timestamp))*1000, age=Date.now()-blockTime;
 if(age>=MAX_BLOCK_AGE_MS||age < -60_000)throw Error('RPC returned a stale or future block. Try another endpoint.');
 return blockTime+MAX_BLOCK_AGE_MS;
}
export async function snapshot(rpc,carrier){
 const addr=word(carrier);
 if(BigInt(await rpc('eth_chainId',[]))!==46630n)throw Error('Wrong network. Select Robinhood Chain Testnet (46630).');
 const block=await rpc('eth_blockNumber',[]);
 if(await rpc('eth_getCode',[CURVE,block])==='0x')throw Error('No curve code at this address.');
 const call=(selector,args,n)=>rpc('eth_call',[{to:CURVE,data:'0x'+selector+args},block]).then(s=>decode(s,n));
 const [terms,pending,fee,reserve,creator,owed,outstanding,held,carrierBalance]=await Promise.all([
 call('d125105a',ZERO,3),call('ef1f600f',ZERO,4),call('98905c81','',1),call('7a2a2a2b','',1),call('6ad55660','',1),
 call('86e59fa6',ZERO+addr,1),call('b251a1ea',ZERO,1),rpc('eth_getBalance',[CURVE,block]).then(BigInt),rpc('eth_getBalance',[carrier,block]).then(BigInt)]);
 const header=await rpc('eth_getBlockByNumber',[block,false]);
 const expiresAt=freshExpiresAt(header);
 return {block:BigInt(block).toString(),expiresAt,terms,pending,fee:fee[0],reserve:reserve[0],creator:creator[0],owed:owed[0],outstanding:outstanding[0],held,carrierBalance,...accounting(held,reserve[0]+creator[0]+outstanding[0])};
}
export const HOOK='0x3db4388c5efc84fd2ab3d9c570f168966a7bd0cc';
export const MANAGER='0xdec0730e21fd0a15b723e1d404271f0c520fe4a9';
export const MARKET='7718254436231043d961435f8bb1e622c5157c93c08fb1d2934a8efa403dd1e0';
const POOL_KEY=ZERO+word('0x4a71693f45b6a206389e0e847002f4ecfac6ccc5')+(3000).toString(16).padStart(64,'0')+(60).toString(16).padStart(64,'0')+word(HOOK);
export async function hookSnapshot(rpc,carrier){
 const addr=word(carrier);
 if(BigInt(await rpc('eth_chainId',[]))!==46630n)throw Error('Wrong network. Select Robinhood Chain Testnet (46630).');
 const block=await rpc('eth_blockNumber',[]);
 for(const at of [HOOK,MANAGER])if(await rpc('eth_getCode',[at,block])==='0x')throw Error('Missing hook or test manager code.');
 const call=(selector,args,n)=>rpc('eth_call',[{to:HOOK,data:'0x'+selector+args},block]).then(s=>decode(s,n));
 const [terms,pending,fees,poolCreator,creator,owed,outstanding,held,carrierBalance,manager]=await Promise.all([
 call('d125105a',MARKET,3),call('ef1f600f',MARKET,4),call('7b284c1d',POOL_KEY,3),call('c4db327c',MARKET,1),call('3427bad9','',1),call('86e59fa6',ZERO+addr,1),call('b251a1ea',ZERO,1),rpc('eth_getBalance',[HOOK,block]).then(BigInt),rpc('eth_getBalance',[carrier,block]).then(BigInt),call('481c6a75','',1)]);
 if(manager[0]!==BigInt(MANAGER))throw Error('Hook manager does not match this rehearsal.');
 if(fees[2]!==0n)throw Error('Unexpected dynamic LP fee for this test pool.');
 const header=await rpc('eth_getBlockByNumber',[block,false]);
 const expiresAt=freshExpiresAt(header);
 return {kind:'hook',block:BigInt(block).toString(),expiresAt,terms,pending,fee:fees[0],lpFee:fees[1],poolCreator:poolCreator[0],creator:creator[0],reserve:0n,owed:owed[0],outstanding:outstanding[0],held,carrierBalance,...accounting(held,creator[0]+outstanding[0])};
}
// Invalidating an in-flight read prevents cleared or edited input from resurrecting data.
export function createReadSession(){
 let controller;
 return {begin(){controller?.abort();controller=new AbortController();return controller;},cancel(){controller?.abort();controller=undefined;},current(c){return controller===c&&!c.signal.aborted;}};
}
if(typeof document!=='undefined' && document.querySelector('.live-panel')){
 const $=id=>document.getElementById(id);
 const session=createReadSession(), panel=document.querySelector('.live-panel');
 let staleTimer, progressTimer, hasSnapshot=false;
 const state=(name,text)=>{panel.dataset.state=name;$('live-status').textContent=text;};
 const resetBusy=()=>{clearTimeout(progressTimer);$('refresh-live').disabled=false;$('refresh-live').textContent='Read testnet';$('live-results').setAttribute('aria-busy','false');};
 const invalidate=()=>{session.cancel();clearTimeout(staleTimer);resetBusy();hasSnapshot=false;$('live-results').replaceChildren();state('idle','Inputs changed. Read again for a matching snapshot.');};
 $('rpc-url').addEventListener('input',invalidate);$('carrier-address').addEventListener('input',invalidate);$('market-select').addEventListener('change',invalidate);

 $('refresh-live').onclick=async()=>{
  const request=session.begin();clearTimeout(staleTimer);
  $('refresh-live').disabled=true;$('live-results').setAttribute('aria-busy','true');
  state('loading',hasSnapshot?'Refreshing. Previous snapshot shown below.':'Connecting to your testnet endpoint…');
  progressTimer=setTimeout(()=>{if(session.current(request))$('refresh-live').textContent='Reading…';},300);
  try{
   let url;try{url=new URL($('rpc-url').value.trim());}catch{ $('rpc-url').focus();throw Error('Add a valid HTTPS RPC URL to read this market.');}if(url.protocol!=='https:'||url.username||url.password)throw Error('Use an HTTPS RPC URL.');
   let id=0;
   const rpc=async(method,params)=>{
    let r;try{r=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params}),signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)]),credentials:'omit',referrerPolicy:'no-referrer'});}
    catch{throw Error('RPC unavailable. Check the URL, browser CORS access and endpoint restrictions.');}
    if(!r.ok)throw Error('RPC request failed. Check endpoint access or rate limits.');
    const j=await r.json();if(j.error||j.result===undefined)throw Error('RPC could not complete a read.');return j.result;
   };
   const s=await ($('market-select').value==='hook'?hookSnapshot:snapshot)(rpc,$('carrier-address').value.trim());
   if(!session.current(request))return;
   $('live-results').replaceChildren();hasSnapshot=true;
   const entries=[['Buy bounty',Number(s.terms[0])/10000+'%'],['Sell bounty',Number(s.terms[1])/10000+'%'],...(s.kind==='hook'?[['Hook fee',Number(s.fee)/10000+'%'],['LP fee',Number(s.lpFee)/10000+'%'],['Combined posted rates',Number(s.fee+s.lpFee)/10000+'% (effective charge depends on direction and rounding)']]:[['Market fee',Number(s.fee)/10000+'%']]),['Notice',s.terms[2]+' seconds'],['Pending change',s.pending[3]===0n?'None':Number(s.pending[0])/10000+'% buy / '+Number(s.pending[1])/10000+'% sell; notice '+s.pending[2]+'s; effective '+new Date(Number(s.pending[3])*1000).toISOString()],['Carrier claimable',eth(s.owed)+' ETH'],['Carrier wallet',eth(s.carrierBalance)+' ETH'],...(s.kind==='hook'?[['Pool creator claimable',eth(s.poolCreator)+' ETH'],['All-pool creator liabilities',eth(s.creator)+' ETH'],['Liquidity custody','Held by the test PoolManager; excluded from hook fee accounting']]:[['Creator claimable',eth(s.creator)+' ETH'],['Trading reserve',eth(s.reserve)+' ETH']]),[s.kind==='hook'?'Hook balance':'Contract balance',eth(s.held)+' ETH'],['Carrier liabilities incl. dust',s.outstanding+' wei'],['Accounting',s.balanced?'Exact match':s.solvent?'Solvent · surplus '+s.surplus+' wei':'Deficit: '+s.deficit+' wei']];
   for(const [label,value]of entries){const p=document.createElement('p');const b=document.createElement('strong');b.textContent=label+': ';p.append(b,document.createTextNode(value));$('live-results').append(p);}
   const stamp='Block '+s.block+' · '+new Date().toLocaleTimeString();
   const markStale=()=>{if(session.current(request))state('stale',stamp+' · At least five minutes old. Refresh before using these figures.');};
   const remaining=s.expiresAt-Date.now();
   if(remaining<=0)markStale();
   else{
    state('success',stamp+' · Snapshot captured. Refresh for current values.');
    staleTimer=setTimeout(markStale,remaining);
   }
  }catch(e){if(session.current(request))state('error',e.message+(hasSnapshot?' Previous snapshot retained; it has not been refreshed.':''));}
  finally{if(session.current(request))resetBusy();}
 };
 $('clear-rpc').onclick=()=>{invalidate();$('rpc-url').value='';state('idle','Endpoint cleared. No live data loaded.');$('rpc-url').focus();};
}
