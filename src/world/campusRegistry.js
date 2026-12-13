import * as THREE from 'three';

/**
 * Single Source of Truth for Campus Spatial Registry (Modern 2026 <-> Ming Jiajing 1541)
 * Calibrated 1:1 against Esri Zoom-19 Aerial Imagery & OSM way/407520104 (27,362 m²):
 *   - Campus Perimeter: Authentic stepped polygon x in [-94, +92], z in [-104, +48] (Ancient extends to z=62)
 *   - Central Heritage Axis: South Gate (z=48) -> Lingxing Plaza -> Panchi Pond -> Dacheng Hall (z=-18)
 *                            -> 52m Heritage-Controlled North Plaza (z in [-85,-46]) -> North Main 54m Hall (z=-94)
 *   - SW Corner: Double-Courtyard Changyuan Xuezhai Complex (Walkable East Pavilion + West Court to Pingjiang Rd)
 *   - West Sports Zone: 200m N-S Red Track + 2x2 Grid of 4 Outdoor Basketball Courts (center -46.5, -34.0) + NW Wing
 *   - East Wing: 80m Ancient Ginkgo Belt -> Walkable Pingjiang Academy & Grade 5(2) -> 5 Parallel Suzhou Courtyard Halls
 */

export const CAMPUS_BOUNDS = {
  xMin: -98.0,
  xMax: 94.0,
  zMin: -106.0,
  zMax: 68.0,
};

// First-Class Enterable Spaces (13 Modern + 10 Ancient)
export const CAMPUS_SPACES = {
  modern: [
    {
      id: 'mod_street_pickup',
      name: '干将东路接送区与干将河',
      shortName: '门外接送区',
      era: 'modern',
      indoor: false,
      color: '#5b6c82',
      rect: { xMin: -88, xMax: 64, zMin: 49.0, zMax: 65.5 },
      camPos: [16, 10.5, 72],
      camTarget: [0, 1.8, 54],
      walkTarget: [0, 55.0],
      subtitle: '干将东路518号校门外 · 护学非机动车停放带 · 干将河畔',
      description: '早入校(07:40)与放学(17:00)高峰期，家长骑电动车有序停放于护学区挥手接娃，南侧即碧波荡漾的干将河。',
    },
    {
      id: 'mod_south_gate',
      name: '南校门 · 白墙照壁与大铁门/便门',
      shortName: '南校门/铁门',
      era: 'modern',
      indoor: false,
      color: '#6e7c8c',
      rect: { xMin: -15, xMax: 47, zMin: 45.2, zMax: 49.0 },
      camPos: [34, 15.5, 86],
      camTarget: [24, 2.2, 46.0],
      walkTarget: [38.2, 45.2],
      subtitle: '干将东路白墙黛瓦实心围墙 · 长洲县学照壁 · 银杏大道南口大铁门与独立人行便门',
      description: '干将东路全线为苏式粉墙黛瓦实心围墙，中轴设「苏州市平江实验学校 / 长洲县学」石照壁，东侧银杏大道南口与图书馆正南矗立双开大铁门与独立人行便门。',
    },
    {
      id: 'mod_guardhouse',
      name: '南校门 · 护学门岗保安室',
      shortName: '门岗保安室',
      era: 'modern',
      indoor: true,
      color: '#3a5d84',
      rect: { xMin: -15.2, xMax: -11.0, zMin: 44.2, zMax: 47.2 },
      camPos: [-11.3, 1.85, 45.7],
      camTarget: [-14.2, 1.45, 45.9],
      walkTarget: [-12.0, 45.8],
      subtitle: '校园安防中枢 · 透明玻璃值班室 / 监控大屏 / 防暴器械架',
      description: '可步入南校门西侧保安室，内部配备L型值班控制台、校园视频监控墙、访客登记簿与护学防暴器材架。',
    },
    {
      id: 'mod_lingxing_plaza',
      name: '棂星广场与风雨连廊',
      shortName: '棂星广场',
      era: 'modern',
      indoor: false,
      color: '#8f9688',
      rect: { xMin: -20, xMax: 29, zMin: 26.0, zMax: 45.0 },
      camPos: [18, 11.5, 44],
      camTarget: [0, 2.4, 32],
      walkTarget: [0, 34.0],
      subtitle: '南门内礼仪前广场 · 古银杏与新建380㎡风雨连廊',
      description: '入校主广场，青石板中轴大道直通半月泮桥，东西两侧建有苏式风雨连廊连通两翼教学区。',
    },
    {
      id: 'mod_panchi',
      name: '半月泮池与石拱泮桥',
      shortName: '泮池泮桥',
      era: 'modern',
      indoor: false,
      color: '#2e7d78',
      rect: { xMin: -11, xMax: 11, zMin: 12.0, zMax: 25.5 },
      camPos: [11, 6.8, 28],
      camTarget: [0, 1.5, 16.5],
      walkTarget: [0, 19.5],
      subtitle: '半月学海 · 开蒙礼“入泮”与锦鲤投放地标',
      description: '明代“入泮”古池活态保存至今，两侧对称礼仪草坪簇拥，新生入学与毕业跨过泮桥投放锦鲤寓意跃龙门。',
    },
    {
      id: 'mod_courtyard',
      name: '十八古银杏庭院与月台',
      shortName: '银杏庭院',
      era: 'modern',
      indoor: false,
      color: '#c29934',
      rect: { xMin: -23, xMax: 29, zMin: -46.0, zMax: 11.5 },
      camPos: [18, 12.5, 8],
      camTarget: [0, 5.2, -18],
      walkTarget: [0, -9.5],
      subtitle: '东侧80m古银杏林带 · 环抱大成殿呈喇叭状分布',
      description: '百年古银杏沿大成殿东侧形成80米纵贯绿带并环抱殿西与殿后，柔性分隔古建中轴与现代院落教学区。',
    },
    {
      id: 'mod_dacheng_inside',
      name: '大成殿 · 苏州古城保护展示馆',
      shortName: '大成殿(展示馆)',
      era: 'modern',
      indoor: true,
      color: '#a34a3a',
      rect: { xMin: -14.5, xMax: 14.5, zMin: -30.5, zMax: -17.0 },
      camPos: [6.4, 2.85, -22.2],
      camTarget: [-1.6, 2.90, -26.8],
      walkTarget: [0, -19.4],
      subtitle: '苏州市文物保护单位 · 清光绪八年(1882)七间重檐 · 2020年改建苏州历史文化名城保护展示馆',
      description: '实景复现「殿中建馆」格局：露明扁作木构与暗红古柱下嵌入纯白弧形二层玻璃夹层，《又见姑苏繁华梦》三联大屏与全城实体沙盘、平江街区模型、七里山塘木雕长卷、古城肌理天际线与百园之城展陈齐备。',
    },
    {
      id: 'mod_changyuan_inside',
      name: '西南区 · 长元学斋（文化展廊与德润大礼堂）',
      shortName: '长元学斋(礼堂)',
      era: 'modern',
      indoor: true,
      color: '#6b5b95',
      rect: { xMin: -45.4, xMax: -20.6, zMin: 34.0, zMax: 45.0 },
      extraRect: { xMin: -90.0, xMax: -20.6, zMin: 15.5, zMax: 45.2 },
      camPos: [-41.8, 4.65, 38.25],
      camTarget: [-24.5, 2.85, 38.25],
      walkTarget: [-34.8, 38.25],
      subtitle: '门口朝北 · 一路文化展廊两次右拐步入大礼堂高区 · 一路往下直抵标准舞台',
      description: '北侧主入口平步入东展厅，右拐穿行21米江南文化与美育展览长廊逐级缓升，再次右拐穿过双开隔音门步入德润大礼堂后排高区，沿中央红毯阶梯一路向下直抵红丝绒大幕标准舞台。',
    },
    {
      id: 'mod_music_room',
      name: '长元北楼西厅 · 专业音乐教室',
      shortName: '音乐教室',
      era: 'modern',
      indoor: true,
      color: '#8c5374',
      rect: { xMin: -49.7, xMax: -35.7, zMin: 15.6, zMax: 25.8 },
      camPos: [-38.5, 2.25, 24.4],
      camTarget: [-45.8, 1.70, 18.8],
      walkTarget: [-41.0, 23.6],
      subtitle: '三角钢琴 · 三层合唱阶梯台 · 古筝民乐与五线谱教学',
      description: '长元北楼一楼西厅专业音乐教室，配有三角钢琴、声学木格栅墙、三层合唱阶梯、古筝与大鼓民乐区及八席谱架课椅。',
    },
    {
      id: 'mod_teacher_offices',
      name: '长元北楼东厅 · 一至六年级教师办公室',
      shortName: '教师办公室',
      era: 'modern',
      indoor: true,
      color: '#4c756c',
      rect: { xMin: -35.3, xMax: -21.3, zMin: 15.6, zMax: 25.8 },
      camPos: [-33.6, 2.25, 24.4],
      camTarget: [-27.5, 1.65, 18.4],
      walkTarget: [-30.0, 24.6],
      subtitle: '一～三年级 / 四～六年级教研办公区 · 集体备课长桌与档案柜',
      description: '以半透玻璃木格栅划分为低/高年级教研组，配备八组带显示器与作业本摞的教师工位、集体备课长桌、档案柜与饮水机。',
    },
    {
      id: 'mod_library_inside',
      name: '东翼 · 平江书院图书馆（一楼门厅楼梯 · 二楼阅览大厅）',
      shortName: '图书馆(2F)',
      era: 'modern',
      indoor: true,
      color: '#3f768c',
      rect: { xMin: 56.8, xMax: 71.2, zMin: -22.2, zMax: 6.2 },
      camPos: [59.2, 5.75, 4.4],
      camTarget: [66.2, 5.20, -10.5],
      walkTarget: [65.2, -4.6],
      subtitle: '一楼狭长门厅与18级直通楼梯 · 二楼全幅通透阅览大厅与胡桃木藏书区',
      description: '单体退让于后排两栋教学楼之东，一楼东半为封闭书库、西半为狭长门厅并设宽阔直通楼梯（室外西侧亦配苏式楼梯上），拾级而上即达全幅宽敞的二楼图书馆阅览大厅与静读自习区。',
    },
    {
      id: 'mod_classroom_inside',
      name: '润德教学楼2F · 六(5)班智慧教室',
      shortName: '六(5)班(2F)',
      era: 'modern',
      indoor: true,
      color: '#466f9a',
      rect: { xMin: 46.2, xMax: 59.1, zMin: -46.8, zMax: -36.2 },
      camPos: [57.4, 5.65, -40.3],
      camTarget: [46.9, 5.40, -40.3],
      walkTarget: [57.1, -43.6],
      subtitle: '东区雨棚北侧第一排3层楼 · 楼梯上二楼左手边 · 语文王老师主讲',
      description: '沿银杏大道旁雨棚步入润德教学楼，上二楼左手边即「六(5)班」智慧教室，王老师于讲台授课，同层右手边即是语数英三位老师的二楼办公室。',
    },
    {
      id: 'mod_g6_office_2f',
      name: '润德教学楼2F · 六年级教师办公室',
      shortName: '六年级办公室(2F)',
      era: 'modern',
      indoor: true,
      color: '#3f6e62',
      rect: { xMin: 63.8, xMax: 74.9, zMin: -46.8, zMax: -36.2 },
      camPos: [65.6, 5.65, -42.8],
      camTarget: [70.2, 5.10, -40.2],
      walkTarget: [65.9, -43.4],
      subtitle: '润德楼二楼右手边 · 语文王老师 / 数学李老师 / 英语朱老师办公室',
      description: '与六(5)班教室同在润德教学楼二楼，内设班主任语文王老师、副班主任数学李老师、英语朱老师三位老师的专属工位与集体备课桌。',
    },
    {
      id: 'mod_jiashu_garden',
      name: '东北 · 嘉树楼与东/北小园',
      shortName: '嘉树楼/小园',
      era: 'modern',
      indoor: false,
      color: '#4e7c58',
      rect: { xMin: 46.0, xMax: 90.0, zMin: -102.0, zMax: -70.0 },
      camPos: [84.0, 14.0, -64.0],
      camTarget: [60.0, 5.0, -82.0],
      walkTarget: [75.0, -82.0],
      subtitle: '三层挑高三格嘉树楼靠西而立 · 东侧与北侧双面环抱苏式小园',
      description: '嘉树楼为三层挑高三格建筑，靠西紧接雨棚与北侧四层楼，东侧与北侧空出两片幽静苏式小园，点缀百年银杏、太湖峰石与修竹。',
    },
    {
      id: 'mod_east_courts',
      name: '东翼 · 银杏大道、白墙拱门雨棚、图书馆与大铁门/便门',
      shortName: '东区院落/铁门',
      era: 'modern',
      indoor: false,
      color: '#366f8c',
      rect: { xMin: 31.0, xMax: 90.0, zMin: -69.5, zMax: 13.5 },
      extraRect: { xMin: 31.0, xMax: 46.8, zMin: 13.5, zMax: 47.0 },
      camPos: [28, 28.0, 32],
      camTarget: [52, 4.0, -20],
      walkTarget: [38.2, 24.0],
      subtitle: '大铁门/门卫室/电动车便门 · 银杏大道 · 白墙长方形拱门雨棚 · 单体图书馆与教学楼',
      description: '东大铁门西侧设门卫室、东侧设可供电动车驶入的宽敞便门（便门以东为校外临街建筑）；入门沿银杏大道与白墙长方形拱门雨棚直通单体图书馆与两排3层教学楼。',
    },
    {
      id: 'mod_north_plaza',
      name: '殿后 · 小花园与北院广场',
      shortName: '殿后小花园',
      era: 'modern',
      indoor: false,
      color: '#5a8254',
      rect: { xMin: -20.0, xMax: 24.0, zMin: -78.0, zMax: -36.0 },
      camPos: [20, 16.0, -34],
      camTarget: [0, 2.0, -52],
      walkTarget: [0.0, -48.0],
      subtitle: '大成殿正北紧邻苏式小花园 · 北接开阔北院广场与北侧三楼',
      description: '大成殿北侧留出绿意盎然的苏式小花园与银杏竹石景致，向北畅通衔接开阔北院广场与北侧教学楼群。',
    },
    {
      id: 'mod_north_teaching',
      name: '正北 · 平行3层/4层双楼与居中地下室主楼',
      shortName: '正北教学楼群',
      era: 'modern',
      indoor: false,
      color: '#4f6278',
      rect: { xMin: -62.0, xMax: 32.0, zMin: -103.2, zMax: -79.0 },
      camPos: [26, 24.0, -50],
      camTarget: [-14, 5.0, -88],
      walkTarget: [-14.0, -82.0],
      subtitle: '西北3层楼 + 东北4层行政楼平行靠南 · 最北3层(有地下室)居中偏后',
      description: '北侧呈错落「品」字格局：西北3层楼坐镇操场升旗台后方，东北4层行政楼平行呼应，最北带地下室的3层主楼居中偏后，前广场开阔通透。',
    },
    {
      id: 'mod_principal_admin',
      name: '东北四层楼1F · 校长室与行政办公区',
      shortName: '校长室/行政办',
      era: 'modern',
      indoor: true,
      color: '#7a4838',
      rect: { xMin: 2.3, xMax: 30.7, zMin: -90.4, zMax: -80.2 },
      camPos: [16.5, 2.25, -81.6],
      camTarget: [8.1, 1.75, -87.5],
      walkTarget: [16.5, -82.2],
      subtitle: '东北四层教学行政楼一楼 · 西厅校长室 / 东厅教导德育行政与校务会议室',
      description: '位于北侧靠南东平行四层楼一楼，由北院广场直行即达，西厅为新苏式校长室及会客茶席，东厅集教导处、德育处、总务处工位与校务会议长桌。',
    },
    {
      id: 'mod_pe_room',
      name: '西侧操场 · 行健体育室与器材库',
      shortName: '行健体育室',
      era: 'modern',
      indoor: true,
      color: '#a36434',
      rect: { xMin: -75.5, xMax: -69.1, zMin: -63.7, zMax: -48.3 },
      camPos: [-69.9, 2.15, -56.0],
      camTarget: [-73.5, 1.55, -58.8],
      walkTarget: [-70.8, -56.0],
      subtitle: '紧邻200m跑道 · 乒乓球台 / 篮足球车 / 体操垫 / 体测仪 / 奖杯柜',
      description: '敞开双开门面向西侧操场，内设标准乒乓球台、三层球车、跳箱跨栏、体操垫摞、体质监测仪、体育教师桌与区运会奖杯荣誉柜。',
    },
    {
      id: 'mod_sports_field',
      name: '西侧 · 200m红跑道与四连片篮球场',
      shortName: '西侧行健操场',
      era: 'modern',
      indoor: false,
      color: '#a84e3b',
      rect: { xMin: -75.0, xMax: -24.0, zMin: -81.0, zMax: 12.5 },
      camPos: [-12, 24.0, 12],
      camTarget: [-46.5, 2.0, -34],
      walkTarget: [-46.5, -34.0],
      subtitle: '大成殿正西侧 · 200米塑胶环形跑道 · 2×2四片标准室外篮球场',
      description: '按 Zoom-19 航拍与 OSM 实测1:1复现：南北向100m×45m红跑道内场规整划设四片绿底红线标准篮球场，北端内场设升旗台，西侧设体育器材配房。',
    },
  ],
  ancient: [
    {
      id: 'anc_street',
      name: '古城新学前街候学区',
      shortName: '新学前街',
      era: 'ancient',
      indoor: false,
      color: '#736c60',
      rect: { xMin: -50, xMax: 50, zMin: 52.4, zMax: 65.5 },
      camPos: [16, 10, 68],
      camTarget: [0, 2.8, 51.5],
      walkTarget: [0, 56.5],
      subtitle: '明嘉靖二十年(1541) · 长洲县学前石板古街',
      description: '万仞宫墙照壁南侧的新学前石板街，辰时生员赴学、申末散学时家仆迎候。',
    },
    {
      id: 'anc_lingxing',
      name: '万仞宫墙与棂星门',
      shortName: '棂星门',
      era: 'ancient',
      indoor: false,
      color: '#9c865b',
      rect: { xMin: -16, xMax: 16, zMin: 33.0, zMax: 52.0 },
      camPos: [14, 9.5, 62],
      camTarget: [0, 3.6, 40],
      walkTarget: [0, 41.0],
      subtitle: '四柱三间石坊 · 明代官学中轴礼仪起点',
      description: '明嘉靖御史舒汀迁建福宁万寿寺旧址后立此石坊与万仞宫墙照壁，庄严宏敞。',
    },
    {
      id: 'anc_panchi',
      name: '泮池与石拱泮桥',
      shortName: '泮池泮桥',
      era: 'ancient',
      indoor: false,
      color: '#2d756e',
      rect: { xMin: -11, xMax: 11, zMin: 12.0, zMax: 25.5 },
      camPos: [11, 6.8, 28],
      camTarget: [0, 1.5, 16.5],
      walkTarget: [0, 19.5],
      subtitle: '入泮之地 · 诸生冠服跨桥入宫',
      description: '明代新晋县学生员戴四方平定巾、着襕衫跨泮桥行入泮之礼。',
    },
    {
      id: 'anc_dacheng_gate',
      name: '大成门 / 戟门',
      shortName: '大成门',
      era: 'ancient',
      indoor: false,
      color: '#9a5838',
      rect: { xMin: -11, xMax: 11, zMin: 1.5, zMax: 10.5 },
      camPos: [10, 6.5, 15.5],
      camTarget: [0, 2.8, 5.5],
      walkTarget: [0, 5.5],
      subtitle: '文庙仪门 · 穿门即见大成殿丹陛月台',
      description: '大成门居中敞开，门前常有生员拱手向经师问学请益。',
    },
    {
      id: 'anc_courtyard',
      name: '十八古银杏读经庭院',
      shortName: '银杏庭院',
      era: 'ancient',
      indoor: false,
      color: '#b88e32',
      rect: { xMin: -21.5, xMax: 21.5, zMin: -35.5, zMax: 0.5 },
      camPos: [18, 12.0, 6],
      camTarget: [0, 5.2, -18],
      walkTarget: [0, -9.5],
      subtitle: '古杏参天 · 读经木案与迁建碑记',
      description: '大成殿月台与银杏树影环抱庭院，西侧立嘉靖二十年迁建长洲县学碑记。',
    },
    {
      id: 'anc_cloisters',
      name: '东庑 / 西庑开放廊道',
      shortName: '东西庑',
      era: 'ancient',
      indoor: true,
      color: '#8f6b47',
      rect: { xMin: 22.8, xMax: 28.0, zMin: -27.0, zMax: -3.0 },
      extraRect: { xMin: -28.0, xMax: -22.8, zMin: -27.0, zMax: -3.0 },
      camPos: [24.2, 2.2, -9.5],
      camTarget: [25.6, 1.9, -18.5],
      walkTarget: [25.0, -15.0],
      subtitle: '从祀先贤木主廊庑 · 全程敞开可步入穿行',
      description: '东西庑朱柱敞廊可自由步入，内设先贤牌位供案，午间常有生员在廊下切磋经义。',
    },
    {
      id: 'anc_xianshimiao',
      name: '大成殿 · 先师庙室内',
      shortName: '先师庙',
      era: 'ancient',
      indoor: true,
      color: '#9e382b',
      rect: { xMin: -14.5, xMax: 14.5, zMin: -30.5, zMax: -17.0 },
      camPos: [0, 3.1, -20.5],
      camTarget: [0, 2.9, -28.8],
      walkTarget: [0, -21.5],
      subtitle: '明嘉靖九年礼制 · 至圣先师孔子神位与编钟编磬',
      description: '遵嘉靖正祀典废塑像设木主，殿内悬「先师庙」匾，陈设青铜鼎、笾豆、编钟编磬。',
    },
    {
      id: 'anc_mingluntang',
      name: '明伦堂室内（讲坛与洪武卧碑）',
      shortName: '明伦堂',
      era: 'ancient',
      indoor: true,
      color: '#7e5233',
      rect: { xMin: -10.5, xMax: 10.5, zMin: -53.2, zMax: -44.2 },
      camPos: [0, 2.4, -45.4],
      camTarget: [1.0, 2.1, -52.0],
      walkTarget: [0, -46.8],
      subtitle: '县学讲学正堂 · 十二书案与明太祖洪武卧碑',
      description: '巳时(09:00)韩训导登坛授经，十二张书案座无虚席，东壁恭立明太祖洪武卧碑。',
    },
    {
      id: 'anc_zunjingge',
      name: '尊经阁藏书楼',
      shortName: '尊经阁',
      era: 'ancient',
      indoor: false,
      color: '#6b4c35',
      rect: { xMin: -12.0, xMax: 12.0, zMin: -83.5, zMax: -68.0 },
      camPos: [17, 11.5, -55],
      camTarget: [0, 5.2, -76],
      walkTarget: [0, -68.5],
      subtitle: '明伦堂后两层重檐藏书阁 · 典藏经史子集',
      description: '明清长洲县学中轴最后方的藏书楼阁，与前侧明伦堂共同构成“前庙后学”完整序列。',
    },
    {
      id: 'anc_shepu',
      name: '长洲县学射圃与观德亭',
      shortName: '县学射圃',
      era: 'ancient',
      indoor: false,
      color: '#4f7348',
      rect: { xMin: -90.0, xMax: -46.0, zMin: -72.0, zMax: -12.0 },
      camPos: [-36, 15.0, -14],
      camTarget: [-66, 2.0, -40],
      walkTarget: [-62.0, -40.0],
      subtitle: '西侧学宫习射场地 · 与当代行健操场时空呼应',
      description: '明代儒学生员修习“六艺”之射礼的草坪场地，设观德亭与草靶，文武兼修。',
    },
  ],
};

// All Interactive Seats (shared by AI schedule seating & Player click-to-sit!)
export const INTERACTIVE_SEATS = {
  modern: [
    // 16 Flagship Grade 6 Class 5 Desks (Runde Hall Row 3 at 60.6,-41.5 scaleX=0.82, 2F Left Wing, y = 3.95m!)
    ...(() => {
      const list = [];
      const rowXs = [49.94, 51.74, 53.55, 55.35];
      const colZs = [-38.1, -39.6, -41.1, -42.6];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          list.push({
            id: `seat_cls_${r}_${c}`,
            room: 'classroom',
            label: `六(5)班(2F) ${r + 1}排${c + 1}座`,
            era: 'modern',
            x: rowXs[r] + 0.48,
            z: colZs[c],
            approachX: rowXs[r] + 0.92,
            approachZ: colZs[c],
            yaw: -Math.PI / 2,
            seatDrop: 0.24,
            quote: '入座润德教学楼二楼左手边六(5)班课桌，正前方是讲台黑板，窗外俯瞰银杏大道与小花园。',
          });
        }
      }
      return list;
    })(),
    // 6 Pingjiang Academy 2F Grand Library reading seats (Dedicated 2-story Library at 64.0, -8.0, 2F floor y = 3.95m!)
    { id: 'seat_lib_0', room: 'library', label: '二楼图书馆北桌西席', era: 'modern', x: 59.8, z: -5.42, approachX: 59.8, approachZ: -5.90, yaw: 0, seatDrop: 0.24, quote: '沿一楼楼梯登上二楼平江书院图书馆，落座阳光橡木阅览桌品读苏州地方志。' },
    { id: 'seat_lib_1', room: 'library', label: '二楼图书馆北桌东席', era: 'modern', x: 61.8, z: -5.42, approachX: 61.8, approachZ: -5.90, yaw: 0, seatDrop: 0.24, quote: '在二楼宽敞通透的书院阅览大厅细读《吴门画派与文徵明》。' },
    { id: 'seat_lib_2', room: 'library', label: '二楼图书馆中桌北席', era: 'modern', x: 60.8, z: -1.82, approachX: 60.8, approachZ: -2.45, yaw: 0, seatDrop: 0.24, quote: '窗外即是银杏大道与小园景致，书香伴秋光。' },
    { id: 'seat_lib_3', room: 'library', label: '二楼图书馆中桌南席', era: 'modern', x: 60.8, z: -0.18, approachX: 60.8, approachZ: 0.45, yaw: Math.PI, seatDrop: 0.24, quote: '静心研读，身旁即是四组中岛胡桃木书架与五面通顶书墙。' },
    { id: 'seat_lib_4', room: 'library', label: '二楼图书馆南桌北席', era: 'modern', x: 59.8, z: 1.78, approachX: 59.8, approachZ: 1.15, yaw: 0, seatDrop: 0.24, quote: '落座二楼南窗阅览长凳，暖灯柔和、视野开阔。' },
    { id: 'seat_lib_5', room: 'library', label: '二楼图书馆静读区东席', era: 'modern', x: 65.8, z: -17.78, approachX: 65.8, approachZ: -17.15, yaw: Math.PI, seatDrop: 0.24, quote: '坐于二楼北厅静读自习桌，仰望「平江书院 · 博学笃行」书香长墙。' },
    // 6 Grand Derun Auditorium seats (16 solid rows descending East from West Rear 2.85m down to Standard Stage 0.45m!)
    // Row r center X = -29.00 - r*0.88; North Bank Z = 36.15, South Bank Z = 40.35, Central Aisle Z = 38.25
    { id: 'seat_cy_0', room: 'changyuan', label: '德润大礼堂 第2排北席', era: 'modern', x: -29.88, z: 36.15, approachX: -29.88, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '一路向下落座德润大礼堂前排红绒椅，近距离观赏红丝绒大幕标准舞台。' },
    { id: 'seat_cy_1', room: 'changyuan', label: '德润大礼堂 第2排南席', era: 'modern', x: -29.88, z: 40.35, approachX: -29.88, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '坐于标准舞台正前方，巨幅主屏、声学木格栅与灯光桁架尽收眼底。' },
    { id: 'seat_cy_2', room: 'changyuan', label: '德润大礼堂 第7排中区北席', era: 'modern', x: -34.28, z: 36.15, approachX: -34.28, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '经北入口展廊两次右拐入礼堂，中区黄金视点俯瞰标准大舞台。' },
    { id: 'seat_cy_3', room: 'changyuan', label: '德润大礼堂 第7排中区南席', era: 'modern', x: -34.28, z: 40.35, approachX: -34.28, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '参加平江教育集团教师大会与江南文化学术讲堂。' },
    { id: 'seat_cy_4', room: 'changyuan', label: '德润大礼堂 第12排高区北席', era: 'modern', x: -38.68, z: 36.15, approachX: -38.68, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '落座高区阶梯看台，俯瞰整座红毯步梯一路向下通往大舞台。' },
    { id: 'seat_cy_5', room: 'changyuan', label: '德润大礼堂 第14排高区南席', era: 'modern', x: -40.44, z: 40.35, approachX: -40.44, approachZ: 38.25, yaw: Math.PI / 2, seatDrop: 0.24, quote: '紧邻后排高区双开隔音门，俯瞰整个双层挑空大礼堂全景！' },
    // 4 Dacheng Hall Exhibition Gallery white benches (x = +/-3.35, z = -18.65, clear of foyer screen & stele lightbox!)
    { id: 'seat_mus_0', room: 'museum', label: '展示馆西长凳外席', era: 'modern', x: -3.85, z: -18.65, approachX: -3.85, approachZ: -19.25, yaw: Math.PI, seatDrop: 0.24, quote: '坐于苏州古城保护展示馆白色长凳，仰望清光绪扁作木构与纯白弧形二层玻璃夹层。' },
    { id: 'seat_mus_1', room: 'museum', label: '展示馆西长凳内席', era: 'modern', x: -2.85, z: -18.65, approachX: -2.85, approachZ: -19.25, yaw: Math.PI, seatDrop: 0.24, quote: '正对《平江图》竖屏数字序景与石刻拓片灯箱，远望平江历史街区实景沙盘。' },
    { id: 'seat_mus_2', room: 'museum', label: '展示馆东长凳内席', era: 'modern', x: 2.85, z: -18.65, approachX: 2.85, approachZ: -19.25, yaw: Math.PI, seatDrop: 0.24, quote: '细赏《又见姑苏繁华梦》大屏、古城全城实体沙盘与东侧《古城肌理》垂幔。' },
    { id: 'seat_mus_3', room: 'museum', label: '展示馆东长凳外席', era: 'modern', x: 3.85, z: -18.65, approachX: 3.85, approachZ: -19.25, yaw: Math.PI, seatDrop: 0.24, quote: '置身长洲县学大成殿「殿中建馆」空间，感受2500年姑苏名城保护历程。' },
    // 2 Outdoor Plaza benches
    { id: 'seat_bench_w', room: 'plaza', label: '棂星广场西长椅', era: 'modern', x: -14.2, z: 31.2, approachX: -13.6, approachZ: 30.3, yaw: 0.5, seatDrop: 0.25, quote: '坐于棂星广场木质长椅，近赏泮池碧波与百年银杏秋光。' },
    { id: 'seat_bench_e', room: 'plaza', label: '棂星广场东长椅', era: 'modern', x: 14.2, z: 31.2, approachX: 13.6, approachZ: 30.3, yaw: -0.5, seatDrop: 0.25, quote: '沐浴秋阳，听微风拂过银杏金叶。' },
    // Guardhouse, Music Classroom, Grade 1-6 Teacher Offices & Principal/Admin Interactive Seats
    { id: 'seat_guard_desk', room: 'guardhouse', label: '门岗保安值班椅', era: 'modern', x: -13.3, z: 45.82, approachX: -12.3, approachZ: 45.82, yaw: 0, seatDrop: 0.24, quote: '值守南校门保安室，实时查看校园监控大屏与护学动态。' },
    { id: 'seat_mus_room_0', room: 'music_room', label: '音乐教室前排谱架一席', era: 'modern', x: -43.9, z: 21.4, approachX: -43.9, approachZ: 22.3, yaw: Math.PI, seatDrop: 0.24, quote: '端坐音乐教室谱架前，伴随三角钢琴与古筝琴韵练声。' },
    { id: 'seat_mus_room_1', room: 'music_room', label: '音乐教室前排谱架二席', era: 'modern', x: -40.5, z: 21.4, approachX: -40.5, approachZ: 22.3, yaw: Math.PI, seatDrop: 0.24, quote: '在声学木格栅音乐教室排练合唱与江南丝竹。' },
    { id: 'seat_off_g13', room: 'teacher_offices', label: '长元北楼低年级教师工位', era: 'modern', x: -33.1, z: 20.20, approachX: -33.1, approachZ: 20.9, yaw: Math.PI, seatDrop: 0.24, quote: '坐于一至三年级教研组办公桌前批改作业、筹备课程。' },
    { id: 'seat_g6_wang', room: 'g6_office_2f', label: '润德楼2F · 语文王老师工位', era: 'modern', x: 67.49, z: -41.52, approachX: 67.49, approachZ: -42.5, yaw: 0, seatDrop: 0.24, quote: '六(5)班班主任兼语文王老师的二楼专属工位，出门左转穿过楼梯厅即达六(5)班讲台。' },
    { id: 'seat_g6_li', room: 'g6_office_2f', label: '润德楼2F · 数学李老师工位', era: 'modern', x: 69.78, z: -41.52, approachX: 69.78, approachZ: -42.5, yaw: 0, seatDrop: 0.24, quote: '六(5)班副班主任兼数学李老师的二楼工位，桌上整齐叠放着六(5)班数学练习册。' },
    { id: 'seat_g6_zhu', room: 'g6_office_2f', label: '润德楼2F · 英语朱老师工位', era: 'modern', x: 72.08, z: -41.52, approachX: 72.08, approachZ: -42.5, yaw: 0, seatDrop: 0.24, quote: '六(5)班英语朱老师的二楼工位，随时备课英语情景对话与答疑。' },
    { id: 'seat_principal', room: 'principal_admin', label: '校长办公室大班椅', era: 'modern', x: 6.9, z: -88.02, approachX: 8.5, approachZ: -87.5, yaw: 0, seatDrop: 0.24, quote: '落座校长室红木大班椅，统筹平江实验百年名校发展与文保传承。' },
    { id: 'seat_prin_sofa', room: 'principal_admin', label: '校长室苏式茶席沙发', era: 'modern', x: 13.1, z: -87.35, approachX: 13.1, approachZ: -85.2, yaw: 0, seatDrop: 0.24, quote: '于校长室茶席沙发品茗会客，窗外即是殿后小花园与古银杏。' },
    { id: 'seat_admin_conf', room: 'principal_admin', label: '校务行政会议席', era: 'modern', x: 20.36, z: -85.55, approachX: 20.36, approachZ: -84.6, yaw: Math.PI, seatDrop: 0.24, quote: '参加教导处、德育处与总务处联合校务行政工作会议。' },
  ],
  ancient: [
    ...(() => {
      const list = [];
      const rowZs = [-49.1, -47.55, -46.0];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const dx = -6.0 + c * 4.0;
          list.push({
            id: `seat_ml_${r}_${c}`,
            room: 'mingluntang',
            label: `明伦堂书案 ${r + 1}排${c + 1}席`,
            era: 'ancient',
            x: dx,
            z: rowZs[r] + 0.62,
            approachX: dx,
            approachZ: rowZs[r] + 1.25,
            yaw: Math.PI,
            seatDrop: 0.24,
            quote: '端坐明伦堂书案研读《四书集注》，正面仰望讲坛与东壁「明太祖洪武卧碑」。',
          });
        }
      }
      return list;
    })(),
    { id: 'seat_xs_0', room: 'xianshimiao', label: '先师庙左前蒲团', era: 'ancient', x: -1.8, z: -24.2, approachX: -1.8, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '端坐大成殿朱漆蒲团，仰瞻「至圣先师孔子神位」与编钟编磬。' },
    { id: 'seat_xs_1', room: 'xianshimiao', label: '先师庙中前蒲团', era: 'ancient', x: 0.0, z: -24.2, approachX: 0.0, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '面向先师木主神龛，感受明嘉靖正祀典庄严气象。' },
    { id: 'seat_xs_2', room: 'xianshimiao', label: '先师庙右前蒲团', era: 'ancient', x: 1.8, z: -24.2, approachX: 1.8, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '静坐先师庙正殿，体悟吴门儒学礼乐传统。' },
    { id: 'seat_xs_3', room: 'xianshimiao', label: '先师庙中后蒲团', era: 'ancient', x: 0.0, z: -22.4, approachX: 0.0, approachZ: -21.5, yaw: Math.PI, seatDrop: 0.34, quote: '于先师庙内静坐思齐，窗外银杏金叶映窗。' },
    { id: 'seat_cy_w', room: 'courtyard', label: '西银杏庭院读经案', era: 'ancient', x: -18.5, z: -19.5, approachX: -17.8, approachZ: -19.5, yaw: -Math.PI / 2, seatDrop: 0.25, quote: '于百年古银杏下依案静读，金叶落肩，吴门文风扑面。' },
    { id: 'seat_cy_e', room: 'courtyard', label: '东银杏庭院读经案', era: 'ancient', x: 18.5, z: -19.5, approachX: 17.8, approachZ: -19.5, yaw: Math.PI / 2, seatDrop: 0.25, quote: '东院古杏下展卷临帖，与同窗切磋经义。' },
  ],
};

// Teacher Podiums & Duty Anchors — EVERY teacher has a distinct non-overlapping station!
export const PODIUMS = {
  modern: [
    { id: 'pod_classroom', room: 'classroom', label: '六(5)班智慧讲台（润德楼2F左手边）', x: 47.81, z: -40.3, yaw: Math.PI / 2 },
    { id: 'pod_library', room: 'library', label: '平江书院二楼借阅导读台', x: 63.3, z: -13.2, yaw: Math.PI / 2 },
    { id: 'pod_changyuan', room: 'changyuan', label: '德润大礼堂标准舞台讲台', x: -26.75, z: 38.25, yaw: -Math.PI / 2 },
    { id: 'pod_museum', room: 'museum', label: '大成殿展示馆导览位', x: 1.4, z: -19.7, yaw: 0 },
    { id: 'pod_sports', room: 'sports', label: '操场北端升旗台与领操台', x: -46.5, z: -63.5, yaw: 0 },
    { id: 'pod_pe_room', room: 'pe_room', label: '行健体育室器材管理台', x: -72.6, z: -51.4, yaw: Math.PI / 2 },
    { id: 'pod_music', room: 'music_room', label: '长元北楼音乐钢琴导奏位', x: -46.1, z: 20.4, yaw: 0 },
    { id: 'pod_office_math', room: 'g6_office_2f', label: '润德楼2F办公室 · 数学李老师工位', x: 69.78, z: -41.52, yaw: 0, seatId: 'seat_g6_li' },
    { id: 'pod_office_eng', room: 'g6_office_2f', label: '润德楼2F办公室 · 英语朱老师工位', x: 72.08, z: -41.52, yaw: 0, seatId: 'seat_g6_zhu' },
    { id: 'pod_principal', room: 'principal_admin', label: '东北四层楼 · 金校长办公室', x: 6.9, z: -88.02, yaw: 0, seatId: 'seat_principal' },
    { id: 'pod_gate_guard', room: 'gate', label: '南校门护学值守岗', x: 5.8, z: 49.6, yaw: 0 },
  ],
  ancient: [
    { id: 'pod_mingluntang', room: 'mingluntang', label: '明伦堂掌教讲坛', x: 0.0, z: -50.6, yaw: 0 },
    { id: 'pod_xianshimiao', room: 'xianshimiao', label: '先师庙主祭位', x: 0.0, z: -25.8, yaw: Math.PI },
    { id: 'pod_yuetai_anc', room: 'yuetai', label: '大成殿月台训示位', x: 0.0, z: -13.2, yaw: 0 },
    { id: 'pod_east_cloister', room: 'cloister_e', label: '东庑讲席', x: 25.0, z: -15.0, yaw: -Math.PI / 2 },
    { id: 'pod_west_cloister', room: 'cloister_w', label: '西庑讲席', x: -25.0, z: -15.0, yaw: Math.PI / 2 },
  ],
};

export const EBIKE_PARKING_SLOTS = [
  [-24.5, 51.6, 0.2], [-21.8, 51.6, 0.15], [-19.1, 51.6, 0.1], [-16.4, 51.6, 0.2], [-13.7, 51.6, 0.1], [-11.0, 51.6, 0.25],
  [-23.2, 55.4, -2.9], [-20.2, 55.4, -3.0], [-17.2, 55.4, -2.85], [-14.2, 55.4, -3.05], [-11.2, 55.4, -2.95], [-8.2, 55.4, -2.8],
  [11.0, 51.6, -0.2], [13.7, 51.6, -0.15], [16.4, 51.6, -0.1], [19.1, 51.6, -0.22], [21.8, 51.6, -0.12], [24.5, 51.6, -0.2],
  [8.2, 55.4, 2.85], [11.2, 55.4, 3.0], [14.2, 55.4, 2.9], [17.2, 55.4, 3.05], [20.2, 55.4, 2.95], [23.2, 55.4, 2.8],
];

// Exact 2x2 Regulation Outdoor Basketball Courts inside the 200m West Track (aligned 1:1 with ground.js & campusBuilder.js — 4.4m center hoop clearance!)
export const BASKETBALL_COURTS = [
  { id: 'court_nw', cx: -52.6, cz: -47.7, halfW: 5.1, halfL: 10.9, minX: -57.7, maxX: -47.5, minZ: -58.6, maxZ: -36.8, hoopN: { x: -52.6, z: -59.2 }, hoopS: { x: -52.6, z: -36.2 } },
  { id: 'court_ne', cx: -40.4, cz: -47.7, halfW: 5.1, halfL: 10.9, minX: -45.5, maxX: -35.3, minZ: -58.6, maxZ: -36.8, hoopN: { x: -40.4, z: -59.2 }, hoopS: { x: -40.4, z: -36.2 } },
  { id: 'court_sw', cx: -52.6, cz: -20.3, halfW: 5.1, halfL: 10.9, minX: -57.7, maxX: -47.5, minZ: -31.2, maxZ:  -9.4, hoopN: { x: -52.6, z: -31.8 }, hoopS: { x: -52.6, z:  -8.8 } },
  { id: 'court_se', cx: -40.4, cz: -20.3, halfW: 5.1, halfL: 10.9, minX: -45.5, maxX: -35.3, minZ: -31.2, maxZ:  -9.4, hoopN: { x: -40.4, z: -31.8 }, hoopS: { x: -40.4, z:  -8.8 } },
];

// Exact 1:1 200m Red Synthetic Stadium Track Arc-Length Sampler (aligned with ground.js PlaneGeometry(44, 90) @ (-46.5, -34.0))
// Counter-clockwise standard track flow: East straight (-Z North) -> North curve -> West straight (+Z South) -> South curve
const TRACK_CX = -46.5;
const TRACK_CZ = -34.0;
const TRACK_STRAIGHT_HALF = 22.32; // straightaway z in [-56.32, -11.68], length = 44.64m

function getTrackLaneRadii(laneIdx = 1.5) {
  const clamped = Math.max(0.25, Math.min(5.5, laneIdx));
  const pxR = 232.0 - (5.5 - clamped) * 13.5; // Lane 0 (inner) -> ~157.75px (13.56m), Lane 5 (outer) -> ~225.25px (19.36m)
  const rx = pxR * (44.0 / 512.0);
  const rz = pxR * (90.0 / 1024.0);
  return { rx, rz, rAvg: 0.5 * (rx + rz) };
}

export function getTrackLanePerimeter(laneIdx = 1.5) {
  const { rAvg } = getTrackLaneRadii(laneIdx);
  return 4.0 * TRACK_STRAIGHT_HALF + 2.0 * Math.PI * rAvg;
}

export function sampleTrackLane(arcDist, laneIdx = 1.5) {
  const { rx, rz, rAvg } = getTrackLaneRadii(laneIdx);
  const straightLen = 2.0 * TRACK_STRAIGHT_HALF;
  const curveLen = Math.PI * rAvg;
  const perim = 2.0 * straightLen + 2.0 * curveLen;
  let s = ((arcDist % perim) + perim) % perim;

  if (s < straightLen) {
    // East straightaway going North (-Z)
    return {
      x: TRACK_CX + rx,
      z: TRACK_CZ + TRACK_STRAIGHT_HALF - s,
      tx: 0,
      tz: -1,
      yaw: Math.PI,
      perim,
    };
  }
  s -= straightLen;
  if (s < curveLen) {
    // North semicircle CCW (East -> North -> West)
    const ang = (s / curveLen) * Math.PI;
    const tx = -rx * Math.sin(ang);
    const tz = -rz * Math.cos(ang);
    const tl = Math.hypot(tx, tz) || 1;
    const ntx = tx / tl;
    const ntz = tz / tl;
    return {
      x: TRACK_CX + rx * Math.cos(ang),
      z: TRACK_CZ - TRACK_STRAIGHT_HALF - rz * Math.sin(ang),
      tx: ntx,
      tz: ntz,
      yaw: Math.atan2(ntx, ntz),
      perim,
    };
  }
  s -= curveLen;
  if (s < straightLen) {
    // West straightaway going South (+Z)
    return {
      x: TRACK_CX - rx,
      z: TRACK_CZ - TRACK_STRAIGHT_HALF + s,
      tx: 0,
      tz: 1,
      yaw: 0,
      perim,
    };
  }
  s -= straightLen;
  // South semicircle CCW (West -> South -> East)
  const ang = Math.PI + (s / curveLen) * Math.PI;
  const tx = -rx * Math.sin(ang);
  const tz = -rz * Math.cos(ang);
  const tl = Math.hypot(tx, tz) || 1;
  const ntx = tx / tl;
  const ntz = tz / tl;
  return {
    x: TRACK_CX + rx * Math.cos(ang),
    z: TRACK_CZ + TRACK_STRAIGHT_HALF - rz * Math.sin(ang),
    tx: ntx,
    tz: ntz,
    yaw: Math.atan2(ntx, ntz),
    perim,
  };
}

// West Sports Field 6x4 Calisthenics Formation (straddles central hoops cleanly -> ZERO hoop collisions!)
export const CALISTHENICS_FORMATION = (() => {
  const list = [];
  const zRows = [-51.5, -46.8, -42.1, -25.9, -21.2, -16.5];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < zRows.length; row++) {
      list.push({
        x: -55.2 + col * 3.1,
        z: zRows[row],
        yaw: -Math.PI / 2,
      });
    }
  }
  return list;
})();

// Flag-Raising Ceremony Formation (facing North Math.PI toward North-End Flagpole at x=-46.5, z=-75.5!)
export const FLAG_RAISING_FORMATION = (() => {
  const list = [];
  const zRows = [-50.5, -46.0, -41.5, -26.5, -22.0, -17.5];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < zRows.length; row++) {
      list.push({
        x: -51.0 + col * 3.0,
        z: zRows[row],
        yaw: Math.PI,
      });
    }
  }
  return list;
})();

let southGateOpen = true;
let activeEbikeCollisionCount = 0;

export function setSouthGateOpen(open) {
  southGateOpen = !!open;
}

export function isSouthGateOpen() {
  return southGateOpen;
}

export function setActiveEbikeCollisionCount(count) {
  activeEbikeCollisionCount = Math.max(0, Math.min(EBIKE_PARKING_SLOTS.length, Math.round(count || 0)));
}

// =========================================================================
// SPARSE WAYPOINT GRAPH — O(1) sub-millisecond A* for 80 actors!
// =========================================================================
const WAYPOINT_NODES = {
  st_w:     { x: -24.0, z: 54.8 },
  st_w2:    { x: -12.0, z: 54.8 },
  st_c:     { x: 0.0,   z: 54.8 },
  st_e2:    { x: 12.0,  z: 54.8 },
  st_e:     { x: 24.0,  z: 54.8 },
  st_se_g:   { x: 38.2,  z: 54.8 },
  st_sw:     { x: -14.0, z: 61.5 },
  st_sc:     { x: 0.0,   z: 61.5 },
  st_se:     { x: 14.0,  z: 61.5 },
  gate_out:  { x: 8.0,   z: 51.2 },
  gate_in:   { x: 8.0,   z: 45.2 },
  egate_out: { x: 38.2,  z: 51.2 },
  egate_in:  { x: 38.2,  z: 45.2 },
  wicket_out:{ x: 45.1,  z: 51.2 },
  wicket_in: { x: 45.1,  z: 45.2 },
  anc_w_out:{ x: -11.5, z: 51.5 },
  anc_e_out:{ x: 11.5,  z: 51.5 },

  plaza_s:  { x: 0.0,   z: 39.0 },
  plaza_sw: { x: -8.2,  z: 43.2 },
  plaza_w:  { x: -12.0, z: 35.5 },
  plaza_c:  { x: 0.0,   z: 32.0 },
  plaza_e:  { x: 12.0,  z: 35.5 },

  br_s:     { x: 0.0,   z: 26.2 },
  br_mid:   { x: 0.0,   z: 19.5 },
  br_n:     { x: 0.0,   z: 12.6 },
  pond_ws:  { x: -12.0, z: 25.5 },
  pond_wn:  { x: -12.0, z: 11.5 },
  pond_es:  { x: 12.0,  z: 25.5 },
  pond_en:  { x: 12.0,  z: 11.5 },

  dgate_c:  { x: 0.0,   z: 5.5 },
  cy_s:     { x: 0.0,   z: -1.5 },
  cy_sw:    { x: -14.5, z: 1.0 },
  cy_se:    { x: 14.5,  z: 1.0 },

  yt_foot:  { x: 0.0,   z: -3.2 },
  yt_top:   { x: 0.0,   z: -7.5 },
  yt_c:     { x: 0.0,   z: -13.2 },
  yt_w:     { x: -14.0, z: -11.8 },
  yt_e:     { x: 14.0,  z: -11.8 },
  yt_w_out: { x: -22.2, z: -11.8 },
  yt_e_out: { x: 22.8,  z: -11.8 },
  dc_door:  { x: 0.0,   z: -17.2 },
  dc_in_c:  { x: 0.0,   z: -19.5 },
  dc_in_mid:{ x: 0.0,   z: -21.5 },
  dc_in_mw: { x: -2.0,  z: -21.8 },
  dc_in_me: { x: 2.0,   z: -21.8 },
  dc_in_w:  { x: -3.4,  z: -19.6 },
  dc_in_e:  { x: 3.4,   z: -19.6 },
  dc_mod_e: { x: 7.4,   z: -24.2 },
  dc_mod_ne:{ x: 11.2,  z: -25.2 },
  dc_mod_w: { x: -7.0,  z: -24.6 },
  dc_mod_nw:{ x: -11.6, z: -25.2 },
  dc_anc_w: { x: -1.8,  z: -24.4 },
  dc_anc_e: { x: 1.8,   z: -24.4 },

  // SW Corner: Changyuan Xuezhai (North-facing entrance -> East Exhibition Foyer -> Right Turn #1 South Gallery -> Right Turn #2 West Upper -> Descend to Stage!)
  cy_w_mid:   { x: -19.5, z: 32.0 },
  cy_w_corr:  { x: -22.4, z: 32.8 },
  cy_w_door:  { x: -22.4, z: 34.4 },
  cy_w_in_c:  { x: -22.4, z: 37.2 },
  cy_gal_se:  { x: -22.4, z: 43.6 },
  cy_gal_s:   { x: -33.0, z: 43.6 },
  cy_gal_sw:  { x: -43.9, z: 43.6 },
  cy_gal_w:   { x: -43.9, z: 38.25 },
  cy_w_in_w:  { x: -41.2, z: 38.25 },
  cy_w_in_n:  { x: -34.8, z: 38.25 },
  cy_w_in_s:  { x: -28.4, z: 38.25 },
  cy_west_gate: { x: -54.0, z: 31.5 },
  cy_west_in_e: { x: -65.6, z: 31.5 },
  cy_west_se:   { x: -65.6, z: 33.5 },
  cy_west_in_s: { x: -69.5, z: 33.5 },
  cy_west_sw:   { x: -73.4, z: 33.5 },
  cy_west_in_w: { x: -73.4, z: 31.5 },
  // South Gate Guardhouse, Changyuan North Wing (Music + Teacher Offices), PE Room & North Principal/Admin Wing!
  guard_door:   { x: -10.2, z: 45.8 },
  guard_in:     { x: -12.4, z: 45.8 },
  cyn_door:     { x: -35.5, z: 26.8 },
  cyn_in_c:     { x: -35.5, z: 24.4 },
  cyn_mus:      { x: -42.0, z: 23.8 },
  cyn_off:      { x: -30.0, z: 24.6 },
  pe_door:      { x: -67.5, z: -56.0 },
  pe_in_c:      { x: -70.8, z: -56.0 },
  pe_in_s:      { x: -71.8, z: -51.8 },
  adm_door:     { x: 16.5,  z: -78.8 },
  adm_in_c:     { x: 16.5,  z: -82.2 },
  adm_prin:     { x: 9.7,   z: -82.4 },
  adm_conf:     { x: 23.1,  z: -82.4 },
  // West Bypass Road (道路) between Heritage Axis & West 200m Track (x = -22.2, 100% clear!)
  west_lane_s:{ x: -22.2, z: 10.5 },
  west_lane_m:{ x: -22.2, z: -20.0 },
  west_lane_n:{ x: -22.2, z: -42.0 },

  // East Wing 银杏大道 (x=34), 东南铁门, 2F 图书馆 (64.0,-8.0: 1F narrow foyer + stairs -> 2F full library!), West 雨棚 (x=43.6), 润德楼 & 嘉树双小园
  e_ginkgo_gate: { x: 34.0, z: 36.0 },
  e_ginkgo_s:    { x: 34.0, z: 26.0 },
  e_corr:        { x: 34.0, z: -8.0 },
  e_ginkgo_m:    { x: 34.0, z: -34.6 },
  e_ginkgo_n:    { x: 34.0, z: -64.0 },
  e_door:        { x: 56.2, z: -8.0 },
  e_in_c:        { x: 60.4, z: -8.0 },
  e_st_mid:      { x: 60.4, z: -12.6 },
  e_2f_land:     { x: 60.4, z: -16.6 },
  e_cls_c:       { x: 63.4, z: -16.6 },
  e_cls_n:       { x: 65.4, z: -16.6 },
  e_lib_aisle:   { x: 65.4, z: -11.5 },
  e_lib_s:       { x: 65.4, z: -4.6 },
  e_lib_s2:      { x: 65.4, z: 2.0 },
  e_yard_s:      { x: 38.2, z: 36.0 },
  e_yard_m:      { x: 43.0, z: -34.6 },
  e_yard_n:      { x: 43.0, z: -51.5 },
  e_yard_nw:     { x: 43.0, z: -71.0 },
  e_yard_ne_s:   { x: 72.5, z: -71.0 },
  e_yard_ne:     { x: 76.0, z: -83.5 },
  e_yard_n_top:  { x: 64.0, z: -90.0 },
  rd_porch:      { x: 61.4, z: -34.6 },
  rd_lob:        { x: 61.4, z: -37.6 },
  rd_st_mid:     { x: 61.4, z: -41.5 },
  rd_2f_land:    { x: 61.4, z: -45.5 },
  rd_2f_corr:    { x: 57.1, z: -45.5 },
  rd_2f_door:    { x: 57.1, z: -43.4 },
  rd_2f_in_e:    { x: 57.1, z: -40.3 },
  rd_2f_in_nw:   { x: 48.9, z: -43.4 },
  rd_2f_in_w:    { x: 48.9, z: -40.3 },
  rd_2f_corr_e:  { x: 65.9, z: -45.5 },
  rd_2f_off_door:{ x: 65.9, z: -43.3 },
  rd_2f_off_c:   { x: 69.7, z: -42.8 },

  // Ancient Cloisters
  cl_w_in:  { x: -25.2, z: -15.0 },
  cl_e_in:  { x: 25.2,  z: -15.0 },

  // North Courtyard, L-Wall Archway & North 「品」字 Three Halls (Modern) / Mingluntang & Zunjingge (Ancient)
  cy_nw:    { x: -19.5, z: -35.5 },
  cy_ne:    { x: 19.5,  z: -35.5 },
  north_c:  { x: 0.0,   z: -48.0 },
  nth_w:    { x: -16.0, z: -64.0 },
  nth_c:    { x: 0.0,   z: -64.0 },
  nth_e:    { x: 16.5,  z: -64.0 },
  nth_arch: { x: 16.5,  z: -69.5 },
  nth_hall: { x: 16.5,  z: -74.5 },
  nth_nw:   { x: -16.0, z: -84.0 },

  ml_nw:    { x: -12.0, z: -39.2 },
  ml_ne:    { x: 12.0,  z: -39.2 },
  ml_foot:  { x: 0.0,   z: -39.8 },
  ml_door:  { x: 0.0,   z: -44.8 },
  ml_in_c:  { x: 0.0,   z: -49.9 },
  ml_in_w:  { x: -4.0,  z: -49.9 },
  ml_in_e:  { x: 4.0,   z: -49.9 },
  zj_foot:  { x: 0.0,   z: -66.0 },
  zj_w:     { x: -13.0, z: -55.0 },
  zj_e:     { x: 13.0,  z: -55.0 },

  // West Sports Field (Modern: 200m Track & 4 Courts centered at -46.5, -34.0 + North Flagpole at -46.5, -67.2)
  sp_bb:    { x: -46.5, z:  -5.5 },
  sp_s:     { x: -46.5, z: -21.1 },
  sp_c:     { x: -46.5, z: -34.0 },
  sp_nc:    { x: -46.5, z: -46.9 },
  sp_flag:  { x: -46.5, z: -62.5 },
  sp_n:     { x: -46.5, z: -72.0 },
  // Track perimeter & 4-court aisle waypoints (100% clear of all 8 basketball hoops & north flagpole!)
  sp_e_sb:  { x: -30.2, z:  -5.5 },
  sp_e_s:   { x: -30.2, z: -16.0 },
  sp_e_m:   { x: -30.2, z: -34.0 },
  sp_e_n:   { x: -30.2, z: -52.0 },
  sp_e_nb:  { x: -30.2, z: -62.5 },
  sp_w_sb:  { x: -62.8, z:  -5.5 },
  sp_w_s:   { x: -62.8, z: -16.0 },
  sp_w_m:   { x: -62.8, z: -34.0 },
  sp_w_n:   { x: -62.8, z: -52.0 },
  sp_w_nb:  { x: -62.8, z: -62.5 },
  sp_nw_c:  { x: -52.6, z: -46.9 },
  sp_ne_c:  { x: -40.4, z: -46.9 },
  sp_sw_c:  { x: -52.6, z: -21.1 },
  sp_se_c:  { x: -40.4, z: -21.1 },
};

const WAYPOINT_EDGES = [
  ['st_w', 'st_w2'], ['st_w2', 'st_c'], ['st_c', 'st_e2'], ['st_e2', 'st_e'], ['st_e', 'st_se_g', { era: 'modern' }],
  ['st_w', 'st_sw'], ['st_sw', 'st_sc'], ['st_sc', 'st_se'], ['st_se', 'st_e'],
  ['st_c', 'st_sc'], ['st_w2', 'st_sw'], ['st_e2', 'st_se'],
  ['st_c', 'gate_out', { era: 'modern' }],
  ['st_w2', 'gate_out', { era: 'modern' }],
  ['st_e2', 'gate_out', { era: 'modern' }],
  ['gate_out', 'gate_in', { era: 'modern', gate: true }],
  ['gate_in', 'plaza_s', { era: 'modern' }],
  ['st_se_g', 'egate_out', { era: 'modern' }],
  ['egate_out', 'egate_in', { era: 'modern', gate: true }],
  ['egate_in', 'e_yard_s', { era: 'modern' }],
  ['st_se_g', 'wicket_out', { era: 'modern' }],
  ['wicket_out', 'wicket_in', { era: 'modern', gate: true }],
  ['wicket_in', 'e_yard_s', { era: 'modern' }],
  ['st_w2', 'anc_w_out', { era: 'ancient' }],
  ['st_e2', 'anc_e_out', { era: 'ancient' }],
  ['anc_w_out', 'plaza_s', { era: 'ancient' }],
  ['anc_e_out', 'plaza_s', { era: 'ancient' }],
  ['anc_w_out', 'plaza_w', { era: 'ancient' }],
  ['anc_e_out', 'plaza_e', { era: 'ancient' }],

  ['plaza_s', 'plaza_c'], ['plaza_s', 'plaza_w', { era: 'modern' }], ['plaza_s', 'plaza_e', { era: 'modern' }],
  ['plaza_w', 'plaza_c'], ['plaza_e', 'plaza_c'],
  ['plaza_e', 'e_ginkgo_gate', { era: 'modern' }],
  ['plaza_c', 'br_s'], ['br_s', 'br_mid'], ['br_mid', 'br_n'],
  ['plaza_w', 'pond_ws'], ['pond_ws', 'pond_wn'], ['pond_wn', 'cy_sw'],
  ['plaza_e', 'pond_es'], ['pond_es', 'pond_en'], ['pond_en', 'cy_se'],

  ['br_n', 'dgate_c'], ['dgate_c', 'cy_s'],
  ['pond_wn', 'dgate_c', { era: 'modern' }], ['pond_en', 'dgate_c', { era: 'modern' }],
  ['cy_s', 'cy_sw'], ['cy_s', 'cy_se'],

  ['cy_s', 'yt_foot'], ['yt_foot', 'yt_top'],
  ['yt_top', 'yt_c', { era: 'modern' }],
  ['yt_top', 'yt_w'], ['yt_top', 'yt_e'], ['yt_c', 'yt_w'], ['yt_c', 'yt_e'],
  ['yt_w', 'yt_w_out'], ['yt_e', 'yt_e_out'],
  ['yt_c', 'dc_door'], ['dc_door', 'dc_in_c'],
  ['dc_in_c', 'dc_in_mid', { era: 'ancient' }],
  ['dc_in_mid', 'dc_in_mw', { era: 'ancient' }], ['dc_in_mid', 'dc_in_me', { era: 'ancient' }],
  ['dc_in_mw', 'dc_anc_w', { era: 'ancient' }], ['dc_in_me', 'dc_anc_e', { era: 'ancient' }],
  ['dc_in_c', 'dc_in_w', { era: 'modern' }], ['dc_in_c', 'dc_in_e', { era: 'modern' }],
  ['dc_in_e', 'dc_mod_e', { era: 'modern' }], ['dc_mod_e', 'dc_mod_ne', { era: 'modern' }],
  ['dc_in_w', 'dc_mod_w', { era: 'modern' }], ['dc_mod_w', 'dc_mod_nw', { era: 'modern' }],

  // SW Corner Changyuan Xuezhai (North Door -> East Exhibition Foyer -> Right Turn #1 South Gallery -> Right Turn #2 West Upper -> Descend to Stage!)
  ['plaza_w', 'cy_w_mid', { era: 'modern' }],
  ['cy_w_mid', 'cy_w_corr', { era: 'modern' }],
  ['cy_w_corr', 'cy_w_door', { era: 'modern' }],
  ['cy_w_door', 'cy_w_in_c', { era: 'modern' }],
  ['cy_w_in_c', 'cy_gal_se', { era: 'modern' }],
  ['cy_gal_se', 'cy_gal_s', { era: 'modern' }],
  ['cy_gal_s', 'cy_gal_sw', { era: 'modern' }],
  ['cy_gal_sw', 'cy_gal_w', { era: 'modern' }],
  ['cy_gal_w', 'cy_w_in_w', { era: 'modern' }],
  ['cy_w_in_w', 'cy_w_in_n', { era: 'modern' }],
  ['cy_w_in_n', 'cy_w_in_s', { era: 'modern' }],
  ['cy_w_corr', 'cy_west_gate', { era: 'modern' }],
  ['cy_west_gate', 'cy_west_in_e', { era: 'modern' }],
  ['cy_west_in_e', 'cy_west_se', { era: 'modern' }],
  ['cy_west_se', 'cy_west_in_s', { era: 'modern' }],
  ['cy_west_in_s', 'cy_west_sw', { era: 'modern' }],
  ['cy_west_sw', 'cy_west_in_w', { era: 'modern' }],
  ['plaza_s', 'plaza_sw', { era: 'modern' }],
  ['plaza_sw', 'guard_door', { era: 'modern' }],
  ['guard_door', 'guard_in', { era: 'modern' }],
  ['cy_w_corr', 'cyn_door', { era: 'modern' }],
  ['cy_w_door', 'cyn_door', { era: 'modern' }],
  ['cyn_door', 'cyn_in_c', { era: 'modern' }],
  ['cyn_in_c', 'cyn_mus', { era: 'modern' }],
  ['cyn_in_c', 'cyn_off', { era: 'modern' }],
  ['sp_w_n', 'pe_door', { era: 'modern' }],
  ['sp_w_nb', 'pe_door', { era: 'modern' }],
  ['pe_door', 'pe_in_c', { era: 'modern' }],
  ['pe_in_c', 'pe_in_s', { era: 'modern' }],
  ['nth_hall', 'adm_door', { era: 'modern' }],
  ['adm_door', 'adm_in_c', { era: 'modern' }],
  ['adm_in_c', 'adm_prin', { era: 'modern' }],
  ['adm_in_c', 'adm_conf', { era: 'modern' }],
  ['yt_w_out', 'cl_w_in', { era: 'ancient' }],

  // East Wing 银杏大道, 东南铁门, 图书馆, 西沿雨棚, 润德楼2F, 11号楼 & 嘉树双小园 (Modern) / East Cloister (Ancient)
  ['e_yard_s', 'e_ginkgo_gate', { era: 'modern' }],
  ['e_ginkgo_gate', 'e_ginkgo_s', { era: 'modern' }],
  ['pond_es', 'e_ginkgo_s', { era: 'modern' }],
  ['e_ginkgo_s', 'e_corr', { era: 'modern' }],
  ['e_corr', 'e_door', { era: 'modern' }],
  ['e_door', 'e_in_c', { era: 'modern' }],
  ['e_in_c', 'e_st_mid', { era: 'modern' }],
  ['e_st_mid', 'e_2f_land', { era: 'modern' }],
  ['e_2f_land', 'e_cls_c', { era: 'modern' }],
  ['e_cls_c', 'e_cls_n', { era: 'modern' }],
  ['e_cls_n', 'e_lib_aisle', { era: 'modern' }],
  ['e_lib_aisle', 'e_lib_s', { era: 'modern' }],
  ['e_lib_s', 'e_lib_s2', { era: 'modern' }],
  ['e_corr', 'e_ginkgo_m', { era: 'modern' }],
  ['e_ginkgo_m', 'e_yard_m', { era: 'modern' }],
  ['e_ginkgo_m', 'e_ginkgo_n', { era: 'modern' }],
  ['e_yard_m', 'rd_porch', { era: 'modern' }],
  ['rd_porch', 'rd_lob', { era: 'modern' }],
  ['rd_lob', 'rd_st_mid', { era: 'modern' }],
  ['rd_st_mid', 'rd_2f_land', { era: 'modern' }],
  ['rd_2f_land', 'rd_2f_corr', { era: 'modern' }],
  ['rd_2f_corr', 'rd_2f_door', { era: 'modern' }],
  ['rd_2f_door', 'rd_2f_in_e', { era: 'modern' }],
  ['rd_2f_door', 'rd_2f_in_nw', { era: 'modern' }],
  ['rd_2f_in_nw', 'rd_2f_in_w', { era: 'modern' }],
  ['rd_2f_land', 'rd_2f_corr_e', { era: 'modern' }],
  ['rd_2f_corr_e', 'rd_2f_off_door', { era: 'modern' }],
  ['rd_2f_off_door', 'rd_2f_off_c', { era: 'modern' }],
  ['e_yard_m', 'e_yard_n', { era: 'modern' }],
  ['e_yard_n', 'e_yard_nw', { era: 'modern' }],
  ['e_yard_nw', 'e_yard_ne_s', { era: 'modern' }],
  ['e_yard_ne_s', 'e_yard_ne', { era: 'modern' }],
  ['e_yard_ne', 'e_yard_n_top', { era: 'modern' }],
  ['e_ginkgo_n', 'nth_e', { era: 'modern' }],
  ['e_ginkgo_n', 'e_yard_n', { era: 'modern' }],
  ['yt_e_out', 'cl_e_in', { era: 'ancient' }],

  // West Bypass Road (道路), North Courtyard, L-Wall Archway & West Sports Field / Shepu
  ['pond_wn', 'west_lane_s', { era: 'modern' }],
  ['cy_sw', 'west_lane_s', { era: 'modern' }],
  ['west_lane_s', 'yt_w_out'],
  ['yt_w_out', 'west_lane_m'],
  ['west_lane_m', 'west_lane_n'],
  ['west_lane_n', 'cy_nw'],
  ['west_lane_s', 'sp_e_sb', { era: 'modern' }],
  ['west_lane_s', 'sp_e_s', { era: 'modern' }],
  ['west_lane_m', 'sp_e_m', { era: 'modern' }],
  ['west_lane_n', 'sp_e_n', { era: 'modern' }],
  ['west_lane_n', 'nth_w', { era: 'modern' }],
  ['sp_e_sb', 'sp_e_s'], ['sp_e_s', 'sp_e_m'], ['sp_e_m', 'sp_e_n'], ['sp_e_n', 'sp_e_nb'],
  ['sp_e_sb', 'sp_bb'], ['sp_e_nb', 'sp_flag'], ['sp_e_nb', 'sp_n'],
  ['sp_e_s', 'sp_se_c'], ['sp_e_n', 'sp_ne_c'],
  ['sp_bb', 'sp_s'], ['sp_s', 'sp_c'], ['sp_c', 'sp_nc'], ['sp_nc', 'sp_flag'],
  ['sp_n', 'nth_w', { era: 'modern' }],
  ['sp_s', 'sp_sw_c'], ['sp_s', 'sp_se_c'], ['sp_nc', 'sp_nw_c'], ['sp_nc', 'sp_ne_c'],
  ['sp_sw_c', 'sp_w_s'], ['sp_nw_c', 'sp_w_n'],
  ['sp_w_sb', 'sp_w_s'], ['sp_w_s', 'sp_w_m'], ['sp_w_m', 'sp_w_n'], ['sp_w_n', 'sp_w_nb'],
  ['sp_w_sb', 'sp_bb'], ['sp_w_nb', 'sp_flag'], ['sp_w_nb', 'sp_n'],

  // Modern North Plaza -> L-Wall Archway -> 4F Admin Hall + West Bypass -> North-Center Hall
  ['west_lane_n', 'north_c', { era: 'modern' }],
  ['north_c', 'nth_c', { era: 'modern' }],
  ['nth_w', 'nth_c', { era: 'modern' }],
  ['nth_c', 'nth_e', { era: 'modern' }],
  ['nth_e', 'nth_arch', { era: 'modern' }],
  ['nth_arch', 'nth_hall', { era: 'modern' }],
  ['nth_w', 'nth_nw', { era: 'modern' }],

  // Ancient Mingluntang & Zunjingge (100% obstacle-free exterior bypasses around Mingluntang!)
  ['west_lane_n', 'zj_w', { era: 'ancient' }],
  ['west_lane_n', 'ml_nw', { era: 'ancient' }],
  ['zj_w', 'zj_foot', { era: 'ancient' }],
  ['ml_ne', 'zj_e', { era: 'ancient' }],
  ['zj_e', 'zj_foot', { era: 'ancient' }],
  ['ml_nw', 'ml_foot', { era: 'ancient' }],
  ['ml_ne', 'ml_foot', { era: 'ancient' }],
  ['ml_foot', 'ml_door', { era: 'ancient' }],
  ['ml_door', 'ml_in_c', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_w', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_e', { era: 'ancient' }],
];

const GRAPH_ADJ = {};
for (const id of Object.keys(WAYPOINT_NODES)) GRAPH_ADJ[id] = [];
for (const [a, b, opts = {}] of WAYPOINT_EDGES) {
  const na = WAYPOINT_NODES[a];
  const nb = WAYPOINT_NODES[b];
  if (!na || !nb) continue;
  const dist = Math.hypot(nb.x - na.x, nb.z - na.z);
  GRAPH_ADJ[a].push({ to: b, dist, era: opts.era || null, gate: !!opts.gate });
  GRAPH_ADJ[b].push({ to: a, dist, era: opts.era || null, gate: !!opts.gate });
}

function clampWallSegment(x, z, xMin, xMax, zMin, zMax) {
  if (x > xMin && x < xMax && z > zMin && z < zMax) {
    const dLeft = x - xMin;
    const dRight = xMax - x;
    const dTop = z - zMin;
    const dBot = zMax - z;
    const m = Math.min(dLeft, dRight, dTop, dBot);
    if (m === dLeft) x = xMin;
    else if (m === dRight) x = xMax;
    else if (m === dTop) z = zMin;
    else z = zMax;
  }
  return { x, z };
}

const GRID_CELL = 4.0;

function createSpatialObstacles(list) {
  const cells = new Map();
  for (let i = 0; i < list.length; i++) {
    const ob = list[i];
    const minX = ob.type === 'circle' ? ob.x - ob.r : ob.xMin;
    const maxX = ob.type === 'circle' ? ob.x + ob.r : ob.xMax;
    const minZ = ob.type === 'circle' ? ob.z - ob.r : ob.zMin;
    const maxZ = ob.type === 'circle' ? ob.z + ob.r : ob.zMax;
    const cx0 = Math.floor(minX / GRID_CELL);
    const cx1 = Math.floor(maxX / GRID_CELL);
    const cz0 = Math.floor(minZ / GRID_CELL);
    const cz1 = Math.floor(maxZ / GRID_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = `${cx},${cz}`;
        let arr = cells.get(key);
        if (!arr) {
          arr = [];
          cells.set(key, arr);
        }
        arr.push(ob);
      }
    }
  }
  return cells;
}

const SHARED_OBSTACLES = [
  // Shared Ancient Ginkgo Tree Rings (strictly clear of Ancient Mingluntang, West Road & Modern L-Wall!)
  ...([
    [20.4, -7.5], [20.6, -15.5], [20.4, -24.5],
    [23.5, 4.0], [22.0, 13.0], [24.5, 22.0], [19.5, 30.0],
    [25.5, -31.5], [27.0, -40.5], [27.5, -50.5], [27.5, -60.5], [27.5, -66.2],
    [-14.5, -37.2], [14.5, -37.2], [-16.8, -46.2], [16.8, -46.2],
    [-18.2, -3.5], [-18.2, -33.5],
    [-16.5, 6.5], [-16.5, 16.5], [-16.5, 27.5], [-14.2, 39.2], [15.5, 41.0],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 1.25 }))),

  // Dacheng Hall Exterior & Interior Pillars
  ...([-15.0, -11.0, -6.8, -2.6, 2.6, 6.8, 11.0, 15.0].map((x) => ({ type: 'circle', x, z: -15.8, r: 0.42 }))),
  ...([-19.5, -23.25, -27.0].flatMap((z) => [
    { type: 'circle', x: -15.0, z, r: 0.40 },
    { type: 'circle', x: 15.0, z, r: 0.40 },
  ])),
  ...([-11.0, -6.8, 6.8, 11.0].flatMap((x) => [
    { type: 'circle', x, z: -20.2, r: 0.40 },
    { type: 'circle', x, z: -26.2, r: 0.40 },
  ])),

  // Shared Taihu Rocks & Bamboo Planter Clumps (strictly clear of Ancient Mingluntang & West Road!)
  ...([[-19.2, -6.5], [19.2, -6.5], [-14.0, 27.0], [14.0, 27.0]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.88 }))),
  ...([[-18.5, -5.0], [22.0, -5.0], [-18.5, -31.5], [22.0, -29.0], [-18.5, 22.0], [18.5, 22.0]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.72 }))),
];

const MODERN_OBSTACLES = [
  ...SHARED_OBSTACLES,
  // Modern-Only Garden Ginkgos, Taihu Rocks & Bamboo (Dacheng North 小花园 & East/North 小园 — 0 conflict with Ancient Mingluntang!)
  ...([[-9.5, -47.5], [9.5, -47.5], [76.0, -78.0], [56.0, -94.5], [79.0, -94.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 1.25 }))),
  ...([[-8.5, -43.0], [8.5, -52.0], [53.0, -29.2], [67.0, -51.5], [82.0, -77.5], [62.0, -94.5], [82.0, -94.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.88 }))),
  ...([[-12.5, -52.5], [12.5, -42.5], [84.5, -82.0], [50.0, -96.5], [85.0, -96.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.72 }))),
  // East Gate Security Guardhouse (东门门卫室 at x in [28.6..32.8], z in [44.4..47.6])
  { type: 'aabb', xMin: 28.5, xMax: 32.9, zMin: 44.3, zMax: 47.7 },
  // Guardhouse interior console desk (-13.3, 46.55)
  { type: 'aabb', xMin: -14.45, xMax: -12.15, zMin: 46.15, zMax: 46.95 },
  { type: 'circle', x: 7.2, z: 50.2, r: 0.25 },
  ...([-5.2, -3.8, 3.8, 5.2].map((x) => ({ type: 'circle', x, z: 50.4, r: 0.20 }))),
  ...([
    [-6.2, 29.0], [6.2, 29.0], [-6.2, 41.0], [6.2, 41.0],
    [-19.5, -2.0], [22.5, -2.0], [-19.5, -24.0], [22.5, -24.0],
    [-18.0, -48.0], [18.0, -48.0], [-18.0, -76.0], [18.0, -76.0],
    [-26.0, 58.2], [-10.0, 58.2], [10.0, 58.2], [26.0, 58.2],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 0.26 }))),
  { type: 'aabb', xMin: -13.5, xMax: -10.5, zMin: 41.6, zMax: 42.4 },
  { type: 'aabb', xMin: 10.5, xMax: 13.5, zMin: 41.6, zMax: 42.4 },
  { type: 'aabb', xMin: -12.4, xMax: -10.6, zMin: -2.3, zMax: -1.3 },
  { type: 'aabb', xMin: -15.35, xMax: -13.65, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_w' },
  { type: 'aabb', xMin: 13.65, xMax: 15.35, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_e' },
  { type: 'aabb', xMin: -18.15, xMax: -17.45, zMin: 13.6, zMax: 15.4 },
  { type: 'aabb', xMin: 21.15, xMax: 21.85, zMin: 13.6, zMax: 15.4 },
  { type: 'aabb', xMin: -18.55, xMax: -17.85, zMin: -22.9, zMax: -21.1 },
  { type: 'aabb', xMin: 21.15, xMax: 21.85, zMin: -21.9, zMax: -20.1 },

  // North-End Flagpole (-46.5, -67.2), SW 向下楼梯 (-17.8, 37.2), Library 楼梯(上) (52.6, +0.5) & North Basement Entry (-23.5, -88.0)
  { type: 'aabb', xMin: -49.2, xMax: -43.8, zMin: -69.2, zMax: -65.2 },
  { type: 'aabb', xMin: -19.2, xMax: -16.4, zMin: 34.3, zMax: 40.1 },
  { type: 'aabb', xMin: 50.9, xMax: 54.3, zMin: -5.8, zMax: 6.8 },
  { type: 'aabb', xMin: -25.2, xMax: -21.8, zMin: -91.4, zMax: -84.6 },
  // PE Room Interior Obstacles (Table-tennis, ball racks, gym mats, vaulting box, PE desk, trophy cabinet)
  { type: 'aabb', xMin: -72.8, xMax: -71.3, zMin: -60.6, zMax: -57.8 },
  { type: 'aabb', xMin: -75.3, xMax: -74.5, zMin: -62.2, zMax: -57.6 },
  { type: 'aabb', xMin: -75.2, xMax: -73.9, zMin: -63.4, zMax: -61.3 },
  { type: 'aabb', xMin: -71.7, xMax: -70.7, zMin: -63.1, zMax: -61.7 },
  { type: 'aabb', xMin: -74.6, xMax: -73.2, zMin: -51.9, zMax: -50.9 },
  { type: 'aabb', xMin: -73.4, xMax: -71.1, zMin: -49.3, zMax: -48.5 },
  ...([
    [-52.6, -59.2], [-40.4, -59.2],
    [-52.6, -36.2], [-40.4, -36.2],
    [-52.6, -31.8], [-40.4, -31.8],
    [-52.6,  -8.8], [-40.4,  -8.8],
  ].map(([hx, hz]) => ({ type: 'aabb', xMin: hx - 0.85, xMax: hx + 0.85, zMin: hz - 0.85, zMax: hz + 0.85 }))),

  // East Wing Solid Buildings: Row 4 11号楼 (4-bay) + Row 5 嘉树楼 (3-bay, West-aligned!) — NO duplicate building behind Library!
  { type: 'aabb', xMin: 45.8, xMax: 72.2, zMin: -67.3, zMax: -55.7 },
  { type: 'aabb', xMin: 45.7, xMax: 67.9, zMin: -85.3, zMax: -73.7 },

  // Pingjiang Academy White-Wall Archway & Cultural Wall along x=43.6 (leaving ALL 3 archways 100% open: [-20.2..-17.2], [-11.4..-5.8], [+7.5..+11.5]!)
  { type: 'aabb', xMin: 43.30, xMax: 43.90, zMin: -21.55, zMax: -20.20 },
  { type: 'aabb', xMin: 43.15, xMax: 44.05, zMin: -17.20, zMax: -11.40 },
  { type: 'aabb', xMin: 43.20, xMax: 44.00, zMin: -5.80,  zMax:  7.50 },
  { type: 'aabb', xMin: 43.25, xMax: 43.95, zMin: 11.50,  zMax: 14.35 },
  { type: 'aabb', xMin: 43.25, xMax: 47.00, zMin: 13.70,  zMax: 14.35 },

  // Runde Hall (Row 3 at 60.6, -41.5, scaleX=0.82) 2F Right-Hand Grade 6 Teacher Office Furniture
  { type: 'aabb', xMin: 66.8, xMax: 68.2, zMin: -41.35, zMax: -40.45, seatId: 'seat_g6_wang' },
  { type: 'aabb', xMin: 69.1, xMax: 70.5, zMin: -41.35, zMax: -40.45, seatId: 'seat_g6_li' },
  { type: 'aabb', xMin: 71.4, xMax: 72.8, zMin: -41.35, zMax: -40.45, seatId: 'seat_g6_zhu' },
  { type: 'aabb', xMin: 67.8, xMax: 70.8, zMin: -38.75, zMax: -37.45 },
  { type: 'aabb', xMin: 73.9, xMax: 74.7, zMin: -43.2, zMax: -37.8 },

  // Runde Hall 2F Left-Hand Class 6(5) Desks (16 desks) & Lectern
  ...([49.94, 51.74, 53.55, 55.35].flatMap((rx, r) =>
    [-38.1, -39.6, -41.1, -42.6].map((dz, c) => ({
      type: 'aabb',
      xMin: rx - 0.26,
      xMax: rx + 0.26,
      zMin: dz - 0.54,
      zMax: dz + 0.54,
      seatId: `seat_cls_${r}_${c}`,
    }))
  )),
  { type: 'aabb', xMin: 47.6, xMax: 48.4, zMin: -39.4, zMax: -38.0 },
  { type: 'aabb', xMin: 58.2, xMax: 58.8, zMin: -42.9, zMax: -37.1 },

  // North Side 「品」字形: NW 3F Parallel Hall (-46.5,-85.0) + North-Center 3F Hall w/ Basement (-14.0,-97.5)
  { type: 'aabb', xMin: -61.2, xMax: -31.8, zMin: -90.8, zMax: -79.2 },
  { type: 'aabb', xMin: -28.7, xMax: 0.7, zMin: -103.3, zMax: -91.7 },

  // Changyuan North Wing Interior Obstacles (-35.5, 21.0): Music Room (West) + Grade 1-6 Teacher Offices (East)
  { type: 'aabb', xMin: -47.0, xMax: -45.2, zMin: 17.5, zMax: 20.1 }, // Grand piano
  { type: 'aabb', xMin: -49.5, xMax: -47.9, zMin: 20.1, zMax: 24.7 }, // 3-tier choir risers
  { type: 'aabb', xMin: -41.7, xMax: -39.7, zMin: 16.4, zMax: 17.2 }, // Guzheng table
  { type: 'aabb', xMin: -31.8, xMax: -28.4, zMin: 22.6, zMax: 23.8 }, // Collective lesson-prep table
  ...([-33.1, -30.7, -26.5, -24.1].flatMap((tx) =>
    [19.4, 17.2].map((tz) => ({ type: 'aabb', xMin: tx - 0.78, xMax: tx + 0.78, zMin: tz - 0.42, zMax: tz + 0.42 }))
  )),
  { type: 'aabb', xMin: -22.4, xMax: -21.6, zMin: 16.5, zMax: 21.8 }, // Filing cabinets

  // NE 4-Story Admin Hall Interior Obstacles (16.5, -85.0): Principal's Office (West) + Admin/Conference Suite (East)
  { type: 'aabb', xMin: 5.5, xMax: 8.2, zMin: -87.7, zMax: -86.5, seatId: 'seat_principal' }, // Principal executive desk
  { type: 'aabb', xMin: 4.1, xMax: 9.7, zMin: -90.3, zMax: -89.6 },   // Principal bookcase
  { type: 'aabb', xMin: 11.9, xMax: 14.3, zMin: -87.9, zMax: -85.5, seatId: 'seat_prin_sofa' }, // Principal reception sofa & tea table
  { type: 'aabb', xMin: 18.6, xMax: 23.2, zMin: -87.4, zMax: -85.8 }, // Executive conference table
  ...([26.1, 28.5].flatMap((ax) =>
    [-87.8, -83.8].map((az) => ({ type: 'aabb', xMin: ax - 0.78, xMax: ax + 0.78, zMin: az - 0.42, zMax: az + 0.42 }))
  )),
  { type: 'aabb', xMin: 29.6, xMax: 30.4, zMin: -89.8, zMax: -84.0 }, // Admin copier & archival cabinets

  // Dedicated 2-Story Pingjiang Library (64.0, -8.0): 2F Circulation Desk, Kiosk, 4 Island Stacks, East Bookstacks & 5 Reading Tables
  { type: 'aabb', xMin: 63.95, xMax: 64.85, zMin: -14.85, zMax: -11.55 }, // 2F Circulation desk
  { type: 'aabb', xMin: 64.10, xMax: 64.75, zMin: -10.55, zMax: -9.85 },  // 2F Self-checkout kiosk
  ...([1.8, -3.4, -8.6, -17.6].map((iz) => ({ type: 'aabb', xMin: 66.7, xMax: 67.5, zMin: iz - 1.65, zMax: iz + 1.65 }))), // 4 Island bookstacks
  { type: 'aabb', xMin: 70.2, xMax: 71.0, zMin: -19.3, zMax: 4.3 },      // East wall tall walnut bookstacks
  // 3 South Reading Tables (Z = +2.6, -1.0, -4.6) + 2 North Study Tables (Z = -18.6) — core table legs box leaves benches cleanly sittable!
  ...([2.6, -1.0, -4.6].map((tz) => ({ type: 'aabb', xMin: 59.3, xMax: 62.3, zMin: tz - 0.44, zMax: tz + 0.44 }))),
  { type: 'aabb', xMin: 59.5, xMax: 62.5, zMin: -19.04, zMax: -18.16 },
  { type: 'aabb', xMin: 64.3, xMax: 67.3, zMin: -19.04, zMax: -18.16 },
  { type: 'aabb', xMin: 63.4, xMax: 65.6, zMin: 3.4, zMax: 5.3 },        // South lounge sofa & tea table

  // SW Corner Changyuan Exhibition Gallery Vitrines & Standard Stage Lectern / Backdrop
  { type: 'aabb', xMin: -23.75, xMax: -22.95, zMin: 35.5, zMax: 38.9 },  // East foyer exhibition vitrines
  { type: 'aabb', xMin: -33.9, xMax: -32.5, zMin: 44.0, zMax: 44.8 },    // South gallery mid vitrine
  { type: 'aabb', xMin: -27.15, xMax: -26.35, zMin: 36.0, zMax: 37.3 },  // Standard stage lectern
  { type: 'aabb', xMin: -24.6, xMax: -23.9, zMin: 35.0, zMax: 41.5 },    // Giant LED backdrop wall
  // Changyuan West Courtyard Mirror Pool & Planters (x_world = -70.0 + x_f, z_world = 31.5 - y_f)
  { type: 'aabb', xMin: -72.3, xMax: -66.7, zMin: 30.2, zMax: 32.8 },
  { type: 'aabb', xMin: -76.9, xMax: -74.3, zMin: 32.6, zMax: 33.8 },
  { type: 'aabb', xMin: -76.9, xMax: -74.3, zMin: 29.2, zMax: 30.4 },
  { type: 'aabb', xMin: -64.7, xMax: -62.1, zMin: 32.6, zMax: 33.8 },
  { type: 'aabb', xMin: -64.7, xMax: -62.1, zMin: 29.2, zMax: 30.4 },

  // Dacheng Hall Modern Exhibition (苏州历史文化名城保护展示馆): Foyer Pillar, Stele Lightbox, Benches, Mezzanine Stair, Giant Old City Sandtable, Triple Screen, Pingjiang Model, Gardens Map, East/West Counters & Kiosks
  { type: 'aabb', xMin: -2.4, xMax: 2.4, zMin: -22.2, zMax: -20.8 },     // Foyer 《平江图》 screen & coral wings
  { type: 'aabb', xMin: -5.3, xMax: -3.8, zMin: -20.8, zMax: -19.7 },    // Song 《平江图》 stele rubbing lightbox
  { type: 'aabb', xMin: -4.35, xMax: -2.35, zMin: -18.92, zMax: -18.38, seatId: 'seat_mus_0' }, // West gallery bench
  { type: 'aabb', xMin: 2.35, xMax: 4.35, zMin: -18.92, zMax: -18.38, seatId: 'seat_mus_2' },   // East gallery bench
  { type: 'aabb', xMin: -6.4, xMax: -4.9, zMin: -24.4, zMax: -21.0 },    // Curved mezzanine staircase base
  { type: 'aabb', xMin: -2.75, xMax: 2.75, zMin: -26.35, zMax: -23.25 }, // Giant Suzhou Old City sandtable
  { type: 'aabb', xMin: -4.6, xMax: 4.6, zMin: -28.2, zMax: -27.2 },     // 《又见姑苏繁华梦》 triple screen wall
  { type: 'aabb', xMin: -11.15, xMax: -7.55, zMin: -23.35, zMax: -20.85 }, // Pingjiang Historic District sandtable
  { type: 'aabb', xMin: -8.95, xMax: -6.25, zMin: -27.5, zMax: -26.0 },  // 《百园之城》 Classical Gardens tabletop map
  { type: 'aabb', xMin: -14.4, xMax: -12.3, zMin: -29.6, zMax: -18.7 },  // West wall counters & Shantang cabinet
  { type: 'aabb', xMin: 12.3, xMax: 14.4, zMin: -29.6, zMax: -18.7 },    // East wall counters, vitrines & skyline elevation
  { type: 'aabb', xMin: 8.9, xMax: 9.8, zMin: -22.3, zMax: -21.4 },      // East vertical touchscreen kiosk 1
  { type: 'aabb', xMin: 8.9, xMax: 9.8, zMin: -27.0, zMax: -26.1 },      // East vertical touchscreen kiosk 2
  { type: 'aabb', xMin: 2.5, xMax: 11.4, zMin: -30.2, zMax: -28.5 },     // North planning projection arch & curved historic districts table
];

const ANCIENT_OBSTACLES = [
  ...SHARED_OBSTACLES,
  ...([-6.2, -2.4, 2.4, 6.2].map((x) => ({ type: 'circle', x, z: 37.0, r: 0.56 }))),
  ...([-5.0, -1.8, 1.8, 5.0].flatMap((x) => [
    { type: 'circle', x, z: 8.7, r: 0.34 },
    { type: 'circle', x, z: 2.3, r: 0.34 },
  ])),
  { type: 'circle', x: 0.0, z: -10.2, r: 0.86 },
  ...([[-12.5, -1.2], [12.5, -1.2], [-9.2, 32.5], [9.2, 32.5]].map(([x, z]) => ({ type: 'aabb', xMin: x - 0.82, xMax: x + 0.82, zMin: z - 0.48, zMax: z + 0.48 }))),
  ...([
    [-15.0, -7.2], [15.0, -7.2], [-5.5, 11.2], [5.5, 11.2],
    [-5.5, 27.5], [5.5, 27.5], [-8.5, 39.5], [8.5, 39.5], [-8.5, -40.5], [8.5, -40.5],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 0.28 }))),
  ...([[-19.5, -16.0], [-19.5, -19.5], [19.5, -16.0], [19.5, -19.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.68 }))),
  // Zunjingge & Shepu Archery Pavilion
  { type: 'aabb', xMin: -10.5, xMax: 10.5, zMin: -82.5, zMax: -69.5 },
  ...([[-82, -32], [-82, -40], [-82, -48]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.65 }))),
  // Ancient Dacheng Hall: Main Dais, East/West Four Correlates, East/West Ten Savants, 16-Bell/16-Chime Racks, Drum, Zhu/Yu, Qin/Se
  { type: 'aabb', xMin: -3.85, xMax: 3.85, zMin: -30.1, zMax: -26.35 },
  { type: 'aabb', xMin: -2.95, xMax: -1.85, zMin: -25.7, zMax: -25.0 },
  { type: 'aabb', xMin: -5.75, xMax: -4.75, zMin: -29.7, zMax: -26.3 },
  { type: 'aabb', xMin: 4.75, xMax: 5.75, zMin: -29.7, zMax: -26.3 },
  { type: 'aabb', xMin: -13.95, xMax: -12.95, zMin: -27.7, zMax: -19.9 },
  { type: 'aabb', xMin: 12.95, xMax: 13.95, zMin: -27.7, zMax: -19.9 },
  { type: 'aabb', xMin: -6.55, xMax: -3.05, zMin: -23.5, zMax: -22.9 },
  { type: 'aabb', xMin: 3.05, xMax: 6.55, zMin: -23.5, zMax: -22.9 },
  { type: 'circle', x: -8.8, z: -23.2, r: 0.65 },
  { type: 'aabb', xMin: 8.35, xMax: 9.25, zMin: -22.4, zMax: -21.6 },
  { type: 'aabb', xMin: 8.3, xMax: 9.3, zMin: -24.7, zMax: -24.1 },
  { type: 'aabb', xMin: -3.9, xMax: -2.5, zMin: -21.3, zMax: -20.7 },
  { type: 'aabb', xMin: 2.5, xMax: 3.9, zMin: -21.3, zMax: -20.7 },
  { type: 'aabb', xMin: -3.1, xMax: 3.1, zMin: -52.35, zMax: -50.65 },
  { type: 'aabb', xMin: 3.65, xMax: 7.15, zMin: -52.45, zMax: -51.85 },
  ...([-49.1, -47.55, -46.0].flatMap((rz, r) =>
    [-6.0, -2.0, 2.0, 6.0].map((dx, c) => ({
      type: 'aabb',
      xMin: dx - 0.64,
      xMax: dx + 0.64,
      zMin: rz - 0.32,
      zMax: rz + 0.32,
      seatId: `seat_ml_${r}_${c}`,
    }))
  )),
  ...([-22.0, -15.0, -8.0].flatMap((cz) => [
    { type: 'aabb', xMin: 26.75, xMax: 27.6, zMin: cz - 1.05, zMax: cz + 1.05 },
    { type: 'aabb', xMin: -27.6, xMax: -26.75, zMin: cz - 1.05, zMax: cz + 1.05 },
  ])),
];

const OBSTACLE_GRIDS = {
  modern: createSpatialObstacles(MODERN_OBSTACLES),
  ancient: createSpatialObstacles(ANCIENT_OBSTACLES),
};

const EBIKE_OBSTACLES = EBIKE_PARKING_SLOTS.map(([ex, ez]) => ({
  type: 'aabb',
  xMin: ex - 0.42,
  xMax: ex + 0.42,
  zMin: ez - 0.85,
  zMax: ez + 0.85,
}));

function pushCircleOutOfAabb(x, z, r, xMin, xMax, zMin, zMax) {
  const cx = Math.max(xMin, Math.min(xMax, x));
  const cz = Math.max(zMin, Math.min(zMax, z));
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return { x, z };
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    return { x: cx + (dx / d) * r, z: cz + (dz / d) * r };
  }
  const dL = x - xMin;
  const dR = xMax - x;
  const dT = z - zMin;
  const dB = zMax - z;
  const m = Math.min(dL, dR, dT, dB);
  if (m === dL) return { x: xMin - r, z };
  if (m === dR) return { x: xMax + r, z };
  if (m === dT) return { x, z: zMin - r };
  return { x, z: zMax + r };
}

function pushCircleOutOfCircle(x, z, r, ox, oz, or) {
  const minD = r + or;
  const dx = x - ox;
  const dz = z - oz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minD * minD) return { x, z };
  if (d2 < 1e-6) return { x, z: oz + minD };
  const d = Math.sqrt(d2);
  return { x: ox + (dx / d) * minD, z: oz + (dz / d) * minD };
}

function resolveArchitectureWalls(x, z, era, ignoreGateLock) {
  x = Math.max(CAMPUS_BOUNDS.xMin + 1.5, Math.min(CAMPUS_BOUNDS.xMax - 1.5, x));
  z = Math.max(CAMPUS_BOUNDS.zMin + 1.5, Math.min(CAMPUS_BOUNDS.zMax, z));

  if (z > 14.1 && z < 25.2 && Math.abs(x) >= 1.48) {
    const dx = x;
    const dz = z - 14.5;
    const dist = Math.hypot(dx, dz);
    if (dist < 10.65 && dist > 0.01) {
      x = (dx / dist) * 10.65;
      z = 14.5 + (dz / dist) * 10.65;
    }
  }

  if (Math.abs(x) > 3.25) {
    ({ x, z } = clampWallSegment(x, z, -17.3, -3.25, -6.9, -6.0));
    ({ x, z } = clampWallSegment(x, z, 3.25, 17.3, -6.9, -6.0));
  }
  ({ x, z } = clampWallSegment(x, z, -17.5, -16.7, -32.6, -13.4));
  ({ x, z } = clampWallSegment(x, z, -17.5, -16.7, -10.2, -6.0));
  ({ x, z } = clampWallSegment(x, z, 16.7, 17.5, -32.6, -13.4));
  ({ x, z } = clampWallSegment(x, z, 16.7, 17.5, -10.2, -6.0));

  ({ x, z } = clampWallSegment(x, z, -15.1, -14.2, -31.0, -16.8));
  ({ x, z } = clampWallSegment(x, z, 14.2, 15.1, -31.0, -16.8));
  ({ x, z } = clampWallSegment(x, z, -15.1, 15.1, -31.0, -30.1));
  ({ x, z } = clampWallSegment(x, z, -15.0, -1.65, -17.6, -16.8));
  ({ x, z } = clampWallSegment(x, z, 1.65, 15.0, -17.6, -16.8));

  if (era === 'modern') {
    // Clamp outside Ganjiang canal (z > 64.5) and outer campus boundaries
    x = Math.max(-93.2, Math.min(91.2, x));
    z = Math.max(-103.2, Math.min(64.5, z));

    // Dedicated 2-Story Pingjiang Library (64.0, -8.0): outer perimeter walls + open West doorway [-9.8..-6.2] + stairwell side balustrades
    ({ x, z } = clampWallSegment(x, z, 70.9, 71.7, -22.5, 6.5));
    ({ x, z } = clampWallSegment(x, z, 56.5, 71.7, -22.5, -21.9));
    ({ x, z } = clampWallSegment(x, z, 56.5, 71.7, 5.9, 6.5));
    ({ x, z } = clampWallSegment(x, z, 56.5, 57.2, -22.4, -9.8));
    ({ x, z } = clampWallSegment(x, z, 56.5, 57.2, -6.2, 6.4));
    ({ x, z } = clampWallSegment(x, z, 58.3, 58.65, -15.5, -9.8)); // Stairwell West balustrade
    ({ x, z } = clampWallSegment(x, z, 62.15, 62.55, -15.5, -9.8)); // Stairwell East balustrade

    // Row 3 Runde Teaching Hall (60.6, -41.5, scaleX=0.82) — Walkable 1F Lobby + Staircase -> 2F Left Class 6(5) + 2F Right Office!
    ({ x, z } = clampWallSegment(x, z, 46.0, 46.7, -47.0, -36.0)); // West Class 6(5) blackboard wall
    ({ x, z } = clampWallSegment(x, z, 74.5, 75.2, -47.0, -36.0)); // East Grade 6 Office outer wall
    ({ x, z } = clampWallSegment(x, z, 46.0, 75.2, -47.0, -46.4)); // Full North corridor & stairwell wall
    ({ x, z } = clampWallSegment(x, z, 46.0, 59.9, -36.5, -35.9)); // South wall West of 1F lobby door
    ({ x, z } = clampWallSegment(x, z, 62.9, 75.2, -36.5, -35.9)); // South wall East of 1F lobby door
    ({ x, z } = clampWallSegment(x, z, 58.7, 59.1, -44.2, -36.2)); // Stairwell / Class 6(5) wall
    ({ x, z } = clampWallSegment(x, z, 63.8, 64.3, -44.2, -36.2)); // Stairwell / Grade 6 Office wall
    ({ x, z } = clampWallSegment(x, z, 46.6, 56.1, -44.4, -44.0)); // 2F Corridor West of Class 6(5) doorway
    ({ x, z } = clampWallSegment(x, z, 58.0, 59.1, -44.4, -44.0)); // 2F Corridor East of Class 6(5) doorway
    ({ x, z } = clampWallSegment(x, z, 63.9, 65.0, -44.4, -44.0)); // 2F Corridor West of Grade 6 Office doorway
    ({ x, z } = clampWallSegment(x, z, 66.7, 74.8, -44.4, -44.0)); // 2F Corridor East of Grade 6 Office doorway

    // SW Corner Changyuan Xuezhai Complex:
    //  a) Walkable Changyuan North Wing (-35.5, 21.0) -> Music Classroom (West) & Grade 1-6 Teacher Offices (East)
    //     Open 4.4m South entrance doorway at x in [-37.7, -33.3], z = 25.75
    ({ x, z } = clampWallSegment(x, z, -50.1, -20.9, 15.1, 15.9));
    ({ x, z } = clampWallSegment(x, z, -50.1, -49.3, 15.1, 26.1));
    ({ x, z } = clampWallSegment(x, z, -21.7, -20.9, 15.1, 26.1));
    ({ x, z } = clampWallSegment(x, z, -50.1, -37.7, 25.3, 26.1));
    ({ x, z } = clampWallSegment(x, z, -33.3, -20.9, 25.3, 26.1));
    ({ x, z } = clampWallSegment(x, z, -36.0, -35.4, 15.6, 20.6)); // Music / Teacher Office partition
    ({ x, z } = clampWallSegment(x, z, -28.7, -28.3, 15.8, 20.6)); // Low-grade / High-grade office divider

    //  a2) Walkable South Gate Security Guardhouse (-13.1, 45.7) with open East door at z in [45.0, 46.7]
    ({ x, z } = clampWallSegment(x, z, -15.4, -14.8, 44.1, 47.3));
    ({ x, z } = clampWallSegment(x, z, -15.4, -10.9, 44.1, 44.5));
    ({ x, z } = clampWallSegment(x, z, -15.4, -10.9, 46.9, 47.3));
    ({ x, z } = clampWallSegment(x, z, -11.3, -10.9, 44.1, 45.0));
    ({ x, z } = clampWallSegment(x, z, -11.3, -10.9, 46.7, 47.3));

    //  a3) Walkable West Track PE Room (-72.4, -56.0) with open East double entrance at z in [-57.6, -54.4]
    ({ x, z } = clampWallSegment(x, z, -75.9, -75.2, -64.0, -48.0));
    ({ x, z } = clampWallSegment(x, z, -75.9, -68.9, -64.0, -63.4));
    ({ x, z } = clampWallSegment(x, z, -75.9, -68.9, -48.6, -48.0));
    ({ x, z } = clampWallSegment(x, z, -69.5, -68.9, -64.0, -57.6));
    ({ x, z } = clampWallSegment(x, z, -69.5, -68.9, -54.4, -48.0));

    //  a4) Walkable NE 4-Story Admin Wing (16.5, -85.0) -> Principal's Office (West) & Admin/Meeting Suite (East)
    //      Open 4.4m South entrance doorway at x in [14.3, 18.7], z = -80.25
    ({ x, z } = clampWallSegment(x, z, 1.9, 31.1, -90.9, -90.1));
    ({ x, z } = clampWallSegment(x, z, 1.9, 2.7, -90.9, -79.9));
    ({ x, z } = clampWallSegment(x, z, 30.3, 31.1, -90.9, -79.9));
    ({ x, z } = clampWallSegment(x, z, 1.9, 14.3, -80.7, -79.9));
    ({ x, z } = clampWallSegment(x, z, 18.7, 31.1, -80.7, -79.9));
    ({ x, z } = clampWallSegment(x, z, 16.0, 16.6, -90.3, -85.0)); // Principal / Admin divider
    //  b) West Courtyard Complex (-70.0, 31.5) — OPEN Ground-Floor East Archway into Central Suzhou Garden!
    //     South Wing (z in [34.2, 44.8]), North Wing (z in [18.2, 28.8]), West Spine (x in [-89.4, -78.8])
    ({ x, z } = clampWallSegment(x, z, -89.4, -50.6, 34.2, 44.8));
    ({ x, z } = clampWallSegment(x, z, -89.4, -50.6, 18.2, 28.8));
    ({ x, z } = clampWallSegment(x, z, -89.4, -78.8, 28.6, 34.4));
    //  c) Walkable Changyuan Exhibition Gallery + Grand Auditorium (-33.0, 39.5)
    //     North-facing entrance at x in [-23.8, -21.0], z = 34.05 -> East Foyer -> Right Turn #1 South Gallery -> Right Turn #2 West Upper Doors -> Auditorium!
    ({ x, z } = clampWallSegment(x, z, -45.6, -20.4, 44.7, 45.4)); // South outer wall
    ({ x, z } = clampWallSegment(x, z, -45.6, -44.9, 33.8, 45.4)); // West outer wall
    ({ x, z } = clampWallSegment(x, z, -21.1, -20.4, 33.8, 45.4)); // East outer wall
    ({ x, z } = clampWallSegment(x, z, -45.6, -23.8, 33.8, 34.4)); // Solid North auditorium wall (door open [-23.8..-21.0]!)
    ({ x, z } = clampWallSegment(x, z, -24.05, -23.65, 34.1, 42.3)); // East partition behind stage (SE Turn #1 open [42.3..44.7]!)
    ({ x, z } = clampWallSegment(x, z, -42.7, -23.8, 42.2, 42.55));  // South partition along gallery (SW Turn #2 open [-44.9..-42.7]!)
    ({ x, z } = clampWallSegment(x, z, -42.85, -42.45, 34.1, 37.15)); // West rear auditorium wall North of double doors
    ({ x, z } = clampWallSegment(x, z, -42.85, -42.45, 39.35, 42.45)); // West rear auditorium wall South of double doors

    // Authentic Stepped Polygon Exterior Notches (West-Mid Pingjiang Rd, NW step & SE leased-out street-front block x>47, z>14!)
    ({ x, z } = clampWallSegment(x, z, -98.0, -75.4, -78.0, 16.4));
    ({ x, z } = clampWallSegment(x, z, -98.0, -83.5, -106.0, -77.6));
    ({ x, z } = clampWallSegment(x, z, 46.6, 94.0, 13.5, 48.8));

    // Modern South Solid Suzhou Perimeter Wall & Gateways along z = 48.0:
    // Solid walls [-94..-10.2], Stele [-4.8..4.8], [10.2..33.6], Middle Pier [42.6..43.5]
    // Grand Double-Leaf Iron Gate [33.6..42.6] + Wide E-Bike/Pedestrian Wicket Gate 便门 [43.5..46.6] (open daytime!)
    ({ x, z } = clampWallSegment(x, z, -94.0, -10.2, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, -4.8, 4.8, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, 10.2, 33.6, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, 42.6, 43.5, 47.2, 48.8));

    if (!southGateOpen && !ignoreGateLock) {
      ({ x, z } = clampWallSegment(x, z, -10.2, -4.8, 47.3, 48.7));
      ({ x, z } = clampWallSegment(x, z, 4.8, 10.2, 47.3, 48.7));
      ({ x, z } = clampWallSegment(x, z, 33.6, 42.6, 47.3, 48.7));
    }
  } else {
    // Ancient Era outer campus bounds & Ming Gongqiang enclosure at z = 51.5 (open 「义路」[-13.6..-9.2] & 「礼门」[+9.2..+13.6])
    x = Math.max(-97.2, Math.min(93.2, x));
    z = Math.max(-103.2, Math.min(64.5, z));
    ({ x, z } = clampWallSegment(x, z, -98.0, -13.6, 50.8, 52.2));
    ({ x, z } = clampWallSegment(x, z, 13.6, 94.0, 50.8, 52.2));

    ({ x, z } = clampWallSegment(x, z, -8.8, -1.65, 4.9, 6.1));
    ({ x, z } = clampWallSegment(x, z, 1.65, 8.8, 4.9, 6.1));
    ({ x, z } = clampWallSegment(x, z, -9.2, 9.2, 50.8, 52.2));

    ({ x, z } = clampWallSegment(x, z, 27.3, 28.4, -27.4, -2.6));
    ({ x, z } = clampWallSegment(x, z, 23.0, 28.4, -27.4, -26.5));
    ({ x, z } = clampWallSegment(x, z, 23.0, 28.4, -3.5, -2.6));
    ({ x, z } = clampWallSegment(x, z, -28.4, -27.3, -27.4, -2.6));
    ({ x, z } = clampWallSegment(x, z, -28.4, -23.0, -27.4, -26.5));
    ({ x, z } = clampWallSegment(x, z, -28.4, -23.0, -3.5, -2.6));

    ({ x, z } = clampWallSegment(x, z, -10.8, -9.9, -53.4, -44.6));
    ({ x, z } = clampWallSegment(x, z, 9.9, 10.8, -53.4, -44.6));
    ({ x, z } = clampWallSegment(x, z, -10.8, 10.8, -53.4, -52.5));
    ({ x, z } = clampWallSegment(x, z, -10.6, -1.65, -45.4, -44.5));
    ({ x, z } = clampWallSegment(x, z, 1.65, 10.6, -45.4, -44.5));
  }

  return { x, z };
}

export function resolveWalkCollision(nextX, nextZ, era = 'modern', ignoreGateLock = false, opts = {}) {
  const radius = opts.radius ?? 0.34;
  const exemptSeatId = opts.exemptSeatId || null;
  const skipFurniture = !!opts.skipFurniture;
  const grid = OBSTACLE_GRIDS[era] || OBSTACLE_GRIDS.modern;

  let x = nextX;
  let z = nextZ;

  const passes = skipFurniture ? 1 : 3;
  for (let pass = 0; pass < passes; pass++) {
    ({ x, z } = resolveArchitectureWalls(x, z, era, ignoreGateLock));
    if (skipFurniture) break;

    const cx = Math.floor(x / GRID_CELL);
    const cz = Math.floor(z / GRID_CELL);
    const seen = new Set();
    for (let ox = cx - 1; ox <= cx + 1; ox++) {
      for (let oz = cz - 1; oz <= cz + 1; oz++) {
        const arr = grid.get(`${ox},${oz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const ob = arr[i];
          if (seen.has(ob)) continue;
          seen.add(ob);
          if (exemptSeatId && ob.seatId === exemptSeatId) continue;
          if (ob.type === 'circle') {
            ({ x, z } = pushCircleOutOfCircle(x, z, radius, ob.x, ob.z, ob.r));
          } else {
            ({ x, z } = pushCircleOutOfAabb(x, z, radius, ob.xMin, ob.xMax, ob.zMin, ob.zMax));
          }
        }
      }
    }

    if (era === 'modern' && z > 49.5 && activeEbikeCollisionCount > 0) {
      for (let i = 0; i < activeEbikeCollisionCount; i++) {
        const eb = EBIKE_OBSTACLES[i];
        ({ x, z } = pushCircleOutOfAabb(x, z, radius, eb.xMin, eb.xMax, eb.zMin, eb.zMax));
      }
    }
  }

  return { x, z };
}

export function isSegmentClear(ax, az, bx, bz, era = 'modern', ignoreGateLock = true) {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 0.35) return true;
  const steps = Math.max(2, Math.ceil(dist / 0.72));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    const res = resolveWalkCollision(px, pz, era, ignoreGateLock, { radius: 0.36 });
    if (Math.hypot(res.x - px, res.z - pz) > 0.14) return false;
  }
  return true;
}

export function resolveActorAvoidance(selfX, selfZ, desiredVx, desiredVz, selfId, allActors, opts = {}) {
  const minCenterDist = opts.minDist ?? 0.74;
  const lookAhead = opts.lookAhead ?? 3.4;
  const timeHorizon = opts.timeHorizon ?? 2.6;
  const goalX = opts.goalX;
  const goalZ = opts.goalZ;
  const hasGoal = Number.isFinite(goalX) && Number.isFinite(goalZ);
  const goalDist = hasGoal ? Math.hypot(goalX - selfX, goalZ - selfZ) : Infinity;
  // Smoothly reduce tangential steering near destination to prevent infinite goal-orbiting!
  const goalDamp = goalDist < 1.15 ? Math.max(0.28, goalDist / 1.15) : 1.0;
  const steerWeight = (opts.steerWeight ?? 1.0) * goalDamp;
  const isMoving = Math.hypot(desiredVx, desiredVz) > 0.05;
  const selfSpeed = opts.selfSpeed ?? (isMoving ? 1.25 : 0);

  // Unit forward & character-right vectors in Three.js XZ (+Y up):
  // If forward = (0, 1) (+Z), right = (-1, 0) (-X)
  const fwdX = isMoving ? desiredVx : 0;
  const fwdZ = isMoving ? desiredVz : 1;
  const rightX = -fwdZ;
  const rightZ = fwdX;
  const prefVx = fwdX * selfSpeed;
  const prefVz = fwdZ * selfSpeed;

  let steerX = isMoving ? fwdX : 0;
  let steerZ = isMoving ? fwdZ : 0;
  let pushX = 0;
  let pushZ = 0;
  let speedScale = 1.0;
  let goalBlocked = false;

  for (let i = 0; i < allActors.length; i++) {
    const other = allActors[i];
    if (!other || other.id === selfId) continue;
    if (other.rig?.root && !other.rig.root.visible) continue;

    const opos = other.rig ? other.rig.root.position : other.position;
    if (!opos) continue;

    if (hasGoal && goalDist < 1.35 && Math.hypot(other.velX || 0, other.velZ || 0) < 0.25) {
      if (Math.hypot(opos.x - goalX, opos.z - goalZ) < 0.82) {
        goalBlocked = true;
      }
    }

    // dp = vector from self -> other
    const dpX = opos.x - selfX;
    const dpZ = opos.z - selfZ;
    const d2 = dpX * dpX + dpZ * dpZ;
    if (d2 > lookAhead * lookAhead) continue;

    const otherSit = other.state === 'sit' || !!other.activeSeat;
    const effMin = otherSit ? 0.52 : minCenterDist;
    const d = Math.sqrt(d2);

    // 1. Soft physical personal-space separation (anti-overlap, damped to prevent jitter)
    if (d < effMin) {
      if (d > 0.01) {
        const pen = effMin - d;
        const gain = otherSit ? 0.82 : 0.56;
        pushX -= (dpX / d) * pen * gain;
        pushZ -= (dpZ / d) * pen * gain;
      } else {
        const tie = String(selfId) < String(other.id) ? -1 : 1;
        pushX += tie * 0.22;
      }
    }

    const oVx = other.velX || 0;
    const oVz = other.velZ || 0;
    const oSpd = Math.hypot(oVx, oVz);

    // 2. Stationary standing actor: politely step aside when a mover approaches our personal path
    if (!isMoving) {
      if (!otherSit && oSpd > 0.22 && d < 1.65 && d > 0.05) {
        // Vector from mover -> self is (-dpX, -dpZ)
        const relMoveDot = (-dpX * oVx - dpZ * oVz) / oSpd;
        if (relMoveDot > 0.05 && relMoveDot < 1.55) {
          const oDirX = oVx / oSpd;
          const oDirZ = oVz / oSpd;
          // Closest approach lateral offset of self relative to mover's line
          const crossM = (-dpX) * oDirZ - (-dpZ) * oDirX; // >0 means self is to mover's right
          const sideSign = crossM >= 0 ? -1 : 1; // step further away from mover's centerline
          const perpX = -oDirZ * sideSign;
          const perpZ = oDirX * sideSign;
          const distToLine = Math.abs(crossM);
          if (distToLine < 0.78) {
            const yieldAmt = (0.78 - distToLine) * 0.26 * Math.max(0.25, 1.0 - relMoveDot / 1.65);
            pushX += perpX * yieldAmt;
            pushZ += perpZ * yieldAmt;
          }
        }
      }
      continue;
    }

    // 3. Moving actor: Predictive Time-To-Collision (TTC / ORCA-inspired CPA steering)
    const rvX = prefVx - oVx;
    const rvZ = prefVz - oVz;
    const rv2 = rvX * rvX + rvZ * rvZ;
    const avoidR = otherSit ? 0.56 : (other.controlledByPlayer ? 1.02 : 0.88);

    if (rv2 > 0.008) {
      const tCpa = Math.max(0, Math.min(timeHorizon, (dpX * rvX + dpZ * rvZ) / rv2));
      const cpaX = dpX - rvX * tCpa;
      const cpaZ = dpZ - rvZ * tCpa;
      const cpaDist = Math.hypot(cpaX, cpaZ);

      if (cpaDist < avoidR) {
        const timeFactor = Math.pow(1.0 - tCpa / timeHorizon, 1.15);
        const spaceFactor = 1.0 - (cpaDist / avoidR) * 0.55;
        const playerBoost = other.controlledByPlayer ? 1.55 : 1.0;
        const urgency = timeFactor * spaceFactor * playerBoost * steerWeight;

        // Lateral projection of CPA onto our right axis:
        // latDot > 0 => other will be on our RIGHT, so steer LEFT (-right)
        // latDot < 0 => other will be on our LEFT, so steer RIGHT (+right)
        // |latDot| < 0.16 (dead head-on): apply keep-right social convention (+right) so both pass left-to-left!
        const latDot = cpaX * rightX + cpaZ * rightZ;
        let sideSign = 1; // +1 = step to our right
        if (Math.abs(latDot) >= 0.16) {
          sideSign = latDot > 0 ? -1 : 1;
        }

        // Smoothly steer laterally + slight away-push from predicted collision point
        const steerLat = (0.92 + (cpaDist < 0.25 ? 0.45 : 0.0)) * urgency;
        steerX += rightX * sideSign * steerLat;
        steerZ += rightZ * sideSign * steerLat;

        if (cpaDist > 0.04) {
          steerX -= (cpaX / cpaDist) * urgency * 0.28;
          steerZ -= (cpaZ / cpaDist) * urgency * 0.28;
        }

        // Natural human speed modulation when someone crosses tightly in front or blocks the corridor
        if (d > 0.01) {
          const dirDot = (dpX * fwdX + dpZ * fwdZ) / d;
          if (dirDot > 0.45 && tCpa < 1.35) {
            // Yield more when other is player, seated, stationary, or higher priority in head-on pinch
            const oncoming = (oVx * fwdX + oVz * fwdZ) < -0.25;
            const mustYield = other.controlledByPlayer || otherSit || !oncoming || (String(selfId) > String(other.id));
            const minSc = d < 0.92 ? (mustYield ? 0.22 : 0.55) : (mustYield ? 0.48 : 0.72);
            const targetSc = minSc + (1.0 - minSc) * Math.min(1.0, (tCpa / 1.35) * 0.65 + (cpaDist / avoidR) * 0.35);
            if (targetSc < speedScale) speedScale = targetSc;
          }
        }
      }
    }

    // Fallback immediate proximity repulsion if another actor is right in our forward cone
    if (d > 0.02 && d < 1.45) {
      const toOtherX = dpX / d;
      const toOtherZ = dpZ / d;
      const dotFwd = fwdX * toOtherX + fwdZ * toOtherZ;
      if (dotFwd > 0.30) {
        const lat = toOtherX * rightX + toOtherZ * rightZ;
        const sideSign = Math.abs(lat) >= 0.14 ? (lat > 0 ? -1 : 1) : 1;
        const proxU = Math.pow(1.0 - d / 1.45, 1.3) * (other.controlledByPlayer ? 1.45 : 0.95) * steerWeight;
        steerX += rightX * sideSign * proxU - toOtherX * proxU * 0.32;
        steerZ += rightZ * sideSign * proxU - toOtherZ * proxU * 0.32;
      }
    }
  }

  const pushLen = Math.hypot(pushX, pushZ);
  if (pushLen > 0.28) {
    pushX = (pushX / pushLen) * 0.28;
    pushZ = (pushZ / pushLen) * 0.28;
  }

  let vx = steerX;
  let vz = steerZ;
  const vLen = Math.hypot(vx, vz);
  if (vLen > 0.001 && isMoving) {
    vx /= vLen;
    vz /= vLen;
  } else {
    vx = desiredVx;
    vz = desiredVz;
  }
  _avoidOut.vx = vx;
  _avoidOut.vz = vz;
  _avoidOut.pushX = pushX;
  _avoidOut.pushZ = pushZ;
  _avoidOut.speedScale = speedScale;
  _avoidOut.goalBlocked = goalBlocked;
  return _avoidOut;
}

const _avoidOut = { vx: 0, vz: 0, pushX: 0, pushZ: 0, speedScale: 1, goalBlocked: false };

export function smoothWaypoints(points, era = 'modern', ignoreGateLock = true) {
  if (!points || points.length <= 2) return points || [];
  const out = [];
  for (let i = 0; i < points.length; i++) {
    if (i === 0 || i === points.length - 1) {
      out.push(points[i]);
      continue;
    }
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const d1 = Math.hypot(cur.x - prev.x, cur.z - prev.z);
    const d2 = Math.hypot(next.x - cur.x, next.z - cur.z);
    if (d1 > 3.2 && d2 > 3.2) {
      const pA = { x: cur.x + ((prev.x - cur.x) / d1) * 0.9, z: cur.z + ((prev.z - cur.z) / d1) * 0.9 };
      const pB = { x: cur.x + ((next.x - cur.x) / d2) * 0.9, z: cur.z + ((next.z - cur.z) / d2) * 0.9 };
      const mid = { x: (pA.x + pB.x) * 0.5, z: (pA.z + pB.z) * 0.5 };
      const test = resolveWalkCollision(mid.x, mid.z, era, ignoreGateLock, { radius: 0.38 });
      if (Math.hypot(test.x - mid.x, test.z - mid.z) < 0.15) {
        out.push(pA, mid, pB);
        continue;
      }
    }
    out.push(cur);
  }
  return out;
}

export function analyticalGroundHeight(x, z, era = 'modern') {
  if (Math.abs(x) <= 17.3 && z >= -32.6 && z <= -6.4) {
    return z <= -17.4 && Math.abs(x) <= 14.5 ? 1.28 : 1.25;
  }
  if (Math.abs(x) <= 3.5 && z > -6.4 && z <= -3.5) {
    const t = 1.0 - (z - (-6.4)) / 2.9;
    return Math.max(0.02, Math.min(1.25, t * 1.25));
  }
  if (Math.abs(x) > 17.3 && Math.abs(x) <= 20.1 && z >= -13.4 && z <= -10.2) {
    const t = 1.0 - (Math.abs(x) - 17.3) / 2.8;
    return Math.max(0.02, Math.min(1.25, t * 1.25));
  }
  if (Math.abs(x) <= 1.7 && z >= 12.6 && z <= 26.2) {
    const u = Math.max(0, Math.min(1, (z - 13.4) / 11.9));
    return 0.31 + 1.52 * Math.sin(Math.PI * u);
  }
  if (era === 'ancient') {
    if (Math.abs(x) <= 9.6 && z >= 1.3 && z <= 9.7) return 0.58;
    if (Math.abs(x) <= 2.8 && z > 9.7 && z <= 11.0) return Math.max(0.02, 0.58 * (1 - (z - 9.7) / 1.3));
    if (Math.abs(x) <= 2.8 && z >= 0.0 && z < 1.3) return Math.max(0.02, 0.58 * (z / 1.3));
    if (Math.abs(x) <= 11.8 && z >= -55.0 && z <= -41.9) return z <= -44.8 ? 0.705 : 0.68;
    if (Math.abs(x) <= 2.6 && z > -41.9 && z <= -40.0) return Math.max(0.02, 0.68 * (1 - (z - (-41.9)) / 1.9));
    if (z >= -26.8 && z <= -3.2) {
      const ax = Math.abs(x);
      if (ax >= 22.9 && ax <= 27.6) return 0.42;
      if (ax >= 21.8 && ax < 22.9) return 0.02 + ((ax - 21.8) / 1.1) * 0.40;
    }
  } else {
    // Row 3 Runde Teaching Hall (60.6, -41.5, scaleX=0.82): 1F Lobby (0.50) -> Staircase (0.50..3.95) -> Full 2F (3.95)!
    if (z >= -46.8 && z <= -35.8) {
      if (x >= 58.9 && x <= 64.0) {
        if (z >= -39.3) return 0.50;
        if (z <= -44.7) return 3.95;
        const t = (-39.3 - z) / 5.4;
        return 0.50 + Math.max(0, Math.min(1, t)) * 3.45;
      }
      if (x >= 46.2 && x < 58.9) {
        if (x >= 46.9 && x <= 48.4 && z >= -43.0 && z <= -37.6) return 4.15;
        return 3.95;
      }
      if (x > 64.0 && x <= 74.9) {
        return 3.95;
      }
    }
    // Dedicated 2-Story Pingjiang Library (X in [56.8, 71.2], Z in [-22.2, 6.2]):
    //   - Exterior West entry steps (X in [55.4, 56.8], Z in [-10.0, -6.0]) -> ramp 0.02..0.50
    //   - Narrow 1F entry foyer (X in [56.8, 62.3], Z in [-9.8, -6.0]) -> 0.50m
    //   - 18-Step interior staircase (X in [58.5, 62.3], Z from -9.8 North to -15.56) -> smooth 0.50m -> 3.95m!
    //   - Full-width 2F Grand Library (North landing Z < -15.56, East wide hall X > 62.3, South reading hall Z > -6.0) -> 3.95m!
    if (z >= -10.0 && z <= -6.0 && x >= 55.4 && x < 56.8) {
      return 0.02 + ((x - 55.4) / 1.4) * 0.48;
    }
    if (z >= -22.2 && z <= 6.2 && x >= 56.8 && x <= 71.2) {
      if (x <= 62.3 && z >= -9.8 && z <= -6.0) return 0.50;
      if (x >= 58.5 && x <= 62.3 && z >= -15.56 && z < -9.8) {
        const t = (-9.8 - z) / 5.76;
        return 0.50 + Math.max(0, Math.min(1, t)) * 3.45;
      }
      return 3.95;
    }
    // SW Corner Changyuan Xuezhai (North Entrance -> East Exhibition Foyer -> Right Turn #1 South Gallery -> Right Turn #2 West Upper -> Descend to Standard Stage!)
    if (z >= 34.0 && z <= 45.0 && x >= -45.4 && x <= -20.6) {
      // Leg 1: East Exhibition Foyer (X >= -23.85)
      if (x >= -23.85) {
        if (z <= 39.2) return 0.45;
        if (z >= 42.3) return 1.35;
        return 0.45 + ((z - 39.2) / 3.1) * 0.90;
      }
      // Leg 3: West Upper Landing (X <= -42.65)
      if (x <= -42.65) return 2.85;
      // Leg 2: South Exhibition Gallery Corridor (Z >= 42.35)
      if (z >= 42.35) {
        if (x >= -27.2) return 1.35;
        if (x >= -30.6) return 1.35 + ((-27.2 - x) / 3.4) * 0.75;
        if (x >= -36.2) return 2.10;
        if (x >= -39.6) return 2.10 + ((-36.2 - x) / 3.4) * 0.75;
        return 2.85;
      }
      // Grand Auditorium (X in [-42.65, -23.85], Z in [34.0, 42.35]): Standard Stage (1.05m) <- Apron (0.45m) <- 16 Stepped Rows (0.45m..2.85m)!
      if (x >= -27.6) return 1.05;
      if (x >= -28.8) return 0.45;
      const rowU = Math.max(0, Math.min(15.0, (-28.8 - x) / 0.88));
      return 0.45 + rowU * 0.16;
    }
    // Newly Open Changyuan West Suzhou Garden Courtyard paving (X in [-79, -51], Z in [28.8, 34.2]) -> 0.06
    if (z >= 28.8 && z <= 34.2 && x >= -79.0 && x <= -51.0) {
      return 0.06;
    }
    // Changyuan North Building (Music Room & Grade Teacher Offices: X in [-50.0, -21.0], Z in [15.5, 26.5]) -> floor 0.55
    if (z >= 15.5 && z <= 26.5 && x >= -50.0 && x <= -21.0) {
      return 0.55;
    }
    // NE 4-Story Admin Wing (Principal's Office & Admin Offices: X in [2.1, 30.9], Z in [-90.6, -80.0]) -> floor 0.55
    if (z >= -90.6 && z <= -80.0 && x >= 2.1 && x <= 30.9) {
      return 0.55;
    }
    // West Track PE Room (X in [-75.6, -69.0], Z in [-63.8, -48.2]) -> floor 0.40
    if (z >= -63.8 && z <= -48.2 && x >= -75.6 && x <= -69.0) {
      return 0.40;
    }
    // South Gate Guardhouse (X in [-15.3, -11.0], Z in [44.2, 47.2]) -> floor 0.16
    if (z >= 44.2 && z <= 47.2 && x >= -15.3 && x <= -11.0) {
      return 0.16;
    }
  }
  return 0.02;
}

export function getSpaceAt(x, z, era = 'modern') {
  const list = CAMPUS_SPACES[era] || CAMPUS_SPACES.modern;
  let best = null;
  let bestScore = Infinity;
  for (const sp of list) {
    let matchedRect = null;
    const r = sp.rect;
    if (x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax) {
      matchedRect = r;
    } else if (sp.extraRect) {
      const e = sp.extraRect;
      if (x >= e.xMin && x <= e.xMax && z >= e.zMin && z <= e.zMax) {
        matchedRect = e;
      }
    }
    if (matchedRect) {
      const area = (matchedRect.xMax - matchedRect.xMin) * (matchedRect.zMax - matchedRect.zMin);
      // Prioritize indoor spaces over enclosing outdoor courtyards, and smaller specific rects over larger zones
      const score = (sp.indoor ? 0 : 1e8) + area;
      if (score < bestScore) {
        bestScore = score;
        best = sp;
      }
    }
  }
  return best;
}

export function isPositionIndoor(x, z, era = 'modern') {
  const sp = getSpaceAt(x, z, era);
  return !!sp?.indoor;
}

const tmpUp = new THREE.Vector3(0, 1, 0);

export function sampleGroundFast(x, z, era = 'modern') {
  const y = analyticalGroundHeight(x, z, era);
  let surfaceType = 'ground';
  if (Math.abs(x) <= 1.7 && z >= 12.6 && z <= 26.2) surfaceType = 'bridge';
  else if (y > 0.35 && isPositionIndoor(x, z, era)) surfaceType = 'indoor';
  else if (y > 0.12) surfaceType = 'terrace';
  return { y, normal: tmpUp, slope: 0, surfaceType };
}

export function findSparsePath(sx, sz, gx, gz, era = 'modern', { ignoreGateLock = false } = {}) {
  const directDist = Math.hypot(gx - sx, gz - sz);
  const startSp = getSpaceAt(sx, sz, era);
  const goalSp = getSpaceAt(gx, gz, era);
  if (directDist < 9.0 && startSp && goalSp && startSp.id === goalSp.id && startSp.id !== 'mod_panchi' && startSp.id !== 'anc_panchi') {
    const clamped = resolveWalkCollision(gx, gz, era, ignoreGateLock);
    if (isSegmentClear(sx, sz, clamped.x, clamped.z, era, ignoreGateLock)) {
      return [clamped];
    }
  }

  function nearestNode(px, pz) {
    let bestId = null;
    let bestD = Infinity;
    for (const [id, n] of Object.entries(WAYPOINT_NODES)) {
      if (era === 'modern' && (id.startsWith('ml_') || id.startsWith('cl_') || id.startsWith('anc_') || id.startsWith('zj_') || id.startsWith('dc_anc_'))) continue;
      if (era === 'ancient' && (id.startsWith('cy_w_') || id.startsWith('cy_west_') || id.startsWith('cyn_') || id.startsWith('guard_') || id.startsWith('pe_') || id.startsWith('adm_') || id.startsWith('rd_') || id.startsWith('e_') || id.startsWith('nth_') || id.startsWith('gate_') || id.startsWith('egate_') || id === 'plaza_sw' || id === 'st_se_g')) continue;
      if (era === 'modern' && ((pz > 48.0 && n.z < 48.0) || (pz < 48.0 && n.z > 48.0))) continue;
      const pIndoor = isPositionIndoor(px, pz, era);
      const nIndoor = isPositionIndoor(n.x, n.z, era);
      const penalty = pIndoor !== nIndoor ? 18.0 : 0.0;
      const d = Math.hypot(n.x - px, n.z - pz) + penalty;
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return bestId || 'plaza_c';
  }

  const startId = nearestNode(sx, sz);
  const goalId = nearestNode(gx, gz);
  const exactGoal = resolveWalkCollision(gx, gz, era, ignoreGateLock);

  if (startId === goalId) {
    return [exactGoal];
  }

  const gScore = { [startId]: 0 };
  const fScore = {
    [startId]: Math.hypot(
      WAYPOINT_NODES[goalId].x - WAYPOINT_NODES[startId].x,
      WAYPOINT_NODES[goalId].z - WAYPOINT_NODES[startId].z
    ),
  };
  const cameFrom = {};
  const open = [startId];
  const closed = new Set();

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore[open[0]] ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const fv = fScore[open[i]] ?? Infinity;
      if (fv < bestF) {
        bestF = fv;
        bestIdx = i;
      }
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (cur === goalId) {
      const chain = [];
      let c = cur;
      while (c) {
        chain.push({ x: WAYPOINT_NODES[c].x, z: WAYPOINT_NODES[c].z });
        c = cameFrom[c];
      }
      chain.reverse();
      if (chain.length > 1) {
        const d0 = Math.hypot(chain[0].x - sx, chain[0].z - sz);
        const d1 = Math.hypot(chain[1].x - sx, chain[1].z - sz);
        if (d0 < 2.2 || d1 < Math.hypot(chain[1].x - chain[0].x, chain[1].z - chain[0].z)) {
          chain.shift();
        }
      }
      chain.push(exactGoal);
      return chain;
    }

    closed.add(cur);
    for (const edge of GRAPH_ADJ[cur] || []) {
      if (closed.has(edge.to)) continue;
      if (edge.era && edge.era !== era) continue;
      if (edge.gate && !southGateOpen && !ignoreGateLock) continue;

      const tentG = (gScore[cur] ?? Infinity) + edge.dist;
      if (tentG < (gScore[edge.to] ?? Infinity)) {
        cameFrom[edge.to] = cur;
        gScore[edge.to] = tentG;
        const tn = WAYPOINT_NODES[edge.to];
        const gn = WAYPOINT_NODES[goalId];
        fScore[edge.to] = tentG + Math.hypot(gn.x - tn.x, gn.z - tn.z);
        if (!open.includes(edge.to)) open.push(edge.to);
      }
    }
  }

  return [{ x: WAYPOINT_NODES[startId].x, z: WAYPOINT_NODES[startId].z }];
}

function buildWalkableMeshesGroup(era) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  const addSurface = (geo, x, y, z, surfaceType) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.userData.surfaceType = surfaceType;
    grp.add(mesh);
  };

  const baseGeo = new THREE.PlaneGeometry(200, 184);
  baseGeo.rotateX(-Math.PI / 2);
  addSurface(baseGeo, -2, 0.02, -18, 'ground');

  const bridgeSegs = 16;
  const bridgeGeo = new THREE.BufferGeometry();
  const bPos = [];
  const bIdx = [];
  for (let i = 0; i <= bridgeSegs; i++) {
    const u = i / bridgeSegs;
    const z = 14.5 - (-10.8 + 11.9 * u);
    const y = 0.31 + 1.52 * Math.sin(Math.PI * u);
    bPos.push(-1.65, y, z, 1.65, y, z);
    if (i < bridgeSegs) {
      const a = i * 2;
      bIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  bridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  bridgeGeo.setIndex(bIdx);
  bridgeGeo.computeVertexNormals();
  addSurface(bridgeGeo, 0, 0, 0, 'bridge');

  const yuetaiGeo = new THREE.PlaneGeometry(34.4, 26.0);
  yuetaiGeo.rotateX(-Math.PI / 2);
  addSurface(yuetaiGeo, 0, 1.25, -19.5, 'terrace');

  const dachengInGeo = new THREE.PlaneGeometry(29.0, 13.0);
  dachengInGeo.rotateX(-Math.PI / 2);
  addSurface(dachengInGeo, 0, 1.28, -23.9, 'indoor');

  if (era === 'ancient') {
    const gateGeo = new THREE.PlaneGeometry(19.2, 8.2);
    gateGeo.rotateX(-Math.PI / 2);
    addSurface(gateGeo, 0, 0.58, 5.5, 'terrace');

    const mingInGeo = new THREE.PlaneGeometry(23.6, 13.0);
    mingInGeo.rotateX(-Math.PI / 2);
    addSurface(mingInGeo, 0, 0.70, -48.5, 'indoor');

    for (const sign of [-1, 1]) {
      const clGeo = new THREE.PlaneGeometry(5.0, 24.0);
      clGeo.rotateX(-Math.PI / 2);
      addSurface(clGeo, sign * 25.3, 0.42, -15.0, 'indoor');
    }
  } else {
    const eastInGeo = new THREE.PlaneGeometry(15.2, 30.2);
    eastInGeo.rotateX(-Math.PI / 2);
    addSurface(eastInGeo, 61.0, 0.55, -13.0, 'indoor');

    // Grand 20-Row Solid-Tiered Derun Auditorium walkable sloped deck + stage
    const cyStageGeo = new THREE.PlaneGeometry(4.2, 9.2);
    cyStageGeo.rotateX(-Math.PI / 2);
    addSurface(cyStageGeo, -23.1, 1.05, 39.5, 'indoor');
    const cySlopeGeo = new THREE.PlaneGeometry(Math.hypot(18.0, 2.95), 9.2);
    cySlopeGeo.rotateX(-Math.PI / 2);
    cySlopeGeo.rotateZ(-Math.atan2(2.95, 18.0));
    addSurface(cySlopeGeo, -35.4, 1.98, 39.5, 'indoor');

    const cynInGeo = new THREE.PlaneGeometry(28.8, 10.6);
    cynInGeo.rotateX(-Math.PI / 2);
    addSurface(cynInGeo, -35.5, 0.55, 21.0, 'indoor');

    const admInGeo = new THREE.PlaneGeometry(28.8, 10.6);
    admInGeo.rotateX(-Math.PI / 2);
    addSurface(admInGeo, 16.5, 0.55, -85.0, 'indoor');

    const peInGeo = new THREE.PlaneGeometry(6.6, 15.4);
    peInGeo.rotateX(-Math.PI / 2);
    addSurface(peInGeo, -72.4, 0.40, -56.0, 'indoor');

    const gdInGeo = new THREE.PlaneGeometry(4.2, 3.0);
    gdInGeo.rotateX(-Math.PI / 2);
    addSurface(gdInGeo, -13.1, 0.16, 45.7, 'indoor');

    // Row 3 Runde Hall (60.6, -41.5, scaleX=0.82) 1F Lobby, Staircase, 2F Landing, Class 6(5) & Grade 6 Office Floors!
    const rdLobGeo = new THREE.PlaneGeometry(5.1, 3.5);
    rdLobGeo.rotateX(-Math.PI / 2);
    addSurface(rdLobGeo, 61.4, 0.50, -37.6, 'indoor');
    const rdStairGeo = new THREE.PlaneGeometry(4.6, Math.hypot(5.4, 3.45));
    rdStairGeo.rotateX(-Math.PI / 2 + Math.atan2(3.45, 5.4));
    addSurface(rdStairGeo, 61.4, 2.225, -42.0, 'indoor');
    const rdLandGeo = new THREE.PlaneGeometry(5.1, 2.2);
    rdLandGeo.rotateX(-Math.PI / 2);
    addSurface(rdLandGeo, 61.4, 3.95, -45.6, 'indoor');
    const rd2fGeo = new THREE.PlaneGeometry(12.6, 10.4);
    rd2fGeo.rotateX(-Math.PI / 2);
    addSurface(rd2fGeo, 52.6, 3.95, -41.5, 'indoor');
    const rd2fOffGeo = new THREE.PlaneGeometry(10.8, 10.4);
    rd2fOffGeo.rotateX(-Math.PI / 2);
    addSurface(rd2fOffGeo, 69.4, 3.95, -41.5, 'indoor');
  }

  grp.updateMatrixWorld(true);
  return grp;
}

const walkableCache = {};

export function getWalkableMeshes(era = 'modern') {
  if (!walkableCache[era]) {
    walkableCache[era] = buildWalkableMeshesGroup(era);
  }
  return walkableCache[era].children;
}
