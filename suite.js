// Three.js sanitizes spaces and periods, so use the embedded Blender labels.
export function restoreNames(model){
 model.traverse(o=>{if(o.userData.name)o.name=o.userData.name})
 model.updateMatrixWorld(true)
}
export const revised=name=>['Upper','Studio','Wardrobe','Dressing','Ensuite','Lounge','Suite','Stairs'].includes(name)
export function suiteAt(p){
 const x=p.x/.3048,y=-p.z/.3048,z=p.y/.3048
 if(z<11.5||z>22.5||x<28.25||x>44.25||y<22.5||y>44.25)return
 if(y<27.88)return x<36.25?'Dressing':'Ensuite'
 return y>40&&x<37.7?'Wardrobe':'Studio'
}

// Original still and sphere origins stay fixed. Walk needs space behind the eye.
const walkOrigins={
 Shrine:[19.7,37.17,4.4],Kitchen:[7.68,32.16,5.05],Bath:[37.26,26.05,5.22],
 Parents:[31.34,41.44,5.05],Guest:[31.3,13.36,4.94],
 Dining:[14,19.73,5.35],Stairs:[25.76,31.72,16.6],Ensuite:[37.62,26.31,16.22]
}
export const walkOrigin=(name,pos)=>walkOrigins[name]||pos
