import {readPrelaunchInstruments} from '../sdk/research/premarkets.mjs';
try {
  const rows = await readPrelaunchInstruments();
  console.log(JSON.stringify({schema:1, checkedAt:new Date().toISOString(), rows},null,2));
} catch (err) {
  console.error('Premarket scan unavailable. ' + err.message);
  process.exitCode=1;
}
