// Server-side capability authorization; the service-role key never leaves Supabase.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const SITE = "https://davydoung.github.io";
const BUCKET = "island-trip-photos";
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
    if(!["list","sign","upload","remove"].includes(action))return reply({error:"Invalid action."},400);
    const projectUrl=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!projectUrl||!serviceKey)return reply({error:"Photo service not configured."},503);
    const client=createClient(projectUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const auth=await client.rpc("island_trip_read",{p_id:roomId,p_token:token});
    const role=auth.data?.role;
    if(auth.error||!["owner","viewer"].includes(role))return reply({error:"Trip unavailable or invalid access link."},403);
    if((action==="upload"||action==="remove")&&role!=="owner")return reply({error:"Only the trip owner can change photos."},403);
    const storage=client.storage.from(BUCKET);
    if(action==="list")return reply({photos:await listPhotos(client,roomId),limit:LIMIT});
    if(action==="sign"){
      if(!Array.isArray(body.paths)||body.paths.length>100||!body.paths.every(p=>validPath(p,roomId)))return reply({error:"Invalid photo selection."},400);
      const paths=[...new Set(body.paths)];
      if(!paths.length)return reply({urls:[],expiresIn:600});
      const result=await storage.createSignedUrls(paths,600);
      if(result.error)return reply({error:"Could not open photos."},502);
      return reply({urls:(result.data||[]).filter(x=>x.signedUrl&&!x.error&&paths.includes(x.path)).map(x=>({path:x.path,url:x.signedUrl})),expiresIn:600});
    }
    if(action==="upload"){
      const place=normalizePlace(body.place),photoId=body.photoId,encoded=body.jpeg;
      if(!place||place.length>100||typeof photoId!=="string"||!UUID.test(photoId)||typeof encoded!=="string"||encoded.length>Math.ceil(MAX_BYTES/3)*4)return reply({error:"Invalid photo or location."},400);
      let bytes;try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))}catch{return reply({error:"Invalid photo data."},400);}
      if(bytes.length<4||bytes.length>MAX_BYTES||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return reply({error:"Only resized JPEG photos are accepted."},400);
      const existing=await listPhotos(client,roomId),path=roomId+"/"+encodePlace(place)+"/"+photoId+".jpg";
      if(existing.some(p=>p.path===path))return reply({ok:true,path});
      if(existing.length>=LIMIT)return reply({error:"Gallery is full (1000 photos). Remove older photos first."},409);
      const result=await storage.upload(path,bytes,{contentType:"image/jpeg",cacheControl:"60",upsert:false});
      if(result.error)return reply({error:"Upload failed. Check your connection and storage quota."},502);
      return reply({ok:true,path});
    }
    if(action==="remove"){
      if(!validPath(body.path,roomId))return reply({error:"Invalid photo."},400);
      const result=await storage.remove([body.path]);
      if(result.error)return reply({error:"Could not remove the photo. Try again."},502);
      return reply({ok:true});
    }
  }catch{return reply({error:"Photo service temporarily unavailable. Please try again."},500);}
});