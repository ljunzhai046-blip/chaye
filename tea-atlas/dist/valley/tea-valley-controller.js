import { addValleyCharacters } from './characters.js';
import { installTeaQuest } from './tea-quest.js';
import { installFarewell } from './farewell.js';
import { buildTeaGarden } from './tea-garden.js';
import { buildQinTerrace } from './qin-terrace.js';
import { buildStoneSteps, clearTrailSplats } from './hillside-path.js';
import { readWeather } from '../weather-selection.js';
import { valleySky, precipitation } from './atmosphere.js';
import * as THREE from 'three';
import { SparkRenderer, SplatMesh, dyno } from '@sparkjsdev/spark';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildWorkshop } from './workshop.js';
import { furnishWorkshop } from './workshop-interior.js';
import { addNightLights } from './night-lights.js';
import { installQinDialogue } from './lilanxiang-scene.js';
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;

function waterfallModifier(time) {
  const type = { gsplat: dyno.Gsplat };
  return dyno.dynoBlock(type, type, ({ gsplat }) => {
    return new dyno.Dyno({
      inTypes: { ...type, time: 'float' },
      outTypes: type,
      inputs: { gsplat, time },
      statements: ({ inputs, outputs }) => [`
        ${outputs.gsplat} = ${inputs.gsplat};
        {
          vec3 p = ${inputs.gsplat}.center;
          float t = ${inputs.time};
          // Surveyed in Y-up coordinates. The sheets descend toward +X,
          // spreading into foam where they meet the pool.
          float pool = 1.0 - smoothstep(-7.0, -6.50, p.y);
          float channel = p.z * 4.2 + 0.5 * sin(p.z * 9.0);
          float phase = fract(1.8 * t + p.y * 2.1 + 0.38 * sin(channel) + 0.14 * sin(p.z * 19.0));
          float pulse = sin(6.283185 * phase);
          float travel = phase - 0.5;
          float foot = sin(p.z * 11.0 + t * 4.3);
          vec3 stepDown = vec3(0.15, -0.23, 0.018);
          vec3 foam = vec3(0.26, 0.055 * foot, 0.11 * sin(channel));
          ${outputs.gsplat}.center += mix(stepDown, foam, pool) * travel;
          ${outputs.gsplat}.rgba.rgb *= 0.96 + 0.16 * pulse + 0.08 * sin(p.y * 13.0 + t * 10.0 - channel);
          ${outputs.gsplat}.rgba.a *= 0.80 + 0.20 * sin(3.141593 * phase);
        }`],
    }).outputs;
  });
}

export class TeaValley {
  constructor(options = {}) {
    this.options = {
      container: document.body,
      
      glbUrl: './tea-valley-walk.glb',
      courtyardTexture: './textures/courtyard-basecolor.png',
      footpathTexture: './textures/footpath-basecolor.png',
      waterMask: './water-mask.png',
      cycleSeconds: 1440,
      startHour: 7,
      walkSpeed: 3.0,
      ...options,
    };
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.manualHour = null;
    this.weather = readWeather();
    this.keys = new Set();
    this.walkMode = false;
    this.locked = false;
    this.ready = false;
  }

  async init() {
    const o = this.options;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    o.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1410);
    scene.fog = new THREE.FogExp2(0x0b1410, 0.008);
    this.scene = scene;
    const panorama = await new THREE.TextureLoader().loadAsync(new URL('./mountain-sky.png', import.meta.url).href);
    panorama.colorSpace = THREE.SRGBColorSpace;
    panorama.wrapS = THREE.RepeatWrapping;
    const skyGeometry = new THREE.SphereGeometry(350, 80, 48);
    skyGeometry.scale(-1, 1, 1);
    this.skyDome = new THREE.Mesh(skyGeometry, valleySky(panorama));
    this.skyDome.renderOrder = -100;
    scene.add(this.skyDome);

    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 600);
    camera.position.set(-16, 22, -16);
    this.camera = camera;

    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x243018, 1.3);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    this.sun.position.set(28, 48, 22);
    scene.add(this.sun);
    this.moon = new THREE.DirectionalLight(0x9fb8ff, 0.0);
    this.moon.position.set(-26, 30, -18);
    scene.add(this.moon);

    this.spark = new SparkRenderer({ renderer });
    scene.add(this.spark);

    const gltf = await new GLTFLoader().loadAsync(o.glbUrl);
    this.gltf = gltf.scene;
    this.gltf.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
    });
    scene.add(this.gltf);
    this.deck = this.gltf.getObjectByName('Walk_Courtyard');
    this.footpath = this.gltf.getObjectByName('Walk_Footpath');
    const hillside = this.gltf.getObjectByName('Walk_Hillside');
    hillside.visible = false;
    this.hillSteps=buildStoneSteps(scene,hillside,this.deck.material.map);
    this.qinTerrace=buildQinTerrace(scene,hillside,this.deck.material.map);
    this.teaGarden=buildTeaGarden(scene,hillside,scene.getObjectByName('石阶路肩').material);
    this.walkSurfaces = [this.deck, this.footpath, hillside, this.qinTerrace.floor, this.teaGarden.ground];
    this.workshop = buildWorkshop();
    scene.add(this.workshop.shell);
    this.updatePrecipitation = precipitation(scene,this.workshop.shell);
    this.updateNightLights = addNightLights(scene, this.workshop.shell, this.footpath, hillside, this.deck.material.map,this.qinTerrace.lampBases);
    this.water = this.gltf.getObjectByName('Water_River');

    for (const mesh of [this.deck, this.footpath]) {
      const mat = mesh.material;
      mat.side = THREE.DoubleSide;
      mat.transparent = true;
      mat.opacity = mesh === this.deck ? .82 : .88;
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = .65;
      mat.map.repeat.set(1, 1);
      mat.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      mesh.renderOrder = 100;
      this.addLeafShadows(mat);
    }
    this.buildWaterMaterial(await new THREE.TextureLoader().loadAsync(o.waterMask));
    const points = this.gltf.getObjectByName('TeaValley_Clean');
    const bytes = await gltf.parser.getDependency('bufferView', points.userData.splatBufferView);
    points.visible = false;
    const packed = new Uint8Array(bytes);
    const cascadeBytes = (points.userData.waterfallSplatCount ?? 0) * 32;
    const split = packed.length - cascadeBytes;
    this.teaGarden.fitBanks(packed.subarray(0,split));
    this.qinTerrace.fitBanks(packed.subarray(0,split));
    this.splat = new SplatMesh({ fileBytes: clearTrailSplats(packed.subarray(0,split),hillside,this.qinTerrace,this.teaGarden), fileType: 'splat' });
    scene.add(this.splat);
    if (cascadeBytes) {
      this.cascadeTime = dyno.dynoFloat(0);
      this.cascade = new SplatMesh({
        fileBytes: packed.slice(split),
        fileType: 'splat',
        objectModifier: waterfallModifier(this.cascadeTime),
      });
      scene.add(this.cascade);
      await this.cascade.initialized;
    }
    await Promise.all([this.splat.initialized, furnishWorkshop(this.workshop, this.deck)]);
    this.raycaster = new THREE.Raycaster();
    const trail = this.footpath.geometry.getAttribute('position');
    // Start on the approach with the terrace ahead and the hillside in view.
    const start = new THREE.Vector3().fromBufferAttribute(trail, trail.count-2);
    start.lerp(new THREE.Vector3().fromBufferAttribute(trail, trail.count-1), .5);
    this.footpath.localToWorld(start);
    camera.position.copy(start);
    camera.position.y += 1.65;
    camera.rotation.order = 'YXZ';
    camera.lookAt(-.7,-5.1,8);
    this.gltf.updateMatrixWorld(true);
    this.bamboo = [];
    this.gltf.traverse(obj => {
      if (obj.userData.valleyRole === 'bankBamboo') {
        obj.rotation.reorder('YXZ');
        obj.material.alphaToCoverage = true;
        this.bamboo.push(obj);
      }
    });
    this.updateCharacters = await addValleyCharacters(scene,this.qinTerrace.group);
    this.teaQuest = installTeaQuest(this);
    this.farewell = await installFarewell(this,hillside);
    this.dialogue = installQinDialogue(this);
    this.createGradeOverlay();
    this.bindInput();
    this.createMist();
    this.ready = true;
    this.startedAt = performance.now();
    this.clock.start();
    this.animate();
    return this;
  }

  addLeafShadows(material) {
    this.shadowHour ??= { value: 7 };
    material.onBeforeCompile = shader => {
      shader.uniforms.valleyHour = this.shadowHour;
      shader.vertexShader = 'varying vec3 valleyPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n valleyPos = (modelMatrix * vec4(position, 1.)).xyz;');
      shader.fragmentShader = 'varying vec3 valleyPos; uniform float valleyHour;\n' + shader.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>
        vec2 p = valleyPos.xz + vec2(sin(valleyHour*.26)*3., cos(valleyHour*.26)*2.);
        float canopy = sin(p.x*2.+sin(p.y*2.6)) + sin(p.y*3.1+p.x*.7);
        diffuseColor.rgb *= 1. - .16*smoothstep(.1,1.2,canopy)*max(0.,sin((valleyHour-6.)*.262));`);
    };
  }

  buildWaterMaterial(mask) {
    if (!this.water) return;
    const uniforms = {
      uTime: { value: 0 },
      uMask: { value: mask },
      uDeep: { value: new THREE.Color(0x073c3d) },
      uShallow: { value: new THREE.Color(0x2b8f86) },
      uSun: { value: new THREE.Color(0xfff1c9) },
      uOpacity: { value: 0.72 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(uv.x * 38.0 + uTime * 1.6) * 0.035
               + sin(uv.y * 55.0 - uTime * 1.25) * 0.025;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMask;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSun;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          float m = texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).r;
          if (m < 0.035) discard;
          float flowA = sin(vUv.x * 70.0 + uTime * 2.1 + sin(vUv.y * 14.0) * 1.8);
          float flowB = sin(vUv.y * 95.0 - uTime * 1.5 + vUv.x * 12.0);
          float ripple = flowA * 0.5 + flowB * 0.5;
          float band = 0.5 + 0.5 * sin(vUv.x * 28.0 + vUv.y * 44.0 + uTime * 2.4);
          vec3 col = mix(uDeep, uShallow, clamp(0.45 + ripple * 0.35, 0.0, 1.0));
          col += uSun * pow(max(0.0, flowA * flowB), 8.0) * 0.55;
          col += vec3(0.04, 0.10, 0.09) * band * 0.35;
          float alpha = (0.38 + 0.35 * (0.5 + 0.5 * ripple)) * m * uOpacity;
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.water.material = mat;
    this.water.renderOrder = 90;
    this.waterUniforms = uniforms;
  }

  createMist() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const glow = ctx.createRadialGradient(64,64,1,64,64,64);
    glow.addColorStop(0,'white'); glow.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=glow; ctx.fillRect(0,0,128,128);
    const map = new THREE.CanvasTexture(canvas);
    const banks=[[-13,-5.75,2,15],[-3,-5.62,-4,14],[9,-5.4,4,14],[15,-4.9,16,18],
      [-16,-2,-17,25],[6,-2.05,-18,18],[-2,1,-31,32],[20,.1,-25,26]];
    this.mist = banks.map(([x,y,z,width],i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));
      sprite.position.set(x,y,z); sprite.userData.baseX=x;
      sprite.scale.set(width,2.8+i%3,1); sprite.renderOrder=104;
      this.scene.add(sprite); return sprite;
    });
  }

  createGradeOverlay() {
    const el = document.createElement('div');
    el.id = 'tea-grade';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;transition:background 1.2s linear;';
    document.body.appendChild(el);
    this.gradeEl = el;
  }

  bindInput() {
    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
    });
    const canvas = this.renderer.domElement;
    let drag;
    canvas.onpointerdown = e => {
      drag = { id:e.pointerId, x:e.clientX, y:e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = e => {
      if(this.locked)return;
      if (drag?.id !== e.pointerId) return;
      this.camera.rotation.y -= (e.clientX - drag.x) * .004;
      this.camera.rotation.x = THREE.MathUtils.clamp(this.camera.rotation.x - (e.clientY - drag.y)*.004, -1.35, 1.35);
      drag.x = e.clientX; drag.y = e.clientY;
    };
    canvas.onlostpointercapture = () => { drag = null; };
    const arrows = {ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'};
    addEventListener('keydown', e => {
      if (arrows[e.code]) e.preventDefault();
      this.keys.add(arrows[e.code] || e.code);
    });
    addEventListener('keyup', e => this.keys.delete(arrows[e.code] || e.code));
    addEventListener('blur', () => this.keys.clear());
    for (const btn of document.querySelectorAll('[data-move]')) {
      btn.onpointerdown = e => { btn.setPointerCapture(e.pointerId); this.keys.add(btn.dataset.move); };
      btn.onlostpointercapture = () => this.keys.delete(btn.dataset.move);
    }
  }

  updateWalk(dt) {
    if (this.locked) return;
    const speed = this.options.walkSpeed;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const move = new THREE.Vector3();
    if (this.keys.has('KeyW')) move.add(forward);
    if (this.keys.has('KeyS')) move.sub(forward);
    if (this.keys.has('KeyD')) move.add(right);
    if (this.keys.has('KeyA')) move.sub(right);
    if (move.lengthSq() === 0) return;
    move.normalize().multiplyScalar(speed * dt);

    const tryMove = (dx, dz) => {
      const x = this.camera.position.x + dx;
      const z = this.camera.position.z + dz;
      if (this.workshop.blocked(x,z) || this.qinTerrace.blocked(x,z) || this.teaGarden.blocked(x,z)) return false;
      this.raycaster.set(new THREE.Vector3(x, 8, z), new THREE.Vector3(0, -1, 0));
      this.raycaster.far = 40;
      const hits = this.raycaster.intersectObjects(this.walkSurfaces, false);
      if (!hits.length) return false;
      this.camera.position.set(x, hits[0].point.y + 1.65, z);
      return true;
    };
    if (!tryMove(move.x, move.z)) {
      tryMove(move.x, 0);
      tryMove(0, move.z);
    }
  }

  setTimeOfDay(hour) {
    const h = ((hour % 24) + 24) % 24;
    this.hour = h;
    this.shadowHour.value = h;
    const day = clamp01(Math.sin(((h - 6) / 12) * Math.PI));
    const dawn = Math.max(0, 1 - Math.abs(h - 6.5) / 2.2);
    const dusk = Math.max(0, 1 - Math.abs(h - 18.0) / 2.4);
    const night = 1 - clamp01(Math.sin(((h - 6) / 12) * Math.PI) * 4.0);
    this.updateNightLights(night, this.elapsed, this.renderer.getPixelRatio());

    const sunAz = ((h - 6) / 12) * Math.PI;
    const elevation=Math.sin(sunAz);
    const cloudiness={sunny:0,cloudy:.97,rain:1,snow:1}[this.weather] ?? 0;
    const storm={sunny:0,cloudy:.38,rain:.91,snow:.26}[this.weather] ?? 0;
    const u=this.skyDome.material.uniforms;
    const dt=Math.min(.2,Math.max(0,this.elapsed-(this.lastAtmosphereTime??this.elapsed)));
    const blend=this.lastAtmosphereTime==null?1:1-Math.exp(-dt*2);
    this.lastAtmosphereTime=this.elapsed;
    u.cover.value=lerp(u.cover.value,cloudiness,blend);
    u.storm.value=lerp(u.storm.value,storm,blend);
    const shade=u.cover.value;
    u.sunDir.value.set(Math.cos(sunAz),.88*elevation+.20,-.43*elevation).normalize();
    u.moonDir.value.set(-Math.cos(sunAz),-.88*elevation+.20,.43*elevation).normalize();
    u.day.value=THREE.MathUtils.smoothstep(elevation,-.18,.30);
    u.twilight.value=Math.max(dawn,dusk);
    u.time.value=this.elapsed;
    this.sun.position.copy(u.sunDir.value).multiplyScalar(70);
    this.moon.position.copy(u.moonDir.value).multiplyScalar(70);
    this.sun.intensity=(.15+day*3.2)*(1-.86*shade);
    this.sun.color.setRGB(1,.86+day*.1,.66+day*.24);
    for(const mesh of [this.deck,this.footpath,this.hillSteps]) mesh.material.emissiveIntensity=(.24+day*.68)*(1-.24*shade);
    this.hemi.intensity=.22+day*1.1+night*.36+shade*day*.38;
    this.moon.intensity=night*.84*(1-.72*shade);
    this.updatePrecipitation(this.weather,this.camera,this.elapsed,night,this.renderer.getPixelRatio());
    const dayCol = new THREE.Color(0xbfd7e6);
    const nightCol = new THREE.Color(0x0a1420);
    const sky = nightCol.clone().lerp(dayCol, clamp01(day * 2.4));
    this.skyDome.position.copy(this.camera.position);
    this.skyDome.position.y += 64;
    const daylight = 1 - night;
    const diffuse=1-daylight*.23*shade;
    this.splat.recolor.setRGB((.29+daylight*.71)*diffuse,(.34+daylight*.66)*diffuse,(.46+daylight*.54)*(diffuse+.035*shade));
    if (this.cascade) this.cascade.recolor.copy(this.splat.recolor);
    if (this.bamboo.length) this.bamboo[0].material.color.setRGB(
      .20 + daylight * .95, .25 + daylight * .82, .38 + daylight * .40
    );
    sky.lerp(new THREE.Color(night>.8 ? 0x182233 : 0x94a0ac),shade*.62);
    const morning=THREE.MathUtils.smoothstep(h,4.5,6.15)*(1-THREE.MathUtils.smoothstep(h,6.5,10));
    this.skyDome.material.uniforms.morning.value=morning;
    sky.lerp(new THREE.Color(0xc4d2ca),morning*.72);
    this.scene.fog.color.copy(sky);
    this.mist.forEach((sprite,i) => {
      sprite.material.color.copy(sky);
      sprite.visible = morning > 0; sprite.material.opacity = morning*(.18+.045*(i%3));
      sprite.position.x = sprite.userData.baseX + Math.sin(this.elapsed*.04+i)*3;
    });
    this.scene.fog.density = 0.004 + u.storm.value*.012 + night * 0.012 + morning * .038;
    this.renderer.toneMappingExposure = 0.58 + day * 0.55 + night * .29;

    let grade = 'rgba(0,0,0,0)';
    if (night > 0.35) grade = `rgba(8,18,38,${night * .11})`;
    else if (Math.max(dawn, dusk) > 0.35) grade = `rgba(255,132,64,${(0.025 + Math.max(dawn, dusk) * 0.045)*(1-shade)})`;
    this.gradeEl.style.background = grade;
    if (this.stoneMats) {
      const k = 0.75 + day * 0.55;
      for (const m of this.stoneMats) m.color.setRGB(k, k, k);
    }
    this.waterUniforms.uSun.value.setRGB(1.0, 0.86 + day * 0.1, 0.66 + day * 0.24);
    this.waterUniforms.uSun.value.multiplyScalar((1-.76*shade)*(.34+.66*daylight));
    this.waterUniforms.uOpacity.value = 0.55 + day * 0.2;
    this.hour = h;
  }

  animate = () => {
    if (!this.ready) return;
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed = (performance.now() - this.startedAt) / 1000;
    this.dialogue?.update(dt);
    this.camera.updateMatrixWorld();
    this.teaQuest.update();
    this.updateWalk(dt);
    this.updateCharacters(this.camera,this.elapsed);
    this.farewell.update(this.elapsed);
    const gust = Math.pow(Math.max(0, Math.sin(this.elapsed * .34)), 6);
    this.bamboo.forEach((plant, i) => {
      plant.rotation.z = Math.sin(this.elapsed * 1.1 + i * 1.3) * (.003 + .022 * gust);
    });
    if (this.cascade) {
      const sampleTime = Math.floor(this.elapsed * 30) / 30;
      if (sampleTime !== this.cascadeTime.value) {
        this.cascadeTime.value = sampleTime;
        this.cascade.updateVersion();
      }
    }
    const hour = this.manualHour != null
      ? this.manualHour
      : (this.options.startHour + (this.elapsed / this.options.cycleSeconds) * 24) % 24;
    this.setTimeOfDay(hour);
    this.waterUniforms.uTime.value = this.elapsed;
    this.renderer.render(this.scene, this.camera);
  };
}







