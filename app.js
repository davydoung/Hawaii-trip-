"use strict";
const $ = id => document.getElementById(id);
const CATS = [
  {name:"Food & drinks",icon:"◉",color:"#2c8871"},
  {name:"Accommodation",icon:"⌂",color:"#e4ad62"},
  {name:"Transportation",icon:"↗",color:"#5b9ec0"},
  {name:"Activities",icon:"✳",color:"#b298ce"},
  {name:"Shopping",icon:"◇",color:"#d98279"},
  {name:"Flights",icon:"✈",color:"#7893b6"},
  {name:"Other",icon:"•",color:"#a5afa2"}
];
const STORE="island-ledger-v1", ROOMSTORE="island-ledger-room-v1", NAMESTORE="island-ledger-name-v1";
const IMPORTSTORE="island-ledger-imported-v1:";
const fmt=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(n||0)/100);
const compact=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:1}).format(n/100);
const dateLabel=(s,short=false)=>s?new Date(s+"T12:00:00").toLocaleDateString("en-US",short?{month:"short",day:"numeric"}:{month:"short",day:"numeric",year:"numeric"}):"";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Pacific/Honolulu",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const clone=o=>JSON.parse(JSON.stringify(o));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const store=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const emptyTrip=()=>({title:"Hawaii trip",start:"",end:"",budget:0,expenses:[]});
let trip=read(STORE,emptyTrip()), name=read(NAMESTORE,""), room=null, revision=0, role="owner", busy=false, editId=null, deleteId=null, connected=false, timer, pollInFlight=false, toastTimer, roomBlocked=false;
const configured=window.ISLAND_LEDGER_CONFIG||{};
let config={url:configured.supabaseUrl||"",key:configured.supabasePublicKey||""};
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function uuid(){return crypto.randomUUID?crypto.randomUUID():[4,2,2,2,6].map((n,i)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,"0")).join("")).join("-").replace(/^(........-....-).(...)/,"$14$2").replace(/^(........-....-....-).(...)/,"$18$2")}
function secret(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("")}
function validConfig(url,key){
  let u;try{u=new URL(url)}catch{throw Error("Enter a valid Supabase project URL.")}
  if(u.protocol!=="https:"||!u.hostname.endsWith(".supabase.co")||u.pathname!=="/"||u.search||u.hash||u.username||u.password||u.port)throw Error("Use your https://PROJECT.supabase.co URL (without a path).");
  if(key.startsWith("sb_secret_"))throw Error("Never use a secret key. Use the public publishable or legacy anon key.");
  if(!key.startsWith("sb_publishable_")){
    try{const part=key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");if(JSON.parse(atob(part)).role!=="anon")throw Error();}catch{throw Error("Enter a Supabase publishable or legacy anon key.")}
  }
  return {url:u.origin,key};
}
function validTrip(t){
  return t&&typeof t.title==="string"&&Array.isArray(t.expenses)&&Number.isSafeInteger(t.budget)&&t.budget>=0&&(t.splitMembers===undefined||(Array.isArray(t.splitMembers)&&t.splitMembers.length<=100&&t.splitMembers.every(x=>typeof x==="string"&&x.trim().length>0&&x.length<=80)))&&t.expenses.every(e=>typeof e.id==="string"&&typeof e.description==="string"&&Number.isSafeInteger(e.cents)&&e.cents>0&&typeof e.date==="string"&&CATS.some(c=>c.name===e.category));
}
function validRoom(r){return r&&/^[0-9a-f-]{36}$/i.test(r.id)&&/^[0-9a-f]{64}$/.test(r.access)}
function notice(message="",error=false){$("notice").hidden=!message;$("notice").textContent=message;$("notice").classList.toggle("error",error)}
function noticeAction(message,label){notice(message);const b=node("button","button outline compact",label);b.style.margin="6px 0 0 8px";b.onclick=()=>{showShare();$("shareDialog").showModal()};$("notice").append(b)}
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600)}
function isOwner(){return (!room||role==="owner")&&!roomBlocked;}
function syncStatus(status,label){$("syncBadge").className="status "+status;$("syncBadge").querySelector("span").textContent=label;$("footerStatus").textContent=room?(connected?"Cloud sync · Updates every 5 seconds":"Cloud sync · Reconnecting"):"Stored on this device · Enable sharing when ready"}
function assign(t){if(!validTrip(t))throw Error("The trip data is invalid.");trip=t;}
function updateControls(){
  for(const id of ["addBtn","addBtn2","emptyAdd","settingsBtn","heroSettings","budgetBtn","editSplitBtn"])$(id).hidden=!isOwner();
  $("shareBtn").hidden=false;
  $("shareBtn").querySelector("span").textContent=(!room||role==="pending")?"Connect trip":isOwner()?"Share trip":"View link";
  $("shareBtn").setAttribute("aria-label",(!room||role==="pending")?"Connect trip":isOwner()?"Share trip":"View link");
}
function payerDisplay(value){return typeof value==="string"?value.trim().replace(/\s+/g," "):""}
function payerKey(value){const name=payerDisplay(value);return name?"p:"+name.normalize("NFKC").toLocaleLowerCase("en-US"):"u:"}
function payerGroups(expenses=trip.expenses){
  const groups=new Map();
  for(const e of expenses){
    const key=payerKey(e.payer);
    if(!groups.has(key))groups.set(key,{key,name:payerDisplay(e.payer)||"Not specified",cents:0,count:0});
    const g=groups.get(key);g.cents+=e.cents;g.count++;
  }
  return [...groups.values()].sort((a,b)=>(a.key==="u:")-(b.key==="u:")||b.cents-a.cents||a.name.localeCompare(b.name));
}
function renderPayers(total){
  const groups=payerGroups(), named=groups.filter(g=>g.key!=="u:"),unknown=groups.find(g=>g.key==="u:");
  $("payerTotal").textContent=fmt(total);
  $("payerCount").textContent=String(named.length);
  $("payerEmpty").hidden=groups.length>0;
  $("payerHint").hidden=!unknown;
  $("payerHint").textContent=unknown?fmt(unknown.cents)+" across "+unknown.count+" expense"+(unknown.count===1?"":"s")+" has no payer specified. Edit those expenses to assign a person.":"";
  const list=$("payerList");list.replaceChildren();
  const selected=$("payerFilter").value;
  $("payerFilter").replaceChildren(new Option("All payers",""),...groups.map(g=>new Option(g.name,g.key)));
  $("payerFilter").value=groups.some(g=>g.key===selected)?selected:"";
  $("payerNames").replaceChildren(...named.map(g=>{const o=node("option");o.value=g.name;return o}));
  for(const g of groups){
    const share=total?g.cents/total*100:0;
    const btn=node("button","payer-row");btn.type="button";btn.setAttribute("aria-label","Show expenses paid by "+g.name);
    const avatar=node("span","payer-avatar"+(g.key==="u:"?" unknown":""),g.key==="u:"?"?":g.name.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase());
    const who=node("div","payer-who"),name=node("strong","payer-name",g.name),detail=node("span","payer-detail",g.count+" expense"+(g.count===1?"":"s"));
    who.append(name,detail);
    const track=node("div","payer-track"),fill=node("div","payer-fill"+(g.key==="u:"?" unknown":""));fill.style.width=Math.max(0,Math.min(100,share))+"%";track.append(fill);
    const stats=node("div","payer-stats");stats.append(node("strong","payer-amount",fmt(g.cents)),node("span","payer-percent",(Math.round(share*10)/10).toFixed(1)+"% of total"));
    btn.append(avatar,who,track,stats,node("span","payer-arrow","›"));
    btn.onclick=()=>{$("payerFilter").value=g.key;$("categoryFilter").value="";$("searchInput").value="";renderRows();if($("ledgerSection").scrollIntoView)$("ledgerSection").scrollIntoView({behavior:"smooth",block:"start"});};
    list.append(btn);
  }
}
// Equal split in integer cents. The owner can explicitly choose participants;
// absent that choice, all named payers are automatically included.
function calculateSplit(data=trip){
  const groups=payerGroups(data.expenses),known=groups.filter(g=>g.key!=="u:"),byPayer=new Map(known.map(g=>[g.key,g]));
  const total=groups.reduce((sum,g)=>sum+g.cents,0),unknown=groups.find(g=>g.key==="u:")?.cents||0;
  const automatic=!Array.isArray(data.splitMembers),members=new Map();
  for(const raw of automatic?known.map(g=>g.name):data.splitMembers){
    const key=payerKey(raw);if(key!=="u:"&&!members.has(key))members.set(key,byPayer.get(key)?.name||payerDisplay(raw));
  }
  const names=[...members].map(([key,name])=>({key,name})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  const count=names.length,base=count?Math.floor(total/count):0,remainder=count?total%count:0;
  const rows=names.map((p,i)=>{const share=base+(i<remainder?1:0),paid=byPayer.get(p.key)?.cents||0;return {...p,participant:true,paid,share,balance:paid-share}});
  for(const g of known)if(!members.has(g.key))rows.push({key:g.key,name:g.name,participant:false,paid:g.cents,share:0,balance:g.cents});
  const payments=[];
  if(count>0&&unknown===0){
    const ordered=(x,y)=>y.remaining-x.remaining||(x.key<y.key?-1:x.key>y.key?1:0);
    const debtors=rows.filter(x=>x.balance<0).map(x=>({...x,remaining:-x.balance})).sort(ordered);
    const creditors=rows.filter(x=>x.balance>0).map(x=>({...x,remaining:x.balance})).sort(ordered);
    let i=0,j=0;
    while(i<debtors.length&&j<creditors.length){
      const cents=Math.min(debtors[i].remaining,creditors[j].remaining);
      if(cents>0)payments.push({from:debtors[i].name,to:creditors[j].name,cents});
      debtors[i].remaining-=cents;creditors[j].remaining-=cents;
      if(!debtors[i].remaining)i++;if(!creditors[j].remaining)j++;
    }
  }
  return {total,unknown,automatic,count,base,remainder,names,rows,payments};
}
function renderSplit(){
  const split=calculateSplit(),{total,unknown,automatic,count,base,remainder,rows,payments}=split;
  $("splitTotal").textContent=fmt(total);$("splitCount").textContent=String(count);
  $("splitShare").textContent=count?(remainder?fmt(base)+"–"+fmt(base+1):fmt(base)):"—";
  $("splitMode").textContent=automatic?(isOwner()?"Automatically includes everyone with a recorded payment. Edit people to include others.":"Automatically includes everyone with a recorded payment."):"Equal split among the selected names.";
  $("splitEmpty").hidden=count>0;$("splitResults").hidden=count===0;
  $("exportSplitBtn").disabled=count===0;
  const warnings=[];
  if(unknown>0)warnings.push(fmt(unknown)+" has no payer specified. Assign those expenses to people before calculating final balances and reimbursements.");
  if(rows.some(p=>!p.participant))warnings.push("People who paid but are not splitting the expenses are reimbursed for the amount they paid.");
  if(remainder)warnings.push("To divide the exact cents, "+remainder+" participant"+(remainder===1?" pays":"s pay")+" one cent more.");
  $("splitWarning").hidden=warnings.length===0;$("splitWarning").textContent=warnings.join(" ");
  const list=$("splitRows");list.replaceChildren();
  for(const p of rows){
    const row=node("div","split-row"),who=node("div","split-who"),avatar=node("span","payer-avatar",p.name.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase()),identity=node("div","split-identity");
    identity.append(node("strong","",p.name),node("span","",p.participant?"Participant":"Not splitting"));who.append(avatar,identity);
    const cell=(label,value,cls="")=>{const x=node("div","split-cell"+(cls?" "+cls:""));x.append(node("span","split-mobile-label",label),node("strong","",value));return x};
    const balance=unknown?"Pending":p.balance<0?"Owes "+fmt(-p.balance):p.balance>0?"Receives "+fmt(p.balance):"Even";
    row.append(who,cell("Paid",fmt(p.paid)),cell("Share",fmt(p.share)),cell("Balance",balance,unknown?"":p.balance<0?"split-owes":p.balance>0?"split-receives":"split-even"));
    list.append(row);
  }
  const suggest=$("splitSettlements");suggest.replaceChildren();
  if(!count||unknown)suggest.append(node("p","settle-muted","Assign every payment to its payer before settling."));
  else if(!total)suggest.append(node("p","settle-muted","No expenses to settle yet."));
  else if(!payments.length)suggest.append(node("p","settle-muted","Everyone is even. No reimbursements are needed."));
  else {for(const p of payments){
    const row=node("div","settle-row"),names=node("span","settle-names");
    names.append(node("strong","",p.from),node("span","settle-arrow"," → "),node("strong","",p.to));
    row.append(names,node("strong","settle-amount",fmt(p.cents)));suggest.append(row);
  }suggest.append(node("p","settle-muted","Suggested transfers only. No money is moved."))}
}
function openSplit(){
  if(!isOwner())return;const split=calculateSplit();$("splitPeopleInput").value=split.names.map(p=>p.name).join("\n");$("splitError").textContent="";$("splitDialog").showModal();
}
$("editSplitBtn").onclick=openSplit;
$("splitForm").onsubmit=async ev=>{
  ev.preventDefault();const btn=$("saveSplit");btn.disabled=true;
  try{
    const raw=$("splitPeopleInput").value.split(/\r?\n/).map(payerDisplay).filter(Boolean),map=new Map();
    for(const n of raw){if(n.length>80)throw Error("Each name must be 80 characters or fewer.");if(!map.has(payerKey(n)))map.set(payerKey(n),n)}
    const members=[...map.values()];
    if(!members.length||members.length>100)throw Error("Enter between 1 and 100 people, one name per line.");
    await mutate(t=>{t.splitMembers=members});$("splitDialog").close();toast("Split participants saved");
  }catch(e){$("splitError").textContent=e.message}finally{btn.disabled=false}
};
$("useAllPayers").onclick=async()=>{
  const btn=$("useAllPayers");btn.disabled=true;
  try{await mutate(t=>{delete t.splitMembers});$("splitDialog").close();toast("Using all recorded payers")}catch(e){$("splitError").textContent=e.message}finally{btn.disabled=false}
};
function render(){
  $("tripTitle").textContent=trip.title||"Hawaii trip";
  $("tripDates").textContent=trip.start||trip.end?[dateLabel(trip.start),dateLabel(trip.end)].filter(Boolean).join(" – ")+" · Hawaii, USA":"Track every adventure, one expense at a time.";
  const total=trip.expenses.reduce((a,e)=>a+e.cents,0), budget=trip.budget||0, count=trip.expenses.length;
  $("totalSpent").textContent=fmt(total);$("spendCount").textContent=count+" expense"+(count===1?"":"s")+" · USD";
  $("budgetAmount").textContent=budget?fmt(budget):"Not set";$("budgetBtn").textContent=budget?"Edit budget →":"Set a budget →";
  $("remaining").textContent=budget?fmt(budget-total):"—";$("remaining").classList.toggle("negative",!!budget&&total>budget);
  const pct=budget?total/budget*100:0;$("budgetStatus").textContent=budget?(pct>100?Math.round(pct-100)+"% over budget":Math.round(pct)+"% of budget used"):"Set a budget to track this";
  $("budgetProgress").style.width=Math.min(100,pct)+"%";$("budgetProgress").classList.toggle("over",pct>100);
  const byDay={};for(const e of trip.expenses)byDay[e.date]=(byDay[e.date]||0)+e.cents;
  const dates=Object.keys(byDay).sort();const days=dates.length;
  $("dailyAverage").textContent=fmt(days?Math.round(total/days):0);$("dayCount").textContent=days+" spending day"+(days===1?"":"s");
  $("donutTotal").textContent=fmt(total);const amounts=CATS.map(c=>({...c,cents:trip.expenses.filter(e=>e.category===c.name).reduce((a,e)=>a+e.cents,0)}));let cursor=0;
  const segments=amounts.filter(c=>c.cents).map(c=>{const start=cursor;cursor+=c.cents/total*100;return c.color+" "+start+"% "+cursor+"%"});
  $("donut").style.background=total?"conic-gradient("+segments.join(",")+")":"conic-gradient(#eaf0eb 0 100%)";
  $("donut").setAttribute("aria-label",total?amounts.filter(c=>c.cents).map(c=>c.name+": "+fmt(c.cents)).join(", "):"No spending yet");
  $("legend").replaceChildren(...amounts.map(c=>{const item=node("div","legend-item");const dot=node("span","legend-dot");dot.style.background=c.color;item.append(dot,node("span","",c.name),node("span","legend-value",fmt(c.cents)));return item}));
  const chart=$("dailyChart");chart.replaceChildren();
  if(!days)chart.append(node("div","chart-empty","Your spending by date will appear here."));
  else{const bars=node("div","bars"),last=dates.slice(-7),max=Math.max(...last.map(d=>byDay[d]));for(const d of last){const col=node("div","bar-column"),track=node("div","bar-track"),fill=node("div","bar-fill");fill.style.height=byDay[d]/max*100+"%";track.append(fill);col.title=dateLabel(d)+": "+fmt(byDay[d]);col.append(node("span","bar-value",compact(byDay[d])),track,node("span","bar-label",dateLabel(d,true)));bars.append(col)}chart.append(bars)}
  $("expenseBadge").textContent=count;renderPayers(total);renderSplit();updateControls();renderRows();
}
function renderRows(){
  const q=$("searchInput").value.trim().toLowerCase(),category=$("categoryFilter").value,payer=$("payerFilter").value,sort=$("sortOrder").value;
  let expenses=trip.expenses.filter(e=>(!category||e.category===category)&&(!payer||payerKey(e.payer)===payer)&&(!q||[e.description,e.category,e.payer,e.notes,e.date].join(" ").toLowerCase().includes(q)));
  const recent=(a,b)=>b.date.localeCompare(a.date)||String(b.created||"").localeCompare(String(a.created||""));
  expenses.sort(sort==="oldest"?(a,b)=>-recent(a,b):sort==="high"?(a,b)=>b.cents-a.cents||recent(a,b):sort==="low"?(a,b)=>a.cents-b.cents||recent(a,b):recent);
  const rows=$("expenseRows");rows.replaceChildren();
  for(const e of expenses){
    const tr=node("tr"),details=node("td"),cat=node("td"),pill=node("span","category-pill"),c=CATS.find(c=>c.name===e.category),dot=node("span","legend-dot");dot.style.background=c.color;
    details.append(node("div","expense-title",e.description));if(e.notes)details.append(node("div","expense-note",e.notes));
    pill.append(dot,node("span","",c.name));cat.append(pill);const actions=node("td"),buttons=node("div","row-actions");
    if(isOwner()){const edit=node("button","","✎"),del=node("button","delete","×");edit.type=del.type="button";edit.title=edit.ariaLabel="Edit "+e.description;del.title=del.ariaLabel="Delete "+e.description;edit.onclick=()=>openExpense(e.id);del.onclick=()=>openDelete(e.id);buttons.append(edit,del)}
    actions.append(buttons);
    tr.append(details,cat,node("td","",dateLabel(e.date)),node("td","",e.payer||""),node("td","amount",fmt(e.cents)),actions);rows.append(tr);
  }
  const filtered=q||category||payer;$("emptyState").hidden=expenses.length!==0;
  $("emptyState").querySelector("h3").textContent=filtered?"No matching expenses":"No expenses yet";
  $("emptyState").querySelector("p").textContent=filtered?"Try a different search, category or payer.":isOwner()?"From a coffee in Waikiki to your hotel stay, add your first expense to get started.":"New expenses will appear here when the owner adds them.";
  $("emptyAdd").hidden=!!filtered||!isOwner();
  $("expenseTable").hidden=expenses.length===0;
  $("resultsCount").textContent=expenses.length+(filtered?" of "+trip.expenses.length:"")+" expense"+(expenses.length===1?"":"s");
  $("resultsTotal").textContent=fmt(expenses.reduce((a,e)=>a+e.cents,0));
}
async function rpc(fn,payload){
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const response=await fetch(config.url+"/rest/v1/rpc/"+fn,{method:"POST",headers:{"Content-Type":"application/json","apikey":config.key,...(config.key.startsWith("ey")?{"Authorization":"Bearer "+config.key}:{})},body:JSON.stringify(payload),cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
    const json=await response.json().catch(()=>null);
    if(!response.ok)throw Error(json?.message||("Cloud request failed ("+response.status+")."));
    if(!json||typeof json!=="object")throw Error("Unexpected response from cloud storage.");
    return json;
  }finally{clearTimeout(timeout)}
}
function applyCloud(result){
  if(!result||!["owner","viewer"].includes(result.role)||!Number.isSafeInteger(result.revision)||!validTrip(result.data))throw Error("This trip link is invalid or is no longer available.");
  if(result.revision>=revision||role==="pending"){assign(result.data);revision=result.revision;role=result.role;}
  connected=true;roomBlocked=false;syncStatus("live",role==="owner"?"Live sync":"Live view");
  const local=role==="owner"?localImportCandidate():null;
  if(local)noticeAction(`You have ${local.expenses.length} expense(s) saved only on this device.`,"Import saved expenses");else notice(role==="viewer"?"You're viewing this trip live. Only the owner can edit expenses.":"");
  render();
}
async function pull({initial=false}={}){
  if(!room||pollInFlight||busy)return;
  pollInFlight=true;
  try{
    const result=await rpc("island_trip_read",{p_id:room.id,p_token:room.access});
    applyCloud(result);
  }catch(e){connected=false;syncStatus("error","Sync offline");notice((initial?"Could not open shared trip: ":"Live updates paused: ")+e.message+" Retrying automatically.",true);if(initial){roomBlocked=true;updateControls()}}
  finally{pollInFlight=false}
}
function startPolling(){clearInterval(timer);timer=setInterval(()=>{if(document.visibilityState==="visible")pull()},5000)}
async function mutate(change){
  if(!isOwner())throw Error("You do not have edit access.");
  if(busy)throw Error("Please wait for the previous save to finish.");
  busy=true;
  try{
    if(!room){const next=clone(trip);change(next);if(!validTrip(next))throw Error("Invalid expense data.");if(!store(STORE,next))throw Error("Could not save on this device.");assign(next);render();return}
    // Use compare-and-swap to avoid overwriting changes made on another owner device.
    const current=await rpc("island_trip_read",{p_id:room.id,p_token:room.access});
    if(current.role!=="owner"||!validTrip(current.data))throw Error("Owner access required.");
    const next=clone(current.data);change(next);if(!validTrip(next))throw Error("Invalid expense data.");
    const result=await rpc("island_trip_write",{p_id:room.id,p_token:room.access,p_revision:current.revision,p_data:next});
    applyCloud(result);
  }catch(e){if(room){connected=false;syncStatus("error","Save failed");notice("Expense change was not confirmed. "+e.message,true)}throw e}
  finally{busy=false}
}
function openExpense(id=null){
  if(!isOwner())return;editId=id;const e=id?trip.expenses.find(x=>x.id===id):null;
  $("expenseDialogTitle").textContent=e?"Edit expense":"Add expense";$("expenseAmount").value=e?(e.cents/100).toFixed(2):"";$("expenseDescription").value=e?.description||"";$("expenseCategory").value=e?.category||CATS[0].name;$("expenseDate").value=e?.date||today();$("expensePayer").value=e?.payer||name;$("expenseNotes").value=e?.notes||"";$("expenseError").textContent="";$("expenseDialog").showModal();$("expenseAmount").focus();
}
$("expenseForm").onsubmit=async ev=>{
  ev.preventDefault();const button=$("saveExpense");button.disabled=true;$("expenseError").textContent="";const cents=Math.round(Number($("expenseAmount").value)*100),desc=$("expenseDescription").value.trim();
  try{if(!Number.isSafeInteger(cents)||cents<=0||!desc)throw Error("Enter a valid amount and description.");
    const id=editId||uuid(),original=editId?trip.expenses.find(x=>x.id===editId):null;
    const e={id,cents,description:desc,category:$("expenseCategory").value,date:$("expenseDate").value,payer:$("expensePayer").value.trim(),notes:$("expenseNotes").value.trim(),created:original?.created||new Date().toISOString()};
    if(!e.date)throw Error("Choose a valid date.");
    await mutate(t=>{const index=t.expenses.findIndex(x=>x.id===id);if(editId){if(index<0)throw Error("This expense was deleted on another device.");if(["id","description","cents","date","category","payer","notes","created"].some(k=>t.expenses[index][k]!==original?.[k]))throw Error("This expense changed on another device. Close and reopen it to edit the latest version.");t.expenses[index]=e}else{if(index>=0)throw Error("This expense already exists.");t.expenses.push(e)}});
    $("expenseDialog").close();toast(editId?"Expense updated":"Expense added");
  }catch(e){$("expenseError").textContent=e.message}finally{button.disabled=false}
};
function openDelete(id){const e=trip.expenses.find(x=>x.id===id);if(!e)return;deleteId=id;$("deleteText").textContent="Remove “"+e.description+"” ("+fmt(e.cents)+") from this trip?";$("deleteError").textContent="";$("deleteDialog").showModal()}
$("confirmDelete").onclick=async()=>{const b=$("confirmDelete");b.disabled=true;try{await mutate(t=>{t.expenses=t.expenses.filter(x=>x.id!==deleteId)});$("deleteDialog").close();toast("Expense deleted")}catch(e){$("deleteError").textContent=e.message}finally{b.disabled=false}};
function openSettings(){if(!isOwner())return;$("settingsTitle").value=trip.title;$("settingsStart").value=trip.start||"";$("settingsEnd").value=trip.end||"";$("settingsBudget").value=trip.budget?(trip.budget/100).toFixed(2):"";$("settingsName").value=name;$("settingsError").textContent="";$("settingsDialog").showModal()}
$("settingsForm").onsubmit=async ev=>{ev.preventDefault();const b=$("saveSettings");b.disabled=true;try{const title=$("settingsTitle").value.trim(),start=$("settingsStart").value,end=$("settingsEnd").value,budget=Math.round(Number($("settingsBudget").value||0)*100);if(!title||!Number.isSafeInteger(budget)||budget<0)throw Error("Enter a trip name and a valid budget.");if(start&&end&&start>end)throw Error("End date must be on or after start date.");await mutate(t=>Object.assign(t,{title,start,end,budget}));name=$("settingsName").value.trim();store(NAMESTORE,name);$("settingsDialog").close();toast("Trip details saved")}catch(e){$("settingsError").textContent=e.message}finally{b.disabled=false}};
function shareURL(token,viewerToken){
  const url=new URL(location.href);url.hash=new URLSearchParams({room:room.id,access:token,...(viewerToken?{viewer:viewerToken}:{})}).toString();url.search="";return url.href;
}
function localImportCandidate(){
  if(!room||read(IMPORTSTORE+room.id,false))return null;
  const t=read(STORE,null);
  return validTrip(t)&&(t.expenses.length||t.budget||t.start||t.end||t.title!=="Hawaii trip"||Array.isArray(t.splitMembers))?t:null;
}
async function importLocalExpenses(){
  const source=localImportCandidate();if(!source)throw Error("No local expenses to import.");
  await mutate(t=>{
    const cloudWasEmpty=t.expenses.length===0&&t.budget===0&&!t.start&&!t.end&&t.title==="Hawaii trip";
    const ids=new Set(t.expenses.map(e=>e.id));
    for(const e of source.expenses)if(!ids.has(e.id)){t.expenses.push(clone(e));ids.add(e.id)}
    if(cloudWasEmpty){t.title=source.title;t.budget=source.budget;t.start=source.start||"";t.end=source.end||"";if(t.splitMembers===undefined&&Array.isArray(source.splitMembers))t.splitMembers=clone(source.splitMembers)}
  });
  store(IMPORTSTORE+room.id,true);notice("");render();toast("Local expenses imported");
}
function parseTripLink(value){
  const u=new URL(value.trim(),location.href);
  if(u.origin!==location.origin||u.pathname.replace(/index\.html$/,"")!==location.pathname.replace(/index\.html$/,""))throw Error("Paste the Hawaii Trip link from your account.");
  const p=new URLSearchParams(u.hash.slice(1)),r={id:p.get("room"),access:p.get("access"),viewer:p.get("viewer")||undefined,config:validConfig(configured.supabaseUrl,configured.supabasePublicKey)};
  if(!validRoom(r)||r.viewer&&!/^[0-9a-f]{64}$/.test(r.viewer))throw Error("This is not a valid private trip link.");
  return r;
}
async function connectExisting(value){
  if(busy||pollInFlight)throw Error("Please wait for the current operation.");
  const r=parseTripLink(value),oldConfig=config;busy=true;config=r.config;
  try{
    const result=await rpc("island_trip_read",{p_id:r.id,p_token:r.access});
    if(!result||!validTrip(result.data)||!Number.isSafeInteger(result.revision)||!["owner","viewer"].includes(result.role))throw Error("Trip unavailable or invalid access link.");
    room=r;role="pending";revision=0;applyCloud(result);
    if(!store(ROOMSTORE,r))notice("The connection is live, but this device could not save the private link. Keep your link to reconnect.",true);
    startPolling();toast("Cloud trip connected");
  }catch(e){config=oldConfig;throw e}
  finally{busy=false}
}
async function copy(text){try{await navigator.clipboard.writeText(text);toast("Link copied")}catch{toast("Select and copy the link manually")}}
function linkBlock(title,description,link){
  const block=node("div","share-block"),row=node("div","share-link"),input=node("input"),btn=node("button","button outline share-copy","Copy link");
  input.type="text";input.readOnly=true;input.value=link;input.setAttribute("aria-label",title);input.onclick=()=>input.select();btn.onclick=()=>copy(link);row.append(input,btn);block.append(node("h3","",title),node("p","",description),row);return block;
}
function setupField(label,placeholder,type="text",value=""){const l=node("label","field",label),i=node("input");i.placeholder=placeholder;i.type=type;i.value=value;i.autocomplete="off";l.append(i);return [l,i]}
function showShare(){
  const box=$("shareContents");box.replaceChildren();$("shareError").textContent="";
  if(room&&role==="pending")box.append(node("p","share-message","Connection is not confirmed. Paste the private trip link again to reconnect."));
  if(room&&role!=="pending"){
    if(role==="viewer"){box.append(linkBlock("Friends’ live link","Anyone with this shared link can view expenses and add photos. Only the owner can edit spending or remove photos.",shareURL(room.access)));return}
    if(room.viewer)box.append(linkBlock("Friends’ live link","Anyone with this shared link can view live expenses and add photos. Only you can edit spending or remove photos.",shareURL(room.viewer)));
    else box.append(node("p","share-message","Your viewer link isn't stored on this device. Use the original owner device or the owner link that includes the viewer key."));
    box.append(linkBlock("Your private owner link","Keep this secret. Anyone with it can edit the trip, so save it somewhere safe and never send it to friends.",shareURL(room.access,room.viewer)));
    const saved=localImportCandidate();
    if(saved){
      const block=node("div","share-block"),btn=node("button","button primary","Import saved expenses");
      block.append(node("h3","","Expenses saved on this device"),node("p","",saved.expenses.length+" local expense(s). Import into the shared ledger. Existing entries with the same ID are kept, and the original local copy is retained."),btn);box.append(block);
      btn.onclick=async()=>{btn.disabled=true;$("shareError").textContent="";try{await importLocalExpenses();showShare()}catch(e){$("shareError").textContent=e.message}finally{btn.disabled=false}};
    }
    box.append(node("p","share-message","Live views refresh automatically every 5 seconds while the page is open and online. Links are bearer credentials: forward them only to people you trust."));
    return;
  }
  box.append(node("p","share-message","Your expenses are still saved locally on this device. Connect using your private owner link to use the same ledger on your iPhone, Safari and computer."));
  const form=node("form","share-setup"),[linkLabel,link]=setupField("Private trip link","Paste your owner link here","text",""),button=node("button","button primary","Connect to trip");
  link.required=true;button.type="submit";form.append(linkLabel,button);
  form.onsubmit=async ev=>{ev.preventDefault();button.disabled=true;$("shareError").textContent="";try{await connectExisting(link.value);showShare()}catch(e){$("shareError").textContent=e.message}finally{button.disabled=false}};
  box.append(form,node("p","share-message","After connecting, use Import saved expenses if this device already has spending recorded. Never paste or share the owner link with friends."));
}
$("shareBtn").onclick=()=>{showShare();$("shareDialog").showModal()};
function downloadCSV(filename,rows){
  const safe=v=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const blob=new Blob(["\ufeff"+rows.map(r=>r.map(safe).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("CSV exported");
}
function exportCSV(){
  const rows=[["Date","Description","Category","Paid by","Amount (USD)","Notes"],...trip.expenses.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[e.date,e.description,e.category,e.payer,(e.cents/100).toFixed(2),e.notes])];
  downloadCSV("hawaii-trip-expenses.csv",rows);
}
function exportPayerCSV(){
  const groups=payerGroups(),total=groups.reduce((s,g)=>s+g.cents,0);
  const rows=[["Paid by","Expenses","Amount paid (USD)","Share of total (%)"],...groups.map(g=>[g.name,g.count,(g.cents/100).toFixed(2),total?(g.cents/total*100).toFixed(2):"0.00"]),["TOTAL",trip.expenses.length,(total/100).toFixed(2),total?"100.00":"0.00"]];
  downloadCSV("hawaii-trip-payer-summary.csv",rows);
}
function exportSplitCSV(){
  const s=calculateSplit();
  const dollars=c=>(c/100).toFixed(2);
  const rows=[["Person","Splitting?","Already paid (USD)","Fair share (USD)","Owes (USD)","Receives (USD)"],
    ...s.rows.map(p=>[p.name,p.participant?"Yes":"No",dollars(p.paid),dollars(p.share),s.unknown?"":dollars(Math.max(0,-p.balance)),s.unknown?"":dollars(Math.max(0,p.balance))])];
  if(s.unknown)rows.push(["Missing payer",dollars(s.unknown),"Final settlement pending"]);
  else if(s.payments.length){rows.push([],["Suggested payment from","To","Amount (USD)"],...s.payments.map(p=>[p.from,p.to,dollars(p.cents)]))}
  downloadCSV("hawaii-trip-split.csv",rows);
}
$("exportSplitBtn").onclick=exportSplitCSV;
document.querySelector(".brand").addEventListener("click",ev=>{ev.preventDefault();window.scrollTo({top:0,behavior:"smooth"})});
for(const c of CATS){$("expenseCategory").append(new Option(c.name,c.name));$("categoryFilter").append(new Option(c.name,c.name))}
for(const id of ["searchInput","categoryFilter","payerFilter","sortOrder"])$(id).addEventListener(id==="searchInput"?"input":"change",renderRows);
for(const id of ["addBtn","addBtn2","emptyAdd"])$(id).onclick=()=>openExpense();
for(const id of ["settingsBtn","heroSettings","budgetBtn"])$(id).onclick=openSettings;
for(const button of document.querySelectorAll("[data-close]"))button.onclick=()=>$(button.dataset.close).close();
$("exportBtn").onclick=exportCSV;
$("exportPayerBtn").onclick=exportPayerCSV;
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")pull()});window.addEventListener("online",()=>pull());
(async function init(){
  if(!validTrip(trip))trip=emptyTrip();
  const params=new URLSearchParams(location.hash.slice(1));let incoming=null;let fromLink=false;
  try{
    if(params.has("room")||params.has("access")){
      fromLink=true;incoming=parseTripLink(location.href);
    }else{incoming=read(ROOMSTORE,null);if(incoming){if(!validRoom(incoming))throw Error("Stored trip link is invalid.");incoming.config=validConfig(configured.supabaseUrl,configured.supabasePublicKey)}}
    if(incoming){room=incoming;config=room.config;role="pending";roomBlocked=true;assign(emptyTrip());syncStatus("","Connecting");render();await pull({initial:true});if(connected&&role==="owner"){room={id:room.id,access:room.access,viewer:room.viewer,config:room.config};const saved=store(ROOMSTORE,room);if(fromLink&&saved)history.replaceState(null,"",location.pathname+location.search)}else if(incoming.pending&&!fromLink){room=null;role="owner";roomBlocked=false;assign(read(STORE,emptyTrip()));syncStatus("","On this device");notice("Cloud setup is incomplete. Open Share trip to retry.");render();return}startPolling();return}
  }catch(e){roomBlocked=true;role="pending";assign(emptyTrip());notice(e.message,true);syncStatus("error","Invalid link")}
  if(!room&&!roomBlocked)noticeAction("Your spending is saved locally. Connect your private cloud ledger to sync across devices.","Connect trip");
  render();
})();
