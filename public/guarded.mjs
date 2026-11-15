import {word,decode,HOOK,MANAGER,hookSnapshot} from './live.mjs';
export const ADAPTER='0x1ea8014643f368a3da6a142993acdfd52199c2b3';
const w=n=>n.toString(16).padStart(64,'0');
export async function guardedQuote(rpc,{trader,carrier,slippageBps=50}){
 word(trader);word(carrier);
 if(BigInt(trader)===0n||BigInt(carrier)===0n)throw Error('Use nonzero trader and carrier addresses.');
 if(!Number.isInteger(slippageBps)||slippageBps<0||slippageBps>500)throw Error('Slippage must be 0–500 basis points.');
 const snap=await hookSnapshot(rpc,carrier),block='0x'+BigInt(snap.block).toString(16);
 if(!snap.balanced)throw Error('Hook accounting mismatch.');
 if(await rpc('eth_getCode',[ADAPTER,block])==='0x')throw Error('No guarded adapter deployed.');
 const read=(data,n)=>rpc('eth_call',[{to:ADAPTER,data},block]).then(x=>decode(x,n));
 const [manager,key,header]=await Promise.all([read('0x481c6a75',1),read('0x182148ef',5),rpc('eth_getBlockByNumber',[block,false])]);
 const expected=[0n,BigInt('0x4a71693f45b6a206389e0e847002f4ecfac6ccc5'),3000n,60n,BigInt(HOOK)];
 if(manager[0]!==BigInt(MANAGER)||key.some((v,i)=>v!==expected[i]))throw Error('Adapter pool or manager mismatch.');
 const deadline=BigInt(header.timestamp)+300n,amount=10000000000000n;
 const simulate=min=>rpc('eth_call',[{from:trader,to:ADAPTER,value:'0x'+amount.toString(16),data:'0x59a87bc1'+w(min)+w(deadline)+word(carrier)},block]).then(x=>decode(x,1)[0]);
 const output=await simulate(1n),minimum=output*BigInt(10000-slippageBps)/10000n;
 if(minimum===0n)throw Error('Minimum output rounds to zero.');
 const protectedOutput=await simulate(minimum);
 if(protectedOutput<minimum)throw Error('Protected simulation returned insufficient output.');
 return {block:snap.block,amount,output,minimum,protectedOutput,deadline,slippageBps};
}
