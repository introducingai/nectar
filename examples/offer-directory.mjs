import {createRpc} from '../sdk/carrier.mjs';
import {inspectDirectory} from '../sdk/directory.mjs';
if(!process.env.RPC||!process.env.CARRIER)throw Error('Set RPC and public CARRIER locally. No signer required.');
const rows=await inspectDirectory(createRpc(process.env.RPC),process.env.CARRIER);
console.log(JSON.stringify({schema:1,rows},(_,v)=>typeof v==='bigint'?v.toString():v,2));
if(rows.some(r=>r.status==='unavailable'))process.exitCode=1;
