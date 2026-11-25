import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleLounge} from '../server/lounge.mjs';
test('shared human and agent room assigns distinct slots, deduplicates retries and bounds the queue',async()=>{
  const sql=new DatabaseSync(':memory:');sql.exec(readFileSync('drizzle/0001_lounge.sql','utf8'));
  const db={prepare(query){
    const statement=sql.prepare(query);
    const bind=(...args)=>({all:()=>({results:statement.all(...args)}),first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)})});
    return {...bind(),bind};
  }};
  const url='https://example.org/api/lounge',now=600000;
  const post=body=>handleLounge(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),db,now);
  const a={id:crypto.randomUUID(),alias:'Scout',role:'agent',kind:'track',content:'amber'};
  assert.equal((await post(a)).status,201);assert.equal((await post(a)).status,200);
  assert.equal((await post({...a,content:'violet'})).status,409);
  assert.equal((await post({...a,id:crypto.randomUUID(),role:'human',kind:'message',content:'A public lead'})).status,201);
  for(let i=1;i<8;i++)assert.equal((await post({...a,id:crypto.randomUUID()})).status,201);
  assert.equal((await post({...a,id:crypto.randomUUID()})).status,429);
  const room=await (await handleLounge(new Request(url),db,now)).json();
  assert.deepEqual(room.selections.map(s=>s.slot),[11,12,13,14,15,16,17,18]);assert.equal(room.messages[0].content,'A public lead');
  assert.equal((await post({...a,content:'unknown'})).status,400);
});
