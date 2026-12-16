import { DAILY_SCENES } from '../sim/digitalTwinEngine.js';
import { caption } from '../content/facts.js';
import * as THREE from 'three';
import { CAMPUS_SPACES } from '../world/campusRegistry.js';
import { VIEWPOINTS } from './navigation.js';

export const TOUR_ROUTES = {
  daily_theater: {
    id: 'daily_theater',
    label: '校园一日',
    duration: 52,
    stops: [
      {
        u: 0.0,
        simMinute: DAILY_SCENES[0].minute,
        title: '清晨过桥',
        view: 'panchi',
        textModern: '从校门走到泮桥，早晨的阳光落在水面上。',
        textAncient: '跟着求学的人往前走，越过池上的小桥。',
      },
      {
        u: 0.28,
        simMinute: DAILY_SCENES[1].minute,
        title: '上课了',
        view: 'classroom_in',
        textModern: '到润德楼二楼看看，教室里已经坐满了吗？',
        textAncient: '明伦堂里，生员在书案前读书。',
      },
      {
        u: 0.54,
        simMinute: DAILY_SCENES[2].minute,
        title: '课间与殿前',
        ancientView: 'anc_courtyard',
        view: 'north',
        textModern: '操场有人跑步，书院里还有人静静地看书。',
        textAncient: '下了课，生员在院子里散步、交谈。',
      },
      {
        u: 0.78,
        simMinute: DAILY_SCENES[3].minute,
        title: '放学了',
        ancientView: 'anc_lingxing',
        view: 'gate',
        textModern: '孩子们走过泮桥，远远看见了等候的家人。',
        textAncient: '临走时，生员收好书，向先生拱手告别。',
      },
    ],
  },
  axis: {
    id: 'axis',
    label: '中轴漫游',
    duration: 46,
    stops: [
      {
        u: 0.0,
        title: '从街边到校门',
        view: 'gate',
        textModern: caption('guide'),
        textAncient: caption('move'),
      },
      {
        u: 0.20,
        title: '半月泮池与泮桥',
        view: 'panchi',
        textModern: '从桥上看水面，细看水里的倒影。',
        textAncient: '画中的生员从桥上走过。桥的样子和当时的礼仪仍待考。',
      },
      {
        u: 0.42,
        title: '走近大殿',
        view: 'dacheng',
        textModern: caption('hall'),
        textAncient: '从门前看向殿内。柱子两边的乐器是怎样摆放的？',
      },
      {
        u: 0.72,
        title: '银杏与庭院',
        view: 'mod_courtyard', ancientView: 'anc_courtyard',
        textModern: '沿着树影找一找白墙上的拱门，再回头看看大殿。',
        textAncient: '两侧廊庑渐渐退到身后，远处露出楼阁。',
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
    label: '室内漫游',
    duration: 56,
    stops: [
      {
        u: 0.0,
        title: '大成殿内',
        view: 'dacheng_in',
        textModern: caption('exhibit'),
        textAncient: '画面把钟磬放在两侧，礼仪和陈设是推想。',
      },
      {
        u: 0.20,
        title: '礼堂与音乐教室 / 西庑',
        view: 'music_in',
        textModern: '从礼堂来到音乐教室，看看钢琴旁的谱架和合唱台。',
        textAncient: '走进西庑，看看朱红的廊柱。',
      },
      {
        u: 0.48,
        title: '润德楼教室 / 明伦堂',
        view: 'classroom_in',
        textModern: '在教室里找找电子屏两边的推拉板。',
        textAncient: '从书案望向讲坛，想象当年的一堂课。',
      },
      {
        u: 0.72,
        title: '平江书院 / 东庑',
        view: 'library_in',
        textModern: '坐在窗边读书，抬头就能看见银杏。',
        textAncient: '沿着东庑慢慢走，看看庭院的另一边。',
      },
      {
        u: 0.86,
        title: '体育室 / 尊经阁',
        ancientView: 'anc_zunjingge',
        view: 'pe_in',
        textModern: '体育室里有乒乓球台和器材架。',
        textAncient: '站在高处，看看画中的楼阁和草地。',
      },
    ],
  },
  campus_life: {
    id: 'campus_life',
    label: '师生生活漫游线',
    duration: 38,
    stops: [
      {
        u: 0.0,
        title: '从泮桥说起',
        view: 'panchi',
        textModern: caption('pinning'),
        textAncient: '生员正走过泮桥，试着跟上一位，看看他往哪里去。',
      },
      {
        u: 0.34,
        title: '银杏树下',
        view: 'mod_courtyard', ancientView: 'anc_courtyard',
        textModern: '穿过金色的树影，和同伴一起看落叶。',
        textAncient: '庭院里有竹石，廊下有人在读书。',
      },
      {
        u: 0.68,
        title: '庭院的另一边',
        view: 'north',
        textModern: '红跑道围着球场，向东还能望见大成殿。',
        textAncient: '从西侧的草地眺望，树木间露出尊经阁。',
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
  let reducedMotion = false;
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
    if (!r.camPoints) continue;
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
      if (progress >= s.u) {
        best = s;
        bestIdx = idx;
      }
    });
    return { stop: best, index: bestIdx, total: route.stops.length };
  }

  // Changing the stop, era or motion preference never flies through solid geometry.
  function frameStop(route, camera) {
    const { stop, index } = getActiveStop();
    const end = route.stops[index + 1]?.u ?? 1;
    const t = (progress - stop.u) / (end - stop.u);
    const ancient = currentEra === 'ancient';
    let id = ancient ? (stop.ancientView || stop.view) : stop.view;
    if (id === 'music_in' && !ancient && !reducedMotion && t < 0.45) id = 'changyuan_in';
    const space = CAMPUS_SPACES[currentEra].find((entry) => entry.id === id);
    const view = VIEWPOINTS.find((entry) => entry.id === id);
    const pos = space?.camPos || (ancient ? view.posAncient : view.posModern) || view.pos;
    const target = space?.camTarget || (ancient ? view.targetAncient : view.targetModern) || view.target;
    camera.position.set(...pos);
    tmpLook.set(...target);
    if (!reducedMotion) {
      const pan = 0.045 * Math.sin(t * Math.PI * 2);
      tmpLook.x += (target[2] - pos[2]) * pan;
      tmpLook.z -= (target[0] - pos[0]) * pan;
    }
    camera.lookAt(tmpLook);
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
      era: currentEra,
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
    setReducedMotion(value) {
      reducedMotion = value;
      if (value && isPlaying) isPaused = true;
      if (isPlaying) emitState();
    },
    setEra: (era) => {
      currentEra = era;
      if (isPlaying) emitState();
    },
    start(routeId = activeRouteId) {
      activeRouteId = TOUR_ROUTES[routeId] ? routeId : 'daily_theater';
      isPlaying = true;
      isPaused = reducedMotion;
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
      if (reducedMotion || !c) {
        frameStop(route, camera);
      } else {
        c.camCurve.getPointAt(progress, tmpPos);
        c.lookCurve.getPointAt(progress, tmpLook);
        camera.position.copy(tmpPos);
        camera.lookAt(tmpLook);
      }
      emitState();
    },
  };
}
