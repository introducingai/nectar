import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {brief} from '../sdk/research/feed.mjs';

const {values} = parseArgs({options:{
  view:{type:'string', default:'all'}, watch:{type:'string', multiple:true, default:[]},
  json:{type:'boolean'}, at:{type:'string'}
}});
const data = JSON.parse(await readFile(new URL('../research/programs.json', import.meta.url), 'utf8'));
const now = values.at ? new Date(values.at) : new Date();
const rows = brief(data, {view:values.view, watch:values.watch, now});
if (values.json) {
  console.log(JSON.stringify({schema:1, asOf:now.toISOString(), rows}, null, 2));
} else {
  console.log('# Nectar research · ' + now.toISOString().slice(0, 10));
  if (!rows.length) console.log('\nNo current matches. Run the all view to inspect review dates.');
  for (const row of rows) {
    console.log('\n## ' + row.name + ' · ' + row.stage);
    console.log(row.status + ' | checked ' + row.checked + ' | review by ' + row.recheckBy + ' UTC');
    console.log('\n' + row.observation + '\n\n' + row.eligibilityAndCost + '\n\nNext: ' + row.next);
    console.log('\n' + row.sources.map((url,i) => '[Source ' + (i+1) + '](' + url + ')').join(' · '));
  }
}
