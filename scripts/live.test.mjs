import {test} from 'node:test';import assert from 'node:assert/strict';import {snapshot,decode,eth}from '../public/live.mjs';
const enc=(...v)=>'0x'+v.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
test('rejects wrong chain before contract reads',async()=>{await assert.rejects(snapshot(async()=> '0x1','0x'+'1'.repeat(40)),/Wrong network/);});
test('strict decoder and exact wei formatting',()=>{assert.throws(()=>decode('0x',1));assert.equal(eth(2499999999999n),'0.000002499999999999');});
test('consistent block and liability reconciliation',async()=>{
 const rpc=async(m,p)=>{
 if(m==='eth_chainId')return '0xb626';
 if(m==='eth_blockNumber')return '0x123';
 if(m==='eth_getCode')return '0x1234';
 if(m==='eth_getBlockByNumber')return {timestamp:'0x'+Math.floor(Date.now()/1000).toString(16)};
 assert.equal(p[1],'0x123');
 if(m==='eth_getBalance')return '0x65';
 const s=p[0].data.slice(2,10);
 return ({d125105a:enc(2500,500,604800),ef1f600f:enc(0,0,0,0),'98905c81':enc(10000),'7a2a2a2b':enc(90),'6ad55660':enc(10),'86e59fa6':enc(0),b251a1ea:enc(1)})[s];
 };
 const s=await snapshot(rpc,'0x'+'1'.repeat(40));assert.equal(s.balanced,true);assert.equal(s.owed,0n);assert.equal(s.outstanding,1n);
});

test('clearing or superseding a read invalidates late responses',async()=>{
 const {createReadSession}=await import('../public/live.mjs');
 const session=createReadSession();const first=session.begin();assert.equal(session.current(first),true);
 const second=session.begin();assert.equal(first.signal.aborted,true);assert.equal(session.current(first),false);assert.equal(session.current(second),true);
 session.cancel();assert.equal(second.signal.aborted,true);assert.equal(session.current(second),false);
});
