const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../camera.js"),"utf8");
let createCanvas=null;try{({createCanvas}=require("@napi-rs/canvas"))}catch{}
class Element{
  constructor(){this.hidden=false;this.open=false;this.disabled=false;this.value="";this.style={};this.textContent="";this.props={};this.classList={toggle(){}}}
  addEventListener(name,fn){this["on"+name]=fn} setAttribute(name,value){this.props[name]=value} showModal(){this.open=true} close(){this.open=false;this.onclose?.()} click(){this.clicked=true;}
}
function canvas(w=1,h=1){
  if(createCanvas){const c=createCanvas(w,h);c.toBlob=(cb)=>cb(new Blob([c.toBuffer("image/jpeg",90)],{type:"image/jpeg"}));return c}
  const c=new Element();c.width=w;c.height=h;c.toBlob=cb=>cb(new Blob([new Uint8Array([255,216,255,217])],{type:"image/jpeg"}));
  c.getContext=()=>({drawImage(){},clearRect(){},save(){},restore(){},translate(){},scale(){},fillRect(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},createRadialGradient:()=>({addColorStop(){}})});return c;
}
const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
const video=canvas(800,600);video.videoWidth=800;video.videoHeight=600;video.readyState=4;video.play=async()=>{};video.pause=()=>{};
if(createCanvas){const c=video.getContext("2d");c.fillStyle="#243851";c.fillRect(0,0,800,600);for(let y=0;y<600;y+=20)for(let x=0;x<800;x+=20){if((x/20+y/20)%2===0){c.fillStyle="#ad7653";c.fillRect(x,y,20,20)}}c.fillStyle="#7e431f";c.fillRect(340,180,120,240)}
nodes.set("cameraVideo",video);const preview=canvas();preview.addEventListener=(name,fn)=>preview["on"+name]=fn;preview.getBoundingClientRect=()=>({left:0,top:0,width:400,height:500});nodes.set("cameraPreview",preview);
const streams=[],mediaCalls=[],queue=[];
function fakeStream(facing){
 const track={readyState:"live",torch:false,stop(){this.readyState="ended"},getCapabilities(){return{torch:true}},getSettings(){return{facingMode:facing,torch:this.torch}},async applyConstraints(x){this.torch=x.advanced[0].torch},addEventListener(){}};
 const stream={getTracks:()=>[track],getVideoTracks:()=>[track],track};streams.push(stream);return stream;
}
const ctx=vm.createContext({console,Blob,File,Uint8Array,Uint8ClampedArray,Date,requestAnimationFrame:()=>1,cancelAnimationFrame(){},document:{createElement:()=>canvas(),visibilityState:"visible",addEventListener(name,fn){this["on"+name]=fn}},window:{addEventListener(){}},navigator:{mediaDevices:{async getUserMedia(c){mediaCalls.push(c);return fakeStream(c.video.facingMode.ideal)}}},galleryState:{queue,uploading:false},galleryContext:()=>({owner:false}),galleryQueueAdd(files,cam){for(const file of files)queue.push({file,camera:cam})},$});
vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
(async()=>{
 const crop=run("cameraCrop(1920,1080)");assert.equal(crop.width,1920);assert.equal(crop.height,1080);assert.equal(crop.x,0);
 const dim=run("cameraDimensions(cameraCrop(1920,1080),540)");assert.equal(dim.width,540);assert.equal(dim.height,304);
 const tone=run('cameraTone(new Uint8ClampedArray([100,120,140,255]),150,0,0)');assert.deepEqual([...tone],[150,180,210,255]);
 if(createCanvas){
  const pixels=run('(()=>{const a=document.createElement("canvas"),b=document.createElement("canvas"),s={...cameraState};cameraFrame(a,$("cameraVideo"),400,s);cameraFrame(b,$("cameraVideo"),400,{...s,brightness:140});return [a,b]})()');
  assert.equal(pixels[0].width,400);assert.equal(pixels[0].height,300);
  const [a,b]=pixels.map(c=>c.getContext("2d").getImageData(0,0,c.width,c.height).data);let changed=0,lumA=0,lumB=0;for(let i=0;i<a.length;i+=4){lumA+=a[i]+a[i+1]+a[i+2];lumB+=b[i]+b[i+1]+b[i+2];if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>15)changed++}
  assert.ok(changed>1000&&lumB>lumA);console.log("PASS real canvas brightness and full-frame image.",{changedPixels:changed});
 }
 $("proCameraDialog").showModal();await run("cameraStart()");
 assert.equal(mediaCalls[0].audio,false);assert.equal(mediaCalls[0].video.facingMode.ideal,"environment");assert.equal($("cameraCaptureBtn").disabled,false);assert.equal($("cameraTorchBtn").hidden,false);
 await run("cameraToggleTorch()");assert.equal(streams[0].track.torch,true);assert.equal($("cameraTorchBtn").props["aria-pressed"],"true");
 $("cameraBrightness").value="145";$("cameraBrightness").oninput();assert.equal(run("cameraState.brightness"),145);
 $("cameraResetBtn").onclick();assert.equal(run("cameraState.brightness"),100);
 await run("cameraCapture()");assert.equal(queue.length,1);assert.equal(queue[0].camera,true);assert.equal(queue[0].file.type,"image/jpeg");
 if(createCanvas){const {loadImage}=require("@napi-rs/canvas"),img=await loadImage(Buffer.from(await queue[0].file.arrayBuffer()));assert.ok(Math.abs(img.width/img.height-4/3)<.01);console.log("PASS captured JPEG preserves full camera frame.",{width:img.width,height:img.height})}
 run('cameraState.facing="user"');await run("cameraStart()");assert.equal(streams[0].track.readyState,"ended");assert.equal(mediaCalls[1].video.facingMode.ideal,"user");
 $("cameraDoneBtn").onclick();assert.equal(streams[1].track.readyState,"ended");assert.equal($("proCameraDialog").open,false);
 // Closing while a permission request is pending must stop any late stream.
 let giveMedia;ctx.navigator.mediaDevices.getUserMedia=()=>new Promise(r=>{giveMedia=r});$("proCameraDialog").showModal();const pending=run("cameraStart()");run("cameraClose()");const late=fakeStream("environment");giveMedia(late);await pending;assert.equal(late.track.readyState,"ended");
 $("cameraNativeBtn").onclick();assert.equal($("photoCameraInput").clicked,true);
 console.log("PASS camera lighting sliders, permission lifecycle, torch control, front/back switching, capture queue, native fallback.");
})().catch(e=>{console.error(e);process.exitCode=1});
