import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

// Camera clip scrubbing, delta-time damping, focus-centered quaternion
// parallax, and projected gaze are adapted from dayinji/sen-3d-resume,
// web/src/scene/Scene.tsx (MIT). The portrait and jacket shots are original.
const clamp = THREE.MathUtils.clamp;
const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const basePortraitFov = THREE.MathUtils.radToDeg(2*Math.atan(1.6/8));
const jacketShots = {
  "focus-1": {node:"DecoderFocus", offset:[-.16,.08,1.64]},
  "focus-2": {node:"VicGovFocus", offset:[.32,.13,2.42]},
  "focus-3": {node:"MokuFocus", offset:[.26,-.07,2.32]},
  "focus-4": {node:"FoodWasteFocus", offset:[-.16,.09,1.90]},
  "focus-5": {node:"CaltechFocus", offset:[.18,.11,1.95]}
};

function installEyeTracking(material, gaze) {
  // Displace a few texels inside each painted iris. The feathered ellipse
  // preserves the eyeglass frames and eyelid contours of the original art.
  material.onBeforeCompile = shader => {
    shader.uniforms.studioGaze = {value:gaze};
    shader.fragmentShader = "uniform vec2 studioGaze;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", [
      "#ifdef USE_MAP",
      "vec2 portraitUv = vMapUv;",
      "vec2 eyeA = (portraitUv - vec2(475.0/1180.0,262.0/1291.0)) / vec2(.018,.0085);",
      "vec2 eyeB = (portraitUv - vec2(601.0/1180.0,239.0/1291.0)) / vec2(.018,.0085);",
      "float mask = 1.0 - smoothstep(.32, 1.0, min(length(eyeA),length(eyeB)));",
      "portraitUv -= vec2(studioGaze.x*.0020,-studioGaze.y*.0010)*mask;",
      "vec4 sampledDiffuseColor = texture2D(map, portraitUv);",
      "diffuseColor *= sampledDiffuseColor;",
      "#endif"
    ].join("\n"));
  };
  material.customProgramCacheKey = () => "portrait-gaze-1";
}

function cameraTimeline(model, chapters, pinLinks, poster) {
  const targets = [vec(0,1.6,0)];
  const positions = [vec(0,1.6,8)];
  for (const chapter of chapters) {
    const shot = jacketShots[chapter.dataset.point];
    const landmark = model.getObjectByName(shot.node);
    let target;
    if (landmark) {
      target = landmark.getWorldPosition(vec());
    } else {
      // An older cached GLB may still lack a pin landmark. Follow the same
      // camera ray as its image hot spot to pick the jacket's actual surface.
      const pin = pinLinks.find(link => link.hash === "#" + chapter.id);
      const aspect = poster.naturalWidth / poster.naturalHeight || 1180 / 1291;
      const origin = positions[0];
      const front = vec((Number(pin.dataset.x)-.5)*3.2*aspect, (.5-Number(pin.dataset.y))*3.2+1.6, 0);
      const ray = new THREE.Raycaster(origin,front.clone().sub(origin).normalize());
      target = ray.intersectObject(model,true)[0]?.point || front;
    }
    targets.push(target);
    positions.push(target.clone().add(vec(...shot.offset)));
  }
  const eyes = model.getObjectByName("GazeFocus").getWorldPosition(vec());
  const times = targets.map((_,index) => index);
  const length = chapters.length;
  const travel = targets.slice(1).map((point,index) => Math.min(.9,point.distanceTo(targets[index])*.7));
  const rig = new THREE.Group(), aim = new THREE.Group(), root = new THREE.Group();
  rig.name="CameraPosition"; aim.name="Focus"; root.add(rig,aim);
  const tracks = [];
  for(const [name,points] of [["CameraPosition",positions],["Focus",targets]]) {
    tracks.push(new THREE.VectorKeyframeTrack(name+".position",times,points.flatMap(point=>point.toArray())));
  }
  const mixer=new THREE.AnimationMixer(root);
  const action=mixer.clipAction(new THREE.AnimationClip("CameraAction",length,tracks));
  action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
  return {rig,aim,eyes,sample(t){
    action.time=t;mixer.update(0);
    // Pull out a little while crossing the jacket so the viewer sees the
    // path to the next pin. Both close-ups keep their precise framing.
    const from=Math.floor(t);
    return from>0 && from<length ? Math.sin(Math.PI*(t-from))**2*travel[from] : 0;
  }};
}

export function mountStudio(canvas, context) {
  if (canvas.dataset.studioMounted) return;
  canvas.dataset.studioMounted = "true";
  let renderer;
  try { renderer=new THREE.WebGLRenderer({canvas,context,alpha:true}); }
  catch { canvas.dispatchEvent(new CustomEvent("studio:error",{bubbles:true}));return; }
  renderer.setClearColor(0x000000,0); renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.00;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(basePortraitFov,1,.055,45);
  const lights=new THREE.Group();scene.add(lights);
  lights.add(new THREE.HemisphereLight("#fff5e9","#baadd3",1.70));
  const key=new THREE.DirectionalLight("#fff1dd",2.05);
  key.position.set(-3.2,5.8,4.2);key.target.position.set(0,1.8,0);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-2.15;key.shadow.camera.right=2.15;
  key.shadow.camera.top=2.20;key.shadow.camera.bottom=-2.2;key.shadow.camera.near=.1;key.shadow.camera.far=13;
  key.shadow.normalBias=.010;key.shadow.bias=-.00025;
  const fill=new THREE.DirectionalLight("#e1e1ff",1.23);fill.position.set(3.1,2.8,2.6);
  const rim=new THREE.DirectionalLight("#eeeaff",2.35);rim.position.set(1.9,4.8,-2.7);
  lights.add(key,key.target,fill,rim);
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const coarse=matchMedia("(pointer: coarse)");
  const mouse=new THREE.Vector2(), smoothedMouse=new THREE.Vector2(), gaze=new THREE.Vector2();
  const lastGaze=new THREE.Vector2(), desiredGaze=new THREE.Vector2(), projectedEye=vec();
  const tmp=vec(),center=vec(), orbitEuler=new THREE.Euler(0,0,0,"YXZ"), orbitQuat=new THREE.Quaternion();
  const poster=canvas.parentElement.querySelector(".stand-in");
  const world=canvas.closest(".story-world");
  const chapters=[...world.querySelectorAll("[data-point]")];
  const pinLinks=[...world.querySelectorAll(".pin-links a")];
  let mode="story",requestedMode="story", orbit,orbitPromise, relief,timeline,referenceImage;
  let orbitAttempts=0;
  let time=0, targetTime=Number(canvas.dataset.studioPosition)||0, previous=0, frame=0;
  let visible=canvas.dataset.studioVisible !== "false", syncOnReturn=false;
  let contextLost=false;
  let hasAuthoritativeProgress=false,hasPointer=false,width=0,height=0;
  let orbitYaw=0,orbitPitch=.04,drag=null;
  let posterFraction=.88,posterX=0,posterY=-.12;

  function requestFrame() {
    if(!frame&&visible&&!contextLost&&!document.hidden)frame=requestAnimationFrame(render);
  }
  function render(now) {
    frame=0;
    if(!width||!height||!visible||contextLost||document.hidden||!timeline)return;
    if(syncOnReturn){time=targetTime;syncOnReturn=false;}
    const dt=clamp((now-previous)/1000,1/120,.06);previous=now;
    const ease=reduce.matches?1:1-Math.pow(.0006,dt);
    time+=(targetTime-time)*ease;
    if(Math.abs(targetTime-time)<.0006)time=targetTime;
    const pointerEase=reduce.matches?1:1-Math.pow(.00012,dt);
    smoothedMouse.lerp(mouse,pointerEase);
    const follow=!reduce.matches&&!coarse.matches&&hasPointer;
    let offsetX=0,offsetY=0;
    if(mode==="story"){
      const pullback=timeline.sample(clamp(time,0,chapters.length));
      const intro=1-THREE.MathUtils.smoothstep(time,0,1);
      const frontFov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(basePortraitFov/2))/posterFraction));
      const mobileScale=Number(canvas.dataset.studioFraming)||1;
      const detailFov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(13))/mobileScale));
      camera.fov=THREE.MathUtils.lerp(detailFov,frontFov,intro);
      offsetX=posterX*intro;offsetY=posterY*intro;
      const parallax=follow?THREE.MathUtils.degToRad(1.35):0;
      orbitEuler.set(-smoothedMouse.y*parallax,-smoothedMouse.x*parallax,0);
      orbitQuat.setFromEuler(orbitEuler);
      center.copy(timeline.aim.position);
      tmp.copy(timeline.rig.position).sub(center);
      tmp.z+=pullback;
      tmp.applyQuaternion(orbitQuat);
      camera.position.copy(tmp).add(center);camera.lookAt(center);
      projectedEye.copy(timeline.eyes);
    } else {
      center.set(0,1.75,0);
      const distance=7.22*(width/height<.62?1.18:1);
      camera.position.set(Math.sin(orbitYaw)*Math.cos(orbitPitch)*distance,
        center.y+Math.sin(orbitPitch)*distance,Math.cos(orbitYaw)*Math.cos(orbitPitch)*distance);
      camera.fov=32;camera.lookAt(center);
      orbit.eyeFocus.getWorldPosition(projectedEye);
    }
    camera.aspect=width/height;camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]-=offsetX;
    camera.projectionMatrix.elements[9]-=offsetY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    projectedEye.project(camera);
    desiredGaze.set(follow?clamp(mouse.x-projectedEye.x,-1,1):0,follow?clamp(mouse.y-projectedEye.y,-1,1):0);
    gaze.lerp(desiredGaze,pointerEase);
    if(mode==="orbit"&&gaze.distanceToSquared(lastGaze)>.00024){
      orbit.gaze(gaze.x,gaze.y);lastGaze.copy(gaze);
    }
    renderer.render(scene,camera);
    if(canvas.dataset.studioReady!=="true"){
      canvas.dataset.studioReady="true";canvas.dispatchEvent(new CustomEvent("studio:ready",{bubbles:true}));
    }
    if(time!==targetTime||smoothedMouse.distanceToSquared(mouse)>.00001||gaze.distanceToSquared(desiredGaze)>.0001)requestFrame();
  }
  function resize() {
    const rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;
    if(width<=0||height<=0)return;
    if(poster.offsetHeight){
      // During a deep-linked chapter the fallback may already be zoomed.
      // The introductory camera matches the untransformed poster layout.
      posterFraction=poster.offsetHeight/height;
      posterX=2*poster.offsetLeft/width-1;
      posterY=1-2*(poster.offsetTop+poster.offsetHeight/2)/height;
    }
    const density=Math.min(devicePixelRatio||1,1.7);
    const resized=canvas.width!==Math.floor(width*density)||canvas.height!==Math.floor(height*density);
    if(resized){
      if(renderer.getPixelRatio()!==density)renderer.setPixelRatio(density);
      renderer.setSize(width,height,false);
      // Resizing clears the WebGL buffer. Draw into its new size before
      // paint when a phone goes from the short hero to a full-height shot.
      if(timeline&&visible&&!document.hidden){cancelAnimationFrame(frame);render(performance.now());return;}
    }
    requestFrame();
  }
  function setTime(value){if(Number.isFinite(value)){targetTime=clamp(value,0,chapters.length);requestFrame();}}
  canvas.addEventListener("studio:progress",event=>{hasAuthoritativeProgress=true;setTime(event.detail?.position);});
  canvas.addEventListener("studio:focus",event=>{if(!hasAuthoritativeProgress)setTime(event.detail?.index);});
  const shots=Array.from(document.querySelectorAll("[data-studio-shot]"));
  if(shots.length)window.addEventListener("scroll",()=>{
    if(hasAuthoritativeProgress)return;
    const active=shots.filter(el=>el.getBoundingClientRect().top<innerHeight*.52).at(-1);
    setTime(Number(active?.dataset.studioShot||0));
  },{passive:true});
  async function changeMode(next) {
    if(next!=="orbit"&&next!=="story")return;
    requestedMode=next;
    if(next==="orbit"&&!orbit) {
      if (!orbitPromise) {
        const url = new URL("./model.js", import.meta.url);
        if (orbitAttempts) url.searchParams.set("retry", String(orbitAttempts));
        orbitAttempts++;
        orbitPromise = import(url.href).then(module=>{
          orbit=module.buildPortrait(referenceImage);orbit.root.visible=false;scene.add(orbit.root);
        });
      }
      try { await orbitPromise; }
      catch {
        orbitPromise=null;
        if(requestedMode==="orbit")canvas.dispatchEvent(new CustomEvent("studio:modeerror"));
        return;
      }
    }
    if(requestedMode!==next||!relief||(next==="orbit"&&!orbit))return;
    if(mode==="orbit"&&next==="orbit")return;
    mode=next;relief.visible=mode==="story";
    if(orbit)orbit.root.visible=mode==="orbit";
    lights.visible=mode==="orbit";renderer.shadowMap.enabled=mode==="orbit";
    canvas.dataset.studioMode=mode;
    canvas.dispatchEvent(new CustomEvent("studio:modechange",{bubbles:true,detail:{mode}}));
    requestFrame();
  }
  canvas.addEventListener("studio:mode",event=>changeMode(event.detail?.mode));
  window.addEventListener("pointermove",e=>{
    if(!visible||contextLost||document.hidden)return;
    if(drag&&e.pointerId===drag.id){
      orbitYaw=drag.yaw-(e.clientX-drag.x)/Math.max(280,width)*5.2;
      orbitPitch=clamp(drag.pitch+(e.clientY-drag.y)/Math.max(250,height)*1.16,-.51,.66);
      requestFrame();
    }
    if(e.pointerType==="touch"||coarse.matches||reduce.matches)return;
    const rect=canvas.getBoundingClientRect();
    mouse.set(clamp((e.clientX-rect.left)/Math.max(1,width)*2-1,-2,2),clamp(1-(e.clientY-rect.top)/Math.max(1,height)*2,-2,2));
    hasPointer=true;requestFrame();
  },{passive:true});
  canvas.addEventListener("pointerdown",e=>{
    if(mode!=="orbit"||!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:orbitYaw,pitch:orbitPitch};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("lostpointercapture",()=>{drag=null;});
  canvas.addEventListener("keydown",e=>{
    if(mode!=="orbit")return;
    if(e.key==="ArrowLeft")orbitYaw-=.18;
    else if(e.key==="ArrowRight")orbitYaw+=.18;
    else if(e.key==="ArrowUp")orbitPitch=clamp(orbitPitch+.10,-.51,.66);
    else if(e.key==="ArrowDown")orbitPitch=clamp(orbitPitch-.10,-.51,.66);
    else if(e.key==="Home"){orbitYaw=0;orbitPitch=.04;}
    else return;
    e.preventDefault();requestFrame();
  });
  document.addEventListener("pointerleave",()=>{hasPointer=false;mouse.set(0,0);requestFrame();});
  document.addEventListener("visibilitychange",requestFrame);
  reduce.addEventListener("change",()=>{if(reduce.matches){mouse.set(0,0);hasPointer=false;}requestFrame();});
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener("studio:visibility", event=>{
    visible=event.detail.visible;
    if(visible){syncOnReturn=true;requestFrame();}
    else {cancelAnimationFrame(frame);frame=0;}
  });
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();contextLost=true;
    cancelAnimationFrame(frame);frame=0;
    delete canvas.dataset.studioReady;canvas.dispatchEvent(new CustomEvent("studio:error",{bubbles:true}));
  });
  canvas.addEventListener("webglcontextrestored",()=>{contextLost=false;requestFrame();});
  resize();
  new GLTFLoader().load(new URL("./portrait-relief.glb",import.meta.url).href,asset=>{
    relief=asset.scene;
    relief.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
        material.toneMapped=false;
        if(mesh.name==="PortraitRelief" && material.map){
          installEyeTracking(material,gaze);
          referenceImage??=material.map.image;
        }
      }
    });
    timeline=cameraTimeline(relief,chapters,pinLinks,poster);scene.add(relief);lights.visible=false;
    time=targetTime;resize();
  },undefined,()=>canvas.dispatchEvent(new CustomEvent("studio:error",{bubbles:true})));
}
