export const slips = [
  ['intro', '简介'], ['origin', '产地'], ['craft', '工艺'],
  ['habitat', '生长环境'], ['records', '记载'],
];

const regional = ['信阳市《传统名茶大盘点：信阳毛尖》', 'https://gjcr.moa.gov.cn/chd/202005/t20200518_6344348.htm'];
const heritage = ['中国非遗数字博物馆 · 信阳毛尖茶制作技艺', 'https://www.ihchina.cn/project_details/14615'];

export const teaBooks = {
  信阳毛尖: {
    intro: {
      heading: '细芽上的一层白毫',
      paragraphs: [
        '拿几根干茶放在深色纸上：茶条细而圆，尖端收得很紧，表面覆着浅白的茸毛。“毛尖”二字，说的正是这副模样。',
        '这味绿茶来自河南信阳。冲开后，细芽在水中舒展，汤色清亮。先闻清香，再小口尝，鲜爽过后，舌面还留着一点回甘。',
      ],
      video: 'assets/maojian/intro.mp4', poster: 'assets/maojian/poster.jpg', source: regional,
    },
    origin: {
      heading: '沿着山名找茶',
      paragraphs: [
        '从河南信阳往大别山北麓走，茶园沿坡地分布。浉河区、平桥区都传承着毛尖的传统制法。',
        '当地人用“五云两潭一寨”记茶地。五云是车云、集云、连云、天云、云雾五座山；两潭指黑龙潭与白龙潭；那一寨，叫何家寨。',
      ], source: heritage,
    },
    craft: {
      heading: '一把茶，过两口锅',
      paragraphs: [
        '鲜叶采回先摊晾，再下生锅。制茶人用茶把挑翻，让叶片受热杀青；叶子软下来，便拢起团揉，做出茶条的雏形。',
        '转入熟锅，手抓茶条，向锅壁轻甩。茶叶顺着弧面滚落，一次次收紧、理直。出锅后还要烘、摊凉、再烘，才收住这把干茶的形与香。',
      ], source: heritage,
    },
    habitat: {
      heading: '春雨落在北麓',
      paragraphs: [
        '信阳地处南北气候过渡地带。山里春季多雨，白天与夜间的温差较大。芽叶长得较慢，嫩度也保持得久。',
        '茶坡上常起云雾。脚下的砂壤土疏松、偏酸，含有林下落叶积成的腐殖质。从一枚春芽往回看，山的水汽、泥土与季节都在其中。',
      ], source: regional,
    },
    records: {
      heading: '熟锅里留下的手艺',
      paragraphs: [
        '据中国非遗数字博物馆的项目记录，1926 年，当地茶农改进了熟锅甩条和用大茶把炒制的手法。今日毛尖细直的形貌，留有这段手艺演变的印记。',
        '2014 年，“绿茶制作技艺（信阳毛尖茶制作技艺）”列入第四批国家级非物质文化遗产代表性项目名录，作为传统技艺扩展项目，由河南省信阳市申报。',
      ], source: heritage,
    },
  },
};
