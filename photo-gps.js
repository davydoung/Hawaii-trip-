"use strict";
// Read GPS metadata locally. Never send the photo's coordinates to a geocoder.
function photoGpsTiff(view,start,end=view.byteLength){
  try{
    if(!Number.isInteger(start)||start<0||end>view.byteLength||start+8>end)return null;
    const marker=view.getUint16(start,false),little=marker===0x4949;
    if(!little&&marker!==0x4d4d)return null;
    const valid=(p,n)=>Number.isInteger(p)&&Number.isInteger(n)&&p>=start&&n>=0&&p+n<=end;
    const u16=p=>{if(!valid(p,2))throw Error("range");return view.getUint16(p,little)};
    const u32=p=>{if(!valid(p,4))throw Error("range");return view.getUint32(p,little)};
    if(u16(start+2)!==42)return null;
    const entries=offset=>{const p=start+offset;if(!valid(p,2))throw Error("range");const n=u16(p);if(n>512||!valid(p+2,n*12))throw Error("ifd");const map=new Map();for(let i=0;i<n;i++){const e=p+2+12*i;map.set(u16(e),{offset:e,type:u16(e+2),count:u32(e+4)})}return map};
    const root=entries(u32(start+4)),gps=root.get(0x8825);
    if(!gps||gps.type!==4||gps.count!==1)return null;
    const tags=entries(u32(gps.offset+8));
    const ref=tag=>{const e=tags.get(tag);if(!e||e.type!==2||e.count<1||e.count>4)return "";return String.fromCharCode(view.getUint8(e.offset+8))};
    const angle=tag=>{const e=tags.get(tag);if(!e||e.type!==5||e.count!==3)return null;const p=start+u32(e.offset+8);if(!valid(p,24))return null;const v=[];for(let i=0;i<3;i++){const denominator=u32(p+i*8+4);if(!denominator)return null;v.push(u32(p+i*8)/denominator)}if(v[1]>=60||v[2]>=60)return null;return v[0]+v[1]/60+v[2]/3600};
    let latitude=angle(2),longitude=angle(4);const ns=ref(1),ew=ref(3);
    if(latitude===null||longitude===null||!["N","S"].includes(ns)||!["E","W"].includes(ew)||latitude>90||longitude>180)return null;
    if(ns==="S")latitude=-latitude;if(ew==="W")longitude=-longitude;
    return {latitude,longitude};
  }catch{return null}
}
function photoGpsRead(buffer){
  const v=new DataView(buffer),n=v.byteLength;if(n<12)return null;
  if(v.getUint16(0,false)===0xffd8){
    let p=2;
    while(p+4<=n&&v.getUint8(p)===255){
      while(p<n&&v.getUint8(p)===255)p++;
      if(p>=n)break;const marker=v.getUint8(p++);if(marker===0xda||marker===0xd9)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(p+2>n)break;const size=v.getUint16(p,false);if(size<2||p+size>n)break;const s=p+2;
      if(marker===0xe1&&size>=8&&v.getUint32(s,false)===0x45786966&&v.getUint16(s+4,false)===0){const gps=photoGpsTiff(v,s+6,p+size);if(gps)return gps;}
      p+=size;
    }return null;
  }
  if(v.getUint32(0,false)===0x89504e47&&v.getUint32(4,false)===0x0d0a1a0a){
    let p=8;while(p+12<=n){const len=v.getUint32(p,false),type=v.getUint32(p+4,false);if(p+12+len>n)break;if(type===0x65584966){const gps=photoGpsTiff(v,p+8,p+8+len);if(gps)return gps;}p+=12+len;}return null;
  }
  const direct=photoGpsTiff(v,0);if(direct)return direct;
  // HEIF/HEIC typically stores an Exif TIFF item in the media box. Inspect
  // validated TIFF headers in the selected local file; malformed files are ignored.
  if(v.getUint32(4,false)===0x66747970){
    const bytes=new Uint8Array(buffer);let checked=0;
    for(let i=8;i+8<=n&&checked<64;i++){
      if((bytes[i]===0x49&&bytes[i+1]===0x49&&bytes[i+2]===42&&bytes[i+3]===0)||(bytes[i]===0x4d&&bytes[i+1]===0x4d&&bytes[i+2]===0&&bytes[i+3]===42)){checked++;const gps=photoGpsTiff(v,i);if(gps)return gps}
    }
  }return null;
}
async function photoGpsFile(file){if(!file||file.size>50000000)return null;try{return photoGpsRead(await file.arrayBuffer())}catch{return null}}
function photoGpsDistance(lat,lon,bLat,bLon){
  const rad=Math.PI/180,dLat=(bLat-lat)*rad,dLon=(bLon-lon)*rad,a=Math.sin(dLat/2)**2+Math.cos(lat*rad)*Math.cos(bLat*rad)*Math.sin(dLon/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
}
function photoGpsNearby(gps,records=HAWAII_PHOTO_COORDINATES){
  if(!gps||!Number.isFinite(gps.latitude)||!Number.isFinite(gps.longitude))return [];
  const seen=new Set();
  return records.map(([name,island,latitude,longitude])=>({name,island,meters:photoGpsDistance(gps.latitude,gps.longitude,latitude,longitude)})).filter(x=>x.meters<=2500).sort((a,b)=>a.meters-b.meters).filter(x=>{const key=x.name.toLowerCase();if(seen.has(key))return false;seen.add(key);return true}).slice(0,4);
}
