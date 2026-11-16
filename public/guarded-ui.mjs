import {guardedQuote} from './guarded.mjs';
import {createReadSession} from './live.mjs';
const $=id=>document.getElementById(id),session=createReadSession();let timer;
const clear=()=>{session.cancel();clearTimeout(timer);$('quote-result').textContent='Inputs changed. Simulate again.';$('quote-run').disabled=false;};
for(const id of ['rpc-url','carrier-address','quote-trader','quote-slippage','quote-side'])$(id).addEventListener('input',clear);
$('clear-rpc').addEventListener('click',clear);
$('quote-run').onclick=async()=>{
 const req=session.begin();clearTimeout(timer);$('quote-run').disabled=true;$('quote-result').textContent='Reading the pool and simulating the guarded route…';
 try{
  let url;try{url=new URL($('rpc-url').value.trim());}catch{throw Error('Enter your HTTPS RPC URL in Inspect above.');}
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Use an HTTPS RPC URL.');
  let id=0;const rpc=async(method,params)=>{let j;try{const r=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params}),signal:AbortSignal.any([req.signal,AbortSignal.timeout(15000)]),credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error();j=await r.json();}catch{throw Error('RPC unavailable. Check access, CORS or rate limits.');}if(j.error||j.result===undefined)throw Error('Simulation failed. Check trader funds, RPC access and pool state.');return j.result;};
  const q=await guardedQuote(rpc,{trader:$('quote-trader').value.trim(),carrier:$('carrier-address').value.trim(),slippageBps:Number($('quote-slippage').value),side:$('quote-side').value});
  if(!session.current(req))return;
  if(q.status==='approval-required'){
   $('quote-result').textContent=`Sell simulation needs an on-chain token approval first.\nCurrent allowance: ${q.allowance} raw TEST units\nRequired: ${q.requiredAllowance} raw TEST units\nSpender: ${q.adapter}\nYour previous sell consumed its exact approval. This panel cannot approve or send transactions.`;return;
  }
  const units=q.side==='sell'?'wei (test ETH)':'raw TEST units';
  $('quote-result').textContent=`Protected simulation passed · block ${q.block}\nSide: ${q.side}\nInput: ${q.side==='sell'?'1,000,000,000,000 raw TEST units':'0.00001 test ETH'}\nExpected: ${q.output} ${units}\nMinimum received: ${q.minimum} ${units}\nSlippage: ${q.slippageBps/100}%\nDeadline: ${new Date(Number(q.deadline)*1000).toISOString()}\nNo transaction sent. Fees included; gas excluded. This snapshot is not a guarantee of later execution.`;
  timer=setTimeout(()=>{$('quote-result').textContent+='\nEXPIRED — request a fresh simulation.';},Math.max(0,Number(q.deadline)*1000-Date.now()));
 }catch(e){if(session.current(req))$('quote-result').textContent=e.message;}
 finally{if(session.current(req))$('quote-run').disabled=false;}
};
