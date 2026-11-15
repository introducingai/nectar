import {createRpc} from '../sdk/carrier.mjs';
import {quoteTestnetBuy} from '../sdk/quote-testnet.mjs';
try {
 if(!process.env.RPC||!process.env.TRADER||!process.env.CARRIER)throw Error('Set RPC, TRADER and CARRIER. No private key needed.');
 const report=await quoteTestnetBuy(createRpc(process.env.RPC),{trader:process.env.TRADER,carrier:process.env.CARRIER});
 console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2));
}catch(e){console.error(e.message);process.exitCode=1;}
