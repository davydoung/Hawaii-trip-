"use strict";
// Photo albums use the same room and access capability as the expense ledger.
const galleryState={key:"",photos:[],openAlbums:new Set(),viewerAlbum:null,signed:new Map(),loaded:false,loading:false,uploading:false,removing:false,selected:null,viewRun:0,viewLoading:false,downloading:false,queue:[],gpsRun:0,gpsScanning:false,gpsLocating:false,last:0};
const GALLERY_POLL=15000, GALLERY_SIGN_TTL=8*60*1000;
function galleryPlace(value){return typeof value==="string"?value.trim().replace(/\s+/g," ").normalize("NFC"):""}
function galleryPlaceKey(value){return galleryPlace(value).normalize("NFKD").replace(/\p{M}/gu,"").replace(/[ʻ‘’ʼ']/g,"").toLocaleLowerCase("en-US")}
function galleryGroups(photos=galleryState.photos){
  const groups=new Map();
  for(const photo of photos){const key=galleryPlaceKey(photo.place);if(!key)continue;if(!groups.has(key))groups.set(key,{key,name:galleryPlace(photo.place),photos:[]});groups.get(key).photos.push(photo);}
  return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(g=>({...g,photos:g.photos.slice().sort((a,b)=>String(b.uploadedAt).localeCompare(String(a.uploadedAt))||a.path.localeCompare(b.path))}));
}

function placePickerKey(value){return galleryPlace(value).normalize("NFKD").replace(/\p{M}/gu,"").replace(/[ʻ‘’']/g,"").toLowerCase();}
function placePickerChoices(groups=[],island="",category="",query=""){
  const words=placePickerKey(query).split(/\s+/).filter(Boolean);
  const seen=new Set(),result=[];
  const matches=(...parts)=>words.every(word=>placePickerKey(parts.join(" ")).includes(word));
  for(const g of groups){const key=placePickerKey(g.name);if(key&&key!=="unknown location"&&!seen.has(key)&&matches(g.name,"Existing albums")){result.push({name:g.name,island:"Existing albums",category:"Existing albums"});seen.add(key);}}
  for(const [area,categories] of Object.entries(HAWAII_PLACE_DIRECTORY)){
    if(island&&area!==island)continue;
    for(const [type,names] of Object.entries(categories)){
      if(category&&type!==category)continue;
      for(const name of names){const key=placePickerKey(name);if(!seen.has(key)&&matches(name,area,type)){result.push({name,island:area,category:type});seen.add(key);}}
    }
  }
  const order=["Existing albums",...Object.keys(HAWAII_PLACE_DIRECTORY)];
  return result.sort((a,b)=>order.indexOf(a.island)-order.indexOf(b.island)||a.name.localeCompare(b.name));
}
function placePickerRender(){
  const picker=$("photoPlaceSelect"),previous=picker.value,groups=galleryGroups(),choices=placePickerChoices(groups,$("photoIsland").value,$("photoCategory").value,$("photoPlaceSearch").value);
  const options=[new Option("Choose a place…",""),new Option("Automatically detect from photos","__auto__"),new Option("I don't know the location","Unknown location"),new Option("Enter a different place name…","__custom__")];
  // Preserve the current selection while browsing a different island or filter.
  if(previous&&!["__custom__","__auto__","Unknown location"].includes(previous)&&!choices.some(p=>p.name===previous))options.push(new Option(previous+" (selected)",previous));
  const buckets=new Map();
  for(const choice of choices){if(!buckets.has(choice.island))buckets.set(choice.island,[]);buckets.get(choice.island).push(choice);}
  for(const [label,entries] of buckets){const section=node("optgroup");section.label=label;section.append(...entries.map(p=>new Option(p.name,p.name)));options.push(section);}
  picker.replaceChildren(...options);picker.value=previous;
  $("photoPlaceCount").textContent=choices.length+" available place"+(choices.length===1?"":"s")+(choices.length===0?" — try a different filter or enter your own name.":".");
}
function placePickerApply(){
  const value=$("photoPlaceSelect").value,input=$("photoPlaceInput"),custom=value==="__custom__";
  $("photoCustomPlace").hidden=!custom;input.required=custom;
  if(custom){input.value="";if(typeof input.focus==="function")input.focus();}
  else input.value=value==="__auto__"?"":value;
  galleryGpsRender();
}
function placePickerReset(){
  $("photoIsland").value="";$("photoCategory").value="";$("photoPlaceSearch").value="";$("photoPlaceSelect").value="";
  $("photoCustomPlace").hidden=true;$("photoPlaceInput").required=false;$("photoPlaceInput").value="";placePickerRender();$("photoPlaceSelect").value="__auto__";placePickerApply();
}
for(const id of ["photoIsland","photoCategory"])$(id).addEventListener("change",placePickerRender);
$("photoPlaceSearch").addEventListener("input",placePickerRender);
$("photoPlaceSelect").addEventListener("change",placePickerApply);


function galleryGpsNames(matches){
  const groups=galleryGroups();return matches.map(p=>({...p,name:groups.find(g=>placePickerKey(g.name)===placePickerKey(p.name))?.name||p.name}));
}
function galleryGpsAssign(item,gps,source){
  item.gpsFound=!!gps;item.gpsSource=source;item.gpsChoices=galleryGpsNames(photoGpsNearby(gps));item.autoPlace=item.gpsChoices[0]?.meters<=1000?item.gpsChoices[0].name:"Unknown location";item.gpsChecked=true;
}
function galleryGpsRender(){
  const queue=galleryState.queue,auto=$("photoPlaceSelect").value==="__auto__",status=$("photoGpsStatus"),list=$("photoGpsList"),cameraBtn=$("photoGpsLocationBtn");
  $("photoGpsPanel").hidden=!queue.length;$("photoClearQueue").hidden=!queue.length;
  cameraBtn.hidden=!queue.some(x=>x.camera&&!x.done&&(!x.gpsFound||x.autoPlace==="Unknown location"));
  cameraBtn.disabled=galleryState.gpsScanning||galleryState.gpsLocating||galleryState.uploading;
  $("photoGpsUseBtn").hidden=auto||!queue.some(x=>x.gpsChoices?.length);
  $("uploadPhotosBtn").disabled=galleryState.uploading||(auto&&(galleryState.gpsScanning||galleryState.gpsLocating));
  list.hidden=!auto;list.replaceChildren();
  if(!queue.length){status.textContent="";return;}
  if(galleryState.gpsScanning){status.textContent="Checking photo location data on your device…";return;}
  const matched=queue.filter(x=>x.autoPlace&&x.autoPlace!=="Unknown location").length;
  status.textContent=(matched?matched+" of "+queue.length+" photos matched to a nearby place.":"No nearby place could be identified.")+(auto?" Confirm the suggested names before uploading. Unmatched photos use Unknown location.":" Choose automatic location to use the suggestions.");
  if(galleryState.gpsLocating)status.textContent="Waiting for your phone's location permission…";
  if(!auto)return;
  for(const item of queue){
    const row=node("label","photo-gps-row"),name=node("span","gps-file-name",item.file.name||"Camera photo"),select=node("select","gps-choice");
    select.setAttribute("aria-label","Suggested place for "+(item.file.name||"camera photo"));
    const options=[new Option("Unknown location","Unknown location")];
    for(const p of item.gpsChoices||[]){const distance=p.meters<1000?Math.round(p.meters)+" m":(p.meters/1000).toFixed(1)+" km";options.push(new Option(p.name+" · "+distance,p.name))}
    select.replaceChildren(...options);select.value=item.autoPlace||"Unknown location";select.disabled=galleryState.uploading||item.done;select.onchange=()=>{item.autoPlace=select.value;galleryGpsRender();};
    row.append(name,select);list.append(row);
  }
}
function galleryQueueInfo(){
  const count=galleryState.queue.length;
  $("photoFileInfo").textContent=count?count+" selected photo"+(count===1?"":"s")+". You can add up to 20 total.":"Select pictures or take a new photo. Up to 20 photos.";
  $("photoClearQueue").hidden=!count;
}
async function galleryGpsScan(){
  const queue=galleryState.queue,run=++galleryState.gpsRun;galleryState.gpsScanning=true;galleryGpsRender();
  try{
    for(const item of queue){
      if(item.gpsChecked)continue;
      const gps=await photoGpsFile(item.file);if(run!==galleryState.gpsRun)return;
      galleryGpsAssign(item,gps,"photo GPS");
    }
  }finally{if(run===galleryState.gpsRun){galleryState.gpsScanning=false;galleryGpsRender()}}
}
function galleryQueueAdd(files,camera=false){
  if(galleryState.uploading)return;
  const incoming=Array.from(files||[]),left=20-galleryState.queue.length;
  if(!incoming.length)return;
  galleryState.queue.push(...incoming.slice(0,Math.max(0,left)).map(file=>({file,id:uuid(),camera,done:false,jpeg:null,gpsChecked:false,autoPlace:"Unknown location",gpsChoices:[]})));
  galleryQueueInfo();$("photoUploadError").textContent=incoming.length>left?"Only 20 photos can be selected at once. Extra files were not added.":"";$("uploadPhotosBtn").textContent="Upload photos";$("photoProgressWrap").hidden=true;
  galleryGpsScan();
}
function galleryQueueReset(){
  galleryState.gpsRun++;galleryState.gpsScanning=false;galleryState.gpsLocating=false;galleryState.queue=[];$("photoFiles").value="";$("photoCameraInput").value="";galleryQueueInfo();galleryGpsRender();
}
function galleryUseCurrentLocation(){
  if(galleryState.gpsScanning||galleryState.gpsLocating||galleryState.uploading)return;
  if(typeof navigator==="undefined"||!navigator.geolocation){$("photoGpsStatus").textContent="Current location is not available in this browser. Choose a place manually.";return;}
  const queue=galleryState.queue;galleryState.gpsLocating=true;galleryGpsRender();
  navigator.geolocation.getCurrentPosition(position=>{
    if(galleryState.queue!==queue)return;
    galleryState.gpsLocating=false;
    for(const item of queue)if(item.camera&&!item.done&&(!item.gpsFound||item.autoPlace==="Unknown location"))galleryGpsAssign(item,{latitude:position.coords.latitude,longitude:position.coords.longitude},"current location");
    galleryGpsRender();
  },()=>{if(galleryState.queue!==queue)return;galleryState.gpsLocating=false;galleryGpsRender();$("photoGpsStatus").textContent="Location permission was denied or timed out. Choose a place manually.";},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
}
$("photoGpsUseBtn").onclick=()=>{$("photoPlaceSelect").value="__auto__";placePickerApply();};
$("photoGpsLocationBtn").onclick=galleryUseCurrentLocation;
$("photoCameraBtn").onclick=()=>$("photoCameraInput").click();
$("photoClearQueue").onclick=()=>{if(!galleryState.uploading){galleryQueueReset();$("photoUploadError").textContent="";$("photoProgressWrap").hidden=true;$("uploadPhotosBtn").textContent="Upload photos";}};

function galleryContext(){
  return room&&connected&&["owner","viewer"].includes(role)?{id:room.id,token:room.access,url:config.url,key:config.key,owner:role==="owner"}:null;
}
function galleryOwner(){return !!galleryContext()?.owner&&isOwner()}
function galleryMessage(message="",error=false){const e=$("galleryStatus");e.textContent=message;e.classList.toggle("error",error)}
async function galleryApi(action,payload={},context=galleryContext()){
  if(!context)throw Error("Connect to your trip first.");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),action==="upload"?45000:20000);
  try{
    const response=await fetch(context.url+"/functions/v1/island-gallery",{method:"POST",headers:{"Content-Type":"application/json","apikey":context.key,...(context.key.startsWith("ey")?{"Authorization":"Bearer "+context.key}:{})},body:JSON.stringify({action,roomId:context.id,token:context.token,...payload}),signal:controller.signal,cache:"no-store",referrerPolicy:"no-referrer"});
    let result;try{result=await response.json()}catch{throw Error("The photo service returned an unexpected response.")}
    if(!response.ok||result.error)throw Error(result.error||"Photo service request failed.");
    return result;
  }catch(e){if(e.name==="AbortError")throw Error("Photo request timed out. Try again when connected.");throw e}
  finally{clearTimeout(timeout)}
}
function galleryReset(key=""){
  galleryState.key=key;galleryState.photos=[];galleryState.openAlbums.clear();galleryState.viewerAlbum=null;galleryState.signed.clear();galleryState.loaded=false;galleryState.last=0;galleryState.selected=null;galleryState.viewRun++;galleryState.viewLoading=false;
  $("galleryPlaceFilter").value="";
  if($("photoViewDialog").open)$("photoViewDialog").close();
  if($("photoRemoveDialog").open)$("photoRemoveDialog").close();
}
function galleryControls(){
  const ctx=galleryContext();
  $("addPhotoBtn").hidden=!ctx;
  $("galleryConnectBtn").hidden=!!ctx||!!room;
  $("galleryRefreshBtn").hidden=!ctx;
  $("removePhotoBtn").hidden=!ctx?.owner;
  $("galleryEmptyText").textContent=ctx?(ctx.owner?"Add photos from your trip and organize them by place.":"Share your trip memories here. You can add photos; only the owner can remove them."):"Connect your trip to see and share the photo gallery.";
}
function galleryVerifiedURL(raw,ctx){
  try{const u=new URL(raw,ctx.url),base=new URL(ctx.url);return u.origin===base.origin&&u.protocol==="https:"&&["island-trip-photos","island-trip-originals"].some(bucket=>u.pathname.startsWith("/storage/v1/object/sign/"+bucket+"/"))&&u.searchParams.has("token")?u.href:""}catch{return ""}
}
function galleryURL(path){const item=galleryState.signed.get(path);return item&&item.expires>Date.now()?item.url:""}
function galleryShow(){
  galleryControls();
  const groups=galleryGroups(),selected=$("galleryPlaceFilter").value;
  $("galleryPlaceFilter").replaceChildren(new Option("All places",""),...groups.map(g=>new Option(g.name,g.key)));
  $("galleryPlaceFilter").value=groups.some(g=>g.key===selected)?selected:"";
  $("galleryPlaceFilter").disabled=groups.length===0;
  $("photoPlaces").replaceChildren(...groups.map(g=>{const o=node("option");o.value=g.name;return o}));
  if($("photoUploadDialog").open)placePickerRender();
  $("galleryCount").textContent=galleryState.photos.length+" photo"+(galleryState.photos.length===1?"":"s")+" · "+groups.length+" place"+(groups.length===1?"":"s");
  const list=$("galleryAlbums");list.replaceChildren();
  $("galleryEmpty").hidden=galleryState.photos.length>0||galleryState.loading&&!galleryState.loaded;
  const visible=groups.filter(g=>!$("galleryPlaceFilter").value||g.key===$("galleryPlaceFilter").value);
  const toggle=$("galleryToggleAll");
  toggle.hidden=!visible.length;toggle.textContent=visible.every(g=>galleryState.openAlbums.has(g.key))?"Collapse all":"Expand all";
  for(const g of visible){
    const opened=galleryState.openAlbums.has(g.key),section=node("section","gallery-folder"),grid=node("div","gallery-grid");
    const title=node("button","gallery-folder-header");title.type="button";title.setAttribute("aria-expanded",String(opened));title.setAttribute("aria-label",(opened?"Collapse ":"Open ")+g.name+" album, "+g.photos.length+" photos");
    const cover=node("span","gallery-folder-cover"),coverPhoto=g.photos.find(p=>p.hasPreview!==false&&galleryURL(p.path));
    if(coverPhoto){const img=node("img");img.src=galleryURL(coverPhoto.path);img.alt="";img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>cover.replaceChildren(node("span","folder-icon"));cover.append(img)}
    else cover.append(node("span","folder-icon"));
    const label=node("span","gallery-folder-label");label.append(node("strong","",g.name),node("span","gallery-folder-count",g.photos.length+" photo"+(g.photos.length===1?"":"s")));
    const arrow=node("span","gallery-folder-chevron",opened?"⌃":"⌄");arrow.setAttribute("aria-hidden","true");title.append(cover,label,arrow);
    title.onclick=()=>{if(galleryState.openAlbums.has(g.key))galleryState.openAlbums.delete(g.key);else galleryState.openAlbums.add(g.key);galleryShow();const replacement=[...$("galleryAlbums").children].find(e=>e.dataset?.albumKey===g.key);replacement?.firstElementChild?.focus?.({preventScroll:true})};
    section.dataset.albumKey=g.key;section.append(title);
    list.append(section);
    if(!opened)continue;
    section.append(grid);
    for(const p of g.photos){
      const button=node("button","gallery-photo");button.type="button";button.setAttribute("aria-label","Open photo from "+g.name);
      const src=p.hasPreview===false?"":galleryURL(p.path);
      if(src){
        const img=node("img");img.src=src;img.alt="Photo from "+g.name;img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
        img.onerror=()=>{button.replaceChildren(node("span","gallery-photo-fallback","Tap to reload photo"));galleryState.signed.delete(p.path)};
        button.append(img);
      }else button.append(node("span","gallery-photo-fallback",p.hasPreview===false?"Full-size photo · Tap to download":"Tap to load photo"));
      button.onclick=()=>galleryOpenPhoto(p.path);
      grid.append(button);
    }
  }
  if($("photoViewDialog").open)galleryViewerControls();
}
async function galleryRefresh(force=false){
  galleryControls();
  const ctx=galleryContext();
  if(!ctx){
    if(galleryState.key&&(!room||galleryState.key!==room.id+":"+room.access||roomBlocked)){galleryReset();galleryShow();}
    if(!galleryState.key)galleryShow();
    if(room&&!connected)galleryMessage("Gallery is waiting for the trip connection.");
    else if(!room)galleryMessage("");
    return;
  }
  const key=ctx.id+":"+ctx.token;
  if(galleryState.loading)return;
  const changedRoom=galleryState.key!==key;
  if(changedRoom){galleryReset(key);galleryShow();}
  if(!force&&Date.now()-galleryState.last<GALLERY_POLL)return;
  galleryState.loading=true;galleryState.last=Date.now();
  if(!galleryState.loaded){galleryMessage("Loading your photo gallery…");galleryShow();}
  try{
    const data=await galleryApi("list",{},ctx);
    if(galleryContext()?.id!==ctx.id||galleryContext()?.token!==ctx.token)return;
    if(!Array.isArray(data.photos))throw Error("Invalid gallery response.");
    const list=data.photos.filter(p=>typeof p.path==="string"&&p.path.startsWith(ctx.id+"/")&&galleryPlace(p.place));
    const fingerprint=xs=>JSON.stringify(xs.map(p=>[p.path,p.place,p.uploadedAt,p.hasPreview,p.original,p.originalBytes,p.originalMime]));
    let needsRender=!galleryState.loaded||fingerprint(list)!==fingerprint(galleryState.photos);
    for(const p of list){const old=galleryState.photos.find(x=>x.path===p.path);if(old&&old.hasPreview!==p.hasPreview)galleryState.signed.delete(p.path);}
    galleryState.photos=list;galleryState.loaded=true;
    const current=new Set(list.map(p=>p.path));for(const p of galleryState.signed.keys())if(!current.has(p))galleryState.signed.delete(p);
    const needed=list.filter(p=>p.hasPreview!==false&&!galleryURL(p.path)).map(p=>p.path);
    for(let i=0;i<needed.length;i+=100){
      const signed=await galleryApi("sign",{paths:needed.slice(i,i+100)},ctx);
      if(galleryContext()?.id!==ctx.id||galleryContext()?.token!==ctx.token)return;
      if(Array.isArray(signed.urls))for(const item of signed.urls){const u=galleryVerifiedURL(item.url,ctx);if(current.has(item.path)&&u){galleryState.signed.set(item.path,{url:u,expires:Date.now()+GALLERY_SIGN_TTL});needsRender=true;}}
    }
    if(needsRender)galleryShow();
    galleryMessage("");
    if(galleryState.selected&&!current.has(galleryState.selected)){galleryState.selected=null;if($("photoViewDialog").open)$("photoViewDialog").close();}
  }catch(e){galleryMessage(e.message||"Gallery unavailable. Tap Refresh to try again.",true);galleryShow();}
  finally{galleryState.loading=false;if(!galleryState.photos.length)galleryShow();}
}
function galleryViewerSequence(){
  const filter=galleryState.viewerAlbum||$("galleryPlaceFilter").value;
  return galleryGroups().filter(g=>!filter||g.key===filter).flatMap(g=>g.photos);
}
function galleryViewerControls(){
  const photos=galleryViewerSequence(),index=photos.findIndex(p=>p.path===galleryState.selected),busy=galleryState.viewLoading||$("photoRemoveDialog").open;
  $("photoViewCounter").textContent=index>=0?(index+1)+" / "+photos.length:"— / "+photos.length;
  $("photoPrevBtn").disabled=busy||index<=0;$("photoNextBtn").disabled=busy||index<0||index>=photos.length-1;
  $("removePhotoBtn").disabled=busy||index<0;
  $("downloadPhotoBtn").disabled=busy||index<0||galleryState.downloading;
  $("downloadPhotoBtn").textContent=galleryState.downloading?"Preparing download…":"Download photo";
  const photo=photos[index];
  $("photoQualityLabel").textContent=photo?(photo.original?"Full-resolution file"+(photo.originalBytes?" · "+(photo.originalBytes/1000000).toFixed(1)+" MB":""):"Stored preview · Original resolution unavailable"):"";
}
function galleryViewerStatus(message="",error=false){const e=$("photoViewStatus");e.textContent=message;e.classList.toggle("error",error)}
async function galleryOpenPhoto(path){
  const photo=galleryState.photos.find(x=>x.path===path);if(!photo)return;
  const ctx=galleryContext();if(!ctx){galleryMessage("Reconnect your trip to open this photo.",true);return;}
  const session=++galleryState.viewRun,dialog=$("photoViewDialog"),wasOpen=dialog.open;
  galleryState.viewLoading=true;galleryViewerControls();if(wasOpen)galleryViewerStatus("Loading photo…");
  try{
    let src=photo.hasPreview===false?"":galleryURL(path);
    if(!src&&photo.hasPreview!==false){const result=await galleryApi("sign",{paths:[path]},ctx),item=result.urls?.find(x=>x.path===path);src=galleryVerifiedURL(item?.url,ctx);if(!src)throw Error("This photo could not be opened. It may have been removed.");if(session!==galleryState.viewRun)return;galleryState.signed.set(path,{url:src,expires:Date.now()+GALLERY_SIGN_TTL});}
    if(session!==galleryState.viewRun||(wasOpen&&!dialog.open)||galleryContext()?.id!==ctx.id||galleryContext()?.token!==ctx.token||!galleryState.photos.some(x=>x.path===path))return;
    galleryState.selected=path;galleryState.viewerAlbum=galleryPlaceKey(photo.place);$("photoViewPlace").textContent=photo.place;
    const date=new Date(photo.uploadedAt);$("photoViewDate").textContent=Number.isNaN(date.getTime())?"":date.toLocaleString("en-US",{timeZone:"Pacific/Honolulu",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
    const img=$("photoViewImage");img.alt="Photo from "+photo.place;img.referrerPolicy="no-referrer";
    img.onerror=()=>{if(galleryState.selected===path){galleryState.signed.delete(path);galleryViewerStatus("Preview could not load. You can still download the photo.",true);}};
    img.hidden=!src;$("photoOriginalOnly").hidden=!!src;
    if(src)img.src=src;else img.removeAttribute("src");
    $("removePhotoBtn").hidden=!galleryOwner();galleryViewerStatus(src?"":"The full-resolution file is saved. Download it to view the image.");
    if(!dialog.open)dialog.showModal();
  }catch(e){if(session===galleryState.viewRun){if(dialog.open)galleryViewerStatus(e.message,true);else galleryMessage(e.message,true)}}
  finally{if(session===galleryState.viewRun){galleryState.viewLoading=false;galleryViewerControls()}}
}
function galleryViewerMove(delta){
  if(!$("photoViewDialog").open||$("photoRemoveDialog").open||galleryState.viewLoading)return;
  const photos=galleryViewerSequence(),index=photos.findIndex(p=>p.path===galleryState.selected),next=index+delta;
  if(index<0||next<0||next>=photos.length)return;
  return galleryOpenPhoto(photos[next].path);
}
function gallerySwipeDirection(dx,dy){return Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.25?(dx<0?1:-1):0}
let galleryTouch=null;
$("photoViewSurface").addEventListener("touchstart",event=>{galleryTouch=event.touches.length===1?{x:event.touches[0].clientX,y:event.touches[0].clientY,id:event.touches[0].identifier}:null},{passive:true});
$("photoViewSurface").addEventListener("touchmove",event=>{if(event.touches.length!==1)galleryTouch=null},{passive:true});
$("photoViewSurface").addEventListener("touchcancel",()=>{galleryTouch=null},{passive:true});
$("photoViewSurface").addEventListener("touchend",event=>{
  const start=galleryTouch;galleryTouch=null;if(!start)return;
  const end=Array.from(event.changedTouches).find(t=>t.identifier===start.id);if(!end)return;
  const direction=gallerySwipeDirection(end.clientX-start.x,end.clientY-start.y);if(direction)galleryViewerMove(direction);
},{passive:true});
$("photoPrevBtn").onclick=()=>galleryViewerMove(-1);$("photoNextBtn").onclick=()=>galleryViewerMove(1);
$("photoViewDialog").addEventListener("keydown",event=>{if(!event.defaultPrevented&&!$("photoRemoveDialog").open&&["ArrowLeft","ArrowRight"].includes(event.key)){event.preventDefault();galleryViewerMove(event.key==="ArrowRight"?1:-1)}});
$("photoViewDialog").addEventListener("close",()=>{if($("photoViewDialog").open)return;galleryState.viewRun++;galleryState.viewLoading=false;galleryState.selected=null;galleryState.viewerAlbum=null;galleryTouch=null;galleryViewerStatus("");galleryViewerControls()});
$("photoRemoveDialog").addEventListener("close",galleryViewerControls);
const GALLERY_IMAGE_TYPES={"jpg":"image/jpeg","jpeg":"image/jpeg","png":"image/png","heic":"image/heic","heif":"image/heif","webp":"image/webp","avif":"image/avif","gif":"image/gif","tif":"image/tiff","tiff":"image/tiff","bmp":"image/bmp"};
function galleryOriginalMime(file){
  const mime=String(file.type||"").toLowerCase();
  return Object.values(GALLERY_IMAGE_TYPES).includes(mime)?mime:GALLERY_IMAGE_TYPES[String(file.name||"").split(".").pop().toLowerCase()]||"";
}
async function galleryFullResolution(file,quality){
  if(!file.size||file.size>50000000)throw Error("Choose an image up to 50 MB.");
  if(quality==="original"){
    const mime=galleryOriginalMime(file);
    if(!mime)throw Error("Unsupported file type. Select a JPEG, PNG, HEIC or other supported image.");
    return file.type===mime?file:new Blob([file],{type:mime});
  }
  // Decode at full pixel dimensions, respecting browser EXIF orientation. Re-encode without embedded EXIF.
  const url=URL.createObjectURL(file);let canvas;
  try{
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error("This file cannot be decoded here. Choose Original file to preserve it."));image.src=url});
    if(!image.naturalWidth||!image.naturalHeight)throw Error("Invalid image.");
    canvas=document.createElement("canvas");canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Full-resolution processing unavailable. Choose Original file instead.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.96));
    if(!blob||!blob.size||blob.size>50000000)throw Error("Could not save this image at full resolution within 50 MB. Try Original file.");
    return blob;
  }finally{if(canvas)canvas.width=canvas.height=1;URL.revokeObjectURL(url)}
}
async function gallerySendOriginal(item,blob,place,ctx){
  const prepared=await galleryApi("prepare_original",{photoId:item.id,place,mime:blob.type,size:blob.size},ctx);
  const path=prepared.path;
  if(typeof path!=="string"||!path.startsWith(ctx.id+"/")||!path.endsWith("/"+item.id+".jpg"))throw Error("Invalid upload destination.");
  if(prepared.alreadyUploaded)return;
  let u;try{u=new URL(prepared.url,ctx.url)}catch{throw Error("Invalid upload URL.")}
  if(u.origin!==new URL(ctx.url).origin||u.protocol!=="https:"||u.pathname!=="/storage/v1/object/upload/sign/island-trip-originals/"+path||!u.searchParams.get("token"))throw Error("Invalid upload URL.");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),180000);
  try{
    const response=await fetch(u.href,{method:"PUT",headers:{"Content-Type":blob.type},body:blob,signal:controller.signal,cache:"no-store",referrerPolicy:"no-referrer"});
    if(!response.ok)throw Error("Full-resolution upload failed. Check your connection and retry.");
  }catch(e){if(e.name==="AbortError")throw Error("Full-resolution upload timed out. Retry on a stronger connection.");throw e}
  finally{clearTimeout(timeout)}
}
async function galleryDownloadPhoto(){
  const ctx=galleryContext(),path=galleryState.selected,session=galleryState.viewRun;
  if(!ctx||!path||galleryState.downloading)return;
  galleryState.downloading=true;galleryViewerControls();galleryViewerStatus("Preparing secure download…");
  try{
    const result=await galleryApi("download",{path},ctx),url=galleryVerifiedURL(result.url,ctx);
    if(!url||typeof result.filename!=="string"||!result.filename||/[\/\\]/.test(result.filename))throw Error("Invalid download link.");
    if(galleryContext()?.id!==ctx.id||galleryContext()?.token!==ctx.token)return;
    const link=document.createElement("a");link.href=url;link.download=result.filename;link.referrerPolicy="no-referrer";link.rel="noopener noreferrer";
    document.body.append(link);link.click();link.remove();
    if(session===galleryState.viewRun)galleryViewerStatus("Download requested. On iPhone, check Downloads in Files if prompted.");
  }catch(e){if(session===galleryState.viewRun)galleryViewerStatus(e.message||"Download failed.",true)}
  finally{galleryState.downloading=false;galleryViewerControls()}
}
$("downloadPhotoBtn").onclick=galleryDownloadPhoto;
function galleryQualityHint(){
  $("photoQualityHint").textContent=$("photoQuality").value==="original"?"Keeps the selected file exactly as received, including any embedded GPS or camera information. Anyone with the trip link can download it.":"Keeps full pixel resolution as a high-quality JPEG, without embedded GPS/camera metadata. Other image formats are converted to JPEG.";
}
$("photoQuality").addEventListener("change",galleryQualityHint);
async function galleryMakeJPEG(file){
  if(file.size>50000000)throw Error("Photo exceeds 50 MB. Choose a smaller file.");
  const objectURL=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("This image format could not be opened. Try a JPG or PNG."));img.src=objectURL});
    if(!img.naturalWidth||!img.naturalHeight)throw Error("Invalid image.");
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    if(!ctx)throw Error("Image processing unavailable on this device.");
    let scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),quality=.84,blob;
    for(let i=0;i<9;i++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
      if(blob&&blob.size<=650000)break;
      if(quality>.58)quality-=.09;else scale*=.82;
    }
    if(!blob||blob.size>650000)throw Error("Couldn't resize photo. Try a smaller image.");
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary="";
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    canvas.width=canvas.height=1;return btoa(binary);
  }finally{URL.revokeObjectURL(objectURL)}
}
function galleryUploadProgress(done,total,label){
  $("photoProgressWrap").hidden=false;$("photoProgressFill").style.width=(total?done/total*100:0)+"%";$("photoProgressText").textContent=label;
}
function galleryCloseUpload(){if(!galleryState.uploading)$("photoUploadDialog").close()}
$("goGallery").onclick=()=>{if($("gallerySection").scrollIntoView)$("gallerySection").scrollIntoView({behavior:"smooth",block:"start"});galleryRefresh(true)};
$("galleryConnectBtn").onclick=()=>$("shareBtn").click();
$("galleryRefreshBtn").onclick=()=>galleryRefresh(true);
$("galleryPlaceFilter").addEventListener("change",()=>{const key=$("galleryPlaceFilter").value;if(key)galleryState.openAlbums.add(key);galleryShow()});
$("galleryToggleAll").onclick=()=>{const key=$("galleryPlaceFilter").value,visible=galleryGroups().filter(g=>!key||g.key===key),collapse=visible.every(g=>galleryState.openAlbums.has(g.key));for(const g of visible){if(collapse)galleryState.openAlbums.delete(g.key);else galleryState.openAlbums.add(g.key)}galleryShow()};
$("addPhotoBtn").onclick=()=>{
  if(!galleryContext())return;
  galleryQueueReset();placePickerReset();galleryQualityHint();$("photoUploadError").textContent="";$("photoProgressWrap").hidden=true;$("photoFileInfo").textContent="Select pictures or take a new photo. Up to 20 photos.";$("uploadPhotosBtn").textContent="Upload photos";$("photoUploadDialog").showModal();
};
$("closePhotoUpload").onclick=$("cancelPhotoUpload").onclick=galleryCloseUpload;
$("photoUploadDialog").addEventListener("cancel",e=>{if(galleryState.uploading)e.preventDefault()});
$("photoFiles").addEventListener("change",()=>{galleryQueueAdd($("photoFiles").files);$("photoFiles").value="";});
$("photoCameraInput").addEventListener("change",()=>{galleryQueueAdd($("photoCameraInput").files,true);$("photoCameraInput").value="";});
$("photoUploadForm").onsubmit=async event=>{
  event.preventDefault();const ctx=galleryContext(),auto=$("photoPlaceSelect").value==="__auto__",place=galleryPlace($("photoPlaceInput").value),queue=galleryState.queue;
  if(!ctx||galleryState.uploading)return;
  if(auto&&(galleryState.gpsScanning||galleryState.gpsLocating)){$("photoUploadError").textContent="Wait for location detection to finish.";return;}
  if((!auto&&(!place||place.length>100))||!queue.length||queue.length>20){$("photoUploadError").textContent="Choose a place or automatic detection and select 1–20 photos.";return;}
  galleryState.uploading=true;$("uploadPhotosBtn").disabled=true;$("closePhotoUpload").disabled=true;$("cancelPhotoUpload").disabled=true;$("photoFiles").disabled=true;$("photoPlaceInput").disabled=true;for(const id of ["photoIsland","photoCategory","photoPlaceSearch","photoPlaceSelect","photoCameraBtn","photoCameraInput","photoClearQueue","photoGpsUseBtn","photoGpsLocationBtn","photoQuality"])$(id).disabled=true;galleryGpsRender();$("photoUploadError").textContent="";
  let done=queue.filter(x=>x.done).length,failures=[],missingPreviews=0;
  try{
    for(const item of queue){
      if(item.done)continue;
      galleryUploadProgress(done,queue.length,"Preparing "+(done+1)+" of "+queue.length+"…");
      try{
        const itemPlace=item.attemptPlace||(auto?galleryPlace(item.autoPlace)||"Unknown location":place);item.attemptPlace=itemPlace;
        const quality=item.attemptQuality||($("photoQuality").value==="original"?"original":"full");
        const blob=item.originalStored?null:await galleryFullResolution(item.file,quality);
        if(!item.jpeg&&!item.previewUnavailable){
          try{item.jpeg=await galleryMakeJPEG(blob||item.file)}catch(e){if(quality==="original")item.previewUnavailable=true;else throw e}
        }
        if(!item.originalStored){
          galleryUploadProgress(done,queue.length,"Uploading full-resolution photo "+(done+1)+" of "+queue.length+"…");
          item.attemptQuality=quality;await gallerySendOriginal(item,blob,itemPlace,ctx);item.originalStored=true;
        }
        if(item.jpeg){
          galleryUploadProgress(done,queue.length,"Saving gallery preview "+(done+1)+" of "+queue.length+"…");
          await galleryApi("upload",{photoId:item.id,place:itemPlace,jpeg:item.jpeg,requireOriginal:true},ctx);
        }else missingPreviews++;
        item.done=true;item.jpeg=null;done++;galleryUploadProgress(done,queue.length,done+" of "+queue.length+" uploaded");
      }catch(e){failures.push(item.file.name+": "+e.message)}
    }
    if(done===queue.length){$("photoUploadDialog").close();toast(done+" full-resolution photo"+(done===1?"":"s")+" added"+(missingPreviews?"; some files are download-only":""));}
    else{$("photoUploadError").textContent=done+" uploaded; "+failures.length+" failed. "+failures.slice(0,2).join(" ");$("uploadPhotosBtn").textContent="Retry remaining";galleryUploadProgress(done,queue.length,done+" of "+queue.length+" uploaded");}
  }finally{
    galleryState.uploading=false;$("uploadPhotosBtn").disabled=false;$("closePhotoUpload").disabled=false;$("cancelPhotoUpload").disabled=false;$("photoFiles").disabled=false;$("photoPlaceInput").disabled=false;for(const id of ["photoIsland","photoCategory","photoPlaceSearch","photoPlaceSelect","photoCameraBtn","photoCameraInput","photoClearQueue","photoGpsUseBtn","photoGpsLocationBtn","photoQuality"])$(id).disabled=false;galleryGpsRender();
    galleryState.last=0;galleryRefresh(true);
  }
};
$("removePhotoBtn").onclick=()=>{if(!galleryOwner()||!galleryState.selected)return;$("photoRemoveError").textContent="";$("photoRemoveDialog").showModal()};
$("confirmPhotoRemove").onclick=async()=>{
  const ctx=galleryContext(),path=galleryState.selected;if(!ctx?.owner||!path||galleryState.removing)return;
  galleryState.removing=true;const btn=$("confirmPhotoRemove");btn.disabled=true;$("photoRemoveError").textContent="";
  try{
    await galleryApi("remove",{path},ctx);
    galleryState.photos=galleryState.photos.filter(x=>x.path!==path);galleryState.signed.delete(path);galleryState.selected=null;
    $("photoRemoveDialog").close();$("photoViewDialog").close();galleryShow();toast("Photo removed");galleryState.last=0;galleryRefresh(true);
  }catch(e){$("photoRemoveError").textContent=e.message}
  finally{galleryState.removing=false;btn.disabled=false}
};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")galleryRefresh(true)});
window.addEventListener("online",()=>galleryRefresh(true));
setInterval(()=>{if(document.visibilityState==="visible")galleryRefresh()},3000);
galleryRefresh(true);

