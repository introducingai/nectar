/** Nectar carrier SDK v0.1. No signer, key storage, or transaction broadcast. Node 22+. */
export const ZERO_ADDRESS='0x'+'0'.repeat(40), ZERO_MARKET='0x'+'0'.repeat(64);
const uint=(n,bits=256)=>{if(typeof n!=='bigint'||n<0n||n>=1n<<BigInt(bits))throw Error('Expected unsigned bigint within ABI bounds');return n.toString(16).padStart(64,'0');};
const address=a=>{if(typeof a!=='string'||!/^0x[0-9a-f]{40}$/i.test(a))throw Error('Invalid address');return a.toLowerCase();};
const word=a=>address(a).slice(2).padStart(64,'0');
const bytes=(s,n)=>{if(typeof s!=='string'||!new RegExp('^0x[0-9a-fA-F]{'+(n===undefined?'0,':n*2)+'}$').test(s)||s.length%2!==0)throw Error('Invalid hex bytes');return s.slice(2).toLowerCase();};
const decode=(s,n)=>{const h=bytes(s,n*32);return Array.from({length:n},(_,i)=>BigInt('0x'+h.slice(i*64,(i+1)*64)));};
const terms=v=>({buyPips:v[0],sellPips:v[1],noticeSeconds:v[2]});
export function hookData(carrier){if(address(carrier)===ZERO_ADDRESS)throw Error('Carrier must be nonzero');return '0x'+word(carrier);}
/** Single-code schema 0 subset supported by the deployed NectarRouter8021. */
export function builderSuffix(code){
 if(typeof code!=='string'||!/^[\x21-\x7e]{1,255}$/.test(code)||code.includes(','))throw Error('Use one printable ASCII builder code, 1..255 bytes, without commas');
 return '0x'+Array.from(code,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')+code.length.toString(16).padStart(2,'0')+'00'+'80218021802180218021802180218021';
}
export function appendBuilderCode(calldata,code){return '0x'+bytes(calldata)+builderSuffix(code).slice(2);}
export function prepareClaim({source,token=ZERO_ADDRESS,carrier,chainId}){
 uint(chainId);hookData(carrier);return {chainId,to:address(source),data:'0xe52e8981'+word(token)+word(carrier),value:0n};
}
/** Only for the deployed curve router, NOT a v4 swap router. Explicit slippage bounds required. */
export function prepareCurveTrade({router,curve,side,amount,minOut,code,chainId}){
 uint(chainId);uint(amount);uint(minOut);if(amount===0n||minOut===0n)throw Error('Positive amount and minOut required');
 if(side!=='buy'&&side!=='sell')throw Error('Invalid side');
 const data=side==='buy'?'0xcce7ec13'+word(curve)+uint(minOut):'0x6a272462'+word(curve)+uint(amount)+uint(minOut);
 return {chainId,to:address(router),data:appendBuilderCode(data,code),value:side==='buy'?amount:0n};
}
/** Fee-capped credit estimate for a known executed quote-asset notional. Excludes retained dust. */
export function estimateCredit({notional,bountyPips,feePips}){
 uint(notional);uint(bountyPips,24);uint(feePips,24);
 const credit=notional*bountyPips/1000000n,fee=notional*feePips/1000000n;
 return {fee,credit:credit<fee?credit:fee};
}
export function createRpc(url,{fetchImpl=globalThis.fetch,timeoutMs=15000}={}){
 let u;try{u=new URL(url);}catch{throw Error('Invalid RPC URL');}
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Use HTTPS RPC without embedded credentials');
 let id=0;
 return async(method,params)=>{
  const requestId=++id;let j;
  try{const r=await fetchImpl(u.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:requestId,method,params}),signal:AbortSignal.timeout(timeoutMs),credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error();j=await r.json();}
  catch{throw Error('RPC transport failed (URL and provider details redacted)');}
  if(j.jsonrpc!=='2.0'||j.id!==requestId||j.error||j.result===undefined)throw Error('RPC returned an invalid or failed response');
  return j.result;
 };
}
/** Generic INectar reads at one block; only configured networks and deployed sources. */
export async function readOffer(rpc,{source,market=ZERO_MARKET,carrier,chainId,maxAgeSeconds=300,nowSeconds=Math.floor(Date.now()/1000)}){
 address(source);hookData(carrier);bytes(market,32);uint(chainId);
 if(BigInt(await rpc('eth_chainId',[]))!==chainId)throw Error('Wrong chain');
 const block=await rpc('eth_blockNumber',[]);
 const [code,header]=await Promise.all([rpc('eth_getCode',[source,block]),rpc('eth_getBlockByNumber',[block,false])]);
 if(code==='0x'||!header)throw Error('Missing contract or block');
 const timestamp=BigInt(header.timestamp),age=nowSeconds-Number(timestamp);
 if(age>maxAgeSeconds||age < -60)throw Error('Stale or future block');
 const call=(selector,args,n)=>rpc('eth_call',[{to:source,data:'0x'+selector+args},block]).then(r=>decode(r,n));
 const [current,pending,tokenWord]=await Promise.all([call('d125105a',bytes(market,32),3),call('ef1f600f',bytes(market,32),4),call('f2e3655b',bytes(market,32),1)]);
 if(tokenWord[0]>=1n<<160n)throw Error('Invalid token address');
 const token='0x'+tokenWord[0].toString(16).padStart(40,'0');
 const [owed]=await call('86e59fa6',word(token)+word(carrier),1);
 return {source,market,chainId,block,timestamp,token,carrier,terms:terms(current),pending:pending[3]===0n?null:{...terms(pending),effectiveAt:pending[3]},claimable:owed};
}
/** Read hook's immutable fee and configured pool LP fee. Pool key must come from a verified deployment. */
export async function readHookFees(rpc,offer,key){
 if(address(key.hooks)!==address(offer.source)||address(key.currency0)!==ZERO_ADDRESS)throw Error('Wrong hook or non-native quote');
 uint(key.fee,24);if(!Number.isInteger(key.tickSpacing)||key.tickSpacing<=0||key.tickSpacing>8388607)throw Error('Invalid tick spacing');
 const args=word(key.currency0)+word(key.currency1)+uint(key.fee,24)+uint(BigInt(key.tickSpacing))+word(key.hooks);
 const [hookFeePips,lpFeePips,dynamic]=decode(await rpc('eth_call',[{to:offer.source,data:'0x7b284c1d'+args},offer.block]),3);
 if(dynamic!==0n&&dynamic!==1n)throw Error('Invalid dynamic flag');
 return {hookFeePips,lpFeePips:dynamic?null:lpFeePips,lpFeeIsDynamic:dynamic===1n,nominalSumPips:dynamic?null:hookFeePips+lpFeePips};
}
export const PAID_TOPIC='0xefe940c65baf9aa0a8a1a90f9909b4ea40ac38b48a2d9f1ff00be7f515d85d65';
/** Bounded history of credit events, not wallet deltas. Reorgs require rereading the range. */
export async function readCredits(rpc,offer,fromBlock){
 uint(fromBlock);const toBlock=BigInt(offer.block);
 if(fromBlock>toBlock||toBlock-fromBlock>2000n)throw Error('Credit scan must cover at most 2001 blocks');
 const logs=await rpc('eth_getLogs',[{address:offer.source,fromBlock:'0x'+fromBlock.toString(16),toBlock:offer.block,topics:[PAID_TOPIC,offer.market,'0x'+word(offer.carrier)]}]);
 if(!Array.isArray(logs))throw Error('Invalid logs');
 return logs.filter(l=>!l.removed).map(l=>{
  if(address(l.address)!==address(offer.source)||l.topics?.length!==4||l.topics[0].toLowerCase()!==PAID_TOPIC||l.topics[1].toLowerCase()!==offer.market.toLowerCase()||l.topics[2].toLowerCase()!=='0x'+word(offer.carrier))throw Error('Unexpected credit log');
  const [token,buy,notional,amount]=decode(l.data,4);
  if(token>=1n<<160n||buy>1n)throw Error('Invalid credit event');
  const block=BigInt(l.blockNumber);if(block<fromBlock||block>toBlock)throw Error('Log outside requested range');
  return {transactionHash:l.transactionHash,logIndex:l.logIndex,block,token:'0x'+token.toString(16).padStart(40,'0'),side:buy?'buy':'sell',notional,amount};
 });
}
