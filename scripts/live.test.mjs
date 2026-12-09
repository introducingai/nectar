import {test} from 'node:test';import assert from 'node:assert/strict';import {snapshot,decode,eth}from '../public/live.mjs';
const enc=(...v)=>'0x'+v.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
test('rejects wrong chain before contract reads',async()=>{await assert.rejects(snapshot(async()=> '0x1','0x'+'1'.repeat(40)),/Wrong network/);});
test('strict decoder and exact wei formatting',()=>{assert.throws(()=>decode('0x',1));assert.equal(eth(2499999999999n),'0.000002499999999999');});
const carrier='0x'+'1'.repeat(40);
function mockRpc(timestamp=Math.floor(Date.now()/1000)){
 return async(m,p)=>{
 if(m==='eth_chainId')return '0xb626';
 if(m==='eth_blockNumber')return '0x123';
 if(m==='eth_getCode')return '0x1234';
 if(m==='eth_getBlockByNumber')return {timestamp:'0x'+timestamp.toString(16)};
 assert.equal(p[1],'0x123');
 if(m==='eth_getBalance')return '0x65';
 const s=p[0].data.slice(2,10);
 return ({d125105a:enc(2500,500,604800),ef1f600f:enc(0,0,0,0),'98905c81':enc(10000),'7a2a2a2b':enc(90),'6ad55660':enc(10),'86e59fa6':enc(0),b251a1ea:enc(1)})[s];
 };
}
test('consistent block and liability reconciliation',async()=>{
 const s=await snapshot(mockRpc(),carrier);assert.equal(s.balanced,true);assert.equal(s.owed,0n);assert.equal(s.outstanding,1n);
});

test('rejects a block at or past the five-minute cutoff',async t=>{
 const timestamp=1700000000;
 t.mock.method(Date,'now',()=>timestamp*1000+300000);
 await assert.rejects(snapshot(mockRpc(timestamp),carrier),/stale or future block/);
 await assert.rejects(snapshot(mockRpc(timestamp-1),carrier),/stale or future block/);
});

test('a near-limit board snapshot only stays fresh for the rest of the block window',async t=>{
 const timestamp=1700000000;
 let now=timestamp*1000+299250;
 const panel={dataset:{}}, nodes={};
 const get=id=>nodes[id]??={addEventListener(name,fn){this[name]=fn;},setAttribute(){},replaceChildren(){},append(){}};
 get('rpc-url').value='https://rpc.example.test';
 get('carrier-address').value=carrier;
 get('market-select').value='curve';
 globalThis.document={getElementById:get,querySelector:()=>panel,createElement:()=>({append(){}}),createTextNode:value=>value};
 t.after(()=>{delete globalThis.document;});
 t.mock.method(Date,'now',()=>now);
 const rpc=mockRpc(timestamp);
 t.mock.method(globalThis,'fetch',async(_url,{body})=>{
  const {method,params}=JSON.parse(body);
  const result=await rpc(method,params);
  return {ok:true,json:async()=>({result})};
 });
 const timers=new Map();
 t.mock.method(globalThis,'setTimeout',(run,delay)=>{timers.set(run,now+delay);return run;});
 t.mock.method(globalThis,'clearTimeout',id=>timers.delete(id));
 const advance=ms=>{
  now+=ms;
  for(const [run,due] of timers)if(due<=now){timers.delete(run);run();}
 };
 await import('../public/live.mjs?freshness-test');
 await get('refresh-live').onclick();
 assert.equal(panel.dataset.state,'success');
 advance(749);
 assert.equal(panel.dataset.state,'success');
 advance(1);
 assert.equal(panel.dataset.state,'stale');
 assert.match(get('live-status').textContent,/five minutes old/);
 await get('refresh-live').onclick();
 assert.equal(panel.dataset.state,'error');
 assert.match(get('live-status').textContent,/stale or future block/);
});

test('clearing or superseding a read invalidates late responses',async()=>{
 const {createReadSession}=await import('../public/live.mjs');
 const session=createReadSession();const first=session.begin();assert.equal(session.current(first),true);
 const second=session.begin();assert.equal(first.signal.aborted,true);assert.equal(session.current(first),false);assert.equal(session.current(second),true);
 session.cancel();assert.equal(second.signal.aborted,true);assert.equal(session.current(second),false);
});

import {hookSnapshot,HOOK,MANAGER,MARKET} from '../public/live.mjs';
function hookRpc({held=84649680143n,manager=BigInt(MANAGER),age=0,missing=false}={}) {
 return async(m,p)=>{
  if(m==='eth_chainId')return '0xb626';
  if(m==='eth_blockNumber')return '0x92ad123';
  assert.equal(p[0]==='0x92ad123'||p[1]==='0x92ad123',true,'every read uses the same block');
  if(m==='eth_getCode')return missing?'0x':'0x1234';
  if(m==='eth_getBlockByNumber')return {timestamp:'0x'+(Math.floor(Date.now()/1000)-age).toString(16)};
  if(m==='eth_getBalance')return '0x'+held.toString(16);
  assert.equal(p[0].to,HOOK);
  const s=p[0].data.slice(2,10),args=p[0].data.slice(10);
  if(['d125105a','ef1f600f','c4db327c'].includes(s))assert.equal(args,MARKET);
  if(s==='7b284c1d'){assert.equal(args.length,320);assert.equal(BigInt('0x'+args.slice(128,192)),3000n);assert.equal(BigInt('0x'+args.slice(192,256)),60n);}
  const values={d125105a:enc(2500,500,604800),ef1f600f:enc(1000,200,604800,2000000000),'7b284c1d':enc(10000,3000,0),c4db327c:enc(123), '3427bad9':enc(84649680142n),'86e59fa6':enc(0),b251a1ea:enc(1),'481c6a75':enc(manager)};
  assert.ok(values[s],'known selector');return values[s];
 };
}
test('v4 snapshot reconciles aggregate liabilities, not just selected pool',async()=>{
 const s=await hookSnapshot(hookRpc(),'0x'+'1'.repeat(40));
 assert.equal(s.balanced,true);assert.equal(s.poolCreator,123n);assert.equal(s.creator,84649680142n);assert.equal(s.fee,10000n);assert.equal(s.lpFee,3000n);assert.equal(s.pending[3],2000000000n);
});
test('v4 exposes accounting mismatch',async()=>{assert.equal((await hookSnapshot(hookRpc({held:1n}),'0x'+'1'.repeat(40))).balanced,false);});
test('v4 refuses wrong manager, missing code and stale data',async()=>{
 for(const options of [{manager:1n},{missing:true},{age:600}])await assert.rejects(hookSnapshot(hookRpc(options),'0x'+'1'.repeat(40)));
});
test('unsolicited ETH remains solvent and is exposed as surplus',async()=>{const s=await hookSnapshot(hookRpc({held:84649680144n}),'0x'+'1'.repeat(40));assert.equal(s.balanced,false);assert.equal(s.solvent,true);assert.equal(s.surplus,1n);assert.equal(s.deficit,0n);});
