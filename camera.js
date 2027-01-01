"use strict";
// Live photo controls are entirely local. The preview requests video only, never audio.
const cameraState={stream:null,track:null,facing:"environment",mode:"photo",brightness:100,contrast:0,warmth:0,blur:55,focusSize:58,focusX:.5,focusY:.42,torch:false,generation:0,raf:0,frameAt:0,starting:false,capturing:false,paused:false};
function cameraCrop(sw,sh,mode){
  if(!(sw>0&&sh>0))return null;
  const ratio=mode==="portrait"?4/5:sw/sh;
  let width=sw,height=sh;if(sw/sh>ratio)width=sh*ratio;else height=sw/ratio;
  return {x:(sw-width)/2,y:(sh-height)/2,width,height};
}
function cameraDimensions(crop,maxSide){const scale=Math.min(1,maxSide/Math.max(crop.width,crop.height));return{width:Math.max(1,Math.round(crop.width*scale)),height:Math.max(1,Math.round(crop.height*scale))}}
function cameraTone(data,brightness,contrast,warmth){
  const b=brightness/100,c=1+contrast/100;
  for(let i=0;i<data.length;i+=4){
    data[i]=(data[i]*b-128)*c+128+warmth*.6;
    data[i+1]=(data[i+1]*b-128)*c+128+warmth*.08;
    data[i+2]=(data[i+2]*b-128)*c+128-warmth*.6;
  }return data;
}
function cameraBoxBlur(data,width,height,radius){
  if(radius<1||width<1||height<1)return data;
  const temp=new Uint8ClampedArray(data.length),out=new Uint8ClampedArray(data.length),span=radius*2+1;
  const clamp=(x,max)=>Math.max(0,Math.min(max-1,x));
  for(let y=0;y<height;y++){
    let r=0,g=0,b=0;
    for(let i=-radius;i<=radius;i++){const a=(y*width+clamp(i,width))*4;r+=data[a];g+=data[a+1];b+=data[a+2]}
    for(let x=0;x<width;x++){
      const p=(y*width+x)*4;temp[p]=r/span;temp[p+1]=g/span;temp[p+2]=b/span;temp[p+3]=data[p+3];
      const minus=(y*width+clamp(x-radius,width))*4,plus=(y*width+clamp(x+radius+1,width))*4;r+=data[plus]-data[minus];g+=data[plus+1]-data[minus+1];b+=data[plus+2]-data[minus+2];
    }
  }
  for(let x=0;x<width;x++){
    let r=0,g=0,b=0;
    for(let i=-radius;i<=radius;i++){const a=(clamp(i,height)*width+x)*4;r+=temp[a];g+=temp[a+1];b+=temp[a+2]}
    for(let y=0;y<height;y++){
      const p=(y*width+x)*4;out[p]=r/span;out[p+1]=g/span;out[p+2]=b/span;out[p+3]=data[p+3];
      const minus=(clamp(y-radius,height)*width+x)*4,plus=(clamp(y+radius+1,height)*width+x)*4;r+=temp[plus]-temp[minus];g+=temp[plus+1]-temp[minus+1];b+=temp[plus+2]-temp[minus+2];
    }
  }return out;
}
let cameraSmall=null,cameraOverlay=null;
function cameraResize(canvas,w,h){if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;}
function cameraFrame(canvas,video,maxSide,settings=cameraState){
  const crop=cameraCrop(video.videoWidth,video.videoHeight,settings.mode);if(!crop)return false;
  const {width:w,height:h}=cameraDimensions(crop,maxSide);cameraResize(canvas,w,h);
  const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return false;
  ctx.globalCompositeOperation="source-over";ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(video,crop.x,crop.y,crop.width,crop.height,0,0,w,h);
  if(settings.brightness!==100||settings.contrast!==0||settings.warmth!==0){
    const image=ctx.getImageData(0,0,w,h);cameraTone(image.data,settings.brightness,settings.contrast,settings.warmth);ctx.putImageData(image,0,0);
  }
  if(settings.mode==="portrait"&&settings.blur>0){
    cameraSmall=cameraSmall||document.createElement("canvas");cameraOverlay=cameraOverlay||document.createElement("canvas");
    const scale=Math.min(1,300/Math.max(w,h)),bw=Math.max(1,Math.round(w*scale)),bh=Math.max(1,Math.round(h*scale));
    cameraResize(cameraSmall,bw,bh);cameraResize(cameraOverlay,w,h);
    const small=cameraSmall.getContext("2d",{willReadFrequently:true}),over=cameraOverlay.getContext("2d");
    if(small&&over){
      small.imageSmoothingEnabled=true;small.imageSmoothingQuality="high";small.drawImage(canvas,0,0,bw,bh);
      const low=small.getImageData(0,0,bw,bh),radius=Math.max(1,Math.round(settings.blur/8));low.data.set(cameraBoxBlur(low.data,bw,bh,radius));small.putImageData(low,0,0);
      over.globalCompositeOperation="source-over";over.clearRect(0,0,w,h);over.imageSmoothingEnabled=true;over.imageSmoothingQuality="high";over.drawImage(cameraSmall,0,0,w,h);
      // Feather a movable oval of sharp detail. This is simulation, not a depth map.
      over.save();over.globalCompositeOperation="destination-out";over.translate(settings.focusX*w,settings.focusY*h);const size=settings.focusSize/100;over.scale(w*(.13+size*.43),h*(.19+size*.49));
      const feather=over.createRadialGradient(0,0,.46,0,0,1);feather.addColorStop(0,"rgba(0,0,0,1)");feather.addColorStop(.25,"rgba(0,0,0,.99)");feather.addColorStop(1,"rgba(0,0,0,0)");over.fillStyle=feather;over.fillRect(-1,-1,2,2);over.restore();
      ctx.drawImage(cameraOverlay,0,0);
    }
  }return true;
}
function cameraStatus(message="",error=false){const e=$("cameraStatus");e.textContent=message;e.classList.toggle("error",error)}
function cameraTorchAvailable(track){
  try{const torch=track?.getCapabilities?.()?.torch;return torch===true||(Array.isArray(torch)&&torch.includes(true))}catch{return false}
}
function cameraSync(){
  const ready=!!cameraState.stream&&!cameraState.starting,full=galleryState.queue.length>=20;
  $("cameraCaptureBtn").disabled=!ready||cameraState.capturing||full;
  $("cameraSwitchBtn").disabled=!ready||cameraState.capturing;
  $("cameraTorchBtn").hidden=!cameraTorchAvailable(cameraState.track);
  $("cameraTorchBtn").disabled=!ready||cameraState.capturing;
  $("cameraTorchBtn").textContent=cameraState.torch?"Light on":"Light off";
  $("cameraTorchBtn").setAttribute("aria-pressed",String(cameraState.torch));
  $("cameraResumeBtn").hidden=!cameraState.paused;
  $("cameraPortraitControls").hidden=cameraState.mode!=="portrait";
  $("cameraPhotoMode").setAttribute("aria-pressed",String(cameraState.mode==="photo"));
  $("cameraPortraitMode").setAttribute("aria-pressed",String(cameraState.mode==="portrait"));
  $("cameraBrightnessValue").textContent=cameraState.brightness+"%";
  $("cameraContrastValue").textContent=(cameraState.contrast>0?"+":"")+cameraState.contrast;
  $("cameraWarmthValue").textContent=(cameraState.warmth>0?"+":"")+cameraState.warmth;
  $("cameraBlurValue").textContent=cameraState.blur+"%";
  $("cameraFocusSizeValue").textContent=cameraState.focusSize+"%";
  $("cameraFocusMarker").hidden=cameraState.mode!=="portrait"||!ready;
  $("cameraFocusMarker").style.left=cameraState.focusX*100+"%";$("cameraFocusMarker").style.top=cameraState.focusY*100+"%";
  $("cameraQueueCount").textContent=galleryState.queue.length+" / 20 photos selected";
}
function cameraStop(){
  cameraState.generation++;if(cameraState.raf){cancelAnimationFrame(cameraState.raf);cameraState.raf=0}
  if(cameraState.stream)for(const track of cameraState.stream.getTracks())track.stop();
  cameraState.stream=null;cameraState.track=null;cameraState.starting=false;cameraState.capturing=false;cameraState.torch=false;cameraState.frameAt=0;
  $("cameraVideo").srcObject=null;$("cameraVideo").pause?.();
  // Clear any frame to release memory and avoid displaying a stale camera image.
  cameraResize($("cameraPreview"),1,1);cameraSmall=null;cameraOverlay=null;
}
function cameraLoop(now){
  if(!cameraState.stream||!$("proCameraDialog").open)return;
  if(now-cameraState.frameAt>=75){
    try{if($("cameraVideo").readyState>=2&&cameraFrame($("cameraPreview"),$("cameraVideo"),540)){$("cameraPlaceholder").hidden=true;cameraState.frameAt=now;}}
    catch{cameraStatus("Live effects could not be rendered. You can use the phone camera instead.",true);}
  }
  cameraState.raf=requestAnimationFrame(cameraLoop);
}
async function cameraStart(){
  cameraStop();const session=cameraState.generation;
  cameraState.paused=false;cameraState.starting=true;$("cameraPlaceholder").hidden=false;$("cameraPlaceholder").textContent="Starting camera…";cameraStatus("Allow camera access if your phone asks.");cameraSync();
  if(typeof navigator==="undefined"||!navigator.mediaDevices?.getUserMedia){
    cameraState.starting=false;$("cameraPlaceholder").textContent="Live camera unavailable";cameraStatus("This browser does not support an in-app camera. Use Phone camera below.",true);cameraSync();return;
  }
  let stream;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:cameraState.facing},width:{ideal:1920},height:{ideal:1440}}});
    if(session!==cameraState.generation||!$("proCameraDialog").open){for(const t of stream.getTracks())t.stop();return;}
    cameraState.stream=stream;cameraState.track=stream.getVideoTracks()[0]||null;
    if(!cameraState.track)throw Error("No video track");
    if(document.visibilityState==="hidden"){cameraStop();cameraState.paused=true;cameraStatus("Camera paused. Resume when ready.");cameraSync();return;}
    const actual=cameraState.track.getSettings?.()?.facingMode;if(actual==="environment"||actual==="user")cameraState.facing=actual;
    const video=$("cameraVideo");video.srcObject=stream;video.muted=true;video.playsInline=true;
    await video.play();
    if(session!==cameraState.generation)return;
    cameraState.starting=false;cameraStatus("");cameraSync();
    cameraState.track.addEventListener?.("ended",()=>{if(session===cameraState.generation){cameraStop();cameraState.paused=true;$("cameraPlaceholder").hidden=false;$("cameraPlaceholder").textContent="Camera disconnected";cameraStatus("Camera paused. Tap Resume camera to reconnect.",true);cameraSync();}});
    cameraState.raf=requestAnimationFrame(cameraLoop);
  }catch(err){
    if(session!==cameraState.generation){if(stream)for(const t of stream.getTracks())t.stop();return}
    cameraStop();cameraState.paused=true;$("cameraPlaceholder").hidden=false;$("cameraPlaceholder").textContent="Camera unavailable";
    cameraStatus(err?.name==="NotAllowedError"?"Camera permission was denied. Allow it in your browser or use Phone camera.":"The live camera could not start. Try Resume camera or Phone camera.",true);cameraSync();
  }
}
function cameraMode(mode){cameraState.mode=mode;cameraState.frameAt=0;cameraSync()}
function cameraResetControls(full=true){
  Object.assign(cameraState,{brightness:100,contrast:0,warmth:0});if(full)Object.assign(cameraState,{mode:"photo",blur:55,focusSize:58,focusX:.5,focusY:.42});
  for(const [id,key] of [["cameraBrightness","brightness"],["cameraContrast","contrast"],["cameraWarmth","warmth"],["cameraBlur","blur"],["cameraFocusSize","focusSize"]])$(id).value=String(cameraState[key]);cameraSync();
}
function cameraOpen(){
  if(!galleryContext()||galleryState.uploading)return;
  if(galleryState.queue.length>=20){$("photoUploadError").textContent="You can select up to 20 photos at a time.";return}
  $("proCameraDialog").showModal();cameraState.facing="environment";cameraResetControls();cameraStart();
}
function cameraClose(){
  cameraStop();cameraState.paused=false;if($("proCameraDialog").open)$("proCameraDialog").close();
}
async function cameraCapture(){
  if(!cameraState.stream||cameraState.starting||cameraState.capturing||galleryState.queue.length>=20)return;
  const session=cameraState.generation;cameraState.capturing=true;cameraSync();cameraStatus("Preparing photo…");
  try{
    const canvas=document.createElement("canvas");if(!cameraFrame(canvas,$("cameraVideo"),1600))throw Error("Camera not ready");
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.94));cameraResize(canvas,1,1);
    if(session!==cameraState.generation||!$("proCameraDialog").open)return;if(!blob)throw Error("Could not capture image");
    const name="Hawaii-camera-"+Date.now()+".jpg",file=typeof File==="function"?new File([blob],name,{type:"image/jpeg",lastModified:Date.now()}):Object.assign(blob,{name,lastModified:Date.now()});
    if(galleryState.queue.length>=20)throw Error("Photo queue is full");
    galleryQueueAdd([file],true);cameraStatus("Photo added to your upload selection.");
  }catch(e){if(session===cameraState.generation)cameraStatus("Could not capture photo. Make sure the live preview is ready and try again.",true)}
  finally{if(session===cameraState.generation){cameraState.capturing=false;cameraSync()}}
}
async function cameraToggleTorch(){
  if(!cameraTorchAvailable(cameraState.track)||!cameraState.track?.applyConstraints)return;
  const track=cameraState.track,want=!cameraState.torch,session=cameraState.generation;
  $("cameraTorchBtn").disabled=true;
  try{await track.applyConstraints({advanced:[{torch:want}]});if(session!==cameraState.generation)return;const actual=track.getSettings?.()?.torch;cameraState.torch=typeof actual==="boolean"?actual:want;cameraStatus(cameraState.torch?"Camera light is on.":"Camera light is off.")}
  catch{if(session===cameraState.generation)cameraStatus("The phone did not allow camera light control. Use the brightness slider instead.",true)}
  finally{if(session===cameraState.generation)cameraSync()}
}
$("photoCameraBtn").onclick=cameraOpen;
$("cameraCloseBtn").onclick=$("cameraDoneBtn").onclick=cameraClose;
$("cameraNativeBtn").onclick=()=>{cameraClose();$("photoCameraInput").click()};
$("cameraResumeBtn").onclick=cameraStart;
$("cameraCaptureBtn").onclick=cameraCapture;
$("cameraSwitchBtn").onclick=()=>{cameraState.facing=cameraState.facing==="user"?"environment":"user";cameraStart()};
$("cameraTorchBtn").onclick=cameraToggleTorch;
$("cameraPhotoMode").onclick=()=>cameraMode("photo");
$("cameraPortraitMode").onclick=()=>cameraMode("portrait");
$("cameraResetBtn").onclick=()=>cameraResetControls(false);
for(const [id,key] of [["cameraBrightness","brightness"],["cameraContrast","contrast"],["cameraWarmth","warmth"],["cameraBlur","blur"],["cameraFocusSize","focusSize"]])$(id).addEventListener("input",()=>{cameraState[key]=Number($(id).value);cameraState.frameAt=0;cameraSync()});
$("cameraPreview").addEventListener("pointerdown",event=>{
  if(cameraState.mode!=="portrait"||!cameraState.stream)return;const b=$("cameraPreview").getBoundingClientRect();if(!b.width||!b.height)return;
  cameraState.focusX=Math.max(.08,Math.min(.92,(event.clientX-b.left)/b.width));cameraState.focusY=Math.max(.08,Math.min(.92,(event.clientY-b.top)/b.height));cameraState.frameAt=0;cameraSync();
});
$("proCameraDialog").addEventListener("cancel",e=>{e.preventDefault();cameraClose()});
$("proCameraDialog").addEventListener("close",()=>{if(cameraState.stream||cameraState.starting)cameraStop()});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&$("proCameraDialog").open&&(cameraState.stream||cameraState.starting)){cameraStop();cameraState.paused=true;$("cameraPlaceholder").hidden=false;$("cameraPlaceholder").textContent="Camera paused";cameraStatus("Camera paused while the app was in the background.");cameraSync()}});
window.addEventListener("pagehide",()=>cameraStop());
