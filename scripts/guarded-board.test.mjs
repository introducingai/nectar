import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guardedQuote,ADAPTER,SELL_ADAPTER,TEST_TOKEN} from '../public/guarded.mjs';
import {HOOK,MANAGER} from '../public/live.mjs';
const enc=(...v)=>'0x'+v.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
const trader='0x'+'1'.repeat(40),carrier='0x'+'2'.repeat(40);
function fixture({wrongPool=false,mismatch=false,surplus=false,revert=false,allowance=1000000000000n,balance=9603839659742n}={}){
 const buys=[];
 const rpc=async(m,p)=>{
  assert.ok(['eth_chainId','eth_blockNumber','eth_getCode','eth_getBlockByNumber','eth_getBalance','eth_call'].includes(m),'read-only methods');
  if(m==='eth_chainId')return '0xb626';
  if(m==='eth_blockNumber')return '0x123';
  assert.ok(p[0]==='0x123'||p[1]==='0x123','pinned block');
  if(m==='eth_getCode')return '0x1234';
  if(m==='eth_getBlockByNumber')return {timestamp:'0x'+Math.floor(Date.now()/1000).toString(16)};
  if(m==='eth_getBalance')return mismatch?'0x0':surplus?'0x2':'0x1';
  const sel=p[0].data.slice(2,10);
  if(p[0].to===TEST_TOKEN)return sel==='70a08231'?enc(balance):enc(allowance);
  if(p[0].to===ADAPTER||p[0].to===SELL_ADAPTER){
   if(sel==='481c6a75')return enc(BigInt(MANAGER));
   if(sel==='182148ef')return enc(0,BigInt('0x4a71693f45b6a206389e0e847002f4ecfac6ccc5'),wrongPool?500:3000,60,BigInt(HOOK));
   const sell=p[0].to===SELL_ADAPTER;assert.equal(sel,sell?'dc234f5a':'59a87bc1');assert.equal(p[0].from,trader);assert.equal(BigInt(p[0].value),sell?0n:10000000000000n);
   if(sell)assert.equal(BigInt('0x'+p[0].data.slice(10,74)),1000000000000n);
   buys.push(BigInt('0x'+p[0].data.slice(sell?74:10,sell?138:74)));
   if(revert)throw Error('reverted');return enc(9603839659742n);
  }
  return {d125105a:enc(2500,500,604800),ef1f600f:enc(0,0,0,0),'7b284c1d':enc(10000,3000,0),c4db327c:enc(0),'3427bad9':enc(0),'86e59fa6':enc(0),b251a1ea:enc(1),'481c6a75':enc(BigInt(MANAGER))}[sel];
 };return {rpc,buys};
}
test('guarded quote simulates twice with protected minimum on one block',async()=>{const f=fixture();const q=await guardedQuote(f.rpc,{trader,carrier});assert.equal(q.minimum,9555820461443n);assert.deepEqual(f.buys,[1n,q.minimum]);});
test('guarded quote refuses wrong pool and accounting mismatch before swapping',async()=>{for(const opt of [{wrongPool:true},{mismatch:true}]){const f=fixture(opt);await assert.rejects(guardedQuote(f.rpc,{trader,carrier}));assert.equal(f.buys.length,0);}});
test('guarded quote propagates execution reverts and rejects invalid policy',async()=>{await assert.rejects(guardedQuote(fixture({revert:true}).rpc,{trader,carrier}),/reverted/);await assert.rejects(guardedQuote(fixture().rpc,{trader,carrier,slippageBps:501}),/Slippage/);});

test('sell simulation uses token input, zero ETH value and protected native minimum',async()=>{const f=fixture();const q=await guardedQuote(f.rpc,{trader,carrier,side:'sell'});assert.equal(q.status,'simulated');assert.equal(q.amount,1000000000000n);assert.deepEqual(f.buys,[1n,q.minimum]);});
test('consumed sell approval returns actionable state without simulating or sending',async()=>{const f=fixture({allowance:0n});const q=await guardedQuote(f.rpc,{trader,carrier,side:'sell'});assert.equal(q.status,'approval-required');assert.equal(q.requiredAllowance,1000000000000n);assert.equal(f.buys.length,0);});
test('sell rejects insufficient balance and invalid side',async()=>{await assert.rejects(guardedQuote(fixture({balance:0n}).rpc,{trader,carrier,side:'sell'}),/Insufficient/);await assert.rejects(guardedQuote(fixture().rpc,{trader,carrier,side:'other'}),/Invalid side/);});
test('SDK exposes the same guarded simulation as the board',async()=>{const {quoteGuardedTestnet}=await import('../sdk/guarded-testnet.mjs');assert.equal(quoteGuardedTestnet,guardedQuote);});

test('one wei surplus still permits protected simulation',async()=>{const q=await guardedQuote(fixture({surplus:true}).rpc,{trader,carrier});assert.equal(q.status,'simulated');});
