// Server-side capability authorization; the service-role key never leaves Supabase.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const SITE = "https://davydoung.github.io";
const BUCKET = "island-trip-photos";
const ORIGINALS = "island-trip-originals";
const MAX_ORIGINAL = 50000000;
const MAX_STORAGE = 850000000;
const ORIGINAL_MIME = {
  "image/jpeg":"jpg","image/png":"png","image/heic":"heic","image/heif":"heif",
  "image/webp":"webp","image/avif":"avif","image/gif":"gif","image/tiff":"tiff","image/bmp":"bmp",
};
const LIMIT = 1000;
const MAX_BYTES = 650000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const cors = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "apikey, content-type, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
function normalizePlace(value) {
  return typeof value==="string" ? value.trim().replace(/\s+/g," ").normalize("NFC") : "";
}
function encodePlace(place) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(place))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function decodePlace(encoded) {
  let s=encoded.replace(/-/g,"+").replace(/_/g,"/");
  while(s.length%4)s+="=";
  return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
}
function validPath(path,room) {
  if(typeof path!=="string"||path.length>850)return false;
  const p=path.split("/");
  return p.length===3&&p[0]===room&&/^[A-Za-z0-9_-]{1,600}$/.test(p[1])&&p[2].endsWith(".jpg")&&UUID.test(p[2].slice(0,-4));
}
function safePhoto(row,room) {
  if(!validPath(row.path,room))return null;
  try{const place=decodePlace(row.path.split("/")[1]);if(!place||place.length>100)return null;return {path:row.path,place,uploadedAt:row.uploaded_at};}catch{return null;}
}
async function listPhotos(client,room) {
  const result=await client.rpc("island_gallery_list",{p_id:room});
  if(result.error)throw Error("Could not load gallery.");
  return (result.data||[]).map(r=>safePhoto(r,room)).filter(Boolean);
}
async function galleryRecords(client,room) {
  const [previews,originals]=await Promise.all([listPhotos(client,room),client.rpc("island_gallery_originals",{p_id:room})]);
  if(originals.error)throw Error("Could not load original photos.");
  const records=new Map(previews.map(p=>[p.path,{...p,hasPreview:true,original:false,originalBytes:0,originalMime:""}]));
  for(const row of originals.data||[]){
    const photo=safePhoto(row,room);if(!photo)continue;
    const old=records.get(photo.path);
    records.set(photo.path,{...photo,...old,hasPreview:!!old,original:true,originalBytes:Number(row.bytes)||0,originalMime:Object.hasOwn(ORIGINAL_MIME,row.mime)?row.mime:"application/octet-stream"});
  }
  return [...records.values()].sort((a,b)=>String(b.uploadedAt).localeCompare(String(a.uploadedAt))||a.path.localeCompare(b.path));
}
function downloadName(photo){
  const place=photo.place.replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"-").slice(0,60)||"Trip";
  const ext=photo.original?(ORIGINAL_MIME[photo.originalMime]||"img"):"jpg";
  return "Hawaii-"+place+"-"+photo.path.split("/")[2].slice(0,8)+"."+ext;
}
Deno.serve(async req=>{
  const origin=req.headers.get("Origin");
  if(origin&&origin!==SITE)return reply({error:"Origin not permitted."},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return reply({error:"POST required."},405);
  try{
    const maxRequest=950000;
    if(Number(req.headers.get("content-length")||0)>maxRequest)return reply({error:"Photo is too large."},413);
    const raw=await req.text();
    if(raw.length>maxRequest)return reply({error:"Photo is too large."},413);
    let body;try{body=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400);}
    const {roomId,token,action}=body||{};
    if(typeof roomId!=="string"||!UUID.test(roomId)||typeof token!=="string"||!TOKEN.test(token))return reply({error:"Invalid trip link."},401);
    if(!["list","sign","upload","remove","prepare_original","download"].includes(action))return reply({error:"Invalid action."},400);
    const projectUrl=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!projectUrl||!serviceKey)return reply({error:"Photo service not configured."},503);
    const client=createClient(projectUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const auth=await client.rpc("island_trip_read",{p_id:roomId,p_token:token});
    const role=auth.data?.role;
    if(auth.error||!["owner","viewer"].includes(role))return reply({error:"Trip unavailable or invalid access link."},403);
    if(action==="remove"&&role!=="owner")return reply({error:"Only the trip owner can remove photos."},403);
    const storage=client.storage.from(BUCKET),originalStorage=client.storage.from(ORIGINALS);
    if(action==="list")return reply({photos:await galleryRecords(client,roomId),limit:LIMIT});
    if(action==="prepare_original"){
      const place=normalizePlace(body.place),photoId=body.photoId,mime=body.mime,size=body.size;
      if(!place||place.length>100||typeof photoId!=="string"||!UUID.test(photoId)||typeof mime!=="string"||!Object.hasOwn(ORIGINAL_MIME,mime)||!Number.isSafeInteger(size)||size<1||size>MAX_ORIGINAL)
        return reply({error:"Choose a supported image no larger than 50 MB."},400);
      const path=roomId+"/"+encodePlace(place)+"/"+photoId+".jpg",records=await galleryRecords(client,roomId),existing=records.find(p=>p.path===path);
      if(existing?.original)return reply({alreadyUploaded:true,path});
      if(existing)return reply({error:"This photo already exists. Select it again as a new upload."},409);
      if(records.length>=LIMIT)return reply({error:"Gallery is full (1000 photos). Remove older photos first."},409);
      const usage=await client.rpc("island_gallery_storage_usage");
      if(usage.error)return reply({error:"Could not check gallery storage."},503);
      if(Number(usage.data)+size+750000>MAX_STORAGE)return reply({error:"Free gallery storage is nearly full. Ask the trip owner to remove unused photos."},409);
      const result=await originalStorage.createSignedUploadUrl(path,{upsert:false});
      if(result.error||!result.data?.signedUrl)return reply({error:"Could not prepare photo upload. Try again."},502);
      return reply({path,url:result.data.signedUrl,alreadyUploaded:false});
    }
    if(action==="sign"){
      if(!Array.isArray(body.paths)||body.paths.length>100||!body.paths.every(p=>validPath(p,roomId)))return reply({error:"Invalid photo selection."},400);
      const paths=[...new Set(body.paths)],records=await galleryRecords(client,roomId);
      const urls=[];
      for(const [bucket,selected] of [[storage,records.filter(p=>p.hasPreview)],[originalStorage,records.filter(p=>!p.hasPreview&&p.original)]]){
        const requested=selected.filter(p=>paths.includes(p.path)).map(p=>p.path);
        if(!requested.length)continue;
        const result=await bucket.createSignedUrls(requested,600);
        if(result.error)return reply({error:"Could not open photos."},502);
        urls.push(...(result.data||[]).filter(x=>x.signedUrl&&!x.error&&requested.includes(x.path)).map(x=>({path:x.path,url:x.signedUrl})));
      }
      return reply({urls,expiresIn:600});
    }
    if(action==="download"){
      if(!validPath(body.path,roomId))return reply({error:"Invalid photo."},400);
      const photo=(await galleryRecords(client,roomId)).find(p=>p.path===body.path);
      if(!photo)return reply({error:"Photo no longer available."},404);
      const filename=downloadName(photo),bucket=photo.original?originalStorage:storage;
      const result=await bucket.createSignedUrl(photo.path,600,{download:filename});
      if(result.error||!result.data?.signedUrl)return reply({error:"Could not download photo. Try again."},502);
      return reply({url:result.data.signedUrl,filename,original:photo.original,bytes:photo.originalBytes});
    }
    if(action==="upload"){
      const place=normalizePlace(body.place),photoId=body.photoId,encoded=body.jpeg;
      if(!place||place.length>100||typeof photoId!=="string"||!UUID.test(photoId)||typeof encoded!=="string"||encoded.length>Math.ceil(MAX_BYTES/3)*4)return reply({error:"Invalid photo or location."},400);
      let bytes;try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))}catch{return reply({error:"Invalid photo data."},400);}
      if(bytes.length<4||bytes.length>MAX_BYTES||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return reply({error:"Only resized JPEG photos are accepted."},400);
      const records=await galleryRecords(client,roomId),path=roomId+"/"+encodePlace(place)+"/"+photoId+".jpg",existing=records.find(p=>p.path===path);
      if(existing?.hasPreview)return reply({ok:true,path});
      if(body.requireOriginal&&!existing?.original)return reply({error:"Full-resolution file has not finished uploading. Retry the upload."},409);
      if(!existing&&records.length>=LIMIT)return reply({error:"Gallery is full (1000 photos). Remove older photos first."},409);
      const result=await storage.upload(path,bytes,{contentType:"image/jpeg",cacheControl:"60",upsert:false});
      if(result.error)return reply({error:"Upload failed. Check your connection and storage quota."},502);
      return reply({ok:true,path});
    }
    if(action==="remove"){
      if(!validPath(body.path,roomId))return reply({error:"Invalid photo."},400);
      const photo=(await galleryRecords(client,roomId)).find(p=>p.path===body.path);
      if(photo?.original){
        const original=await originalStorage.remove([body.path]);
        if(original.error)return reply({error:"Could not remove full-resolution photo. Try again."},502);
      }
      if(photo?.hasPreview){
        const result=await storage.remove([body.path]);
        if(result.error)return reply({error:"Could not remove the photo preview. Try again."},502);
      }
      return reply({ok:true});
    }
  }catch{return reply({error:"Photo service temporarily unavailable. Please try again."},500);}
});
