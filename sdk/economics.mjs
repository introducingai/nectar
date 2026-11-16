const P=1000000n;
const ceil=(a,b)=>(a+b-1n)/b;
/** Exact integer bounds: net = gross - floor(gross * hookFee / P). */
export function bountyRange({side,amount,output,bountyPips,hookFeePips}){
 if(!['buy','sell'].includes(side)||amount<=0n||output<=0n||bountyPips<0n||hookFeePips<0n||hookFeePips>=P)throw Error('Invalid economics inputs');
 const d=P-hookFeePips;
 const low=side==='buy'?amount:((output-1n)*P/d)+1n;
 const high=side==='buy'?amount:output*P/d;
 const credit=n=>{const b=n*bountyPips/P,f=n*hookFeePips/P;return b<f?b:f;};
 const min=credit(low),max=credit(high);
 return {grossEthNotionalWeiMin:low,grossEthNotionalWeiMax:high,creditWeiMin:min,creditWeiMax:max,
  claimableIncreaseWeiMin:min>0n?min-1n:0n,claimableIncreaseWeiMax:max,
  note:'Sell gross notional is bounded from net ETH output using integer fee rounding. First credit may retain 1 wei. Existing credits and claim gas are separate.'};
}
export function claimBenchmark(earnings,gasPriceWei,bountyPips,hookFeePips){
 const gasUnits=44022n,cost=gasUnits*gasPriceWei,rate=bountyPips<hookFeePips?bountyPips:hookFeePips;
 return {kind:'historical-gas benchmark, not eth_estimateGas',gasUnits,gasPriceWei,costWei:cost,
  singleTradeNetAfterClaimWeiMin:earnings.claimableIncreaseWeiMin-cost,
  singleTradeNetAfterClaimWeiMax:earnings.claimableIncreaseWeiMax-cost,
  approximateBreakEvenEthNotionalWei:rate>0n?ceil(cost*P,rate):null,
  note:'Uses 44,022 gas from the supplied testnet claim receipt and a current gas-price sample. Excludes chain-specific extra fees, swap/approval gas, infrastructure and price impact. Gas payer may differ from carrier. Accumulating credits amortizes claims; scaling volume does not imply available liquidity or profit.'};
}
