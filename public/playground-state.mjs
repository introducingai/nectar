// UI state is independent of DOM and wallet; delayed responses carry a generation.
export class PlaygroundState {
 constructor(storage){this.storage=storage;this.generation=0;this.quote=null;this.busy=false;this.records=[];try{const saved=JSON.parse(storage?.getItem('nectar-receipts-v1')||'[]');if(Array.isArray(saved))this.records=saved.filter(r=>/^0x[0-9a-f]{64}$/i.test(r.hash)&&r.chainId==='0xb626').slice(0,30);}catch{} }
 invalidate(){this.generation++;this.quote=null;}
 begin(){if(this.busy)return null;this.busy=true;return this.generation;}
 finish(){this.busy=false;}
 accept(g,q){if(g!==this.generation)return false;this.quote=Object.freeze({...q});return true;}
 get pending(){return this.records.find(r=>r.status==='pending');}
 save(){try{this.storage?.setItem('nectar-receipts-v1',JSON.stringify(this.records));return true;}catch{return false;}}
 submitted(hash,meta){if(!/^0x[0-9a-f]{64}$/i.test(hash))throw Error('Wallet returned an invalid transaction hash. Check your wallet history.');this.records=[{...meta,hash,chainId:'0xb626',status:'pending'},...this.records.filter(r=>r.hash!==hash)].slice(0,30);this.invalidate();return this.save();}
 update(hash,result){this.records=this.records.map(r=>r.hash===hash?{...r,...result}:r);this.save();}
 stop(){if(this.pending)this.update(this.pending.hash,{status:'tracking stopped'});}
}
