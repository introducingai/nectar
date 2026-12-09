import {readOffer} from './carrier.mjs';
import {V4_TESTNET} from './testnet.mjs';

/** Curated identities, not verified production venues. External adapters add records here only after review. */
export const OFFERS = Object.freeze([Object.freeze({
 id:'nectar-v4-rehearsal', name:'Nectar v4 rehearsal', kind:'native', environment:'testnet',
 chainId:V4_TESTNET.chainId, source:V4_TESTNET.source, market:V4_TESTNET.market,
 evidence:'https://github.com/introducingai/nectar/blob/main/docs/TESTNET-MILESTONE-2026-11-15.md',
 evidenceLevel:'operator-reported', eligibility:'Explicit carrier attribution on the dedicated rehearsal pool',
 settlement:'Fee-funded credit; claim to carrier; retained dust applies',
})]);

/** A successful read establishes observed values, not bytecode conformance or economic safety. */
export async function inspectOffer(rpc, entry, carrier, options={}) {
 if(entry.kind!=='native') throw Error('External programs require a reviewed program-specific adapter');
 if(!['testnet','mainnet'].includes(entry.environment)) throw Error('Explicit environment required');
 const snapshot=await readOffer(rpc,{...options,chainId:entry.chainId,source:entry.source,market:entry.market,carrier});
 return {id:entry.id,name:entry.name,kind:entry.kind,environment:entry.environment,
 evidence:entry.evidence,evidenceLevel:entry.evidenceLevel,
 verification:'live-read-only',productionVerified:false,
 eligibility:entry.eligibility,settlement:entry.settlement,
 rateBasis:'quote-asset notional; actual credit capped by fee',
 noticeScope:'Observed native terms; implementation conformance is not established by this read',snapshot};
}

/** Failure is a visible row, never a cached or invented offer. */
export async function inspectDirectory(rpc, carrier, entries=OFFERS, options={}) {
 return Promise.all(entries.map(async entry=>{
  try{return {status:'observed',...await inspectOffer(rpc,entry,carrier,options)};}
  catch{return {id:entry.id,name:entry.name,status:'unavailable',productionVerified:false,
   reason:'Could not verify current reads. Check network, deployment and freshness; provider details withheld.'};}
 }));
}
