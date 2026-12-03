import * as THREE from 'three';

function woodGrain() {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=128;
  const ctx=canvas.getContext('2d'), img=ctx.createImageData(512,128);
  for(let y=0;y<128;y++)for(let x=0;x<512;x++){
    const wave=y+.9*Math.sin(x*.018+y*.077)+1.4*Math.sin(x*.008);
    const g=6*Math.sin(wave*2.1)+4*Math.sin(wave*.69)+2*Math.cos(x+3*y);
    img.data.set([98+g,61+g*.72,41+g*.58,255],4*(y*512+x));
  }
  ctx.putImageData(img,0,0);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function addGuqin(parent) {
  const wood=new THREE.MeshStandardMaterial({map:woodGrain(),roughness:.57});
  const lacquer=new THREE.MeshStandardMaterial({color:0x482521,roughness:.33});
  const ebony=new THREE.MeshStandardMaterial({color:0x251c18,roughness:.48});
  const silk=new THREE.MeshStandardMaterial({color:0xe0ccad,roughness:.62});
  const pearl=new THREE.MeshStandardMaterial({color:0xf4dca9,roughness:.32});
  function part(geometry,mat,x,y,z) {
    const obj=new THREE.Mesh(geometry,mat);obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function box(x,y,z,w,h,d,mat) {return part(new THREE.BoxGeometry(w,h,d),mat,x,y,z);}
  box(0,.77,0,1.83,.075,.57,wood);
  for(const x of [-.73,.73]){
    for(const z of [-.19,.19]) box(x,.36,z,.07,.73,.07,wood);
    box(x,.205,0,.065,.06,.4,wood);
    box(x,.694,0,.08,.08,.47,wood);
  }
  for(const z of [-.19,.19])box(0,.693,z,1.51,.086,.05,wood);
  box(0,.212,0,1.47,.046,.05,wood);
  const base=.83;
  // A cambered lacquer soundboard with the broad head on the player's right.
  const outline=[[-.66,.077],[-.64,.092],[-.49,.09],[-.41,.076],[-.34,.086],
    [.17,.107],[.25,.124],[.35,.127],[.42,.117],[.47,.107],[.55,.119],[.64,.123],[.665,.113]];
  const positions=[],indices=[];
  for(const [x,width] of outline){
    for(let i=0;i<=12;i++){
      const t=i/6-1; positions.push(x,base+.031+.037*(1-t*t),t*width);
    }
    positions.push(x,base-.002,width*.96,x,base-.002,-width*.96);
  }
  for(let r=1;r<outline.length;r++)for(let i=0;i<15;i++){
    const j=(i+1)%15,a=(r-1)*15+i,b=(r-1)*15+j;
    indices.push(a,b,a+15,b,b+15,a+15);
  }
  for(let i=1;i<14;i++){
    const last=(outline.length-1)*15;indices.push(0,i+1,i,last,last+i,last+i+1);
  }
  const body=new THREE.BufferGeometry();
  body.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));body.setIndex(indices);body.computeVertexNormals();
  lacquer.side=THREE.DoubleSide;part(body,lacquer,0,0,0).name='古琴琴身';
  const from=-.615,to=.565;
  box(to,base+.067,0,.027,.031,.222,ebony);box(from,base+.057,0,.022,.022,.147,ebony);
  for(const x of [-.35,.47]) for(const z of [-.048,.048])box(x,.819,z,.048,.022,.031,ebony);
  for(let i=0;i<7;i++){
    const a=new THREE.Vector3(from,base+.071,(i-3)*.016),b=new THREE.Vector3(to,base+.083,(i-3)*.024);
    const wire=part(new THREE.CylinderGeometry(.00087+i*.00012,.00087+i*.00012,a.distanceTo(b),6),silk,0,0,0);
    wire.position.copy(a).lerp(b,.5);wire.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());
    part(new THREE.CylinderGeometry(.006,.004,.025,8),ebony,.58,base-.001,(i-3)*.024);
  }
  for(const fraction of [1/8,1/6,1/5,1/4,1/3,2/5,1/2,3/5,2/3,3/4,4/5,5/6,7/8]){
    const x=to-(to-from)*fraction;
    const k=outline.findIndex(s=>s[0]>=x);
    const [x0,w0]=outline[k-1],[x1,w1]=outline[k];
    const width=THREE.MathUtils.lerp(w0,w1,(x-x0)/(x1-x0));
    part(new THREE.SphereGeometry(fraction===.5?.006:.0047,8,6),pearl,x,base+.043,-width*.81).scale.y=.4;
  }
}

// Grade the cut back into the scanned hillside. Median surface heights keep isolated splats
// from lifting the new bank, and the apron runs beneath the surviving terrain at its far edge.
function fitTerraceBanks(scene,center,radius,direction,material,bytes){
  const sectors=48, distances=[5.5,8],samples=distances.map(()=>Array.from({length:sectors},()=>[]));
  const data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  for(let i=0;i<data.length;i+=8){
    const dx=data[i]-center.x,dz=data[i+2]-center.z,dy=data[i+1]-center.y;
    if(Math.abs(dx)>9||Math.abs(dz)>9||dy< -4||dy>7)continue;
    const r=Math.hypot(dx,dz);
    const k=(Math.round(Math.atan2(dx,dz)*sectors/(2*Math.PI))+sectors)%sectors;
    distances.forEach((d,j)=>{if(Math.abs(r-d)<.72)samples[j][k].push(dy);});
  }
  const heights=samples.map(row=>row.map(bin=>{
    bin.sort((a,b)=>a-b);return bin[Math.floor(bin.length*.5)]??0;
  }));
  const vertices=[],uv=[],indices=[];
  for(let k=0;k<=sectors;k++){
    const angle=k*2*Math.PI/sectors,forward=Math.sin(angle),side=Math.cos(angle);
    const fitted=heights.map(row=>(row[k%sectors]*2+row[(k+1)%sectors]+row[(k+sectors-1)%sectors])/4);
    for(const [j,[r,h]] of [[radius-.09,-.34],[radius+.40,-.23],[radius+.98,fitted[0]*.28-.15],
      [radius+1.63,fitted[0]*.69-.12],[5.5,fitted[0]-.12],[8,fitted[1]-.27]].entries()){
      const x=center.x+r*forward,z=center.z+r*side;
      const along=r*(direction.x*forward+direction.z*side),across=r*Math.abs(direction.x*side-direction.z*forward);
      const entrance=along<0?1-THREE.MathUtils.smoothstep(across,.83,1.55):0;
      const stairBase=Math.min(-.34,(along+radius-.29)*.57-.32);
      vertices.push(x,center.y+THREE.MathUtils.lerp(h,Math.min(h,stairBase),entrance),z);uv.push(x*.64,z*.64);
      if(k&&j){const n=k*6+j;indices.push(n,n-1,n-7,n-7,n-6,n);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const bank=new THREE.Mesh(g,material);bank.name='琴台护坡';scene.add(bank);
}
export function buildQinTerrace(scene,hillside,paving) {
  const pos=hillside.geometry.attributes.position;
  function middle(i){
    const a=new THREE.Vector3().fromBufferAttribute(pos,i);
    return hillside.localToWorld(a.lerp(new THREE.Vector3().fromBufferAttribute(pos,i+1),.5));
  }
  const end=middle(pos.count-2),direction=end.clone().sub(middle(pos.count-4)).setY(0).normalize();
  const radius=3.0,center=end.clone().addScaledVector(direction,radius-.29);
  const group=new THREE.Group();group.name='山顶琴台';group.position.copy(center);
  group.rotation.y=Math.atan2(-direction.x,-direction.z);
  scene.add(group);
  const tex=paving.clone();tex.offset.set(0,0);tex.repeat.set(1,1);tex.needsUpdate=true;
  const stone=new THREE.MeshStandardMaterial({map:tex,color:0xd1cbbb,emissive:0x555953,emissiveMap:tex,roughness:.95});
  const rim=stone.clone();rim.color.setHex(0xa9a99a);
  function disc(top,bottom,height,y,mat){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,height,96),mat);
    mesh.position.y=y;group.add(mesh);return mesh;
  }
  disc(radius-.055,radius+.33,1.33,-.78,rim);
  disc(radius+.025,radius-.045,.14,-.105,rim);
  const floor=disc(radius,radius+.025,.076,-.018,stone);
  const uv=floor.geometry.attributes.uv,verts=floor.geometry.attributes.position;
  for(let i=0;i<verts.count;i++) if(verts.getY(i)>0)uv.setXY(i,verts.getX(i)/2.28,verts.getZ(i)/2.28);
  // Capstones form a narrow continuous border with shallow radial joints.
  const border=[],colors=[],borderUV=[];
  const vertex=(angle,r,tone)=>{
    const x=Math.sin(angle)*r,z=Math.cos(angle)*r;
    border.push(x,.025,z);colors.push(tone,tone,tone*.96);borderUV.push(x/2.2,z/2.2);
  };
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20+.0018,b=(i+1)*Math.PI/20-.0018,tone=.81+.09*Math.cos(i*2);
    for(const [ang,r] of [[a,2.69],[a,3],[b,3],[a,2.69],[b,3],[b,2.69]])vertex(ang,r,tone);
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,arr,stride] of [['position',border,3],['color',colors,3],['uv',borderUV,2]])geo.setAttribute(name,new THREE.Float32BufferAttribute(arr,stride));
  geo.computeVertexNormals();const borderMat=rim.clone();borderMat.side=THREE.DoubleSide;borderMat.vertexColors=true;
  group.add(new THREE.Mesh(geo,borderMat));
  addGuqin(group);group.updateWorldMatrix(true,true);
  const lampBases=[55,135,225,305].map(a=>group.localToWorld(new THREE.Vector3(2.64*Math.sin(a*Math.PI/180),.026,2.64*Math.cos(a*Math.PI/180))));
  const local=new THREE.Vector3();
  return {group,center,radius,floor,lampBases,fitBanks(bytes){fitTerraceBanks(scene,center,radius,direction,scene.getObjectByName('石阶路肩').material,bytes);},blocked(x,z){
    if(Math.abs(x-center.x)>radius+.3||Math.abs(z-center.z)>radius+.3)return false;
    group.worldToLocal(local.set(x,center.y,z));
    return (Math.abs(local.x)<1.08 && Math.abs(local.z)<.44) || (Math.abs(local.x)<.44 && local.z>=0 && local.z<.94) ||
      lampBases.some(p=>(p.x-x)**2+(p.z-z)**2<.29**2);
  }};
}


