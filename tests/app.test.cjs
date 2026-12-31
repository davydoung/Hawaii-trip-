const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
class Element{
  constructor(){this.children=[];this.value='';this.textContent='';this.style={};this.hidden=false;this.dataset={};this.classList={add(){},remove(){},toggle(){}};this.nodes={}}
  append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=nodes}
  querySelector(s){return this.nodes[s]??=new Element()} setAttribute(){} addEventListener(){} showModal(){} close(){} focus(){} click(){}
}
const rooms=new Map();
function makeEnv(hash='',oldStore=new Map()){
  const elements=new Map(); const element=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
  const context={console,URL,URLSearchParams,Intl,Date,Math,JSON,Number,String,Array,crypto:require('node:crypto').webcrypto,AbortController,atob,btoa,Blob,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},location:{href:'https://davydoung.github.io/Hawaii-trip-/'+hash,origin:'https://davydoung.github.io',hash,pathname:'/Hawaii-trip-/',search:''},history:{replaceState(){}},navigator:{},localStorage:{getItem:k=>oldStore.get(k)||null,setItem:(k,v)=>oldStore.set(k,v),removeItem:k=>oldStore.delete(k)},document:{getElementById:element,createElement:()=>new Element(),querySelector:s=>element(s),querySelectorAll:()=>[],addEventListener(){},visibilityState:'visible'},Option:class{},fetch:async(url,options)=>{
      const body=JSON.parse(options.body), fn=url.split('/').at(-1);let r=rooms.get(body.p_id);let role;
      if(fn==='island_trip_create'){r={owner:body.p_owner,viewer:body.p_viewer,data:body.p_data,revision:1};rooms.set(body.p_id,r);role='owner'}
      else{role=body.p_token===r.owner?'owner':body.p_token===r.viewer?'viewer':'invalid';if(role==='invalid')return {ok:false,json:async()=>({message:'denied'})};if(fn==='island_trip_write'){if(role!=='owner'||r.revision!==body.p_revision)return {ok:false,json:async()=>({message:'denied'})};r.data=body.p_data;r.revision++}}
      return {ok:true,json:async()=>JSON.parse(JSON.stringify({role,revision:r.revision,data:r.data}))};
    }};
  context.addEventListener=()=>{};context.window=context;context.ISLAND_LEDGER_CONFIG={supabaseUrl:'https://demo.supabase.co',supabasePublicKey:'sb_publishable_test'};vm.createContext(context);vm.runInContext(app,context);
  return {context,element,run:s=>vm.runInContext(s,context),oldStore};
}
(async()=>{
 const owner=makeEnv();
 await owner.run("mutate(t=>{t.budget=300000;t.expenses.push({id:uuid(),description:'Waikiki dinner',cents:8250,category:'Food & drinks',date:'2027-01-10',payer:'Davy',notes:'',created:new Date().toISOString()})})");
 assert.equal(owner.element('totalSpent').textContent,'$82.50');assert.equal(owner.element('remaining').textContent,'$2,917.50');
 const restored=makeEnv('',owner.oldStore);assert.equal(restored.element('totalSpent').textContent,'$82.50');
 const rId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',access='1'.repeat(64),viewer='2'.repeat(64);
 rooms.set(rId,{owner:access,viewer,data:{title:'Hawaii trip',start:'',end:'',budget:0,expenses:[]},revision:1});
 const ownerURL='https://davydoung.github.io/Hawaii-trip-/#'+new URLSearchParams({room:rId,access,viewer});
 await owner.run('connectExisting('+JSON.stringify(ownerURL)+')');
 assert.equal(owner.element('totalSpent').textContent,'$0.00');
 assert.equal(owner.run('localImportCandidate().expenses.length'),1);
 await owner.run('importLocalExpenses()');
 assert.equal(owner.element('totalSpent').textContent,'$82.50');
 assert.equal(owner.element('remaining').textContent,'$2,917.50');
 assert.equal(owner.run('localImportCandidate()'),null);
 assert.equal(JSON.parse(owner.oldStore.get('island-ledger-v1')).expenses.length,1);
 const otherOwner=makeEnv();
 await otherOwner.run('connectExisting('+JSON.stringify(ownerURL)+')');
 assert.equal(otherOwner.element('totalSpent').textContent,'$82.50');
 const friendURL=owner.run("shareURL(room.viewer)");
 assert.equal(owner.run("role"),'owner');assert(!friendURL.includes(owner.run("room.access")));
 const friend=makeEnv(new URL(friendURL).hash);
 await new Promise(r=>setTimeout(r,10));assert.equal(friend.run("role"),'viewer');assert.equal(friend.element('totalSpent').textContent,'$82.50');assert.equal(friend.element('addBtn').hidden,true);
 await assert.rejects(friend.run("mutate(t=>{t.budget=1})"),/edit access/);
 await owner.run("mutate(t=>{t.expenses[0].cents=10000})");
 await friend.run("pull()");assert.equal(friend.element('totalSpent').textContent,'$100.00');
 await otherOwner.run('pull()');assert.equal(otherOwner.element('totalSpent').textContent,'$100.00');
 await owner.run("mutate(t=>{t.expenses=[]})");
 await friend.run("pull()");assert.equal(friend.element('totalSpent').textContent,'$0.00');
 assert.throws(()=>owner.run("validConfig('https://demo.supabase.co','sb_secret_OOPS')"),/secret/);
 // Payer groups combine whitespace/case variations, preserve unnamed payments, and filter the ledger.
 const summary=makeEnv();
 await summary.run("mutate(t=>{t.expenses=[{id:uuid(),description:'Dinner',cents:8250,category:'Food & drinks',date:'2027-01-10',payer:'Davy',notes:''},{id:uuid(),description:'Snacks',cents:1750,category:'Food & drinks',date:'2027-01-10',payer:'  davy  ',notes:''},{id:uuid(),description:'Car',cents:21000,category:'Transportation',date:'2027-01-11',payer:'Anna',notes:''},{id:uuid(),description:'Parking',cents:2000,category:'Transportation',date:'2027-01-11',payer:' ',notes:''}]})");
 const groups=JSON.parse(summary.run('JSON.stringify(payerGroups())'));
 assert.deepEqual(groups.map(g=>[g.name,g.cents,g.count]),[['Anna',21000,1],['Davy',10000,2],['Not specified',2000,1]]);
 assert.equal(summary.element('payerTotal').textContent,'$330.00');assert.equal(summary.element('payerCount').textContent,'2');
 assert.equal(summary.element('payerList').children.length,3);
 summary.element('payerFilter').value='p:davy';summary.run("renderRows()");
 assert.equal(summary.element('resultsTotal').textContent,'$100.00');assert.equal(summary.element('resultsCount').textContent,'2 of 4 expenses');
 summary.element('payerFilter').value='u:';summary.run("renderRows()");
 assert.equal(summary.element('resultsTotal').textContent,'$20.00');
 assert.equal(summary.element('payerHint').hidden,false);
 // Equal split: include a participant who paid nothing, reimburse only the difference.
 const splitter=makeEnv();
 await splitter.run("mutate(t=>{t.splitMembers=['Davy','Anna','Jessica'];t.expenses=[{id:uuid(),description:'Hotel',cents:20000,category:'Accommodation',date:'2027-01-10',payer:'Davy'},{id:uuid(),description:'Food',cents:10000,category:'Food & drinks',date:'2027-01-10',payer:'Anna'}]})");
 let split=JSON.parse(splitter.run("JSON.stringify(calculateSplit())"));
 assert.equal(split.total,30000);assert.equal(split.count,3);assert.equal(split.base,10000);
 assert.deepEqual(split.rows.map(x=>[x.name,x.paid,x.share,x.balance]),[['Anna',10000,10000,0],['Davy',20000,10000,10000],['Jessica',0,10000,-10000]]);
 assert.deepEqual(split.payments,[{from:'Jessica',to:'Davy',cents:10000}]);
 assert.equal(splitter.element('splitShare').textContent,'$100.00');
 await splitter.run("mutate(t=>{t.expenses[0].cents=10001;t.expenses[1].cents=1})");
 split=JSON.parse(splitter.run("JSON.stringify(calculateSplit())"));
 assert.equal(split.rows.reduce((sum,x)=>sum+x.share,0),10002);
 await splitter.run("mutate(t=>{t.expenses[0].cents=10000;t.expenses[1].cents=2;t.expenses[1].payer=''})");
 split=JSON.parse(splitter.run("JSON.stringify(calculateSplit())"));
 assert.equal(split.unknown,2);assert.equal(split.payments.length,0);assert.equal(splitter.element('splitWarning').hidden,false);
 await splitter.run("mutate(t=>{t.expenses[1].payer='Anna';t.expenses[1].cents=1;t.splitMembers=['Davy','Jessica','Anna']})");
 split=JSON.parse(splitter.run("JSON.stringify(calculateSplit())"));
 assert.deepEqual(split.rows.map(x=>x.share),[3334,3334,3333]);
 assert.equal(split.rows.reduce((sum,x)=>sum+x.balance,0),0);
 assert.equal(split.payments.reduce((sum,p)=>sum+p.cents,0),split.rows.filter(x=>x.balance>0).reduce((sum,x)=>sum+x.balance,0));
 await splitter.run("mutate(t=>{t.splitMembers=['Anna','Jessica'];t.expenses[0].cents=10000;t.expenses[1].cents=10000})");
 split=JSON.parse(splitter.run("JSON.stringify(calculateSplit())"));
 assert.equal(split.rows.find(x=>x.name==='Davy').participant,false);assert.equal(split.rows.find(x=>x.name==='Davy').balance,10000);
 assert.deepEqual(split.payments,[{from:'Jessica',to:'Davy',cents:10000}]);
 const reloadSplit=makeEnv('',splitter.oldStore);assert.equal(reloadSplit.element('splitCount').textContent,'2');
 await owner.run("mutate(t=>{t.splitMembers=['Davy','Anna','Sophie']})");
 await friend.run("pull()");assert.equal(friend.element('splitCount').textContent,'3');assert.equal(friend.element('editSplitBtn').hidden,true);
 console.log('PASS: equal shares, zero-paid participant, exact penny allocation, external payer, missing payer guard, local persistence, cross-device member sync, viewer read-only.');
 console.log('PASS: payer groups, exact cents, missing payer, and payer filtering.');
 console.log('PASS: local mutation and persistence, cent-based budget, mocked cloud connect/import/read/write, second owner device, owner/viewer separation, viewer refresh, deletion, and secret-key rejection.');
})().catch(e=>{console.error(e);process.exitCode=1})
