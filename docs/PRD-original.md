# Nectar Standard PRD — historical draft

> Status update, 20 November 2026: this is the original 12 November design record, not the current delivery status or ABI. See [current scope and delivery plan](ROADMAP.md), [current interface](../src/INectar.sol), [review corrections](REVIEW-RESPONSE-2026-11-13.md) and [testnet evidence](TESTNET-MILESTONE-2026-11-15.md). The hook, SDK, board and testnet execution have advanced beyond the milestones below. Original deployment/test counts, market research and chain-choice questions are historical. Budgeted campaigns are a separate optional extension; native notice guarantees do not extend to budget exhaustion. The original wash-trading and cross-frontend price claims are not universal guarantees.

Nov 12, 2026 · @Zeca

## Summary

Nectar is a small interface a market implements to post, on-chain, what it pays whoever carries a trade to it, and to credit that carrier in the same transaction. The bounty comes out of the market's existing fee, so a trader pays the same price through any frontend.

The research for this PRD changed the claim. Markets paying per-trade referrals already exist: Zora coins pay a trade referrer 0.04% of volume, and Clanker and Doppler pay the launching interface. Each does it in its own format, at a rate the protocol fixes, with no function to read the terms. The gap is narrower than the spec draft said, and more practical:

- **One way to read it.** A bot or agent calls the same function on any market and gets the bounty for a buy and for a sell.
- **Set by the market.** The creator or launchpad chooses the terms per market, and can pay more for buys than sells.
- **Reliable.** Terms can rise at once but fall only after a posted notice period.
- **Works with what exists.** Read-only adapters report Zora-style programs in the same format, so the price list is useful before any market adopts Nectar natively.

What ships first (v0): the interface, a reference mixin, an example curve that uses it, a router that accepts ERC-8021 builder codes, and a test suite. A v4 hook, adapters and a public board follow, each gated on a result.

The name comes from the flower: it advertises a reward to a different species and pays on delivery. The standard is the flower, the posted and visible offer. The payment already exists in places; the advertisement does not.

## Relationship to Seedbox

Nectar is a separate product from Seedbox, with one historical link. Seedbox is leverage on bonding-curve coins, now being built as a layer on Pons. Nectar is a fee-terms standard for any market, and it needs no leverage, no curve of its own and no particular chain.

The link: on 11 November the combined-product idea had three parts, and "posted fees for routing frontends" was one of them. This PRD lifts that part out and treats it as its own standard.

|  | Seedbox | Nectar |
| --- | --- | --- |
| What it is | A trading product | An interface and reference contracts |
| Who uses it | Traders and lenders | Markets, frontends, bots, agents |
| Depends on | Pons curves on Robinhood Chain | Any EVM market |
| Shared code | None required | None required |

They can meet later: if Seedbox ever runs its own market contract, that contract can post Nectar terms like any other market. Nothing in this PRD waits on that.

## Problem and market

Today the trader pays for distribution twice: once to the market and again to the app that carried the trade. The app's fee is a surcharge the trader cannot avoid, and the market has no say in it.

| Who | What they charge per trade | Paid by |
| --- | --- | --- |
| [Pons](https://memecentral.fun/guides/robinhood-chain-launchpads-compared) pool | 1%, split 70% creator and 30% protocol | Trader |
| pump.fun curve | 1.25%, plus 0.45% inside its own app since 17 October 2026 | Trader |
| [fomo](https://degenapps.com/compare-all-apps/) app | 0.50% on top of pool fees | Trader |
| Axiom terminal | 0.95% on top | Trader |
| GMGN, Photon, Trojan, BONKbot | 1% on top | Trader |

A $1,000 buy on a 1% pool through a 1% terminal costs the trader $20. If the pool paid the terminal 0.25% out of its own fee and the terminal charged nothing, the trader would pay $10 and the terminal would earn $2.50. These two figures are illustrative arithmetic, not observed rates.

Three groups feel the current arrangement:

- **New markets cannot buy distribution.** About fifteen launchpads compete on Robinhood Chain and one holds most of the flow. A small one has no standard way to tell every bot and terminal "route here and I pay you".
- **Frontends negotiate one by one.** Each referral program has its own parameter, rate and claim path, so supporting ten markets means ten integrations.
- **Agents cannot shop.** A trading agent choosing between markets has no function to call that returns what each one pays.

Terminal fees and chain lists are from a comparison page updated 8 November 2026; the Pons split is from a guide dated 31 August 2026.

## Prior art and the gap

Every piece of Nectar exists somewhere; no one has put the pieces behind a single readable interface. The spec draft said "the market itself posts nothing". That was wrong for Zora, and this table replaces it.

| System | Who sets the rate | Who pays | Paid per trade to the router | Terms readable on-chain |
| --- | --- | --- | --- | --- |
| [ERC-8021 builder codes](https://formo.so/blog/builder-codes-erc-8021-explained) | Nobody; attribution only | n/a | No, indexers read it off-chain | Code to payout address only |
| [Hyperliquid builder codes](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes) | The frontend, up to 0.1% perps and 1% spot | Trader, after approving a maximum | Yes | No |
| [Zora coins trade referral](https://docs.zora.co/coins/contracts/earning-referral-rewards) | The protocol: 4% of the 1% fee | The market, from its fee | Yes, address passed in hookData | Not documented |
| Clanker interface reward | The protocol and its partners | The market, from LP fees | No, goes to the launching interface | No |
| Doppler integrator fee | The protocol | The market | No, goes to the launching integrator | Not documented |
| Terminal fees (fomo, Axiom, others) | The frontend | Trader | Yes | No |

What that leaves for Nectar:

1. **A common read.** One function with one return shape, on any market, on any EVM chain.
2. **Market-set terms.** Zora pays every router the same 0.04% of volume on every coin. A market that wants flow more should be able to pay more.
3. **Side-aware bounties.** A market wants buys more than sells. No system above lets it price them differently.
4. **A notice guarantee.** A router that builds on posted terms needs to know they cannot drop under it without warning.
5. **A bridge to builder codes.** ERC-8021 identifies the carrier but contracts do not read it. A router that reads the suffix and credits the code's payout address connects the two.

Zora is the closest existing design and the proof that the mechanism works in production. Nectar should be presented as generalising it, not as inventing it.

Limits of this review: the ERC-8021 text itself could not be opened, so its byte layout here comes from a secondary explainer and was checked against the ox reference encoder's source and test vectors. The Clanker and Doppler rows rest on search excerpts.

## Users and jobs

Nectar has two sides and both must want it. The carrier side is the harder one to win, because carriers already earn by charging traders.

| User | Job | What Nectar gives them | Why they might say no |
| --- | --- | --- | --- |
| Market: a launchpad, a curve, a pool creator | Get trades without a business-development team | One setting that every router can read and act on | Gives up part of its fee |
| Carrier: a terminal, wallet, Telegram bot or agent | Earn from flow it routes | Income with no surcharge, so it can undercut rivals on price | Its own 0.5% to 1% fee is larger than most bounties |
| Trader | Pay less | Carriers that can afford to charge nothing on Nectar markets | Does not need to know Nectar exists |
| Indexer or board | List what every market pays | One event and one read function to index | None; this is cheap to add |

The first carriers are unlikely to be the big terminals. They are the ones with no fee today and no leverage to negotiate: small bots, open-source frontends, wallets adding a swap tab, and trading agents that pick venues in code.

## Goals, non-goals and principles

**Goals for v0**

- A carrier integrates a Nectar market from on-chain data alone, with no contact with the market's team.
- Adding Nectar to a market costs one inherited contract and one line in its fee path.
- The trader's price is identical with or without a carrier.
- Posted terms cannot fall without the notice the market itself published.

**Non-goals**

- Not a launchpad, a curve design or a router product. The example curve exists to test the standard.
- Not an attribution standard. ERC-8021 does that.
- No token, no points, no protocol fee on bounties.
- No attempt to stop self-referral on-chain. It cannot be stopped, so the design prices it in.

**Principles**

- The offer is public before the trade. A bounty nobody can read in advance is a rebate program, not a posted price.
- The market pays, never the trader on top.
- Small enough to audit in an afternoon. The interface is four read functions, one claim and three events.

## The standard

A market implements `INectar`: four reads, one claim, three events. This is the v0 interface as built and tested.

```solidity
interface INectar {
    struct Terms {
        uint24 buyPips;   // bounty on a buy, in millionths of notional
        uint24 sellPips;  // bounty on a sell
        uint32 notice;    // seconds of warning before any field can fall
    }

    event NectarPosted(uint24 buyPips, uint24 sellPips, uint32 notice, uint64 effectiveAt);
    event NectarPaid(address indexed carrier, address indexed trader, bool buy, uint256 notional, uint256 amount);
    event NectarClaimed(address indexed carrier, uint256 amount);

    function nectarToken() external view returns (address);            // address(0) = native coin
    function nectarTerms() external view returns (Terms memory);       // in force this block
    function nectarPending() external view returns (Terms memory next, uint64 effectiveAt);
    function nectarOwed(address carrier) external view returns (uint256);
    function claimNectar(address carrier) external returns (uint256 amount);
}
```

**Rules a conforming market must follow**

1. The bounty is taken from the fee the market already charges. It never exceeds that fee on any trade.
2. A trade with no carrier costs the trader exactly what a carried trade costs.
3. A change that lowers no field applies at once. Any other change takes effect after the notice period in force when it was posted. Shortening the notice counts as lowering a field.
4. The carrier is credited in the same transaction as the trade and can be paid out at any time by anyone calling `claimNectar`; funds only go to the carrier.

**How the carrier is named**

The standard fixes what is read and paid, not the trade function, because markets differ.

| Market type | Carrier is passed as | Status |
| --- | --- | --- |
| Own contract (curve, vault) | An `address carrier` argument on buy and sell | Built in v0 |
| Uniswap v4 pool with a hook | `hookData = abi.encode(carrier)`, the encoding Zora already uses | Planned, v0.2 |
| Frontend that appends an ERC-8021 suffix | A router reads the first code and looks up its payout address | Built in v0 |

Units are pips, as in Uniswap v4: 2,500 pips is 0.25% of the trade's size in the quote asset.

## Design decisions

Six calls were made to get v0 built. Each is cheap to reverse at this stage; say which you disagree with.

| Decision | Chosen | Why | Alternative rejected |
| --- | --- | --- | --- |
| Who bears the bounty | The market, from its fee | Keeps the trader's price flat and lets a carrier charge nothing | A surcharge on the trader, as builder codes and terminals do |
| Self-referral | Allowed, not policed | A second address defeats any check. Treat the bounty as a discount anyone can claim, and size it that way | Blocking `carrier == msg.sender`, which only stops the honest |
| Buy and sell rates | Separate | A market wants buyers more than sellers and should be able to say so | One rate for both sides |
| Payout | Credit now, claim later | A carrier that reverts on receipt cannot break a trade; one storage write per trade | Pushing funds to the carrier inside the trade |
| Carrier identity | A plain address | Works on every chain with no registry; builder codes resolve to one through the router | Requiring an ERC-8021 code |
| Lowering terms | Only after the posted notice | A carrier can plan around the number it read | Instant changes, or terms frozen forever |

Two consequences worth stating plainly:

- **Self-referral sets the real fee.** If a market posts 0.25% on buys, expect bots to name themselves and pay 0.75%. The creator's income from sophisticated flow is the fee minus the bounty. The tests confirm a self-carried round trip always loses money, so this is a rebate and never a profit.
- **One carrier per trade.** ERC-8021 can list a wallet, an app and a relayer together. v0 credits the first code only. A carrier that wants to share can be a splitter contract.

## Reference implementation

v0 is built and passing: five Solidity files, 21 unit and fuzz tests and 3 invariants, all green under Foundry with Solidity 0.8.26. It is unaudited and not deployed.

&#91;embedded content: carried trade · 4 steps, 2 side services\]

A carrier reads the terms, sends the trade, and is credited from the market's fee; the creator keeps the remainder. The router is only needed for frontends that identify themselves with a builder code. Any carrier can call the market directly and pass its own address.

| Part | File | What it does | Status |
| --- | --- | --- | --- |
| Interface | `INectar.sol` | The standard | Built |
| Bookkeeping | `NectarBase.sol` | Terms, notice period, accrual, claim; a market inherits it and adds one line to its fee path | Built |
| Example market | `NectarCurve.sol` | Constant-product curve with a 1% fee, used as the test fixture | Built |
| Suffix reader | `Suffix8021.sol` | Parses an ERC-8021 schema 0 suffix; checked against the ox encoder's own vectors | Built |
| Router | `NectarRouter8021.sol` | Resolves a builder code to a carrier; a missing code or failing registry never blocks a trade | Built |
| v4 hook |  | Nectar for Uniswap v4 pools, Zora-compatible hookData | Next |
| Adapters |  | Read-only contracts that report Zora-style programs as Nectar terms | Next |
| Board |  | Public page listing every market's terms | Later |

What the tests establish:

- The trader's price is identical with and without a carrier, on buys and sells, across 2,000 fuzzed sizes.
- A cut posted today does not touch a trade made one second before the notice expires.
- Shortening the notice cannot be used to rush a cut.
- A self-carried round trip never ends with more ETH than it started with.
- Under 12,000 random calls per invariant, every wei in the market equals curve reserve plus creator fees plus carrier balances.

Gas, measured in the test suite: the first credit to a new carrier adds about 53,500 gas to a buy, mostly two fresh storage slots. Later credits to the same carrier write to warm, non-zero slots and cost far less; that figure has not been isolated yet.

## Risks

The largest risk is commercial, not technical: carriers that already charge 0.5% to 1% may not care about a 0.25% bounty.

| Risk | Likelihood | Effect | Response |
| --- | --- | --- | --- |
| Big terminals ignore it because surcharges pay more | High | No flow from the largest carriers | Target fee-free carriers first; the pitch to terminals is winning price-sensitive users, not replacing their fee |
| Carriers take the bounty and still surcharge | High | Trader saves nothing | Accept it; the market still bought distribution. A board can show which carriers charge extra |
| Wash trading to farm bounties | Low | None while the bounty is below the fee | Rule 1 makes every wash trade a net loss; keep it a hard rule |
| A launchpad copies it as a private feature | Medium | No shared standard | Ship adapters so Nectar reads their version too; the value is the common read, not the mechanism |
| Zora or Base publish their own interface | Medium | Nectar becomes redundant | Keep the hookData encoding identical to Zora's so merging is trivial |
| Paid routing triggers disclosure or inducement rules | Unknown | Legal exposure for carriers | Not assessed. Needs a lawyer before any mainnet launch; this is not legal advice |
| Contract bug in the reference code | Medium | Lost fees | Unaudited. Testnet only until reviewed |

Steering is the trader-harm case to watch: a carrier could route to the market that pays it most, not the one with the best price. Public terms make this visible, which private deals do not, but visibility is the only protection v0 offers.

## Adoption plan

Start with the read side, because it is useful before anyone adopts the write side. A price list of what markets already pay gives carriers a reason to look, and gives markets a place to be seen.

1. **Adapters over existing programs.** Wrap Zora's trade referral, and any other per-trade program found, in read-only contracts that answer `nectarTerms()`. The board has real rows on day one.
2. **The board.** One page: market, buy bounty, sell bounty, notice, chain. This is the flower in the metaphor, and the thing to show people.
3. **A v4 hook.** Zora, Pons and Pools.trade all end in Uniswap v4 pools, so a hook reaches the most venues with one contract. A hook is fixed when a pool is created, so this serves new pools only.
4. **One launchpad that is short of flow.** The buyer is a small launchpad on a crowded chain, not the leader. The offer: inherit one contract, post a rate, appear on the board.
5. **Two carriers that integrate cold.** The test from the spec draft still stands: a second frontend integrates from on-chain data without talking to you.
6. **An ERC draft.** Only after steps 4 and 5 have happened once. A standard nobody uses is a document.

Chain choice is open. v0 is plain EVM code with no chain-specific parts. Base has the most existing surface, with ERC-8021, Zora and Doppler already there. Robinhood Chain has the launchpad competition and is where you already have contacts.

## Success metrics and kill criteria

Each stage has a result that can come back negative. Targets are proposals to adjust, not measurements.

| Stage | Success | Stop if |
| --- | --- | --- |
| Adapters and board | At least 3 existing programs readable through one interface | Fewer than 2 programs pay per trade; there is nothing to list |
| Carrier interest | 5 carriers asked, 2 say they would route for a bounty at or under 0.25% | All 5 say their surcharge makes it irrelevant |
| First native market | 1 market other than yours posts terms on a testnet | None within 6 weeks of asking 10 |
| Cold integration | 1 carrier integrates without contacting you | None within 4 weeks of the first live market |
| Real flow | Carried trades are over 10% of a market's volume for a week | Under 1% after a month |

The second row is the cheapest and most informative. It needs no code, only five conversations, and it tests the highest-likelihood risk directly.

## Milestones

v0 is done; the next step is conversations, not code. No dates are set because none were given.

1. **v0, done.** Interface, base contract, example curve, builder-code router, 24 passing tests.
2. **Carrier interviews.** Ask five carriers whether a bounty at or under 0.25% would change where they route. Gate: two say yes.
3. **v0.1, adapters and board.** Zora adapter first, then a static page reading terms over RPC. Gate: three programs listed.
4. **v0.2, v4 hook.** Same terms and notice logic behind a Uniswap v4 hook, tested against a fork. Gate: a carried swap on a testnet pool credits the carrier.
5. **Testnet deployment.** Example curve, router and hook on one testnet, with addresses on the board.
6. **First outside market, then first cold carrier.** The two adoption tests.
7. **Review, then ERC draft.** An independent review of the contracts before any mainnet use or standards submission.

## Open questions

- [ ] Which chain first: Base, for the existing builder-code and Zora surface, or Robinhood Chain, for the launchpad competition?
- [ ] Which five carriers to ask, and who do you already know at any of them?
- [ ] Should a market be able to cap self-referral by paying less when carrier and trader are the same address, knowing a second address gets around it?
- [ ] Does Zora's hook expose its referral rate through a getter? If so the adapter reads it live; if not it hard-codes the rate by version.
- [ ] Should terms carry an expiry or a budget, so a market can run a bounty for its first week only?
- [ ] Is there a rule on paid order routing that applies to a frontend in the EU, US or Brazil? Not assessed here.
- [ ] Should the standard allow more than one carrier per trade, matching ERC-8021's multiple codes?

## Sources

Opened and read:

- [Earning Rewards as a Developer](https://docs.zora.co/coins/contracts/earning-referral-rewards), Zora docs
- [Protocol Rewards](https://docs.zora.co/coins/contracts/rewards), Zora docs
- [Builder codes](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes), Hyperliquid docs
- [Builder Codes and ERC-8021 Explained](https://formo.so/blog/builder-codes-erc-8021-explained), Formo (an analytics vendor)
- [Builder Codes FAQ](https://docs.base.org/base-chain/builder-codes/builder-codes-faq), Base docs
- [ox ERC-8021 Attribution encoder](https://github.com/wevm/ox/blob/main/src/erc8021/Attribution.ts), source code, for the suffix layout and test vectors
- [Robinhood Chain launchpads compared](https://memecentral.fun/guides/robinhood-chain-launchpads-compared), Meme Central, 31 August 2026
- [All memecoin trading apps compared](https://degenapps.com/compare-all-apps/), DegenApps, updated 8 November 2026 (an affiliate site that earns from referral codes)

Read as search excerpts only:

- [Clanker, part 1](https://paragraph.xyz/@matthewb/clanker-pt1), for the interface-partner split
- [Doppler docs](https://docs.doppler.lol/explainer) and SDK examples, for the integrator fee
- [Pons Family vs Pools Trade](https://airdropalert.com/blogs/pons-family-vs-pools-trade/), AirdropAlert, for both launchpads ending in v4 pools

Also used: the video you attached, a three-minute piece on flowers as advertising between species, which is where the framing in the summary comes from. The ERC-8021 text itself could not be opened.
