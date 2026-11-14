export const CURVE='0x76c0ff0b2bc0c14fb8a67f8e2c5f26856418ce76';
const ZERO='0'.repeat(64);
export function word(a){if(!/^0x[0-9a-f]{40}$/i.test(a))throw Error('Enter a valid public address.');return a.slice(2).toLowerCase().padStart(64,'0');}
export function decode(s,n){if(!new RegExp('^0x[0-9a-fA-F]{'+n*64+'}$').test(s))throw Error('Invalid contract response.');return Array.from({length:n},(_,i)=>BigInt('0x'+s.slice(2+i*64,66+i*64)));}
export function eth(v){const s=v.toString().padStart(19,'0');return s.slice(0,-18)+'.'+s.slice(-18);}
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
 const age=Math.floor(Date.now()/1000)-Number(BigInt(header.timestamp));
 if(age>300||age < -60)throw Error('RPC returned a stale or future block. Try another endpoint.');
 return {block:BigInt(block).toString(),terms,pending,fee:fee[0],reserve:reserve[0],creator:creator[0],owed:owed[0],outstanding:outstanding[0],held,carrierBalance,balanced:held===reserve[0]+creator[0]+outstanding[0]};
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 $('refresh-live').onclick=async()=>{
  $('refresh-live').disabled=true;$('live-status').textContent='Reading testnet…';$('live-results').replaceChildren();
  try{
   const url=new URL($('rpc-url').value);if(url.protocol!=='https:'||url.username||url.password)throw Error('Use an HTTPS RPC URL.');
   let id=0;
   const rpc=async(method,params)=>{
    let r;try{r=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params}),signal:AbortSignal.timeout(15000),credentials:'omit',referrerPolicy:'no-referrer'});}
    catch{throw Error('RPC unavailable. Check the URL, browser CORS access and endpoint restrictions.');}
    if(!r.ok)throw Error('RPC request failed. Check endpoint access or rate limits.');
    const j=await r.json();if(j.error||j.result===undefined)throw Error('RPC could not complete a read.');return j.result;
   };
   const s=await snapshot(rpc,$('carrier-address').value.trim());
   const entries=[['Buy bounty',Number(s.terms[0])/10000+'%'],['Sell bounty',Number(s.terms[1])/10000+'%'],['Market fee',Number(s.fee)/10000+'%'],['Notice',s.terms[2]+' seconds'],['Pending change',s.pending[3]===0n?'None':Number(s.pending[0])/10000+'% buy / '+Number(s.pending[1])/10000+'% sell; notice '+s.pending[2]+'s; effective '+new Date(Number(s.pending[3])*1000).toISOString()],['Carrier claimable',eth(s.owed)+' ETH'],['Carrier wallet',eth(s.carrierBalance)+' ETH'],['Creator claimable',eth(s.creator)+' ETH'],['Trading reserve',eth(s.reserve)+' ETH'],['Contract balance',eth(s.held)+' ETH'],['Carrier liabilities incl. dust',s.outstanding+' wei'],['Accounting',s.balanced?'Exact match':'Difference: '+(s.held-s.reserve-s.creator-s.outstanding)+' wei']];
   for(const [label,value]of entries){const p=document.createElement('p');const b=document.createElement('strong');b.textContent=label+': ';p.append(b,document.createTextNode(value));$('live-results').append(p);}
   $('live-status').textContent='Read at block '+s.block+' · '+new Date().toLocaleString()+'. Snapshot only; refresh for current values.';
  }catch(e){$('live-status').textContent=e.message;}
  finally{$('refresh-live').disabled=false;}
 };
 $('clear-rpc').onclick=()=>{$('rpc-url').value='';$('live-results').replaceChildren();$('live-status').textContent='Endpoint cleared. No live data loaded.';};
}
