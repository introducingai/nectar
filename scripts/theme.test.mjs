import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('public/theme.js','utf8');
function boot(saved,blocked=false){
 const root={dataset:{}},events={},control={addEventListener:(name,fn)=>events.select=fn};
 const media={matches:true,addEventListener:(name,fn)=>events.system=fn};
 const storage={getItem(){if(blocked)throw Error();return saved;},setItem(k,v){if(blocked)throw Error();saved=v;}};
 vm.runInNewContext(source,{document:{documentElement:root,addEventListener:(name,fn)=>events.ready=fn,getElementById:()=>control},window:{matchMedia:()=>media},localStorage:storage});
 events.ready();return {root,control,media,events,saved:()=>saved};
}
test('theme follows system until overridden, persists selection, and can return to system',()=>{
 const x=boot(null);assert.equal(x.root.dataset.theme,'dark');
 x.control.value='light';x.events.select();assert.equal(x.saved(),'light');
 x.events.system();assert.equal(x.root.dataset.theme,'light');
 x.control.value='system';x.events.select();assert.equal(x.root.dataset.theme,'dark');
 x.media.matches=false;x.events.system();assert.equal(x.root.dataset.theme,'light');
 assert.equal(boot('dark').root.dataset.theme,'dark');
});
test('unavailable storage and invalid saved preferences do not break theme controls',()=>{
 const x=boot(null,true);x.control.value='light';assert.doesNotThrow(()=>x.events.select());assert.equal(x.root.dataset.theme,'light');
 assert.equal(boot('invalid').control.value,'system');
});
