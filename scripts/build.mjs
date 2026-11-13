import {cpSync,mkdirSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
cpSync('public/index.html','dist/index.html');
