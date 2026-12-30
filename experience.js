import {restoreNames,revised,suiteAt,walkOrigin} from './suite.js'
import {guide,duration,barriers} from './journey.js'
import {locator,panoramas,reflectionProbe} from './immersion.js'
import {ambient} from './ambient.js'
import {hinges,stairs} from './walk.js'
import {daylight,surface,roomLight} from './finishes.js'
import * as T from 'three'
import {unpack} from './scene.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const $=q=>document.querySelector(q), menu=$('select'), canvas=$('#space'), hint=$('output')
const labels={Arrival:'Arrival',Gate:'Street view',Ground:'Ground floor',Foyer:'Double-height foyer',Living:'Living room',Library:'Reading shelves',Dining:'Dining room',Shrine:'Pooja room',Kitchen:'Kitchen',Parents:'Parents’ bedroom',Guest:'Guest bedroom',Bath:'Ground bathroom',Stairs:'Staircase',Upper:'First floor',Lounge:'Upstairs lounge',Studio:'Rear bedroom',Dressing:'Dressing room',Ensuite:'En suite bathroom',Wardrobe:'Bedroom wardrobe',Suite:'Front bedroom',Terrace:'Roof terrace'}
let renderer
try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})}
catch(error){
 $('#load').innerHTML='WebGL 2 unavailable. <a href="./suite/Studio.png">View bedroom render</a>'
 throw error
}
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault()
 hint.textContent='Graphics interrupted · Reload to recover'
})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
const scene=new T.Scene(), camera=new T.PerspectiveCamera(65,1,.015,250)
const controls=new OrbitControls(camera,canvas)
daylight(scene,renderer)
let atlas,doors,walkTarget,collide,drawMap
const reflectRoom=reflectionProbe(roomLight,draw)
const sphere=panoramas(),transport=$('#transport'),slider=$('#transport input'),panel=$('#mapPanel')
const old=new T.Vector3(),velocity=new T.Vector3(),desired=new T.Vector3()
let panoramic=false,sphereReady=false,guiding=false,playing=false,elapsed=0
function fov(){
 const lens=views[menu.value][2]
 camera.fov=guiding?65:plan?2*Math.atan(Math.max(41,29/camera.aspect)/85)*180/Math.PI:
 T.MathUtils.clamp(2*Math.atan(18/lens/camera.aspect)*180/Math.PI,56,87)
 camera.updateProjectionMatrix()
}
const suiteNav=$('#suiteNav')
const panels=[],shadeButton=$('#curtains')
let closed=false
function shade(value){
 closed=value
 shadeButton.setAttribute('aria-pressed',value)
 shadeButton.title=value?'Open both blackouts':'Close both blackouts'
}
shadeButton.onclick=()=>shade(!closed)
function updateShade(dt){
 const v=roomLight.shade
 if(v.value===Number(closed))return
 v.value=T.MathUtils.clamp(v.value+(closed?dt:-dt)*.65,0,1)
 const eased=T.MathUtils.smoothstep(v.value,0,1)
 for(const {mesh,axis,anchor,ratio} of panels){
  const scale=1+(ratio-1)*eased
  mesh.scale[axis]=scale
  mesh.position[axis]=anchor*(1-scale)
 }
 draw()
}
function labelRoom(name){
 shadeButton.hidden=still||panoramic||!['Studio','Wardrobe'].includes(name)
 if(menu.value!==name)menu.value=name
 if($('#title').textContent!==labels[name])$('#title').textContent=labels[name]
 suiteNav.hidden=guiding||!['Studio','Wardrobe','Dressing','Ensuite'].includes(name)
 for(const button of suiteNav.querySelectorAll('[data-room]'))button.setAttribute('aria-pressed',button.dataset.room===name)
}
function guideFrame(){
 const room=guide(camera,elapsed)
 if(room!==menu.value||!suiteNav.hidden){reflectRoom(room);labelRoom(room)}
 slider.value=elapsed
 const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
 $('#transport span').textContent=clock(elapsed)+' / '+clock(duration)
 draw()
}
function play(value){
 playing=value
 $('#play').textContent=value?'Pause':elapsed>=duration?'Replay':'Resume'
}
function leave(){
 guiding=false;play(false);transport.hidden=true;labelRoom(menu.value);draw()
 $('#auto').textContent='▶ Guided walk'
 hint.textContent='Drag to look · Double-click floor or use WASD · Q / E down and up'
}
function start(from=0){
 if(guiding){leave();return}
 still=panoramic=false;menu.value='Arrival';selectView()
 guiding=true;elapsed=from;transport.hidden=false
 $('#auto').textContent='Exit walk';hint.textContent='Space to pause · Drag to take control'
 play(true);fov();guideFrame()
}
function toggle(){
 if(elapsed>=duration)elapsed=0
 play(!playing);guideFrame()
}
function setMode(mode){
 if(!views)return
 still=mode==='still';panoramic=mode==='pano'
 if(panoramic&&!views[menu.value][2])menu.value=menu.value==='Upper'?'Lounge':'Living'
 selectView()
}
function mapToggle(){
 panel.hidden=!panel.hidden
 $('#map').setAttribute('aria-pressed',!panel.hidden)
 if(!panel.hidden)drawMap?.(camera,menu.value)
 draw()
}
function zoom(delta){
 if(plan||still||guiding)return
 camera.fov=T.MathUtils.clamp(camera.fov+delta,30,92)
 camera.updateProjectionMatrix();draw()
}
canvas.addEventListener('wheel',e=>{if(!plan){e.preventDefault();zoom(e.deltaY*.035)}},{passive:false})

let composite,shadows=true
const depthButton=$('#depth')
depthButton.onclick=()=>{
 shadows=!shadows
 depthButton.setAttribute('aria-pressed',shadows)
 draw()
}
let views,plan=false,still=false,drag,dirty=true
const keys=new Set(), forward=new T.Vector3(),right=new T.Vector3()
function draw(){dirty=true}
controls.addEventListener('change',draw)
function size(){
 camera.aspect=innerWidth/innerHeight
 renderer.setSize(innerWidth,innerHeight)
 composite?.setSize(innerWidth,innerHeight)
 if(views)fov()
 draw()
}
size()
function assemble(model){
 // Batch by floor and material so that cutaways remain independently selectable.
 const batches=new Map()
 model.updateMatrixWorld(true)
 doors=hinges(model,scene)
 collide=barriers(model)
 for(const d of scene.children)if(d.isGroup)d.traverse(part=>{
  // Door meshes survive batching. Detach their small arrays from the scene buffer.
  if(part.isMesh){part.geometry=part.geometry.clone();surface(part.material,atlas)}
 })
 model.traverse(o=>{
  if(!o.isMesh)return
  if(o.name.startsWith('U5 Atelier | Blackout ')){
   surface(o.material,atlas)
   const mesh=new T.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld),o.material)
   mesh.name='U5'
   const side=o.name.includes('side'),sign=o.name.endsWith('high')?1:-1
   const anchor=.3048*(side?-(30.5+sign*1.655):30.30+sign*2.02)
   panels.push({mesh,axis:side?'z':'x',anchor,ratio:side?1.655/.69:2.02/.8})
   scene.add(mesh)
   return
  }
  const layer=o.name.slice(0,2),key=layer+'/'+o.material.uuid+'/'+Object.keys(o.geometry.attributes).sort().join(',')
  if(!batches.has(key))batches.set(key,{layer,mat:o.material,parts:[]})
  batches.get(key).parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
 })
 for(const {layer,mat,parts} of batches.values()){
  surface(mat,atlas)
  const mesh=new T.Mesh(mergeGeometries(parts),mat)
  mesh.name=layer
  scene.add(mesh)
 }
}
const point=([x,y,z])=>new T.Vector3(x,z,-y).multiplyScalar(.3048)
let photo=$('#photo'),renderVersion=0
async function openRender(name,version){
 const next=new Image()
 next.id='photo'
 next.alt=labels[name]+' · Blender render'
 next.src=(['Ground','Living','Foyer','Dining','Arrival','Kitchen','Library','Lounge','Suite','Stairs'].includes(name)?'./house/':revised(name)?'./suite/':'./renders/')+name+'.png'
 try{
  await next.decode()
  if(version!==renderVersion||!still)return
  photo.replaceWith(next)
  photo=next
  hint.textContent='Blender render · ← → to change view'
 }catch{
  if(version!==renderVersion||!still)return
  setMode('live');hint.textContent='Render unavailable · Showing live 3D'
 }
}
function selectView(){
 shade(false);updateShade(2)
 if(guiding)leave()
 sphere.cancel();sphereReady=false;velocity.set(0,0,0)
 const name=menu.value,[pos,target,lens]=views[name]
 labelRoom(name)
 if(!lens)panoramic=false
 if(!still&&!panoramic)reflectRoom(name)
 drag=null;keys.clear();walkTarget=null;doors(camera.position,0,true)
 plan=!lens
 controls.enabled=plan&&!still
 renderVersion++
 if(!still)photo.hidden=true
 depthButton.hidden=still||panoramic
 panel.style.visibility=still?'hidden':'visible'
 $('#map').hidden=still
 if(still)openRender(name,renderVersion)
 $('#live').setAttribute('aria-pressed',!still&&!panoramic)
 $('#pano').setAttribute('aria-pressed',panoramic)
 $('#still').setAttribute('aria-pressed',still)
 hint.textContent=still?'Opening '+labels[name]+' render…':plan?'Drag to orbit · Scroll to zoom · Right-drag to pan':'Drag to look · Double-click floor or use WASD · Q / E down and up'
 if(panoramic){
  hint.textContent='Opening Blender panorama…'
  sphere.show(name).then(ok=>{
   if(ok){sphereReady=true;hint.textContent='Drag to look around · Scroll to zoom · Arrows to change rooms';draw()}
  }).catch(()=>{
   if(panoramic&&name===menu.value){setMode('live');hint.textContent='360° unavailable · Showing live 3D'}
  })
 }
 scene.children.forEach(o=>{
  if(o.isMesh||o.isGroup)o.visible=!plan||!(('RCY'.includes(o.name[0]))||(name==='Ground'&&o.name.startsWith('U')))
 })
 camera.position.copy(point(still||panoramic?pos:walkOrigin(name,pos)))
 controls.target.copy(point(target))
 fov()
 camera.rotation.order='YXZ'
 if(plan){camera.position.z+=.01;controls.update()}
 else camera.lookAt(controls.target)
 draw()
}
function step(delta){
 do{menu.selectedIndex=(menu.selectedIndex+delta+menu.length)%menu.length}
 while(panoramic&&!views[menu.value][2])
 selectView()
}
canvas.onpointerdown=e=>{
 if((loading&&!preview)||plan||still||!e.isPrimary||e.button!==0)return
 if(guiding)leave()
 walkTarget=null
 canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,e.pointerId]
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 if(drag?.[2]===e.pointerId)drag=null
}
canvas.onpointermove=e=>{
 if(!drag||drag[2]!==e.pointerId)return
 camera.rotation.y-=(e.clientX-drag[0])*.004
 camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-drag[1])*.004,-1.55,1.55)
 drag=[e.clientX,e.clientY,e.pointerId];draw()
}
const ray=new T.Raycaster()
function resumeWalk(){
 panoramic=false;sphere.cancel();sphereReady=false
 camera.position.copy(point(walkOrigin(menu.value,views[menu.value][0])))
 $('#pano').setAttribute('aria-pressed',false);$('#live').setAttribute('aria-pressed',true)
 depthButton.hidden=false;leave();reflectRoom(menu.value);fov();draw()
}
canvas.ondblclick=e=>{
 if(loading)return
 if(plan||still)return
 if(panoramic){resumeWalk();return}
 ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera)
 const hit=ray.intersectObjects(scene.children,true).find(h=>h.object.visible&&!h.object.material.transparent)
 if(!hit||hit.face.normal.y<.85||hit.distance>10)return
 const floor=hit.point.y
 const eye=1.56
 if(Math.abs(floor+eye-camera.position.y)>.78)return
 walkTarget=hit.point.clone();walkTarget.y=camera.position.y
}
let last=0
function frame(t){
 const dt=Math.max(0,Math.min(.09,(t-last)/1000));last=t
 updateShade(dt)
 if(roomLight.blend.value<1){
  roomLight.blend.value=Math.min(1,roomLight.blend.value+dt*2)
  draw()
 }
 if(guiding&&playing){
  elapsed=Math.min(duration,elapsed+dt);guideFrame()
  if(elapsed>=duration)play(false)
 }
 if(!plan&&!still&&!panoramic&&!guiding){
  old.copy(camera.position)
  if(keys.size||velocity.lengthSq()>.0001){
   walkTarget=null
   camera.getWorldDirection(forward);forward.y=0;forward.normalize()
   right.crossVectors(forward,camera.up)
   desired.copy(forward).multiplyScalar(keys.has('w')-keys.has('s')).addScaledVector(right,keys.has('d')-keys.has('a'))
   desired.y=keys.has('e')-keys.has('q')
   desired.normalize().multiplyScalar(1.36)
   velocity.lerp(desired,1-Math.exp(-dt*10))
   camera.position.addScaledVector(velocity,dt)
   draw()
  }
  if(walkTarget){
   walkTarget.y=camera.position.y
   const d=walkTarget.distanceTo(camera.position)
   if(d<.05)walkTarget=null
   else {camera.position.lerp(walkTarget,Math.min(1,dt*Math.min(1.45,d*4)/d));draw()}
  }
  if(!old.equals(camera.position)){
   // Keep vertical adjustments below ceilings and above slabs on the occupied level.
   const x=camera.position.x/.3048,y=-camera.position.z/.3048
   if(x>0&&x<45&&y>0&&y<45){
    const stair=x>11.5&&x<27.5&&y>33.4
    const atrium=x>17.5&&x<27.5&&y<17.5
    const upper=old.y>11.25*.3048
    const open=stair||atrium
    camera.position.y=T.MathUtils.clamp(camera.position.y,(upper&&!open?14:2.5)*.3048,(upper||open?20.2:8.7)*.3048)
   }
   collide(camera.position,old)
   let nearest=Infinity,space=menu.value
   for(const [id,[pos,,lens]] of Object.entries(views)){
    if(!lens)continue
    const dist=camera.position.distanceToSquared(point(pos))
    if(dist<nearest){nearest=dist;space=id}
   }
   // The reading stop shares the living room. Passing its eye point while
   // facing the TV or display must not send Reset or Render to the bookcase.
   if(space==='Library'){
    const facing=camera.getWorldDirection(new T.Vector3())
    const toShelves=point(views.Library[1]).sub(camera.position).normalize()
    if(facing.dot(toShelves)<.8)space='Living'
   }
   const here=suiteAt(camera.position)
   if(here)space=here
   const inSuite=['Studio','Wardrobe','Dressing','Ensuite'].includes(menu.value)
   if(here&&here!==menu.value)labelRoom(here)
   else if(!here&&!inSuite&&space!==menu.value&&nearest<1.1)labelRoom(space)
   else if(!here&&inSuite&&camera.position.x<27.5*.3048)labelRoom('Lounge')
   if(nearest<30)reflectRoom(space)
   if(walkTarget&&camera.position.distanceToSquared(old)<.0000001)walkTarget=null
   if(!keys.has('e')&&!keys.has('q')){
    stairs(camera.position)
    const x=camera.position.x/.3048,y=-camera.position.z/.3048
    if(x>0&&x<16.75&&y>=-1&&y<4&&Math.abs(camera.position.y/.3048-17.35)<1.2)
     camera.position.y=(16.6+T.MathUtils.clamp(1.5-.5*y,0,1.5))*.3048
   }
  }
 }
 if(!plan&&!still&&!panoramic&&doors(camera.position,dt))draw()
 if(dirty&&!still){
  if(panoramic&&sphereReady)sphere.render(renderer,camera)
  else if(shadows){
   composite??=ambient(renderer,scene,camera)
   composite.render()
  }else renderer.render(scene,camera)
  drawMap?.(camera,menu.value)
  dirty=false
 }
 requestAnimationFrame(frame)
}
const mode=new URLSearchParams(location.search)
const initial=mode.get('room')==='Workspace'?'Wardrobe':
 Object.hasOwn(labels,mode.get('room'))?mode.get('room'):'Arrival'
let preview=false,loading=true
const load=$('#load')
async function fetchScene(){
 if(typeof DecompressionStream==='function'){
  try{
   const response=await (window.houseScene ?? fetch('assets/scene-4f7ada4f6956953a.bin'))
   delete window.houseScene
   if(!response)throw Error('Scene unavailable')
   if(!response.ok)throw Error('Scene HTTP '+response.status)
   let loaded=0
   const stream=response.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
     loaded+=chunk.byteLength
     load.style.setProperty('--progress',Math.min(100,loaded/7475442*100)+'%')
     controller.enqueue(chunk)
    }
   })).pipeThrough(new DecompressionStream('gzip'))
   return unpack(await new Response(stream).arrayBuffer())
  }catch(error){console.warn('Using original GLB',error)}
 }
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
 const {scene:model}=await new GLTFLoader().loadAsync('HouseTour.glb')
 restoreNames(model)
 return model
}
// Start with the real full-resolution panorama at the requested stop. Keep
// the user's rotation when the walk model takes over.
async function previewRoom(data){
 const [pos,target,lens]=data[initial]
 if(!lens||mode.has('guide')||mode.has('render')||mode.has('360'))return
 if(!await sphere.show(initial)||!loading)return
 camera.rotation.order='YXZ'
 camera.position.copy(point(pos));camera.lookAt(point(target))
 camera.fov=T.MathUtils.clamp(2*Math.atan(18/lens/camera.aspect)*180/Math.PI,56,87)
 camera.updateProjectionMatrix()
 preview=true
 load.textContent='Drag to look around · Loading Walk'
 const repaint=()=>{
  if(!loading)return
  if(dirty){sphere.render(renderer,camera);dirty=false}
  requestAnimationFrame(repaint)
 }
 repaint()
 performance.mark('panorama-ready')
}
try{
 window.onresize=size
 const viewData=fetch('views.json').then(r=>r.json())
 const mapReady=locator(panel).catch(()=>null)
 viewData.then(previewRoom).catch(()=>{})
 const textures=new T.TextureLoader()
 const [data,model,texture]=await Promise.all([
  viewData,fetchScene(),
  textures.loadAsync('assets/lighting-9d68a138f0c8bb25.webp').catch(()=>textures.loadAsync('lighting.png'))
 ])
 load.textContent='Preparing rooms…'
 atlas=texture;atlas.flipY=false;atlas.generateMipmaps=false;atlas.minFilter=T.LinearFilter;atlas.needsUpdate=true
 assemble(model);views=data
 $('#map').disabled=true
 mapReady.then(map=>{
  drawMap=map
  if(map)$('#map').disabled=false
  else $('#map').title='Plan unavailable'
 })
 for(const button of suiteNav.querySelectorAll('[data-room]'))button.onclick=()=>{menu.value=button.dataset.room;selectView()}
 slider.max=duration
 $('#auto').onclick=()=>start();$('#end').onclick=leave;$('#play').onclick=toggle
 $('#map').onclick=mapToggle
 function seek(time){
  elapsed=time;play(false);guideFrame();doors(camera.position,0,true);doors(camera.position,2)
 }
 slider.oninput=()=>seek(Number(slider.value))
 $('#chapter').onclick=()=>seek(55.5)
 for(const [id,label] of Object.entries(labels))menu.add(new Option(label,id))
 menu.onchange=()=>{menu.blur();selectView()}
 $('#reset').onclick=selectView
 $('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1)
 for(const id of ['live','still','pano'])$('#'+id).onclick=()=>id==='live'&&panoramic?resumeWalk():setMode(id)
 window.onkeydown=e=>{
  if(e.target===menu||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='Space'&&guiding){e.preventDefault();if(!e.repeat)toggle();return}
  if(e.key==='Escape'&&guiding){leave();return}
  if(e.target===slider&&['ArrowLeft','ArrowRight'].includes(e.key))return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')step(e.key==='ArrowRight'?1:-1)
  if(!plan&&!still&&/^[wasdqe]$/i.test(e.key)){
   if(guiding)leave()
   if(panoramic)resumeWalk()
   keys.add(e.key.toLowerCase())
  }
 }
 window.onkeyup=e=>keys.delete(e.key.toLowerCase())
 window.onblur=()=>{drag=null;walkTarget=null;keys.clear();velocity.set(0,0,0);if(guiding)play(false)}
 loading=false
 const rotation=preview?camera.rotation.clone():null
 const previewFov=camera.fov
 menu.value=initial
 if(mode.has('360'))panoramic=true
 else if(mode.has('render'))still=true
 if(mode.has('guide'))start(mode.get('room')==='Studio'?52:0);else selectView()
 if(rotation){
  camera.rotation.copy(rotation)
  camera.fov=previewFov;camera.updateProjectionMatrix()
 }
 frame(performance.now());$('#load').remove();document.body.classList.add('ready')
}catch(e){loading=false;$('#load').textContent='Unable to open model. '+e.message;const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>location.reload();$('#load').append(retry);console.error(e)}
