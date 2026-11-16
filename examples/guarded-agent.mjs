import {createRpc} from '../sdk/carrier.mjs';
import {quoteGuardedTestnet} from '../sdk/guarded-testnet.mjs';
const {RPC,TRADER,CARRIER}=process.env;
if(!RPC||!TRADER||!CARRIER)throw Error('Set RPC, TRADER and CARRIER locally.');
const result=await quoteGuardedTestnet(createRpc(RPC),{trader:TRADER,carrier:CARRIER,side:process.env.SIDE||'sell'});
console.log(JSON.stringify(result,(_,v)=>typeof v==='bigint'?v.toString():v,2));
