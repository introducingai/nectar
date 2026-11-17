import {guardedQuote,SELL_ADAPTER,TEST_TOKEN} from './guarded.mjs';
import {hookSnapshot,word,decode} from './live.mjs';
import {address,tradeTx,approvalTx,claimTx,assertWallet,submit,switchNetwork,errorMessage,receiptResult,compactEth,walletRpc} from './playground-core.mjs';
import {PlaygroundState} from './playground-state.mjs';
const $=id=>document.getElementById(id),wallets=[];
let storage;try{storage=window.localStorage;}catch{}
const state=new PlaygroundState(storage);
let provider,account,side='buy',claimable=0n,expiryTimer;
const status=s=>{$('status').textContent=s;};
const rpc=(method,params=[])=>walletRpc(provider,method,params);
const beneficiary=()=>address($('carrier').value);
function controls(){
 const pending=!!state.pending;
 $('execute').hidden=state.quote?.status!=='simulated';$('approve').hidden=state.quote?.status!=='approval-required';
 $('preview').textContent=state.quote?'Refresh preview':'Preview protected trade';
 $('check-tx').hidden=!pending;$('stop-tracking').hidden=!pending;
 $('claim').disabled=state.busy||pending||claimable===0n;
 for(const id of ['execute','approve','revoke'])$(id).disabled=state.busy||pending;
}
function invalidate(){state.invalidate();clearTimeout(expiryTimer);claimable=0n;$('quote').hidden=true;$('owed').textContent='—';controls();}
function share(){try{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('carrier',beneficiary());$('share').value=u.href;$('beneficiary').textContent='Beneficiary: '+beneficiary();}catch{$('share').value='';$('beneficiary').textContent='Select a valid carrier address.';}}
function renderHistory(){
 $('events').replaceChildren();
 for(const r of state.records){const row=document.createElement('article');row.className='event';const content=document.createElement('div');
 const lines=[`${r.kind||'Transaction'} · ${r.status}${r.block?' · block '+r.block:''}`,`Transaction sender: ${r.from}`,`Carrier selected: ${r.carrier||'not applicable'}`];
 if(r.input)lines.push('Input: '+r.input);
 if(r.minimum)lines.push('Minimum output: '+r.minimum+' (quoted policy; not actual output)');
 for(const c of r.credits||[])lines.push(`${c.side} credited ${compactEth(c.amount)} test ETH to ${c.carrier}`);
 for(const c of r.payouts||[])lines.push(`Claim paid ${compactEth(c.amount)} test ETH to ${c.carrier}`);
 if(r.status==='confirmed'&&['buy','sell'].includes(r.kind)&&!r.credits?.length)lines.push('No matching carrier credit was decoded. Confirmation alone does not prove a reward.');
 if(r.actualOutput)lines.push('Actual output: '+r.actualOutput);
 if(r.status==='tracking stopped')lines.push('Tracking stopped locally. This does not cancel the transaction; inspect your wallet before retrying.');
 content.textContent=lines.join('\n');const a=document.createElement('a');a.href='https://explorer.testnet.chain.robinhood.com/tx/'+r.hash;a.textContent=r.hash;a.target='_blank';a.rel='noopener noreferrer';content.append(document.createElement('br'),a);row.append(content);$('events').append(row);
 }
 $('activity-status').textContent=state.records.length?'Receipts saved in this browser only. Credits and payouts are separate events; this is not a full wallet history.':'Your transactions will appear here, with credited rewards and claim payouts decoded from receipts.';
 $('receipt').textContent=state.pending?'Tracking: '+state.pending.hash:'';controls();
}
async function action(fn){
 const g=state.begin();if(g===null)return;const focused=document.activeElement;
 const elements=[...document.querySelectorAll('button,input,select')];elements.forEach(b=>{b.setAttribute('aria-disabled','true');});document.querySelector('main').setAttribute('aria-busy','true');
 try{await fn(g);}catch(e){status(errorMessage(e));}finally{state.finish();elements.forEach(b=>b.removeAttribute('aria-disabled'));document.querySelector('main').removeAttribute('aria-busy');controls();if(focused?.isConnected&&!focused.hidden&&!focused.disabled)focused.focus({preventScroll:true});else $('status').focus({preventScroll:true});}
}
// Prevent duplicate pointer/keyboard actions without disabling the focused button.
for(const type of ['click','input','change'])document.addEventListener(type,e=>{if(state.busy&&e.isTrusted&&e.target.closest('button,input,select')){e.preventDefault();e.stopImmediatePropagation();}},true);
async function ready(){if(!provider||!account)throw Error('Connect a browser wallet first.');await assertWallet(provider,account);}
function changed(){invalidate();account=null;$('account').textContent='Wallet changed. Connect again to continue.';status('Account or network changed. Preview cleared. Receipt history preserved.');}
function addWallet(p,name){if(!p||wallets.some(w=>w.provider===p))return;wallets.push({provider:p,name});const o=new Option(name,String(wallets.length-1));if(wallets.length===1)$('wallet-choice').replaceChildren();$('wallet-choice').append(o);}
window.addEventListener('eip6963:announceProvider',e=>addWallet(e.detail?.provider,String(e.detail?.info?.name||'Browser wallet')));window.dispatchEvent(new Event('eip6963:requestProvider'));
setTimeout(()=>{if(!wallets.length)addWallet(window.ethereum,'Browser wallet');if(!wallets.length){$('wallet-choice').replaceChildren(new Option('No browser wallet detected',''));status('Open this page with an EVM browser wallet extension. No wallet was detected.');}},300);
async function connect(){
 const next=wallets[Number($('wallet-choice').value)]?.provider;if(!next)throw Error('Connect a browser wallet first.');
 if(provider){provider.removeListener?.('accountsChanged',changed);provider.removeListener?.('chainChanged',changed);}
 provider=next;provider.on?.('accountsChanged',changed);provider.on?.('chainChanged',changed);invalidate();
 await rpc('eth_requestAccounts');if(BigInt(await rpc('eth_chainId'))!==46630n){status('Approve switching to Robinhood Chain Testnet in your wallet…');await switchNetwork(provider);}
 account=(await rpc('eth_accounts'))[0];await ready();$('account').textContent='Connected: '+account+' · Testnet 46630';if(!$('carrier').value)$('carrier').value=account;share();await allowance();status('Connected. Choose the carrier, then preview. Test funding help is below the wallet controls.');
}
$('connect').onclick=()=>action(connect);$('network').onclick=()=>action(connect);
for(const s of ['buy','sell'])$(s).onclick=()=>{if(state.busy)return;side=s;invalidate();for(const k of ['buy','sell'])$(k).setAttribute('aria-pressed',String(k===s));$('amount').textContent=s==='buy'?'0.00001 test ETH':'0.000001 TEST';$('amount-note').textContent=s==='buy'?'Fixed demo amount · network gas is extra':'1,000,000,000,000 raw units · 18 decimals';status('Trade changed. Preview again.');};
$('carrier').oninput=()=>{invalidate();share();};$('wallet-choice').onchange=()=>{invalidate();account=null;status('Wallet selection changed. Connect again.');};
$('use-me').onclick=()=>{if(!account){status('Connect your wallet first.');return;}$('carrier').value=account;invalidate();share();};
$('copy').onclick=()=>action(async()=>{share();if(!$('share').value)throw Error('Enter a valid carrier address.');try{await navigator.clipboard.writeText($('share').value);status('Link copied. The visitor can change its carrier; attribution is not locked.');}catch{$('share').select();status('Copy the selected link.');}});
async function allowance(){const [n]=decode(await rpc('eth_call',[{to:TEST_TOKEN,data:'0xdd62ed3e'+word(account)+word(SELL_ADAPTER)},'latest']),1);$('allowance').textContent=`Current sell allowance: ${compactEth(n)} TEST (${n} raw units). Spender: ${SELL_ADAPTER}`;}
$('preview').onclick=()=>action(async g=>{
 await ready();const trader=account,carrier=beneficiary();status('Simulating a protected trade…');const q=await guardedQuote(rpc,{trader,carrier,side});if(!state.accept(g,q))return;
 $('quote').hidden=false;if(q.status==='approval-required'){$('quote').textContent=`Approval needed: 0.000001 TEST. Current allowance ${q.allowance} raw units. Spender: ${SELL_ADAPTER}. Approval costs test gas.`;status('Approve the exact amount, then preview again.');controls();return;}
 const format=n=>compactEth(n)+(side==='buy'?' TEST':' test ETH');
 $('quote').textContent=`Expected: ${format(q.output)}\nMinimum: ${format(q.minimum)}\nCarrier: ${carrier}\nSender: ${trader}\nPreview valid for 60 seconds · chain 46630\nBlock ${q.block} · Fees included; gas extra.`;controls();
 expiryTimer=setTimeout(()=>{if(state.quote===q||state.quote?.quotedAt===q.quotedAt){invalidate();status('Preview expired. Refresh before confirming.');}},60000);
 status('Review the output and beneficiary, then confirm in your wallet.');
});
async function receipt(){
 const record=state.pending;if(!record)return;await ready();const r=await rpc('eth_getTransactionReceipt',[record.hash]);if(!r){status('Transaction pending or replaced. Check your wallet. You may stop tracking locally; this does not cancel it.');return;}
 const result=receiptResult(r,record);state.update(record.hash,result);invalidate();renderHistory();
 status(result.status==='reverted'?'Transaction reverted. Gas was spent; no successful action was confirmed.':result.payouts.length?'Claim confirmed. The decoded payout is recorded below.':result.credits.length?'Trade confirmed. The actual carrier credit is recorded below.':'Transaction confirmed. Receipt recorded below.');
}
async function send(tx,kind,extra={}){
 if(state.pending)throw Error('Check the pending receipt or stop tracking it before another transaction.');const selectedCarrier=['buy','sell','claim'].includes(kind)?beneficiary():null;status('Review the transaction in your wallet…');const hash=await submit(provider,tx);
 const saved=state.submitted(hash,{kind,from:tx.from,to:tx.to,carrier:selectedCarrier,...extra});invalidate();renderHistory();
 if(!saved){status('Submitted, but browser storage is unavailable. Save this hash before reloading: '+hash);return;}
 await receipt();
}
$('execute').onclick=()=>action(async()=>{await ready();const q=state.quote;if(!q)throw Error('Preview again before sending.');await send(tradeTx(q,account,beneficiary()),q.side,{input:compactEth(q.amount)+(q.side==='buy'?' test ETH':' TEST'),minimum:compactEth(q.minimum)+(q.side==='buy'?' TEST':' test ETH')});});
$('approve').onclick=()=>action(async()=>{await ready();await send(approvalTx(account),'approval');await allowance();});
$('revoke').onclick=()=>action(async()=>{await ready();await send(approvalTx(account,true),'revoke');await allowance();});
$('check-tx').onclick=()=>action(receipt);
$('stop-tracking').onclick=()=>{if(state.busy)return;state.stop();renderHistory();status('Stopped tracking locally. The transaction may still execute. Inspect its explorer link or wallet before sending another.');};
$('refresh').onclick=()=>action(async g=>{await ready();const carrier=beneficiary(),s=await hookSnapshot(rpc,carrier);if(g!==state.generation)return;if(!s.solvent)throw Error('Hook accounting deficit. Actions blocked.');claimable=s.owed;$('owed').textContent=compactEth(s.owed);$('beneficiary').textContent='Beneficiary: '+carrier;$('reward-note').textContent=`Block ${s.block} · ${s.balanced?'Exact accounting match':'Solvent; surplus '+s.surplus+' wei'}. Claim gas can exceed this reward.`;await allowance();status('Carrier rewards refreshed. Claims pay that carrier; the connected wallet pays gas.');});
$('claim').onclick=()=>action(async()=>{await ready();const carrier=beneficiary(),s=await hookSnapshot(rpc,carrier);if(!s.solvent||s.owed===0n)throw Error('No claimable reward or accounting deficit. Refresh.');await send(claimTx(account,carrier),'claim');});
const incoming=new URL(location.href).searchParams.get('carrier');if(incoming){try{$('carrier').value=address(incoming);$('attribution').textContent='This link suggests the carrier above. You can change it before trading.';share();}catch{status('Invalid carrier address in this link. Enter a valid address.');}}
renderHistory();
