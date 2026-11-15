import {test} from 'node:test';import assert from 'node:assert/strict';import {snapshot,decode,eth}from '../public/live.mjs';
const enc=(...v)=>'0x'+v.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
const carrier='0x'+'1'.repeat(40);
test('rejects wrong chain before contract reads',async()=>{await assert.rejects(snapshot(async()=> '0x1',carrier),/Wrong network/);});
test('strict decoder and exact wei formatting',()=>{assert.throws(()=>decode('0x',1));assert.equal(eth(2499999999999n),'0.000002499999999999');});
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
