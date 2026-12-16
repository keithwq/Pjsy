import { createGiftRoute, createStoryScene } from './scene/giftRoute.js';
import { caption, fact, gateLines, sceneNote } from './content/facts.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

import { QUALITY_PRESETS, detectDefaultQuality, detectHardwareProfile, assetUrl, loadWithRetry } from './scene/quality.js';
import { setGlobalAnisotropy, setMaterialDetailQuality, enhanceModelMaterials } from './materials/pbrMaterials.js';
import { createEnvironment } from './scene/environment.js';
import { createGroundSystem } from './scene/ground.js';
import { buildCampus } from './scene/campusBuilder.js';
import { createAtmosphereSystem } from './scene/atmosphere.js';
import { createNavigation } from './scene/navigation.js';
import { createDigitalTwinEngine, DAILY_SCENES, formatSimTime } from './sim/digitalTwinEngine.js';
import { OPENING_SCENE, SCENE_TIMES, sceneWeather } from './sim/realWorldSync.js';
import { CAMPUS_SPACES, getWalkableMeshes, INTERACTIVE_SEATS, PODIUMS, keepCameraOutside, isPositionIndoor } from './world/campusRegistry.js';
import { createCampusMap } from './ui/campusMap.js';
import { initHud, plain, findOpenPopover } from './ui/hud.js';

if (import.meta.env.PROD && typeof navigator !== 'undefined') {
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker?.register?.(`${import.meta.env.BASE_URL}sw.js`)?.catch?.(() => {});
    }
  } catch {
    // Restricted storage contexts may deny ServiceWorker access.
  }
}

function populateStaticArchive(era = 'modern') {
  const root = document.getElementById('archive-content');
  if (!root || root.childElementCount > 0) return;
  const lead = document.createElement('p');
  lead.className = 'dialog-lead';
  lead.textContent = '家长作品 · ' + (sceneNote[era] || sceneNote.modern) + ' 展开条目可查出处。';
  root.replaceChildren(lead);
  const groups = [
    ['校园里的故事', 'pinning', 'guide', 'motto', 'badge'],
    ['县学与今天的校址', 'move', 'works', 'lecture', 'origin'],
    ['小学堂与学校今名', 'west', 'east', 'name'],
    ['大成殿与展馆', 'hall', 'exhibit'],
  ];
  for (const [heading, ...ids] of groups) {
    const section = document.createElement('section');
    section.className = 'dialog-card';
    const title = document.createElement('h2');
    title.textContent = heading;
    section.append(title);
    for (const id of ids) {
      const item = fact(id);
      const details = document.createElement('details');
      details.dataset.fact = id;
      const summary = document.createElement('summary');
      summary.textContent = caption(id);
      const note = document.createElement('p');
      note.textContent = item.scope;
      details.append(summary, note);
      if (item.source) {
        const cite = document.createElement('small');
        cite.textContent = [item.source.title, item.source.page, item.source.section].filter(Boolean).join(' · ');
        details.append(cite);
      }
      section.append(details);
    }
    root.append(section);
  }
}

function openStaticArchiveDialog() {
  populateStaticArchive('modern');
  const about = document.getElementById('about-dialog');
  if (!about) return;
  const tabBtns = about.querySelectorAll('[role="tab"]');
  tabBtns.forEach((btn) => {
    if (btn.dataset.fallbackWired) return;
    btn.dataset.fallbackWired = '1';
    btn.addEventListener('click', () => {
      const targetId = btn.id;
      tabBtns.forEach((t) => {
        const selected = t === btn;
        t.setAttribute('aria-selected', String(selected));
        t.tabIndex = selected ? 0 : -1;
      });
      about.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
        panel.hidden = panel.getAttribute('aria-labelledby') !== targetId;
      });
    });
  });
  if (!about.open) {
    if (typeof about.showModal === 'function') about.showModal();
    else about.setAttribute('open', '');
  }
}

async function bootstrap() {
  const canvas = document.getElementById('viewport');
  const loadingScreen = document.getElementById('loading-screen');
  const loadingCard = document.getElementById('loading-card');
  const loadingBar = document.getElementById('loading-progress-bar');
  const loadingText = document.getElementById('loading-status');
  const loadingActions = document.getElementById('loading-actions');
  const loadingRetryBtn = document.getElementById('loading-retry-btn');
  const loadingArchiveBtn = document.getElementById('loading-archive-btn');
  const loadingStaticHelp = document.getElementById('loading-static-help');

  let retryResolver = null;
  let retryLocked = false;
  loadingArchiveBtn?.addEventListener('click', () => {
    if (loadingStaticHelp) loadingStaticHelp.open = true;
    openStaticArchiveDialog();
  });
  loadingRetryBtn?.addEventListener('click', () => {
    if (!retryResolver || retryLocked) return;
    retryLocked = true;
    loadingRetryBtn.disabled = true;
    loadingRetryBtn.textContent = '正在重试…';
    const done = retryResolver;
    retryResolver = null;
    done();
  });

  function showLoadingFallback({ message, urgent = false, canRetry = false, expandHelp = !canRetry } = {}) {
    if (loadingText && message) loadingText.textContent = message;
    if (loadingScreen) {
      loadingScreen.setAttribute('role', urgent ? 'alert' : 'status');
      loadingScreen.setAttribute('aria-live', urgent ? 'assertive' : 'polite');
      loadingScreen.classList.remove('is-hidden');
    }
    if (loadingActions) loadingActions.hidden = false;
    if (loadingRetryBtn) {
      loadingRetryBtn.hidden = !canRetry;
      loadingRetryBtn.disabled = false;
      loadingRetryBtn.textContent = '重试加载';
    }
    if (loadingStaticHelp && expandHelp) loadingStaticHelp.open = true;
    retryLocked = false;
    const target = (canRetry && loadingRetryBtn) ? loadingRetryBtn : (loadingArchiveBtn || loadingCard);
    try { target?.focus?.(); } catch {}
  }

  function hideLoadingOverlay() {
    if (loadingActions) loadingActions.hidden = true;
    if (loadingScreen) {
      loadingScreen.setAttribute('role', 'status');
      loadingScreen.setAttribute('aria-live', 'polite');
      loadingScreen.classList.add('is-hidden');
    }
  }

  function waitForUserRetry(message) {
    return new Promise((resolve) => {
      retryResolver = resolve;
      showLoadingFallback({ message, urgent: true, canRetry: true, expandHelp: true });
    });
  }

  const hwProfile = detectHardwareProfile();
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: hwProfile.antialias,
      powerPreference: hwProfile.powerPreference,
      stencil: false,
      alpha: false,
    });
    if (!renderer?.getContext?.()) throw new Error('WebGL context unavailable');
  } catch (err) {
    console.warn('WebGL initialization unavailable:', err);
    if (loadingBar) loadingBar.style.width = '0%';
    showLoadingFallback({
      message: '当前设备或浏览器未开启 WebGL 三维渲染，可展开下方古今静态预览与校史档案，或换用系统浏览器访问。',
      urgent: true,
      canRetry: false,
      expandHelp: true,
    });
    return;
  }
  const autoTier = detectDefaultQuality(renderer);
  let activeQualityTier = autoTier;
  let activePreset = QUALITY_PRESETS[activeQualityTier];
  let userLockedQuality = false;

  // Automatic balanced mode keeps the story's sky and materials on handoff.
  // Changing both in the first free-roam frame causes a synchronous shader stall.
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
  let bloomPromise = null;
  function disposeBloomComposer() {
    if (!composer && !bloomPass && !bloomPromise) return;
    bloomPass?.dispose?.();
    composer?.renderTarget1?.dispose?.();
    composer?.renderTarget2?.dispose?.();
    composer?.dispose?.();
    composer = null;
    bloomPass = null;
    bloomPromise = null;
  }
  async function ensureBloomComposer() {
    if (composer) return;
    if (!bloomPromise) {
      bloomPromise = Promise.all([
        import('three/examples/jsm/postprocessing/EffectComposer.js'),
        import('three/examples/jsm/postprocessing/RenderPass.js'),
        import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
        import('three/examples/jsm/postprocessing/OutputPass.js'),
      ]).then(([
        { EffectComposer },
        { RenderPass },
        { UnrealBloomPass },
        { OutputPass },
      ]) => {
        if (!activePreset.useBloom) return;
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.16, 0.42, 0.90);
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());
        composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.maxDpr));
        composer.setSize(window.innerWidth, window.innerHeight);
      }).finally(() => {
        bloomPromise = null;
      });
    }
    return bloomPromise;
  }

  let currentEra = 'modern';
  let requestedEra = currentEra;
  let eraRequest = 0;
  const otherEra = () => requestedEra === 'modern' ? 'ancient' : 'modern';
  const env = createEnvironment(scene, renderer, { ...activePreset, deferHdri: true });
  const ground = createGroundSystem(scene);
  const atmosphere = createAtmosphereSystem(scene);
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionPreference.matches;

  // Keep the opening light fixed until the visitor starts the scene clock.
  const twin = createDigitalTwinEngine({ initialMinutes: OPENING_SCENE.minutes, initialSpeed: 0 });
  let currentWeather = sceneWeather();

  // Load audio and tours outside the critical startup path.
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
    unlock() {
      if (realSound) {
        realSound.unlock();
        return;
      }
      ensureSoundscape().then((s) => s.unlock()).catch(() => { soundPromise = null; });
    },
    playBell(type) {
      // Never queue a cue behind import, user activation, mute or tab restoration.
      if (!soundMuted && !soundSuspended) realSound?.playBell(type);
    },
    cancelBell() { realSound?.cancelBell(); },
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
    isRunning: () => (realSound ? realSound.isRunning() : false),
    setSuspended(susp) {
      soundSuspended = !!susp;
      if (realSound) realSound.setSuspended(soundSuspended);
    },
  };

  const UNLOCK_EVENTS = ['click', 'touchend', 'pointerdown', 'keydown'];
  const removeAudioUnlockListeners = () => {
    for (const evt of UNLOCK_EVENTS) window.removeEventListener(evt, unlockAudioUntilRunning);
  };
  const unlockAudioUntilRunning = (event) => {
    if (event.target?.closest?.('#btn-more-open, #btn-about-open, #about-dialog, #btn-sound-toggle')) return;
    soundscape.unlock();
    if (soundscape.isRunning() || soundMuted) {
      removeAudioUnlockListeners();
      return;
    }
    setTimeout(() => {
      if (soundscape.isRunning() || soundMuted) removeAudioUnlockListeners();
    }, 250);
  };
  for (const evt of UNLOCK_EVENTS) {
    window.addEventListener(evt, unlockAudioUntilRunning, { passive: true });
  }

  loadingText.textContent = '正在铺开庭院、泮池与银杏…';
  const storyLoader = new GLTFLoader();
  storyLoader.setMeshoptDecoder(MeshoptDecoder);
  let storyCastCache = null;
  let storyCastInflight = null;
  async function loadSingleStoryStudent(file) {
    const name = file.replace(/\.glb$/, '');
    const prefetched = typeof window !== 'undefined' ? window.__pjsyHeroBuffers?.[name] : null;
    if (prefetched) delete window.__pjsyHeroBuffers[name];
    const gltf = await loadWithRetry(async (signal) => {
      if (prefetched) {
        try {
          const buf = await prefetched;
          if (buf && buf.byteLength > 0) return await storyLoader.parseAsync(buf, '');
        } catch {
          // Fall through to direct fetch
        }
      }
      const res = await fetch(assetUrl(`models/${file}`), { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${file}`);
      const buf = await res.arrayBuffer();
      if (!buf || buf.byteLength === 0) throw new Error(`Empty GLB buffer for ${file}`);
      return storyLoader.parseAsync(buf, '');
    });
    const model = enhanceModelMaterials(gltf.scene, { isCharacter: true });
    const actions = {};
    for (const clipName of ['Idle', 'Walk', 'Wave']) {
      const low = clipName.toLowerCase();
      const clip = (gltf.animations || []).find((c) => c.name.toLowerCase() === low || c.name.toLowerCase().includes(low)) || gltf.animations?.[0];
      if (clip) actions[clipName] = { getClip: () => clip };
    }
    return { role: 'student', rig: { model, actions } };
  }
  function prepareStoryCast() {
    if (storyCastCache) return Promise.resolve(storyCastCache);
    if (!storyCastInflight) {
      storyCastInflight = Promise.allSettled([
        loadSingleStoryStudent('char_modern_student_m.glb'),
        loadSingleStoryStudent('char_modern_student_f.glb'),
      ]).then((results) => {
        const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
        if (ok.length === 0) throw new Error('Story student models unavailable');
        storyCastCache = ok.length >= 2 ? [ok[0], ok[1]] : [ok[0], ok[0]];
        return storyCastCache;
      }).finally(() => {
        storyCastInflight = null;
      });
    }
    return storyCastInflight;
  }

  let storyCastKickoff = prepareStoryCast().catch(() => null);
  let campus = null;
  while (!campus) {
    try {
      campus = await buildCampus(
        scene,
        currentEra,
        (ratio) => {
          loadingBar.style.width = `${Math.round(12 + (Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0) * 84)}%`;
        },
        { onShadowDirty: () => env.requestShadowRefresh() }
      );
    } catch (err) {
      console.error('Initial campus load failed:', err);
      await waitForUserRetry('首站场景加载未完成，请点「重试加载」，或先查看下方静态预览与校史档案。');
      storyCastKickoff = prepareStoryCast().catch(() => null);
    }
  }
  campus.setTreeCanopyShadow(activePreset.treeCanopyShadow);
  campus.setDisposeInactiveEra(activePreset.disposeInactiveEra);
  setTimeout(() => {
    if (!soundMuted) ensureSoundscape().catch(() => {});
  }, 200);

  // Non-blocking Actor System: lazy-imported AFTER first frame so ~107 KB of character/AI code
  // stays out of the critical JS bundle and streams smoothly right after hero campus renders!
  let realActorSys = null;
  let actorSysPromise = null;
  const actorRoot = new THREE.Group();
  scene.add(actorRoot);
  const failedRosters = new Set();
  let rosterRetry = null;
  let pendingActorBudget = [activePreset.maxActors, activePreset.npcFarThrottle, activePreset.lod1Distance, activePreset.disposeInactiveEra];
  let pendingActorWeather = currentWeather;
  // The actor culler recomputes root.visible each frame from the quality budget.
  // Apply the scene exclusions after any roster or budget refresh as well.
  function syncActorScene(snap) {
    if (!realActorSys) return;
    if (snap.preDismissal) {
      for (const actor of realActorSys.getActors('modern')) {
        if (actor.role !== 'teacher' || actor.controlledByPlayer) continue;
        actor.activityText = '放学前答疑';
        actor.meta.subtitle = actor.activityText;
      }
    }
    if (snap.eventId !== 'night_quiet') return;
    for (const era of ['modern', 'ancient']) {
      for (const a of realActorSys.getActors(era)) {
        if (a.controlledByPlayer) continue;
        const reading = a.priority < 4 && a.targetSeat && (era === 'ancient' || a.targetSeat.room === 'library');
        if ((a.role === 'student' && !reading) ||
            (a.role === 'teacher' && era === 'modern' && a.room !== 'library')) {
          a.budgetVisible = false;
          a.rig.root.visible = false;
        }
      }
    }
  }

  function ensureActorSystem() {
    if (realActorSys) return Promise.resolve(realActorSys);
    if (!actorSysPromise) {
      actorSysPromise = import('./sim/actorSystem.js').then(({ createActorSystem }) =>
        createActorSystem(actorRoot, currentEra, {
          deferInitialLoad: true,
          onEraReady(readyEra) {
            syncActorScene(twin.getSnapshot());
            if (readyEra === currentEra) {
              env.requestShadowRefresh();
            }
          },
        })
      ).then((sys) => {
        realActorSys = sys;
        sys.setQualityBudget(...pendingActorBudget);
        if (pendingActorWeather) sys.setWeather(pendingActorWeather);
        // Seed lastEventSnap before any lazy roster completes.
        sys.applyScheduleEvent(twin.getSnapshot(), { instant: true });
        return sys;
      }).catch(error => {
        actorSysPromise = null;
        throw error;
      });
    }
    return actorSysPromise;
  }
  async function prepareRoster(era) {
    const sys = await ensureActorSystem();
    if (!failedRosters.has(era)) {
      try {
        await sys.ensureEraLoaded(era, true);
        return null;
      } catch (error) {
        if (sys === realActorSys) failedRosters.add(era);
        throw error;
      }
    }
    // A failed roster retains its rejected loading promise. On explicit retry
    // build a fresh group off-scene and preserve the playable one until commit.
    if (!rosterRetry) {
      rosterRetry = import('./sim/actorSystem.js').then(async ({ createActorSystem }) => {
        const group = new THREE.Group();
        const replacement = await createActorSystem(group, era, { deferInitialLoad: true });
        await replacement.ensureEraLoaded(era, true);
        return { group, replacement };
      }).finally(() => { rosterRetry = null; });
    }
    return rosterRetry;
  }

  function replaceRoster({ group, replacement }) {
    actorRoot.traverse(node => {
      node.geometry?.dispose();
      node.skeleton?.dispose();
      if (node.isInstancedMesh) node.dispose();
      if (node.material) {
        for (const material of [node.material].flat()) material.dispose();
      }
    });
    actorRoot.clear();
    actorRoot.add(group);
    failedRosters.clear();
    actorSysPromise = null;
    realActorSys = replacement;
    replacement.setQualityBudget(...pendingActorBudget);
    replacement.setWeather(pendingActorWeather);
    replacement.applyScheduleEvent(twin.getSnapshot(), { instant: true });
  }

  const actorSys = {
    get interactableMeshes() { return realActorSys ? realActorSys.interactableMeshes : []; },
    startBackgroundLoad() { return prepareRoster(currentEra); },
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
    takeoverActor(id) {
      const actor = realActorSys?.takeoverActor(id);
      syncActorScene(twin.getSnapshot());
      return actor;
    },
    releaseTakeover() {
      realActorSys?.releaseTakeover();
      syncActorScene(twin.getSnapshot());
    },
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
    onSeatChange(seat, state) {
      hud?.setSeated(seat, state);
    },
    onPodiumChange(podium) {
      if (podium && hud) {
        hud.showToast(`已登上${plain(podium.label, '讲台')}，可点击「模拟授课」与学生互动！`);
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
    onUnlockCruise: () => unlockFromTourInPlace(),
  });

  let activeEbikeCount = 0;

  function applyWeatherVisuals(w) {
    currentWeather = w;
    actorSys.setWeather(w);
    ground.setGroundWetness(w.wetness ?? 0, w.precip === 'snow');
    atmosphere.setWeather(w, w.season);
    campus.setSeason(w.season);
    if (hud) hud.syncWeather(w);
    env.updateBySolarAndWeather({ minutes: twin.getSnapshot().minutes, weather: w, force: true });
  }

  function updateSceneSigns(snap) {
    const title = plain(currentEra === 'ancient' ? snap.eventMeta?.ancientTitle : snap.eventMeta?.modernTitle);
    campus.updateDynamicInfo({
      simMinutes: snap.minutes,
      ...gateLines(snap.timeText, title.split('·')[0].trim()),
    });
  }

  let lastCue = null;
  function clearCue() {
    soundscape.cancelBell();
    hud?.clearCue();
  }

  function notifyTransition(snap, reason) {
    if (reason === 'jump' || reason === 'catchup' || (reason === 'speed' && !snap.speedMult)) {
      clearCue();
      return;
    }
    if (reason !== 'event_transition' || document.hidden) return;
    const key = snap.round + '/' + snap.eventId;
    if (lastCue === key) return;
    clearCue();
    if (!snap.eventMeta.bellType) return;
    lastCue = key;
    const ancient = currentEra === 'ancient';
    hud?.showCue(ancient ? snap.eventMeta.ancientTitle : snap.eventMeta.modernTitle);
    soundscape.playBell(ancient ? 'ming_cloud_gong' : snap.eventMeta.bellType);
  }

  function syncTwinSnapshot(snap, { reason = 'tick', instant = false } = {}) {
    env.updateBySolarAndWeather({ minutes: snap.minutes, weather: currentWeather });
    campus.setGateOpen(snap.gateOpen, instant, snap.wicketOpen);
    activeEbikeCount = snap.showEbikes
      ? Math.round(activePreset.maxEbikes * (snap.ebikeRatio || 0))
      : 0;
    campus.setEbikeCount(activeEbikeCount);
    updateSceneSigns(snap);
    if (reason !== 'speed' && reason !== 'tick') {
      actorSys.applyScheduleEvent(snap, { instant });
      syncActorScene(snap);
      nav.reconcileSeat();
    }
    if (bloomPass) {
      const p = env.getTimePreset();
      bloomPass.strength = p === 'night' ? 0.32 : p === 'sunset' ? 0.20 : 0.14;
    }
    hud?.syncClock(snap);
    notifyTransition(snap, reason);
  }

  twin.subscribe((snap, meta) => syncTwinSnapshot(snap, meta));

  // Sliding-window Auto-FPS Governor (steps down quality smoothly on struggling old PCs/phones)
  let fpsSampleStartMs = performance.now() + 4000;
  let fpsSampleFrames = 0;
  let lowFpsStrikes = 0;
  let prevGovernorRafMs = 0;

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
      useDetailMaps: p.useDetailMaps,
      canvasScale: p.canvasTexScale,
    });
    env.setHdriDeferred(!p.useHdri);
    env.setQualityOptions({
      shadowSize: p.shadowSize,
      shadowType: p.shadowType,
      frustum: p.shadowFrustum,
      enableHdri: p.useHdri,
      enablePointLights: p.usePointLights,
    });
    const snapNow = twin.getSnapshot();
    env.updateBySolarAndWeather({ minutes: snapNow.minutes, weather: currentWeather, force: true });
    campus.setTreeCanopyShadow(p.treeCanopyShadow);
    const disposeInactive = p.disposeInactiveEra && !story.active();
    campus.setDisposeInactiveEra(disposeInactive);
    atmosphere.setLeafCount(p.fallingLeaves);
    actorSys.setQualityBudget(p.maxActors, p.npcFarThrottle, p.lod1Distance, disposeInactive);
    syncActorScene(snapNow);
    nav.reconcileSeat();

    const snap = twin.getSnapshot();
    activeEbikeCount = snap.showEbikes ? Math.round(p.maxEbikes * (snap.ebikeRatio || 0)) : 0;
    campus.setEbikeCount(activeEbikeCount);

    if (p.useBloom) {
      await ensureBloomComposer();
      if (composer && activePreset.useBloom) {
        composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
        composer.setSize(window.innerWidth, window.innerHeight);
      }
    } else {
      disposeBloomComposer();
    }
    if ((p.useDetailMaps || p.useBloom) && typeof renderer.compileAsync === 'function') {
      await renderer.compileAsync(scene, camera).catch(() => {});
    }
    if (typeof fpsSampleStartMs === 'number') {
      fpsSampleStartMs = performance.now() + 3000;
      fpsSampleFrames = 0;
      lowFpsStrikes = 0;
    }
    if (hud) hud.syncQuality?.(p.id);
  }

  const eraFailure = '场景未加载完成，已留在原处。可重试切换或继续浏览当前校园。';
  let eraSwitchPromise = null;
  let eraSwitchTarget = null;
  async function applyEra(era, withRipple = true, { deferActors = false } = {}) {
    if (era !== 'ancient' && era !== 'modern') return currentEra;
    if (!deferActors && era !== currentEra && era === eraSwitchTarget && eraSwitchPromise) {
      return eraSwitchPromise;
    }
    const request = ++eraRequest;
    requestedEra = era;
    eraSwitchTarget = era;
    hud?.hideRecoveryBanner?.();
    if (era === currentEra && !deferActors && !failedRosters.has(era)) {
      eraSwitchTarget = null;
      return currentEra;
    }
    const task = (async () => {
      let retry;
      try {
        if (!deferActors) {
          [, retry] = await Promise.all([campus.prepareEra(era), prepareRoster(era)]);
        } else {
          await campus.prepareEra(era);
        }
      } catch {
        if (request === eraRequest) {
          requestedEra = currentEra;
          if (!story.active()) {
            clearCue();
            hud?.syncEra(currentEra);
            hud?.showRecoveryBanner({
              message: eraFailure,
              retryLabel: '重试切换',
              stayLabel: currentEra === 'modern' ? '留在今·平江' : '留在明·长洲',
              onRetry: () => selectEra(era),
              onStay: () => hud?.hideRecoveryBanner(),
            });
          }
        }
        return currentEra;
      }
      if (request !== eraRequest) return currentEra;

      if (nav.getControlledActor()) returnToVisit();
      hud?.showInspector(null);
      currentEra = era;
      // All assets are ready. Commit the groups and the current clock in one turn.
      campus.setEra(era);
      if (retry) replaceRoster(retry);
      if (!deferActors && realActorSys) realActorSys.setEra(era);
      ground.setEra(era);
      atmosphere.setEra(era);
      nav.setEra(era);
      cruise.setEra(era);
      hud?.syncActiveViewpoint(nav.getSelectedView());
      if (campusMap) campusMap.setEra(era);
      if (withRipple) atmosphere.triggerEraRipple(era);
      if (hud && !story.active()) startCampusBackground();
      clearCue();
      const snap = twin.getSnapshot();
      updateSceneSigns(snap);
      syncActorScene(snap);
      if (hud) {
        hud.hideRecoveryBanner?.();
        hud.syncEra(era);
        hud.syncClock(snap);
      }
      return era;
    })().finally(() => {
      if (eraSwitchTarget === era) {
        eraSwitchTarget = null;
        eraSwitchPromise = null;
      }
    });
    eraSwitchPromise = task;
    return task;
  }

  const dailyLabels = ['入校', '课堂', '自由课间', '放学'];
  document.querySelector('[data-route="daily_theater"] span').textContent =
    DAILY_SCENES.map(({ minute }, i) => formatSimTime(minute) + ' ' + dailyLabels[i]).join(' → ');

  let realCruise = null;
  let cruiseRequest = 0;
  let cruisePromise = null;
  let cruiseSpeedState = 1.0;
  let cruiseAutoEraState = false;
  function ensureCruise() {
    if (realCruise) return Promise.resolve(realCruise);
    if (!cruisePromise) {
      cruisePromise = import('./scene/tourCruise.js').then(({ createTourCruise }) => {
        realCruise = createTourCruise({
          onEraToggle() {
            const next = otherEra();
            applyEra(next, true);
          },
          onJumpSimMinute(min) {
            twin.jumpToMinute(min, { instant: true });
          },
          onStateChange(state) {
            if (hud) hud.renderCruiseState(state);
          },
        });
        realCruise.setEra(currentEra);
        realCruise.setReducedMotion(reducedMotion);
        realCruise.setSpeed(cruiseSpeedState);
        realCruise.setAutoEraSwitch(cruiseAutoEraState);
        return realCruise;
      });
    }
    return cruisePromise;
  }
  const cruise = {
    isActive: () => nav.getMode() === 'cruise',
    start(routeId) {
      const request = ++cruiseRequest;
      ensureCruise().then((c) => {
        if (request === cruiseRequest && nav.getMode() === 'cruise') c.start(routeId);
      }).catch(() => {
        if (request !== cruiseRequest) return;
        cruisePromise = null;
        returnToVisit();
        hud.showToast('巡览暂时无法加载，请稍后再试。');
      });
    },
    stop() {
      ++cruiseRequest;
      if (realCruise) realCruise.stop();
    },
    togglePause() { if (realCruise) realCruise.togglePause(); },
    jumpStop(d) {
      nav.resetCruiseFreeLook();
      if (realCruise) realCruise.jumpStop(d);
    },
    setSpeed(m) { cruiseSpeedState = m; if (realCruise) realCruise.setSpeed(m); },
    setAutoEraSwitch(v) { cruiseAutoEraState = !!v; if (realCruise) realCruise.setAutoEraSwitch(v); },
    setEra(e) { if (realCruise) realCruise.setEra(e); },
    update(dt, cam) { if (realCruise) realCruise.update(dt, cam); },
  };

  const storyScene = createStoryScene(scene, camera);
  let beforeStory;
  let lastStoryViewKey = '';
  let backgroundStarted = false;
  let actorBgStarted = false;
  let ancientPrefetched = false;
  let treeDetailPrefetched = false;
  let secondaryPrefetched = false;
  const story = createGiftRoute({
    soundscape,
    era: () => currentEra,
    reduced: () => reducedMotion,
    switchEra(era) {
      // Story cast lives in storyScene while actorRoot is hidden; skip loading unused free-roam NPCs here.
      return applyEra(era, false, { deferActors: true });
    },
    cancelPending() {
      ++eraRequest;
      requestedEra = currentEra;
    },
    take() {
      if (nav.getControlledActor() || cruise.isActive()) returnToVisit();
      nav.rememberVisit();
      beforeStory = twin.getSnapshot();
      actorRoot.visible = false;
      // Keep the return trip available even on a long pause in the other era.
      campus.setDisposeInactiveEra(false);
      actorSys.setQualityBudget(...pendingActorBudget.slice(0, 3), false);
      if (beforeStory.minutes !== OPENING_SCENE.minutes) twin.jumpToMinute(OPENING_SCENE.minutes);
      twin.setSpeed(0);
      clearCue();
      hud?.showInspector(null);
      lastStoryViewKey = '';
      nav.setMode('cruise');
      nav.resetCruiseFreeLook();
    },
    async prepare() {
      if (currentEra !== 'modern') {
        await applyEra('modern', false, { deferActors: true });
      }
      await storyCastKickoff;
      const cast = await prepareStoryCast();
      return currentEra === 'modern' && Array.isArray(cast) && cast.length > 0;
    },
    release() {
      startCampusBackground();
      storyScene.clear();
      actorRoot.visible = true;
      campus.setDisposeInactiveEra(activePreset.disposeInactiveEra);
      actorSys.setQualityBudget(...pendingActorBudget.slice(0, 3), activePreset.disposeInactiveEra);
      if (twin.getSnapshot().minutes !== beforeStory.minutes) twin.jumpToMinute(beforeStory.minutes);
      twin.setSpeed(beforeStory.speedMult);
      clearCue();
    },
    exit: returnToVisit,
    stay(stop) {
      let customStop = stop;
      if (nav.hasCruiseFreeLook()) {
        const fwd = new THREE.Vector3();
        camera.getWorldDirection(fwd);
        const eye = camera.position.toArray();
        const look = [
          eye[0] + fwd.x * 2.5,
          eye[1] + fwd.y * 2.5,
          eye[2] + fwd.z * 2.5,
        ];
        customStop = { ...stop, eye, look, freeLook: true };
      }
      lastStoryViewKey = '';
      nav.resetCruiseFreeLook();
      nav.goToSpace(stop.place, customStop);
      campus.update(0, elapsedRef, camera.position);
      hud.syncActiveViewpoint(null);
      hud.showToast('已留在' + stop.label + '，可以自由转身看看。');
    },
    render(state) {
      if (state.stage) {
        const viewKey = `${state.stage}:${state.choice || ''}:${state.highEye ? 1 : 0}`;
        if (viewKey !== lastStoryViewKey) {
          lastStoryViewKey = viewKey;
          nav.resetCruiseFreeLook();
        }
        if (state.stage === 'welcome' && !state.solo && storyCastCache) storyScene.cast(storyCastCache);
        if ((state.stage === 'walking' || state.stage === 'bridge') && !ancientPrefetched) {
          ancientPrefetched = true;
          campus.prefetchEra('ancient');
        } else if (state.stage === 'choose' && !treeDetailPrefetched) {
          treeDetailPrefetched = true;
          campus.prefetchModels(['courtyard_details']);
        } else if (state.stage === 'farewell' && !secondaryPrefetched) {
          secondaryPrefetched = true;
          campus.prefetchSecondary();
        }
        storyScene.frame(state, 0, reducedMotion);
        nav.applyCruiseFreeLook();
        campus.update(0, elapsedRef, camera.position);
      }
      hud.renderStory(state);
    },
    frame(state, dt) {
      storyScene.frame(state, dt, reducedMotion);
      nav.applyCruiseFreeLook();
    },
  });

  // All exits release the same controller, including keyboard and map shortcuts.
  function dropController() {
    if (story.active()) story.stop();
    else if (cruise.isActive()) cruise.stop();
    if (nav.getControlledActor()) {
      actorSys.releaseTakeover();
      nav.setControlledActor(null);
      hud?.showToast('');
    }
    hud?.showInspector(null);
  }

  function returnToVisit() {
    dropController();
    nav.releaseToSafeOrbit();
    hud?.syncActiveViewpoint(nav.getSelectedView());
    hud?.showToast('');
  }

  function unlockFromTourInPlace() {
    if (!story.active() && !cruise.isActive()) return;
    const savedPos = camera.position.clone();
    const savedQuat = camera.quaternion.clone();
    dropController();
    nav.unlockToCurrentOrbit(savedPos, savedQuat);
    campus.update(0, elapsedRef, camera.position);
    hud?.syncActiveViewpoint(null);
  }

  function jumpView(id) {
    dropController();
    nav.goToViewpoint(id);
    campus.update(0, elapsedRef, camera.position);
    hud?.syncActiveViewpoint(nav.getSelectedView());
  }

  function selectEra(era) {
    if (['bridge', 'switching', 'past', 'pair'].includes(story.state().stage)) {
      return story.act(era === 'modern' ? 'today' : 'past');
    }
    if (story.active()) returnToVisit();
    return applyEra(era, true);
  }

  function exitWalk() {
    hud?.showInspector(null);
    nav.exitWalk();
    hud?.syncActiveViewpoint(nav.getSelectedView());
  }

  function takeoverActorById(actorId, viewMode = 'actor_tp') {
    if (story.active()) returnToVisit();
    const actor = actorSys.takeoverActor(actorId);
    if (!actor) return null;
    if (cruise.isActive()) cruise.stop();
    nav.rememberVisit();
    hud?.showInspector(null);
    nav.setControlledActor(actor, viewMode);
    if (hud) hud.showToast(`已接管：${plain(actor.name, '角色')}（${plain(actor.title, '校园角色')}）`);
    return actor;
  }

  function enterFreeWalk() {
    if (nav.getControlledActor() || cruise.isActive()) returnToVisit();
    nav.enterWalk();
  }

  function visitSeat(seat, run = false) {
    if (nav.seatTaken(seat)) {
      hud.showToast('这里已有同学，请选一个空位。');
      return;
    }
    if (nav.getActiveSeat() === seat || nav.getPendingSeat() === seat) return;
    hud.showToast('');
    if (!nav.walkTo(seat, { seat, run })) {
      hud.showToast('暂时走不到这个座位，请换个位置。');
    }
  }

  async function chooseRole(role) {
    let list = actorSys.getActors(currentEra);
    if (!list.length && !failedRosters.has(currentEra)) {
      try {
        const retry = await prepareRoster(currentEra);
        if (retry) replaceRoster(retry);
        await realActorSys?.setEra(currentEra);
        list = actorSys.getActors(currentEra);
      } catch {
        // Fall through to toast
      }
    }
    const actor = list.find((a) => a.role === role && a.rig.root.visible);
    if (actor) takeoverActorById(actor.id);
    else hud.showToast('这个片段暂时没有可选角色，换个片段再试试。');
  }

  campusMap = createCampusMap({
    miniCanvas: document.getElementById('mini-map-canvas'),
    fullCanvas: document.getElementById('full-map-canvas'),
    miniWrap: document.getElementById('mini-map-wrap'),
    fullDialog: document.getElementById('map-dialog'),
    captionEl: document.getElementById('map-caption'),
    placeSelect: document.getElementById('map-place'),
    isControlling: () => !!nav.getControlledActor() || nav.getMode() === 'walk',
    spaceChoiceEl: document.getElementById('map-space-choice'),
    onFlyToSpace(space) {
      dropController();
      nav.goToSpace(space.id);
      if (hud) {
        hud.syncActiveViewpoint(null);
        if (space.indoor) {
          hud.showToast(`已进入室内：${plain(space.name, '场景')}（按 Esc 返回全景）`);
        }
      }
    },
    onWalkToSpace(space) {
      if (!nav.walkTo(new THREE.Vector3(space.walkTarget[0], 0, space.walkTarget[1]))) {
        hud?.showToast('这条路现在走不通，请换个地点。');
        return;
      }
      if (hud) hud.showToast(`正在沿校园路网前往：${plain(space.name, '场景')}`);
    },
    onTeleportToSpace(space) {
      nav.teleportControlledTo(space.walkTarget[0], space.walkTarget[1], space.arrivalYaw);
      if (hud) hud.showToast(`已传送进入：${plain(space.name, '场景')}`);
    },
    onMiniVisibilityChange(visible) {
      if (hud) hud.syncMiniMapVisible(visible);
    },
  });

  function applyMotion(enabled) {
    reducedMotion = enabled;
    nav.setReducedMotion(enabled);
    atmosphere.setReducedMotion(enabled);
    realCruise?.setReducedMotion(enabled);
    hud?.syncMotion(enabled);
  }
  motionPreference.addEventListener('change', (event) => applyMotion(event.matches));
  applyMotion(reducedMotion);
  await applyQuality(activeQualityTier);
  function leaveTourForClock() {
    if (cruise.isActive()) returnToVisit();
  }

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
      await selectEra(otherEra());
      return currentEra;
    },
    onSelectEra: selectEra,
    onSelectTimePreset(preset) {
      leaveTourForClock();
      if (Object.hasOwn(SCENE_TIMES, preset)) twin.jumpToMinute(SCENE_TIMES[preset]);
    },
    onSelectQuality(tier) {
      applyQuality(tier, { manual: true });
    },
    onJumpSimMinute(min) {
      leaveTourForClock();
      twin.jumpToMinute(min, { instant: true });
    },
    onToggleClockPause() {
      leaveTourForClock();
      return twin.togglePause();
    },
    onCycleClockSpeed() {
      leaveTourForClock();
      const cur = twin.getSnapshot().speedMult;
      const next = cur === 0 || cur === 1 ? 5 : cur === 5 ? 15 : 1;
      twin.setSpeed(next);
      return next;
    },
    onSelectWeatherMode(mode) {
      const weather = sceneWeather(mode);
      if (!weather) return;
      applyWeatherVisuals(weather);
      updateSceneSigns(twin.getSnapshot());
      hud.showToast(`模拟天气 · ${weather.label}`);
    },
    onToggleMotion() {
      applyMotion(!reducedMotion);
      hud.showToast(reducedMotion ? '已减少动态效果。巡览可点「下一站」逐站看。' : '已恢复动态效果。');
    },
    onToggleSound() {
      const muted = soundscape.toggleMute();
      hud.syncSound(muted);
      hud.showToast(muted ? '校园声景已静音' : '校园声景已开启（含铃声、广播体操与雨声）');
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
    onChooseRole: chooseRole,
    onTakeoverActor(actorId) {
      takeoverActorById(actorId);
    },
    onReleaseTakeover: returnToVisit,
    onSetViewMode(vMode) {
      if (vMode === 'walk') {
        enterFreeWalk();
      } else if (nav.getControlledActor()) {
        nav.setMode(vMode);
      }
    },
    onExitWalkMode: exitWalk,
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
      const seats = INTERACTIVE_SEATS[currentEra];
      const seat = seats.find((s) => s.id === actor.seatId && !nav.seatTaken(s)) ||
        seats.find((s) => !nav.seatTaken(s));
      if (seat) visitSeat(seat);
      else hud.showToast('暂时没有空座。');
    },
    onTeacherLecture() {
      const actor = nav.getControlledActor();
      if (!actor) return;
      const pods = PODIUMS[currentEra];
      const myPod = pods.find((p) => p.id === actor.podiumId) || pods[0];
      const dist = Math.hypot(actor.rig.root.position.x - myPod.x, actor.rig.root.position.z - myPod.z);
      if (dist > 3.5) {
        nav.walkTo(new THREE.Vector3(myPod.x, 0, myPod.z), { run: false, podium: myPod });
        hud.showToast(`正在前往讲课地点…`);
      } else {
        nav.triggerEmote('Lecture', 8.0, elapsedRef);
        actorSys.triggerTeacherLecture(myPod.room, elapsedRef);
        hud.showToast(`${plain(actor.name, '角色')}开始模拟授课`);
      }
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
      const zoomDist = meta.isSmallPoi ? 5.2 : 28.0;
      nav.focusPoint(meta.position, { zoomDist, dur: 0.6 });
      hud.syncActiveViewpoint(null);
    },
    onEnterMeta(meta) {
      const vp = currentEra === 'ancient'
        ? (meta?.enterViewpointAncient || meta?.enterViewpoint)
        : (meta?.enterViewpointModern || meta?.enterViewpoint);
      if (vp) jumpView(vp);
    },
    onSelectViewpoint(id) {
      jumpView(id);
      if (id === 'classroom_in' && currentEra === 'modern') hud.showToast('左右拖动绿板，或轻点开合');
    },
    onStartStory: () => story.start(),
    onStoryAction: story.act,
    onStartCruise(routeId) {
      if (story.active()) returnToVisit();
      twin.setSpeed(0);
      if (nav.getControlledActor()) returnToVisit();
      nav.rememberVisit();
      hud.showInspector(null);
      nav.setMode('cruise');
      nav.resetCruiseFreeLook();
      cruise.start(routeId);
    },
    onStopCruise: returnToVisit,
    onToggleCruisePause() { cruise.togglePause(); },
    onJumpCruiseStop(delta) { cruise.jumpStop(delta); },
    onSetCruiseSpeed(mult) { cruise.setSpeed(mult); },
    onSetAutoEraSwitch(val) { cruise.setAutoEraSwitch(val); },
  });

  hud.syncClock(twin.getSnapshot());
  applyWeatherVisuals(currentWeather);
  hud.syncSound(soundscape.isMuted());
  hud.syncMotion(reducedMotion);
  hud.syncMiniMapVisible(campusMap.isMiniOpen());

  // Unified Click / Tap Raycasting (Seats -> Podiums -> Actors -> Small POIs -> Click-to-Move -> Landmarks)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0, maxDist: 0, multiTouch: false, id: null };
  let lastClickTime = 0;

  function isObjVisible(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  function pointerRay(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray;
  }

  function boardHit() {
    const pos = camera.position;
    if (currentEra !== 'modern' || cruise.isActive() || pos.x < 52.3 || pos.x > 65.8 ||
        pos.z < -47.0 || pos.z > -36.0 || pos.y < 3.95 || pos.y > 7.35) return null;
    const hit = campus.classroomBoard?.pick(raycaster);
    if (!hit) return null;
    const person = raycaster.intersectObjects(actorSys.interactableMeshes.filter(isObjVisible), false)[0];
    if (person && person.distance < hit.distance) return null;
    return hit;
  }

  // Capture only a gesture begun on a sliding leaf, before orbit or walk controls.
  let boardDrag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pointerRay(e);
    const hit = boardHit();
    if (!hit) return;
    e.stopImmediatePropagation();
    hud.showInspector(null);
    canvas.setPointerCapture(e.pointerId);
    boardDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    campus.classroomBoard.start(hit);
    canvas.style.cursor = 'grabbing';
  }, true);

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== boardDrag?.id) return;
    e.stopImmediatePropagation();
    if (Math.hypot(e.clientX - boardDrag.x, e.clientY - boardDrag.y) > 5) boardDrag.moved = true;
    if (boardDrag.moved) campus.classroomBoard.move(pointerRay(e));
  }, true);

  function finishBoardDrag(e) {
    if (e.pointerId !== boardDrag?.id) return;
    e.stopImmediatePropagation();
    campus.classroomBoard.finish(!boardDrag.moved, e.type !== 'pointerup' || currentEra !== 'modern');
    canvas.style.cursor = '';
    boardDrag = null;
  }

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, finishBoardDrag, true);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) {
      pointerDownPos.multiTouch = true;
      return;
    }
    pointerDownPos = { x: e.clientX, y: e.clientY, maxDist: 0, multiTouch: false, id: e.pointerId };
  });

  let lastHoverCheck = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (pointerDownPos.id === e.pointerId) {
      pointerDownPos.maxDist = Math.max(
        pointerDownPos.maxDist,
        Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y)
      );
    }
    if (e.buttons !== 0 || nav.getMode() !== 'orbit' || cruise.isActive()) {
      if (canvas.style.cursor !== '') canvas.style.cursor = '';
      if (canvas.title !== '') canvas.title = '';
      return;
    }
    const now = performance.now();
    if (now - lastHoverCheck < 95) return;
    lastHoverCheck = now;

    pointerRay(e);
    if (boardHit()) {
      canvas.style.cursor = 'grab';
      canvas.title = '左右拖动绿板，或点击开合';
      return;
    }

    const smallHits = raycaster.intersectObjects(campus.smallPoiMeshes.filter(isObjVisible), false);
    if (smallHits.length > 0 && smallHits[0].object.userData.interactable) {
      const meta = smallHits[0].object.userData.interactable;
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      canvas.style.cursor = 'pointer';
      canvas.title = enterVp ? `${plain(meta.name, '地点')} · 单击查看进入方式` : `${plain(meta.name, '地点')} · 单击查看详情`;
      return;
    }

    const landmarkHits = raycaster.intersectObjects(campus.landmarkHitMeshes.filter(isObjVisible), false);
    if (landmarkHits.length > 0 && landmarkHits[0].object.userData.interactable) {
      const meta = landmarkHits[0].object.userData.interactable;
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      canvas.style.cursor = 'pointer';
      canvas.title = enterVp ? `${plain(meta.name, '地点')} · 单击查看 / 双击直接进入室内` : `${plain(meta.name, '地点')} · 单击查看详情`;
      return;
    }

    if (canvas.style.cursor !== '') canvas.style.cursor = '';
    if (canvas.title !== '') canvas.title = '';
  });

  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch' && e.button !== 0) return;
    if (!e.isPrimary || pointerDownPos.multiTouch) return;
    if (Math.max(pointerDownPos.maxDist, Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y)) > 6) return;

    // Clicking canvas during cruise pauses cruise so user can immediately interact/takeover!
    if (story.active()) return story.act(story.state().stage === 'welcome' ? 'follow' : 'pause');
    if (cruise.isActive()) {
      cruise.togglePause();
      hud.showToast(document.getElementById('cruise-pause').textContent === '继续' ? '巡览已暂停，可点「下一站」或「继续」。' : '继续巡览');
      return;
    }

    const now = performance.now();
    const isDoubleClick = now - lastClickTime < 340;
    lastClickTime = now;

    pointerRay(e);

    const mode = nav.getMode();
    const controlled = nav.getControlledActor();
    const canWalk = mode === 'actor_tp' || mode === 'actor_fp' || mode === 'locked' || mode === 'walk';

    // 1. Clickable Free Seats (when controlling a student)
    if (controlled && controlled.role === 'student') {
      const seatHits = raycaster.intersectObjects(campus.seatHitMeshes.filter(isObjVisible), false);
      if (seatHits.length > 0 && seatHits[0].object.userData.seat) {
        const seat = seatHits[0].object.userData.seat;
        visitSeat(seat, isDoubleClick);
        return;
      }
    }

    // 1.5 Clickable Podiums (when controlling a teacher)
    if (controlled && controlled.role === 'teacher') {
      const podHits = raycaster.intersectObjects(campus.podiumHitMeshes.filter(isObjVisible), false);
      if (podHits.length > 0 && podHits[0].object.userData.podium) {
        const podium = podHits[0].object.userData.podium;
        nav.walkTo(podHits[0].point, { run: isDoubleClick, podium });
        hud.showToast(`正在步上「${plain(podium.label, '讲台')}」…`);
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
          hud.showToast(`已直达室内：${plain(meta.name, '室内').replace(/（.*?）/g, '')}（按 Esc 返回全景）`);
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
    if (e.ctrlKey || e.altKey || e.metaKey || e.target?.closest?.('dialog, input, textarea, select, [popover]')) return;
    if (document.querySelector('dialog[open]') || findOpenPopover()) return;
    if (QUICK_VIEWPOINT_KEYS[e.code] && !e.repeat) {
      jumpView(QUICK_VIEWPOINT_KEYS[e.code]);
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      if (cruise.isActive() || nav.getControlledActor()) returnToVisit();
      else if (nav.getMode() === 'walk') exitWalk();
      else jumpView('overview');
      return;
    }
    if (e.code === 'KeyT' && !e.repeat) {
      selectEra(otherEra());
    } else if (e.code === 'KeyP' && !e.repeat) {
      if (nav.getControlledActor()) returnToVisit();
      else chooseRole('student');
    } else if (e.code === 'KeyM' && !e.repeat) {
      document.getElementById('btn-map-open').click();
    } else if (e.code === 'KeyV' && !e.repeat) {
      if (nav.getMode() === 'walk') exitWalk();
      else enterFreeWalk();
    } else if (e.code === 'KeyC' && !e.repeat) {
      if (cruise.isActive()) {
        returnToVisit();
      } else {
        hud.startDefaultCruise();
      }
    }
  });

  const handleResize = () => {
    const w = Math.round(window.visualViewport?.width || window.innerWidth);
    const h = Math.round(window.visualViewport?.height || window.innerHeight);
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);
  window.visualViewport?.addEventListener?.('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  // Diagnostic handle for headless browser automated verification (Step 4)
  window.__PJSY_TWIN__ = {
    getStats() {
      let pointLightCount = 0;
      scene.traverse((o) => { if (o.isPointLight && o.visible) pointLightCount++; });
      const snapshot = twin.getSnapshot();
      return {
        era: currentEra,
        requestedEra,
        reducedMotion,
        muted: soundscape.isMuted(),
        quality: activeQualityTier,
        useBloom: activePreset.useBloom,
        hasComposer: !!composer,
        dpr: renderer.getPixelRatio(),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : 0,
        pointLights: pointLightCount,
        shadowAutoUpdate: renderer.shadowMap.autoUpdate,
        simTime: snapshot.timeText,
        sceneMinutes: snapshot.minutes,
        light: env.getTimePreset(),
        exposure: renderer.toneMappingExposure,
        weather: {
          mode: currentWeather.mode,
          condition: currentWeather.condition,
          precip: currentWeather.precip,
          season: currentWeather.season,
          source: currentWeather.source,
          label: currentWeather.label,
        },
        eventId: snapshot.eventId,
        gateOpen: snapshot.gateOpen,
        ebikeCount: currentEra === 'modern' ? activeEbikeCount : 0,
        navMode: nav.getMode(),
        story: story.active() ? story.state() : null,
        storyCast: storyScene.positions(),
        direction: camera.getWorldDirection(new THREE.Vector3()).toArray(),
      };
    },
    setEra: selectEra,
    jumpMinute(min) { leaveTourForClock(); twin.jumpToMinute(min, { instant: true }); },
    getWeather: () => currentWeather,
    setSoundMuted: (m) => hud.syncSound(soundscape.setMuted(m)),
    getCameraPos: () => nav.getControlledActor() ? null : ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    goToSpace(id) {
      if (!CAMPUS_SPACES[currentEra].some((s) => s.id === id)) return;
      dropController();
      nav.goToSpace(id);
    },
    goToViewpoint: jumpView,
  };

  story.start();

  // Reveal interactive Hero Campus immediately on first painted frame!
  requestAnimationFrame(() => { hideLoadingOverlay(); });

  // Don't compete with the greeting and the first walk for decode time.
  function startCampusBackground() {
    if (currentEra === 'modern' && !backgroundStarted) {
      backgroundStarted = true;
      campus.startBackgroundStream();
    }
    if (!actorBgStarted || !realActorSys) {
      actorBgStarted = true;
      actorSys.startBackgroundLoad().catch(() => { actorBgStarted = false; });
    } else {
      realActorSys.setEra(currentEra).catch(() => {});
    }
  }

  const clock = new THREE.Clock();
  let lastBubbleSync = 0;
  let lastRenderedFrameMs = 0;
  let isPageHidden = document.hidden;
  let isContextLost = false;
  let contextLostTimer = null;
  let isWindowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  const mapDialogEl = document.getElementById('map-dialog');
  const aboutDialogEl = document.getElementById('about-dialog');
  const bubbleVec = new THREE.Vector3();

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    isContextLost = true;
    clearCue();
    clock.stop();
    soundscape.setSuspended(true);
    clearTimeout(contextLostTimer);
    showLoadingFallback({
      message: '三维画面上下文暂时中断，正在等待系统恢复；也可先查看校史档案与静态预览。',
      urgent: true,
      canRetry: false,
      expandHelp: true,
    });
    contextLostTimer = setTimeout(() => {
      if (!isContextLost) return;
      showLoadingFallback({
        message: '三维画面未能自动恢复，请刷新页面重试，或先查看校史档案与静态预览。',
        urgent: true,
        canRetry: false,
        expandHelp: true,
      });
    }, 4500);
  });

  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(contextLostTimer);
    contextLostTimer = null;
    if (!isContextLost) return;
    isContextLost = false;
    hideLoadingOverlay();
    clock.start();
    clock.getDelta();
    prevGovernorRafMs = 0;
    fpsSampleStartMs = performance.now() + 2500;
    fpsSampleFrames = 0;
    lowFpsStrikes = 0;
    soundscape.setSuspended(isPageHidden);
    env.updateBySolarAndWeather({ minutes: twin.getSnapshot().minutes, weather: currentWeather, force: true });
    env.requestShadowRefresh();
    if (story.active()) {
      const s = story.state();
      storyScene.frame(s, 0, reducedMotion);
      campus.update(0, elapsedRef, camera.position);
      hud?.renderStory(s);
    } else {
      campus.update(0, elapsedRef, camera.position);
      try { canvas?.focus?.(); } catch {}
    }
  });

  const wakeRenderImmediately = () => {
    if (!isWindowFocused) {
      isWindowFocused = true;
      lastRenderedFrameMs = 0;
      prevGovernorRafMs = 0;
      fpsSampleStartMs = performance.now() + 2500;
      fpsSampleFrames = 0;
      lowFpsStrikes = 0;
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
      clearCue();
      clock.stop();
    } else {
      clock.start();
      clock.getDelta();
      prevGovernorRafMs = 0;
      fpsSampleStartMs = performance.now() + 2500;
      fpsSampleFrames = 0;
      lowFpsStrikes = 0;
      env.requestShadowRefresh();
    }
  });

  function animate(nowMs) {
    requestAnimationFrame(animate);
    if (isPageHidden || isContextLost) return;

    // 100% Zero-Visual-Loss Eco Throttling: ONLY drop to 12 FPS when a modal dialog covers the screen or window is unfocused!
    const isOccludedOrUnfocused =
      !isWindowFocused ||
      !!(mapDialogEl?.open || aboutDialogEl?.open);
    const capFps = isOccludedOrUnfocused ? 12 : (activePreset.targetFps || 0);
    if (capFps > 0 && lastRenderedFrameMs > 0) {
      const minIntervalMs = 1000 / capFps - 1.2;
      if (nowMs - lastRenderedFrameMs < minIntervalMs) return;
    }
    lastRenderedFrameMs = nowMs;

    const dt = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.elapsedTime;
    elapsedRef = elapsed;

    if (story.active()) story.update(dt);
    else if (cruise.isActive()) {
      cruise.update(dt, camera);
      nav.applyCruiseFreeLook();
    }
    else twin.update(dt);

    const snap = twin.getSnapshot();
    env.updateBySolarAndWeather({ minutes: snap.minutes, weather: currentWeather });

    ground.water.update(elapsed, env.getSkyHex(), camera.position);
    campus.update(dt, elapsed, camera.position);
    if (!story.active()) actorSys.update(dt, elapsed, camera);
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
      const hints = story.active() ? [] : actorSys.getNearbyDialogueHints(camera.position);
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

    if (!cruise.isActive()) nav.update(dt, elapsed);

    keepCameraOutside(camera.position, currentEra);
    campusMap.updateView(focusPos, nav.getCameraYaw());

    env.tickShadow(focusPos, campus.isGateAnimating());

    if (activePreset.useBloom && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    // Auto-FPS Governor check (excludes startup, era switching, occlusion, and tab-wakeup gaps)
    const isStartupOrSwitch =
      !loadingScreen.classList.contains('is-hidden') ||
      (story.active() && ['loading', 'switching'].includes(story.state().stage));
    const rafGap = prevGovernorRafMs > 0 ? nowMs - prevGovernorRafMs : 0;
    prevGovernorRafMs = nowMs;

    if (isOccludedOrUnfocused || isStartupOrSwitch || rafGap > 250) {
      fpsSampleStartMs = nowMs + 2500;
      fpsSampleFrames = 0;
      lowFpsStrikes = 0;
    } else if (!userLockedQuality && activeQualityTier !== 'low' && nowMs >= fpsSampleStartMs) {
      fpsSampleFrames += 1;
      const windowDur = nowMs - fpsSampleStartMs;
      if (windowDur >= 3000) {
        const avgFps = (fpsSampleFrames * 1000) / windowDur;
        if (avgFps < 24) {
          lowFpsStrikes += 1;
          if (lowFpsStrikes >= 2 || avgFps < 16) {
            const nextTier = activeQualityTier === 'high' ? 'balanced' : 'low';
            const nextLabel = QUALITY_PRESETS[nextTier].label;
            applyQuality(nextTier, { manual: false });
            if (hud) hud.showToast(`检测到当前设备负载较高，已自动优化至「${nextLabel}」流畅省电模式`);
            fpsSampleStartMs = nowMs + 5000;
            lowFpsStrikes = 0;
          } else {
            fpsSampleStartMs = nowMs;
          }
        } else {
          lowFpsStrikes = 0;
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
  const screen = document.getElementById('loading-screen');
  const status = document.getElementById('loading-status');
  const actions = document.getElementById('loading-actions');
  const retryBtn = document.getElementById('loading-retry-btn');
  const archiveBtn = document.getElementById('loading-archive-btn');
  const help = document.getElementById('loading-static-help');
  if (screen) {
    screen.setAttribute('role', 'alert');
    screen.setAttribute('aria-live', 'assertive');
    screen.classList.remove('is-hidden');
  }
  if (status) status.textContent = '场景加载遇到一点问题，请点「重试加载」或查看下方静态预览与校史档案。';
  if (actions) actions.hidden = false;
  if (help) help.open = true;
  if (archiveBtn && !archiveBtn.dataset.fallbackWired) {
    archiveBtn.dataset.fallbackWired = '1';
    archiveBtn.addEventListener('click', () => openStaticArchiveDialog());
  }
  if (retryBtn && !retryBtn.dataset.fallbackWired) {
    retryBtn.dataset.fallbackWired = '1';
    retryBtn.addEventListener('click', () => window.location.reload());
  }
  try { (retryBtn || archiveBtn)?.focus?.(); } catch {}
});
