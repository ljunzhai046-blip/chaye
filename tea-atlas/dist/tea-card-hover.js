import { teaChapters } from './tea-spirit-data.js';

// 干茶轮廓以卡名选取。其余茶沿用本卷已有的叶片图样。
const leafShapes = {
  西湖龙井:'flat', 洞庭碧螺春:'curl', 黄山毛峰:'bud', 六安瓜片:'blade', 太平猴魁:'flat', 信阳毛尖:'needle',
  祁门红茶:'needle', 滇红工夫:'bud', 正山小种:'blade', 金骏眉:'bud', 川红工夫:'curl', 宜红工夫:'needle',
  老班章:'blade', 冰岛普洱:'bud', 易武普洱:'blade', 景迈普洱:'blade', 昔归普洱:'blade', 普洱熟茶:'curl',
  安溪铁观音:'curl', 凤凰单丛:'blade', 冻顶乌龙:'curl', 东方美人:'bud', 文山包种:'blade', 漳平水仙:'blade',
  白毫银针:'needle', 白牡丹:'bud', 君山银针:'needle',
};

export function installCardHover(root) {
  const gsap = window.gsap;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('span');
  layer.className = 'card-hover-art';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = `
    <span class="card-aura">
      <span class="card-edge-light"></span>
      <span class="card-mist"></span><span class="card-mist card-mist-soft"></span>
    </span>
    <span class="card-diamond"><i></i></span><span class="card-leaf-path"></span>`;
  const field = layer.querySelector('.card-leaf-path');
  const edge = layer.querySelector('.card-edge-light');
  const mist = layer.querySelectorAll('.card-mist');
  let hovered, focused, active, flight;

  function place() {
    if (!active) return;
    const card = active.getBoundingClientRect();
    const grid = layer.parentElement.getBoundingClientRect();
    Object.assign(layer.style, {
      left: (card.left - grid.left) + 'px', top: (card.top - grid.top) + 'px',
      width: card.width + 'px', height: card.height + 'px',
    });
  }

  function updateMotion() {
    if (!flight) return;
    flight.paused(document.hidden || reduced.matches || document.body.classList.contains('motion-paused'));
  }

  function show(card) {
    if (active === card) return;
    active = card;
    flight?.kill();
    flight = null;
    gsap?.killTweensOf(layer);
    if (!card) {
      if (gsap && !reduced.matches) {
        gsap.to(layer, {opacity:0, duration:.24, onComplete:() => layer.remove()});
      } else layer.remove();
      return;
    }
    const chapter = teaChapters.find(item => item.id === card.closest('.season-chapter').id);
    const shape = leafShapes[card.dataset.tea];
    const leaf = shape
      ? '<svg viewBox="0 0 40 32"><use href="assets/card-leaves.svg#' + shape + '"/></svg>'
      : '<img src="' + chapter.cursor + '" alt="">';
    field.innerHTML = Array.from({length:5}, (_, i) =>
      '<span class="card-orbit-leaf" style="offset-distance:' + (8 + i * 20) + '%">' + leaf + '</span>').join('');
    layer.toggleAttribute('data-complete', card.hasAttribute('data-record-complete'));
    layer.classList.toggle('has-portrait', card.classList.contains('spirit-card'));
    card.parentElement.append(layer);
    place();
    if (gsap) {
      gsap.fromTo(layer, {opacity:0}, {opacity:1, duration:reduced.matches ? 0 : .48, ease:'sine.out'});
      flight = gsap.timeline({defaults:{repeat:-1, ease:'none'}});
      flight.to(field.children, {offsetDistance:i => (108 + i * 20) + '%', duration:15}, 0)
        .fromTo(mist[0], {offsetDistance:'18%'}, {offsetDistance:'118%', duration:12}, 0)
        .fromTo(mist[1], {offsetDistance:'67%'}, {offsetDistance:'167%', duration:16}, 0)
        .fromTo(edge, {opacity:.34}, {opacity:1, duration:1.9, yoyo:true, ease:'sine.inOut'}, 0);
      updateMotion();
    }
  }

  const cardAt = node => node?.closest?.('.season-strip[data-tea]');
  function point(event) {
    if (event.pointerType === 'touch') return;
    hovered = cardAt(event.type === 'pointerover' ? event.target : event.relatedTarget);
    show(hovered || focused);
  }
  root.addEventListener('pointerover', point);
  root.addEventListener('pointerout', point);
  root.addEventListener('focusin', event => {
    focused = event.target.matches(':focus-visible') ? cardAt(event.target) : null;
    show(focused || hovered);
  });
  root.addEventListener('focusout', () => { focused = null; show(hovered); });
  window.addEventListener('resize', place);
  reduced.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', updateMotion);
  new window.MutationObserver(updateMotion).observe(document.body, {attributes:true, attributeFilter:['class']});
}
