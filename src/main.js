import * as THREE from 'three';

import { QUALITY_PRESETS, detectDefaultQuality } from './scene/quality.js';
import { setGlobalAnisotropy } from './materials/pbrMaterials.js';
import { createEnvironment } from './scene/environment.js';
import { createGroundSystem } from './scene/ground.js';
import { buildCampus } from './scene/campusBuilder.js';
import { createAtmosphereSystem } from './scene/atmosphere.js';
import { createNavigation } from './scene/navigation.js';
import { createTourCruise } from './scene/tourCruise.js';
import { createDigitalTwinEngine } from './sim/digitalTwinEngine.js';
import { createActorSystem } from './sim/actorSystem.js';
import { createRealWorldSync } from './sim/realWorldSync.js';
import { createPredictionEngine } from './sim/predictionEngine.js';
import { createSoundscape } from './scene/soundscape.js';
import { getWalkableMeshes, INTERACTIVE_SEATS, PODIUMS, isPositionIndoor } from './world/campusRegistry.js';
import { createCampusMap } from './ui/campusMap.js';
import { initHud } from './ui/hud.js';

async function bootstrap() {
  const canvas = document.getElementById('viewport');
  const loadingScreen = document.getElementById('loading-screen');
  const loadingBar = document.getElementById('loading-progress-bar');
  const loadingText = document.getElementById('loading-status');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const autoTier = detectDefaultQuality(renderer);
  let activeQualityTier = autoTier;
  let activePreset = QUALITY_PRESETS[activeQualityTier];

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = activePreset.shadowType;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.00;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.15, 580);

  // LAZY BLOOM: Office iGPU baseline skips EffectComposer & Bloom FBO completely unless user chooses 'high'!
  let composer = null;
  let bloomPass = null;
  async function ensureBloomComposer() {
    if (composer) return;
    const [
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass },
    ] = await Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
    ]);
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.16, 0.42, 0.90);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.maxDpr));
    composer.setSize(window.innerWidth, window.innerHeight);
  }

  let currentEra = 'modern';
  const env = createEnvironment(scene, renderer, activePreset.shadowSize);
  const ground = createGroundSystem(scene);
  const atmosphere = createAtmosphereSystem(scene);

  // 24h Spatio-Temporal Digital Twin Kernel (boots at 16:50, 1x speed -> 17:00 dismissal arrives naturally!)
  const twin = createDigitalTwinEngine({ initialMinutes: 16 * 60 + 50, initialSpeed: 1 });
  const realWorldSync = createRealWorldSync();
  const predictionEngine = createPredictionEngine();
  const soundscape = createSoundscape({ initialMuted: false });
  let currentWeather = realWorldSync.getState();

  const unlockAudioOnce = () => {
    soundscape.unlock();
    window.removeEventListener('pointerdown', unlockAudioOnce);
    window.removeEventListener('keydown', unlockAudioOnce);
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  loadingText.textContent = '正在加载首屏轻量化建筑群与 InstancedMesh 银杏/电动车…';
  const campus = await buildCampus(scene, currentEra, (ratio) => {
    loadingBar.style.width = `${Math.round(ratio * 72)}%`;
  });

  loadingText.textContent = '正在装配 19 骨骼师生/家长数字人池与稀疏路网…';
  const actorSys = await createActorSystem(scene, currentEra);
  loadingBar.style.width = '100%';

  let hud = null;
  let campusMap = null;
  let elapsedRef = 0;

  const nav = createNavigation(camera, canvas, scene, {
    getWallOccluders: (era) => campus.getWallOccluders(era),
    getActors: (era) => actorSys.getActors(era),
    onSeatChange(seat) {
      if (hud) hud.setSeated(seat);
    },
    onPodiumChange(podium) {
      if (podium && hud) {
        hud.showToast(`已登上${podium.label}，可点击「开讲授课」与学生互动！`);
      }
    },
    onModeChange(mode) {
      const controlled = nav.getControlledActor();
      const showSeats = !!(controlled && controlled.role === 'student' && (mode === 'actor_tp' || mode === 'actor_fp'));
      const showPodiums = !!(controlled && controlled.role === 'teacher' && (mode === 'actor_tp' || mode === 'actor_fp'));
      campus.setSeatMarkersVisible(showSeats);
      campus.setPodiumMarkersVisible(showPodiums);
      if (hud) hud.syncMode(mode, controlled);
    },
  });

  let activeEbikeCount = 0;

  function refreshPrediction(targetMin = null) {
    const snap = twin.getSnapshot();
    const min = typeof targetMin === 'number' ? targetMin : snap.minutes;
    const pred = predictionEngine.predict({
      date: currentWeather.realDate || new Date(),
      minutes: min,
      weather: currentWeather,
      era: currentEra,
    });
    if (hud) hud.renderPrediction(pred);
    return pred;
  }

  function applyWeatherVisuals(w) {
    currentWeather = w;
    actorSys.setWeather(w);
    ground.setGroundWetness(w.wetness ?? 0, w.precip === 'snow');
    atmosphere.setWeather(w, w.season || 'autumn');
    campus.setSeason(w.season || 'autumn');
    if (hud) hud.syncWeather(w);

    const snap = twin.getSnapshot();
    if (snap.clockMode === 'realtime') {
      const pred = refreshPrediction(snap.minutes);
      twin.applyPredictedState(pred, { instant: false, era: currentEra });
    }
  }

  realWorldSync.subscribe(applyWeatherVisuals);

  function syncTwinSnapshot(snap, { reason = 'tick', instant = false } = {}) {
    const isRt = snap.clockMode === 'realtime';
    env.updateBySolarAndWeather({
      minutes: snap.minutes,
      sunElevationDeg: isRt ? currentWeather.sunElevationDeg : null,
      sunAzimuthDeg: isRt ? currentWeather.sunAzimuthDeg : null,
      weather: currentWeather,
    });
    campus.setGateOpen(snap.gateOpen);
    activeEbikeCount = snap.showEbikes
      ? Math.round(activePreset.maxEbikes * (snap.ebikeRatio || 0))
      : 0;
    campus.setEbikeCount(activeEbikeCount);
    const evTitle = (snap.eventMeta?.modernTitle || '校园实时仿真').split('·')[0].trim();
    campus.updateDynamicInfo({
      simMinutes: snap.minutes,
      ledTop: `苏州市平江实验学校 · ${currentWeather.label || '晴'} ${currentWeather.tempC ?? 18}°C`,
      ledBottom: `${snap.timeText} ${evTitle} · 博学笃行 尚美致远`,
    });
    if (reason !== 'speed') {
      actorSys.applyScheduleEvent(snap, { instant });
    }
    if (snap.bellType && (reason === 'bell' || reason === 'event_transition' || reason === 'prediction')) {
      soundscape.playBell(snap.bellType);
    }
    if (bloomPass) {
      const p = env.getTimePreset();
      bloomPass.strength = p === 'night' ? 0.32 : p === 'sunset' ? 0.20 : 0.14;
    }
    if (hud) {
      hud.syncClock(snap);
      if (snap.bellToast) hud.showToast(snap.bellToast);
    }
    if (Math.round(snap.minutes) % 5 === 0 && !refreshPrediction._busy) {
      refreshPrediction._busy = true;
      refreshPrediction(snap.minutes);
      refreshPrediction._busy = false;
    }
  }

  twin.subscribe((snap, meta) => syncTwinSnapshot(snap, meta));

  async function applyQuality(tier) {
    const p = QUALITY_PRESETS[tier] || QUALITY_PRESETS.balanced;
    activeQualityTier = p.id;
    activePreset = p;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    setGlobalAnisotropy(p.maxAnisotropy);
    env.setShadowQuality(p.shadowSize, p.shadowType);
    atmosphere.setLeafCount(p.fallingLeaves);
    actorSys.setQualityBudget(p.maxActors, p.npcFarThrottle);

    const snap = twin.getSnapshot();
    activeEbikeCount = snap.showEbikes ? Math.round(p.maxEbikes * (snap.ebikeRatio || 0)) : 0;
    campus.setEbikeCount(activeEbikeCount);

    if (p.useBloom) {
      await ensureBloomComposer();
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
      composer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  async function applyEra(era, withRipple = true) {
    if (era === currentEra && withRipple) return era;
    // Release takeover cleanly before switching eras
    if (nav.getControlledActor()) {
      actorSys.releaseTakeover();
      nav.setControlledActor(null);
    }
    currentEra = era;
    // Lazy-load the target era's buildings + characters seamlessly
    await Promise.all([campus.setEra(era), actorSys.setEra(era)]);
    ground.setEra(era);
    atmosphere.setEra(era);
    nav.setEra(era);
    cruise.setEra(era);
    if (campusMap) campusMap.setEra(era);
    if (withRipple) atmosphere.triggerEraRipple(era);
    const snap = twin.getSnapshot();
    actorSys.applyScheduleEvent(snap, { instant: true, onlyEra: era });
    if (hud) hud.syncClock(snap);
    return era;
  }

  const cruise = createTourCruise({
    onEraToggle() {
      const next = currentEra === 'modern' ? 'ancient' : 'modern';
      applyEra(next, true).then(() => { if (hud) hud.syncEra(next); });
    },
    onJumpSimMinute(min) {
      twin.jumpToMinute(min, { instant: true });
    },
    onStateChange(state) {
      if (hud) hud.renderCruiseState(state);
    },
  });

  function takeoverActorById(actorId, viewMode = 'actor_tp') {
    if (cruise.isActive()) cruise.stop();
    const actor = actorSys.takeoverActor(actorId);
    if (!actor) return null;
    nav.setControlledActor(actor, viewMode);
    if (hud) hud.showToast(`已接管：${actor.name}（${actor.title}）`);
    return actor;
  }

  campusMap = createCampusMap({
    miniCanvas: document.getElementById('mini-map-canvas'),
    fullCanvas: document.getElementById('full-map-canvas'),
    miniWrap: document.getElementById('mini-map-wrap'),
    fullDialog: document.getElementById('map-dialog'),
    statsEl: document.getElementById('map-live-stats'),
    spaceChoiceEl: document.getElementById('map-space-choice'),
    onFlyToSpace(space) {
      if (cruise.isActive()) cruise.stop();
      nav.goToSpace(space.id);
      if (hud) hud.syncActiveViewpoint(null);
    },
    onWalkToSpace(space) {
      nav.walkTo(new THREE.Vector3(space.walkTarget[0], 0, space.walkTarget[1]), { run: false });
      if (hud) hud.showToast(`正在沿校园路网前往：${space.name}`);
    },
    onTeleportToSpace(space) {
      nav.teleportControlledTo(space.walkTarget[0], space.walkTarget[1]);
      if (hud) hud.showToast(`已传送进入：${space.name}`);
    },
    onPickActor(actor) {
      takeoverActorById(actor.id);
    },
  });

  await applyQuality(activeQualityTier);
  await applyEra('modern', false);
  syncTwinSnapshot(twin.getSnapshot(), { reason: 'init', instant: true });

  hud = initHud({
    initialEra: currentEra,
    initialQuality: activeQualityTier,
    autoDetectedQuality: autoTier,
    async onToggleEra() {
      const next = currentEra === 'modern' ? 'ancient' : 'modern';
      await applyEra(next, true);
      return next;
    },
    async onSelectEra(era) {
      if (era !== currentEra) await applyEra(era, true);
    },
    onSelectTimePreset(preset) {
      const presetMin = { morning: 460, autumn: 615, sunset: 1020, night: 1110 }[preset] ?? 615;
      twin.jumpToMinute(presetMin, { instant: true });
      refreshPrediction(presetMin);
    },
    onSelectQuality(tier) {
      applyQuality(tier);
    },
    onJumpSimMinute(min) {
      twin.jumpToMinute(min, { instant: true });
    },
    onToggleClockPause() {
      return twin.togglePause();
    },
    onCycleClockSpeed() {
      const cur = twin.getSnapshot().speedMult;
      const next = cur === 0 ? 1 : cur === 1 ? 5 : cur === 5 ? 15 : 1;
      twin.setSpeed(next);
      return next;
    },
    onToggleClockMode() {
      const curMode = twin.getClockMode();
      const nextMode = curMode === 'realtime' ? 'sim' : 'realtime';
      const wNow = realWorldSync.getState();
      currentWeather = wNow;
      const pred = nextMode === 'realtime' ? refreshPrediction(wNow.realMinutes) : null;
      twin.setClockMode(nextMode, pred);
      hud.syncClockMode(nextMode);
    },
    onSelectWeatherMode(mode) {
      const w = realWorldSync.setWeatherMode(mode);
      hud.showToast(`天气已切换：${w.icon} ${w.label} (${w.tempC}°C)`);
      refreshPrediction();
    },
    onToggleSound() {
      const muted = soundscape.toggleMute();
      hud.syncSound(muted);
      hud.showToast(muted ? '校园声景已静音' : '校园声景已开启（含铃声、广播体操与雨声）');
    },
    onOpenPredictDialog() {
      refreshPrediction();
    },
    onApplyPrediction() {
      const wNow = realWorldSync.getState();
      currentWeather = wNow;
      const pred = refreshPrediction(wNow.realMinutes);
      twin.setClockMode('realtime', pred);
      hud.syncClockMode('realtime');
    },
    onTestBell() {
      const pred = refreshPrediction();
      soundscape.unlock();
      soundscape.playBell(pred.bellType || (currentEra === 'ancient' ? 'ming_cloud_gong' : 'class_bell'));
      hud.showToast('正在试听校园打铃声…');
    },
    onStartCalisthenics() {
      soundscape.unlock();
      if (currentEra !== 'modern') {
        twin.ringBell('calisthenics', currentEra);
      } else {
        twin.jumpToMinute(10 * 60, { instant: false, forceEventId: 'calisthenics' });
        twin.ringBell('calisthenics', 'modern');
      }
    },
    onAddLedgerEvent({ title, eventType }) {
      predictionEngine.addEvent({
        title,
        eventType,
        date: currentWeather.realDate || new Date(),
      });
      const pred = refreshPrediction();
      hud.showToast(`已记录今日事件至30天台账，最新预测：${pred.title}`);
    },
    onApplyCustomEvent(min, eventType) {
      twin.scheduleCustomEvent(min, eventType);
    },
    onOpenFullMap() {
      campusMap.openFull();
    },
    onToggleMiniMap() {
      campusMap.toggleMini();
    },
    onRequestRoster() {
      return actorSys.getRoster(currentEra);
    },
    onTakeoverActor(actorId) {
      takeoverActorById(actorId);
    },
    onReleaseTakeover() {
      actorSys.releaseTakeover();
      nav.setControlledActor(null);
      nav.releaseToSafeOrbit();
    },
    onSetViewMode(vMode) {
      if (vMode === 'walk') {
        nav.setMode('walk');
      } else if (nav.getControlledActor()) {
        nav.setMode(vMode);
      }
    },
    onStudentEmote() {
      const clip = currentEra === 'ancient' ? 'Bow' : 'RaiseHand';
      nav.triggerEmote(clip, 4.0, elapsedRef);
      hud.showToast(currentEra === 'ancient' ? '已行明代拱手致礼！' : '已举手向老师示意发言！');
    },
    onStudentGuide() {
      const actor = nav.getControlledActor();
      if (!actor) return;
      const snap = twin.getSnapshot();
      if (snap.eventId === 'dismissal' && currentEra === 'modern') {
        nav.walkTo(new THREE.Vector3(0, 0, 53.5), { run: false });
        hud.showToast('日程导引：放学时间，正在沿路网跨泮桥前往南校门接送区…');
        return;
      }
      const seat = INTERACTIVE_SEATS[currentEra].find((s) => s.id === actor.seatId) || INTERACTIVE_SEATS[currentEra][0];
      if (seat) {
        nav.walkTo(new THREE.Vector3(seat.x, 0, seat.z), { run: false, seat });
        hud.showToast(`日程导引：正在前往「${seat.label}」入座…`);
      }
    },
    onTeacherLecture() {
      const actor = nav.getControlledActor();
      if (!actor) return;
      const pods = PODIUMS[currentEra];
      const myPod = pods.find((p) => p.id === actor.podiumId) || pods[0];
      const dist = Math.hypot(actor.rig.root.position.x - myPod.x, actor.rig.root.position.z - myPod.z);
      if (dist > 3.5) {
        nav.walkTo(new THREE.Vector3(myPod.x, 0, myPod.z), { run: false, podium: myPod });
        hud.showToast(`正在步上「${myPod.label}」准备授课…`);
      } else {
        nav.triggerEmote('Lecture', 8.0, elapsedRef);
        actorSys.triggerTeacherLecture(myPod.room, elapsedRef);
        hud.showToast(`${actor.name}在「${myPod.label}」开讲授课！同学们纷纷举手互动！`);
      }
    },
    onTeacherBell(eventType) {
      twin.ringBell(eventType, currentEra);
    },
    onStandUp() {
      nav.standUp();
    },
    onWalkToMeta(meta) {
      if (!meta?.position) return;
      const pos = Array.isArray(meta.position) ? new THREE.Vector3(...meta.position) : meta.position.clone();
      nav.walkTo(pos, { run: false });
    },
    onSelectViewpoint(id) {
      if (cruise.isActive()) cruise.stop();
      if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
      }
      nav.goToViewpoint(id);
    },
    onStartCruise(routeId) {
      if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
      }
      nav.setMode('cruise');
      cruise.start(routeId);
    },
    onStopCruise() {
      cruise.stop();
      nav.setMode('orbit');
    },
    onToggleCruisePause() { cruise.togglePause(); },
    onJumpCruiseStop(delta) { cruise.jumpStop(delta); },
    onSetCruiseSpeed(mult) { cruise.setSpeed(mult); },
    onSetAutoEraSwitch(val) { cruise.setAutoEraSwitch(val); },
  });

  hud.syncClock(twin.getSnapshot());
  applyWeatherVisuals(realWorldSync.getState());
  hud.syncSound(soundscape.isMuted());
  refreshPrediction();

  // Unified Click / Tap Raycasting (Seats -> Podiums -> Actors -> Small POIs -> Click-to-Move -> Landmarks)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };
  let lastClickTime = 0;

  function isObjVisible(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 7) return;

    // Clicking canvas during cruise pauses cruise so user can immediately interact/takeover!
    if (cruise.isActive()) {
      cruise.togglePause();
      hud.showToast('巡览已暂停：可点击画面中任意师生接管，或点「继续」恢复巡览');
      return;
    }

    const now = performance.now();
    const isDoubleClick = now - lastClickTime < 340;
    lastClickTime = now;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const mode = nav.getMode();
    const controlled = nav.getControlledActor();
    const canWalk = mode === 'actor_tp' || mode === 'actor_fp' || mode === 'locked' || mode === 'walk';

    // 1. Clickable Free Seats (when controlling a student)
    if (controlled && controlled.role === 'student') {
      const seatHits = raycaster.intersectObjects(campus.seatHitMeshes.filter(isObjVisible), false);
      if (seatHits.length > 0 && seatHits[0].object.userData.seat) {
        const seat = seatHits[0].object.userData.seat;
        nav.walkTo(seatHits[0].point, { run: isDoubleClick, seat });
        hud.showInspector({
          isSeat: true,
          name: seat.label,
          role: '可就坐席位',
          era: seat.era,
          subtitle: '正在自动寻路前往入座…',
          description: seat.quote,
        });
        return;
      }
    }

    // 1.5 Clickable Podiums (when controlling a teacher)
    if (controlled && controlled.role === 'teacher') {
      const podHits = raycaster.intersectObjects(campus.podiumHitMeshes.filter(isObjVisible), false);
      if (podHits.length > 0 && podHits[0].object.userData.podium) {
        const podium = podHits[0].object.userData.podium;
        nav.walkTo(podHits[0].point, { run: isDoubleClick, podium });
        hud.showToast(`正在步上「${podium.label}」…`);
        return;
      }
    }

    // 2. Clickable Actors (Teachers / Students / Parents) -> show card with 「接管此角色」!
    const charHits = raycaster.intersectObjects(actorSys.interactableMeshes.filter(isObjVisible), false);
    if (charHits.length > 0 && charHits[0].object.userData.interactable) {
      hud.showInspector(charHits[0].object.userData.interactable);
      return;
    }

    // 2.5 Small Historical Relics / Steles
    const visibleBuildingMeshes = [];
    for (const root of campus.interactableMeshes) {
      if (!isObjVisible(root)) continue;
      root.traverse((obj) => { if (obj.isMesh) visibleBuildingMeshes.push(obj); });
    }
    const buildingHits = raycaster.intersectObjects(visibleBuildingMeshes, false);
    let hitBuildingMeta = null;
    if (buildingHits.length > 0) {
      let cur = buildingHits[0].object;
      while (cur && !cur.userData.interactable) cur = cur.parent;
      hitBuildingMeta = cur?.userData.interactable || null;
    }
    if (hitBuildingMeta?.isSmallPoi) {
      hud.showInspector(hitBuildingMeta);
      return;
    }

    // 3. Click-to-Move Ground / Bridge / Stairs / Indoor Floor
    if (canWalk) {
      const groundHits = raycaster.intersectObjects(getWalkableMeshes(currentEra), false);
      if (groundHits.length > 0) {
        nav.walkTo(groundHits[0].point, { run: isDoubleClick });
        return;
      }
    }

    // 4. Whole Landmarks
    if (hitBuildingMeta) {
      hud.showInspector(hitBuildingMeta);
    }
  });

  // Global Hotkeys (T = era, P = quick takeover/exit, M = map, V = walk/orbit, C = cruise)
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('dialog, input, textarea, select')) return;
    if (e.code === 'KeyT' && !e.repeat) {
      const next = currentEra === 'modern' ? 'ancient' : 'modern';
      applyEra(next, true).then(() => hud.syncEra(next));
    } else if (e.code === 'KeyP' && !e.repeat) {
      if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
        nav.releaseToSafeOrbit();
      } else {
        const roster = actorSys.getRoster(currentEra);
        const firstStu = roster.find((r) => r.role === 'student') || roster[0];
        if (firstStu) takeoverActorById(firstStu.id);
      }
    } else if (e.code === 'KeyM' && !e.repeat) {
      campusMap.openFull();
    } else if (e.code === 'KeyV' && !e.repeat) {
      if (cruise.isActive()) cruise.stop();
      nav.setMode(nav.getMode() === 'walk' ? 'orbit' : 'walk');
    } else if (e.code === 'KeyC' && !e.repeat) {
      if (cruise.isActive()) {
        cruise.stop();
        nav.setMode('orbit');
      } else {
        hud.startDefaultCruise();
      }
    }
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
  });

  // Diagnostic handle for headless browser automated verification (Step 4)
  window.__PJSY_TWIN__ = {
    getStats() {
      const activeActors = actorSys.getActors(currentEra);
      let sportsCount = 0;
      let indoorCount = 0;
      let outsideGateCount = 0;
      let calisthenicsCount = 0;
      let minActorDist = 999;
      for (let i = 0; i < activeActors.length; i++) {
        const a = activeActors[i];
        const { x, z } = a.rig.root.position;
        if (currentEra === 'modern' && x >= -96 && x <= -42 && z >= -98 && z <= -2) sportsCount++;
        if (currentEra === 'modern' && z > 48.0) outsideGateCount++;
        if (a.rig.getActionName() === 'Calisthenics') calisthenicsCount++;
        if (
          (Math.abs(x) <= 14.5 && z <= -17.0 && z >= -30.5) ||
          (currentEra === 'modern' && x >= 30.0 && x <= 42.0 && z <= 4.0 && z >= -26.0) ||
          (currentEra === 'modern' && x >= -40.0 && x <= -28.0 && z <= 2.5 && z >= -24.5) ||
          (currentEra === 'ancient' && z <= -44.2 && z >= -53.2 && Math.abs(x) <= 14.0) ||
          (currentEra === 'ancient' && Math.abs(x) >= 22.8 && Math.abs(x) <= 28.0 && z <= -3.0 && z >= -27.0)
        ) {
          indoorCount++;
        }
        if (a.state !== 'sit' && a.rig.root.visible) {
          for (let j = i + 1; j < activeActors.length; j++) {
            const b = activeActors[j];
            if (b.state === 'sit' || !b.rig.root.visible) continue;
            const d = Math.hypot(x - b.rig.root.position.x, z - b.rig.root.position.z);
            if (d < minActorDist) minActorDist = d;
          }
        }
      }
      return {
        era: currentEra,
        quality: activeQualityTier,
        useBloom: activePreset.useBloom,
        hasComposer: !!composer,
        dpr: renderer.getPixelRatio(),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        textures: renderer.info.memory.textures,
        simTime: twin.getSnapshot().timeText,
        clockMode: twin.getClockMode(),
        weather: {
          mode: currentWeather.mode,
          condition: currentWeather.condition,
          precip: currentWeather.precip,
          tempC: currentWeather.tempC,
          label: currentWeather.label,
        },
        eventId: twin.getSnapshot().eventId,
        gateOpen: twin.getSnapshot().gateOpen,
        ebikeCount: activeEbikeCount,
        totalActiveActors: activeActors.length,
        calisthenicsCount,
        minActorDist: Number(minActorDist.toFixed(3)),
        sportsCount,
        indoorCount,
        outsideGateCount,
        navMode: nav.getMode(),
        controlledActor: nav.getControlledActor()?.name || null,
      };
    },
    setEra: (era) => applyEra(era, false).then(() => hud.syncEra(era)),
    jumpMinute: (min) => twin.jumpToMinute(min, { instant: true }),
    setClockMode: (m) => {
      const pred = m === 'realtime' ? refreshPrediction(realWorldSync.getState().realMinutes) : null;
      return twin.setClockMode(m, pred);
    },
    setWeather: (mode) => realWorldSync.setWeatherMode(mode),
    getWeather: () => realWorldSync.getState(),
    getPrediction: () => refreshPrediction(),
    addLedgerEvent: (ev) => {
      const e = predictionEngine.addEvent(ev || {});
      return { entry: e, prediction: refreshPrediction() };
    },
    ringBell: (type) => twin.ringBell(type, currentEra),
    setSoundMuted: (m) => soundscape.setMuted(m),
    getCameraPos: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    goToSpace: (id) => nav.goToSpace(id),
    goToViewpoint: (id) => nav.goToViewpoint(id),
    takeover: (id, mode = 'actor_tp') => takeoverActorById(id, mode),
    teleport: (x, z) => nav.teleportControlledTo(x, z),
    setViewMode: (m) => nav.setMode(m),
    getRoster: () => actorSys.getRoster(currentEra),
  };

  setTimeout(() => { loadingScreen.classList.add('is-hidden'); }, 150);

  const clock = new THREE.Clock();
  let lastHudClockSync = 0;
  let lastBubbleSync = 0;
  const bubbleVec = new THREE.Vector3();

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.elapsedTime;
    elapsedRef = elapsed;

    twin.update(dt);
    const snap = twin.getSnapshot();
    const isRt = snap.clockMode === 'realtime';
    env.updateBySolarAndWeather({
      minutes: snap.minutes,
      sunElevationDeg: isRt ? currentWeather.sunElevationDeg : null,
      sunAzimuthDeg: isRt ? currentWeather.sunAzimuthDeg : null,
      weather: currentWeather,
    });

    if (nowMs - lastHudClockSync > 350) {
      lastHudClockSync = nowMs;
      hud.syncClock(snap);
      const evTitle = (snap.eventMeta?.modernTitle || '校园实时仿真').split('·')[0].trim();
      campus.updateDynamicInfo({
        simMinutes: snap.minutes,
        ledTop: `苏州市平江实验学校 · ${currentWeather.label || '晴'} ${currentWeather.tempC ?? 18}°C`,
        ledBottom: `${snap.timeText} ${evTitle} · 博学笃行 尚美致远`,
      });
    }

    ground.water.update(elapsed, env.getSkyHex());
    campus.update(dt, elapsed, camera.position);
    actorSys.update(dt, elapsed, camera.position);
    atmosphere.setLanternGlow(env.getLanternBoost());
    atmosphere.update(dt, elapsed, camera.position);

    const focusPos = nav.getPlayerFocusPosition();
    const distToSports = Math.hypot(focusPos.x + 67.5, focusPos.z + 39.0);
    soundscape.setCalisthenicsMusic(currentEra === 'modern' && snap.eventId === 'calisthenics', distToSports);
    const controlled = nav.getControlledActor();
    soundscape.updateAmbience({
      weather: currentWeather,
      isIndoor: isPositionIndoor(focusPos.x, focusPos.z, currentEra),
      distToPanchi: Math.hypot(focusPos.x, focusPos.z - 14.5),
      isMoving: !!(controlled && controlled.path?.length > 0),
      elapsed,
    });

    if (nowMs - lastBubbleSync > 120) {
      lastBubbleSync = nowMs;
      const hints = actorSys.getNearbyDialogueHints(camera.position);
      const projected = [];
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const hint of hints) {
        bubbleVec.set(hint.x, hint.y, hint.z).project(camera);
        if (bubbleVec.z > 1) continue;
        const sx = (bubbleVec.x * 0.5 + 0.5) * w;
        const sy = (-bubbleVec.y * 0.5 + 0.5) * h;
        if (sx >= 60 && sx <= w - 60 && sy >= 64 && sy <= h - 60) {
          projected.push({ ...hint, sx: Math.round(sx), sy: Math.round(sy) });
        }
      }
      hud.updateSpeechBubbles(projected);
    }

    if (cruise.isActive()) {
      cruise.update(dt, camera);
    } else {
      nav.update(dt, elapsed);
    }

    campusMap.update(nowMs, {
      actors: actorSys.getActors(currentEra),
      ebikeCount: currentEra === 'modern' ? activeEbikeCount : 0,
      playerPos: nav.getPlayerFocusPosition(),
      playerYaw: nav.getCameraYaw(),
      controlled: !!nav.getControlledActor(),
    });

    if (activePreset.useBloom && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }
  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('Digital Twin initialization failed:', err);
  const status = document.getElementById('loading-status');
  const stackTop = (err?.stack || '').split('\n').slice(0, 4).join(' | ');
  if (status) status.textContent = `加载出错：${err.message}${stackTop ? ' — ' + stackTop : ''}`;
});
