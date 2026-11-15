import {readOffer,hookData} from './carrier.mjs';
import {V4_TESTNET} from './testnet.mjs';
const ROUTER='0xaB33fe3443554BB61f10d0ce59D765a0E2AB2aeb';
const w=n=>BigInt.asUintN(256,BigInt(n)).toString(16).padStart(64,'0');
const a=s=>{if(!/^0x[0-9a-f]{40}$/i.test(s))throw Error('Invalid trader address');return s.slice(2).padStart(64,'0');};
export function decodeDelta(result){
 if(!/^0x[0-9a-f]{64}$/i.test(result))throw Error('Invalid swap delta');
 const n=BigInt(result);return {amount0:BigInt.asIntN(128,n>>128n),amount1:BigInt.asIntN(128,n)};
}
/** Simulation only. Deliberately returns no sendable transaction: test router has no minOut. */
export async function quoteTestnetBuy(rpc,{trader,carrier,amount=10000000000000n,slippageBps=50}){
 a(trader);hookData(trader);
 if(typeof amount!=='bigint'||amount<=0n||amount>100000000000000n)throw Error('Test buy must be positive and at most 0.0001 ETH');
 if(!Number.isInteger(slippageBps)||slippageBps<0||slippageBps>500)throw Error('Slippage must be 0..500 basis points');
 const offer=await readOffer(rpc,{...V4_TESTNET,carrier});
 for(const address of [ROUTER,V4_TESTNET.manager])if(await rpc('eth_getCode',[address,offer.block])==='0x')throw Error('Missing test infrastructure');
 // PoolKey (5 words), SwapParams (3), TestSettings (2), bytes offset (1).
 const key=V4_TESTNET.key;
 const data='0x2229d0b4'+a(key.currency0)+a(key.currency1)+w(key.fee)+w(key.tickSpacing)+a(key.hooks)+w(1)+w(-amount)+w(4295128740n)+w(0)+w(0)+w(352)+w(32)+hookData(carrier).slice(2);
 const result=await rpc('eth_call',[{from:trader,to:ROUTER,data,value:'0x'+amount.toString(16)},offer.block]);
 const delta=decodeDelta(result);
 if(delta.amount0!==-amount||delta.amount1<=0n)throw Error('Unexpected fill or nonpositive output');
 const minimumReceived=delta.amount1*BigInt(10000-slippageBps)/10000n;
 if(minimumReceived===0n)throw Error('Minimum received rounds to zero');
 return {mode:'SIMULATION ONLY — no transaction sent',block:offer.block,inputWei:amount,expectedTokenUnits:delta.amount1,minimumReceivedTokenUnits:minimumReceived,slippageBps,carrier, pending:offer.pending,
  executionReady:false,reason:'The deployed test router does not enforce minOut. This minimum is a calculated policy threshold, not an on-chain guarantee. A guarded execution adapter is required before broadcasting.',
  quoteScope:'Exact-input native ETH buy on the isolated test pool; output includes pool and hook fees, excludes gas. State changes after this block can invalidate it.'};
}
