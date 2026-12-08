import * as THREE from 'three';

/**
 * Single Source of Truth for Campus Spatial Registry (Modern 2026 <-> Ming Jiajing 1541)
 * Drives: 3D walkable heights, collision bounds, dynamic z=48 gate closure,
 * ~48-node sparse waypoint A* navigation graph, 17 primary spaces, seats, podiums, and 2D live map polygons.
 */

export const CAMPUS_BOUNDS = {
  xMin: -54.5,
  xMax: 54.5,
  zMin: -62.0,
  zMax: 67.5,
};

// 17 First-Class Enterable Spaces (9 Modern + 8 Ancient)
export const CAMPUS_SPACES = {
  modern: [
    {
      id: 'mod_street_pickup',
      name: '干将东路接送区',
      shortName: '门外接送区',
      era: 'modern',
      indoor: false,
      color: '#5b6c82',
      rect: { xMin: -50, xMax: 50, zMin: 49.2, zMax: 65.5 },
      camPos: [16, 10.5, 69],
      camTarget: [0, 1.8, 54],
      walkTarget: [0, 55.0],
      subtitle: '干将东路校门外 · 非机动车护学停放带',
      description: '早入校(07:40)与放学(17:00)高峰期，家长骑电动车有序停放于护学区挥手接娃，护学岗教师在南门引导。',
    },
    {
      id: 'mod_south_gate',
      name: '南校门与护学岗',
      shortName: '南校门',
      era: 'modern',
      indoor: false,
      color: '#6e7c8c',
      rect: { xMin: -14, xMax: 14, zMin: 45.2, zMax: 49.2 },
      camPos: [12, 8.2, 60],
      camTarget: [0, 3.0, 48.0],
      walkTarget: [0, 45.8],
      subtitle: 'z=48 围墙闭环 · 电动伸缩铁艺门与门卫室',
      description: '南校门与东西白墙黛瓦透景围墙在 z=48m 处闭环衔接，配备随作息自动开合的电动伸缩门与保安值班亭。',
    },
    {
      id: 'mod_lingxing_plaza',
      name: '棂星广场与银杏休闲带',
      shortName: '棂星广场',
      era: 'modern',
      indoor: false,
      color: '#8f9688',
      rect: { xMin: -25, xMax: 25, zMin: 26.0, zMax: 45.0 },
      camPos: [18, 11.5, 43],
      camTarget: [0, 2.4, 32],
      walkTarget: [0, 34.0],
      subtitle: '南门内礼仪广场 · 古银杏与宣传栏',
      description: '入校主广场，两侧绿地长椅环绕，古今一脉的青石板中轴大道由此直通泮桥。',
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
      subtitle: '半月学海 · 锦鲤与金杏浮波',
      description: '明代“入泮”古池保存至今，石拱泮桥横跨碧波，学生每日上下学步过此桥。',
    },
    {
      id: 'mod_dacheng_inside',
      name: '大成殿 · 平江校史馆室内',
      shortName: '大成殿(校史馆)',
      era: 'modern',
      indoor: true,
      color: '#a34a3a',
      rect: { xMin: -14.5, xMax: 14.5, zMin: -30.5, zMax: -17.0 },
      camPos: [0, 3.1, -20.5],
      camTarget: [0, 2.6, -28.0],
      walkTarget: [0, -19.2],
      subtitle: '苏州市文物保护单位 · 暗栗木构与校史展陈',
      description: '敞开朱漆正门可步入殿内，金砖墁地、高柱梁架与校史展柜、研学长桌共同讲述八百年长洲文脉。',
    },
    {
      id: 'mod_library_inside',
      name: '东翼 · 平江书院阅览大厅',
      shortName: '平江书院',
      era: 'modern',
      indoor: true,
      color: '#3f768c',
      rect: { xMin: 30.0, xMax: 40.5, zMin: -25.0, zMax: 3.0 },
      camPos: [31.6, 2.4, -11.0],
      camTarget: [38.8, 2.0, -11.0],
      walkTarget: [33.4, -11.0],
      subtitle: '校园东翼一楼 · 橡木阅览长桌与书香长廊',
      description: '东翼一楼敞开为平江书院阅览大厅，窗外百年银杏金叶映窗，可入座静读或接管书院教师导读。',
    },
    {
      id: 'mod_classroom_inside',
      name: '西翼 · 长元学斋智慧教室',
      shortName: '长元学斋',
      era: 'modern',
      indoor: true,
      color: '#466f9a',
      rect: { xMin: -40.5, xMax: -30.0, zMin: -25.0, zMax: 3.0 },
      camPos: [-31.6, 2.4, -11.0],
      camTarget: [-38.8, 2.0, -11.0],
      walkTarget: [-33.4, -11.0],
      subtitle: '校园西翼一楼 · 十二席智慧课桌与讲台',
      description: '西翼智慧教室内设黑板、讲台与 12 套课桌椅；09:00 上课铃响全员入座，接管教师可开讲互动。',
    },
    {
      id: 'mod_courtyard',
      name: '东西古银杏庭院与月台',
      shortName: '银杏庭院',
      era: 'modern',
      indoor: false,
      color: '#c29934',
      rect: { xMin: -24, xMax: 24, zMin: -34.0, zMax: 9.0 },
      camPos: [18, 12.0, 6],
      camTarget: [0, 5.2, -18],
      walkTarget: [0, -9.5],
      subtitle: '十八棵百年古银杏 · 大成殿丹陛月台',
      description: '十八棵百年古银杏环列大成殿四周，金叶满地，月台前常开展古城文化实地微课。',
    },
    {
      id: 'mod_sports_field',
      name: '北侧行健空间操场',
      shortName: '行健操场',
      era: 'modern',
      indoor: false,
      color: '#4c8248',
      rect: { xMin: -42, xMax: 46, zMin: -59.5, zMax: -37.0 },
      camPos: [-24, 16.5, -23],
      camTarget: [4, 2.2, -49],
      walkTarget: [-10, -49.0],
      subtitle: '塑胶跑道 · 足球绿茵 · 蓝绿篮球场 · 升旗台',
      description: '大课间(10:15)田径与篮球热火朝天；正式上课(09:00)则彻底清空肃静，呈现真实校园节律。',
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
      rect: { xMin: -46, xMax: 46, zMin: 52.4, zMax: 65.5 },
      camPos: [16, 10, 68],
      camTarget: [0, 2.8, 51.5],
      walkTarget: [0, 56.5],
      subtitle: '明嘉靖二十年(1541) · 长洲县学前石板古街',
      description: '照壁万仞宫墙南侧的新学前石板街，辰时生员赴学、申末散学时家仆提灯迎候。',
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
      id: 'anc_mingluntang',
      name: '明伦堂室内（讲坛与洪武卧碑）',
      shortName: '明伦堂',
      era: 'ancient',
      indoor: true,
      color: '#7e5233',
      rect: { xMin: -10.5, xMax: 10.5, zMin: -53.2, zMax: -44.2 },
      camPos: [0, 2.4, -45.6],
      camTarget: [1.2, 2.1, -52.0],
      walkTarget: [0, -46.8],
      subtitle: '县学讲学正堂 · 十二书案与明太祖洪武卧碑',
      description: '巳时(09:00)韩训导登坛授经，十二张书案座无虚席，东壁恭立明太祖洪武卧碑。',
    },
  ],
};

// All Interactive Seats (shared by AI schedule seating & Player click-to-sit!)
export const INTERACTIVE_SEATS = {
  modern: [
    // 12 Changyuan Classroom desks (West Wing, facing -X blackboard)
    ...(() => {
      const list = [];
      const rowXs = [-36.4, -34.6, -32.8];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const dz = -11.0 - (-6.0 + c * 4.0);
          list.push({
            id: `seat_cls_${r}_${c}`,
            room: 'classroom',
            label: `长元教室 ${r + 1}排${c + 1}座`,
            era: 'modern',
            x: rowXs[r] + 0.54,
            z: dz,
            approachX: rowXs[r] + 1.15,
            approachZ: dz,
            yaw: -Math.PI / 2,
            seatDrop: 0.24,
            quote: '入座长元学斋智慧课桌，面向黑板与老师讲台，窗外即是百年银杏。',
          });
        }
      }
      return list;
    })(),
    // 6 Pingjiang Academy Library reading seats (East Wing)
    { id: 'seat_lib_0', room: 'library', label: '平江书院北桌西席', era: 'modern', x: 35.2, z: -19.0, approachX: 34.0, approachZ: -19.0, yaw: 0, seatDrop: 0.24, quote: '落座平江书院橡木阅览桌，品读苏州地方志与名贤诗文。' },
    { id: 'seat_lib_1', room: 'library', label: '平江书院北桌东席', era: 'modern', x: 35.2, z: -17.4, approachX: 34.0, approachZ: -17.4, yaw: Math.PI, seatDrop: 0.24, quote: '在书院木香与暖灯下细读《吴门画派与文徵明》。' },
    { id: 'seat_lib_2', room: 'library', label: '平江书院中桌北席', era: 'modern', x: 35.6, z: -11.8, approachX: 34.2, approachZ: -11.8, yaw: 0, seatDrop: 0.24, quote: '坐于阅览大厅中央，遥望窗外大成殿飞檐。' },
    { id: 'seat_lib_3', room: 'library', label: '平江书院中桌南席', era: 'modern', x: 35.6, z: -10.2, approachX: 34.2, approachZ: -10.2, yaw: Math.PI, seatDrop: 0.24, quote: '静心研读，感受书香校园氛围。' },
    { id: 'seat_lib_4', room: 'library', label: '平江书院南桌北席', era: 'modern', x: 35.2, z: -4.6, approachX: 34.0, approachZ: -4.6, yaw: 0, seatDrop: 0.24, quote: '平江书院南侧阅览长凳，光线通透明亮。' },
    { id: 'seat_lib_5', room: 'library', label: '平江书院南桌南席', era: 'modern', x: 35.2, z: -3.0, approachX: 34.0, approachZ: -3.0, yaw: Math.PI, seatDrop: 0.24, quote: '落座书院阅览长凳，随时起身漫步风雨连廊。' },
    // 4 Dacheng Hall Museum reading benches
    { id: 'seat_mus_0', room: 'museum', label: '校史馆前桌左席', era: 'modern', x: -0.9, z: -21.0, approachX: -0.9, approachZ: -20.1, yaw: Math.PI, seatDrop: 0.24, quote: '在大成殿平江校史馆长桌前歇脚，细览八百年文脉图谱。' },
    { id: 'seat_mus_1', room: 'museum', label: '校史馆前桌右席', era: 'modern', x: 0.9, z: -21.0, approachX: 0.9, approachZ: -20.1, yaw: Math.PI, seatDrop: 0.24, quote: '仰望大成殿重檐梁架，研读长洲县学史料。' },
    { id: 'seat_mus_2', room: 'museum', label: '校史馆后桌左席', era: 'modern', x: -0.9, z: -24.8, approachX: -0.9, approachZ: -23.8, yaw: Math.PI, seatDrop: 0.24, quote: '身处古建正殿深处，近距离欣赏文物展柜。' },
    { id: 'seat_mus_3', room: 'museum', label: '校史馆后桌右席', era: 'modern', x: 0.9, z: -24.8, approachX: 0.9, approachZ: -23.8, yaw: Math.PI, seatDrop: 0.24, quote: '细读长洲县学迁建今址与文徵明生平展板。' },
    // 2 Outdoor Plaza benches
    { id: 'seat_bench_w', room: 'plaza', label: '棂星广场西长椅', era: 'modern', x: -14.2, z: 31.2, approachX: -13.6, approachZ: 30.3, yaw: 0.5, seatDrop: 0.25, quote: '坐于棂星广场木质长椅，近赏泮池碧波与百年银杏秋光。' },
    { id: 'seat_bench_e', room: 'plaza', label: '棂星广场东长椅', era: 'modern', x: 14.2, z: 31.2, approachX: 13.6, approachZ: 30.3, yaw: -0.5, seatDrop: 0.25, quote: '沐浴秋阳，听微风拂过银杏金叶。' },
  ],
  ancient: [
    // 12 Mingluntang Scholar Desks (facing North -Z toward Dais & Hongwu Wobei)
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
    // 4 Xianshimiao Ritual Cushions
    { id: 'seat_xs_0', room: 'xianshimiao', label: '先师庙左前蒲团', era: 'ancient', x: -1.8, z: -24.2, approachX: -1.8, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '端坐大成殿朱漆蒲团，仰瞻「至圣先师孔子神位」与编钟编磬。' },
    { id: 'seat_xs_1', room: 'xianshimiao', label: '先师庙中前蒲团', era: 'ancient', x: 0.0, z: -24.2, approachX: 0.0, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '面向先师木主神龛，感受明嘉靖正祀典庄严气象。' },
    { id: 'seat_xs_2', room: 'xianshimiao', label: '先师庙右前蒲团', era: 'ancient', x: 1.8, z: -24.2, approachX: 1.8, approachZ: -23.3, yaw: Math.PI, seatDrop: 0.34, quote: '静坐先师庙正殿，体悟吴门儒学礼乐传统。' },
    { id: 'seat_xs_3', room: 'xianshimiao', label: '先师庙中后蒲团', era: 'ancient', x: 0.0, z: -22.4, approachX: 0.0, approachZ: -21.5, yaw: Math.PI, seatDrop: 0.34, quote: '于先师庙内静坐思齐，窗外银杏金叶映窗。' },
    // 2 Ancient Courtyard Scholar Desks
    { id: 'seat_cy_w', room: 'courtyard', label: '西银杏庭院读经案', era: 'ancient', x: -18.5, z: -19.5, approachX: -17.8, approachZ: -19.5, yaw: -Math.PI / 2, seatDrop: 0.25, quote: '于百年古银杏下依案静读，金叶落肩，吴门文风扑面。' },
    { id: 'seat_cy_e', room: 'courtyard', label: '东银杏庭院读经案', era: 'ancient', x: 18.5, z: -19.5, approachX: 17.8, approachZ: -19.5, yaw: Math.PI / 2, seatDrop: 0.25, quote: '东院古杏下展卷临帖，与同窗切磋经义。' },
  ],
};

// Teacher Podiums & Duty Anchors
export const PODIUMS = {
  modern: [
    { id: 'pod_classroom', room: 'classroom', label: '长元学斋智慧讲台', x: -38.4, z: -11.0, yaw: Math.PI / 2 },
    { id: 'pod_library', room: 'library', label: '平江书院导读台', x: 38.0, z: -11.0, yaw: -Math.PI / 2 },
    { id: 'pod_museum', room: 'museum', label: '大成殿校史馆讲台', x: 0.0, z: -27.0, yaw: 0 },
    { id: 'pod_yuetai', room: 'yuetai', label: '大成殿月台户外讲坛', x: 0.0, z: -13.2, yaw: 0 },
    { id: 'pod_gate_guard', room: 'gate', label: '南校门护学值守岗', x: 3.4, z: 49.4, yaw: 0 },
  ],
  ancient: [
    { id: 'pod_mingluntang', room: 'mingluntang', label: '明伦堂掌教讲坛', x: 0.0, z: -50.6, yaw: 0 },
    { id: 'pod_xianshimiao', room: 'xianshimiao', label: '先师庙主祭位', x: 0.0, z: -25.8, yaw: Math.PI },
    { id: 'pod_yuetai_anc', room: 'yuetai', label: '大成殿月台训示位', x: 0.0, z: -13.2, yaw: 0 },
    { id: 'pod_east_cloister', room: 'cloister_e', label: '东庑讲席', x: 25.0, z: -15.0, yaw: -Math.PI / 2 },
    { id: 'pod_west_cloister', room: 'cloister_w', label: '西庑讲席', x: -25.0, z: -15.0, yaw: Math.PI / 2 },
  ],
};

// E-Bike Parking Slots along Ganjiang East Road non-motorized zone (z = 51.2..58.5, both flanks of gate)
export const EBIKE_PARKING_SLOTS = [
  // West row 1 & 2 (facing slightly angled toward street / gate)
  [-24.5, 52.0, 0.2], [-21.8, 52.0, 0.15], [-19.1, 52.0, 0.1], [-16.4, 52.0, 0.2], [-13.7, 52.0, 0.1], [-11.0, 52.0, 0.25],
  [-23.2, 57.5, -2.9], [-20.2, 57.5, -3.0], [-17.2, 57.5, -2.85], [-14.2, 57.5, -3.05], [-11.2, 57.5, -2.95], [-8.2, 57.5, -2.8],
  // East row 1 & 2
  [11.0, 52.0, -0.2], [13.7, 52.0, -0.15], [16.4, 52.0, -0.1], [19.1, 52.0, -0.22], [21.8, 52.0, -0.12], [24.5, 52.0, -0.2],
  [8.2, 57.5, 2.85], [11.2, 57.5, 3.0], [14.2, 57.5, 2.9], [17.2, 57.5, 3.05], [20.2, 57.5, 2.95], [23.2, 57.5, 2.8],
];

// Calisthenics 6x4 Morning/Recess Formation on North Sports Field Turf (facing West Flag/Coach Podium at -21.2, -49.0)
export const CALISTHENICS_FORMATION = (() => {
  const list = [];
  for (let col = 0; col < 6; col++) {
    for (let row = 0; row < 4; row++) {
      list.push({
        x: -17.5 + col * 2.4,
        z: -52.8 + row * 2.5,
        yaw: -Math.PI / 2,
      });
    }
  }
  return list;
})();

// Flag-Raising Ceremony Formation (facing Flag Podium at -35.5, -49.0)
export const FLAG_RAISING_FORMATION = (() => {
  const list = [];
  for (let col = 0; col < 6; col++) {
    for (let row = 0; row < 4; row++) {
      list.push({
        x: -29.5 + col * 2.3,
        z: -52.8 + row * 2.5,
        yaw: -Math.PI / 2,
      });
    }
  }
  return list;
})();

// Dynamic Gate & E-Bike Collision State (synchronized with DigitalTwinEngine)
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
// SPARSE WAYPOINT GRAPH (~48 nodes) — O(1) sub-millisecond A* for 80 actors!
// =========================================================================
const WAYPOINT_NODES = {
  // Street & South Gate (Ganjiang East Road / Xinxueqian Street)
  st_w:     { x: -24.0, z: 54.8 },
  st_w2:    { x: -12.0, z: 54.8 },
  st_c:     { x: 0.0,   z: 54.8 },
  st_e2:    { x: 12.0,  z: 54.8 },
  st_e:     { x: 24.0,  z: 54.8 },
  st_sw:    { x: -14.0, z: 61.5 },
  st_sc:    { x: 0.0,   z: 61.5 },
  st_se:    { x: 14.0,  z: 61.5 },
  gate_out: { x: 0.0,   z: 50.4 },
  gate_in:  { x: 0.0,   z: 45.2 },
  // Ancient bypass around Wanren Gongqiang (z = 51.5, |x| < 9.2)
  anc_w_out:{ x: -11.5, z: 51.5 },
  anc_e_out:{ x: 11.5,  z: 51.5 },

  // Lingxing Plaza
  plaza_s:  { x: 0.0,   z: 39.0 },
  plaza_w:  { x: -14.0, z: 34.0 },
  plaza_c:  { x: 0.0,   z: 32.0 },
  plaza_e:  { x: 14.0,  z: 34.0 },

  // Panchi Bridge & Pond Bypasses
  br_s:     { x: 0.0,   z: 26.2 },
  br_mid:   { x: 0.0,   z: 19.5 },
  br_n:     { x: 0.0,   z: 12.6 },
  pond_ws:  { x: -13.5, z: 25.5 },
  pond_wn:  { x: -13.5, z: 11.5 },
  pond_es:  { x: 13.5,  z: 25.5 },
  pond_en:  { x: 13.5,  z: 11.5 },

  // Dacheng Gate & South Courtyard
  dgate_c:  { x: 0.0,   z: 5.5 },
  cy_s:     { x: 0.0,   z: -1.5 },
  cy_sw:    { x: -18.5, z: 1.0 },
  cy_se:    { x: 18.5,  z: 1.0 },

  // Yuetai Terrace & Dacheng Hall Interior
  yt_foot:  { x: 0.0,   z: -3.2 },
  yt_top:   { x: 0.0,   z: -7.5 },
  yt_c:     { x: 0.0,   z: -13.2 },
  yt_w:     { x: -14.0, z: -11.8 },
  yt_e:     { x: 14.0,  z: -11.8 },
  yt_w_out: { x: -20.8, z: -11.8 },
  yt_e_out: { x: 20.8,  z: -11.8 },
  dc_door:  { x: 0.0,   z: -17.2 },
  dc_in_c:  { x: 0.0,   z: -21.5 },
  dc_in_w:  { x: -5.8,  z: -23.0 },
  dc_in_e:  { x: 5.8,   z: -23.0 },

  // West Wing (Changyuan Classroom) & West Cloister
  w_corr:   { x: -27.2, z: -11.0 },
  w_door:   { x: -30.8, z: -11.0 },
  w_in_c:   { x: -34.2, z: -11.0 },
  w_in_n:   { x: -34.2, z: -17.5 },
  w_in_s:   { x: -34.2, z: -4.5 },
  cl_w_in:  { x: -25.2, z: -15.0 },

  // East Wing (Pingjiang Library) & East Cloister
  e_corr:   { x: 27.2,  z: -11.0 },
  e_door:   { x: 30.8,  z: -11.0 },
  e_in_c:   { x: 34.2,  z: -11.0 },
  e_in_n:   { x: 34.2,  z: -17.5 },
  e_in_s:   { x: 34.2,  z: -4.5 },
  cl_e_in:  { x: 25.2,  z: -15.0 },

  // North Courtyard, Mingluntang & Sports Field
  cy_nw:    { x: -20.5, z: -34.5 },
  cy_ne:    { x: 20.5,  z: -34.5 },
  north_c:  { x: 0.0,   z: -37.5 },
  ml_foot:  { x: 0.0,   z: -40.0 },
  ml_door:  { x: 0.0,   z: -44.8 },
  ml_in_c:  { x: 0.0,   z: -47.2 },
  ml_in_w:  { x: -5.5,  z: -47.2 },
  ml_in_e:  { x: 5.5,   z: -47.2 },
  sp_w:     { x: -24.0, z: -49.0 },
  sp_c:     { x: -8.0,  z: -49.0 },
  sp_e:     { x: 14.0,  z: -49.0 },
  sp_bb:    { x: 35.5,  z: -49.0 },
};

// [nodeA, nodeB, options?: { era?: 'modern'|'ancient', gate?: true }]
const WAYPOINT_EDGES = [
  // Street sidewalk network
  ['st_w', 'st_w2'], ['st_w2', 'st_c'], ['st_c', 'st_e2'], ['st_e2', 'st_e'],
  ['st_w', 'st_sw'], ['st_sw', 'st_sc'], ['st_sc', 'st_se'], ['st_se', 'st_e'],
  ['st_c', 'st_sc'], ['st_w2', 'st_sw'], ['st_e2', 'st_se'],
  // Modern South Gate crossing (dynamic motorized gate!)
  ['st_c', 'gate_out', { era: 'modern' }],
  ['st_w2', 'gate_out', { era: 'modern' }],
  ['st_e2', 'gate_out', { era: 'modern' }],
  ['gate_out', 'gate_in', { era: 'modern', gate: true }],
  ['gate_in', 'plaza_s', { era: 'modern' }],
  // Ancient Screen Wall bypass (open flanking avenues around Wanren Gongqiang)
  ['st_w2', 'anc_w_out', { era: 'ancient' }],
  ['st_e2', 'anc_e_out', { era: 'ancient' }],
  ['anc_w_out', 'plaza_s', { era: 'ancient' }],
  ['anc_e_out', 'plaza_s', { era: 'ancient' }],
  ['anc_w_out', 'plaza_w', { era: 'ancient' }],
  ['anc_e_out', 'plaza_e', { era: 'ancient' }],

  // Plaza -> Bridge & Pond Bypasses
  ['plaza_s', 'plaza_c'], ['plaza_s', 'plaza_w'], ['plaza_s', 'plaza_e'],
  ['plaza_w', 'plaza_c'], ['plaza_e', 'plaza_c'],
  ['plaza_c', 'br_s'], ['br_s', 'br_mid'], ['br_mid', 'br_n'],
  ['plaza_w', 'pond_ws'], ['pond_ws', 'pond_wn'], ['pond_wn', 'cy_sw'],
  ['plaza_e', 'pond_es'], ['pond_es', 'pond_en'], ['pond_en', 'cy_se'],

  // Bridge North -> Dacheng Gate -> Courtyard
  ['br_n', 'dgate_c'], ['dgate_c', 'cy_s'],
  ['pond_wn', 'dgate_c', { era: 'modern' }], ['pond_en', 'dgate_c', { era: 'modern' }],
  ['cy_s', 'cy_sw'], ['cy_s', 'cy_se'],

  // Yuetai & Dacheng Hall
  ['cy_s', 'yt_foot'], ['yt_foot', 'yt_top'], ['yt_top', 'yt_c'],
  ['yt_top', 'yt_w'], ['yt_top', 'yt_e'], ['yt_c', 'yt_w'], ['yt_c', 'yt_e'],
  ['yt_w', 'yt_w_out'], ['yt_e', 'yt_e_out'],
  ['yt_c', 'dc_door'], ['dc_door', 'dc_in_c'], ['dc_in_c', 'dc_in_w'], ['dc_in_c', 'dc_in_e'],

  // West Courtyard <-> West Wing (Modern) / West Cloister (Ancient)
  ['cy_sw', 'yt_w_out'], ['yt_w_out', 'cy_nw'],
  ['yt_w_out', 'w_corr', { era: 'modern' }],
  ['cy_sw', 'w_corr', { era: 'modern' }],
  ['w_corr', 'w_door', { era: 'modern' }],
  ['w_door', 'w_in_c', { era: 'modern' }],
  ['w_in_c', 'w_in_n', { era: 'modern' }],
  ['w_in_c', 'w_in_s', { era: 'modern' }],
  ['yt_w_out', 'cl_w_in', { era: 'ancient' }],

  // East Courtyard <-> East Wing (Modern) / East Cloister (Ancient)
  ['cy_se', 'yt_e_out'], ['yt_e_out', 'cy_ne'],
  ['yt_e_out', 'e_corr', { era: 'modern' }],
  ['cy_se', 'e_corr', { era: 'modern' }],
  ['e_corr', 'e_door', { era: 'modern' }],
  ['e_door', 'e_in_c', { era: 'modern' }],
  ['e_in_c', 'e_in_n', { era: 'modern' }],
  ['e_in_c', 'e_in_s', { era: 'modern' }],
  ['yt_e_out', 'cl_e_in', { era: 'ancient' }],

  // North Bypass -> Mingluntang (Ancient) / Sports Field (Modern)
  ['cy_nw', 'north_c'], ['cy_ne', 'north_c'],
  ['north_c', 'ml_foot', { era: 'ancient' }],
  ['ml_foot', 'ml_door', { era: 'ancient' }],
  ['ml_door', 'ml_in_c', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_w', { era: 'ancient' }],
  ['ml_in_c', 'ml_in_e', { era: 'ancient' }],
  ['cy_nw', 'sp_w', { era: 'modern' }],
  ['north_c', 'sp_c', { era: 'modern' }],
  ['north_c', 'sp_e', { era: 'modern' }],
  ['cy_ne', 'sp_e', { era: 'modern' }],
  ['sp_w', 'sp_c', { era: 'modern' }],
  ['sp_c', 'sp_e', { era: 'modern' }],
  ['sp_e', 'sp_bb', { era: 'modern' }],
  ['cy_ne', 'sp_bb', { era: 'modern' }],
];

// Build fast adjacency lookup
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

// =========================================================================
// UNIFIED STATIC & DYNAMIC OBSTACLE SPATIAL HASH GRID (4m x 4m cells)
// =========================================================================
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
  // 18 Ancient Ginkgo Tree Rings
  ...([
    [-20.5, -10.5], [20.5, -10.5], [-21.0, -21.5], [21.0, -21.5],
    [-20.5, -31.0], [20.5, -31.0], [-13.5, -35.5], [13.5, -35.5],
    [-14.5, 12.5], [14.5, 12.5], [-16.0, 23.5], [18.8, 24.5],
    [-24.0, 28.0], [24.0, 28.0], [-18.0, 41.5], [18.0, 41.5],
    [-45.0, 18.0], [45.0, 18.0],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 1.32 }))),

  // Dacheng Hall Exterior Front & Side Columns (y_forma=-2.2 -> z=-15.8; side y_forma=1.5,5.25,9.0 -> z=-19.5,-23.25,-27.0)
  ...([-15.0, -11.0, -6.8, -2.6, 2.6, 6.8, 11.0, 15.0].map((x) => ({ type: 'circle', x, z: -15.8, r: 0.42 }))),
  ...([-19.5, -23.25, -27.0].flatMap((z) => [
    { type: 'circle', x: -15.0, z, r: 0.40 },
    { type: 'circle', x: 15.0, z, r: 0.40 },
  ])),
  // Dacheng Hall Interior 8 Gold Pillars
  ...([-11.0, -6.8, 6.8, 11.0].flatMap((x) => [
    { type: 'circle', x, z: -20.2, r: 0.40 },
    { type: 'circle', x, z: -26.2, r: 0.40 },
  ])),

  // Taihu Rocks & Bamboo Clumps
  ...([[-19.2, -6.5], [19.2, -6.5], [-14.0, 27.0], [14.0, 27.0]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.88 }))),
  ...([[-23.5, -5.0], [23.5, -5.0], [-23.5, -29.0], [23.5, -29.0], [-25.0, 22.0], [25.0, 22.0]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.62 }))),
];

const MODERN_OBSTACLES = [
  ...SHARED_OBSTACLES,
  // South Gate Security Lodge & Guard Sign & Bollards
  { type: 'aabb', xMin: -10.3, xMax: -6.9, zMin: 45.0, zMax: 47.8 },
  { type: 'circle', x: 7.2, z: 50.2, r: 0.25 },
  ...([-5.2, -3.8, 3.8, 5.2].map((x) => ({ type: 'circle', x, z: 50.4, r: 0.20 }))),
  // Modern Campus Lamps & Info Boards
  ...([
    [-6.2, 29.0], [6.2, 29.0], [-6.2, 41.0], [6.2, 41.0],
    [-23.5, -2.0], [23.5, -2.0], [-23.5, -24.0], [23.5, -24.0],
    [-16.0, -35.0], [16.0, -35.0],
    [-26.0, 59.8], [-10.0, 59.8], [10.0, 59.8], [26.0, 59.8],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 0.26 }))),
  { type: 'aabb', xMin: -13.5, xMax: -10.5, zMin: 41.6, zMax: 42.4 },
  { type: 'aabb', xMin: 10.5, xMax: 13.5, zMin: 41.6, zMax: 42.4 },
  // Heritage Stele & Courtyard Benches
  { type: 'aabb', xMin: -12.4, xMax: -10.6, zMin: -2.3, zMax: -1.3 },
  { type: 'aabb', xMin: -15.35, xMax: -13.65, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_w' },
  { type: 'aabb', xMin: 13.65, xMax: 15.35, zMin: 31.15, zMax: 31.85, seatId: 'seat_bench_e' },
  { type: 'aabb', xMin: -22.85, xMax: -22.15, zMin: 13.6, zMax: 15.4 },
  { type: 'aabb', xMin: 22.15, xMax: 22.85, zMin: 13.6, zMax: 15.4 },
  { type: 'aabb', xMin: -22.85, xMax: -22.15, zMin: -12.9, zMax: -11.1 },
  { type: 'aabb', xMin: 22.15, xMax: 22.85, zMin: -12.9, zMax: -11.1 },
  // North Sports Field Flag Podium & Basketball Hoops
  { type: 'aabb', xMin: -37.8, xMax: -33.2, zMin: -52.3, zMax: -45.7 },
  { type: 'aabb', xMin: 35.9, xMax: 37.1, zMin: -55.7, zMax: -54.4 },
  { type: 'aabb', xMin: 35.9, xMax: 37.1, zMin: -43.6, zMax: -42.3 },

  // Changyuan Classroom Desks (12 desks — tight to desk top so chair behind remains walkable!) + Lectern
  ...([-36.4, -34.6, -32.8].flatMap((rx, r) =>
    [0, 1, 2, 3].map((c) => {
      const dz = -11.0 - (-6.0 + c * 4.0);
      return { type: 'aabb', xMin: rx - 0.28, xMax: rx + 0.28, zMin: dz - 0.56, zMax: dz + 0.56, seatId: `seat_cls_${r}_${c}` };
    })
  )),
  { type: 'aabb', xMin: -38.8, xMax: -37.9, zMin: -10.35, zMax: -9.55 },

  // Pingjiang Library Reading Tables (3 tables) & Back Bookshelves
  { type: 'aabb', xMin: 34.58, xMax: 35.82, zMin: -18.85, zMax: -17.55 },
  { type: 'aabb', xMin: 34.98, xMax: 36.22, zMin: -11.65, zMax: -10.35 },
  { type: 'aabb', xMin: 34.58, xMax: 35.82, zMin: -4.45, zMax: -3.15 },
  { type: 'aabb', xMin: 39.3, xMax: 40.3, zMin: -24.5, zMax: 2.5 },

  // Dacheng Hall Modern Museum: 6 Vitrines, 2 Reading Tables, 2 Rear Exhibition Panels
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
  // Lingxing Gate 4 Pillars & Drums
  ...([-6.2, -2.4, 2.4, 6.2].map((x) => ({ type: 'circle', x, z: 37.0, r: 0.56 }))),
  // Dacheng Gate Interior Columns
  ...([-5.0, -1.8, 1.8, 5.0].flatMap((x) => [
    { type: 'circle', x, z: 8.7, r: 0.34 },
    { type: 'circle', x, z: 2.3, r: 0.34 },
  ])),
  // Yuetai Incense Burner, Ancient Steles, Palace Lanterns, Outdoor Scholar Desks
  { type: 'circle', x: 0.0, z: -10.2, r: 0.86 },
  ...([[-12.5, -1.2], [12.5, -1.2], [-9.2, 32.5], [9.2, 32.5]].map(([x, z]) => ({ type: 'aabb', xMin: x - 0.82, xMax: x + 0.82, zMin: z - 0.48, zMax: z + 0.48 }))),
  ...([
    [-15.0, -7.2], [15.0, -7.2], [-5.5, 11.2], [5.5, 11.2],
    [-5.5, 27.5], [5.5, 27.5], [-8.5, 39.5], [8.5, 39.5], [-8.5, -40.5], [8.5, -40.5],
  ].map(([x, z]) => ({ type: 'circle', x, z, r: 0.28 }))),
  ...([[-19.5, -16.0], [-19.5, -19.5], [19.5, -16.0], [19.5, -19.5]].map(([x, z]) => ({ type: 'circle', x, z, r: 0.68 }))),

  // Dacheng Hall Ancient Xianshimiao: Shrine Dais, Altar Table, Side Altars, Bianzhong & Bianqing Racks
  { type: 'aabb', xMin: -4.2, xMax: 4.2, zMin: -30.2, zMax: -26.35 },
  { type: 'aabb', xMin: -6.8, xMax: -4.4, zMin: -29.2, zMax: -28.0 },
  { type: 'aabb', xMin: 4.4, xMax: 6.8, zMin: -29.2, zMax: -28.0 },
  { type: 'aabb', xMin: -6.4, xMax: -3.6, zMin: -23.45, zMax: -22.95 },
  { type: 'aabb', xMin: 3.6, xMax: 6.4, zMin: -23.45, zMax: -22.95 },

  // Mingluntang Interior: Dais/Screen/Desk, Hongwu Wobei, 12 Scholar Desks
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
  // East & West Cloister Sage Tables (along back wall)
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
  x = Math.max(CAMPUS_BOUNDS.xMin, Math.min(CAMPUS_BOUNDS.xMax, x));
  z = Math.max(CAMPUS_BOUNDS.zMin, Math.min(CAMPUS_BOUNDS.zMax, z));

  // Panchi Pond basin (bridge passable for |x| < 1.48)
  if (z > 14.1 && z < 25.2 && Math.abs(x) >= 1.48) {
    const dx = x;
    const dz = z - 14.5;
    const dist = Math.hypot(dx, dz);
    if (dist < 10.65 && dist > 0.01) {
      x = (dx / dist) * 10.65;
      z = 14.5 + (dz / dist) * 10.65;
    }
  }

  // Yuetai terrace edge balustrade protection (South stair |x|<=3.25 & Side stairs z in [-13.4,-10.2] open)
  if (Math.abs(x) > 3.25) {
    ({ x, z } = clampWallSegment(x, z, -17.3, -3.25, -6.9, -6.0));
    ({ x, z } = clampWallSegment(x, z, 3.25, 17.3, -6.9, -6.0));
  }
  ({ x, z } = clampWallSegment(x, z, -17.5, -16.7, -32.6, -13.4));
  ({ x, z } = clampWallSegment(x, z, -17.5, -16.7, -10.2, -6.0));
  ({ x, z } = clampWallSegment(x, z, 16.7, 17.5, -32.6, -13.4));
  ({ x, z } = clampWallSegment(x, z, 16.7, 17.5, -10.2, -6.0));

  // Dacheng Hall Hollow Walls with Open Central Doorway (x in [-1.65, 1.65])
  ({ x, z } = clampWallSegment(x, z, -15.1, -14.2, -31.0, -16.8));
  ({ x, z } = clampWallSegment(x, z, 14.2, 15.1, -31.0, -16.8));
  ({ x, z } = clampWallSegment(x, z, -15.1, 15.1, -31.0, -30.1));
  ({ x, z } = clampWallSegment(x, z, -15.0, -1.65, -17.6, -16.8));
  ({ x, z } = clampWallSegment(x, z, 1.65, 15.0, -17.6, -16.8));

  if (era === 'modern') {
    // East & West Academic Wings (open doorways at z in [-12.9, -9.1])
    ({ x, z } = clampWallSegment(x, z, 40.0, 41.2, -25.6, 3.6));
    ({ x, z } = clampWallSegment(x, z, 29.5, 41.2, -25.8, -24.8));
    ({ x, z } = clampWallSegment(x, z, 29.5, 41.2, 2.8, 3.8));
    ({ x, z } = clampWallSegment(x, z, 29.5, 30.6, -25.4, -12.9));
    ({ x, z } = clampWallSegment(x, z, 29.5, 30.6, -9.1, 3.4));

    ({ x, z } = clampWallSegment(x, z, -41.2, -40.0, -25.6, 3.6));
    ({ x, z } = clampWallSegment(x, z, -41.2, -29.5, -25.8, -24.8));
    ({ x, z } = clampWallSegment(x, z, -41.2, -29.5, 2.8, 3.8));
    ({ x, z } = clampWallSegment(x, z, -30.6, -29.5, -25.4, -12.9));
    ({ x, z } = clampWallSegment(x, z, -30.6, -29.5, -9.1, 3.4));

    // Seamless z=48.0 Modern South Perimeter Wall + Gate Piers (|x| >= 4.65)
    ({ x, z } = clampWallSegment(x, z, -56.0, -4.65, 47.2, 48.8));
    ({ x, z } = clampWallSegment(x, z, 4.65, 56.0, 47.2, 48.8));

    // Dynamic Motorized South Gate Leaf (blocks central opening when closed)
    if (!southGateOpen && !ignoreGateLock) {
      ({ x, z } = clampWallSegment(x, z, -4.8, 4.8, 47.3, 48.7));
    }
  } else {
    // Ancient Dacheng Gate wings & Screen Wall
    ({ x, z } = clampWallSegment(x, z, -8.8, -1.65, 4.9, 6.1));
    ({ x, z } = clampWallSegment(x, z, 1.65, 8.8, 4.9, 6.1));
    ({ x, z } = clampWallSegment(x, z, -9.2, 9.2, 50.8, 52.2));

    // Ancient East & West Cloisters — OPEN WALKABLE CORRIDORS! Only thin back/end walls block!
    ({ x, z } = clampWallSegment(x, z, 27.3, 28.4, -27.4, -2.6));
    ({ x, z } = clampWallSegment(x, z, 23.0, 28.4, -27.4, -26.5));
    ({ x, z } = clampWallSegment(x, z, 23.0, 28.4, -3.5, -2.6));
    ({ x, z } = clampWallSegment(x, z, -28.4, -27.3, -27.4, -2.6));
    ({ x, z } = clampWallSegment(x, z, -28.4, -23.0, -27.4, -26.5));
    ({ x, z } = clampWallSegment(x, z, -28.4, -23.0, -3.5, -2.6));

    // Ancient Mingluntang Hollow Walls (open x in [-1.65, 1.65] at z = -44.95)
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

    // Dynamic parked e-bikes outside South Gate
    if (era === 'modern' && z > 49.5 && activeEbikeCollisionCount > 0) {
      for (let i = 0; i < activeEbikeCollisionCount; i++) {
        const eb = EBIKE_OBSTACLES[i];
        ({ x, z } = pushCircleOutOfAabb(x, z, radius, eb.xMin, eb.xMax, eb.zMin, eb.zMax));
      }
    }
  }

  return { x, z };
}

/**
 * Predictive Cone Tangential Steering + Hard Minimum Separation against ALL active actors
 * (walking, standing, waving, sitting, and player-controlled characters).
 */
export function resolveActorAvoidance(selfX, selfZ, desiredVx, desiredVz, selfId, allActors, opts = {}) {
  const minCenterDist = opts.minDist ?? 0.68;
  const lookAhead = opts.lookAhead ?? 2.2;
  const isMoving = Math.hypot(desiredVx, desiredVz) > 0.05;

  let vx = desiredVx;
  let vz = desiredVz;
  let pushX = 0;
  let pushZ = 0;
  const yieldTargets = [];

  for (let i = 0; i < allActors.length; i++) {
    const other = allActors[i];
    if (!other || other.id === selfId) continue;
    if (other.rig?.root && !other.rig.root.visible) continue;

    const opos = other.rig ? other.rig.root.position : other.position;
    if (!opos) continue;

    const dx = selfX - opos.x;
    const dz = selfZ - opos.z;
    const d2 = dx * dx + dz * dz;
    const otherSit = other.state === 'sit' || !!other.activeSeat;
    const effMin = otherSit ? 0.50 : minCenterDist;

    // 1. Hard minimum separation (prevents body interpenetration!)
    if (d2 < effMin * effMin) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const overlap = (effMin - d) * (otherSit ? 0.9 : 0.55);
        pushX += (dx / d) * overlap;
        pushZ += (dz / d) * overlap;
      } else {
        pushX += 0.28;
      }
    }

    // 2. Predictive forward-cone tangential steering (right-hand passing preference)
    if (isMoving && d2 < lookAhead * lookAhead && d2 > 0.002) {
      const d = Math.sqrt(d2);
      const toOtherX = -dx / d;
      const toOtherZ = -dz / d;
      const dotFwd = desiredVx * toOtherX + desiredVz * toOtherZ;
      if (dotFwd > 0.22) {
        // Other actor is ahead in our walking cone -> steer tangentially around them
        const cross = desiredVx * toOtherZ - desiredVz * toOtherX;
        const sideSign = cross >= 0 ? 1 : -1;
        // Right-hand preference when nearly head-on
        const pref = Math.abs(cross) < 0.12 ? 1 : sideSign;
        const tangX = -desiredVz * pref;
        const tangZ = desiredVx * pref;
        const urgency = Math.pow(1 - d / lookAhead, 1.35) * (other.controlledByPlayer ? 1.55 : 1.15);
        vx += tangX * urgency + (dx / d) * urgency * 0.35;
        vz += tangZ * urgency + (dz / d) * urgency * 0.35;
      }
    }

    // Notify caller if player/mover is approaching a stationary NPC so they can yield politely
    if (d2 < 2.6 && d2 > 0.15 && !other.path?.length) {
      yieldTargets.push(other);
    }
  }

  const vLen = Math.hypot(vx, vz);
  if (vLen > 0.001 && isMoving) {
    vx /= vLen;
    vz /= vLen;
  }
  return { vx, vz, pushX, pushZ, yieldTargets };
}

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
  // Yuetai terrace & Dacheng Hall interior
  if (Math.abs(x) <= 17.3 && z >= -32.6 && z <= -6.4) {
    return z <= -17.4 && Math.abs(x) <= 14.5 ? 1.28 : 1.25;
  }
  // Yuetai South stairs
  if (Math.abs(x) <= 3.5 && z > -6.4 && z <= -3.5) {
    const t = 1.0 - (z - (-6.4)) / 2.9;
    return Math.max(0.02, Math.min(1.25, t * 1.25));
  }
  // Yuetai Side stairs
  if (Math.abs(x) > 17.3 && Math.abs(x) <= 20.1 && z >= -13.4 && z <= -10.2) {
    const t = 1.0 - (Math.abs(x) - 17.3) / 2.8;
    return Math.max(0.02, Math.min(1.25, t * 1.25));
  }
  // Panchi Bridge arch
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
    // Open East & West Cloister corridor floors & front entry step!
    if (z >= -26.8 && z <= -3.2) {
      const ax = Math.abs(x);
      if (ax >= 22.9 && ax <= 27.6) return 0.42;
      if (ax >= 21.8 && ax < 22.9) return 0.02 + ((ax - 21.8) / 1.1) * 0.40;
    }
  } else {
    if (z >= -26.2 && z <= 4.2) {
      const ax = Math.abs(x);
      if (ax >= 29.2 && ax <= 41.0) return 0.55;
      if (ax >= 26.2 && ax < 29.2) return 0.35 + ((ax - 26.2) / 3.0) * 0.20;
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

// Fast O(1) analytical ground sampling (zero per-frame Raycaster overhead for 80 NPCs!)
const tmpUp = new THREE.Vector3(0, 1, 0);

export function sampleGroundFast(x, z, era = 'modern') {
  const y = analyticalGroundHeight(x, z, era);
  let surfaceType = 'ground';
  if (Math.abs(x) <= 1.7 && z >= 12.6 && z <= 26.2) surfaceType = 'bridge';
  else if (y > 0.35 && isPositionIndoor(x, z, era)) surfaceType = 'indoor';
  else if (y > 0.12) surfaceType = 'terrace';
  return { y, normal: tmpUp, slope: 0, surfaceType };
}

/**
 * Sparse ~48-node Waypoint Graph A* Pathfinding (< 0.01ms per call!)
 * Respects era-specific corridors & dynamic z=48 motorized south gate state.
 */
export function findSparsePath(sx, sz, gx, gz, era = 'modern', { ignoreGateLock = false } = {}) {
  const directDist = Math.hypot(gx - sx, gz - sz);

  // Quick check: if very close inside the same open space without crossing walls/water/gate
  const startSp = getSpaceAt(sx, sz, era);
  const goalSp = getSpaceAt(gx, gz, era);
  if (directDist < 6.5 && startSp && goalSp && startSp.id === goalSp.id && startSp.id !== 'mod_panchi' && startSp.id !== 'anc_panchi') {
    const clamped = resolveWalkCollision(gx, gz, era, ignoreGateLock);
    return [clamped];
  }

  function nearestNode(px, pz) {
    let bestId = null;
    let bestD = Infinity;
    for (const [id, n] of Object.entries(WAYPOINT_NODES)) {
      // Skip nodes belonging exclusively to the other era
      if (era === 'modern' && (id.startsWith('ml_') || id.startsWith('cl_') || id.startsWith('anc_'))) continue;
      if (era === 'ancient' && (id.startsWith('w_') || id.startsWith('e_') || id.startsWith('sp_') || id.startsWith('gate_'))) continue;
      // Don't snap across the z=48 wall in modern era!
      if (era === 'modern' && ((pz > 48.0 && n.z < 48.0) || (pz < 48.0 && n.z > 48.0))) continue;
      // Don't snap through indoor walls when outside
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
      // Drop start node if we are already close or backtracking toward it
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

  // Fallback if gate is locked and target is across the gate
  return [{ x: WAYPOINT_NODES[startId].x, z: WAYPOINT_NODES[startId].z }];
}

// Build clickable walkable ground surfaces for click-to-move raycasting
function buildWalkableMeshesGroup(era) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  const addSurface = (geo, x, y, z, surfaceType) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.userData.surfaceType = surfaceType;
    grp.add(mesh);
  };

  // Full campus + Ganjiang East Road pickup zone ground
  const baseGeo = new THREE.PlaneGeometry(114, 136);
  baseGeo.rotateX(-Math.PI / 2);
  addSurface(baseGeo, 0, 0.02, 2.5, 'ground');

  // Panchi Bridge arch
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

  // Dacheng Yuetai & Indoor floor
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

    // Open East & West Cloister walkable floors
    for (const sign of [-1, 1]) {
      const clGeo = new THREE.PlaneGeometry(5.0, 24.0);
      clGeo.rotateX(-Math.PI / 2);
      addSurface(clGeo, sign * 25.3, 0.42, -15.0, 'indoor');
    }
  } else {
    for (const sign of [-1, 1]) {
      const wingInGeo = new THREE.PlaneGeometry(11.8, 30.2);
      wingInGeo.rotateX(-Math.PI / 2);
      addSurface(wingInGeo, sign * 35.1, 0.55, -11.0, 'indoor');
    }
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
