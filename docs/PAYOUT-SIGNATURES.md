# Signed payout reports

A wallet or terminal operator can attach a detached ML-DSA-65 signature to the JSON downloaded from Payout Check or produced by `examples/payout-report.mjs`. The recipient can check the original file against an independently trusted operator key. This is useful when finance and engineering exchange a report after a settlement period. A report marked `review` keeps that status after signing.

## Operator

Use Node 24.6 or later with ML-DSA-65 available in its crypto provider. The commands work offline. Save signing keys outside the repository in a private directory. The CLI writes an **unencrypted** PKCS#8 private key with owner-only permissions on POSIX. Protect the directory and backups, and configure appropriate ACLs on Windows. Generate a dedicated key for each operator.

Run from the repository root. Generate the pair once. Sign each report after reviewing it.

```sh
mkdir -m 700 "$HOME/nectar-signing"
node examples/payout-signature.mjs keygen "$HOME/nectar-signing/private.pem" "$HOME/nectar-signing/public.pem"
node examples/payout-signature.mjs sign nectar-payout-report.json "$HOME/nectar-signing/private.pem" nectar-payout-report.sig
```

Exchange the public key through an authenticated channel during pilot onboarding. The partner should store that exact key alongside the operator identity. Keep the private key with the operator. Send the original report and signature as files.

## Recipient

```sh
node examples/payout-signature.mjs verify nectar-payout-report.json trusted-operator.pem nectar-payout-report.sig
```

Exit status zero means the signer held the private key corresponding to the supplied public key and the report bytes verify. Any other status means verification failed or could not run. Check the beneficiary, program, asset, period and underlying records for the intended settlement. A valid old report can be presented again. This format carries no trusted timestamp. On key compromise, stop accepting that key and confirm the replacement through the onboarding channel. Previously received reports require independent evidence of when they were signed.

## Wire format and compatibility

Version 1 uses pure ML-DSA-65 (FIPS 204) with an empty algorithm context. The signed message is the ASCII text `nectar/payout-report/v1`, one zero byte, then the exact UTF-8 report file. The signature is 3,309 raw bytes. Public keys use SPKI PEM. Reformatting, adding a newline or re-exporting the JSON can change the bytes. The SDK checks basic report type and caps inputs at 16 MiB. Verification authenticates the artifact. Independent source reconciliation establishes what was actually paid.

An independent recipient can verify the same file with OpenSSL 3.5 and a trusted public key:

```sh
(printf 'nectar/payout-report/v1\000' && cat nectar-payout-report.json) > payout-message.bin
openssl pkeyutl -verify -pubin -inkey trusted-operator.pem -rawin -in payout-message.bin -sigfile nectar-payout-report.sig
```

The SDK exports `signPayoutReport(reportBytes, privateKey)` and `verifyPayoutReport(reportBytes, signature, trustedPublicKey)` from `sdk/research/payout-signature.mjs`. Pass Uint8Array bytes and Node KeyObject instances. Verification returns false for a mismatched or malformed signature and throws for invalid report or key inputs. Consumers should treat both as failure.

The signature authenticates an off-chain file. Wallet transactions, account recovery, contract administration and claims still follow the chain's existing authorization rules. This feature has received functional tests and interoperability checks. It has not undergone an independent security audit.

References: [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) and [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html).
