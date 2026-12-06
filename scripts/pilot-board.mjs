import {readFileSync, writeFileSync} from 'node:fs';
import {brief} from '../sdk/research/feed.mjs';
import {reconcileSettlements} from '../sdk/research/settlement.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const receipt = 'https://explorer.testnet.chain.robinhood.com/tx/';

export function buildPilotBoard() {
  const native = {
    id:'nectar-v4-rehearsal', name:'Nectar v4 rehearsal', type:'native-testnet', network:'Robinhood Chain testnet · 46630',
    rate:'0.25% buy / 0.05% sell at deployment', recipient:'Carrier address encoded in the swap',
    action:'An attributed trade earns fee-funded credit, capped by the fee collected. Read current terms and pending cuts on the Board before routing.',
    proof:'The operator recorded 25,507,877,902 wei credited across a buy and sell, then 25,507,877,901 wei paid to the carrier. One wei remained in the contract.',
    evidence:'Operator-reported testnet receipts', checked:'2026-11-15',
    sources:[{label:'Buy receipt',url:receipt+'0xf7debb8ec30a9ba404d26f4378ff88bc66c85ce3c3d2db0f764f91859e280b72'},
      {label:'Sell receipt',url:receipt+'0x7e50e42a322c247ee912d6bc0aa42c9b43e261acd658be19d82ad942e0357103'},
      {label:'Carrier claim',url:receipt+'0xee7d4289c1287ad01b2c391561f571171e1c011b3ba9249b722fbdec1ccb5261'}],
  };
  const records = brief(read('research/programs.json')).filter(row => row.pilot);
  const offers = [native, ...records.map(row=>({
    id:row.id,name:row.name,type:'external-terms',network:row.network,...row.pilot,
    evidence:'Issuer documentation', checked:row.checked, recheckBy:row.recheckBy,
    sources:row.sources.map((url,index)=>({url,label:index===0?'Program terms':new URL(url).pathname.split('/').at(-1).replaceAll('-',' ')})),
  }))];
  writeFileSync('dist/integration-offers.json', JSON.stringify({schema:1, offers},null,2)+'\n');
  const cards = offers.map(offer => {
    const links = offer.sources.map(source=>'<a href="'+escape(source.url)+'">'+escape(source.label)+'</a>').join(' · ');
    return '<details class="pilot-offer"><summary><span class="pilot-source">'+escape(offer.evidence)+'</span><strong>'+escape(offer.name)+'</strong><span>'+escape(offer.rate)+'</span></summary>'+
      '<dl><dt>Who earns</dt><dd>'+escape(offer.recipient)+'</dd><dt>Qualifying action</dt><dd>'+escape(offer.action)+'</dd><dt>Payment evidence</dt><dd>'+escape(offer.proof)+'</dd></dl>'+
      '<p class="pilot-meta">'+escape(offer.network)+' · Reviewed '+escape(offer.checked)+(offer.recheckBy?' · <span data-review-by="'+escape(offer.recheckBy)+'">Recheck by '+escape(offer.recheckBy)+' UTC</span>':'')+'</p>'+
      '<p class="pilot-links">'+links+'</p></details>';
  }).join('\n');
  const samples = ['credits','receipts'].map(kind => read('examples/fixtures/pilot-'+kind+'.json'));
  const report = reconcileSettlements(...samples);
  const engine = readFileSync('sdk/research/settlement.mjs','utf8').replace('export function reconcileSettlements','function reconcileSettlements');
  const checker = readFileSync('templates/payout-check.html','utf8')
    .replace('/* NECTAR_ENGINE */', () => engine)
    .replace('/* NECTAR_SAMPLES */', () => JSON.stringify(samples));
  writeFileSync('dist/payout-check.html',checker);
  writeFileSync('dist/example-payout-report.json',JSON.stringify(report,null,2)+'\n');
  const formatAmount = raw => {
    const scale = 10n**BigInt(report.decimals), amount=BigInt(raw);
    return String(amount/scale)+'.'+String(amount%scale).padStart(report.decimals,'0').slice(0,2);
  };
  const sample = [['Credited',report.creditedRaw],['Received',report.receivedRaw],['Difference',report.differenceRaw]].map(
    ([label,value]) => '<div><dt>'+label+'</dt><dd>'+formatAmount(value)+'</dd></div>').join('');
  const boardPath='dist/index.html', board=readFileSync(boardPath,'utf8');
  for(const mark of ['<!-- pilot-offers -->','<!-- pilot-report -->']){
    if (!board.includes(mark)) throw Error('Missing Board insertion point '+mark);
  }
  writeFileSync(boardPath,board.replace('<!-- pilot-offers -->',cards).replace('<!-- pilot-report -->',sample));
}
