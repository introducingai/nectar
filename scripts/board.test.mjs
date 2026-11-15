import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('calculator splits fees and bounds bounty by fee',()=>{
 const nodes={}; const get=id=>nodes[id]??=( {value:0,style:{setProperty(){}},addEventListener(t,fn){this[t]=fn},setAttribute(){}} );
 for(const [id,value] of Object.entries({size:1,fee:1,bounty:.25,extra:0}))get(id).value=value;
 vm.runInNewContext(readFileSync('public/index.html','utf8').match(/<script>([\s\S]*?)<\/script>/)[1],{document:{getElementById:get}});
 assert.equal(get('j-trader').textContent,'0.01 ETH');
 assert.equal(get('j-carrier').textContent,'0.0025 ETH');
 assert.equal(get('j-creator').textContent,'0.0075 ETH');
 get('side-sell').click(); assert.equal(get('j-carrier').textContent,'0.0005 ETH');
 get('fee').value=.25;get('bounty').value=2;get('extra').value=.5;get('fee').input();
 assert.equal(get('j-creator').textContent,'0 ETH');
 assert.equal(get('j-trader').textContent,'0.0075 ETH');
});
