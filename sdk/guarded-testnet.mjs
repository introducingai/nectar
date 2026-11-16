// Shared with the board to keep pool validation and calldata identical.
// Read-only fixed-size testnet simulation; never approves or broadcasts.
export {guardedQuote as quoteGuardedTestnet, ADAPTER, SELL_ADAPTER, TEST_TOKEN} from '../public/guarded.mjs';
