import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('public/index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(js);
if(!html.includes('not a live quote')) throw Error('Missing provenance');
console.log('Inline JavaScript syntax and prototype provenance checks passed');
