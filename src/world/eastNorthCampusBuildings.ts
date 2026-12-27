import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ARCH_SURFACE,
  createWumenArchMaterial,
  createWumenTranslucentGlassMaterial,
} from '@/rendering/wumenWatercolorMaterials';
import { BOTANICAL_KIND, createWumenBotanicalMaterial } from '@/rendering/wumenBotanicalMaterial';
import { getFineCamphorSprigGeometry, makeBotanicalRng } from '@/world/wumenFoliageSystem';

export interface EastNorthBuildingsHandle {
  readonly root: THREE.Group;
  readonly setUpperStoryCapVisible: (visible: boolean) => void;
}

type BldgBucket =
  | 'plasterWarm'
  | 'spandrelGrey'
  | 'whiteSill'
  | 'flatRoofGrey'
  | 'roofSlate'
  | 'graniteBase'
  | 'taihuStone'
  | 'aluminumCharcoal'
  | 'metalRailSilver'
  | 'curtainCream'
  | 'chestnutWood'
  | 'warmDeckWood'
  | 'sanctumWarm'
  | 'gardenLawn'
  | 'shrubGreen'
  | 'translucentGlass';

type BldgPalette = Record<BldgBucket, THREE.ShaderMaterial>;

class SuzhouCampusBuilder {
  private readonly buckets: Record<BldgBucket, THREE.BufferGeometry[]> = {
    plasterWarm: [],
    spandrelGrey: [],
    whiteSill: [],
    flatRoofGrey: [],
    roofSlate: [],
    graniteBase: [],
    taihuStone: [],
    aluminumCharcoal: [],
    metalRailSilver: [],
    curtainCream: [],
    chestnutWood: [],
    warmDeckWood: [],
    sanctumWarm: [],
    gardenLawn: [],
    shrubGreen: [],
    translucentGlass: [],
  };

  private seed = 6100;

  public nextPid(): number {
    this.seed += 1;
    return 0.08 + ((this.seed * 0.618033988749895) % 0.86);
  }

  public push(
    bucket: BldgBucket,
    geom: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    baseAo = 0.92,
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
      if (py < 0.85) ao *= THREE.MathUtils.lerp(0.84, 1.0, THREE.MathUtils.clamp(py / 0.85, 0, 1));

      col[i * 3] = THREE.MathUtils.clamp(ao, 0.24, 1.0);
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = partId;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.buckets[bucket].push(g);
  }

  public addBox(
    bucket: BldgBucket,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    yaw = 0,
    ao = 0.92,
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
    bucket: BldgBucket,
    cx: number,
    y0: number,
    cz: number,
    y1: number,
    rTop: number,
    rBot: number,
    segs = 14,
    ao = 0.91,
    curv = 0.58,
  ): void {
    const h = Math.max(0.01, y1 - y0);
    const geom = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    this.push(bucket, geom, new THREE.Matrix4().makeTranslation(cx, 0.5 * (y0 + y1), cz), ao, curv);
    geom.dispose();
  }

  /**
   * Builds a clean double-pitched Suzhou clay-tile roof (`小青瓦双坡屋面`) + flush cream-white `素白人字封山压边`.
   */
  public addPitchedRoofOnly(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    yEave: number,
    yRidge: number,
    ridgeAlongX = true,
    overhang = 0.62,
    omitGables = false,
  ): void {
    const cx = 0.5 * (x0 + x1);
    const cz = 0.5 * (z0 + z1);
    const w = x1 - x0;
    const d = z1 - z0;
    const rise = yRidge - yEave;
    const gPid = this.nextPid();

    if (!omitGables) {
      this.addBox('aluminumCharcoal', cx, yEave - 0.06, cz, w + 0.16, 0.12, d + 0.16, 0, 0.86, 0.61);
    }

    if (ridgeAlongX) {
      const halfSpan = d * 0.5 + overhang;
      const slopeLen = Math.hypot(halfSpan, rise);
      const slopeAng = Math.atan2(rise, halfSpan);

      if (!omitGables) {
        const shape = new THREE.Shape();
        shape.moveTo(-d * 0.5, 0);
        shape.lineTo(d * 0.5, 0);
        shape.lineTo(0, rise);
        shape.closePath();
        const gGeom = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
        const mG = new THREE.Matrix4().makeRotationY(Math.PI * 0.5);
        mG.setPosition(x0, yEave, cz);
        this.push('plasterWarm', gGeom, mG, 0.94, 0.55, gPid);
        gGeom.dispose();
      }

      for (const sgn of [-1, 1]) {
        const szMid = cz + sgn * (halfSpan * 0.5);
        const syMid = yEave + rise * 0.5 + 0.05;
        this.addBox('roofSlate', cx, syMid, szMid, w + (omitGables ? 0 : overhang * 0.7), 0.16, slopeLen, 0, 0.93, 0.58, undefined, sgn * slopeAng, 0);
        if (!omitGables) {
          for (const gx of [x0 + 0.12, x1 - 0.12]) {
            this.addBox('plasterWarm', gx, syMid + 0.08, szMid, 0.28, 0.22, slopeLen + 0.04, 0, 0.96, 0.56, gPid, sgn * slopeAng, 0);
            this.addBox('aluminumCharcoal', gx, syMid + 0.20, szMid, 0.32, 0.05, slopeLen + 0.06, 0, 0.93, 0.62, undefined, sgn * slopeAng, 0);
          }
        }
      }
      this.addBox('graniteBase', cx, yRidge + 0.12, cz, w + (omitGables ? 0 : overhang * 0.72), 0.22, 0.30, 0, 0.94, 0.62);
      this.addBox('aluminumCharcoal', cx, yRidge + 0.25, cz, w + (omitGables ? 0 : overhang * 0.76), 0.06, 0.34, 0, 0.95, 0.63);
    } else {
      const halfSpan = w * 0.5 + overhang;
      const slopeLen = Math.hypot(halfSpan, rise);
      const slopeAng = Math.atan2(rise, halfSpan);

      if (!omitGables) {
        const shape = new THREE.Shape();
        shape.moveTo(-w * 0.5, 0);
        shape.lineTo(w * 0.5, 0);
        shape.lineTo(0, rise);
        shape.closePath();
        const gGeom = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
        const mG = new THREE.Matrix4().makeTranslation(cx, yEave, z0);
        this.push('plasterWarm', gGeom, mG, 0.94, 0.55, gPid);
        gGeom.dispose();
      }

      for (const sgn of [-1, 1]) {
        const sxMid = cx + sgn * (halfSpan * 0.5);
        const syMid = yEave + rise * 0.5 + 0.05;
        this.addBox('roofSlate', sxMid, syMid, cz, slopeLen, 0.16, d + (omitGables ? 0 : overhang * 0.7), 0, 0.93, 0.58, undefined, 0, -sgn * slopeAng);
        if (!omitGables) {
          for (const gz of [z0 + 0.12, z1 - 0.12]) {
            this.addBox('plasterWarm', sxMid, syMid + 0.08, gz, slopeLen + 0.04, 0.22, 0.28, 0, 0.96, 0.56, gPid, 0, -sgn * slopeAng);
            this.addBox('aluminumCharcoal', sxMid, syMid + 0.20, gz, slopeLen + 0.06, 0.05, 0.32, 0, 0.93, 0.62, undefined, 0, -sgn * slopeAng);
          }
        }
      }
      this.addBox('graniteBase', cx, yRidge + 0.12, cz, 0.30, 0.22, d + (omitGables ? 0 : overhang * 0.72), 0, 0.94, 0.62);
      this.addBox('aluminumCharcoal', cx, yRidge + 0.25, cz, 0.34, 0.06, d + (omitGables ? 0 : overhang * 0.76), 0, 0.95, 0.63);
    }
  }

  /**
   * Adds a projecting Suzhou clay-tile 1F window drip pent-eave (`一层窗顶小青瓦滴水短披檐`, verified from `sohu604_img_08.jpg`!).
   */
  public add1FDripPentEave(
    face: 'north' | 'south' | 'east' | 'west',
    fixedCoord: number,
    centerSpan: number,
    spanWidth: number,
    yTopWindow: number,
    projDepth = 0.44,
  ): void {
    const rise = 0.24;
    const slopeLen = Math.hypot(projDepth, rise);
    const slopeAng = Math.atan2(rise, projDepth);
    const yMid = yTopWindow + 0.10 + rise * 0.5;
    const w = spanWidth + 0.36;

    if (face === 'north' || face === 'south') {
      const sgn = face === 'south' ? 1 : -1;
      const zMid = fixedCoord + sgn * (projDepth * 0.5 + 0.02);
      this.addBox('roofSlate', centerSpan, yMid, zMid, w, 0.08, slopeLen, 0, 0.92, 0.59, undefined, sgn * slopeAng, 0);
      // Scalloped drip eave fascia & white end brackets
      this.addBox('aluminumCharcoal', centerSpan, yTopWindow + 0.09, fixedCoord + sgn * (projDepth + 0.03), w + 0.04, 0.06, 0.05, 0, 0.88, 0.63);
      for (const ox of [-w * 0.46, w * 0.46]) {
        this.addBox('plasterWarm', centerSpan + ox, yTopWindow + 0.06, fixedCoord + sgn * 0.16, 0.09, 0.16, 0.26, 0, 0.91, 0.57);
      }
    } else {
      const sgn = face === 'east' ? 1 : -1;
      const xMid = fixedCoord + sgn * (projDepth * 0.5 + 0.02);
      this.addBox('roofSlate', xMid, yMid, centerSpan, slopeLen, 0.08, w, 0, 0.92, 0.59, undefined, 0, -sgn * slopeAng);
      this.addBox('aluminumCharcoal', fixedCoord + sgn * (projDepth + 0.03), yTopWindow + 0.09, centerSpan, 0.05, 0.06, w + 0.04, 0, 0.88, 0.63);
      for (const oz of [-w * 0.46, w * 0.46]) {
        this.addBox('plasterWarm', fixedCoord + sgn * 0.16, yTopWindow + 0.06, centerSpan + oz, 0.26, 0.16, 0.09, 0, 0.91, 0.57);
      }
    }
  }

  /**
   * Builds a cool slate-ash grey flat-roofed contemporary Suzhou foyer / connecting wing (`#808B92`) with white parapet.
   */
  public addFlatFoyerWing(x0: number, x1: number, z0: number, z1: number, yTop: number): void {
    const cx = 0.5 * (x0 + x1);
    const cz = 0.5 * (z0 + z1);
    const w = x1 - x0;
    const d = z1 - z0;
    const wPid = this.nextPid();
    this.addBox('graniteBase', cx, 0.22, cz, w + 0.12, 0.44, d + 0.12, 0, 0.89, 0.60);
    this.addBox('plasterWarm', cx, 0.44 + (yTop - 0.58) * 0.5, cz, w, yTop - 0.58, d, 0, 0.94, 0.55, wPid);
    this.addBox('flatRoofGrey', cx, yTop - 0.10, cz, Math.max(0.4, w - 0.48), 0.14, Math.max(0.4, d - 0.48), 0, 0.92, 0.52);
    for (const sx of [x0 + 0.14, x1 - 0.14]) {
      this.addBox('plasterWarm', sx, yTop - 0.01, cz, 0.28, 0.22, d, 0, 0.95, 0.56, wPid);
      this.addBox('aluminumCharcoal', sx, yTop + 0.12, cz, 0.30, 0.05, d + 0.02, 0, 0.93, 0.62);
    }
    for (const sz of [z0 + 0.14, z1 - 0.14]) {
      this.addBox('plasterWarm', cx, yTop - 0.01, sz, w, 0.22, 0.28, 0, 0.95, 0.56, wPid);
      this.addBox('aluminumCharcoal', cx, yTop + 0.12, sz, w + 0.02, 0.05, 0.30, 0, 0.93, 0.62);
    }
  }

  /**
   * Builds ONE authentic Pingjiang Experimental School Bright Window (`SPEC.md §3.3.3` & `sohu604_img_08.jpg`):
   * - White micro-projecting window sill (`白色微挑窗台石`)
   * - Recessed `10cm` reveal + dark charcoal (`#2E353B`) aluminum outer frame
   * - Upper 3-grid horizontal transom lights (`上三格横亮子窗`, ~0.46m) + Lower 3-sash sliding clear glass (`下三扇通透推拉玻璃窗扇`, ~1.24m)
   * - Pale-celadon translucent sky-light glass pane (`淡青天光半透玻璃面片`)
   * - Inner lower-half slender silver-grey metallic anti-fall guard bars (`窗内下半部细金属防坠护栏`)
   * - Left & right pale cream-white curtain pleats (`两侧素雅米白窗帘褶边`)
   */
  public addSingleSchoolBrightWindow(
    face: 'north' | 'south' | 'east' | 'west',
    fixedCoord: number,
    centerSpan: number,
    winW: number,
    yLow: number,
    yHigh: number,
    options: {
      warmAcademyWood?: boolean;
      has1FDripEave?: boolean;
      hasBackingRoomTint?: boolean;
    } = {},
  ): void {
    const winH = Math.max(0.75, yHigh - yLow);
    const yc = 0.5 * (yLow + yHigh);
    const transomRatio = 0.725; // lower ~1.24m sliding sashes + upper ~0.46m transom lights!
    const yTransom = yLow + winH * transomRatio;
    const lowerH = yTransom - yLow;
    const frameBkt: BldgBucket = options.warmAcademyWood ? 'chestnutWood' : 'aluminumCharcoal';
    const hasRoomBack = options.hasBackingRoomTint ?? true;

    if (face === 'north' || face === 'south') {
      const sgn = face === 'south' ? 1 : -1;
      // 1. Projecting white window-sill stone (`白色微挑窗台石`) + subtle plaster reveal surround
      this.addBox('whiteSill', centerSpan, yLow - 0.045, fixedCoord + sgn * 0.065, winW + 0.20, 0.085, 0.17, 0, 0.96, 0.60);
      // 2. Deep interior shadow/room backing plane (`11cm` behind wall face so translucent glass shows crisp room depth, curtains & safety bars!)
      if (hasRoomBack) {
        this.addBox('spandrelGrey', centerSpan, yc, fixedCoord - sgn * 0.025, winW - 0.04, winH - 0.04, 0.03, 0, 0.46, 0.50);
      }
      // 3. Gathered pale cream-white curtain pleats (`两侧素雅米白窗帘褶边`) inside left & right margins of lower sash!
      const curtW = Math.min(0.24, winW * 0.11);
      for (const side of [-1, 1]) {
        const cxCurt = centerSpan + side * (winW * 0.5 - curtW * 0.62 - 0.04);
        this.addBox('curtainCream', cxCurt, yLow + lowerH * 0.52, fixedCoord - sgn * 0.004, curtW * 0.48, lowerH - 0.06, 0.032, 0, 0.96, 0.60);
        this.addBox('curtainCream', cxCurt - side * curtW * 0.34, yLow + lowerH * 0.52, fixedCoord - sgn * 0.008, curtW * 0.36, lowerH - 0.06, 0.028, 0, 0.90, 0.58);
      }
      // 4. Inner lower-half slender metallic anti-fall guard bars (`窗内下半部细金属防坠护栏`, `sohu604_img_08.jpg`!)
      if (!options.warmAcademyWood && lowerH > 0.72) {
        const guardH = Math.min(0.42, lowerH * 0.35);
        this.addBox('metalRailSilver', centerSpan, yLow + guardH, fixedCoord + sgn * 0.006, winW - 0.08, 0.024, 0.024, 0, 0.94, 0.62);
        const nBars = Math.max(5, Math.round(winW / 0.24));
        for (let b = 1; b < nBars; b++) {
          const bx = centerSpan - winW * 0.5 + (b / nBars) * winW;
          this.addBox('metalRailSilver', bx, yLow + guardH * 0.5, fixedCoord + sgn * 0.006, 0.018, guardH, 0.018, 0, 0.92, 0.62);
        }
      }
      // 5. Translucent Pale-Celadon Sky-Light Glass Pane (`淡青天光半透玻璃面片`)
      this.addBox('translucentGlass', centerSpan, yc, fixedCoord + sgn * 0.022, winW - 0.05, winH - 0.05, 0.016, 0, 0.95, 0.52);
      // 6. Recessed Dark-Charcoal (`#2E353B`) Aluminum Outer Frame + Upper 3-Grid Transom + Lower 3-Sash Sliding Mullions!
      const fZ = fixedCoord + sgn * 0.036;
      this.addBox(frameBkt, centerSpan, yHigh - 0.025, fZ, winW + 0.04, 0.055, 0.065, 0, 0.88, 0.62);
      this.addBox(frameBkt, centerSpan, yLow + 0.025, fZ, winW + 0.04, 0.052, 0.065, 0, 0.88, 0.62);
      this.addBox(frameBkt, centerSpan - winW * 0.5, yc, fZ, 0.055, winH + 0.02, 0.065, 0, 0.88, 0.62);
      this.addBox(frameBkt, centerSpan + winW * 0.5, yc, fZ, 0.055, winH + 0.02, 0.065, 0, 0.88, 0.62);
      // Horizontal transom bar (`横亮子分隔中挺`)
      this.addBox(frameBkt, centerSpan, yTransom, fZ + sgn * 0.004, winW, 0.052, 0.068, 0, 0.89, 0.63);
      // 2 vertical mullions dividing BOTH Upper 3-Grid Transom (`上三格亮子`) & Lower 3-Sash Sliding Panes (`下三扇推拉窗`)!
      for (const ox of [-1 / 6, 1 / 6]) {
        const mx = centerSpan + ox * winW * 1.0;
        // Upper transom vertical bar
        this.addBox(frameBkt, mx, 0.5 * (yTransom + yHigh), fZ, 0.042, yHigh - yTransom, 0.055, 0, 0.89, 0.62);
        // Lower sliding sash meeting stile + inner bottom sash rail
        this.addBox(frameBkt, mx, 0.5 * (yLow + yTransom), fZ - sgn * 0.006, 0.046, lowerH, 0.052, 0, 0.88, 0.62);
      }
    } else {
      const sgn = face === 'east' ? 1 : -1;
      this.addBox('whiteSill', fixedCoord + sgn * 0.065, yLow - 0.045, centerSpan, 0.17, 0.085, winW + 0.20, 0, 0.96, 0.60);
      if (hasRoomBack) {
        this.addBox('spandrelGrey', fixedCoord - sgn * 0.025, yc, centerSpan, 0.03, winH - 0.04, winW - 0.04, 0, 0.46, 0.50);
      }
      const curtW = Math.min(0.24, winW * 0.11);
      for (const side of [-1, 1]) {
        const czCurt = centerSpan + side * (winW * 0.5 - curtW * 0.62 - 0.04);
        this.addBox('curtainCream', fixedCoord - sgn * 0.004, yLow + lowerH * 0.52, czCurt, 0.032, lowerH - 0.06, curtW * 0.48, 0, 0.96, 0.60);
        this.addBox('curtainCream', fixedCoord - sgn * 0.008, yLow + lowerH * 0.52, czCurt - side * curtW * 0.34, 0.028, lowerH - 0.06, curtW * 0.36, 0, 0.90, 0.58);
      }
      if (!options.warmAcademyWood && lowerH > 0.72) {
        const guardH = Math.min(0.42, lowerH * 0.35);
        this.addBox('metalRailSilver', fixedCoord + sgn * 0.006, yLow + guardH, centerSpan, 0.024, 0.024, winW - 0.08, 0, 0.94, 0.62);
        const nBars = Math.max(4, Math.round(winW / 0.26));
        for (let b = 1; b < nBars; b++) {
          const bz = centerSpan - winW * 0.5 + (b / nBars) * winW;
          this.addBox('metalRailSilver', fixedCoord + sgn * 0.006, yLow + guardH * 0.5, bz, 0.018, guardH, 0.018, 0, 0.92, 0.62);
        }
      }
      this.addBox('translucentGlass', fixedCoord + sgn * 0.022, yc, centerSpan, 0.016, winH - 0.05, winW - 0.05, 0, 0.95, 0.52);
      const fX = fixedCoord + sgn * 0.036;
      this.addBox(frameBkt, fX, yHigh - 0.025, centerSpan, 0.065, 0.055, winW + 0.04, 0, 0.88, 0.62);
      this.addBox(frameBkt, fX, yLow + 0.025, centerSpan, 0.065, 0.052, winW + 0.04, 0, 0.88, 0.62);
      this.addBox(frameBkt, fX, yc, centerSpan - winW * 0.5, 0.065, winH + 0.02, 0.055, 0, 0.88, 0.62);
      this.addBox(frameBkt, fX, yc, centerSpan + winW * 0.5, 0.065, winH + 0.02, 0.055, 0, 0.88, 0.62);
      this.addBox(frameBkt, fX + sgn * 0.004, yTransom, centerSpan, 0.068, 0.052, winW, 0, 0.89, 0.63);
      for (const oz of [-1 / 6, 1 / 6]) {
        const mz = centerSpan + oz * winW;
        this.addBox(frameBkt, fX, 0.5 * (yTransom + yHigh), mz, 0.055, yHigh - yTransom, 0.042, 0, 0.89, 0.62);
        this.addBox(frameBkt, fX - sgn * 0.006, 0.5 * (yLow + yTransom), mz, 0.052, lowerH, 0.046, 0, 0.88, 0.62);
      }
    }

    if (options.has1FDripEave) {
      this.add1FDripPentEave(face, fixedCoord, centerSpan, winW, yHigh);
    }
  }

  /**
   * Adds a horizontal band of authentic Pingjiang School Bright Windows + optional vertical grey spandrel recesses (`浅中灰竖向窗间凹槽连带`)!
   */
  public addRecessedWindowBand(
    face: 'north' | 'south' | 'east' | 'west',
    fixedCoord: number,
    span0: number,
    span1: number,
    yLow: number,
    yHigh: number,
    bayPitch = 3.5,
    winWidthRatio = 0.64,
    warmWood = false,
    options: {
      has1FDripEave?: boolean;
      spandrelBandY?: readonly [number, number];
      everyAltBaySpandrel?: boolean;
    } = {},
  ): void {
    const L = span1 - span0;
    if (L < 2.0) return;
    const nWin = Math.max(1, Math.round(L / bayPitch));
    const step = L / nWin;
    const winW = Math.min(2.48, step * winWidthRatio);

    for (let k = 0; k < nWin; k++) {
      const c = span0 + (k + 0.5) * step;
      // Optional `浅中灰竖向窗间凹槽连带` uniting 1F~3F window stacks (`sohu604_img_08.jpg`!)
      if (options.spandrelBandY && (!options.everyAltBaySpandrel || k % 2 === 1)) {
        const [sy0, sy1] = options.spandrelBandY;
        const sh = sy1 - sy0;
        const syc = 0.5 * (sy0 + sy1);
        if (face === 'north' || face === 'south') {
          const sgn = face === 'south' ? 1 : -1;
          this.addBox('spandrelGrey', c, syc, fixedCoord + sgn * 0.012, winW + 0.16, sh, 0.03, 0, 0.90, 0.53);
        } else {
          const sgn = face === 'east' ? 1 : -1;
          this.addBox('spandrelGrey', fixedCoord + sgn * 0.012, syc, c, 0.03, sh, winW + 0.16, 0, 0.90, 0.53);
        }
      }
      this.addSingleSchoolBrightWindow(face, fixedCoord, c, winW, yLow, yHigh, {
        warmAcademyWood: warmWood,
        has1FDripEave: options.has1FDripEave,
      });
    }
  }

  /**
   * Builds a 2F/3F Contemporary-Suzhou Veranda Guardrail Segment (`SPEC §3.3.3` & `sohu604_img_07.jpg` / `people_large_2.jpg`):
   * - `0.85m` solid white masonry half-wall (`素白实心砌体半墙栏板`) + crisp white coping
   * - Upper `0.30m` silver-white / light-grey dual-horizontal-bar metallic safety guardrail (`银白/浅灰双横杆金属安全护栏`, total height `1.15m`)
   * - ZERO temple-red/chestnut wood handrails!
   */
  public addVerandaHalfWallAndDualMetalRail(x0: number, x1: number, floorY: number, zRail: number): void {
    const w = x1 - x0;
    if (w < 0.4) return;
    const cx = 0.5 * (x0 + x1);
    const pPid = this.nextPid();

    // 0.85m solid white masonry parapet + subtle coping lip
    this.addBox('plasterWarm', cx, floorY + 0.425, zRail, w, 0.85, 0.18, 0, 0.95, 0.56, pPid);
    this.addBox('whiteSill', cx, floorY + 0.865, zRail, w + 0.04, 0.045, 0.22, 0, 0.97, 0.60);

    // Upper 0.30m silver-grey dual-horizontal-bar metallic safety railing (middle bar @ +1.00m, top bar @ +1.15m!)
    this.addBox('metalRailSilver', cx, floorY + 1.00, zRail, w, 0.032, 0.038, 0, 0.95, 0.62);
    this.addBox('metalRailSilver', cx, floorY + 1.15, zRail, w, 0.038, 0.046, 0, 0.96, 0.63);
    const nPosts = Math.max(2, Math.round(w / 1.70));
    for (let i = 0; i <= nPosts; i++) {
      const px = x0 + (i / nPosts) * w;
      this.addBox('metalRailSilver', px, floorY + 1.015, zRail, 0.032, 0.30, 0.036, 0, 0.94, 0.62);
    }
  }

  /**
   * Builds a 1F Low-Grade Corridor Slender-Frame Glass Safety Enclosure (`1F 低年级走廊细框玻璃安全围护`, `SPEC §3.3.3`).
   */
  public add1FVerandaGlassSafetyEnclosure(x0: number, x1: number, floorY: number, zRail: number): void {
    const w = x1 - x0;
    if (w < 0.5) return;
    const cx = 0.5 * (x0 + x1);
    this.addBox('graniteBase', cx, floorY + 0.11, zRail, w, 0.22, 0.20, 0, 0.92, 0.58);
    this.addBox('metalRailSilver', cx, floorY + 1.08, zRail, w, 0.038, 0.045, 0, 0.95, 0.62);
    this.addBox('metalRailSilver', cx, floorY + 0.24, zRail, w, 0.030, 0.038, 0, 0.93, 0.62);
    this.addBox('translucentGlass', cx, floorY + 0.66, zRail, w - 0.06, 0.80, 0.016, 0, 0.95, 0.52);
    const nPosts = Math.max(2, Math.round(w / 1.70));
    for (let i = 0; i <= nPosts; i++) {
      const px = x0 + (i / nPosts) * w;
      this.addBox('metalRailSilver', px, floorY + 0.66, zRail, 0.034, 0.86, 0.038, 0, 0.94, 0.62);
    }
  }

  /**
   * Builds a multi-story Contemporary-Suzhou Colonnaded Teaching Hall (`当代苏式外廊3层教学楼`, `SPEC §3.3.3`):
   * - White structural square columns & horizontal cantilever beams (`素白结构方柱与横向挑廊梁带`)
   * - Medium-light grey vertical spandrel recesses (`浅中灰竖向窗间凹槽连带`, 1F~3F unified)
   * - 1F window `小青瓦滴水短披檐` & 1F corridor slender-frame glass safety enclosure
   * - 2F & 3F `0.85m` white half-wall + `0.30m` silver-grey dual-bar metal safety guardrail (ZERO temple-red wood columns/handrails!)
   * - True `上三格亮子 + 下三扇通透推拉玻璃` bright windows on all faces
   */
  public addSuzhouTeachingHall(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    stories: number,
    yEave: number,
    yRidge: number,
    hasSouthVeranda = true,
  ): void {
    const cx = 0.5 * (x0 + x1);
    const cz = 0.5 * (z0 + z1);
    const w = x1 - x0;
    const d = z1 - z0;
    const plinthH = 0.46;
    const corrDepth = hasSouthVeranda && d >= 10.2 ? 2.40 : 0.0;
    const coreZ1 = z1 - corrDepth;
    const coreCz = 0.5 * (z0 + coreZ1);
    const coreD = coreZ1 - z0;
    const wallPid = this.nextPid();

    this.addBox('graniteBase', cx, plinthH * 0.5, cz, w + 0.16, plinthH, d + 0.16, 0, 0.89, 0.60);

    const bodyH = yEave - plinthH;
    this.addBox('plasterWarm', cx, plinthH + bodyH * 0.5, coreCz, w, bodyH, coreD, 0, 0.95, 0.55, wallPid);

    const fh = bodyH / stories;
    const nCols = Math.max(3, Math.round((w - 1.0) / 3.55));

    // North facade white structural pilasters framing the vertical window stacks
    for (let k = 0; k <= nCols; k++) {
      const px = x0 + 0.45 + (k / nCols) * (w - 0.90);
      this.addBox('plasterWarm', px, plinthH + bodyH * 0.5, z0 - 0.03, 0.30, bodyH, 0.08, 0, 0.96, 0.57, wallPid);
    }

    for (let fl = 0; fl < stories; fl++) {
      const yb = plinthH + fl * fh;
      if (fl > 0) {
        // Clean white horizontal floor slab & cantilever veranda beam (`素白横向挑廊梁带`)
        this.addBox('plasterWarm', cx, yb, cz, w + 0.14, 0.22, d + 0.14, 0, 0.95, 0.58, wallPid);
      }
      // North exterior bright windows (with 1F~3F vertical grey spandrel bands & 1F drip pent-eaves!)
      this.addRecessedWindowBand('north', z0, x0 + 0.6, x1 - 0.6, yb + 0.92, yb + fh - 0.44, (w - 1.2) / nCols, 0.65, false, {
        has1FDripEave: fl === 0,
        spandrelBandY: fl === 1 ? [plinthH + 0.90, yEave - 0.42] : undefined,
        everyAltBaySpandrel: true,
      });
      // South facade / inner corridor bright windows
      this.addRecessedWindowBand('south', coreZ1, x0 + 1.0, x1 - 1.0, yb + 0.92, yb + fh - 0.44, 3.6, 0.62, false, {
        has1FDripEave: fl === 0 && corrDepth < 0.5,
        spandrelBandY: fl === 1 && corrDepth < 0.5 ? [plinthH + 0.90, yEave - 0.42] : undefined,
        everyAltBaySpandrel: true,
      });

      if (corrDepth > 0.5) {
        // West & East white veranda end walls
        for (const gx of [x0 + 0.16, x1 - 0.16]) {
          this.addBox('plasterWarm', gx, yb + fh * 0.5, z1 - corrDepth * 0.5, 0.32, fh, corrDepth, 0, 0.94, 0.55, wallPid);
        }
        if (fl === 0) {
          // 1F veranda: leave central entrance bay open with steps, flank with slender-frame glass safety enclosure!
          const midOpen0 = cx - 1.8;
          const midOpen1 = cx + 1.8;
          this.add1FVerandaGlassSafetyEnclosure(x0 + 0.32, midOpen0 - 0.15, yb, z1 - 0.13);
          this.add1FVerandaGlassSafetyEnclosure(midOpen1 + 0.15, x1 - 0.32, yb, z1 - 0.13);
          this.addBox('graniteBase', cx, 0.15, z1 + 0.28, 3.6, 0.30, 0.58, 0, 0.91, 0.60);
        } else {
          // 2F & 3F veranda: 0.85m solid white half-wall + 0.30m silver-grey dual-bar metal guardrail!
          this.addVerandaHalfWallAndDualMetalRail(x0 + 0.32, x1 - 0.32, yb, z1 - 0.13);
        }
        // Plumb square white structural columns (`素白方柱`) + upper white tie beam
        for (let k = 1; k < nCols; k++) {
          const px = x0 + 0.45 + (k / nCols) * (w - 0.90);
          this.addBox('plasterWarm', px, yb + fh * 0.5, z1 - 0.14, 0.30, fh, 0.30, 0, 0.95, 0.57, wallPid);
        }
        this.addBox('plasterWarm', cx, yb + fh - 0.15, z1 - 0.14, w, 0.28, 0.28, 0, 0.94, 0.56, wallPid);
      }
    }

    // Gable end windows
    for (let fl = 0; fl < stories; fl++) {
      const yb = plinthH + fl * fh;
      this.addRecessedWindowBand('west', x0, z0 + 1.4, coreZ1 - 1.4, yb + 0.98, yb + fh - 0.48, 3.8, 0.52, false, {
        has1FDripEave: fl === 0,
      });
      this.addRecessedWindowBand('east', x1, z0 + 1.4, coreZ1 - 1.4, yb + 0.98, yb + fh - 0.48, 3.8, 0.52, false, {
        has1FDripEave: fl === 0,
      });
    }

    this.addPitchedRoofOnly(x0, x1, z0, z1, yEave, yRidge, true, 0.64);
  }

  /**
   * Builds a Black Square Suzhou Palace-Frame Courtyard Post Lantern (`黑色方形苏式庭院宫灯`, verified in `sohu604_img_08.jpg`!).
   */
  public addSuzhouSquareGardenLantern(lx: number, lz: number, yaw = 0): void {
    this.addBox('graniteBase', lx, 0.08, lz, 0.28, 0.16, 0.28, yaw, 0.89, 0.61);
    this.addBox('aluminumCharcoal', lx, 1.28, lz, 0.075, 2.26, 0.075, yaw, 0.88, 0.63);
    // Top crossbar scroll arm + suspended black square palace lantern cage + warm silk paper core
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const armOff = 0.26;
    const hx = lx + cosY * armOff;
    const hz = lz - sinY * armOff;
    this.addBox('aluminumCharcoal', lx + cosY * 0.14, 2.36, lz - sinY * 0.14, 0.36, 0.045, 0.045, yaw, 0.90, 0.63);
    this.addBox('roofSlate', hx, 2.28, hz, 0.34, 0.07, 0.34, yaw, 0.92, 0.62);
    this.addBox('sanctumWarm', hx, 2.11, hz, 0.21, 0.25, 0.21, yaw, 0.98, 0.54);
    // 4 black corner stiles of the square lantern cage
    for (const sx of [-0.115, 0.115]) {
      for (const sz of [-0.115, 0.115]) {
        const cx = hx + sx * cosY + sz * sinY;
        const cz = hz - sx * sinY + sz * cosY;
        this.addBox('aluminumCharcoal', cx, 2.11, cz, 0.024, 0.27, 0.024, yaw, 0.88, 0.64);
      }
    }
    this.addBox('aluminumCharcoal', hx, 1.97, hz, 0.26, 0.035, 0.26, yaw, 0.88, 0.63);
  }

  /**
   * Builds a sculpted multi-lobed Suzhou Taihu Rockery composition (`太湖石峰置石`).
   */
  public addTaihuRockeryPeak(rx: number, rz: number, scale = 1.0, yaw = 0.3): void {
    const baseG = new THREE.DodecahedronGeometry(0.68 * scale, 1);
    const mBase = new THREE.Matrix4().compose(
      new THREE.Vector3(rx, 0.42 * scale, rz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, yaw, -0.1)),
      new THREE.Vector3(1.15, 0.78, 0.82),
    );
    this.push('taihuStone', baseG, mBase, 0.84, 0.63);

    const peakG = new THREE.DodecahedronGeometry(0.56 * scale, 1);
    const mPeak = new THREE.Matrix4().compose(
      new THREE.Vector3(rx + 0.12 * scale, 1.18 * scale, rz - 0.06 * scale),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, yaw + 0.7, 0.22)),
      new THREE.Vector3(0.76, 1.48, 0.64),
    );
    this.push('taihuStone', peakG, mPeak, 0.91, 0.65);

    const sideG = new THREE.DodecahedronGeometry(0.42 * scale, 1);
    const mSide = new THREE.Matrix4().compose(
      new THREE.Vector3(rx - 0.56 * scale, 0.52 * scale, rz + 0.24 * scale),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, yaw - 0.5, -0.16)),
      new THREE.Vector3(1.05, 0.95, 0.78),
    );
    this.push('taihuStone', sideG, mSide, 0.87, 0.63);

    baseG.dispose();
    peakG.dispose();
    sideG.dispose();
  }

  public finalize(palette: BldgPalette, name = 'ZoneB_EastAndNorth_ContemporarySuzhou_Buildings'): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    (Object.keys(this.buckets) as BldgBucket[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, palette[key]);
      mesh.name = `${name}_${key}`;
      const isGlass = key === 'translucentGlass';
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = !isGlass;
      if (isGlass) mesh.renderOrder = 12;
      group.add(mesh);
    });
    return group;
  }
}

function createPingjiangAcademyPlaqueTexture(): THREE.CanvasTexture {
  const W = 768;
  const H = 240;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2B3136';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#B8924A';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  ctx.fillStyle = '#E8C676';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 92px "STKaiti", "KaiTi", "Songti SC", serif';
  ['平', '江', '书', '院'].forEach((ch, idx) => {
    ctx.fillText(ch, 148 + idx * 158, H * 0.50);
  });

  ctx.fillStyle = '#A83828';
  ctx.fillRect(692, 134, 30, 56);
  ctx.fillStyle = '#F5EAD4';
  ctx.font = '600 17px "STKaiti", "KaiTi", serif';
  ctx.fillText('藏', 707, 150);
  ctx.fillText('书', 707, 174);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildEastAndNorthCampusBuildings(scene: THREE.Scene): EastNorthBuildingsHandle {
  const palette: BldgPalette = {
    plasterWarm: createWumenArchMaterial({
      color: '#F5F1E6',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.72,
      washScale: 0.10,
      washStrength: 0.11,
      wetEdgeStrength: 0.19,
      paperBleed: 0.24,
      microNormalStrength: 0.12,
    }),
    spandrelGrey: createWumenArchMaterial({
      color: '#949DA3',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.64,
      washScale: 0.12,
      washStrength: 0.12,
      wetEdgeStrength: 0.18,
      paperBleed: 0.16,
      microNormalStrength: 0.10,
    }),
    whiteSill: createWumenArchMaterial({
      color: '#F9F6EE',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.68,
      washScale: 0.14,
      washStrength: 0.08,
      wetEdgeStrength: 0.14,
      paperBleed: 0.28,
      microNormalStrength: 0.08,
    }),
    flatRoofGrey: createWumenArchMaterial({
      color: '#808B92',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.66,
      washScale: 0.11,
      washStrength: 0.14,
      wetEdgeStrength: 0.20,
      paperBleed: 0.16,
      microNormalStrength: 0.14,
    }),
    roofSlate: createWumenArchMaterial({
      color: '#3F5260',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.76,
      washScale: 0.09,
      washStrength: 0.16,
      wetEdgeStrength: 0.24,
      paperBleed: 0.18,
      microNormalStrength: 0.21,
    }),
    graniteBase: createWumenArchMaterial({
      color: '#CACCC5',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.74,
      washScale: 0.11,
      washStrength: 0.15,
      wetEdgeStrength: 0.23,
      paperBleed: 0.17,
      microNormalStrength: 0.20,
    }),
    taihuStone: createWumenArchMaterial({
      color: '#B5BAB2',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.80,
      washScale: 0.15,
      washStrength: 0.18,
      wetEdgeStrength: 0.26,
      paperBleed: 0.15,
      microNormalStrength: 0.26,
    }),
    aluminumCharcoal: createWumenArchMaterial({
      color: '#2E353B',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.84,
      washScale: 0.22,
      washStrength: 0.08,
      wetEdgeStrength: 0.16,
      paperBleed: 0.05,
      microNormalStrength: 0.06,
    }),
    metalRailSilver: createWumenArchMaterial({
      color: '#C7CFD5',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.68,
      washScale: 0.20,
      washStrength: 0.08,
      wetEdgeStrength: 0.14,
      paperBleed: 0.18,
      microNormalStrength: 0.06,
    }),
    curtainCream: createWumenArchMaterial({
      color: '#F1EBE0',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.42,
      washScale: 0.24,
      washStrength: 0.08,
      wetEdgeStrength: 0.10,
      paperBleed: 0.28,
      microNormalStrength: 0.05,
    }),
    chestnutWood: createWumenArchMaterial({
      color: '#824C3A',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.78,
      washScale: 0.16,
      washStrength: 0.15,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.20,
    }),
    warmDeckWood: createWumenArchMaterial({
      color: '#A76E46',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.66,
      washScale: 0.14,
      washStrength: 0.14,
      wetEdgeStrength: 0.20,
      paperBleed: 0.18,
      microNormalStrength: 0.18,
    }),
    sanctumWarm: createWumenArchMaterial({
      color: '#F2CA7E',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.34,
      washScale: 0.18,
      washStrength: 0.08,
      wetEdgeStrength: 0.10,
      paperBleed: 0.22,
      microNormalStrength: 0.06,
    }),
    gardenLawn: createWumenArchMaterial({
      color: '#6C8E6A',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.24,
      washScale: 0.09,
      washStrength: 0.18,
      wetEdgeStrength: 0.16,
      paperBleed: 0.22,
      microNormalStrength: 0.16,
    }),
    shrubGreen: createWumenArchMaterial({
      color: '#4B7456',
      surfaceType: ARCH_SURFACE.LAWN_MINERAL,
      inkAffinity: 0.32,
      washScale: 0.18,
      washStrength: 0.22,
      wetEdgeStrength: 0.22,
      paperBleed: 0.15,
      microNormalStrength: 0.18,
    }),
    translucentGlass: createWumenTranslucentGlassMaterial({
      tint: '#A6C8D2',
      opacity: 0.26,
    }),
  };

  const sb = new SuzhouCampusBuilder();
  const upperCapBuilder = new SuzhouCampusBuilder();
  const courtyardTrees: Array<[number, number, number, 'green' | 'maple']> = []; // [x, z, h, kind]
  const shrubNodes: Array<[number, number, number, number]> = []; // [x, y, z, r]
  const wisteriaCanopyNodes: Array<[number, number, number, number]> = []; // [x, y, z, r]

  // =========================================================================
  // BUILDING 1 OF 5: 平江书院 (`east_pingjiang_academy`: `X ∈ [30.5 .. 76.0m], Z ∈ [11.0 .. 21.5m]`, 2F)
  //   + Recessed Warm Reading-Room Window Vignette (`#07 【书院展卷】` at `X = 44.0m, Z = 11.0m`)
  // =========================================================================
  {
    const x0 = 30.5, x1 = 76.0, z0 = 11.0, z1 = 21.5;
    const cx = 0.5 * (x0 + x1), cz = 0.5 * (z0 + z1);
    const w = x1 - x0, d = z1 - z0;
    const yEave = 6.95, yRidge = 9.18;
    const wPid = sb.nextPid();

    sb.addBox('graniteBase', cx, 0.24, cz, w + 0.18, 0.48, d + 0.18, 0, 0.89, 0.60);
    sb.addBox('plasterWarm', 35.65, 2.08, cz, 10.3, 3.20, d, 0, 0.94, 0.55, wPid);
    sb.addBox('plasterWarm', 61.60, 2.08, cz, 28.8, 3.20, d, 0, 0.94, 0.55, wPid);
    sb.addBox('plasterWarm', 44.00, 2.08, 17.95, 6.4, 3.20, 7.1, 0, 0.94, 0.55, wPid);

    // Warm sunlit Academy Reading Alcove Interior (`X ∈ [40.8 .. 47.2], Z ∈ [11.05 .. 14.4], Y ∈ [0.48 .. 3.62]`)
    sb.addBox('graniteBase', 44.0, 0.52, 12.7, 6.3, 0.08, 3.3, 0, 0.92, 0.54);
    sb.addBox('sanctumWarm', 44.0, 2.05, 14.32, 6.1, 2.95, 0.10, 0, 0.96, 0.52);
    for (const sxShelf of [41.5, 46.5]) {
      sb.addBox('chestnutWood', sxShelf, 1.82, 13.5, 0.42, 2.45, 1.65, 0, 0.85, 0.58);
    }
    sb.addBox('chestnutWood', 44.0, 1.82, 14.12, 4.2, 2.40, 0.36, 0, 0.86, 0.58);
    sb.addBox('chestnutWood', 44.0, 0.92, 12.35, 2.45, 0.78, 0.92, 0, 0.91, 0.58);
    sb.addBox('plasterWarm', 44.0, 1.33, 12.32, 1.12, 0.03, 0.44, 0.04, 0.98, 0.54);
    sb.addBox('chestnutWood', 43.42, 1.345, 12.30, 0.05, 0.05, 0.48, 0.04, 0.92, 0.62);
    sb.addBox('chestnutWood', 44.58, 1.345, 12.34, 0.05, 0.05, 0.48, 0.04, 0.92, 0.62);

    // Traditional Suzhou Chestnut Lattice Window Frame + translucent celadon glazing across Reading Alcove
    sb.addBox('plasterWarm', 44.0, 0.76, 11.06, 6.4, 0.56, 0.24, 0, 0.93, 0.56, wPid);
    sb.addBox('chestnutWood', 44.0, 1.06, 11.04, 6.44, 0.08, 0.28, 0, 0.92, 0.61);
    sb.addBox('chestnutWood', 44.0, 3.38, 11.04, 6.44, 0.12, 0.26, 0, 0.92, 0.61);
    sb.addBox('translucentGlass', 44.0, 2.22, 11.04, 6.18, 2.24, 0.016, 0, 0.96, 0.52);
    for (const mx of [40.9, 42.45, 44.0, 45.55, 47.1]) {
      sb.addBox('chestnutWood', mx, 2.22, 11.04, 0.10, 2.30, 0.14, 0, 0.90, 0.61);
    }

    sb.addBox('graniteBase', cx, 3.68, cz, w + 0.16, 0.16, d + 0.16, 0, 0.90, 0.60);
    sb.addBox('plasterWarm', cx, 3.76 + 3.19 * 0.5, cz, w, 3.19, d, 0, 0.94, 0.55, wPid);

    sb.addRecessedWindowBand('north', z0, 31.6, 40.2, 1.32, 3.18, 3.2, 0.62, true, { has1FDripEave: true });
    sb.addRecessedWindowBand('north', z0, 47.8, 74.8, 1.32, 3.18, 3.4, 0.62, true, { has1FDripEave: true });
    sb.addRecessedWindowBand('north', z0, 31.6, 74.8, 4.55, 6.38, 3.4, 0.62, true);
    sb.addRecessedWindowBand('south', z1, 31.6, 74.8, 1.35, 3.18, 3.6, 0.58, true, { has1FDripEave: true });
    sb.addRecessedWindowBand('south', z1, 31.6, 74.8, 4.55, 6.38, 3.6, 0.58, true);
    // West entrance doorway meeting Covered Corridor Spur 1 at `X = 30.5m, Z = 16.2m`
    sb.addBox('chestnutWood', 30.48, 1.65, 16.2, 0.16, 2.55, 2.15, 0, 0.88, 0.60);
    sb.addBox('translucentGlass', 30.45, 1.65, 16.2, 0.03, 2.32, 1.82, 0, 0.95, 0.52);

    // North Entrance Canopy Porch (`X ∈ [41.2 .. 46.8m], Z ∈ [9.1 .. 11.0m]`) framing `平江书院` Plaque
    for (const px of [41.5, 46.5]) {
      sb.addBox('graniteBase', px, 0.22, 9.35, 0.36, 0.22, 0.36, 0, 0.88, 0.61);
      sb.addBox('chestnutWood', px, 1.95, 9.35, 0.22, 3.30, 0.22, 0, 0.90, 0.59);
    }
    sb.addPitchedRoofOnly(41.0, 47.0, 9.0, 11.1, 3.62, 4.35, true, 0.35);
    sb.addPitchedRoofOnly(x0, x1, z0, z1, yEave, yRidge, true, 0.68);
  }

  // =========================================================================
  // ✿ GARDEN 1 OF 4 (`第一园`): 目标 3 层楼南侧 17.0m 楼下苏式小花园 (`Z ∈ [-6.0m .. +11.0m]`)
  //   Verified 1:1 from `east_courtyards_3x.png` & `sohu604_img_08.jpg` (SPEC §3.3.2):
  //   - West (`X ∈ [38.0 .. 43.5m]`): Bluestone passage linking Academy porch & Target 3F foyer + Suzhou Moon-Window wall vignette
  //   - Middle (`X ∈ [43.5 .. 62.0m]`): Timber Wisteria Pergola (`X ∈ [48.0 .. 60.0], Z ∈ [5.5 .. 9.2]`), curved bluestone flower islands,
  //     Taihu rockery peaks, winding stepping-stone path, paired black square Suzhou garden lanterns, north linear planter
  //   - East (`X ∈ [62.0 .. 75.5m]`): Warm Ochre Timber Rest Deck (`Z ∈ [-1.5 .. +4.8m]`) & garden benches, open east garden wall!
  //   - ZERO flat grey stone blanket & ZERO fake 2-story east blocking wing!
  // =========================================================================
  {
    // 1A. West Bluestone Passage (`X ∈ [38.0 .. 43.8m], Z ∈ [-6.0 .. +11.0m]`) + SW Wing South Apron (`X ∈ [27.8 .. 38.0], Z ∈ [1.5 .. 11.0]`)
    sb.addBox('graniteBase', 40.9, -0.015, 2.5, 5.8, 0.08, 17.0, 0, 0.95, 0.52);
    sb.addBox('graniteBase', 32.9, -0.018, 6.25, 10.4, 0.07, 9.5, 0, 0.94, 0.52);

    // Suzhou Whitewashed Screen Wall with Hexagonal/Circular Lattice Moon-Window Vignette (`苏式粉墙月洞漏窗小景`, `X = 38.4 .. 41.2, Z = 4.6`)
    sb.addBox('graniteBase', 39.4, 0.14, 4.6, 2.45, 0.28, 0.28, 0, 0.89, 0.60);
    // Split screen wall around a Ø1.05m openwork lattice window (`漏窗`)!
    sb.addBox('plasterWarm', 38.52, 1.18, 4.6, 0.68, 1.80, 0.22, 0, 0.95, 0.56);
    sb.addBox('plasterWarm', 40.28, 1.18, 4.6, 0.68, 1.80, 0.22, 0, 0.95, 0.56);
    sb.addBox('plasterWarm', 39.40, 0.52, 4.6, 1.08, 0.48, 0.22, 0, 0.95, 0.56);
    sb.addBox('plasterWarm', 39.40, 1.86, 4.6, 1.08, 0.44, 0.22, 0, 0.95, 0.56);
    // Delicate dark-tile coping & openwork Suzhou ice-ray/cross fretwork inside the lattice window
    sb.addBox('roofSlate', 39.40, 2.14, 4.6, 2.66, 0.12, 0.36, 0, 0.93, 0.61);
    sb.addBox('aluminumCharcoal', 39.40, 1.20, 4.6, 1.04, 0.04, 0.10, 0, 0.88, 0.63);
    sb.addBox('aluminumCharcoal', 39.40, 1.20, 4.6, 0.04, 0.92, 0.10, 0, 0.88, 0.63);
    sb.addBox('aluminumCharcoal', 39.14, 1.20, 4.6, 0.035, 0.92, 0.08, 0, 0.88, 0.63);
    sb.addBox('aluminumCharcoal', 39.66, 1.20, 4.6, 0.035, 0.92, 0.08, 0, 0.88, 0.63);
    shrubNodes.push([38.7, 0.22, 5.2, 0.62], [40.2, 0.22, 4.0, 0.58]);

    // 1B. Soft Mineral-Green Suzhou Garden Lawn Base (`X ∈ [43.8 .. 76.4m], Z ∈ [-6.0 .. +11.0m]`) + Perimeter Flagstone Walk
    sb.addBox('gardenLawn', 60.1, -0.025, 2.5, 32.6, 0.07, 17.0, 0, 0.95, 0.52);
    // Clean North Veranda Apron Walk (`Z ∈ [-6.0 .. -4.75m]`) & South Academy North Walk (`Z ∈ [+9.6 .. +11.0m]`)
    sb.addBox('graniteBase', 59.8, -0.012, -5.35, 32.2, 0.08, 1.30, 0, 0.94, 0.53);
    sb.addBox('graniteBase', 61.5, -0.012, 10.25, 29.0, 0.08, 1.45, 0, 0.94, 0.53);

    // North 1F Veranda Linear Bluestone Flower Planter (`靠北一层廊外设条石花池`, `X ∈ [45.0 .. 61.2m], Z ∈ [-4.55 .. -3.35m]`)
    sb.addBox('graniteBase', 53.1, 0.13, -4.55, 16.4, 0.26, 0.18, 0, 0.90, 0.61);
    sb.addBox('graniteBase', 53.1, 0.13, -3.35, 16.4, 0.26, 0.18, 0, 0.90, 0.61);
    sb.addBox('graniteBase', 45.0, 0.13, -3.95, 0.18, 0.26, 1.20, 0, 0.90, 0.61);
    sb.addBox('graniteBase', 61.2, 0.13, -3.95, 0.18, 0.26, 1.20, 0, 0.90, 0.61);
    sb.addBox('shrubGreen', 53.1, 0.18, -3.95, 16.0, 0.14, 1.02, 0, 0.92, 0.53);
    for (let sx = 46.2; sx <= 60.2; sx += 2.35) {
      shrubNodes.push([sx, 0.28, -3.95, 0.64]);
    }

    // 1C. Timber Wisteria Pergola Gallery (`木构紫藤花架廊`, `X ∈ [48.0 .. 60.0m], Z ∈ [+5.5 .. +9.2m]`, parallel N-S timber rafters!)
    sb.addBox('graniteBase', 54.0, 0.03, 7.35, 12.6, 0.10, 4.1, 0, 0.93, 0.54);
    const pergolaPostsX = [48.2, 51.1, 54.0, 56.9, 59.8];
    for (const px of pergolaPostsX) {
      for (const pz of [5.65, 9.05]) {
        sb.addBox('graniteBase', px, 0.15, pz, 0.34, 0.22, 0.34, 0, 0.89, 0.61);
        sb.addBox('chestnutWood', px, 1.48, pz, 0.20, 2.46, 0.20, 0, 0.90, 0.59);
      }
      // Transverse tie beam
      sb.addBox('chestnutWood', px, 2.66, 7.35, 0.16, 0.20, 3.85, 0, 0.89, 0.59);
    }
    // Longitudinal main pergola girders (`Z = 5.65m` & `Z = 9.05m`)
    for (const pz of [5.65, 9.05]) {
      sb.addBox('chestnutWood', 54.0, 2.78, pz, 12.5, 0.20, 0.18, 0, 0.91, 0.59);
    }
    // 19 Parallel North-South Timber Pergola Rafters (`平行木格栅顶梁`, casting authentic striped shadows in `east_courtyards_3x.png`!)
    for (let rx = 47.7; rx <= 60.35; rx += 0.70) {
      sb.addBox('chestnutWood', rx, 2.91, 7.35, 0.095, 0.13, 4.28, 0, 0.93, 0.60);
    }
    // Pergola timber benches between posts
    for (const bx of [49.65, 52.55, 55.45, 58.35]) {
      sb.addBox('warmDeckWood', bx, 0.46, 8.95, 2.35, 0.07, 0.38, 0, 0.92, 0.58);
      sb.addBox('graniteBase', bx - 0.85, 0.25, 8.95, 0.16, 0.36, 0.30, 0, 0.88, 0.60);
      sb.addBox('graniteBase', bx + 0.85, 0.25, 8.95, 0.16, 0.36, 0.30, 0, 0.88, 0.60);
    }
    // Lush cascading wisteria vine clusters atop pergola rafters
    for (let wx = 48.6; wx <= 59.4; wx += 1.55) {
      wisteriaCanopyNodes.push([wx, 3.04, 6.4 + ((wx * 1.7) % 1.8), 1.05]);
      wisteriaCanopyNodes.push([wx + 0.5, 3.02, 7.9 - ((wx * 1.3) % 1.5), 0.95]);
    }

    // 1D. Curving Bluestone-Curbed Flower-Border Islands & Taihu Rockery Peaks (`曲线青石矮牙花境岛 + 太湖石峰置石`)
    for (const [ix, iz, rx, rz, ang] of [
      [52.6, 1.35, 4.4, 2.25, 0.14],
      [46.6, 2.35, 2.7, 1.85, -0.22],
    ] as const) {
      // Sculpted polygonal curved bluestone curb ring + raised soil mound
      const nSeg = 18;
      for (let s = 0; s < nSeg; s++) {
        const a0 = (s / nSeg) * Math.PI * 2;
        const a1 = ((s + 1) / nSeg) * Math.PI * 2;
        const am = 0.5 * (a0 + a1);
        const lx0 = Math.cos(a0) * rx, lz0 = Math.sin(a0) * rz;
        const lx1 = Math.cos(a1) * rx, lz1 = Math.sin(a1) * rz;
        const cA = Math.cos(ang), sA = Math.sin(ang);
        const wx0 = ix + lx0 * cA - lz0 * sA, wz0 = iz + lx0 * sA + lz0 * cA;
        const wx1 = ix + lx1 * cA - lz1 * sA, wz1 = iz + lx1 * sA + lz1 * cA;
        const segL = Math.hypot(wx1 - wx0, wz1 - wz0);
        const segYaw = Math.atan2(-(wz1 - wz0), wx1 - wx0);
        sb.addBox('taihuStone', 0.5 * (wx0 + wx1), 0.13, 0.5 * (wz0 + wz1), segL + 0.06, 0.24, 0.22, segYaw, 0.90, 0.61);
        if (s % 3 === 0) {
          const sx = ix + Math.cos(am) * (rx * 0.62) * cA - Math.sin(am) * (rz * 0.62) * sA;
          const sz = iz + Math.cos(am) * (rx * 0.62) * sA + Math.sin(am) * (rz * 0.62) * cA;
          shrubNodes.push([sx, 0.26, sz, 0.72]);
        }
      }
      const moundG = new THREE.CylinderGeometry(1.0, 1.05, 0.18, 18);
      const mMound = new THREE.Matrix4().compose(
        new THREE.Vector3(ix, 0.10, iz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang),
        new THREE.Vector3(rx - 0.12, 1.0, rz - 0.12),
      );
      sb.push('shrubGreen', moundG, mMound, 0.92, 0.54);
      moundG.dispose();
    }
    // Primary & secondary Taihu rockery peaks + Osmanthus (`桂花`) + Autumn Japanese Maple (`鸡爪槭`)
    sb.addTaihuRockeryPeak(53.4, 1.45, 1.18, 0.36);
    sb.addTaihuRockeryPeak(46.5, 2.40, 0.86, -0.48);
    courtyardTrees.push(
      [49.8, 1.1, 5.8, 'green'],   // 桂花
      [55.8, 1.6, 4.8, 'maple'],   // 鸡爪槭红枫点景
      [45.8, -1.6, 5.4, 'green'],  // 西北角桂花
      [60.2, 4.2, 5.6, 'green'],   // 花架东桂花
    );

    // 1E. Winding Bluestone Stepping-Stone Footpath (`青石汀步曲径`) connecting West Passage -> Pergola -> Timber Deck!
    const steppingPathXZ: ReadonlyArray<readonly [number, number]> = [
      [43.6, 6.2],
      [44.7, 5.6],
      [45.9, 5.1],
      [47.1, 5.4],
      [48.2, 4.3],
      [49.4, 3.8],
      [50.7, 3.7],
      [52.0, 3.9],
      [53.4, 4.1],
      [54.8, 3.9],
      [56.2, 3.5],
      [57.5, 2.9],
      [58.8, 2.3],
      [60.1, 1.9],
      [61.3, 1.7],
      // Branch northward to 1F veranda walk
      [48.0, 2.8],
      [48.3, 1.4],
      [48.5, -0.1],
      [48.5, -1.6],
      [48.4, -3.1],
    ];
    steppingPathXZ.forEach(([sx, sz], idx) => {
      const yaw = (idx * 0.37) % 0.6 - 0.3;
      sb.addBox('taihuStone', sx, 0.032, sz, 0.76, 0.075, 0.54, yaw, 0.94, 0.58);
    });

    // 1F. Paired Black Square Suzhou Courtyard Post Lanterns (`成对黑色方形苏式庭院宫灯`, `sohu604_img_08.jpg`!)
    sb.addSuzhouSquareGardenLantern(44.4, -2.8, 0.0);
    sb.addSuzhouSquareGardenLantern(59.6, -2.8, Math.PI);
    sb.addSuzhouSquareGardenLantern(47.2, 5.8, -Math.PI * 0.5);
    sb.addSuzhouSquareGardenLantern(60.8, 5.4, -Math.PI * 0.5);

    // 1G. East Warm Ochre Timber Rest Deck (`东段暖赭木栈休憩平台`: `X ∈ [62.0 .. 75.5m], Z ∈ [-1.5 .. +4.8m]`, verified in `east_courtyards_3x.png`!)
    const dkX0 = 62.0, dkX1 = 75.5, dkZ0 = -1.5, dkZ1 = 4.8;
    const dkCx = 0.5 * (dkX0 + dkX1), dkCz = 0.5 * (dkZ0 + dkZ1);
    const dkW = dkX1 - dkX0, dkD = dkZ1 - dkZ0;
    sb.addBox('graniteBase', dkCx, 0.06, dkCz, dkW + 0.32, 0.12, dkD + 0.32, 0, 0.88, 0.60);
    // Planked warm-ochre wooden platform (`Y = 0.18m`, segmented into crisp 0.88m timber deck bands for rich wood joinery!)
    const nDeckBands = 8;
    const bandZ = dkD / nDeckBands;
    for (let b = 0; b < nDeckBands; b++) {
      const bz = dkZ0 + (b + 0.5) * bandZ;
      sb.addBox('warmDeckWood', dkCx, 0.16, bz, dkW, 0.10, bandZ - 0.035, 0, 0.95 - (b % 2) * 0.03, 0.57);
    }
    sb.addBox('aluminumCharcoal', dkCx, 0.13, dkZ0 - 0.03, dkW + 0.08, 0.14, 0.06, 0, 0.88, 0.62);
    sb.addBox('aluminumCharcoal', dkCx, 0.13, dkZ1 + 0.03, dkW + 0.08, 0.14, 0.06, 0, 0.88, 0.62);
    sb.addBox('aluminumCharcoal', dkX0 - 0.03, 0.13, dkCz, 0.06, 0.14, dkD + 0.08, 0, 0.88, 0.62);
    // 3 Minimalist Suzhou Timber Garden Benches on the Deck + Shade Trees
    for (const [bx, bz, byaw] of [
      [65.4, -0.55, 0],
      [71.6, -0.55, 0],
      [68.5, 3.85, 0],
    ] as const) {
      sb.addBox('warmDeckWood', bx, 0.56, bz, 2.20, 0.07, 0.46, byaw, 0.94, 0.59);
      sb.addBox('aluminumCharcoal', bx - 0.82, 0.37, bz, 0.10, 0.32, 0.38, byaw, 0.86, 0.62);
      sb.addBox('aluminumCharcoal', bx + 0.82, 0.37, bz, 0.10, 0.32, 0.38, byaw, 0.86, 0.62);
    }
    courtyardTrees.push([63.8, 6.9, 6.2, 'green'], [72.8, 7.1, 6.4, 'green'], [73.6, -3.4, 5.6, 'maple']);
    shrubNodes.push([66.8, 0.24, 6.8, 0.85], [70.2, 0.24, 6.9, 0.80]);

    // Low Traditional Suzhou Whitewashed East Garden Boundary Wall (`东端以院墙及树影收边`, `X = 76.4m, Z ∈ [-6.0 .. +11.0m]`, H = 2.35m!)
    sb.addBox('graniteBase', 76.4, 0.18, 2.5, 0.34, 0.36, 17.2, 0, 0.89, 0.60);
    sb.addBox('plasterWarm', 76.4, 1.32, 2.5, 0.24, 1.92, 17.0, 0, 0.95, 0.55);
    sb.addBox('roofSlate', 76.4, 2.35, 2.5, 0.42, 0.14, 17.3, 0, 0.93, 0.61);
  }

  // =========================================================================
  // BUILDING 2 OF 5: 东区目标 3 层教学楼 (`east_teaching_building_target_3f`: `X ∈ [28.0 .. 74.5m], Z ∈ [-17.0 .. +1.5m]`, 3F)
  //   - 1F & 2F East Classrooms in `sb`
  //   - 2F West Interactive Zone (Staircase, SW Office, South Veranda, 6th-Grade Classroom with Front & Back Doors) in `east2fInterior.ts`
  //   - Complete `3F + Roof` (`Y >= 7.18m`) in `upperCapBuilder` -> lifts off cleanly as ONE cohesive assembly per SPEC §5.3!
  // =========================================================================
  {
    const wPid = sb.nextPid();
    const capPid = upperCapBuilder.nextPid();
    // Exact plumb white veranda column X positions (`3.40m` bay rhythm across `X ∈ [38.15 .. 74.35]`)
    const verandaColXs = [38.15, 41.55, 44.95, 48.35, 51.75, 55.15, 58.55, 61.95, 65.35, 68.75, 72.15, 74.35];

    // A) Plinths (`Y = 0 .. 0.44m`)
    sb.addBox('graniteBase', 51.25, 0.22, -11.5, 46.66, 0.44, 11.16, 0, 0.89, 0.60);
    sb.addBox('graniteBase', 33.00, 0.22, -2.25, 10.16, 0.44, 7.66, 0, 0.89, 0.60);

    // B) 1F (`Y ∈ [0.44 .. 3.84m]`)
    sb.addBox('plasterWarm', 51.25, 2.14, -13.0, 46.5, 3.40, 8.0, 0, 0.95, 0.55, wPid);
    // North facade white pilasters (`1F`) + 1F bright windows with `小青瓦滴水短披檐` & grey spandrels!
    for (let px = 28.2; px <= 74.4; px += 3.55) {
      sb.addBox('plasterWarm', px, 2.14, -17.03, 0.30, 3.40, 0.08, 0, 0.96, 0.57, wPid);
    }
    sb.addRecessedWindowBand('north', -17.0, 29.0, 73.7, 1.32, 3.16, 3.55, 0.65, false, {
      has1FDripEave: true,
      spandrelBandY: [1.30, 3.84],
      everyAltBaySpandrel: true,
    });
    // 1F inner South corridor windows (`X ∈ [43.0 .. 73.5], Z = -9.0`) + 1F South Foyer Entrance (`X ∈ [38.6 .. 42.2]`)
    sb.addRecessedWindowBand('south', -9.0, 43.0, 73.5, 1.32, 3.16, 3.55, 0.62, false);
    sb.addBox('aluminumCharcoal', 40.4, 1.72, -8.96, 2.55, 2.56, 0.14, 0, 0.88, 0.62);
    sb.addBox('translucentGlass', 40.4, 1.72, -8.94, 2.36, 2.38, 0.02, 0, 0.95, 0.52);
    // 1F South Veranda Entrance Steps & `小青瓦滴水门廊披檐` at `X ∈ [38.15 .. 41.55]` (`sohu604_img_08.jpg`!)
    sb.addBox('graniteBase', 39.85, 0.14, -5.65, 3.40, 0.28, 0.72, 0, 0.92, 0.60);
    sb.addBox('graniteBase', 39.85, 0.28, -5.90, 3.40, 0.16, 0.42, 0, 0.94, 0.60);
    sb.add1FDripPentEave('south', -6.02, 39.85, 3.30, 3.48, 0.68);
    // 1F West Stairwell Doorway connecting to Covered Corridor Spur 2 (`X = 28.0, Z = -11.5`)
    sb.addBox('aluminumCharcoal', 27.96, 1.64, -11.5, 0.16, 2.48, 2.10, 0, 0.88, 0.60);
    sb.addBox('translucentGlass', 27.93, 1.64, -11.5, 0.03, 2.26, 1.80, 0, 0.95, 0.52);
    // 1F South Veranda white square columns + slender-frame glass safety enclosure (`X ∈ [41.55 .. 74.35]`)
    for (const px of verandaColXs) {
      sb.addBox('plasterWarm', px, 2.14, -6.14, 0.30, 3.40, 0.30, 0, 0.95, 0.57, wPid);
    }
    sb.add1FVerandaGlassSafetyEnclosure(41.72, 74.18, 0.44, -6.13);
    sb.addBox('plasterWarm', 56.25, 3.70, -6.14, 36.5, 0.28, 0.30, 0, 0.94, 0.56, wPid);

    // 1F SW Office Wing (`X ∈ [28.0 .. 38.0], Z ∈ [-9.0 .. +1.5]`) with 1F `小青瓦滴水短披檐` & grey spandrels!
    sb.addBox('plasterWarm', 33.00, 2.14, -3.75, 10.0, 3.40, 10.5, 0, 0.95, 0.55, wPid);
    sb.addRecessedWindowBand('south', 1.5, 29.0, 37.0, 1.32, 3.16, 3.6, 0.64, false, {
      has1FDripEave: true,
      spandrelBandY: [1.30, 3.84],
    });
    sb.addRecessedWindowBand('east', 38.0, -5.2, 0.6, 1.32, 3.16, 3.0, 0.60, false, {
      has1FDripEave: true,
      spandrelBandY: [1.30, 3.84],
    });
    sb.addRecessedWindowBand('west', 28.0, -5.2, 0.6, 1.32, 3.16, 3.0, 0.58, false, {
      has1FDripEave: true,
    });

    // C) 2F Structural Floor Slab (`Y ∈ [3.84 .. 3.96m]`, cleanly below `east2fInterior.ts` `floorY = 3.96m`!)
    sb.addBox('plasterWarm', 55.25, 3.90, -11.5, 38.6, 0.14, 11.14, 0, 0.95, 0.58, wPid);
    sb.addBox('plasterWarm', 33.00, 3.90, -3.85, 10.14, 0.14, 10.75, 0, 0.95, 0.58, wPid);

    // D) 2F East Closed Classrooms (`X ∈ [47.0 .. 74.5], Z ∈ [-17.0 .. -9.0], Y ∈ [3.96 .. 7.18m]`)
    sb.addBox('plasterWarm', 60.75, 5.57, -13.0, 27.5, 3.22, 8.0, 0, 0.95, 0.55, wPid);
    for (let px = 49.5; px <= 74.4; px += 3.55) {
      sb.addBox('plasterWarm', px, 5.57, -17.03, 0.30, 3.22, 0.08, 0, 0.96, 0.57, wPid);
    }
    sb.addRecessedWindowBand('north', -17.0, 48.0, 73.7, 4.91, 6.61, 3.55, 0.65, false, {
      spandrelBandY: [3.96, 7.18],
      everyAltBaySpandrel: true,
    });
    sb.addRecessedWindowBand('south', -9.0, 48.0, 73.7, 4.91, 6.61, 3.55, 0.62, false);
    sb.addRecessedWindowBand('east', 74.5, -15.8, -9.8, 4.91, 6.61, 3.2, 0.54, false);
    // East 2F South Veranda (`X ∈ [48.35 .. 74.5m], Z = -6.14m`): white square columns + 0.85m white half-wall + 0.30m dual-bar metal rail!
    sb.addVerandaHalfWallAndDualMetalRail(48.35, 74.20, 3.96, -6.13);
    for (const px of verandaColXs) {
      if (px >= 48.30) {
        sb.addBox('plasterWarm', px, 5.57, -6.14, 0.30, 3.22, 0.30, 0, 0.95, 0.57, wPid);
      }
    }
    sb.addBox('plasterWarm', 61.4, 7.04, -6.14, 26.2, 0.28, 0.30, 0, 0.94, 0.56, wPid);

    // E) UPPER-STORY CAP ASSEMBLY (`Y >= 7.18m`: Full 3F Floor Slab + 3F Walls/Windows/Veranda + Intersecting Pitched Roofs!)
    //    Lifts off cleanly as ONE cohesive architectural lid when focusing inside 2F at d < 20m (SPEC §5.3 Category 4)!
    upperCapBuilder.addBox('plasterWarm', 51.25, 7.27, -11.5, 46.66, 0.18, 11.16, 0, 0.95, 0.58, capPid);
    upperCapBuilder.addBox('plasterWarm', 33.00, 7.27, -2.25, 10.16, 0.18, 7.66, 0, 0.95, 0.58, capPid);

    // 3F North Main Bar (`X ∈ [28.0 .. 74.5], Z ∈ [-17.0 .. -9.0], Y ∈ [7.36 .. 10.56m]`)
    upperCapBuilder.addBox('plasterWarm', 51.25, 8.96, -13.0, 46.5, 3.20, 8.0, 0, 0.95, 0.55, capPid);
    for (let px = 28.2; px <= 74.4; px += 3.55) {
      upperCapBuilder.addBox('plasterWarm', px, 8.96, -17.03, 0.30, 3.20, 0.08, 0, 0.96, 0.57, capPid);
    }
    upperCapBuilder.addRecessedWindowBand('north', -17.0, 29.0, 73.7, 8.28, 9.98, 3.55, 0.65, false, {
      spandrelBandY: [7.36, 10.12],
      everyAltBaySpandrel: true,
    });
    upperCapBuilder.addRecessedWindowBand('south', -9.0, 38.6, 73.7, 8.28, 9.98, 3.55, 0.62, false);
    upperCapBuilder.addRecessedWindowBand('east', 74.5, -15.8, -9.8, 8.28, 9.98, 3.2, 0.54, false);
    upperCapBuilder.addRecessedWindowBand('west', 28.0, -15.6, -9.8, 7.95, 9.85, 3.0, 0.56, false);

    // 3F South Veranda (`X ∈ [38.0 .. 74.5], Z = -6.14m`): white square columns + 0.85m white half-wall + 0.30m dual-bar metal rail!
    upperCapBuilder.addVerandaHalfWallAndDualMetalRail(38.15, 74.20, 7.36, -6.13);
    for (const px of verandaColXs) {
      upperCapBuilder.addBox('plasterWarm', px, 8.96, -6.14, 0.30, 3.20, 0.30, 0, 0.95, 0.57, capPid);
    }
    upperCapBuilder.addBox('plasterWarm', 56.25, 10.42, -6.14, 36.5, 0.28, 0.30, 0, 0.94, 0.56, capPid);

    // 3F SW Office Wing (`X ∈ [28.0 .. 38.0], Z ∈ [-9.0 .. +1.5]`)
    upperCapBuilder.addBox('plasterWarm', 33.00, 8.96, -3.75, 10.0, 3.20, 10.5, 0, 0.95, 0.55, capPid);
    upperCapBuilder.addRecessedWindowBand('south', 1.5, 29.0, 37.0, 8.28, 9.98, 3.6, 0.64, false, {
      spandrelBandY: [7.36, 10.12],
    });
    upperCapBuilder.addRecessedWindowBand('east', 38.0, -5.2, 0.6, 8.28, 9.98, 3.0, 0.60, false, {
      spandrelBandY: [7.36, 10.12],
    });
    upperCapBuilder.addRecessedWindowBand('west', 28.0, -5.2, 0.6, 8.28, 9.98, 3.0, 0.58, false);

    // Full Intersecting Pitched Azurite-Slate Roofs (`yEave = 10.56m -> yRidge = 13.18m / 12.75m`, ZERO mid-roof cut seam!)
    upperCapBuilder.addPitchedRoofOnly(28.0, 74.5, -17.0, -6.0, 10.56, 13.18, true, 0.64);
    upperCapBuilder.addPitchedRoofOnly(28.0, 38.0, -9.5, 1.5, 10.56, 12.75, false, 0.58);
  }

  // =========================================================================
  // ✿ GARDEN 2 OF 4 (`第二园`): 教室北窗下 10.8m 双花坛采光院 (`Z ∈ [-27.8m .. -17.0m]`, `X ∈ [28.0 .. 68.5m]`)
  //   Verified 1:1 from `east_courtyards_3x.png` (SPEC §3.3.2):
  //   - Light-grey flagstone courtyard + TWO symmetrical oval bluestone planter islands right outside 2F classroom north windows!
  // =========================================================================
  {
    sb.addBox('graniteBase', 48.4, -0.015, -22.4, 41.2, 0.08, 10.8, 0, 0.95, 0.52);
    for (const [ox, oz] of [
      [41.8, -22.4],
      [57.2, -22.4],
    ] as const) {
      // Symmetrical stadium-oval bluestone planter island (`~9.6m × 3.4m`)
      const rx = 4.8, rz = 1.72;
      const nSeg = 20;
      for (let s = 0; s < nSeg; s++) {
        const a0 = (s / nSeg) * Math.PI * 2;
        const a1 = ((s + 1) / nSeg) * Math.PI * 2;
        const wx0 = ox + Math.cos(a0) * rx, wz0 = oz + Math.sin(a0) * rz;
        const wx1 = ox + Math.cos(a1) * rx, wz1 = oz + Math.sin(a1) * rz;
        const segL = Math.hypot(wx1 - wx0, wz1 - wz0);
        const segYaw = Math.atan2(-(wz1 - wz0), wx1 - wx0);
        sb.addBox('taihuStone', 0.5 * (wx0 + wx1), 0.14, 0.5 * (wz0 + wz1), segL + 0.05, 0.26, 0.22, segYaw, 0.91, 0.61);
      }
      const turfG = new THREE.CylinderGeometry(1.0, 1.0, 0.20, 20);
      const mTurf = new THREE.Matrix4().compose(
        new THREE.Vector3(ox, 0.11, oz),
        new THREE.Quaternion(),
        new THREE.Vector3(rx - 0.12, 1.0, rz - 0.12),
      );
      sb.push('shrubGreen', turfG, mTurf, 0.92, 0.53);
      turfG.dispose();
      courtyardTrees.push([ox - 2.1, oz, 6.2, 'green'], [ox + 2.1, oz + 0.15, 5.9, 'green']);
      shrubNodes.push([ox, 0.26, oz - 0.5, 0.85], [ox - 3.3, 0.24, oz, 0.68], [ox + 3.3, 0.24, oz, 0.68]);
    }
  }

  // =========================================================================
  // BUILDING 3 OF 5: 东区中北教学楼（单栋 3F! `X ∈ [28.0 .. 74.5m], Z ∈ [-38.8 .. -27.8m]`）
  //   + 双坡小青瓦东侧连廊翼 (`X ∈ [68.0 .. 74.5m], Z ∈ [-27.8 .. -17.0m]`, verified 1:1 from 2025/2026 Google Z20!)
  // =========================================================================
  sb.addSuzhouTeachingHall(28.0, 74.5, -38.8, -27.8, 3, 10.48, 12.95, true);
  {
    const lx0 = 68.0, lx1 = 74.5, lz0 = -27.8, lz1 = -17.0;
    const lcx = 0.5 * (lx0 + lx1), lcz = 0.5 * (lz0 + lz1);
    const lw = lx1 - lx0, ld = lz1 - lz0;
    const lPid = sb.nextPid();
    sb.addBox('graniteBase', lcx, 0.22, lcz, lw + 0.16, 0.44, ld + 0.12, 0, 0.89, 0.60);
    sb.addBox('plasterWarm', lcx, 0.44 + (10.48 - 0.44) * 0.5, lcz, lw, 10.48 - 0.44, ld, 0, 0.95, 0.55, lPid);
    for (const fy of [3.84, 7.22]) {
      sb.addBox('plasterWarm', lcx, fy, lcz, lw + 0.16, 0.16, ld + 0.04, 0, 0.95, 0.58, lPid);
    }
    sb.addRecessedWindowBand('west', lx0, -26.4, -18.4, 1.32, 3.16, 3.4, 0.60, false, { has1FDripEave: true });
    sb.addRecessedWindowBand('west', lx0, -26.4, -18.4, 4.88, 6.60, 3.4, 0.60, false);
    sb.addRecessedWindowBand('west', lx0, -26.4, -18.4, 8.24, 9.92, 3.4, 0.60, false);
    sb.addRecessedWindowBand('east', lx1, -26.4, -18.4, 1.32, 3.16, 3.4, 0.54, false, { has1FDripEave: true });
    sb.addRecessedWindowBand('east', lx1, -26.4, -18.4, 4.88, 6.60, 3.4, 0.54, false);
    sb.addRecessedWindowBand('east', lx1, -26.4, -18.4, 8.24, 9.92, 3.4, 0.54, false);
    // True N-S double-pitched Suzhou clay-tile roof seamlessly mitering at 45° valleys into B3 & B2 main roofs!
    sb.addPitchedRoofOnly(lx0, lx1, -32.6, -12.0, 10.48, 12.95, false, 0.56, true);
  }

  // =========================================================================
  // ✿ GARDEN 3 OF 4 (`第三园`): 16.4m 中北浓荫苏式大花园 (`Z ∈ [-55.2m .. -38.8m]`, `X ∈ [28.5 .. 74.8m]`)
  //   Verified 1:1 from `east_courtyards_3x.png` (SPEC §3.3.2 — ZERO fake building stuffed inside!):
  //   - Dense canopy grove, curving stone garden path, and West White-Stone Round Table & Stools (`X ≈ 41m, Z ≈ -51.6m`)!
  // =========================================================================
  {
    sb.addBox('gardenLawn', 51.6, -0.025, -47.0, 46.2, 0.07, 16.4, 0, 0.95, 0.52);
    // West sunny stone patio (`X ∈ [37.5 .. 44.8m], Z ∈ [-54.4 .. -48.6m]`) holding the white stone round table & 4 drum stools!
    sb.addBox('graniteBase', 41.15, -0.010, -51.5, 7.3, 0.085, 5.8, 0, 0.95, 0.54);
    // White-stone round table (`白石圆桌` @ `(41.0, -51.6)`) + 4 carved stone drum stools (`石鼓凳`)
    sb.addCylinder('whiteSill', 41.0, 0.04, -51.6, 0.72, 0.24, 0.30, 14, 0.92, 0.60);
    sb.addCylinder('whiteSill', 41.0, 0.72, -51.6, 0.80, 0.76, 0.74, 20, 0.98, 0.61);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + 0.35;
      sb.addCylinder('whiteSill', 41.0 + Math.cos(a) * 1.18, 0.04, -51.6 + Math.sin(a) * 1.18, 0.46, 0.20, 0.17, 12, 0.96, 0.61);
    }

    // Winding bluestone garden footpath weaving across the 16.4m garden (`曲径石路`)
    const g3Path: ReadonlyArray<readonly [number, number]> = [
      [33.5, -39.6],
      [36.5, -42.2],
      [40.2, -45.5],
      [41.1, -48.8],
      [44.6, -50.2],
      [49.2, -48.6],
      [54.0, -46.4],
      [58.8, -45.8],
      [63.5, -47.2],
      [68.0, -50.0],
      [71.0, -53.8],
      [54.2, -42.4],
      [54.6, -51.2],
      [54.8, -54.5],
    ];
    for (let i = 0; i < g3Path.length - 1; i++) {
      if (i === 10) continue; // branch jump
      const [ax, az] = g3Path[i];
      const [bx, bz] = g3Path[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(-(bz - az), bx - ax);
      sb.addBox('graniteBase', 0.5 * (ax + bx), 0.015, 0.5 * (az + bz), segL + 0.35, 0.08, 1.35, yaw, 0.94, 0.55);
    }

    // Taihu rockery accents, pair of black square garden lanterns & lush canopy tree grove (`浓荫乔木群`)
    sb.addTaihuRockeryPeak(47.8, -44.2, 1.08, 0.5);
    sb.addTaihuRockeryPeak(62.2, -50.6, 0.96, -0.35);
    sb.addSuzhouSquareGardenLantern(44.8, -51.4, 0.4);
    sb.addSuzhouSquareGardenLantern(59.2, -44.6, -1.2);
    courtyardTrees.push(
      [35.2, -47.2, 6.8, 'green'],
      [46.8, -42.6, 7.2, 'green'],
      [51.5, -51.8, 7.4, 'green'],
      [57.6, -42.8, 6.9, 'green'],
      [61.8, -49.2, 7.1, 'green'],
      [67.8, -44.0, 6.6, 'maple'],
      [71.6, -48.5, 6.8, 'green'],
    );
    for (const [sx, sz, sr] of [
      [38.2, -43.5, 0.85],
      [49.6, -45.2, 0.92],
      [56.0, -50.2, 0.88],
      [64.8, -44.8, 0.84],
      [69.5, -51.8, 0.80],
    ] as const) {
      shrubNodes.push([sx, 0.24, sz, sr]);
    }
    // East garden wall closing Garden 3 along `X = 75.2m`
    sb.addBox('plasterWarm', 75.2, 1.25, -47.0, 0.24, 2.10, 16.6, 0, 0.95, 0.55);
    sb.addBox('roofSlate', 75.2, 2.36, -47.0, 0.42, 0.14, 16.8, 0, 0.93, 0.61);
  }

  // =========================================================================
  // BUILDING 4 OF 5: 东区北翼 3 层教学楼 (`east_teaching_building_north`: `X ∈ [31.0 .. 75.5m], Z ∈ [-65.8 .. -55.2m]`, 3F)
  // =========================================================================
  sb.addSuzhouTeachingHall(31.0, 75.5, -65.8, -55.2, 3, 10.38, 12.84, true);

  // =========================================================================
  // ✿ GARDEN 4 OF 4 (`第四园`): 11.4m 东北内院小花园 (`Z ∈ [-77.2m .. -65.8m]`, `X ∈ [37.0 .. 76.0m]`)
  //   Verified 1:1 from 2025/2026 Google Z20 & Esri Z19: OPEN east garden (ZERO fake 3F east link wing!),
  //   closed along the east campus boundary (`X = 76.0m`) by a low Suzhou whitewashed garden wall!
  // =========================================================================
  {
    sb.addBox('gardenLawn', 56.5, -0.025, -71.5, 39.0, 0.07, 11.4, 0, 0.95, 0.52);
    // Cross & perimeter flagstone garden paths + Circular Stone Flower Terrace (`圆形石台花坛`)
    sb.addBox('graniteBase', 56.5, 0.012, -71.5, 38.2, 0.08, 1.55, 0, 0.94, 0.54);
    sb.addBox('graniteBase', 52.5, 0.012, -71.5, 1.55, 0.08, 11.2, 0, 0.94, 0.54);
    sb.addCylinder('graniteBase', 52.5, 0.02, -71.5, 0.30, 3.25, 3.35, 24, 0.92, 0.61);
    sb.addCylinder('shrubGreen', 52.5, 0.04, -71.5, 0.34, 2.85, 2.85, 24, 0.93, 0.53);
    sb.addTaihuRockeryPeak(52.5, -71.5, 0.85, 0.2);
    courtyardTrees.push(
      [41.5, -71.4, 6.2, 'green'],
      [47.2, -68.6, 5.8, 'maple'],
      [58.5, -73.8, 6.4, 'green'],
      [64.8, -70.6, 6.0, 'green'],
      [71.6, -71.8, 6.5, 'green'],
    );
    shrubNodes.push(
      [50.6, 0.36, -71.5, 0.82],
      [54.4, 0.36, -71.5, 0.82],
      [44.5, 0.24, -74.0, 0.75],
      [69.5, 0.24, -68.8, 0.80],
      [72.8, 0.24, -74.0, 0.78],
    );
    // East garden wall closing Garden 4 along `X = 76.0m` (NO fake 3F east building!)
    sb.addBox('plasterWarm', 76.0, 1.25, -71.5, 0.24, 2.10, 11.6, 0, 0.95, 0.55);
    sb.addBox('roofSlate', 76.0, 2.36, -71.5, 0.42, 0.14, 11.8, 0, 0.93, 0.61);
  }

  // =========================================================================
  // BUILDING 5 OF 5: 东北综合楼北翼 (`northeast_building`: `X ∈ [31.8 .. 76.0m], Z ∈ [-88.8 .. -77.2m]`, 3F)
  //   + Compact 3F West Return (`X ∈ [31.8 .. 38.8m], Z ∈ [-81.5 .. -76.5m]`)
  //   + Real Slender Cross-Courtyard West Link Corridor (`X ∈ [33.5 .. 37.0m], Z ∈ [-77.2 .. -65.8m]`, 3.5m wide!)
  //   Verified 1:1 from 2025/2026 Google Z20 (`gz20_zoom_north_b4_b5_links.png`): ZERO fake east link!
  // =========================================================================
  sb.addSuzhouTeachingHall(31.8, 76.0, -88.8, -77.2, 3, 10.45, 13.05, true);
  // Compact 3F West Return wing on B5 (`X ∈ [31.8 .. 38.8m], Z ∈ [-81.5 .. -76.5m]`)
  {
    const rx0 = 31.8, rx1 = 38.8, rz0 = -81.5, rz1 = -76.5;
    const rcx = 0.5 * (rx0 + rx1), rcz = 0.5 * (rz0 + rz1);
    const rw = rx1 - rx0, rd = rz1 - rz0;
    const rPid = sb.nextPid();
    sb.addBox('graniteBase', rcx, 0.22, rcz, rw + 0.16, 0.44, rd + 0.14, 0, 0.89, 0.60);
    sb.addBox('plasterWarm', rcx, 0.44 + (10.45 - 0.44) * 0.5, rcz, rw, 10.45 - 0.44, rd, 0, 0.95, 0.55, rPid);
    sb.addRecessedWindowBand('west', rx0, -80.8, -77.2, 1.32, 3.16, 3.2, 0.58, false, { has1FDripEave: true });
    sb.addRecessedWindowBand('west', rx0, -80.8, -77.2, 4.88, 6.60, 3.2, 0.58, false);
    sb.addRecessedWindowBand('west', rx0, -80.8, -77.2, 8.24, 9.90, 3.2, 0.58, false);
    sb.addPitchedRoofOnly(rx0, rx1, -83.2, rz1, 10.45, 12.55, false, 0.50, false);
  }
  // Real Slender 3.5m Cross-Courtyard West Link Corridor (`X ∈ [33.5 .. 37.0m], Z ∈ [-77.2 .. -65.8m]`) bridging B5 & B4!
  {
    const wx0 = 33.5, wx1 = 37.0, wz0 = -77.2, wz1 = -65.8;
    const wcx = 0.5 * (wx0 + wx1), wcz = 0.5 * (wz0 + wz1);
    const ww = wx1 - wx0, wd = wz1 - wz0;
    const wPid = sb.nextPid();
    // Open ground-floor colonnade passage under 2F covered link + enclosed 2F glazed sky-corridor with pitched clay-tile roof!
    sb.addBox('graniteBase', wcx, 0.08, wcz, ww + 0.24, 0.16, wd, 0, 0.91, 0.56);
    for (const czCol of [-75.6, -72.8, -70.0, -67.2]) {
      for (const cxCol of [wx0 + 0.20, wx1 - 0.20]) {
        sb.addBox('plasterWarm', cxCol, 2.00, czCol, 0.34, 3.84, 0.34, 0, 0.94, 0.57, wPid);
      }
    }
    // 2F enclosed corridor slab & walls (`Y = 3.92 .. 7.42m`)
    sb.addBox('plasterWarm', wcx, 4.02, wcz, ww + 0.16, 0.20, wd + 0.10, 0, 0.95, 0.58, wPid);
    sb.addBox('plasterWarm', wcx, 5.72, wcz, ww, 3.30, wd, 0, 0.95, 0.55, wPid);
    sb.addRecessedWindowBand('west', wx0, -76.2, -66.8, 4.88, 6.62, 3.0, 0.64, false);
    sb.addRecessedWindowBand('east', wx1, -76.2, -66.8, 4.88, 6.62, 3.0, 0.64, false);
    sb.addPitchedRoofOnly(wx0, wx1, wz0 - 0.6, wz1 + 0.6, 7.42, 8.58, false, 0.42, true);
  }

  // =========================================================================
  // NORTH CAMPUS: 北侧中轴 3F 教学楼 (`north_central_building`), 西北 3F 教学楼 (`northwest_building`) & 退界操场西附属房
  // =========================================================================
  sb.addSuzhouTeachingHall(-19.5, 21.0, -89.5, -76.0, 3, 10.55, 13.35, true);
  sb.addFlatFoyerWing(20.8, 25.0, -88.2, -77.0, 10.15);
  sb.addRecessedWindowBand('south', -77.0, 21.2, 24.6, 1.32, 3.16, 3.2, 0.64, false, { has1FDripEave: true });
  sb.addRecessedWindowBand('south', -77.0, 21.2, 24.6, 4.88, 6.60, 3.2, 0.64, false);
  sb.addRecessedWindowBand('south', -77.0, 21.2, 24.6, 8.24, 9.88, 3.2, 0.64, false);

  sb.addSuzhouTeachingHall(-69.5, -26.5, -88.5, -76.0, 3, 10.45, 13.15, true);

  {
    const ax0 = -75.4, ax1 = -67.4, az0 = -63.5, az1 = -49.5;
    const acx = 0.5 * (ax0 + ax1), acz = 0.5 * (az0 + az1);
    const aw = ax1 - ax0, ad = az1 - az0;
    const aPid = sb.nextPid();
    sb.addBox('graniteBase', acx, 0.20, acz, aw + 0.16, 0.40, ad + 0.16, 0, 0.89, 0.60);
    sb.addBox('plasterWarm', acx, 2.05, acz, aw, 3.30, ad, 0, 0.94, 0.55, aPid);
    sb.addRecessedWindowBand('east', ax1, az0 + 1.4, az1 - 1.4, 1.25, 3.05, 3.4, 0.60, false, { has1FDripEave: true });
    sb.addPitchedRoofOnly(ax0, ax1, az0, az1, 3.70, 5.05, false, 0.48);
  }

  const root = sb.finalize(palette);
  const east3fUpperCapGroup = upperCapBuilder.finalize(palette, 'East3F_UpperStoryCapAssembly');
  root.add(east3fUpperCapGroup);

  // Mount `平江书院` Plaque
  const acadPlaqueMat = createWumenArchMaterial({
    color: '#FFFFFF',
    map: createPingjiangAcademyPlaqueTexture(),
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.36,
    washScale: 0.25,
    washStrength: 0.05,
    wetEdgeStrength: 0.08,
    paperBleed: 0.08,
    vertexColors: false,
  });
  const acadPlaque = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.88), acadPlaqueMat);
  acadPlaque.position.set(44.0, 3.18, 9.06);
  acadPlaque.rotation.y = Math.PI;
  acadPlaque.name = 'PingjiangAcademy_Plaque';
  root.add(acadPlaque);

  // =========================================================================
  // FOUR-GARDEN BOTANICAL TREES (Osmanthus, Camphor, Autumn Japanese Maple & Wisteria Canopy!)
  // =========================================================================
  if (courtyardTrees.length > 0 || shrubNodes.length > 0 || wisteriaCanopyNodes.length > 0) {
    const trunkBuilder = new SuzhouCampusBuilder();
    const sprigGeom = getFineCamphorSprigGeometry();
    const greenSprigMat = createWumenBotanicalMaterial(BOTANICAL_KIND.CYPRESS_TUFT);
    const autumnMapleMat = createWumenBotanicalMaterial(BOTANICAL_KIND.GINKGO_SPRIG);

    const greenMats: THREE.Matrix4[] = [];
    const greenCols: THREE.Color[] = [];
    const mapleMats: THREE.Matrix4[] = [];
    const mapleCols: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const rng = makeBotanicalRng(20260618);

    for (let ti = 0; ti < courtyardTrees.length; ti++) {
      const [tx, tz, th, kind] = courtyardTrees[ti];
      const trunkTopY = th * 0.50;
      const trkG = new THREE.CylinderGeometry(0.075, 0.135, trunkTopY, 10);
      trunkBuilder.push('chestnutWood', trkG, new THREE.Matrix4().makeTranslation(tx, trunkTopY * 0.5 + 0.08, tz), 0.84, 0.58);
      trkG.dispose();

      const lobes: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
        [0, th * 0.78, 0, 1.32, 0.68, 24],
        [-0.76, th * 0.62, 0.36, 1.02, 0.56, 16],
        [0.78, th * 0.64, -0.32, 1.02, 0.56, 16],
      ];
      // Build 3 forked primary woody boughs connecting trunk top directly into each foliage lobe (ZERO headless cylinder poles!)
      for (const [ox, oy, oz] of lobes) {
        const startV = new THREE.Vector3(tx, trunkTopY * 0.88, tz);
        const endV = new THREE.Vector3(tx + ox * 0.82, oy - 0.12, tz + oz * 0.82);
        const dirV = new THREE.Vector3().subVectors(endV, startV);
        const bLen = dirV.length();
        const bGeom = new THREE.CylinderGeometry(0.036, 0.068, bLen, 8);
        const bQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirV.clone().normalize());
        const bMid = new THREE.Vector3().addVectors(startV, endV).multiplyScalar(0.5);
        const bMat = new THREE.Matrix4().compose(bMid, bQuat, new THREE.Vector3(1, 1, 1));
        trunkBuilder.push('chestnutWood', bGeom, bMat, 0.82, 0.58);
        bGeom.dispose();
      }

      for (let li = 0; li < lobes.length; li++) {
        const [ox, oy, oz, rx, ry, cnt] = lobes[li];
        for (let k = 0; k < cnt; k++) {
          const ang = k * 2.39996 + li * 1.2 + ti * 0.8;
          const v = (k + 0.5) / cnt;
          const phi = Math.acos(1 - 2 * v);
          const rf = 0.42 + 0.58 * Math.sqrt(rng());
          dummy.position.set(
            tx + ox + Math.sin(phi) * Math.cos(ang) * rx * rf,
            oy + Math.cos(phi) * ry * rf,
            tz + oz + Math.sin(phi) * Math.sin(ang) * rx * rf,
          );
          dummy.rotation.set((rng() - 0.5) * 0.9, ang + (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.8, 'YXZ');
          dummy.scale.setScalar(1.06 + rng() * 0.38);
          dummy.updateMatrix();
          const shell = THREE.MathUtils.clamp((dummy.position.y - th * 0.48) / (th * 0.52), 0.2, 1.0);
          if (kind === 'maple') {
            mapleMats.push(dummy.matrix.clone());
            mapleCols.push(new THREE.Color(0.68 + shell * 0.28, 0.22 + rng() * 0.28, shell * 0.72));
          } else {
            greenMats.push(dummy.matrix.clone());
            greenCols.push(new THREE.Color(0.66 + shell * 0.32, 0.30 + rng() * 0.54, shell));
          }
        }
      }
    }

    for (let si = 0; si < shrubNodes.length; si++) {
      const [sx, sy, sz, rad] = shrubNodes[si];
      for (let k = 0; k < 14; k++) {
        const ang = k * 2.39996 + si * 0.9;
        const u = (k + 0.5) / 14;
        const r = rad * (0.2 + 0.75 * Math.sqrt(u));
        dummy.position.set(sx + Math.cos(ang) * r, sy + Math.cos(u * 1.4) * 0.20, sz + Math.sin(ang) * r);
        dummy.rotation.set(-0.2 + (1 - u) * 0.65, ang, (rng() - 0.5) * 0.5, 'YXZ');
        dummy.scale.setScalar(0.92 + rng() * 0.34);
        dummy.updateMatrix();
        greenMats.push(dummy.matrix.clone());
        const shell = 0.38 + (1 - u) * 0.56;
        greenCols.push(new THREE.Color(0.68 + shell * 0.28, 0.32 + rng() * 0.50, shell));
      }
    }

    for (let wi = 0; wi < wisteriaCanopyNodes.length; wi++) {
      const [wx, wy, wz, rad] = wisteriaCanopyNodes[wi];
      for (let k = 0; k < 12; k++) {
        const ang = k * 2.39996 + wi * 1.1;
        const u = (k + 0.5) / 12;
        const r = rad * (0.18 + 0.80 * Math.sqrt(u));
        dummy.position.set(wx + Math.cos(ang) * r, wy + (rng() - 0.45) * 0.16, wz + Math.sin(ang) * r);
        dummy.rotation.set((rng() - 0.5) * 0.6, ang, (rng() - 0.5) * 0.5, 'YXZ');
        dummy.scale.setScalar(0.96 + rng() * 0.34);
        dummy.updateMatrix();
        greenMats.push(dummy.matrix.clone());
        const shell = 0.55 + (1 - u) * 0.42;
        greenCols.push(new THREE.Color(0.72 + shell * 0.24, 0.38 + rng() * 0.48, shell));
      }
    }

    root.add(trunkBuilder.finalize(palette, 'ZoneB_CourtyardTreeTrunks'));

    if (greenMats.length > 0) {
      const instG = new THREE.InstancedMesh(sprigGeom, greenSprigMat, greenMats.length);
      instG.name = 'ZoneB_CourtyardFoliage_Instanced';
      instG.castShadow = true;
      instG.receiveShadow = true;
      for (let i = 0; i < greenMats.length; i++) {
        instG.setMatrixAt(i, greenMats[i]);
        instG.setColorAt(i, greenCols[i]);
      }
      instG.instanceMatrix.needsUpdate = true;
      if (instG.instanceColor) instG.instanceColor.needsUpdate = true;
      root.add(instG);
    }

    if (mapleMats.length > 0) {
      const instM = new THREE.InstancedMesh(sprigGeom, autumnMapleMat, mapleMats.length);
      instM.name = 'ZoneB_CourtyardAutumnMaple_Instanced';
      instM.castShadow = true;
      instM.receiveShadow = true;
      for (let i = 0; i < mapleMats.length; i++) {
        instM.setMatrixAt(i, mapleMats[i]);
        instM.setColorAt(i, mapleCols[i]);
      }
      instM.instanceMatrix.needsUpdate = true;
      if (instM.instanceColor) instM.instanceColor.needsUpdate = true;
      root.add(instM);
    }
  }

  scene.add(root);

  return {
    root,
    setUpperStoryCapVisible: (v: boolean) => {
      east3fUpperCapGroup.visible = v;
    },
  };
}
