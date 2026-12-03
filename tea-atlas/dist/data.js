import { provinces, teas } from './tea-catalogue.js';
export { provinces, teas };
import { englishText } from './locale.js';
import { matchesFamily, teaFamily } from './explore.js';
import { puerKind, teaDisplayName } from './tea-labels.js';
// 冲泡档案的分类，不代表基本茶类数量；生普单列，避免套用黑茶工艺。
export const types = ['绿茶', '白茶', '黄茶', '乌龙茶', '岩茶', '红茶', '黑茶', '花茶', '普洱生茶'];
export const colors = {
  绿茶: '#77946a',
  白茶: '#a6ad91',
  黄茶: '#c7aa59',
  乌龙茶: '#a18b69',
  红茶: '#b96d58',
  黑茶: '#746653',
  花茶: '#bc8d9a',
  普洱生茶: '#a69950',
};
export const profiles = {
  普洱生茶: {
    flavor: '清香 · 浓厚 · 回甘',
    // 工艺：云南省农业农村厅 https://nync.yn.gov.cn/html/2025/yunnongkuanxun-new_0414/1418333.html
    process: '以云南大叶种鲜叶为原料，经杀青、揉捻、日光干燥，再蒸压成型；未经熟茶的人工渥堆。后续陈放会改变风味。',
    // 新生普的保守试泡起点；水温参考 https://m.yunnan.cn/system/2021/02/26/031308302.shtml
    temp: '90–95',
    weight: '5',
    water: '110',
    seconds: 10,
    color: '#c9b768',
  },
  绿茶: {
    flavor: '清鲜 · 豆香 · 鲜爽',
    process: '鲜叶经杀青、揉捻或做形、干燥制成，以杀青抑制酶促氧化，保留清鲜风味。',
    temp: '85–90',
    weight: '3',
    water: '110',
    seconds: 20,
    color: '#b4bd68',
  },
  白茶: {
    flavor: '毫香 · 清甜 · 柔和',
    process: '以萎凋、干燥为关键工序，传统白茶不经杀青与揉捻，呈现自然的毫香与清甜。',
    temp: '90–95',
    weight: '4',
    water: '110',
    seconds: 30,
    color: '#d5ca89',
  },
  黄茶: {
    flavor: '甜香 · 甘醇 · 温润',
    process: '在杀青、揉捻或做形、干燥之间增加闷黄工序，形成黄叶黄汤、醇和甘甜的风格。',
    temp: '85–90',
    weight: '3',
    water: '110',
    seconds: 25,
    color: '#d6b85b',
  },
  乌龙茶: {
    flavor: '花香 · 层次 · 回甘',
    process: '通过萎凋、做青调节氧化，再经杀青、揉捻和干燥；焙火程度因茶而异，香气富于变化。',
    temp: '95–100',
    weight: '6',
    water: '110',
    seconds: 15,
    color: '#c79545',
  },
  // DB35/T 1545—2015《武夷岩茶冲泡与品鉴方法》较淡档首泡参考。
  岩茶: { temp: '100', weight: '8', water: '110', seconds: 10 },
  红茶: {
    flavor: '甜香 · 醇和 · 饱满',
    process: '经过萎凋、揉捻、发酵（主要为酶促氧化）、干燥，形成红汤红叶和甜醇风味。',
    temp: '90–95',
    weight: '4',
    water: '110',
    seconds: 15,
    color: '#b75c2c',
  },
  黑茶: {
    flavor: '陈香 · 醇厚 · 绵长',
    process: '以微生物参与的后发酵为重要特征。具体制作和陈化方式因品种而异，形成醇厚滋味。',
    temp: '100',
    weight: '5',
    water: '110',
    seconds: 20,
    color: '#75462d',
  },
  花茶: {
    flavor: '花香 · 鲜灵 · 清润',
    process: '以基本茶类为茶坯，与鲜花窨制，使茶叶吸收花香；花茶属于再加工茶，不是第七种基本茶类。',
    temp: '85–90',
    weight: '3',
    water: '110',
    seconds: 25,
    color: '#c7b575',
  },
};
export const featured = ['西湖龙井', '福鼎白茶', '武夷岩茶', '祁门红茶'];
export function matchTeas({ type = '', province = '', query = '' } = {}) {
  const normalize = value => value.toLowerCase().replace(/[’']/g, '');
  const q = normalize(query.trim());
  return teas.filter(tea => {
    if (!matchesFamily(tea, type) || (province && tea.adcode !== province)) return false;
    if (!q) return true;
    const kind = puerKind(tea.name);
    const terms = [
      tea.name, tea.type, tea.province, tea.region, tea.desc, profiles[tea.type].flavor,
      tea.en?.name, tea.en?.region, tea.en?.desc, englishText(tea.type),
      englishText(tea.province), englishText(profiles[tea.type].flavor), englishText(teaFamily(tea)),
      teaDisplayName(tea.name), kind && `（${kind}）${tea.name}`,
      kind === '生' ? '普洱生茶 生普洱 生普 raw puer' : kind === '熟' ? '普洱熟茶 熟普洱 熟普 ripe puer' : '',
      tea.name === '横州茉莉花茶' ? '横县茉莉花茶' : '',
    ];
    return normalize(terms.join(' ')).includes(q);
  });
}
export const articles = {
  categories: {
    title: '一片叶子的六种性格',
    tag: '识茶 · 茶类入门',
    body: [
      [
        '分茶类，先看怎么做',
        '六大基本茶类是绿茶、白茶、黄茶、乌龙茶、红茶和黑茶。区分它们，关键在加工工艺与品质特征，而不是茶汤颜色或商品名称。',
      ],
      [
        '工艺，改变一杯茶的风味',
        '绿茶以杀青保留清鲜；白茶以萎凋和干燥成茶；黄茶多一道闷黄；乌龙茶通过做青形成多样香气；红茶让酶促氧化充分进行；黑茶则有微生物参与后发酵。',
      ],
      [
        '那花茶呢？',
        '茉莉花茶等以基本茶类作茶坯，通过窨制吸收花香，属于再加工茶。本站浏览入口另设普洱和岩茶分组，不代表新增基本茶类。',
      ],
      [
        '普洱要分生熟',
        '本站把普洱熟茶放在黑茶中。普洱生茶未经熟茶的渥堆工艺，不宜把所有普洱一概视为熟茶或统一套用冲泡介绍。',
      ],
    ],
    source: 'https://gjcr.moa.gov.cn/cjt/202005/t20200517_6344282.htm',
  },
  white: {
    title: '安吉白茶，为什么是绿茶？',
    tag: '解惑 · 茶名趣谈',
    body: [
      [
        '名字里的“白”，说的是叶色',
        '安吉白茶使用白化特征的茶树品种。春季特定温度条件下，嫩叶呈现较浅的颜色，茶名由此而来。',
      ],
      [
        '归类看的仍然是工艺',
        '安吉白茶经过杀青、做形和干燥，属于绿茶；福鼎白茶、白毫银针等通常以萎凋与干燥为核心，属于白茶。茶树品种的名称与加工茶类是两回事。',
      ],
      [
        '喝的时候，轻一点',
        '品饮细嫩绿茶，可以先从稍低于沸点的水温、适量投茶开始。茶汤太浓时减少投茶或缩短浸泡时间，比死守一组参数更有用。',
      ],
    ],
  },
  storage: {
    title: '给好茶，一个合适的归处',
    tag: '日常 · 存茶指南',
    body: [
      [
        '先做好三件小事',
        '使用清洁、干燥、无异味的容器，避光存放，并远离厨房油烟、香料和潮湿区域。茶叶容易吸湿和吸附气味。',
      ],
      [
        '不同的茶，需要不同的照顾',
        '追求鲜爽的绿茶适合少量购买、及时饮用。需要冷藏时应密封隔味，取出后先回温再开封，减少凝露。红茶和乌龙茶通常以密封、阴凉干燥为基础。',
      ],
      [
        '陈放不等于随便放',
        '白茶和黑茶的陈放也离不开清洁、干燥、合适的包装与环境。并非所有茶都越陈越好；出现明显霉变、异常气味时不要继续饮用。',
      ],
    ],
  },
  terroir: {
    title: '好茶，是山水与双手的合写',
    tag: '风土 · 认识产区',
    body: [
      [
        '一片叶子的生长环境',
        '光照、温度、雨量、土壤和海拔共同影响茶树的生长。即使在同一产区，不同小环境也会带来风味差异，海拔高并不自动等于品质更好。',
      ],
      [
        '从江南，到西南',
        '江南茶区里，鲜爽绿茶广受喜爱；华南多样的乌龙茶工艺带来丰富香气；西南茶区则拥有充沛的茶树资源。产区边界是理解茶的线索，不是风味的绝对分界。',
      ],
      [
        '最后一笔，写在人的手里',
        '茶树品种、采摘季节和鲜叶成熟度，加上摊放、做青、焙火等处理，让每一款茶呈现不同性格。认识产地以后，也不妨多问一句：这片茶是如何做成的？',
      ],
    ],
  },
};
