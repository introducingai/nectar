import { KeyObject, sign, verify } from 'node:crypto';

// Protocol v1: pure ML-DSA-65 with an empty FIPS 204 context. The signed message
// is this fixed ASCII prefix, including its final NUL, followed by the file bytes.
const prefix = Buffer.from('nectar/payout-report/v1\0', 'ascii');
export const maxReportBytes = 16 * 1024 * 1024;
export const signatureBytes = 3309;

function checkKey(key, role) {
  if (!(key instanceof KeyObject) || key.type !== role || key.asymmetricKeyType !== 'ml-dsa-65') {
    throw TypeError('Expected an ML-DSA-65 ' + role + ' key');
  }
}

function reportMessage(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > maxReportBytes) {
    throw TypeError('Supply a nonempty payout report of at most 16 MiB as bytes');
  }
  // Snapshot the bytes once. Parsing gates the report type; signature verification
  // authenticates the original bytes, including field order and whitespace.
  const message = Buffer.concat([prefix, bytes]);
  const report = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(message.subarray(prefix.length)));
  if (report?.schema !== 1 || !['matched', 'review', 'empty'].includes(report.status)
      || !Array.isArray(report.batches) || !Array.isArray(report.unlinked)
      || typeof report.program !== 'string' || typeof report.beneficiary !== 'string'
      || typeof report.asset !== 'string' || typeof report.period !== 'string') {
    throw TypeError('Expected a Nectar version 1 payout report');
  }
  return message;
}

export function signPayoutReport(reportBytes, privateKey) {
  checkKey(privateKey, 'private');
  return sign(null, reportMessage(reportBytes), privateKey);
}

export function verifyPayoutReport(reportBytes, signature, trustedPublicKey) {
  checkKey(trustedPublicKey, 'public');
  if (!(signature instanceof Uint8Array) || signature.length !== signatureBytes) return false;
  return verify(null, reportMessage(reportBytes), trustedPublicKey, signature);
}
