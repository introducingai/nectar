import {readFile} from 'node:fs/promises';
import {readQfexBuilderConfig} from '../sdk/research/qfex-builder.mjs';
try {
  if (process.argv.length !== 3) throw Error('Usage: node examples/qfex-builder-config.mjs redacted-builder-code.json');
  const configuration = readQfexBuilderConfig(JSON.parse(await readFile(process.argv[2], 'utf8')));
  console.log(JSON.stringify(configuration, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
