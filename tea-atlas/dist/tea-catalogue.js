// Keep both languages on the same tea record. Append new teas to preserve existing share links.
// Each province lists its teas in the order used by its permanent catalogue IDs.
const rows = [
  ["浙江", "330000", "江南的湖山之间，鲜爽绿茶是这里的日常。", [
    {
      name: "西湖龙井", type: "绿茶", region: "杭州西湖", desc: "扁平挺秀，豆香清鲜",
      en: { name: "West Lake Longjing", region: "West Lake, Hangzhou", desc: "Flat, slender leaves with a fresh bean aroma" },
    },
    {
      name: "安吉白茶", type: "绿茶", region: "湖州安吉", desc: "叶色白化，滋味鲜爽",
      en: { name: "Anji Baicha", region: "Anji, Huzhou", desc: "Pale leaves yield a brisk, refreshing cup" },
    },
    {
      name: "径山茶", type: "绿茶", region: "杭州余杭", desc: "条索纤细，清香回甘",
      en: { name: "Jingshan Tea", region: "Yuhang, Hangzhou", desc: "Fine leaves with a clean aroma and sweet finish" },
    },
    {
      name: "开化龙顶", type: "绿茶", region: "衢州开化", desc: "芽叶挺秀，香气清雅",
      en: { name: "Kaihua Longding", region: "Kaihua, Quzhou", desc: "Upright buds with a delicate fragrance" },
    },
    {
      name: "乌牛早", type: "绿茶", region: "温州永嘉", desc: "萌芽早，滋味鲜醇",
      en: { name: "Wuniuzao", region: "Yongjia, Wenzhou", desc: "Early spring buds with a fresh, mellow taste" },
    },
    {
      name: "惠明茶", type: "绿茶", region: "丽水景宁", desc: "条索紧细，香高味醇",
      en: { name: "Huiming Tea", region: "Jingning, Lishui", desc: "Tightly curled leaves with a rich fragrance" },
    },
    {
      name: "温州黄汤", type: "黄茶", region: "温州平阳", desc: "闷黄成韵，甜醇柔和",
      en: { name: "Wenzhou Huangtang", region: "Pingyang, Wenzhou", desc: "Gentle yellowing brings a soft sweetness" },
    },
  ]],
  ["福建", "350000", "山海相拥，从岩骨花香到白毫清甜，风味格外丰盛。", [
    {
      name: "武夷岩茶", type: "乌龙茶", region: "南平武夷山", desc: "岩韵悠长，花香与焙火香交融",
      en: { name: "Wuyi Rock Tea", region: "Wuyi Mountains, Nanping", desc: "Floral and roasted notes with a lingering mineral finish" },
    },
    {
      name: "安溪铁观音", type: "乌龙茶", region: "泉州安溪", desc: "兰香清雅，回甘绵长",
      en: { name: "Anxi Tieguanyin", region: "Anxi, Quanzhou", desc: "A delicate orchid aroma and lingering sweetness" },
    },
    {
      name: "福鼎白茶", type: "白茶", region: "宁德福鼎", desc: "毫香清润，自然甜醇",
      en: { name: "Fuding White Tea", region: "Fuding, Ningde", desc: "Downy buds give a clean, naturally sweet cup" },
    },
    {
      name: "正山小种", type: "红茶", region: "武夷山桐木", desc: "滋味醇甜，风格因焙制而异",
      en: { name: "Lapsang Souchong", region: "Tongmu, Wuyi Mountains", desc: "Mellow and sweet, with character shaped by the roast" },
    },
    {
      name: "大红袍", type: "乌龙茶", region: "南平武夷山", desc: "属武夷岩茶，香气馥郁",
      en: { name: "Da Hong Pao", region: "Wuyi Mountains, Nanping", desc: "A richly aromatic Wuyi rock tea" },
    },
    {
      name: "白毫银针", type: "白茶", region: "福鼎、政和等", desc: "芽头披毫，毫香清鲜",
      en: { name: "Silver Needle", region: "Fuding, Zhenghe and nearby areas", desc: "Silvery buds with a light, fresh fragrance" },
    },
    {
      name: "白牡丹", type: "白茶", region: "福鼎、政和等", desc: "芽叶相连，花香清甜",
      en: { name: "White Peony", region: "Fuding, Zhenghe and nearby areas", desc: "Buds and leaves together give a sweet floral cup" },
    },
    {
      name: "漳平水仙", type: "乌龙茶", region: "龙岩漳平", desc: "方饼茶形，兰花香韵",
      en: { name: "Zhangping Shuixian", region: "Zhangping, Longyan", desc: "Square pressed cakes with an orchid fragrance" },
    },
    {
      name: "福州茉莉花茶", type: "花茶", region: "福州", desc: "茶引花香，鲜灵持久",
      en: { name: "Fuzhou Jasmine Tea", region: "Fuzhou", desc: "A fresh jasmine fragrance that lingers" },
    },
  ]],
  ["云南", "530000", "高原日照与山地气候，滋养丰富的大叶种茶资源。", [
    {
      name: "普洱熟茶", type: "黑茶", region: "普洱、西双版纳等", desc: "经渥堆发酵，汤感醇厚",
      en: { name: "Ripe Pu’er", region: "Pu’er, Xishuangbanna and nearby areas", desc: "Pile fermentation gives a smooth, full-bodied cup" },
    },
    {
      name: "滇红工夫", type: "红茶", region: "临沧、凤庆等", desc: "金毫显露，甜香浓郁",
      en: { name: "Dianhong Gongfu", region: "Lincang, Fengqing and nearby areas", desc: "Golden tips with a deep, sweet aroma" },
    },
    {
      name: "云南大白茶", type: "白茶", region: "普洱景谷等", desc: "大叶种白茶，毫香甜醇",
      en: { name: "Yunnan Dabai White Tea", region: "Jinggu, Pu’er and nearby areas", desc: "Large leaves and downy buds with a mellow sweetness" },
    },
    {
      name: "云南晒青绿茶", type: "绿茶", region: "云南主要茶区", desc: "日晒干燥，滋味浓厚",
      en: { name: "Yunnan Sun-Dried Green Tea", region: "Major tea districts of Yunnan", desc: "Sun-dried leaves brew a full-bodied cup" },
    },
    {
      name: "老班章", type: "普洱生茶", region: "西双版纳勐海", desc: "老班章产区生茶，未经熟茶渥堆",
      en: { name: "Lao Banzhang", region: "Menghai, Xishuangbanna", desc: "Raw tea from Lao Banzhang, made without pile fermentation" },
    },
    {
      name: "冰岛普洱", type: "普洱生茶", region: "临沧冰岛", desc: "冰岛产区生茶，晒青原料制成",
      en: { name: "Bingdao Pu’er", region: "Bingdao, Lincang", desc: "Raw tea made from sun-dried leaves from Bingdao" },
    },
    {
      name: "易武普洱", type: "普洱生茶", region: "西双版纳勐腊易武", desc: "易武产区生茶，未经熟茶渥堆",
      en: { name: "Yiwu Pu’er", region: "Yiwu, Mengla, Xishuangbanna", desc: "Raw tea from Yiwu, made without pile fermentation" },
    },
    {
      name: "景迈普洱", type: "普洱生茶", region: "普洱澜沧景迈山", desc: "景迈山产区生茶，晒青原料制成",
      en: { name: "Jingmai Pu’er", region: "Mount Jingmai, Lancang, Pu’er", desc: "Raw tea made from sun-dried leaves from Mount Jingmai" },
    },
    {
      name: "昔归普洱", type: "普洱生茶", region: "临沧昔归", desc: "昔归产区生茶，未经熟茶渥堆",
      en: { name: "Xigui Pu’er", region: "Xigui, Lincang", desc: "Raw tea from Xigui, made without pile fermentation" },
    },
  ]],
  ["安徽", "340000", "云雾山川之间，绿茶清鲜与红茶甜香各有风骨。", [
    {
      name: "黄山毛峰", type: "绿茶", region: "黄山", desc: "芽叶细嫩，清香鲜醇",
      en: { name: "Huangshan Maofeng", region: "Huangshan", desc: "Tender buds with a clean aroma and mellow taste" },
    },
    {
      name: "六安瓜片", type: "绿茶", region: "六安", desc: "单片叶制成，清香回甘",
      en: { name: "Lu’an Guapian", region: "Lu’an", desc: "Individual leaves with a clean aroma and sweet finish" },
    },
    {
      name: "祁门红茶", type: "红茶", region: "黄山祁门", desc: "甜香悠长，滋味醇和",
      en: { name: "Keemun Black Tea", region: "Qimen, Huangshan", desc: "A lingering sweet fragrance and a mellow cup" },
    },
    {
      name: "太平猴魁", type: "绿茶", region: "黄山黄山区", desc: "两叶抱芽，兰香清雅",
      en: { name: "Taiping Houkui", region: "Huangshan District, Huangshan", desc: "Two leaves clasp a bud, with a delicate orchid aroma" },
    },
    {
      name: "屯溪绿茶", type: "绿茶", region: "黄山市一带", desc: "条索紧结，滋味鲜浓",
      en: { name: "Tunxi Green Tea", region: "Huangshan area", desc: "Tightly rolled leaves with a lively, full taste" },
    },
    {
      name: "霍山黄芽", type: "黄茶", region: "六安霍山", desc: "芽叶鲜嫩，甜香醇和",
      en: { name: "Huoshan Huangya", region: "Huoshan, Lu’an", desc: "Tender leaves with a gentle sweetness" },
    },
    {
      name: "顶谷大方", type: "绿茶", region: "黄山歙县", desc: "扁平匀整，栗香显露",
      en: { name: "Dinggu Dafang", region: "She County, Huangshan", desc: "Even, flat leaves with a distinct chestnut aroma" },
    },
  ]],
  ["江苏", "320000", "湖光水色，孕育纤细鲜嫩的江南茶。", [
    {
      name: "洞庭碧螺春", type: "绿茶", region: "苏州太湖洞庭山", desc: "卷曲如螺，花果香清鲜",
      en: { name: "Dongting Biluochun", region: "Dongting Hills, Lake Tai, Suzhou", desc: "Spiral leaves with fresh floral and fruity notes" },
    },
    {
      name: "南京雨花茶", type: "绿茶", region: "南京", desc: "形似松针，鲜爽清雅",
      en: { name: "Nanjing Yuhua Tea", region: "Nanjing", desc: "Pine-needle-shaped leaves with a delicate, brisk taste" },
    },
    {
      name: "阳羡雪芽", type: "绿茶", region: "无锡宜兴", desc: "芽叶细嫩，清香鲜醇",
      en: { name: "Yangxian Xueya", region: "Yixing, Wuxi", desc: "Tender buds with a clean aroma and mellow taste" },
    },
    {
      name: "金坛雀舌", type: "绿茶", region: "常州金坛", desc: "扁平挺直，清香回甘",
      en: { name: "Jintan Queshe", region: "Jintan, Changzhou", desc: "Straight, flat leaves with a clean aroma and sweet finish" },
    },
    {
      name: "无锡毫茶", type: "绿茶", region: "无锡", desc: "白毫显露，鲜醇清香",
      en: { name: "Wuxi Haocha", region: "Wuxi", desc: "Silvery down and a fresh, mellow fragrance" },
    },
  ]],
  ["江西", "360000", "丘陵与云雾相伴，绿茶与工夫红茶在这里相遇。", [
    {
      name: "庐山云雾", type: "绿茶", region: "九江庐山", desc: "云雾山茶，鲜醇回甘",
      en: { name: "Lushan Yunwu", region: "Mount Lu, Jiujiang", desc: "Mist-grown mountain tea with a fresh, sweet finish" },
    },
    {
      name: "婺源绿茶", type: "绿茶", region: "上饶婺源", desc: "条索紧结，清香醇厚",
      en: { name: "Wuyuan Green Tea", region: "Wuyuan, Shangrao", desc: "Tightly rolled leaves with a clean aroma and rich taste" },
    },
    {
      name: "狗牯脑", type: "绿茶", region: "吉安遂川", desc: "银毫显露，滋味鲜醇",
      en: { name: "Gugunao", region: "Suichuan, Ji’an", desc: "Silvery down and a fresh, mellow taste" },
    },
    {
      name: "浮梁工夫红茶", type: "红茶", region: "景德镇浮梁", desc: "香气甜润，汤色红亮",
      en: { name: "Fuliang Gongfu Black Tea", region: "Fuliang, Jingdezhen", desc: "A sweet aroma and bright red liquor" },
    },
    {
      name: "宁红工夫", type: "红茶", region: "九江修水", desc: "条索紧细，甜醇饱满",
      en: { name: "Ninghong Gongfu", region: "Xiushui, Jiujiang", desc: "Slender, tightly rolled leaves with a full sweetness" },
    },
  ]],
  ["湖北", "420000", "从恩施山地到赤壁，蒸青与砖茶各具特色。", [
    {
      name: "恩施玉露", type: "绿茶", region: "恩施", desc: "蒸青工艺，鲜爽清润",
      en: { name: "Enshi Yulu", region: "Enshi", desc: "Steamed leaves with a fresh, clean taste" },
    },
    {
      name: "赤壁青砖茶", type: "黑茶", region: "咸宁赤壁", desc: "紧压成砖，陈醇厚实",
      en: { name: "Chibi Qingzhuan Brick Tea", region: "Chibi, Xianning", desc: "Pressed bricks give a rich, mellow aged cup" },
    },
    {
      name: "宜红工夫", type: "红茶", region: "宜昌、恩施等", desc: "甜香清晰，滋味醇和",
      en: { name: "Yihong Gongfu", region: "Yichang, Enshi and nearby areas", desc: "A distinct sweet aroma and a mellow taste" },
    },
    {
      name: "英山云雾", type: "绿茶", region: "黄冈英山", desc: "清香高长，鲜爽耐品",
      en: { name: "Yingshan Yunwu", region: "Yingshan, Huanggang", desc: "A lasting fragrance and a brisk taste" },
    },
    {
      name: "五峰毛尖", type: "绿茶", region: "宜昌五峰", desc: "芽叶细嫩，鲜醇回甘",
      en: { name: "Wufeng Maojian", region: "Wufeng, Yichang", desc: "Tender buds with a fresh taste and sweet finish" },
    },
    {
      name: "利川红", type: "红茶", region: "恩施利川", desc: "蜜甜香韵，汤感醇和",
      en: { name: "Lichuan Black Tea", region: "Lichuan, Enshi", desc: "Honeyed notes and a mellow body" },
    },
    {
      name: "邓村绿茶", type: "绿茶", region: "宜昌夷陵", desc: "山地绿茶，鲜爽清香",
      en: { name: "Dengcun Green Tea", region: "Yiling, Yichang", desc: "Mountain-grown green tea with a crisp fragrance" },
    },
  ]],
  ["湖南", "430000", "湖山之间，黄茶温润、黑茶醇厚、绿茶清新。", [
    {
      name: "君山银针", type: "黄茶", region: "岳阳君山", desc: "芽形挺直，甜醇温润",
      en: { name: "Junshan Silver Needle", region: "Junshan, Yueyang", desc: "Straight buds with a soft, mellow sweetness" },
    },
    {
      name: "安化黑茶", type: "黑茶", region: "益阳安化", desc: "后发酵茶，滋味醇厚",
      en: { name: "Anhua Dark Tea", region: "Anhua, Yiyang", desc: "Post-fermentation gives this tea a deep, mellow taste" },
    },
    {
      name: "古丈毛尖", type: "绿茶", region: "湘西古丈", desc: "细紧多毫，鲜醇回甘",
      en: { name: "Guzhang Maojian", region: "Guzhang, Xiangxi", desc: "Fine downy leaves with a fresh taste and sweet finish" },
    },
    {
      name: "保靖黄金茶", type: "绿茶", region: "湘西保靖", desc: "香气清雅，滋味鲜爽",
      en: { name: "Baojing Golden Tea", region: "Baojing, Xiangxi", desc: "Delicate fragrance and a refreshing taste" },
    },
    {
      name: "湘红", type: "红茶", region: "湖南产区", desc: "甜香温和，滋味醇厚",
      en: { name: "Xianghong", region: "Tea districts of Hunan", desc: "A gentle sweet aroma and full body" },
    },
  ]],
  ["河南", "410000", "大别山北麓，鲜明的四季造就江北茶香。", [
    {
      name: "信阳毛尖", type: "绿茶", region: "信阳", desc: "细圆紧直，栗香鲜爽",
      en: { name: "Xinyang Maojian", region: "Xinyang", desc: "Fine, straight leaves with a fresh chestnut aroma" },
    },
    {
      name: "桐柏玉叶", type: "绿茶", region: "南阳桐柏", desc: "扁平匀整，清香鲜醇",
      en: { name: "Tongbai Yuye", region: "Tongbai, Nanyang", desc: "Even, flat leaves with a fresh, mellow taste" },
    },
    {
      name: "商城雪芽", type: "绿茶", region: "信阳商城", desc: "芽叶嫩匀，鲜爽回甘",
      en: { name: "Shangcheng Xueya", region: "Shangcheng, Xinyang", desc: "Even, tender buds with a brisk, sweet finish" },
    },
  ]],
  ["广东", "440000", "岭南的山海风土，成就单丛的多样香气。", [
    {
      name: "凤凰单丛", type: "乌龙茶", region: "潮州凤凰山", desc: "香型丰富，山韵回甘",
      en: { name: "Fenghuang Dancong", region: "Phoenix Mountain, Chaozhou", desc: "Varied fragrances and a sweet mountain finish" },
    },
    {
      name: "英德红茶", type: "红茶", region: "清远英德", desc: "汤色红亮，浓醇甜香",
      en: { name: "Yingde Black Tea", region: "Yingde, Qingyuan", desc: "Bright red liquor with a rich, sweet fragrance" },
    },
    {
      name: "岭头单丛", type: "乌龙茶", region: "潮州饶平", desc: "花蜜香显，滋味甘醇",
      en: { name: "Lingtou Dancong", region: "Raoping, Chaozhou", desc: "Floral honey notes and a mellow sweetness" },
    },
    {
      name: "石古坪乌龙", type: "乌龙茶", region: "潮州石古坪", desc: "清香鲜爽，回甘清雅",
      en: { name: "Shiguping Oolong", region: "Shiguping, Chaozhou", desc: "Clean fragrance with a delicate sweet finish" },
    },
  ]],
  ["广西", "450000", "湿润温暖的山地，蕴藏六堡陈香与茉莉花香。", [
    {
      name: "六堡茶", type: "黑茶", region: "梧州苍梧", desc: "汤色红浓，陈香醇厚",
      en: { name: "Liubao Tea", region: "Cangwu, Wuzhou", desc: "Deep red liquor with a rich, aged aroma" },
    },
    {
      name: "凌云白毫", type: "绿茶", region: "百色凌云", desc: "白毫显露，滋味浓醇",
      en: { name: "Lingyun Baihao", region: "Lingyun, Baise", desc: "Silvery down and a full, mellow taste" },
    },
    {
      name: "三江茶", type: "绿茶", region: "柳州三江", desc: "芽叶嫩匀，鲜爽清香",
      en: { name: "Sanjiang Tea", region: "Sanjiang, Liuzhou", desc: "Even, tender buds with a brisk fragrance" },
    },
    {
      name: "横州茉莉花茶", type: "花茶", region: "南宁横州", desc: "花香鲜灵，茶味醇和",
      en: { name: "Hengzhou Jasmine Tea", region: "Hengzhou, Nanning", desc: "Fresh jasmine over a mellow tea base" },
    },
  ]],
  ["海南", "460000", "热带海岛，茶香也有自己的风土表达。", [
    {
      name: "海南大叶白茶", type: "白茶", region: "海南茶区", desc: "大叶种原料，清甜柔和",
      en: { name: "Hainan Large-Leaf White Tea", region: "Tea districts of Hainan", desc: "Large leaves with a gentle, clean sweetness" },
    },
    {
      name: "海南红茶", type: "红茶", region: "五指山等", desc: "茶汤红亮，甜醇温润",
      en: { name: "Hainan Black Tea", region: "Wuzhishan and nearby areas", desc: "Bright red liquor with a warm sweetness" },
    },
    {
      name: "白沙绿茶", type: "绿茶", region: "白沙", desc: "香气清雅，鲜醇回甘",
      en: { name: "Baisha Green Tea", region: "Baisha", desc: "A delicate fragrance with a fresh, sweet finish" },
    },
  ]],
  ["四川", "510000", "盆地湿润，山地多雾，一盏茶也融入了日常生活。", [
    {
      name: "蒙顶甘露", type: "绿茶", region: "雅安蒙顶山", desc: "卷曲多毫，鲜嫩甘醇",
      en: { name: "Mengding Ganlu", region: "Mount Mengding, Ya’an", desc: "Curled, downy leaves with a tender sweetness" },
    },
    {
      name: "竹叶青", type: "绿茶", region: "乐山峨眉山", desc: "扁平挺直，清香鲜爽",
      en: { name: "Zhuyeqing", region: "Mount Emei, Leshan", desc: "Straight, flat leaves with a crisp fragrance" },
    },
    {
      name: "雅安藏茶", type: "黑茶", region: "雅安", desc: "滋味醇厚，传统边销茶",
      en: { name: "Ya’an Tibetan Tea", region: "Ya’an", desc: "A rich traditional tea traded along the Tibetan frontier" },
    },
    {
      name: "峨眉雪芽", type: "绿茶", region: "乐山峨眉山", desc: "芽叶细嫩，清香回甘",
      en: { name: "Emei Xueya", region: "Mount Emei, Leshan", desc: "Tender buds with a clean aroma and sweet finish" },
    },
    {
      name: "川红工夫", type: "红茶", region: "宜宾等", desc: "条索紧细，甜香醇和",
      en: { name: "Chuanhong Gongfu", region: "Yibin and nearby areas", desc: "Fine, tightly rolled leaves with a mellow sweetness" },
    },
    {
      name: "蒙顶黄芽", type: "黄茶", region: "雅安蒙顶山", desc: "闷黄工艺，甘醇甜润",
      en: { name: "Mengding Huangya", region: "Mount Mengding, Ya’an", desc: "Gentle yellowing gives a smooth, sweet cup" },
    },
  ]],
  ["贵州", "520000", "高原、多雾与连绵山地，为绿茶保留鲜爽底色。", [
    {
      name: "都匀毛尖", type: "绿茶", region: "黔南都匀", desc: "卷曲披毫，鲜醇回甘",
      en: { name: "Duyun Maojian", region: "Duyun, Qiannan", desc: "Curled, downy leaves with a fresh, sweet finish" },
    },
    {
      name: "湄潭翠芽", type: "绿茶", region: "遵义湄潭", desc: "扁平光滑，栗香清鲜",
      en: { name: "Meitan Cuiya", region: "Meitan, Zunyi", desc: "Smooth, flat leaves with a fresh chestnut aroma" },
    },
    {
      name: "凤冈锌硒茶", type: "绿茶", region: "遵义凤冈", desc: "紧细匀整，清香鲜爽",
      en: { name: "Fenggang Zinc and Selenium Tea", region: "Fenggang, Zunyi", desc: "Fine, even leaves with a refreshing fragrance" },
    },
    {
      name: "石阡苔茶", type: "绿茶", region: "铜仁石阡", desc: "地方群体种，滋味醇厚",
      en: { name: "Shiqian Taicha", region: "Shiqian, Tongren", desc: "A local seed-grown population with a full-bodied taste" },
    },
    {
      name: "梵净山翠峰", type: "绿茶", region: "铜仁", desc: "芽叶细嫩，清香悠长",
      en: { name: "Fanjingshan Cuifeng", region: "Tongren", desc: "Tender buds with a lingering clean fragrance" },
    },
  ]],
  ["重庆", "500000", "巴山渝水之间，杯中也有鲜活的山城气息。", [
    {
      name: "永川秀芽", type: "绿茶", region: "永川", desc: "细直秀丽，鲜醇回甘",
      en: { name: "Yongchuan Xiuya", region: "Yongchuan", desc: "Fine, straight leaves with a fresh, sweet finish" },
    },
    {
      name: "巴渝银针", type: "绿茶", region: "重庆茶区", desc: "芽形挺秀，清香鲜爽",
      en: { name: "Bayu Silver Needle", region: "Tea districts of Chongqing", desc: "Upright buds with a refreshing fragrance" },
    },
    {
      name: "南川大树茶", type: "绿茶", region: "南川", desc: "大树茶原料，滋味醇厚",
      en: { name: "Nanchuan Dashu Tea", region: "Nanchuan", desc: "Leaves from large tea trees give a rich, mellow cup" },
    },
  ]],
  ["西藏", "540000", "藏东南的温润河谷，也藏着独特的一抹茶绿。", [
    {
      name: "易贡茶", type: "绿茶", region: "林芝波密易贡", desc: "高原河谷茶，清香醇和",
      en: { name: "Yigong Tea", region: "Yigong, Bomi, Nyingchi", desc: "Highland valley tea with a clean, mellow aroma" },
    },
  ]],
  ["山东", "370000", "北方茶园里，较慢的生长节奏酿出鲜醇滋味。", [
    {
      name: "日照绿茶", type: "绿茶", region: "日照", desc: "叶片厚实，栗香鲜醇",
      en: { name: "Rizhao Green Tea", region: "Rizhao", desc: "Thick leaves with a fresh chestnut aroma" },
    },
    {
      name: "崂山绿茶", type: "绿茶", region: "青岛崂山", desc: "香气清雅，滋味浓醇",
      en: { name: "Laoshan Green Tea", region: "Laoshan, Qingdao", desc: "A delicate fragrance and full, mellow taste" },
    },
    {
      name: "日照红茶", type: "红茶", region: "日照", desc: "甜香柔和，汤色红亮",
      en: { name: "Rizhao Black Tea", region: "Rizhao", desc: "Gentle sweetness and bright red liquor" },
    },
  ]],
  ["陕西", "610000", "秦巴山地的湿润小气候，孕育江北好茶。", [
    {
      name: "紫阳毛尖", type: "绿茶", region: "安康紫阳", desc: "条索紧细，清香醇厚",
      en: { name: "Ziyang Maojian", region: "Ziyang, Ankang", desc: "Fine, tight leaves with a clean aroma and rich taste" },
    },
    {
      name: "汉中仙毫", type: "绿茶", region: "汉中", desc: "芽形挺秀，鲜爽回甘",
      en: { name: "Hanzhong Xianhao", region: "Hanzhong", desc: "Upright buds with a brisk, sweet finish" },
    },
    {
      name: "商南泉茗", type: "绿茶", region: "商洛商南", desc: "清香柔和，鲜醇耐品",
      en: { name: "Shangnan Quanming", region: "Shangnan, Shangluo", desc: "A gentle fragrance and a fresh, mellow cup" },
    },
  ]],
  ["甘肃", "620000", "陇南温润山谷，是西北地区的一处茶香绿洲。", [
    {
      name: "陇南碧口龙井", type: "绿茶", region: "陇南文县碧口", desc: "扁形绿茶，清香鲜醇",
      en: { name: "Longnan Bikou Longjing", region: "Bikou, Wen County, Longnan", desc: "Flat green leaves with a fresh, mellow fragrance" },
    },
    {
      name: "陇南绿茶", type: "绿茶", region: "陇南", desc: "温润山地产茶，清香醇和",
      en: { name: "Longnan Green Tea", region: "Longnan", desc: "A clean, mellow tea from mild mountain valleys" },
    },
  ]],
  ["台湾", "710000", "层叠山峦与海岛气候，酝酿乌龙茶的丰富香韵。", [
    {
      name: "冻顶乌龙", type: "乌龙茶", region: "南投鹿谷", desc: "半球形茶，焙香甘醇",
      en: { name: "Dong Ding Oolong", region: "Lugu, Nantou", desc: "Rolled leaves with a sweet, roasted aroma" },
    },
    {
      name: "东方美人", type: "乌龙茶", region: "新竹、苗栗", desc: "白毫显露，蜜果香韵",
      en: { name: "Oriental Beauty", region: "Hsinchu and Miaoli", desc: "Silvery tips with honey and fruit notes" },
    },
    {
      name: "阿里山高山茶", type: "乌龙茶", region: "嘉义阿里山", desc: "清香细腻，滋味甘醇",
      en: { name: "Alishan High Mountain Tea", region: "Alishan, Chiayi", desc: "A delicate fragrance and gentle sweetness" },
    },
    {
      name: "梨山高冷茶", type: "乌龙茶", region: "台中梨山", desc: "山地清香，清甜柔润",
      en: { name: "Lishan High Mountain Tea", region: "Lishan, Taichung", desc: "Fresh mountain fragrance and soft sweetness" },
    },
    {
      name: "文山包种", type: "乌龙茶", region: "新北坪林", desc: "轻度做青，花香清扬",
      en: { name: "Wenshan Baozhong", region: "Pinglin, New Taipei", desc: "Light oxidation preserves a bright floral aroma" },
    },
    {
      name: "日月潭红茶", type: "红茶", region: "南投鱼池", desc: "风味随品种而异，甜醇饱满",
      en: { name: "Sun Moon Lake Black Tea", region: "Yuchi, Nantou", desc: "Full-bodied and sweet, with flavours that vary by cultivar" },
    },
  ]],
];
export const provinces = rows.map(([name, adcode, intro, entries]) => ({
  name, adcode, intro,
  teas: entries.map((tea, index) => ({ ...tea, id: `${adcode}-${index + 1}`, province: name, adcode })),
}));
export const teas = provinces.flatMap(province => province.teas);

// Jin Jun Mei has a spirit card, but no separate catalogue entry.
export const englishTeaNames = new Map(teas.map(tea => [tea.name, tea.en?.name]));
englishTeaNames.set('金骏眉', 'Jin Jun Mei');
