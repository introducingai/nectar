import {guardedQuote} from '../public/guarded.mjs';
import {hookSnapshot,word} from '../public/live.mjs';
/** One block for the complete report. Never signs, approves, or broadcasts. */
export async function runCarrierDemo(rpc,{trader,carrier}) {
 word(trader);word(carrier);
 if(BigInt(trader)===0n||BigInt(carrier)===0n)throw Error('Nonzero public addresses required');
 if(BigInt(await rpc('eth_chainId',[]))!==46630n)throw Error('Wrong chain: expected 46630');
 const block=await rpc('eth_blockNumber',[]);
 if(!/^0x[0-9a-f]+$/i.test(block))throw Error('Invalid block');
 const allowed=new Set(['eth_chainId','eth_blockNumber','eth_call','eth_getCode','eth_getBalance','eth_getBlockByNumber']);
 const pinned=async(method,params)=>{
  if(!allowed.has(method))throw Error('Read-only method required');
  if(method==='eth_blockNumber')return block;
  if(method==='eth_chainId')return '0xb626';
  const tag=method==='eth_getBlockByNumber'?params[0]:params[1];
  if(tag!==block)throw Error('Unpinned read refused');
  return rpc(method,params);
 };
 const snapshot=await hookSnapshot(pinned,carrier);
 if(!snapshot.balanced)throw Error('Hook accounting mismatch');
 const checks=[];
 for(const side of ['buy','sell']){
  try {
   const quote=await guardedQuote(pinned,{trader,carrier,side});
   checks.push({side,status:quote.status==='simulated'?'pass':'blocked',quote});
  } catch {
   // Never include raw provider errors, which can contain credentials or endpoint URLs.
   checks.push({side,status:'failed',reason:'Simulation failed. Check trader funds, TEST balance, adapter deployment and RPC support.'});
  }
 }
 return {schema:'nectar-carrier-demo/v1',mode:'READ ONLY — no transaction sent',chainId:'46630',block:BigInt(block).toString(),trader,carrier,
  status:checks.every(c=>c.status==='pass')?'pass':'incomplete',
  accounting:{status:'pass',held:snapshot.held,creator:snapshot.creator,carrier:snapshot.outstanding,claimable:snapshot.owed},
  terms:snapshot.terms,pending:snapshot.pending,checks,
  scope:'Fixed-size buy and sell simulations on the isolated test pool. No live execution or payout is proved by this report; fees included, gas excluded.'};
}
