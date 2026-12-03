import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

// Local X follows the platform's long paving joints. Elevation zero is terrace level.
export function buildWorkshop() {
  const shell = new THREE.Group();
  shell.name = 'TeaWorkshop';
  shell.position.set(.33, -6.8, 10.24);
  shell.rotation.y = -.245;
  const batches = new Map();
  const walls = [];
  let seed = 72;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  function finish(name, rgb, grain) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const ripple = Math.sin(x * .049 + Math.sin(y * .0245) * 1.8);
        const fleck = (random() - .5) * 15 + ripple * 4 + 3 * Math.cos(y * .098 + ripple);
        const fiber = grain ? 6 * Math.sin(x * .54 + ripple * 3) : 0;
        const i = 4 * (y * 256 + x);
        rgb.forEach((c, k) => pixels.data[i + k] = c + fleck + fiber);
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({name, map, roughness: .96});
  }
  const plaster = finish('石灰泥墙', [191,181,155]);
  const timber = finish('旧栗木', [98,74,51], true);
  const stone = [finish('灰石', [109,111,98]), finish('苔青石', [105,108,91])];
  const tiles = [finish('青瓦', [80,86,84]), finish('烟灰瓦', [87,88,81])];
  function add(geometry, material, x, y, z, rx=0, ry=0, rz=0) {
    geometry.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function box(x,y,z,w,h,d,mat,rx=0,rz=0) {
    add(new THREE.BoxGeometry(w,h,d),mat,x,y,z,rx,0,rz);
  }

  // Side-wall openings are measured along Z, eave-wall openings along X.
  function wall(side, at, half, openings) {
    const piece = (a,b,low,high,depth,mat) => {
      const mid=(a+b)/2, h=(high+low)/2;
      if(side) box(at,h,mid,depth,high-low,b-a,mat);
      else box(mid,h,at,b-a,high-low,depth,mat);
    };
    function panel(a,b,low= -.32,high=2.95) {
      if (b <= a) return;
      piece(a,b,low,high,.18,plaster);
      if(low > 0) return;
      walls.push(side ? [at-.11,at+.11,a,b] : [a,b,at-.11,at+.11]);
      for(let row=0;row<3;row++){
        let left=a;
        while(left<b-.004){
          const right=Math.min(b,left+.45+random()*.55);
          piece(left,right-.003,-.31+row*.27,-.045+row*.27,.22,stone[random()<.6?0:1]);
          left=right;
        }
      }
    }
    let start=-half;
    for(const [a,b,isDoor] of openings){
      panel(start,a);
      const head=isDoor?2.45:2.48;
      panel(a,b,head,2.95);
      if(!isDoor){
        panel(a,b,-.32,.96);
        piece(a-.08,b+.08,.92,1.03,.3,timber);
        for(let t=a+.25;t<b-.1;t+=.26) piece(t-.025,t+.025,1,head,.075,timber);
        piece(a,b,1.81,1.86,.08,timber);
      }
      piece(a-.06,a+.06,isDoor?-.24:.96,head,.25,timber);
      piece(b-.06,b+.06,isDoor?-.24:.96,head,.25,timber);
      piece(a-.09,b+.09,head,head+.14,.27,timber);
      start=b;
    }
    panel(start,half);
    piece(-half-.1,half+.1,2.83,3.02,.24,timber);
  }
  wall(false,-3.45,4.15,[[-2.65,-.67,true],[.35,2.85,false]]);
  wall(false,3.45,4.15,[[-3.1,-.7,false],[.55,2.95,false]]);
  wall(true,4.15,3.45,[[-2.55,-1.1,false],[-.1,1.95,true]]);
  wall(true,-4.15,3.45,[[-2.3,-.75,false],[.65,2.2,false]]);
  for (const x of [-4.15,4.15]) {
    for(const z of [-3.45,3.45]) box(x,1.35,z,.24,3.28,.24,timber);
    // Gable infill with a flush timber collar beam.
    const triangle = new THREE.Shape();
    triangle.moveTo(-3.45,0);triangle.lineTo(3.45,0);triangle.lineTo(0,1.46);triangle.closePath();
    add(new THREE.ExtrudeGeometry(triangle,{depth:.16,bevelEnabled:false}),plaster,x-.08,2.94,0,0,Math.PI/2);
    box(x,3.58,0,.22,1.4,.16,timber);
  }

  const pitch=.425, ridge=4.44, angle=Math.atan(pitch), span=4.07;
  for(const sign of [-1,1]){
    box(0,ridge-pitch*span/2,sign*span/2,9.44,.12,span/Math.cos(angle),tiles[0],sign*angle);
    for(let x=-4.55;x<=4.6;x+=.65)
      box(x,ridge-.13-pitch*span/2,sign*span/2,.09,.14,span/Math.cos(angle),timber,sign*angle);
    // Overlapping half-round tile caps, staggered joints down each roof channel.
    for(let col=0;col<39;col++){
      const x=-4.56+col*.24;
      for(let row=0;row<10;row++){
        const z=(row+.5)*span/10;
        const geo=new THREE.CylinderGeometry(.073,.087,span/10/Math.cos(angle)+.025,8,1,false);
        add(geo,tiles[random()<.7?0:1],x,ridge+.071-pitch*z,sign*z,Math.PI/2+sign*angle);
      }
    }
  }
  box(0,ridge+.13,0,9.52,.18,.22,tiles[1]);
  for(const [material,parts] of batches) {
    const geometry=mergeGeometries(parts);
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=material.name;
    shell.add(mesh);
    parts.forEach(p=>p.dispose());
  }
  shell.updateMatrixWorld(true);
  const local=new THREE.Vector3();
  return {shell, obstacles:walls, blocked(x,z) {
    shell.worldToLocal(local.set(x,0,z));
    return walls.some(([left,right,back,front])=>
      Math.hypot(local.x-THREE.MathUtils.clamp(local.x,left,right),
                 local.z-THREE.MathUtils.clamp(local.z,back,front)) < .21);
  }};
}
