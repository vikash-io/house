// Run with Node 24+ from the repository root. No dependencies to install.
import {registerHooks} from 'node:module'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const base=new URL('../vendor/three/',import.meta.url)
registerHooks({resolve(name,ctx,next){
 if(name==='three')return {shortCircuit:true,url:new URL('build/three.module.js',base).href}
 return next(name,ctx)
}})
const T=await import('three')
const {GLTFLoader}=await import('../vendor/three/examples/jsm/loaders/GLTFLoader.js')
const {restoreNames}=await import('../suite.js')
const raw=readFileSync('HouseTour.glb')
const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
restoreNames(scene)
const digest=b=>createHash('sha256').update(b).digest('hex')
const materials=[],buffers=[],objects=[],ids=new Map(),data=[]
let size=0
function attribute(a){
 const bytes=Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength)
 const type=a.array.constructor.name
 const key=[type,a.itemSize,a.normalized,digest(bytes)].join(':')
 if(ids.has(key))return ids.get(key)
 const id=buffers.length
 ids.set(key,id)
 buffers.push([type,a.itemSize,a.normalized,size,a.array.length])
 const pad=(-bytes.length)&3
 data.push(bytes,Buffer.alloc(pad))
 size+=bytes.length+pad
 return id
}
const matIds=new Map()
for(const o of scene.children){
 assert(o.isMesh&&!o.children.length)
 const mat=o.material
 if(!matIds.has(mat)){
  const obj=mat.toJSON()
  delete obj.metadata
  obj.uuid='house-material-'+materials.length
  const restored=new T.MaterialLoader().parse(obj)
  const linear={}
  if(mat.ior!==undefined){obj.ior=mat.ior;restored.ior=mat.ior}
  for(const k of Object.keys(mat)){
   if(mat[k]?.isColor||mat[k]?.isVector2){linear[k]=mat[k].toArray();restored[k].fromArray(linear[k])}
   if(['uuid','version','_listeners'].includes(k))continue
   if(typeof mat[k]==='number'||typeof mat[k]==='boolean'||mat[k]?.isColor)
    assert.deepEqual(restored[k],mat[k],k+' '+mat.name)
  }
  matIds.set(mat,materials.length)
  materials.push([obj,linear])
 }
 const g=o.geometry
 const attrs=Object.entries(g.attributes).map(([k,a])=>[k,attribute(a)])
 const bounds=g.boundingBox
 objects.push([o.name,matIds.get(mat),o.position.toArray(),o.quaternion.toArray(),o.scale.toArray(),attribute(g.index),attrs,bounds?[...bounds.min.toArray(),...bounds.max.toArray()]:null])
}
const info=Buffer.from(JSON.stringify({materials,buffers,objects}))
const header=Buffer.alloc((info.length+7)&~3)
header.writeUInt32LE(info.length)
info.copy(header,4)
const full=Buffer.concat([header,...data])
// Group corresponding bytes of adjacent vertices. Modular subtraction
// preserves all bits of the original float and integer representations.
for(const [type,n,,offset,len] of buffers){
 const stride=globalThis[type].BYTES_PER_ELEMENT*n
 const start=header.length+offset
 const src=Buffer.from(full.subarray(start,start+len/n*stride))
 let at=start
 for(let k=0;k<stride;k++){
  let last=0
  for(let i=k;i<src.length;i+=stride){
   full[at++]=src[i]-last
   last=src[i]
  }
 }
}
const result=gzipSync(full,{level:9})
const {unpack}=await import('../scene.js')
const restored=unpack(full.buffer.slice(full.byteOffset,full.byteOffset+full.length))
assert.equal(restored.children.length,scene.children.length)
const compared=new Set()
for(const [i,o] of scene.children.entries()){
 const r=restored.children[i]
 assert.equal(r.name,o.name)
 assert.deepEqual(r.matrixWorld.elements,o.matrixWorld.elements)
 for(const k of Object.keys(o.geometry.attributes)){
  const a=o.geometry.attributes[k],b=r.geometry.attributes[k]
  assert.deepEqual(b.array,a.array)
  assert.equal(a.itemSize,b.itemSize)
  assert.equal(a.normalized,b.normalized)
 }
 assert.deepEqual(r.geometry.index.array,o.geometry.index.array)
 assert.deepEqual(r.geometry.boundingBox,o.geometry.boundingBox)
 assert.equal(r.material.type,o.material.type)
 if(compared.has(o.material))continue
 compared.add(o.material)
 for(const k of Object.keys(o.material)){
  if(['uuid','version','_listeners'].includes(k))continue
  if(k!=='userData')assert.deepEqual(r.material[k],o.material[k],k+' '+o.material.name)
 }
}
mkdirSync('assets',{recursive:true})
const file='assets/scene-'+digest(result).slice(0,16)+'.bin'
writeFileSync(file,result)
console.log({file,meshes:objects.length,materials:materials.length,unique:buffers.length,bytes:full.length,gzip:result.length})
