import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GIS_TRUTH } from '@/data/gisTruth';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';
import { BOTANICAL_KIND, createWumenBotanicalMaterial } from '@/rendering/wumenBotanicalMaterial';
import { getFineCamphorSprigGeometry, makeBotanicalRng } from '@/world/wumenFoliageSystem';

type RingBucket =
  | 'plasterGusu'
  | 'roofSlate'
  | 'ridgeLime'
  | 'graniteStone'
  | 'laneStone'
  | 'timberChestnut'
  | 'darkMetal'
  | 'courtCeladon'
  | 'trackTerracotta'
  | 'lineSilk'
  | 'hoopVermilion'
  | 'shrubGreen';

type RingPalette = Record<RingBucket, THREE.ShaderMaterial>;

class GusuRingBuilder {
  private readonly buckets: Record<RingBucket, THREE.BufferGeometry[]> = {
    plasterGusu: [],
    roofSlate: [],
    ridgeLime: [],
    graniteStone: [],
    laneStone: [],
    timberChestnut: [],
    darkMetal: [],
    courtCeladon: [],
    trackTerracotta: [],
    lineSilk: [],
    hoopVermilion: [],
    shrubGreen: [],
  };

  private seed = 8100;

  public nextPid(): number {
    this.seed += 1;
    return 0.08 + ((this.seed * 0.618033988749895) % 0.86);
  }

  public push(
    bucket: RingBucket,
    geom: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    baseAo = 0.91,
    curv = 0.56,
    pid?: number,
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
      if (py < 0.75) ao *= THREE.MathUtils.lerp(0.84, 1.0, THREE.MathUtils.clamp(py / 0.75, 0, 1));

      col[i * 3] = THREE.MathUtils.clamp(ao, 0.24, 1.0);
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = partId;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.buckets[bucket].push(g);
  }

  public addBox(
    bucket: RingBucket,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    yaw = 0,
    ao = 0.91,
    curv = 0.56,
    pid?: number,
    pitchX = 0,
    rollZ = 0,
  ): void {
    const geom = new THREE.BoxGeometry(sx, sy, sz);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchX, yaw, rollZ, 'YXZ'));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public addFlatQuadXZ(
    bucket: RingBucket,
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    p3: [number, number],
    yTop: number,
    ao = 0.95,
    curv = 0.50,
    pid?: number,
  ): void {
    const cr = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const pts = cr < 0 ? [p0, p1, p2, p3] : [p0, p3, p2, p1];
    const arr = new Float32Array([
      pts[0][0], yTop, pts[0][1],
      pts[1][0], yTop, pts[1][1],
      pts[2][0], yTop, pts[2][1],
      pts[0][0], yTop, pts[0][1],
      pts[2][0], yTop, pts[2][1],
      pts[3][0], yTop, pts[3][1],
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.push(bucket, g, new THREE.Matrix4(), ao, curv, pid);
    g.dispose();
  }

  /**
   * Builds an authentic Traditional Suzhou `粉墙黛瓦` Pitched-Roof Courtyard House (`真双坡小青瓦屋面 + 粉灰正脊 + 素白封火山墙`)!
   * Because roof slopes have real inclined normals (`worldN.xz != 0`), they automatically activate
   * `wumenWatercolorMaterials.ts` 48m `fwidth()` antialiased Suzhou clay-tile ribbing (`界画小青瓦瓦垄`)!
   */
  public addGusuPitchedHouse(
    cx: number,
    cz: number,
    w: number,
    d: number,
    eaveH: number,
    yaw = 0,
    withWindows = false,
  ): void {
    const wallPid = this.nextPid();
    const ridgeAlongLocalX = w >= d;
    const span = ridgeAlongLocalX ? w : d;
    const depth = ridgeAlongLocalX ? d : w;
    const localYaw = ridgeAlongLocalX ? yaw : yaw + Math.PI * 0.5;

    // Bluestone plinth + clam-shell whitewashed plaster body
    this.addBox('graniteStone', cx, 0.20, cz, span + 0.14, 0.40, depth + 0.14, localYaw, 0.86, 0.58);
    this.addBox('plasterGusu', cx, 0.40 + (eaveH - 0.40) * 0.5, cz, span, eaveH - 0.40, depth, localYaw, 0.92, 0.54, wallPid);

    // Gable triangle infill prism
    const rise = Math.min(2.35, Math.max(0.95, depth * 0.24));
    const shape = new THREE.Shape();
    shape.moveTo(-depth * 0.5, 0);
    shape.lineTo(depth * 0.5, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const gGeom = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false });
    gGeom.translate(0, 0, -span * 0.5);
    const qG = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, localYaw + Math.PI * 0.5, 0));
    const mG = new THREE.Matrix4().compose(new THREE.Vector3(cx, eaveH, cz), qG, new THREE.Vector3(1, 1, 1));
    this.push('plasterGusu', gGeom, mG, 0.92, 0.54, wallPid);
    gGeom.dispose();

    // True inclined double-pitched clay-tile roof slopes + lime ridge + flush Suzhou white gable caps!
    const halfD = depth * 0.5 + 0.36;
    const slopeLen = Math.hypot(halfD, rise);
    const slopeAng = Math.atan2(rise, halfD);
    const cosY = Math.cos(localYaw);
    const sinY = Math.sin(localYaw);

    for (const sgn of [-1, 1]) {
      const offPerp = sgn * (halfD * 0.5);
      const rx = cx + offPerp * sinY;
      const rz = cz + offPerp * cosY;
      this.addBox('roofSlate', rx, eaveH + rise * 0.5 + 0.04, rz, span + 0.56, 0.14, slopeLen, localYaw, 0.90, 0.58, undefined, sgn * slopeAng, 0);
      // Gable firewall coping verge (`封火山墙压边`)
      for (const endSgn of [-1, 1]) {
        const offSpan = endSgn * (span * 0.5 - 0.11);
        const gx = rx + offSpan * cosY;
        const gz = rz - offSpan * sinY;
        this.addBox('plasterGusu', gx, eaveH + rise * 0.5 + 0.11, gz, 0.24, 0.20, slopeLen + 0.04, localYaw, 0.95, 0.56, wallPid, sgn * slopeAng, 0);
        this.addBox('roofSlate', gx, eaveH + rise * 0.5 + 0.22, gz, 0.30, 0.06, slopeLen + 0.08, localYaw, 0.92, 0.62, undefined, sgn * slopeAng, 0);
      }
    }
    this.addBox('ridgeLime', cx, eaveH + rise + 0.10, cz, span + 0.60, 0.20, 0.26, localYaw, 0.93, 0.62);

    // Optional warm chestnut lattice windows on prominent near-campus Pingjiang & Zhuchang facades!
    if (withWindows && span >= 6.5) {
      const nW = Math.min(4, Math.max(2, Math.round(span / 4.2)));
      for (let k = 0; k < nW; k++) {
        const uOff = -span * 0.36 + (nW > 1 ? (k / (nW - 1)) * (span * 0.72) : 0);
        for (const sgn of [-1, 1]) {
          const perp = sgn * (depth * 0.5 + 0.03);
          const wx = cx + uOff * cosY + perp * sinY;
          const wz = cz - uOff * sinY + perp * cosY;
          this.addBox('timberChestnut', wx, eaveH * 0.62, wz, 1.32, 1.24, 0.08, localYaw, 0.86, 0.60);
          this.addBox('darkMetal', wx, eaveH * 0.62, wz + sgn * 0.02 * cosY, 1.12, 1.06, 0.05, localYaw, 0.80, 0.55);
        }
      }
    }
  }

  /**
   * Builds a classic Jiangnan Single-Span Arched Granite Footbridge (`姑苏平江河石拱小桥`) spanning directly from West Bank to Pingjiang Rd!
   */
  public addPingjiangStoneArchBridge(xWestBank: number, xEastBank: number, zCenter: number, deckWidth = 3.5): void {
    const span = Math.max(6.8, xEastBank - xWestBank + 1.1);
    const cx = 0.5 * (xWestBank + xEastBank);
    const nSegs = 10;
    const dx = span / nSegs;
    const archRise = 1.02;

    for (let i = 0; i < nSegs; i++) {
      const u0 = (i / nSegs) * 2 - 1;
      const u1 = ((i + 1) / nSegs) * 2 - 1;
      const um = 0.5 * (u0 + u1);
      const xm = cx + um * (span * 0.5);
      const yDeck = 0.28 + archRise * (1.0 - um * um);
      const pitchZ = Math.atan2(archRise * ((1 - u1 * u1) - (1 - u0 * u0)), dx);

      this.addBox('graniteStone', xm, yDeck, zCenter, dx + 0.06, 0.24, deckWidth, 0, 0.92, 0.58, undefined, 0, pitchZ);
      // Carved stone balustrades on North & South rims of bridge
      for (const sgnZ of [-1, 1]) {
        const bz = zCenter + sgnZ * (deckWidth * 0.5 - 0.14);
        this.addBox('graniteStone', xm, yDeck + 0.36, bz, dx - 0.02, 0.46, 0.12, 0, 0.91, 0.57, undefined, 0, pitchZ);
        this.addBox('ridgeLime', xm, yDeck + 0.64, bz, dx + 0.04, 0.10, 0.20, 0, 0.95, 0.63, undefined, 0, pitchZ);
      }
      if (i === 0 || i === 3 || i === 6 || i === nSegs - 1) {
        for (const sgnZ of [-1, 1]) {
          const bz = zCenter + sgnZ * (deckWidth * 0.5 - 0.14);
          this.addBox('ridgeLime', xm, yDeck + 0.46, bz, 0.22, 0.84, 0.22, 0, 0.94, 0.62);
        }
      }
    }
  }

  public finalize(palette: RingPalette): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ZoneC_WestSports_And_PingjiangZhuchangRing';
    (Object.keys(this.buckets) as RingBucket[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, palette[key]);
      mesh.name = `ZoneC_${key}`;
      mesh.castShadow = key !== 'lineSilk' && key !== 'courtCeladon' && key !== 'trackTerracotta';
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
}

export interface PingjiangBankSample {
  readonly z: number;
  readonly xWest: number;
  readonly xEast: number;
}

/**
 * Shared exact Pingjiang River dual-bank helper (derived 100% from read-only `GIS_TRUTH` closed 2-bank loop,
 * shared identically with `campusMapOverlay.ts` per Real-World Metric Ruler Rule!).
 */
export function getTruePingjiangRiverBanks(): ReadonlyArray<PingjiangBankSample> {
  const waterways = (GIS_TRUTH as unknown as {
    surroundingContext: { waterways: ReadonlyArray<{ name?: string; bankRuns_campus_m: ReadonlyArray<ReadonlyArray<readonly [number, number]>> }> };
  }).surroundingContext.waterways;
  const pj = waterways.find((w) => (w.name ?? '').includes('平江河'));
  const r0 = pj?.bankRuns_campus_m?.[0] ?? [];
  if (r0.length < 10) return [];

  let idxTurn = 0;
  let maxZ = -1e9;
  for (let i = 0; i < r0.length; i++) {
    if (r0[i][1] > maxZ) {
      maxZ = r0[i][1];
      idxTurn = i;
    }
  }
  const wRaw = [...r0.slice(0, idxTurn + 1)].sort((a, b) => a[1] - b[1]);
  const eRaw = [...r0.slice(idxTurn + 1)].sort((a, b) => a[1] - b[1]);

  const interpX = (pts: ReadonlyArray<readonly [number, number]>, z: number): number => {
    if (z <= pts[0][1]) return pts[0][0];
    if (z >= pts[pts.length - 1][1]) return pts[pts.length - 1][0];
    for (let i = 0; i < pts.length - 1; i++) {
      const zA = pts[i][1], zB = pts[i + 1][1];
      if (z >= zA && z <= zB) {
        const t = (z - zA) / Math.max(1e-5, zB - zA);
        return pts[i][0] + t * (pts[i + 1][0] - pts[i][0]);
      }
    }
    return pts[0][0];
  };

  const samples: PingjiangBankSample[] = [];
  for (let z = -190; z <= 116; z += 4) {
    const xW = interpX(wRaw, z);
    const xE = Math.max(xW + 7.2, interpX(eRaw, z));
    samples.push({ z, xWest: xW, xEast: xE });
  }
  return samples;
}

export function buildWestSportsAndGusuRing(scene: THREE.Scene): THREE.Group {
  const palette: RingPalette = {
    plasterGusu: createWumenArchMaterial({
      color: '#F2ECE0',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.68,
      washScale: 0.095,
      washStrength: 0.13,
      wetEdgeStrength: 0.20,
      paperBleed: 0.26,
      microNormalStrength: 0.13,
    }),
    roofSlate: createWumenArchMaterial({
      color: '#465A67',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.72,
      washScale: 0.085,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.20,
      microNormalStrength: 0.21,
    }),
    ridgeLime: createWumenArchMaterial({
      color: '#D7CFC0',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.80,
      washScale: 0.12,
      washStrength: 0.12,
      wetEdgeStrength: 0.22,
      paperBleed: 0.25,
      microNormalStrength: 0.18,
    }),
    graniteStone: createWumenArchMaterial({
      color: '#CBCBC3',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.74,
      washScale: 0.11,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.18,
      microNormalStrength: 0.22,
    }),
    laneStone: createWumenArchMaterial({
      color: '#DFD6C5',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.36,
      washScale: 0.055,
      washStrength: 0.12,
      wetEdgeStrength: 0.14,
      paperBleed: 0.28,
      microNormalStrength: 0.16,
    }),
    timberChestnut: createWumenArchMaterial({
      color: '#7E4838',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.76,
      washScale: 0.16,
      washStrength: 0.15,
      wetEdgeStrength: 0.22,
      paperBleed: 0.15,
      microNormalStrength: 0.20,
    }),
    darkMetal: createWumenArchMaterial({
      color: '#2A3338',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.84,
      washScale: 0.22,
      washStrength: 0.10,
      wetEdgeStrength: 0.20,
      paperBleed: 0.06,
      microNormalStrength: 0.08,
    }),
    courtCeladon: createWumenArchMaterial({
      color: '#638A83',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.26,
      washScale: 0.075,
      washStrength: 0.13,
      wetEdgeStrength: 0.14,
      paperBleed: 0.18,
      microNormalStrength: 0.10,
    }),
    trackTerracotta: createWumenArchMaterial({
      color: '#B8775B',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.28,
      washScale: 0.065,
      washStrength: 0.12,
      wetEdgeStrength: 0.14,
      paperBleed: 0.20,
      microNormalStrength: 0.10,
    }),
    lineSilk: createWumenArchMaterial({
      color: '#F3ECE0',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.0,
      washScale: 0.20,
      washStrength: 0.06,
      wetEdgeStrength: 0.04,
      paperBleed: 0.35,
      microNormalStrength: 0.02,
    }),
    hoopVermilion: createWumenArchMaterial({
      color: '#B8432E',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.68,
      washScale: 0.25,
      washStrength: 0.10,
      wetEdgeStrength: 0.16,
      paperBleed: 0.10,
      microNormalStrength: 0.06,
    }),
    shrubGreen: createWumenArchMaterial({
      color: '#4F7758',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.34,
      washScale: 0.18,
      washStrength: 0.22,
      wetEdgeStrength: 0.22,
      paperBleed: 0.15,
      microNormalStrength: 0.18,
    }),
  };

  const rb = new GusuRingBuilder();
  const riversideTrees: Array<[number, number, number]> = []; // [x, z, h]

  // =========================================================================
  // 1. ZONE C-3: WEST SPORTS COMPLEX — 6-LANE RUNNING TRACK LINES, TWO-TONE 2x2 BASKETBALL COURTS & GRADUATION STAGE!
  // =========================================================================
  const gis = GIS_TRUTH as unknown as {
    campusBoundary: { polygon_campus_m: ReadonlyArray<readonly [number, number]> };
    campusFeatures: {
      running_track: {
        outer_polygon_campus_m: ReadonlyArray<readonly [number, number]>;
        inner_polygon_campus_m: ReadonlyArray<readonly [number, number]>;
      };
    };
    osmBasketballCourts: ReadonlyArray<{ polygon_campus_m: ReadonlyArray<readonly [number, number]> }>;
    surroundingContext: {
      buildings: ReadonlyArray<{ polygon_campus_m: ReadonlyArray<readonly [number, number]> }>;
    };
  };

  // 1A. Running Track Concentric Silk-White Lane Markings + Jinshan Granite Inner Curb!
  const rtOut = gis.campusFeatures.running_track.outer_polygon_campus_m;
  const rtIn = gis.campusFeatures.running_track.inner_polygon_campus_m;
  const nRt = Math.min(rtOut.length, rtIn.length) - 1;
  const laneFracs = [0.03, 0.22, 0.41, 0.60, 0.79, 0.97];

  for (let i = 0; i < nRt; i++) {
    const [ox0, oz0] = rtOut[i];
    const [ox1, oz1] = rtOut[i + 1];
    const [ix0, iz0] = rtIn[i];
    const [ix1, iz1] = rtIn[i + 1];

    // Inner Jinshan granite track drainage curb
    const cmx = 0.5 * (ix0 + ix1);
    const cmz = 0.5 * (iz0 + iz1);
    const cLen = Math.hypot(ix1 - ix0, iz1 - iz0);
    if (cLen > 0.15) {
      const cYaw = Math.atan2(-(iz1 - iz0), ix1 - ix0);
      rb.addBox('graniteStone', cmx, 0.025, cmz, cLen + 0.05, 0.05, 0.22, cYaw, 0.92, 0.60);
    }

    for (const f of laneFracs) {
      const ax = ix0 + (ox0 - ix0) * f;
      const az = iz0 + (oz0 - iz0) * f;
      const bx = ix1 + (ox1 - ix1) * f;
      const bz = iz1 + (oz1 - iz1) * f;
      const segL = Math.hypot(bx - ax, bz - az);
      if (segL < 0.1) continue;
      const nx = -(bz - az) / segL * 0.036;
      const nz = (bx - ax) / segL * 0.036;
      rb.addFlatQuadXZ(
        'lineSilk',
        [ax - nx, az - nz],
        [bx - nx, bz - nz],
        [bx + nx, bz + nz],
        [ax + nx, az + nz],
        0.022,
      );
    }
  }

  // 1B. Two-Tone (`青瓷绿 + 暖赭`) 2x2 Standard Basketball Courts + Full Markings + Gooseneck Hoop Standards!
  // Warm terracotta cross-walkway apron (`十字暖赭球场通道` seen in `zone_c_west_north_ring_2m_clean.png`!)
  rb.addBox('trackTerracotta', -42.95, 0.013, -25.58, 31.4, 0.016, 56.6, 0, 0.95, 0.50);

  for (const court of gis.osmBasketballCourts) {
    const pts = court.polygon_campus_m.slice(0, 4);
    if (pts.length < 4) continue;
    // Compute exact oriented local court frame (center, unit right uX, unit length uZ, width W, length L)
    const cx = 0.25 * (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]);
    const cz = 0.25 * (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]);
    // Find long edge vs short edge
    const d01 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const d12 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
    const pA = d01 >= d12 ? pts[0] : pts[1];
    const pB = d01 >= d12 ? pts[1] : pts[2];
    let lVecX = pB[0] - pA[0];
    let lVecZ = pB[1] - pA[1];
    const L = Math.max(24.0, Math.hypot(lVecX, lVecZ));
    lVecX /= L;
    lVecZ /= L;
    if (lVecZ < 0) {
      lVecX = -lVecX;
      lVecZ = -lVecZ;
    }
    const rVecX = lVecZ;
    const rVecZ = -lVecX;
    const W = Math.max(13.8, Math.min(d01, d12));
    const courtYaw = Math.atan2(lVecX, lVecZ);

    const toCourt = (u: number, v: number): [number, number] => [
      cx + rVecX * u + lVecX * v,
      cz + rVecZ * u + lVecZ * v,
    ];

    const addCourtLine = (u0: number, v0: number, u1: number, v1: number, lw = 0.075, yL = 0.033) => {
      const a = toCourt(u0, v0);
      const b = toCourt(u1, v1);
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 0.03) return;
      const nx = -(b[1] - a[1]) / seg * (lw * 0.5);
      const nz = (b[0] - a[0]) / seg * (lw * 0.5);
      rb.addFlatQuadXZ('lineSilk', [a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz], yL);
    };

    const hw = (W - 0.6) * 0.5;
    const hl = (L - 0.6) * 0.5;

    // Celadon-green main playing court surface
    rb.addFlatQuadXZ('courtCeladon', toCourt(-hw, -hl), toCourt(hw, -hl), toCourt(hw, hl), toCourt(-hw, hl), 0.024);

    // Terracotta-painted Center Jump Circle (`R = 1.72m`)
    const cDisc = new THREE.CircleGeometry(1.72, 24);
    cDisc.rotateX(-Math.PI * 0.5);
    rb.push('trackTerracotta', cDisc, new THREE.Matrix4().makeTranslation(cx, 0.028, cz), 0.96, 0.50);
    cDisc.dispose();
    for (let s = 0; s < 24; s++) {
      const a0 = (s / 24) * Math.PI * 2;
      const a1 = ((s + 1) / 24) * Math.PI * 2;
      addCourtLine(Math.cos(a0) * 1.72, Math.sin(a0) * 1.72, Math.cos(a1) * 1.72, Math.sin(a1) * 1.72);
    }

    // Perimeter boundary & half-court line
    addCourtLine(-hw, -hl, hw, -hl);
    addCourtLine(-hw, hl, hw, hl);
    addCourtLine(-hw, -hl, -hw, hl);
    addCourtLine(hw, -hl, hw, hl);
    addCourtLine(-hw, 0, hw, 0);

    // Both North (`dir = -1`) & South (`dir = +1`) Free-Throw Lanes, 3-Point Arcs & Gooseneck Basketball Standards!
    for (const dir of [-1, 1]) {
      const baseV = dir * hl;
      const keyDepth = 5.55;
      const keyHW = 2.35;
      const ftV = baseV - dir * keyDepth;

      // Terracotta-painted 3-second key (`三秒区`)
      rb.addFlatQuadXZ(
        'trackTerracotta',
        toCourt(-keyHW, baseV),
        toCourt(keyHW, baseV),
        toCourt(keyHW, ftV),
        toCourt(-keyHW, ftV),
        0.028,
      );
      addCourtLine(-keyHW, baseV, -keyHW, ftV);
      addCourtLine(keyHW, baseV, keyHW, ftV);
      addCourtLine(-keyHW, ftV, keyHW, ftV);

      // Free-throw semicircle
      for (let s = 0; s < 14; s++) {
        const a0 = (s / 14) * Math.PI;
        const a1 = ((s + 1) / 14) * Math.PI;
        addCourtLine(
          Math.cos(a0) * 1.72,
          ftV - dir * Math.sin(a0) * 1.72,
          Math.cos(a1) * 1.72,
          ftV - dir * Math.sin(a1) * 1.72,
        );
      }

      // 3-Point Arc (`R = 6.25m` around hoop center `hoopV = baseV - dir * 1.45m`)
      const hoopV = baseV - dir * 1.45;
      const arcR = Math.min(6.25, hw - 0.82);
      addCourtLine(-arcR, baseV, -arcR, hoopV);
      addCourtLine(arcR, baseV, arcR, hoopV);
      for (let s = 0; s < 18; s++) {
        const a0 = (s / 18) * Math.PI;
        const a1 = ((s + 1) / 18) * Math.PI;
        addCourtLine(
          Math.cos(a0) * arcR,
          hoopV - dir * Math.sin(a0) * arcR,
          Math.cos(a1) * arcR,
          hoopV - dir * Math.sin(a1) * arcR,
        );
      }

      // Gooseneck Cantilevered Basketball Hoop Standard (`鹅颈悬臂篮球架`) outside baseline!
      const [pxPost, pzPost] = toCourt(0, baseV + dir * 0.65);
      const [pxBoard, pzBoard] = toCourt(0, baseV - dir * 0.95);
      const [pxRim, pzRim] = toCourt(0, hoopV);
      const rotHoop = -courtYaw + (dir > 0 ? Math.PI : 0);

      rb.addBox('darkMetal', pxPost, 0.14, pzPost, 0.56, 0.24, 0.82, rotHoop, 0.86, 0.60);
      rb.addBox('darkMetal', pxPost, 1.56, pzPost, 0.15, 2.84, 0.15, rotHoop, 0.88, 0.62);
      // Cantilever top boom arm reaching 1.60m inward to tempered backboard
      const [pxBoom, pzBoom] = toCourt(0, baseV - dir * 0.15);
      rb.addBox('darkMetal', pxBoom, 3.12, pzBoom, 0.12, 0.12, 1.68, rotHoop, 0.90, 0.62);
      // Framed backboard (`1.80m x 1.05m`) + vermilion shooter's box + vermilion rim ring (`Y = 3.05m`)!
      rb.addBox('plasterGusu', pxBoard, 3.22, pzBoard, 1.80, 1.05, 0.06, rotHoop, 0.96, 0.58);
      rb.addBox('darkMetal', pxBoard, 3.22, pzBoard, 1.84, 1.09, 0.04, rotHoop, 0.90, 0.62);
      rb.addBox('hoopVermilion', pxBoard, 3.08, pzBoard - dir * 0.036 * lVecZ, 0.58, 0.44, 0.02, rotHoop, 0.95, 0.60);

      const rimTorus = new THREE.TorusGeometry(0.23, 0.022, 8, 18);
      rimTorus.rotateX(Math.PI * 0.5);
      rb.push('hoopVermilion', rimTorus, new THREE.Matrix4().makeTranslation(pxRim, 3.05, pzRim), 0.94, 0.63);
      rimTorus.dispose();

      const netCyl = new THREE.CylinderGeometry(0.22, 0.14, 0.36, 10, 1, true);
      rb.push('lineSilk', netCyl, new THREE.Matrix4().makeTranslation(pxRim, 2.86, pzRim), 0.95, 0.54);
      netCyl.dispose();
    }
  }

  // 1C. North Graduation Ceremonial Stage (`操场北端毕业礼台`: shifted cleanly to `Z ∈ [-75.6 .. -72.6m]` -> ZERO track overlap!)
  {
    const gx = -42.5;
    const gz = -74.1;
    rb.addBox('graniteStone', gx, 0.34, gz, 16.4, 0.68, 2.9, 0, 0.91, 0.58);
    rb.addBox('laneStone', gx, 0.70, gz, 16.0, 0.06, 2.7, 0, 0.95, 0.54);
    for (let s = 0; s < 3; s++) {
      rb.addBox('graniteStone', gx, 0.11 * (s + 1), -72.52 - s * 0.22, 7.6, 0.22 * (s + 1), 0.26, 0, 0.90, 0.60);
    }
    // Suzhou white-wall & dark-slate cantilevered ceremonial backdrop wall
    rb.addBox('plasterGusu', gx, 2.02, -75.32, 14.8, 2.68, 0.36, 0, 0.94, 0.55);
    rb.addBox('roofSlate', gx, 3.44, -75.15, 15.6, 0.16, 1.18, 0, 0.92, 0.60, undefined, 0.14, 0);
    rb.addBox('ridgeLime', gx, 3.55, -75.34, 15.7, 0.16, 0.24, 0, 0.94, 0.62);
  }

  // 1D. Seamless West Wall Return connecting `V14 (-82.97, 28.60)` cleanly to `长元学斋` North Wing (`Z = 30.2m`)
  rb.addBox('graniteStone', -83.0, 0.28, 29.4, 0.44, 0.56, 1.8, 0, 0.88, 0.60);
  rb.addBox('plasterGusu', -83.0, 1.54, 29.4, 0.36, 1.96, 1.8, 0, 0.92, 0.55);
  rb.addBox('roofSlate', -83.0, 2.58, 29.4, 0.58, 0.16, 1.9, 0, 0.91, 0.60);

  // =========================================================================
  // 2. ZONE C-1: PINGJIANG RIVER GRANITE EMBANKMENTS, LANDING STEPS (`水埠`), PINGJIANG ROAD & 3 ARCHED BRIDGES!
  // =========================================================================
  const pjBanks = getTruePingjiangRiverBanks();
  const bridgeZs = [-82.5, 7.2, 18.0];
  const isNearPjBridge = (z: number) => bridgeZs.some((bz) => Math.abs(z - bz) < 2.6);

  for (let i = 0; i < pjBanks.length - 1; i++) {
    const b0 = pjBanks[i];
    const b1 = pjBanks[i + 1];
    const zm = 0.5 * (b0.z + b1.z);

    // East Bank (`平江路沿河驳岸`) & West Bank (`隔河民居石驳岸`) deep Jinshan granite walls (`Y = -0.14 .. +0.26m`)
    for (const [x0, x1, isEast] of [
      [b0.xWest, b1.xWest, false],
      [b0.xEast, b1.xEast, true],
    ] as const) {
      const dx = x1 - x0;
      const dz = b1.z - b0.z;
      const L = Math.hypot(dx, dz);
      const yaw = Math.atan2(-dz, dx);
      const mx = 0.5 * (x0 + x1);
      rb.addBox('graniteStone', mx, 0.06, zm, L + 0.12, 0.42, 0.52, yaw, 0.82, 0.58);
      rb.addBox('ridgeLime', mx, 0.30, zm, L + 0.14, 0.10, 0.60, yaw, 0.93, 0.62);

      if (isEast) {
        // Pingjiang Road Flagstone Street (`平江路青石板步行街`, width `5.5m` east of East Bank!)
        rb.addFlatQuadXZ(
          'laneStone',
          [x0, b0.z],
          [x1, b1.z],
          [x1 + 5.6, b1.z],
          [x0 + 5.6, b0.z],
          0.03,
        );
        // Waterside stone sit-rail / low balustrade along Pingjiang Road (leaving openings at bridges & water landings!)
        if (!isNearPjBridge(zm) && i % 5 !== 2) {
          rb.addBox('graniteStone', mx + 0.20, 0.56, zm, L - 0.18, 0.42, 0.14, yaw, 0.91, 0.59);
          rb.addBox('ridgeLime', mx + 0.20, 0.80, zm, L + 0.04, 0.09, 0.22, yaw, 0.95, 0.63);
        } else if (!isNearPjBridge(zm) && i % 10 === 2 && zm > -110 && zm < 90) {
          // Traditional Suzhou Waterside Stone Landing Steps (`河埠头 / 水埠石阶`) descending to Pingjiang River!
          for (let st = 0; st < 3; st++) {
            rb.addBox('graniteStone', mx - 0.22 - st * 0.24, 0.18 - st * 0.10, zm, 1.85, 0.14, 0.28, yaw, 0.86, 0.60);
          }
        }
        // Periodic riverside camphor/willow shade trees rooted in stone tree-wells along Pingjiang Road (`mx + 2.35m`, NEVER over water!)
        if (i % 3 === 1 && zm > -140 && zm < 106 && !isNearPjBridge(zm)) {
          const txRoad = mx + 2.35;
          rb.addBox('graniteStone', txRoad, 0.08, zm, 0.96, 0.14, 0.96, yaw, 0.88, 0.60);
          rb.addBox('shrubGreen', txRoad, 0.14, zm, 0.72, 0.06, 0.72, yaw, 0.86, 0.54);
          riversideTrees.push([txRoad, zm, 5.5 + ((i % 3) * 0.45)]);
        }
      }
    }
  }

  // 3 Authentic Arched Stone Bridges crossing Pingjiang River (`钮家巷口胡厢使桥 Z=-82.5`, `建新巷桥 Z=+7.2`, `思婆桥 Z=+18.0`)!
  for (const bz of bridgeZs) {
    const sample = pjBanks.reduce((best, cur) => (Math.abs(cur.z - bz) < Math.abs(best.z - bz) ? cur : best), pjBanks[0]);
    if (sample) {
      rb.addPingjiangStoneArchBridge(sample.xWest, sample.xEast, bz, bz === 18.0 ? 3.8 : 3.2);
    }
  }

  // Historic Stone-Paved Cross-Lanes: `建新巷` (`Z = +7.2m`), `钮家巷` (`Z = -83.2m`) & North `邾长巷` (`Z = -142m` & `-98.5m` back lane)!
  rb.addBox('laneStone', -96.5, 0.02, 7.2, 33.5, 0.05, 3.8, 0.03, 0.93, 0.52);
  rb.addBox('laneStone', -96.5, 0.02, -83.2, 35.0, 0.05, 3.8, 0.03, 0.93, 0.52);
  rb.addBox('laneStone', -12.0, 0.015, -98.8, 185.0, 0.05, 3.6, 0.04, 0.93, 0.52);

  // =========================================================================
  // 3. ZONE C-2: FILL THE `35m x 130m` PINGJIANG EAST-BANK HISTORIC COURTYARD BLOCK (`X ∈ [-112.5 .. -77.5m], Z ∈ [-96 .. +28m]`)!
  //    Verified 1:1 against `zone_c_west_north_ring_2m_clean.png` & `baidu_2026_campus_zoom.png`
  //    (董氏义庄、平江书苑、星巴克古宅、猫的天空之城 — leaving `建新巷 Z=7.2m` & `钮家巷 Z=-83.2m` open!)
  // =========================================================================
  const pjEastCourtyardHouses: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    // South of Jianxin Lane (`Z ∈ [10.5 .. 27.8m]` — opposite Sipo Bridge & NW of Changyuan Xuezai!)
    [-108.2, 19.2, 6.8, 15.2, 6.1, 0.06],
    [-98.4, 14.2, 10.6, 6.6, 5.8, 0.06],
    [-97.8, 24.0, 11.4, 6.8, 6.0, 0.06],
    [-87.2, 18.8, 8.8, 14.5, 5.7, 0.06],
    // Between Jianxin Lane & Mid Block (`Z ∈ [-18.0 .. +3.8m]` — 蔡金兴砚雕 / 董氏义庄 multi-hall courtyards!)
    [-108.5, -2.2, 6.8, 10.5, 6.2, 0.06],
    [-109.2, -13.5, 6.8, 10.2, 6.0, 0.06],
    [-97.5, -0.8, 12.4, 6.8, 5.9, 0.06],
    [-97.2, -9.6, 12.6, 6.6, 6.2, 0.06],
    [-96.8, -18.2, 12.4, 6.4, 5.8, 0.06],
    [-84.5, -4.5, 9.8, 11.8, 5.7, 0.06],
    [-84.2, -16.5, 9.6, 9.2, 5.6, 0.06],
    // Mid-North Pingjiang Historic Residences (`Z ∈ [-52.0 .. -23.5m]` — 平江书苑 / 星巴克古宅!)
    [-109.6, -28.5, 6.8, 11.6, 6.1, 0.06],
    [-110.2, -41.5, 6.8, 12.2, 6.3, 0.06],
    [-98.2, -27.2, 12.8, 6.6, 5.9, 0.06],
    [-98.5, -36.2, 12.8, 6.8, 6.1, 0.06],
    [-98.8, -45.4, 12.6, 6.6, 5.8, 0.06],
    [-84.6, -33.5, 10.2, 13.5, 5.8, 0.06],
    [-84.8, -46.2, 10.0, 8.6, 5.6, 0.06],
    // North of Mid Block to Niujia Lane (`Z ∈ [-80.2 .. -52.5m]` — 猫的天空之城!)
    [-110.8, -57.5, 6.8, 12.4, 6.2, 0.06],
    [-111.4, -71.5, 6.8, 13.2, 6.0, 0.06],
    [-99.2, -55.8, 13.2, 6.8, 6.0, 0.06],
    [-99.5, -65.2, 13.0, 6.8, 6.2, 0.06],
    [-99.8, -74.6, 12.8, 6.6, 5.8, 0.06],
    [-84.8, -60.5, 11.2, 12.2, 5.8, 0.06],
    [-83.8, -73.8, 11.8, 10.8, 5.7, 0.06],
    // North of Niujia Lane (`Z ∈ [-106.0 .. -86.2m]`)
    [-112.2, -93.5, 7.0, 12.8, 6.1, 0.06],
    [-99.5, -91.2, 13.4, 6.8, 5.9, 0.06],
    [-99.8, -100.5, 13.2, 6.8, 6.0, 0.06],
    [-84.2, -93.5, 12.4, 11.2, 5.8, 0.06],
  ];

  // Subtle stone ground base across the Pingjiang East-Bank courtyard block so sky-wells look like stone courtyards!
  rb.addBox('graniteStone', -96.5, -0.01, -36.0, 34.0, 0.05, 132.0, 0.05, 0.90, 0.52);
  for (const [hx, hz, hw, hd, hh, hyaw] of pjEastCourtyardHouses) {
    rb.addGusuPitchedHouse(hx, hz, hw, hd, hh, hyaw, true);
  }
  // Courtyard trees peeking over white courtyard walls between Pingjiang Rd & Campus West Wall
  for (const [tx, tz] of [
    [-92.5, 19.0],
    [-91.5, -5.0],
    [-92.0, -31.5],
    [-92.5, -60.5],
    [-91.8, -95.0],
  ] as const) {
    riversideTrees.push([tx, tz, 6.1]);
  }

  // =========================================================================
  // 4. ZONE C-4: NORTH `邾长巷` QUADRANGLE SIHEYUAN COMPOUND & EAST `唐家巷` COURTYARD ROW
  //    + ALL 139 REAL OSM SURROUNDING GUSU BUILDINGS UPGRADED TO TRUE PITCHED CLAY-TILE ROOFS!
  // =========================================================================
  // 4A. Prominent North Quadrangle Courtyard Compound (`zone_c_west_north_ring_2m_clean.png`: `X ∈ [-31.5 .. +11.5m], Z ∈ [-138.0 .. -101.5m]`)
  rb.addBox('graniteStone', -10.0, -0.01, -119.5, 43.0, 0.05, 36.0, 0.04, 0.91, 0.52);
  rb.addGusuPitchedHouse(-10.0, -105.5, 41.5, 8.2, 6.8, 0.04, true);  // South Hall
  rb.addGusuPitchedHouse(-10.8, -133.2, 41.5, 8.4, 7.0, 0.04, true);  // North Hall
  rb.addGusuPitchedHouse(-28.2, -119.4, 7.2, 20.5, 6.4, 0.04, false); // West Wing
  rb.addGusuPitchedHouse(7.4, -119.4, 7.2, 20.5, 6.4, 0.04, false);   // East Wing

  // Flanking `邾长巷` North Perimeter Traditional Residences (`Z ∈ [-136 .. -102m]`) & East `唐家巷` Row (`X ∈ [86 .. 106m]`)
  const extraPerimeterHouses: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-68.0, -105.5, 16.5, 7.4, 6.0, 0.05],
    [-48.5, -106.0, 15.8, 7.4, 6.1, 0.05],
    [-67.5, -117.5, 16.0, 7.2, 5.9, 0.05],
    [-48.0, -118.0, 15.5, 7.2, 6.2, 0.05],
    [25.5, -104.5, 18.5, 7.6, 6.1, 0.03],
    [47.5, -103.5, 19.0, 7.8, 6.2, 0.03],
    [70.5, -102.5, 18.5, 7.6, 6.0, 0.03],
    [26.0, -116.5, 18.0, 7.4, 5.9, 0.03],
    [48.5, -115.5, 18.5, 7.6, 6.1, 0.03],
    [71.0, -114.5, 18.0, 7.4, 5.8, 0.03],
    // East `唐家巷` traditional courtyard houses right outside `V3 -> V4` (`X ≈ 91..104m`)
    [93.5, -76.0, 12.5, 8.2, 5.9, -0.05],
    [93.0, -63.0, 12.8, 8.2, 6.1, -0.05],
    [92.5, -49.5, 12.6, 8.4, 5.8, -0.05],
    [92.0, -36.0, 12.8, 8.2, 6.0, -0.05],
    [91.5, -22.5, 12.5, 8.0, 5.9, -0.05],
    [91.0, -9.0, 12.6, 8.2, 6.1, -0.05],
    [90.5, 4.5, 12.4, 8.0, 5.8, -0.05],
    [90.0, 17.5, 12.5, 8.2, 6.0, -0.05],
  ];
  for (const [hx, hz, hw, hd, hh, hyaw] of extraPerimeterHouses) {
    rb.addGusuPitchedHouse(hx, hz, hw, hd, hh, hyaw, true);
  }

  // 4B. Rebuild ALL 139 GIS `surroundingContext.buildings` with TRUE PITCHED CLAY-TILE GABLE ROOFS!
  //     (Skip zones already custom-built at higher fidelity: Ganjiang South-Bank front row `Z ∈ [114..158], X ∈ [-152..+126]`
  //      and SE streetscape block `X ∈ [32..80], Z ∈ [29..68]`).
  for (let idx = 0; idx < gis.surroundingContext.buildings.length; idx++) {
    const poly = gis.surroundingContext.buildings[idx].polygon_campus_m;
    if (poly.length < 4) continue;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [px, pz] of poly) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const cx = 0.5 * (minX + maxX);
    const cz = 0.5 * (minZ + maxZ);
    if (Math.hypot(cx, cz) > 225.0) continue;

    // Skip Ganjiang South-Bank streetfront row & SE block already built in `southGateAndGanjiangWall.ts` / `changyuanXuezaiComplex.ts`
    if (cz > 113.0 && cz < 158.0 && cx > -154.0 && cx < 126.0) continue;
    if (cx > 31.0 && cx < 82.0 && cz > 28.0 && cz < 69.0) continue;
    // Skip overlap with our high-detail North Siheyuan & East Tangjiaxiang near-wall row
    if (cx > -34.0 && cx < 14.0 && cz > -140.0 && cz < -100.0) continue;
    if (cx > 84.0 && cx < 101.0 && cz > -83.0 && cz < 24.0) continue;

    // Estimate dominant building edge orientation from longest polygon segment!
    let bestL = 0;
    let bestYaw = 0.05;
    for (let k = 0; k < poly.length - 1; k++) {
      const dx = poly[k + 1][0] - poly[k][0];
      const dz = poly[k + 1][1] - poly[k][1];
      const segL = Math.hypot(dx, dz);
      if (segL > bestL) {
        bestL = segL;
        bestYaw = Math.atan2(-dz, dx);
      }
    }
    const cosY = Math.cos(bestYaw);
    const sinY = Math.sin(bestYaw);
    let uMin = 1e9, uMax = -1e9, vMin = 1e9, vMax = -1e9;
    for (const [px, pz] of poly) {
      const u = (px - cx) * cosY - (pz - cz) * sinY;
      const v = (px - cx) * sinY + (pz - cz) * cosY;
      if (u < uMin) uMin = u;
      if (u > uMax) uMax = u;
      if (v < vMin) vMin = v;
      if (v > vMax) vMax = v;
    }
    const w = Math.max(4.2, Math.min(38.0, uMax - uMin));
    const d = Math.max(4.2, Math.min(24.0, vMax - vMin));
    const hEave = 5.2 + ((idx * 17) % 5) * 0.48;
    rb.addGusuPitchedHouse(cx, cz, w, d, hEave, bestYaw, Math.hypot(cx, cz) < 150.0);
  }

  // =========================================================================
  // 5. PINGJIANG RIVERSIDE & HISTORIC COURTYARD FOLIAGE CROWNS
  // =========================================================================
  for (let ti = 0; ti < riversideTrees.length; ti++) {
    const [tx, tz, th] = riversideTrees[ti];
    const trkH = th * 0.64;
    const trkG = new THREE.CylinderGeometry(0.08, 0.15, trkH, 10);
    rb.push('timberChestnut', trkG, new THREE.Matrix4().makeTranslation(tx, trkH * 0.5 + 0.05, tz), 0.84, 0.58);
    trkG.dispose();
    // Two forked primary limbs visibly linking the trunk into the upper foliage crown
    for (const sgn of [-1, 1]) {
      const bG = new THREE.CylinderGeometry(0.045, 0.075, th * 0.28, 8);
      const qB = new THREE.Quaternion().setFromEuler(new THREE.Euler(sgn * 0.22, 0.4 * sgn, -sgn * 0.36, 'YXZ'));
      const mB = new THREE.Matrix4().compose(
        new THREE.Vector3(tx + sgn * 0.24, trkH + th * 0.08, tz + sgn * 0.12),
        qB,
        new THREE.Vector3(1, 1, 1),
      );
      rb.push('timberChestnut', bG, mB, 0.82, 0.58);
      bG.dispose();
    }
  }

  const root = rb.finalize(palette);

  if (riversideTrees.length > 0) {
    const sprigGeom = getFineCamphorSprigGeometry();
    const sprigMat = createWumenBotanicalMaterial(BOTANICAL_KIND.CYPRESS_TUFT);
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const rng = makeBotanicalRng(20260815);

    for (let ti = 0; ti < riversideTrees.length; ti++) {
      const [tx, tz, th] = riversideTrees[ti];
      const lobes = [
        [0, th * 0.86, 0, 1.22, 0.65, 20],
        [-0.74, th * 0.70, 0.36, 0.96, 0.52, 15],
        [0.72, th * 0.72, -0.34, 0.96, 0.52, 15],
      ];
      for (let li = 0; li < lobes.length; li++) {
        const [ox, oy, oz, rx, ry, cnt] = lobes[li];
        for (let k = 0; k < cnt; k++) {
          const ang = k * 2.39996 + li * 1.1 + ti * 0.7;
          const v = (k + 0.5) / cnt;
          const phi = Math.acos(1 - 2 * v);
          const rf = 0.42 + 0.58 * Math.sqrt(rng());
          dummy.position.set(
            tx + ox + Math.sin(phi) * Math.cos(ang) * rx * rf,
            oy + Math.cos(phi) * ry * rf,
            tz + oz + Math.sin(phi) * Math.sin(ang) * rx * rf,
          );
          dummy.rotation.set((rng() - 0.5) * 0.9, ang + (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.8, 'YXZ');
          dummy.scale.setScalar(1.06 + rng() * 0.40);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());
          const shell = THREE.MathUtils.clamp((dummy.position.y - th * 0.48) / (th * 0.52), 0.2, 1.0);
          cols.push(new THREE.Color(0.66 + shell * 0.32, 0.30 + rng() * 0.54, shell));
        }
      }
    }

    const inst = new THREE.InstancedMesh(sprigGeom, sprigMat, mats.length);
    inst.name = 'ZoneC_PingjiangRiversideTrees_Instanced';
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
      inst.setColorAt(i, cols[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  scene.add(root);
  return root;
}
