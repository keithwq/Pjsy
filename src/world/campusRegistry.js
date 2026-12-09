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
      name: '南校门与护学岗',
      shortName: '南校门',
      era: 'modern',
      indoor: false,
      color: '#6e7c8c',
      rect: { xMin: -14, xMax: 29, zMin: 45.2, zMax: 49.0 },
      camPos: [12, 8.2, 60],
      camTarget: [0, 3.0, 48.0],
      walkTarget: [0, 45.8],
      subtitle: '干将东路正南门 · 梯形石照壁与电动伸缩门 · 东侧2号门',
      description: '南校门与东西白墙黛瓦透景围墙闭环衔接，透过栅栏可直望大成殿，门内风雨连廊直通长元学斋与平江书院。',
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
      name: '大成殿 · 古城保护展示馆',
      shortName: '大成殿(校史馆)',
      era: 'modern',
      indoor: true,
      color: '#a34a3a',
      rect: { xMin: -14.5, xMax: 14.5, zMin: -30.5, zMax: -17.0 },
      camPos: [0, 3.1, -20.5],
      camTarget: [0, 2.6, -28.0],
      walkTarget: [0, -20.2],
      subtitle: '苏州市文物保护单位 · 清光绪八年七间重檐歇山顶',
      description: '敞开朱漆正门可步入殿内，暗栗木构、金砖墁地、《平江图》与校史展柜共同讲述八百年长洲文脉。',
    },
    {
      id: 'mod_changyuan_inside',
      name: '西南区 · 长元学斋双合院（江南文化传习中心）',
      shortName: '长元学斋',
      era: 'modern',
      indoor: true,
      color: '#6b5b95',
      rect: { xMin: -45.0, xMax: -21.0, zMin: 34.6, zMax: 44.5 },
      extraRect: { xMin: -90.0, xMax: -21.0, zMin: 15.5, zMax: 45.0 },
      camPos: [-33.0, 2.15, 36.2],
      camTarget: [-37.0, 1.85, 40.5],
      walkTarget: [-33.0, 36.5],
      subtitle: '干将路与平江路口新建双合院 · 地上3845/地下3040㎡ · 德润报告厅',
      description: '2021年西区整治改造投用的双进围合苏式文化传习中心，东院可步入参观德润报告厅与书画非遗长案，西院紧贴平江路与平江河。',
    },
    {
      id: 'mod_library_inside',
      name: '东翼南厅 · 平江书院阅览大厅',
      shortName: '平江书院',
      era: 'modern',
      indoor: true,
      color: '#3f768c',
      rect: { xMin: 30.8, xMax: 41.6, zMin: -10.8, zMax: 2.8 },
      camPos: [32.4, 2.15, -9.2],
      camTarget: [39.2, 1.95, -3.5],
      walkTarget: [33.8, -5.0],
      subtitle: '校园东翼一楼南厅 · 传统文化阅读基地',
      description: '平江书院紧临80米古银杏林带，一楼南厅设为橡木阅览大厅与典籍书架，与东侧五排合院教学楼相映生辉。',
    },
    {
      id: 'mod_classroom_inside',
      name: '东翼北厅 · 五(2)班智慧教室',
      shortName: '五(2)班教室',
      era: 'modern',
      indoor: true,
      color: '#466f9a',
      rect: { xMin: 30.8, xMax: 41.6, zMin: -24.8, zMax: -11.2 },
      camPos: [36.0, 2.15, -12.6],
      camTarget: [36.0, 2.05, -24.2],
      walkTarget: [35.8, -14.2],
      subtitle: '平江书院教学楼一楼北厅 · 十二席智慧课桌与北墙讲台',
      description: '课桌整齐面向北墙黑板与智慧讲台，09:00 上课全员入座，第一人称听课直视讲台与黑板。',
    },
    {
      id: 'mod_east_courts',
      name: '东翼 · 五排多进院落教学楼群',
      shortName: '东区合院楼群',
      era: 'modern',
      indoor: false,
      color: '#366f8c',
      rect: { xMin: 42.5, xMax: 89.5, zMin: -101.0, zMax: 14.5 },
      camPos: [18, 28.0, 12],
      camTarget: [64, 4.0, -45],
      walkTarget: [44.0, -28.0],
      subtitle: '8/10/11号楼 · 润德楼 · 崇文东北合院 · 四进江南绿化中庭',
      description: '真实航拍中全校主力教学区：由南至北整齐排布五排东西向苏式黛瓦楼，东侧二层连廊贯通，楼间嵌入四进幽静园林中庭。',
    },
    {
      id: 'mod_north_plaza',
      name: '殿后 · 52米文保控建开阔广场',
      shortName: '殿后控建广场',
      era: 'modern',
      indoor: false,
      color: '#8a8268',
      rect: { xMin: -23.0, xMax: 24.0, zMin: -86.0, zMax: -46.5 },
      camPos: [20, 18.0, -42],
      camTarget: [0, 2.0, -68],
      walkTarget: [0.0, -65.0],
      subtitle: '严格遵循市文保“北控50米”红线 · 横条石材礼仪集会广场',
      description: '大成殿北缘至正北教学楼净距达52米，留出开阔横条纹石材礼仪广场，确保文保建筑北向采光与天际线舒展通透。',
    },
    {
      id: 'mod_north_teaching',
      name: '正北 · 启智主教学楼与西北综合楼',
      shortName: '正北主教学楼',
      era: 'modern',
      indoor: false,
      color: '#4f6278',
      rect: { xMin: -78.0, xMax: 32.0, zMin: -101.5, zMax: -86.5 },
      camPos: [28, 20.0, -54],
      camTarget: [-12, 5.0, -93],
      walkTarget: [2.0, -85.0],
      subtitle: '北围墙内54m一字型启智主楼 · 西北行健教学综合楼',
      description: '坐落于殿后52米控建广场最北端与操场北端，以粉墙黛瓦马头墙形成连绵舒展的北界书院天际线。',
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
      description: '按 Zoom-19 航拍与 OSM 实测1:1复现：南北向100m×45m红跑道内场规整划设四片绿底红线标准篮球场，西侧设升旗台与器材配房。',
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
    // 12 Grade 5(2) Classroom desks (East Wing North Hall, centered at X=36.0, facing North -Z toward Blackboard at Z=-24.85!)
    ...(() => {
      const list = [];
      const rowZs = [-20.6, -18.4, -16.2];
      const colXs = [33.6, 35.2, 36.8, 38.4];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          list.push({
            id: `seat_cls_${r}_${c}`,
            room: 'classroom',
            label: `五(2)班 ${r + 1}排${c + 1}座`,
            era: 'modern',
            x: colXs[c],
            z: rowZs[r] + 0.58,
            approachX: colXs[c],
            approachZ: rowZs[r] + 1.15,
            yaw: Math.PI, // Facing North (-Z) straight at blackboard & podium!
            seatDrop: 0.24,
            quote: '入座平江书院教学区五(2)班课桌，正前方即是讲台黑板。',
          });
        }
      }
      return list;
    })(),
    // 6 Pingjiang Academy Library reading seats (East Wing South Hall, Z in [-10.2, 2.5])
    { id: 'seat_lib_0', room: 'library', label: '平江书院北桌西席', era: 'modern', x: 35.4, z: -6.62, approachX: 35.4, approachZ: -7.25, yaw: 0, seatDrop: 0.24, quote: '落座平江书院橡木阅览桌，品读苏州地方志与名贤诗文。' },
    { id: 'seat_lib_1', room: 'library', label: '平江书院北桌东席', era: 'modern', x: 37.0, z: -6.62, approachX: 37.0, approachZ: -7.25, yaw: 0, seatDrop: 0.24, quote: '在书院木香与暖灯下细读《吴门画派与文徵明》。' },
    { id: 'seat_lib_2', room: 'library', label: '平江书院北桌南席', era: 'modern', x: 36.2, z: -4.98, approachX: 36.2, approachZ: -4.35, yaw: Math.PI, seatDrop: 0.24, quote: '坐于阅览大厅，窗外即是百年古银杏庭院。' },
    { id: 'seat_lib_3', room: 'library', label: '平江书院南桌北席', era: 'modern', x: 35.4, z: -2.02, approachX: 35.4, approachZ: -2.65, yaw: 0, seatDrop: 0.24, quote: '静心研读，感受书香校园氛围。' },
    { id: 'seat_lib_4', room: 'library', label: '平江书院南桌西席', era: 'modern', x: 36.0, z: -0.38, approachX: 36.0, approachZ: 0.25, yaw: Math.PI, seatDrop: 0.24, quote: '平江书院南侧阅览长凳，光线通透明亮。' },
    { id: 'seat_lib_5', room: 'library', label: '平江书院南桌东席', era: 'modern', x: 37.2, z: -0.38, approachX: 37.2, approachZ: 0.25, yaw: Math.PI, seatDrop: 0.24, quote: '落座书院阅览长凳，随时起身漫步风雨连廊。' },
    // 6 Changyuan Xuezhai Heritage Center seats (SW Corner pavilion at X=-33.0, Z=39.5)
    { id: 'seat_cy_0', room: 'changyuan', label: '长元书画传习北案一席', era: 'modern', x: -36.2, z: 38.7, approachX: -35.5, approachZ: 38.7, yaw: -Math.PI / 2, seatDrop: 0.24, quote: '在长元学斋江南文化传习室临摹吴门山水与书法。' },
    { id: 'seat_cy_1', room: 'changyuan', label: '长元书画传习北案二席', era: 'modern', x: -36.2, z: 40.3, approachX: -35.5, approachZ: 40.3, yaw: -Math.PI / 2, seatDrop: 0.24, quote: '挥毫泼墨，窗外便是古银杏庭院。' },
    { id: 'seat_cy_2', room: 'changyuan', label: '长元非遗传习深案一席', era: 'modern', x: -40.2, z: 38.7, approachX: -39.5, approachZ: 38.7, yaw: -Math.PI / 2, seatDrop: 0.24, quote: '开展苏绣、版画、手工非遗跨学科研习。' },
    { id: 'seat_cy_3', room: 'changyuan', label: '长元非遗传习深案二席', era: 'modern', x: -40.2, z: 40.3, approachX: -39.5, approachZ: 40.3, yaw: -Math.PI / 2, seatDrop: 0.24, quote: '与社团伙伴交流江南传统技艺。' },
    { id: 'seat_cy_4', room: 'changyuan', label: '德润报告厅前排观摩席', era: 'modern', x: -26.8, z: 38.8, approachX: -26.8, approachZ: 37.5, yaw: Math.PI / 2, seatDrop: 0.24, quote: '坐于长元学斋德润报告厅前排，聆听美育与科创微讲座。' },
    { id: 'seat_cy_5', room: 'changyuan', label: '德润报告厅后排观摩席', era: 'modern', x: -29.2, z: 40.4, approachX: -29.2, approachZ: 37.5, yaw: Math.PI / 2, seatDrop: 0.24, quote: '从长元学斋德润厅眺望东方大成殿飞檐。' },
    // 4 Dacheng Hall Museum reading benches (clear of central display tables!)
    { id: 'seat_mus_0', room: 'museum', label: '校史馆前桌左席', era: 'modern', x: -0.9, z: -20.72, approachX: -0.9, approachZ: -19.8, yaw: Math.PI, seatDrop: 0.24, quote: '在大成殿校史馆长桌前歇脚，细览八百年文脉图谱。' },
    { id: 'seat_mus_1', room: 'museum', label: '校史馆前桌右席', era: 'modern', x: 0.9, z: -20.72, approachX: 0.9, approachZ: -19.8, yaw: Math.PI, seatDrop: 0.24, quote: '仰望大成殿重檐梁架，研读长洲县学史料。' },
    { id: 'seat_mus_2', room: 'museum', label: '校史馆后桌左席', era: 'modern', x: -0.9, z: -24.52, approachX: -0.9, approachZ: -23.6, yaw: Math.PI, seatDrop: 0.24, quote: '身处古建正殿深处，近距离欣赏文物展柜。' },
    { id: 'seat_mus_3', room: 'museum', label: '校史馆后桌右席', era: 'modern', x: 0.9, z: -24.52, approachX: 0.9, approachZ: -23.6, yaw: Math.PI, seatDrop: 0.24, quote: '细读长洲县学迁建今址与名贤生平展板。' },
    // 2 Outdoor Plaza benches
    { id: 'seat_bench_w', room: 'plaza', label: '棂星广场西长椅', era: 'modern', x: -14.2, z: 31.2, approachX: -13.6, approachZ: 30.3, yaw: 0.5, seatDrop: 0.25, quote: '坐于棂星广场木质长椅，近赏泮池碧波与百年银杏秋光。' },
    { id: 'seat_bench_e', room: 'plaza', label: '棂星广场东长椅', era: 'modern', x: 14.2, z: 31.2, approachX: 13.6, approachZ: 30.3, yaw: -0.5, seatDrop: 0.25, quote: '沐浴秋阳，听微风拂过银杏金叶。' },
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
    { id: 'pod_classroom', room: 'classroom', label: '五(2)班智慧讲台（东翼北厅）', x: 36.0, z: -23.0, yaw: 0 },
    { id: 'pod_library', room: 'library', label: '平江书院导读台（东翼南厅）', x: 38.8, z: -8.2, yaw: -Math.PI / 2 },
    { id: 'pod_changyuan', room: 'changyuan', label: '长元学斋德润讲坛（西南区）', x: -24.2, z: 39.5, yaw: -Math.PI / 2 },
    { id: 'pod_museum', room: 'museum', label: '大成殿校史馆讲台', x: 0.0, z: -27.0, yaw: 0 },
    { id: 'pod_sports', room: 'sports', label: '西侧行健操场领操台', x: -67.2, z: -34.0, yaw: Math.PI / 2 },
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

// Exact 2x2 Regulation Outdoor Basketball Courts inside the 200m West Track (aligned 1:1 with ground.js & campusBuilder.js)
export const BASKETBALL_COURTS = [
  { id: 'court_nw', cx: -52.6, cz: -46.9, halfW: 5.1, halfL: 11.4, minX: -57.7, maxX: -47.5, minZ: -58.3, maxZ: -35.5, hoopN: { x: -52.6, z: -59.0 }, hoopS: { x: -52.6, z: -34.8 } },
  { id: 'court_ne', cx: -40.4, cz: -46.9, halfW: 5.1, halfL: 11.4, minX: -45.5, maxX: -35.3, minZ: -58.3, maxZ: -35.5, hoopN: { x: -40.4, z: -59.0 }, hoopS: { x: -40.4, z: -34.8 } },
  { id: 'court_sw', cx: -52.6, cz: -21.1, halfW: 5.1, halfL: 11.4, minX: -57.7, maxX: -47.5, minZ: -32.5, maxZ:  -9.7, hoopN: { x: -52.6, z: -33.2 }, hoopS: { x: -52.6, z:  -9.0 } },
  { id: 'court_se', cx: -40.4, cz: -21.1, halfW: 5.1, halfL: 11.4, minX: -45.5, maxX: -35.3, minZ: -32.5, maxZ:  -9.7, hoopN: { x: -40.4, z: -33.2 }, hoopS: { x: -40.4, z:  -9.0 } },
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

// Flag-Raising Ceremony Formation (facing West -X toward Flagpole at x=-71.2, z=-34, hoop-clear!)
export const FLAG_RAISING_FORMATION = (() => {
  const list = [];
  const zRows = [-50.5, -46.0, -41.5, -26.5, -22.0, -17.5];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < zRows.length; row++) {
      list.push({
        x: -56.4 + col * 3.0,
        z: zRows[row],
        yaw: -Math.PI / 2,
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
  st_sw:    { x: -14.0, z: 61.5 },
  st_sc:    { x: 0.0,   z: 61.5 },
  st_se:    { x: 14.0,  z: 61.5 },
  gate_out: { x: 7.4,   z: 50.4 },
  gate_in:  { x: 7.4,   z: 45.2 },
  anc_w_out:{ x: -11.5, z: 51.5 },
  anc_e_out:{ x: 11.5,  z: 51.5 },

  plaza_s:  { x: 0.0,   z: 39.0 },
  plaza_w:  { x: -14.0, z: 34.0 },
  plaza_c:  { x: 0.0,   z: 32.0 },
  plaza_e:  { x: 14.0,  z: 34.0 },

  br_s:     { x: 0.0,   z: 26.2 },
  br_mid:   { x: 0.0,   z: 19.5 },
  br_n:     { x: 0.0,   z: 12.6 },
  pond_ws:  { x: -13.5, z: 25.5 },
  pond_wn:  { x: -13.5, z: 11.5 },
  pond_es:  { x: 13.5,  z: 25.5 },
  pond_en:  { x: 13.5,  z: 11.5 },

  dgate_c:  { x: 0.0,   z: 5.5 },
  cy_s:     { x: 0.0,   z: -1.5 },
  cy_sw:    { x: -18.5, z: 1.0 },
  cy_se:    { x: 18.5,  z: 1.0 },

  yt_foot:  { x: 0.0,   z: -3.2 },
  yt_top:   { x: 0.0,   z: -7.5 },
  yt_c:     { x: 0.0,   z: -13.2 },
  yt_w:     { x: -14.0, z: -11.8 },
  yt_e:     { x: 14.0,  z: -11.8 },
  yt_w_out: { x: -22.0, z: -11.8 },
  yt_e_out: { x: 22.0,  z: -11.8 },
  dc_door:  { x: 0.0,   z: -17.2 },
  dc_in_c:  { x: 0.0,   z: -19.4 },
  dc_in_mw: { x: -3.4,  z: -23.4 },
  dc_in_me: { x: 3.4,   z: -23.4 },
  dc_in_w:  { x: -5.2,  z: -22.5 },
  dc_in_e:  { x: 5.2,   z: -22.5 },

  // SW Corner: Changyuan Xuezhai East Walkable Pavilion (at X=-33.0, Z=39.5, North Door Z=34.9) & Central Patio
  cy_w_corr:  { x: -19.0, z: 31.8 },
  cy_w_door:  { x: -33.0, z: 33.4 },
  cy_w_in_c:  { x: -33.0, z: 37.2 },
  cy_w_in_n:  { x: -38.5, z: 39.5 },
  cy_w_in_s:  { x: -27.5, z: 39.5 },
  // West Bypass Corridor between Heritage Axis & West 200m Track (x = -23.0)
  west_lane_s:{ x: -22.5, z: 10.5 },
  west_lane_m:{ x: -23.0, z: -14.0 },
  west_lane_n:{ x: -23.0, z: -42.0 },

  // East Wing: Pingjiang Academy (South) + Grade 5(2) Classroom (North) (X=36.0, West Door X=31.25)
  e_corr:   { x: 28.2,  z: -11.0 },
  e_door:   { x: 31.8,  z: -11.0 },
  e_in_c:   { x: 35.0,  z: -11.0 },
  e_cls_c:  { x: 35.8,  z: -14.2 },
  e_cls_n:  { x: 35.8,  z: -21.5 },
  e_lib_s:  { x: 36.0,  z: -5.0 },
  e_lib_s2: { x: 36.0,  z: -1.0 },
  // East Multi-Courtyard Teaching Complex Access Spine
  e_yard_s: { x: 44.5,  z: -3.5 },
  e_yard_m: { x: 34.0,  z: -28.0 },
  e_yard_n: { x: 34.0,  z: -54.0 },
  e_yard_ne:{ x: 34.0,  z: -80.0 },

  // Ancient Cloisters
  cl_w_in:  { x: -25.2, z: -15.0 },
  cl_e_in:  { x: 25.2,  z: -15.0 },

  // North 52m Heritage Plaza & North Main Teaching Building (Modern) / Mingluntang & Zunjingge (Ancient)
  cy_nw:    { x: -20.5, z: -34.5 },
  cy_ne:    { x: 20.5,  z: -34.5 },
  north_c:  { x: 0.0,   z: -48.0 },
  nth_w:    { x: -16.0, z: -68.0 },
  nth_c:    { x: 2.0,   z: -68.0 },
  nth_e:    { x: 20.0,  z: -68.0 },
  nth_hall: { x: 2.0,   z: -84.0 },

  ml_foot:  { x: 0.0,   z: -40.0 },
  ml_door:  { x: 0.0,   z: -44.8 },
  ml_in_c:  { x: 0.0,   z: -47.2 },
  ml_in_w:  { x: -5.5,  z: -47.2 },
  ml_in_e:  { x: 5.5,   z: -47.2 },
  zj_foot:  { x: 0.0,   z: -66.0 },

  // West Sports Field (Modern: 200m Track & 4 Courts centered at -46.5, -34.0) / Shepu Archery Field (Ancient)
  sp_bb:    { x: -46.5, z:  -6.5 },
  sp_s:     { x: -46.5, z: -21.1 },
  sp_c:     { x: -46.5, z: -34.0 },
  sp_nc:    { x: -46.5, z: -46.9 },
  sp_flag:  { x: -64.0, z: -34.0 },
  sp_n:     { x: -46.5, z: -63.0 },
  // Track perimeter & 4-court aisle waypoints (cleanly bypassing all 8 basketball hoops!)
  sp_e_s:   { x: -30.2, z: -16.0 },
  sp_e_m:   { x: -30.2, z: -34.0 },
  sp_e_n:   { x: -30.2, z: -52.0 },
  sp_w_s:   { x: -62.8, z: -16.0 },
  sp_w_n:   { x: -62.8, z: -52.0 },
  sp_nw_c:  { x: -52.6, z: -46.9 },
  sp_ne_c:  { x: -40.4, z: -46.9 },
  sp_sw_c:  { x: -52.6, z: -21.1 },
  sp_se_c:  { x: -40.4, z: -21.1 },
};

const WAYPOINT_EDGES = [
  ['st_w', 'st_w2'], ['st_w2', 'st_c'], ['st_c', 'st_e2'], ['st_e2', 'st_e'],
  ['st_w', 'st_sw'], ['st_sw', 'st_sc'], ['st_sc', 'st_se'], ['st_se', 'st_e'],
  ['st_c', 'st_sc'], ['st_w2', 'st_sw'], ['st_e2', 'st_se'],
  ['st_c', 'gate_out', { era: 'modern' }],
  ['st_w2', 'gate_out', { era: 'modern' }],
  ['st_e2', 'gate_out', { era: 'modern' }],
  ['gate_out', 'gate_in', { era: 'modern', gate: true }],
  ['gate_in', 'plaza_s', { era: 'modern' }],
  ['st_w2', 'anc_w_out', { era: 'ancient' }],
  ['st_e2', 'anc_e_out', { era: 'ancient' }],
  ['anc_w_out', 'plaza_s', { era: 'ancient' }],
  ['anc_e_out', 'plaza_s', { era: 'ancient' }],
  ['anc_w_out', 'plaza_w', { era: 'ancient' }],
  ['anc_e_out', 'plaza_e', { era: 'ancient' }],

  ['plaza_s', 'plaza_c'], ['plaza_s', 'plaza_w'], ['plaza_s', 'plaza_e'],
  ['plaza_w', 'plaza_c'], ['plaza_e', 'plaza_c'],
  ['plaza_c', 'br_s'], ['br_s', 'br_mid'], ['br_mid', 'br_n'],
  ['plaza_w', 'pond_ws'], ['pond_ws', 'pond_wn'], ['pond_wn', 'cy_sw'],
  ['plaza_e', 'pond_es'], ['pond_es', 'pond_en'], ['pond_en', 'cy_se'],

  ['br_n', 'dgate_c'], ['dgate_c', 'cy_s'],
  ['pond_wn', 'dgate_c', { era: 'modern' }], ['pond_en', 'dgate_c', { era: 'modern' }],
  ['cy_s', 'cy_sw'], ['cy_s', 'cy_se'],

  ['cy_s', 'yt_foot'], ['yt_foot', 'yt_top'], ['yt_top', 'yt_c'],
  ['yt_top', 'yt_w'], ['yt_top', 'yt_e'], ['yt_c', 'yt_w'], ['yt_c', 'yt_e'],
  ['yt_w', 'yt_w_out'], ['yt_e', 'yt_e_out'],
  ['yt_c', 'dc_door'], ['dc_door', 'dc_in_c'],
  ['dc_in_c', 'dc_in_mw'], ['dc_in_c', 'dc_in_me'],
  ['dc_in_mw', 'dc_in_w'], ['dc_in_me', 'dc_in_e'],
  ['dc_in_mw', 'dc_in_me'],

  // SW Corner Changyuan Xuezhai (Modern) & West Cloister (Ancient)
  ['cy_sw', 'yt_w_out'], ['yt_w_out', 'cy_nw'],
  ['plaza_w', 'cy_w_corr', { era: 'modern' }],
  ['cy_w_corr', 'cy_w_door', { era: 'modern' }],
  ['cy_w_door', 'cy_w_in_c', { era: 'modern' }],
  ['cy_w_in_c', 'cy_w_in_n', { era: 'modern' }],
  ['cy_w_in_c', 'cy_w_in_s', { era: 'modern' }],
  ['yt_w_out', 'cl_w_in', { era: 'ancient' }],

  // East Wing Academy + Classroom + 5 Courtyard Rows (Modern) & East Cloister (Ancient)
  ['cy_se', 'yt_e_out'], ['yt_e_out', 'cy_ne'],
  ['yt_e_out', 'e_corr', { era: 'modern' }],
  ['cy_se', 'e_corr', { era: 'modern' }],
  ['e_corr', 'e_door', { era: 'modern' }],
  ['e_door', 'e_in_c', { era: 'modern' }],
  ['e_in_c', 'e_cls_c', { era: 'modern' }],
  ['e_cls_c', 'e_cls_n', { era: 'modern' }],
  ['e_in_c', 'e_lib_s', { era: 'modern' }],
  ['e_lib_s', 'e_lib_s2', { era: 'modern' }],
  ['e_corr', 'e_yard_s', { era: 'modern' }],
  ['e_corr', 'e_yard_m', { era: 'modern' }],
  ['cy_ne', 'e_yard_m', { era: 'modern' }],
  ['e_yard_m', 'e_yard_n', { era: 'modern' }],
  ['e_yard_n', 'e_yard_ne', { era: 'modern' }],
  ['e_yard_n', 'nth_e', { era: 'modern' }],
  ['e_yard_ne', 'nth_hall', { era: 'modern' }],
  ['yt_e_out', 'cl_e_in', { era: 'ancient' }],

  // North 52m Plaza, North Main Hall & West Sports Field / Shepu
  ['cy_nw', 'north_c'], ['cy_ne', 'north_c'],
  ['pond_wn', 'west_lane_s'], ['cy_sw', 'west_lane_s'], ['west_lane_s', 'west_lane_m'], ['west_lane_m', 'west_lane_n'], ['west_lane_n', 'cy_nw'],
  ['west_lane_s', 'sp_e_s'], ['west_lane_m', 'sp_e_m'], ['west_lane_n', 'sp_e_n'], ['west_lane_n', 'nth_w', { era: 'modern' }],
  ['sp_e_s', 'sp_e_m'], ['sp_e_m', 'sp_e_n'], ['sp_e_s', 'sp_bb'], ['sp_e_n', 'sp_n'],
  ['sp_e_s', 'sp_se_c'], ['sp_e_n', 'sp_ne_c'], ['sp_e_m', 'sp_c'],
  ['sp_bb', 'sp_s'], ['sp_s', 'sp_c'], ['sp_c', 'sp_nc'], ['sp_nc', 'sp_n'], ['sp_n', 'nth_w', { era: 'modern' }],
  ['sp_s', 'sp_sw_c'], ['sp_s', 'sp_se_c'], ['sp_nc', 'sp_nw_c'], ['sp_nc', 'sp_ne_c'],
  ['sp_sw_c', 'sp_w_s'], ['sp_nw_c', 'sp_w_n'], ['sp_w_s', 'sp_flag'], ['sp_w_n', 'sp_flag'],
  ['sp_w_s', 'sp_bb'], ['sp_w_n', 'sp_n'],

  ['north_c', 'nth_w', { era: 'modern' }], ['north_c', 'nth_c', { era: 'modern' }], ['north_c', 'nth_e', { era: 'modern' }],
  ['nth_w', 'nth_c', { era: 'modern' }], ['nth_c', 'nth_e', { era: 'modern' }],
  ['nth_w', 'nth_hall', { era: 'modern' }], ['nth_c', 'nth_hall', { era: 'modern' }], ['nth_e', 'nth_hall', { era: 'modern' }],

  ['north_c', 'ml_foot', { era: 'ancient' }],
  ['ml_foot', 'ml_door', { era: 'ancient' }],
  ['ml_door', 'ml_in_c', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_w', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_e', { era: 'ancient' }],
  ['ml_in_w', 'zj_foot', { era: 'ancient' }],
  ['ml_in_e', 'zj_foot', { era: 'ancient' }],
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
  // Authentic Ginkgo Tree Rings (East 80m Belt + North Grove behind Dacheng Hall + West Framing Ring)
  ...([
    [20.4, -7.5], [20.6, -15.5], [20.4, -24.5],
    [23.5, 4.0], [22.0, 13.0], [24.5, 22.0], [19.5, 30.0],
    [25.5, -31.5], [27.0, -40.5], [27.5, -50.5], [27.5, -60.5], [27.5, -70.5],
    [-13.5, -36.5], [-5.5, -37.2], [5.5, -37.2], [13.5, -36.5], [-16.5, -45.5], [16.5, -45.5],
    [-20.4, -9.5], [-20.6, -19.5], [-20.4, -29.5],
    [-16.5, 6.5], [-16.5, 16.5], [-16.5, 27.5], [-15.5, 41.0], [15.5, 41.0],
    [-29.5, -83.5], [54.0, -79.5], [68.0, -79.5],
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

  // Taihu Rocks & Bamboo Planter Clumps
  ...([[-19.2, -6.5], [19.2, -6.5], [-14.0, 27.0], [14.0, 27.0], [60.0, -79.5], [64.0, -52.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.88 }))),
  ...([[-22.0, -5.0], [22.0, -5.0], [-22.0, -29.0], [22.0, -29.0], [-18.5, 22.0], [18.5, 22.0]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.72 }))),
];

const MODERN_OBSTACLES = [
  ...SHARED_OBSTACLES,
  { type: 'aabb', xMin: -10.3, xMax: -6.9, zMin: 45.0, zMax: 47.8 },
  { type: 'circle', x: 7.2, z: 50.2, r: 0.25 },
  ...([-5.2, -3.8, 3.8, 5.2].map((x) => ({ type: 'circle', x, z: 50.4, r: 0.20 }))),
  ...([
    [-6.2, 29.0], [6.2, 29.0], [-6.2, 41.0], [6.2, 41.0],
    [-22.5, -2.0], [22.5, -2.0], [-22.5, -24.0], [22.5, -24.0],
    [-18.0, -48.0], [18.0, -48.0], [-18.0, -76.0], [18.0, -76.0],
    [-26.0, 58.2], [-10.0, 58.2], [10.0, 58.2], [26.0, 58.2],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 0.26 }))),
  { type: 'aabb', xMin: -13.5, xMax: -10.5, zMin: 41.6, zMax: 42.4 },
  { type: 'aabb', xMin: 10.5, xMax: 13.5, zMin: 41.6, zMax: 42.4 },
  { type: 'aabb', xMin: -12.4, xMax: -10.6, zMin: -2.3, zMax: -1.3 },
  { type: 'aabb', xMin: -15.35, xMax: -13.65, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_w' },
  { type: 'aabb', xMin: 13.65, xMax: 15.35, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_e' },
  { type: 'aabb', xMin: -21.85, xMax: -21.15, zMin: 13.6, zMax: 15.4 },
  { type: 'aabb', xMin: 21.15, xMax: 21.85, zMin: 13.6, zMax: 15.4 },

  // West Sports Field Flagpole (-71.2, -34.0), Auxiliary Sports Pavilion (-71.8, -56.0), & 8 Basketball Hoops
  { type: 'aabb', xMin: -73.8, xMax: -68.8, zMin: -37.2, zMax: -30.8 },
  { type: 'aabb', xMin: -75.8, xMax: -67.6, zMin: -64.4, zMax: -47.6 },
  ...([
    [-52.6, -59.0], [-40.4, -59.0],
    [-52.6, -34.8], [-40.4, -34.8],
    [-52.6, -33.2], [-40.4, -33.2],
    [-52.6,  -9.0], [-40.4,  -9.0],
  ].map(([hx, hz]) => ({ type: 'aabb', xMin: hx - 0.85, xMax: hx + 0.85, zMin: hz - 0.85, zMax: hz + 0.85 }))),

  // East Wing 5 Parallel Courtyard Teaching Rows + East Continuous Connector Spine (x=84.8)
  { type: 'aabb', xMin: 45.8, xMax: 82.4, zMin:   1.8, zMax:  13.2 },
  { type: 'aabb', xMin: 46.5, xMax: 82.5, zMin: -21.2, zMax:  -9.8 },
  { type: 'aabb', xMin: 38.6, xMax: 82.4, zMin: -45.4, zMax: -33.6 },
  { type: 'aabb', xMin: 38.6, xMax: 82.4, zMin: -71.4, zMax: -59.6 },
  { type: 'aabb', xMin: 38.4, xMax: 82.6, zMin: -99.6, zMax: -87.4 },
  { type: 'aabb', xMin: 81.8, xMax: 88.2, zMin: -91.0, zMax:   9.0 },

  // North Main 54m Linear Teaching Hall (behind 52m heritage north plaza!) & NW Teaching/Gym Wing
  { type: 'aabb', xMin: -25.2, xMax:  29.2, zMin: -100.2, zMax: -87.8 },
  { type: 'aabb', xMin: -75.4, xMax: -36.6, zMin:  -99.0, zMax: -87.0 },

  // East Wing North Half: Grade 5(2) Classroom Desks (12 desks facing North -Z) + Lectern
  ...([-20.6, -18.4, -16.2].flatMap((rz, r) =>
    [33.6, 35.2, 36.8, 38.4].map((dx, c) => ({
      type: 'aabb',
      xMin: dx - 0.56,
      xMax: dx + 0.56,
      zMin: rz - 0.30,
      zMax: rz + 0.30,
      seatId: `seat_cls_${r}_${c}`,
    }))
  )),
  { type: 'aabb', xMin: 33.8, xMax: 35.2, zMin: -23.3, zMax: -22.3 },

  // East Wing South Half: Pingjiang Academy Library Tables & Counter
  { type: 'aabb', xMin: 34.5, xMax: 37.9, zMin: -6.45, zMax: -5.15 },
  { type: 'aabb', xMin: 34.5, xMax: 37.9, zMin: -1.85, zMax: -0.55 },
  { type: 'aabb', xMin: 40.3, xMax: 41.3, zMin: -10.5, zMax: 2.5 },

  // SW Corner Changyuan Xuezhai East Pavilion Interior Furniture (aligned to actual pavilion at -33.0, 39.5!)
  { type: 'aabb', xMin: -37.6, xMax: -36.4, zMin: 37.8, zMax: 40.8 },
  { type: 'aabb', xMin: -41.6, xMax: -40.4, zMin: 37.8, zMax: 40.8 },
  { type: 'aabb', xMin: -24.4, xMax: -21.9, zMin: 36.7, zMax: 41.9 },

  // Dacheng Hall Modern Museum Vitrines & Tables
  ...([-7.2, 7.2].flatMap((vx) =>
    [-20.8, -24.2, -27.5].map((vz) => ({ type: 'aabb', xMin: vx - 1.0, xMax: vx + 1.0, zMin: vz - 0.48, zMax: vz + 0.48 }))
  )),
  { type: 'aabb', xMin: -1.62, xMax: 1.62, zMin: -22.38, zMax: -21.22 },
  { type: 'aabb', xMin: -1.62, xMax: 1.62, zMin: -26.18, zMax: -25.02 },
  { type: 'aabb', xMin: -4.6, xMax: -1.8, zMin: -29.1, zMax: -28.5 },
  { type: 'aabb', xMin: 1.8, xMax: 4.6, zMin: -29.1, zMax: -28.5 },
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
  { type: 'aabb', xMin: -4.2, xMax: 4.2, zMin: -30.2, zMax: -26.35 },
  { type: 'aabb', xMin: -6.8, xMax: -4.4, zMin: -29.2, zMax: -28.0 },
  { type: 'aabb', xMin: 4.4, xMax: 6.8, zMin: -29.2, zMax: -28.0 },
  { type: 'aabb', xMin: -6.4, xMax: -3.6, zMin: -23.45, zMax: -22.95 },
  { type: 'aabb', xMin: 3.6, xMax: 6.4, zMin: -23.45, zMax: -22.95 },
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

    // East Wing (36.0, -11.0): outer walls + central partition between Classroom (North) & Library (South)
    ({ x, z } = clampWallSegment(x, z, 41.0, 42.1, -25.6, 3.6));
    ({ x, z } = clampWallSegment(x, z, 30.5, 42.1, -25.8, -24.8));
    ({ x, z } = clampWallSegment(x, z, 30.5, 42.1, 2.8, 3.8));
    ({ x, z } = clampWallSegment(x, z, 30.5, 31.6, -25.4, -13.1));
    ({ x, z } = clampWallSegment(x, z, 30.5, 31.6, -8.9, 3.4));
    ({ x, z } = clampWallSegment(x, z, 36.8, 41.4, -11.5, -10.9));

    // SW Corner Changyuan Xuezhai Complex:
    //  a) East-North Wing (-35.5, 21.0)
    ({ x, z } = clampWallSegment(x, z, -50.2, -20.8, 15.2, 26.8));
    //  b) West Courtyard Complex (-70.0, 31.5)
    ({ x, z } = clampWallSegment(x, z, -89.4, -50.6, 18.2, 44.8));
    //  c) Walkable East-South Pavilion (-33.0, 39.5) with open 4.2m North Entrance Door at x in [-35.1, -30.9], z = 34.88
    ({ x, z } = clampWallSegment(x, z, -45.2, -20.8, 43.7, 44.6));
    ({ x, z } = clampWallSegment(x, z, -45.2, -44.2, 34.6, 44.6));
    ({ x, z } = clampWallSegment(x, z, -21.8, -20.8, 34.6, 44.6));
    ({ x, z } = clampWallSegment(x, z, -45.2, -35.1, 34.5, 35.3));
    ({ x, z } = clampWallSegment(x, z, -30.9, -20.8, 34.5, 35.3));

    // Authentic Stepped Polygon Exterior Notches:
    //  a) West-Mid Notch (Pingjiang Rd East houses outside West track wall x=-76, z in [-78, +16])
    ({ x, z } = clampWallSegment(x, z, -98.0, -75.4, -78.0, 16.4));
    //  b) NW Corner Step (x < -83.5, z < -78)
    ({ x, z } = clampWallSegment(x, z, -98.0, -83.5, -106.0, -77.6));
    //  c) SE Ganjiang Rd Commercial Notch (x > 33.4, z in [15.6, 47.8])
    ({ x, z } = clampWallSegment(x, z, 33.4, 96.0, 15.6, 47.8));

    // Modern South Perimeter Fence & Gateways along z = 48.0 ([-94..-10.2], Central Stele [-4.8..4.8], [10.2..20.5], [27.5..92])
    ({ x, z } = clampWallSegment(x, z, -94.0, -10.2, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, -4.8, 4.8, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, 10.2, 20.5, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, 27.5, 92.0, 47.2, 48.8));

    if (!southGateOpen && !ignoreGateLock) {
      ({ x, z } = clampWallSegment(x, z, -10.2, -4.8, 47.3, 48.7));
      ({ x, z } = clampWallSegment(x, z, 4.8, 10.2, 47.3, 48.7));
    }
  } else {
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
    // East Wing (X in [30.2, 42.0], Z in [-26.2, 4.2]) -> floor 0.55
    if (z >= -26.2 && z <= 4.2) {
      if (x >= 30.2 && x <= 42.0) return 0.55;
      if (x >= 27.2 && x < 30.2) return 0.35 + ((x - 27.2) / 3.0) * 0.20;
    }
    // SW Corner Changyuan Pavilion (X in [-45.4, -20.6], Z in [34.2, 44.8]) -> floor 0.45
    if (z >= 34.2 && z <= 44.8) {
      if (x >= -45.4 && x <= -20.6) return 0.45;
    }
    // Changyuan North Building (X in [-50.0, -21.0], Z in [15.5, 26.5]) -> floor 0.55
    if (z >= 15.5 && z <= 26.5 && x >= -50.0 && x <= -21.0) {
      return 0.55;
    }
  }
  return 0.02;
}

export function getSpaceAt(x, z, era = 'modern') {
  const list = CAMPUS_SPACES[era] || CAMPUS_SPACES.modern;
  for (const sp of list) {
    const r = sp.rect;
    if (x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax) return sp;
    if (sp.extraRect) {
      const e = sp.extraRect;
      if (x >= e.xMin && x <= e.xMax && z >= e.zMin && z <= e.zMax) return sp;
    }
  }
  return null;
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
      if (era === 'modern' && (id.startsWith('ml_') || id.startsWith('cl_') || id.startsWith('anc_') || id.startsWith('zj_'))) continue;
      if (era === 'ancient' && (id.startsWith('cy_w_') || id.startsWith('e_') || id.startsWith('nth_') || id.startsWith('gate_'))) continue;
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
    const eastInGeo = new THREE.PlaneGeometry(11.8, 30.2);
    eastInGeo.rotateX(-Math.PI / 2);
    addSurface(eastInGeo, 36.0, 0.55, -11.0, 'indoor');

    const cyInGeo = new THREE.PlaneGeometry(24.4, 9.6);
    cyInGeo.rotateX(-Math.PI / 2);
    addSurface(cyInGeo, -33.0, 0.45, 39.5, 'indoor');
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
