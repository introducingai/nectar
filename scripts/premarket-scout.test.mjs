import test from 'node:test';
import assert from 'node:assert/strict';
import {readPrelaunchInstruments} from '../sdk/research/premarkets.mjs';
const sample = {symbol:'DEMOUSDT',contractType:'LinearPerpetual',baseCoin:'DEMO',quoteCoin:'USDT',
  isPreListing:true,status:'PreLaunch',preListingInfo:{curAuctionPhase:'ContinuousTrading'}};
function page(list,nextPageCursor) {
  return new Response(JSON.stringify({retCode:0,result:{category:'linear',list,nextPageCursor}}));
}
test('all pages contribute only premarket instrument identities',async()=>{
  const urls=[];
  const rows=await readPrelaunchInstruments(async url=>{
    urls.push(url);
    return urls.length===1 ? page([sample,{...sample,symbol:'OLD',isPreListing:false}],'second')
      : page([sample,{...sample,symbol:'OTHERUSDT',baseCoin:'OTHER'}],'');
  });
  assert.equal(urls[1].searchParams.get('cursor'),'second');
  assert.deepEqual(rows.map(r=>r.symbol),['DEMOUSDT','OTHERUSDT']);
  assert.deepEqual(rows.map(r=>r.evidence),['venue listing','venue listing']);
});
test('a failed or looping second page cannot produce a complete brief',async()=>{
  let calls=0;
  await assert.rejects(readPrelaunchInstruments(async()=>++calls===1?page([sample],'next'):new Response('',{status:429})),/429/);
  await assert.rejects(readPrelaunchInstruments(async()=>page([sample],'next')),/cursor/);
});
