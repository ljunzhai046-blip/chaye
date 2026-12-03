import * as THREE from 'three';

export const gardenStairRange={first:2,last:16};
const {first,last}=gardenStairRange,depth=7.8;
const rows=[.13,.37,.61,.85];
const mix=THREE.MathUtils.lerp;
function randomSource(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function leafBlade(){
  const points=[],colors=[],indices=[],uv=[];
  const sections=12;
  for(let i=0;i<=sections;i++){
    const t=i/sections,outline=Math.pow(Math.sin(Math.PI*t),.84)*(.90+.22*t);
    const width=.18*outline*(i%2?.92:1);
    for(const [j,lateral] of [-1,-.025,.025,1].entries()){
      points.push(t,Math.sin(Math.PI*t)*(.098-.065*Math.abs(lateral))-.075*t*t,lateral*width);
      uv.push(t,.5+lateral*.5);
      const tint=j===1||j===2?1.1:.81+(i%2)*.09;
      colors.push(tint,tint,tint*.91);
      if(i&&j){const k=i*4+j;indices.push(k-5,k-4,k,k,k-1,k-5);}
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

function plantGeometry(){
  const leaf=leafBlade(),stem=new THREE.CylinderGeometry(.60,1,1,6);
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=96;
  const pen=canvas.getContext('2d'),pigment=pen.createLinearGradient(0,0,0,96);
  pigment.addColorStop(0,'#c4d3b4');pigment.addColorStop(.47,'#e6ecd7');
  pigment.addColorStop(.51,'#f7f3cb');pigment.addColorStop(.56,'#d1dfc0');pigment.addColorStop(1,'#bdcda9');
  pen.fillStyle=pigment;pen.fillRect(0,0,256,96);
  for(const side of [-1,1])for(let i=0;i<9;i++){
    const x=i*29-12;pen.beginPath();pen.moveTo(x,48);
    pen.bezierCurveTo(x+16,48+side*9,x+28,48+side*32,x+42,48+side*46);
    pen.strokeStyle='#eee8ba80';pen.lineWidth=1.55;pen.stroke();
  }
  const veins=new THREE.CanvasTexture(canvas);veins.colorSpace=THREE.SRGBColorSpace;
  const greens=new THREE.MeshStandardMaterial({map:veins,color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:.57});
  // Thin foliage transmits daylight even when viewed from below.
  greens.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * (0.32 + 0.28 * reflectedLight.indirectDiffuse.g);\n#include <opaque_fragment>');
  };
  const pickShape=new THREE.SphereGeometry(1,12,8),pickMaterial=new THREE.MeshBasicMaterial();
  const wood=new THREE.MeshStandardMaterial({color:0x725237,roughness:.94});
  const oldColors=[0x325a32,0x436d36,0x537938,0x476d39,0x3e6034,0x64843c].map(n=>new THREE.Color(n));
  const youngColors=[0x8ea94e,0xa4b956,0x87a846].map(n=>new THREE.Color(n));
  return function build(id,rand){
    const plant=new THREE.Group();plant.name=id;plant.userData={kind:'tea-shrub',plantId:id};
    const stems=[],blades=[],tones=[],pose=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
    const v=(x,y,z)=>new THREE.Vector3(x,y,z);
    function branch(a,b,radius){
      const d=b.clone().sub(a);pose.position.copy(a).lerp(b,.5);
      pose.quaternion.setFromUnitVectors(up,d.clone().normalize());pose.scale.set(radius,d.length(),radius);
      pose.updateMatrix();stems.push(pose.matrix.clone());
    }
    function shootLeaf(start,yaw,tilt,length,bud){
      pose.position.copy(start);pose.rotation.order='YXZ';
      pose.rotation.set((rand()-.5)*.36,-yaw,tilt,'YXZ');pose.scale.set(length,length,length*(.85+rand()*.3));
      pose.updateMatrix();blades.push(pose.matrix.clone());
      const palette=bud?youngColors:oldColors;tones.push(palette[Math.floor(rand()*palette.length)]);
    }
    // Low woody forks carry fans of alternating leaves and a lighter terminal flush.
    for(let fork=0;fork<8;fork++){
      const angle=fork*2.39996+rand()*.4;
      const base=v(.030*Math.cos(angle),-.018,.030*Math.sin(angle));
      const joint=v(.19*Math.cos(angle),.22+rand()*.08,.19*Math.sin(angle));
      branch(base,joint,.020+rand()*.006);
      for(let j=0;j<8;j++){
        const az=angle+(rand()-.5)*1.12,r=.57*Math.sqrt(rand());
        const tip=v(Math.cos(az)*r,.61+.24*(1-r/.57)+rand()*.17,Math.sin(az)*r);
        const mid=joint.clone().lerp(tip,.48);mid.y-=.045;
        branch(joint,mid,.009);branch(mid,tip,.0055);
        const bearing=rand()*Math.PI*2;
        for(let k=0;k<10;k++){
          const t=(k+.3)/10;
          const point=mid.clone().lerp(tip,t);
          const yaw=bearing+k*2.4+.28*rand();
          shootLeaf(point,yaw,.08+rand()*.58,.112+rand()*.068,k>=8&&rand()<.53);
        }
        shootLeaf(tip,az,.86+rand()*.45,.066+rand()*.025,true);
      }
    }
    const branches=new THREE.InstancedMesh(stem,wood,stems.length);
    const canopy=new THREE.InstancedMesh(leaf,greens,blades.length);
    stems.forEach((matrix,i)=>branches.setMatrixAt(i,matrix));
    blades.forEach((matrix,i)=>{canopy.setMatrixAt(i,matrix);canopy.setColorAt(i,tones[i]);});
    branches.userData.plantId=canopy.userData.plantId=id;
    const target=new THREE.Mesh(pickShape,pickMaterial);
    target.scale.set(.55,.36,.55);target.position.y=.58;
    target.name=id+'-target';target.userData.plantId=id;
    // Dedicated picking layer keeps the target out of the camera and ground raycasts.
    target.layers.set(1);
    plant.add(branches,canopy,target);return plant;
  };
}

export function buildTeaGarden(scene,hillside,bankMaterial) {
  const pos=hillside.geometry.attributes.position;
  const edges=Array.from({length:last-first+1},(_,i)=>
    hillside.localToWorld(new THREE.Vector3().fromBufferAttribute(pos,(first+i)*2+1)));
  const origin=edges[0],end=edges.at(-1),along=end.clone().sub(origin).setY(0).normalize();
  const outward=new THREE.Vector3(along.z,0,-along.x);
  const length=end.clone().sub(origin).dot(along);
  const stations=edges.map(e=>e.clone().sub(origin).dot(along)/length);
  function section(t){
    const i=THREE.MathUtils.clamp(stations.findIndex(s=>s>=t),1,edges.length-1);
    const k=t>1?edges.length-1:i;
    const f=(t-stations[k-1])/(stations[k]-stations[k-1]);
    return edges[k-1].clone().lerp(edges[k],f);
  }
  function heightOffset(t,u){
    const bed=rows.reduce((h,row)=>Math.max(h,1-THREE.MathUtils.smoothstep(Math.abs(t-row),.027,.082)),0);
    const side=THREE.MathUtils.smoothstep(u,.5,1.25)*(1-THREE.MathUtils.smoothstep(u,6.8,7.55));
    return .024+Math.min(.17,Math.max(0,u)*.065)+.11*bed*side;
  }
  function point(t,u){
    const p=section(t).addScaledVector(outward,u);p.y+=heightOffset(t,u);return p;
  }
  const root=new THREE.Group();root.name='山道左侧茶园';scene.add(root);
  const groundMaterial=bankMaterial.clone();groundMaterial.vertexColors=true;
  groundMaterial.emissive.setHex(0x383c2b);
  function surface(ts,us,border=false){
    const xyz=[],uv=[],colors=[],idx=[];
    ts.forEach((t,i)=>us.forEach((u,j)=>{
      const p=point(t,u),edge=Math.max(-t*length,(t-1)*length,u-depth,0);
      if(border)p.y+=Math.min(.8,edge*.27)-.09;
      const bed=rows.some(r=>Math.abs(t-r)<.07)&&u>1&&u<7;
      const worn=u<1.1||u>7||t<.07||t>.92;
      const tint=new THREE.Color(bed?0x928064:worn?0xd1b994:0xc0ae82);
      xyz.push(...p.toArray());uv.push(p.x*.75,p.z*.75);colors.push(tint.r,tint.g,tint.b);
      if(i&&j){
        if(border && ts[i-1]>=0 && t<=1 && us[j-1]>=-.12 && u<=depth)return;
        const k=i*us.length+j,n=us.length;idx.push(k-n-1,k-n,k,k,k-1,k-n-1);
      }
    }));
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,groundMaterial);root.add(mesh);return mesh;
  }
  const ts=[...new Set([...stations, ...Array.from({length:41},(_,i)=>i/40)])].sort((a,b)=>a-b);
  const ground=surface(ts,[-.12,0,.5,1,1.35,2.4,4,5.7,6.85,7.2,depth]);
  ground.name='茶园行间步道';
  const borderT=[-.43,-.27,-.16,-.08,0,...ts.filter(t=>t>0&&t<1),1,1.08,1.16,1.27,1.43];
  const borderU=[-.12,0,1.2,2.6,4,5.4,6.7,depth,depth+.65,depth+1.4,depth+2.4,depth+4.6];
  const verge=surface(borderT,borderU,true);
  function fitBanks(bytes){
    // Blend the apron into the scanned terrain at its actual height around the clearing.
    const cells=new Map(),data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    const key=(x,z)=>x*256+z;
    for(let i=0;i<data.length;i+=8){
      const x=data[i],y=data[i+1],z=data[i+2];
      if(Math.abs(x-origin.x)>21||Math.abs(z-origin.z)>22||y<origin.y-5||y>end.y+6)continue;
      const k=key(Math.floor(x),Math.floor(z));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(y);
    }
    const levels=new Map();
    for(const [k,bin] of cells){bin.sort((a,b)=>a-b);levels.set(k,bin[Math.floor(bin.length*.64)]);}
    const attr=verge.geometry.attributes.position;
    borderT.forEach((t,i)=>borderU.forEach((u,j)=>{
      const dist=Math.max(-t*length,(t-1)*length,u-depth,0);
      if(dist<=0 || u<.15)return;
      const n=i*borderU.length+j,x=attr.getX(n),z=attr.getZ(n);
      let sum=0,weights=0;
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        const cx=Math.floor(x)+dx,cz=Math.floor(z)+dz,level=levels.get(key(cx,cz));
        if(level===undefined)continue;
        const w=1/(.25+(cx+.5-x)**2+(cz+.5-z)**2);
        sum+=level*w;weights+=w;
      }
      if(weights)attr.setY(n,mix(attr.getY(n),sum/weights-.08,THREE.MathUtils.smoothstep(dist,0,2.25)));
    }));
    attr.needsUpdate=true;verge.geometry.computeVertexNormals();verge.geometry.computeBoundingSphere();
  }
  const plants=[],buildPlant=plantGeometry(),rand=randomSource(6285);
  for(const [r,t] of rows.entries())for(let c=0;c<5;c++){
    const id='tea-garden-'+(r+1)+'-'+(c+1),plant=buildPlant(id,rand);
    const u=1.64+c*1.22+(rand()-.5)*.13;
    plant.position.copy(point(t+(rand()-.5)*.017,u));
    plant.rotation.y=rand()*Math.PI*2;plant.scale.setScalar(.85+rand()*.13);
    plants.push(plant);root.add(plant);
  }
  root.updateMatrixWorld(true);
  function clear(x,y,z,radius){
    const dx=x-origin.x,dz=z-origin.z,t=(dx*along.x+dz*along.z)/length;
    if(t<-.10||t>1.10)return false;
    // Interpolate the inner boundary without allocating vectors per splat.
    let i=1;while(i<edges.length-1&&stations[i]<t)i++;
    const f=(t-stations[i-1])/(stations[i]-stations[i-1]);
    const a=edges[i-1],b=edges[i];
    const u=(x-mix(a.x,b.x,f))*outward.x+(z-mix(a.z,b.z,f))*outward.z;
    const h=y-mix(a.y,b.y,f);
    return u>-.16 && u<depth+.32+radius && h>-.18 && h<4.3;
  }
  return {ground,plants,point,clear,fitBanks,blocked(x,z){
    return plants.some(p=>(x-p.position.x)**2+(z-p.position.z)**2<(.42*p.scale.x+.12)**2);
  }};
}




