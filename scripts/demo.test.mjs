import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runCarrierDemo} from '../sdk/demo.mjs';
import {HOOK,MANAGER} from '../public/live.mjs';
import {ADAPTER,SELL_ADAPTER,TEST_TOKEN} from '../public/guarded.mjs';
const enc=(...v)=>'0x'+v.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
const inputs={trader:'0x'+'1'.repeat(40),carrier:'0x'+'2'.repeat(40)};
function mock({approval=1000000000000n,failBuy=false,held=1n,native=100000000000000n,tokens=2000000000000n,chain='0xb626'}={}){
 let captures=0;
 return async(m,p)=>{
  assert.ok(['eth_gasPrice','eth_chainId','eth_blockNumber','eth_getCode','eth_getBalance','eth_call','eth_getBlockByNumber'].includes(m));
  if(m==='eth_gasPrice')return '0x989680';
  if(m==='eth_chainId')return chain;
  if(m==='eth_blockNumber'){assert.equal(++captures,1);return '0x123';}
  assert.equal(m==='eth_getBlockByNumber'?p[0]:p[1],'0x123');
  if(m==='eth_getCode')return '0x1234';
  if(m==='eth_getBalance')return '0x'+(p[0]===inputs.trader?native:held).toString(16);
  if(m==='eth_getBlockByNumber')return {timestamp:'0x'+Math.floor(Date.now()/1000).toString(16)};
  const {to,data}=p[0],s=data.slice(2,10);
  if(to===TEST_TOKEN)return enc(s==='70a08231'?tokens:approval);
  if(to===ADAPTER||to===SELL_ADAPTER){
   if(s==='481c6a75')return enc(BigInt(MANAGER));
   if(s==='182148ef')return enc(0,BigInt(TEST_TOKEN),3000,60,BigInt(HOOK));
   if(failBuy&&to===ADAPTER)throw Error('secret-rpc-key');
   return enc(1000000000000n);
  }
  return {d125105a:enc(2500,500,604800),ef1f600f:enc(0,0,0,0),'7b284c1d':enc(10000,3000,0),c4db327c:enc(0),'3427bad9':enc(0),'86e59fa6':enc(0),b251a1ea:enc(1),'481c6a75':enc(BigInt(MANAGER))}[s];
 };
}
test('demo pins the complete report and passes only two protected simulations',async()=>{const r=await runCarrierDemo(mock(),inputs);assert.equal(r.status,'pass');assert.equal(r.block,'291');assert.deepEqual(r.checks.map(c=>c.status),['pass','pass']);});
test('missing approval is incomplete rather than simulated success',async()=>{const r=await runCarrierDemo(mock({approval:0n}),inputs);assert.equal(r.status,'incomplete');assert.equal(r.checks[1].status,'blocked');});
test('provider details cannot leak through a failed trade report',async()=>{const r=await runCarrierDemo(mock({failBuy:true}),inputs);assert.equal(r.status,'incomplete');assert.equal(r.checks[1].status,'pass');assert.ok(!JSON.stringify(r,(_,v)=>typeof v==='bigint'?v.toString():v).includes('secret-rpc-key'));});
test('wrong chain and insolvent accounting stop the demo',async()=>{await assert.rejects(runCarrierDemo(mock({chain:'0x1'}),inputs),/Wrong chain/);await assert.rejects(runCarrierDemo(mock({held:0n}),inputs),/accounting mismatch/);});

test('unfunded newcomer receives exact separate shortfalls',async()=>{const r=await runCarrierDemo(mock({native:0n,tokens:0n}),inputs);assert.equal(r.checks[0].shortfall,10000000000000n);assert.equal(r.checks[1].shortfall,1000000000000n);assert.equal(r.terms.buyPips,2500n);});


test('surplus ETH does not block a demo report',async()=>{const r=await runCarrierDemo(mock({held:2n}),inputs);assert.equal(r.status,'pass');assert.equal(r.accounting.surplus,1n);assert.equal(r.accounting.exactMatch,false);});
