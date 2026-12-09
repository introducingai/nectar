import {bountyRange,claimBenchmark} from './economics.mjs';
import {guardedQuote,TEST_TOKEN} from '../public/guarded.mjs';
import {hookSnapshot,word,decode} from '../public/live.mjs';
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
 if(!snapshot.solvent)throw Error('Hook accounting mismatch');
 const [nativeBalance,tokenResult]=await Promise.all([pinned('eth_getBalance',[trader,block]),pinned('eth_call',[{to:TEST_TOKEN,data:'0x70a08231'+word(trader)},block])]);
 const balances={nativeWei:BigInt(nativeBalance),testRaw:decode(tokenResult,1)[0]};
 let gasPriceWei=null;
 try { const raw=await rpc('eth_gasPrice',[]);if(/^0x[0-9a-f]+$/i.test(raw))gasPriceWei=BigInt(raw); }catch{}
 const checks=[];
 for(const side of ['buy','sell']){
  const required=side==='buy'?10000000000000n:1000000000000n,available=side==='buy'?balances.nativeWei:balances.testRaw;
  if(available<required){checks.push({side,status:'blocked',reason:side==='buy'?'insufficient-native-input':'insufficient-test-token',available,required,shortfall:required-available,unit:side==='buy'?'wei':'raw TEST units',note:'Input balance only; actual transactions also require native gas.'});continue;}
  try {
   const quote=await guardedQuote(pinned,{trader,carrier,side});
   const rate=snapshot.terms[side==='buy'?0:1];
   const earnings=quote.status==='simulated'?bountyRange({side,amount:quote.amount,output:quote.output,bountyPips:rate,hookFeePips:snapshot.fee}):null;
   checks.push({side,status:quote.status==='simulated'?'pass':'blocked',quote,earnings,claimCostContext:earnings&&gasPriceWei!==null?claimBenchmark(earnings,gasPriceWei,rate,snapshot.fee):{status:'unavailable',note:'No gas benchmark available; this is not zero cost.'}});
  } catch {
   // Never include raw provider errors, which can contain credentials or endpoint URLs.
   checks.push({side,status:'failed',reason:'Simulation failed. Check trader funds, TEST balance, adapter deployment and RPC support.'});
  }
 }
 return {schema:'nectar-carrier-demo/v2',mode:'READ ONLY — no transaction sent',chainId:'46630',block:BigInt(block).toString(),trader,carrier,
  status:checks.every(c=>c.status==='pass')?'pass':'incomplete',
  accounting:{status:'pass',exactMatch:snapshot.balanced,surplus:snapshot.surplus,held:snapshot.held,creator:snapshot.creator,carrier:snapshot.outstanding,claimable:snapshot.owed},
  balances,terms:{buyPips:snapshot.terms[0],sellPips:snapshot.terms[1],noticeSeconds:snapshot.terms[2],buyPercent:Number(snapshot.terms[0])/10000,sellPercent:Number(snapshot.terms[1])/10000},pending:snapshot.pending,checks,
  scope:'Fixed-size buy and sell simulations on the isolated test pool. No live execution or payout is proved by this report; fees included, gas excluded.'};
}

