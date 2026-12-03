import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {localize} from '../locale.js';
import {valleyText} from './valley-language.js';

const cardURL=new URL('../assets/tea-spirits/绿茶/信阳毛尖.webp',import.meta.url).href;
const clamp=THREE.MathUtils.clamp;
const ease=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

export async function installFarewell(valley,hillside){
  const {scene,camera,teaQuest:quest}=valley;
  const loader=new GLTFLoader();
  const [heroAsset,tokenAsset,texture]=await Promise.all([
    loader.loadAsync(new URL('./luyu-full.glb',import.meta.url).href),
    loader.loadAsync(new URL('./tea-token.glb',import.meta.url).href),
    new THREE.TextureLoader().loadAsync(cardURL)
  ]);
  const pos=hillside.geometry.attributes.position;
  const edge=i=>hillside.localToWorld(vec().fromBufferAttribute(pos,i));
  // The approach lamp is at the footpath junction; the next right-hand lamp is at hillside edge 12.
  const woman=scene.getObjectByName('石阶栗兰香'),hero=heroAsset.scene;
  const firstPerson=scene.getObjectByName('陆羽');
  woman.position.copy(edge(12).lerp(edge(13),.50));woman.scale.setScalar(1.76);
  hero.position.copy(edge(8).lerp(edge(9),.65));hero.scale.setScalar(1.86);
  const uphill=woman.position.clone().sub(hero.position).setY(0).normalize();
  hero.rotation.y=Math.atan2(-uphill.z,uphill.x);
  woman.rotation.y=hero.rotation.y+Math.PI;
  hero.name='石阶陆羽';hero.visible=false;scene.add(hero);
  hero.traverse(part=>{if(part.isSkinnedMesh)part.frustumCulled=false;});
  const hand=hero.getObjectByName('R_Hand');
  // Raise the receiving forearm; the flying card lands at the animated wrist.
  const elbow=hero.getObjectByName('R_Forearm'),elbowWorld=elbow.getWorldPosition(vec());
  const from=hand.getWorldPosition(vec()).sub(elbowWorld).normalize();
  const forward=uphill.clone().add(vec(0,.22,0)).normalize();
  const receiveRotation=new THREE.Quaternion().setFromUnitVectors(from,forward)
    .multiply(elbow.getWorldQuaternion(new THREE.Quaternion()));
  receiveRotation.premultiply(elbow.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const elbowRest=elbow.quaternion.clone();
  const womanMaterials=[];
  woman.traverse(part=>{if(part.isMesh){part.material.transparent=true;womanMaterials.push(part.material);}});
  const token=new THREE.Group();
  tokenAsset.scene.rotation.set(Math.PI/2,Math.PI/2,0);
  token.add(tokenAsset.scene);token.scale.setScalar(.38);scene.add(token);token.visible=false;
  texture.colorSpace=THREE.SRGBColorSpace;
  const card=new THREE.Mesh(new THREE.PlaneGeometry(.29,.29*texture.image.height/texture.image.width),
    new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}));
  scene.add(card);card.visible=false;

  const ui=document.createElement('div');ui.className='farewell';
  ui.innerHTML='<button class="farewell-call" hidden>与栗兰香交谈</button>'+
    '<div class="farewell-shot" hidden><button class="farewell-line" hidden><strong>栗兰香</strong><span>大人，诸事已安排妥当，我随即送您回去，另外这是茶魂令，以后大人记录图中，所记茶魂随时听命，可祝您一臂之力。</span><small>点击继续</small></button></div>'+
    '<div class="farewell-tools" hidden><button class="farewell-book" aria-haspopup="dialog"><i aria-hidden="true"></i>茶经记载</button><button class="farewell-exit">未完待续</button></div>'+
    '<dialog class="farewell-record"><button class="record-close" aria-label="合上竹简">×</button><h2>茶经记载</h2><div class="record-page"><img alt="信阳毛尖茶魂角色卡"><section><h3>信阳毛尖</h3><p>《茶经·八之出》载淮南茶区‘光州上、义阳郡次’，即今信阳一带，为信阳产茶最早的系统文献记载之一</p></section></div><button class="farewell-exit">未完待续</button></dialog>';
  localize(ui,valleyText);
  document.body.append(ui);
  const el=s=>ui.querySelector(s);
  const call=el('.farewell-call'),shot=el('.farewell-shot'),line=el('.farewell-line'),tools=el('.farewell-tools'),book=el('dialog');
  el('img').src=cardURL;
  el('.farewell-book').onclick=()=>{valley.locked=true;valley.keys.clear();book.showModal();};
  el('.record-close').onclick=()=>book.close();
  book.onclose=()=>{valley.keys.clear();valley.locked=false;};
  ui.querySelectorAll('.farewell-exit').forEach(button=>button.onclick=()=>document.getElementById('back').click());

  const focus=hero.position.clone().lerp(woman.position,.5).add(vec(0,1,0));
  const side=vec(uphill.z,0,-uphill.x);
  const movieEye=focus.clone().addScaledVector(side,-3).addScaledVector(uphill,1.5).add(vec(0,1.5,0));
  const facing=uphill.clone().negate().lerp(movieEye.clone().sub(woman.position).setY(0).normalize(),.40).normalize();
  woman.rotation.y=Math.atan2(-facing.z,facing.x);
  const movieRot=camera.quaternion.clone().setFromRotationMatrix(new THREE.Matrix4().lookAt(movieEye,focus,camera.up));
  const savedEye=vec(),savedRot=new THREE.Quaternion();
  let savedFov,phase=quest.received()?'record':'waiting',since=0;
  const mid=vec(),origin=vec(),end=vec(),projected=vec();
  function setPhase(next){phase=next;since=performance.now();}
  function start(){
    if(phase!=='waiting'||!quest.finished()||valley.locked||camera.position.distanceTo(woman.position)>7)return;
    savedEye.copy(camera.position);savedRot.copy(camera.quaternion);savedFov=camera.fov;
    valley.keys.clear();valley.locked=true;call.hidden=true;shot.hidden=false;
    firstPerson.visible=false;hero.visible=true;document.body.classList.add('farewell-playing');
    setPhase('pull');
  }
  call.onclick=start;
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),canvas=valley.renderer.domElement;
  let press=null;
  canvas.addEventListener('pointerdown',e=>{press=[e.pointerId,e.clientX,e.clientY];});
  canvas.addEventListener('pointerup',e=>{
    if(!press||press[0]!==e.pointerId||Math.hypot(press[1]-e.clientX,press[2]-e.clientY)>8||!woman.visible||phase!=='waiting')return;
    const rect=canvas.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
    ray.setFromCamera(pointer,camera);ray.far=7;
    if(ray.intersectObject(woman,true).length)start();
  });
  line.onclick=()=>{if(phase==='line'){line.hidden=true;setPhase('token');}};
  function cameraBlend(k){
    camera.position.lerpVectors(savedEye,movieEye,k);camera.quaternion.slerpQuaternions(savedRot,movieRot,k);
    const movieFov=Math.max(51,THREE.MathUtils.radToDeg(2*Math.atan(.45/camera.aspect)));
    camera.fov=THREE.MathUtils.lerp(savedFov,movieFov,k);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function finish(){
    hero.visible=false;firstPerson.visible=true;shot.hidden=true;valley.locked=false;valley.keys.clear();
    document.body.classList.remove('farewell-playing');quest.receive();setPhase('record');
    tools.hidden=false;el('.farewell-book').focus();
  }
  function update(){
    const t=(performance.now()-since)/1000;
    if(phase==='record'){tools.hidden=false;return;}
    if(phase==='waiting'){
      woman.visible=quest.finished();
      if(!woman.visible)return;
      projected.copy(woman.position).y+=1.85;projected.project(camera);
      call.hidden=valley.locked||camera.position.distanceTo(woman.position)>6||Math.abs(projected.x)>.9||Math.abs(projected.y)>.93||Math.abs(projected.z)>1;
      if(!call.hidden){call.style.left=(projected.x+1)*50+'%';call.style.top=(1-projected.y)*50+'%';}
      return;
    }
    if(phase==='pull'){
      cameraBlend(ease(t/1.45));
      if(t>=1.45){setPhase('line');line.hidden=false;line.focus();}
    }else if(phase==='token'){
      origin.copy(woman.position).y+=1.15;end.copy(hero.position).y+=1.15;
      mid.lerpVectors(origin,end,.49).y+=.55;
      token.visible=true;token.quaternion.copy(camera.quaternion);token.rotateZ(Math.PI);
      if(t<1)token.position.lerpVectors(origin,mid,ease(t));
      else if(t<3)token.position.copy(mid);
      else token.position.lerpVectors(mid,end,ease((t-3)/1.05));
      token.scale.setScalar(.38*(1-ease((t-3.78)/.27)));
      if(t>=4.05){token.visible=false;setPhase('card');}
    }else if(phase==='card'){
      const k=ease(t/2.35);
      elbow.quaternion.slerpQuaternions(elbowRest,receiveRotation,ease(t/.85));
      womanMaterials.forEach(mat=>mat.opacity=1-k);
      hand.getWorldPosition(end);origin.copy(woman.position).y+=1.2;
      card.visible=true;card.quaternion.copy(camera.quaternion);
      card.position.lerpVectors(origin,end,k);card.position.y+=.45*Math.sin(Math.PI*k);
      card.scale.setScalar(1-.58*k);
      if(t>=2.75){woman.visible=false;card.visible=false;setPhase('return');}
    }else if(phase==='return'){
      cameraBlend(1-ease(t/1.0));
      if(t>=1)finish();
    }
  }
  return {update};
}
