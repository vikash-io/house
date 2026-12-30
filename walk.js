import * as T from 'three'

// Keep the handle, door leaf, inlay and bells together as one hinged assembly.
export function hinges(model,scene){
 const candidates=model.children.filter(o=>o.isMesh&&/^[GU]0/.test(o.name))
 const doors=candidates.filter(o=>/door/.test(o.name)).map(leaf=>{
  const bounds=new T.Box3().setFromObject(leaf),size=bounds.getSize(new T.Vector3())
  const pivot=new T.Group(),center=bounds.getCenter(new T.Vector3())
  const axis=size.x>size.z?'x':'z'
  const sign=leaf.name.includes('inner')?1:leaf.name.endsWith('001')?-1:1
  const offset=(axis==='x'?sign:-sign)*size[axis]/2
  pivot.position.copy(center);pivot.position[axis]-=offset
  pivot.name=leaf.name.slice(0,2)+' hinge'
  scene.add(pivot)
  const upper=leaf.name.startsWith('U0')
  const pocket=upper&&Math.abs(center.x/.3048-35)<.1&&Math.abs(-center.z/.3048-27.875)<.1
  const entry=upper&&axis==='z'
  return {pivot,center,axis,offset,angle:0,pocket,entry,home:pivot.position.x}
 })
 for(const part of candidates){
  if(!/door|Pull|Fluting|Temple bell/.test(part.name))continue
  const p=part.getWorldPosition(new T.Vector3())
  const door=doors.reduce((a,b)=>a.center.distanceToSquared(p)<b.center.distanceToSquared(p)?a:b)
  door.pivot.attach(part)
 }
 return (eye,dt,reset=false)=>{
  let changed=false
  for(const d of doors){
   const pivot=d.pivot,dx=eye.x-d.center.x,dz=eye.z-d.center.z
   const dist=Math.hypot(dx,dz)
   if(reset){d.angle=0;pivot.rotation.y=0;pivot.position.x=d.home;continue}
   if(d.pocket){
    const target=d.home-(dist<1.05&&Math.abs(eye.y-d.center.y)<1.21?.74:0)
    if(Math.abs(target-pivot.position.x)>.0001){
     pivot.position.x=T.MathUtils.damp(pivot.position.x,target,10,dt);changed=true
    }
    continue
   }
   if(dist<(d.entry?1.37:1.12)&&Math.abs(eye.y-d.center.y)<1.21&&!d.angle){
    d.angle=d.entry?-1.53:1.53*Math.sign((d.axis==='x'?dz:-dx)*d.offset||1)
   }else if(dist>1.7||Math.abs(eye.y-d.center.y)>1.6)d.angle=0
   if(Math.abs(d.angle-pivot.rotation.y)>.001){
    pivot.rotation.y=T.MathUtils.damp(pivot.rotation.y,d.angle,7,dt)
    changed=true
   }
  }
  return changed
 }
}

// Eye height follows the three flights and the two landings. Q/E remains free vertical control.
export function stairs(eye){
 const x=eye.x/.3048,y=-eye.z/.3048,z=eye.y/.3048
 if(x<11.5||x>27.5||y<33.4||y>44.25)return
 const rise=11.5/29
 let tread
 if(y>=40.25)tread=x<15?9:x>24?20:9+(x-15)*11/9
 else if(x<=15)tread=9*(y-33.65)/6.6
 else if(x>=24)tread=29-9*(y-33.65)/6.6
 else return
 const h=5.1+rise*T.MathUtils.clamp(tread,0,29)
 if(Math.abs(h-z)<1.45)eye.y=h*.3048
}
