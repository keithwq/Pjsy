import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';
import { BOTANICAL_KIND, createWumenBotanicalMaterial } from '@/rendering/wumenBotanicalMaterial';
import {
  createCompanionSteleTexture,
  DynamicGinkgoLeafMicroEngine,
  DynamicSteleMicroEngine,
} from '@/rendering/dynamicVectorMicroEngine';
import {
  getFineCamphorSprigGeometry,
  makeBotanicalRng,
} from '@/world/wumenFoliageSystem';

export interface CentralAxisHandle {
  readonly root: THREE.Group;
  readonly steleMicroEngine: DynamicSteleMicroEngine;
  readonly ginkgoLeafMicroEngine: DynamicGinkgoLeafMicroEngine;
  readonly steleWorldCenter: THREE.Vector3;
  readonly ginkgoLeafWorldCenter: THREE.Vector3;
}

type AxisBucket =
  | 'stoneWarm'
  | 'stoneBlue'
  | 'plasterWhite'
  | 'colonnadeCream'
  | 'concretePortal'
  | 'timberChestnut'
  | 'timberVermilion'
  | 'roofSlate'
  | 'ridgeLime'
  | 'darkMetal'
  | 'postboxEmerald'
  | 'brassGold'
  | 'shrubBase';

interface AxisPalette {
  readonly stoneWarm: THREE.ShaderMaterial;
  readonly stoneBlue: THREE.ShaderMaterial;
  readonly plasterWhite: THREE.ShaderMaterial;
  readonly colonnadeCream: THREE.ShaderMaterial;
  readonly concretePortal: THREE.ShaderMaterial;
  readonly timberChestnut: THREE.ShaderMaterial;
  readonly timberVermilion: THREE.ShaderMaterial;
  readonly roofSlate: THREE.ShaderMaterial;
  readonly ridgeLime: THREE.ShaderMaterial;
  readonly darkMetal: THREE.ShaderMaterial;
  readonly postboxEmerald: THREE.ShaderMaterial;
  readonly brassGold: THREE.ShaderMaterial;
  readonly shrubBase: THREE.ShaderMaterial;
}

class AxisPartBuilder {
  private readonly buckets: Record<AxisBucket, THREE.BufferGeometry[]> = {
    stoneWarm: [],
    stoneBlue: [],
    plasterWhite: [],
    colonnadeCream: [],
    concretePortal: [],
    timberChestnut: [],
    timberVermilion: [],
    roofSlate: [],
    ridgeLime: [],
    darkMetal: [],
    postboxEmerald: [],
    brassGold: [],
    shrubBase: [],
  };

  private seed = 4100;

  public nextPid(): number {
    this.seed += 1;
    return 0.08 + ((this.seed * 0.618033988749895) % 0.86);
  }

  public push(
    bucket: AxisBucket,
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
      if (ny < -0.35) ao *= 0.75;
      else if (ny > 0.75) ao = Math.min(1.0, baseAo);
      else if (ny > 0.45) ao = Math.min(1.0, ao * 1.03);
      if (ny <= 0.75 && py < 0.75) {
        ao *= THREE.MathUtils.lerp(0.84, 1.0, THREE.MathUtils.clamp((py + 0.68) / 1.43, 0, 1));
      }

      col[i * 3] = THREE.MathUtils.clamp(ao, 0.24, 1.0);
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = partId;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.buckets[bucket].push(g);
  }

  public addBox(
    bucket: AxisBucket,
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

  public addCylinder(
    bucket: AxisBucket,
    cx: number,
    y0: number,
    cz: number,
    y1: number,
    rTop: number,
    rBot: number,
    segs = 12,
    ao = 0.90,
    curv = 0.58,
    pid?: number,
  ): void {
    const h = Math.max(0.01, y1 - y0);
    const geom = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    const m = new THREE.Matrix4().makeTranslation(cx, 0.5 * (y0 + y1), cz);
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  /**
   * Appends a single watertight terrain-following granite flagstone quad slab (top + 4 skirts)
   * with its own PartID so curved/graded Lingxing Plaza paving stays 100% crack-free and Jiehua-crisp.
   */
  public addGradedQuadSlab(
    bucket: AxisBucket,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    evalY: (x: number, z: number) => number,
    thickness = 0.12,
    ao = 0.95,
    curv = 0.53,
  ): void {
    const pid = this.nextPid();
    const y00 = evalY(x0, z0);
    const y10 = evalY(x1, z0);
    const y11 = evalY(x1, z1);
    const y01 = evalY(x0, z1);
    const t00: [number, number, number] = [x0, y00, z0];
    const t10: [number, number, number] = [x1, y10, z0];
    const t11: [number, number, number] = [x1, y11, z1];
    const t01: [number, number, number] = [x0, y01, z1];
    const b00: [number, number, number] = [x0, y00 - thickness, z0];
    const b10: [number, number, number] = [x1, y10 - thickness, z0];
    const b11: [number, number, number] = [x1, y11 - thickness, z1];
    const b01: [number, number, number] = [x0, y01 - thickness, z1];

    const verts: number[] = [];
    const quad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
    ) => {
      verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    };
    // +Y top face (CCW when viewed from +Y: t00(NW) -> t01(SW) -> t11(SE) -> t10(NE))
    quad(t00, t01, t11, t10);
    quad(t10, t11, b11, b10);
    quad(t01, t00, b00, b01);
    quad(t11, t01, b01, b11);
    quad(t00, t10, b10, b00);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.push(bucket, g, new THREE.Matrix4(), ao, curv, pid);
    g.dispose();
  }

  /**
   * Builds the real 2021–2026 As-Built Contemporary Suzhou Flat-Roofed Square-Column Covered Colonnade
   * (`现代苏式米白平顶方柱风雨连廊`, verified from `crop_yzwb04_east_corridor.jpg` & `crop_sohu02_east_plaza.jpg`)!
   * Features warm cream-stone structural square columns (`0.40m × 0.40m`) on dark charcoal plinth collars,
   * a thick clean horizontal flat canopy slab & fascia (`Y = 3.16m .. 3.74m`) with crisp dark-metal drip trim,
   * and zero classical garden double-pitched roofs, `挂落` fretwork, or `美人靠` benches.
   */
  public addModernFlatColonnade(
    ptsXZ: ReadonlyArray<readonly [number, number]>,
    options: {
      walkWidth?: number;
      beamBotY?: number;
      roofTopY?: number;
      eastClearDoorZ?: ReadonlyArray<readonly [number, number]>;
      isSpur?: boolean;
    } = {},
  ): void {
    if (ptsXZ.length < 2) return;
    const walkW = options.walkWidth ?? 3.00;
    const colHalfSpan = walkW * 0.43;
    const roofHalfSpan = walkW * 0.56;
    const yBeamBot = options.beamBotY ?? 3.16;
    const yRoofTop = options.roofTopY ?? 3.74;
    const eastDoorGaps = options.eastClearDoorZ ?? [];

    const nPts = ptsXZ.length;
    const miterNormals: Array<[number, number]> = [];
    for (let i = 0; i < nPts; i++) {
      const dirSeg = (idx: number): [number, number] => {
        const [ax, az] = ptsXZ[idx];
        const [bx, bz] = ptsXZ[idx + 1];
        const L = Math.max(1e-5, Math.hypot(bx - ax, bz - az));
        return [(bx - ax) / L, (bz - az) / L];
      };
      if (i === 0) {
        const [ux, uz] = dirSeg(0);
        miterNormals.push([-uz, ux]);
      } else if (i === nPts - 1) {
        const [ux, uz] = dirSeg(nPts - 2);
        miterNormals.push([-uz, ux]);
      } else {
        const [u0x, u0z] = dirSeg(i - 1);
        const [u1x, u1z] = dirSeg(i);
        const n0x = -u0z, n0z = u0x;
        const n1x = -u1z, n1z = u1x;
        let mx = n0x + n1x;
        let mz = n0z + n1z;
        const mL = Math.hypot(mx, mz);
        if (mL < 1e-4) {
          miterNormals.push([n0x, n0z]);
        } else {
          mx /= mL;
          mz /= mL;
          const dot = Math.max(0.55, mx * n0x + mz * n0z);
          miterNormals.push([mx / dot, mz / dot]);
        }
      }
    }

    const pushQuadVerts = (
      bucket: AxisBucket,
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
      ao: number,
      curv: number,
      pid?: number,
    ) => {
      const arr = new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      this.push(bucket, g, new THREE.Matrix4(), ao, curv, pid);
      g.dispose();
    };

    const inEastGap = (zv: number) => eastDoorGaps.some(([ga, gb]) => zv >= ga && zv <= gb);

    for (let i = 0; i < nPts - 1; i++) {
      const [x0, z0] = ptsXZ[i];
      const [x1, z1] = ptsXZ[i + 1];
      const [m0x, m0z] = miterNormals[i];
      const [m1x, m1z] = miterNormals[i + 1];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const segL = Math.hypot(dx, dz);
      if (segL < 0.35) continue;
      const yaw = Math.atan2(-dz, dx);

      // 1. Clean Flush Jinshan Granite Walkway Slab (`Y = 0.08m`)
      {
        const hw = walkW * 0.50;
        const p0L: [number, number, number] = [x0 - m0x * hw, 0.08, z0 - m0z * hw];
        const p1L: [number, number, number] = [x1 - m1x * hw, 0.08, z1 - m1z * hw];
        const p1R: [number, number, number] = [x1 + m1x * hw, 0.08, z1 + m1z * hw];
        const p0R: [number, number, number] = [x0 + m0x * hw, 0.08, z0 + m0z * hw];
        const cr = (p1L[0] - p0L[0]) * (p1R[2] - p0L[2]) - (p1L[2] - p0L[2]) * (p1R[0] - p0L[0]);
        if (cr < 0) pushQuadVerts('stoneWarm', p0L, p1L, p1R, p0R, 0.94, 0.53);
        else pushQuadVerts('stoneWarm', p0L, p0R, p1R, p1L, 0.94, 0.53);
        for (const sgn of [-1, 1]) {
          const aB: [number, number, number] = [x0 + sgn * m0x * hw, 0.0, z0 + sgn * m0z * hw];
          const bB: [number, number, number] = [x1 + sgn * m1x * hw, 0.0, z1 + sgn * m1z * hw];
          const bT: [number, number, number] = [x1 + sgn * m1x * hw, 0.08, z1 + sgn * m1z * hw];
          const aT: [number, number, number] = [x0 + sgn * m0x * hw, 0.08, z0 + sgn * m0z * hw];
          if (sgn > 0) pushQuadVerts('stoneBlue', aB, aT, bT, bB, 0.86, 0.59);
          else pushQuadVerts('stoneBlue', aB, bB, bT, aT, 0.86, 0.59);
        }
      }

      // 2. Contemporary Suzhou Thick Horizontal Flat Canopy Slab + Crisp Charcoal Metal Coping (`Y = 3.16 .. 3.74m`)
      const fasciaH = yRoofTop - yBeamBot;
      const cxM = 0.5 * (x0 + x1);
      const czM = 0.5 * (z0 + z1);
      const slabPid = this.nextPid();
      // Main cream-stone horizontal beam/canopy volume
      this.addBox('colonnadeCream', cxM, yBeamBot + fasciaH * 0.5, czM, segL + 0.14, fasciaH, roofHalfSpan * 2.0, yaw, 0.94, 0.56, slabPid);
      // Recessed warm plaster ceiling soffit inset (`Y = yBeamBot - 0.03m`)
      this.addBox('plasterWhite', cxM, yBeamBot + 0.06, czM, segL + 0.06, 0.10, colHalfSpan * 1.92, yaw, 0.82, 0.52);
      // Flat light cool-grey architectural roof deck (`Y = yRoofTop + 0.04m`, matching modern Suzhou flat roofs!)
      this.addBox('stoneBlue', cxM, yRoofTop + 0.04, czM, segL + 0.10, 0.08, roofHalfSpan * 1.90, yaw, 0.92, 0.54);
      // Thin dark-charcoal metal drip-edge coping strips ONLY along outer edges (never blanketing the flat roof deck!)
      const edgeOff = roofHalfSpan + 0.02;
      const nxEdge = -dz / segL;
      const nzEdge = dx / segL;
      for (const sgn of [-1, 1]) {
        this.addBox(
          'darkMetal',
          cxM + sgn * nxEdge * edgeOff,
          yRoofTop + 0.06,
          czM + sgn * nzEdge * edgeOff,
          segL + 0.20,
          0.10,
          0.08,
          yaw,
          0.90,
          0.63,
        );
      }

      // 3. Rhythmic Thick Cream-Stone Rectangular Structural Columns (`0.40m × 0.40m`, ~3.9m bays) + Dark Plinth Collars!
      const nBays = Math.max(1, Math.round(segL / 3.9));
      for (let b = 0; b <= nBays; b++) {
        if (i > 0 && b === 0) continue;
        if (options.isSpur && (b === 0 || b === nBays)) continue;
        const t = b / nBays;
        const px = x0 + dx * t;
        const pz = z0 + dz * t;
        const mx = THREE.MathUtils.lerp(m0x, m1x, t);
        const mz = THREE.MathUtils.lerp(m0z, m1z, t);
        const mLen = Math.max(1e-4, Math.hypot(mx, mz));
        const nx = mx / mLen;
        const nz = mz / mLen;

        for (const side of [-1, 1]) {
          const cx = px + side * nx * colHalfSpan;
          const cz = pz + side * nz * colHalfSpan;
          // Skip east-side column right inside an east teaching-building doorway opening
          if (!options.isSpur && cx > px && inEastGap(cz)) continue;
          const colPid = this.nextPid();
          // Dark charcoal base plinth collar (`Y = 0.08 .. 0.34m`)
          this.addBox('darkMetal', cx, 0.21, cz, 0.44, 0.26, 0.44, yaw, 0.86, 0.62);
          // Warm cream-stone structural square column (`0.40m × 0.40m`, `Y = 0.34 .. yBeamBot`)
          this.addBox('colonnadeCream', cx, 0.34 + (yBeamBot - 0.34) * 0.5, cz, 0.40, yBeamBot - 0.34, 0.40, yaw, 0.93, 0.57, colPid);
        }
      }
    }
  }

  /**
   * Builds the real Suzhou Whitewashed Cultural Perimeter Wall along the East edge of Lingxing Plaza
   * (`粉墙黛瓦六角花窗文化景墙`, `X = 27.15m, Z ∈ [23.8 .. 52.8m]`, verified from `crop_yzwb04_east_corridor.jpg` & `crop_sohu10_east_trees.jpg`)!
   * Keeps Lingxing Plaza east of `長洲縣學` screen wall and Panchi 100% open sunlit granite plaza!
   */
  public addEastPlazaSuzhouCulturalWall(): void {
    const wallX = 27.15;
    const zNorth = 23.8;
    const zSouth = 52.8;
    const zStep = 34.4; // Subtle Suzhou stepped cornice drop matching `crop_yzwb04_east_corridor.jpg`!

    const buildWallRun = (zA: number, zB: number, wallH: number, isHexLatticeSection: boolean) => {
      const len = zB - zA;
      const cz = 0.5 * (zA + zB);
      const wPid = this.nextPid();
      // Granite plinth + warm whitewashed Suzhou plaster wall
      this.addBox('stoneBlue', wallX, 0.18, cz, 0.42, 0.36, len + 0.06, 0, 0.89, 0.60);
      this.addBox('plasterWhite', wallX, 0.36 + (wallH - 0.36) * 0.5, cz, 0.32, wallH - 0.36, len, 0, 0.96, 0.55, wPid);
      // Dark Suzhou clay-tile coping (`小青瓦压顶` double-sloped cap)
      this.addBox('darkMetal', wallX, wallH + 0.04, cz, 0.54, 0.08, len + 0.18, 0, 0.89, 0.62);
      this.addBox('roofSlate', wallX - 0.14, wallH + 0.15, cz, 0.30, 0.08, len + 0.18, 0, 0.92, 0.60, undefined, 0, 0.32);
      this.addBox('roofSlate', wallX + 0.14, wallH + 0.15, cz, 0.30, 0.08, len + 0.18, 0, 0.92, 0.60, undefined, 0, -0.32);
      this.addBox('ridgeLime', wallX, wallH + 0.24, cz, 0.14, 0.10, len + 0.16, 0, 0.94, 0.62);

      if (isHexLatticeSection) {
        // 4 rhythmic hexagonal Suzhou lattice window medallions (`六角花窗`, `crop_yzwb04_east_corridor.jpg`!)
        const nHex = 4;
        const step = len / nHex;
        for (let k = 0; k < nHex; k++) {
          const hz = zA + (k + 0.5) * step;
          const hy = 1.72;
          const r = 0.54;
          // Recessed warm-timber / stone hexagonal ring frame on West face (`X = wallX - 0.175`)
          for (let s = 0; s < 6; s++) {
            const a0 = (s * Math.PI) / 3 + Math.PI / 6;
            const a1 = ((s + 1) * Math.PI) / 3 + Math.PI / 6;
            const y0 = hy + Math.sin(a0) * r;
            const z0 = hz + Math.cos(a0) * r;
            const y1 = hy + Math.sin(a1) * r;
            const z1 = hz + Math.cos(a1) * r;
            const segL = Math.hypot(y1 - y0, z1 - z0);
            const pitchX = Math.atan2(-(y1 - y0), z1 - z0);
            this.addBox('timberChestnut', wallX - 0.175, 0.5 * (y0 + y1), 0.5 * (z0 + z1), 0.06, 0.07, segL + 0.04, 0, 0.88, 0.61, undefined, pitchX);
          }
          // Delicate inner cross-lattice bars inside each hexagonal window
          this.addBox('timberChestnut', wallX - 0.17, hy, hz, 0.04, 0.04, r * 1.68, 0, 0.86, 0.60);
          this.addBox('timberChestnut', wallX - 0.17, hy, hz, 0.04, r * 1.68, 0.04, 0, 0.86, 0.60);
        }
      } else {
        // South section: framed Suzhou cultural display bays & dark roofline-motif trim (`crop_sohu10_east_trees.jpg`!)
        const nPanels = 6;
        const step = len / nPanels;
        for (let k = 0; k < nPanels; k++) {
          const pz = zA + (k + 0.5) * step;
          // Subtle recessed dark-slate frame border + warm parchment display inset
          this.addBox('darkMetal', wallX - 0.168, 1.68, pz, 0.04, 1.38, step * 0.72, 0, 0.86, 0.61);
          this.addBox('stoneWarm', wallX - 0.175, 1.68, pz, 0.025, 1.24, step * 0.64, 0, 0.96, 0.54);
          // Minimalist Suzhou gable-roof line accent above alternate bays
          if (k % 2 === 0) {
            this.addBox('darkMetal', wallX - 0.17, 2.58, pz - 0.42, 0.04, 0.05, 0.96, 0, 0.88, 0.62, undefined, -0.32);
            this.addBox('darkMetal', wallX - 0.17, 2.58, pz + 0.42, 0.04, 0.05, 0.96, 0, 0.88, 0.62, undefined, 0.32);
          }
        }
      }
    };

    buildWallRun(zNorth, zStep, 2.92, true);
    buildWallRun(zStep, zSouth, 3.16, false);

    // =========================================================================
    // `平江書院` WEST ENTRANCE PORTAL (`平江書院竖匾深灰门墩 + 南侧小青瓦短门罩`, `X ∈ [26.6 .. 30.5m], Z ∈ [15.0 .. 23.8m]`)
    // Directly opposite the East Grand Staircase, matching `crop_yzwb04_east_corridor.jpg` & `crop_sohu02_east_plaza.jpg`!
    // =========================================================================
    const pPid = this.nextPid();
    // 1. South Doorway Bay (`Z ∈ [20.4 .. 23.8m]`): white plaster facade + recessed dark doorway + pitched clay-tile porch canopy (`小青瓦单坡短门罩`)
    this.addBox('stoneBlue', 28.6, 0.18, 22.1, 3.9, 0.36, 3.5, 0, 0.89, 0.60);
    this.addBox('plasterWhite', 28.75, 2.72, 22.1, 3.55, 4.72, 3.4, 0, 0.95, 0.55, pPid);
    this.addBox('darkMetal', 28.65, 5.14, 22.1, 3.85, 0.14, 3.65, 0, 0.90, 0.62);
    this.addBox('roofSlate', 28.65, 5.26, 22.1, 3.96, 0.16, 3.74, 0, 0.91, 0.60);
    // Recessed dark portal doorway (`Z ∈ [21.1 .. 23.1m], Y = 0.36 .. 2.78m`)
    this.addBox('darkMetal', 26.95, 1.57, 22.1, 0.22, 2.42, 2.02, 0, 0.62, 0.58);
    // Projecting pitched Suzhou clay-tile short porch canopy (`小青瓦短门罩`) above south doorway (`Y = 2.95 -> 3.48m`)
    this.addBox('roofSlate', 26.52, 3.22, 22.1, 1.18, 0.11, 2.66, 0, 0.92, 0.60, undefined, 0, 0.38);
    this.addBox('darkMetal', 26.02, 2.98, 22.1, 0.08, 0.08, 2.70, 0, 0.88, 0.62);

    // 2. Tall Dark-Grey Concrete/Stone Vertical Portal Pier bearing `平江書院` (`X ∈ [26.6 .. 30.5m], Z ∈ [15.2 .. 20.4m]`)
    this.addBox('stoneBlue', 28.55, 0.18, 17.8, 4.0, 0.36, 5.25, 0, 0.88, 0.60);
    this.addBox('concretePortal', 28.55, 2.86, 17.8, 3.90, 5.02, 5.20, 0, 0.90, 0.57);
    // Recessed dark glazed main entrance aperture on the north half (`Z ∈ [15.8 .. 18.4m]`)
    this.addBox('darkMetal', 26.58, 1.92, 17.1, 0.14, 3.12, 2.45, 0, 0.64, 0.59);
    // Clean cool-grey flat roof deck + thin dark-metal perimeter coping capping the portal (`Y = 5.42m`)
    this.addBox('stoneBlue', 28.55, 5.42, 17.8, 3.92, 0.12, 5.22, 0, 0.92, 0.55);
    for (const sx of [26.55, 30.55]) {
      this.addBox('darkMetal', sx, 5.44, 17.8, 0.12, 0.16, 5.42, 0, 0.91, 0.63);
    }
    for (const sz of [15.14, 20.46]) {
      this.addBox('darkMetal', 28.55, 5.44, sz, 4.12, 0.16, 0.12, 0, 0.91, 0.63);
    }
  }

  public finalize(palette: AxisPalette): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ZoneA_CentralAxis_And_380m2_Corridor';
    (Object.keys(this.buckets) as AxisBucket[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, palette[key]);
      mesh.name = `ZoneA_${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
}

export function buildCentralAxisAndCorridor(scene: THREE.Scene): CentralAxisHandle {
  const palette: AxisPalette = {
    stoneWarm: createWumenArchMaterial({
      color: '#EAE2D2',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.56,
      washScale: 0.085,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.25,
      microNormalStrength: 0.22,
    }),
    stoneBlue: createWumenArchMaterial({
      color: '#C7CCC6',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.78,
      washScale: 0.11,
      washStrength: 0.16,
      wetEdgeStrength: 0.25,
      paperBleed: 0.18,
      microNormalStrength: 0.24,
    }),
    plasterWhite: createWumenArchMaterial({
      color: '#F3EEE2',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.72,
      washScale: 0.09,
      washStrength: 0.13,
      wetEdgeStrength: 0.20,
      paperBleed: 0.26,
      microNormalStrength: 0.14,
    }),
    colonnadeCream: createWumenArchMaterial({
      color: '#E6DEC9',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.68,
      washScale: 0.11,
      washStrength: 0.12,
      wetEdgeStrength: 0.20,
      paperBleed: 0.20,
      microNormalStrength: 0.16,
    }),
    concretePortal: createWumenArchMaterial({
      color: '#797B78',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.76,
      washScale: 0.12,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.20,
    }),
    timberChestnut: createWumenArchMaterial({
      color: '#7E4838',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.78,
      washScale: 0.16,
      washStrength: 0.15,
      wetEdgeStrength: 0.24,
      paperBleed: 0.15,
      microNormalStrength: 0.22,
    }),
    timberVermilion: createWumenArchMaterial({
      color: '#A23C2B',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.76,
      washScale: 0.15,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.18,
    }),
    roofSlate: createWumenArchMaterial({
      color: '#465B68',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.76,
      washScale: 0.085,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.19,
      microNormalStrength: 0.22,
    }),
    ridgeLime: createWumenArchMaterial({
      color: '#D7CFC0',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.82,
      washScale: 0.12,
      washStrength: 0.12,
      wetEdgeStrength: 0.22,
      paperBleed: 0.24,
      microNormalStrength: 0.18,
    }),
    darkMetal: createWumenArchMaterial({
      color: '#272F34',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.86,
      washScale: 0.22,
      washStrength: 0.10,
      wetEdgeStrength: 0.20,
      paperBleed: 0.06,
      microNormalStrength: 0.08,
    }),
    postboxEmerald: createWumenArchMaterial({
      color: '#34664E',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.76,
      washScale: 0.24,
      washStrength: 0.14,
      wetEdgeStrength: 0.22,
      paperBleed: 0.12,
      microNormalStrength: 0.12,
    }),
    brassGold: createWumenArchMaterial({
      color: '#C89E4C',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.68,
      washScale: 0.28,
      washStrength: 0.10,
      wetEdgeStrength: 0.18,
      paperBleed: 0.14,
      microNormalStrength: 0.08,
    }),
    shrubBase: createWumenArchMaterial({
      color: '#4B7254',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.34,
      washScale: 0.18,
      washStrength: 0.22,
      wetEdgeStrength: 0.22,
      paperBleed: 0.15,
      microNormalStrength: 0.18,
    }),
  };

  const ab = new AxisPartBuilder();

  // =========================================================================
  // 1. ZONE A-1: REAL 2021–2026 LINGXING PLAZA EAST SUZHOU CULTURAL WALL, `平江書院` WEST PORTAL
  //    & CONTEMPORARY SUZHOU FLAT-ROOFED SQUARE-COLUMN COVERED COLONNADE (`现代苏式米白平顶方柱风雨连廊`)!
  //    Cross-verified 1:1 against 2025-05-30 Esri Z19, 2025/2026 Google Z20 & post-2021 ground photos
  //    (`crop_yzwb04_east_corridor.jpg`, `crop_sohu02_east_plaza.jpg`, `crop_sohu10_east_trees.jpg`):
  //    - Lingxing Plaza east of `長洲縣學` & Panchi (`Z ∈ [23.8 .. 52.8m]`) stays 100% open granite plaza,
  //      enclosed along `X = 27.15m` by the white Suzhou cultural wall with dark tile coping & hexagonal lattice!
  //    - `平江書院` west portal (`Z ∈ [15.2 .. 23.8m]`) stands opposite the East Grand Staircase with vertical
  //      `平江書院` pier & pitched clay-tile south doorway canopy.
  //    - Modern cream-stone flat-roofed square-column colonnade runs north along `X = 26.5m` (`Z = +15.2m -> -62.5m`)!
  // =========================================================================
  exportCorridorSpinePoints.forEach(() => {});
  ab.addEastPlazaSuzhouCulturalWall();
  ab.addModernFlatColonnade(CORRIDOR_MAIN_POLYLINE_XZ, {
    walkWidth: 3.00,
    beamBotY: 3.16,
    roofTopY: 3.74,
    eastClearDoorZ: [
      [-62.5, -58.5],
      [-35.5, -31.0],
      [-13.8, -9.2],
      [1.8, 10.6],
    ],
  });

  // Flush modern flat-canopy east connector returns linking main colonnade into East Teaching Wings!
  for (const spur of CORRIDOR_SPURS_XZ) {
    ab.addModernFlatColonnade(spur, {
      walkWidth: 2.60,
      beamBotY: 3.10,
      roofTopY: 3.66,
      isSpur: true,
    });
  }

  // =========================================================================
  // 2. ZONE A-2: DACHENG HALL CLERESTORY ARCHITRAVES (`重檐额枋/平板枋/走马板`) & INNER GOLDEN COLUMNS
  //    Eliminates bare modern white plaster between lower roof (`Y = 7.95m`) & upper eave (`Y = 9.73m`)!
  //    Hall center in Three.js world space: `(0, Y, -20.0)` (`up_wall_hw = 12.60m, up_wall_hd = 5.45m`).
  // =========================================================================
  const hCz = -20.0;
  const upHw = 12.62;
  const upHd = 5.47;
  for (const sgnZ of [-1, 1]) {
    const fz = hCz + sgnZ * upHd;
    // Continuous Xiangshan-bang `大额枋` (`Y = 9.28m`), `由额垫板` (`Y = 9.02m`), `小额枋` (`Y = 8.78m`) & `走马板` (`Y = 8.35m`)
    ab.addBox('timberChestnut', 0, 9.30, fz, upHw * 2.02, 0.30, 0.30, 0, 0.84, 0.59);
    ab.addBox('timberVermilion', 0, 9.02, fz, upHw * 2.00, 0.24, 0.24, 0, 0.82, 0.58);
    ab.addBox('timberChestnut', 0, 8.76, fz, upHw * 2.01, 0.26, 0.28, 0, 0.85, 0.59);
    ab.addBox('timberChestnut', 0, 8.32, fz, upHw * 1.98, 0.62, 0.18, 0, 0.80, 0.56);
    // Recessed lattice transom mullions across `走马板` bays (skipping central bay on South where `大成殿` vertical tablet hangs!)
    for (const bayX of [-10.4, -6.4, -3.2, 0.0, 3.2, 6.4, 10.4]) {
      if (sgnZ === 1 && Math.abs(bayX) < 1.2) continue;
      ab.addBox('timberVermilion', bayX, 8.34, fz + sgnZ * 0.08, 1.85, 0.44, 0.08, 0, 0.82, 0.58);
      for (const lx of [-0.6, -0.2, 0.2, 0.6]) {
        ab.addBox('timberChestnut', bayX + lx, 8.34, fz + sgnZ * 0.11, 0.06, 0.42, 0.05, 0, 0.84, 0.60);
      }
    }
  }
  for (const sgnX of [-1, 1]) {
    const fx = sgnX * upHw;
    ab.addBox('timberChestnut', fx, 9.30, hCz, 0.30, 0.30, upHd * 2.02, 0, 0.84, 0.59);
    ab.addBox('timberVermilion', fx, 9.02, hCz, 0.24, 0.24, upHd * 2.00, 0, 0.82, 0.58);
    ab.addBox('timberChestnut', fx, 8.76, hCz, 0.28, 0.26, upHd * 2.01, 0, 0.85, 0.59);
    ab.addBox('timberChestnut', fx, 8.32, hCz, 0.18, 0.62, upHd * 1.98, 0, 0.80, 0.56);
  }
  // Inner sanctuary golden columns (`殿内金柱`) & dark coffered beam depth behind ajar central doors (`Z = -13.85 .. -19.2`)
  for (const ix of [-2.45, 2.45]) {
    ab.addCylinder('timberChestnut', ix, 1.48, -16.8, 5.95, 0.24, 0.26, 14, 0.58, 0.58);
    ab.addBox('stoneBlue', ix, 1.56, -16.8, 0.58, 0.16, 0.58, 0, 0.62, 0.60);
  }
  ab.addBox('timberChestnut', 0.0, 5.45, -16.8, 6.2, 0.34, 0.32, 0, 0.54, 0.58);
  ab.addBox('timberVermilion', 0.0, 2.15, -18.2, 3.4, 1.15, 0.92, 0, 0.64, 0.58);

  // =========================================================================
  // 3. ZONE A-3: MULTI-LEVEL PANCHI BASIN, `凸`-SHAPED TWO-TIER STEPPED FORECOURT,
  //    4-TIER STEPPED CEREMONIAL `御道/甬道`, EAST/WEST 6-STEP GRAND STAIRCASES & 6-BAND NORTH FLAG PLAZA
  //    Cross-verified 1:1 against 2021–2026 ground photos (`sohu486_img_00`, `wy163_08`, `sohu486_img_08`)
  //    and Zoom-19 `2m`-grid orthophoto (`zone_a_central_2m_clean.png` / `dacheng_2m_grid.png`).
  // =========================================================================
  const shrubCenters: Array<[number, number, number, number]> = []; // [x, y, z, radius]
  const PANCHI_DY = -0.68; // Recessed Lingxing north basin & Panchi rim level relative to Y=0.00m Upper Ginkgo Terrace

  // 3A. Semicircular Crescent Hedge Planter hugging South Arc of Recessed Panchi (`center = (0, 30), R ∈ [12.75 .. 14.15m]`)
  const nArcSegs = 28;
  for (let i = 0; i < nArcSegs; i++) {
    const a0 = (i / nArcSegs) * Math.PI;
    const a1 = ((i + 1) / nArcSegs) * Math.PI;
    const am = 0.5 * (a0 + a1);
    const xm = Math.cos(am) * 13.45;
    const zm = 30.0 + Math.sin(am) * 13.45;
    if (Math.abs(xm) < 3.05) continue; // Keep Panqiao bridge south approach (`X ∈ [-3.05 .. +3.05]`) wide open!

    const segLen = 13.45 * (Math.PI / nArcSegs);
    const tangYaw = -am + Math.PI * 0.5;
    ab.addBox('stoneBlue', xm, PANCHI_DY + 0.11, zm, segLen + 0.06, 0.22, 1.36, tangYaw, 0.90, 0.60);
    ab.addBox('shrubBase', xm, PANCHI_DY + 0.25, zm, segLen - 0.04, 0.16, 1.06, tangYaw, 0.88, 0.54);
    shrubCenters.push([xm, PANCHI_DY + 0.30, zm, 0.66]);
  }

  // 3B-1. Smoothly Graded Running-Bond Jinshan Granite `棂星广场` Basin (`Z ∈ [29.0 .. 53.2m], X ∈ [-23.2 .. +22.6m]`)
  // + 32-Segment Curved Granite Semicircular Collar Ring (`R ∈ [12.14 .. 15.10m]`) around Panchi so zero rectangular
  // tiles ever poke into the semicircular Panchi water basin AND zero gaps appear outside the curved coping!
  {
    const nCollarSegs = 32;
    const rInC = 12.14;
    const rOutC = 15.15;
    for (let k = 0; k < nCollarSegs; k++) {
      const a0 = (k / nCollarSegs) * Math.PI;
      const a1 = ((k + 1) / nCollarSegs) * Math.PI;
      const am = 0.5 * (a0 + a1);
      // Skip Panqiao bridge barrel footprint (`|X| < 2.34m`)
      if (Math.abs(Math.cos(am) * rInC) < 2.28 && Math.sin(am) > 0.85) continue;
      const p0: [number, number, number] = [Math.cos(a0) * rInC, PANCHI_DY - 0.004, 30.0 + Math.sin(a0) * rInC];
      const p1: [number, number, number] = [Math.cos(a1) * rInC, PANCHI_DY - 0.004, 30.0 + Math.sin(a1) * rInC];
      const p2: [number, number, number] = [Math.cos(a1) * rOutC, PANCHI_DY - 0.004, 30.0 + Math.sin(a1) * rOutC];
      const p3: [number, number, number] = [Math.cos(a0) * rOutC, PANCHI_DY - 0.004, 30.0 + Math.sin(a0) * rOutC];
      const arr = new Float32Array([
        ...p0, ...p3, ...p2,
        ...p0, ...p2, ...p1,
      ]);
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      ab.push('stoneWarm', cg, new THREE.Matrix4(), 0.95, 0.53);
      cg.dispose();
    }

    const nRowsZ = 16;
    const zMinP = 28.96;
    const zMaxP = 53.16;
    const dzP = (zMaxP - zMinP) / nRowsZ;
    for (let iz = 0; iz < nRowsZ; iz++) {
      const za = zMinP + iz * dzP;
      const zb = za + dzP;
      const zm = 0.5 * (za + zb);
      const stagger = (iz % 2) * 0.92;
      for (let xa = -23.2 - stagger; xa < 22.6; xa += 1.84) {
        const x0 = Math.max(-23.2, xa);
        const x1 = Math.min(22.6, xa + 1.825);
        if (x1 - x0 < 0.18) continue;
        const xm = 0.5 * (x0 + x1);
        // Strictly reject ANY rectangular flagstone that touches the semicircular Panchi pool cavity (`R < 12.42m`)!
        const touchesPool = [
          [xm, zm],
          [x0, za],
          [x1, za],
          [x0, zb],
          [x1, zb],
          [xm, za],
          [xm, zb],
        ].some(([px, pz]) => pz >= 29.85 && Math.hypot(px, pz - 30.0) < 12.42);
        if (touchesPool) continue;
        // Skip sunken `凸` forecourt (`Z < 29.50` and `|X| < 8.50`) which has its own dedicated multi-tier paving
        if (zb <= 29.52 && Math.abs(xm) < 8.45) continue;
        const tone = (iz + Math.round(xm)) % 5 === 0 ? 'stoneBlue' : 'stoneWarm';
        ab.addGradedQuadSlab(tone, x0, x1, za, zb - 0.012, evalLingxingBasinY, 0.14, 0.95, 0.53);
      }
    }
  }

  // 3B-2. Upper Dacheng Platform Flanking Stone Plaza (`Z ∈ [-11.55 .. +3.78m], X ∈ [-22.5 .. +23.2m]`)
  // + Outer Tree-Row Granite Strips (`|X| ∈ [19.16 .. 22.9m], Z ∈ [3.75 .. 29.02m]`) at `Y = -0.018m`
  {
    const addFlatFlagstoneBand = (
      bx0: number,
      bx1: number,
      bz0: number,
      bz1: number,
      yTop: number,
      tileW = 1.68,
      tileD = 1.38,
      skipFn?: (xm: number, zm: number) => boolean,
    ) => {
      const nz = Math.max(1, Math.round((bz1 - bz0) / tileD));
      const dz = (bz1 - bz0) / nz;
      for (let iz = 0; iz < nz; iz++) {
        const za = bz0 + iz * dz;
        const zb = za + dz;
        const zm = 0.5 * (za + zb);
        const stag = (iz % 2) * (tileW * 0.5);
        for (let xa = bx0 - stag; xa < bx1; xa += tileW) {
          const x0 = Math.max(bx0, xa);
          const x1 = Math.min(bx1, xa + tileW - 0.014);
          if (x1 - x0 < 0.16) continue;
          const xm = 0.5 * (x0 + x1);
          if (skipFn && skipFn(xm, zm)) continue;
          ab.addBox('stoneWarm', xm, yTop - 0.07, zm, x1 - x0, 0.14, dz - 0.014, 0, 0.95, 0.53);
        }
      }
    };

    // Upper Dacheng apron around `月台` (`|X| < 8.42, Z ∈ [-11.45 .. -0.05]`) & Cypress forecourt
    addFlatFlagstoneBand(-22.5, 23.2, -11.55, 3.78, -0.018, 1.75, 1.42, (xm, zm) => Math.abs(xm) < 8.40 && zm < -0.08);
    // Twin Cypresses central stone forecourt (`|X| < 6.20, Z ∈ [-0.05 .. +3.72]`) at `Y = 0.00m` meeting `月台丹陛` (`Z = +2.05m`) flush!
    addFlatFlagstoneBand(-6.18, 6.18, -0.05, 3.70, 0.0, 1.38, 1.15, (xm, zm) => Math.abs(xm) < 2.62 && zm < 2.02);
    // West & East outer ancient-ginkgo tree-well stone walkways (`|X| ∈ [19.16 .. 22.9m], Z ∈ [3.75 .. 29.02m]`)
    addFlatFlagstoneBand(-22.6, -19.16, 3.75, 29.02, -0.018, 1.65, 1.55);
    addFlatFlagstoneBand(19.16, 23.2, 3.75, 29.02, -0.018, 1.65, 1.55);
  }

  // 3B-3. 4-Tier 3-Flight Stepped Central Ceremonial `御道 / 甬道` (`X ∈ [-2.80 .. +2.80m], Z ∈ [+3.68 .. +29.55m]`)!
  // Replaces the false single flat plane with verified stepped Jinshan granite ceremonial tiers:
  //   - Tier 1 (`Z ∈ [25.20 .. 29.55m]`, `Y = -0.66m`): North Panqiao Bridge Lower Landing
  //   - Flight 1 (`Z = 25.20 -> 24.36m`): 2 wide beveled granite steps (`Y = -0.66m -> -0.44m`)
  //   - Tier 2 (`Z ∈ [18.80 .. 24.36m]`, `Y = -0.44m`): South-Middle Sunken Silver-Grey Granite `御道`
  //   - Flight 2 (`Z = 18.80 -> 17.96m`): 2 wide beveled granite steps (`Y = -0.44m -> -0.28m`, aligned with `凸`-wall 90° step-in!)
  //   - Tier 3 (`Z ∈ [6.20 .. 17.96m]`, `Y = -0.28m`): North-Middle Sunken Silver-Grey Granite `御道`
  //   - Flight 3 (`Z = 6.20 -> 3.68m`): 3 wide beveled ceremonial steps (`Y = -0.28m -> 0.00m`, right south of Twin Cypresses!)
  {
    const addWalkwayTier = (z0: number, z1: number, yTop: number, coolCenter: boolean) => {
      const nz = Math.max(2, Math.round((z1 - z0) / 1.12));
      const dz = (z1 - z0) / nz;
      const wHalf = 2.78;
      for (let iz = 0; iz < nz; iz++) {
        const za = z0 + iz * dz;
        const zm = za + 0.5 * dz;
        const colsX: ReadonlyArray<readonly [number, number, AxisBucket]> = coolCenter
          ? [
              [-wHalf, -1.72, 'stoneWarm'],
              [-1.70, -0.58, 'stoneBlue'],
              [-0.56, 0.56, 'stoneBlue'],
              [0.58, 1.70, 'stoneBlue'],
              [1.72, wHalf, 'stoneWarm'],
            ]
          : [
              [-wHalf, -1.38, 'stoneWarm'],
              [-1.36, 0.0, 'stoneWarm'],
              [0.02, 1.36, 'stoneWarm'],
              [1.38, wHalf, 'stoneWarm'],
            ];
        for (const [xa, xb, bkt] of colsX) {
          ab.addBox(bkt, 0.5 * (xa + xb), yTop - 0.08, zm, xb - xa - 0.012, 0.16, dz - 0.014, 0, 0.96, 0.54);
        }
      }
      // Subtle raised ceremonial side border stones along `X = ±2.85m`
      for (const sgn of [-1, 1]) {
        ab.addBox('stoneBlue', sgn * 2.86, yTop - 0.03, 0.5 * (z0 + z1), 0.18, 0.14, z1 - z0, 0, 0.92, 0.60);
      }
    };

    const addTransverseSteps = (zSouth: number, zNorth: number, yLow: number, yHigh: number, nSteps: number, halfW = 2.82) => {
      const run = zSouth - zNorth;
      const stepD = run / nSteps;
      const stepH = (yHigh - yLow) / nSteps;
      for (let s = 0; s < nSteps; s++) {
        const yStepTop = yLow + (s + 1) * stepH;
        const zc = zSouth - (s + 0.5) * stepD;
        const hBox = yStepTop - yLow + 0.12;
        // Split each wide granite tread into 5 beveled ashlar blocks with subtle nosing shadow
        const nBlocks = 5;
        const bw = (halfW * 2.0) / nBlocks;
        for (let bx = 0; bx < nBlocks; bx++) {
          const xc = -halfW + (bx + 0.5) * bw;
          const bkt: AxisBucket = bx >= 1 && bx <= 3 ? 'stoneWarm' : 'stoneBlue';
          ab.addBox(bkt, xc, yStepTop - hBox * 0.5, zc, bw - 0.014, hBox, stepD + 0.04, 0, 0.95, 0.58);
        }
        // Darkened beveled nosing strip along south riser edge for crisp top-down & oblique readability!
        ab.addBox('stoneBlue', 0.0, yStepTop - 0.022, zc + stepD * 0.48, halfW * 2.0, 0.045, 0.07, 0, 0.84, 0.63);
      }
    };

    addWalkwayTier(25.20, 29.55, -0.66, false);
    addTransverseSteps(25.20, 24.36, -0.66, -0.44, 2, 2.80);
    addWalkwayTier(18.80, 24.36, -0.44, true);
    addTransverseSteps(18.80, 17.96, -0.44, -0.28, 2, 2.80);
    addWalkwayTier(6.20, 17.96, -0.28, true);
    addTransverseSteps(6.20, 3.68, -0.28, 0.00, 3, 2.80);
  }

  // 3B-4. Two Sunken Cream-White Flagstone Side Courts (`东西对称下沉白石方庭`, `|X| ∈ [2.95 .. 7.55m], Z ∈ [18.95 .. 29.52m]`, `Y = -0.66m`)
  // & `凸`-Shaped Two-Tier Stepped Jinshan Granite Retaining Walls + Intermediate Green Shrub Planter Ledges!
  for (const sgn of [-1, 1]) {
    // A) Sunken Cream-White Flagstone Side Court (`Y = -0.66m`)
    const scX0 = 2.95;
    const scX1 = 7.55;
    const scZ0 = 18.95;
    const scZ1 = 29.52;
    const nxC = 4;
    const nzC = 7;
    const dxC = (scX1 - scX0) / nxC;
    const dzC = (scZ1 - scZ0) / nzC;
    for (let ix = 0; ix < nxC; ix++) {
      for (let iz = 0; iz < nzC; iz++) {
        const xc = sgn * (scX0 + (ix + 0.5) * dxC);
        const zc = scZ0 + (iz + 0.5) * dzC;
        ab.addBox('plasterWhite', xc, -0.66 - 0.07, zc, dxC - 0.016, 0.14, dzC - 0.016, 0, 0.96, 0.52);
      }
    }

    // B) Outer South Two-Tier Stepped Retaining Wall + Intermediate Green Shrub Planter (`Z ∈ [18.88 .. 29.05m], |X| ∈ [7.55 .. 8.56m]`)
    // Lower coursed granite wall (`Y = -0.68m -> -0.30m`) + beveled coping
    ab.addBox('stoneWarm', sgn * 7.64, -0.49, 23.96, 0.22, 0.38, 10.18, 0, 0.89, 0.59);
    ab.addBox('stoneBlue', sgn * 7.63, -0.28, 23.96, 0.26, 0.06, 10.22, 0, 0.93, 0.62);
    // Intermediate stepped green shrub planter bed (`Y = -0.32m`, width `0.72m`)
    ab.addBox('shrubBase', sgn * 8.08, -0.36, 23.96, 0.72, 0.16, 10.04, 0, 0.90, 0.54);
    for (let sz = 19.45; sz <= 28.55; sz += 1.30) {
      shrubCenters.push([sgn * 8.08, -0.24, sz, 0.44]);
    }
    // Upper coursed granite retaining wall (`Y = -0.34m -> +0.06m`) + overhanging beveled coping cornice (`Y = +0.07m`)
    ab.addBox('stoneWarm', sgn * 8.48, -0.14, 23.52, 0.24, 0.40, 11.02, 0, 0.90, 0.59);
    ab.addBox('stoneBlue', sgn * 8.47, 0.07, 23.52, 0.30, 0.07, 11.08, 0, 0.94, 0.62);

    // C) 90° Inward Transverse Stepped Return (`Z ∈ [17.98 .. 18.96m], |X| ∈ [2.88 .. 8.58m]`) — 100% corner-sealed!
    ab.addBox('stoneWarm', sgn * 5.32, -0.49, 18.90, 4.86, 0.38, 0.22, 0, 0.89, 0.59);
    ab.addBox('stoneBlue', sgn * 5.32, -0.28, 18.91, 4.90, 0.06, 0.26, 0, 0.93, 0.62);
    // Close inner L-corner wall along `|X| = 2.95m, Z ∈ [18.00 .. 18.96m]` (`Y = -0.48m -> -0.10m`)
    ab.addBox('stoneWarm', sgn * 2.95, -0.29, 18.48, 0.22, 0.40, 0.96, 0, 0.89, 0.59);
    ab.addBox('stoneBlue', sgn * 2.94, -0.10, 18.48, 0.25, 0.055, 0.98, 0, 0.93, 0.62);
    // Full-span intermediate shrub bed extending all the way to the inner L-corner (`|X| ∈ [2.98 .. 8.48m]`)
    ab.addBox('shrubBase', sgn * 5.73, -0.30, 18.46, 5.50, 0.24, 0.78, 0, 0.90, 0.54);
    for (let sx = 3.34; sx <= 8.10; sx += 1.19) {
      shrubCenters.push([sgn * sx, -0.18, 18.46, 0.44]);
    }
    ab.addBox('stoneWarm', sgn * 6.12, -0.14, 18.04, 4.88, 0.40, 0.24, 0, 0.90, 0.59);
    ab.addBox('stoneBlue', sgn * 6.12, 0.07, 18.03, 4.94, 0.07, 0.30, 0, 0.94, 0.62);

    // D) Inner Middle Two-Tier Stepped Retaining Wall + Narrow Shrub Ledge (`Z ∈ [10.40 .. 18.08m], |X| ∈ [2.88 .. 3.78m]`)
    ab.addBox('stoneWarm', sgn * 2.95, -0.22, 14.24, 0.20, 0.20, 7.70, 0, 0.89, 0.59);
    ab.addBox('stoneBlue', sgn * 2.94, -0.10, 14.24, 0.24, 0.055, 7.74, 0, 0.93, 0.62);
    ab.addBox('shrubBase', sgn * 3.34, -0.16, 14.24, 0.62, 0.14, 7.56, 0, 0.90, 0.54);
    for (let sz = 10.95; sz <= 17.55; sz += 1.32) {
      shrubCenters.push([sgn * 3.34, -0.06, sz, 0.36]);
    }
    ab.addBox('stoneWarm', sgn * 3.70, -0.06, 14.24, 0.22, 0.26, 7.72, 0, 0.90, 0.59);
    ab.addBox('stoneBlue', sgn * 3.69, 0.07, 14.24, 0.28, 0.07, 7.78, 0, 0.94, 0.62);
    // Transverse cap closing north end of middle planter at `Z = 10.40m`
    ab.addBox('stoneBlue', sgn * 3.34, 0.07, 10.40, 0.96, 0.07, 0.28, 0, 0.94, 0.62);
    ab.addBox('stoneWarm', sgn * 3.34, -0.12, 10.40, 0.90, 0.32, 0.22, 0, 0.89, 0.59);

    // E) Inner North Cheek Wall & Carved Terminal Finial Post (`Z ∈ [3.68 .. 10.40m], |X| = 3.04m`)
    ab.addBox('stoneWarm', sgn * 3.04, -0.12, 7.04, 0.28, 0.36, 6.74, 0, 0.90, 0.59);
    ab.addBox('stoneBlue', sgn * 3.04, 0.07, 7.04, 0.34, 0.07, 6.80, 0, 0.94, 0.62);
    // Low carved square stair bollard post at north stair crest (`Z = 3.68m`) & stair foot (`Z = 6.22m`)
    for (const [pz, ph] of [
      [3.68, 0.36],
      [6.22, 0.26],
    ] as const) {
      ab.addBox('stoneBlue', sgn * 3.04, ph * 0.5, pz, 0.36, ph, 0.36, 0, 0.94, 0.63);
      ab.addBox('stoneWarm', sgn * 3.04, ph + 0.05, pz, 0.26, 0.10, 0.26, 0, 0.96, 0.64);
    }

    // F) South Terrace Retaining Walls (`Z = 29.00m`) + Symmetrical 6-Step Grand Terrace Staircase (`|X| ∈ [12.60 .. 17.60m], Z = 32.04 -> 28.98m`)!
    // 1. Inner South Retaining Wall between `凸` outer corner (`|X| = 8.55m`) and Grand Staircase (`|X| = 12.40m`)
    ab.addBox('stoneWarm', sgn * 10.48, -0.34, 29.00, 3.92, 0.72, 0.34, 0, 0.89, 0.59);
    ab.addBox('stoneBlue', sgn * 10.48, 0.06, 29.02, 4.00, 0.08, 0.42, 0, 0.94, 0.62);
    // Carved low stone balustrade atop the inner south retaining wall (`sohu486_img_00` / `allin1_1`!)
    ab.addBox('stoneBlue', sgn * 10.48, 0.15, 28.96, 3.88, 0.10, 0.22, 0, 0.93, 0.61);

    // 2. Symmetrical 6-Step Wide Jinshan Granite Grand Staircase (`width = 5.00m`, `Z = 32.04m -> 28.98m`, `Y = -0.68m -> 0.00m`)
    const stXCenter = sgn * 15.10;
    const stW = 4.92;
    const nGrandSteps = 6;
    const stZSouth = 32.04;
    const stZNorth = 28.98;
    const stRun = stZSouth - stZNorth;
    const stD = stRun / nGrandSteps;
    const stH = (0.0 - PANCHI_DY) / nGrandSteps;
    for (let gs = 0; gs < nGrandSteps; gs++) {
      const yT = PANCHI_DY + (gs + 1) * stH;
      const zc = stZSouth - (gs + 0.5) * stD;
      const bh = yT - PANCHI_DY + 0.10;
      ab.addBox('stoneWarm', stXCenter, yT - bh * 0.5, zc, stW, bh, stD + 0.05, 0, 0.95, 0.58);
      ab.addBox('stoneBlue', stXCenter, yT - 0.02, zc + stD * 0.47, stW, 0.04, 0.07, 0, 0.85, 0.62);
    }
    // Sloped Carved Granite Stair Cheek Walls & Inclined Balustrades (`东西登台石阶垂带斜石栏杆 + 望柱`)
    const slopePitch = Math.atan2(0.0 - PANCHI_DY, stRun);
    const slopeLen = Math.hypot(stRun, 0.0 - PANCHI_DY);
    for (const cheekX of [sgn * 12.46, sgn * 17.74]) {
      // Solid stepped/sloped masonry cheek base preventing any side gap under stairs
      for (let gs = 0; gs < nGrandSteps; gs++) {
        const yCheekTop = PANCHI_DY + (gs + 1) * stH + 0.22;
        const zc = stZSouth - (gs + 0.5) * stD;
        const chH = yCheekTop - PANCHI_DY + 0.10;
        ab.addBox('stoneBlue', cheekX, yCheekTop - chH * 0.5, zc, 0.30, chH, stD + 0.04, 0, 0.92, 0.61);
      }
      // Inclined top handrail & lower rail (`垂带斜扶手`)
      const midZ = 0.5 * (stZSouth + stZNorth);
      const midY = 0.5 * (PANCHI_DY + 0.0);
      ab.addBox('stoneWarm', cheekX, midY + 0.66, midZ, 0.22, 0.11, slopeLen + 0.12, 0, 0.95, 0.63, undefined, slopePitch);
      ab.addBox('stoneBlue', cheekX, midY + 0.38, midZ, 0.14, 0.14, slopeLen, 0, 0.91, 0.60, undefined, slopePitch);
      // Carved granite newel posts with lotus finials at bottom (`Z = 32.12m`), midpoint, and top (`Z = 28.92m`)!
      for (const [fracP, postH] of [
        [0.0, 0.84],
        [0.5, 0.80],
        [1.0, 0.86],
      ] as const) {
        const pz = THREE.MathUtils.lerp(stZSouth + 0.06, stZNorth - 0.06, fracP);
        const pyBase = THREE.MathUtils.lerp(PANCHI_DY, 0.0, fracP);
        ab.addBox('stoneWarm', cheekX, pyBase + postH * 0.5, pz, 0.26, postH, 0.26, 0, 0.95, 0.63);
        ab.addBox('stoneBlue', cheekX, pyBase + postH + 0.07, pz, 0.20, 0.14, 0.20, Math.PI * 0.25, 0.97, 0.65);
      }
    }

    // 3. Outer South Retaining Wing (`|X| ∈ [17.88 .. 22.8m]` along `Z = 29.00m`) tapering cleanly to `Y = 0.00m`
    const outerXEnd = sgn < 0 ? 22.8 : 22.2;
    const nOutSegs = 4;
    const dxOut = (outerXEnd - 17.88) / nOutSegs;
    for (let k = 0; k < nOutSegs; k++) {
      const xm = sgn * (17.88 + (k + 0.5) * dxOut);
      const yBot = evalLingxingBasinY(xm, 29.05) - 0.08;
      const hW = Math.max(0.14, 0.04 - yBot);
      ab.addBox('stoneWarm', xm, 0.04 - hW * 0.5, 29.00, dxOut + 0.03, hW, 0.32, 0, 0.90, 0.59);
      ab.addBox('stoneBlue', xm, 0.06, 29.01, dxOut + 0.04, 0.07, 0.38, 0, 0.94, 0.62);
    }

    // Clean North-South lawn retaining curb at `X = ±19.22m` (`Z ∈ [3.75 .. 28.95m]`) on the `Y = 0.00m` Upper Terrace
    ab.addBox('stoneBlue', sgn * 19.22, 0.03, 16.35, 0.28, 0.14, 25.3, 0, 0.91, 0.61);
  }

  // 3C. North Ginkgo Courtyard Stone Tree-Bed Terrace (`Z ∈ [-43.2 .. -29.2m], X ∈ [-18.5 .. +18.5m]`)
  // & 6-Band Alternating Jinshan Granite Flag-Raising Assembly Plaza (`Z ∈ [-75.2 .. -43.2m], X ∈ [-20.0 .. +24.2m]`)!
  ab.addBox('stoneWarm', 0.0, -0.02, -36.2, 39.5, 0.08, 14.2, 0, 0.93, 0.52);
  for (const [bx, bz, bw, bd] of [
    [-9.5, -39.2, 13.5, 5.2],
    [9.8, -38.8, 13.5, 5.2],
  ] as const) {
    ab.addBox('shrubBase', bx, 0.06, bz, bw - 0.32, 0.12, bd - 0.32, 0, 0.91, 0.52);
    ab.addBox('stoneBlue', bx, 0.09, bz - bd * 0.5, bw, 0.18, 0.22, 0, 0.89, 0.61);
    ab.addBox('stoneBlue', bx, 0.09, bz + bd * 0.5, bw, 0.18, 0.22, 0, 0.89, 0.61);
    ab.addBox('stoneBlue', bx - bw * 0.5, 0.09, bz, 0.22, 0.18, bd, 0, 0.89, 0.61);
    ab.addBox('stoneBlue', bx + bw * 0.5, 0.09, bz, 0.22, 0.18, bd, 0, 0.89, 0.61);
  }

  // 6 East-West Alternating Jinshan Granite & Bluestone Assembly Bands (`zone_b_east_north_2m_clean.png`!)
  const plazaW = 44.2;
  const plazaCx = 2.1;
  const bandD = 32.0 / 6.0;
  for (let b = 0; b < 6; b++) {
    const bz = -43.2 - (b + 0.5) * bandD;
    const isDarkBand = b % 2 === 1;
    ab.addBox(isDarkBand ? 'stoneBlue' : 'stoneWarm', plazaCx, -0.012, bz, plazaW, 0.08, bandD - 0.08, 0, 0.95, 0.52);
    ab.addBox('stoneBlue', plazaCx, -0.008, bz - bandD * 0.5, plazaW + 0.2, 0.085, 0.12, 0, 0.88, 0.58);
  }

  // Campus Flagpole Podium (`北侧升旗台` at `(1.5, 0, -72.4)` in front of `north_central_building`) + Hedge Backdrop!
  const fpX = 1.5;
  const fpZ = -72.4;
  ab.addBox('stoneWarm', fpX, 0.18, fpZ, 4.4, 0.36, 2.9, 0, 0.92, 0.58);
  ab.addBox('stoneBlue', fpX, 0.38, fpZ, 3.8, 0.08, 2.4, 0, 0.94, 0.61);
  // Carved low stone balustrade around 3 sides of Flagpole Podium (open steps on South!)
  for (const sgn of [-1, 1]) {
    ab.addBox('stoneBlue', fpX + sgn * 1.82, 0.68, fpZ, 0.12, 0.52, 2.3, 0, 0.92, 0.60);
    ab.addBox('stoneBlue', fpX + sgn * 1.82, 0.74, fpZ + 1.12, 0.22, 0.68, 0.22, 0, 0.94, 0.62);
    ab.addBox('stoneBlue', fpX + sgn * 1.82, 0.74, fpZ - 1.12, 0.22, 0.68, 0.22, 0, 0.94, 0.62);
  }
  ab.addBox('stoneBlue', fpX, 0.68, fpZ - 1.12, 3.64, 0.52, 0.12, 0, 0.92, 0.60);
  // Tapered brushed-metal flagpole (`Y = 0.42 .. 12.8m`) + finial + gentle morning vermilion flag accent
  ab.addCylinder('stoneWarm', fpX, 0.42, fpZ - 0.15, 12.65, 0.036, 0.082, 12, 0.95, 0.60);
  ab.addBox('brassGold', fpX, 12.74, fpZ - 0.15, 0.13, 0.13, 0.13, 0.4, 0.98, 0.64);
  ab.addBox('timberVermilion', fpX + 0.72, 11.88, fpZ - 0.15, 1.38, 0.92, 0.03, -0.12, 0.95, 0.54);

  // Neat green hedge border along north margin of Assembly Plaza (`Z = -74.9m`, `zone_b_east_north_2m_clean.png`!)
  for (const [hx, hw] of [
    [-10.2, 16.5],
    [13.2, 16.5],
  ] as const) {
    ab.addBox('stoneBlue', hx, 0.10, -74.85, hw, 0.20, 1.15, 0, 0.90, 0.60);
    ab.addBox('shrubBase', hx, 0.28, -74.85, hw - 0.24, 0.26, 0.88, 0, 0.89, 0.54);
    for (let sx = hx - hw * 0.42; sx <= hx + hw * 0.42; sx += 1.65) {
      shrubCenters.push([sx, 0.36, -74.85, 0.62]);
    }
  }

  // =========================================================================
  // 4. ZONE A-4: REFINED VINTAGE GINKGO TIME POSTBOX (`[16.5, 11.5]`) & GARDEN VIEWING STONE (`[19.8, 18.0]`)
  // =========================================================================
  const pbX = 16.5;
  const pbZ = 11.5;
  ab.addCylinder('stoneBlue', pbX, 0.0, pbZ, 0.16, 0.46, 0.50, 8, 0.89, 0.61);
  ab.addCylinder('postboxEmerald', pbX, 0.16, pbZ, 0.32, 0.27, 0.30, 20, 0.86, 0.60);
  ab.addCylinder('postboxEmerald', pbX, 0.32, pbZ, 1.32, 0.24, 0.245, 20, 0.91, 0.58);
  // Molded collar rings + cast-iron umbrella rain cap + finial knob
  ab.addCylinder('postboxEmerald', pbX, 0.84, pbZ, 0.89, 0.258, 0.258, 20, 0.88, 0.63);
  ab.addCylinder('postboxEmerald', pbX, 1.30, pbZ, 1.40, 0.305, 0.285, 20, 0.92, 0.63);
  ab.addCylinder('postboxEmerald', pbX, 1.40, pbZ, 1.56, 0.09, 0.28, 20, 0.94, 0.62);
  ab.addCylinder('brassGold', pbX, 1.56, pbZ, 1.64, 0.035, 0.055, 12, 0.96, 0.64);
  // Brass letter-slot frame & recessed dark letter mouth facing Courtyard West-South (`-X / +Z`)
  ab.addBox('brassGold', pbX - 0.18, 1.12, pbZ + 0.15, 0.06, 0.18, 0.26, 0.68, 0.94, 0.63);
  ab.addBox('darkMetal', pbX - 0.195, 1.14, pbZ + 0.162, 0.04, 0.045, 0.19, 0.68, 0.55, 0.60);

  // Carved Jinshan Garden Stone Viewing Bench (`树畔青石琴墩`) beside Ancient Ginkgo `G0` at `(19.8, 0.0, 18.0)`
  // Holds the 10,000x Macro Picked Golden Ginkgo Fan Leaf at `Y = 0.56m` (cleanly framed, zero empty ground dive!)
  const leafRockX = 19.8;
  const leafRockZ = 18.0;
  ab.addCylinder('stoneBlue', leafRockX, 0.0, leafRockZ, 0.14, 0.44, 0.48, 10, 0.86, 0.60);
  ab.addCylinder('stoneBlue', leafRockX, 0.14, leafRockZ, 0.44, 0.34, 0.36, 12, 0.88, 0.59);
  ab.addCylinder('stoneWarm', leafRockX, 0.44, leafRockZ, 0.55, 0.46, 0.44, 14, 0.95, 0.61);

  const root = ab.finalize(palette);

  // =========================================================================
  // 5. GONGBI MULTI-LEAF HEDGE SPRIGS FOR PANCHI CRESCENT & NORTH FLAG PLAZA
  // =========================================================================
  if (shrubCenters.length > 0) {
    const sprigGeom = getFineCamphorSprigGeometry();
    const sprigMat = createWumenBotanicalMaterial(BOTANICAL_KIND.CYPRESS_TUFT);
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const rng = makeBotanicalRng(20260301);

    for (let si = 0; si < shrubCenters.length; si++) {
      const [sx, sy, sz, rad] = shrubCenters[si];
      const nSprigs = 14;
      for (let k = 0; k < nSprigs; k++) {
        const ang = k * 2.39996 + si * 0.7;
        const u = (k + 0.5) / nSprigs;
        const r = rad * (0.20 + 0.76 * Math.sqrt(u));
        dummy.position.set(sx + Math.cos(ang) * r, sy + Math.cos(u * 1.3) * 0.16, sz + Math.sin(ang) * r);
        dummy.rotation.set(-0.18 + (1 - u) * 0.65, ang + (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.6, 'YXZ');
        dummy.scale.setScalar(0.88 + rng() * 0.32);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
        const shell = THREE.MathUtils.clamp(0.36 + (1 - u) * 0.56, 0.24, 0.98);
        cols.push(new THREE.Color(0.68 + shell * 0.28, 0.30 + rng() * 0.52, shell));
      }
    }

    const inst = new THREE.InstancedMesh(sprigGeom, sprigMat, mats.length);
    inst.name = 'ZoneA_HedgeSprigs_Instanced';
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

  // Mount Vertical `平江書院` Portal Calligraphy Tablet on West Face of Portal Pier (`X = 26.56m, Z = 19.45m`)!
  {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 768;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#6E716D';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(225, 220, 208, 0.25)';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
    ctx.fillStyle = '#201D1A';
    ctx.font = '600 112px "STKaiti", "KaiTi", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = ['平', '江', '書', '院'];
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, c.width * 0.5, 128 + idx * 165);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = createWumenArchMaterial({
      color: '#FFFFFF',
      map: tex,
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.36,
      washScale: 0.20,
      washStrength: 0.06,
      wetEdgeStrength: 0.10,
      paperBleed: 0.10,
      vertexColors: false,
    });
    const tablet = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 3.65), mat);
    tablet.position.set(26.57, 2.95, 19.35);
    tablet.rotation.y = -Math.PI * 0.5;
    tablet.name = 'PingjiangAcademy_WestPortalVerticalTablet';
    root.add(tablet);
  }

  // =========================================================================
  // 6. MOUNT 5,000x DYNAMIC VECTOR STELE RUBBING + 3 COMPANION STELES + 10,000x MACRO GINKGO LEAF!
  // =========================================================================
  const steleMicroEngine = new DynamicSteleMicroEngine(2048);
  const primarySteleFace = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.98), steleMicroEngine.material);
  primarySteleFace.position.set(13.5, 1.72, -15.862);
  primarySteleFace.name = 'PrimaryChangyuanStele_5000x_VectorMesh';
  root.add(primarySteleFace);

  const companionDefs: Array<{ pos: [number, number, number]; title: string; cols: readonly string[] }> = [
    {
      pos: [13.5, 1.72, -18.862],
      title: '重 修 大 成 殿 記',
      cols: ['清光緒八年歲在壬午', '重葺重檐歇山古殿', '丹楹刻桷禮樂昭明', '古柏雙立銀杏成林'],
    },
    {
      pos: [-13.5, 1.72, -15.862],
      title: '長 元 縣 學 碑 陰',
      cols: ['長洲元和同城設學', '名賢輩出文脈綿延', '泮橋流水清風入懷', '百年樹人薪火相傳'],
    },
    {
      pos: [-13.5, 1.72, -18.862],
      title: '平 江 學 宮 古 杏 記',
      cols: ['殿前古杏十有八株', '秋深霜降滿院流金', '晨鐘暮鼓書聲琅琅', '歲月留痕嘉木長青'],
    },
  ];
  for (const cd of companionDefs) {
    const cMat = createWumenArchMaterial({
      color: '#FFFFFF',
      map: createCompanionSteleTexture(cd.title, cd.cols),
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.38,
      washScale: 0.25,
      washStrength: 0.06,
      wetEdgeStrength: 0.10,
      paperBleed: 0.10,
      vertexColors: false,
    });
    // Mount on BOTH south (+Z) & north (-Z) faces of each companion stele so zero blank stone backs appear!
    const southFace = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.98), cMat);
    southFace.position.set(cd.pos[0], cd.pos[1], cd.pos[2]);
    root.add(southFace);

    const northFace = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.98), cMat);
    northFace.position.set(cd.pos[0], cd.pos[1], cd.pos[2] - 0.276);
    northFace.rotation.y = Math.PI;
    root.add(northFace);
  }

  // 10,000x Sculpted 3D Macro Golden Ginkgo Fan Leaf (40x18 smooth polar grid) resting on the Jinshan Viewing Stone at (19.8, 0.562, 18.0)!
  const ginkgoLeafMicroEngine = new DynamicGinkgoLeafMicroEngine(2048);
  const leafPos: number[] = [];
  const leafNrm: number[] = [];
  const leafUv: number[] = [];
  const leafCol: number[] = [];
  const leafInd: number[] = [];

  const leafRadius = 0.145;
  const petLen = leafRadius * 0.40;
  const fanSpread = 2.08;
  const nU = 40;
  const nV = 18;
  const leafQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04, -0.46, 0.03, 'YXZ'));
  const leafOrigin = new THREE.Vector3(0.042, 0.0, -0.095);
  const leafUp = new THREE.Vector3(0, 1, 0).applyQuaternion(leafQuat).normalize();
  const evalLeafLocal = (u: number, v: number): THREE.Vector3 => {
    if (v <= 0.14) {
      const tv = v / 0.14;
      const hw = leafRadius * 0.020 * (1.0 - tv * 0.18);
      return new THREE.Vector3((u - 0.5) * 2.0 * hw, leafRadius * 0.014 * tv, petLen * tv);
    }
    const tb = (v - 0.14) / 0.86;
    const ang = (u - 0.5) * fanSpread;
    const notch = Math.exp(-Math.pow((u - 0.5) / 0.075, 2.0)) * 0.34 * Math.pow(tb, 1.5);
    const scallop = 0.036 * Math.sin(u * Math.PI * 6.0) * Math.pow(tb, 1.4);
    const rad = leafRadius * tb * (1.0 - notch + scallop);
    const archY =
      leafRadius * (0.014 + 0.055 * Math.sin(tb * Math.PI) * Math.sin(u * Math.PI) - 0.08 * Math.pow(tb, 2.2) * Math.sin(u * Math.PI));
    return new THREE.Vector3(Math.sin(ang) * rad, archY, petLen + Math.cos(ang) * rad);
  };

  for (let iv = 0; iv <= nV; iv++) {
    const v = iv / nV;
    for (let iu = 0; iu <= nU; iu++) {
      const u = iu / nU;
      const pt = evalLeafLocal(u, v).applyQuaternion(leafQuat).add(leafOrigin);
      leafPos.push(pt.x, pt.y, pt.z);
      leafNrm.push(leafUp.x, leafUp.y, leafUp.z);
      leafUv.push(u, v);
      leafCol.push(0.96, 0.72, 0.90);
    }
  }
  for (let iv = 0; iv < nV; iv++) {
    for (let iu = 0; iu < nU; iu++) {
      const a = iv * (nU + 1) + iu;
      const b = a + 1;
      const c = a + (nU + 1);
      const d = c + 1;
      leafInd.push(a, c, b, b, c, d);
    }
  }

  const macroLeafGeom = new THREE.BufferGeometry();
  macroLeafGeom.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
  macroLeafGeom.setAttribute('normal', new THREE.Float32BufferAttribute(leafNrm, 3));
  macroLeafGeom.setAttribute('uv', new THREE.Float32BufferAttribute(leafUv, 2));
  macroLeafGeom.setAttribute('color', new THREE.Float32BufferAttribute(leafCol, 3));
  macroLeafGeom.setIndex(leafInd);
  macroLeafGeom.computeVertexNormals();

  const macroLeafMesh = new THREE.Mesh(macroLeafGeom, ginkgoLeafMicroEngine.material);
  macroLeafMesh.position.set(leafRockX, 0.562, leafRockZ);
  macroLeafMesh.name = 'PickedGinkgoLeaf_10000x_VectorMesh';
  root.add(macroLeafMesh);

  // Exact world point at `(u = 0.58, v = 0.68)` right beside the central V-cleft on the broad sunlit right lobe!
  const focalLeafWorld = evalLeafLocal(0.58, 0.68)
    .applyQuaternion(leafQuat)
    .add(leafOrigin)
    .add(new THREE.Vector3(leafRockX, 0.562, leafRockZ));

  scene.add(root);

  return {
    root,
    steleMicroEngine,
    ginkgoLeafMicroEngine,
    steleWorldCenter: new THREE.Vector3(13.5, 1.72, -15.862),
    ginkgoLeafWorldCenter: focalLeafWorld,
  };
}

/**
 * Shared authoritative 2021–2026 As-Built Modern Flat-Roofed Covered Colonnade polyline
 * (north from `平江書院` West Portal `Z = +15.2m` along `X = 26.5m` to East North Wing `Z = -62.5m`;
 * synced 1:1 with `campusMapOverlay.ts`!).
 */
export const CORRIDOR_MAIN_POLYLINE_XZ: ReadonlyArray<readonly [number, number]> = [
  [26.5, 15.2],
  [26.5, 1.5],
  [26.5, -11.5],
  [26.5, -33.3],
  [26.5, -62.5],
];

export const CORRIDOR_SPURS_XZ: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [26.5, -60.5],
    [31.2, -60.5],
  ],
];

/**
 * Shared authoritative Lingxing Plaza East Suzhou Cultural Wall (`粉墙黛瓦六角花窗景墙`, `X = 27.15m, Z ∈ [23.8 .. 52.8m]`).
 */
export const EAST_PLAZA_CULTURAL_WALL_XZ: ReadonlyArray<readonly [number, number]> = [
  [27.15, 52.8],
  [27.15, 23.8],
];

const exportCorridorSpinePoints = CORRIDOR_MAIN_POLYLINE_XZ;

function smoothstep01(a: number, b: number, v: number): number {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Continuous `C¹` Hermite elevation profile of the recessed `棂星广场` north basin (`Z ∈ [28.95 .. 53.2m]`):
 * - Flat `-0.68m` across `|X| <= 18.0m, Z <= 44.6m` (around `泮池`, `泮桥` south step, and East/West 6-step Grand Staircases);
 * - Smoothly grades back to `-0.015m` at `Z = 52.8m` (north of `長洲縣學` screen wall) and `X = -22.8 / +22.0m`.
 */
export function evalLingxingBasinY(x: number, z: number): number {
  const tz = smoothstep01(44.6, 52.8, z);
  const txW = smoothstep01(-18.0, -22.8, x);
  const txE = smoothstep01(18.0, 22.0, x);
  const edgeBlend = 1.0 - (1.0 - tz) * (1.0 - txW) * (1.0 - txE);
  return -0.68 * (1.0 - edgeBlend) + -0.015 * edgeBlend;
}

/**
 * Shared ground-truth surface elevation query across the central `泮池 -> 凸字形退台前庭 -> 拾级御道 -> 月台` zone
 * so fallen golden ginkgo leaves and props sit flush on every terrace, step, and sunken court with zero floating.
 */
export function getCentralForecourtSurfaceY(x: number, z: number): number {
  const ax = Math.abs(x);
  // Central 4-tier stepped ceremonial `御道` (`|X| <= 2.86m, Z ∈ [3.68 .. 29.55m]`)
  if (ax <= 2.86 && z >= 3.68 && z <= 29.55) {
    if (z >= 25.20) return -0.66;
    if (z >= 24.36) return THREE.MathUtils.lerp(-0.44, -0.66, (z - 24.36) / (25.20 - 24.36));
    if (z >= 18.80) return -0.44;
    if (z >= 17.96) return THREE.MathUtils.lerp(-0.28, -0.44, (z - 17.96) / (18.80 - 17.96));
    if (z >= 6.20) return -0.28;
    return THREE.MathUtils.lerp(0.0, -0.28, (z - 3.68) / (6.20 - 3.68));
  }
  // Sunken cream-white flagstone side courts (`|X| ∈ [2.86 .. 7.56m], Z ∈ [18.92 .. 29.55m]`)
  if (ax > 2.86 && ax <= 7.56 && z >= 18.92 && z <= 29.55) {
    return -0.66;
  }
  // Intermediate `凸`-shaped green shrub planter ledges
  if (
    (ax > 7.56 && ax <= 8.50 && z >= 18.85 && z <= 29.02) ||
    (ax > 3.68 && ax <= 8.50 && z >= 18.02 && z < 18.92)
  ) {
    return -0.28;
  }
  if (ax > 2.86 && ax <= 3.74 && z >= 10.40 && z < 18.02) {
    return -0.09;
  }
  // West & East 6-step Grand Terrace Staircases (`|X| ∈ [12.35 .. 17.85m], Z ∈ [28.98 .. 32.04m]`)
  if (ax >= 12.35 && ax <= 17.85 && z >= 28.98 && z <= 32.04) {
    return THREE.MathUtils.lerp(0.0, -0.68, (z - 28.98) / (32.04 - 28.98));
  }
  // Recessed Lingxing north plaza around Panchi (`Z > 29.00m`)
  if (z > 29.00 && z < 53.20 && x > -23.2 && x < 22.6) {
    return evalLingxingBasinY(x, z);
  }
  return 0.0;
}
