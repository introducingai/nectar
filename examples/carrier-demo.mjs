import {createRpc} from '../sdk/carrier.mjs';
import {runCarrierDemo} from '../sdk/demo.mjs';
try {
 const {RPC,TRADER,CARRIER}=process.env;
 if(!RPC||!TRADER||!CARRIER)throw Error();
 const report=await runCarrierDemo(createRpc(RPC),{trader:TRADER,carrier:CARRIER});
 console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2));
 if(report.status!=='pass')process.exitCode=2;
} catch {
 console.error('Demo could not complete. Check RPC (HTTPS, chain 46630), nonzero TRADER/CARRIER public addresses, fresh chain data and contract availability. Provider details are redacted.');
 process.exitCode=1;
}
