import * as THREE from 'three';
import { fact } from '../content/facts.js';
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
  getSpaceAt,
  inDeskRows,
} from '../world/campusRegistry.js';

export const VIEWPOINTS = [
  { id: 'overview', label: '全景鸟瞰', pos: [32, 87, 91], target: [2, 2, -14] },
  // Look between the two eaves. The story keeps its original view from the
  // bridge, and the courtyard still offers a wide three-quarter view.
  { id: 'dacheng', label: '大成殿', pos: [0, 5.75, -5.25], target: [0, 6.55, -17.15] },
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
    labelModern: '教室(2F)',
    labelAncient: '明伦堂室内',
    posModern: [64.3, 5.65, -42.35],
    targetModern: [52.75, 5.40, -42.35],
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
    id: 'music_in',
    labelModern: '长元北楼·音乐教室',
    labelAncient: '西庑廊下',
    posModern: [-38.2, 2.25, 24.6],
    targetModern: [-44.2, 1.78, 17.8],
    posAncient: [-24.2, 2.2, -9.5],
    targetAncient: [-25.6, 1.9, -18.5],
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
  { getWallOccluders, getActors, onSeatChange, onPodiumChange, onModeChange, onUnlockCruise }
) {
  const targetRing = createGroundTargetIndicator(scene);
  let reducedMotion = false;
  let fpBobPhase = 0;

  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.screenSpacePanning = false;
  controls.panSpeed = 1.15;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: null,
  };
  controls.touches = {
    ONE: THREE.TOUCH.PAN,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  controls.minDistance = 0.5;
  controls.maxDistance = 150;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.target.set(...VIEWPOINTS[0].target);

  domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  // Modes: 'orbit' | 'walk' | 'actor_tp' | 'actor_fp' | 'locked' | 'cruise'
  let mode = 'orbit';
  let currentEra = 'modern';
  let tween = null;
  let focusRingHideAt = 0;
  let orbitFreeLooked = false;
  let orbitLookYaw = 0;
  let orbitLookPitch = 0;
  let cruiseLookYaw = 0;
  let cruiseLookPitch = 0;
  let lockedLookYaw = 0;
  let lockedLookPitch = 0;
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  function resetCruiseFreeLook() {
    cruiseLookYaw = 0;
    cruiseLookPitch = 0;
  }

  function hasCruiseFreeLook() {
    return cruiseLookYaw !== 0 || cruiseLookPitch !== 0;
  }

  function applyCruiseFreeLook() {
    if (mode !== 'cruise') return;
    if (cruiseLookYaw === 0 && cruiseLookPitch === 0) return;
    tmpEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    tmpEuler.y += cruiseLookYaw;
    tmpEuler.x = THREE.MathUtils.clamp(tmpEuler.x + cruiseLookPitch, -1.18, 1.05);
    tmpEuler.z = 0;
    camera.quaternion.setFromEuler(tmpEuler);
  }

  controls.addEventListener('start', () => {
    tween = null;
  });

  let controlledActor = null;
  let walkOrigin = null;
  let returnView = null;
  let otherEraView = null;
  let selectedView = 'overview';

  function captureView() {
    return {
      era: currentEra, mode, selectedView, yaw, pitch,
      position: camera.position.clone(), target: controls.target.clone(),
    };
  }

  function restoreView(view) {
    if (!view || view.era !== currentEra) {
      goToViewpoint('overview');
      return;
    }
    camera.position.copy(view.position);
    selectedView = view.selectedView;
    if (view.mode === 'walk') {
      setMode('walk');
      yaw = view.yaw;
      pitch = view.pitch;
      camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    } else {
      orbitFreeLooked = false;
      setMode('orbit');
      controls.target.copy(view.target);
      camera.position.copy(view.position);
      updateOrbit();
    }
  }

  function rememberVisit() {
    if (mode === 'orbit' || mode === 'walk') returnView = captureView();
  }

  function enterWalk() {
    if (mode === 'walk') return;
    walkOrigin = mode === 'orbit' ? captureView() : returnView;
    setMode('walk');
  }

  function exitWalk() {
    restoreView(walkOrigin);
    walkOrigin = null;
  }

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
  let dragMode = null;
  let dragPointerId = null;
  let downPoint = { x: 0, y: 0 };
  let lastPointer = { x: 0, y: 0 };
  const activePointers = new Map();
  let lastPinchDist = 0;

  let curSpeed = 0;
  let pathQueue = [];
  let pathRun = false;
  const help = document.createElement('button');
  help.id = 'route-help';
  help.type = 'button';
  help.className = 'hud-btn hud-btn-accent';
  help.hidden = true;
  help.setAttribute('aria-live', 'polite');
  help.style.cssText = 'position:fixed;z-index:12;bottom:29%;left:50%;transform:translateX(-50%);max-width:92vw;white-space:normal';
  domElement.parentElement.append(help);

  // At the locked bridge distance individual strokes can be subpixel. Keep
  // the transcription next to the existing hall title, only in today's view.
  const motto = fact('motto').plaque;
  const storyTitle = document.getElementById('story-title');
  const storyCard = document.getElementById('story-card');
  if (storyTitle && storyCard) {
    const reading = document.createElement('div');
    if (motto) reading.textContent = `横匾从右往左读「${motto}」`;
    reading.style.cssText = 'color:#f5da9a;font-size:16px;line-height:1.5';
    const sideCard = window.matchMedia('(orientation: landscape) and (max-height: 460px)');
    const syncReading = () => {
      const stage = document.body.dataset.story;
      if (stage === 'bridge' && motto) storyTitle.after(reading);
      else reading.remove();
      // At the fixed 48° view the last stroke of 大成门 reaches about 7.5%
      // of the view height past centre. Allow for the 9px inset and a gap.
      storyCard.style.maxWidth = stage === 'past' && sideCard.matches
        ? 'calc(50vw - 8dvh - 15px)' : '';
    };
    sideCard.addEventListener('change', syncReading);
    new MutationObserver(syncReading).observe(document.body, { attributes: true, attributeFilter: ['data-story'] });
    syncReading();
  }
  let blockedTime = 0;
  let lastDistance = Infinity;
  let observedGoal = null;
  const lastStep = new THREE.Vector2();
  let resetTarget = null;
  function resetProgress() {
    help.hidden = true;
    resetTarget = null;
    observedGoal = null;
    blockedTime = 0;
    lastDistance = Infinity;
  }
  function offerWayBack(pos) {
    if (!help.hidden) return;
    clearAutoPath();
    const bySteps = Math.abs(pos.x) < 21 && pos.z >= -17 && pos.z <= -3;
    const byGate = currentEra === 'modern' && Math.abs(pos.z - 48) < 2;
    if (bySteps) {
      resetTarget = [0, pos.z < -6.5 ? -7.7 : -3.1, Math.PI];
      help.textContent = '台阶在月台正中 · 回到台阶';
    } else if (byGate || (currentEra === 'modern' && pos.z > 48)) {
      resetTarget = pos.z > 48 ? [8, 52, Math.PI] : [8, 44, 0];
      help.textContent = '此处不能通过 · 回到门前';
    } else {
      resetTarget = [0, 26.8, Math.PI];
      help.textContent = '前面走不通 · 回到泮桥南端';
    }
    help.hidden = false;
  }
  help.addEventListener('click', () => {
    if (resetTarget) teleportControlledTo(...resetTarget);
    domElement.focus({ preventScroll: true });
  });
  function watchProgress(pos, dt, manual) {
    const goal = pathQueue[0];
    if (!pos || (!manual && !goal)) {
      blockedTime = 0;
      return;
    }
    const distance = goal ? Math.hypot(goal.x - pos.x, goal.z - pos.z) : Infinity;
    const againstTerrace = Math.abs(pos.x) > 3.25 && Math.abs(pos.x) < 17.4 &&
      Math.abs(pos.z + 6) < 0.08 && Math.abs(lastStep.y - pos.z) < 0.01;
    if (goal !== observedGoal || (goal ? distance < lastDistance - 0.06 :
        !againstTerrace && Math.hypot(pos.x - lastStep.x, pos.z - lastStep.y) > 0.005)) {
      resetProgress();
      observedGoal = goal;
      lastDistance = distance;
    } else {
      blockedTime += dt;
      if (blockedTime >= (goal ? 1.8 : 0.6)) offerWayBack(pos);
    }
    lastStep.set(pos.x, pos.z);
  }


  const springRay = new THREE.Raycaster();
  const springProbeSphere = new THREE.Sphere();
  const springNearOccluders = [];
  const tmpCamFwd = new THREE.Vector3();
  const tmpPivot = new THREE.Vector3();
  const tmpDesired = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function clearAutoPath(reason = 'cancelled') {
    if (pendingSeat) onSeatChange?.(pendingSeat, reason);
    pathQueue = [];
    pendingSeat = null;
    pendingPodium = null;
    targetRing.hide();
  }

  function setSeat(seat, reason = 'stood') {
    if (activeSeat === seat) return;
    const previous = activeSeat;
    activeSeat = seat;
    lockedLookYaw = 0;
    lockedLookPitch = 0;
    onSeatChange?.(seat || previous, seat ? 'seated' : reason);
  }

  function seatTaken(seat) {
    return seat.era !== currentEra || getActors(currentEra).some((a) =>
      a !== controlledActor && a.targetSeat?.id === seat.id);
  }

  function reconcileSeat() {
    if (pendingSeat && seatTaken(pendingSeat)) clearAutoPath('occupied');
    if (activeSeat && seatTaken(activeSeat)) standUp('occupied');
  }

  function setPodium(podium) {
    activePodium = podium;
    lockedLookYaw = 0;
    lockedLookPitch = 0;
    if (onPodiumChange) onPodiumChange(podium);
  }

  function releaseInput() {
    keys.clear();
    activePointers.clear();
    draggingLook = false;
    dragMode = null;
    dragPointerId = null;
    lastPinchDist = 0;
    curSpeed = 0;
  }
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInput(); });
  window.addEventListener('keydown', (e) => {
    if (e.target?.closest?.('dialog, input, textarea, select, [popover]') || e.ctrlKey || e.altKey || e.metaKey) return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function getGrabRadPerPx() {
    const H = Math.max(240, domElement.clientHeight || window.innerHeight || 800);
    return THREE.MathUtils.clamp((THREE.MathUtils.degToRad(camera.fov) / H) * 1.5, 0.0018, 0.0042);
  }

  function panOrbitByPixels(dx, dy) {
    const H = Math.max(240, domElement.clientHeight || window.innerHeight || 800);
    const dist = Math.max(2.5, camera.position.distanceTo(controls.target));
    const scale = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / H) * controls.panSpeed;
    camera.updateMatrix();
    const rx = camera.matrix.elements[0];
    const rz = camera.matrix.elements[2];
    const rLen = Math.hypot(rx, rz) || 1;
    const rightX = rx / rLen;
    const rightZ = rz / rLen;
    const fwdX = rightZ;
    const fwdZ = -rightX;
    const moveX = -dx * scale * rightX + dy * scale * fwdX;
    const moveZ = -dx * scale * rightZ + dy * scale * fwdZ;
    camera.position.x += moveX;
    camera.position.z += moveZ;
    controls.target.x += moveX;
    controls.target.z += moveZ;
  }

  function initOrbitLookFromCamera() {
    tween = null;
    controls._sphericalDelta?.set(0, 0, 0);
    controls._panOffset?.set(0, 0, 0);
    if ('_scale' in controls) controls._scale = 1;
    tmpEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    orbitLookPitch = THREE.MathUtils.clamp(tmpEuler.x, -1.25, 1.15);
    orbitLookYaw = tmpEuler.y;
  }

  domElement.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pointerType: e.pointerType });
    if (activePointers.size >= 2) {
      if (mode === 'cruise' && e.pointerType === 'touch') {
        onUnlockCruise?.();
      }
      if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
      draggingLook = false;
      dragMode = null;
      dragPointerId = null;
      return;
    }
    if (mode === 'orbit') {
      if (e.pointerType !== 'touch' && e.button === 2) {
        draggingLook = true;
        dragMode = 'look';
        dragPointerId = e.pointerId;
        downPoint = { x: e.clientX, y: e.clientY };
        lastPointer = { x: e.clientX, y: e.clientY };
        initOrbitLookFromCamera();
      }
      return;
    }
    if (mode === 'cruise') {
      if (e.pointerType !== 'touch' && e.button === 2) {
        draggingLook = true;
        dragMode = 'pending_cruise_mouse';
        dragPointerId = e.pointerId;
        downPoint = { x: e.clientX, y: e.clientY };
        lastPointer = { x: e.clientX, y: e.clientY };
      } else if (e.pointerType === 'touch') {
        draggingLook = true;
        dragMode = 'pending_cruise_touch';
        dragPointerId = e.pointerId;
        downPoint = { x: e.clientX, y: e.clientY };
        lastPointer = { x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (e.button === 0 || e.button === 2 || e.pointerType === 'touch') {
      draggingLook = true;
      dragMode = 'look';
      dragPointerId = e.pointerId;
      downPoint = { x: e.clientX, y: e.clientY };
      lastPointer = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      const prev = activePointers.get(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pointerType: e.pointerType || prev?.pointerType });
    }

    if (activePointers.size === 2 && (mode === 'actor_tp' || mode === 'locked')) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) {
        thirdPersonDist = THREE.MathUtils.clamp(thirdPersonDist - (dist - lastPinchDist) * 0.015, 1.5, 5.8);
      }
      lastPinchDist = dist;
      return;
    }

    if (!draggingLook || e.pointerId !== dragPointerId || activePointers.size > 1) return;

    if (dragMode === 'pending_cruise_mouse') {
      if (Math.hypot(e.clientX - downPoint.x, e.clientY - downPoint.y) <= 4) return;
      onUnlockCruise?.();
      if (mode !== 'orbit') return;
      dragMode = 'look';
    } else if (dragMode === 'pending_cruise_touch') {
      if (Math.hypot(e.clientX - downPoint.x, e.clientY - downPoint.y) <= 6) return;
      onUnlockCruise?.();
      if (mode !== 'orbit') return;
      dragMode = 'unlock_touch_pan';
    }

    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    lastPointer = { x: e.clientX, y: e.clientY };

    if (dragMode === 'unlock_touch_pan') {
      panOrbitByPixels(dx, dy);
      updateOrbit();
      return;
    }

    const k = getGrabRadPerPx();

    if (mode === 'orbit') {
      orbitFreeLooked = true;
      orbitLookYaw += dx * k;
      orbitLookPitch = THREE.MathUtils.clamp(orbitLookPitch + dy * k, -1.25, 1.15);
      tmpEuler.set(orbitLookPitch, orbitLookYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(tmpEuler);
      camera.getWorldDirection(tmpCamFwd);
      const indoor = camera.position.y < 9 && isPositionIndoor(camera.position.x, camera.position.z, currentEra);
      const curDist = camera.position.distanceTo(controls.target);
      const pivotDist = indoor
        ? THREE.MathUtils.clamp(curDist, 1.2, 3.2)
        : THREE.MathUtils.clamp(curDist, 2.5, 24.0);
      controls.target.copy(camera.position).addScaledVector(tmpCamFwd, pivotDist);
      controls._sphericalDelta?.set(0, 0, 0);
      controls._panOffset?.set(0, 0, 0);
      return;
    }

    if (mode === 'cruise') {
      cruiseLookYaw += dx * k;
      cruiseLookPitch = THREE.MathUtils.clamp(cruiseLookPitch + dy * k, -1.12, 0.98);
      return;
    }

    if (mode === 'locked') {
      lockedLookYaw += dx * k;
      lockedLookPitch = THREE.MathUtils.clamp(lockedLookPitch + dy * k, -0.78, 0.72);
      return;
    }

    yaw += dx * k;
    pitch = THREE.MathUtils.clamp(pitch + dy * k, -0.88, 0.78);
  });

  const endPointer = (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
    if (e.pointerId === dragPointerId || activePointers.size === 0) {
      draggingLook = false;
      dragMode = null;
      dragPointerId = null;
    }
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  domElement.addEventListener('wheel', (e) => {
    if (mode === 'actor_tp' || mode === 'locked') {
      thirdPersonDist = THREE.MathUtils.clamp(thirdPersonDist + e.deltaY * 0.0022, 1.5, 5.8);
    }
  }, { passive: true });

  // The courtyard memory is shot from below the crown. Preserve that
  // upward view on handoff, while keeping the orbit above the path.
  function orbitLimit(indoor) {
    // Keep the long aerial view pitched into the campus. At walking and
    // classroom distances the existing upward look and return pose still apply.
    const distance = controls.target.distanceTo(camera.position);
    if (distance > 70) {
      return THREE.MathUtils.lerp(Math.PI * .488, Math.PI * .315,
        THREE.MathUtils.smoothstep(distance, 70, 140));
    }
    if (selectedView !== 'dacheng' && (selectedView !== 'mod_courtyard' || currentEra !== 'modern')) {
      return Math.PI * (indoor ? .56 : .488);
    }
    const height = Math.max(0, controls.target.y - .9);
    return Math.PI / 2 + Math.asin(Math.min(.54, height / Math.max(1, distance)));
  }

  function updateOrbit() {
    // Recompute before applying damping, including the last frame of a flight
    // from the overview to a close bookmark or a restored indoor view.
    const indoor = camera.position.y < 9 && isPositionIndoor(camera.position.x, camera.position.z, currentEra);
    if (orbitFreeLooked) {
      controls.minPolarAngle = 0.14;
      controls.maxPolarAngle = Math.PI - 0.18;
    } else {
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = orbitLimit(indoor);
    }
    controls.update();
  }

  function flyTo(posArr, targetArr, dur = 0.9, freeLook = false) {
    const indoor = (p) => p.y < 9 && isPositionIndoor(p.x, p.z, currentEra);
    const arriving = new THREE.Vector3(...posArr);
    const cut = indoor(camera.position) || indoor(arriving);
    if (mode !== 'orbit') setMode('orbit');
    orbitFreeLooked = Boolean(freeLook);
    if (reducedMotion || cut || dur === 0) {
      tween = null;
      camera.position.copy(arriving);
      controls.target.set(...targetArr);
      updateOrbit();
      return;
    }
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
    selectedView = vp.id;
    returnView = null;
    const dur = vp.id.endsWith('_in') ? 0.28 : 0.85;
    flyTo(posArr, tgtArr, dur);
  }

  function releaseToSafeOrbit() {
    const saved = returnView;
    returnView = null;
    restoreView(saved);
  }

  function goToSpace(spaceId, viewpoint = null) {
    const list = CAMPUS_SPACES[currentEra] || CAMPUS_SPACES.modern;
    const sp = list.find((s) => s.id === spaceId);
    if (!sp) return;
    selectedView = sp.id;
    returnView = null;
    if (viewpoint) flyTo(viewpoint.eye, viewpoint.look, 0, viewpoint.freeLook);
    else flyTo(sp.camPos, sp.camTarget, 0.95);
  }

  function syncActorHead() {
    if (!controlledActor) return;
    controlledActor.rig.setHeadHidden(mode === 'actor_fp');
  }

  function faceClassroomBoard() {
    const { x, z } = activeSeat;
    yaw = Math.atan2(x - 52.71, z + 42.35);
    const height = controlledActor.eyeHeight - 0.34;
    pitch = Math.atan2(1.60 - height, Math.hypot(x - 52.71, z + 42.35));
  }

  function setMode(nextMode) {
    releaseInput();
    resetProgress();
    mode = nextMode;
    tween = null;
    clearAutoPath();
    orbitFreeLooked = false;
    resetCruiseFreeLook();
    lockedLookYaw = 0;
    lockedLookPitch = 0;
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
      updateOrbit();
    } else if (mode === 'walk') {
      controls.enabled = false;
      // Start high aerial visitors at the bridge, facing the hall.
      const aerial = camera.position.y > 30;
      const clamped = aerial ? { x: 0, z: 26.8 } : resolveWalkCollision(camera.position.x, camera.position.z, currentEra);
      const wy = sampleGroundFast(clamped.x, clamped.z, currentEra).y + 1.65;
      camera.position.set(clamped.x, wy, clamped.z);
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      yaw = aerial ? 0 : Math.atan2(-fwd.x, -fwd.z);
      pitch = -0.02;
    } else if (mode === 'actor_tp' || mode === 'actor_fp' || mode === 'locked') {
      controls.enabled = false;
      if (controlledActor) {
        yaw = controlledActor.rig.root.rotation.y + Math.PI;
        pitch = mode === 'actor_fp' ? -0.03 : -0.14;
        if (activeSeat?.room === 'classroom') faceClassroomBoard();
      }
    } else if (mode === 'cruise') {
      controls.enabled = false;
    }

    syncActorHead();
    if (onModeChange) onModeChange(mode);
  }

  function unlockToCurrentOrbit(savedPos = null, savedQuat = null) {
    resetProgress();
    mode = 'orbit';
    tween = null;
    clearAutoPath();
    resetCruiseFreeLook();
    lockedLookYaw = 0;
    lockedLookPitch = 0;
    setSeat(null);
    setPodium(null);
    controls.enabled = true;
    orbitFreeLooked = true;
    if (savedPos) camera.position.copy(savedPos);
    if (savedQuat) camera.quaternion.copy(savedQuat);
    initOrbitLookFromCamera();
    camera.getWorldDirection(tmpCamFwd);
    const indoor = camera.position.y < 9 && isPositionIndoor(camera.position.x, camera.position.z, currentEra);
    const pivotDist = indoor ? 3.2 : 14.0;
    controls.target.copy(camera.position).addScaledVector(tmpCamFwd, pivotDist);
    controls._sphericalDelta?.set(0, 0, 0);
    controls._panOffset?.set(0, 0, 0);
    if ('_scale' in controls) controls._scale = 1;
    updateOrbit();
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
    if (seat && (controlledActor?.role !== 'student' || seatTaken(seat))) return false;
    if (seat && (activeSeat === seat || pendingSeat === seat)) return true;
    if (mode === 'locked') setMode('actor_tp');
    clearAutoPath();
    if (activeSeat) standUp();
    setPodium(null);
    emoteUntil = 0;

    const curPos = mode === 'walk' ? camera.position : controlledActor?.rig.root.position;
    if (!curPos) return;
    const goalX = seat ? seat.approachX : podium ? podium.x : point.x;
    const goalZ = seat ? seat.approachZ : podium ? podium.z : point.z;

    resetProgress();
    const wps = findSparsePath(curPos.x, curPos.z, goalX, goalZ, currentEra, { ignoreGateLock: false });
    if (!wps.length) {
      offerWayBack(curPos);
      return false;
    }

    pathQueue = smoothWaypoints(wps, currentEra, false);
    pathRun = !!run;
    pendingSeat = seat || null;
    if (pendingSeat) onSeatChange?.(pendingSeat, 'going');
    pendingPodium = podium || null;

    const last = pathQueue[pathQueue.length - 1];
    targetRing.show(last.x, sampleGroundFast(last.x, last.z, currentEra).y, last.z);
    return true;
  }

  function teleportControlledTo(x, z, arrivalYaw) {
    resetProgress();
    if (mode === 'locked') setMode('actor_tp');
    clearAutoPath();
    setSeat(null);
    setPodium(null);
    const safe = resolveWalkCollision(x, z, currentEra);
    const y = sampleGroundFast(safe.x, safe.z, currentEra).y;
    if (controlledActor) {
      controlledActor.rig.root.position.set(safe.x, y, safe.z);
      if (Number.isFinite(arrivalYaw)) {
        controlledActor.rig.root.rotation.y = arrivalYaw;
        yaw = arrivalYaw + Math.PI;
        pitch = mode === 'actor_fp' ? -0.03 : -0.14;
        smoothedCamDist = 1.8;
        camera.position.set(safe.x, y + 1.6, safe.z);
      }
      controlledActor.rig.playAction('Idle', { fade: 0.15 });
    } else if (mode === 'walk') {
      camera.position.set(safe.x, y + 1.65, safe.z);
      if (Number.isFinite(arrivalYaw)) {
        yaw = arrivalYaw + Math.PI;
        pitch = -0.02;
      }
    }
  }

  function standUp(reason = 'stood') {
    if (pendingSeat) clearAutoPath();
    if (!activeSeat && !activePodium) return;
    const exitX = activeSeat ? activeSeat.approachX : activePodium.x;
    const exitZ = activeSeat ? activeSeat.approachZ : activePodium.z + 0.8;
    setSeat(null, reason);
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
    const lerpRate = hitDist < smoothedCamDist ? 1 : 0.14;
    smoothedCamDist = Math.min(hitDist, THREE.MathUtils.lerp(smoothedCamDist, hitDist, lerpRate));
    return tmpDesired.copy(pivot).addScaledVector(tmpDir, smoothedCamDist);
  }

  camera.position.set(...VIEWPOINTS[0].pos);
  updateOrbit();

  return {
    setReducedMotion(enabled) {
      reducedMotion = enabled;
      controls.enableDamping = !enabled;
      if (enabled && tween) {
        camera.position.copy(tween.toPos);
        controls.target.copy(tween.toTarget);
        tween = null;
        updateOrbit();
      }
      if (enabled) fpBobPhase = 0;
    },
    getMode: () => mode,
    getControlledActor: () => controlledActor,
    getActiveSeat: () => activeSeat,
    getPendingSeat: () => pendingSeat,
    seatTaken,
    reconcileSeat,
    getActivePodium: () => activePodium,
    getCameraYaw: () => {
      camera.getWorldDirection(tmpCamFwd);
      return Math.atan2(tmpCamFwd.x, tmpCamFwd.z);
    },
    getPlayerFocusPosition() {
      if (controlledActor) return controlledActor.rig.root.position;
      return camera.position;
    },
    setMode,
    unlockToCurrentOrbit,
    enterWalk,
    exitWalk,
    rememberVisit,
    getSelectedView: () => selectedView,
    setControlledActor,
    walkTo,
    teleportControlledTo,
    standUp,
    triggerEmote,
    goToViewpoint,
    goToSpace,
    focusPoint,
    releaseToSafeOrbit,
    applyCruiseFreeLook,
    resetCruiseFreeLook,
    hasCruiseFreeLook,
    setEra(era) {
      if (era === currentEra) return;
      releaseInput();
      resetProgress();
      clearAutoPath();
      setSeat(null);
      setPodium(null);
      const previous = captureView();
      const previousSpace = getSpaceAt(camera.position.x, camera.position.z, currentEra);
      const saved = otherEraView;
      currentEra = era;
      if (mode === 'cruise') return;
      otherEraView = previous;
      if (saved?.era === era && previous.selectedView === saved.selectedView) {
        restoreView(saved);
      } else if (previousSpace?.indoor && camera.position.y < 9) {
        const counterpart = {
          mod_classroom_inside: 'classroom_in', anc_mingluntang: 'classroom_in',
          mod_dacheng_inside: 'dacheng_in', anc_xianshimiao: 'dacheng_in',
          mod_library_inside: 'library_in', anc_cloisters: 'library_in',
          mod_changyuan_inside: 'changyuan_in', mod_music_room: 'music_in',
          mod_pe_room: 'pe_in',
        }[previousSpace.id];
        goToViewpoint(counterpart || 'overview');
        otherEraView.selectedView = selectedView;
      } else if (mode === 'walk') {
        const safe = resolveWalkCollision(camera.position.x, camera.position.z, era);
        camera.position.set(safe.x, sampleGroundFast(safe.x, safe.z, era).y + 1.65, safe.z);
      }
    },
    update(dt, elapsed) {
      targetRing.update(reducedMotion ? 0 : elapsed);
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
        updateOrbit();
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
        updateOrbit();
        if (orbitFreeLooked) {
          const prevX = camera.position.x;
          const prevY = camera.position.y;
          const prevZ = camera.position.z;
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, CAMPUS_BOUNDS.xMin - 24, CAMPUS_BOUNDS.xMax + 24);
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, CAMPUS_BOUNDS.zMin - 24, CAMPUS_BOUNDS.zMax + 24);
          if (camera.position.y < 0.8) camera.position.y = 0.8;
          controls.target.x += camera.position.x - prevX;
          controls.target.y += camera.position.y - prevY;
          controls.target.z += camera.position.z - prevZ;
        } else {
          controls.target.x = THREE.MathUtils.clamp(controls.target.x, CAMPUS_BOUNDS.xMin - 24, CAMPUS_BOUNDS.xMax + 24);
          controls.target.z = THREE.MathUtils.clamp(controls.target.z, CAMPUS_BOUNDS.zMin - 24, CAMPUS_BOUNDS.zMax + 24);
          controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.35, 24.0);
          if (camera.position.y < 0.8) camera.position.y = 0.8;
        }
        return;
      }

      if (moveF !== 0 || moveR !== 0) {
        clearAutoPath();
        emoteUntil = 0;
        if (activeSeat || activePodium) standUp();
      }

      watchProgress(mode === 'walk' ? camera.position : controlledActor?.rig.root.position,
        dt, moveF !== 0 || moveR !== 0);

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
          const rowTurn = inDeskRows(tgt.x, tgt.z, currentEra) || (currentEra === 'modern' && tgt.z === -43.34);
          const threshold = rowTurn ? 0.085 : pathQueue.length === 1 ? 0.25 : 0.45;
          if (dist <= threshold) {
            pathQueue.shift();
            if (pathQueue.length === 0) {
              targetRing.hide();
              if (pendingSeat) {
                const seat = pendingSeat;
                pendingSeat = null;
                if (seatTaken(seat)) onSeatChange?.(seat, 'occupied');
                else {
                  setSeat(seat);
                  if (seat.room === 'classroom') faceClassroomBoard();
                }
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
            steerWeight: manualControl ? 0.35 : inDeskRows(px, pz, currentEra) ? 0 : 0.90,
          });
          const safeDt = Math.max(0.004, dt);
          const remaining = pathQueue.length ? Math.hypot(pathQueue[0].x - px, pathQueue[0].z - pz) : Infinity;
          const effSpeed = Math.min(curSpeed, remaining / safeDt) * (manualControl ? Math.max(0.65, av.speedScale) : av.speedScale);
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
        camera.position.lerp(safePos, reducedMotion ? 1 : Math.min(1, dt * 8));
        camera.lookAt(aPos.x + Math.sin(fy) * 4.0, aPos.y + 1.35, aPos.z + Math.cos(fy) * 4.0);
        if (lockedLookYaw !== 0 || lockedLookPitch !== 0) {
          tmpEuler.setFromQuaternion(camera.quaternion, 'YXZ');
          tmpEuler.y += lockedLookYaw;
          tmpEuler.x = THREE.MathUtils.clamp(tmpEuler.x + lockedLookPitch, -0.88, 0.72);
          tmpEuler.z = 0;
          camera.quaternion.setFromEuler(tmpEuler);
        }
      } else {
        const indoor = isPositionIndoor(aPos.x, aPos.z, currentEra);
        // A seated pupil's camera stays in front of the next row.
        const seatedInClass = activeSeat?.room === 'classroom';
        const targetDist = seatedInClass ? 1.02 : indoor ? Math.min(thirdPersonDist, 2.25) : thirdPersonDist;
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
        camera.position.lerp(resolved, reducedMotion ? 1 : Math.min(1, dt * 14));
        tmpLook.set(aPos.x, seatedInClass ? aPos.y + 1.56 : pivotY, aPos.z);
        camera.lookAt(tmpLook);
      }
    },
  };
}
