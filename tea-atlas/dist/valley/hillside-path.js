import { gardenStairRange } from './tea-garden.js';
import * as THREE from 'three';

const stoneLamp = new THREE.Vector3(6.70,-6.89,8.62);

function trailEdges(mesh) {
  const positions=mesh.geometry.attributes.position;
  const edges=[];
  for(let i=0;i<positions.count;i+=2) {
    const point=index=>mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(positions,index));
    const left=point(i),right=point(i+1);
    edges.push({left,right,center:left.clone().lerp(right,.5)});
  }
  return edges;
}

// Only static splats are passed here. Stream the kept records into the input copy.
export function clearTrailSplats(bytes,hillside,terrace,garden) {
  const edges=trailEdges(hillside);
  const segments=edges.slice(1).map((edge,i)=>{
    const a=edges[i].center,d=edge.center.clone().sub(a);
    return {a,d,len2:d.x*d.x+d.z*d.z};
  });
  const floats=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  let kept=0;
  for(let start=0;start<bytes.length;start+=32){
    const i=start/4,x=floats[i],y=floats[i+1],z=floats[i+2];
    const radius=Math.min(.65,2*Math.max(floats[i+3],floats[i+4],floats[i+5]));
    const dx=x-terrace.center.x,dz=z-terrace.center.z,dy=y-terrace.center.y;
    // Clear the usable terrace and the overhanging scan fragments in its approach sightline.
    if(dy>-.32 && dy<9){
      const reach=terrace.radius+.18+radius+Math.min(1.65,Math.max(0,dy)*.8);
      if(dx*dx+dz*dz<reach*reach)continue;
    }
    if(garden.clear(x,y,z,radius))continue;
    const lampDistance=Math.hypot(x-stoneLamp.x,z-stoneLamp.z);
    if(lampDistance<.70+radius*.42 && y>stoneLamp.y-.04 && y<-5.12)continue;
    if(x>-3 && x<13 && z<-7 && z>-26){
      let dist2=Infinity,height=0;
      for(const {a,d,len2} of segments){
        const dx=x-a.x,dz=z-a.z,t=THREE.MathUtils.clamp((dx*d.x+dz*d.z)/len2,0,1);
        const square=(dx-t*d.x)**2+(dz-t*d.z)**2;
        if(square<dist2){dist2=square;height=y-a.y-t*d.y;}
      }
      // Retain the banks down at ground level; give the walking sightline more clearance above them.
      const clearance=.70+Math.min(1.05,Math.max(0,height)*.9)+radius;
      if(height>-.23 && height<5.5 && dist2<clearance*clearance)continue;
    }
    if(kept!==start)bytes.copyWithin(kept,start,start+32);
    kept+=32;
  }
  return bytes.slice(0,kept);
}

// Give the graded trail an earthen shoulder where the original scan has no back surface.
function addBanks(scene,edges) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(256,256);
  let seed=231;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const fields=[4,12,32,64].map(n=>({n,data:Float32Array.from({length:n*n},rand)}));
  function sample({n,data},u,v){
    const a=u*n,b=v*n,i=Math.floor(a),j=Math.floor(b);
    const at=(x,y)=>data[(x%n)+(y%n)*n];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(i,j),at(i+1,j),a-i),
      THREE.MathUtils.lerp(at(i,j+1),at(i+1,j+1),a-i),b-j);
  }
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const [a,b,c,d]=fields.map(f=>sample(f,x/256,y/256));
    const moss=THREE.MathUtils.smoothstep(a*.48+b*.31+c*.21,.31,.61);
    const grit=(rand()-.5)*34+(c-.5)*43+(d-.5)*28;
    img.data.set([100+moss*14+grit,85+moss*43+grit,62-moss*13+grit,255],4*(x+y*256));
  }
  ctx.putImageData(img,0,0);
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;
  const positions=[],uv=[],indices=[];
  for(const side of ['left','right']){
    const first=positions.length/3;
    edges.forEach((e,i)=>{
      const dir=e[side].clone().sub(e.center).setY(0).normalize();
      for(const [j,reach] of [-.10,.13,.48,.93,1.65,2.8,4.1].entries()){
        const p=e[side].clone().addScaledVector(dir,reach);
        const grain=Math.sin(p.z*2.3+p.x*1.7)*.09+Math.sin(i*.91)*.11;
        p.y+=j===0?-.22:j===1?-.11:Math.min(.89,reach*.32)+grain;
        positions.push(...p.toArray());uv.push(p.x*.64,p.z*.64);
        if(i && j && !(side==='right' && i>gardenStairRange.first && i<=gardenStairRange.last)){
          const k=first+i*7+j; indices.push(k-8,k-1,k,k,k-7,k-8);
        }
      }
    });
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const bank=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0x777777,roughness:1,side:THREE.DoubleSide}));
  bank.name='石阶路肩';scene.add(bank);
}
export function buildStoneSteps(scene,hillside,paving) {
  const edges=trailEdges(hillside),vertices=[],uv=[],colors=[];
  let seed=731;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function face(a,b,c,d,shade){
    const u=.03+random()*.14,v=.025+random()*.09;
    for(const [p,s,t] of [[a,0,0],[b,1,0],[c,1,1],[a,0,0],[c,1,1],[d,0,1]]){
      vertices.push(...p.toArray());uv.push(u+s*.164,v+t*.08);colors.push(shade,shade*.99,shade*.93);
    }
  }
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i];
    const count=Math.max(1,Math.ceil((b.center.y-a.center.y)/.175));
    for(let j=0;j<count;j++){
      const lo=j/count,hi=(j+1)/count,top=THREE.MathUtils.lerp(a.center.y,b.center.y,(lo+hi)/2)+.035;
      function edgePoint(t,lane){
        const l=a.left.clone().lerp(b.left,t),r=a.right.clone().lerp(b.right,t);
        return l.lerp(r,lane);
      }
      const divide=random()<.42 ? [.0,.42+random()*.22,1] : [0,1];
      for(let k=1;k<divide.length;k++){
        const left=divide[k-1]+(k===1?-.055:.0015), right=divide[k]+(k===divide.length-1?.055:-.0015);
        const ring=[edgePoint(lo,left),edgePoint(lo,right),edgePoint(hi,right),edgePoint(hi,left)];
        const center=ring.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(.25);
        const bottom=ring.map(p=>p.clone().setY(top-.46));
        const rim=ring.map(p=>p.clone().setY(top-.025));
        const cap=ring.map(p=>p.clone().lerp(center,.035).setY(top));
        const tone=.75+random()*.19;
        face(...cap,tone);
        for(let n=0;n<4;n++){
          const m=(n+1)%4;
          face(cap[m],cap[n],rim[n],rim[m],tone*.95);
          face(rim[m],rim[n],bottom[n],bottom[m],tone*.82);
        }
      }
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geom.computeVertexNormals();
  const texture=paving.clone();
  texture.repeat.set(1,1); texture.offset.set(0,0);texture.needsUpdate=true;
  addBanks(scene,edges);
  const steps=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0x999999,vertexColors:true,side:THREE.DoubleSide,roughness:.95}));
  steps.name='山路石阶';scene.add(steps);return steps;
}

export function addStoneLamp(scene,paper,paving) {
  const group=new THREE.Group();group.name='溪畔石灯';group.position.copy(stoneLamp);
  const stone=new THREE.MeshStandardMaterial({color:0xe7ddbb,emissive:0x56594a,emissiveMap:paving,map:paving,roughness:.97});
  const bronze=new THREE.MeshStandardMaterial({color:0x554a34,metalness:.26,roughness:.73});
  function part(geo,mat,x,y,z){
    const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);return mesh;
  }
  function tier(y,height,base,top,mat=stone,sides=8){
    part(new THREE.CylinderGeometry(top,base,height,sides),mat,0,y,0);
  }
  tier(.09,.4,.36,.32);tier(.34,.14,.31,.21);tier(.51,.27,.195,.175);
  tier(.68,.12,.23,.34);tier(.76,.07,.34,.30);
  tier(.975,.39,.237,.244,paper,8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    part(new THREE.BoxGeometry(.032,.41,.032),bronze,.238*Math.sin(a),.974,.238*Math.cos(a));
  }
  tier(.974,.023,.247,.247,bronze);
  // Flared eave, shallow pagoda cap and rounded finial match the photographed lamp.
  tier(1.185,.075,.27,.46);tier(1.245,.056,.46,.43);
  tier(1.325,.108,.43,.235);tier(1.424,.09,.235,.114);tier(1.49,.052,.114,.074);
  part(new THREE.SphereGeometry(.10,12,10),stone,0,1.597,0);
  scene.add(group);
  return stoneLamp.clone().add(new THREE.Vector3(0,.97,0));
}




