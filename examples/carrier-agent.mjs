import {createRpc,readOffer,readHookFees,readCredits,hookData,prepareClaim,estimateCredit} from '../sdk/carrier.mjs';
import {V4_TESTNET} from '../sdk/testnet.mjs';
async function main(){
 if(!process.env.RPC||!process.env.CARRIER)throw Error('Set RPC and CARRIER locally. No private key is needed.');
 const rpc=createRpc(process.env.RPC);
 const offer=await readOffer(rpc,{...V4_TESTNET,carrier:process.env.CARRIER});
 const fees=await readHookFees(rpc,offer,V4_TESTNET.key);
 const notional=10000000000000n; // 0.00001 ETH; illustrative executed ETH notional
 const estimate=estimateCredit({notional,bountyPips:offer.terms.buyPips,feePips:fees.hookFeePips});
 const report={mode:'READ ONLY — no transaction sent',offer,fees,
  evaluation:{decision:'Needs an execution quote before routing',reason:'LP + hook is a nominal sum, not an all-in quote. Compare output after fees, gas and price impact; do not choose a route solely for its bounty.',pendingChange:offer.pending!==null},
  illustrativeBuy:{executedEthNotionalWei:notional,...estimate,note:'Credit estimate only. First-ever carrier credit retains 1 wei; actual execution and pending terms can change the result.'},
  attribution:{hookData:hookData(offer.carrier),note:'Pass to a compatible v4 router. The existing builder-code curve router does not route v4.'},
  unsignedClaim:prepareClaim({source:offer.source,token:offer.token,carrier:offer.carrier,chainId:offer.chainId})};
 if(process.env.FROM_BLOCK)report.creditEvents=await readCredits(rpc,offer,BigInt(process.env.FROM_BLOCK));
 console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
