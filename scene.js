import * as T from 'three'

// Expand byte planes in place, using one scratch allocation per scene.
// Each attribute is shared read-only until assembly clones it for world transforms.
export function unpack(buffer){
 const length=new DataView(buffer).getUint32(0,true)
 const {materials,buffers,objects}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)))
 const start=(length+7)&~3
 const types={Uint8Array,Uint16Array,Uint32Array,Float32Array}
 let scratch=new Uint8Array(0)
 const arrays=buffers.map(([type,n,norm,off,len])=>{
  const a=new types[type](buffer,start+off,len)
  const bytes=new Uint8Array(buffer,a.byteOffset,a.byteLength)
  if(scratch.length<bytes.length)scratch=new Uint8Array(bytes.length)
  scratch.set(bytes)
  const stride=a.BYTES_PER_ELEMENT*n
  let j=0
  for(let k=0;k<stride;k++){
   let last=0
   for(let i=k;i<bytes.length;i+=stride)bytes[i]=last=(last+scratch[j++])&255
  }
  return new T.BufferAttribute(a,n,norm)
 })
 const loader=new T.MaterialLoader()
 const palette=materials.map(([settings,linear])=>{
  const m=loader.parse(settings)
  if(settings.ior!==undefined)m.ior=settings.ior
  for(const [k,c] of Object.entries(linear))m[k].fromArray(c)
  return m
 })
 const model=new T.Group()
 for(const [name,id,p,q,s,index,attrs,box] of objects){
  const geo=new T.BufferGeometry()
  for(const [k,i] of attrs)geo.setAttribute(k,arrays[i])
  geo.setIndex(arrays[index])
  if(box)geo.boundingBox=new T.Box3(new T.Vector3().fromArray(box),new T.Vector3().fromArray(box,3))
  const mesh=new T.Mesh(geo,palette[id])
  mesh.name=name
  mesh.position.fromArray(p);mesh.quaternion.fromArray(q);mesh.scale.fromArray(s)
  model.add(mesh)
 }
 model.updateMatrixWorld(true)
 return model
}
