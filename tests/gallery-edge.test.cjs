const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const code=fs.readFileSync(require("node:path").join(__dirname,"../supabase/functions/island-gallery/index.ts"),"utf8").replace(/^import .*$/m,"");
const room="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",photoId="00000000-0000-4000-8000-000000000003",photoId2="00000000-0000-4000-8000-000000000004",owner="a".repeat(64),viewer="b".repeat(64),wrong="c".repeat(64),origin="https://davydoung.github.io";
const jpeg=Buffer.from([255,216,255,224,255,217]).toString("base64"),previews=new Map(),originals=new Map(),base="https://example.supabase.co/storage/v1/object/";
let handler,usage=0;
const rows=(objects,p)=>[...objects.entries()].filter(([path])=>path.startsWith(p.p_id+"/")).map(([path,v])=>({path,uploaded_at:"2026-12-31T00:00:00Z",bytes:v.size,mime:v.mime}));
const createClient=()=>({
 rpc:async(name,p)=>name==="island_trip_read"?{data:p.p_id===room&&[owner,viewer].includes(p.p_token)?{role:p.p_token===owner?"owner":"viewer"}:null}:name==="island_gallery_list"?{data:rows(previews,p)}:name==="island_gallery_originals"?{data:rows(originals,p)}:name==="island_gallery_storage_usage"?{data:usage}:{error:"unknown RPC"},
 storage:{from:bucket=>{
   const objects=bucket==="island-trip-originals"?originals:previews;
   return{
    upload:async(path,bytes,opt)=>{assert.equal(opt.contentType,"image/jpeg");assert.equal(opt.upsert,false);objects.set(path,{size:bytes.length,mime:"image/jpeg"});return{data:{path}}},
    createSignedUploadUrl:async(path,opt)=>{assert.equal(bucket,"island-trip-originals");assert.equal(opt.upsert,false);return{data:{signedUrl:base+"upload/sign/"+bucket+"/"+path+"?token=temporary"}}},
    createSignedUrls:async paths=>({data:paths.filter(p=>objects.has(p)).map(path=>({path,signedUrl:base+"sign/"+bucket+"/"+path+"?token=temporary"}))}),
    createSignedUrl:async(path,ttl,opt)=>{assert.ok(objects.has(path));assert.equal(ttl,600);return{data:{signedUrl:base+"sign/"+bucket+"/"+path+"?token=temporary&download="+encodeURIComponent(opt.download)}}},
    remove:async paths=>{paths.forEach(p=>objects.delete(p));return{data:[]}}
   }
 }}
});
vm.runInNewContext(code,{Deno:{serve(fn){handler=fn},env:{get:()=>"<mocked value>"}},createClient,Response,TextEncoder,TextDecoder,Uint8Array,btoa,atob,console});
async function call(action,token,extra={},roomId=room,site=origin){let r=await handler(new Request("https://example.supabase.co/functions/v1/island-gallery",{method:"POST",headers:{"Content-Type":"application/json",Origin:site},body:JSON.stringify({roomId,token,action,...extra})}));return{status:r.status,body:await r.json()};}
(async()=>{
 assert.equal((await call("list",wrong)).status,403);assert.equal((await call("list",owner,{},other)).status,403);assert.equal((await call("list",owner,{},room,"https://other.example")).status,403);
 const payload={photoId,place:"  Waikiki   Beach 🏝️ ",jpeg};
 assert.equal((await call("upload",wrong,payload)).status,403);assert.equal(previews.size,0);
 assert.equal((await call("upload",owner,{...payload,jpeg:"not a jpeg"})).status,400);
 const legacy=await call("upload",viewer,payload);assert.equal(legacy.status,200);const oldPath=legacy.body.path;
 assert.equal((await call("upload",owner,payload)).status,200);assert.equal(previews.size,1);
 let download=await call("download",viewer,{path:oldPath});assert.equal(download.status,200);assert.equal(download.body.original,false);assert.ok(download.body.url.includes("island-trip-photos/"));
 const originalPayload={photoId:photoId2,place:payload.place,mime:"image/heic",size:2500000};
 assert.equal((await call("prepare_original",wrong,originalPayload)).status,403);
 assert.equal((await call("prepare_original",viewer,{...originalPayload,photoId})).status,409);
 assert.equal((await call("prepare_original",viewer,{...originalPayload,mime:"text/html"})).status,400);
 assert.equal((await call("prepare_original",viewer,{...originalPayload,size:50000001})).status,400);
 usage=849000000;assert.equal((await call("prepare_original",viewer,originalPayload)).status,409);usage=0;
 const prepare=await call("prepare_original",viewer,originalPayload);assert.equal(prepare.status,200);const path=prepare.body.path;assert.ok(prepare.body.url.includes("upload/sign/island-trip-originals/"));
 assert.equal((await call("upload",viewer,{...payload,photoId:photoId2,requireOriginal:true})).status,409);
 originals.set(path,{size:2500000,mime:"image/heic"}); // Simulate successful direct signed upload.
 let list=await call("list",viewer);let photo=list.body.photos.find(p=>p.path===path);assert.equal(photo.place,"Waikiki Beach 🏝️");assert.equal(photo.original,true);assert.equal(photo.hasPreview,false);assert.equal(photo.originalBytes,2500000);
 assert.equal((await call("prepare_original",viewer,originalPayload)).body.alreadyUploaded,true);
 assert.equal((await call("upload",viewer,{...payload,photoId:photoId2,requireOriginal:true})).status,200);
 list=await call("list",viewer);assert.equal(list.body.photos.find(p=>p.path===path).hasPreview,true);assert.equal(list.body.photos.length,2);
 assert.ok((await call("sign",viewer,{paths:[path]})).body.urls[0].url.includes("island-trip-photos/"));
 download=await call("download",viewer,{path});assert.equal(download.status,200);assert.equal(download.body.original,true);assert.ok(download.body.filename.endsWith(".heic"));assert.ok(download.body.url.includes("island-trip-originals/"));
 assert.equal((await call("download",viewer,{path:path.replace(room,other)})).status,400);
 assert.equal((await call("sign",viewer,{paths:[path.replace(room,other)]})).status,400);
 assert.equal((await call("remove",viewer,{path})).status,403);assert.equal((await call("remove",owner,{path:path.replace(room,other)})).status,400);
 assert.equal((await call("remove",owner,{path})).status,200);assert.equal(originals.size,0);assert.equal(previews.size,1);
 assert.equal((await call("remove",owner,{path:oldPath})).status,200);assert.equal((await call("list",viewer)).body.photos.length,0);
 console.log("PASS: legacy downloads, signed original uploads, 50 MB and storage guards, full-size and preview pairing, no replacement, friend download access, owner-only deletion, cross-trip isolation.");
})().catch(e=>{console.error(e);process.exitCode=1});
