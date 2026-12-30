import {revised} from './suite.js'
import * as T from 'three'
const probe=name=>(['Living','Dining','Lounge','Stairs','Foyer','Suite','Kitchen','Library'].includes(name)?'./house/':revised(name)?'./suite/':'./panoramas/')+name+'.jpg'

// A full equirectangular Cycles render, with its centre facing Blender +Y.
export function panoramas(){
 const scene=new T.Scene(),loader=new T.TextureLoader()
 const sphere=new T.SphereGeometry(30,96,64)
 sphere.scale(-1,1,1)
 const shell=new T.Mesh(sphere,new T.MeshBasicMaterial({toneMapped:false}))
 shell.rotation.y=-Math.PI/2
 scene.add(shell)
 let version=0
 return {
  scene,
  async show(name){
   const id=++version
   const texture=await loader.loadAsync(probe(name))
   if(id!==version){texture.dispose();return false}
   texture.colorSpace=T.SRGBColorSpace
   texture.wrapS=T.RepeatWrapping
   shell.material.map?.dispose()
   shell.material.map=texture;shell.material.needsUpdate=true
   return true
  },
  cancel(){version++},
  render(renderer,camera){
   shell.position.copy(camera.position)
   renderer.render(scene,camera)
  }
 }
}

export async function locator(el){
 const lines=await fetch('map.json').then(r=>r.json())
 const map=el.querySelector('canvas'),ctx=map.getContext('2d')
 const paths=lines.map(floor=>{
  const path=new Path2D()
  for(const [a,b,c,d] of floor){path.moveTo(a,b);path.lineTo(c,d)}
  return path
 })
 const heading=new T.Vector3()
 const title=el.querySelector('span')
 return (camera,room)=>{
  if(el.hidden)return
  const p=camera.position,x=p.x/.3048,y=-p.z/.3048
  const upper=room==='Upper'||(room!=='Ground'&&p.y>12*.3048&&y>=-15)
  const outside=y<-15
  title.textContent=outside?'Approach':upper?'First floor':'Ground floor'
  ctx.resetTransform();ctx.clearRect(0,0,map.width,map.height)
  ctx.translate(100,194);ctx.scale(4,-4);ctx.translate(-22.5,0)
  ctx.strokeStyle='#e1e6d9';ctx.lineWidth=.18
  ctx.stroke(paths[+upper])
  if(upper){
   ctx.fillStyle='#ffca7024';ctx.fillRect(28.25,22.5,16,21.75)
   ctx.lineWidth=.25;ctx.strokeStyle='#f6ca87'
   ctx.strokeRect(28.25,22.5,16,21.75)
   // Show the proposed screen and divider over the reference linework.
   ctx.beginPath();ctx.moveTo(36.25,22.5);ctx.lineTo(36.25,25)
   ctx.moveTo(41.22,22.5);ctx.lineTo(41.22,24.93);ctx.stroke()
   ctx.fillStyle='#ffca7040'
   for(const rect of [[32+7/12,44.25-25/12,5,25/12],[36.31,33.04,7.06,6.42],[28.25,22.5,6,2]]){
    ctx.fillRect(...rect);ctx.strokeRect(...rect)
   }
  }
  if(['Ground','Upper'].includes(room))return
  camera.getWorldDirection(heading)
  ctx.translate(Math.min(46,Math.max(-1,x)),Math.min(46,Math.max(-15,y)))
  ctx.rotate(Math.atan2(-heading.z,heading.x))
  ctx.fillStyle='#ffca70a0';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,8,-.55,.55);ctx.fill()
  ctx.fillStyle='#ffc26a';ctx.strokeStyle='#1d2925';ctx.lineWidth=.55
  ctx.beginPath();ctx.arc(0,0,1.56,0,2*Math.PI);ctx.fill();ctx.stroke()
 }
}

// Filtered local reflections for polished surfaces. Use the nearest named room
// probe and blend between two small textures, independent of the 360 camera.
export function reflectionProbe(uniform,redraw){
 const loader=new T.ImageLoader()
 let requested='',generation=0
 return name=>{
  if(name===requested||['Upper','Ground'].includes(name))return
  requested=name
  const token=++generation
  loader.load(probe(name),image=>{
   if(token!==generation)return
   const canvas=document.createElement('canvas')
   canvas.width=512;canvas.height=256
   const ctx=canvas.getContext('2d')
   ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,512,256)
   const texture=new T.CanvasTexture(canvas)
   texture.colorSpace=T.SRGBColorSpace;texture.wrapS=T.RepeatWrapping
   uniform.previous.value?.dispose()
   uniform.previous.value=uniform.current.value
   uniform.current.value=texture
   uniform.blend.value=uniform.previous.value?0:1
   redraw()
  },undefined,()=>{setTimeout(()=>{if(token===generation)requested=''},4000)})
 }
}
