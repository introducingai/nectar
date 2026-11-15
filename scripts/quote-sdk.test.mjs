import {test} from 'node:test';import assert from 'node:assert/strict';
import {decodeDelta,quoteTestnetBuy} from '../sdk/quote-testnet.mjs';
const enc=(...v)=>'0x'+v.map(n=>BigInt.asUintN(256,BigInt(n)).toString(16).padStart(64,'0')).join('');
const trader='0x'+'1'.repeat(40),carrier='0x'+'2'.repeat(40),amount=10000000000000n;
const packed=(a,b)=>enc((BigInt.asUintN(128,a)<<128n)|BigInt.asUintN(128,b));
test('packed deltas decode signed halves',()=>{assert.deepEqual(decodeDelta(packed(-amount,99n)),{amount0:-amount,amount1:99n});assert.throws(()=>decodeDelta('0x'));});
function mock(output=10000n){return async(method,params)=>{
 if(method==='eth_chainId')return '0xb626';if(method==='eth_blockNumber')return '0x123';
 if(method==='eth_getCode')return '0x01';if(method==='eth_getBlockByNumber')return {timestamp:'0x'+Math.floor(Date.now()/1000).toString(16)};
 assert.equal(params[1],'0x123');const tx=params[0],s=tx.data.slice(2,10);
 if(s==='2229d0b4'){
 assert.equal(tx.from,trader);assert.equal(BigInt(tx.value),amount);
 const words=tx.data.slice(10).match(/.{64}/g);assert.equal(words.length,13);assert.equal(BigInt('0x'+words[10]),352n);assert.equal(BigInt('0x'+words[11]),32n);assert.equal(BigInt.asIntN(256,BigInt('0x'+words[6])),-amount);
 return packed(-amount,output);
 }
 return {d125105a:enc(2500,500,604800),ef1f600f:enc(0,0,0,0),f2e3655b:enc(0),'86e59fa6':enc(0)}[s];
};}
test('simulation returns net output and conservative integer threshold but no transaction',async()=>{const r=await quoteTestnetBuy(mock(),{trader,carrier});assert.equal(r.minimumReceivedTokenUnits,9950n);assert.equal(r.executionReady,false);assert.equal(r.data,undefined);});
test('invalid sizes, slippage and zero output fail closed',async()=>{for(const v of [{amount:0n},{amount:1n<<200n},{slippageBps:501}])await assert.rejects(quoteTestnetBuy(mock(),{trader,carrier,...v}));await assert.rejects(quoteTestnetBuy(mock(0n),{trader,carrier}));});
