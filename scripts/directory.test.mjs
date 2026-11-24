import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectDirectory,inspectOffer,OFFERS} from '../sdk/directory.mjs';
const carrier='0x'+'1'.repeat(40);
const words=(...n)=>'0x'+n.map(x=>BigInt(x).toString(16).padStart(64,'0')).join('');
async function rpc(method,args){
 if(method==='eth_chainId')return '0xb626';
 if(method==='eth_blockNumber')return '0x64';
 if(method==='eth_getCode')return '0x1234';
 if(method==='eth_getBlockByNumber')return {timestamp:'0x3e8'};
 if(method==='eth_call'){
  assert.equal(args[1],'0x64');
  const s=args[0].data.slice(0,10);
  return s==='0xd125105a'?words(2500,500,604800):s==='0xef1f600f'?words(0,0,0,0):words(0);
 }
 throw Error('unexpected method');
}
test('directory preserves units and provenance without promoting a live read to verification',async()=>{
 const [r]=await inspectDirectory(rpc,carrier,OFFERS,{nowSeconds:1000});
 assert.equal(r.status,'observed');assert.equal(r.productionVerified,false);
 assert.equal(r.snapshot.terms.buyPips,2500n);assert.equal(r.environment,'testnet');
 assert.equal(r.evidenceLevel,'operator-reported');assert.equal(r.verification,'live-read-only');
});
test('stale and wrong-chain entries fail closed without leaking endpoint details',async()=>{
 for(const provider of [rpc,()=>{throw Error('https://secret.example/key')}]){
  const [r]=await inspectDirectory(provider,carrier,OFFERS,{nowSeconds:2000});
  assert.equal(r.status,'unavailable');assert.equal(r.snapshot,undefined);
  assert.ok(!JSON.stringify(r).includes('secret.example'));
 }
 const [r]=await inspectDirectory(()=> '0x1',carrier);
 assert.equal(r.status,'unavailable');
});
test('external programs cannot inherit native reads or notice semantics',async()=>{
 await assert.rejects(inspectOffer(rpc,{...OFFERS[0],kind:'external'},carrier),/program-specific/);
});
