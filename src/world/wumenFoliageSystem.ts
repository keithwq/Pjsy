import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GIS_TRUTH, type GisTreeEntry } from '@/data/gisTruth';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';
import { BOTANICAL_KIND, createWumenBotanicalMaterial } from '@/rendering/wumenBotanicalMaterial';
import { getCentralForecourtSurfaceY } from '@/world/centralAxisAndCorridor';

export interface FoliageSystemResult {
  readonly root: THREE.Group;
  readonly ginkgoSprigCount: number;
  readonly cypressTuftCount: number;
  readonly fallenLeafCount: number;
  readonly driftingLeafCount: number;
  readonly update: (elapsedTime: number) => void;
}

export interface GinkgoBranchAnchor {
  readonly pos: THREE.Vector3;
  readonly dir: THREE.Vector3;
  readonly shell: number;
  readonly clusterScale: number;
}

export interface SculptedGinkgoArchetype {
  readonly geometry: THREE.BufferGeometry;
  readonly anchors: ReadonlyArray<GinkgoBranchAnchor>;
}

/** Deterministic fast PRNG so every tree, bough, and golden ginkgo leaf is 100% reproducible. */
export function makeBotanicalRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Appends a smooth, rotation-minimized 3D curved calligraphic branch tube (`曲铁鹿角枝`) into vertex buffers!
 * Bakes longitudinal bark ridge curvature into `color.g` (`exactCurv`) and underside/crotch occlusion into `color.r` (`rayAO`).
 */
function appendCurvedBranchTube(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  ctrlPts: ReadonlyArray<THREE.Vector3>,
  rStart: number,
  rEnd: number,
  radialSegs: number,
  lengthSegs: number,
  partId: number,
  rootFluteStrength = 0.0,
  baseAoScale = 1.0,
): { curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3([...ctrlPts], false, 'centripetal', 0.5);
  const baseV = positions.length / 3;

  const tangents: THREE.Vector3[] = [];
  const framesN: THREE.Vector3[] = [];
  const framesB: THREE.Vector3[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    tangents.push(curve.getTangent(i / lengthSegs).normalize());
  }

  // Parallel-transport frame initialization (zero twist!)
  const t0 = tangents[0];
  const ref = Math.abs(t0.y) < 0.88 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let curB = new THREE.Vector3().crossVectors(t0, ref).normalize();
  let curN = new THREE.Vector3().crossVectors(curB, t0).normalize();
  framesN.push(curN.clone());
  framesB.push(curB.clone());

  for (let i = 1; i <= lengthSegs; i++) {
    const prevT = tangents[i - 1];
    const nextT = tangents[i];
    const axis = new THREE.Vector3().crossVectors(prevT, nextT);
    if (axis.lengthSq() > 1e-8) {
      axis.normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(prevT.dot(nextT), -1, 1));
      const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
      curN = curN.clone().applyQuaternion(q).normalize();
    }
    curB = new THREE.Vector3().crossVectors(nextT, curN).normalize();
    curN = new THREE.Vector3().crossVectors(curB, nextT).normalize();
    framesN.push(curN);
    framesB.push(curB);
  }

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = curve.getPoint(t);
    const fN = framesN[i];
    const fB = framesB[i];

    // Smooth botanical taper + slight collar swell at branch base (t < 0.14)
    const collar = 1.0 + 0.14 * Math.exp(-t * 14.0);
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82)) * collar;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const th = u * Math.PI * 2.0;
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);

      // 5-lobed root buttress fluting near ground + subtle longitudinal bark furrow wave
      const buttress =
        rootFluteStrength > 0.001
          ? 1.0 + rootFluteStrength * Math.pow(Math.max(0, 1.0 - t * 2.6), 1.8) * Math.cos(th * 5.0 + 0.4)
          : 1.0;
      const barkWave = 1.0 + 0.045 * Math.sin(th * 6.0 + t * 5.5) * (1.0 - t * 0.4);
      const r = baseR * buttress * barkWave;

      const nx = fN.x * cosT + fB.x * sinT;
      const ny = fN.y * cosT + fB.y * sinT;
      const nz = fN.z * cosT + fB.z * sinT;

      positions.push(center.x + nx * r, center.y + ny * r, center.z + nz * r);
      normals.push(nx, ny, nz);
      uvs.push(u, t);

      const underShade = ny < 0 ? 1.0 + ny * 0.24 : 1.0;
      const crotchShade = t < 0.12 ? 0.84 + (t / 0.12) * 0.16 : 1.0;
      const rayAO = THREE.MathUtils.clamp(0.90 * baseAoScale * underShade * crotchShade, 0.34, 1.0);
      const exactCurv = THREE.MathUtils.clamp(0.51 + 0.10 * Math.sin(th * 6.0 + t * 5.5), 0.34, 0.68);
      colors.push(rayAO, exactCurv, partId);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = baseV + i * stride + j;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Tiny tapered tip cone cap on final ring (rEnd ~ 8mm) so zero open hole exists
  const tipCenter = curve.getPoint(1.0).addScaledVector(tangents[lengthSegs], rEnd * 1.4);
  const tipIdx = positions.length / 3;
  positions.push(tipCenter.x, tipCenter.y, tipCenter.z);
  normals.push(tangents[lengthSegs].x, tangents[lengthSegs].y, tangents[lengthSegs].z);
  uvs.push(0.5, 1.0);
  colors.push(0.86 * baseAoScale, 0.56, partId);
  const lastRing = baseV + lengthSegs * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastRing + j, lastRing + j + 1, tipIdx);
  }

  return { curve };
}

/**
 * Pre-generates 4 distinct 4-Order Sculptural Wu School Calligraphic Ginkgo Skeletons (`canonical H = 9.5m`):
 *   Order 0: Buttressed S-curved ancient/courtyard trunk (`板根曲铁主干`, splitting naturally at `Y ~ 2.9m`, ZERO 9.5m pole!)
 *   Order 1: 5–6 sweeping ascending & lateral primary boughs (`一级大枝`)
 *   Order 2: ~18 forked secondary `鹿角` branches (`二级分枝`, ZERO blunt amputated stumps!)
 *   Order 3: ~52 fine upward-arcing tertiary `鹿角细枝` branchlets (`三级细枝`, tapering down to `8mm`),
 *            recording exact 3D `anchors` so 100% of branch tips end INSIDE lush golden ginkgo fan-leaf rosettes!
 */
let cachedGinkgoArchetypes: SculptedGinkgoArchetype[] | null = null;

export function getSculptedGinkgoArchetypes(): ReadonlyArray<SculptedGinkgoArchetype> {
  if (cachedGinkgoArchetypes) return cachedGinkgoArchetypes;

  const variants: SculptedGinkgoArchetype[] = [];
  for (let vIdx = 0; vIdx < 4; vIdx++) {
    const rng = makeBotanicalRng(20260901 + vIdx * 7919);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const anchors: GinkgoBranchAnchor[] = [];

    let pidSeed = 10 + vIdx * 40;
    const nextPid = () => {
      pidSeed += 1;
      return 0.08 + ((pidSeed * 0.6180339887) % 0.86);
    };

    // Order 0: Sinuous Buttressed Main Trunk (Y = -0.14m -> 3.05m, gently leaning, dividing at crown crotch!)
    const leanAng = rng() * Math.PI * 2.0;
    const leanAmt = 0.18 + rng() * 0.12;
    const lx = Math.cos(leanAng) * leanAmt;
    const lz = Math.sin(leanAng) * leanAmt;
    const crotchY = 2.88 + rng() * 0.34;

    const trunkPts = [
      new THREE.Vector3(0, -0.14, 0),
      new THREE.Vector3(lx * 0.35, 0.95, lz * 0.35),
      new THREE.Vector3(lx * 0.95, 1.98, lz * 0.95),
      new THREE.Vector3(lx * 0.70, crotchY, lz * 0.70),
    ];
    const { curve: trunkCurve } = appendCurvedBranchTube(
      positions,
      normals,
      uvs,
      colors,
      indices,
      trunkPts,
      0.39,
      0.24,
      16,
      11,
      nextPid(),
      0.16,
      1.0,
    );

    // Order 1: 2 Ascending Central Leader Boughs (双主峰曲铁仰枝) + 4 Spreading Lateral Boughs (四出侧展大枝)!
    interface BoughSpec {
      attachT: number;
      az: number;
      reachR: number;
      endY: number;
      r0: number;
      r1: number;
      isLeader: boolean;
    }
    const baseAz = rng() * Math.PI * 2.0;
    const boughSpecs: BoughSpec[] = [
      { attachT: 0.98, az: baseAz + 0.15, reachR: 1.05 + rng() * 0.28, endY: 7.15 + rng() * 0.35, r0: 0.175, r1: 0.056, isLeader: true },
      { attachT: 0.95, az: baseAz + Math.PI + (rng() - 0.5) * 0.45, reachR: 1.18 + rng() * 0.30, endY: 6.75 + rng() * 0.35, r0: 0.158, r1: 0.052, isLeader: true },
      { attachT: 0.78, az: baseAz + 0.88, reachR: 2.38 + rng() * 0.32, endY: 5.55 + rng() * 0.38, r0: 0.145, r1: 0.048, isLeader: false },
      { attachT: 0.84, az: baseAz + 2.35, reachR: 2.45 + rng() * 0.30, endY: 5.82 + rng() * 0.35, r0: 0.142, r1: 0.048, isLeader: false },
      { attachT: 0.74, az: baseAz + 3.92, reachR: 2.32 + rng() * 0.34, endY: 5.35 + rng() * 0.36, r0: 0.138, r1: 0.046, isLeader: false },
      { attachT: 0.88, az: baseAz + 5.28, reachR: 2.25 + rng() * 0.32, endY: 6.02 + rng() * 0.34, r0: 0.136, r1: 0.046, isLeader: false },
    ];

    for (let bi = 0; bi < boughSpecs.length; bi++) {
      const bs = boughSpecs[bi];
      const p0 = trunkCurve.getPoint(bs.attachT);
      const ca = Math.cos(bs.az);
      const sa = Math.sin(bs.az);
      const sideX = -sa * (rng() - 0.5) * 0.45;
      const sideZ = ca * (rng() - 0.5) * 0.45;

      const dy = bs.endY - p0.y;
      const p1 = new THREE.Vector3(
        p0.x + ca * bs.reachR * 0.34 + sideX * 0.5,
        p0.y + dy * (bs.isLeader ? 0.38 : 0.44),
        p0.z + sa * bs.reachR * 0.34 + sideZ * 0.5,
      );
      const p2 = new THREE.Vector3(
        p0.x + ca * bs.reachR * 0.74 + sideX,
        p0.y + dy * (bs.isLeader ? 0.72 : 0.74) - (bs.isLeader ? 0.0 : 0.14),
        p0.z + sa * bs.reachR * 0.74 + sideZ,
      );
      const p3 = new THREE.Vector3(
        p0.x + ca * bs.reachR,
        bs.endY,
        p0.z + sa * bs.reachR,
      );

      const { curve: boughCurve } = appendCurvedBranchTube(
        positions,
        normals,
        uvs,
        colors,
        indices,
        [p0, p1, p2, p3],
        bs.r0,
        bs.r1,
        10,
        8,
        nextPid(),
        0.0,
        0.95,
      );

      // Order 2: 3 Secondary Calligraphic `鹿角` Branches per Primary Bough (1 mid-lateral + 2 Y-forked terminal shoots!)
      const secSpecs = [
        { tStart: 0.54, yawOff: (bi % 2 === 0 ? 1 : -1) * (0.62 + rng() * 0.25), len: 1.32 + rng() * 0.25, liftY: 0.75 + rng() * 0.30, rScale: 0.66 },
        { tStart: 0.97, yawOff: -0.40 - rng() * 0.18, len: 1.28 + rng() * 0.24, liftY: 0.98 + rng() * 0.32, rScale: 0.88 },
        { tStart: 0.99, yawOff: 0.38 + rng() * 0.20, len: 1.22 + rng() * 0.26, liftY: 1.06 + rng() * 0.30, rScale: 0.84 },
      ];

      for (const ss of secSpecs) {
        const s0 = boughCurve.getPoint(ss.tStart);
        const sAz = bs.az + ss.yawOff;
        const sca = Math.cos(sAz);
        const ssa = Math.sin(sAz);
        const horizL = ss.len * (bs.isLeader ? 0.72 : 0.88);
        const s1 = new THREE.Vector3(
          s0.x + sca * horizL * 0.52,
          s0.y + ss.liftY * 0.42,
          s0.z + ssa * horizL * 0.52,
        );
        const s2 = new THREE.Vector3(
          s0.x + sca * horizL,
          s0.y + ss.liftY,
          s0.z + ssa * horizL,
        );

        const rSec0 = bs.r1 * ss.rScale * (ss.tStart < 0.7 ? 1.25 : 1.0);
        const rSec1 = 0.020;
        const { curve: secCurve } = appendCurvedBranchTube(
          positions,
          normals,
          uvs,
          colors,
          indices,
          [s0, s1, s2],
          rSec0,
          rSec1,
          7,
          5,
          nextPid(),
          0.0,
          0.90,
        );

        // Interior crown anchor along Order-2 branch
        const midP = secCurve.getPoint(0.58);
        const midD = secCurve.getTangent(0.58);
        const midShell = THREE.MathUtils.clamp((Math.hypot(midP.x, midP.z) / 3.9) * 0.55 + (midP.y / 9.2) * 0.50, 0.24, 0.96);
        anchors.push({ pos: midP, dir: midD, shell: midShell, clusterScale: 0.96 });

        // Order 3: 3 Fine Upward-Lifting `鹿角细枝` Twigs per Secondary Branch (1 mid twig + 2 forked terminal twigs!)
        const twigSpecs = [
          { t0: 0.52, dAz: (rng() > 0.5 ? 1 : -1) * 0.68, len: 0.68 + rng() * 0.18, lift: 0.44 + rng() * 0.18 },
          { t0: 0.96, dAz: -0.36 - rng() * 0.16, len: 0.74 + rng() * 0.18, lift: 0.58 + rng() * 0.20 },
          { t0: 0.99, dAz: 0.36 + rng() * 0.16, len: 0.70 + rng() * 0.18, lift: 0.62 + rng() * 0.18 },
        ];

        for (const ts of twigSpecs) {
          const w0 = secCurve.getPoint(ts.t0);
          const wAz = sAz + ts.dAz;
          const wca = Math.cos(wAz);
          const wsa = Math.sin(wAz);
          const wHoriz = ts.len * 0.76;
          const w1 = new THREE.Vector3(
            w0.x + wca * wHoriz * 0.54,
            w0.y + ts.lift * 0.42,
            w0.z + wsa * wHoriz * 0.54,
          );
          const w2 = new THREE.Vector3(
            w0.x + wca * wHoriz,
            w0.y + ts.lift,
            w0.z + wsa * wHoriz,
          );
          const { curve: twigCurve } = appendCurvedBranchTube(
            positions,
            normals,
            uvs,
            colors,
            indices,
            [w0, w1, w2],
            0.019,
            0.008,
            5,
            3,
            nextPid(),
            0.0,
            0.84,
          );

          // Record BOTH mid-shoot and terminal tip of every Order-3 `鹿角细枝` so 100% of tips sit inside golden fan rosettes!
          for (const fT of [0.55, 0.98]) {
            const fp = twigCurve.getPoint(fT);
            const fd = twigCurve.getTangent(fT);
            const sh = THREE.MathUtils.clamp((Math.hypot(fp.x, fp.z) / 3.9) * 0.56 + (fp.y / 9.2) * 0.52, 0.28, 1.0);
            anchors.push({
              pos: fp,
              dir: fd,
              shell: sh,
              clusterScale: fT > 0.8 ? 1.04 : 0.94,
            });
          }
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    variants.push({ geometry: geom, anchors });
  }

  cachedGinkgoArchetypes = variants;
  return variants;
}

/**
 * Builds ONE refined sculptural 3D bilobed ginkgo fan leaf (`工笔折扇二裂银杏真叶`):
 * - Slender curved petiole (`vLeafUv.y in [0.0 .. 0.14]`)
 * - 10-sector 3D cupped fan blade (`vLeafUv.y in [0.14 .. 1.0]`) with crisp central V-cleft (`34%` notch)
 *   and undulating scalloped margin for sub-pixel `fwidth()` gongbi `夹叶` outlining & dichotomous veins!
 */
export function appendBilobedGinkgoLeaf(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  origin: THREE.Vector3,
  quat: THREE.Quaternion,
  radius: number,
  selfAO: number,
  tone: number,
  shellDepth: number,
): void {
  const nArc = 10;
  const spread = Math.PI * 0.71; // ~128-degree authentic ginkgo fan blade
  const petLen = radius * 0.26;
  const petHalfW = radius * 0.036;

  const tmpV = new THREE.Vector3();
  const baseNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(quat).normalize();

  // 1. Slender tapered petiole (`细叶柄`, 4 verts, 2 tris, `uv.y in [0.0 .. 0.14]`)
  const petBaseIdx = positions.length / 3;
  const petLocal: Array<[number, number, number, number, number]> = [
    [-petHalfW, 0.0, 0.0, 0.0, 0.0],
    [petHalfW, 0.0, 0.0, 1.0, 0.0],
    [-petHalfW * 0.85, radius * 0.015, petLen, 0.0, 0.14],
    [petHalfW * 0.85, radius * 0.015, petLen, 1.0, 0.14],
  ];
  for (const [lx, ly, lz, u, v] of petLocal) {
    tmpV.set(lx, ly, lz).applyQuaternion(quat).add(origin);
    positions.push(tmpV.x, tmpV.y, tmpV.z);
    normals.push(baseNormal.x, baseNormal.y, baseNormal.z);
    uvs.push(u, v);
    colors.push(selfAO * 0.94, tone, shellDepth);
  }
  indices.push(petBaseIdx, petBaseIdx + 1, petBaseIdx + 3, petBaseIdx, petBaseIdx + 3, petBaseIdx + 2);

  // 2. Sculpted 10-sector 3D cupped bilobed fan blade (`uv.y in [0.14 .. 1.0]`)
  const baseIdx = positions.length / 3;
  const localPts: THREE.Vector3[] = [];
  const localUvs: [number, number][] = [];

  // Fan apex attachment at petiole tip
  localPts.push(new THREE.Vector3(0, radius * 0.015, petLen));
  localUvs.push([0.5, 0.14]);

  // Mid-arc ring (smooth 3D arched leaf camber)
  for (let i = 0; i <= nArc; i++) {
    const u = i / nArc;
    const ang = (u - 0.5) * spread;
    const rMid = radius * 0.54;
    const cupY = radius * 0.015 + 0.07 * radius * Math.sin(u * Math.PI);
    localPts.push(new THREE.Vector3(Math.sin(ang) * rMid, cupY, petLen + Math.cos(ang) * rMid));
    localUvs.push([u, 0.56]);
  }

  // Outer scalloped & deeply bilobed margin (`u = 0.5` crisp central V-notch!)
  for (let i = 0; i <= nArc; i++) {
    const u = i / nArc;
    const ang = (u - 0.5) * spread;
    const notch = Math.exp(-Math.pow((u - 0.5) / 0.078, 2.0)) * 0.34;
    const scallop = 0.042 * Math.sin(u * Math.PI * 6.0);
    const rOut = radius * (1.0 - notch + scallop);
    const curlY = -0.13 * radius * Math.sin(u * Math.PI) + 0.05 * radius * Math.cos((u - 0.5) * 5.8);
    localPts.push(new THREE.Vector3(Math.sin(ang) * rOut, curlY, petLen + Math.cos(ang) * rOut));
    localUvs.push([u, 1.0]);
  }

  for (let i = 0; i < localPts.length; i++) {
    tmpV.copy(localPts[i]).applyQuaternion(quat).add(origin);
    positions.push(tmpV.x, tmpV.y, tmpV.z);
    normals.push(baseNormal.x, baseNormal.y, baseNormal.z);
    uvs.push(localUvs[i][0], localUvs[i][1]);
    colors.push(selfAO, tone, shellDepth);
  }

  const ring1 = baseIdx + 1;
  const ring2 = baseIdx + 1 + (nArc + 1);
  for (let i = 0; i < nArc; i++) {
    indices.push(baseIdx, ring1 + i, ring1 + i + 1);
    indices.push(ring1 + i, ring2 + i, ring2 + i + 1);
    indices.push(ring1 + i, ring2 + i + 1, ring1 + i + 1);
  }
}

/** Appends a slender dark-sepia 3D woody twig segment (`color.g = 0.06` -> crisp pine-soot ink outline!) */
function appendTwigSegment(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  rA: number,
  rB: number,
): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 0.004) return;
  dir.divideScalar(len);

  const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  const perp = new THREE.Vector3().crossVectors(side, dir).normalize();

  const segs = 4;
  const baseIdx = positions.length / 3;
  for (let end = 0; end < 2; end++) {
    const p = end === 0 ? a : b;
    const r = end === 0 ? rA : rB;
    for (let s = 0; s < segs; s++) {
      const th = (s / segs) * Math.PI * 2;
      const nx = side.x * Math.cos(th) + perp.x * Math.sin(th);
      const ny = side.y * Math.cos(th) + perp.y * Math.sin(th);
      const nz = side.z * Math.cos(th) + perp.z * Math.sin(th);
      positions.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      normals.push(nx, ny, nz);
      uvs.push(s / segs, end);
      colors.push(0.72, 0.06, 0.35); // color.g = 0.06 < 0.16 => dark pine-soot ink twig!
    }
  }

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    indices.push(baseIdx + s, baseIdx + sn, baseIdx + segs + sn);
    indices.push(baseIdx + s, baseIdx + segs + sn, baseIdx + segs + s);
  }
}

let cachedFineGinkgoSprigGeom: THREE.BufferGeometry | null = null;

/**
 * Builds ONE unified high-refinement 3D Botanical Ginkgo Short-Shoot Rosette Sprig (`银杏短枝簇生真折扇叶丛`):
 * - Slender forked dark-ink shoot with 4 spur nodes (`短枝`)
 * - 20 true-scale (`8.5–12.0 cm`) 3D cupped bilobed fan leaves radiating across full 3D pitch, yaw, and roll
 *   so leaves NEVER collapse into flat horizontal banana strips from any camera angle!
 */
export function getFineGinkgoRosetteSprigGeometry(): THREE.BufferGeometry {
  if (cachedFineGinkgoSprigGeom) return cachedFineGinkgoSprigGeom;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rng = makeBotanicalRng(20261227);

  const pBase = new THREE.Vector3(0, -0.04, -0.14);
  const pMid = new THREE.Vector3(0.01, 0.02, 0.03);
  const pSpurL = new THREE.Vector3(-0.15, 0.07, 0.16);
  const pSpurR = new THREE.Vector3(0.16, 0.06, 0.15);
  const pSpurTop = new THREE.Vector3(0.00, 0.14, 0.25);

  appendTwigSegment(positions, normals, uvs, colors, indices, pBase, pMid, 0.011, 0.008);
  appendTwigSegment(positions, normals, uvs, colors, indices, pMid, pSpurL, 0.008, 0.0045);
  appendTwigSegment(positions, normals, uvs, colors, indices, pMid, pSpurR, 0.008, 0.0045);
  appendTwigSegment(positions, normals, uvs, colors, indices, pMid, pSpurTop, 0.0075, 0.004);

  // 4 short-shoot rosette hubs × 5 leaves radiating in 3D spherical attitudes = 20 distinct fan leaves!
  const hubs: Array<{ center: THREE.Vector3; baseYaw: number }> = [
    { center: pMid, baseYaw: 2.35 },
    { center: pSpurL, baseYaw: -0.95 },
    { center: pSpurR, baseYaw: 0.92 },
    { center: pSpurTop, baseYaw: 0.05 },
  ];

  // Rich 3D attitudes per rosette: skyward-facing, oblique-rolled left, oblique-rolled right, lateral, & nodding!
  const rosetteAttitudes: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.0, 0.68, 0.18, 0.106],    // Ascending fan (shows crisp open fan + central V-cleft to elevated viewer!)
    [-0.92, 0.24, 0.74, 0.098],  // Oblique left-up with strong 42° natural roll
    [0.94, 0.20, -0.72, 0.102],  // Oblique right-up with strong -41° natural roll
    [-1.85, -0.22, 0.48, 0.092], // Lateral back-fanning leaf
    [0.42, -0.66, -0.36, 0.110], // Gracefully nodding outer fan leaf
  ];

  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const jitter = new THREE.Vector3();

  for (let hi = 0; hi < hubs.length; hi++) {
    const hub = hubs[hi];
    for (let li = 0; li < rosetteAttitudes.length; li++) {
      const [dYaw, basePitch, baseRoll, baseRad] = rosetteAttitudes[li];
      const yaw = hub.baseYaw + dYaw + (rng() - 0.5) * 0.34;
      const pitch = basePitch + (rng() - 0.5) * 0.28;
      const roll = baseRoll + (rng() - 0.5) * 0.32;
      const rad = baseRad * (0.88 + rng() * 0.26);

      euler.set(pitch, yaw, roll, 'YXZ');
      quat.setFromEuler(euler);
      jitter.set((rng() - 0.5) * 0.022, (rng() - 0.5) * 0.020, (rng() - 0.5) * 0.022).add(hub.center);

      const selfAO = 0.72 + (li === 0 ? 0.16 : 0.0) + rng() * 0.18;
      const tone = 0.26 + ((hi * 5 + li * 3) % 9) * 0.075 + (rng() - 0.5) * 0.12;
      const shell = 0.46 + (hi === 3 ? 0.22 : 0.08) + rng() * 0.28;
      appendBilobedGinkgoLeaf(
        positions,
        normals,
        uvs,
        colors,
        indices,
        jitter,
        quat,
        rad,
        THREE.MathUtils.clamp(selfAO, 0.58, 1.0),
        THREE.MathUtils.clamp(tone, 0.22, 0.98),
        THREE.MathUtils.clamp(shell, 0.25, 1.0),
      );
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  cachedFineGinkgoSprigGeom = geom;
  return geom;
}

/**
 * Generates branch-locked 3D Ginkgo Rosette Sprig matrices directly around the exact Order-2 & Order-3
 * `鹿角细枝` nodes of a placed `SculptedGinkgoArchetype`!
 * Guarantees 0% naked branch spikes and 0% floating horizontal leaf strips!
 */
export function appendBranchLockedGinkgoCrown(
  archetype: SculptedGinkgoArchetype,
  worldPos: THREE.Vector3,
  rotY: number,
  rScale: number,
  hScale: number,
  rng: () => number,
  outMatrices: THREE.Matrix4[],
  outColors: THREE.Color[],
): void {
  const dummy = new THREE.Object3D();
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const treeHueBias = (rng() - 0.5) * 0.14;
  const avgScale = Math.max(0.76, Math.min(1.24, 0.5 * (rScale + hScale)));

  for (let ai = 0; ai < archetype.anchors.length; ai++) {
    const anc = archetype.anchors[ai];
    // Transform canonical anchor into world space matching trunk's (rScale, hScale, rScale) & rotY!
    const sx = anc.pos.x * rScale;
    const sy = anc.pos.y * hScale;
    const sz = anc.pos.z * rScale;
    const wx = worldPos.x + sx * cosY + sz * sinY;
    const wy = worldPos.y + sy;
    const wz = worldPos.z - sx * sinY + sz * cosY;

    const dx = anc.dir.x * cosY + anc.dir.z * sinY;
    const dz = -anc.dir.x * sinY + anc.dir.z * cosY;
    const baseYaw = Math.atan2(dx, dz);

    // Place 2–3 richly angled 3D rosette sprigs clustering naturally around each `鹿角细枝` shoot!
    const nCluster = anc.clusterScale > 1.0 ? 3 : 2;
    for (let c = 0; c < nCluster; c++) {
      const spreadR = (0.08 + c * 0.13 + rng() * 0.10) * avgScale;
      const th = baseYaw + (c - 0.8) * 1.65 + (rng() - 0.5) * 0.75;
      const ox = Math.sin(th) * spreadR;
      const oy = ((c === 0 ? 0.04 : -0.05) + (rng() - 0.5) * 0.14) * avgScale;
      const oz = Math.cos(th) * spreadR;

      dummy.position.set(wx + ox, wy + oy, wz + oz);
      const yaw = th + (rng() - 0.5) * 0.95;
      const pitch = -0.15 + (rng() - 0.5) * 1.15;
      const roll = (rng() - 0.5) * 1.25;
      dummy.rotation.set(pitch, yaw, roll, 'YXZ');

      const sc = (0.94 + rng() * 0.36) * anc.clusterScale * avgScale;
      dummy.scale.set(sc, sc * (0.92 + rng() * 0.18), sc);
      dummy.updateMatrix();
      outMatrices.push(dummy.matrix.clone());

      const shell = THREE.MathUtils.clamp(anc.shell + (c === 0 ? 0.08 : -0.04) + (rng() - 0.5) * 0.10, 0.18, 1.0);
      const tone = THREE.MathUtils.clamp(0.38 + shell * 0.38 + treeHueBias + (rng() - 0.5) * 0.26, 0.22, 0.97);
      const selfAO = THREE.MathUtils.clamp(0.68 + shell * 0.32, 0.62, 1.0);
      outColors.push(new THREE.Color(selfAO, tone, shell));
    }
  }
}

let cachedSingleLeafGeom: THREE.BufferGeometry | null = null;

/**
 * Builds a single standalone 3D bilobed ginkgo leaf for ground drifts & floating air leaves!
 */
export function getSingleGinkgoLeafGeometry(): THREE.BufferGeometry {
  if (cachedSingleLeafGeom) return cachedSingleLeafGeom;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  appendBilobedGinkgoLeaf(
    positions,
    normals,
    uvs,
    colors,
    indices,
    new THREE.Vector3(0, 0, 0),
    new THREE.Quaternion(),
    0.105,
    0.94,
    0.66,
    0.84,
  );
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  cachedSingleLeafGeom = geom;
  return geom;
}

let cachedCamphorSprigGeom: THREE.BufferGeometry | null = null;

/**
 * Builds a high-refinement Wu School Gongbi Camphor / Evergreen Broadleaf Sprig (`香樟与庭院灌木细笔夹叶簇`):
 * - Forked dark-ink woody twig + 18 individual pointed 3D cupped camphor leaves with full `[0..1]` blade UVs
 *   so `wumenBotanicalMaterial` (`uKind == 1`) draws crisp Huaqing-ink midribs & leaf margins up close!
 */
export function getFineCamphorSprigGeometry(): THREE.BufferGeometry {
  if (cachedCamphorSprigGeom) return cachedCamphorSprigGeom;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rng = makeBotanicalRng(88412);

  const p0 = new THREE.Vector3(0, -0.05, -0.10);
  const pM = new THREE.Vector3(0, 0.03, 0.04);
  const pL = new THREE.Vector3(-0.14, 0.08, 0.16);
  const pR = new THREE.Vector3(0.14, 0.07, 0.16);
  const pT = new THREE.Vector3(0, 0.13, 0.24);
  appendTwigSegment(positions, normals, uvs, colors, indices, p0, pM, 0.010, 0.007);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pL, 0.007, 0.004);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pR, 0.007, 0.004);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pT, 0.007, 0.004);

  const hubs = [pM, pL, pR, pT];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  for (let i = 0; i < 18; i++) {
    const hub = hubs[i % hubs.length];
    const az = (i / 18) * Math.PI * 2.0 * 2.39996 + (rng() - 0.5) * 0.3;
    const pitch = -0.38 + (i % 4) * 0.32 + (rng() - 0.5) * 0.22;
    const roll = (rng() - 0.5) * 0.85;
    const len = 0.16 + rng() * 0.06;
    const wid = 0.052 + rng() * 0.016;

    euler.set(pitch, az, roll, 'YXZ');
    quat.setFromEuler(euler);
    const nVec = new THREE.Vector3(0, 1, 0).applyQuaternion(quat).normalize();
    const baseIdx = positions.length / 3;

    // 6-vertex sculpted camphor leaf blade with exact [0..1] UVs for analytical Huaqing midrib & margin!
    const blade: Array<[number, number, number, number, number]> = [
      [0, 0, 0, 0.5, 0.0],
      [-wid * 0.82, 0.012, len * 0.32, 0.0, 0.34],
      [wid * 0.82, 0.012, len * 0.32, 1.0, 0.34],
      [-wid, 0.008, len * 0.66, 0.0, 0.70],
      [wid, 0.008, len * 0.66, 1.0, 0.70],
      [0, -0.016, len, 0.5, 1.0],
    ];
    const selfAO = 0.62 + (i % 3) * 0.12 + rng() * 0.12;
    const tone = 0.26 + rng() * 0.64;
    const shell = 0.38 + (i % 4) * 0.18;

    for (const [bx, by, bz, u, v] of blade) {
      tmp.set(bx, by, bz).applyQuaternion(quat).add(hub);
      positions.push(tmp.x, tmp.y, tmp.z);
      normals.push(nVec.x, nVec.y, nVec.z);
      uvs.push(u, v);
      colors.push(selfAO, tone, shell);
    }
    indices.push(
      baseIdx + 0,
      baseIdx + 1,
      baseIdx + 2,
      baseIdx + 1,
      baseIdx + 3,
      baseIdx + 4,
      baseIdx + 1,
      baseIdx + 4,
      baseIdx + 2,
      baseIdx + 3,
      baseIdx + 5,
      baseIdx + 4,
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  cachedCamphorSprigGeom = geom;
  return geom;
}

/**
 * Pre-generates 2 distinct 4-Order Sculptural Wen Zhengming Ancient Dragon Cypress Skeletons (`文徵明《古柏图》拧筋苍柏`):
 *   Order 0: Deeply helically fluted, 6-lobe root-buttressed S-curved twisted ancient cypress trunk (`26 radial × 24 length segs`)
 *            tapering organically to a graceful curving crown peak (`r = 0.032m`, ZERO blunt cylinder pole!)
 *   Order 1: 12 spirally ascending, gnarled curling primary boughs (`苍虬侧枝`) carrying tiered Ming-garden cloud pads
 *   Order 2: ~34 forked secondary `鹿角` dark-ink branchlets tapering to `9mm`, recording 100% branch-locked foliage anchors!
 */
let cachedCypressArchetypes: SculptedGinkgoArchetype[] | null = null;

function appendTwistedCypressTube(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  ctrlPts: ReadonlyArray<THREE.Vector3>,
  rStart: number,
  rEnd: number,
  radialSegs: number,
  lengthSegs: number,
  partId: number,
  twistTurns: number,
  fluteDepth: number,
  rootButtressAmp: number,
  baseAoScale = 1.0,
): { curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3([...ctrlPts], false, 'centripetal', 0.5);
  const baseV = positions.length / 3;

  const tangents: THREE.Vector3[] = [];
  const framesN: THREE.Vector3[] = [];
  const framesB: THREE.Vector3[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    tangents.push(curve.getTangent(i / lengthSegs).normalize());
  }

  const t0 = tangents[0];
  const ref = Math.abs(t0.y) < 0.88 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let curB = new THREE.Vector3().crossVectors(t0, ref).normalize();
  let curN = new THREE.Vector3().crossVectors(curB, t0).normalize();
  framesN.push(curN.clone());
  framesB.push(curB.clone());

  for (let i = 1; i <= lengthSegs; i++) {
    const prevT = tangents[i - 1];
    const nextT = tangents[i];
    const axis = new THREE.Vector3().crossVectors(prevT, nextT);
    if (axis.lengthSq() > 1e-8) {
      axis.normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(prevT.dot(nextT), -1, 1));
      const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
      curN = curN.clone().applyQuaternion(q).normalize();
    }
    curB = new THREE.Vector3().crossVectors(nextT, curN).normalize();
    curN = new THREE.Vector3().crossVectors(curB, nextT).normalize();
    framesN.push(curN);
    framesB.push(curB);
  }

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = curve.getPoint(t);
    const fN = framesN[i];
    const fB = framesB[i];
    const collar = 1.0 + 0.16 * Math.exp(-t * 12.0);
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78)) * collar;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const th = u * Math.PI * 2.0;
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);

      // Physical 3D helical braided Dragon Cypress bark flutes (`拧筋螺旋棱沟`)!
      const spiralPh = th + t * twistTurns * Math.PI * 2.0;
      const fluteWave =
        Math.sin(spiralPh * 6.0 + Math.sin(t * 7.5) * 0.6) * 0.65 +
        Math.cos(spiralPh * 11.0 - t * 4.2) * 0.35;
      const buttress =
        rootButtressAmp > 0.001
          ? 1.0 + rootButtressAmp * Math.pow(Math.max(0, 1.0 - t * 3.1), 1.7) * (0.4 + 0.6 * Math.cos(th * 6.0 + 0.3))
          : 1.0;
      const r = Math.max(0.009, baseR * buttress * (1.0 + fluteDepth * fluteWave * (1.0 - t * 0.35)));

      const nx = fN.x * cosT + fB.x * sinT;
      const ny = fN.y * cosT + fB.y * sinT;
      const nz = fN.z * cosT + fB.z * sinT;

      positions.push(center.x + nx * r, center.y + ny * r, center.z + nz * r);
      normals.push(nx, ny, nz);
      uvs.push(u, t);

      const underShade = ny < 0 ? 1.0 + ny * 0.25 : 1.0;
      const grooveAo = 0.88 + 0.12 * fluteWave;
      const rayAO = THREE.MathUtils.clamp(0.90 * baseAoScale * underShade * grooveAo, 0.30, 1.0);
      // Bake real physical bark ridge convexity/concavity into exactCurv (`color.g`)!
      const exactCurv = THREE.MathUtils.clamp(0.50 + 0.19 * fluteWave, 0.24, 0.76);
      colors.push(rayAO, exactCurv, partId);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = baseV + i * stride + j;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, b, c, a, c, d);
    }
  }

  const tipCenter = curve.getPoint(1.0).addScaledVector(tangents[lengthSegs], rEnd * 1.6);
  const tipIdx = positions.length / 3;
  positions.push(tipCenter.x, tipCenter.y, tipCenter.z);
  normals.push(tangents[lengthSegs].x, tangents[lengthSegs].y, tangents[lengthSegs].z);
  uvs.push(0.5, 1.0);
  colors.push(0.84 * baseAoScale, 0.55, partId);
  const lastRing = baseV + lengthSegs * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastRing + j, lastRing + j + 1, tipIdx);
  }

  return { curve };
}

export function getSculptedCypressArchetypes(): ReadonlyArray<SculptedGinkgoArchetype> {
  if (cachedCypressArchetypes) return cachedCypressArchetypes;

  const variants: SculptedGinkgoArchetype[] = [];
  for (let vIdx = 0; vIdx < 2; vIdx++) {
    const rng = makeBotanicalRng(15410901 + vIdx * 4813);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const anchors: GinkgoBranchAnchor[] = [];

    const sign = vIdx === 0 ? 1.0 : -1.0;
    const trunkPid = 0.24 + vIdx * 0.31;

    // Order 0: Sculptural Wen Zhengming S-curved helical Dragon Cypress trunk (`H = 6.2m`, tapering to `3.2cm` peak!)
    const trunkPts = [
      new THREE.Vector3(0.0, 0.08, 0.0),
      new THREE.Vector3(sign * 0.14, 1.25, -0.06),
      new THREE.Vector3(sign * 0.24, 2.55, 0.10),
      new THREE.Vector3(sign * 0.04, 3.95, 0.05),
      new THREE.Vector3(-sign * 0.12, 5.15, -0.08),
      new THREE.Vector3(-sign * 0.04, 6.18, 0.02),
    ];
    const { curve: trunkCurve } = appendTwistedCypressTube(
      positions,
      normals,
      uvs,
      colors,
      indices,
      trunkPts,
      0.34,
      0.032,
      26,
      24,
      trunkPid,
      1.15 * sign,
      0.115,
      0.24,
      1.0,
    );

    // Crown apex foliage anchors wrapping the slender upper leader so ZERO bare blunt tip ever shows!
    for (const apexT of [0.86, 0.93, 0.99]) {
      const ap = trunkCurve.getPoint(apexT);
      const ad = trunkCurve.getTangent(apexT);
      anchors.push({ pos: ap, dir: ad, shell: 0.92, clusterScale: apexT > 0.96 ? 1.08 : 0.96 });
    }

    // Order 1: 15 Spirally Ascending Gnarled Boughs (`苍虬龙柏侧枝`, Y = 1.35m -> 5.85m) with lush tiered Ming-garden cloud pads!
    const nBoughs = 15;
    const baseAz = vIdx === 0 ? 0.35 : 2.15;
    for (let bi = 0; bi < nBoughs; bi++) {
      const frac = bi / (nBoughs - 1);
      const attachT = 0.21 + frac * 0.72;
      const p0 = trunkCurve.getPoint(attachT);
      const az = baseAz + bi * 2.39996 + (rng() - 0.5) * 0.22;
      const ca = Math.cos(az);
      const sa = Math.sin(az);

      // Authentic lush tiered Suzhou temple Dragon Cypress profile: full sculpted cloud silhouette!
      const tierWave = 0.88 + 0.18 * Math.sin(frac * Math.PI * 3.8);
      const reach = (1.58 * (1.0 - frac * 0.62) + 0.30) * tierWave;
      const rise = 0.62 + (1.0 - frac) * 0.30 + rng() * 0.16;
      const r0 = 0.105 * (1.0 - frac * 0.52) + 0.022;
      const r1 = 0.016;

      const sideX = -sa * (rng() - 0.5) * 0.28;
      const sideZ = ca * (rng() - 0.5) * 0.28;
      // Graceful downward elbow then calligraphic upward sweep (`虬枝反翘`)!
      const p1 = new THREE.Vector3(p0.x + ca * reach * 0.36 + sideX * 0.4, p0.y + rise * 0.14 - 0.08, p0.z + sa * reach * 0.36 + sideZ * 0.4);
      const p2 = new THREE.Vector3(p0.x + ca * reach * 0.72 + sideX, p0.y + rise * 0.58, p0.z + sa * reach * 0.72 + sideZ);
      const p3 = new THREE.Vector3(p0.x + ca * reach, p0.y + rise, p0.z + sa * reach);

      const { curve: bCurve } = appendTwistedCypressTube(
        positions,
        normals,
        uvs,
        colors,
        indices,
        [p0, p1, p2, p3],
        r0,
        r1,
        10,
        7,
        trunkPid,
        0.55 * sign,
        0.075,
        0.0,
        0.92,
      );

      // Mid-bough & terminal cloud-pad foliage anchors
      for (const bt of [0.54, 0.82, 0.98]) {
        const bp = bCurve.getPoint(bt);
        const bd = bCurve.getTangent(bt);
        const sh = THREE.MathUtils.clamp(bt * 0.62 + frac * 0.42, 0.22, 1.0);
        anchors.push({
          pos: bp,
          dir: bd,
          shell: sh,
          clusterScale: (1.08 - frac * 0.26) * (bt > 0.75 ? 1.04 : 0.90),
        });
      }

      // Order 2: 2–3 Forked Secondary Upward Shoots per Primary Bough
      const nSub = frac < 0.75 ? 3 : 2;
      for (let si = 0; si < nSub; si++) {
        const st = si === 0 ? 0.48 : si === 1 ? 0.74 : 0.92;
        const s0 = bCurve.getPoint(st);
        const sAz = az + (si % 2 === 0 ? 1 : -1) * (0.58 + rng() * 0.28);
        const sLen = (0.48 + rng() * 0.24) * (1.0 - frac * 0.40);
        const sRise = 0.28 + rng() * 0.18;
        const s1 = new THREE.Vector3(s0.x + Math.cos(sAz) * sLen * 0.5, s0.y + sRise * 0.35, s0.z + Math.sin(sAz) * sLen * 0.5);
        const s2 = new THREE.Vector3(s0.x + Math.cos(sAz) * sLen, s0.y + sRise, s0.z + Math.sin(sAz) * sLen);
        const { curve: sCurve } = appendTwistedCypressTube(
          positions,
          normals,
          uvs,
          colors,
          indices,
          [s0, s1, s2],
          r0 * 0.42,
          0.009,
          6,
          4,
          trunkPid,
          0.3,
          0.04,
          0.0,
          0.86,
        );
        for (const ft of [0.58, 0.98]) {
          const fp = sCurve.getPoint(ft);
          const fd = sCurve.getTangent(ft);
          const sh = THREE.MathUtils.clamp(0.45 + frac * 0.38 + ft * 0.22, 0.26, 1.0);
          anchors.push({
            pos: fp,
            dir: fd,
            shell: sh,
            clusterScale: (1.02 - frac * 0.22) * (ft > 0.8 ? 1.05 : 0.92),
          });
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    variants.push({ geometry: geom, anchors });
  }

  cachedCypressArchetypes = variants;
  return variants;
}

/**
 * Builds a 10x museum-grade Wu School Gongbi Dragon Cypress Scale-Leaf Cloud-Pad Spray (`文徵明《古柏图》层云攒鳞柏叶簇`):
 * - Forked dark-ink interior woody shoots + 36 delicately tiered `8–13 cm` upward-cupped cypress scale-needle fronds
 *   arranged in graceful Ming-garden cloud layers (`平展微仰柏叶云盖`) with crisp UV scale-needle striations!
 */
function buildCypressTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rng = makeBotanicalRng(44109);

  const p0 = new THREE.Vector3(0, -0.05, -0.05);
  const pM = new THREE.Vector3(0, 0.02, 0.03);
  const pL = new THREE.Vector3(-0.11, 0.07, 0.08);
  const pR = new THREE.Vector3(0.11, 0.07, 0.08);
  const pF = new THREE.Vector3(0, 0.09, 0.14);
  appendTwigSegment(positions, normals, uvs, colors, indices, p0, pM, 0.010, 0.007);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pL, 0.007, 0.004);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pR, 0.007, 0.004);
  appendTwigSegment(positions, normals, uvs, colors, indices, pM, pF, 0.007, 0.004);

  const hubs = [pM, pL, pR, pF];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  for (let i = 0; i < 36; i++) {
    const hub = hubs[i % hubs.length];
    const tier = i % 4;
    const az = i * 2.39996 + (rng() - 0.5) * 0.26;
    // Layered cloud-pad attitude: lower fronds spread gently outward, upper fronds cup gracefully skyward!
    const pitch = -0.06 + tier * 0.24 + (rng() - 0.5) * 0.18;
    const roll = (rng() - 0.5) * 0.62;
    const len = 0.095 + rng() * 0.052;
    const wid = 0.034 + rng() * 0.014;
    const spreadR = 0.03 + (3 - tier) * 0.022;
    const orig = new THREE.Vector3(
      hub.x + Math.cos(az) * spreadR,
      hub.y + (tier - 1.5) * 0.028,
      hub.z + Math.sin(az) * spreadR,
    );

    euler.set(pitch, az, roll, 'YXZ');
    quat.setFromEuler(euler);

    const baseIdx = positions.length / 3;
    const blade: Array<[number, number, number, number, number]> = [
      [0, 0, 0, 0.5, 0.0],
      [-wid * 0.84, 0.014, len * 0.35, 0.0, 0.35],
      [wid * 0.84, 0.014, len * 0.35, 1.0, 0.35],
      [-wid, 0.030, len * 0.72, 0.0, 0.74],
      [wid, 0.030, len * 0.72, 1.0, 0.74],
      [0, 0.048, len, 0.5, 1.0],
    ];
    const selfAO = 0.54 + tier * 0.12 + rng() * 0.09;
    const tone = 0.24 + tier * 0.15 + rng() * 0.34;
    const shell = 0.28 + tier * 0.22 + rng() * 0.10;
    const nVec = new THREE.Vector3(0, 1, 0).applyQuaternion(quat).normalize();

    for (const [bx, by, bz, u, v] of blade) {
      tmp.set(bx, by, bz).applyQuaternion(quat).add(orig);
      positions.push(tmp.x, tmp.y, tmp.z);
      normals.push(nVec.x, nVec.y, nVec.z);
      uvs.push(u, v);
      colors.push(THREE.MathUtils.clamp(selfAO, 0.45, 1.0), THREE.MathUtils.clamp(tone, 0.22, 0.98), THREE.MathUtils.clamp(shell, 0.20, 1.0));
    }

    indices.push(
      baseIdx + 0,
      baseIdx + 1,
      baseIdx + 2,
      baseIdx + 1,
      baseIdx + 3,
      baseIdx + 4,
      baseIdx + 1,
      baseIdx + 4,
      baseIdx + 2,
      baseIdx + 3,
      baseIdx + 5,
      baseIdx + 4,
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a refined carved Jinshan granite octagonal cypress planter (`雕花八角金山石树池`) with stepped plinth,
 * overhanging beveled coping, mossy garden mound, and zero crude dark border artifacts!
 */
function buildCarvedCypressPlanterMesh(
  stoneMat: THREE.ShaderMaterial,
  mossMat: THREE.ShaderMaterial,
): THREE.Group {
  const grp = new THREE.Group();
  const nSides = 8;
  const rMain = 0.98;
  const hMain = 0.34;
  const sideL = 2.0 * rMain * Math.tan(Math.PI / nSides);

  const stoneGeoms: THREE.BufferGeometry[] = [];
  const pushBox = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, yaw: number, ao: number, curv: number, pid: number) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, cz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    g.computeVertexNormals();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    const cnt = g.getAttribute('position').count;
    const col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      col[i * 3] = ao;
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = pid;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    stoneGeoms.push(g);
  };

  for (let k = 0; k < nSides; k++) {
    const ang = (k + 0.5) * ((Math.PI * 2.0) / nSides);
    const yaw = -ang + Math.PI * 0.5;
    const cx = rMain * Math.cos(ang);
    const cz = rMain * Math.sin(ang);
    const pidBase = 0.14 + ((k * 0.6180339) % 0.78);
    // Stepped bottom plinth base (`地栿石脚`)
    pushBox(cx * 1.03, 0.055, cz * 1.03, sideL + 0.08, 0.11, 0.24, yaw, 0.84, 0.58, pidBase);
    // Main carved wall ashlar block
    pushBox(cx, 0.20, cz, sideL + 0.04, 0.20, 0.20, yaw, 0.90, 0.56, 0.14 + (((k + 3) * 0.6180339) % 0.78));
    // Raised recessed relief frame tablet on each octagonal panel face
    pushBox(cx * 1.08, 0.20, cz * 1.08, sideL * 0.68, 0.11, 0.04, yaw, 0.93, 0.62, 0.14 + (((k + 5) * 0.6180339) % 0.78));
    // Overhanging beveled top coping cornice (`压顶条石`)
    pushBox(cx * 1.01, hMain + 0.04, cz * 1.01, sideL + 0.10, 0.085, 0.28, yaw, 0.95, 0.63, 0.14 + (((k + 7) * 0.6180339) % 0.78));
  }

  // Merge stone planter blocks
  const totalV = stoneGeoms.reduce((acc, g) => acc + g.getAttribute('position').count, 0);
  const posArr = new Float32Array(totalV * 3);
  const nrmArr = new Float32Array(totalV * 3);
  const colArr = new Float32Array(totalV * 3);
  let off = 0;
  for (const g of stoneGeoms) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    const c = g.getAttribute('color') as THREE.BufferAttribute;
    posArr.set(p.array as Float32Array, off);
    nrmArr.set(n.array as Float32Array, off);
    colArr.set(c.array as Float32Array, off);
    off += p.count * 3;
    g.dispose();
  }
  const mergedStone = new THREE.BufferGeometry();
  mergedStone.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  mergedStone.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
  mergedStone.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const stoneMesh = new THREE.Mesh(mergedStone, stoneMat);
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  grp.add(stoneMesh);

  // Gently domed mossy garden soil bed (`青苔土丘`) inside the octagonal planter
  const mossGeom = new THREE.CylinderGeometry(0.86, 0.94, 0.24, 16);
  const mPos = mossGeom.getAttribute('position');
  const mCol = new Float32Array(mPos.count * 3);
  for (let i = 0; i < mPos.count; i++) {
    const r = Math.hypot(mPos.getX(i), mPos.getZ(i));
    if (mPos.getY(i) > 0.05) {
      mPos.setY(i, mPos.getY(i) + Math.max(0, 0.10 * (1.0 - r / 0.94)));
    }
    mCol[i * 3] = 0.84;
    mCol[i * 3 + 1] = 0.50;
    mCol[i * 3 + 2] = 0.32;
  }
  mossGeom.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  mossGeom.computeVertexNormals();
  const mossMesh = new THREE.Mesh(mossGeom, mossMat);
  mossMesh.position.y = 0.16;
  mossMesh.receiveShadow = true;
  grp.add(mossMesh);

  return grp;
}

/**
 * Constructs all 18 GIS Century-Old Ginkgos (with 4-Order Sculptural `鹿角枝` Skeletons + Carved Stone Tree Wells),
 * 2 GIS Twin Dragon Cypresses, 1,500+ fallen golden leaves, and 72 gently drifting autumn leaves!
 */
export async function buildWumenFoliageSystem(scene: THREE.Scene): Promise<FoliageSystemResult> {
  const loader = new GLTFLoader();
  const [ginkgoTrunkGltf, cypressTrunkGltf] = await Promise.all([
    loader.loadAsync('./assets/models/ginkgo_trunk.glb'),
    loader.loadAsync('./assets/models/cypress_trunk.glb'),
  ]);

  const root = new THREE.Group();
  root.name = 'WumenBotanicalFoliage';

  const ginkgoBarkMat = createWumenArchMaterial({
    color: '#A5927C',
    surfaceType: ARCH_SURFACE.GINKGO_BARK_WHITEWASH,
    inkAffinity: 0.74,
    washScale: 0.20,
    washStrength: 0.16,
    wetEdgeStrength: 0.24,
    paperBleed: 0.16,
    whitewashHeight: 1.38,
    microNormalStrength: 0.30,
  });

  const cypressBarkMat = createWumenArchMaterial({
    color: '#8E7863',
    surfaceType: ARCH_SURFACE.CYPRESS_BARK,
    inkAffinity: 0.62,
    washScale: 0.22,
    washStrength: 0.15,
    wetEdgeStrength: 0.22,
    paperBleed: 0.14,
    whitewashHeight: -10.0,
    microNormalStrength: 0.34,
  });

  const treeWellStoneMat = createWumenArchMaterial({
    color: '#E6DEC9',
    surfaceType: ARCH_SURFACE.ASHLAR_STONE,
    inkAffinity: 0.80,
    washScale: 0.11,
    washStrength: 0.14,
    wetEdgeStrength: 0.24,
    paperBleed: 0.25,
    microNormalStrength: 0.24,
  });

  const treeWellMossMat = createWumenArchMaterial({
    color: '#5A7352',
    surfaceType: ARCH_SURFACE.LAWN_MINERAL,
    inkAffinity: 0.26,
    washScale: 0.22,
    washStrength: 0.18,
    wetEdgeStrength: 0.18,
    paperBleed: 0.16,
    microNormalStrength: 0.18,
  });

  // Extract ONLY the carved octagonal stone tree-well base (`GinkgoTreeWell_Stone`) from `ginkgo_trunk.glb`!
  const treeWellProto = ginkgoTrunkGltf.scene.getObjectByName('GinkgoTreeWell_Stone');

  const applyTrunkMaterials = (obj: THREE.Object3D, barkMat: THREE.ShaderMaterial) => {
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const applyOne = (m: THREE.Material) => {
        if (m.name.includes('Moss')) return treeWellMossMat;
        if (m.name.includes('Stone')) return treeWellStoneMat;
        return barkMat;
      };
      if (Array.isArray(child.material)) {
        child.material = child.material.map(applyOne);
      } else if (child.material) {
        child.material = applyOne(child.material);
      }
    });
  };

  // =========================================================================
  // 1. ALL 18 GIS CENTURY-OLD GINKGOS (4-ORDER SCULPTURAL `鹿角枝` + ROSETTE FAN LEAVES!)
  // =========================================================================
  const archetypes = getSculptedGinkgoArchetypes();
  const rng = makeBotanicalRng(18890901);
  const ginkgoMatrices: THREE.Matrix4[] = [];
  const ginkgoColors: THREE.Color[] = [];
  const fallenMatrices: THREE.Matrix4[] = [];
  const fallenColors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();

  for (let ti = 0; ti < GIS_TRUTH.trees.ginkgos.length; ti++) {
    const tree: GisTreeEntry = GIS_TRUTH.trees.ginkgos[ti];
    const [tx, tz] = tree.pos_campus_m;
    const arch = archetypes[ti % archetypes.length];

    const hScale = tree.height_m / 9.5;
    const rScale = Math.max(0.84, Math.min(1.26, tree.canopyRadius_m / 4.2));
    const trunkRotY = rng() * Math.PI * 2.0;

    // 4-Order Sculptural Wu School Trunk & Staghorn Branch Skeleton
    const skeletonMesh = new THREE.Mesh(arch.geometry, ginkgoBarkMat);
    skeletonMesh.name = `AncientGinkgoSkeleton_${ti}`;
    skeletonMesh.castShadow = true;
    skeletonMesh.receiveShadow = true;
    skeletonMesh.position.set(tx, 0.0, tz);
    skeletonMesh.rotation.set(0, trunkRotY, 0);
    skeletonMesh.scale.set(rScale, hScale, rScale);
    root.add(skeletonMesh);

    // Carved Ashlar Stone Tree Well around trunk base
    if (treeWellProto) {
      const wellClone = treeWellProto.clone(true);
      applyTrunkMaterials(wellClone, ginkgoBarkMat);
      wellClone.position.set(tx, 0.0, tz);
      wellClone.rotation.set(0, trunkRotY, 0);
      wellClone.scale.set(rScale, 1.0, rScale);
      root.add(wellClone);
    }

    appendBranchLockedGinkgoCrown(
      arch,
      new THREE.Vector3(tx, 0.0, tz),
      trunkRotY,
      rScale,
      hScale,
      rng,
      ginkgoMatrices,
      ginkgoColors,
    );

    // Scatter 85 real 3D fallen golden ginkgo leaves around each ancient tree!
    for (let f = 0; f < 85; f++) {
      const ang = rng() * Math.PI * 2.0;
      const dist = 1.15 + Math.pow(rng(), 0.72) * (tree.canopyRadius_m * 1.12);
      const fx = tx + Math.cos(ang) * dist;
      const fz = tz + Math.sin(ang) * dist;
      if (fz >= 29.3 && Math.hypot(fx, fz - 30.0) < 12.75) continue;
      if (Math.abs(fx) < 8.6 && fz <= 0.2 && fz >= -29.0) continue;

      const groundY = getCentralForecourtSurfaceY(fx, fz);
      dummy.position.set(fx, groundY + 0.02 + rng() * 0.015, fz);
      dummy.rotation.set((rng() - 0.5) * 0.24, rng() * Math.PI * 2.0, (rng() - 0.5) * 0.24);
      const ls = 0.88 + rng() * 0.52;
      dummy.scale.set(ls, ls, ls);
      dummy.updateMatrix();
      fallenMatrices.push(dummy.matrix.clone());
      fallenColors.push(new THREE.Color(0.92, 0.40 + rng() * 0.52, 0.72 + rng() * 0.24));
    }
  }

  const ginkgoSprigGeom = getFineGinkgoRosetteSprigGeometry();
  const ginkgoMat = createWumenBotanicalMaterial(BOTANICAL_KIND.GINKGO_SPRIG);
  const ginkgoInst = new THREE.InstancedMesh(ginkgoSprigGeom, ginkgoMat, ginkgoMatrices.length);
  ginkgoInst.name = 'Ginkgo3DSprigs_Instanced';
  ginkgoInst.castShadow = true;
  ginkgoInst.receiveShadow = true;
  for (let i = 0; i < ginkgoMatrices.length; i++) {
    ginkgoInst.setMatrixAt(i, ginkgoMatrices[i]);
    ginkgoInst.setColorAt(i, ginkgoColors[i]);
  }
  ginkgoInst.instanceMatrix.needsUpdate = true;
  if (ginkgoInst.instanceColor) ginkgoInst.instanceColor.needsUpdate = true;
  root.add(ginkgoInst);

  // =========================================================================
  // 2. TWIN DRAGON CYPRESSES (双圆柏 — 10x SCULPTURAL WEN ZHENGMING `拧筋古柏` + BRANCH-LOCKED CLOUD PADS!)
  // =========================================================================
  const cypressArchetypes = getSculptedCypressArchetypes();
  const cypressMatrices: THREE.Matrix4[] = [];
  const cypressColors: THREE.Color[] = [];
  const planterProto = buildCarvedCypressPlanterMesh(treeWellStoneMat, treeWellMossMat);
  void cypressTrunkGltf;

  for (let ci = 0; ci < GIS_TRUTH.trees.cypresses.length; ci++) {
    const cyp = GIS_TRUTH.trees.cypresses[ci];
    const [cx, cz] = cyp.pos_campus_m;
    const arch = cypressArchetypes[ci % cypressArchetypes.length];
    const hScale = cyp.height_m / 6.2;
    const rScale = Math.max(0.92, cyp.canopyRadius_m / 2.2);
    const rotY = ci === 0 ? 0.28 : -0.44;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);

    // Sculpted Helical Twisted Dragon Cypress Skeleton (ZERO smooth clay cone!)
    const trunkMesh = new THREE.Mesh(arch.geometry, cypressBarkMat);
    trunkMesh.name = `DragonCypressSkeleton_${ci}`;
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    trunkMesh.position.set(cx, 0.0, cz);
    trunkMesh.rotation.set(0, rotY, 0);
    trunkMesh.scale.set(rScale, hScale, rScale);
    root.add(trunkMesh);

    // Carved Jinshan Granite Octagonal Planter with Mossy Soil Mound
    const planterClone = planterProto.clone(true);
    planterClone.position.set(cx, 0.0, cz);
    planterClone.rotation.set(0, Math.PI / 8.0, 0);
    root.add(planterClone);

    // Scatter a few poetic fallen golden ginkgo leaves resting on the cypress planter rim & mossy soil!
    for (let fl = 0; fl < 14; fl++) {
      const a = rng() * Math.PI * 2.0;
      const onRim = fl < 6;
      const dist = onRim ? 0.92 + (rng() - 0.5) * 0.14 : 0.42 + rng() * 0.42;
      dummy.position.set(cx + Math.cos(a) * dist, onRim ? 0.432 : 0.32 + rng() * 0.03, cz + Math.sin(a) * dist);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2.0, (rng() - 0.5) * 0.25);
      dummy.scale.setScalar(0.85 + rng() * 0.35);
      dummy.updateMatrix();
      fallenMatrices.push(dummy.matrix.clone());
      fallenColors.push(new THREE.Color(0.94, 0.56 + rng() * 0.38, 0.85));
    }

    // 100% Branch-Locked Layered Cloud-Pad Cypress Scale-Leaf Sprays (`层云攒鳞柏叶盖`, ~440 sprays per ancient cypress!)
    for (let ai = 0; ai < arch.anchors.length; ai++) {
      const anc = arch.anchors[ai];
      const sx = anc.pos.x * rScale;
      const sy = anc.pos.y * hScale;
      const sz = anc.pos.z * rScale;
      const wx = cx + sx * cosY + sz * sinY;
      const wy = sy;
      const wz = cz - sx * sinY + sz * cosY;

      const dx = anc.dir.x * cosY + anc.dir.z * sinY;
      const dz = -anc.dir.x * sinY + anc.dir.z * cosY;
      const baseYaw = Math.atan2(dx, dz);

      const nCluster = anc.clusterScale > 0.94 ? 5 : 4;
      for (let c = 0; c < nCluster; c++) {
        const spreadR = 0.06 + c * 0.10 + rng() * 0.08;
        const th = baseYaw + (c - 1.5) * 1.32 + (rng() - 0.5) * 0.62;
        const ox = Math.sin(th) * spreadR;
        const oy = (c === 0 ? 0.09 : c === 1 ? 0.03 : c === 2 ? -0.02 : -0.07) + (rng() - 0.5) * 0.09;
        const oz = Math.cos(th) * spreadR;

        dummy.position.set(wx + ox, wy + oy, wz + oz);
        dummy.rotation.set(-0.06 + (rng() - 0.5) * 0.38, th + (rng() - 0.5) * 0.85, (rng() - 0.5) * 0.44, 'YXZ');
        const sc = (1.05 + rng() * 0.38) * anc.clusterScale;
        dummy.scale.set(sc * 1.14, sc * 0.98, sc * 1.14);
        dummy.updateMatrix();
        cypressMatrices.push(dummy.matrix.clone());

        const shell = THREE.MathUtils.clamp(anc.shell + (c === 0 ? 0.14 : -0.06) + (rng() - 0.5) * 0.10, 0.12, 1.0);
        const tone = THREE.MathUtils.clamp(0.24 + shell * 0.48 + (rng() - 0.5) * 0.24, 0.20, 0.96);
        const selfAO = THREE.MathUtils.clamp(0.52 + shell * 0.46, 0.44, 1.0);
        cypressColors.push(new THREE.Color(selfAO, tone, shell));
      }
    }
  }

  const cypressTuftGeom = buildCypressTuftGeometry();
  const cypressMat = createWumenBotanicalMaterial(BOTANICAL_KIND.CYPRESS_TUFT);
  const cypressInst = new THREE.InstancedMesh(cypressTuftGeom, cypressMat, cypressMatrices.length);
  cypressInst.name = 'Cypress3DTufts_Instanced';
  cypressInst.castShadow = true;
  cypressInst.receiveShadow = true;
  for (let i = 0; i < cypressMatrices.length; i++) {
    cypressInst.setMatrixAt(i, cypressMatrices[i]);
    cypressInst.setColorAt(i, cypressColors[i]);
  }
  cypressInst.instanceMatrix.needsUpdate = true;
  if (cypressInst.instanceColor) cypressInst.instanceColor.needsUpdate = true;
  root.add(cypressInst);

  // =========================================================================
  // 3. FALLEN GOLDEN GINKGO LEAVES (落叶飘金) + DRIFTING AUTUMN AIR LEAVES
  // =========================================================================
  const singleLeafGeom = getSingleGinkgoLeafGeometry();
  const fallenInst = new THREE.InstancedMesh(singleLeafGeom, ginkgoMat, fallenMatrices.length);
  fallenInst.name = 'FallenGinkgoLeaves_Instanced';
  fallenInst.castShadow = false;
  fallenInst.receiveShadow = true;
  for (let i = 0; i < fallenMatrices.length; i++) {
    fallenInst.setMatrixAt(i, fallenMatrices[i]);
    fallenInst.setColorAt(i, fallenColors[i]);
  }
  fallenInst.instanceMatrix.needsUpdate = true;
  if (fallenInst.instanceColor) fallenInst.instanceColor.needsUpdate = true;
  root.add(fallenInst);

  interface DriftSpec {
    baseX: number;
    baseZ: number;
    phase: number;
    speed: number;
    swayR: number;
    maxY: number;
    scale: number;
  }
  const driftSpecs: DriftSpec[] = [];
  const driftInst = new THREE.InstancedMesh(singleLeafGeom, ginkgoMat, 88);
  driftInst.name = 'DriftingGinkgoLeaves_Instanced';
  driftInst.castShadow = false;
  driftInst.frustumCulled = false;

  for (let i = 0; i < 88; i++) {
    // Include drifting autumn ginkgo leaves in `长元学斋` Open East Courtyard (`i >= 68`) as well as main courtyard!
    const inXuezai = i >= 68;
    driftSpecs.push({
      baseX: inXuezai ? -54.0 + rng() * 20.0 : (rng() - 0.5) * 44.0,
      baseZ: inXuezai ? 38.5 + rng() * 11.0 : -12.0 + rng() * 56.0,
      phase: rng() * Math.PI * 2.0,
      speed: 0.30 + rng() * 0.28,
      swayR: 1.5 + rng() * 2.2,
      maxY: 6.2 + rng() * 5.2,
      scale: 0.92 + rng() * 0.42,
    });
    driftInst.setColorAt(i, new THREE.Color(0.96, 0.62 + rng() * 0.34, 0.92));
  }
  if (driftInst.instanceColor) driftInst.instanceColor.needsUpdate = true;
  root.add(driftInst);

  const update = (elapsedTime: number) => {
    for (let i = 0; i < driftSpecs.length; i++) {
      const sp = driftSpecs[i];
      const cycle = (((elapsedTime * sp.speed + sp.phase) % sp.maxY) + sp.maxY) % sp.maxY;
      const y = sp.maxY - cycle + 0.35;
      const t = elapsedTime * 0.85 + sp.phase;
      dummy.position.set(
        sp.baseX + Math.sin(t) * sp.swayR + Math.cos(t * 0.43) * 0.9,
        y,
        sp.baseZ + Math.cos(t * 0.78) * sp.swayR * 0.75,
      );
      dummy.rotation.set(Math.sin(t * 1.7) * 0.95, t * 1.15, Math.cos(t * 1.4) * 0.85);
      dummy.scale.setScalar(sp.scale);
      dummy.updateMatrix();
      driftInst.setMatrixAt(i, dummy.matrix);
    }
    driftInst.instanceMatrix.needsUpdate = true;
  };
  update(1.4);

  scene.add(root);

  return {
    root,
    ginkgoSprigCount: ginkgoMatrices.length,
    cypressTuftCount: cypressMatrices.length,
    fallenLeafCount: fallenMatrices.length,
    driftingLeafCount: driftSpecs.length,
    update,
  };
}
