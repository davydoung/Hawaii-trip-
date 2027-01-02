const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const source=["places.js","photo-coordinates.js","photo-gps.js","gallery.js"].map(p=>fs.readFileSync(require("node:path").join(__dirname,"../"+p),"utf8")).join("\n"), nodes=new Map();
class Element{
  constructor(tag="",cls="",content=""){this.tag=tag;this.className=cls;this.textContent=content;this.children=[];this.dataset={};this.attributes={};this.value="";this.style={};this.hidden=false;this.open=false;this.classList={toggle(){}}}
  append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x} setAttribute(k,v){this.attributes[k]=v} addEventListener(type,fn){this["on"+type]=fn} click(){this.clicked=true} showModal(){this.open=true} close(){if(this.open){this.open=false;this.onclose?.()}}
}
const $=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
const id="00000000-0000-4000-8000-000000000001",token="a".repeat(64),origin="https://example.supabase.co",path=n=>id+"/cGxhY2U/00000000-0000-4000-8000-"+String(n).padStart(12,"0")+".jpg";
let photos=[{place:"Waikiki Beach",path:path(1),uploadedAt:"2026-12-31T03:00:00Z"},{place:" waikiki  beach ",path:path(2),uploadedAt:"2026-12-31T04:00:00Z"},{place:"Diamond Head",path:path(3),uploadedAt:"2026-12-31T05:00:00Z"}];
const calls=[],uploads=[],transfers=[],downloads=[];
const ctx={console,URL,AbortController,setTimeout,clearTimeout,setInterval(){},window:{addEventListener(){}},document:{addEventListener(){},visibilityState:"visible",body:{append(){}},createElement(){return {click(){downloads.push(this.href)},remove(){}}}},Option:class{constructor(text,value){this.text=text;this.value=value}},room:null,role:"owner",connected:false,roomBlocked:false,config:{url:origin,key:"publishable_key"},isOwner:()=>ctx.role==="owner",node:(...x)=>new Element(...x),$,uuid:()=>path(4).split("/").pop().slice(0,-4),toast(){},fetch:async(url,opt)=>{if(opt.method==="PUT"){transfers.push({url,body:opt.body});return{ok:true}}const b=JSON.parse(opt.body);calls.push(b.action);if(b.action==="upload")uploads.push(b);assert.equal(b.roomId,id);assert.equal(b.token,token);const payload=b.action==="list"?{photos}:b.action==="sign"?{urls:b.paths.map(path=>({path,url:origin+"/storage/v1/object/sign/island-trip-photos/"+path+"?token=temporary"}))}:b.action==="prepare_original"?{path:id+"/cGxhY2U/"+b.photoId+".jpg",url:origin+"/storage/v1/object/upload/sign/island-trip-originals/"+id+"/cGxhY2U/"+b.photoId+".jpg?token=temporary"}:b.action==="download"?{url:origin+"/storage/v1/object/sign/island-trip-photos/"+b.path+"?token=temporary&download=photo.jpg",filename:"photo.jpg",original:false}:b.action==="remove"?(ctx.role==="owner"?(photos=photos.filter(x=>x.path!==b.path),{ok:true}):{error:"Only the owner can remove photos"}):{};return{ok:!payload.error,json:async()=>payload};}};
vm.createContext(ctx);vm.runInContext(source,ctx);
const run=expr=>vm.runInContext(expr,ctx);
(async()=>{
  ctx.room={id,access:token};ctx.connected=true;
  await run("galleryRefresh(true)");
  assert.equal($("galleryCount").textContent,"3 photos · 2 places");
  assert.ok(run("placePickerChoices().length")>=850);
  assert.equal(run('placePickerChoices([],"Oahu","Beaches & bays","waikiki beach")[0].name'),"Waikiki Beach");
  assert.ok(run('placePickerChoices([],"Kauai","","napali").some(x=>x.name.includes("Coast"))'));
  assert.ok(run('placePickerChoices([],"Maui","Hotels & resorts","wailea").every(x=>x.island==="Maui"&&x.category==="Hotels & resorts")'));
  assert.equal(run('placePickerChoices(galleryGroups(),"","","waikiki beach").filter(x=>placePickerKey(x.name)==="waikiki beach").length'),1);
  $("addPhotoBtn").onclick();
  assert.ok($("photoPlaceSelect").children.some(o=>o.value==="Unknown location"));
  $("photoPlaceSelect").value="Waikiki Beach";run("placePickerApply()");assert.equal($("photoPlaceInput").value,"Waikiki Beach");assert.equal($("photoCustomPlace").hidden,true);
  $("photoPlaceSelect").value="__custom__";run("placePickerApply()");assert.equal($("photoCustomPlace").hidden,false);
  $("photoUploadDialog").close();
  assert.equal($("galleryAlbums").children.length,2);
  assert.equal($("addPhotoBtn").hidden,false);
  assert.equal(run("galleryGroups()[1].photos[0].path"),path(2));
  assert.equal(run('galleryPlaceKey("  Waikiki   BEACH ")'),"waikiki beach");
  assert.equal(run('galleryVerifiedURL("https://evil.example/image",galleryContext())'),"");
  // All pre-existing albums are collapsed by default, with correct grouping and counts.
  const albums=()=> $("galleryAlbums").children;
  const waikiki=()=>albums().find(a=>a.dataset.albumKey==="waikiki beach");
  assert.equal(albums().length,2);assert.ok(albums().every(a=>a.children.length===1));
  assert.equal(waikiki().children[0].children[1].children[1].textContent,"2 photos");
  assert.equal(run('galleryPlaceKey("Hawaiʻi")'),run('galleryPlaceKey("Hawaii")'));
  waikiki().children[0].onclick();assert.equal(waikiki().children.length,2);assert.equal(waikiki().children[1].children.length,2);
  await run("galleryRefresh(true)");assert.equal(waikiki().children.length,2);
  run("galleryShow()");assert.equal(waikiki().children.length,2);
  $("galleryToggleAll").onclick();assert.ok(albums().every(a=>a.children.length===2));
  $("galleryToggleAll").onclick();assert.ok(albums().every(a=>a.children.length===1));
  waikiki().children[0].onclick();
  // Opening a folder photo limits the swipe sequence to that album.
  await waikiki().children[1].children[0].onclick(); // onClick may not return the Promise
  while(run("galleryState.viewLoading"))await new Promise(r=>setTimeout(r,1));
  assert.equal($("photoViewDialog").open,true);assert.equal($("removePhotoBtn").hidden,false);
  assert.equal($("photoViewCounter").textContent,"1 / 2");assert.equal($("photoPrevBtn").disabled,true);assert.equal($("photoNextBtn").disabled,false);
  const surface=$("photoViewSurface"),swipe=(dx,dy)=>{surface.ontouchstart({touches:[{identifier:1,clientX:200,clientY:100}]});surface.ontouchend({changedTouches:[{identifier:1,clientX:200+dx,clientY:100+dy}]})};
  swipe(-100,5);assert.equal($("photoViewCounter").textContent,"2 / 2");
  swipe(-15,120);assert.equal($("photoViewCounter").textContent,"2 / 2");
  swipe(110,0);assert.equal($("photoViewCounter").textContent,"1 / 2");
  await $("photoNextBtn").onclick();assert.equal($("photoViewCounter").textContent,"2 / 2");
  $("photoViewDialog").onkeydown({key:"ArrowLeft",preventDefault(){}});assert.equal($("photoViewCounter").textContent,"1 / 2");
  $("photoViewDialog").onkeydown({key:"ArrowRight",preventDefault(){}});assert.equal($("photoViewCounter").textContent,"2 / 2");
  assert.equal($("photoNextBtn").disabled,true);
  swipe(-150,0);assert.equal($("photoViewCounter").textContent,"2 / 2");
  $("photoViewDialog").close();
  $("galleryPlaceFilter").value="waikiki beach";$("galleryPlaceFilter").onchange();
  assert.equal(albums().length,1);assert.equal(waikiki().children.length,2);
  await run("galleryOpenPhoto(galleryViewerSequence()[0].path)");assert.equal($("photoViewCounter").textContent,"1 / 2");
  swipe(-120,2);assert.equal($("photoViewCounter").textContent,"2 / 2");assert.equal(run("galleryState.selected"),path(1));assert.equal($("photoNextBtn").disabled,true);
  surface.ontouchstart({touches:[{identifier:1,clientX:200,clientY:100},{identifier:2,clientX:230,clientY:100}]});surface.ontouchend({changedTouches:[{identifier:1,clientX:310,clientY:100}]});assert.equal($("photoViewCounter").textContent,"2 / 2");
  $("photoViewDialog").close();$("galleryPlaceFilter").value="";run("galleryShow()");
  await run("galleryOpenPhoto(galleryState.photos[0].path)");
  $("removePhotoBtn").onclick();assert.equal($("photoRemoveDialog").open,true);
  await $("confirmPhotoRemove").onclick();
  assert.equal($("galleryCount").textContent,"2 photos · 2 places");
  assert.equal(photos.length,2);
  // Wait for the post-removal refresh before testing the viewer UI.
  while(run("galleryState.loading"))await new Promise(r=>setTimeout(r,1));
  ctx.role="viewer";await run("galleryRefresh(true)");assert.equal($("addPhotoBtn").hidden,false);
  await run("galleryOpenPhoto(galleryState.photos[0].path)");assert.equal($("removePhotoBtn").hidden,true);assert.equal($("downloadPhotoBtn").disabled,false);await $("downloadPhotoBtn").onclick();assert.equal(downloads.length,1);assert.ok(downloads[0].includes("download=photo.jpg"));
  await assert.rejects(run('galleryApi("remove",{path:galleryState.photos[0].path})'),/Only the owner/);
  $("addPhotoBtn").onclick();assert.equal($("photoUploadDialog").open,true);assert.equal($("photoPlaceSelect").value,"__auto__");
  $("photoCameraBtn").onclick();assert.equal($("photoCameraInput").clicked,true);
  ctx.fileA={name:"beach.jpeg",size:100,arrayBuffer:async()=>new ArrayBuffer(16)};
  ctx.fileB={name:"camera.jpeg",size:100,arrayBuffer:async()=>new ArrayBuffer(16)};
  $("photoFiles").files=[ctx.fileA];$("photoFiles").onchange();
  $("photoCameraInput").files=[ctx.fileB];$("photoCameraInput").onchange();
  while(run("galleryState.gpsScanning"))await new Promise(r=>setTimeout(r,1));
  assert.equal(run("galleryState.queue.length"),2);assert.equal(run("galleryState.queue[1].camera"),true);
  assert.equal(run("galleryState.queue[0].autoPlace"),"Unknown location");
  run('galleryGpsAssign(galleryState.queue[0],{latitude:21.2766,longitude:-157.827},"photo GPS");galleryGpsAssign(galleryState.queue[1],{latitude:21.2614,longitude:-157.8059},"photo GPS");galleryGpsRender()');
  assert.equal(run("galleryState.queue[0].autoPlace").toLowerCase(),"waikiki beach");assert.equal(run("galleryState.queue[1].autoPlace"),"Diamond Head");
  run('galleryMakeJPEG=async()=>"fake-resized-jpeg";galleryFullResolution=async()=>({type:"image/jpeg",size:100})');
  await $("photoUploadForm").onsubmit({preventDefault(){}});
  assert.equal(transfers.length,2);assert.ok(uploads.every(x=>x.requireOriginal===true));assert.deepEqual(uploads.map(x=>x.place.toLowerCase()),["waikiki beach","diamond head"]);
  assert.ok(uploads.every(x=>!Object.hasOwn(x,"latitude")&&!Object.hasOwn(x,"longitude")));
  while(run("galleryState.loading"))await new Promise(r=>setTimeout(r,1));
  ctx.room={id:"different-room",access:"other"};ctx.connected=false;await run("galleryRefresh(true)");assert.equal($("galleryAlbums").children.length,0);
  console.log("PASS: existing photo folders, default collapsed, expand/collapse all, refresh preserves open folders, swipe within album, keyboard and buttons, album filter, first/last boundaries, albums, case-insensitive locations, newest-first photos, signed URL validation, individual deletion, friend photo upload, camera queue, separate auto albums, room isolation.");
})().catch(e=>{console.error(e);process.exitCode=1});

