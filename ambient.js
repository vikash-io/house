// Screen-space shadows pick up small objects and moving door leaves.
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
export function ambient(renderer,scene,camera){
 const composer=new EffectComposer(renderer)
 composer.setPixelRatio(Math.min(devicePixelRatio,1.5))
 composer.renderTarget1.samples=composer.renderTarget2.samples=2
 const ao=new GTAOPass(scene,camera,innerWidth,innerHeight)
 ao.updateGtaoMaterial({radius:.32,thickness:.12,samples:16,distanceFallOff:.9,scale:1.25})
 ao.blendIntensity=.56
 composer.addPass(new RenderPass(scene,camera))
 composer.addPass(ao)
 // Match the medium-high contrast AgX look and soften single-pixel edges
 // in the existing output pass. No extra render of the house is needed.
 const output=new OutputPass()
 output.uniforms.invResolution={value:[1/innerWidth,1/innerHeight]}
 output.setSize=(w,h)=>{output.uniforms.invResolution.value=[1/w,1/h]}
 output.material.fragmentShader=output.material.fragmentShader
 .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform vec2 invResolution;')
 .replace('// tone mapping',`
   vec2 pixel=.79*invResolution;
   vec3 a=texture2D(tDiffuse,vUv+pixel).rgb;
   vec3 b=texture2D(tDiffuse,vUv-pixel).rgb;
   vec3 c=texture2D(tDiffuse,vUv+vec2(pixel.x,-pixel.y)).rgb;
   vec3 d=texture2D(tDiffuse,vUv+vec2(-pixel.x,pixel.y)).rgb;
   vec3 mean=.25*(a+b+c+d);
   float delta=length(mean-gl_FragColor.rgb);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,mean,.035+.18*smoothstep(.035,.38,delta));
   gl_FragColor.rgb+=max(mean-1.25,vec3(0.))*.052;
 `)
 .replace('// color space',`
   vec3 film=max(gl_FragColor.rgb,vec3(0.));
   float light=dot(film,vec3(.2126,.7152,.0722));
   film=mix(vec3(light),film,1.09);
   gl_FragColor.rgb=clamp(film+.26*film*(1.-film)*(film-.32)*3.,0.,1.);
 `)
 composer.addPass(output)
 return composer
}
