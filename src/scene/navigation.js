import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CAMPUS_BOUNDS,
  CAMPUS_SPACES,
  findSparsePath,
  smoothWaypoints,
  resolveWalkCollision,
  resolveActorAvoidance,
  sampleGroundFast,
  isPositionIndoor,
} from '../world/campusRegistry.js';

export const VIEWPOINTS = [
  { id: 'overview', label: '全景鸟瞰', pos: [52, 62, 102], target: [6, 2, -16] },
  { id: 'dacheng', label: '大成殿', pos: [20, 14, 8], target: [0, 5.2, -18] },
  {
    id: 'dacheng_in',
    label: '大成殿室内',
    posModern: [6.4, 2.85, -22.2],
    targetModern: [-1.6, 2.90, -26.8],
    posAncient: [0, 3.1, -20.5],
    targetAncient: [0, 2.7, -28.2],
  },
  {
    id: 'classroom_in',
    labelModern: '六(5)班(2F)',
    labelAncient: '明伦堂室内',
    posModern: [57.4, 5.65, -40.3],
    targetModern: [46.9, 5.40, -40.3],
    posAncient: [0, 2.4, -45.4],
    targetAncient: [1.0, 2.1, -52.0],
  },
  {
    id: 'library_in',
    labelModern: '平江书院(2F)',
    labelAncient: '东庑廊下',
    posModern: [59.2, 5.75, 4.4],
    targetModern: [66.2, 5.20, -10.5],
    posAncient: [24.2, 2.2, -9.5],
    targetAncient: [25.6, 1.9, -18.5],
  },
  {
    id: 'changyuan_in',
    labelModern: '长元大礼堂',
    labelAncient: '西庑廊下',
    posModern: [-41.8, 4.65, 38.25],
    targetModern: [-24.5, 2.85, 38.25],
    posAncient: [-24.2, 2.2, -9.5],
    targetAncient: [-25.6, 1.9, -18.5],
  },
  {
    id: 'g6_office_in',
    labelModern: '六年级办公室(2F)',
    labelAncient: '明伦堂室内',
    posModern: [65.6, 5.65, -42.8],
    targetModern: [70.2, 5.10, -40.2],
    posAncient: [0, 2.4, -45.4],
    targetAncient: [1.0, 2.1, -52.0],
  },
  {
    id: 'music_in',
    labelModern: '长元北楼·音乐教室',
    labelAncient: '西庑廊下',
    posModern: [-38.2, 2.25, 24.6],
    targetModern: [-44.2, 1.78, 17.8],
    posAncient: [-24.2, 2.2, -9.5],
    targetAncient: [-25.6, 1.9, -18.5],
  },
  {
    id: 'offices_in',
    labelModern: '一至六年级教师办公室',
    labelAncient: '东庑廊下',
    posModern: [-33.6, 2.25, 24.4],
    targetModern: [-27.5, 1.65, 18.4],
    posAncient: [24.2, 2.2, -9.5],
    targetAncient: [25.6, 1.9, -18.5],
  },
  {
    id: 'principal_in',
    labelModern: '东北四层楼·校长室与行政办',
    labelAncient: '尊经阁',
    posModern: [16.5, 2.25, -81.6],
    targetModern: [8.1, 1.75, -87.5],
    posAncient: [12, 8.5, -60],
    targetAncient: [0, 4.5, -76],
  },
  {
    id: 'pe_in',
    labelModern: '西侧操场·行健体育室',
    labelAncient: '射圃观德亭',
    posModern: [-69.9, 2.15, -56.0],
    targetModern: [-73.5, 1.55, -58.8],
    posAncient: [-46, 4.2, -34],
    targetAncient: [-54, 2.4, -40],
  },
  {
    id: 'guardhouse_in',
    labelModern: '南校门·门岗保安室',
    labelAncient: '万仞宫墙·义路',
    posModern: [-11.3, 1.85, 45.7],
    targetModern: [-14.2, 1.45, 45.9],
    posAncient: [-11.5, 2.4, 56.5],
    targetAncient: [-11.5, 1.8, 49.0],
  },
  { id: 'panchi', label: '泮池泮桥', pos: [11, 6.8, 28.0], target: [0, 1.5, 16.5] },
  {
    id: 'gate',
    labelModern: '南门 · 大铁门',
    labelAncient: '棂星门 · 宫墙',
    posModern: [34, 15.5, 86],
    targetModern: [24, 2.2, 46],
    posAncient: [14, 9.5, 63],
    targetAncient: [0, 3.5, 42],
  },
  {
    id: 'north',
    labelModern: '西操场 · 殿后广场',
    labelAncient: '尊经阁 · 射圃',
    posModern: [-12, 26.0, 14],
    targetModern: [-46.5, 2.0, -34],
    posAncient: [18, 14.5, -52],
    targetAncient: [-8, 4.0, -70],
  },
];

function createGroundTargetIndicator(scene) {
  const grp = new THREE.Group();
  const outerGeo = new THREE.RingGeometry(0.28, 0.38, 24);
  outerGeo.rotateX(-Math.PI / 2);
  const outer = new THREE.Mesh(
    outerGeo,
    new THREE.MeshBasicMaterial({ color: 0xe6be5a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  const innerGeo = new THREE.CircleGeometry(0.11, 16);
  innerGeo.rotateX(-Math.PI / 2);
  const inner = new THREE.Mesh(
    innerGeo,
    new THREE.MeshBasicMaterial({ color: 0x56d0c4, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  grp.add(outer, inner);
  grp.visible = false;
  scene.add(grp);

  return {
    show(x, y, z) {
      grp.position.set(x, y + 0.04, z);
      grp.visible = true;
    },
    hide() {
      grp.visible = false;
    },
    update(elapsed) {
      if (!grp.visible) return;
      const p = 1.0 + Math.sin(elapsed * 6.0) * 0.14;
      outer.scale.setScalar(p);
      inner.scale.setScalar(1.0 - Math.sin(elapsed * 6.0) * 0.12);
    },
  };
}

export function createNavigation(
  camera,
  domElement,
  scene,
  { getWallOccluders, getActors, onSeatChange, onPodiumChange, onModeChange }
) {
  const targetRing = createGroundTargetIndicator(scene);
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let fpBobPhase = 0;

  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.screenSpacePanning = false;
  controls.panSpeed = 1.15;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: THREE.MOUSE.PAN,
  };
  controls.minDistance = 1.2;
  controls.maxDistance = 235;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.target.set(2, 2, -24);

  // Modes: 'orbit' | 'walk' | 'actor_tp' | 'actor_fp' | 'locked' | 'cruise'
  let mode = 'orbit';
  let currentEra = 'modern';
  let tween = null;
  let focusRingHideAt = 0;

  controls.addEventListener('start', () => {
    tween = null;
  });

  let controlledActor = null;
  let activeSeat = null;
  let activePodium = null;
  let pendingSeat = null;
  let pendingPodium = null;
  let emoteUntil = 0;

  const keys = new Set();
  let yaw = 0;
  let pitch = -0.10;
  let thirdPersonDist = 3.2;
  let smoothedCamDist = 3.2;
  let draggingLook = false;
  let lastPointer = { x: 0, y: 0 };
  const activePointers = new Map();
  let lastPinchDist = 0;

  let curSpeed = 0;
  let pathQueue = [];
  let pathRun = false;

  const springRay = new THREE.Raycaster();
  const springProbeSphere = new THREE.Sphere();
  const springNearOccluders = [];
  const tmpCamFwd = new THREE.Vector3();
  const tmpPivot = new THREE.Vector3();
  const tmpDesired = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function clearAutoPath() {
    pathQueue = [];
    pendingSeat = null;
    pendingPodium = null;
    targetRing.hide();
  }

  function setSeat(seat) {
    activeSeat = seat;
    if (onSeatChange) onSeatChange(seat);
  }

  function setPodium(podium) {
    activePodium = podium;
    if (onPodiumChange) onPodiumChange(podium);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.closest('dialog, input, textarea, select')) return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  domElement.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      draggingLook = false;
      return;
    }
    if (mode === 'orbit' || mode === 'cruise') return;
    if (e.button === 0 || e.button === 2 || e.pointerType === 'touch') {
      draggingLook = true;
      lastPointer = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (mode === 'orbit' || mode === 'cruise') return;

    if (activePointers.size === 2 && mode === 'actor_tp') {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) {
        thirdPersonDist = THREE.MathUtils.clamp(thirdPersonDist - (dist - lastPinchDist) * 0.015, 1.5, 5.8);
      }
      lastPinchDist = dist;
      return;
    }

    if (!draggingLook) return;
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    lastPointer = { x: e.clientX, y: e.clientY };
    yaw -= dx * 0.0044;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -0.88, 0.78);
  });

  const endPointer = (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
    draggingLook = false;
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  domElement.addEventListener('wheel', (e) => {
    if (mode === 'actor_tp' || mode === 'locked') {
      thirdPersonDist = THREE.MathUtils.clamp(thirdPersonDist + e.deltaY * 0.0022, 1.5, 5.8);
    }
  }, { passive: true });

  function flyTo(posArr, targetArr, dur = 0.9) {
    if (mode !== 'orbit') setMode('orbit');
    tween = {
      t: 0,
      dur,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...posArr),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...targetArr),
    };
  }

  function focusPoint(point, { zoomDist = null, dur = 0.55, showIndicator = true } = {}) {
    if (!point) return;
    if (mode !== 'orbit') setMode('orbit');
    const px = THREE.MathUtils.clamp(
      Array.isArray(point) ? point[0] : point.x,
      CAMPUS_BOUNDS.xMin,
      CAMPUS_BOUNDS.xMax
    );
    const pz = THREE.MathUtils.clamp(
      Array.isArray(point) ? point[2] : point.z,
      CAMPUS_BOUNDS.zMin,
      CAMPUS_BOUNDS.zMax
    );
    const rawY = Array.isArray(point) ? point[1] : point.y;
    const py = Number.isFinite(rawY) ? THREE.MathUtils.clamp(rawY, 0.4, 18.0) : 1.5;

    const toTarget = new THREE.Vector3(px, py, pz);
    const offset = camera.position.clone().sub(controls.target);
    const curDist = Math.max(1.8, offset.length());
    const nextDist = typeof zoomDist === 'number'
      ? THREE.MathUtils.clamp(zoomDist, 3.0, 140.0)
      : THREE.MathUtils.clamp(curDist > 36 ? curDist * 0.72 : curDist, 6.5, 110.0);
    if (offset.lengthSq() < 0.01) offset.set(0, 12, 16);
    offset.normalize().multiplyScalar(nextDist);

    const toPos = toTarget.clone().add(offset);
    if (toPos.y < py + 1.2) toPos.y = py + 1.2;

    if (showIndicator) {
      const gy = sampleGroundFast(px, pz, currentEra).y;
      targetRing.show(px, gy, pz);
      focusRingHideAt = performance.now() + 1250;
    }
    flyTo([toPos.x, toPos.y, toPos.z], [toTarget.x, toTarget.y, toTarget.z], dur);
  }

  function goToViewpoint(id) {
    const vp = VIEWPOINTS.find((v) => v.id === id) || VIEWPOINTS[0];
    const posArr = currentEra === 'ancient' ? (vp.posAncient || vp.pos) : (vp.posModern || vp.pos);
    const tgtArr = currentEra === 'ancient' ? (vp.targetAncient || vp.target) : (vp.targetModern || vp.target);
    const dur = id.endsWith('_in') ? 0.28 : 0.85;
    flyTo(posArr, tgtArr, dur);
  }

  function releaseToSafeOrbit() {
    const indoor = isPositionIndoor(camera.position.x, camera.position.z, currentEra);
    if (indoor) {
      goToViewpoint('overview');
    } else {
      setMode('orbit');
    }
  }

  function goToSpace(spaceId) {
    const list = CAMPUS_SPACES[currentEra] || CAMPUS_SPACES.modern;
    const sp = list.find((s) => s.id === spaceId);
    if (!sp) return;
    flyTo(sp.camPos, sp.camTarget, 0.95);
  }

  function syncActorHead() {
    if (!controlledActor) return;
    controlledActor.rig.setHeadHidden(mode === 'actor_fp');
  }

  function setMode(nextMode) {
    mode = nextMode;
    tween = null;
    clearAutoPath();
    if (mode !== 'actor_tp' && mode !== 'actor_fp' && mode !== 'locked') {
      setSeat(null);
      setPodium(null);
    }

    if (mode === 'orbit') {
      controls.enabled = true;
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      controls.target.copy(camera.position).addScaledVector(fwd, 10);
      controls.target.y = Math.max(0.5, controls.target.y);
      controls.update();
    } else if (mode === 'walk') {
      controls.enabled = false;
      const clamped = resolveWalkCollision(camera.position.x, camera.position.z, currentEra, true);
      const wy = sampleGroundFast(clamped.x, clamped.z, currentEra).y + 1.65;
      camera.position.set(clamped.x, wy, clamped.z);
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      yaw = Math.atan2(-fwd.x, -fwd.z);
      pitch = -0.02;
    } else if (mode === 'actor_tp' || mode === 'actor_fp' || mode === 'locked') {
      controls.enabled = false;
      if (controlledActor) {
        yaw = controlledActor.rig.root.rotation.y + Math.PI;
        pitch = mode === 'actor_fp' ? -0.03 : -0.14;
      }
    } else if (mode === 'cruise') {
      controls.enabled = false;
    }

    syncActorHead();
    if (onModeChange) onModeChange(mode);
  }

  function setControlledActor(actor, preferredMode = 'actor_tp') {
    if (controlledActor && controlledActor !== actor) {
      controlledActor.rig.setHeadHidden(false);
    }
    controlledActor = actor;
    setSeat(null);
    setPodium(null);
    clearAutoPath();
    emoteUntil = 0;

    if (!actor) {
      if (mode === 'actor_tp' || mode === 'actor_fp' || mode === 'locked') {
        setMode('orbit');
      }
      return;
    }
    setMode(preferredMode);
  }

  function walkTo(point, { run = false, seat = null, podium = null } = {}) {
    if (mode !== 'actor_tp' && mode !== 'actor_fp' && mode !== 'locked' && mode !== 'walk') return;
    if (mode === 'locked') setMode('actor_tp');
    setSeat(null);
    setPodium(null);
    emoteUntil = 0;

    const curPos = mode === 'walk' ? camera.position : controlledActor?.rig.root.position;
    if (!curPos) return;
    const goalX = seat ? seat.approachX : podium ? podium.x : point.x;
    const goalZ = seat ? seat.approachZ : podium ? podium.z : point.z;

    const wps = findSparsePath(curPos.x, curPos.z, goalX, goalZ, currentEra, { ignoreGateLock: false });
    if (!wps || wps.length === 0) return;

    pathQueue = smoothWaypoints(wps, currentEra, false);
    pathRun = !!run;
    pendingSeat = seat || null;
    pendingPodium = podium || null;

    const last = pathQueue[pathQueue.length - 1];
    targetRing.show(last.x, sampleGroundFast(last.x, last.z, currentEra).y, last.z);
  }

  function teleportControlledTo(x, z) {
    clearAutoPath();
    setSeat(null);
    setPodium(null);
    const safe = resolveWalkCollision(x, z, currentEra, true);
    const y = sampleGroundFast(safe.x, safe.z, currentEra).y;
    if (controlledActor) {
      controlledActor.rig.root.position.set(safe.x, y, safe.z);
      controlledActor.rig.playAction('Idle', { fade: 0.15 });
    } else if (mode === 'walk') {
      camera.position.set(safe.x, y + 1.65, safe.z);
    }
  }

  function standUp() {
    if (!activeSeat && !activePodium) return;
    const exitX = activeSeat ? activeSeat.approachX : activePodium.x;
    const exitZ = activeSeat ? activeSeat.approachZ : activePodium.z + 0.8;
    setSeat(null);
    setPodium(null);
    if (mode === 'locked') setMode('actor_tp');
    if (controlledActor) {
      const safe = resolveWalkCollision(exitX, exitZ, currentEra, true);
      controlledActor.rig.root.position.set(safe.x, sampleGroundFast(safe.x, safe.z, currentEra).y, safe.z);
      controlledActor.rig.contactShadow.visible = true;
      controlledActor.rig.playAction('Idle', { fade: 0.2 });
    }
  }

  function triggerEmote(clipName, durationSec = 4.2, elapsed = 0) {
    if (!controlledActor) return;
    clearAutoPath();
    emoteUntil = elapsed + durationSec;
    controlledActor.rig.playAction(clipName, { timeScale: 1.0, fade: 0.2 });
  }

  // Indoor Anti-Clipping Spring-Arm Camera Resolver (Broad-phase World AABB culled -> ~0ms outdoors!)
  function resolveSpringArmCamera(pivot, desiredCam) {
    tmpDir.subVectors(desiredCam, pivot);
    const fullDist = tmpDir.length();
    if (fullDist < 0.05) return desiredCam;
    tmpDir.divideScalar(fullDist);

    let hitDist = fullDist;
    const occluders = getWallOccluders ? getWallOccluders(currentEra) : [];
    if (occluders.length > 0) {
      springProbeSphere.set(pivot, fullDist + 0.5);
      springNearOccluders.length = 0;
      for (let i = 0; i < occluders.length; i++) {
        const occ = occluders[i];
        const wb = occ.userData?.__worldBox;
        if (!wb || wb.intersectsSphere(springProbeSphere)) {
          springNearOccluders.push(occ);
        }
      }
      if (springNearOccluders.length > 0) {
        springRay.set(pivot, tmpDir);
        springRay.near = 0.15;
        springRay.far = fullDist;
        const hits = springRay.intersectObjects(springNearOccluders, false);
        if (hits.length > 0) {
          hitDist = Math.max(0.65, hits[0].distance - 0.35);
        }
      }
    }

    // Smooth indoor distance pull-in (fast pull-in, gentle pull-out -> zero jitter!)
    const lerpRate = hitDist < smoothedCamDist ? 0.45 : 0.14;
    smoothedCamDist = THREE.MathUtils.lerp(smoothedCamDist, hitDist, lerpRate);
    return tmpDesired.copy(pivot).addScaledVector(tmpDir, smoothedCamDist);
  }

  camera.position.set(...VIEWPOINTS[0].pos);
  controls.update();

  return {
    getMode: () => mode,
    getControlledActor: () => controlledActor,
    getActiveSeat: () => activeSeat,
    getActivePodium: () => activePodium,
    getCameraYaw: () => {
      if (mode === 'orbit') {
        camera.getWorldDirection(tmpCamFwd);
        return Math.atan2(tmpCamFwd.x, tmpCamFwd.z);
      }
      return Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
    },
    getPlayerFocusPosition() {
      if (controlledActor) return controlledActor.rig.root.position;
      return camera.position;
    },
    setMode,
    setControlledActor,
    walkTo,
    teleportControlledTo,
    standUp,
    triggerEmote,
    goToViewpoint,
    goToSpace,
    focusPoint,
    releaseToSafeOrbit,
    setEra(era) {
      currentEra = era;
      clearAutoPath();
      setSeat(null);
      setPodium(null);
    },
    update(dt, elapsed) {
      targetRing.update(elapsed);
      if (focusRingHideAt > 0 && performance.now() >= focusRingHideAt && pathQueue.length === 0) {
        focusRingHideAt = 0;
        targetRing.hide();
      }
      if (mode === 'cruise') return;

      if (tween) {
        tween.t += dt;
        const u = Math.min(1, tween.t / tween.dur);
        const ease = 1 - Math.pow(1 - u, 3);
        camera.position.lerpVectors(tween.fromPos, tween.toPos, ease);
        controls.target.lerpVectors(tween.fromTarget, tween.toTarget, ease);
        controls.update();
        if (u >= 1) tween = null;
        return;
      }

      const isShift = keys.has('ShiftLeft') || keys.has('ShiftRight');
      let moveF = 0;
      let moveR = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

      if (mode === 'orbit') {
        if (moveF !== 0 || moveR !== 0) {
          const len = Math.hypot(moveF, moveR);
          const nf = moveF / len;
          const nr = moveR / len;
          camera.getWorldDirection(tmpCamFwd);
          tmpCamFwd.y = 0;
          if (tmpCamFwd.lengthSq() < 1e-5) tmpCamFwd.set(0, 0, -1);
          tmpCamFwd.normalize();
          const rightX = -tmpCamFwd.z;
          const rightZ = tmpCamFwd.x;
          const dist = camera.position.distanceTo(controls.target);
          const panSpd = THREE.MathUtils.clamp(dist * 0.48, 5.5, 52.0) * (isShift ? 1.85 : 1.0);
          const dx = (tmpCamFwd.x * nf + rightX * nr) * panSpd * dt;
          const dz = (tmpCamFwd.z * nf + rightZ * nr) * panSpd * dt;
          const nextTx = THREE.MathUtils.clamp(controls.target.x + dx, CAMPUS_BOUNDS.xMin - 18, CAMPUS_BOUNDS.xMax + 18);
          const nextTz = THREE.MathUtils.clamp(controls.target.z + dz, CAMPUS_BOUNDS.zMin - 18, CAMPUS_BOUNDS.zMax + 18);
          const appliedDx = nextTx - controls.target.x;
          const appliedDz = nextTz - controls.target.z;
          controls.target.x = nextTx;
          controls.target.z = nextTz;
          camera.position.x += appliedDx;
          camera.position.z += appliedDz;
        }
        controls.update();
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, CAMPUS_BOUNDS.xMin - 24, CAMPUS_BOUNDS.xMax + 24);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, CAMPUS_BOUNDS.zMin - 24, CAMPUS_BOUNDS.zMax + 24);
        controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.35, 24.0);
        const indoorNow = isPositionIndoor(camera.position.x, camera.position.z, currentEra);
        controls.maxPolarAngle = indoorNow ? Math.PI * 0.56 : Math.PI * 0.488;
        if (camera.position.y < 0.8) camera.position.y = 0.8;
        return;
      }

      if (moveF !== 0 || moveR !== 0) {
        clearAutoPath();
        emoteUntil = 0;
        if (activeSeat || activePodium) standUp();
      }

      // Free Walk Mode (Camera-only)
      if (mode === 'walk') {
        const walkSpd = isShift ? 7.5 : 4.4;
        let movedWalk = false;
        const pool = getActors ? getActors(currentEra) : [];
        if (moveF !== 0 || moveR !== 0) {
          const len = Math.hypot(moveF, moveR);
          moveF /= len;
          moveR /= len;
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          const rawVx = -sinY * moveF + cosY * moveR;
          const rawVz = -cosY * moveF - sinY * moveR;
          const av = resolveActorAvoidance(camera.position.x, camera.position.z, rawVx, rawVz, '__cam__', pool, { minDist: 0.65 });
          const dx = av.vx * walkSpd * dt + av.pushX * Math.min(0.4, dt * 4);
          const dz = av.vz * walkSpd * dt + av.pushZ * Math.min(0.4, dt * 4);
          const next = resolveWalkCollision(camera.position.x + dx, camera.position.z + dz, currentEra);
          camera.position.x = next.x;
          camera.position.z = next.z;
          movedWalk = true;
        } else if (pathQueue.length > 0) {
          const tgt = pathQueue[0];
          const dx = tgt.x - camera.position.x;
          const dz = tgt.z - camera.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.30) {
            pathQueue.shift();
            if (pathQueue.length === 0) targetRing.hide();
          } else {
            const av = resolveActorAvoidance(camera.position.x, camera.position.z, dx / dist, dz / dist, '__cam__', pool, { minDist: 0.65 });
            const step = Math.min(dist, (pathRun ? 6.4 : 3.8) * dt);
            const next = resolveWalkCollision(
              camera.position.x + av.vx * step + av.pushX * Math.min(0.4, dt * 4),
              camera.position.z + av.vz * step + av.pushZ * Math.min(0.4, dt * 4),
              currentEra
            );
            camera.position.x = next.x;
            camera.position.z = next.z;
            movedWalk = true;
          }
        }
        if (movedWalk && !reducedMotion) fpBobPhase += dt * (isShift ? 11.5 : 8.5);
        const bob = movedWalk && !reducedMotion ? Math.sin(fpBobPhase) * 0.024 : 0;
        const targetY = sampleGroundFast(camera.position.x, camera.position.z, currentEra).y + 1.65 + bob;
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, Math.min(1, dt * 12));
        camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
        return;
      }

      // Controlled Actor Modes (actor_tp | actor_fp | locked)
      if (!controlledActor) return;
      const aPos = controlledActor.rig.root.position;

      if (activeSeat) {
        controlledActor.velX = 0;
        controlledActor.velZ = 0;
        const sy = sampleGroundFast(activeSeat.x, activeSeat.z, currentEra).y;
        aPos.lerp(new THREE.Vector3(activeSeat.x, sy, activeSeat.z), Math.min(1, dt * 10));
        const diff = Math.atan2(Math.sin(activeSeat.yaw - controlledActor.rig.root.rotation.y), Math.cos(activeSeat.yaw - controlledActor.rig.root.rotation.y));
        controlledActor.rig.root.rotation.y += diff * Math.min(1, dt * 10);
        controlledActor.rig.contactShadow.visible = false;
        if (elapsed >= emoteUntil) {
          controlledActor.rig.playAction('Sit', { timeScale: 1.0, fade: 0.22 });
        }
        controlledActor.rig.mixer.update(dt);
      } else if (activePodium) {
        controlledActor.velX = 0;
        controlledActor.velZ = 0;
        const py = sampleGroundFast(activePodium.x, activePodium.z, currentEra).y;
        aPos.lerp(new THREE.Vector3(activePodium.x, py, activePodium.z), Math.min(1, dt * 10));
        const diff = Math.atan2(Math.sin(activePodium.yaw - controlledActor.rig.root.rotation.y), Math.cos(activePodium.yaw - controlledActor.rig.root.rotation.y));
        controlledActor.rig.root.rotation.y += diff * Math.min(1, dt * 10);
        if (elapsed >= emoteUntil) {
          controlledActor.rig.playAction('Lecture', { timeScale: 1.0, fade: 0.22 });
        }
        controlledActor.rig.mixer.update(dt);
      } else {
        let dirX = 0;
        let dirZ = 0;
        let targetSpeed = 0;
        const manualControl = moveF !== 0 || moveR !== 0;

        if (manualControl) {
          const len = Math.hypot(moveF, moveR);
          moveF /= len;
          moveR /= len;
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          dirX = -sinY * moveF + cosY * moveR;
          dirZ = -cosY * moveF - sinY * moveR;
          targetSpeed = isShift ? 4.8 : 2.75;
        } else if (pathQueue.length > 0) {
          const tgt = pathQueue[0];
          const dx = tgt.x - aPos.x;
          const dz = tgt.z - aPos.z;
          const dist = Math.hypot(dx, dz);
          const threshold = pathQueue.length === 1 ? 0.25 : 0.45;
          if (dist <= threshold) {
            pathQueue.shift();
            if (pathQueue.length === 0) {
              targetRing.hide();
              if (pendingSeat) {
                setSeat(pendingSeat);
                pendingSeat = null;
              } else if (pendingPodium) {
                setPodium(pendingPodium);
                pendingPodium = null;
              }
            }
          }
          if (pathQueue.length > 0) {
            const nt = pathQueue[0];
            const ndx = nt.x - aPos.x;
            const ndz = nt.z - aPos.z;
            const nd = Math.hypot(ndx, ndz);
            if (nd > 0.01) {
              dirX = ndx / nd;
              dirZ = ndz / nd;
              targetSpeed = pathRun ? 4.8 : 2.75;
            }
          }
        }

        curSpeed = THREE.MathUtils.lerp(curSpeed, targetSpeed, Math.min(1, dt * 11));
        let distMoved = 0;
        const pool = getActors ? getActors(currentEra) : [];
        if (curSpeed > 0.05 && (dirX !== 0 || dirZ !== 0)) {
          const px = aPos.x;
          const pz = aPos.z;
          const av = resolveActorAvoidance(aPos.x, aPos.z, dirX, dirZ, controlledActor.id, pool, {
            minDist: 0.72,
            lookAhead: 3.0,
            selfSpeed: curSpeed,
            steerWeight: manualControl ? 0.35 : 0.90,
          });
          const effSpeed = curSpeed * (manualControl ? Math.max(0.65, av.speedScale) : av.speedScale);
          const next = resolveWalkCollision(
            aPos.x + av.vx * effSpeed * dt + av.pushX * 0.45,
            aPos.z + av.vz * effSpeed * dt + av.pushZ * 0.45,
            currentEra,
            false,
            { exemptSeatId: pendingSeat?.id || null }
          );
          aPos.x = next.x;
          aPos.z = next.z;
          distMoved = Math.hypot(aPos.x - px, aPos.z - pz);
          const safeDt = Math.max(0.004, dt);
          controlledActor.velX = (aPos.x - px) / safeDt;
          controlledActor.velZ = (aPos.z - pz) / safeDt;

          const moveAngle = Math.atan2(av.vx, av.vz);
          const curY = controlledActor.rig.root.rotation.y;
          const diff = Math.atan2(Math.sin(moveAngle - curY), Math.cos(moveAngle - curY));
          controlledActor.rig.root.rotation.y = curY + diff * Math.min(1, dt * 10);
        } else {
          controlledActor.velX = 0;
          controlledActor.velZ = 0;
          // Even when player stands still, separate cleanly from overlapping NPCs
          const av = resolveActorAvoidance(aPos.x, aPos.z, 0, 0, controlledActor.id, pool, { minDist: 0.68 });
          if (Math.abs(av.pushX) > 0.002 || Math.abs(av.pushZ) > 0.002) {
            const next = resolveWalkCollision(aPos.x + av.pushX * 0.45, aPos.z + av.pushZ * 0.45, currentEra);
            aPos.x = next.x;
            aPos.z = next.z;
          }
          if (mode === 'actor_fp') {
            controlledActor.rig.root.rotation.y = yaw + Math.PI;
          }
        }

        const gy = sampleGroundFast(aPos.x, aPos.z, currentEra).y;
        aPos.y = THREE.MathUtils.lerp(aPos.y, gy, Math.min(1, dt * 16));
        controlledActor.rig.contactShadow.visible = true;

        const actualSpd = distMoved / Math.max(0.004, dt);
        if (actualSpd > 3.5) {
          controlledActor.rig.playAction('Jog', { timeScale: THREE.MathUtils.clamp(actualSpd / 2.2, 0.9, 2.0), fade: 0.18 });
        } else if (actualSpd > 0.18) {
          controlledActor.rig.playAction('Walk', { timeScale: THREE.MathUtils.clamp(actualSpd / 1.18, 0.7, 2.1), fade: 0.18 });
        } else if (elapsed >= emoteUntil) {
          controlledActor.rig.playAction('Idle', { timeScale: 1.0, fade: 0.22 });
        }
        controlledActor.rig.mixer.update(dt);
      }

      // Camera Placement: First-Person vs Locked Study/Lecture vs Anti-Clipping Third-Person Spring Arm
      if (mode === 'actor_fp') {
        const isWalkingFp = curSpeed > 0.3 && !activeSeat && !activePodium && !reducedMotion;
        if (isWalkingFp) fpBobPhase += dt * (curSpeed > 3.5 ? 11.5 : 8.2);
        const fpBob = isWalkingFp ? Math.sin(fpBobPhase) * 0.025 : 0;
        const eyeBase = (controlledActor.eyeHeight || 1.45) - (activeSeat ? 0.34 : 0.0) + fpBob;
        camera.position.set(aPos.x, aPos.y + eyeBase, aPos.z);
        camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      } else if (mode === 'locked' && (activeSeat || activePodium)) {
        const fy = activeSeat ? activeSeat.yaw : activePodium.yaw;
        const backDist = activePodium ? 2.6 : 1.9;
        tmpPivot.set(aPos.x, aPos.y + 1.25, aPos.z);
        tmpDesired.set(aPos.x - Math.sin(fy) * backDist, aPos.y + 1.78, aPos.z - Math.cos(fy) * backDist);
        const safePos = resolveSpringArmCamera(tmpPivot, tmpDesired);
        camera.position.lerp(safePos, Math.min(1, dt * 8));
        camera.lookAt(aPos.x + Math.sin(fy) * 4.0, aPos.y + 1.35, aPos.z + Math.cos(fy) * 4.0);
      } else {
        const indoor = isPositionIndoor(aPos.x, aPos.z, currentEra);
        const targetDist = indoor ? Math.min(thirdPersonDist, 2.25) : thirdPersonDist;
        const pivotY = aPos.y + (activeSeat ? 0.96 : 1.32);
        tmpPivot.set(aPos.x, pivotY, aPos.z);

        const maxH = indoor ? aPos.y + 2.35 : aPos.y + 4.8;
        const rawCamY = THREE.MathUtils.clamp(aPos.y + (indoor ? 1.55 : 1.82) - pitch * 1.45, aPos.y + 0.55, maxH);
        tmpDesired.set(
          aPos.x + Math.sin(yaw) * targetDist,
          rawCamY,
          aPos.z + Math.cos(yaw) * targetDist
        );

        const resolved = resolveSpringArmCamera(tmpPivot, tmpDesired);
        camera.position.lerp(resolved, Math.min(1, dt * 14));
        tmpLook.set(aPos.x, pivotY, aPos.z);
        camera.lookAt(tmpLook);
      }
    },
  };
}
