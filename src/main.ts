import './styles/slice.css';
import * as THREE from 'three';
import { SCROLL_CONFIG } from '@/config/scroll.config';
import { initWumenMasterLut, WUMEN_GLOBALS } from '@/rendering/watercolorGlobals';
import { WumenShadowRig } from '@/rendering/shadowMapRig';
import { WumenPostPass } from '@/rendering/wumenPostPass';
import { SeasonLightingController } from '@/rendering/seasonLighting';
import { loadVerticalSliceScene } from '@/world/verticalSliceScene';
import { WumenScaleCamera, type MacroAnchor } from '@/camera/wumenScaleCamera';
import { WumenLodAndEtiquetteManager } from '@/rendering/spatialEtiquette';
import { ScrollStateMachine, type ScrollMode } from '@/state/scrollStateMachine';
import { PingjiangCampusMapOverlay } from '@/ui/campusMapOverlay';
import { WumenAudioEngine } from '@/audio/wumenAudioEngine';
import { GuidedTourDirector } from '@/tour/guidedTourDirector';
import { PingjiangMicroInteractionManager } from '@/interactions/microInteractions';
import { ScrollHud } from '@/ui/scrollHud';

type DirectViewParam =
  | 'hero'
  | 'dacheng_front'
  | 'dacheng_macro'
  | 'scroll'
  | 'plaque'
  | 'ginkgo'
  | 'macro'
  | 'classroom'
  | 'office2f'
  | 'book10000x'
  | 'stele5000x'
  | 'leaf10000x'
  | 'corridor'
  | 'academy'
  | 'east3f'
  | 'garden1'
  | 'east5b4g'
  | 'classroom_back'
  | 'cutaway2f'
  | 'forecourt'
  | 'panchi_terrace'
  | 'sports'
  | 'pingjiang'
  | 'full1x'
  | 'overview2x'
  | 'gate'
  | 'eastgate'
  | 'westgate'
  | 'xuezai'
  | 'xuezai_ginkgo'
  | 'southwall';

async function main(): Promise<void> {
  const canvas = document.getElementById('scroll-canvas') as HTMLCanvasElement;
  const uiLayer = document.getElementById('ui-layer') as HTMLElement;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });

  if (!renderer.capabilities.isWebGL2) {
    throw new Error('WebGL2 is required.');
  }

  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const getDpr = () => Math.min(window.devicePixelRatio || 1, 2.0);
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = getDpr();
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);

  initWumenMasterLut(renderer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, width / height, 0.005, 2600);
  const shadowRig = new WumenShadowRig(4096, 125);
  const postPass = new WumenPostPass(width, height, dpr);
  const seasonLighting = new SeasonLightingController();
  seasonLighting.setSeason('autumn_ginkgo', true);
  const audio = new WumenAudioEngine();

  const slice = await loadVerticalSliceScene(scene);

  // Bake 4096x4096 Vogel-Disk soft watercolor shadow map covering the full Pingjiang campus!
  shadowRig.setFocus(new THREE.Vector3(-4, 4.0, -4.0), 118);
  shadowRig.renderShadowMap(renderer, scene);

  const macroAnchors: MacroAnchor[] = [
    {
      id: 'book',
      position: slice.interior2F.bookWorldCenter.clone(),
      maxScale: 10000,
      captureRadius: 4.5,
      idealYaw: Math.PI * 0.5,
      idealPitch: 52,
    },
    {
      id: 'ginkgo_leaf',
      position: slice.centralAxis.ginkgoLeafWorldCenter.clone(),
      maxScale: 10000,
      captureRadius: 5.5,
      idealYaw: -0.55,
      idealPitch: 48,
    },
    {
      id: 'stele',
      position: slice.centralAxis.steleWorldCenter.clone(),
      maxScale: 5000,
      captureRadius: 4.5,
      idealYaw: 0.0,
      idealPitch: 12,
    },
  ];

  const scaleCam = new WumenScaleCamera(camera, canvas, macroAnchors);
  const lodMgr = new WumenLodAndEtiquetteManager(slice.interior2F, {
    steleMicroEngine: slice.centralAxis.steleMicroEngine,
    steleWorldCenter: slice.centralAxis.steleWorldCenter,
    ginkgoLeafMicroEngine: slice.centralAxis.ginkgoLeafMicroEngine,
    ginkgoLeafWorldCenter: slice.centralAxis.ginkgoLeafWorldCenter,
    setUpperStoryCapVisible: slice.eastNorthBldgs.setUpperStoryCapVisible,
  });
  const tour = new GuidedTourDirector(slice.interior2F.bookWorldCenter);

  // Determine initial mode from URL query (default: CoverEnvelope per SPEC §6.1!)
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view') as DirectViewParam | null;
  const modeParam = params.get('mode');
  let initialMode: ScrollMode = 'CoverEnvelope';
  if (modeParam === 'roam' || viewParam) initialMode = 'FreeRoam';
  else if (modeParam === 'map') initialMode = 'CampusMap';
  else if (modeParam === 'tour') initialMode = 'GuidedTour';
  else if (modeParam === 'prologue' && SCROLL_CONFIG.edition === 'tribute') initialMode = 'PrologueLetter';

  const fsm = new ScrollStateMachine(SCROLL_CONFIG.edition, initialMode);
  const campusMap = new PingjiangCampusMapOverlay(uiLayer);
  const microMgr = new PingjiangMicroInteractionManager(
    uiLayer,
    slice.interior2F.bookWorldCenter,
    scaleCam,
    slice.interior2F,
    audio,
  );

  let activeRecorder: MediaRecorder | null = null;
  const startAuditoriumRecorder = () => {
    if (activeRecorder) return;
    try {
      const stream = canvas.captureStream(60);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const chunks: Blob[] = [];
      activeRecorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
      activeRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      activeRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const a = document.createElement('a');
        a.download = `平江银杏长卷_典礼录屏_${Date.now()}.webm`;
        a.href = URL.createObjectURL(blob);
        a.click();
        activeRecorder = null;
      };
      activeRecorder.start();
      fsm.startOrResumeGuidedTour();
      tour.start(0);
      microMgr.showColophon('已开始 1080P 60fps 典礼巡礼录制，播毕自动保存视频。');
    } catch {
      microMgr.showColophon('当前浏览器不支持内置 MediaRecorder 录屏。');
    }
  };

  const hud = new ScrollHud(uiLayer, {
    onOpenFromCover: () => {
      audio.unlock();
      const next = fsm.openFromCover();
      if (next === 'GuidedTour') {
        tour.start(0);
      } else if (next === 'PrologueLetter') {
        const seg = SCROLL_CONFIG.narrationSegments.find((s) => s.id === '00_prologue');
        if (seg) void audio.tryPlayVoice(seg.audioSrc, SCROLL_CONFIG.enableCustomVoiceFiles);
      }
    },
    onFinishPrologue: () => {
      audio.unlock();
      fsm.finishPrologue();
      tour.start(0);
    },
    onEnterFreeRoam: () => {
      audio.unlock();
      const t = tour.isPlaying ? tour.pause() : undefined;
      fsm.enterFreeRoam(t);
    },
    onOpenCampusMap: () => {
      audio.unlock();
      const t = tour.isPlaying ? tour.pause() : undefined;
      fsm.openCampusMap(t);
    },
    onResumeOrStartTour: () => {
      audio.unlock();
      const snap = fsm.getSnapshot();
      const resumeTime = snap.hasInterruptedTour ? snap.interruptedTourTimeSec : 0;
      const sample = tour.evaluateAt(resumeTime);
      // Smooth 1.8s arc return before continuing tour!
      scaleCam.flyTo(sample.target, sample.yaw, sample.pitch, sample.zScale, 1.4);
      fsm.startOrResumeGuidedTour();
      tour.start(resumeTime);
    },
    onToggleTourPlayPause: () => {
      if (tour.isPlaying) {
        tour.pause();
      } else {
        tour.start(tour.currentTimeSec);
      }
    },
    onJumpTourAct: (act) => {
      audio.unlock();
      hud.showClosingCredits(false);
      fsm.startOrResumeGuidedTour();
      tour.jumpToAct(act);
    },
    onSelectSeason: (season) => {
      seasonLighting.setSeason(season);
    },
    onJumpScale: (scale) => {
      audio.unlock();
      scaleCam.jumpToScaleTick(scale);
    },
    onToggleTouchDragMode: () => {
      scaleCam.touchDragMode = scaleCam.touchDragMode === 'pan' ? 'orbit' : 'pan';
      return scaleCam.touchDragMode;
    },
    onCaptureSnapshot: () => {
      microMgr.captureSilkSnapshot(canvas, scaleCam.target);
    },
    onToggleMute: () => {
      const nextMuted = !audio.isMuted();
      audio.setMuted(nextMuted);
      return nextMuted;
    },
    onStartRecorder: startAuditoriumRecorder,
  });

  // Wire Mode State Machine transitions!
  fsm.subscribe((snap) => {
    hud.syncState(snap);
    campusMap.setVisible(snap.mode === 'CampusMap', scaleCam.target, scaleCam.yaw);
    scaleCam.setEnabled(snap.mode === 'FreeRoam' || snap.mode === 'GuidedTour');
    if (snap.mode !== 'GuidedTour') {
      audio.stopVoice();
    }
  });

  // Instant touch-to-pause from GuidedTour -> FreeRoam (SPEC §6.2 即碰即停!)
  scaleCam.onUserInterrupt = () => {
    if (fsm.getSnapshot().mode === 'GuidedTour') {
      const pausedAt = tour.pause();
      fsm.enterFreeRoam(pausedAt);
    }
  };
  scaleCam.onZoomOutToMap = () => {
    if (fsm.getSnapshot().mode === 'FreeRoam') {
      fsm.openCampusMap();
    }
  };

  // Click-to-Dive from 《平江校园舆图》 (1.6s smooth cloud dive!)
  campusMap.onClose = () => fsm.diveFromMapToFreeRoam();
  campusMap.onDive = (dest) => {
    fsm.diveFromMapToFreeRoam();
    if (dest.openClassroomDoor) slice.interior2F.setClassroomDoorOpen(0.9);
    if (dest.openOfficeDoor) slice.interior2F.setOfficeDoorOpen(0.85);
    scaleCam.flyTo(dest.target, dest.yaw, dest.pitch, dest.zScale, 1.6);
  };

  // Tour segment narration & closing credits hooks
  tour.onSegmentStart = (seg) => {
    void audio.tryPlayVoice(seg.audioSrc, SCROLL_CONFIG.enableCustomVoiceFiles);
  };
  tour.onTourFinished = () => {
    hud.showClosingCredits(true);
    if (activeRecorder && activeRecorder.state === 'recording') {
      activeRecorder.stop();
    }
  };

  // Apply initial camera pose based on viewParam (or serene ceremonial hero pose behind CoverEnvelope!)
  if (viewParam === 'full1x' || viewParam === 'scroll') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-6, 3.0, -8), -0.22, 34, 1.0);
  } else if (viewParam === 'overview2x') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-8, 3.5, 4.0), 0.14, 32, 1.9);
  } else if (viewParam === 'gate') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-5.8, 2.4, 74.8), 0.19, 15, 6.8);
  } else if (viewParam === 'westgate') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-73.5, 1.6, 82.5), 0.24, 24, 9.2);
  } else if (viewParam === 'eastgate') {
    scaleCam.setPoseImmediate(new THREE.Vector3(24.6, 2.3, 71.8), 0.19, 13, 16.8);
  } else if (viewParam === 'xuezai') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-64.5, 3.6, 54.5), 0.18, 32, 3.8);
  } else if (viewParam === 'xuezai_ginkgo') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-40.2, 4.7, 43.5), -1.16, 22, 24.5);
  } else if (viewParam === 'southwall') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-26.0, 2.2, 95.5), 0.20, 29, 1.95);
  } else if (viewParam === 'corridor') {
    scaleCam.setPoseImmediate(new THREE.Vector3(25.8, 2.4, 14.0), -0.46, 14, 16.5);
  } else if (viewParam === 'academy') {
    scaleCam.setPoseImmediate(new THREE.Vector3(44.0, 2.3, 11.2), -2.74, 16, 38.0);
  } else if (viewParam === 'east3f') {
    scaleCam.setPoseImmediate(new THREE.Vector3(46.0, 5.2, -9.0), -0.42, 21, 11.5);
  } else if (viewParam === 'garden1') {
    scaleCam.setPoseImmediate(new THREE.Vector3(55.0, 1.4, 2.2), -0.54, 38, 22.0);
  } else if (viewParam === 'east5b4g') {
    scaleCam.setPoseImmediate(new THREE.Vector3(51.5, 2.5, -34.5), -0.46, 38, 2.65);
  } else if (viewParam === 'classroom_back') {
    slice.interior2F.setClassroomDoorOpen(0.85);
    scaleCam.setPoseImmediate(new THREE.Vector3(43.8, 4.98, -10.35), -2.18, 13, 98);
  } else if (viewParam === 'cutaway2f') {
    slice.interior2F.setClassroomDoorOpen(0.85);
    slice.interior2F.setOfficeDoorOpen(0.82);
    scaleCam.setPoseImmediate(new THREE.Vector3(40.2, 5.1, -10.5), 0.42, 38, 52);
  } else if (viewParam === 'forecourt') {
    scaleCam.setPoseImmediate(new THREE.Vector3(0.0, -0.2, 16.5), -0.34, 42, 13.5);
  } else if (viewParam === 'panchi_terrace') {
    scaleCam.setPoseImmediate(new THREE.Vector3(0.0, 0.2, 29.0), 0.04, 18, 10.2);
  } else if (viewParam === 'office2f') {
    slice.interior2F.setOfficeDoorOpen(0.88);
    scaleCam.setPoseImmediate(new THREE.Vector3(32.8, 4.88, -2.45), 0.22, 23, 76);
  } else if (viewParam === 'sports') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-43.0, 1.8, -26.0), 0.32, 28, 6.2);
  } else if (viewParam === 'pingjiang') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-106.0, 2.5, -18.0), 0.48, 28, 4.8);
  } else if (viewParam === 'dacheng_front') {
    scaleCam.setPoseImmediate(new THREE.Vector3(0.0, 3.65, -7.2), 0.0, 7.8, 12.2);
  } else if (viewParam === 'dacheng_macro') {
    scaleCam.setPoseImmediate(new THREE.Vector3(0.0, 4.40, -12.6), 0.06, 8.0, 32.0);
  } else if (viewParam === 'plaque') {
    scaleCam.setPoseImmediate(new THREE.Vector3(0, 5.65, -13.0), 0.14, 10, 42);
  } else if (viewParam === 'ginkgo') {
    scaleCam.setPoseImmediate(new THREE.Vector3(-1.8, 5.2, -7.5), 0.44, 10, 16);
  } else if (viewParam === 'macro') {
    scaleCam.setPoseImmediate(slice.centralAxis.ginkgoLeafWorldCenter, -0.55, 42, 120);
  } else if (viewParam === 'leaf10000x') {
    scaleCam.setPoseImmediate(slice.centralAxis.ginkgoLeafWorldCenter, -0.46, 62, 10000);
  } else if (viewParam === 'stele5000x') {
    scaleCam.setPoseImmediate(slice.centralAxis.steleWorldCenter, 0.0, 8, 5000);
  } else if (viewParam === 'classroom') {
    slice.interior2F.setClassroomDoorOpen(0.85);
    scaleCam.setPoseImmediate(new THREE.Vector3(41.2, 4.98, -11.95), 1.28, 13, 96);
  } else if (viewParam === 'book10000x') {
    slice.interior2F.setClassroomDoorOpen(0.85);
    scaleCam.setPoseImmediate(slice.interior2F.bookWorldCenter, 1.18, 56, 10000);
  } else {
    scaleCam.setPoseImmediate(new THREE.Vector3(0, 4.8, -11.5), 0.18, 9, 10.5);
  }

  // Apply initial mode UI
  hud.syncState(fsm.getSnapshot());
  if (initialMode === 'CampusMap') {
    campusMap.setVisible(true, scaleCam.target, scaleCam.yaw);
    if (params.get('floor')) {
      campusMap.setFloorDrawerOpen(true, (Number(params.get('floor')) as 1 | 2 | 3) || 2);
    }
  } else if (initialMode === 'GuidedTour') {
    tour.start(Number(params.get('t')) || 0);
  }

  window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = getDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    postPass.setSize(width, height, dpr);
    if (campusMap.isVisible()) {
      campusMap.renderMap(scaleCam.target, scaleCam.yaw);
    }
  });

  // Low-FPS graceful fallback monitor (SPEC §9.1)
  let lowFpsAccumSec = 0;
  let degradedQuality = false;

  const clock = new THREE.Clock();
  let frames = 0;

  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    WUMEN_GLOBALS.uTime.value += dt;

    if (dt > 1 / 24 && frames > 30 && !degradedQuality) {
      lowFpsAccumSec += dt;
      if (lowFpsAccumSec > 3.0) {
        degradedQuality = true;
        dpr = 1.0;
        renderer.setPixelRatio(1.0);
        postPass.setSize(width, height, 1.0);
      }
    } else {
      lowFpsAccumSec = Math.max(0, lowFpsAccumSec - dt);
    }

    const snap = fsm.getSnapshot();
    if (snap.mode === 'GuidedTour') {
      const sample = tour.step(dt);
      scaleCam.setPoseImmediate(sample.target, sample.yaw, sample.pitch, sample.zScale);
      seasonLighting.setSeason(sample.season);
      hud.setActiveSeasonUi(sample.season);
      slice.interior2F.setClassroomDoorOpen(sample.classroomDoor);
      slice.interior2F.setOfficeDoorOpen(sample.officeDoor);
      hud.updateTourSubtitle(sample.segment.actTitle, sample.segment.subtitle, sample.actIndex, tour.isPlaying);
    }

    seasonLighting.update(dt);
    slice.update(WUMEN_GLOBALS.uTime.value);

    const focusDist = scaleCam.update(dt, slice.interior2F.humans);
    lodMgr.update(camera, scaleCam.target, scaleCam.zScale, focusDist);
    audio.updateByLogScale(scaleCam.logScaleS);
    hud.updateScaleReadout(scaleCam.zScale);
    microMgr.update(snap.mode === 'FreeRoam', scaleCam.target, scaleCam.zScale);

    const dofAmt = degradedQuality ? 0.0 : scaleCam.zScale > 500 ? 0.06 : scaleCam.zScale < 3 ? 0.08 : 0.20;
    const godRayAmt = degradedQuality ? 0.0 : scaleCam.zScale > 500 ? 0.04 : 0.22;
    postPass.render(renderer, scene, camera, focusDist, dofAmt, godRayAmt);

    frames++;
    if (frames === 5) {
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.dataset.ready = 'true';
        appEl.dataset.stats = JSON.stringify({
          ...slice.stats,
          packageTag: 'P9_FULL_SYSTEM',
          edition: SCROLL_CONFIG.edition,
          mode: snap.mode,
          zScale: Math.round(scaleCam.zScale * 10) / 10,
          lod: lodMgr.currentLod,
          webgl2: true,
          dpr,
        });
      }
    }
  };

  animate();
}

main().catch((err) => console.error('[APP] Boot error:', err));
