"use strict";
// All distance filtering happens locally. No location is written to storage, shared, or sent to an API.
const NEARBY_RADIUS_MILES=30,NEARBY_BATCH=12;
const NEARBY_KINDS={
 B:{name:"Beaches & ocean",icon:"🌊"}, H:{name:"Walks & hikes",icon:"🥾"}, S:{name:"Scenic views",icon:"⛰️"},
 C:{name:"History & culture",icon:"🏛️"}, F:{name:"Gardens & family",icon:"🌺"}, T:{name:"Food & towns",icon:"🍍"}
};
const NEARBY_ISLANDS=["Oahu","Maui","Big Island (Hawaii)","Kauai","Molokai","Lanai"];
const nearbyState={origin:null,request:0,locating:false,shown:NEARBY_BATCH,error:""};
function nearbyValidCoords(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180}
function nearbyDistanceMiles(lat1,lng1,lat2,lng2){
  if(!nearbyValidCoords(lat1,lng1)||!nearbyValidCoords(lat2,lng2))return Infinity;
  const rad=Math.PI/180,dLat=(lat2-lat1)*rad,dLng=(lng2-lng1)*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin(dLng/2)**2;
  return 3958.7613*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
function nearbyKey(name,island){return island+"\u001f"+name}
const NEARBY_PLACES=(()=>{
  const details=new Map(HAWAII_NEARBY_GUIDE.map(row=>[row[0],row.slice(1)])),seen=new Set(),result=[];
  for(const [name,island,lat,lng] of HAWAII_PHOTO_COORDINATES){
    const key=nearbyKey(name,island),detail=details.get(name);
    if(seen.has(key)||!detail||!NEARBY_KINDS[detail[0]]||!nearbyValidCoords(lat,lng))continue;
    seen.add(key);result.push({key,name,island,lat,lng,kind:detail[0],activity:detail[1]});
  }return result;
})();
function nearbyClosest(lat,lng,places=NEARBY_PLACES){
  let best=null,distance=Infinity;
  for(const p of places){const miles=nearbyDistanceMiles(lat,lng,p.lat,p.lng);if(miles<distance){distance=miles;best=p}}
  return best?{...best,distance}:null;
}
function nearbyMatches(origin,category="",island="auto",places=NEARBY_PLACES){
  if(!origin||!nearbyValidCoords(origin.lat,origin.lng))return [];
  const islandFilter=island==="auto"?origin.island:island==="all"?"":island;
  return places.filter(p=>(!category||p.kind===category)&&(!islandFilter||p.island===islandFilter))
    .map(p=>({...p,distance:nearbyDistanceMiles(origin.lat,origin.lng,p.lat,p.lng)}))
    .filter(p=>p.distance<=NEARBY_RADIUS_MILES)
    .sort((a,b)=>a.distance-b.distance||a.name.localeCompare(b.name));
}
function nearbyDirections(place){
  // The destination is sent to Maps only when a person taps the link. No origin coordinates or trip token.
  return "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(place.lat+","+place.lng);
}
function nearbyDistanceText(distance){return distance<.1?"< 0.1 mi":distance.toFixed(1)+" mi"}
function nearbyRender(){
  const origin=nearbyState.origin,status=$("nearbyStatus"),results=$("nearbyResults"),more=$("nearbyMore");
  $("nearbyLocationRow").hidden=!origin;$("nearbyLocate").disabled=nearbyState.locating;
  $("nearbyLocate").textContent=nearbyState.locating?"Finding location…":origin?.source==="gps"?"Refresh location":"Use my location";
  $("nearbyCategory").disabled=!origin;$("nearbyIsland").disabled=!origin;
  results.replaceChildren();more.hidden=true;
  if(!origin){status.textContent=nearbyState.error||"Use your GPS or pick a starting place to find nearby recommendations. GPS stays on this device.";return}
  $("nearbyLocationLabel").textContent=origin.source==="gps"?"Current location"+(origin.island?" · "+origin.island:""):origin.label+" · "+origin.island;
  const list=nearbyMatches(origin,$("nearbyCategory").value,$("nearbyIsland").value||"auto");
  const accuracy=origin.accuracy>1609?" Your GPS is approximate; distances may be less accurate.":"";
  if(!list.length){
    status.textContent=(nearbyState.error?nearbyState.error+" ":"")+(origin.source==="gps"&&!origin.island?"This guide covers Hawaii. No curated places were found near your GPS location. Choose a Hawaii starting place to explore.":"No matching places within 30 miles. Try all activities or a different starting place.")+accuracy;
    return;
  }
  const visible=list.slice(0,nearbyState.shown);
  status.textContent=(nearbyState.error?nearbyState.error+" ":"")+"Showing "+visible.length+" of "+list.length+" places within 30 miles · nearest first."+accuracy+($("nearbyIsland").value==="all"?" Other islands may require a flight or ferry.":"");
  for(const p of visible){
    const card=node("article","nearby-result"),top=node("div","nearby-result-top"),kind=NEARBY_KINDS[p.kind];
    top.append(node("span","nearby-kind",kind.icon+" "+kind.name),node("span","nearby-distance",nearbyDistanceText(p.distance)));
    const title=node("h3","",p.name),island=node("p","nearby-island-name",p.island),activity=node("p","nearby-activity",p.activity);
    const link=node("a","nearby-map-link","Directions ↗");link.href=nearbyDirections(p);link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";link.setAttribute("aria-label","Directions to "+p.name);
    card.append(top,title,island,activity,link);results.append(card);
  }
  more.hidden=visible.length===list.length;more.textContent="Show more places ("+(list.length-visible.length)+" remaining)";
}
function nearbySetOrigin(origin){
  nearbyState.origin=origin;nearbyState.shown=NEARBY_BATCH;nearbyState.error="";
  $("nearbyIsland").value="auto";nearbyRender();
}
function nearbyCancelRequest(){nearbyState.request++;nearbyState.locating=false}
function nearbyLocate(){
  const request=++nearbyState.request;nearbyState.locating=true;nearbyState.error="";nearbyRender();
  if(!navigator.geolocation){nearbyState.locating=false;nearbyState.error="Location is unavailable in this browser. Choose a starting place instead.";nearbyRender();return}
  const success=position=>{
    if(request!==nearbyState.request)return;
    nearbyState.locating=false;
    const {latitude:lat,longitude:lng,accuracy}=position.coords||{};
    if(!nearbyValidCoords(lat,lng)){nearbyState.error="Could not read your GPS location. Choose a starting place.";nearbyRender();return}
    const closest=nearbyClosest(lat,lng);
    $("nearbyStart").value="";
    nearbySetOrigin({lat,lng,accuracy,source:"gps",island:closest&&closest.distance<=NEARBY_RADIUS_MILES?closest.island:""});
  };
  const failure=error=>{
    if(request!==nearbyState.request)return;
    nearbyState.locating=false;
    nearbyState.error=error?.code===1?"Location permission was denied. Allow location in your phone settings or choose a starting place.":"Could not get your current location. Try again or choose a starting place.";
    if(nearbyState.origin)nearbyState.error+=" The previous location is still being used.";
    nearbyRender();
  };
  try{navigator.geolocation.getCurrentPosition(success,failure,{enableHighAccuracy:true,timeout:15000,maximumAge:30000})}catch{failure({})}
}
function nearbyInitialize(){
  for(const [id,kind] of Object.entries(NEARBY_KINDS))$("nearbyCategory").append(new Option(kind.name,id));
  for(const island of NEARBY_ISLANDS)$("nearbyIsland").append(new Option(island,island));
  for(const island of NEARBY_ISLANDS){
    const group=node("optgroup");group.label=island;
    const places=NEARBY_PLACES.filter(p=>p.island===island).sort((a,b)=>a.name.localeCompare(b.name));
    for(const p of places)group.append(new Option(p.name,p.key));
    $("nearbyStart").append(group);
  }
  $("goNearby").onclick=()=>$("nearbySection").scrollIntoView?.({behavior:"smooth",block:"start"});
  $("nearbyLocate").onclick=nearbyLocate;
  $("nearbyStart").onchange=()=>{
    nearbyCancelRequest();const selected=NEARBY_PLACES.find(p=>p.key===$("nearbyStart").value);
    if(selected)nearbySetOrigin({lat:selected.lat,lng:selected.lng,island:selected.island,label:selected.name,source:"manual"});
    else{nearbyState.origin=null;nearbyState.error="";nearbyRender()}
  };
  $("nearbyClear").onclick=()=>{nearbyCancelRequest();$("nearbyStart").value="";$("nearbyCategory").value="";nearbySetOrigin(null)};
  $("nearbyCategory").onchange=$("nearbyIsland").onchange=()=>{nearbyState.shown=NEARBY_BATCH;nearbyRender()};
  $("nearbyMore").onclick=()=>{nearbyState.shown+=NEARBY_BATCH;nearbyRender()};
  nearbyRender();
}
nearbyInitialize();
