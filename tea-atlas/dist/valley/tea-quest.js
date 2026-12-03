import * as THREE from 'three';
import {playTerraceQin} from './ambience.js';
import {createHearthFire} from './hearth-fire.js';
import {valleyText} from './valley-language.js';

// Each completed action advances one batch of leaves to the next work surface.
const steps = [
  ['tray','拿起茶漏','到工坊烘笼旁，拿起地上的圆竹茶漏。','carryTray',.65],
  ['pick','采摘四棵茶树','带茶漏到山道旁的茶园，从四棵不同的茶树采下嫩梢。','garden',1.0],
  ['grade','鲜叶分级','回到工坊，在窗边木桌的粗筛上选出嫩度一致的芽叶。','grade',1.4],
  ['spread','摊放鲜叶','将鲜叶薄摊在竹架的空筛上，让叶片散热失水。','spread',2.0],
  ['rawWood','取生锅用柴','去窗下柴堆，取一根柴给生锅升火。','wood',.65],
  ['rawFire','给生锅添柴','把柴送进双锅灶生锅下方的灶口。','rawFire',1.1],
  ['raw','生锅杀青揉条','在双锅灶的生锅中挑翻鲜叶，再用茶把拢叶轻揉。','raw',2.3],
  ['cookedWood','取熟锅用柴','从窗下柴堆另取一根柴。','wood',.65],
  ['cookedFire','给熟锅添柴','把柴送进另一口锅下方的灶口。','cookedFire',1.1],
  ['cooked','熟锅理条','转入旁边的熟锅，将茶条甩直、收紧。','cooked',2.0],
  ['dry','初烘','把理好的茶条送上炭盆上的烘笼，先烘去部分水分。','dry',2.0],
  ['cool','摊凉回潮','在窗边木桌的细筛上摊凉，使茶条内外水分重新均匀。','cool',1.6],
  ['redry','复烘','回到烘笼，小火复烘并轻翻茶条。','dry',1.8],
  ['sort','毛茶整理','在细筛上拣去黄片和粗梗，留下匀净茶条。','cool',1.5],
  ['finish','再复烘','将拣好的茶条送回烘笼，烘足收香。','dry',1.8],
  ['load','投茶入壶','把做好的信阳毛尖放进窗边的朱泥茶壶。','pot',1.0],
  ['takeKettle','提起空水壶','从小茶炉上提起铜壶，到屋外取水。','kettle',.65],
  ['fetch','溪边打水','走出工坊，沿庭院通往茶山的石径，在溪边俯身打水。','creek',1.5],
  ['replace','水壶归炉','把装好溪水的铜壶放回窗边的小茶炉上。','fire',.9],
  ['wood','取柴','从窗下柴堆取一根劈柴。','wood',.65],
  ['fire','添柴生火','把柴送进铜水壶下方的茶炉，点起炉火。','fire',1.1],
  ['boil','烧开壶水','照看炉上的铜水壶，等壶里的清水沸腾。','kettle',3],
  ['brew','注水冲泡','提起铜水壶，往朱泥茶壶注入沸水，静候茶香。','kettle',2.8],
  ['serve','斟茶','提起泡好的茶壶，将茶汤倒入青瓷杯。','pot',1.8],
  ['drink','饮茶','端起青瓷杯，喝下亲手做的信阳毛尖。','cup',1.6],
].map(([id,title,detail,station,seconds])=>({id,title:valleyText(title),detail:valleyText(detail),station,seconds}));

// A history entry survives a reload, while following the valley link starts a new visit.
const saveKey='maojianVisitV2';
const byId=new Map(steps.map((step,index)=>[step.id,index]));
function load(){
  try {
    const data=history.state?.[saveKey];
    if(data?.next==='done'||byId.has(data?.next)) return data;
  } catch {}
  return {next:null};
}

export function installTeaQuest(valley){
  const {room,stations}=valley.workshop;
  const musician=valley.qinTerrace.group.getObjectByName('琴台乐师模型');
  const canvas=valley.renderer.domElement;
  const save=load();
  // Returning via browser Back/Forward may restore this document from the page cache.
  document.getElementById('back').addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const state={...history.state};delete state[saveKey];history.replaceState(state,'');
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&save.next&&!history.state?.[saveKey])location.reload();
  });
  const harvested=new Set(save.harvested??[]);
  let index=save.next==='done'?steps.length:(byId.get(save.next)??-1);
  const stopQin=index<0?playTerraceQin():null;
  let action=null, nearby=null, pressed=null;
  const active=()=>index>=0&&index<steps.length;
  const plants=valley.teaGarden.plants.map(plant=>{
    const object=plant.getObjectByName(plant.name+'-target');
    return {object,world:object.getWorldPosition(new THREE.Vector3())};
  });
  for(const station of Object.values(stations)) station.world=room.localToWorld(station.point.clone());
  const creekPoint=new THREE.Vector3(-4.65,-6.97,1.75);
  stations.creek={object:valley.water,world:creekPoint,point:room.worldToLocal(creekPoint.clone())};

  const hud=document.createElement('aside');
  hud.className='tea-quest';
  hud.innerHTML='<button class="tea-quest-toggle" aria-controls="tea-quest-list" aria-expanded="false"></button><section id="tea-quest-list" hidden><h2>信阳毛尖 · 制茶手记</h2><ol></ol></section><div class="tea-quest-status" role="status"></div>';
  const toggle=hud.querySelector('button'),panel=hud.querySelector('section'),list=hud.querySelector('ol'),status=hud.querySelector('[role=status]');
  const heading=panel.querySelector('h2');
  heading.textContent=valleyText(heading.textContent);
  const marker=document.createElement('button');
  marker.className='tea-work-action';marker.hidden=true;
  document.body.append(hud,marker);
  const entries=steps.map(step=>{
    const li=document.createElement('li');li.innerHTML='<span></span><small></small>';
    li.firstChild.textContent=step.title;li.lastChild.textContent=step.detail;list.append(li);return li;
  });
  toggle.onclick=()=>{
    panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden) entries[index]?.scrollIntoView({block:'nearest'});
  };
  function render(){
    hud.hidden=index<0||!!save.received;
    toggle.textContent=active()
      ? valleyText('制茶任务 · {title}　{count}/{total}',{title:steps[index].title,count:index,total:steps.length})
      : valleyText('制茶任务 · 已完成');
    if(steps[index]?.id==='pick')toggle.textContent=valleyText('采摘茶树 · {count} / 4 棵',{count:harvested.size});
    entries.forEach((li,i)=>{
      li.dataset.state=i<index?'done':i===index?'current':'waiting';
      li.querySelector('small').hidden=i!==index;
      if(i===index)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
    });
    if(!panel.hidden)entries[index]?.scrollIntoView({block:'nearest'});
    if(musician)musician.visible=index<0;
    if(index===steps.length)status.textContent=valleyText('栗兰香在上山石阶的第二盏灯旁等你。');
  }

  const batch=new THREE.InstancedMesh(new THREE.SphereGeometry(1,5,3),new THREE.MeshStandardMaterial({roughness:.9}),96);
  const pose=new THREE.Object3D();
  for(let i=0;i<batch.count;i++){
    const a=i*2.4,r=.14*Math.sqrt(i/batch.count);
    pose.position.set(Math.cos(a)*r,.008+.013*(1-r/.14),Math.sin(a)*r);
    pose.rotation.y=i*1.73;pose.scale.set(.023,.004,.007);pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);
  }
  room.add(batch);
  const held=new THREE.Group();
  held.name='第一人称手持器具';
  valley.camera.add(held);
  if(!valley.camera.parent)valley.scene.add(valley.camera);
  function carried(key,scale){
    const copy=stations[key].object.clone();
    copy.scale.multiplyScalar(scale);
    copy.position.set(0,0,0);
    held.add(copy);return copy;
  }
  const tray=carried('carryTray',.65),kettle=carried('kettle',.70);
  const inTray=batch.clone();held.add(inTray);
  const workSteps=new Set(['grade','spread','raw','cooked','dry','cool','redry','sort','finish']);
  const wood=stations.wood.object;
  const fuel=wood.children.at(-1).clone();fuel.scale.multiplyScalar(.70);fuel.rotation.set(.04,.1,.08);
  fuel.position.copy(stations.fire.point);fuel.position.y-=.09;room.add(fuel);
  const fires={fire:createHearthFire(room,'fire',fuel.position,Math.PI,.20,.16)};
  const cupSurface=new THREE.Mesh(new THREE.CircleGeometry(.037,32),new THREE.MeshStandardMaterial({color:0xada74b,roughness:.23}));
  cupSurface.rotation.x=-Math.PI/2;cupSurface.position.copy(stations.cup.point);room.add(cupSurface);
  const stream=new THREE.Mesh(new THREE.CylinderGeometry(.004,.005,1,8),new THREE.MeshBasicMaterial({color:0xe5ead9,transparent:true,opacity:.7}));
  room.add(stream);stream.visible=false;
  const tiltAxis=new THREE.Vector3(0,0,1);
  const direction=new THREE.Vector3(),pourTip=new THREE.Vector3(),offset=new THREE.Vector3();
  const home=new Map(['kettle','pot','cup'].map(key=>[key,stations[key].object.position.clone()]));
  const restRotation=new Map([...home.keys()].map(key=>[key,stations[key].object.quaternion.clone()]));
  const brushes=room.children.filter(obj=>obj.name==='brush').map(object=>({object,rest:object.position.clone()}));
  const fuelRest=fuel.position.clone();
  const panFuels=['rawFire','cookedFire'].map(key=>{
    const log=fuel.clone();
    log.rotation.y=Math.PI/2;log.position.copy(stations[key].point);
    fires[key]=createHearthFire(room,key,log.position,Math.PI/2,.32,.24);
    room.add(log);return {key,log};
  });
  function batchAt(i){
    const step=steps[i];
    batch.visible=!!step&&workSteps.has(step.id);
    if(!batch.visible)return;
    batch.position.copy(stations[step.station].point);
    batch.material.color.setHex(i<byId.get('raw')?0x709443:i<byId.get('dry')?0x557631:0x414e2b);
    batch.scale.set(1,i<byId.get('raw')?1:.7,i<byId.get('raw')?1:.78);
  }
  function settle(){
    batch.visible=false;
    tray.visible=index>byId.get('tray')&&index<=byId.get('load');
    stations.carryTray.object.visible=!tray.visible;
    kettle.visible=index>byId.get('takeKettle')&&index<=byId.get('replace');
    stations.kettle.object.visible=!kettle.visible;
    inTray.visible=tray.visible&&harvested.size>0;
    inTray.count=24*harvested.size;
    inTray.position.set(0,.033,0);
    inTray.scale.set(.95,.7,.95);
    inTray.material.color.setHex(index<=byId.get('raw')?0x709443:index<=byId.get('dry')?0x557631:0x414e2b);
    const taken=Object.values(save.logs??{});
    for(const log of wood.children)log.visible=!taken.includes(log.name);
    for(const {key,log} of panFuels)log.visible=index>byId.get(key);
    fuel.visible=index>byId.get('fire');
    fires.fire.visible=fuel.visible&&index<=byId.get('brew');
    fires.rawFire.visible=index>byId.get('rawFire')&&index<=byId.get('raw');
    fires.cookedFire.visible=index>byId.get('cookedFire')&&index<=byId.get('cooked');
    cupSurface.visible=index===byId.get('drink');
    stream.visible=false;
  }
  function store(){
    save.next=steps[index]?.id??'done';
    save.harvested=[...harvested];
    history.replaceState({...history.state,[saveKey]:save},'');
  }
  function start(){
    if(index!==-1)return;
    stopQin?.();
    index=0;store();render();status.textContent=valleyText('栗兰香已离开琴台。点开任务可查看工序。');
  }

  const local=new THREE.Vector3(),screen=new THREE.Vector3(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  function reachable(target){
    if(!target||valley.locked||valley.camera.position.distanceTo(target.world)>3.15)return false;
    if(steps[index].station==='garden')return !harvested.has(target.object.userData.plantId);
    if(steps[index].station==='creek')return true;
    room.worldToLocal(local.copy(valley.camera.position));
    return Math.abs(local.x)<4.10&&Math.abs(local.z)<3.42;
  }
  function begin(target,picked){
    if(!active()||action||!reachable(target))return;
    const step=steps[index];
    action={start:performance.now(),target};
    status.textContent=valleyText('正在{title}…',{title:step.title});
    if(workSteps.has(step.id)||step.id==='load'){
      inTray.visible=false;
      if(step.id==='load')batchAt(byId.get('finish'));else batchAt(index);
    }
    if(step.station==='wood'){
      action.billet=picked?.parent===wood&&picked.visible?picked:wood.children.findLast(log=>log.visible);
    }
  }
  marker.onclick=()=>begin(nearby);
  canvas.addEventListener('pointerdown',e=>{pressed={id:e.pointerId,x:e.clientX,y:e.clientY};});
  canvas.addEventListener('pointerup',e=>{
    const down=pressed;pressed=null;
    if(!active()||action||!down||e.pointerId!==down.id||Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)return;
    const step=steps[index],rect=canvas.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
    ray.setFromCamera(pointer,valley.camera);ray.far=3.15;
    ray.layers.set(step.station==='garden'?1:0);
    const targets=step.station==='garden'?plants:[stations[step.station]];
    if(step.station==='garden'){
      const hit=ray.intersectObjects(plants.map(p=>p.object),false)[0];
      if(hit)begin(plants.find(p=>p.object===hit.object));
      return;
    }
    for(const target of targets){
      if(!reachable(target))continue;
      const hit=ray.intersectObject(target.object,true).find(hit=>hit.object.visible);
      if(!hit)continue;
      if(['raw','cooked','rawFire','cookedFire'].includes(step.id)&&hit.point.distanceTo(target.world)>.62)continue;
      if(step.id==='fetch'&&hit.point.distanceTo(target.world)>1.25)continue;
      begin(target,hit.object);return;
    }
  });

  function animateAction(t){
    const step=steps[index],wave=Math.sin(Math.PI*t);
    if(workSteps.has(step.id)){
      batch.position.copy(stations[step.station].point);
      batch.rotation.y=.18*Math.sin(t*18)*wave;
    }
    if(step.id==='raw'||step.id==='cooked'){
      const pan=stations[step.station].point;
      const brush=brushes.find(item=>Math.abs(item.rest.z-pan.z)<.5);
      if(brush){
        brush.object.position.copy(brush.rest);
        brush.object.position.x-=wave*.28;
        brush.object.position.z+=wave*(.13+.085*Math.sin(t*18));
        brush.object.rotation.z=.34*wave;
      }
      batch.position.y=pan.y+.025*wave*Math.abs(Math.sin(t*14));
    }
    if(step.id==='load'){
      batch.position.copy(stations.pot.point);batch.position.y+=.16*(1-t);
      batch.scale.setScalar(.38*(1-t));
    }
    if(step.id==='fire'){
      fuel.visible=true;fuel.position.copy(fuelRest);fuel.position.z-=.28*(1-t);
      fires.fire.visible=t>.65;
    }
    if(step.id==='rawFire'||step.id==='cookedFire'){
      const {log}=panFuels.find(item=>item.key===step.id);
      log.visible=true;log.position.x=stations[step.id].point.x+.28*(1-t);
      fires[step.id].visible=t>.65;
    }
    if(step.id==='fetch'){
      kettle.position.copy(held.worldToLocal(local.copy(stations.creek.world))).multiplyScalar(wave);
      kettle.rotation.z=.55*wave;
    }
    if(step.id==='pick'){
      action.target.object.parent.rotation.z=.055*Math.sin(t*Math.PI*4)*wave;
    }
    if(step.id==='boil')stations.kettle.object.position.y=home.get('kettle').y+.006*Math.sin(t*80)*wave;
    if(step.id==='brew'||step.id==='serve'){
      const brewing=step.id==='brew',key=brewing?'kettle':'pot',vessel=stations[key].object;
      const dest=stations[brewing?'pot':'cup'].point;
      const lift=Math.min(1,t*4,(1-t)*4),sign=brewing?1:-1;
      vessel.position.copy(home.get(key)).lerp(local.copy(dest).add(offset.set(sign*(brewing?.24:.11),brewing?.20:.10,0)),lift);
      vessel.quaternion.setFromAxisAngle(tiltAxis,sign*.8*lift).multiply(restRotation.get(key));
      stream.visible=t>.27&&t<.73;
      if(stream.visible){
        pourTip.set(-sign*(brewing?.22:.108),brewing?.25:.09,0).applyAxisAngle(tiltAxis,sign*.8*lift).add(vessel.position);
        direction.subVectors(pourTip,dest);
        stream.position.copy(dest).lerp(pourTip,.5);
        stream.scale.y=direction.length();stream.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,direction.normalize());
        stream.material.color.setHex(brewing?0xe5ead9:0xbeb74f);
      }
    }
    if(step.id==='drink'){
      valley.camera.getWorldDirection(local).multiplyScalar(.27).add(valley.camera.position);local.y-=.15;
      room.worldToLocal(local);stations.cup.object.position.copy(home.get('cup')).lerp(local,wave);
      stations.cup.object.rotation.z=.42*wave;
      cupSurface.visible=false;
    }
    if(workSteps.has(step.id)){
      const transfer=1-Math.min(1,t/.18,(1-t)/.22);
      const trayCentre=inTray.getWorldPosition(local);
      batch.position.lerp(room.worldToLocal(trayCentre),transfer);
      batch.position.y+=.10*Math.sin(Math.PI*transfer);
    }
  }

  function update(){
    if(!active()){marker.hidden=true;return;}
    for(const flame of hearths)if(flame.visible)flame.userData.flicker(valley.elapsed);
    const halfHeight=.72*Math.tan(THREE.MathUtils.degToRad(valley.camera.fov/2));
    held.position.set(Math.min(.29,halfHeight*valley.camera.aspect*.53),-halfHeight*.86,-.72);
    const step=steps[index];
    if(action){
      marker.hidden=true;
      const t=Math.min(1,(performance.now()-action.start)/(1000*step.seconds));
      animateAction(t);
      if(t===1){
        batch.rotation.y=0;
        if(step.id==='pick')harvested.add(action.target.object.userData.plantId);
        if(action.billet){save.logs??={};save.logs[step.id]=action.billet.name;}
        const more=step.id==='pick'&&harvested.size<4;
        if(!more)index++;
        action=null;store();settle();render();
        if(more)status.textContent=valleyText('鲜叶已收入茶漏。已采 {count}/4 棵，请换一棵茶树。',{count:harvested.size});
        else if(active())status.textContent=valleyText('✓ {title}完成。{basket}{next}',{
          title:step.title,basket:workSteps.has(step.id)?valleyText('茶叶已收回茶漏。'):'',next:steps[index].detail
        });
        else status.textContent=valleyText('✓ 已饮茶。请到上山石阶的第二盏灯旁找栗兰香。');
      }
      return;
    }
    const candidates=step.station==='garden'?plants:[stations[step.station]];
    nearby=null;
    let best=Infinity;
    for(const target of candidates){
      if(!reachable(target))continue;
      screen.copy(target.world).project(valley.camera);
      if(screen.z< -1||screen.z>1||Math.abs(screen.x)>.96||Math.abs(screen.y)>.94)continue;
      const score=screen.x**2+screen.y**2;
      if(score<best){nearby=target;best=score;}
    }
    marker.hidden=!nearby;
    if(nearby){
      screen.copy(nearby.world).project(valley.camera);
      marker.style.setProperty('--action-x',THREE.MathUtils.clamp((screen.x+1)*50,14,86)+'%');
      marker.style.top=THREE.MathUtils.clamp((1-screen.y)*50-4,14,85)+'%';
      marker.textContent=step.title;
    }
  }
  const hearths=Object.values(fires);
  settle();render();
  return {active,start,update,started:()=>index>=0,finished:()=>index===steps.length,
    received:()=>!!save.received,receive(){save.received=true;store();render();}};
}
