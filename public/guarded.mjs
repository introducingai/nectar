import {word,decode,HOOK,MANAGER,hookSnapshot} from './live.mjs';
export const ADAPTER='0x1ea8014643f368a3da6a142993acdfd52199c2b3';
export const SELL_ADAPTER='0x0c2611ae576ce1e171abe118dfd7705a7de1762c';
export const TEST_TOKEN='0x4a71693f45b6a206389e0e847002f4ecfac6ccc5';
const w=n=>n.toString(16).padStart(64,'0');
export async function guardedQuote(rpc,{trader,carrier,slippageBps=50,side='buy'}){
 if(!['buy','sell'].includes(side))throw Error('Invalid side.');
 const adapter=side==='sell'?SELL_ADAPTER:ADAPTER;
 word(trader);word(carrier);
 if(BigInt(trader)===0n||BigInt(carrier)===0n)throw Error('Use nonzero trader and carrier addresses.');
 if(!Number.isInteger(slippageBps)||slippageBps<0||slippageBps>500)throw Error('Slippage must be 0–500 basis points.');
 const snap=await hookSnapshot(rpc,carrier),block='0x'+BigInt(snap.block).toString(16);
 if(!snap.solvent)throw Error('Hook accounting mismatch.');
 if(await rpc('eth_getCode',[adapter,block])==='0x')throw Error('No guarded adapter deployed.');
 const read=(data,n)=>rpc('eth_call',[{to:adapter,data},block]).then(x=>decode(x,n));
 const [manager,key,header]=await Promise.all([read('0x481c6a75',1),read('0x182148ef',5),rpc('eth_getBlockByNumber',[block,false])]);
 const expected=[0n,BigInt(TEST_TOKEN),3000n,60n,BigInt(HOOK)];
 if(manager[0]!==BigInt(MANAGER)||key.some((v,i)=>v!==expected[i]))throw Error('Adapter pool or manager mismatch.');
 const deadline=BigInt(header.timestamp)+300n,amount=side==='sell'?1000000000000n:10000000000000n;
 const base={trader:trader.toLowerCase(),carrier:carrier.toLowerCase(),chainId:'0xb626',quotedAt:Date.now(),side,adapter,block:snap.block,amount,deadline,slippageBps,pending:snap.pending,mode:'SIMULATION ONLY — no transaction sent'};
 if(side==='sell'){
  const tokenRead=data=>rpc('eth_call',[{to:TEST_TOKEN,data},block]).then(x=>decode(x,1)[0]);
  const [balance,allowance]=await Promise.all([tokenRead('0x70a08231'+word(trader)),tokenRead('0xdd62ed3e'+word(trader)+word(adapter))]);
  if(balance<amount)throw Error('Insufficient TEST balance for the fixed test sell.');
  if(allowance<amount)return {...base,status:'approval-required',allowance,requiredAllowance:amount};
 }
 const simulate=min=>{
  const tx={from:trader,to:adapter,value:side==='sell'?'0x0':'0x'+amount.toString(16),data:side==='sell'?'0xdc234f5a'+w(amount)+w(min)+w(deadline)+word(carrier):'0x59a87bc1'+w(min)+w(deadline)+word(carrier)};
  return rpc('eth_call',[tx,block]).then(x=>decode(x,1)[0]);
 };
 const output=await simulate(1n),minimum=output*BigInt(10000-slippageBps)/10000n;
 if(minimum===0n)throw Error('Minimum output rounds to zero.');
 const protectedOutput=await simulate(minimum);
 if(protectedOutput<minimum)throw Error('Protected simulation returned insufficient output.');
 return {...base,status:'simulated',output,minimum,protectedOutput};
}
