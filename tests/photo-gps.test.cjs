const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"../"+p),"utf8");
const ctx=vm.createContext({});vm.runInContext(read("photo-coordinates.js")+"\n"+read("photo-gps.js"),ctx);
function tiff(little=true,lat=[21,16,35],lon=[157,49,37]){
 const b=Buffer.alloc(128),u16=(p,n)=>little?b.writeUInt16LE(n,p):b.writeUInt16BE(n,p),u32=(p,n)=>little?b.writeUInt32LE(n,p):b.writeUInt32BE(n,p);
 b.write(little?"II":"MM",0);u16(2,42);u32(4,8);u16(8,1);u16(10,0x8825);u16(12,4);u32(14,1);u32(18,26);u32(22,0);u16(26,4);
 const tag=(p,tag,type,count,val)=>{u16(p,tag);u16(p+2,type);u32(p+4,count);if(typeof val==="string")b.write(val,p+8);else u32(p+8,val)};
 tag(28,1,2,2,"N");tag(40,2,5,3,80);tag(52,3,2,2,"W");tag(64,4,5,3,104);u32(76,0);
 for(let i=0;i<3;i++){u32(80+i*8,lat[i]);u32(84+i*8,1);u32(104+i*8,lon[i]);u32(108+i*8,1)}return b;
}
function jpeg(meta){const size=Buffer.alloc(2);size.writeUInt16BE(meta.length+8);return Buffer.concat([Buffer.from([255,216,255,225]),size,Buffer.from("Exif\0\0"),meta,Buffer.from([255,217])]);}
function png(meta){const size=Buffer.alloc(4);size.writeUInt32BE(meta.length);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),size,Buffer.from("eXIf"),meta,Buffer.alloc(4)]);}
const heic=meta=>Buffer.concat([Buffer.from([0,0,0,20]),Buffer.from("ftypheic"),Buffer.alloc(8),Buffer.from("mdat"),Buffer.alloc(22),meta]);
const asArrayBuffer=x=>x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength);
for(const raw of [jpeg(tiff()),jpeg(tiff(false)),png(tiff()),heic(tiff()),tiff()]){
 ctx.buffer=asArrayBuffer(raw);const p=vm.runInContext("photoGpsRead(buffer)",ctx);assert.ok(Math.abs(p.latitude-21.27639)<.001);assert.ok(Math.abs(p.longitude+157.82694)<.001);ctx.coords=p;assert.equal(vm.runInContext("photoGpsNearby(coords)[0].name",ctx),"Waikiki Beach");
}
for(const raw of [Buffer.alloc(16),Buffer.from([255,216,255,217]),jpeg(Buffer.alloc(20)),tiff(true,[999,0,0])]){ctx.buffer=asArrayBuffer(raw);assert.equal(vm.runInContext("photoGpsRead(buffer)",ctx),null);}
assert.equal(vm.runInContext("photoGpsNearby({latitude:0,longitude:0}).length",ctx),0);
assert.equal(vm.runInContext("photoGpsNearby({latitude:21.2614,longitude:-157.8059})[0].name",ctx),"Diamond Head");
console.log("PASS: GPS extraction from JPEG little/big endian, PNG eXIf, compatible HEIF/TIFF, invalid and missing EXIF; nearest Hawaii landmark match and distant fallback.");
