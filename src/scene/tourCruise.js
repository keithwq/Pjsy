import * as THREE from 'three';

export const TOUR_ROUTES = {
  daily_theater: {
    id: 'daily_theater',
    label: '校园一日时空剧场线',
    duration: 52,
    stops: [
      {
        u: 0.0,
        simMinute: 7 * 60 + 40,
        title: '07:40 早入校 · 干将东路护学迎晨',
        textModern: '清晨 07:40：南校门电动门大开，干将东路停满送学电动车，护学老师引导同学们跨过泮桥步入东西教学区。',
        textAncient: '辰时 07:40：古城新学前街晨光微曦，长洲生员冠服整肃，跨过半月泮桥入泮问学。',
      },
      {
        u: 0.28,
        simMinute: 9 * 60 + 0,
        title: '09:00 正式上课 · 操场清空与课堂实景',
        textModern: '09:00 上课铃响：西侧行健操场彻底清空，同学们步上平江书院隔壁润德楼二楼左手边「六(5)班智慧教室」与「长元学斋」专心研学！',
        textAncient: '巳时 09:00：明伦堂与北端尊经阁传出琅琅书声，生员端坐书案研读经史。',
      },
      {
        u: 0.54,
        simMinute: 10 * 60 + 15,
        title: '10:15 大课间活力 / 午初释奠礼',
        textModern: '10:15 大课间：同学们奔向西侧南北向行健操场红跑道慢跑、篮球场对抗，平江书院阅览大厅书香阵阵。',
        textAncient: '午初 10:15：先师庙内陈设「至圣先师孔子神位」木主与编钟编磬，司礼官率礼生肃行释奠之礼。',
      },
      {
        u: 0.78,
        simMinute: 17 * 60 + 0,
        title: '17:00 放学高峰 · 门外电动车家长接娃',
        textModern: '17:00 放学铃响：各栋教学楼陆续清校，学生成群跨泮桥走出南校门，与干将东路电动车旁挥手的家长汇合回家！',
        textAncient: '申末 17:00：县学散学，生员整理典籍拱手辞师，步出棂星门与万仞宫墙踏上归途。',
      },
    ],
    camPoints: [
      [16, 8.5, 65],
      [0, 4.2, 54],
      [0, 3.8, 30],
      [-24, 20.0, -34],
      [61.4, 4.8, -45.2],
      [57.4, 5.65, -40.3],
      [-22, 18.0, -24],
      [-32, 12.0, -34],
      [-20, 8.0, 32],
      [0, 3.2, -21.0],
      [0, 4.2, -4.0],
      [2.5, 4.0, 20.0],
      [8.5, 6.2, 54.0],
    ],
    lookPoints: [
      [0, 2.4, 50],
      [0, 2.6, 46],
      [0, 2.0, 15],
      [-46.5, 1.5, -34],
      [53.0, 5.4, -40.3],
      [46.9, 5.4, -40.3],
      [-46.5, 1.5, -34],
      [-46.5, 1.5, -38],
      [-42.0, 3.0, 35],
      [0, 3.0, -29.0],
      [0, 3.5, -18.0],
      [0, 1.8, 48.0],
      [-8, 1.5, 53.5],
    ],
  },
  axis: {
    id: 'axis',
    label: '中轴古今穿越全景线',
    duration: 46,
    stops: [
      {
        u: 0.0,
        title: '干将东路与南校门 · 棂星广场',
        textModern: '从干将东路护学接送区穿过南校门电动门禁，步入苏州市平江实验学校四万平方米合院校园。',
        textAncient: '自新学前街绕过万仞宫墙与四柱三间棂星门，步入明嘉靖二十年(1541)迁建的长洲县学。',
      },
      {
        u: 0.20,
        title: '半月泮池与石拱泮桥',
        textModern: '跨过半月形泮池与石拱泮桥，碧波间锦鲤畅游、金杏落叶随波轻漾。',
        textAncient: '“入泮”之地：明代新晋生员身着玉色皂缘襕衫、头戴方巾跨桥入泮宫。',
      },
      {
        u: 0.42,
        title: '步入大成殿室内',
        textModern: '穿过大成殿「德润文光」敞开正门，露明扁作梁架下呈现苏州历史文化名城保护展示馆：纯白弧形玻璃夹层、《又见姑苏繁华梦》大屏与古城实景沙盘。',
        textAncient: '步入先师庙正殿，「至圣先师孔子神位」木主神龛庄严肃穆，编钟编磬分列左右。',
      },
      {
        u: 0.72,
        title: '东区银杏雨棚院落 · 殿后小花园与北区品字三楼',
        textModern: '掠过古银杏林带、平江书院拱门白墙、西沿雨棚、图书馆、润德/11号楼与嘉树双小园，穿览殿后苏式小花园、开阔北院广场与北区品字三楼，远眺200m跑道北端升旗台与西南长元学斋双合院。',
        textAncient: '穿行敞开的东西庑廊道与百年银杏树群，仰望明伦堂、尊经阁与西侧射圃观德亭。',
      },
    ],
    camPoints: [
      [0, 6.0, 62],
      [0, 4.0, 34],
      [2.2, 4.2, 19],
      [0, 3.6, -4],
      [0, 3.1, -16],
      [0, 3.1, -24.0],
      [4.5, 3.1, -22.0],
      [0, 3.8, -14.5],
      [22, 12.0, -14],
      [24, 22.0, -56],
      [-18, 28.0, -24],
      [52, 56.0, 66],
    ],
    lookPoints: [
      [0, 3.2, 46],
      [0, 2.2, 15],
      [0, 2.2, 13],
      [0, 4.5, -18],
      [0, 3.2, -28],
      [0, 3.2, -29.2],
      [-5, 2.8, -26],
      [0, 4.5, -19],
      [56, 4.0, -22],
      [4, 3.0, -76],
      [-46, 2.5, -32],
      [2, 3.0, -22],
    ],
  },
  indoor: {
    id: 'indoor',
    label: '室内研学深度游（含教室/办公室/音乐/校长/体育室）',
    duration: 56,
    stops: [
      {
        u: 0.0,
        title: '大成殿正堂内部',
        textModern: '直入苏州古城保护展示馆，近观纯白二层玻璃夹层、全城实体沙盘、平江与山塘街区模型及《古城肌理》天际线展陈。',
        textAncient: '直入先师庙正殿，近瞻「至圣先师孔子神位」木主、四配十哲与十六枚编钟编磬。',
      },
      {
        u: 0.20,
        title: '长元大报告厅 · 音乐教室与各年级办公室 / 西庑',
        textModern: '步入西南长元学斋两层挑空20排德润大报告厅，再探访长元北楼专业音乐教室（三角钢琴与合唱台）及一至六年级教师办公室。',
        textAncient: '步入敞开的西庑廊道，细赏从祀先贤木主供案与苏式青砖黛瓦。',
      },
      {
        u: 0.48,
        title: '润德楼2F 六(5)班教室与六年级办公室 / 明伦堂卧碑',
        textModern: '步上平江书院隔壁润德楼二楼：左手边是语文王老师主讲的主力「六(5)班」智慧教室，右手边即是语数英三位老师的六年级办公室！',
        textAncient: '步入明伦堂正堂，近距离瞻仰东壁「明太祖洪武卧碑」与十二书案。',
      },
      {
        u: 0.72,
        title: '平江书院阅览大厅 / 东庑长廊',
        textModern: '走进东翼南厅平江书院阅览大厅，橡木长桌、典籍书墙伴着窗外古银杏金色秋光。',
        textAncient: '漫步东庑敞廊，感受明代长洲县学清雅宁静的讲学氛围。',
      },
      {
        u: 0.86,
        title: '启智楼校长室 · 行健体育室与门岗保安室 / 尊经阁',
        textModern: '最后串联正北启智行政楼校长室与校务会议室、西侧操场行健体育室（乒乓球台与器材库）及南门护学保安室！',
        textAncient: '远眺北端尊经阁与西侧射圃观德亭，一览明代长洲县学完整学宫格局。',
      },
    ],
    camPoints: [
      [-2.2, 3.25, -19.6],
      [0, 3.1, -24.2],
      [-41.5, 4.65, 38.25],
      [-38.2, 2.25, 24.6],
      [-33.6, 2.25, 24.4],
      [61.4, 5.4, -45.2],
      [57.4, 5.65, -40.3],
      [65.6, 5.65, -42.8],
      [59.2, 5.75, 4.4],
      [16.5, 2.25, -81.6],
      [-69.9, 2.15, -56.0],
      [-11.3, 1.85, 45.7],
    ],
    lookPoints: [
      [0, 2.45, -26.5],
      [0, 3.1, -29.2],
      [-24.5, 2.85, 38.25],
      [-44.2, 1.78, 17.8],
      [-27.5, 1.65, 18.4],
      [53.0, 5.4, -40.3],
      [46.9, 5.4, -40.3],
      [70.2, 5.1, -40.2],
      [66.2, 5.20, -10.5],
      [8.1, 1.75, -87.5],
      [-73.5, 1.55, -58.8],
      [-14.2, 1.45, 45.9],
    ],
    camPointsAncient: [
      [0, 3.1, -17.5],
      [0, 3.1, -24.2],
      [-4.2, 2.8, -22.2],
      [-24.4, 2.2, -9.5],
      [-24.8, 2.2, -20.5],
      [0, 2.5, -43.5],
      [3.2, 2.2, -47.2],
      [24.4, 2.2, -9.5],
      [24.8, 2.2, -20.5],
      [14.0, 11.0, -56.0],
      [-42.0, 6.0, -34.0],
    ],
    lookPointsAncient: [
      [0, 3.2, -26.0],
      [0, 3.2, -29.2],
      [4.0, 2.8, -26.0],
      [-25.6, 1.9, -18.5],
      [-25.6, 1.9, -24.0],
      [1.2, 2.1, -51.5],
      [5.4, 1.7, -52.0],
      [25.6, 1.9, -18.5],
      [25.6, 1.9, -24.0],
      [0, 5.0, -76.0],
      [-54.0, 2.6, -40.0],
    ],
  },
  campus_life: {
    id: 'campus_life',
    label: '师生生活漫游线',
    duration: 38,
    stops: [
      {
        u: 0.0,
        title: '泮桥邂逅师生',
        textModern: '平江学子背着双肩包跨过泮桥，随时可点击画面暂停并接管身边任意师生！',
        textAncient: '长洲生员捧书跨过石拱泮桥，点击画面即可随时接管任意生员或教谕！',
      },
      {
        u: 0.34,
        title: '百年银杏金叶大道',
        textModern: '沿十八棵百年银杏漫步，漫天金叶飘落庭院，光影层次如画。',
        textAncient: '穿过十八棵银杏树影与竹石小景，廊下书生潜心诵读。',
      },
      {
        u: 0.68,
        title: '200m跑道四连片篮球场与殿后广场',
        textModern: '西侧200m红跑道与4片标准篮球场活力飞扬，大成殿后52米文保控建广场通透开阔，活态校园尽收眼底。',
        textAncient: '西侧射圃亭观德习射，北端尊经阁典籍满架，尽显百年学府生机。',
      },
    ],
    camPoints: [
      [3.5, 2.8, 26.5],
      [2.6, 3.2, 16.5],
      [-5.5, 3.2, -5.0],
      [-21.5, 3.2, -15.5],
      [-26.0, 8.0, -24.0],
      [-28.0, 12.0, -46.0],
      [-6.0, 12.0, -68.0],
      [14.0, 6.0, 55.0],
    ],
    lookPoints: [
      [0, 1.8, 17.0],
      [0, 1.6, 14.5],
      [0, 2.5, -11.5],
      [-46.5, 2.0, -26.0],
      [-46.5, 2.0, -34.0],
      [-46.5, 1.8, -40.0],
      [4.0, 4.0, -90.0],
      [0, 2.2, 49.0],
    ],
  },
};

export function createTourCruise({ onEraToggle, onJumpSimMinute, onStateChange }) {
  let activeRouteId = 'daily_theater';
  let isPlaying = false;
  let isPaused = false;
  let progress = 0;
  let speedMult = 1.0;
  let autoEraSwitch = false;
  let swappedThisCycle = false;
  let lastStopIndex = -1;
  let currentEra = 'modern';

  const curves = {};
  for (const [id, r] of Object.entries(TOUR_ROUTES)) {
    curves[id] = {
      camCurve: new THREE.CatmullRomCurve3(r.camPoints.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35),
      lookCurve: new THREE.CatmullRomCurve3(r.lookPoints.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35),
      camCurveAncient: r.camPointsAncient
        ? new THREE.CatmullRomCurve3(r.camPointsAncient.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35)
        : null,
      lookCurveAncient: r.lookPointsAncient
        ? new THREE.CatmullRomCurve3(r.lookPointsAncient.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35)
        : null,
    };
  }

  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function getActiveStop() {
    const route = TOUR_ROUTES[activeRouteId];
    let best = route.stops[0];
    let bestIdx = 0;
    route.stops.forEach((s, idx) => {
      if (progress >= s.u - 0.005) {
        best = s;
        bestIdx = idx;
      }
    });
    return { stop: best, index: bestIdx, total: route.stops.length };
  }

  function applyStopSideEffects(stop, idx) {
    if (idx === lastStopIndex) return;
    lastStopIndex = idx;
    if (stop.simMinute !== undefined && onJumpSimMinute) {
      onJumpSimMinute(stop.simMinute);
    }
  }

  function emitState() {
    if (!onStateChange) return;
    const { stop, index, total } = getActiveStop();
    onStateChange({
      isPlaying,
      isPaused,
      routeId: activeRouteId,
      routeLabel: TOUR_ROUTES[activeRouteId].label,
      progress,
      speedMult,
      autoEraSwitch,
      stopIndex: index,
      stopTotal: total,
      stopTitle: stop.title,
      narration: currentEra === 'ancient' ? stop.textAncient : stop.textModern,
    });
  }

  return {
    isActive: () => isPlaying,
    setEra: (era) => {
      currentEra = era;
      if (isPlaying) emitState();
    },
    start(routeId = activeRouteId) {
      activeRouteId = TOUR_ROUTES[routeId] ? routeId : 'daily_theater';
      isPlaying = true;
      isPaused = false;
      progress = 0;
      swappedThisCycle = false;
      lastStopIndex = -1;
      const { stop, index } = getActiveStop();
      applyStopSideEffects(stop, index);
      emitState();
    },
    stop() {
      isPlaying = false;
      isPaused = false;
      emitState();
    },
    togglePause() {
      if (!isPlaying) return;
      isPaused = !isPaused;
      emitState();
    },
    setSpeed(mult) {
      speedMult = mult;
      emitState();
    },
    setAutoEraSwitch(val) {
      autoEraSwitch = !!val;
      emitState();
    },
    jumpStop(delta) {
      const stops = TOUR_ROUTES[activeRouteId].stops;
      const { index } = getActiveStop();
      const nextIdx = (index + delta + stops.length) % stops.length;
      progress = stops[nextIdx].u;
      applyStopSideEffects(stops[nextIdx], nextIdx);
      emitState();
    },
    update(dt, camera) {
      if (!isPlaying) return;
      const route = TOUR_ROUTES[activeRouteId];
      if (!isPaused) {
        progress += (dt * speedMult) / route.duration;
        if (autoEraSwitch && !swappedThisCycle && progress >= 0.50) {
          swappedThisCycle = true;
          if (onEraToggle) onEraToggle();
        }
        if (progress >= 1.0) {
          progress = 0;
          swappedThisCycle = false;
          lastStopIndex = -1;
        }
        const { stop, index } = getActiveStop();
        applyStopSideEffects(stop, index);
      }

      const c = curves[activeRouteId];
      const useAnc = currentEra === 'ancient' && c.camCurveAncient && c.lookCurveAncient;
      (useAnc ? c.camCurveAncient : c.camCurve).getPointAt(progress, tmpPos);
      (useAnc ? c.lookCurveAncient : c.lookCurve).getPointAt(progress, tmpLook);
      camera.position.lerp(tmpPos, Math.min(1, dt * 6.5));
      camera.lookAt(tmpLook);
      emitState();
    },
  };
}
