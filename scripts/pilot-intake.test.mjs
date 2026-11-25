import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {serveBoard} from '../server/board-fetch.mjs';

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync('drizzle/0000_integration_requests.sql','utf8'));
  return {prepare(query) {
    const stmt=sql.prepare(query);
    return {bind(...args){return {
      run:async()=>({meta:stmt.run(...args)}), first:async()=>stmt.get(...args),
    }}};
  }};
}
const origin='https://nectar.example';
const sample=()=>({id:crypto.randomUUID(),project:'Wallet',program:'QFEX',contact:'@demo',question:'Can we reconcile our November statement?'});
const post=(body, env, headers={})=>serveBoard(new Request(origin+'/api/integration-requests',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body),
}),env,{});
test('intake persists once, verifies retry and enforces the same daily cap under retries', async()=>{
  const env={DB:database()}, row=sample();
  assert.equal((await post(row,env)).status,201);
  assert.equal((await post(row,env)).status,200);
  assert.equal((await post({...row,contact:'different'},env)).status,409);
  for(let i=1;i<25;i++) assert.equal((await post(sample(),env)).status,201);
  assert.equal((await post(sample(),env)).status,429);
  assert.equal((await post(row,env)).status,200);
});
test('invalid, cross-origin, oversize and unavailable intake return visible failures', async()=>{
  const env={DB:database()};
  assert.equal((await post(sample(),env,{Origin:'https://other.example'})).status,403);
  assert.equal((await post({...sample(),contact:''},env)).status,400);
  assert.equal((await post({...sample(),question:'a'.repeat(9000)},env)).status,400);
  assert.equal((await post(sample(),{})).status,503);
});
test('Board assets bypass storage and private intake has no public read endpoint',async()=>{
  const assets={'/index.html':['text/html','Board'],'/playground.html':['text/html','Playground']};
  for(const path of ['/','/playground','/playground.html']){
    const response=await serveBoard(new Request(origin+path),{},assets);
    assert.equal(response.status,200);
  }
  const head=await serveBoard(new Request(origin+'/',{method:'HEAD'}),{},assets);
  assert.equal(await head.text(),'');
  assert.equal((await serveBoard(new Request(origin+'/api/integration-requests'),{},assets)).status,405);
  assert.equal((await serveBoard(new Request(origin+'/missing'),{},assets)).status,404);
});
