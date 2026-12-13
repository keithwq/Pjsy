import * as THREE from 'three';

import { QUALITY_PRESETS, detectDefaultQuality, detectHardwareProfile, scheduleBackgroundTask } from './scene/quality.js';
import { setGlobalAnisotropy, setMaterialDetailQuality } from './materials/pbrMaterials.js';
import { createEnvironment } from './scene/environment.js';
import { createGroundSystem } from './scene/ground.js';
import { buildCampus } from './scene/campusBuilder.js';
import { createAtmosphereSystem } from './scene/atmosphere.js';
import { createNavigation } from './scene/navigation.js';
import { createDigitalTwinEngine } from './sim/digitalTwinEngine.js';
import { createRealWorldSync } from './sim/realWorldSync.js';
import { getWalkableMeshes, INTERACTIVE_SEATS, PODIUMS, isPositionIndoor } from './world/campusRegistry.js';
import { createCampusMap } from './ui/campusMap.js';
import { initHud } from './ui/hud.js';

if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}

async function bootstrap() {
  const canvas = document.getElementById('viewport');
  const loadingScreen = document.getElementById('loading-screen');
  const loadingBar = document.getElementById('loading-progress-bar');
  const loadingText = document.getElementById('loading-status');

  const hwProfile = detectHardwareProfile();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: hwProfile.antialias,
    powerPreference: hwProfile.powerPreference,
    stencil: false,
    alpha: false,
  });
  const autoTier = detectDefaultQuality(renderer);
  let activeQualityTier = autoTier;
  let activePreset = QUALITY_PRESETS[activeQualityTier];
  let userLockedQuality = false;

  // Defer heavy normal/ORM PBR maps & HDRI until AFTER Hero GLBs render first frame (cuts startup bandwidth by ~1.1 MB!)
  let heavyStartupDeferred = true;
  setGlobalAnisotropy(activePreset.maxAnisotropy);
  setMaterialDetailQuality({
    useDetailMaps: false,
    canvasScale: activePreset.canvasTexScale,
  });
  document.body.dataset.quality = activeQualityTier;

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
  const env = createEnvironment(scene, renderer, { ...activePreset, deferHdri: true });
  const ground = createGroundSystem(scene);
  const atmosphere = createAtmosphereSystem(scene);

  // 24h Spatio-Temporal Digital Twin Kernel (boots at 16:50, 1x speed -> 17:00 dismissal arrives naturally!)
  const twin = createDigitalTwinEngine({ initialMinutes: 16 * 60 + 50, initialSpeed: 1 });
  const realWorldSync = createRealWorldSync();
  let currentWeather = realWorldSync.getState();

  // Lazy-split Secondary Subsystems (Soundscape, PredictionEngine, TourCruise) out of critical startup bundle!
  let realSound = null;
  let soundPromise = null;
  let soundMuted = false;
  let soundSuspended = false;
  function ensureSoundscape() {
    if (realSound) return Promise.resolve(realSound);
    if (!soundPromise) {
      soundPromise = import('./scene/soundscape.js').then(({ createSoundscape }) => {
        realSound = createSoundscape({ initialMuted: soundMuted });
        if (soundSuspended) realSound.setSuspended(true);
        return realSound;
      });
    }
    return soundPromise;
  }
  const soundscape = {
    unlock() { ensureSoundscape().then((s) => s.unlock()); },
    playBell(type) { if (!soundMuted) ensureSoundscape().then((s) => s.playBell(type)); },
    setCalisthenicsMusic(active, dist) { if (realSound) realSound.setCalisthenicsMusic(active, dist); },
    updateAmbience(opts) { if (realSound) realSound.updateAmbience(opts); },
    setMuted(m) {
      soundMuted = !!m;
      if (realSound) realSound.setMuted(soundMuted);
      else if (!soundMuted) ensureSoundscape();
      return soundMuted;
    },
    toggleMute() { return this.setMuted(!soundMuted); },
    isMuted: () => (realSound ? realSound.isMuted() : soundMuted),
    setSuspended(susp) {
      soundSuspended = !!susp;
      if (realSound) realSound.setSuspended(soundSuspended);
    },
  };

  let realPredEngine = null;
  let predPromise = null;
  function ensurePredictionEngine() {
    if (realPredEngine) return Promise.resolve(realPredEngine);
    if (!predPromise) {
      predPromise = import('./sim/predictionEngine.js').then(({ createPredictionEngine }) => {
        realPredEngine = createPredictionEngine();
        return realPredEngine;
      });
    }
    return predPromise;
  }

  const unlockAudioOnce = () => {
    soundscape.unlock();
    window.removeEventListener('pointerdown', unlockAudioOnce);
    window.removeEventListener('keydown', unlockAudioOnce);
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  loadingText.textContent = '正在呈现百年校舍与泮池银杏景致…';
  const campus = await buildCampus(
    scene,
    currentEra,
    (ratio) => {
      loadingBar.style.width = `${Math.round(12 + ratio * 84)}%`;
    },
    { onShadowDirty: () => env.requestShadowRefresh() }
  );
  campus.setTreeCanopyShadow(activePreset.treeCanopyShadow);
  campus.setDisposeInactiveEra(activePreset.disposeInactiveEra);

  // Non-blocking Actor System: lazy-imported AFTER first frame so ~107 KB of character/AI code
  // stays out of the critical JS bundle and streams smoothly right after hero campus renders!
  let realActorSys = null;
  let actorSysPromise = null;
  let pendingActorBudget = [activePreset.maxActors, activePreset.npcFarThrottle, activePreset.lod1Distance, activePreset.disposeInactiveEra];
  let pendingActorWeather = currentWeather;
  function ensureActorSystem() {
    if (realActorSys) return Promise.resolve(realActorSys);
    if (!actorSysPromise) {
      actorSysPromise = import('./sim/actorSystem.js').then(({ createActorSystem }) =>
        createActorSystem(scene, currentEra, {
          deferInitialLoad: true,
          onEraReady(readyEra) {
            if (readyEra === currentEra) {
              const snapNow = twin.getSnapshot();
              realActorSys.applyScheduleEvent(snapNow, { instant: true, onlyEra: readyEra });
              env.requestShadowRefresh();
            }
          },
        })
      ).then((sys) => {
        realActorSys = sys;
        sys.setQualityBudget(...pendingActorBudget);
        if (pendingActorWeather) sys.setWeather(pendingActorWeather);
        return sys;
      });
    }
    return actorSysPromise;
  }
  const actorSys = {
    get interactableMeshes() { return realActorSys ? realActorSys.interactableMeshes : []; },
    startBackgroundLoad() { return ensureActorSystem().then((sys) => sys.startBackgroundLoad()); },
    async setEra(era) {
      if (realActorSys) return realActorSys.setEra(era);
      return ensureActorSystem().then((sys) => sys.setEra(era));
    },
    setQualityBudget(maxActors, farThrottle, lod1Distance, disposeInactive) {
      pendingActorBudget = [maxActors, farThrottle, lod1Distance, disposeInactive];
      if (realActorSys) realActorSys.setQualityBudget(maxActors, farThrottle, lod1Distance, disposeInactive);
    },
    setWeather(w) {
      pendingActorWeather = w;
      if (realActorSys) realActorSys.setWeather(w);
    },
    applyScheduleEvent(snap, opts) { if (realActorSys) realActorSys.applyScheduleEvent(snap, opts); },
    getActors(era = currentEra) { return realActorSys ? realActorSys.getActors(era) : []; },
    getRoster(era = currentEra) { return realActorSys ? realActorSys.getRoster(era) : []; },
    takeoverActor(id) { return realActorSys ? realActorSys.takeoverActor(id) : null; },
    releaseTakeover() { if (realActorSys) realActorSys.releaseTakeover(); },
    triggerTeacherLecture(room, t) { if (realActorSys) realActorSys.triggerTeacherLecture(room, t); },
    update(dt, elapsed, cam) { if (realActorSys) realActorSys.update(dt, elapsed, cam); },
    getNearbyDialogueHints(pos) { return realActorSys ? realActorSys.getNearbyDialogueHints(pos) : []; },
  };
  loadingBar.style.width = '100%';

  let hud = null;
  let campusMap = null;
  let elapsedRef = 0;

  const nav = createNavigation(camera, canvas, scene, {
    getWallOccluders: (era) => [...campus.getWallOccluders(era), ...ground.getWallOccluders(era)],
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

  function computePredWithEngine(engine, targetMin = null) {
    const snap = twin.getSnapshot();
    const min = typeof targetMin === 'number' ? targetMin : snap.minutes;
    const pred = engine.predict({
      date: currentWeather.realDate || new Date(),
      minutes: min,
      weather: currentWeather,
      era: currentEra,
    });
    if (hud) hud.renderPrediction(pred);
    return pred;
  }

  function refreshPrediction(targetMin = null) {
    if (realPredEngine) {
      return computePredWithEngine(realPredEngine, targetMin);
    }
    ensurePredictionEngine().then((eng) => computePredWithEngine(eng, targetMin));
    return null;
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
      ensurePredictionEngine().then((eng) => {
        const pred = computePredWithEngine(eng, snap.minutes);
        twin.applyPredictedState(pred, { instant: false, era: currentEra });
      });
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

  async function applyQuality(tier, { manual = false } = {}) {
    if (manual) userLockedQuality = true;
    const p = QUALITY_PRESETS[tier] || QUALITY_PRESETS.balanced;
    activeQualityTier = p.id;
    activePreset = p;
    document.body.dataset.quality = p.id;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    setGlobalAnisotropy(p.maxAnisotropy);
    setMaterialDetailQuality({
      useDetailMaps: heavyStartupDeferred ? false : p.useDetailMaps,
      canvasScale: p.canvasTexScale,
    });
    env.setHdriDeferred(heavyStartupDeferred);
    env.setQualityOptions({
      shadowSize: p.shadowSize,
      shadowType: p.shadowType,
      frustum: p.shadowFrustum,
      enableHdri: p.useHdri,
      enablePointLights: p.usePointLights,
    });
    const snapNow = twin.getSnapshot();
    const isRtNow = snapNow.clockMode === 'realtime';
    env.updateBySolarAndWeather({
      minutes: snapNow.minutes,
      sunElevationDeg: isRtNow ? currentWeather.sunElevationDeg : null,
      sunAzimuthDeg: isRtNow ? currentWeather.sunAzimuthDeg : null,
      weather: currentWeather,
      force: true,
    });
    campus.setTreeCanopyShadow(p.treeCanopyShadow);
    campus.setDisposeInactiveEra(p.disposeInactiveEra);
    atmosphere.setLeafCount(p.fallingLeaves);
    actorSys.setQualityBudget(p.maxActors, p.npcFarThrottle, p.lod1Distance, p.disposeInactiveEra);

    const snap = twin.getSnapshot();
    activeEbikeCount = snap.showEbikes ? Math.round(p.maxEbikes * (snap.ebikeRatio || 0)) : 0;
    campus.setEbikeCount(activeEbikeCount);

    if (p.useBloom) {
      await ensureBloomComposer();
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
      composer.setSize(window.innerWidth, window.innerHeight);
    }
    if (hud) hud.syncQuality?.(p.id);
  }

  async function applyEra(era, withRipple = true, { deferActors = false } = {}) {
    if (era === currentEra && withRipple) return era;
    // Release takeover cleanly before switching eras
    if (nav.getControlledActor()) {
      actorSys.releaseTakeover();
      nav.setControlledActor(null);
    }
    currentEra = era;
    // Lazy-load the target era's buildings + characters seamlessly
    if (deferActors) {
      await campus.setEra(era);
    } else {
      await Promise.all([campus.setEra(era), actorSys.setEra(era)]);
    }
    ground.setEra(era);
    atmosphere.setEra(era);
    nav.setEra(era);
    cruise.setEra(era);
    // If camera is inside Dacheng Hall when switching eras, smoothly re-frame to the target era's optimal indoor vantage!
    if (
      Math.abs(camera.position.x) <= 14.5 &&
      camera.position.z >= -30.5 &&
      camera.position.z <= -17.0 &&
      nav.getMode() === 'orbit'
    ) {
      nav.goToViewpoint('dacheng_in');
    }
    if (campusMap) campusMap.setEra(era);
    if (withRipple) atmosphere.triggerEraRipple(era);
    const snap = twin.getSnapshot();
    actorSys.applyScheduleEvent(snap, { instant: true, onlyEra: era });
    if (hud) hud.syncClock(snap);
    return era;
  }

  let realCruise = null;
  let cruisePromise = null;
  let cruiseSpeedState = 1.0;
  let cruiseAutoEraState = false;
  function ensureCruise() {
    if (realCruise) return Promise.resolve(realCruise);
    if (!cruisePromise) {
      cruisePromise = import('./scene/tourCruise.js').then(({ createTourCruise }) => {
        realCruise = createTourCruise({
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
        realCruise.setEra(currentEra);
        realCruise.setSpeed(cruiseSpeedState);
        realCruise.setAutoEraSwitch(cruiseAutoEraState);
        return realCruise;
      });
    }
    return cruisePromise;
  }
  const cruise = {
    isActive: () => (realCruise ? realCruise.isActive() : false),
    start(routeId) { ensureCruise().then((c) => c.start(routeId)); },
    stop() { if (realCruise) realCruise.stop(); },
    togglePause() { if (realCruise) realCruise.togglePause(); },
    jumpStop(d) { if (realCruise) realCruise.jumpStop(d); },
    setSpeed(m) { cruiseSpeedState = m; if (realCruise) realCruise.setSpeed(m); },
    setAutoEraSwitch(v) { cruiseAutoEraState = !!v; if (realCruise) realCruise.setAutoEraSwitch(v); },
    setEra(e) { if (realCruise) realCruise.setEra(e); },
    update(dt, cam) { if (realCruise) realCruise.update(dt, cam); },
  };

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
      if (hud) {
        hud.syncActiveViewpoint(null);
        if (space.indoor) {
          hud.showToast(`已进入室内：${space.name}（按 Esc 返回全景）`);
        }
      }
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
    onMiniVisibilityChange(visible) {
      if (hud) hud.syncMiniMapVisible(visible);
    },
  });

  await applyQuality(activeQualityTier);
  await applyEra('modern', false, { deferActors: true });
  syncTwinSnapshot(twin.getSnapshot(), { reason: 'init', instant: true });
  // Ensure invisible indoor zones are culled before initial shader compilation & Frame 1!
  campus.update(0, 0, camera.position);
  if (typeof renderer.compileAsync === 'function') {
    await renderer.compileAsync(scene, camera).catch(() => {});
  }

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
      applyQuality(tier, { manual: true });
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
      if (nextMode === 'realtime') {
        ensurePredictionEngine().then((eng) => {
          const pred = computePredWithEngine(eng, wNow.realMinutes);
          twin.setClockMode('realtime', pred);
          hud.syncClockMode('realtime');
        });
      } else {
        twin.setClockMode('sim', null);
        hud.syncClockMode('sim');
      }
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
      ensurePredictionEngine().then((eng) => {
        const pred = computePredWithEngine(eng, wNow.realMinutes);
        twin.setClockMode('realtime', pred);
        hud.syncClockMode('realtime');
      });
    },
    onTestBell() {
      const pred = refreshPrediction();
      soundscape.unlock();
      soundscape.playBell(pred?.bellType || (currentEra === 'ancient' ? 'ming_cloud_gong' : 'class_bell'));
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
      ensurePredictionEngine().then((eng) => {
        eng.addEvent({
          title,
          eventType,
          date: currentWeather.realDate || new Date(),
        });
        const pred = computePredWithEngine(eng);
        hud.showToast(`已记录今日事件至30天台账，最新预测：${pred.title}`);
      });
    },
    onApplyCustomEvent(min, eventType) {
      twin.scheduleCustomEvent(min, eventType);
    },
    onOpenFullMap() {
      campusMap.openFull();
    },
    onCloseMiniMap() {
      campusMap.closeMini();
    },
    onOpenMiniMap() {
      campusMap.openMini();
    },
    onToggleMiniMap() {
      return campusMap.toggleMini();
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
    onExitWalkMode() {
      nav.setMode('orbit');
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
    onFocusMeta(meta) {
      if (!meta?.position) return;
      if (cruise.isActive()) cruise.stop();
      const zoomDist = meta.isSmallPoi ? 5.2 : meta.isActor ? 7.0 : 28.0;
      nav.focusPoint(meta.position, { zoomDist, dur: 0.6 });
      hud.syncActiveViewpoint(null);
    },
    onEnterMeta(meta) {
      const vp = currentEra === 'ancient'
        ? (meta?.enterViewpointAncient || meta?.enterViewpoint)
        : (meta?.enterViewpointModern || meta?.enterViewpoint);
      if (!vp) return;
      if (cruise.isActive()) cruise.stop();
      if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
      }
      nav.goToViewpoint(vp);
      hud.syncActiveViewpoint(vp);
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
  hud.syncMiniMapVisible(campusMap.isMiniOpen());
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

  let lastHoverCheck = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons !== 0 || nav.getMode() !== 'orbit' || cruise.isActive()) {
      if (canvas.style.cursor !== '') canvas.style.cursor = '';
      if (canvas.title !== '') canvas.title = '';
      return;
    }
    const now = performance.now();
    if (now - lastHoverCheck < 95) return;
    lastHoverCheck = now;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const smallHits = raycaster.intersectObjects(campus.smallPoiMeshes.filter(isObjVisible), false);
    if (smallHits.length > 0 && smallHits[0].object.userData.interactable) {
      const meta = smallHits[0].object.userData.interactable;
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      canvas.style.cursor = 'pointer';
      canvas.title = enterVp ? `${meta.name} · 单击查看进入方式` : `${meta.name} · 单击查看详情`;
      return;
    }

    const landmarkHits = raycaster.intersectObjects(campus.landmarkHitMeshes.filter(isObjVisible), false);
    if (landmarkHits.length > 0 && landmarkHits[0].object.userData.interactable) {
      const meta = landmarkHits[0].object.userData.interactable;
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      canvas.style.cursor = 'pointer';
      canvas.title = enterVp ? `${meta.name} · 单击查看 / 双击直接进入室内` : `${meta.name} · 单击查看详情`;
      return;
    }

    if (canvas.style.cursor !== '') canvas.style.cursor = '';
    if (canvas.title !== '') canvas.title = '';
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

    // 2.5 Small Historical Relics / Steles / Indoor Exhibits (instant check against small POI proxies!)
    const smallHits = raycaster.intersectObjects(campus.smallPoiMeshes.filter(isObjVisible), false);
    if (smallHits.length > 0 && smallHits[0].object.userData.interactable) {
      const poi = smallHits[0].object.userData.interactable;
      if (isDoubleClick && mode === 'orbit') {
        nav.focusPoint(poi.position || smallHits[0].point, { zoomDist: 4.6, dur: 0.48 });
      }
      hud.showInspector(poi);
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

    // 3.5 Double-click indoor floor while already indoors -> glide smoothly to that exhibit spot!
    const cameraIndoor = isPositionIndoor(camera.position.x, camera.position.z, currentEra);
    if (isDoubleClick && mode === 'orbit' && cameraIndoor) {
      const floorHits = raycaster.intersectObjects(getWalkableMeshes(currentEra), false);
      if (floorHits.length > 0) {
        nav.focusPoint(floorHits[0].point, { zoomDist: 4.8, dur: 0.48 });
        hud.syncActiveViewpoint(null);
        return;
      }
    }

    // 4. Whole Landmarks (lightweight bounding-box proxy raycast: ~168 tris instead of 110,000+!)
    const landmarkHits = raycaster.intersectObjects(campus.landmarkHitMeshes.filter(isObjVisible), false);
    if (landmarkHits.length > 0 && landmarkHits[0].object.userData.interactable) {
      const meta = landmarkHits[0].object.userData.interactable;
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      if (isDoubleClick && mode === 'orbit') {
        if (enterVp && !cameraIndoor) {
          nav.goToViewpoint(enterVp);
          hud.syncActiveViewpoint(enterVp);
          hud.showToast(`已直达室内：${meta.name.replace(/（.*?）/g, '')}（按 Esc 返回全景）`);
        } else {
          nav.focusPoint(landmarkHits[0].point, { zoomDist: cameraIndoor ? 5.0 : 26, dur: 0.55 });
          hud.syncActiveViewpoint(null);
        }
        return;
      }
      hud.showInspector(meta);
      return;
    }

    // 5. Double-click Ground / Walkable Surfaces in Orbit mode -> smoothly move clicked point to center of view!
    if (isDoubleClick && mode === 'orbit') {
      const groundHits = raycaster.intersectObjects(getWalkableMeshes(currentEra), false);
      if (groundHits.length > 0) {
        nav.focusPoint(groundHits[0].point, { dur: 0.52 });
        hud.syncActiveViewpoint(null);
      }
    }
  });

  // Global Hotkeys (1-6 quick viewpoints/indoor, Esc = exit indoor, T = era, P = takeover, M = map, V = walk/orbit, C = cruise)
  const QUICK_VIEWPOINT_KEYS = {
    Digit1: 'overview',
    Digit2: 'dacheng',
    Digit3: 'dacheng_in',
    Digit4: 'classroom_in',
    Digit5: 'library_in',
    Digit6: 'changyuan_in',
  };
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('dialog, input, textarea, select')) return;
    if (QUICK_VIEWPOINT_KEYS[e.code] && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const vpId = QUICK_VIEWPOINT_KEYS[e.code];
      if (cruise.isActive()) cruise.stop();
      if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
      }
      nav.goToViewpoint(vpId);
      hud.syncActiveViewpoint(vpId);
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      if (cruise.isActive()) {
        cruise.stop();
        nav.setMode('orbit');
      } else if (nav.getControlledActor()) {
        actorSys.releaseTakeover();
        nav.setControlledActor(null);
        nav.releaseToSafeOrbit();
      } else if (isPositionIndoor(camera.position.x, camera.position.z, currentEra) || nav.getMode() === 'walk') {
        nav.goToViewpoint('overview');
        hud.syncActiveViewpoint('overview');
      }
      return;
    }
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
        if (currentEra === 'modern' && x >= -75 && x <= -24 && z >= -81 && z <= 12.5) sportsCount++;
        if (currentEra === 'modern' && z > 48.0) outsideGateCount++;
        if (a.rig.getActionName() === 'Calisthenics') calisthenicsCount++;
        if (
          (Math.abs(x) <= 14.5 && z <= -17.0 && z >= -30.5) ||
          (currentEra === 'modern' && x >= 30.0 && x <= 42.0 && z <= 4.0 && z >= -26.0) ||
          (currentEra === 'modern' && x >= -45.0 && x <= -21.0 && z <= 44.5 && z >= 34.6) ||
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
      let pointLightCount = 0;
      scene.traverse((o) => { if (o.isPointLight && o.visible) pointLightCount++; });
      let lod1Actors = 0;
      for (const a of activeActors) {
        if (a.rig.root.visible && a.rig.getLodLevel?.() === 1) lod1Actors++;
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
        pointLights: pointLightCount,
        shadowAutoUpdate: renderer.shadowMap.autoUpdate,
        lod1Actors,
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
    setClockMode: async (m) => {
      const eng = m === 'realtime' ? await ensurePredictionEngine() : null;
      const pred = eng ? computePredWithEngine(eng, realWorldSync.getState().realMinutes) : null;
      return twin.setClockMode(m, pred);
    },
    setWeather: (mode) => realWorldSync.setWeatherMode(mode),
    getWeather: () => realWorldSync.getState(),
    getPrediction: async () => {
      const eng = await ensurePredictionEngine();
      return computePredWithEngine(eng);
    },
    addLedgerEvent: async (ev) => {
      const eng = await ensurePredictionEngine();
      const e = eng.addEvent(ev || {});
      return { entry: e, prediction: computePredWithEngine(eng) };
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

  // Reveal interactive Hero Campus immediately on first painted frame!
  requestAnimationFrame(() => { loadingScreen.classList.add('is-hidden'); });

  // Progressive Post-First-Paint Streaming (zero critical-path blocking!):
  // 1) Tier-2 secondary exterior wings/props/ebikes + 7 sculpted characters stream first
  // 2) Heavy PBR normal/ORM detail maps & low-priority HDRI upgrade only AFTER characters & secondary wings settle,
  //    avoiding bandwidth contention on slow links!
  scheduleBackgroundTask(() => {
    const streamPromise = campus.startBackgroundStream();
    const actorsPromise = actorSys.startBackgroundLoad();
    Promise.allSettled([streamPromise, actorsPromise]).then(() => {
      scheduleBackgroundTask(() => {
        heavyStartupDeferred = false;
        setMaterialDetailQuality({
          useDetailMaps: activePreset.useDetailMaps,
          canvasScale: activePreset.canvasTexScale,
        });
        env.setHdriDeferred(false);
        const snapPost = twin.getSnapshot();
        const isRtPost = snapPost.clockMode === 'realtime';
        env.updateBySolarAndWeather({
          minutes: snapPost.minutes,
          sunElevationDeg: isRtPost ? currentWeather.sunElevationDeg : null,
          sunAzimuthDeg: isRtPost ? currentWeather.sunAzimuthDeg : null,
          weather: currentWeather,
          force: true,
        });
      }, 120);
    });
  }, 40);

  // Warm prediction module in idle background
  scheduleBackgroundTask(() => { ensurePredictionEngine(); }, 650);

  const clock = new THREE.Clock();
  let lastHudClockSync = 0;
  let lastBubbleSync = 0;
  let lastRenderedFrameMs = 0;
  let isPageHidden = document.hidden;
  let isWindowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  const mapDialogEl = document.getElementById('map-dialog');
  const predictDialogEl = document.getElementById('predict-dialog');
  const aboutDialogEl = document.getElementById('about-dialog');
  const bubbleVec = new THREE.Vector3();

  // Sliding-window Auto-FPS Governor (steps down quality smoothly on struggling old PCs/phones)
  let fpsSampleStartMs = performance.now() + 4000;
  let fpsSampleFrames = 0;

  const wakeRenderImmediately = () => {
    if (!isWindowFocused) {
      isWindowFocused = true;
      lastRenderedFrameMs = 0;
      fpsSampleStartMs = performance.now() + 1500;
      fpsSampleFrames = 0;
    }
  };
  window.addEventListener('focus', wakeRenderImmediately);
  window.addEventListener('blur', () => { isWindowFocused = false; });
  window.addEventListener('pointerdown', wakeRenderImmediately, { passive: true });
  window.addEventListener('pointermove', wakeRenderImmediately, { passive: true });
  window.addEventListener('wheel', wakeRenderImmediately, { passive: true });
  window.addEventListener('keydown', wakeRenderImmediately, { passive: true });

  document.addEventListener('visibilitychange', () => {
    isPageHidden = document.hidden;
    soundscape.setSuspended(isPageHidden);
    if (isPageHidden) {
      clock.stop();
    } else {
      clock.start();
      clock.getDelta();
      fpsSampleStartMs = performance.now() + 2000;
      fpsSampleFrames = 0;
      env.requestShadowRefresh();
    }
  });

  function animate(nowMs) {
    requestAnimationFrame(animate);
    if (isPageHidden) return;

    // 100% Zero-Visual-Loss Eco Throttling: ONLY drop to 12 FPS when a modal dialog covers the screen or window is unfocused!
    const isOccludedOrUnfocused =
      !isWindowFocused ||
      !!(mapDialogEl?.open || predictDialogEl?.open || aboutDialogEl?.open);
    const capFps = isOccludedOrUnfocused ? 12 : (activePreset.targetFps || 0);
    if (capFps > 0 && lastRenderedFrameMs > 0) {
      const minIntervalMs = 1000 / capFps - 1.2;
      if (nowMs - lastRenderedFrameMs < minIntervalMs) return;
    }
    lastRenderedFrameMs = nowMs;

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

    ground.water.update(elapsed, env.getSkyHex(), camera.position);
    campus.update(dt, elapsed, camera.position);
    actorSys.update(dt, elapsed, camera);
    atmosphere.setLanternGlow(env.getLanternBoost());
    const camIsIndoor = isPositionIndoor(camera.position.x, camera.position.z, currentEra);
    atmosphere.update(dt, elapsed, camera.position, camIsIndoor);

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

    if (nowMs - lastBubbleSync > 140) {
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
      playerPos: focusPos,
      playerYaw: nav.getCameraYaw(),
      controlled: !!controlled,
    });

    env.tickShadow(focusPos, campus.isGateAnimating());

    if (activePreset.useBloom && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    // Auto-FPS Governor check (3.5s sliding window ONLY when window is actively focused & unoccluded!)
    if (!isOccludedOrUnfocused && !userLockedQuality && activeQualityTier !== 'low' && nowMs >= fpsSampleStartMs) {
      fpsSampleFrames += 1;
      const windowDur = nowMs - fpsSampleStartMs;
      if (windowDur >= 3500) {
        const avgFps = (fpsSampleFrames * 1000) / windowDur;
        if (avgFps < 25) {
          const nextTier = activeQualityTier === 'high' ? 'balanced' : 'low';
          const nextLabel = QUALITY_PRESETS[nextTier].label;
          applyQuality(nextTier, { manual: false });
          if (hud) hud.showToast(`检测到当前设备负载较高，已自动优化至「${nextLabel}」流畅省电模式`);
          fpsSampleStartMs = nowMs + 4000;
        } else {
          fpsSampleStartMs = nowMs;
        }
        fpsSampleFrames = 0;
      }
    }
  }
  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('Digital Twin initialization failed:', err);
  const status = document.getElementById('loading-status');
  if (status) status.textContent = '场景加载遇到一点问题，请刷新页面重试';
});
