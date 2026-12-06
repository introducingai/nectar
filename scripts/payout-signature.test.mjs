import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const examples = fileURLToPath(new URL('../examples/', import.meta.url));
const reportCli = join(examples, 'payout-report.mjs');
const signatureCli = join(examples, 'payout-signature.mjs');

function run(script, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { timeout: 10000 });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return result;
}

function success(...args) {
  const result = run(signatureCli, ...args);
  assert.equal(result.status, 0, result.stderr.toString());
}

function rejected(...args) {
  assert.notEqual(run(signatureCli, ...args).status, 0);
}

test('detached payout signatures work with the settlement CLI', async t => {
  try {
    generateKeyPairSync('ml-dsa-65');
  } catch (error) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major > 24 || (major === 24 && minor >= 6)) throw error;
    t.skip('Node crypto provider lacks ML-DSA-65');
    return;
  }

  const dir = mkdtempSync(join(tmpdir(), 'nectar-signature-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const privateKey = join(dir, 'private.pem');
  const publicKey = join(dir, 'public.pem');
  const report = join(dir, 'report.json');
  const signature = join(dir, 'report.sig');

  const result = run(reportCli, join(examples, 'fixtures/pilot-credits.json'),
    join(examples, 'fixtures/pilot-receipts.json'));
  // The pilot fixture's discrepancy sets exit status 2 and still yields a complete report.
  assert.equal(result.status, 2, result.stderr.toString());
  assert.equal(JSON.parse(result.stdout).status, 'review');
  writeFileSync(report, result.stdout);
  success('keygen', privateKey, publicKey);
  if (process.platform !== 'win32') assert.equal(statSync(privateKey).mode & 0o077, 0);
  success('sign', report, privateKey, signature);
  success('verify', report, publicKey, signature);
  const signedBytes = readFileSync(signature);
  assert.equal(signedBytes.length, 3309);

  await t.test('changing an amount or only its JSON formatting breaks verification', () => {
    const changed = join(dir, 'changed.json');
    const edited = JSON.parse(result.stdout);
    edited.creditedRaw = '0';
    writeFileSync(changed, JSON.stringify(edited, null, 2) + '\n');
    rejected('verify', changed, publicKey, signature);
    writeFileSync(changed, JSON.stringify(JSON.parse(result.stdout)));
    rejected('verify', changed, publicKey, signature);
  });

  await t.test('verification requires the independently supplied matching public key', () => {
    const otherKey = join(dir, 'other-public.pem');
    success('keygen', join(dir, 'other-private.pem'), otherKey);
    rejected('verify', report, otherKey, signature);
    rejected('verify', report, privateKey, signature);
    rejected('verify', report, signature);
  });

  await t.test('a classical key cannot silently downgrade payout signing', () => {
    const classical = generateKeyPairSync('ed25519');
    const keyPath = join(dir, 'ed25519.pem');
    writeFileSync(keyPath, classical.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    const sigPath = join(dir, 'classical.sig');
    rejected('sign', report, keyPath, sigPath);
    assert.equal(existsSync(sigPath), false);
  });

  await t.test('damaged, truncated and other-purpose ML-DSA signatures fail closed', () => {
    const changed = join(dir, 'changed.sig');
    const damaged = Buffer.from(signedBytes);
    damaged[0] ^= 1;
    writeFileSync(changed, damaged);
    rejected('verify', report, publicKey, changed);
    writeFileSync(changed, signedBytes.subarray(0, signedBytes.length - 1));
    rejected('verify', report, publicKey, changed);
    writeFileSync(changed, sign(null, result.stdout, readFileSync(privateKey)));
    rejected('verify', report, publicKey, changed);
  });

  await t.test('keygen and sign leave existing outputs intact', () => {
    const savedPrivate = readFileSync(privateKey);
    const savedPublic = readFileSync(publicKey);
    rejected('keygen', privateKey, join(dir, 'another.pem'));
    const sparePrivate = join(dir, 'spare.pem');
    rejected('keygen', sparePrivate, publicKey);
    assert.equal(existsSync(sparePrivate), false, 'orphaned private key after collision');
    assert.ok(readFileSync(privateKey).equals(savedPrivate), 'existing private key changed');
    assert.ok(readFileSync(publicKey).equals(savedPublic), 'existing public key changed');
    rejected('sign', report, privateKey, signature);
    assert.deepEqual(readFileSync(signature), signedBytes);
    success('verify', report, publicKey, signature);
  });
});
