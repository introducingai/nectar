// Read-only instrument discovery. A derivative listing alone provides no farmer eligibility evidence.
export async function readPrelaunchInstruments(fetchPage = fetch) {
  const instruments = new Map();
  const cursors = new Set();
  let cursor = '';
  for (let page = 0; page < 5; page++) {
    const url = new URL('https://api.bybit.com/v5/market/instruments-info');
    url.search = new URLSearchParams({category:'linear', status:'PreLaunch', limit:'100', cursor});
    const response = await fetchPage(url,{signal:AbortSignal.timeout(8000), redirect:'error'});
    if (!response.ok) throw Error('Instrument source unavailable: HTTP ' + response.status);
    const {retCode, result} = await response.json();
    if (retCode !== 0 || result?.category !== 'linear' || !Array.isArray(result.list)) {
      throw Error('Unexpected instrument response');
    }
    for (const item of result.list) {
      if (item.isPreListing !== true || item.status !== 'PreLaunch') continue;
      if (![item.symbol,item.baseCoin,item.quoteCoin,item.contractType].every(v=>typeof v==='string' && v.length)) {
        throw Error('Incomplete instrument identity');
      }
      instruments.set(item.symbol,{venue:'Bybit',instrument:item.contractType,symbol:item.symbol,
        base:item.baseCoin,quote:item.quoteCoin,phase:item.preListingInfo?.curAuctionPhase ?? null,
        evidence:'venue listing',source:'https://bybit-exchange.github.io/docs/v5/market/instrument'});
    }
    cursor = result.nextPageCursor;
    if (cursor === '') return [...instruments.values()];
    if (typeof cursor !== 'string' || cursors.has(cursor)) throw Error('Invalid pagination cursor');
    cursors.add(cursor);
  }
  throw Error('Page budget exhausted; scan incomplete');
}
