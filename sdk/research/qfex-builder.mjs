/** Read a redacted export of the 2026-10-29 QFEX builder-code endpoint. */
export function readQfexBuilderConfig(record) {
  if (!record || typeof record.builder_code !== 'string' || !record.builder_code.trim()) throw Error('Missing builder code or alias');
  const builder = record.builder_fee_share_bps, venue = record.qfex_fee_share_bps;
  if (!Number.isInteger(builder) || !Number.isInteger(venue) || builder < 0 || venue < 5000 || builder + venue > 10000) {
    throw Error('Invalid QFEX fee share configuration');
  }
  if (record.$schema && record.$schema !== 'https://api.qfex.com/contracts/2026-10-29/schemas/BuilderCodeDetails.json') {
    throw Error('Unsupported builder response schema');
  }
  const timestamps = [record.created_at, record.updated_at];
  if (timestamps.some(value => typeof value !== 'string' || !/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) ||
      Date.parse(record.updated_at) < Date.parse(record.created_at)) throw Error('Invalid configuration timestamps');
  return {program:'qfex-builders', apiVersion:'2026-10-29', evidence:'configured-fee-share', builder:record.builder_code,
    builderShareBps:builder, venueShareBps:venue, updatedAt:record.updated_at};
}
