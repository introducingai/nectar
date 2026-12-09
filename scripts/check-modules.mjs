import {readdirSync} from 'node:fs';import {execFileSync} from 'node:child_process';
for(const file of readdirSync('public').filter(f=>/\.(mjs|js)$/.test(f)))execFileSync(process.execPath,['--check','public/'+file],{stdio:'inherit'});
