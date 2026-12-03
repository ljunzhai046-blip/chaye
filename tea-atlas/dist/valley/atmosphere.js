import * as THREE from 'three';

// Trace the photographic ridgeline once so distant peaks occlude the sky effects.
function horizonTexture(image) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,1024,512);
  const pixels=ctx.getImageData(0,0,1024,512).data;
  const values=new Uint8Array(1024);
  for(let x=0;x<1024;x++){
    let best=0, edge=240;
    for(let y=212;y<252;y++){
      const i=(y*1024+x)*4;
      const drop=pixels[i-8192+1]-pixels[i+4096+1];
      if(drop>best){best=drop;edge=y;}
      if(drop>26)break;
    }
    values[x]=Math.round(255*(1-edge/512));
  }
  const map=new THREE.DataTexture(values,1024,1,THREE.RedFormat);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.wrapS=THREE.RepeatWrapping;map.needsUpdate=true;
  return map;
}

export function valleySky(panorama) {
  const uniforms={
    panorama:{value:panorama},ridge:{value:horizonTexture(panorama.image)},
    sunDir:{value:new THREE.Vector3()},moonDir:{value:new THREE.Vector3()},
    morning:{value:0},day:{value:1},twilight:{value:0},cover:{value:0},storm:{value:0},time:{value:0}
  };
  return new THREE.ShaderMaterial({uniforms,depthWrite:false,
    vertexShader:`
      varying vec2 tex; varying vec3 sight;
      void main(){
        tex=uv; vec4 world=modelMatrix*vec4(position,1.);
        sight=world.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec2 tex; varying vec3 sight;
      uniform sampler2D panorama,ridge;
      uniform vec3 sunDir,moonDir;
      uniform float morning,day,twilight,cover,storm,time;
      float hash(vec2 p){return fract(sin(dot(mod(p,277.),vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float fbm(vec2 p){
        mat2 m=mat2(1.67,1.12,-1.12,1.67);
        float v=0.,w=.52;
        for(int i=0;i<5;i++){v+=noise2(p)*w;p=m*p+13.2;w*=.49;}
        return v;
      }
      void main(){
        vec3 dir=normalize(sight),photo=texture2D(panorama,tex).rgb;
        float ridgeY=texture2D(ridge,vec2(tex.x,.5)).r;
        float skyMask=smoothstep(ridgeY-.0015,ridgeY+.002,tex.y);
        vec3 terrain=photo*mix(vec3(.13,.19,.32),vec3(.96),day)*(1.-.32*storm);
        vec3 col=terrain;
        if(skyMask>.001){
          float height=clamp(dir.y,0.,1.);
          vec3 night=mix(vec3(.024,.046,.080),vec3(.003,.009,.030),height);
          vec3 clear=mix(night,photo,day);
          float facing=pow(max(dot(dir,sunDir),0.),4.);
          float afterglow=twilight*(.2+.8*facing)*exp(-1.45*height)*(1.-cover);
          clear=mix(clear,vec3(.98,.28,.081),afterglow*.86);
          float sd=length(dir-sunDir), md=length(dir-moonDir);
          float clearView=pow(1.-cover,2.);
          float solar=1.-smoothstep(.014,.017,sd);
          vec3 sunlight=mix(vec3(1.,.35,.065),vec3(1.,.91,.68),smoothstep(.18,.65,sunDir.y));
          clear+=clearView*sunlight*(solar*4.+.48*exp(-sd*13.)+.18*exp(-sd*4.))*smoothstep(-.04,.15,sunDir.y);
          float lunar=1.-smoothstep(.014,.016,md);
          vec3 tangent=normalize(cross(moonDir,vec3(0.,1.,0.)));
          vec2 disc=vec2(dot(dir,tangent),dot(dir,cross(tangent,moonDir)))/.016;
          float terminator=clamp(.82*sqrt(max(0.,1.-dot(disc,disc)))+.48*disc.x,.07,1.);
          float maria=.52+.48*fbm(disc*3.+7.);
          clear+=clearView*vec3(.78,.85,1.)*(lunar*maria*terminator*2.+.15*exp(-md*35.))*(1.-day);
          vec3 ab=abs(dir);vec2 face;float tile;
          if(ab.x>ab.y && ab.x>ab.z){face=dir.yz/ab.x;tile=sign(dir.x);}
          else if(ab.y>ab.z){face=dir.zx/ab.y;tile=3.*sign(dir.y);}
          else{face=dir.xy/ab.z;tile=5.*sign(dir.z);}
          vec2 grid=face*120.+tile*73.;
          vec2 cell=floor(grid), offset=vec2(hash(cell+2.),hash(cell+63.))*.54+.23;
          float r=length(fract(grid)-offset);
          float stars=step(.972,hash(cell))*exp(-r*r*48.)*(.80+.20*sin(time*.65+hash(cell+7.)*80.));
          clear+=vec3(.83,.90,1.)*stars*(.65+1.4*hash(cell+37.))*clearView*(1.-day)*(1.-twilight);
          vec2 projected=dir.xz/(.24+max(dir.y,0.))*2.4+vec2(time*.007,time*.002);
          float shape=fbm(projected);
          float cloud=smoothstep(.59-cover*.40,.76-cover*.36,shape);
          cloud=mix(cloud,1.,cover*.91);
          float silver=smoothstep(.25,.76,shape);
          vec3 lit=mix(vec3(.34,.42,.50),vec3(.94,.94,.88),silver)*(1.-.49*storm);
          lit=mix(lit,vec3(.94,.49,.28),afterglow*.69);
          vec3 cloudColor=mix(vec3(.021,.033,.060)*(.5+silver),lit,day+twilight*(1.-day)*.26);
          col=mix(terrain,mix(clear,cloudColor,cloud),skyMask);
        }
        col=mix(col,vec3(.53,.65,.63),morning*.36*exp(-3.*max(dir.y,0.)));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// Camera-relative volume, world-anchored wrap and a roof mask keep rain outside open doors.
export function precipitation(scene,workshop) {
  const local=workshop.matrixWorld.clone().invert();
  const uniforms={time:{value:0},eye:{value:new THREE.Vector3()},invRoom:{value:local},
    flake:{value:0},ratio:{value:1},night:{value:0}};
  const seeds=new Float32Array(4800*3);
  for(let i=0;i<seeds.length;i++)seeds[i]=Math.random()*26;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform vec3 eye; uniform float time,flake,ratio; uniform mat4 invRoom;
      varying float alpha;
      void main(){
        vec3 p=position;
        p.y-=time*mix(9.,.85,flake);
        p.x+=time*mix(.8,.3,flake)+flake*.65*sin(time*.8+position.y);
        p.z+=flake*.33*sin(time*.6+position.x);
        p=eye+mod(p-eye+13.,26.)-13.;
        vec3 room=(invRoom*vec4(p,1.)).xyz;
        bool sheltered=abs(room.x)<4.74 && abs(room.z)<4.12 && room.y<4.56-.425*abs(room.z);
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(mix(140.,44.,flake)/max(.6,-mv.z),2.,mix(23.,11.,flake))*ratio;
        alpha=sheltered?0.:(1.-smoothstep(10.,13.,length(p-eye)))*smoothstep(.3,1.2,-mv.z);
      }`,
    fragmentShader:`
      varying float alpha; uniform float flake,night;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float streak=(1.-smoothstep(.04,.15,abs(q.x-.13*q.y)))*(1.-smoothstep(.25,.5,abs(q.y)));
        float snow=1.-smoothstep(.12,.48,length(q));
        float a=alpha*mix(streak*.74,snow*.88,flake);
        if(a<.015)discard;
        gl_FragColor=vec4(mix(vec3(.83,.90,.98),vec3(.49,.59,.71),night*.62),a);
        #include <colorspace_fragment>
      }`});
  const points=new THREE.Points(geo,material);
  points.frustumCulled=false;points.renderOrder=109;
  scene.add(points);
  return (mode,camera,time,night,ratio)=>{
    points.visible=mode==='rain'||mode==='snow';
    if(!points.visible)return;
    geo.setDrawRange(0,mode==='rain'?4800:3100);
    uniforms.eye.value.copy(camera.position);uniforms.time.value=time;
    uniforms.flake.value=Number(mode==='snow');uniforms.night.value=night;uniforms.ratio.value=ratio;
  };
}


