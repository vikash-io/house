import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

export function daylight(scene,renderer){
 renderer.toneMapping=T.AgXToneMapping
 renderer.toneMappingExposure=1.10
 const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(room,.04).texture
 room.dispose();pmrem.dispose()
 // Sky in linear radiance, matched to the three sky stops in panorama.py.
 const sky=new Float32Array(128*64*4)
 for(let y=0;y<64;y++){
  const h=Math.sin(Math.PI*((y+.5)/64-.5))
  const c=new T.Color(1.25,1.38,1.54).lerp(new T.Color(.53,.85,1.32),T.MathUtils.clamp(h/.35,0,1))
  if(h>.35)c.lerp(new T.Color(.19,.46,.91),(h-.35)/.65)
  for(let x=0;x<128;x++)sky.set([c.r*.63,c.g*.63,c.b*.63,1],4*(128*y+x))
 }
 const background=new T.DataTexture(sky,128,64,T.RGBAFormat,T.FloatType)
 background.mapping=T.EquirectangularReflectionMapping
 background.needsUpdate=true
 scene.background=background
 scene.environmentIntensity=.24
 const sun=new T.DirectionalLight(0xffe4c3,1.6)
 sun.position.set(-6,10,7)
 scene.add(sun,new T.HemisphereLight(0xfff7ee,0xf9d4b2,1.35))
 scene.fog=new T.FogExp2(0xafc9dd,.004)
}

export const roomLight={shade:{value:0},current:{value:null},previous:{value:null},blend:{value:1}}
const surfaceGLSL=`
varying vec3 vHouse;
centroid varying vec2 vAtlas;
uniform sampler2D houseIrradiance;
uniform float finish;
uniform sampler2D roomLight, previousRoom;
uniform float blendRoom;
uniform float polish,shadeLevel;
float hashHouse(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hashHouse(i),hashHouse(i+vec2(1,0)),f.x),
 mix(hashHouse(i+vec2(0,1)),hashHouse(i+vec2(1)),f.x),f.y);
}
float cloud(vec2 p){
 return .52*grain(p)+.27*grain(p*2.13)+.14*grain(p*4.31)+.07*grain(p*8.67);
}
vec3 finishSurface(vec3 base){
 vec3 n=abs(normalize(cross(dFdx(vHouse),dFdy(vHouse))));
 vec2 p=n.y>.7?vHouse.xz:vec2(n.x>n.z?vHouse.z:vHouse.x,vHouse.y);
 if(finish==1.){
  float bend=.025*cloud(p*vec2(5.,1.7))+.006*sin(p.y*4.5);
  float g=cloud(vec2((p.x+bend)*68.,p.y*3.2));
  float line=grain(vec2((p.x+bend)*196.,p.y*7.));
  return base*mix(vec3(.46,.42,.40),vec3(1.08,1.05,1.02),.76*g+.24*line);
 }
 if(finish==2.||finish==3.){
  vec2 stone=p*1.63;
  float veins=abs(cloud(stone+cloud(stone*1.35)*.55)-.44);
  float vein=1.-smoothstep(.002,.019+fwidth(veins),veins);
  float joint=0.;
  if(finish==3.&&n.y>.7){
   vec2 d=abs(fract(p/.9+.5)-.5)*.9;
   joint=1.-smoothstep(.0008,.0018+fwidth(p.x)+fwidth(p.y),min(d.x,d.y));
  }
  return base*(.84+.22*cloud(stone*.73)-vein*.16-joint*.18);
 }
 if(finish==4.){
  float weave=sin(1800.*p.x)*sin(1800.*p.y);
  return base*(.86+.21*grain(p*243.)+.065*weave*(1.-smoothstep(.0003,.002,fwidth(p.x)+fwidth(p.y))));
 }
 if(finish==5.)return base*(.72+.44*cloud(p*10.));
 if(finish==7.)return base*(.79+.32*cloud(p*vec2(2.,5.))+.09*grain(p*122.));
 if(finish==6.)return base*(.93+.11*grain(p*97.));
 return base;
}
`
const types={pewter:4,umberWeave:4,oatmeal:4,graphiteLinen:4,tweed:4,velvet:4,night:4,smokePlaster:6,plaster:6,mistStone:7,inkStone:7,slipStone:7,walnut:1,oak:1,teak:1,marble:2,floor:3,linen:4,moss:4,clay:4,rug:4,sand:4,graphite:4,stone:5,grass:5,leaf:5,olive:5,forest:5,lime:6,celadon:6,basalt:5}
export function surface(mat,atlas){
 const name=mat.name
 if(mat.userData.enhanced)return
 mat.userData.enhanced=true
 if(mat.transparent){mat.depthWrite=false;mat.opacity=({voile:.31,tint:.29})[name]||.16;mat.roughness=name==='voile'?.85:.12}
 if(name==='floor'||name==='marble')mat.roughness=.31
 if(name==='celadon')mat.roughness=.24
 if(types[name]===4)mat.roughness=.86
 if(types[name]===1)mat.roughness=.41
 if(name==='mirror'||name==='steel'||name==='brass')mat.envMapIntensity=.95
 mat.onBeforeCompile=shader=>{
  shader.uniforms.shadeLevel=roomLight.shade
  shader.uniforms.roomLight=roomLight.current
  shader.uniforms.previousRoom=roomLight.previous
  shader.uniforms.blendRoom=roomLight.blend
  shader.uniforms.polish={value:({blackTap:.065,agedBronze:.19,tint:.12,smoked:.21,graphiteTrim:.09,basalt:.052,celadon:.12,mirror:.88,steel:.34,glass:.38,tv:.043,brass:.23,bronze:.17,marble:.044,floor:.038,teak:.016,oak:.012,walnut:.017})[name]||0}
  shader.uniforms.houseIrradiance={value:atlas}
  shader.uniforms.finish={value:types[name]||0}
  shader.vertexShader='varying vec3 vHouse; centroid varying vec2 vAtlas;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vHouse=position; vAtlas=uv;')
  // Keep interpolation inside the covered triangle on narrow bevels under MSAA.
  shader.vertexShader=shader.vertexShader.replace('#include <color_pars_vertex>',T.ShaderChunk.color_pars_vertex.replace('varying vec4 vColor','centroid varying vec4 vColor'))
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_pars_fragment>',T.ShaderChunk.color_pars_fragment.replace('varying vec4 vColor','centroid varying vec4 vColor'))
  shader.fragmentShader=surfaceGLSL+shader.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=finishSurface(diffuseColor.rgb);')
   .replace('#include <transmission_fragment>',`
   // COLOR_0 stores square-rooted irradiance, independent of albedo.
   #ifdef USE_COLOR
    vec3 bounce=clamp(4.*vColor.rgb*vColor.rgb,0.,3.);
    if(finish==4.)bounce=.72*bounce+vec3(.20,.165,.13);
    totalDiffuse=diffuseColor.rgb*(bounce+.022)*(1.-metalnessFactor);
    totalSpecular*=clamp(dot(bounce,vec3(.25,.5,.25)),.12,1.);
   #endif
   if(vAtlas.x>.0001){
    vec3 lightSample=texture2D(houseIrradiance,vAtlas).rgb;
    vec3 energy=lightSample*lightSample*4.;
    totalDiffuse=diffuseColor.rgb*(energy+.014)*(1.-metalnessFactor);
   }
   // The original atlas includes shadows from removed furniture. Reconstruct
   // the broad wall wash here, blending the new mesh bake with local fill.
   vec3 feet=vec3(vHouse.x,-vHouse.z,vHouse.y)/.3048;
   if(vAtlas.x<-.5){
    vec3 light=vec3(.88,.75,.62);
    if(feet.y<18.){
     float ceiling=feet.y<12.15?(feet.z<4.64?4.64:feet.z<6.62?6.62:8.38):
       feet.y<15.03?(feet.z<5.91?5.91:8.38):(feet.z<4.85?4.85:feet.z<6.65?6.65:8.38);
     float depth=smoothstep(15.,16.4,feet.x);
     float wash=exp(-1.3*abs(ceiling-feet.z));
     vec3 n=normalize(transformDirectionByInverseViewMatrix(normal,viewMatrix));
     float side=max(0.,dot(n,normalize(vec3(-.72,.74,.38))));
     float down=max(0.,dot(n,normalize(vec3(15.29-feet.x,max(.06,ceiling-feet.z),.04))));
     light=vec3(.68,.56,.46)*(1.-.6*depth)*(.36+.85*side)+vec3(.95,.66,.36)*wash*(.24+.95*down);
    }
    totalDiffuse=diffuseColor.rgb*light*(1.-metalnessFactor);
    totalSpecular*=.42;
   }
   if(feet.z>11.49&&feet.z<22.51&&feet.x>28.22&&feet.x<44.28&&feet.y>22.47&&feet.y<44.28){
    vec3 n=normalize(transformDirectionByInverseViewMatrix(normal,viewMatrix));
    float h=feet.z-11.5;
    vec3 fill=vec3(.84,.715,.595)*(.84+.16*n.y+.12*smoothstep(0.,5.,h));
    if(feet.y>28.2){
     fill*=.76-.23*shadeLevel;
     fill+=vec3(.31,.19,.09)*exp(-abs(h-10.15)*1.65);
     float panels=exp(-pow(abs(feet.x-44.)*.82,2.));
     fill+=vec3(.36,.23,.13)*panels*exp(-abs(h-7.6)*.57);
     vec3 lamp=feet.y<36.25?vec3(42.95,32.58,15.52):vec3(42.95,40.59,16.23);
     vec3 delta=feet-lamp;
     fill+=vec3(1.15,.73,.36)/(1.+dot(delta,delta)*.72);
     float sky=exp(-.085*dot(feet.xy-vec2(44.,30.5),feet.xy-vec2(44.,30.5)))+
               exp(-.085*dot(feet.xy-vec2(30.,44.),feet.xy-vec2(30.,44.)));
     fill+=vec3(.36,.39,.43)*sky*(1.-shadeLevel);
     fill+=vec3(.38,.28,.18)*exp(-abs(h-8.)*1.45)*smoothstep(42.,44.,feet.x);
    }else{
     float light=length(vec2(feet.x-37.48,h-4.87));
     float rim=abs(light-1.09)+abs(feet.y-22.57);
     fill+=vec3(.92,.66,.35)*exp(-rim*1.48);
     fill+=vec3(.17,.13,.085)*smoothstep(1.,5.,h);
    }
    if(vAtlas.x>.0001){
     totalDiffuse=diffuseColor.rgb*fill*(1.-metalnessFactor);
    }
    #ifdef USE_COLOR
     if(vAtlas.x<.0001){
      vec3 lit=mix(fill,clamp(bounce,.1,1.65),.29);
      totalDiffuse=diffuseColor.rgb*lit*(1.-metalnessFactor);
      totalSpecular*=.55;
     }
    #endif
   }
   if(polish>0.){
    vec3 viewRay=normalize(vViewPosition);
    vec3 bounced=transformDirectionByInverseViewMatrix(reflect(-viewRay,normal),viewMatrix);
    vec2 coords=vec2(.5+atan(bounced.x,-bounced.z)*.159154943,.5+asin(clamp(bounced.y,-1.,1.))*.318309886);
    vec3 reflection=textureLod(roomLight,coords,roughnessFactor*9.).rgb;
    if(blendRoom<1.)reflection=mix(textureLod(previousRoom,coords,roughnessFactor*9.).rgb,reflection,blendRoom);
    float glancing=pow(max(0.,1.-abs(dot(viewRay,normal))),4.);
    totalSpecular=totalSpecular*(1.-polish)+reflection*polish*1.4*(1.+glancing*1.8);
   }
   totalSpecular=clamp(totalSpecular,0.,2.);
   totalDiffuse=clamp(totalDiffuse,0.,4.);
   #include <transmission_fragment>`)
   .replace('#include <colorspace_fragment>','gl_FragColor.rgb=max(vec3(0.),(gl_FragColor.rgb-.13)*1.035+.13);\n#include <colorspace_fragment>')
 }
}
