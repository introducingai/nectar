import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, extname} from 'node:path';

export function buildWorker() {
  const types = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
    '.css':'text/css', '.svg':'image/svg+xml', '.txt':'text/plain'};
  function files(dir) {
    return readdirSync(dir,{withFileTypes:true}).flatMap(entry => {
      const path=join(dir,entry.name);
      return entry.isDirectory() ? files(path) : [path.slice('public/'.length)];
    });
  }
  const paths = [...files('public'), 'integration-offers.json','example-payout-report.json','payout-check.html'];
  const assets = Object.fromEntries(paths.map(path=>{
    const type = types[extname(path)];
    if (!type) throw Error('Declare content type for Board asset '+path);
    return ['/'+path,[type,readFileSync(join('dist',path),'utf8')]];
  }));
  const handler = readFileSync('server/index.mjs','utf8');
  const lounge = readFileSync('server/lounge.mjs','utf8').replace("import {readSubmission} from './index.mjs';", '');
  const dispatch = readFileSync('server/board-fetch.mjs','utf8').replace("import {handleLounge} from './lounge.mjs';", '').replace("import {handleIntake} from './index.mjs';", '');
  mkdirSync('dist/server',{recursive:true});
  writeFileSync('dist/server/index.js',handler+'\n'+lounge+'\n'+dispatch+'\nconst assets='+JSON.stringify(assets)+';\nexport default {fetch:(req,env)=>serveBoard(req,env,assets)};\n');
}
