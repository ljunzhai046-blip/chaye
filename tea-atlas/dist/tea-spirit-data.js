import { localizedUrl } from './locale.js';
import { teas } from './data.js';
import { teaFamily } from './explore.js';

// 顺序决定首页章节和导航顺序。牌面文件位于 assets/tea-spirits/茶类/。
// 默认使用「茶名.webp」。换成 PNG 或其他文件名时，在这里写实际文件名（含扩展名）。
const cardImageFiles = {
  信阳毛尖: '信阳毛尖.png',
};

// 想填详情正文时，在下方 detailCopy 中以茶名为键添加文字。
export const detailCopy = {
  // 西湖龙井: '这里填写详情正文。',
};

function cardImageUrl(familyName, teaName) {
  const directory = encodeURIComponent(familyName);
  const filename = encodeURIComponent(cardImageFiles[teaName] ?? `${teaName}.webp`);
  return `assets/tea-spirits/${directory}/${filename}`;
}

const families = [
  {
    id: 'green-tea',
    name: '绿茶',
    ink: '#456642',
    paper: '#edf1de',
    subtitle: '新叶初展，清香入盏。',
    cards: ['西湖龙井', '洞庭碧螺春', '黄山毛峰', '六安瓜片', '太平猴魁', '信阳毛尖'],
  },
  {
    id: 'red-tea',
    name: '红茶',
    ink: '#8e4739',
    paper: '#f4e8df',
    subtitle: '融入一盏红汤，甜香渐起。',
    cards: ['祁门红茶', '滇红工夫', '正山小种', '金骏眉', '川红工夫', '宜红工夫'],
  },
  {
    id: 'puer-tea',
    name: '普洱茶',
    ink: '#76513b',
    paper: '#f2e7d5',
    subtitle: '循着茶香，走进云南山林。',
    cards: ['老班章', '冰岛普洱', '易武普洱', '景迈普洱', '昔归普洱', '普洱熟茶'],
  },
  {
    id: 'oolong-tea',
    name: '乌龙茶',
    ink: '#82612f',
    paper: '#f4edda',
    subtitle: '花香与焙火香，各有一味。',
    cards: ['安溪铁观音', '凤凰单丛', '冻顶乌龙', '东方美人', '文山包种', '漳平水仙'],
  },
  { id: 'white-tea', name: '白茶', ink: '#506044', paper: '#eef0e7' },
  { id: 'rock-tea', name: '岩茶', ink: '#894c3d', paper: '#f1e5dc' },
  { id: 'yellow-tea', name: '黄茶', ink: '#79612f', paper: '#f3ecd4' },
  { id: 'dark-tea', name: '黑茶', ink: '#654d3b', paper: '#eae5dd' },
  { id: 'flower-tea', name: '花茶', ink: '#815342', paper: '#f1e9df' },
];

// 有图的章节以实际交付的茶魂卡为准。占位章节复用图鉴里已收录的茶名。
export const teaChapters = families.map((family) => {
  const names = family.cards ?? teas
    .filter((tea) => teaFamily(tea) === family.name)
    .map((tea) => tea.name);
  return {
    ...family,
    // 绿茶沿用首页的茶芽，其余茶类按章节 ID 对应自己的 SVG。
    cursor: family.id === 'green-tea' ? 'assets/tea-cursor.svg' : `assets/cursor-${family.id}.svg`,
    // 章节背景按章节 ID 对应 assets/tea-backgrounds/ 下的图片，
    // 由 scripts/build-tea-backgrounds.ps1 从 素材集/茶叶四季背景 生成。
    background: `assets/tea-backgrounds/${family.id}.jpg`,
    entries: names.map((name) => ({
      name,
      family: family.name,
      chapterId: family.id,
      image: family.cards ? cardImageUrl(family.name, name) : '',
    })),
  };
});

export const spiritEntries = teaChapters.flatMap((chapter) => chapter.entries);

export function spiritDetailUrl(name) {
  return localizedUrl(`tea-detail.html?tea=${encodeURIComponent(name)}`);
}
