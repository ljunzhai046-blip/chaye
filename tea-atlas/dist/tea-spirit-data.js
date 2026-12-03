import { localizedUrl } from './locale.js';
import { teas } from './data.js';
import { teaFamily } from './explore.js';

// 顺序决定首页章节和导航顺序。牌面文件位于 assets/tea-spirits/茶类/。
// 默认使用「茶名.webp」。换成 PNG 或其他文件名时，在这里写实际文件名（含扩展名）。
const cardImageFiles = {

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
    catalogueFamily: '普洱',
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
  {
    id: 'white-tea',
    name: '白茶',
    ink: '#506044',
    paper: '#eef0e7',
    cards: ['福鼎白茶', '白毫银针', '白牡丹', '云南大白茶', '海南大叶白茶'],
  },
  {
    id: 'rock-tea',
    name: '岩茶',
    ink: '#894c3d',
    paper: '#f1e5dc',
    cards: ['武夷岩茶', '大红袍'],
  },
  {
    id: 'yellow-tea',
    name: '黄茶',
    ink: '#79612f',
    paper: '#f3ecd4',
    cards: ['温州黄汤', '霍山黄芽', '君山银针', '蒙顶黄芽'],
  },
  {
    id: 'dark-tea',
    name: '黑茶',
    ink: '#654d3b',
    paper: '#eae5dd',
    cards: ['赤壁青砖茶', '安化黑茶', '六堡茶', '雅安藏茶'],
  },
  {
    id: 'flower-tea',
    name: '花茶',
    ink: '#815342',
    paper: '#f1e9df',
    cards: ['福州茉莉花茶', '横州茉莉花茶'],
  },
];

// 每卷最多六味。已绘人物卡在前，其余依图鉴顺序补入，同名茶只收一次。
const teasPerVolume = 6;
export const teaChapters = families.map((family) => {
  const illustrated = new Set(family.cards);
  const catalogueNames = teas
    .filter((tea) => teaFamily(tea) === (family.catalogueFamily ?? family.name))
    .map((tea) => tea.name);
  const names = [...new Set([...illustrated, ...catalogueNames])];
  const entries = names.map((name, index) => ({
    name,
    family: family.name,
    chapterId: family.id,
    volume: Math.floor(index / teasPerVolume) + 1,
    image: illustrated.has(name) ? cardImageUrl(family.name, name) : '',
  }));
  const volumes = [];
  for (let start = 0; start < entries.length; start += teasPerVolume) {
    volumes.push(entries.slice(start, start + teasPerVolume));
  }
  return {
    ...family,
    // 绿茶沿用首页的茶芽，其余茶类按章节 ID 对应自己的 SVG。
    cursor: family.id === 'green-tea' ? 'assets/tea-cursor.svg' : `assets/cursor-${family.id}.svg`,
    // 章节背景按章节 ID 对应 assets/tea-backgrounds/ 下的图片，
    // 由 scripts/build-tea-backgrounds.ps1 从 素材集/茶叶四季背景 生成。
    background: `assets/tea-backgrounds/${family.id}.jpg`,
    entries,
    volumes,
  };
});

export const spiritEntries = teaChapters.flatMap((chapter) => chapter.entries);

export function spiritDetailUrl(name) {
  return localizedUrl(`tea-detail.html?tea=${encodeURIComponent(name)}`);
}
