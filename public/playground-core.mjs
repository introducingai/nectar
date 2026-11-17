import {validChecksum} from './checksum.mjs';
import {word,decode,HOOK,MARKET,eth} from './live.mjs';
import {ADAPTER,SELL_ADAPTER,TEST_TOKEN} from './guarded.mjs';
export const CHAIN=46630n, ZERO='0x'+'0'.repeat(40);
const w=n=>BigInt(n).toString(16).padStart(64,'0');
export function address(a){a=a.trim();word(a);if(!validChecksum(a))throw Error('Invalid mixed-case address checksum. Copy the address again from your wallet.');if(BigInt(a)===0n)throw Error('Use a nonzero carrier address.');return a.toLowerCase();}
export function tradeTx(q,trader,carrier){
 if(q.status!=='simulated'||!['buy','sell'].includes(q.side)||q.minimum<=0n)throw Error('Preview a protected trade first.');
 if(q.trader!==address(trader)||q.carrier!==address(carrier)||q.chainId!=='0xb626')throw Error('Preview account, carrier or chain changed. Preview again.');
 if(!Number.isFinite(q.quotedAt)||Date.now()-q.quotedAt>60000||Date.now()<q.quotedAt||BigInt(Math.floor(Date.now()/1000))+30n>=q.deadline)throw Error('Preview expired. Preview again.');
 const sell=q.side==='sell';
 if(q.adapter!==(sell?SELL_ADAPTER:ADAPTER)||q.amount!==(sell?1000000000000n:10000000000000n))throw Error('Unexpected trade configuration.');
 return {chainId:'0xb626',from:address(trader),to:q.adapter,value:sell?'0x0':'0x'+q.amount.toString(16),data:sell?'0xdc234f5a'+w(q.amount)+w(q.minimum)+w(q.deadline)+word(address(carrier)):'0x59a87bc1'+w(q.minimum)+w(q.deadline)+word(address(carrier))};
}
export function approvalTx(trader,revoke=false){return {chainId:'0xb626',from:address(trader),to:TEST_TOKEN,value:'0x0',data:'0x095ea7b3'+word(SELL_ADAPTER)+w(revoke?0n:1000000000000n)};}
export function claimTx(trader,carrier){return {chainId:'0xb626',from:address(trader),to:HOOK,value:'0x0',data:'0xe52e8981'+word(ZERO)+word(address(carrier))};}
export async function assertWallet(provider,trader){
 const chain=await provider.request({method:'eth_chainId'});
 const accounts=await provider.request({method:'eth_accounts'});
 if(BigInt(chain)!==CHAIN)throw Error('Select Robinhood Chain Testnet (46630) in your wallet.');
 if(!accounts[0]||accounts[0].toLowerCase()!==address(trader))throw Error('Wallet account changed. Connect again.');
}
export async function submit(provider,tx){
 if(tx.chainId!=='0xb626')throw Error('Unexpected transaction chain.');
 await assertWallet(provider,tx.from);
 await provider.request({method:'eth_call',params:[tx,'latest']});
 const gas=BigInt(await provider.request({method:'eth_estimateGas',params:[tx]}));
 await assertWallet(provider,tx.from);
 return provider.request({method:'eth_sendTransaction',params:[{...tx,gas:'0x'+(gas*120n/100n).toString(16)}]});
}
export function credits(logs){return logs.filter(l=>!l.removed).map(l=>{
 const [token,side,notional,amount]=decode(l.data,4);
 if(token!==0n||![0n,1n].includes(side))throw Error('Unexpected credit event.');
 return {hash:l.transactionHash,block:BigInt(l.blockNumber),carrier:'0x'+l.topics[2].slice(-40),side:side===1n?'Buy':'Sell',amount,notional};
});}
export const NETWORK={chainId:'0xb626',chainName:'Robinhood Chain Testnet',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:['https://rpc.testnet.chain.robinhood.com'],blockExplorerUrls:['https://explorer.testnet.chain.robinhood.com']};
export async function switchNetwork(provider){try{await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:NETWORK.chainId}]});}catch(e){if(Number(e.code)!==4902)throw e;await provider.request({method:'wallet_addEthereumChain',params:[NETWORK]});await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:NETWORK.chainId}]});}if(BigInt(await provider.request({method:'eth_chainId'}))!==CHAIN)throw Error('Network change incomplete. Select Robinhood Chain Testnet.');}
export async function walletRpc(provider,method,params=[]){
 try{return await provider.request({method,params});}catch(cause){
  const e=new Error('Wallet RPC request failed.',{cause});
  e.code=cause?.code;e.rpcMethod=method;throw e;
 }
}
export function errorMessage(e){
 if(Number(e?.code)===4001)return 'Request cancelled in your wallet. No new transaction was submitted by this request.';
 let raw='';const seen=new Set();function visit(v,depth=0){if(depth>5||v==null)return;if(typeof v==='string'){raw+=' '+v;return;}if(typeof v!=='object'||seen.has(v))return;seen.add(v);for(const key of ['message','data','error','originalError','cause'])visit(v[key],depth+1);}visit(e);
 if(/c9f52c71/i.test(raw))return 'Price moved below your minimum output. Refresh the preview before retrying.';
 if(/203d82d8/i.test(raw))return 'The trade deadline expired. Refresh the preview before retrying.';
 if(/revert/i.test(raw))return 'The contract rejected this action. Refresh the preview and check your balance and allowance. No successful execution was confirmed.';
 const m=String(e?.message||'');
 const method=/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(e?.rpcMethod||'')?e.rpcMethod:null;
 const code=Number.isSafeInteger(Number(e?.code))&&e?.code!=null?Number(e.code):null;
 if(method){
  const detail=`Failed wallet request: ${method}${code===null?'':' (code '+code+')'}. `;
  if(code===4200||code===-32601||/not supported|unsupported|method not found/i.test(raw))return detail+'This wallet or its RPC does not support this read. Check the wallet’s testnet RPC settings.';
  if(code===4900||code===4901)return detail+'Wallet disconnected from the network. Reconnect on testnet 46630.';
  if(code===-32002)return detail+'Another wallet request is pending. Open the wallet and finish or reject that request.';
  if(/rate.limit|too many requests|429/i.test(raw))return detail+'RPC rate limit reached. Wait briefly, then retry.';
  if(/missing trie|historical|header not found|block not found/i.test(raw))return detail+'The RPC cannot read the selected block. Retry or configure a testnet RPC with historical reads.';
  return detail+'Check the testnet RPC configured inside your wallet. Share this method and code for diagnosis; do not share the RPC URL.';
 }
 if(/Invalid contract response|Missing hook|No guarded adapter|accounting deficit/i.test(m))return m;

 if(/funds|Insufficient.*balance/i.test(m))return 'Insufficient test funds. Fund test ETH for input and gas, or buy TEST before selling.';
 if(/network|chain|account|Connect|Preview|preview|expired|changed|Unexpected|address|approval|mismatch|stale|pending|claimable|Wallet returned/i.test(m)&&!m.includes('http'))return m.slice(0,240);
 return 'The wallet or RPC could not complete this step. Check the connection and retry. Your inputs and tracked receipts are preserved.';
}
export const CREDIT_TOPIC='0xefe940c65baf9aa0a8a1a90f9909b4ea40ac38b48a2d9f1ff00be7f515d85d65';
export const CLAIM_TOPIC='0x06666efebce730d096f9ff5ea5931090d8357e7d3297250afa956d27e54b522c';
export function receiptResult(r,record){
 if(r.transactionHash?.toLowerCase()!==record.hash.toLowerCase()||r.from?.toLowerCase()!==record.from.toLowerCase()||r.to?.toLowerCase()!==record.to.toLowerCase())throw Error('Receipt transaction mismatch. Check the wallet history.');
 const result={status:BigInt(r.status)===1n?'confirmed':'reverted',block:BigInt(r.blockNumber).toString(),credits:[],payouts:[]};
 if(result.status!=='confirmed')return result;
 if(record.kind==='buy'){let received=0n;for(const l of r.logs||[]){try{if(l.address?.toLowerCase()===TEST_TOKEN&&l.topics[0]==='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'&&l.topics[2]?.slice(-40).toLowerCase()===record.from.slice(2).toLowerCase())received+=decode(l.data,1)[0];}catch{}}result.actualOutput=compactEth(received)+' TEST (token transfer logs)';}
 if(record.kind==='sell')result.actualOutput='Native ETH delivery is not decoded from these logs; inspect the transaction in the explorer.';
 for(const l of r.logs||[]){if(l.removed||l.address?.toLowerCase()!==HOOK)continue;try{
 if(l.topics[0]===CREDIT_TOPIC&&l.topics[1]==='0x'+MARKET){const entries=credits([l]);for(const e of entries)result.credits.push({carrier:e.carrier,amount:e.amount.toString(),side:e.side});}
 if(l.topics[0]===CLAIM_TOPIC&&BigInt(l.topics[2])===0n){const [amount]=decode(l.data,1);result.payouts.push({carrier:'0x'+l.topics[1].slice(-40),amount:amount.toString()});}
 }catch{/* One malformed/unrelated log cannot erase the rest of a receipt. */}}
 return result;
}
export function compactEth(n){return eth(BigInt(n)).replace(/0+$/,'').replace(/\.$/,'')||'0';}
