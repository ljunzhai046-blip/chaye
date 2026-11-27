import { puerKind } from './tea-labels.js';
// 茶类筛选分组与工艺分类分开。这里修改鼠标周围的茶名颜色。
export const exploreTypes = ['绿茶', '乌龙茶', '普洱', '红茶', '白茶', '岩茶'];
export const extraTypes = ['黄茶', '黑茶', '花茶'];
export const exploreColors = {
  绿茶: '#A7D894',
  乌龙茶: '#D8B87E',
  普洱: '#82573D',
  红茶: '#9E3B32',
  白茶: '#E6EADB',
  岩茶: '#AD604B',
  黄茶: '#C8AC58',
  黑茶: '#68533F',
  花茶: '#BB8795',
};
export function teaFamily(tea) {
  if (['武夷岩茶', '大红袍'].includes(tea.name)) return '岩茶';
  if (puerKind(tea.name) || tea.type === '普洱生茶' || tea.name.includes('普洱')) return '普洱';
  return tea.type;
}
export function matchesFamily(tea, family) {
  return !family || teaFamily(tea) === family;
}

// 茶名沿椭圆排布，靠近屏幕边缘时把整体移回可视区。
export function orbitLayout(names, point, viewport) {
  if (!names.length) return { center: point, positions: [], width: 0, height: 0 };
  const count = names.length,
    narrow = viewport.width < 600,
    fontSize = narrow ? 16 : 20;
  const maxWidth = Math.max(...names.map((n) => [...n].length * fontSize));
  const rx = Math.min(
    narrow ? 100 : Math.max(125, count * 19),
    Math.max(42, (viewport.width - maxWidth - 32) / 2),
  );
  const ry = Math.min(count > 6 ? 145 : 110, Math.max(45, (viewport.height - 110) / 2));
  const hw = rx + maxWidth / 2 + 12,
    hh = ry + fontSize + 15;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const center = {
    x: clamp(point.x, hw, Math.max(hw, viewport.width - hw)),
    y: clamp(point.y, hh, Math.max(hh, viewport.height - hh)),
  };
  const positions = names.map((name, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    return { x: Math.cos(a) * rx, y: Math.sin(a) * ry, fontSize };
  });
  return { center, positions, width: hw * 2, height: hh * 2 };
}
