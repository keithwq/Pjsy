import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GIS_TRUTH } from '@/data/gisTruth';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';
import { BOTANICAL_KIND, createWumenBotanicalMaterial } from '@/rendering/wumenBotanicalMaterial';
import { buildChangyuanXuezaiAndSEContext } from '@/world/changyuanXuezaiComplex';
import {
  appendBranchLockedGinkgoCrown,
  getFineCamphorSprigGeometry,
  getFineGinkgoRosetteSprigGeometry,
  getSculptedGinkgoArchetypes,
  getSingleGinkgoLeafGeometry,
  makeBotanicalRng,
} from '@/world/wumenFoliageSystem';

/**
 * Contemporary Suzhou Pingjiang Experimental School (苏州市平江实验学校 · 干将东路 518 号)
 * Verified 2021–2026 Real-World 3-Gate Layout & 50-Meter "两路夹一河" Ganjiang Boulevard:
 * -----------------------------------------------------------------------------------------------
 * 1. WEST GATE (西侧地下车库出入口, `X ≈ -63.5m` west of L-shaped `长元学斋`):
 *    Flat-topped fair-faced concrete + stacked `青砖薄片叠砌` portal, blue `P 地下车库 / 限高 2.2m` sign,
 *    automatic barrier arm, LPR camera, glass-railed U-channel retaining walls, and unobstructed
 *    `-2.35m` downward-sloping anti-slip concrete ramp descending northward.
 * 2. CENTER MAIN GATE (中间主校门: 1 车行主大门 + 2 人行翼闸门, `X ∈ [-24.7 .. +12.0m]`, 干将东路 518 号):
 *    - West horizontal fair-faced concrete (`清水混凝土`) School Sign Wall (`苏州市平江实验学校` + emblem)
 *      with low boxwood & natural accent-stone planter, backed by twin golden ginkgos & L-shaped `长元学斋`;
 *    - Flat-roofed corner black-mullioned glass-curtain-wall Security Guardhouse on tie-bolt concrete base;
 *    - 1 wide dark-metal retractable main vehicle gate + 2 flat-topped concrete pedestrian portals
 *      housing brushed stainless-steel turnstiles (`人行刷卡/人脸翼闸`);
 *    - `干将东路 518 号` civic plate, sidewalk granite anti-ram sphere bollards (`防冲撞石球`), and
 *      low `2.16m` horizontal fair-faced concrete `長洲縣學` screen wall inside Lingxing Plaza.
 * 3. EAST GATE (东侧次大门 + 斜坡门, `X ≈ +20.8m` near SE corner `V8` & SE Gusu street block):
 *    1 modern dark-metal vertical-bar sliding vehicle gate + 1 adjacent sloped concrete ramp gate (`斜坡门`)
 *    with double stainless-steel handrails & symmetrical inward-open leaves.
 * 4. TRUE 48–50m SUZHOU "两路夹一河 · 双向六车道" GANJIANG EAST ROAD & 12.8m RECESSED GANJIANG RIVER:
 *    North granite sidewalk + bike lane & green camphor median + 10.8m 3-lane westbound carriageway +
 *    3.0m north riverside greenbelt & vertical Jinshan granite embankment + 12.8m wide recessed
 *    Ganjiang River (real bridges at `X = -107.5m` 平江路桥 & `X = +77.5m` 唐家巷桥; ZERO fake bridges
 *    cluttering the school gate!) + 3.0m south embankment & greenbelt + 10.2m 3-lane eastbound carriageway.
 */

interface MatPalette {
  readonly fairConcrete: THREE.ShaderMaterial;
  readonly stackedQingBrick: THREE.ShaderMaterial;
  readonly granitePaving: THREE.ShaderMaterial;
  readonly graniteCurbBlue: THREE.ShaderMaterial;
  readonly darkMetalModern: THREE.ShaderMaterial;
  readonly stainlessSteel: THREE.ShaderMaterial;
  readonly curtainGlass: THREE.ShaderMaterial;
  readonly gusuArterialWash: THREE.ShaderMaterial;
  readonly laneMarkSilk: THREE.ShaderMaterial;
  readonly grassBermTurf: THREE.ShaderMaterial;
  readonly shrubModern: THREE.ShaderMaterial;
  readonly garageVoidDark: THREE.ShaderMaterial;
}

type BucketKey = keyof MatPalette;

class ModernPartBuilder {
  private readonly buckets: Record<BucketKey, THREE.BufferGeometry[]> = {
    fairConcrete: [],
    stackedQingBrick: [],
    granitePaving: [],
    graniteCurbBlue: [],
    darkMetalModern: [],
    stainlessSteel: [],
    curtainGlass: [],
    gusuArterialWash: [],
    laneMarkSilk: [],
    grassBermTurf: [],
    shrubModern: [],
    garageVoidDark: [],
  };

  private seed = 7200;

  public nextPid(): number {
    this.seed += 1;
    return 0.08 + ((this.seed * 0.618033988749895) % 0.86);
  }

  public push(
    bucket: BucketKey,
    geom: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    baseAo = 0.91,
    curv = 0.56,
    pid?: number,
    aoBottomY?: [number, number, number],
  ): void {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.applyMatrix4(matrix);
    g.computeVertexNormals();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');

    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const count = pos.count;
    const col = new Float32Array(count * 3);
    const partId = pid ?? this.nextPid();

    for (let i = 0; i < count; i++) {
      let ao = baseAo;
      const py = pos.getY(i);
      const ny = nrm.getY(i);
      if (ny < -0.35) ao *= 0.76;
      else if (ny > 0.55) ao = Math.min(1.0, ao * 1.04);

      if (aoBottomY) {
        const [yLo, yHi, minFactor] = aoBottomY;
        const t = THREE.MathUtils.clamp((py - yLo) / Math.max(0.01, yHi - yLo), 0, 1);
        ao *= THREE.MathUtils.lerp(minFactor, 1.0, t);
      }

      col[i * 3] = THREE.MathUtils.clamp(ao, 0.24, 1.0);
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = partId;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.buckets[bucket].push(g);
  }

  public addBox(
    bucket: BucketKey,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    yaw = 0,
    ao = 0.91,
    curv = 0.57,
    pid?: number,
    pitchX = 0,
    rollZ = 0,
    aoBottomY?: [number, number, number],
  ): void {
    const geom = new THREE.BoxGeometry(sx, sy, sz);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchX, yaw, rollZ, 'YXZ'));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    this.push(bucket, geom, m, ao, curv, pid, aoBottomY);
    geom.dispose();
  }

  public addSphere(
    bucket: BucketKey,
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    ao = 0.93,
    curv = 0.62,
    pid?: number,
  ): void {
    const geom = new THREE.SphereGeometry(radius, 12, 10);
    const m = new THREE.Matrix4().makeTranslation(cx, cy, cz);
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public addCylinder(
    bucket: BucketKey,
    cx: number,
    y0: number,
    cz: number,
    y1: number,
    rTop: number,
    rBot: number,
    segs = 10,
    ao = 0.89,
    curv = 0.58,
    pid?: number,
  ): void {
    const h = Math.max(0.01, y1 - y0);
    const geom = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    const m = new THREE.Matrix4().makeTranslation(cx, 0.5 * (y0 + y1), cz);
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public addHorizontalQuadSlab(
    bucket: BucketKey,
    ptsXZ: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]],
    yTop: number,
    thickness: number,
    ao = 0.94,
    curv = 0.52,
    pid?: number,
  ): void {
    const [[x0, z0], [x1, z1], [x2, z2]] = ptsXZ;
    const crossY = (x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0);
    const p = crossY < 0 ? ptsXZ : [ptsXZ[0], ptsXZ[3], ptsXZ[2], ptsXZ[1]];
    const yBot = yTop - thickness;

    const verts: number[] = [];
    const quad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
    ) => {
      verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    };

    const t0: [number, number, number] = [p[0][0], yTop, p[0][1]];
    const t1: [number, number, number] = [p[1][0], yTop, p[1][1]];
    const t2: [number, number, number] = [p[2][0], yTop, p[2][1]];
    const t3: [number, number, number] = [p[3][0], yTop, p[3][1]];
    const b0: [number, number, number] = [p[0][0], yBot, p[0][1]];
    const b1: [number, number, number] = [p[1][0], yBot, p[1][1]];
    const b2: [number, number, number] = [p[2][0], yBot, p[2][1]];
    const b3: [number, number, number] = [p[3][0], yBot, p[3][1]];

    quad(t0, t1, t2, t3);
    quad(b0, b1, t1, t0);
    quad(b1, b2, t2, t1);
    quad(b2, b3, t3, t2);
    quad(b3, b0, t0, t3);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.push(bucket, geom, new THREE.Matrix4(), ao, curv, pid);
    geom.dispose();
  }

  public addSlopedRampSlab(
    bucket: BucketKey,
    x0: number,
    z0: number,
    y0: number,
    x1: number,
    z1: number,
    y1: number,
    width: number,
    thickness = 0.16,
    ao = 0.90,
  ): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const horizL = Math.hypot(dx, dz);
    if (horizL < 0.1) return;
    const ux = dx / horizL;
    const uz = dz / horizL;
    const nx = -uz * (width * 0.5);
    const nz = ux * (width * 0.5);

    const t0L: [number, number, number] = [x0 - nx, y0, z0 - nz];
    const t0R: [number, number, number] = [x0 + nx, y0, z0 + nz];
    const t1R: [number, number, number] = [x1 + nx, y1, z1 + nz];
    const t1L: [number, number, number] = [x1 - nx, y1, z1 - nz];

    const b0L: [number, number, number] = [t0L[0], y0 - thickness, t0L[2]];
    const b0R: [number, number, number] = [t0R[0], y0 - thickness, t0R[2]];
    const b1R: [number, number, number] = [t1R[0], y1 - thickness, t1R[2]];
    const b1L: [number, number, number] = [t1L[0], y1 - thickness, t1L[2]];

    const verts: number[] = [];
    const quad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
    ) => {
      verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    };
    const crossY = (t0R[0] - t0L[0]) * (t1R[2] - t0L[2]) - (t0R[2] - t0L[2]) * (t1R[0] - t0L[0]);
    if (crossY < 0) {
      quad(t0L, t0R, t1R, t1L);
    } else {
      quad(t0L, t1L, t1R, t0R);
    }
    quad(b0L, b0R, t0R, t0L);
    quad(b0R, b1R, t1R, t0R);
    quad(b1R, b1L, t1L, t1R);
    quad(b1L, b0L, t0L, t1L);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.push(bucket, geom, new THREE.Matrix4(), ao, 0.55);
    geom.dispose();
  }

  public finalizeGroup(palette: MatPalette): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ModernPingjiangSouthFrontage';
    (Object.keys(this.buckets) as BucketKey[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, palette[key]);
      mesh.name = `ModernSouth_${key}`;
      mesh.castShadow = key !== 'gusuArterialWash' && key !== 'granitePaving' && key !== 'laneMarkSilk' && key !== 'grassBermTurf';
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
}

function addStackedQingBrickScreen(
  pb: ModernPartBuilder,
  cx: number,
  cz: number,
  width: number,
  height: number,
  depth: number,
  yaw: number,
): void {
  const basePid = pb.nextPid();
  pb.addBox('graniteCurbBlue', cx, 0.08, cz, width + 0.06, 0.16, depth + 0.06, yaw, 0.86, 0.60);
  pb.addBox('stackedQingBrick', cx, 0.16 + (height - 0.22) * 0.5, cz, width, height - 0.22, depth, yaw, 0.88, 0.58, basePid, 0, 0, [0.1, 1.0, 0.78]);
  const nCourses = Math.floor((height - 0.30) / 0.19);
  for (let c = 1; c <= nCourses; c++) {
    const yc = 0.18 + c * 0.185;
    pb.addBox('stackedQingBrick', cx, yc, cz, width + 0.025, 0.038, depth + 0.035, yaw, 0.82 + (c % 2) * 0.08, 0.63);
  }
  pb.addBox('darkMetalModern', cx, height - 0.03, cz, width + 0.08, 0.06, depth + 0.08, yaw, 0.94, 0.64);
}

function addModernConcreteAndGrilleWallRun(
  pb: ModernPartBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  options: {
    wallHeight?: number;
    bayPattern?: ReadonlyArray<'concrete_solid' | 'metal_grille' | 'concrete_slits'>;
    includeStartBrickPier?: boolean;
    includeEndBrickPier?: boolean;
  } = {},
): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const totalL = Math.hypot(dx, dz);
  if (totalL < 0.7) return;

  const ux = dx / totalL;
  const uz = dz / totalL;
  const nx = -uz;
  const nz = ux;
  const yaw = Math.atan2(-dz, dx);
  const at = (s: number, offN = 0): [number, number] => [x0 + ux * s + nx * offN, z0 + uz * s + nz * offN];

  const H = options.wallHeight ?? 2.62;
  const pattern = options.bayPattern ?? ['concrete_solid', 'metal_grille', 'concrete_solid', 'concrete_slits'];
  const nBays = Math.max(1, Math.round(totalL / 4.2));
  const bayL = totalL / nBays;

  for (let k = 0; k <= nBays; k++) {
    if (k === 0 && options.includeStartBrickPier === false) continue;
    if (k === nBays && options.includeEndBrickPier === false) continue;
    const [px, pz] = at(k * bayL, 0);
    if (k === 0 || k === nBays || k % 2 === 0) {
      addStackedQingBrickScreen(pb, px, pz, 0.56, H + 0.10, 0.44, yaw);
    } else {
      pb.addBox('fairConcrete', px, H * 0.5, pz, 0.38, H, 0.38, yaw, 0.92, 0.58, undefined, 0, 0, [0, 0.8, 0.80]);
      pb.addBox('darkMetalModern', px, H + 0.025, pz, 0.42, 0.05, 0.42, yaw, 0.94, 0.63);
    }
  }

  for (let b = 0; b < nBays; b++) {
    const sMid = (b + 0.5) * bayL;
    const span = Math.max(0.4, bayL - 0.48);
    const [bx, bz] = at(sMid, 0);
    const mode = pattern[b % pattern.length];

    if (mode === 'metal_grille' && span > 1.4) {
      pb.addBox('graniteCurbBlue', bx, 0.12, bz, span + 0.04, 0.24, 0.34, yaw, 0.88, 0.58);
      pb.addBox('fairConcrete', bx, 0.38, bz, span + 0.02, 0.28, 0.30, yaw, 0.92, 0.58);
      pb.addBox('darkMetalModern', bx, 0.54, bz, span + 0.04, 0.045, 0.34, yaw, 0.92, 0.62);
      const railTopY = H - 0.12;
      pb.addBox('darkMetalModern', bx, 0.68, bz, span, 0.045, 0.055, yaw, 0.90, 0.60);
      pb.addBox('darkMetalModern', bx, railTopY, bz, span, 0.055, 0.065, yaw, 0.92, 0.62);
      pb.addBox('darkMetalModern', bx, railTopY - 0.16, bz, span, 0.035, 0.05, yaw, 0.90, 0.60);
      const nBars = Math.max(6, Math.round(span / 0.16));
      const barH = railTopY - 0.56;
      for (let m = 1; m < nBars; m++) {
        const off = -0.5 * span + (m / nBars) * span;
        const [mx, mz] = at(sMid + off, 0);
        pb.addBox('darkMetalModern', mx, 0.56 + barH * 0.5, mz, 0.026, barH, 0.036, yaw, 0.89, 0.61);
      }
    } else if (mode === 'concrete_slits' && span > 1.8) {
      pb.addBox('graniteCurbBlue', bx, 0.10, bz, span + 0.02, 0.20, 0.36, yaw, 0.88, 0.58);
      pb.addBox('fairConcrete', bx, 0.44, bz, span, 0.48, 0.32, yaw, 0.92, 0.56);
      pb.addBox('fairConcrete', bx, H - 0.24, bz, span, 0.44, 0.32, yaw, 0.93, 0.56);
      pb.addBox('darkMetalModern', bx, H + 0.01, bz, span + 0.04, 0.045, 0.36, yaw, 0.94, 0.63);
      const slitH = H - 1.14;
      const slitYC = 0.68 + slitH * 0.5;
      const nPillars = 4;
      const slitW = 0.16;
      const pilW = (span - 3 * slitW) / nPillars;
      const cPid = pb.nextPid();
      for (let p = 0; p < nPillars; p++) {
        const off = -0.5 * span + pilW * 0.5 + p * (pilW + slitW);
        const [px, pz] = at(sMid + off, 0);
        pb.addBox('fairConcrete', px, slitYC, pz, pilW, slitH, 0.32, yaw, 0.92, 0.57, cPid);
      }
    } else {
      pb.addBox('graniteCurbBlue', bx, 0.10, bz, span + 0.02, 0.20, 0.36, yaw, 0.88, 0.58);
      const subW = span * 0.5;
      for (const half of [-0.5, 0.5]) {
        const [px, pz] = at(sMid + half * subW, 0);
        const panelPid = pb.nextPid();
        pb.addBox('fairConcrete', px, 0.20 + (H - 0.22) * 0.5, pz, subW - 0.008, H - 0.22, 0.32, yaw, 0.93, 0.55, panelPid, 0, 0, [0.15, 1.1, 0.82]);
        for (const hx of [-0.28, 0.28]) {
          for (const hy of [0.95, 1.92]) {
            const [tx, tz] = at(sMid + half * subW + hx * subW, 0.162);
            pb.addBox('stackedQingBrick', tx, hy, tz, 0.042, 0.042, 0.015, yaw, 0.65, 0.45);
          }
        }
      }
      pb.addBox('darkMetalModern', bx, H + 0.01, bz, span + 0.04, 0.045, 0.36, yaw, 0.94, 0.63);
    }
  }
}

/** Builds a Real Grand Suzhou Urban Granite-Balustrade Bridge over the 12.8m-wide Ganjiang River. */
function addModernUrbanCanalBridge(
  pb: ModernPartBuilder,
  cx: number,
  cz: number,
  span: number,
  width: number,
  yawBridge: number,
): void {
  const sinY = Math.sin(yawBridge);
  const cosY = Math.cos(yawBridge);
  const toWorld = (lx: number, lz: number): [number, number] => [
    cx + lx * cosY + lz * sinY,
    cz - lx * sinY + lz * cosY,
  ];

  const hw = width * 0.5;
  const nSegs = 12;
  const dz = span / nSegs;
  for (let i = 0; i < nSegs; i++) {
    const tm = (i + 0.5) / nSegs;
    const lz = (tm - 0.5) * span;
    const um = 2 * tm - 1;
    const yDeck = 0.24 + 0.34 * (1 - um * um);
    const [wx, wz] = toWorld(0, lz);
    pb.addBox('granitePaving', wx, yDeck - 0.16, wz, width, 0.34, dz + 0.05, yawBridge, 0.92, 0.55);
    for (const sideX of [-1, 1]) {
      const [bx, bz] = toWorld(sideX * (hw - 0.16), lz);
      pb.addBox('graniteCurbBlue', bx, yDeck + 0.10, bz, 0.28, 0.18, dz + 0.03, yawBridge, 0.89, 0.58);
      pb.addBox('graniteCurbBlue', bx, yDeck + 0.46, bz, 0.12, 0.48, dz - 0.04, yawBridge, 0.92, 0.56);
      pb.addBox('graniteCurbBlue', bx, yDeck + 0.76, bz, 0.22, 0.10, dz + 0.04, yawBridge, 0.96, 0.63);
    }
    if (i === 0 || i === 4 || i === 7 || i === nSegs - 1) {
      const lzP = i === nSegs - 1 ? 0.5 * span : (i / nSegs - 0.5) * span;
      const uP = (2 * lzP) / span;
      const yP = 0.24 + 0.34 * (1 - uP * uP);
      for (const sideX of [-1, 1]) {
        const [px, pz] = toWorld(sideX * (hw - 0.16), lzP);
        pb.addBox('graniteCurbBlue', px, yP + 0.50, pz, 0.24, 0.92, 0.24, yawBridge, 0.94, 0.62);
      }
    }
  }
}

/**
 * Builds Deep Vertical Jinshan Granite Ashlar Canal Embankment Wall (`石驳岸`, dropping down to `Y = -0.14m`
 * into the `-0.10m` recessed Ganjiang River!) + Carved Granite Promenade Balustrade!
 */
function addDeepCanalEmbankmentAndBalustrade(
  pb: ModernPartBuilder,
  ptsXZ: ReadonlyArray<readonly [number, number]>,
  yCoping = 0.26,
): void {
  for (let i = 0; i < ptsXZ.length - 1; i++) {
    const [x0, z0] = ptsXZ[i];
    const [x1, z1] = ptsXZ[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const L = Math.hypot(dx, dz);
    if (L < 0.4) continue;
    const yaw = Math.atan2(-dz, dx);
    const mx = 0.5 * (x0 + x1);
    const mz = 0.5 * (z0 + z1);

    // Deep vertical Jinshan granite embankment courses from Y = -0.15m up to yCoping!
    const wallH = yCoping + 0.16;
    pb.addBox('graniteCurbBlue', mx, yCoping - wallH * 0.5, mz, L + 0.10, wallH, 0.54, yaw, 0.78, 0.55);
    // Projecting top granite coping stone
    pb.addBox('graniteCurbBlue', mx, yCoping + 0.05, mz, L + 0.12, 0.11, 0.62, yaw, 0.93, 0.62);
    // Carved Suzhou granite balustrade panels & top rail
    pb.addBox('graniteCurbBlue', mx, yCoping + 0.44, mz, L - 0.12, 0.46, 0.11, yaw, 0.91, 0.56);
    pb.addBox('graniteCurbBlue', mx, yCoping + 0.73, mz, L + 0.04, 0.10, 0.20, yaw, 0.95, 0.63);

    const nPosts = Math.max(1, Math.round(L / 3.2));
    for (let k = 0; k <= nPosts; k++) {
      if (i > 0 && k === 0) continue;
      const t = k / nPosts;
      pb.addBox('graniteCurbBlue', x0 + dx * t, yCoping + 0.48, z0 + dz * t, 0.22, 0.88, 0.22, yaw, 0.94, 0.62);
    }
  }
}

function createFairFacedConcreteSignWallTexture(): THREE.CanvasTexture {
  const W = 2048;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#CFC8B7');
  bg.addColorStop(0.18, '#E2DDD0');
  bg.addColorStop(0.85, '#DFD9CA');
  bg.addColorStop(1.0, '#C9C2B2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 420; i++) {
    const sx = (i * 97) % W;
    const len = 35 + ((i * 53) % 115);
    const g = ctx.createLinearGradient(sx, 0, sx, len);
    g.addColorStop(0, 'rgba(84, 80, 72, 0.16)');
    g.addColorStop(1, 'rgba(84, 80, 72, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 3 + (i % 4), len);
  }

  const nPanels = 6;
  const panW = W / nPanels;
  for (let p = 0; p < nPanels; p++) {
    if (p > 0) {
      ctx.strokeStyle = 'rgba(92, 86, 76, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p * panW, 0);
      ctx.lineTo(p * panW, H);
      ctx.stroke();
    }
    for (const fx of [0.22, 0.78]) {
      for (const fy of [0.20, 0.52, 0.84]) {
        const hx = (p + fx) * panW;
        const hy = fy * H;
        ctx.beginPath();
        ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(72, 68, 60, 0.55)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(hx - 1.5, hy - 1.5, 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250, 246, 238, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  const ecx = 295;
  const ecy = 188;
  ctx.save();
  ctx.strokeStyle = '#33383B';
  ctx.fillStyle = '#33383B';
  ctx.shadowColor = 'rgba(28, 26, 22, 0.38)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 5;

  // Authentic Geometric Seal-Script (`篆体几何印章纹“平江”圆校徽`) matching `final_step_507.png` & `final_step_135.png`!
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(ecx, ecy, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Inner geometric seal-script strokes of `平` (top/center symmetrical bars) & `江` (water-wave & `工` base)
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'square';
  // Top horizontal bar of `平`
  ctx.beginPath();
  ctx.moveTo(ecx - 48, ecy - 50);
  ctx.lineTo(ecx + 48, ecy - 50);
  // Central vertical spine
  ctx.moveTo(ecx, ecy - 50);
  ctx.lineTo(ecx, ecy + 62);
  // Symmetrical seal arms of `平`
  ctx.moveTo(ecx - 54, ecy - 24);
  ctx.lineTo(ecx - 18, ecy - 24);
  ctx.lineTo(ecx - 18, ecy - 6);
  ctx.moveTo(ecx + 54, ecy - 24);
  ctx.lineTo(ecx + 18, ecy - 24);
  ctx.lineTo(ecx + 18, ecy - 6);
  // Wide middle cross-beam
  ctx.moveTo(ecx - 64, ecy + 4);
  ctx.lineTo(ecx + 64, ecy + 4);
  // Lower geometric seal bars (`江` / scholarly steps)
  ctx.moveTo(ecx - 52, ecy + 28);
  ctx.lineTo(ecx - 14, ecy + 28);
  ctx.moveTo(ecx + 14, ecy + 28);
  ctx.lineTo(ecx + 52, ecy + 28);
  ctx.moveTo(ecx - 42, ecy + 50);
  ctx.lineTo(ecx + 42, ecy + 50);
  ctx.stroke();

  const titleChars = ['苏', '州', '市', '平', '江', '实', '验', '学', '校'];
  ctx.font = '700 116px "Microsoft YaHei", "PingFang SC", "SimHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startX = 505;
  const endX = 1885;
  const step = (endX - startX) / (titleChars.length - 1);
  titleChars.forEach((ch, idx) => {
    const cx = startX + idx * step;
    ctx.fillStyle = '#30363A';
    ctx.fillText(ch, cx, 162);
  });

  ctx.shadowColor = 'transparent';
  titleChars.forEach((ch, idx) => {
    const cx = startX + idx * step;
    ctx.fillStyle = '#4A5258';
    ctx.fillText(ch, cx - 1.5, 160.5);
  });

  ctx.shadowColor = 'rgba(28, 26, 22, 0.30)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#353C40';
  ctx.font = '700 39px "Segoe UI", "Arial", sans-serif';
  ctx.fillText('SUZHOU  PINGJIANG  EXPERIMENTAL  SCHOOL', 0.5 * (startX + endX), 272);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createModernConcreteChangzhouScreenTexture(): THREE.CanvasTexture {
  const W = 2048;
  const H = 420;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#DDD6C7';
  ctx.fillRect(0, 0, W, H);

  const nPanels = 5;
  const panW = W / nPanels;
  for (let p = 0; p < nPanels; p++) {
    if (p > 0) {
      ctx.strokeStyle = 'rgba(92, 86, 76, 0.36)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p * panW, 0);
      ctx.lineTo(p * panW, H);
      ctx.stroke();
    }
    for (const fx of [0.2, 0.8]) {
      for (const fy of [0.24, 0.76]) {
        ctx.beginPath();
        ctx.arc((p + fx) * panW, fy * H, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(74, 70, 62, 0.48)';
        ctx.fill();
      }
    }
  }

  const chars = ['長', '洲', '縣', '學'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 172px "STKaiti", "KaiTi", "Songti SC", serif';
  chars.forEach((ch, i) => {
    const cx = 410 + i * 365;
    ctx.fillStyle = 'rgba(255, 252, 245, 0.65)';
    ctx.fillText(ch, cx + 2, H * 0.50 + 2);
    ctx.fillStyle = '#253530';
    ctx.fillText(ch, cx, H * 0.50);
  });

  // 3-Column Vertical Historical Colophon Inscription on Right Panel (`step_199_media_0.jpg` & `step_245_media_0.jpg`!)
  const cols = ['始建于南宋咸淳元年', '明嘉靖迁建新学前', '文徵明书集字勒石'];
  ctx.font = '600 22px "STKaiti", "KaiTi", serif';
  ctx.fillStyle = '#31403B';
  cols.forEach((colStr, cIdx) => {
    const colX = 1860 - cIdx * 42;
    for (let k = 0; k < colStr.length; k++) {
      ctx.fillText(colStr[k], colX, 108 + k * 27);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createModernCivicSignTexture(
  bgHex: string,
  borderHex: string,
  line1: string,
  line2: string,
): THREE.CanvasTexture {
  const W = 512;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  ctx.fillStyle = '#F8F5EE';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 54px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(line1, W * 0.5, 108);
  ctx.font = '700 76px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText(line2, W * 0.5, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export async function buildSouthGateAndGanjiangPromenade(scene: THREE.Scene): Promise<THREE.Group> {
  const gltfLoader = new GLTFLoader();
  const ginkgoTrunkGltf = await gltfLoader.loadAsync('./assets/models/ginkgo_trunk.glb');

  const palette: MatPalette = {
    fairConcrete: createWumenArchMaterial({
      color: '#E2DDD0',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.78,
      washScale: 0.11,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.15,
      microNormalStrength: 0.18,
    }),
    stackedQingBrick: createWumenArchMaterial({
      color: '#394349',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.84,
      washScale: 0.16,
      washStrength: 0.18,
      wetEdgeStrength: 0.28,
      paperBleed: 0.08,
      microNormalStrength: 0.26,
    }),
    granitePaving: createWumenArchMaterial({
      color: '#D7D3CB',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.44,
      washScale: 0.085,
      washStrength: 0.16,
      wetEdgeStrength: 0.20,
      paperBleed: 0.22,
      microNormalStrength: 0.20,
    }),
    graniteCurbBlue: createWumenArchMaterial({
      color: '#BBC2BE',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.80,
      washScale: 0.11,
      washStrength: 0.19,
      wetEdgeStrength: 0.28,
      paperBleed: 0.14,
      microNormalStrength: 0.24,
    }),
    darkMetalModern: createWumenArchMaterial({
      color: '#262E33',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.88,
      washScale: 0.22,
      washStrength: 0.10,
      wetEdgeStrength: 0.20,
      paperBleed: 0.05,
      microNormalStrength: 0.08,
    }),
    stainlessSteel: createWumenArchMaterial({
      color: '#CFD7DC',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.72,
      washScale: 0.25,
      washStrength: 0.08,
      wetEdgeStrength: 0.18,
      paperBleed: 0.12,
      microNormalStrength: 0.06,
    }),
    curtainGlass: createWumenArchMaterial({
      color: '#4B6572',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.62,
      washScale: 0.14,
      washStrength: 0.16,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.04,
    }),
    // Authoritative Slate-Ink Arterial Roadway Wash (contrasts cleanly with warm granite sidewalks & greenbelts!)
    gusuArterialWash: createWumenArchMaterial({
      color: '#9B988F',
      surfaceType: ARCH_SURFACE.GUSU_STREET_WASH,
      inkAffinity: 0.0,
      washScale: 0.045,
      washStrength: 0.22,
      wetEdgeStrength: 0.16,
      paperBleed: 0.16,
      microNormalStrength: 0.08,
    }),
    // Subtle Xuan-Silk Road Lane Markings (3-lane dashed dividers)
    laneMarkSilk: createWumenArchMaterial({
      color: '#EAE3D3',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.0,
      washScale: 0.18,
      washStrength: 0.08,
      wetEdgeStrength: 0.06,
      paperBleed: 0.35,
      microNormalStrength: 0.02,
    }),
    // Warm Sunlit Autumn Lawn Turf for the Curved Grassy Berm (`草埔`) around the School Sign Wall!
    grassBermTurf: createWumenArchMaterial({
      color: '#7D9B64',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.18,
      washScale: 0.16,
      washStrength: 0.24,
      wetEdgeStrength: 0.18,
      paperBleed: 0.18,
      microNormalStrength: 0.20,
    }),
    shrubModern: createWumenArchMaterial({
      color: '#466C50',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.36,
      washScale: 0.18,
      washStrength: 0.22,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.18,
    }),
    garageVoidDark: createWumenArchMaterial({
      color: '#192024',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.50,
      washScale: 0.30,
      washStrength: 0.05,
      wetEdgeStrength: 0.10,
      paperBleed: 0.02,
      microNormalStrength: 0.02,
    }),
  };

  const pb = new ModernPartBuilder();

  // =========================================================================
  // 1. GIS SOUTH BOUNDARY & TRUE-SCALE 12.8m GANJIANG RIVER CURVES
  // =========================================================================
  const V7: [number, number] = [27.122, 52.773];
  const V8: [number, number] = [28.040, 71.749];
  const V9: [number, number] = [-54.217, 87.521];
  const V10: [number, number] = [-93.807, 93.744];
  const V11: [number, number] = [-109.175, 97.637];

  const wallChain: Array<[number, number]> = [V11, V10, V9, V8];
  const wallZAtX = (x: number): number => {
    if (x <= wallChain[0][0]) {
      const slope = (wallChain[1][1] - wallChain[0][1]) / (wallChain[1][0] - wallChain[0][0]);
      return wallChain[0][1] + (x - wallChain[0][0]) * slope;
    }
    if (x >= wallChain[wallChain.length - 1][0]) {
      const n = wallChain.length;
      const slope = (wallChain[n - 1][1] - wallChain[n - 2][1]) / (wallChain[n - 1][0] - wallChain[n - 2][0]);
      return wallChain[n - 1][1] + (x - wallChain[n - 1][0]) * slope;
    }
    for (let i = 0; i < wallChain.length - 1; i++) {
      const [xa, za] = wallChain[i];
      const [xb, zb] = wallChain[i + 1];
      if (x >= xa && x <= xb) {
        return za + ((x - xa) / (xb - xa)) * (zb - za);
      }
    }
    return 77.1;
  };

  // Main street unit frame along V9 -> V8 (Center & East Gates)
  const segDx = V8[0] - V9[0];
  const segDz = V8[1] - V9[1];
  const segL = Math.hypot(segDx, segDz);
  const uEx = segDx / segL;
  const uEz = segDz / segL;
  const nSx = -uEz;
  const nSz = uEx;
  const streetYaw = Math.atan2(-uEz, uEx);

  // West street unit frame along V10 -> V9 (West Underground Garage Gate at X = -63.5m!)
  const wSegDx = V9[0] - V10[0];
  const wSegDz = V9[1] - V10[1];
  const wSegL = Math.hypot(wSegDx, wSegDz);
  const wuEx = wSegDx / wSegL;
  const wuEz = wSegDz / wSegL;
  const wnSx = -wuEz;
  const wnSz = wuEx;
  const westStreetYaw = Math.atan2(-wuEz, wuEx);

  const ganjiang = (GIS_TRUTH as unknown as {
    surroundingContext: { waterways: ReadonlyArray<{ name?: string; bankRuns_campus_m: ReadonlyArray<ReadonlyArray<readonly [number, number]>> }> };
  }).surroundingContext.waterways.find((w) => (w.name ?? '').includes('干将河'))!;

  const northBankPts = [...ganjiang.bankRuns_campus_m[1]]
    .filter((p) => !(p[0] > 180 && p[0] < 215 && p[1] < 86))
    .sort((a, b) => a[0] - b[0]);

  const interpLine = (pts: ReadonlyArray<readonly [number, number]>, x: number): number => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    for (let i = 0; i < pts.length - 1; i++) {
      if (x >= pts[i][0] && x <= pts[i + 1][0]) {
        const t = (x - pts[i][0]) / Math.max(1e-5, pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return pts[0][1];
  };

  // Exact Esri-orthophoto-calibrated `8.30m` perpendicular (`ΔZ = 8.45m`) recessed Ganjiang River
  // & invariant `50.6m` `"路宽河窄 · 两路夹一河"` boulevard curves (synced 1:1 with `patch_south_gate_and_ganjiang_glb.py`!)
  const wallChainMetricZ = (xv: number): number => {
    if (xv <= V11[0]) return V11[1] + (xv - V11[0]) * -0.180513;
    if (xv >= V8[0]) return V8[1] + (xv - V8[0]) * -0.155;
    return wallZAtX(xv);
  };
  const sstep = (a: number, b: number, xv: number): number => {
    const t = Math.max(0, Math.min(1, (xv - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const canalNorthZ = (x: number): number => {
    const zOsm = interpLine(northBankPts, x);
    const zMetric = wallChainMetricZ(x) + 20.35;
    const wIn = sstep(-158.0, -112.0, x) * (1.0 - sstep(28.04, 76.0, x));
    return zOsm * (1.0 - wIn) + zMetric * wIn;
  };
  const canalSouthZ = (x: number): number => canalNorthZ(x) + 8.45;
  // Smooth North Street Edge: follows exact campus perimeter wall across [-109.2..+28.0] and stays 20.35m north of river outside!
  const northStreetZ = (x: number): number =>
    x >= V11[0] && x <= V8[0] ? wallZAtX(x) : canalNorthZ(x) - 20.35;

  // =========================================================================
  // 2. EXACT 50.6m SUZHOU "路宽河窄 · 两路夹一河 · 双向六车道+双侧非机动车道" GANJIANG EAST ROAD & 8.30m GANJIANG RIVER
  //    Verified meter-by-meter from Esri Zoom-19 georeferenced ruler (`ganjiang_metric_ruler.png`):
  //    - North Half (`ΔZ = 20.35m` / `20.0m` perp): 3.45m sidewalk + 3.70m bike lane + 1.50m green median +
  //      9.90m (3 × 3.24m) westbound arterial carriageway + 1.80m riverside promenade & stone balustrade
  //    - Ganjiang River (`ΔZ = 8.45m` / `8.30m` perp): slender historic Song canal (< half of either roadway!)
  //    - South Half (`ΔZ = 22.65m` / `22.3m` perp): 1.85m riverside balustrade & promenade +
  //      10.00m (3 × 3.27m) eastbound arterial carriageway + 2.50m lush camphor median +
  //      4.70m south bike/auxiliary lane + 3.60m south granite sidewalk + Suzhou `粉墙黛瓦` streetfront!
  // =========================================================================
  const roadXs: number[] = [];
  for (let x = -168; x <= 144; x += 6.0) roadXs.push(x);

  const sideWalkDepth = 3.45;
  const northBikeDepth = 3.70;
  const northMedianDepth = 1.50;
  const northRiverPromDepth = 1.80;

  const southRiverPromDepth = 1.85;
  const southMainRoadDepth = 10.00;
  const southMedianDepth = 2.50;
  const southBikeAuxDepth = 4.70;
  const southWalkWidth = 3.60;

  const isNorthMedianGap = (xm: number) =>
    (xm > -70.5 && xm < -56.0) ||
    (xm > -8.5 && xm < 12.5) ||
    (xm > 15.0 && xm < 34.0) ||
    (xm > -115.5 && xm < -99.5) ||
    (xm > 72.0 && xm < 83.0);

  const isSouthMedianGap = (xm: number) =>
    (xm > -29.5 && xm < -20.5) || (xm > -115.5 && xm < -99.5) || (xm > 72.0 && xm < 83.0);

  const boulevardTrees: Array<[number, number, number]> = [];
  const shrubClusterNodes: Array<[number, number, number, number, number]> = []; // [x, y, z, radiusXZ, heightY]

  const addDirectionalRoadArrow = (ax: number, az: number, yaw: number, dirSign: 1 | -1) => {
    const cY = Math.cos(yaw);
    const sY = Math.sin(yaw);
    const shaftLen = 2.35;
    pb.addBox('laneMarkSilk', ax, 0.019, az, shaftLen, 0.010, 0.16, yaw, 0.96, 0.50);
    const tipX = ax + dirSign * cY * (shaftLen * 0.5 + 0.25);
    const tipZ = az - dirSign * sY * (shaftLen * 0.5 + 0.25);
    for (const wing of [-1, 1]) {
      const wAng = yaw + (dirSign > 0 ? wing * 2.55 : Math.PI + wing * 2.55);
      const wx = tipX + Math.cos(wAng) * 0.42;
      const wz = tipZ - Math.sin(wAng) * 0.42;
      pb.addBox('laneMarkSilk', wx, 0.019, wz, 0.92, 0.010, 0.14, wAng, 0.96, 0.50);
    }
  };

  for (let i = 0; i < roadXs.length - 1; i++) {
    const xa = roadXs[i];
    const xb = roadXs[i + 1];
    const xm = 0.5 * (xa + xb);
    const wzA = northStreetZ(xa);
    const wzB = northStreetZ(xb);
    const cnA = canalNorthZ(xa);
    const cnB = canalNorthZ(xb);
    const csA = canalSouthZ(xa);
    const csB = canalSouthZ(xb);
    const segYaw = Math.atan2(-(cnB - cnA), xb - xa);
    const segSpan = Math.hypot(xb - xa, cnB - cnA);

    // 2A. North Pedestrian Sidewalk (`3.45m` granite + tactile blind strip + outer granite curb)
    const swS_A = wzA + sideWalkDepth;
    const swS_B = wzB + sideWalkDepth;
    pb.addHorizontalQuadSlab('granitePaving', [[xa, wzA - 0.18], [xb, wzB - 0.18], [xb, swS_B], [xa, swS_A]], 0.055, 0.09, 0.94, 0.54);
    pb.addHorizontalQuadSlab(
      'graniteCurbBlue',
      [[xa, wzA + 1.95], [xb, wzB + 1.95], [xb, wzB + 2.28], [xa, wzA + 2.28]],
      0.060,
      0.02,
      0.92,
      0.56,
    );
    pb.addBox('graniteCurbBlue', xm, 0.042, 0.5 * (swS_A + swS_B), segSpan + 0.05, 0.085, 0.18, segYaw, 0.90, 0.60);

    // 2B. North Roadway Corridor (`swS` -> `cn - 1.80m` = `15.10m` ΔZ / `14.8m` perp!)
    const nrS_A = cnA - northRiverPromDepth;
    const nrS_B = cnB - northRiverPromDepth;
    pb.addHorizontalQuadSlab('gusuArterialWash', [[xa, swS_A], [xb, swS_B], [xb, nrS_B], [xa, nrS_A]], 0.012, 0.08, 0.93, 0.50);

    const bikeEndA = swS_A + northBikeDepth;
    const bikeEndB = swS_B + northBikeDepth;
    const mainStartA = bikeEndA + northMedianDepth;
    const mainStartB = bikeEndB + northMedianDepth;
    const medZ_M = 0.5 * (bikeEndA + bikeEndB + mainStartA + mainStartB) * 0.5;

    if (!isNorthMedianGap(xm)) {
      pb.addBox('graniteCurbBlue', xm, 0.09, medZ_M, segSpan - 0.25, 0.16, 1.32, segYaw, 0.91, 0.60);
      pb.addBox('shrubModern', xm, 0.24, medZ_M, segSpan - 0.50, 0.24, 1.02, segYaw, 0.89, 0.54);
      if (i % 2 === 0 && (xm < -27.5 || xm > 28.5)) {
        boulevardTrees.push([xm, medZ_M, 5.0 + (i % 3) * 0.36]);
      }
    } else if (i % 2 === 0) {
      // Dashed guidance line across median break at gate driveways
      pb.addBox('laneMarkSilk', xm, 0.018, medZ_M, 1.85, 0.010, 0.12, segYaw, 0.95, 0.50);
    }

    // Continuous outer edge silk stripes + 3-Lane Westbound Dashed Dividers (`3 × 3.24m` full lanes!)
    pb.addBox('laneMarkSilk', xm, 0.017, 0.5 * (nrS_A + nrS_B) - 0.22, segSpan + 0.04, 0.009, 0.11, segYaw, 0.94, 0.50);
    for (const frac of [0.333, 0.667]) {
      const lzA = THREE.MathUtils.lerp(mainStartA, nrS_A, frac);
      const lzB = THREE.MathUtils.lerp(mainStartB, nrS_B, frac);
      pb.addBox('laneMarkSilk', xm, 0.018, 0.5 * (lzA + lzB), 2.75, 0.010, 0.13, segYaw, 0.96, 0.50);
    }
    if (i % 5 === 2 && xm > -135 && xm < 115) {
      const midLaneZ = 0.5 * (THREE.MathUtils.lerp(mainStartA, nrS_A, 0.5) + THREE.MathUtils.lerp(mainStartB, nrS_B, 0.5));
      addDirectionalRoadArrow(xm, midLaneZ, segYaw, -1); // Westbound traffic arrow!
    }

    // 2C. North Riverside Promenade & Hedge (`1.80m` wide, crowning the slender `8.30m` Ganjiang River!)
    pb.addHorizontalQuadSlab('granitePaving', [[xa, nrS_A], [xb, nrS_B], [xb, cnB], [xa, cnA]], 0.24, 0.26, 0.93, 0.56);
    if (xm < -114.5 || (xm > -100.5 && xm < 73.0) || xm > 82.0) {
      const ngZ = 0.5 * (nrS_A + nrS_B) + 0.68;
      pb.addBox('shrubModern', xm, 0.34, ngZ, segSpan - 0.36, 0.22, 0.88, segYaw, 0.89, 0.54);
      if (i % 3 === 1 && (xm < -26.0 || xm > 16.0)) {
        boulevardTrees.push([xm, ngZ, 4.9 + (i % 3) * 0.35]);
      }
    }

    // 2D. South Riverside Promenade & Hedge (`1.85m` wide)
    const srS_A = csA + southRiverPromDepth;
    const srS_B = csB + southRiverPromDepth;
    pb.addHorizontalQuadSlab('granitePaving', [[xa, csA], [xb, csB], [xb, srS_B], [xa, srS_A]], 0.24, 0.26, 0.93, 0.56);
    if (xm < -114.5 || (xm > -100.5 && xm < 73.0) || xm > 82.0) {
      const sgZ = 0.5 * (csA + csB) + southRiverPromDepth - 0.68;
      pb.addBox('shrubModern', xm, 0.34, sgZ, segSpan - 0.36, 0.22, 0.88, segYaw, 0.89, 0.54);
      if (i % 3 === 2) {
        boulevardTrees.push([xm, sgZ, 4.9 + (i % 3) * 0.35]);
      }
    }

    // 2E. South Roadway Corridor (`srS` -> `srS + 17.20m`: 3-Lane Eastbound Main Road + 2.50m Wide Camphor Median + 4.70m Bike/Aux Lane!)
    const sMainEndA = srS_A + southMainRoadDepth;
    const sMainEndB = srS_B + southMainRoadDepth;
    const sMedEndA = sMainEndA + southMedianDepth;
    const sMedEndB = sMainEndB + southMedianDepth;
    const sBikeEndA = sMedEndA + southBikeAuxDepth;
    const sBikeEndB = sMedEndB + southBikeAuxDepth;

    pb.addHorizontalQuadSlab('gusuArterialWash', [[xa, srS_A], [xb, srS_B], [xb, sBikeEndB], [xa, sBikeEndA]], 0.012, 0.08, 0.93, 0.50);
    pb.addBox('laneMarkSilk', xm, 0.017, 0.5 * (srS_A + srS_B) + 0.22, segSpan + 0.04, 0.009, 0.11, segYaw, 0.94, 0.50);
    for (const frac of [0.333, 0.667]) {
      const lzA = THREE.MathUtils.lerp(srS_A, sMainEndA, frac);
      const lzB = THREE.MathUtils.lerp(srS_B, sMainEndB, frac);
      pb.addBox('laneMarkSilk', xm, 0.018, 0.5 * (lzA + lzB), 2.75, 0.010, 0.13, segYaw, 0.96, 0.50);
    }
    if (i % 5 === 0 && xm > -135 && xm < 115) {
      const sMidLaneZ = 0.5 * (THREE.MathUtils.lerp(srS_A, sMainEndA, 0.5) + THREE.MathUtils.lerp(srS_B, sMainEndB, 0.5));
      addDirectionalRoadArrow(xm, sMidLaneZ, segYaw, 1); // Eastbound traffic arrow!
    }

    // Wide Lush South Camphor & Shrub Green Median (`2.50m` wide, `ganjiang_metric_ruler.png` 40.5m..43.0m!)
    const sMedMidZ = 0.25 * (sMainEndA + sMainEndB + sMedEndA + sMedEndB);
    if (!isSouthMedianGap(xm)) {
      pb.addBox('graniteCurbBlue', xm, 0.09, sMedMidZ, segSpan - 0.22, 0.16, 2.24, segYaw, 0.91, 0.60);
      pb.addBox('shrubModern', xm, 0.26, sMedMidZ, segSpan - 0.45, 0.28, 1.88, segYaw, 0.89, 0.54);
      if (i % 2 === 1) {
        boulevardTrees.push([xm, sMedMidZ, 5.3 + (i % 3) * 0.38]);
      }
    } else {
      // Pedestrian crosswalk zebra across South Bike/Aux lane at the South-Bank Suzhou Alley (`X ≈ -25.0m`)!
      for (let zOff = 0.8; zOff <= 4.1; zOff += 0.82) {
        pb.addBox('laneMarkSilk', xm, 0.019, 0.5 * (sMedEndA + sMedEndB) + zOff, 2.65, 0.010, 0.38, segYaw, 0.96, 0.50);
      }
    }

    // South Granite Pedestrian Sidewalk (`3.60m` wide, meeting South-Bank Suzhou buildings cleanly at `51.45m`!)
    const sWalkEndA = sBikeEndA + southWalkWidth;
    const sWalkEndB = sBikeEndB + southWalkWidth;
    pb.addBox('graniteCurbBlue', xm, 0.042, 0.5 * (sBikeEndA + sBikeEndB), segSpan + 0.05, 0.085, 0.18, segYaw, 0.90, 0.60);
    pb.addHorizontalQuadSlab('granitePaving', [[xa, sBikeEndA], [xb, sBikeEndB], [xb, sWalkEndB], [xa, sWalkEndA]], 0.055, 0.09, 0.93, 0.54);
  }

  // 2F. CONTINUOUS SOUTH-BANK SUZHOU STREETFRONT BUILDINGS (`干将东路南岸苏式粉墙黛瓦沿街街坊`, `X ∈ [-142 .. +120m]`)
  // Frames the entire 50.6m boulevard with street-parallel 2-story Suzhou pitched-roof shopfronts & courtyards,
  // punctuated by real north-south Suzhou alleys at `X = -26.8m` (`定慧寺巷北口`) and `X = +77.5m` (`唐家巷南口`)!
  {
    const southFrontSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
      [-132.0, 22.0, 11.4, 6.2],
      [-108.5, 21.5, 11.8, 6.5],
      [-85.5, 21.0, 11.2, 6.1],
      [-63.0, 20.5, 11.6, 6.4],
      [-41.5, 19.5, 11.2, 6.2],
      // Authentic 8.6m Suzhou North-South Alley break at `X ∈ [-31.7 .. -22.5]` (`定慧寺巷北口`)!
      [-10.2, 23.0, 11.4, 6.3],
      [13.8, 21.5, 11.8, 6.5],
      [36.8, 21.0, 11.4, 6.2],
      [59.8, 21.5, 11.6, 6.4],
      // Tangjiaxiang South Alley break opposite `唐家巷桥 @ X = +77.5m`!
      [94.2, 22.5, 11.5, 6.3],
      [117.8, 21.0, 11.2, 6.1],
      // Second-row Suzhou courtyard halls (`进深第二进院落`) for authentic urban depth!
      [-74.0, 24.0, 11.0, 6.6],
      [-51.0, 22.0, 10.8, 6.3],
      [2.0, 24.0, 11.2, 6.6],
      [26.5, 23.0, 11.0, 6.4],
      [50.5, 22.5, 11.0, 6.5],
      [105.0, 24.0, 11.2, 6.4],
    ];
    for (const alleyX of [-26.8, 77.5]) {
      const alleyZ0 =
        canalSouthZ(alleyX) + southRiverPromDepth + southMainRoadDepth + southMedianDepth + southBikeAuxDepth + southWalkWidth;
      pb.addBox('granitePaving', alleyX, 0.035, alleyZ0 + 12.5, 7.8, 0.07, 26.0, streetYaw, 0.90, 0.54);
    }

    southFrontSpecs.forEach(([bx, bw, bd, bh], sIdx) => {
      const isSecondRow = sIdx >= 11;
      const northFaceZ =
        canalSouthZ(bx) +
        southRiverPromDepth +
        southMainRoadDepth +
        southMedianDepth +
        southBikeAuxDepth +
        southWalkWidth +
        (isSecondRow ? 15.2 : 0.25);
      const bYaw = Math.atan2(-(canalSouthZ(bx + 6) - canalSouthZ(bx - 6)), 12.0);
      const sinB = Math.sin(bYaw);
      const cosB = Math.cos(bYaw);
      const bz = northFaceZ + (bd * 0.5) * cosB;
      const bxCenter = bx + (bd * 0.5) * sinB;
      const bPid = pb.nextPid();

      pb.addBox('graniteCurbBlue', bxCenter, 0.22, bz, bw + 0.24, 0.44, bd + 0.24, bYaw, 0.86, 0.58);
      pb.addBox('fairConcrete', bxCenter, 0.44 + (bh - 0.44) * 0.5, bz, bw, bh - 0.44, bd, bYaw, 0.92, 0.54, bPid);

      // Street-facing dark Suzhou timber/metal lattice windows & 1F shopfront eaves
      const wfX = bxCenter - (bd * 0.5 + 0.05) * sinB;
      const wfZ = bz - (bd * 0.5 + 0.05) * cosB;
      pb.addBox('stackedQingBrick', wfX, 3.18, wfZ, bw + 0.35, 0.14, 0.55, bYaw, 0.88, 0.60);
      const nWin = Math.max(3, Math.round(bw / 3.6));
      for (let wIdx = 0; wIdx < nWin; wIdx++) {
        const sOff = ((wIdx + 0.5) / nWin - 0.5) * (bw - 2.2);
        const wx = wfX + sOff * cosB;
        const wz = wfZ - sOff * sinB;
        pb.addBox('curtainGlass', wx, 4.55, wz, 1.48, 1.32, 0.08, bYaw, 0.88, 0.56);
        pb.addBox('darkMetalModern', wx, 4.55, wz, 1.58, 1.42, 0.06, bYaw, 0.90, 0.62);
        pb.addBox('curtainGlass', wx, 1.65, wz, 1.85, 2.05, 0.08, bYaw, 0.86, 0.56);
      }

      // Pitched Suzhou dark-slate clay tile roof (`小青瓦坡顶` + `素白人字封山墙`)
      const halfD = bd * 0.5 + 0.38;
      const rise = 1.42;
      const sLen = Math.hypot(halfD, rise);
      const sAng = Math.atan2(rise, halfD);
      for (const sgn of [-1, 1]) {
        const offZ = sgn * halfD * 0.5;
        const rx = bxCenter + offZ * sinB;
        const rz = bz + offZ * cosB;
        pb.addBox('stackedQingBrick', rx, bh + rise * 0.48, rz, bw + 0.55, 0.16, sLen, bYaw, 0.90, 0.58, undefined, sgn * sAng, 0);
      }
      pb.addBox('darkMetalModern', bxCenter, bh + rise + 0.08, bz, bw + 0.60, 0.18, 0.28, bYaw, 0.93, 0.63);
    });
  }

  // 2G. THE 2 REAL URBAN BRIDGES OVER THE 8.30m GANJIANG RIVER (平江路桥 @ X=-107.5m & 唐家巷桥 @ X=+77.5m)
  // `span = 10.2m` lands cleanly on the North & South riverside promenades without jutting into the 3-lane roadways!
  const brWestX = -107.5;
  const brWestZ = 0.5 * (canalNorthZ(brWestX) + canalSouthZ(brWestX));
  const brEastX = 77.5;
  const brEastZ = 0.5 * (canalNorthZ(brEastX) + canalSouthZ(brEastX));
  const bankSlopeYaw = Math.atan2(-(canalNorthZ(30) - canalNorthZ(-30)), 60.0);

  addModernUrbanCanalBridge(pb, brWestX, brWestZ, 10.2, 13.2, bankSlopeYaw);
  addModernUrbanCanalBridge(pb, brEastX, brEastZ, 10.2, 6.8, bankSlopeYaw);

  // Deep Vertical Granite Embankments & Balustrades flanking the entire 8.30m-wide Ganjiang River!
  const bankSpans: Array<[number, number]> = [
    [-165.0, brWestX - 6.8],
    [brWestX + 6.8, brEastX - 3.6],
    [brEastX + 3.6, 140.0],
  ];
  for (const [xStart, xEnd] of bankSpans) {
    const nPts = Math.max(3, Math.round((xEnd - xStart) / 6.0));
    const northRun: Array<[number, number]> = [];
    const southRun: Array<[number, number]> = [];
    for (let k = 0; k <= nPts; k++) {
      const x = xStart + ((xEnd - xStart) * k) / nPts;
      northRun.push([x, canalNorthZ(x)]);
      southRun.push([x, canalSouthZ(x)]);
    }
    addDeepCanalEmbankmentAndBalustrade(pb, northRun, 0.24);
    addDeepCanalEmbankmentAndBalustrade(pb, southRun, 0.24);
  }

  // =========================================================================
  // 3. GATE #1 (WEST SIDE): TWO-WAY `P` GARAGE DRIVEWAY COURTYARD & EAST-TO-WEST SUNKEN RAMP
  //    Verified 1:1 from Nov 2022 Baidu Street View (`step_587_shot_2`, `step_600_shot_3`),
  //    Baidu 2026 max-zoom footprint (`step_540_shot_1`), and Esri Zoom-19 orthophoto (`sw_xuezai_3x_grid.png`):
  //    - Sky-open break (`s ∈ [26.8 .. 34.4m]` from `V10`, `X ≈ -63.5m`) in the continuous fair-faced concrete street wall;
  //    - Bronze-brown `P` parking totem + silver/glass attendant booth at west curb, white directional lane arrows;
  //    - Sealed off from inner campus by a `2.35m` fair-faced concrete screen wall on North (`Z = 77.8m`) and a
  //      dark charcoal diamond-lattice metal gate on East (`X = -57.6m`);
  //    - Turns 90° West down the East-to-West sunken ramp (`s = 21.50m -> 3.20m` at `dNorth = 5.40m`, `Y = +0.035m -> -2.45m`)!
  // =========================================================================
  const westV10At = (sFromV10: number, dNorth = 0): [number, number] => [
    V10[0] + wuEx * sFromV10 - wnSx * dNorth,
    V10[1] + wuEz * sFromV10 - wnSz * dNorth,
  ];
  const ugPortalS = 30.60; // `s ∈ [26.80 .. 34.40]` (`7.60m` two-way sky-open driveway!)

  // 3A. Two-Way Dark-Grey Vehicle Driveway Apron & Turning Courtyard (`s ∈ [21.48 .. 34.60], dNorth ∈ [0.00 .. 11.20]`)
  pb.addHorizontalQuadSlab(
    'gusuArterialWash',
    [
      westV10At(ugPortalS - 3.80, -sideWalkDepth),
      westV10At(ugPortalS + 3.80, -sideWalkDepth),
      westV10At(ugPortalS + 3.80, 0.35),
      westV10At(ugPortalS - 3.80, 0.35),
    ],
    0.048,
    0.09,
    0.91,
    0.52,
  );
  // Subtle white zebra pedestrian stripes across the driveway sidewalk threshold (`step_587_shot_2`!)
  for (let zs = -3.1; zs <= 3.1; zs += 1.05) {
    const [zx, zz] = westV10At(ugPortalS + zs, -1.85);
    pb.addBox('laneMarkSilk', zx, 0.054, zz, 0.44, 0.008, 2.85, westStreetYaw, 0.96, 0.50);
  }
  // Turning courtyard asphalt pad (terminates cleanly at `s = 21.50` ramp mouth — ZERO overlap with sunken ramp!)
  pb.addHorizontalQuadSlab(
    'gusuArterialWash',
    [westV10At(21.50, 0.0), westV10At(34.65, 0.0), [-57.6, 77.75], [-73.3, 77.75]],
    0.035,
    0.20,
    0.90,
    0.52,
  );
  // Entry/Exit lane directional arrows painted on turning courtyard (`step_600_shot_3`!)
  for (const [aS, aYaw] of [[28.8, westStreetYaw + Math.PI * 0.5], [32.4, westStreetYaw - Math.PI * 0.45]] as const) {
    const [ax, az] = westV10At(aS, 3.2);
    pb.addBox('laneMarkSilk', ax, 0.042, az, 1.65, 0.008, 0.22, aYaw, 0.95, 0.50);
  }

  // 3B. 4-Sided Water-Tight Collar Slabs around `[3.20 .. 21.50] × [2.75 .. 8.05]` Cutout (ZERO sub-surface holes!)
  // South strip (`dNorth ∈ [0.00 .. 2.76]`, planted with low green hedge behind fair-faced concrete street wall)
  pb.addHorizontalQuadSlab(
    'grassBermTurf',
    [westV10At(0.0, 0.0), westV10At(21.52, 0.0), westV10At(21.52, 2.76), westV10At(0.0, 2.76)],
    0.032,
    0.20,
    0.94,
    0.51,
  );
  // North strip (`dNorth ∈ [8.04 .. 17.50]`, sealing cleanly between North ramp retaining wall and SW Flat Hall `Z = 77.4m`!)
  pb.addHorizontalQuadSlab(
    'granitePaving',
    [westV10At(0.0, 8.04), westV10At(21.55, 8.04), [-73.2, 76.5], [-95.5, 76.5]],
    0.025,
    0.19,
    0.92,
    0.53,
  );
  // West SW corner collar slab (`s ∈ [-15.6 .. 3.22]`, sealing cleanly up to `V11` and SW Gabled Corner Wing!)
  pb.addHorizontalQuadSlab(
    'grassBermTurf',
    [V11, V10, westV10At(3.22, 0.0), westV10At(3.22, 13.5)],
    0.028,
    0.20,
    0.94,
    0.51,
  );
  pb.addHorizontalQuadSlab(
    'grassBermTurf',
    [V11, westV10At(3.22, 13.5), [-95.2, 77.0], [-104.5, 81.2]],
    0.028,
    0.20,
    0.94,
    0.51,
  );

  // Inner South Garden Court Lawn (`X ∈ [-73.2 .. -56.8], Z ∈ [57.8 .. 77.8]`, north of concrete screen wall!)
  pb.addHorizontalQuadSlab(
    'grassBermTurf',
    [[-73.2, 57.8], [-56.8, 57.8], [-56.8, 77.8], [-73.2, 77.8]],
    0.026,
    0.19,
    0.95,
    0.51,
  );
  // South Lawn Belt in front of South-East Wing (`X ∈ [-57.6 .. -22.8], Z ∈ [70.2 .. wallZ]`)
  pb.addHorizontalQuadSlab(
    'grassBermTurf',
    [[-57.6, 70.2], [-22.8, 66.8], [-22.8, wallZAtX(-22.8)], westV10At(34.65, 0.0)],
    0.028,
    0.19,
    0.95,
    0.51,
  );
  for (const [sxL, szL, srL] of [
    [-51.5, 76.8, 1.15],
    [-44.2, 76.2, 1.25],
    [-36.8, 75.4, 1.15],
    [-68.0, 68.5, 1.10],
  ] as const) {
    shrubClusterNodes.push([sxL, 0.05, szL, srL, srL * 0.62]);
  }

  // 3C. East-to-West Sunken Underground Garage Ramp (`s = 21.50m -> 3.20m` at `dNorth = 5.40m`, `Y = +0.035m -> -2.45m`!)
  {
    const [rStartX, rStartZ] = westV10At(21.50, 5.40);
    const [rEndX, rEndZ] = westV10At(3.20, 5.40);
    pb.addSlopedRampSlab('graniteCurbBlue', rStartX, rStartZ, 0.035, rEndX, rEndZ, -2.45, 5.34, 0.22, 0.78);
    const rampRollZ = Math.atan2(2.485, 18.30);
    for (let rs = 1; rs <= 12; rs++) {
      const f = rs / 13;
      const [rx, rz] = westV10At(THREE.MathUtils.lerp(21.25, 4.00, f), 5.40);
      const ry = THREE.MathUtils.lerp(0.035, -2.35, f);
      pb.addBox('granitePaving', rx, ry + 0.018, rz, 0.16, 0.026, 5.02, westStreetYaw, 0.85 - f * 0.32, 0.58, undefined, 0, rampRollZ);
    }

    // Fair-Faced Concrete North & South U-Channel Retaining Walls + Safety Railings
    for (const wallD of [2.56, 8.24]) {
      const [wx, wz] = westV10At(12.35, wallD);
      pb.addBox('fairConcrete', wx, -0.82, wz, 18.85, 3.66, 0.42, westStreetYaw, 0.88, 0.56);
      pb.addBox('darkMetalModern', wx, 1.03, wz, 18.92, 0.05, 0.46, westStreetYaw, 0.92, 0.62);
      const [gxR, gzR] = westV10At(13.45, wallD);
      pb.addBox('curtainGlass', gxR, 1.38, gzR, 16.0, 0.66, 0.04, westStreetYaw, 0.91, 0.56);
      pb.addBox('stainlessSteel', gxR, 1.73, gzR, 16.1, 0.05, 0.07, westStreetYaw, 0.95, 0.64);
    }
    // West Subterranean Basement Portal Hood & Dark Void Mouth (`s = 3.20m`)
    const [tunX, tunZ] = westV10At(3.25, 5.40);
    pb.addBox('fairConcrete', tunX, 0.84, tunZ, 4.20, 0.40, 6.12, westStreetYaw, 0.92, 0.56);
    pb.addBox('darkMetalModern', tunX, 1.06, tunZ, 4.28, 0.05, 6.20, westStreetYaw, 0.94, 0.62);
    const [wBackX, wBackZ] = westV10At(1.35, 5.40);
    pb.addBox('fairConcrete', wBackX, -0.82, wBackZ, 0.48, 3.70, 6.10, westStreetYaw, 0.86, 0.56);
    const [voidX, voidZ] = westV10At(3.22, 5.40);
    pb.addBox('garageVoidDark', voidX, -1.38, voidZ, 0.45, 2.45, 5.34, westStreetYaw, 0.26, 0.50);
  }

  // 3D. SKY-OPEN DRIVEWAY ISOLATION SCREENS, BRONZE `P` TOTEM & ATTENDANT BOOTH (`step_587_shot_2` & `step_600_shot_3`!)
  // North Fair-Faced Concrete Isolation Screen Wall (`Z = 77.8m`, `X ∈ [-73.25 .. -57.60]`, `step_600_shot_3`!)
  pb.addBox('fairConcrete', -65.42, 1.18, 77.80, 15.65, 2.36, 0.34, 0, 0.93, 0.55);
  pb.addBox('darkMetalModern', -65.42, 2.38, 77.80, 15.72, 0.045, 0.38, 0, 0.94, 0.62);

  // East Dark-Charcoal Diamond-Lattice Metal Screen/Gate sealing off the South-East Lawn (`step_587_shot_2`!)
  {
    const [eGateS_X, eGateS_Z] = westV10At(ugPortalS + 3.80, 0.15);
    const eGateN_X = -57.65;
    const eGateN_Z = 77.82;
    const eDx = eGateN_X - eGateS_X;
    const eDz = eGateN_Z - eGateS_Z;
    const eLen = Math.hypot(eDx, eDz);
    const eYaw = Math.atan2(-eDz, eDx);
    const eMidX = 0.5 * (eGateS_X + eGateN_X);
    const eMidZ = 0.5 * (eGateS_Z + eGateN_Z);
    pb.addBox('graniteCurbBlue', eMidX, 0.12, eMidZ, eLen, 0.24, 0.26, eYaw, 0.88, 0.58);
    pb.addBox('darkMetalModern', eMidX, 1.28, eMidZ, eLen, 2.08, 0.08, eYaw, 0.86, 0.60);
    pb.addBox('stainlessSteel', eMidX, 2.34, eMidZ, eLen + 0.06, 0.05, 0.12, eYaw, 0.93, 0.63);
  }

  // Tall Bronze-Brown Vertical `P` Parking Totem Pillar + Silver/Glass Attendant Booth at West Curb (`step_587_shot_2` & `step_600_shot_3`!)
  const [totemX, totemZ] = westV10At(ugPortalS - 3.35, 0.62);
  pb.addBox('stackedQingBrick', totemX, 1.58, totemZ, 0.54, 3.16, 0.34, westStreetYaw, 0.88, 0.60);
  pb.addBox('darkMetalModern', totemX, 2.92, totemZ, 0.56, 0.48, 0.36, westStreetYaw, 0.92, 0.62);
  const [boothX, boothZ] = westV10At(ugPortalS - 3.15, 2.35);
  pb.addBox('stainlessSteel', boothX, 1.12, boothZ, 1.25, 2.20, 1.45, westStreetYaw, 0.93, 0.58);
  pb.addBox('curtainGlass', boothX, 1.36, boothZ, 1.28, 1.15, 1.32, westStreetYaw, 0.90, 0.56);
  pb.addBox('darkMetalModern', boothX, 2.25, boothZ, 1.40, 0.08, 1.58, westStreetYaw, 0.94, 0.62);

  // =========================================================================
  // 4. GATE #2 (CENTER MAIN GATE): RECESSED ~5.45m INWARD + STEEPLY SPLAYED (~32.6°)
  //    FAIR-FACED CONCRETE SIGN WALL & CURVED GRASSY MOUND (`X ∈ [-23.5 .. +12.5]`)
  // =========================================================================
  const gateYaw = 0.125; // Campus-aligned shallow Main Gate angle (`7.16°`), recessed 5.45m North of Ganjiang Rd!
  const gEx = Math.cos(gateYaw);
  const gEz = -Math.sin(gateYaw);
  const gNx = Math.sin(gateYaw);
  const gNz = Math.cos(gateYaw);
  const mainOriginX = 0.0;
  const mainOriginZ = wallZAtX(0.0) - 5.45;
  const mainAt = (sEast: number, dNorth = 0): [number, number] => [
    mainOriginX + gEx * sEast - gNx * dNorth,
    mainOriginZ + gEz * sEast - gNz * dNorth,
  ];

  // 4A. Open Unobstructed Modern Light-Grey Granite Entrance Plaza (`棂星广场` + Recessed 5.45m Main Gate Forecourt!)
  pb.addHorizontalQuadSlab(
    'granitePaving',
    [
      [-23.5, 49.3],
      [27.6, 49.3],
      [28.02, wallZAtX(28.0) + 0.20],
      [-23.5, wallZAtX(-23.5) + 0.20],
    ],
    -0.012,
    0.08,
    0.94,
    0.53,
  );
  // Granite promenade apron directly east of `长元学斋` Open East Courtyard & South-East Wing (`X ∈ [-28.2 .. -14.2], Z ∈ [21.8 .. 67.0]`)
  pb.addHorizontalQuadSlab(
    'granitePaving',
    [[-28.2, 21.8], [-14.2, 21.8], [-14.2, 67.0], [-28.2, 67.0]],
    -0.012,
    0.08,
    0.93,
    0.53,
  );
  for (let zRow = 50.4; zRow <= 79.0; zRow += 2.4) {
    for (let xCol = -18.5; xCol <= 24.5; xCol += 2.6) {
      const xm = xCol + 1.25;
      const zm = zRow + 1.15;
      if (xm < -21.5 || zm > wallZAtX(xm) + 0.05) continue;
      pb.addBox('granitePaving', xm, -0.006, zm, 2.56, 0.020, 2.36, 0, Math.abs(xm) < 4.2 ? 0.96 : 0.93, 0.54);
    }
  }

  // 4B. STEEPLY SPLAYED (`~32.6°`, `斜度更高`!) Fair-Faced Concrete `苏州市平江实验学校` Sign Wall + Curved Grassy Mound (`草埔`)!
  // Verified from `esri_signwall_zoom.png`, `huazao_xuezai_zoom.png`, `final_step_507.png` & `step_104_shot_5`:
  // - Splays diagonally from the recessed Guardhouse's SW corner (`mainAt(-9.50, -0.05)`) South-Westward at `32.6°`
  //   all the way out to the Ganjiang East Road sidewalk wall line (`X = -22.85m`)!
  const swEastPt: [number, number] = mainAt(-9.50, -0.05);
  const swWestPt: [number, number] = [-22.85, wallZAtX(-22.85)];
  const swDx = swEastPt[0] - swWestPt[0];
  const swDz = swEastPt[1] - swWestPt[1];
  const swSpanTotal = Math.hypot(swDx, swDz);
  const signYaw = Math.atan2(-swDz, swDx); // ~0.569 rad (32.6° — steeply angled relative to 10.9° street!)
  const swUx = swDx / swSpanTotal;
  const swUz = swDz / swSpanTotal;
  const swNx = -swUz; // Outward South-East normal toward grassy mound & street
  const swNz = swUx;
  const swMidX = 0.5 * (swWestPt[0] + swEastPt[0]);
  const swMidZ = 0.5 * (swWestPt[1] + swEastPt[1]);
  const signAt = (sFromMid: number, dInward = 0): [number, number] => [
    swMidX + swUx * sFromMid - swNx * dInward,
    swMidZ + swUz * sFromMid - swNz * dInward,
  ];
  const signConcLen = swSpanTotal - 1.24;

  addStackedQingBrickScreen(pb, swWestPt[0], swWestPt[1], 1.32, 3.04, 0.52, signYaw);
  addStackedQingBrickScreen(pb, swEastPt[0], swEastPt[1], 1.14, 3.04, 0.52, signYaw);
  pb.addBox('fairConcrete', swMidX, 1.48, swMidZ, signConcLen, 2.96, 0.42, signYaw, 0.95, 0.55);
  pb.addBox('darkMetalModern', swMidX, 2.98, swMidZ, signConcLen + 0.08, 0.045, 0.46, signYaw, 0.94, 0.62);

  // Sculpted 3D Curved Granite-Curbed Grassy Mound (`弧形路缘微隆草埔`) filling the splayed diagonal wedge
  // in front of the `32.6°` Sign Wall and wrapping smoothly around the front of the recessed Glass Guardhouse!
  {
    const nU = 36;
    const nV = 10;
    const cP0: [number, number] = [-23.35, wallZAtX(-23.35) + 0.14];
    const cP1: [number, number] = [-15.20, wallZAtX(-15.20) - 0.15];
    const cP2: [number, number] = mainAt(-8.80, -3.15);
    const cP3: [number, number] = mainAt(-4.42, -0.38);

    const frontCurbPt = (u: number): [number, number] => {
      const m = 1 - u;
      return [
        m * m * m * cP0[0] + 3 * m * m * u * cP1[0] + 3 * m * u * u * cP2[0] + u * u * u * cP3[0],
        m * m * m * cP0[1] + 3 * m * m * u * cP1[1] + 3 * m * u * u * cP2[1] + u * u * u * cP3[1],
      ];
    };

    const backCrestPt = (u: number): [number, number] => {
      if (u <= 0.76) {
        const t = u / 0.76;
        return signAt((t - 0.5) * (swSpanTotal + 0.4), 0.72);
      }
      const t = (u - 0.76) / 0.24;
      return mainAt(THREE.MathUtils.lerp(-9.35, -4.42, t), -0.34);
    };

    const bermY = (u: number, v: number): number => {
      const dome = Math.sin(Math.min(1, v * 1.16) * Math.PI * 0.5);
      const gentleWave = 0.05 * Math.sin(u * 11.0) + 0.03 * Math.cos(u * 17.0);
      const crestH = u < 0.76 ? 0.52 : 0.36;
      return 0.13 + dome * (crestH - 0.13 + gentleWave * dome);
    };

    // 1) Curved Granite Curbstone Blocks (`弧形花岗岩路缘石`)
    const curbPts: Array<[number, number]> = [];
    for (let i = 0; i <= nU; i++) {
      curbPts.push(frontCurbPt(i / nU));
    }
    const curbPid = pb.nextPid();
    for (let i = 0; i < curbPts.length - 1; i++) {
      const [x0, z0] = curbPts[i];
      const [x1, z1] = curbPts[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 0.05) continue;
      const cYaw = Math.atan2(-(z1 - z0), x1 - x0);
      pb.addBox('graniteCurbBlue', 0.5 * (x0 + x1), 0.105, 0.5 * (z0 + z1), segLen + 0.04, 0.15, 0.18, cYaw, 0.91, 0.61, curbPid);
    }

    // 2) Triangulated 3D Undulating Grassy Berm Surface (`微隆草坡曲面`)
    const turfVerts: number[] = [];
    const gridPt = (i: number, j: number): [number, number, number] => {
      const u = i / nU;
      const v = j / nV;
      const fPt = frontCurbPt(u);
      const bPt = backCrestPt(u);
      return [
        THREE.MathUtils.lerp(fPt[0], bPt[0], 0.03 + 0.97 * v),
        bermY(u, v),
        THREE.MathUtils.lerp(fPt[1], bPt[1], 0.03 + 0.97 * v),
      ];
    };
    for (let i = 0; i < nU; i++) {
      for (let j = 0; j < nV; j++) {
        const p00 = gridPt(i, j);
        const p10 = gridPt(i + 1, j);
        const p11 = gridPt(i + 1, j + 1);
        const p01 = gridPt(i, j + 1);
        const ux = p10[0] - p00[0];
        const uz = p10[2] - p00[2];
        const vx = p01[0] - p00[0];
        const vz = p01[2] - p00[2];
        if (uz * vx - ux * vz > 0) {
          turfVerts.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
        } else {
          turfVerts.push(...p00, ...p01, ...p11, ...p00, ...p11, ...p10);
        }
      }
    }
    const turfGeom = new THREE.BufferGeometry();
    turfGeom.setAttribute('position', new THREE.Float32BufferAttribute(turfVerts, 3));
    pb.push('grassBermTurf', turfGeom, new THREE.Matrix4(), 0.96, 0.51);
    turfGeom.dispose();

    // 3) Naturalistic Garden Stones, Shrubs & Cloud-Pruned Podocarpus (`造型罗汉松`) on the splayed `草埔`!
    const bermSample = (u: number, v: number): [number, number, number] => {
      const fPt = frontCurbPt(u);
      const bPt = backCrestPt(u);
      return [
        THREE.MathUtils.lerp(fPt[0], bPt[0], v),
        bermY(u, v),
        THREE.MathUtils.lerp(fPt[1], bPt[1], v),
      ];
    };
    const addBermShrub = (u: number, v: number, rx: number, ry: number, rz: number) => {
      const [sx, sy, sz] = bermSample(u, v);
      shrubClusterNodes.push([sx, sy, sz, 0.5 * (rx + rz), ry * 1.15]);
    };

    const [rk1X, rk1Y, rk1Z] = bermSample(0.16, 0.48);
    pb.addBox('graniteCurbBlue', rk1X, rk1Y + 0.14, rk1Z, 0.76, 0.48, 0.54, signYaw + 0.3, 0.84, 0.64, undefined, 0.12, -0.10);
    const [rk2X, rk2Y, rk2Z] = bermSample(0.68, 0.52);
    pb.addBox('graniteCurbBlue', rk2X, rk2Y + 0.18, rk2Z, 0.86, 0.58, 0.58, signYaw - 0.25, 0.84, 0.64, undefined, -0.12, 0.14);

    addBermShrub(0.10, 0.58, 0.50, 0.28, 0.44);
    addBermShrub(0.24, 0.55, 0.62, 0.36, 0.54);
    for (const [uu, vv, rx, ry] of [
      [0.42, 0.28, 0.72, 0.23],
      [0.52, 0.30, 0.80, 0.25],
      [0.62, 0.32, 0.76, 0.24],
      [0.84, 0.42, 0.68, 0.25],
      [0.92, 0.44, 0.58, 0.22],
    ] as const) {
      addBermShrub(uu, vv, rx, ry, 0.50);
    }

    // Cloud-Pruned Podocarpus (`造型罗汉松`) at Sign Wall / Guardhouse obtuse corner (`u = 0.74, v = 0.68`)
    const [podoX, podoY, podoZ] = bermSample(0.74, 0.68);
    pb.addCylinder('stackedQingBrick', podoX, podoY, podoZ, podoY + 0.92, 0.055, 0.085, 7, 0.82, 0.60);
    for (const [ox, oy, oz, prx, pry] of [
      [0.0, 0.98, 0.0, 0.54, 0.16],
      [-0.42, 0.74, 0.18, 0.45, 0.14],
      [0.44, 0.80, -0.14, 0.46, 0.15],
      [-0.18, 0.56, 0.34, 0.40, 0.13],
    ] as const) {
      const padG = new THREE.SphereGeometry(1.0, 10, 8);
      const padM = new THREE.Matrix4().compose(
        new THREE.Vector3(podoX + ox, podoY + oy, podoZ + oz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, gateYaw, 0)),
        new THREE.Vector3(prx, pry, prx * 0.88),
      );
      pb.push('shrubModern', padG, padM, 0.88, 0.58);
      padG.dispose();
    }
  }

  // 4C. Modern Flat-Roofed Recessed Corner Glass-Curtain-Wall Security Guardhouse (`final_step_507.png`!)
  const ghS = -6.70;
  const ghW = 4.65;
  const ghD = 3.55;
  const ghH = 3.82;
  const [ghX, ghZ] = mainAt(ghS, 1.35);
  pb.addBox('fairConcrete', ghX, 0.36, ghZ, ghW + 0.08, 0.72, ghD + 0.08, gateYaw, 0.93, 0.58);
  pb.addBox('fairConcrete', ghX, ghH - 0.16, ghZ, ghW + 0.42, 0.32, ghD + 0.42, gateYaw, 0.94, 0.58);
  pb.addBox('darkMetalModern', ghX, ghH + 0.02, ghZ, ghW + 0.48, 0.05, ghD + 0.48, gateYaw, 0.95, 0.63);
  const [ghWestPierX, ghWestPierZ] = mainAt(ghS - ghW * 0.5 + 0.36, 1.35);
  pb.addBox('fairConcrete', ghWestPierX, ghH * 0.5, ghWestPierZ, 0.72, ghH - 0.28, ghD, gateYaw, 0.93, 0.57);
  const [cctvX, cctvZ] = mainAt(ghS - ghW * 0.5 + 0.08, -0.58);
  pb.addBox('stainlessSteel', cctvX, 3.08, cctvZ, 0.12, 0.10, 0.34, gateYaw, 0.96, 0.64);
  const [ghGlassX, ghGlassZ] = mainAt(ghS + 0.34, 1.35);
  pb.addBox('curtainGlass', ghGlassX, 0.72 + (ghH - 1.04) * 0.5, ghGlassZ, ghW - 0.76, ghH - 1.04, ghD - 0.10, gateYaw, 0.92, 0.56);
  for (const ms of [-1.15, 0.0, 1.15, 1.92]) {
    const [mx, mz] = mainAt(ghS + 0.34 + ms, -0.38);
    pb.addBox('darkMetalModern', mx, 0.72 + (ghH - 1.04) * 0.5, mz, 0.048, ghH - 1.02, 0.06, gateYaw, 0.92, 0.62);
  }
  for (const my of [1.62, 2.74]) {
    const [hx, hz] = mainAt(ghS + 0.34, -0.38);
    pb.addBox('darkMetalModern', hx, my, hz, ghW - 0.72, 0.048, 0.065, gateYaw, 0.92, 0.62);
  }

  // 4D. Recessed [Pedestrian Turnstile Gate #1] + [Main Vehicle Gate] + [Pedestrian Turnstile Gate #2]
  const buildModernPedestrianGate = (sCenter: number) => {
    const pW = 3.15;
    const pD = 1.65;
    const pH = 3.36;
    const [pcx, pcz] = mainAt(sCenter, 0.65);
    for (const side of [-1, 1]) {
      const [wx, wz] = mainAt(sCenter + side * (pW * 0.5 - 0.24), 0.65);
      pb.addBox('fairConcrete', wx, pH * 0.5, wz, 0.48, pH, pD, gateYaw, 0.93, 0.57, undefined, 0, 0, [0, 0.8, 0.82]);
    }
    pb.addBox('fairConcrete', pcx, pH - 0.22, pcz, pW, 0.44, pD, gateYaw, 0.94, 0.58);
    pb.addBox('darkMetalModern', pcx, pH + 0.02, pcz, pW + 0.08, 0.045, pD + 0.08, gateYaw, 0.95, 0.63);
    for (const side of [-1, 1]) {
      const [dxG, dzG] = mainAt(sCenter + side * 0.92, 0.25);
      pb.addBox('darkMetalModern', dxG, 1.22, dzG, 0.055, 2.36, 0.88, gateYaw + side * 0.16, 0.90, 0.60);
    }
    for (const tsOff of [-0.62, 0.0, 0.62]) {
      const [tx, tz] = mainAt(sCenter + tsOff, 1.32);
      pb.addBox('stainlessSteel', tx, 0.50, tz, 0.22, 0.98, 1.18, gateYaw, 0.95, 0.62);
      pb.addBox('darkMetalModern', tx, 1.00, tz, 0.20, 0.03, 1.12, gateYaw, 0.92, 0.62);
    }
  };

  buildModernPedestrianGate(-2.65);

  for (const pierS of [-0.85, 7.35]) {
    const [px, pz] = mainAt(pierS, 0.55);
    addStackedQingBrickScreen(pb, px, pz, 0.82, 3.38, 1.35, gateYaw);
  }
  const [trackX, trackZ] = mainAt(3.25, 0.45);
  pb.addBox('stainlessSteel', trackX, 0.012, trackZ, 7.45, 0.024, 0.18, gateYaw, 0.94, 0.58);
  const gateSpan = 4.15;
  const [mgX, mgZ] = mainAt(1.38, 0.45);
  pb.addBox('darkMetalModern', mgX, 0.18, mgZ, gateSpan, 0.07, 0.12, gateYaw, 0.90, 0.60);
  pb.addBox('darkMetalModern', mgX, 1.62, mgZ, gateSpan, 0.08, 0.12, gateYaw, 0.92, 0.62);
  pb.addBox('darkMetalModern', mgX, 0.90, mgZ, gateSpan, 0.05, 0.10, gateYaw, 0.90, 0.60);
  const nGateBars = 18;
  for (let b = 0; b <= nGateBars; b++) {
    const sBar = 1.38 - gateSpan * 0.5 + (b / nGateBars) * gateSpan;
    const [bx, bz] = mainAt(sBar, 0.45);
    pb.addBox('darkMetalModern', bx, 0.90, bz, 0.036, 1.48, 0.08, gateYaw, 0.90, 0.61);
  }
  const [vBarX, vBarZ] = mainAt(6.55, 1.25);
  pb.addBox('darkMetalModern', vBarX, 0.54, vBarZ, 0.32, 1.04, 0.32, gateYaw, 0.90, 0.60);

  buildModernPedestrianGate(9.35);

  const [eastEndPierX, eastEndPierZ] = mainAt(11.45, 0.35);
  addStackedQingBrickScreen(pb, eastEndPierX, eastEndPierZ, 1.12, 3.38, 0.85, gateYaw);

  for (let b = -3.8; b <= 11.2; b += 1.5) {
    const [bx, bz] = mainAt(b, -2.35);
    pb.addCylinder('graniteCurbBlue', bx, 0.04, bz, 0.16, 0.18, 0.21, 10, 0.88, 0.60);
    pb.addSphere('graniteCurbBlue', bx, 0.36, bz, 0.24, 0.94, 0.64);
  }

  // 4E. Low Horizontal Fair-Faced Concrete `長洲縣學` Screen Wall on Lingxing Plaza (`Z = 54.6m`)
  pb.addBox('graniteCurbBlue', 0.0, 0.11, 55.10, 11.2, 0.20, 0.96, 0, 0.90, 0.60);
  pb.addBox('shrubModern', 0.0, 0.28, 55.18, 10.4, 0.20, 0.68, 0, 0.88, 0.54);
  for (let sp = -4.8; sp <= 4.8; sp += 0.96) {
    pb.addSphere('shrubModern', sp, 0.30, 55.20 + ((Math.round(sp * 10) % 2) * 0.06), 0.21, 0.91, 0.55);
  }
  pb.addBox('fairConcrete', 0.0, 1.14, 54.60, 10.6, 2.08, 0.44, 0, 0.94, 0.56);
  pb.addBox('darkMetalModern', 0.0, 2.20, 54.60, 10.7, 0.05, 0.48, 0, 0.95, 0.63);

  // =========================================================================
  // 5. GATE #3 (EAST SIDE): HEAVY DOUBLE-LEAF IRON GATE (`大铁门`) + ENCLOSED OVERPASS RAMP TUNNEL (`头顶不见光的穿楼斜坡门`)
  // Spans `X ∈ [+17.6m .. +32.6m]` along `V9 -> V8` (matching SE gate & building underpass on satellite & Amap!):
  //   - Left (`s ∈ [-6.8 .. +0.6]`): Tall 2.74m heavy double-leaf dark iron gate (`双开重型大铁门` with solid lower steel-sheet wainscot!)
  //   - Right (`s ∈ [+0.6 .. +7.4]`): Enclosed 16.2m-deep ground-floor sloped ramp tunnel passing UNDER a 2-story overpass wing (`头顶完全封顶不见天光`)!
  // =========================================================================
  const egCenterX = 24.4;
  const egCenterZ = wallZAtX(24.4);
  const egAt = (sEast: number, dNorth = 0): [number, number] => [
    egCenterX + uEx * sEast - nSx * dNorth,
    egCenterZ + uEz * sEast - nSz * dNorth,
  ];

  // Paving apron extending under the East Overpass Tunnel (`X ∈ [24..34], Z ∈ [54..73]`)
  pb.addHorizontalQuadSlab(
    'granitePaving',
    [egAt(-7.2, -0.4), egAt(8.2, -0.4), egAt(8.2, 17.5), egAt(-7.2, 17.5)],
    -0.008,
    0.06,
    0.92,
    0.54,
  );

  // Tall 3.35m Stacked Qing-Brick & Concrete Gate Piers flanking the Heavy Iron Gate (`s = -6.8` & `s = +0.55`)
  for (const pS of [-6.8, 0.55]) {
    const [px, pz] = egAt(pS, 0.0);
    addStackedQingBrickScreen(pb, px, pz, 0.92, 3.36, 0.82, streetYaw);
  }

  // A) TALL HEAVY DOUBLE-LEAF DARK IRON GATE (`大铁门`: `s ∈ [-6.32 .. +0.08]`, total span = 6.40m, height = 2.76m!)
  // Built as two imposing 3.16m-wide wrought-iron/steel double doors with solid 1.12m lower iron sheet panels (`实心铁板封板`),
  // heavy box-steel perimeter stiles, central lock-stile drop bolt, embossed kick-plate frames, and dense heavy upper iron bars!
  const ironGateCenterS = -3.12;
  for (const leafSide of [-1, 1]) {
    const leafW = 3.14;
    const leafS = ironGateCenterS + leafSide * (leafW * 0.5 + 0.02);
    const [lx, lz] = egAt(leafS, 0.0);

    // Outer heavy box-steel frame of each iron door leaf (bottom rail, middle lock rail, upper frieze rail, top crest rail)
    pb.addBox('darkMetalModern', lx, 0.16, lz, leafW, 0.10, 0.11, streetYaw, 0.86, 0.62);
    pb.addBox('darkMetalModern', lx, 1.22, lz, leafW, 0.11, 0.12, streetYaw, 0.88, 0.63);
    pb.addBox('darkMetalModern', lx, 2.42, lz, leafW, 0.09, 0.11, streetYaw, 0.90, 0.63);
    pb.addBox('darkMetalModern', lx, 2.74, lz, leafW, 0.11, 0.12, streetYaw, 0.92, 0.64);

    // Left & right thick vertical hinge/lock stiles (`粗方钢门挺`)
    for (const stSide of [-1, 1]) {
      const [sxP, szP] = egAt(leafS + stSide * (leafW * 0.5 - 0.055), 0.0);
      pb.addBox('darkMetalModern', sxP, 1.45, szP, 0.11, 2.68, 0.12, streetYaw, 0.88, 0.63);
    }

    // Lower 1.02m SOLID HEAVY IRON SHEET PANEL (`下半部实心厚铁板`, Y = 0.21 .. 1.18m) + 2 embossed rectangular panel moldings!
    pb.addBox('darkMetalModern', lx, 0.69, lz, leafW - 0.16, 0.96, 0.055, streetYaw, 0.82, 0.56);
    for (const panOff of [-0.74, 0.74]) {
      const [pxM, pzM] = egAt(leafS + panOff, 0.0);
      pb.addBox('stackedQingBrick', pxM, 0.69, pzM, 1.18, 0.68, 0.085, streetYaw, 0.76, 0.64);
      pb.addBox('darkMetalModern', pxM, 0.69, pzM, 1.02, 0.52, 0.096, streetYaw, 0.85, 0.58);
    }

    // Upper heavy square-iron vertical bars (`上半部重型粗铁栅条`, Y = 1.26 .. 2.72m) + spearhead finials!
    const nIronBars = 15;
    for (let b = 1; b < nIronBars; b++) {
      const bS = leafS - leafW * 0.5 + (b / nIronBars) * leafW;
      const [bx, bz] = egAt(bS, 0.0);
      pb.addBox('darkMetalModern', bx, 1.98, bz, 0.048, 1.46, 0.065, streetYaw, 0.88, 0.62);
      // Decorative ring/collar motif in top transom band (Y = 2.58m)
      if (b % 2 === 1) {
        pb.addBox('darkMetalModern', bx, 2.58, bz, 0.12, 0.12, 0.075, streetYaw, 0.86, 0.64);
      }
    }
  }
  // Central heavy lock box, handle & ground drop-bolt (`中缝门锁盒与插销`)
  const [lockX, lockZ] = egAt(ironGateCenterS, -0.02);
  pb.addBox('darkMetalModern', lockX, 1.28, lockZ, 0.26, 0.36, 0.16, streetYaw, 0.84, 0.64);
  pb.addBox('stainlessSteel', lockX, 1.28, lockZ - 0.09, 0.14, 0.18, 0.03, streetYaw, 0.94, 0.62);

  // B) COVERED OVERHEAD-ENCLOSED SLOPED RAMP TUNNEL (`头顶不见光的穿楼深进深斜坡门`: `s ∈ [+0.6 .. +7.4]`, `dNorth ∈ [-0.2 .. +16.2m]`)!
  // Passes completely underneath a 2-story Suzhou/contemporary campus overpass building (`穿楼架空门洞`),
  // blocking 100% of overhead sky light so entering the sloped ramp feels authentically covered & shadowed!
  const tunCenterS = 4.0;
  const tunClearW = 3.85; // Clear interior tunnel width between side walls
  const tunTotalW = 6.60; // Outer width of the 2-story overpass building bay (`s ∈ [0.70 .. 7.30]`)
  const tunDepth = 16.2;  // Full 16.2m tunnel depth from street facade (`dNorth = -0.1`) to inner courtyard (`dNorth = +16.1`)!
  const tunMidD = 8.0;
  const tunCeilY = 3.15;  // Interior tunnel ceiling height (completely sealed overhead!)

  // 1) Enclosed Sloped Concrete Ramp inside the dark covered tunnel (`dNorth = -1.8 -> +7.5 -> +15.8`)
  // Deepen vertex AO inside the tunnel (`0.68` at threshold -> `0.25` deep inside) so the overhead-sealed underpass looks authentically dim!
  const [rS_X, rS_Z] = egAt(tunCenterS, -1.85);
  const [rE_X, rE_Z] = egAt(tunCenterS, 1.20);
  const [rM_X, rM_Z] = egAt(tunCenterS, 7.60);
  const [rN_X, rN_Z] = egAt(tunCenterS, 15.80);
  pb.addSlopedRampSlab('graniteCurbBlue', rS_X, rS_Z, 0.045, rE_X, rE_Z, 0.24, tunClearW - 0.10, 0.20, 0.72);
  pb.addSlopedRampSlab('graniteCurbBlue', rE_X, rE_Z, 0.24, rM_X, rM_Z, 0.62, tunClearW - 0.10, 0.20, 0.28);
  pb.addSlopedRampSlab('graniteCurbBlue', rM_X, rM_Z, 0.62, rN_X, rN_Z, 0.02, tunClearW - 0.10, 0.20, 0.26);
  // Anti-slip transverse ramp ribs disappearing into the shadowed tunnel interior
  for (let rs = 0; rs <= 10; rs++) {
    const dPos = -0.6 + rs * 1.45;
    const [rx, rz] = egAt(tunCenterS, dPos);
    const ry = dPos <= 7.6 ? THREE.MathUtils.lerp(0.05, 0.62, (dPos + 1.85) / 9.45) : THREE.MathUtils.lerp(0.62, 0.02, (dPos - 7.6) / 8.2);
    const shadowFade = THREE.MathUtils.clamp(0.72 - (dPos / 8.5) * 0.48, 0.24, 0.74);
    pb.addBox('granitePaving', rx, ry + 0.015, rz, tunClearW - 0.36, 0.024, 0.16, streetYaw, shadowFade, 0.58);
  }

  // 2) Solid Left & Right Tunnel Side Walls (`Y = 0 .. 3.25m`, deep low-AO shadowed interior walls!)
  for (const wSide of [-1, 1]) {
    const wallThick = (tunTotalW - tunClearW) * 0.5; // 1.375m structural pier/wall thickness
    const wallS = tunCenterS + wSide * (tunClearW * 0.5 + wallThick * 0.5);
    const [wx, wz] = egAt(wallS, tunMidD);
    pb.addBox('fairConcrete', wx, tunCeilY * 0.5, wz, wallThick, tunCeilY, tunDepth, streetYaw, 0.32, 0.55);
    // Street-facing stacked dark thin-brick portal jamb piers (`dNorth = 0.25m`)
    const [jx, jz] = egAt(wallS, 0.22);
    addStackedQingBrickScreen(pb, jx, jz, wallThick + 0.06, 3.36, 0.86, streetYaw);

    // Wall-mounted Double Stainless-Steel Handrails running deep inside the dark ramp tunnel!
    const railS = tunCenterS + wSide * (tunClearW * 0.5 - 0.12);
    const [rlX, rlZ] = egAt(railS, 7.2);
    pb.addBox('graniteCurbBlue', rlX, 0.32, rlZ, 0.16, 0.56, 14.8, streetYaw, 0.30, 0.58);
    pb.addBox('stainlessSteel', rlX, 1.06, rlZ, 0.05, 0.05, 14.4, streetYaw, 0.46, 0.63);
    pb.addBox('stainlessSteel', rlX, 0.80, rlZ, 0.04, 0.04, 14.4, streetYaw, 0.42, 0.62);
  }

  // 3) SOLID OVERHEAD TUNNEL CEILING SLAB + DEEP TRANSVERSE BEAMS (`头顶实心楼板与横梁，100% 遮蔽天光！`)
  const [ceilX, ceilZ] = egAt(tunCenterS, tunMidD);
  pb.addBox('garageVoidDark', ceilX, tunCeilY + 0.12, ceilZ, tunClearW + 0.4, 0.28, tunDepth - 0.2, streetYaw, 0.28, 0.50);
  for (let bd = 1.4; bd <= 15.0; bd += 2.6) {
    const [bmx, bmz] = egAt(tunCenterS, bd);
    pb.addBox('garageVoidDark', bmx, tunCeilY - 0.14, bmz, tunClearW + 0.1, 0.28, 0.34, streetYaw, 0.25, 0.54);
  }
  // Street-front Portal Lintel Beam over the Ramp Tunnel Mouth (`Y = 2.88 .. 3.42m`)
  const [lintelX, lintelZ] = egAt(tunCenterS, 0.08);
  pb.addBox('fairConcrete', lintelX, 3.12, lintelZ, tunTotalW + 0.12, 0.54, 0.92, streetYaw, 0.92, 0.57);
  pb.addBox('darkMetalModern', lintelX, 3.40, lintelZ, tunTotalW + 0.18, 0.06, 0.98, streetYaw, 0.94, 0.63);

  // Heavy inward-folded Dark Iron Portal Doors tucked inside the Ramp Tunnel Threshold (`dNorth = 1.05m`)
  for (const dSide of [-1, 1]) {
    const [dx, dz] = egAt(tunCenterS + dSide * (tunClearW * 0.5 - 0.18), 1.10);
    pb.addBox('darkMetalModern', dx, 1.38, dz, 0.08, 2.56, 1.55, streetYaw + dSide * 0.06, 0.48, 0.60);
  }

  // 4) 2ND-STORY OVERPASS BUILDING VOLUME DIRECTLY ABOVE THE RAMP TUNNEL (`Y = 3.38m .. 6.65m` + Pitched Suzhou Slate Roof!)
  const [upX, upZ] = egAt(tunCenterS, tunMidD);
  pb.addBox('fairConcrete', upX, 5.02, upZ, tunTotalW, 3.24, tunDepth, streetYaw, 0.93, 0.55);
  // Gable triangle infill prism on South & North verges so zero gap exists under the pitched roof!
  {
    const gShape = new THREE.Shape();
    gShape.moveTo(-tunTotalW * 0.5, 0);
    gShape.lineTo(tunTotalW * 0.5, 0);
    gShape.lineTo(0, 1.16);
    gShape.closePath();
    const gGeom = new THREE.ExtrudeGeometry(gShape, { depth: tunDepth, bevelEnabled: false });
    gGeom.translate(0, 0, -tunDepth * 0.5);
    const mG = new THREE.Matrix4();
    mG.compose(new THREE.Vector3(upX, 6.64, upZ), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, streetYaw, 0)), new THREE.Vector3(1, 1, 1));
    pb.push('fairConcrete', gGeom, mG, 0.93, 0.55);
    gGeom.dispose();
  }
  // 2F street-facing modern Suzhou dark-mullioned casement windows (`dNorth = -0.15m`, cleanly proud of south wall `dNorth = -0.10m`!)
  for (const wOff of [-1.25, 1.25]) {
    const [uwX, uwZ] = egAt(tunCenterS + wOff, -0.14);
    pb.addBox('curtainGlass', uwX, 5.05, uwZ, 1.72, 1.68, 0.08, streetYaw, 0.88, 0.56);
    pb.addBox('darkMetalModern', uwX, 5.05, uwZ - 0.03, 1.84, 0.07, 0.10, streetYaw, 0.92, 0.62);
    pb.addBox('darkMetalModern', uwX, 5.05, uwZ - 0.03, 0.07, 1.76, 0.10, streetYaw, 0.92, 0.62);
    pb.addBox('darkMetalModern', uwX, 5.89, uwZ - 0.03, 1.88, 0.08, 0.12, streetYaw, 0.92, 0.62);
    pb.addBox('darkMetalModern', uwX, 4.20, uwZ - 0.04, 1.92, 0.09, 0.15, streetYaw, 0.91, 0.62);
  }
  // Flush shallow Suzhou pitched slate roof crowning the 2-story overpass wing (`Y = 6.64 .. 7.85m`)
  const halfTunW = tunTotalW * 0.5 + 0.34;
  const roofRise = 1.18;
  const roofSlopeL = Math.hypot(halfTunW, roofRise);
  const roofAng = Math.atan2(roofRise, halfTunW);
  for (const sgn of [-1, 1]) {
    const [rx, rz] = egAt(tunCenterS + sgn * (halfTunW * 0.5), tunMidD);
    pb.addBox('stackedQingBrick', rx, 6.64 + roofRise * 0.5, rz, roofSlopeL, 0.16, tunDepth + 0.55, streetYaw, 0.91, 0.58, undefined, 0, -sgn * roofAng);
  }
  pb.addBox('darkMetalModern', upX, 6.64 + roofRise + 0.08, upZ, 0.28, 0.14, tunDepth + 0.60, streetYaw, 0.94, 0.63);

  // =========================================================================
  // 6. MODERN GANJIANG EAST ROAD PERIMETER WALL SEGMENTS CONNECTING ALL 3 GATES!
  // =========================================================================
  // SE Return Wall V7 -> north-east corner of the East Overpass Building (`egAt(7.30, 16.1)`)
  const [egNorthEastX, egNorthEastZ] = egAt(7.30, 16.1);
  const [egWestEdgeX, egWestEdgeZ] = egAt(-7.25, 0.0);
  addModernConcreteAndGrilleWallRun(pb, V7[0], V7[1], egNorthEastX, egNorthEastZ, {
    bayPattern: ['concrete_solid'],
    includeEndBrickPier: false,
  });

  // Between East Gate West Pier & Recessed Center Main Gate East Pier (splayed return framing the Main Gate Forecourt!)
  const [mainEastConnectX, mainEastConnectZ] = mainAt(11.85, 0.35);
  addModernConcreteAndGrilleWallRun(pb, egWestEdgeX, egWestEdgeZ, mainEastConnectX, mainEastConnectZ, {
    bayPattern: ['concrete_slits', 'metal_grille'],
    includeStartBrickPier: false,
    includeEndBrickPier: false,
  });

  // Between Splayed Sign Wall West Pier (`swWestPt`) & `-34.5m` (slatted grille) -> Continuous Fair-Faced Concrete Street Wall!
  // Verified 1:1 from Nov 2022 Baidu Street View (`final_step_602.png`, `step_587_shot_1`, `step_590_shot_1`):
  // - `-23.3m .. -34.5m`: slatted dark railing bays;
  // - `-34.5m -> V9 -> ugEast` & `ugWest -> V10 -> V11`: continuous clean Fair-Faced Concrete Wall (`连续清水混凝土围墙`)!
  const [mainWestConnectX, mainWestConnectZ] = signAt(-swSpanTotal * 0.5 - 0.32, 0.0);
  const wallMid34X = -34.5;
  const wallMid34Z = wallZAtX(-34.5);
  const [ugEastEdgeX, ugEastEdgeZ] = westV10At(ugPortalS + 3.80, 0.0);
  const [ugWestEdgeX, ugWestEdgeZ] = westV10At(ugPortalS - 3.80, 0.0);
  addModernConcreteAndGrilleWallRun(pb, mainWestConnectX, mainWestConnectZ, wallMid34X, wallMid34Z, {
    bayPattern: ['metal_grille', 'concrete_solid'],
    includeStartBrickPier: false,
  });
  addModernConcreteAndGrilleWallRun(pb, wallMid34X, wallMid34Z, V9[0], V9[1], {
    bayPattern: ['concrete_solid'],
    includeStartBrickPier: false,
    includeEndBrickPier: false,
  });
  addModernConcreteAndGrilleWallRun(pb, V9[0], V9[1], ugEastEdgeX, ugEastEdgeZ, {
    bayPattern: ['concrete_solid'],
    includeStartBrickPier: false,
    includeEndBrickPier: false,
  });
  addModernConcreteAndGrilleWallRun(pb, ugWestEdgeX, ugWestEdgeZ, V10[0], V10[1], {
    bayPattern: ['concrete_solid'],
    includeStartBrickPier: false,
    includeEndBrickPier: false,
  });
  addModernConcreteAndGrilleWallRun(pb, V10[0], V10[1], V11[0], V11[1], {
    bayPattern: ['concrete_solid'],
    includeStartBrickPier: false,
  });

  // =========================================================================
  // 7. SIDEWALK & RIVERSIDE BOULEVARD CAMPHOR MULTI-BOUGH TRUNKS (`分叉香樟树干`)
  // (Keep sidewalk clear in front of East Covered Ramp Tunnel `X ∈ [25..33]`!)
  // =========================================================================
  for (const sx of [-100, -86, -74, -50.5, -33.5, 36.5, 49.0, 62.0, 72.0]) {
    const sz = northStreetZ(sx) + 2.55;
    boulevardTrees.push([sx, sz, 4.7 + ((Math.abs(Math.round(sx)) % 3) * 0.32)]);
    pb.addBox('graniteCurbBlue', sx, 0.10, sz, 1.24, 0.14, 1.24, streetYaw, 0.90, 0.60);
    pb.addBox('shrubModern', sx, 0.15, sz, 1.0, 0.06, 1.0, streetYaw, 0.86, 0.52);
  }
  for (let ti = 0; ti < boulevardTrees.length; ti++) {
    const [tx, tz, th] = boulevardTrees[ti];
    const trkPid = pb.nextPid();
    const forkY = th * 0.44;
    pb.addCylinder('stackedQingBrick', tx, 0.16, tz, forkY + 0.08, 0.095, 0.145, 12, 0.84, 0.58, trkPid);
    // 3 sculpted splayed secondary camphor boughs reaching into the 3 crown lobes (ZERO amputated single stick!)
    for (let b = 0; b < 3; b++) {
      const bAz = ti * 1.1 + (b * Math.PI * 2.0) / 3.0;
      const bLen = th * 0.32;
      const tilt = 0.48 + (b % 2) * 0.10;
      const midX = tx + Math.cos(bAz) * Math.sin(tilt) * (bLen * 0.5);
      const midY = forkY + Math.cos(tilt) * (bLen * 0.5);
      const midZ = tz + Math.sin(bAz) * Math.sin(tilt) * (bLen * 0.5);
      const cGeom = new THREE.CylinderGeometry(0.036, 0.076, bLen, 8);
      const qB = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(Math.cos(bAz) * Math.sin(tilt), Math.cos(tilt), Math.sin(bAz) * Math.sin(tilt)).normalize(),
      );
      const mB = new THREE.Matrix4().compose(new THREE.Vector3(midX, midY, midZ), qB, new THREE.Vector3(1, 1, 1));
      pb.push('stackedQingBrick', cGeom, mB, 0.82, 0.58, trkPid);
      cGeom.dispose();
    }
  }

  const root = pb.finalizeGroup(palette);

  // Attach L-Shaped `长元学斋` Complex & SE Gusu Streetscape Block!
  root.add(buildChangyuanXuezaiAndSEContext());

  // =========================================================================
  // 8. HIGH-DPI ARCHITECTURAL SIGNAGE MESHES
  // =========================================================================
  const makeSignMat = (tex: THREE.CanvasTexture, inkAff = 0.34) =>
    createWumenArchMaterial({
      color: '#FFFFFF',
      map: tex,
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: inkAff,
      washScale: 0.25,
      washStrength: 0.05,
      wetEdgeStrength: 0.08,
      paperBleed: 0.06,
      microNormalStrength: 0.06,
      vertexColors: false,
    });

  // 8A. Steeply Splayed (`32.6°`) Fair-Faced Concrete Sign Wall (`苏州市平江实验学校`)
  const [signFaceX, signFaceZ] = signAt(0.0, -0.224);
  const signWallFace = new THREE.Mesh(
    new THREE.PlaneGeometry(signConcLen - 0.06, 2.92),
    makeSignMat(createFairFacedConcreteSignWallTexture(), 0.32),
  );
  signWallFace.position.set(signFaceX, 1.48, signFaceZ);
  signWallFace.rotation.y = signYaw;
  signWallFace.name = 'ModernConcreteSignWall_Face';
  root.add(signWallFace);

  // 8B. Civic Address Plate `干将东路 518 号` on Recessed Center Main Gate East Pier
  const [addrX, addrZ] = mainAt(11.45, -0.09);
  const addrPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.36),
    makeSignMat(createModernCivicSignTexture('#254660', '#F4EFE6', '干 将 东 路', '518 号'), 0.30),
  );
  addrPlate.position.set(addrX, 1.92, addrZ);
  addrPlate.rotation.y = gateYaw;
  addrPlate.name = 'ModernAddressPlate_518';
  root.add(addrPlate);

  // 8C. `P` Parking Totem Top Plaque at West Curb of Sky-Open West Garage Driveway (`step_587_shot_2`!)
  const [ugSignX, ugSignZ] = westV10At(ugPortalS - 3.35, 0.435);
  const ugSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.42),
    makeSignMat(createModernCivicSignTexture('#2B353B', '#F5F2EB', 'P', '车 库'), 0.28),
  );
  ugSign.position.set(ugSignX, 2.92, ugSignZ);
  ugSign.rotation.y = westStreetYaw;
  ugSign.name = 'WestUndergroundGarage_TotemSign';
  root.add(ugSign);

  // 8D. Low Horizontal Fair-Faced Concrete `長洲縣學` Screen Wall Face on Lingxing Plaza (`Z = 54.6m`)
  const screenFace = new THREE.Mesh(
    new THREE.PlaneGeometry(10.52, 2.04),
    makeSignMat(createModernConcreteChangzhouScreenTexture(), 0.36),
  );
  screenFace.position.set(0.0, 1.14, 54.832);
  screenFace.name = 'ModernChangzhouScreenWall_Face';
  root.add(screenFace);

  // =========================================================================
  // 9. GONGBI WUMEN BOTANICAL CROWNS: BOULEVARD CAMPHORS, GARDEN SHRUBS & 4-ORDER COURTYARD GINKGOS!
  // =========================================================================
  if (boulevardTrees.length > 0 || shrubClusterNodes.length > 0) {
    const camphorSprigGeom = getFineCamphorSprigGeometry();
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const cRng = makeBotanicalRng(20265180);

    // 9A. Lush Multi-Leaf Boulevard Camphor Crowns
    for (let ti = 0; ti < boulevardTrees.length; ti++) {
      const [tx, tz, th] = boulevardTrees[ti];
      const lobes = [
        [0, th * 0.88, 0, 1.18, 0.64, 24],
        [-0.72, th * 0.72, 0.36, 0.95, 0.52, 18],
        [0.74, th * 0.74, -0.32, 0.95, 0.52, 18],
        [0.06, th * 0.70, -0.64, 0.88, 0.48, 16],
      ];
      for (let li = 0; li < lobes.length; li++) {
        const [ox, oy, oz, rx, ry, cnt] = lobes[li];
        for (let k = 0; k < cnt; k++) {
          const ang = k * 2.39996 + li * 1.1 + ti * 0.7;
          const v = (k + 0.5) / cnt;
          const phi = Math.acos(1 - 2 * v);
          const rf = 0.42 + 0.58 * Math.sqrt(cRng());
          dummy.position.set(
            tx + ox + Math.sin(phi) * Math.cos(ang) * rx * rf,
            oy + Math.cos(phi) * ry * rf,
            tz + oz + Math.sin(phi) * Math.sin(ang) * rx * rf,
          );
          dummy.rotation.set((cRng() - 0.5) * 0.95, ang + (cRng() - 0.5) * 0.6, (cRng() - 0.5) * 0.85, 'YXZ');
          dummy.scale.setScalar(1.08 + cRng() * 0.42);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());
          const shell = THREE.MathUtils.clamp((dummy.position.y - th * 0.50) / (th * 0.52), 0.2, 1.0);
          cols.push(new THREE.Color(0.66 + shell * 0.32, 0.32 + cRng() * 0.56, shell));
        }
      }
    }

    // 9B. Multi-Leaf Painterly Garden Shrub Cushions (replacing bare geometric lawn spheres!)
    for (let si = 0; si < shrubClusterNodes.length; si++) {
      const [sx, sy, sz, rXZ, hY] = shrubClusterNodes[si];
      const nSprigs = Math.max(20, Math.round(rXZ * 30));
      for (let k = 0; k < nSprigs; k++) {
        const ang = k * 2.39996 + si * 0.9;
        const u = (k + 0.5) / nSprigs;
        const rad = rXZ * (0.18 + 0.78 * Math.sqrt(u));
        const domeY = Math.cos(u * Math.PI * 0.46) * (hY + 0.18);
        dummy.position.set(sx + Math.cos(ang) * rad, sy + domeY * 0.78 + 0.14, sz + Math.sin(ang) * rad);
        dummy.rotation.set(-0.20 + (1 - u) * 0.75, ang + (cRng() - 0.5) * 0.55, (cRng() - 0.5) * 0.65, 'YXZ');
        dummy.scale.setScalar((0.92 + cRng() * 0.38) * Math.max(0.82, Math.min(1.28, rXZ * 1.15)));
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
        const shell = THREE.MathUtils.clamp(0.35 + (1 - u) * 0.58, 0.25, 0.98);
        cols.push(new THREE.Color(0.70 + shell * 0.28, 0.32 + cRng() * 0.52, shell));
      }
    }

    const camphorMat = createWumenBotanicalMaterial(BOTANICAL_KIND.CYPRESS_TUFT);
    const camphorInst = new THREE.InstancedMesh(camphorSprigGeom, camphorMat, mats.length);
    camphorInst.name = 'GanjiangBoulevardCamphors_Instanced';
    camphorInst.castShadow = true;
    camphorInst.receiveShadow = true;
    for (let i = 0; i < mats.length; i++) {
      camphorInst.setMatrixAt(i, mats[i]);
      camphorInst.setColorAt(i, cols[i]);
    }
    camphorInst.instanceMatrix.needsUpdate = true;
    if (camphorInst.instanceColor) camphorInst.instanceColor.needsUpdate = true;
    root.add(camphorInst);
  }

  // 9C. 4-Order Sculptural Gongbi Golden Ginkgos (`长元学斋` Open East Courtyard `图1`, Sign Wall & Lingxing Plaza) + Fallen Golden Leaves!
  {
    const ginkgoBarkMat = createWumenArchMaterial({
      color: '#A5927C',
      surfaceType: ARCH_SURFACE.GINKGO_BARK_WHITEWASH,
      inkAffinity: 0.74,
      washScale: 0.20,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.16,
      whitewashHeight: 1.25,
      microNormalStrength: 0.30,
    });
    const treeWellProto = ginkgoTrunkGltf.scene.getObjectByName('GinkgoTreeWell_Stone');
    const archetypes = getSculptedGinkgoArchetypes();
    const sprigGeom = getFineGinkgoRosetteSprigGeometry();
    const goldLeafMat = createWumenBotanicalMaterial(BOTANICAL_KIND.GINKGO_SPRIG);
    const sprigMats: THREE.Matrix4[] = [];
    const sprigCols: THREE.Color[] = [];
    const fallenMats: THREE.Matrix4[] = [];
    const fallenCols: THREE.Color[] = [];
    const gRng = makeBotanicalRng(20261226);
    const dummy = new THREE.Object3D();

    const innerGinkgos: Array<[number, number, number, number, number, boolean]> = [
      [-16.4, 71.8, 0.0, 8.8, 0.9, false],  // Tall golden ginkgo rising behind splayed `32.6°` Sign Wall (`final_step_507.png`!)
      [-21.8, 74.6, 0.0, 8.0, 2.4, false],  // Second golden ginkgo behind splayed Sign Wall!
      [-51.2, 43.8, 0.0, 8.8, 1.7, true],   // West golden ginkgo at grade inside OPEN East Courtyard of `长元学斋` (`图1`!)
      [-40.2, 43.5, 0.0, 8.4, 0.6, true],   // East golden ginkgo at grade inside OPEN East Courtyard of `长元学斋` (`step_485_shot_2`!)
      [-64.8, 65.5, 0.0, 8.5, 2.9, true],   // Golden ginkgo in inner south garden court behind concrete screen wall (`step_600_shot_3`!)
      [14.0, 64.5, 0.0, 7.8, 3.8, true],    // East Lingxing Plaza ginkgo!
    ];
    for (let gi = 0; gi < innerGinkgos.length; gi++) {
      const [gx, gz, gyBase, gh, rotY, withStoneWell] = innerGinkgos[gi];
      const arch = archetypes[(gi + 1) % archetypes.length];
      const hScale = gh / 9.5;
      const rScale = hScale * 0.90;

      const skelMesh = new THREE.Mesh(arch.geometry, ginkgoBarkMat);
      skelMesh.name = `CourtyardGinkgoSkeleton_${gi}`;
      skelMesh.castShadow = true;
      skelMesh.receiveShadow = true;
      skelMesh.position.set(gx, gyBase, gz);
      skelMesh.rotation.set(0, rotY, 0);
      skelMesh.scale.set(rScale, hScale, rScale);
      root.add(skelMesh);

      if (withStoneWell && treeWellProto) {
        const wellClone = treeWellProto.clone(true);
        wellClone.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const mName = Array.isArray(child.material) ? '' : child.material?.name ?? '';
          child.material = mName.includes('Moss') ? palette.shrubModern : palette.graniteCurbBlue;
        });
        wellClone.position.set(gx, gyBase, gz);
        wellClone.rotation.set(0, rotY, 0);
        wellClone.scale.set(rScale * 0.92, 0.85, rScale * 0.92);
        root.add(wellClone);
      }

      appendBranchLockedGinkgoCrown(
        arch,
        new THREE.Vector3(gx, gyBase, gz),
        rotY,
        rScale,
        hScale,
        gRng,
        sprigMats,
        sprigCols,
      );

      // Scatter poetic 3D fallen golden ginkgo fan leaves (`落叶满庭金`) around each courtyard tree!
      const nFallen = gi === 2 || gi === 3 ? 85 : 48;
      for (let f = 0; f < nFallen; f++) {
        const ang = gRng() * Math.PI * 2.0;
        const dist = 0.95 + Math.pow(gRng(), 0.72) * (3.9 * rScale);
        const fx = gx + Math.cos(ang) * dist;
        const fz = gz + Math.sin(ang) * dist;
        // Keep `长元学斋` courtyard leaves strictly inside the open courtyard (`Z in [37.0..51.2], X in [-64.5..-28.2]`)
        if ((gi === 2 || gi === 3) && (fz < 37.0 || fz > 51.2 || fx < -64.5 || fx > -28.2)) continue;
        const onLawnStrip = (gi === 2 || gi === 3) && (fz < 40.9 || fz > 47.8);
        dummy.position.set(fx, gyBase + (onLawnStrip ? 0.135 : 0.056) + gRng() * 0.014, fz);
        dummy.rotation.set((gRng() - 0.5) * 0.25, gRng() * Math.PI * 2.0, (gRng() - 0.5) * 0.25);
        const ls = 0.86 + gRng() * 0.52;
        dummy.scale.set(ls, ls, ls);
        dummy.updateMatrix();
        fallenMats.push(dummy.matrix.clone());
        fallenCols.push(new THREE.Color(0.92, 0.42 + gRng() * 0.50, 0.74 + gRng() * 0.24));
      }
    }

    const sprigInst = new THREE.InstancedMesh(sprigGeom, goldLeafMat, sprigMats.length);
    sprigInst.name = 'ModernGateInnerGoldenGinkgos_Instanced';
    sprigInst.castShadow = true;
    sprigInst.receiveShadow = true;
    for (let i = 0; i < sprigMats.length; i++) {
      sprigInst.setMatrixAt(i, sprigMats[i]);
      sprigInst.setColorAt(i, sprigCols[i]);
    }
    sprigInst.instanceMatrix.needsUpdate = true;
    if (sprigInst.instanceColor) sprigInst.instanceColor.needsUpdate = true;
    root.add(sprigInst);

    if (fallenMats.length > 0) {
      const singleLeafGeom = getSingleGinkgoLeafGeometry();
      const fallenInst = new THREE.InstancedMesh(singleLeafGeom, goldLeafMat, fallenMats.length);
      fallenInst.name = 'ModernCourtyardFallenGinkgoLeaves_Instanced';
      fallenInst.castShadow = false;
      fallenInst.receiveShadow = true;
      for (let i = 0; i < fallenMats.length; i++) {
        fallenInst.setMatrixAt(i, fallenMats[i]);
        fallenInst.setColorAt(i, fallenCols[i]);
      }
      fallenInst.instanceMatrix.needsUpdate = true;
      if (fallenInst.instanceColor) fallenInst.instanceColor.needsUpdate = true;
      root.add(fallenInst);
    }
  }

  scene.add(root);
  return root;
}
