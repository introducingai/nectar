import {word,decode,HOOK} from './live.mjs';
import {ADAPTER,SELL_ADAPTER,TEST_TOKEN} from './guarded.mjs';
export const CHAIN=46630n, ZERO='0x'+'0'.repeat(40);
const w=n=>BigInt(n).toString(16).padStart(64,'0');
export function address(a){a=a.trim();word(a);if(BigInt(a)===0n)throw Error('Use a nonzero carrier address.');return a.toLowerCase();}
export function tradeTx(q,trader,carrier){
 if(q.status!=='simulated'||!['buy','sell'].includes(q.side)||q.minimum<=0n)throw Error('Preview a protected trade first.');
 const sell=q.side==='sell';
 if(q.adapter!==(sell?SELL_ADAPTER:ADAPTER)||q.amount!==(sell?1000000000000n:10000000000000n))throw Error('Unexpected trade configuration.');
 return {from:address(trader),to:q.adapter,value:sell?'0x0':'0x'+q.amount.toString(16),data:sell?'0xdc234f5a'+w(q.amount)+w(q.minimum)+w(q.deadline)+word(address(carrier)):'0x59a87bc1'+w(q.minimum)+w(q.deadline)+word(address(carrier))};
}
export function approvalTx(trader,revoke=false){return {from:address(trader),to:TEST_TOKEN,value:'0x0',data:'0x095ea7b3'+word(SELL_ADAPTER)+w(revoke?0n:1000000000000n)};}
export function claimTx(trader,carrier){return {from:address(trader),to:HOOK,value:'0x0',data:'0xe52e8981'+word(ZERO)+word(address(carrier))};}
export async function assertWallet(provider,trader){
 const chain=await provider.request({method:'eth_chainId'});
 const accounts=await provider.request({method:'eth_accounts'});
 if(BigInt(chain)!==CHAIN)throw Error('Select Robinhood Chain Testnet (46630) in your wallet.');
 if(!accounts[0]||accounts[0].toLowerCase()!==address(trader))throw Error('Wallet account changed. Connect again.');
}
export async function submit(provider,tx){
 await assertWallet(provider,tx.from);
 await provider.request({method:'eth_call',params:[tx,'latest']});
 const gas=BigInt(await provider.request({method:'eth_estimateGas',params:[tx]}));
 await assertWallet(provider,tx.from);
 return provider.request({method:'eth_sendTransaction',params:[{...tx,gas:'0x'+(gas*120n/100n).toString(16)}]});
}
export function credits(logs){return logs.filter(l=>!l.removed).map(l=>{
 const [token,side,notional,amount]=decode(l.data,4);
 if(token!==0n||![0n,1n].includes(side))throw Error('Unexpected credit event.');
 return {hash:l.transactionHash,block:BigInt(l.blockNumber),carrier:'0x'+l.topics[2].slice(-40),side:side===1n?'Buy':'Sell',amount,notional};
});}
