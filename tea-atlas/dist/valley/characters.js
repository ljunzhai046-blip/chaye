import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';

const point = (x,y,z) => new THREE.Vector3(x,y,z);
const location = bone => bone.getWorldPosition(new THREE.Vector3());

// Aim a bone in character-stage coordinates while retaining its original twist.
function aim(bone, child, target) {
  const origin = location(bone);
  const from = location(child).sub(origin).normalize();
  const to = target.clone().sub(origin).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(from,to);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}

function musicianPose(model) {
  const stage = new THREE.Group();
  stage.add(model);
  model.rotation.y = Math.PI/2;
  model.scale.setScalar(1.74);
  model.position.set(0,-.36,.54);
  const arms = [];
  for (const [prefix,sign] of [['L',-1],['R',1]]) {
    const bone = name => model.getObjectByName(prefix+'_'+name);
    const thigh=bone('Thigh'), knee=bone('Calf'), ankle=bone('Foot');
    const hip=location(thigh);
    aim(thigh,knee,hip.clone().add(point(sign*.055,-.09,-.39)));
    aim(knee,ankle,location(knee).add(point(0,-.43,.08)));
    aim(ankle,bone('ToeBase'),location(ankle).add(point(0,-.025,-.15)));

    const shoulder=bone('Upperarm'), elbow=bone('Forearm'), wrist=bone('Hand');
    const start=location(shoulder), upper=start.distanceTo(location(elbow));
    const lower=location(elbow).distanceTo(location(wrist));
    // Solve the two segments toward a wrist just behind the strings, elbow down and out.
    const target=point(sign*.22,.922,.12);
    const axis=target.clone().sub(start);
    const distance=Math.min(axis.length(),upper+lower-.001);
    axis.normalize();
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
    const pole=point(sign*.6,-1,.3);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const bend=start.clone().addScaledVector(axis,along)
      .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
    aim(shoulder,elbow,bend);
    aim(elbow,wrist,target);
    arms.push({elbow,wrist,elbowRest:elbow.quaternion.clone(),wristRest:wrist.quaternion.clone()});
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(.55,.075,.33),
    new THREE.MeshStandardMaterial({color:0x62432d,roughness:.8}));
  top.position.set(0,.435,.53);
  stage.add(top);
  for(const x of [-.21,.21]) for(const z of [.41,.65]) {
    const leg=new THREE.Mesh(new THREE.BoxGeometry(.055,.39,.055),top.material);
    leg.position.set(x,.214,z);stage.add(leg);
  }
  return {stage,play(time){
    arms.forEach(({elbow,wrist,elbowRest,wristRest},i)=>{
      const beat=time*(i?5.4:2.0)+i;
      elbow.quaternion.copy(elbowRest);elbow.rotateZ(.045*Math.sin(beat));
      wrist.quaternion.copy(wristRest);wrist.rotateX(.12*Math.sin(beat+.65));
    });
  }};
}

export async function addValleyCharacters(scene,terrace) {
  const loader=new GLTFLoader();
  const load=async file=>{
    const {scene:model}=await loader.loadAsync(new URL(file,import.meta.url).href);
    model.traverse(part=>{if(part.isSkinnedMesh)part.frustumCulled=false;});
    return model;
  };
  const [player,musician]=await Promise.all([load('./luyu.glb'),load('./lilanxiang.glb')]);
  const standing=cloneRig(musician);
  standing.name='石阶栗兰香';
  standing.traverse(part=>{if(part.isMesh)part.material=part.material.clone();});
  standing.visible=false;scene.add(standing);
  const body=new THREE.Group();body.name='陆羽';
  player.rotation.y=Math.PI/2;
  player.scale.setScalar(1.9);
  player.position.z=.31;
  body.add(player);scene.add(body);
  const {stage,play}=musicianPose(musician);
  musician.name='琴台乐师模型';
  stage.name='栗兰香';terrace.add(stage);
  let lastBeat=-1;
  return (camera,time)=>{
    body.position.copy(camera.position);body.position.y-=1.65;
    body.rotation.y=camera.rotation.y;
    const beat=Math.floor(time*30);
    if(beat!==lastBeat){play(time);lastBeat=beat;}
  };
}
