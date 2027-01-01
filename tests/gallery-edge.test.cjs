const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const code=fs.readFileSync(require("node:path").join(__dirname,"../supabase/functions/island-gallery/index.ts"),"utf8").replace(/^import .*$/m,"");
const room="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",photoId="00000000-0000-4000-8000-000000000003",owner="a".repeat(64),viewer="b".repeat(64),wrong="c".repeat(64),origin="https://davydoung.github.io";
const jpeg=Buffer.from([255,216,255,224,255,217]).toString("base64"),objects=new Map();
let handler;const createClient=()=>({rpc:async(name,p)=>name==="island_trip_read"?{data:p.p_id===room&&[owner,viewer].includes(p.p_token)?{role:p.p_token===owner?"owner":"viewer"}:null}:name==="island_gallery_list"?{data:[...objects.keys()].filter(path=>path.startsWith(p.p_id+"/")).map(path=>({path,uploaded_at:"2026-12-31T00:00:00Z"}))}:{error:"unknown RPC"},storage:{from:()=>({upload:async(path,bytes,opt)=>{assert.equal(opt.contentType,"image/jpeg");objects.set(path,bytes);return{data:{path}}},createSignedUrls:async paths=>({data:paths.filter(p=>objects.has(p)).map(path=>({path,signedUrl:"https://example.supabase.co/storage/v1/object/sign/island-trip-photos/"+path+"?token=temp"}))}),remove:async paths=>{paths.forEach(p=>objects.delete(p));return{data:[]}}})}});
vm.runInNewContext(code,{Deno:{serve(fn){handler=fn},env:{get:()=>"<mocked value>"}},createClient,Response,TextEncoder,TextDecoder,Uint8Array,btoa,atob,console});
async function call(action,token,extra={},roomId=room,site=origin){let r=await handler(new Request("https://example.supabase.co/functions/v1/island-gallery",{method:"POST",headers:{"Content-Type":"application/json",Origin:site},body:JSON.stringify({roomId,token,action,...extra})}));return{status:r.status,body:await r.json()};}
(async()=>{
 assert.equal((await call("list",wrong)).status,403);assert.equal((await call("list",owner,{},other)).status,403);assert.equal((await call("list",owner,{},room,"https://other.example")).status,403);
 const payload={photoId,place:"  Waikiki   Beach 🏝️ ",jpeg};
 assert.equal((await call("upload",viewer,payload)).status,403);assert.equal(objects.size,0);
 assert.equal((await call("upload",owner,{...payload,jpeg:"not a jpeg"})).status,400);
 const upload=await call("upload",owner,payload);assert.equal(upload.status,200);const path=upload.body.path;assert.equal(objects.size,1);
 assert.equal((await call("upload",owner,payload)).status,200);assert.equal(objects.size,1);
 const list=await call("list",viewer);assert.equal(list.status,200);assert.equal(list.body.photos[0].place,"Waikiki Beach 🏝️");assert.equal(list.body.photos[0].path,path);
 assert.equal((await call("sign",viewer,{paths:[path]})).body.urls.length,1);
 assert.equal((await call("sign",viewer,{paths:[path.replace(room,other)]})).status,400);
 assert.equal((await call("remove",viewer,{path})).status,403);assert.equal((await call("remove",owner,{path:path.replace(room,other)})).status,400);assert.equal(objects.size,1);
 assert.equal((await call("remove",owner,{path})).status,200);assert.equal((await call("list",viewer)).body.photos.length,0);
 console.log("PASS: upload validation, duplicate retry, unicode locations, read-only friend access, owner-only deletion, cross-trip isolation, signed URLs.");
})().catch(e=>{console.error(e);process.exitCode=1});
