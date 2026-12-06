import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { open, unlink } from 'node:fs/promises';
import { maxReportBytes, signatureBytes, signPayoutReport, verifyPayoutReport } from '../sdk/research/payout-signature.mjs';

const usage = [
  'Usage: node examples/payout-signature.mjs keygen PRIVATE.pem PUBLIC.pem',
  '       node examples/payout-signature.mjs sign REPORT.json PRIVATE.pem SIGNATURE',
  '       node examples/payout-signature.mjs verify REPORT.json TRUSTED_PUBLIC.pem SIGNATURE',
].join('\n');
const keyLimit = 64 * 1024;

// Read at most the observed size plus one, even if another process grows the file.
async function readInput(path, limit) {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    const size = stat.size;
    if (!stat.isFile() || size > limit) throw Error(`Expected a regular file of at most ${limit} bytes: ${path}`);
    const buffer = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset !== size) throw Error(`Input changed during read: ${path}`);
    return buffer.subarray(0, size);
  } finally {
    await file.close();
  }
}

async function writeNewFiles(entries) {
  const created = [];
  try {
    for (const [path, data] of entries) {
      const file = await open(path, 'wx', 0o600);
      created.push(path);
      try {
        await file.writeFile(data);
      } finally {
        await file.close();
      }
    }
  } catch (error) {
    for (const path of created) await unlink(path);
    throw error;
  }
}

async function main([command, ...paths]) {
  if (command === 'keygen' && paths.length === 2) {
    const { privateKey, publicKey } = generateKeyPairSync('ml-dsa-65');
    await writeNewFiles([
      [paths[0], privateKey.export({ format: 'pem', type: 'pkcs8' })],
      [paths[1], publicKey.export({ format: 'pem', type: 'spki' })],
    ]);
    console.log('Created ML-DSA-65 key pair. Keep the private key offline and share the public key through a trusted channel.');
    return;
  }

  if (!['sign', 'verify'].includes(command) || paths.length !== 3) throw Error(usage);
  const [reportPath, keyPath, signaturePath] = paths;
  const [report, pem] = await Promise.all([readInput(reportPath, maxReportBytes), readInput(keyPath, keyLimit)]);
  if (command === 'sign') {
    const signature = signPayoutReport(report, createPrivateKey(pem));
    await writeNewFiles([[signaturePath, signature]]);
    console.log('Created detached ML-DSA-65 payout report signature.');
    return;
  }

  // createPublicKey also accepts private keys. Only accept a single public PEM here.
  const publicPem = pem.toString('ascii').trim();
  if (!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PUBLIC KEY-----$/.test(publicPem)) {
    throw Error('Verification requires a trusted SPKI PUBLIC KEY PEM.');
  }
  const signature = await readInput(signaturePath, signatureBytes);
  if (!verifyPayoutReport(report, signature, createPublicKey(publicPem))) throw Error('Signature verification failed.');
  console.log('Valid ML-DSA-65 signature for these exact report bytes and the supplied public key.');
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
