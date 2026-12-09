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
      [65.5, 4.8, -19.2],
      [59.8, 5.65, -14.3],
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
      [56.0, 5.4, -14.3],
      [48.2, 5.4, -14.3],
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
        textModern: '穿过大成殿敞开的朱漆大门，暗栗木构梁架下校史展柜与百年文物相映生辉。',
        textAncient: '步入先师庙正殿，「至圣先师孔子神位」木主神龛庄严肃穆，编钟编磬分列左右。',
      },
      {
        u: 0.72,
        title: '东区五排合院 · 殿后52m广场与西翼双合院',
        textModern: '掠过80米古银杏林带与东区五排苏式合院教学楼群、殿后52米文保控建开阔广场，远眺200m跑道四连片篮球场与西南长元学斋双合院。',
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
    label: '室内研学深度游（含教室/书院/长元学斋）',
    duration: 44,
    stops: [
      {
        u: 0.0,
        title: '大成殿正堂内部',
        textModern: '直入大成殿校史馆室内，近观暗栗木壁板、金砖地面与校史展柜。',
        textAncient: '直入先师庙正殿，近瞻「至圣先师孔子神位」木主与编钟编磬。',
      },
      {
        u: 0.30,
        title: '长元学斋苏式非遗工坊 / 西庑',
        textModern: '穿行风雨连廊步入西翼低檐苏式长元学斋，旁观书法、非遗手作与德润报告厅。',
        textAncient: '步入敞开的西庑廊道，细赏从祀先贤木主供案与苏式青砖黛瓦。',
      },
      {
        u: 0.56,
        title: '六(5)班智慧教室(2F) / 明伦堂卧碑',
        textModern: '沿右侧平江书院隔壁润德教学楼楼梯登上二楼左转，步入主力「六(5)班」智慧教室，十六席课桌整齐朝向西墙黑板与讲台。',
        textAncient: '步入明伦堂正堂，近距离瞻仰东壁「明太祖洪武卧碑」与十二书案。',
      },
      {
        u: 0.80,
        title: '平江书院阅览大厅 / 东庑长廊',
        textModern: '走进东翼南半区平江书院阅览大厅，橡木长桌与书香伴着窗外银杏金色秋光。',
        textAncient: '漫步东庑敞廊，感受明代长洲县学清雅宁静的讲学氛围。',
      },
    ],
    camPoints: [
      [0, 3.1, -17.5],
      [0, 3.1, -24.2],
      [-4.2, 2.8, -22.2],
      [-18.0, 3.0, 30.0],
      [-33.0, 2.2, 35.8],
      [-35.0, 2.2, 38.6],
      [-24.8, 2.2, -18.0],
      [0, 2.5, -43.0],
      [3.2, 2.2, -47.2],
      [65.5, 5.2, -19.2],
      [59.8, 5.65, -14.3],
      [33.5, 2.2, -5.0],
      [36.5, 2.3, -3.5],
    ],
    lookPoints: [
      [0, 3.2, -26.0],
      [0, 3.2, -29.2],
      [4.0, 2.8, -26.0],
      [-33.0, 2.4, 38.0],
      [-37.5, 2.0, 40.5],
      [-24.5, 2.0, 39.5],
      [-14.0, 2.5, -34.0],
      [1.2, 2.1, -51.5],
      [5.4, 1.7, -52.0],
      [36.0, 1.8, -24.5],
      [36.0, 1.8, -24.5],
      [36.0, 1.8, -9.5],
      [38.5, 2.0, -5.5],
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
      c.camCurve.getPointAt(progress, tmpPos);
      c.lookCurve.getPointAt(progress, tmpLook);
      camera.position.lerp(tmpPos, Math.min(1, dt * 6.5));
      camera.lookAt(tmpLook);
      emitState();
    },
  };
}
