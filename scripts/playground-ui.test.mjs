import test from 'node:test';import assert from 'node:assert/strict';
// Minimal DOM harness imports the actual UI module; no wallet or network broadcasts.
test('UI preserves input, restores focus, exposes pending recovery and wires failed connect listeners',async()=>{
 const elements=new Map();class Element{constructor(){this.value='';this.hidden=false;this.disabled=false;this.isConnected=true;this.attributes={};this.children=[];this.textContent='';}setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];}append(...v){this.children.push(...v);}replaceChildren(...v){this.children=v;}focus(){document.activeElement=this;}select(){}closest(){return this;}}
 const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 const listeners={};let saved=JSON.stringify([{hash:'0x'+'a'.repeat(64),chainId:'0xb626',from:'0x'+'1'.repeat(40),to:'0x'+'2'.repeat(40),kind:'buy',status:'pending'}]);
 globalThis.document={getElementById:el,querySelector:s=>s==='.live-panel'?null:el('main'),querySelectorAll:()=>[...elements.values()],createElement:()=>new Element(),addEventListener(){},activeElement:el('preview')};
 globalThis.window={localStorage:{getItem:()=>saved,setItem:(_,v)=>saved=v},addEventListener:(n,f)=>listeners[n]=f,dispatchEvent(){}};globalThis.location={href:'https://example.test/playground.html'};globalThis.Option=class extends Element{constructor(t,v){super();this.textContent=t;this.value=v;}};
 await import('../public/playground.mjs?ui-test');
 assert.equal(el('check-tx').hidden,false);el('carrier').value='preserved';await el('preview').onclick();assert.match(el('status').textContent,/Connect/);assert.equal(el('carrier').value,'preserved');assert.equal(document.activeElement,el('preview'));
 el('stop-tracking').onclick();assert.equal(el('check-tx').hidden,true);assert.match(saved,/tracking stopped/);assert.match(el('status').textContent,/does not cancel|may still execute/);
 const calls=[],on=[];const provider={on:(n)=>on.push(n),request:async r=>{calls.push(r.method);if(r.method==='eth_requestAccounts')return ['0x'+'1'.repeat(40)];if(r.method==='eth_chainId')return '0x1';if(r.method==='wallet_switchEthereumChain')throw {code:4001};throw Error(r.method);}};
 listeners['eip6963:announceProvider']({detail:{provider,info:{name:'Mock'}}});el('wallet-choice').value='0';await el('connect').onclick();assert.deepEqual(on,['accountsChanged','chainChanged']);assert.ok(calls.includes('wallet_switchEthereumChain'));assert.match(el('status').textContent,/cancelled/);assert.ok(!calls.includes('eth_sendTransaction'));
 await new Promise(r=>setTimeout(r,310));delete globalThis.document;delete globalThis.window;delete globalThis.location;delete globalThis.Option;
});
