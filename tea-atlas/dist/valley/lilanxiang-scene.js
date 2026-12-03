// 琴台初见：走到高台前，点击琴台（或抚琴的栗兰香），与她对话。
// 剧情文本在此处集中修改，其余是镜头与对话框逻辑。
import * as THREE from 'three';
import { valleyText } from './valley-language.js';

export const QIN_SCENE = [
  { who: 'narration', text: '雾从谷底一寸一寸漫上来，漫过石阶，漫过茶垄，把高台上那方青石洗得发亮。台上有人抚琴，弦声不高，却压得住满谷的风。听见脚步，她抬手按住余音，像按住一尾将逝的流水。' },
  { who: 'luyu', text: '叨扰了。敢问仙子，此是何地？晨起时行囊尚在榻边，转眼人已立在这谷中。' },
  { who: 'lanxiang', text: '此处名唤茶谷。天下茶叶皆有灵，灵无所归，便聚成这一方山水、一川风露。大人能踏进来，想是与茶素有渊源。' },
  { who: 'lanxiang', text: '只是……还未敢请教大人名讳。' },
  { who: 'luyu', text: '在下陆羽，字鸿渐，竟陵人氏。生而孤露，长于禅院，半世无甚可称，唯与茶有缘——见一味，记一味；闻一香，录一香。只怕记得太迟，忘得太快。至于今日何以至此，实在不知。' },
  { who: 'narration', text: '她起身敛衽，裙裾扫过石面，轻得像一片叶子落下。' },
  { who: 'lanxiang', text: '原来是陆大人。属下栗兰香，在此候您已久了。' },
  { who: 'luyu', text: '栗兰香——这名字，有讲究。' },
  { who: 'lanxiang', text: '茶魂本无姓。信阳山中有一种毛尖，火功过后带一点熟栗的甜，回甘里又藏一缕兰气。喝过的人，便那样唤我。' },
  { who: 'lanxiang', text: '名字是人给的。没有人再唤，名字也就淡了。' },
  { who: 'lanxiang', text: '这些年人间事忙，茶事渐轻。新焙的只顾赶早，旧法无人再问；一盏茶从山上下来，只剩一个价钱，再没有人问它姓甚名谁、生在何岩、经过哪一场雨。' },
  { who: 'lanxiang', text: '茶叶们的灵，一日淡似一日。它们知道自己正在被遗忘——所以才惊动了您。今日之会，是属下们请您来的。不告而取，还望大人见谅。' },
  { who: 'luyu', text: '这有何妨。我素日喜茶、爱茶，平生志愿，本就是把天下的茶，一味一味收录下来。有人肯记，茶便不亡。此来正好，何谈见谅。' },
  { who: 'narration', text: '她眼里的光落下来，落在弦上；弦便轻轻应了一声。' },
  { who: 'lanxiang', text: '大人此言，甚慰吾心。属下这便向上禀报——只是仙凡往来，路远费时，一时半刻回不来。' },
  { who: 'lanxiang', text: '这山间生着毛尖，今年雨水调匀，芽肥毫密，是难得的好品质。大人不妨去采一采，制一制，再亲手瀹一盏。' },
  { who: 'lanxiang', text: '茶是记在纸上的，也是记在舌上的。您亲自尝过了，才算真的没有忘。' },
  { who: 'lanxiang', text: '诸事妥帖之后，属下来送您。' },
  { who: 'narration', text: '她重新坐回琴前，指尖落下。琴声再起时，雾已漫上台阶；山下那一畦一畦的茶垄，绿得发亮。' },
].map(({ who, text }) => ({ who, text: valleyText(text) }));

const NAMES = { luyu: valleyText('陆羽'), lanxiang: valleyText('栗兰香') };
const TAU = Math.PI * 2;
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

const STYLE = `
.qin-scene{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center;
  padding:0 3vw max(6vh,2.4rem);font-family:"Songti SC","Source Han Serif SC",serif;
  pointer-events:none;opacity:0;transition:opacity .5s ease}
.qin-scene[data-open="true"]{opacity:1;pointer-events:auto;cursor:pointer}
.qin-scene::before{content:"";position:absolute;inset:0;
  background:radial-gradient(150% 100% at 50% 108%,rgba(5,16,12,.88) 0%,rgba(5,16,12,.44) 44%,rgba(5,16,12,0) 78%)}
.qin-scene__portraits{position:absolute;inset:4% 0 max(6vh,2.4rem);overflow:hidden;pointer-events:none;text-align:center}
.qin-scene__portraits img{height:140%;max-width:96vw;object-fit:contain;object-position:center top;
  vertical-align:top;filter:drop-shadow(0 3px 8px rgba(10,18,11,.3))}
.qin-scene__box{position:relative;width:min(44rem,100%);padding:1.45rem 1.9rem 1.65rem;
  background:linear-gradient(180deg,rgba(11,28,23,.86),rgba(7,19,15,.95));
  border:1px solid rgba(206,184,133,.30);border-radius:2px;
  box-shadow:0 20px 60px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,248,222,.05)}
.qin-scene__box::before,.qin-scene__box::after{content:"";position:absolute;left:1rem;right:1rem;height:1px;
  background:linear-gradient(90deg,transparent,rgba(206,184,133,.42),transparent)}
.qin-scene__box::before{top:.5rem}.qin-scene__box::after{bottom:.5rem}
.qin-scene__name{position:absolute;top:-.85rem;left:1.5rem;padding:.16rem .85rem;font-size:.8rem;
  letter-spacing:.32em;color:#f2e7c9;background:linear-gradient(180deg,#1b3a2f,#122a22);
  border:1px solid rgba(206,184,133,.42);border-radius:1px}
.qin-scene__name[data-who="lanxiang"]{color:#ffe9d2;background:linear-gradient(180deg,#5a2a22,#3d1c17);
  border-color:rgba(226,170,120,.55)}
.qin-scene__name[data-who=""]{opacity:0}
.qin-scene__text{min-height:6.4em;margin:1.1rem 0 0;color:#f3ecdb;font-size:1.05rem;line-height:2.05;
  letter-spacing:.055em;white-space:pre-wrap;text-shadow:0 1px 12px rgba(0,0,0,.5)}
.qin-scene[data-narration="true"] .qin-scene__text{color:#d9d3bf;font-size:1rem;letter-spacing:.09em}
.qin-scene__text::after{content:"▌";margin-left:.1em;color:rgba(226,196,140,.85);
  animation:qin-caret 1.1s steps(1) infinite}
.qin-scene[data-typing="false"] .qin-scene__text::after{opacity:0}
@keyframes qin-caret{0%,49%{opacity:1}50%,100%{opacity:0}}
.qin-scene__next{position:absolute;right:1.35rem;bottom:.7rem;font-size:.75rem;letter-spacing:.24em;
  color:rgba(226,196,140,.8);opacity:0;transition:opacity .3s}
.qin-scene[data-typing="false"] .qin-scene__next{opacity:.5;animation:qin-breathe 2.6s ease-in-out infinite}
@keyframes qin-breathe{0%,100%{opacity:.32}50%{opacity:.9}}
.qin-hint{position:fixed;left:50%;bottom:9.5vh;transform:translateX(-50%);z-index:12;
  padding:.42rem 1rem;font:14px/1.5 "Songti SC",serif;letter-spacing:.2em;color:#f6efda;
  background:rgba(10,26,21,.72);border:1px solid rgba(206,184,133,.35);border-radius:2px;
  opacity:0;transition:opacity .5s ease;pointer-events:none;white-space:nowrap}
.qin-hint[data-show="true"]{opacity:1}
.qin-hint b{font-weight:400;color:#f0d9a8}
@media(max-width:560px){
  .qin-scene{padding:0 4vw max(5vh,1.6rem)}
  .qin-scene__portraits{bottom:max(5vh,1.6rem)}
  .qin-scene__box{padding:1.2rem 1.25rem 1.5rem}
  .qin-scene__text{font-size:1rem;line-height:1.95;min-height:7.6em}
}
`;

function injectStyle() {
  if (document.getElementById('qin-scene-style')) return;
  const el = document.createElement('style');
  el.id = 'qin-scene-style';
  el.textContent = STYLE;
  document.head.append(el);
}

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const shortest = (from, to) => ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;

export function installQinDialogue(valley) {
  const terrace = valley.qinTerrace?.group;
  const camera = valley.camera;
  const canvas = valley.renderer?.domElement;
  if (!terrace || !camera || !canvas) return { update() {} };
  injectStyle();

  const player = terrace.getObjectByName('栗兰香') ?? terrace;
  const musician = player.getObjectByName('琴台乐师模型');
  const centre = new THREE.Vector3();
  terrace.getWorldPosition(centre);

  /* ---------------- 界面 ---------------- */
  const root = document.createElement('div');
  root.className = 'qin-scene';
  root.dataset.open = 'false';
  root.dataset.typing = 'false';
  root.dataset.narration = 'false';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-live', 'polite');
  root.setAttribute('aria-label', valleyText('与栗兰香对话'));
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<div class="qin-scene__box"><span class="qin-scene__name" data-who=""></span>` +
    `<p class="qin-scene__text"></p><span class="qin-scene__next">${valleyText('点击继续')}</span></div>`;
  document.body.append(root);
  const nameEl = root.querySelector('.qin-scene__name');
  const textEl = root.querySelector('.qin-scene__text');
  const portraitLayer = document.createElement('div');
  portraitLayer.className = 'qin-scene__portraits';
  root.prepend(portraitLayer);
  const portraits = new Map();
  for (const who of Object.keys(NAMES)) {
    const image = new Image();
    image.alt = '';
    image.hidden = true;
    image.src = new URL('./portraits/' + who + '.png', import.meta.url).href;
    portraits.set(who, image);
    portraitLayer.append(image);
  }

  function showSpeaker(who) {
    for (const [id, image] of portraits) image.hidden = id !== who;
    if (musician) musician.visible = !portraits.has(who);
  }

  const hint = document.createElement('div');
  hint.className = 'qin-hint';
  hint.dataset.show = 'false';
  hint.innerHTML = `<b>${valleyText('琴台')}</b> · ${valleyText('栗兰香　点击上前')}`;
  document.body.append(hint);

  /* ---------------- 状态 ---------------- */
  const HOME_FOV = camera.fov;
  const state = { open: false, index: -1, typing: false };
  let timer = 0;
  const focus = { active: false, from: null, to: null, fovFrom: HOME_FOV, fovTo: HOME_FOV, t: 0, dur: 1.3, saved: null };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const head = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  /* ---------------- 镜头 ---------------- */
  function aimAtHer() {
    player.getWorldPosition(head);
    head.y += 1.06;
    matrix.lookAt(camera.position, head, up);
    euler.setFromRotationMatrix(matrix, 'YXZ');
    return { y: camera.rotation.y + shortest(camera.rotation.y, euler.y), x: euler.x };
  }

  function glideTo(rotation, fov, dur) {
    focus.from = { y: camera.rotation.y, x: camera.rotation.x };
    focus.to = rotation;
    focus.fovFrom = camera.fov;
    focus.fovTo = fov;
    focus.t = 0;
    focus.dur = dur;
    focus.active = true;
  }

  /* ---------------- 打字机 ---------------- */
  function finishTyping() {
    clearTimeout(timer);
    state.typing = false;
    root.dataset.typing = 'false';
  }

  function show(beat) {
    const who = NAMES[beat.who] ? beat.who : '';
    showSpeaker(who);
    nameEl.dataset.who = who;
    nameEl.textContent = who ? NAMES[who] : '';
    root.dataset.narration = String(!who);
    textEl.textContent = '';
    textEl.scrollTop = 0;
    if (reducedMotion?.matches) {
      textEl.textContent = beat.text;
      finishTyping();
      return;
    }
    state.typing = true;
    root.dataset.typing = 'true';
    let i = 0;
    const step = () => {
      if (!state.open) return;
      textEl.textContent = beat.text.slice(0, ++i);
      if (i >= beat.text.length) {
        finishTyping();
        return;
      }
      const ch = beat.text[i - 1];
      timer = setTimeout(step, /[。！？.!?]/.test(ch) ? 240 : /[，、；：—,;:]/.test(ch) ? 120 : 26);
    };
    step();
  }

  /* ---------------- 流程 ---------------- */
  function next() {
    if (!state.open) return;
    if (state.typing) {
      const beat = QIN_SCENE[state.index];
      clearTimeout(timer);
      textEl.textContent = beat.text;
      finishTyping();
      return;
    }
    state.index += 1;
    if (state.index >= QIN_SCENE.length) {
      close();
      valley.teaQuest.start();
      return;
    }
    show(QIN_SCENE[state.index]);
  }

  function start() {
    if (state.open || valley.teaQuest.started()) return;
    state.open = true;
    state.index = -1;
    valley.locked = true;
    valley.keys?.clear();
    focus.saved = { y: camera.rotation.y, x: camera.rotation.x, fov: camera.fov };
    glideTo(aimAtHer(), 47, 1.5);
    root.dataset.open = 'true';
    root.setAttribute('aria-hidden', 'false');
    hint.dataset.show = 'false';
    next();
  }

  function close() {
    if (!state.open) return;
    clearTimeout(timer);
    showSpeaker('');
    state.typing = false;
    state.open = false;
    root.dataset.typing = 'false';
    root.dataset.open = 'false';
    root.setAttribute('aria-hidden', 'true');
    valley.locked = false;
    if (focus.saved) {
      glideTo({ y: focus.saved.y, x: focus.saved.x }, focus.saved.fov, 1.1);
      focus.saved = null;
    }
  }

  /* ---------------- 输入 ---------------- */
  root.addEventListener('click', next);
  addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      next();
    }
  });

  let pressed = null;
  canvas.addEventListener('pointerdown', (e) => {
    pressed = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (!state.open && focus.active) {
      // 玩家自己接管镜头：结束回位动画，免得和拖动打架。
      focus.active = false;
      camera.fov = HOME_FOV;
      camera.updateProjectionMatrix();
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const down = pressed;
    pressed = null;
    if (!down || down.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
    if (state.open || valley.locked || valley.teaQuest.started()) return;
    if (camera.position.distanceTo(centre) > 15) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    raycaster.far = 30;
    if (!raycaster.intersectObject(terrace, true).length) return;
    start();
  });

  /* ---------------- 每帧 ---------------- */
  let hintShown = false;
  function update(dt) {
    if (focus.active) {
      focus.t = Math.min(1, focus.t + dt / focus.dur);
      const k = easeInOut(focus.t);
      camera.rotation.y = focus.from.y + shortest(focus.from.y, focus.to.y) * k;
      camera.rotation.x = focus.from.x + (focus.to.x - focus.from.x) * k;
      const fov = focus.fovFrom + (focus.fovTo - focus.fovFrom) * k;
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      if (focus.t >= 1) focus.active = false;
    }
    const near = !state.open && !valley.locked && !valley.teaQuest.started() && camera.position.distanceTo(centre) < 9;
    if (near !== hintShown) {
      hintShown = near;
      hint.dataset.show = String(near);
    }
  }

  return { update, start, close };
}
