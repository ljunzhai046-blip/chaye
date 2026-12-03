import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Width, height and depth below are in workshop-local metres. +X faces the stove operator.
export async function furnishWorkshop(workshop, deck) {
  const ids = {
    stove:'stove', rack:'24ed', tray:'e5a6', coarse:'4457', fine:'d580',
    basket:'4ae5', table:'8dde', bench:'dda1', dryer:'db37', stand:'241a',
    brazier:'f741', tongs:'0948', brush:'b0f9', scale:'2700', jar:'17f0',
    firewood:'firewood', teaStove:'7897', kettle:'6dd4', teapot:'0499', teacup:'33a2'
  };
  const loader = new GLTFLoader();
  const models = new Map(await Promise.all(Object.entries(ids).map(async ([name,id]) => {
    const {scene} = await loader.loadAsync(new URL('./equipment/'+id+'.glb',import.meta.url).href);
    const box = new THREE.Box3().setFromObject(scene);
    const center = box.getCenter(new THREE.Vector3());
    scene.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));
    return [name,{scene,size:box.getSize(new THREE.Vector3())}];
  })));
  const room = new THREE.Group();
  room.name = '制茶器具';
  workshop.shell.add(room);
  deck.updateWorldMatrix(true,false);
  const ray = new THREE.Raycaster();
  function ground(x,z) {
    const pos = workshop.shell.localToWorld(new THREE.Vector3(x,2,z));
    ray.set(pos,new THREE.Vector3(0,-1,0));
    const hit = ray.intersectObject(deck,false)[0];
    return hit ? workshop.shell.worldToLocal(hit.point).y : 0;
  }
  function put(name,x,y,z,w,h,d,angle=0) {
    const {scene,size}=models.get(name);
    const holder=new THREE.Group();
    holder.name=name;
    holder.position.set(x,y,z);
    holder.rotation.y=angle;
    holder.scale.set(w/size.x,h/size.y,d/size.z);
    holder.add(scene.clone(true));
    room.add(holder);
    return y+h;
  }
  function floor(name,x,z,w,h,d,angle=0) {
    const y=ground(x,z)-.025;
    const cross=Math.abs(Math.sin(angle))>.9;
    const sx=(cross?d:w)*.5, sz=(cross?w:d)*.5;
    workshop.obstacles.push([x-sx,x+sx,z-sz,z+sz]);
    return put(name,x,y,z,w,h,d,angle);
  }

  // Brickwork behind the two tilted pans, with a narrower flue up into the gable.
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#827b68';ctx.fillRect(0,0,512,256);
  let seed=17;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let row=0;row<8;row++) for(let col=-1;col<8;col++){
    const tone=72+Math.floor(rand()*20);
    ctx.fillStyle='rgb('+tone+','+(tone-1)+','+(tone-6)+')';
    ctx.fillRect(col*64+row%2*32,row*32,62,30);
  }
  for(let i=0;i<30000;i++){
    ctx.fillStyle=rand()<.5?'#ffffff14':'#0000001c';
    ctx.fillRect(rand()*512,rand()*256,1+rand()*5,1+rand()*2);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  function brick(x,y,z,w,h,d) {
    const texture=map.clone();texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(d/1.9,h/.96);texture.needsUpdate=true;
    const block=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({map:texture,roughness:1}));
    block.position.set(x,y,z);room.add(block);
  }
  brick(-3.93,1.25,0,.16,2.64,2.64);
  brick(-3.89,3.34,0,.25,1.56,.49);

  const stoveX=-3.15, stoveY=ground(stoveX,0)-.025;
  floor('stove',stoveX,0,1.32,1.32,2.52);
  for(const z of [-.64,.64]) put('brush',stoveX+.57,stoveY+.754,z-.21,.15,.13,.41,.14);
  const leaves=[];
  function scatter(x,y,z,rx,rz,count,dry=false,bowl=false) {
    for(let i=0;i<count;i++){
      const r=Math.sqrt(rand()), angle=rand()*2*Math.PI;
      leaves.push({x:x+rx*r*Math.cos(angle),y:y+(bowl?.078*r*r:.032*(1-r))+rand()*.011,
        z:z+rz*r*Math.sin(angle),angle:rand()*Math.PI,dry});
    }
  }

  const rackX=-2.65,rackZ=2.3,rackY=ground(rackX,rackZ)-.025;
  floor('rack',rackX,rackZ,1.32,2.16,1.31);
  for(const fraction of [.12,.265,.45,.615,.775,.935]){
    const top=put('tray',rackX,rackY+2.16*fraction,rackZ,1.22,.078,1.22);
    if(fraction!==.615) scatter(rackX,top-.014,rackZ,.53,.53,920);
  }
  const heat=floor('brazier',-2.92,-1.91,.84,.45,.84);
  put('dryer',-2.92,heat-.04,-1.91,.79,.83,.79);
  const rest=floor('stand',-3.05,-2.86,.78,.25,.78);
  put('dryer',-3.05,rest-.015,-2.86,.73,.76,.73);
  put('tongs',-3.44,ground(-3.44,-2.33),-2.33,.15,1.26,.07,Math.PI/2);

  const left=floor('table',.47,2.53,1.03,.79,2.06,Math.PI/2);
  const basket=put('basket',-.06,left,2.59,.52,.77,.48);
  scatter(-.06,basket-.345,2.59,.205,.19,450);
  put('coarse',.55,left,2.66,.54,.075,.54);
  put('fine',1.12,left,2.34,.46,.064,.46);
  put('teapot',1.12,left,2.78,.15,.14,.225,Math.PI/2);
  put('teacup',1.36,left,2.70,.092,.062,.092);
  // Face the fuel opening into the aisle. Offset the kettle so its base,
  // rather than the bounding box including its spout, centres on the pot rests.
  const stoveTop=floor('teaStove',1.87,2.04,.48,.446,.48,Math.PI/2);
  put('kettle',1.87-.034,stoveTop-.009,2.04,.38,.46,.46,-Math.PI/2);
  // Stock the window bay beside the sorting table. Each billet has its own pickup pivot.
  const pile=new THREE.Group();
  pile.name='窗下柴堆';
  pile.position.set(2.68,ground(2.68,2.82),2.82);
  room.add(pile);
  const billet=models.get('firewood').scene.getObjectByName('SplitFirewood');
  for(let row=0;row<5;row++){
    const count=8-row;
    for(let column=0;column<count;column++){
      const log=billet.clone();
      const id='firewood-'+row+'-'+column;
      log.name=id;
      log.userData={itemType:'firewood',itemId:id};
      const variation=Math.sin(row*17+column*4.7);
      log.scale.set(1+.05*variation,1+.06*Math.cos(column),1+.13*variation);
      log.position.set((column-(count-1)/2)*.156,.047+row*.091,.047*variation);
      log.rotation.set(0,.036*variation,.10*Math.sin(row+column*2));
      pile.add(log);
    }
  }
  workshop.obstacles.push([2.01,3.35,2.39,3.25]);
  const right=floor('table',.98,-2.18,1.19,.82,2.1,Math.PI/2);
  const sorting=put('tray',.55,right,-2.07,.84,.089,.84);
  scatter(.55,sorting-.021,-2.07,.24,.18,510,true);
  put('jar',1.52,right,-2.49,.27,.36,.27);
  put('scale',1.62,right,-1.98,.19,.28,.58,.2);
  floor('bench',1.02,-1.29,.26,.43,1.53,Math.PI/2);
  put('tray',-2.05,ground(-2.05,-2.65),-2.65,.65,.07,.65);
  // Narrow, curved leaf blades share a draw call across all trays and both pans.
  const blade=new THREE.BufferGeometry();
  blade.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,0,.11,-.14,.5,.09,0,0,.06,.14],3));
  blade.setIndex([0,1,2,0,2,3]);blade.computeVertexNormals();
  const tea=new THREE.InstancedMesh(blade,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.92}),leaves.length);
  const pose=new THREE.Object3D(), color=new THREE.Color();
  leaves.forEach((leaf,i)=>{
    pose.position.set(leaf.x,leaf.y,leaf.z);pose.rotation.y=leaf.angle;
    pose.scale.setScalar((leaf.dry?.054:.076)*(.75+rand()*.6));
    pose.updateMatrix();tea.setMatrixAt(i,pose.matrix);
    tea.setColorAt(i,color.setHSL(.19+rand()*.035,leaf.dry?.22:.61,(leaf.dry?.20:.36)+rand()*.11,THREE.SRGBColorSpace));
  });
  room.add(tea);
  // Work surfaces are in room-local metres. Keep the two pans independently pickable.
  const parts=name=>room.children.filter(obj=>obj.name===name);
  const rackTray=parts('tray')[3];
  const anchor=(name,object,x,y,z)=>({name,object,point:new THREE.Vector3(x,y,z)});
  workshop.stations={
    carryTray:anchor('地上的茶漏',parts('tray').at(-1),-2.05,ground(-2.05,-2.65)+.07,-2.65),
    rawFire:anchor('生锅灶口',parts('stove')[0],stoveX+.66,stoveY+.24,.63),
    cookedFire:anchor('熟锅灶口',parts('stove')[0],stoveX+.66,stoveY+.24,-.63),
    grade:anchor('粗筛',parts('coarse')[0],.55,left+.075,2.66),
    spread:anchor('竹架上的空筛',rackTray,rackX,rackTray.position.y+.075,rackZ),
    raw:anchor('生锅',parts('stove')[0],stoveX+.17,stoveY+.75,.63),
    cooked:anchor('熟锅',parts('stove')[0],stoveX+.17,stoveY+.75,-.63),
    dry:anchor('烘笼',parts('dryer')[0],-2.92,heat+.79,-1.91),
    cool:anchor('细筛',parts('fine')[0],1.12,left+.064,2.34),
    wood:anchor('柴堆',pile,2.68,pile.position.y+.43,2.82),
    fire:anchor('茶炉',parts('teaStove')[0],1.87,stoveTop-.26,1.88),
    kettle:anchor('铜水壶',parts('kettle')[0],1.836,stoveTop+.28,2.04),
    pot:anchor('茶壶',parts('teapot')[0],1.12,left+.12,2.78),
    cup:anchor('茶杯',parts('teacup')[0],1.36,left+.05,2.70)
  };
  workshop.room=room;
}

