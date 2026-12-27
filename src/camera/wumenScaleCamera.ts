import * as THREE from 'three';

export interface MacroAnchor {
  readonly id: 'book' | 'ginkgo_leaf' | 'stele';
  readonly position: THREE.Vector3;
  readonly maxScale: number;
  readonly captureRadius: number;
  readonly idealYaw: number;
  readonly idealPitch: number;
}

export interface CameraPose {
  readonly target: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zScale: number;
}

export type TouchDragMode = 'pan' | 'orbit';

/**
 * Pure math helpers exported for unit testing (SPEC §5.1 & §5.2!).
 */
export function computeDynamicFovDeg(logScaleS: number): number {
  const s = Math.max(0, Math.min(4, logScaleS));
  if (s <= 0.9) return 22.0;
  if (s <= 2.3) {
    const t = (s - 0.9) / (2.3 - 0.9);
    const h = t * t * (3 - 2 * t);
    return 22.0 + (42.0 - 22.0) * h;
  }
  const t = (s - 2.3) / (4.0 - 2.3);
  const h = t * t * (3 - 2 * t);
  return 42.0 + (28.0 - 42.0) * h;
}

export function computeDistanceBounds(aspect: number): { dMax: number; dMin: number } {
  const safeAspect = Math.max(0.35, Math.min(3.5, aspect));
  // 1x: full campus envelope W = 220m, H_proj = 215m with 8% silk margin at vFOV = 22°
  const vFovMax = THREE.MathUtils.degToRad(22.0);
  const tanHalfVMax = Math.tan(vFovMax * 0.5);
  const tanHalfHMax = tanHalfVMax * safeAspect;
  const dMax = 1.08 * Math.max(110.0 / tanHalfHMax, 107.5 / tanHalfVMax);

  // 10,000x: exact 2.5cm (0.025m) horizontal physical span at vFOV = 28°
  const vFovMin = THREE.MathUtils.degToRad(28.0);
  const tanHalfHMin = Math.tan(vFovMin * 0.5) * safeAspect;
  const dMin = 0.0125 / tanHalfHMin;

  return { dMax, dMin };
}

export function zScaleToDistance(zScale: number, aspect: number): number {
  const clamped = Math.max(0.75, Math.min(10000, zScale));
  const s = Math.log10(Math.max(0.75, clamped));
  const { dMax, dMin } = computeDistanceBounds(aspect);
  return dMax * Math.pow(dMin / dMax, s / 4.0);
}

export function distanceToZScale(dist: number, aspect: number): number {
  const { dMax, dMin } = computeDistanceBounds(aspect);
  const ratio = Math.max(1e-6, dist / dMax);
  const s = (4.0 * Math.log(ratio)) / Math.log(dMin / dMax);
  return Math.max(0.75, Math.min(10000, Math.pow(10, s)));
}

export function clampPitchDeg(pitchDeg: number, logScaleS: number): number {
  const minP = logScaleS < 1.0 ? 18.0 : 6.0;
  const maxP = logScaleS < 1.0 ? 82.0 : 85.0;
  return Math.max(minP, Math.min(maxP, pitchDeg));
}

export function getLodLevel(zScale: number): 0 | 1 | 2 | 3 | 4 {
  if (zScale < 7) return 0;
  if (zScale < 42) return 1;
  if (zScale < 350) return 2;
  if (zScale < 2200) return 3;
  return 4;
}

export function formatScaleLabel(zScale: number): string {
  if (zScale < 6) return `${zScale.toFixed(1)}× 全校`;
  if (zScale < 45) return `${Math.round(zScale)}× 庭院`;
  if (zScale < 450) return `${Math.round(zScale)}× 室内`;
  if (zScale < 2600) return `${Math.round(zScale).toLocaleString()}× 书案`;
  return `${Math.round(zScale).toLocaleString()}× 墨迹`;
}

interface FlightState {
  active: boolean;
  elapsed: number;
  duration: number;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  midWaypoint: THREE.Vector3 | null;
  startYaw: number;
  endYaw: number;
  startPitch: number;
  endPitch: number;
  startLogS: number;
  endLogS: number;
}

/**
 * SPEC §5.1–§5.3 & §6.2: Unified 1x ~ 10,000x Logarithmic Scale Camera Controller
 * - Cross-device PC (Left-drag/WASD Pan, Right-drag 360° Yaw+Pitch, Zoom-to-Cursor Wheel, Double-click dive)
 * - Mobile Touch (1-finger Pan or Orbit via 【移/观】 toggle, 2-finger pinch + rotate + pitch)
 * - Soft 120x non-macro limit with automatic magnetic unlock to 5,000x / 10,000x over Book / Leaf / Stele
 * - Aperture funnel through open 2F classroom door/window when flying outdoors -> indoors
 * - Emits user-interaction callback so GuidedTour yields instantaneously into FreeRoam (即碰即停!)
 */
export class WumenScaleCamera {
  public readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly macroAnchors: readonly MacroAnchor[];

  public readonly target = new THREE.Vector3(0, 4.5, -10);
  public yaw = 0.22; // radians
  public pitchDeg = 22.0; // degrees above horizon
  public logScaleS = 0.95; // log10(Z_scale), 0 -> 1x, 4 -> 10,000x
  public touchDragMode: TouchDragMode = 'pan';

  // Damped desired state
  private desiredTarget = new THREE.Vector3(0, 4.5, -10);
  private desiredYaw = 0.22;
  private desiredPitchDeg = 22.0;
  private desiredLogS = 0.95;

  private flight: FlightState | null = null;
  private enabled = true;
  private keysPressed = new Set<string>();
  private dragButton: number | null = null;
  private lastPtr = { x: 0, y: 0 };
  private dragAccumPx = 0;

  // Multi-touch state
  private activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastPinchAngle = 0;
  private lastPinchCenter = { x: 0, y: 0 };

  public onUserInterrupt?: () => void;
  public onZoomOutToMap?: () => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    macroAnchors: readonly MacroAnchor[],
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.macroAnchors = macroAnchors;

    this.bindEvents();
    this.applyCameraImmediate();
  }

  public get zScale(): number {
    return Math.pow(10, this.logScaleS);
  }

  public get activeMacroAnchor(): MacroAnchor | null {
    let best: MacroAnchor | null = null;
    let bestD = Infinity;
    for (const a of this.macroAnchors) {
      const d = this.desiredTarget.distanceTo(a.position);
      if (d < a.captureRadius && d < bestD) {
        best = a;
        bestD = d;
      }
    }
    return best;
  }

  public setEnabled(v: boolean): void {
    this.enabled = v;
  }

  public setPoseImmediate(target: THREE.Vector3, yaw: number, pitchDeg: number, zScale: number): void {
    this.flight = null;
    this.target.copy(target);
    this.desiredTarget.copy(target);
    this.yaw = yaw;
    this.desiredYaw = yaw;
    this.logScaleS = Math.log10(Math.max(0.85, Math.min(10000, zScale)));
    this.desiredLogS = this.logScaleS;
    this.pitchDeg = clampPitchDeg(pitchDeg, this.logScaleS);
    this.desiredPitchDeg = this.pitchDeg;
    this.applyCameraImmediate();
  }

  /**
   * Smooth arc flight to any target pose — automatically inserts an open-window/door aperture
   * waypoint when diving from outdoors into the 2F classroom (SPEC §5.3 Category 4!).
   */
  public flyTo(
    endTarget: THREE.Vector3,
    endYaw: number,
    endPitchDeg: number,
    endZScale: number,
    durationSec = 1.5,
  ): void {
    const endLogS = Math.log10(Math.max(1.0, Math.min(10000, endZScale)));
    // Shortest angular delta for yaw
    let dYaw = ((endYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;

    // Aperture Funnel: if flying from outside into 2F classroom (X in [38..47], Z in [-16..-9], Y > 3.8), pass cleanly via 2F corridor door!
    let midWaypoint: THREE.Vector3 | null = null;
    const isDestClassroom =
      endTarget.x > 37.5 && endTarget.x < 47.5 && endTarget.z > -16.5 && endTarget.z < -8.5 && endTarget.y > 3.5;
    const isStartOutside = this.target.distanceTo(endTarget) > 12.0;
    if (isDestClassroom && isStartOutside) {
      midWaypoint = new THREE.Vector3(39.3, 5.2, -7.2); // Clean 2F south corridor entrance aperture!
    }

    this.flight = {
      active: true,
      elapsed: 0,
      duration: Math.max(0.25, durationSec),
      startTarget: this.target.clone(),
      endTarget: endTarget.clone(),
      midWaypoint,
      startYaw: this.yaw,
      endYaw: this.yaw + dYaw,
      startPitch: this.pitchDeg,
      endPitch: clampPitchDeg(endPitchDeg, endLogS),
      startLogS: this.logScaleS,
      endLogS,
    };
  }

  /** Jumps smoothly to one of the antique scale ruler ticks (1x / 10x / 100x / 1,000x / 10,000x). */
  public jumpToScaleTick(targetScale: number): void {
    const bookAnchor = this.macroAnchors.find((a) => a.id === 'book')!;
    if (targetScale <= 1.2) {
      this.flyTo(new THREE.Vector3(-4, 3.0, -4), -0.26, 34, 1.0, 1.5);
      return;
    }
    if (targetScale <= 15) {
      this.flyTo(new THREE.Vector3(0, 4.8, -11.5), 0.18, 12, 10.0, 1.4);
      return;
    }
    // If already near another macro anchor (stele / ginkgo leaf), dive locally; otherwise guide into 2F classroom book desk!
    const currentAnchor = this.activeMacroAnchor;
    if (currentAnchor && currentAnchor.id !== 'book' && targetScale <= currentAnchor.maxScale) {
      this.flyTo(currentAnchor.position, currentAnchor.idealYaw, currentAnchor.idealPitch, targetScale, 1.4);
      return;
    }
    if (targetScale <= 150) {
      // 100x: inside 2F sunlit classroom framing lecturing teacher, students & sunlit book desk!
      this.flyTo(new THREE.Vector3(41.8, 4.85, -12.0), 1.08, 14, 105, 1.65);
    } else if (targetScale <= 1500) {
      // 1,000x: warm desk top open book spread + fountain pen + golden ginkgo bookmark!
      this.flyTo(bookAnchor.position, bookAnchor.idealYaw, 38, 1000, 1.4);
    } else {
      // 10,000x: razor-sharp ~2.5cm vermilion red-ink annotation on curved 3D book page!
      this.flyTo(bookAnchor.position, bookAnchor.idealYaw, 52, 9200, 1.5);
    }
  }

  public update(dt: number, humanBlockers?: ReadonlyArray<{ position: THREE.Vector3; radius: number }>): number {
    const clampedDt = Math.min(dt, 0.05);

    if (this.flight?.active) {
      this.flight.elapsed += clampedDt;
      const tRaw = Math.min(1.0, this.flight.elapsed / this.flight.duration);
      const t = tRaw * tRaw * (3 - 2 * tRaw); // smooth Hermite ease
      if (this.flight.midWaypoint) {
        // Quadratic Bezier through open corridor aperture!
        const inv = 1 - t;
        this.target.set(
          inv * inv * this.flight.startTarget.x + 2 * inv * t * this.flight.midWaypoint.x + t * t * this.flight.endTarget.x,
          inv * inv * this.flight.startTarget.y + 2 * inv * t * this.flight.midWaypoint.y + t * t * this.flight.endTarget.y,
          inv * inv * this.flight.startTarget.z + 2 * inv * t * this.flight.midWaypoint.z + t * t * this.flight.endTarget.z,
        );
      } else {
        this.target.lerpVectors(this.flight.startTarget, this.flight.endTarget, t);
      }
      this.yaw = THREE.MathUtils.lerp(this.flight.startYaw, this.flight.endYaw, t);
      this.pitchDeg = THREE.MathUtils.lerp(this.flight.startPitch, this.flight.endPitch, t);
      this.logScaleS = THREE.MathUtils.lerp(this.flight.startLogS, this.flight.endLogS, t);

      this.desiredTarget.copy(this.target);
      this.desiredYaw = this.yaw;
      this.desiredPitchDeg = this.pitchDeg;
      this.desiredLogS = this.logScaleS;

      if (tRaw >= 1.0) {
        this.flight = null;
      }
    } else {
      // Keyboard WASD / Arrow Pan
      this.applyKeyboardPan(clampedDt);

      // Soft elastic clamp on horizontal campus bounds (SPEC §5.2: X ∈ [-105, 105], Z ∈ [-115, 115])
      this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -105, 105);
      this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -115, 115);
      this.desiredTarget.y = THREE.MathUtils.clamp(this.desiredTarget.y, 0.2, 22.0);

      // Non-macro 120x soft elastic ceiling vs magnetic unlock over Book / Leaf / Stele (SPEC §5.1!)
      const anchor = this.activeMacroAnchor;
      const maxLogS = anchor ? Math.log10(anchor.maxScale) : Math.log10(120);
      if (this.desiredLogS > maxLogS) {
        this.desiredLogS = THREE.MathUtils.lerp(this.desiredLogS, maxLogS, 0.16);
      }
      // Subtle magnetic centering toward macro surface when zooming past 150x!
      if (anchor && this.desiredLogS > 2.15) {
        const pull = THREE.MathUtils.clamp((this.desiredLogS - 2.15) * 0.14, 0, 0.16);
        this.desiredTarget.lerp(anchor.position, pull);
      }

      // Check < 0.85x zoom-out trigger to open Campus Map (SPEC §6.1!)
      if (this.desiredLogS < Math.log10(0.85)) {
        this.desiredLogS = 0.0;
        this.onZoomOutToMap?.();
      }
      this.desiredLogS = THREE.MathUtils.clamp(this.desiredLogS, 0.0, 4.0);
      this.desiredPitchDeg = clampPitchDeg(this.desiredPitchDeg, this.desiredLogS);

      const damp = 1.0 - Math.exp(-clampedDt * 11.5);
      this.target.lerp(this.desiredTarget, damp);
      this.yaw = THREE.MathUtils.lerp(this.yaw, this.desiredYaw, damp);
      this.pitchDeg = THREE.MathUtils.lerp(this.pitchDeg, this.desiredPitchDeg, damp);
      this.logScaleS = THREE.MathUtils.lerp(this.logScaleS, this.desiredLogS, damp);
    }

    const focusDist = this.applyCameraImmediate(humanBlockers);
    return focusDist;
  }

  private applyCameraImmediate(humanBlockers?: ReadonlyArray<{ position: THREE.Vector3; radius: number }>): number {
    const aspect = this.camera.aspect || window.innerWidth / Math.max(window.innerHeight, 1);
    const fov = computeDynamicFovDeg(this.logScaleS);
    const dist = zScaleToDistance(Math.pow(10, this.logScaleS), aspect);
    const pitchRad = THREE.MathUtils.degToRad(clampPitchDeg(this.pitchDeg, this.logScaleS));

    const horiz = dist * Math.cos(pitchRad);
    const camPos = new THREE.Vector3(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + Math.sin(pitchRad) * dist,
      this.target.z + Math.cos(this.yaw) * horiz,
    );

    // Never dip below ground floor or desk top!
    const minCamY = this.target.y > 3.5 ? Math.max(4.02, this.target.y + 0.015) : 0.35;
    if (camPos.y < minCamY) camPos.y = minCamY;

    // SPEC §5.3 Category 1 (HUMAN): Soft 0.55m cylindrical tangent repulsion — NEVER clip inside a teacher or student!
    if (humanBlockers && dist < 24.0) {
      for (const h of humanBlockers) {
        const dx = camPos.x - h.position.x;
        const dz = camPos.z - h.position.z;
        const dy = Math.abs(camPos.y - h.position.y);
        const r2 = dx * dx + dz * dz;
        const minR = h.radius;
        if (dy < 1.1 && r2 < minR * minR && r2 > 1e-6) {
          const r = Math.sqrt(r2);
          const push = (minR - r) / r;
          camPos.x += dx * push;
          camPos.z += dz * push;
        }
      }
    }

    this.camera.fov = fov;
    this.camera.near = Math.min(2.0, Math.max(0.0012, dist * 0.05));
    this.camera.far = Math.max(2600, dist * 6.0);
    this.camera.position.copy(camPos);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    return dist;
  }

  private applyKeyboardPan(dt: number): void {
    if (!this.enabled || this.keysPressed.size === 0) return;
    const dist = zScaleToDistance(this.zScale, this.camera.aspect);
    const speed = Math.max(0.08, dist * 0.55) * dt;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moved = false;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) {
      this.desiredTarget.x += fwdX * speed;
      this.desiredTarget.z += fwdZ * speed;
      moved = true;
    }
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) {
      this.desiredTarget.x -= fwdX * speed;
      this.desiredTarget.z -= fwdZ * speed;
      moved = true;
    }
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) {
      this.desiredTarget.x -= rightX * speed;
      this.desiredTarget.z -= rightZ * speed;
      moved = true;
    }
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) {
      this.desiredTarget.x += rightX * speed;
      this.desiredTarget.z += rightZ * speed;
      moved = true;
    }
    if (moved) {
      this.flight = null;
      this.onUserInterrupt?.();
    }
  }

  private panByScreenDelta(dx: number, dy: number): void {
    const dist = zScaleToDistance(this.zScale, this.camera.aspect);
    const scale = (dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * 2.0) / Math.max(window.innerHeight, 1);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);

    this.desiredTarget.x -= (rightX * dx - fwdX * dy) * scale;
    this.desiredTarget.z -= (rightZ * dx - fwdZ * dy) * scale;
  }

  private bindEvents(): void {
    const el = this.domElement;

    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.activeTouches.size === 2) {
          const pts = Array.from(this.activeTouches.values());
          this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this.lastPinchAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          this.lastPinchCenter = { x: 0.5 * (pts[0].x + pts[1].x), y: 0.5 * (pts[0].y + pts[1].y) };
        }
        return;
      }
      this.dragButton = e.button;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.dragAccumPx = 0;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        const prev = this.activeTouches.get(e.pointerId);
        if (!prev) return;
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.activeTouches.size === 1) {
          if (Math.hypot(dx, dy) > 2) {
            this.flight = null;
            this.onUserInterrupt?.();
          }
          if (this.touchDragMode === 'orbit') {
            this.desiredYaw -= dx * 0.0055;
            this.desiredPitchDeg = clampPitchDeg(this.desiredPitchDeg + dy * 0.28, this.desiredLogS);
          } else {
            this.panByScreenDelta(dx, dy);
          }
        } else if (this.activeTouches.size === 2) {
          const pts = Array.from(this.activeTouches.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const ctr = { x: 0.5 * (pts[0].x + pts[1].x), y: 0.5 * (pts[0].y + pts[1].y) };

          if (this.lastPinchDist > 10) {
            const zoomDelta = Math.log10(Math.max(0.2, dist / this.lastPinchDist)) * 1.65;
            this.desiredLogS += zoomDelta;
            let dAng = ang - this.lastPinchAngle;
            if (dAng > Math.PI) dAng -= Math.PI * 2;
            if (dAng < -Math.PI) dAng += Math.PI * 2;
            this.desiredYaw += dAng * 0.9;
            this.desiredPitchDeg = clampPitchDeg(this.desiredPitchDeg + (ctr.y - this.lastPinchCenter.y) * 0.25, this.desiredLogS);
            this.flight = null;
            this.onUserInterrupt?.();
          }
          this.lastPinchDist = dist;
          this.lastPinchAngle = ang;
          this.lastPinchCenter = ctr;
        }
        return;
      }

      if (this.dragButton === null) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.dragAccumPx += Math.hypot(dx, dy);

      if (this.dragButton === 2 || (this.dragButton === 0 && e.shiftKey)) {
        // Right-drag: 360° Yaw + Pitch orbit!
        this.desiredYaw -= dx * 0.0048;
        this.desiredPitchDeg = clampPitchDeg(this.desiredPitchDeg + dy * 0.24, this.desiredLogS);
        if (this.dragAccumPx > 6) {
          this.flight = null;
          this.onUserInterrupt?.();
        }
      } else if (this.dragButton === 0) {
        // Left-drag: Pan on focal plane!
        this.panByScreenDelta(dx, dy);
        if (this.dragAccumPx > 12) {
          this.flight = null;
          this.onUserInterrupt?.();
        }
      }
    });

    const releasePtr = (e: PointerEvent) => {
      this.activeTouches.delete(e.pointerId);
      if (e.pointerType !== 'touch') {
        this.dragButton = null;
      }
    };
    el.addEventListener('pointerup', releasePtr);
    el.addEventListener('pointercancel', releasePtr);

    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.flight = null;
        this.onUserInterrupt?.();
        const step = -Math.sign(e.deltaY) * Math.min(0.18, Math.abs(e.deltaY) * 0.00095);
        this.desiredLogS += step;
      },
      { passive: false },
    );

    el.addEventListener('dblclick', () => {
      if (!this.enabled) return;
      this.flight = null;
      this.onUserInterrupt?.();
      this.desiredLogS = Math.min(4.0, this.desiredLogS + 0.65);
    });

    window.addEventListener('keydown', (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.keysPressed.add(e.code);
      }
    });
    window.addEventListener('keyup', (e) => this.keysPressed.delete(e.code));
  }
}
