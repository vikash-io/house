import * as T from 'three'
const ft=.3048
// time, eye XYZ, gaze XYZ in the model's survey coordinates, room
const frames=[
 [0,19.8,-35,5.35,20,0,9,'Arrival'],
 [5,20,-15,5.21,20,0,5.8],
 [9,20,-3,5.16,20,6,5],
 [11,20,2.4,5.14,22,12,8,'Foyer'],
 [13.7,20.8,6.7,5.14,23,13,16],
 [15.8,20.2,7,5.14,16,9,6],
 [19,13.15,7,5.15,5,7.2,3.7,'Living'],
 [21.4,12.75,10,5.15,6,9.7,4],
 [24.6,12.85,16.9,5.15,7,18,4.3],
 [27.5,13.4,20.8,5.15,18,28,4.7,'Dining'],
 [31,13,26.4,5.15,19.5,28.6,4],
 [33,12.9,29.8,5.15,18,33,4.6],
 [35,13.1,31.8,5.1,13.25,39,6.4,'Stairs'],
 [36,13.25,33.65,5.1,13.25,41,7],
 [39.5,13.25,40.25,8.67,16,43,9],
 [40.6,13.5,42,8.67,19,42.4,10.2],
 [41.5,15,42.25,8.67,21,42.25,10.1],
 [45,24,42.25,13.03,27,40,13.3],
 [46,25.7,42,13.03,25.7,36,14],
 [47,25.75,40.25,13.03,25.75,34,15.1],
 [50.5,25.75,33.65,16.6,24,27,16],
 [52,25.5,30.7,16.6,31,30.5,16.2,'Lounge'],
 [53.4,28.6,30.54,16.6,36,31.4,16.3,'Studio'],
 [55.5,32.41,31.93,16.18,39.18,37.68,15.79],
 [57.3,32.41,31.93,16.18,39.18,37.68,15.79],
 [59,31.42,36.93,16.21,35.73,43.03,15.79,'Wardrobe'],
 [61,34.6,32.12,16.38,35,27,15.8,'Studio'],
 [63,35,27.7,16.3,34.9,24,15.8,'Dressing'],
 [64.1,35.42,26.35,16.23,31,24.22,15.55],
 [65.9,35.42,26.35,16.23,31,24.22,15.55],
 [68,35.75,26.31,16.23,40,23.6,15.52],
 [69.4,37.82,26.46,16.23,40.25,23.45,15.47,'Ensuite'],
 [71.4,39.71,26.28,16.3,42.8,23.7,15.4],
 [73,39.3,26.24,16.3,37.45,23.5,15.88],
 [75,35.46,26.18,16.4,35,30.5,16,'Dressing'],
 [77,35,30.05,16.6,35,37,16,'Studio'],
 [78.5,33.55,31.4,16.6,28,30.55,16.3],
 [81,27.44,30.57,16.6,24,30,16.3,'Lounge'],
 [82.4,25.12,30.35,16.6,20,28,16],
 [85.0,24.05,28.75,16.6,18,27.5,15.4,'Lounge'],
 [88.0,22.95,23.5,16.6,17,26,15.2],
 [91.0,20.3,20.55,16.6,21,13,15],
 [93.0,21,19.35,16.6,22.3,9,12],
 [94.7,19,22.95,16.6,15.8,23.7,16.3],
 [96.0,15.95,23.42,16.6,14.3,22.3,16.1],
 [97.0,14.34,22.94,16.6,14.3,18,16.2],
 [98.25,14.3,20.2,16.6,14.27,16,16.25],
 [99.7,14.1,16.05,16.6,14.2,10,16.2],
 [103.0,13.8,5,16.6,14,-5,16.6,'Terrace'],
 [105.0,14,0,18.1,17,-6,17.1],
 [107.8,14.4,-6,18.1,24,-7,17.1],
 [111.0,18,-10.5,18.1,21,-4,17.3],
 [115.0,18.6,-11.8,18.1,10,-4,17.6]
]
let room,yaw=0
const nodes=frames.map(([time,x,y,z,X,Y,Z,label],i)=>{
 room=label||room
 let angle=Math.atan2(x-X,Y-y)
 if(i) angle+=Math.round((yaw-angle)/(2*Math.PI))*2*Math.PI
 yaw=angle
 return {time,p:new T.Vector3(x,z,-y).multiplyScalar(ft),yaw,pitch:Math.atan2(Z-z,Math.hypot(X-x,Y-y)),room}
})
const path=new T.CatmullRomCurve3(nodes.map(k=>k.p),false,'catmullrom',.33)
export const duration=nodes.at(-1).time
export function guide(camera,t){
 let i=0
 while(i<nodes.length-2&&nodes[i+1].time<=t)i++
 const a=nodes[i],b=nodes[i+1],u=T.MathUtils.clamp((t-a.time)/(b.time-a.time),0,1)
 path.getPoint((i+u)/(nodes.length-1),camera.position)
 const v=u*u*(3-2*u)
 camera.rotation.set(T.MathUtils.lerp(a.pitch,b.pitch,v),T.MathUtils.lerp(a.yaw,b.yaw,v),0,'YXZ')
 return a.room
}

// Keep a shoulder-width clearance from walls and major fixed furniture.
// Openings and moving door panels are excluded so doors can swing freely.
export function barriers(model){
 const boxes=[]
 model.traverse(o=>{
  if(!o.isMesh)return
  const [layer,label='']=(o.userData.name||o.name).split(' | ')
  const structural=/^[GU]0|^S0/.test(layer)&&!/Tread|Riser|Landing|First floor|House|Portico|door|Fluting|Pull|Temple bell|Handrail|Terrace step|Raised terrace/.test(label)
  const suite=layer.includes('Atelier')&&/Wet partition|Channel|Screen|Seat|WC|Pouffe|Bedside|Dressing ledge|Cubbies|Counter|Curtain|Blackout|Sheer|Window ledge|Upholstered rail|Back|Planter|Sliding front/.test(label)
  if(!structural&&!suite&&!/Recess|Handwash|Crockery case|Wardrobe|TV backing|Headwall|Refrigerator|Tall unit|Base unit|Wall cabinet|Mandir|Altar|Plinth|Mattress|Dining top|Boundary|Pier$|Parapet|parapet|BBQ base|Soffit|Pearl saloon|Scooter$|Console|Sideboard|Desk|Floating vanity/.test(label))return
  const b=new T.Box3().setFromObject(o)
  b.min.x-=.17;b.max.x+=.17;b.min.z-=.17;b.max.z+=.17
  boxes.push(b)
 })
 return (p,old)=>{
  for(const {min,max} of boxes){
   if(p.y<min.y-.11||p.y>max.y+1.24||p.x<=min.x||p.x>=max.x||p.z<=min.z||p.z>=max.z)continue
   if(old.x<=min.x||old.x>=max.x)p.x=old.x
   else if(old.z<=min.z||old.z>=max.z)p.z=old.z
  }
 }
}
