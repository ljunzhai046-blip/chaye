import { addStoneLamp } from './hillside-path.js';
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function addNightLights(scene, workshop, footpath, hillside, paving, terraceLamps) {
  const paper = new THREE.MeshStandardMaterial({color:0xe9cfa2, emissive:0xffb65b, roughness:.95});
  const frame = new THREE.MeshStandardMaterial({color:0x604832, roughness:.94});
  const plinth = new THREE.MeshStandardMaterial({color:0x686c60, roughness:1});
  const batches = new Map();
  const lights = [];
  const banks = [];
  function block(pos, material, x,y,z,w,h,d) {
    const part = new THREE.BoxGeometry(w,h,d);
    part.translate(pos.x+x,pos.y+y,pos.z+z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(part);
  }
  function lantern(pos, hanging) {
    // Position marks the centre of the paper shade.
    block(pos,paper,0,0,0,.215,.29,.215);
    for (const x of [-.117,.117]) for (const z of [-.117,.117])
      block(pos,frame,x,0,z,.027,.33,.027);
    for(const y of [-.17,.17]) block(pos,frame,0,y,0,.29,.045,.29);
    if(hanging) block(pos,frame,0,.31,0,.025,.26,.025);
    else {
      block(pos,frame,0,-.37,0,.105,.39,.105);
      block(pos,plinth,0,-.61,0,.3,.14,.3);
    }
    const light=new THREE.PointLight(0xffbd72,0,hanging?6.2:5);
    light.position.copy(pos);
    // Keep the emitter outside the housing for direct light on paving and plaster.
    light.position.y-=.18;
    scene.add(light);
    lights.push({light,power:hanging?13:8});
  }
  for(const [x,y,z] of [[4.46,2.59,2.14],[-2.91,2.59,-3.79],[.3,3.91,0]])
    lantern(workshop.localToWorld(new THREE.Vector3(x,y,z)),true);

  function alongPath(mesh, indices) {
    const coords=mesh.geometry.attributes.position;
    for(const i of indices) {
      const edge=mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(coords,i));
      const other=mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(coords,i^1));
      const outward=edge.clone().sub(other).setY(0).normalize();
      const lamp=edge.clone().addScaledVector(outward,-.09);
      lamp.y+=.65;
      lantern(lamp,false);
      banks.push(edge.clone().addScaledVector(outward,.8));
    }
  }
  const streamLight=new THREE.PointLight(0xffbc6d,0,5.8);
  streamLight.position.copy(addStoneLamp(scene,paper,paving));
  scene.add(streamLight);lights.push({light:streamLight,power:10});
  for(const base of terraceLamps) lantern(base.clone().add(new THREE.Vector3(0,.67,0)),false);
  alongPath(footpath,[3,8,14,19,24]);
  alongPath(hillside,[12,27,42]);
  for(const [material,parts] of batches) {
    scene.add(new THREE.Mesh(mergeGeometries(parts),material));
    parts.forEach(p=>p.dispose());
  }
  const positions=[], phases=[];
  for(let i=0;i<banks.length*6;i++){
    const bank=banks[i%banks.length], angle=i*2.39996;
    const radius=.4+(i*17%31)/16;
    positions.push(bank.x+radius*Math.cos(angle),bank.y+.45+(i*13%29)/24,bank.z+radius*Math.sin(angle));
    phases.push(i*1.73);
  }
  const cloud=new THREE.BufferGeometry();
  cloud.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  cloud.setAttribute('phase',new THREE.Float32BufferAttribute(phases,1));
  const uniforms={uTime:{value:0},uLevel:{value:0},pixelRatio:{value:1}};
  const glow=new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute float phase; uniform float uTime, pixelRatio; varying float pulse;
      void main(){
        float t=uTime*.53+phase;
        vec3 p=position+vec3(.31*sin(t),.19*sin(t*.81+phase),.27*cos(t*.72));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(52./max(1.,-mv.z),2.,13.)*pixelRatio;
        pulse=.12+.88*pow(.5+.5*sin(t*1.6+phase),2.);
      }`,
    fragmentShader:`
      varying float pulse; uniform float uLevel;
      void main(){
        float r=length(2.*gl_PointCoord-1.);
        float core=1.-smoothstep(.04,.36,r);
        float halo=pow(max(0.,1.-r),2.);
        gl_FragColor=vec4(mix(vec3(.65,.92,.20),vec3(1.,1.,.66),core), (core+.42*halo)*pulse*uLevel);
        #include <colorspace_fragment>
      }`
  });
  const flies=new THREE.Points(cloud,glow);
  flies.renderOrder=110;
  scene.add(flies);
  return (night,time,ratio)=>{
    const level=THREE.MathUtils.smoothstep(night,.03,.92);
    paper.emissiveIntensity=level*2.1;
    for(const {light,power} of lights) light.intensity=level*power;
    flies.visible=level>.005;
    uniforms.uTime.value=time;
    uniforms.uLevel.value=level;
    uniforms.pixelRatio.value=ratio;
  };
}


