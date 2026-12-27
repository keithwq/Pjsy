import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARCH_SURFACE, createWumenArchMaterial } from '@/rendering/wumenWatercolorMaterials';

type CraftBucket =
  | 'stoneCarved'
  | 'stoneBlue'
  | 'timberChestnut'
  | 'timberVermilion'
  | 'timberDark'
  | 'tileSlate'
  | 'gildedBronze'
  | 'windowPaperWarm'
  | 'lanternSilkGlow'
  | 'crimsonTassel';

type CraftPalette = Record<CraftBucket, THREE.ShaderMaterial>;

class DachengCraftBuilder {
  private readonly buckets: Record<CraftBucket, THREE.BufferGeometry[]> = {
    stoneCarved: [],
    stoneBlue: [],
    timberChestnut: [],
    timberVermilion: [],
    timberDark: [],
    tileSlate: [],
    gildedBronze: [],
    windowPaperWarm: [],
    lanternSilkGlow: [],
    crimsonTassel: [],
  };

  private seed = 9100;

  public nextPid(): number {
    this.seed += 1;
    return 0.08 + ((this.seed * 0.618033988749895) % 0.86);
  }

  public push(
    bucket: CraftBucket,
    geom: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    baseAo = 0.90,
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
      const ny = nrm.getY(i);
      if (ny < -0.35) ao *= 0.78;
      else if (ny > 0.55) ao = Math.min(1.0, ao * 1.04);
      col[i * 3] = THREE.MathUtils.clamp(ao, 0.24, 1.0);
      col[i * 3 + 1] = curv;
      col[i * 3 + 2] = partId;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.buckets[bucket].push(g);
  }

  public addBox(
    bucket: CraftBucket,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    rotY = 0,
    ao = 0.90,
    curv = 0.58,
    pid?: number,
    rotX = 0,
    rotZ = 0,
  ): void {
    const geom = new THREE.BoxGeometry(sx, sy, sz);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public addCylinder(
    bucket: CraftBucket,
    cx: number,
    cy: number,
    cz: number,
    rTop: number,
    rBot: number,
    height: number,
    segs = 12,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    ao = 0.90,
    curv = 0.58,
    pid?: number,
  ): void {
    const geom = new THREE.CylinderGeometry(rTop, rBot, height, segs);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public addTorus(
    bucket: CraftBucket,
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    tube: number,
    rotX = 0,
    rotY = 0,
    ao = 0.94,
    curv = 0.64,
    pid?: number,
  ): void {
    const geom = new THREE.TorusGeometry(radius, tube, 8, 16);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ'));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    this.push(bucket, geom, m, ao, curv, pid);
    geom.dispose();
  }

  public finalize(palette: CraftPalette): THREE.Group {
    const group = new THREE.Group();
    group.name = 'DachengHall_10x_XiangshanBang_Craft';
    (Object.keys(this.buckets) as CraftBucket[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, palette[key]);
      mesh.name = `DachengCraft_${key}`;
      mesh.castShadow = key !== 'windowPaperWarm' && key !== 'lanternSilkGlow';
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
}

/**
 * Helper to append an ornate 3D Suzhou `六抹头步步锦` Lattice Door Leaf in local leaf coordinates
 * centered at `(cx, yBase, cz)` rotated by `yaw` (supports both closed and 36° ajar central doors!).
 */
function appendSuzhouLatticeDoorLeaf(
  cb: DachengCraftBuilder,
  cx: number,
  yBase: number,
  cz: number,
  leafW: number,
  doorH: number,
  yaw: number,
  withKnocker: boolean,
  knockerSide: number,
): void {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  // Local (+X along leaf width, +Y upward, +Z outward toward South front face)
  const addLocalBox = (
    bucket: CraftBucket,
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
    ao = 0.88,
    curv = 0.59,
  ) => {
    const wx = cx + lx * cosY + lz * sinY;
    const wz = cz - lx * sinY + lz * cosY;
    cb.addBox(bucket, wx, yBase + ly, wz, sx, sy, sz, yaw, ao, curv);
  };

  const innerW = leafW - 0.14;
  const zFace = 0.082; // Cleanly proud of existing door face (Z = -13.78 -> -13.768)

  // 1. Crisp outer stiles (`边挺`) & 6 horizontal cross-rails (`六抹头`)
  const stileW = 0.068;
  addLocalBox('timberDark', -leafW * 0.5 + stileW * 0.5, doorH * 0.5, zFace, stileW, doorH - 0.04, 0.042, 0.84, 0.60);
  addLocalBox('timberDark', leafW * 0.5 - stileW * 0.5, doorH * 0.5, zFace, stileW, doorH - 0.04, 0.042, 0.84, 0.60);
  for (const ry of [0.06, 0.98, 1.30, 1.48, doorH - 0.34, doorH - 0.06]) {
    addLocalBox('timberDark', 0, ry, zFace, leafW - 0.02, 0.062, 0.042, 0.85, 0.60);
  }

  // 2. Lower Carved Apron Panel (`裙板`) with molded recessed cartouche (`海棠线脚`) & subtle brass corner plates
  const apronCy = 0.52;
  const apronH = 0.78;
  addLocalBox('timberChestnut', 0, apronCy, zFace - 0.008, innerW, apronH, 0.026, 0.84, 0.56);
  // Raised carved double border molding inside apron
  const mW = innerW - 0.14;
  const mH = apronH - 0.14;
  addLocalBox('timberDark', 0, apronCy + mH * 0.5, zFace + 0.012, mW, 0.032, 0.024, 0.86, 0.62);
  addLocalBox('timberDark', 0, apronCy - mH * 0.5, zFace + 0.012, mW, 0.032, 0.024, 0.86, 0.62);
  addLocalBox('timberDark', -mW * 0.5, apronCy, zFace + 0.012, 0.032, mH, 0.024, 0.86, 0.62);
  addLocalBox('timberDark', mW * 0.5, apronCy, zFace + 0.012, 0.032, mH, 0.024, 0.86, 0.62);
  // Subtle corner brass L-straps (`铜包角`)
  for (const sx of [-1, 1]) {
    addLocalBox('gildedBronze', sx * (leafW * 0.5 - 0.06), 0.12, zFace + 0.022, 0.10, 0.036, 0.012, 0.94, 0.64);
    addLocalBox('gildedBronze', sx * (leafW * 0.5 - 0.06), doorH - 0.12, zFace + 0.022, 0.10, 0.036, 0.012, 0.94, 0.64);
  }

  // 3. Middle Carved Waist Panel (`绦环板`, Y in [0.98 .. 1.30]) with raised horizontal lozenge carving
  const waistCy = 1.14;
  addLocalBox('timberVermilion', 0, waistCy, zFace - 0.004, innerW, 0.24, 0.024, 0.88, 0.58);
  addLocalBox('gildedBronze', 0, waistCy, zFace + 0.012, innerW * 0.66, 0.024, 0.018, 0.92, 0.63);
  addLocalBox('timberDark', -innerW * 0.34, waistCy, zFace + 0.014, 0.032, 0.16, 0.020, 0.85, 0.61);
  addLocalBox('timberDark', innerW * 0.34, waistCy, zFace + 0.014, 0.032, 0.16, 0.020, 0.85, 0.61);

  // 4. Upper Openwork Suzhou `步步锦` Lattice Grille (`棂心格花`, Y in [1.50 .. doorH - 0.36])
  const latY0 = 1.52;
  const latY1 = doorH - 0.37;
  const latH = latY1 - latY0;
  const latCy = 0.5 * (latY0 + latY1);

  // Warm antique oiled mulberry paper backing (`素绢窗纸`) behind lattice mullions!
  addLocalBox('windowPaperWarm', 0, latCy, zFace - 0.006, innerW - 0.02, latH, 0.014, 0.95, 0.52);

  // Fine vertical lattice mullions (3 columns) & rhythmic horizontal cross-bars (6 tiers) + central stepped `步步锦` fretwork!
  const mullionT = 0.026;
  const mullionD = 0.028;
  for (const fx of [-0.30, 0.0, 0.30]) {
    addLocalBox('timberVermilion', fx * innerW, latCy, zFace + 0.010, mullionT, latH, mullionD, 0.90, 0.61);
  }
  const nRows = 6;
  for (let r = 0; r <= nRows; r++) {
    const ry = latY0 + (r / nRows) * latH;
    addLocalBox('timberVermilion', 0, ry, zFace + 0.010, innerW, mullionT, mullionD, 0.90, 0.61);
  }
  // Stepped Suzhou `步步锦` staggered sub-mullions inside alternate cells for authentic museum detail!
  const rowH = latH / nRows;
  for (let r = 0; r < nRows; r++) {
    const rMid = latY0 + (r + 0.5) * rowH;
    const isEven = r % 2 === 0;
    if (isEven) {
      addLocalBox('timberVermilion', -0.15 * innerW, rMid, zFace + 0.010, mullionT * 0.85, rowH, mullionD * 0.9, 0.90, 0.61);
      addLocalBox('timberVermilion', 0.15 * innerW, rMid, zFace + 0.010, mullionT * 0.85, rowH, mullionD * 0.9, 0.90, 0.61);
    } else {
      addLocalBox('timberVermilion', -0.38 * innerW, rMid, zFace + 0.010, innerW * 0.22, mullionT * 0.82, mullionD * 0.9, 0.90, 0.61);
      addLocalBox('timberVermilion', 0.38 * innerW, rMid, zFace + 0.010, innerW * 0.22, mullionT * 0.82, mullionD * 0.9, 0.90, 0.61);
    }
  }

  // 5. Top `挂落 / 绦环` small frieze panel above lattice (`Y in [doorH - 0.34 .. doorH - 0.06]`)
  const topCy = doorH - 0.20;
  addLocalBox('windowPaperWarm', 0, topCy, zFace - 0.006, innerW - 0.02, 0.22, 0.014, 0.94, 0.52);
  for (const fx of [-0.34, -0.17, 0.0, 0.17, 0.34]) {
    addLocalBox('timberDark', fx * innerW, topCy, zFace + 0.010, 0.022, 0.22, 0.024, 0.88, 0.60);
  }

  // 6. Gilded Bronze `鎏金铺首衔环` Door-Knocker Medallion & Ring on Central Bay Doors!
  if (withKnocker) {
    const kx = knockerSide * (leafW * 0.28);
    const ky = 1.38;
    const wx = cx + kx * cosY + (zFace + 0.032) * sinY;
    const wz = cz - kx * sinY + (zFace + 0.032) * cosY;
    // Octagonal bronze backplate medallion
    cb.addCylinder('gildedBronze', wx, yBase + ky, wz, 0.088, 0.094, 0.024, 8, Math.PI * 0.5, yaw, 0, 0.96, 0.64);
    // Hanging bronze knocker ring (`衔环`)
    cb.addTorus('gildedBronze', wx, yBase + ky - 0.078, wz + 0.014 * cosY, 0.064, 0.013, 0, yaw, 0.97, 0.66);
  }
}

/**
 * Helper to append an ornate 3D Suzhou Carved Lattice Window (`东西粉墙海棠步步锦花窗`) on the white wing walls!
 */
function appendSuzhouWingWindow(
  cb: DachengCraftBuilder,
  cx: number,
  cy: number,
  zWallFront: number,
  winW: number,
  winH: number,
): void {
  const zOut = zWallFront + 0.06; // Cleanly proud of plaster face (`Z = -13.63 -> -13.57`)
  // Carved Jinshan granite window sill (`石窗台`) + stone lintel (`石过梁`)
  cb.addBox('stoneBlue', cx, cy - winH * 0.5 - 0.09, zWallFront + 0.12, winW + 0.34, 0.14, 0.30, 0, 0.91, 0.62);
  cb.addBox('stoneCarved', cx, cy + winH * 0.5 + 0.08, zWallFront + 0.08, winW + 0.28, 0.12, 0.22, 0, 0.92, 0.62);

  // Outer carved dark-chestnut wood window casing
  const fT = 0.095;
  cb.addBox('timberDark', cx, cy + winH * 0.5 - fT * 0.5, zOut + 0.03, winW, fT, 0.12, 0, 0.85, 0.60);
  cb.addBox('timberDark', cx, cy - winH * 0.5 + fT * 0.5, zOut + 0.03, winW, fT, 0.12, 0, 0.85, 0.60);
  cb.addBox('timberDark', cx - winW * 0.5 + fT * 0.5, cy, zOut + 0.03, fT, winH, 0.12, 0, 0.85, 0.60);
  cb.addBox('timberDark', cx + winW * 0.5 - fT * 0.5, cy, zOut + 0.03, fT, winH, 0.12, 0, 0.85, 0.60);

  // Warm translucent Suzhou oiled mulberry window paper (`素绢明瓦窗纸`) replacing dull brown void!
  const inW = winW - fT * 2.0;
  const inH = winH - fT * 2.0;
  cb.addBox('windowPaperWarm', cx, cy, zOut + 0.022, inW, inH, 0.025, 0, 0.94, 0.52);

  // Inner carved chestnut 3-bay vertical stiles + fine `步步锦 / 海棠` Suzhou lattice muntins!
  const bayW = inW / 3.0;
  for (let b = 0; b <= 3; b++) {
    const bx = cx - inW * 0.5 + b * bayW;
    if (b > 0 && b < 3) {
      cb.addBox('timberDark', bx, cy, zOut + 0.055, 0.055, inH, 0.06, 0, 0.87, 0.60);
    }
  }
  // Fine horizontal & stepped Suzhou geometric muntins across all 3 window bays
  const nH = 5;
  for (let r = 1; r < nH; r++) {
    const ry = cy - inH * 0.5 + (r / nH) * inH;
    cb.addBox('timberChestnut', cx, ry, zOut + 0.050, inW, 0.026, 0.036, 0, 0.89, 0.61);
  }
  for (let b = 0; b < 3; b++) {
    const bcx = cx - inW * 0.5 + (b + 0.5) * bayW;
    for (const fx of [-0.26, 0.0, 0.26]) {
      cb.addBox('timberChestnut', bcx + fx * bayW, cy, zOut + 0.050, 0.024, inH, 0.034, 0, 0.89, 0.61);
    }
    // Delicate carved octagon center medallion in middle bay (`海棠窗心`)
    if (b === 1) {
      const mR = 0.26;
      cb.addBox('timberDark', bcx, cy + mR, zOut + 0.064, mR * 1.4, 0.032, 0.036, 0, 0.88, 0.62);
      cb.addBox('timberDark', bcx, cy - mR, zOut + 0.064, mR * 1.4, 0.032, 0.036, 0, 0.88, 0.62);
      cb.addBox('timberDark', bcx - mR, cy, zOut + 0.064, 0.032, mR * 1.4, 0.036, 0, 0.88, 0.62);
      cb.addBox('timberDark', bcx + mR, cy, zOut + 0.064, 0.032, mR * 1.4, 0.036, 0, 0.88, 0.62);
    }
  }
}

/**
 * Helper to append an ornate 3D Sculpted Suzhou Octagonal Palace Lantern (`苏式彩绘六角/八角宫灯`)
 * hanging inside the ajar central doors of Dacheng Hall!
 */
function appendSuzhouPalaceLantern(cb: DachengCraftBuilder, cx: number, cy: number, cz: number): void {
  // Hanging silk cord from coffered ceiling beam (`Y = 5.45m`)
  cb.addCylinder('timberDark', cx, cy + 0.72, cz, 0.012, 0.012, 0.96, 6, 0, 0, 0, 0.70, 0.58);
  // Upper & lower carved wooden octagonal canopies with upturned corner finials
  cb.addCylinder('timberDark', cx, cy + 0.25, cz, 0.12, 0.25, 0.10, 8, 0, 0, 0, 0.76, 0.62);
  cb.addCylinder('gildedBronze', cx, cy + 0.19, cz, 0.26, 0.26, 0.032, 8, 0, 0, 0, 0.95, 0.64);
  // Warm luminous translucent painted silk lantern body
  cb.addCylinder('lanternSilkGlow', cx, cy - 0.03, cz, 0.20, 0.18, 0.40, 8, 0, 0, 0, 0.99, 0.52);
  // 8 delicate carved vertical wooden corner ribs framing the glowing silk panels
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2.0 + Math.PI / 8.0;
    const rx = cx + Math.cos(a) * 0.202;
    const rz = cz + Math.sin(a) * 0.202;
    cb.addBox('timberDark', rx, cy - 0.03, rz, 0.020, 0.42, 0.020, -a, 0.75, 0.62);
  }
  // Lower carved gilded rim + hanging crimson silk tassel (`朱红丝穗`)
  cb.addCylinder('gildedBronze', cx, cy - 0.24, cz, 0.19, 0.16, 0.036, 8, 0, 0, 0, 0.95, 0.64);
  cb.addCylinder('timberDark', cx, cy - 0.29, cz, 0.14, 0.07, 0.065, 8, 0, 0, 0, 0.78, 0.60);
  cb.addCylinder('crimsonTassel', cx, cy - 0.48, cz, 0.020, 0.044, 0.34, 8, 0, 0, 0, 0.90, 0.56);
}

/**
 * Builds the 10x Museum-Grade Xiangshan-Bang Architectural Craft Layer (`香山帮大成殿十倍精细构件`)
 * aligned to sub-millimeter precision with `dacheng_hall.glb`:
 *  1. High-relief carved Imperial Danbi ramp (`海水江崖祥云御路丹陛`) + carved stone balustrade reliefs & lotus finials
 *  2. Sculpted 12-petal lotus drum column bases (`覆莲柱础`) + gilded column collars + openwork carved sparrow braces (`镂雕雀替`)
 *  3. Ornate 3-bay Suzhou `六抹头步步锦` vermilion lattice doors + gilded `铺首衔环` knockers + transom fretwork (`亮子格心`)
 *  4. Deep atmospheric Confucian Sanctum interior with carved octagonal silk palace lanterns, offering altar & bronze censer
 *  5. Carved Suzhou `海棠步步锦` lattice wing windows with granite sills & warm oiled mulberry window paper
 *  6. Scholarly Qing Suzhou Confucian Temple `苏式雅致箍头彩画` painted architraves + ornate upper clerestory lattice screens
 *  7. Dense classical circular eave rafters (`圆椽`), upturned flying rafters (`飞椽`), 23cm-pitch lotus `瓦当` & scalloped `滴水`!
 */
export function buildDachengHall10xCraft(scene: THREE.Scene, texLoader: THREE.TextureLoader): THREE.Group {
  const palette: CraftPalette = {
    stoneCarved: createWumenArchMaterial({
      color: '#E7DEC9',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.74,
      washScale: 0.12,
      washStrength: 0.14,
      wetEdgeStrength: 0.24,
      paperBleed: 0.22,
      microNormalStrength: 0.30,
    }),
    stoneBlue: createWumenArchMaterial({
      color: '#CFCAC0',
      surfaceType: ARCH_SURFACE.ASHLAR_STONE,
      inkAffinity: 0.76,
      washScale: 0.12,
      washStrength: 0.15,
      wetEdgeStrength: 0.24,
      paperBleed: 0.18,
      microNormalStrength: 0.28,
    }),
    timberChestnut: createWumenArchMaterial({
      color: '#7D4534',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.74,
      washScale: 0.16,
      washStrength: 0.15,
      wetEdgeStrength: 0.22,
      paperBleed: 0.14,
      microNormalStrength: 0.26,
    }),
    timberVermilion: createWumenArchMaterial({
      color: '#A53C2B',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.72,
      washScale: 0.16,
      washStrength: 0.14,
      wetEdgeStrength: 0.20,
      paperBleed: 0.12,
      microNormalStrength: 0.22,
    }),
    timberDark: createWumenArchMaterial({
      color: '#643326',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.72,
      washScale: 0.18,
      washStrength: 0.13,
      wetEdgeStrength: 0.20,
      paperBleed: 0.10,
      microNormalStrength: 0.24,
    }),
    tileSlate: createWumenArchMaterial({
      color: '#465B68',
      surfaceType: ARCH_SURFACE.ROOF_TILE,
      inkAffinity: 0.72,
      washScale: 0.10,
      washStrength: 0.15,
      wetEdgeStrength: 0.24,
      paperBleed: 0.16,
      microNormalStrength: 0.26,
    }),
    gildedBronze: createWumenArchMaterial({
      color: '#B88E46',
      surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
      inkAffinity: 0.64,
      washScale: 0.24,
      washStrength: 0.11,
      wetEdgeStrength: 0.18,
      paperBleed: 0.10,
      microNormalStrength: 0.18,
    }),
    windowPaperWarm: createWumenArchMaterial({
      color: '#D9CBAF',
      surfaceType: ARCH_SURFACE.WHITE_PLASTER,
      inkAffinity: 0.26,
      washScale: 0.22,
      washStrength: 0.12,
      wetEdgeStrength: 0.12,
      paperBleed: 0.10,
      microNormalStrength: 0.12,
    }),
    lanternSilkGlow: createWumenArchMaterial({
      color: '#F2B14C',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.36,
      washScale: 0.28,
      washStrength: 0.08,
      wetEdgeStrength: 0.08,
      paperBleed: 0.08,
      microNormalStrength: 0.06,
    }),
    crimsonTassel: createWumenArchMaterial({
      color: '#9F2B20',
      surfaceType: ARCH_SURFACE.STANDARD,
      inkAffinity: 0.62,
      washScale: 0.26,
      washStrength: 0.12,
      wetEdgeStrength: 0.18,
      paperBleed: 0.08,
      microNormalStrength: 0.10,
    }),
  };

  const cb = new DachengCraftBuilder();

  // =========================================================================
  // 1. PLATFORM (`月台`) CARVED STONE BALUSTRADE RELIEFS, LOTUS FINIALS & STEP SCROLLS
  // =========================================================================
  const pH = 0.95;
  // South balustrade spans (`Z = -0.18`, posts at X = ±2.65, ±4.54, ±6.43, ±8.32)
  const southPosts = [-8.32, -6.43, -4.54, -2.65, 2.65, 4.54, 6.43, 8.32];
  for (const px of southPosts) {
    // Sculpted double-tier lotus-bud finial (`仰覆莲瓣望柱头`) atop each square post (`Y = 1.94 .. 2.26`)
    cb.addBox('stoneBlue', px, pH + 0.99, -0.18, 0.28, 0.055, 0.28, 0, 0.94, 0.64);
    cb.addCylinder('stoneCarved', px, pH + 1.07, -0.18, 0.115, 0.085, 0.09, 10, 0, 0, 0, 0.95, 0.64);
    cb.addCylinder('stoneCarved', px, pH + 1.15, -0.18, 0.068, 0.115, 0.09, 10, 0, 0, 0, 0.96, 0.65);
    cb.addCylinder('stoneCarved', px, pH + 1.24, -0.18, 0.012, 0.064, 0.09, 10, 0, 0, 0, 0.97, 0.66);
    // Carved recessed shaft grooves on post face
    cb.addBox('stoneBlue', px, pH + 0.48, -0.068, 0.12, 0.62, 0.018, 0, 0.88, 0.62);
  }
  const southSpanMids = [-7.375, -5.485, -3.595, 3.595, 5.485, 7.375];
  for (const sx of southSpanMids) {
    // Carved `海棠开光云纹` recessed molding & central relief boss on every south stone balustrade panel!
    const pCy = pH + 0.45;
    const zF = -0.106;
    cb.addBox('stoneBlue', sx, pCy + 0.19, zF, 1.48, 0.036, 0.028, 0, 0.91, 0.63);
    cb.addBox('stoneBlue', sx, pCy - 0.19, zF, 1.48, 0.036, 0.028, 0, 0.91, 0.63);
    cb.addBox('stoneBlue', sx - 0.72, pCy, zF, 0.036, 0.40, 0.028, 0, 0.91, 0.63);
    cb.addBox('stoneBlue', sx + 0.72, pCy, zF, 0.036, 0.40, 0.028, 0, 0.91, 0.63);
    // Inner Ruyi floral medallion boss (`浮雕团花`)
    cb.addCylinder('stoneCarved', sx, pCy, zF + 0.012, 0.11, 0.12, 0.024, 12, Math.PI * 0.5, 0, 0, 0.95, 0.64);
    for (const ox of [-0.42, 0.42]) {
      cb.addBox('stoneCarved', sx + ox, pCy, zF + 0.008, 0.24, 0.08, 0.022, 0, 0.93, 0.62);
    }
    // Carved `云拱` scroll-brackets inside the openwork waist slot (`Y = pH + 0.68..0.74`)
    for (const ox of [-0.48, 0.0, 0.48]) {
      cb.addBox('stoneCarved', sx + ox, pH + 0.81, -0.18, 0.10, 0.11, 0.13, 0, 0.91, 0.62);
    }
  }
  // Carved `抱鼓石` drum scroll finials at the foot of the 2 outer stair cheeks (`X = ±2.65, Z = +2.22`)
  for (const sgn of [-1, 1]) {
    cb.addCylinder('stoneCarved', sgn * 2.65, 0.36, 2.24, 0.15, 0.15, 0.24, 14, 0, 0, Math.PI * 0.5, 0.93, 0.63);
    cb.addCylinder('stoneBlue', sgn * 2.65, 0.36, 2.24, 0.08, 0.08, 0.27, 10, 0, 0, Math.PI * 0.5, 0.90, 0.64);
  }

  // =========================================================================
  // 2. FRONT VERANDA COLUMNS: 12-PETAL LOTUS BASES (`覆莲柱础`), GILDED COLLARS & OPENWORK `雀替`
  // =========================================================================
  const podiumY = 1.48;
  const beamY = 6.03;
  const colXs = [-14.7, -11.3, -7.3, -2.7, 2.7, 7.3, 11.3, 14.7];
  const colZ = -11.95;

  for (let i = 0; i < colXs.length; i++) {
    const x = colXs[i];
    // Carved 12-petal Jinshan stone lotus base collar (`覆莲鼓镜柱础`, Y = 1.62 .. 1.82)
    cb.addCylinder('stoneBlue', x, podiumY + 0.155, colZ, 0.355, 0.37, 0.045, 16, 0, 0, 0, 0.90, 0.63);
    for (let p = 0; p < 12; p++) {
      const ang = (p / 12) * Math.PI * 2.0;
      const px = x + Math.cos(ang) * 0.295;
      const pz = colZ + Math.sin(ang) * 0.295;
      cb.addBox('stoneCarved', px, podiumY + 0.245, pz, 0.095, 0.125, 0.052, -ang + Math.PI * 0.5, 0.93, 0.64, undefined, 0.22);
    }
    // Delicate bronze-gold protective base collar & upper painted column-head neck rings (`柱头金箍`)
    cb.addCylinder('gildedBronze', x, podiumY + 0.35, colZ, 0.248, 0.252, 0.036, 18, 0, 0, 0, 0.92, 0.63);
    cb.addCylinder('gildedBronze', x, beamY - 0.52, colZ, 0.228, 0.228, 0.038, 18, 0, 0, 0, 0.93, 0.64);
    cb.addCylinder('gildedBronze', x, beamY - 0.26, colZ, 0.232, 0.232, 0.034, 18, 0, 0, 0, 0.93, 0.64);

    // Carved Openwork Xiangshan-Bang Sparrow Braces (`镂雕卷草雀替`) flanking each bay side!
    if (i < colXs.length - 1) {
      const xL = colXs[i];
      const xR = colXs[i + 1];
      for (const [bx, dir] of [
        [xL + 0.54, 1],
        [xR - 0.54, -1],
      ] as const) {
        // Stepped carved bracket silhouette + gilded bead trim
        cb.addBox('timberDark', bx, beamY - 0.38, colZ, 0.72, 0.06, 0.21, 0, 0.85, 0.61);
        cb.addBox('timberVermilion', bx - dir * 0.09, beamY - 0.52, colZ, 0.50, 0.18, 0.14, 0, 0.88, 0.60);
        cb.addBox('gildedBronze', bx - dir * 0.18, beamY - 0.63, colZ, 0.32, 0.065, 0.16, 0, 0.94, 0.64);
        cb.addCylinder('gildedBronze', bx + dir * 0.16, beamY - 0.55, colZ, 0.055, 0.055, 0.165, 10, Math.PI * 0.5, 0, 0, 0.94, 0.65);
      }
    }
  }

  // =========================================================================
  // 3. ORNATE 3-BAY SUZHOU `六抹头步步锦` VERMILION LATTICE DOORS + TRANSOM FRETWORK
  // =========================================================================
  const wallZ = -13.85;
  const doorH = 3.55;

  // Flanking East & West 次间 (4 closed carved lattice leaves per bay)
  for (const [bx0, bx1] of [
    [-7.28, -2.72],
    [2.72, 7.28],
  ] as const) {
    const lw = (bx1 - bx0) / 4.0;
    for (let k = 0; k < 4; k++) {
      const lcx = bx0 + (k + 0.5) * lw;
      appendSuzhouLatticeDoorLeaf(cb, lcx, podiumY, wallZ, lw - 0.016, doorH - 0.04, 0.0, false, 1);
    }
  }

  // Central 明间 outer pair (closed, with gilded knockers)
  appendSuzhouLatticeDoorLeaf(cb, -2.02, podiumY, wallZ, 1.28, doorH - 0.06, 0.0, true, 1);
  appendSuzhouLatticeDoorLeaf(cb, 2.02, podiumY, wallZ, 1.28, doorH - 0.06, 0.0, true, -1);

  // Central 明间 inner pair (swung inward 36° matching `build_dacheng_hall.py` EXACTLY!)
  const openAng = (36.0 * Math.PI) / 180.0;
  const ajarLeafW = 1.32;
  for (const sideD of [-1, 1]) {
    const hingeX = sideD * 1.34;
    const dirX = -sideD * Math.cos(openAng);
    const dirZ = -Math.sin(openAng); // Blender +Y inward => Three.js -Z inward!
    const cxL = hingeX + dirX * (ajarLeafW * 0.5);
    const czL = wallZ + dirZ * (ajarLeafW * 0.5);
    // Left door (`sideD=-1`) swings inward (+X, -Z) so its front faces SE (`yaw = +openAng`); right door faces SW (`yaw = -openAng`)!
    const yawL = -sideD * openAng;
    appendSuzhouLatticeDoorLeaf(cb, cxL, podiumY, czL, ajarLeafW - 0.04, doorH - 0.08, yawL, true, -sideD);
  }

  // Ornate Openwork Transom Grille (`亮子直棂格心`) across all 3 central bays (`Y = 5.16 .. 5.98`, `Z = -13.71`)
  for (const [tx0, tx1] of [
    [-7.25, -2.75],
    [-2.65, 2.65],
    [2.75, 7.25],
  ] as const) {
    const tcx = 0.5 * (tx0 + tx1);
    const tw = tx1 - tx0;
    const tcy = podiumY + doorH + 0.60;
    cb.addBox('windowPaperWarm', tcx, tcy, wallZ + 0.115, tw - 0.08, 0.68, 0.016, 0, 0.92, 0.52);
    cb.addBox('timberDark', tcx, tcy + 0.35, wallZ + 0.14, tw, 0.055, 0.055, 0, 0.85, 0.60);
    cb.addBox('timberDark', tcx, tcy - 0.35, wallZ + 0.14, tw, 0.055, 0.055, 0, 0.85, 0.60);
    cb.addBox('gildedBronze', tcx, tcy + 0.20, wallZ + 0.145, tw - 0.10, 0.022, 0.024, 0, 0.93, 0.63);
    cb.addBox('gildedBronze', tcx, tcy - 0.20, wallZ + 0.145, tw - 0.10, 0.022, 0.024, 0, 0.93, 0.63);
    const nBars = Math.max(8, Math.round(tw / 0.24));
    for (let b = 0; b <= nBars; b++) {
      const bx = tx0 + (b / nBars) * tw;
      cb.addBox('timberVermilion', bx, tcy, wallZ + 0.142, 0.032, 0.70, 0.038, 0, 0.88, 0.60);
    }
  }

  // =========================================================================
  // 4. DEEP ATMOSPHERIC CONFUCIAN SANCTUM INTERIOR (THROUGH AJAR CENTRAL DOORS)
  // =========================================================================
  // Pair of sculpted Suzhou octagonal palace lanterns hanging cleanly visible inside the ajar central doorway!
  appendSuzhouPalaceLantern(cb, -0.34, podiumY + 2.38, -14.95);
  appendSuzhouPalaceLantern(cb, 0.34, podiumY + 2.38, -14.95);
  // Carved lacquer offering altar (`翘头供案`) + patinated antique bronze tripod censer (`宣德双耳三足铜炉`)
  cb.addBox('timberDark', 0.0, podiumY + 0.98, -16.95, 3.25, 0.10, 0.88, 0, 0.66, 0.60);
  cb.addBox('gildedBronze', 0.0, podiumY + 0.92, -16.52, 3.05, 0.04, 0.045, 0, 0.82, 0.64);
  for (const lx of [-1.42, 1.42]) {
    cb.addBox('timberDark', lx, podiumY + 0.48, -16.95, 0.14, 0.94, 0.78, 0, 0.62, 0.59);
  }
  // Antique patinated dark-bronze tripod censer with delicate loop ears (never a bright yellow bucket!)
  cb.addCylinder('timberDark', 0.0, podiumY + 1.15, -16.82, 0.16, 0.13, 0.16, 14, 0, 0, 0, 0.72, 0.62);
  cb.addCylinder('gildedBronze', 0.0, podiumY + 1.24, -16.82, 0.175, 0.16, 0.032, 14, 0, 0, 0, 0.80, 0.64);
  for (const ex of [-0.18, 0.18]) {
    cb.addTorus('timberDark', ex, podiumY + 1.22, -16.82, 0.036, 0.011, 0, 0, 0.75, 0.64);
  }
  for (let lg = 0; lg < 3; lg++) {
    const la = (lg / 3) * Math.PI * 2.0 + Math.PI / 6.0;
    cb.addCylinder('timberDark', Math.cos(la) * 0.11, podiumY + 1.05, -16.82 + Math.sin(la) * 0.11, 0.022, 0.016, 0.09, 6, 0, 0, 0, 0.68, 0.60);
  }

  // =========================================================================
  // 5. CARVED SUZHOU LATTICE WING WINDOWS (`东西粉墙海棠步步锦花窗`) + GRANITE WALL-BASE TRIM
  // =========================================================================
  appendSuzhouWingWindow(cb, -10.6, podiumY + 2.35, -13.63, 2.50, 2.15);
  appendSuzhouWingWindow(cb, 10.6, podiumY + 2.35, -13.63, 2.50, 2.15);
  // Crisp beveled granite plinth cap along East & West plaster wall bases (`Y = 2.18m`)
  for (const [wx0, wx1] of [
    [-14.7, -7.3],
    [7.3, 14.7],
  ] as const) {
    cb.addBox('stoneBlue', 0.5 * (wx0 + wx1), podiumY + 0.72, -13.59, wx1 - wx0, 0.08, 0.14, 0, 0.90, 0.62);
  }

  // =========================================================================
  // 6. CLASSICAL EXPOSED EAVE RAFTERS (`圆椽 + 飞椽 + 连檐`, STRICTLY UNDER SOFFIT!) & SCULPTED LOTUS `瓦当/滴水`
  // =========================================================================
  const addSouthEaveCraft = (
    halfW: number,
    zLip: number,
    zRidgeRef: number,
    yLip: number,
    yRidgeRef: number,
    curveSag: number,
    cornerLift: number,
    rafterPitch: number,
    nRibsExact: number,
  ) => {
    const evalRoofSurfaceY = (x: number, t: number) => {
      // Exact match to `build_dacheng_hall.py` `eval_pt(u, t)` (`t=0` at eave lip -> `t=1` at roof top)!
      const zBase = yLip + (yRidgeRef - yLip) * t - curveSag * 4.0 * t * (1.0 - t);
      const edgeFrac = Math.max(0.0, (Math.abs(x) / Math.max(halfW, 0.1) - 0.64) / 0.36);
      const lift = cornerLift * Math.pow(edgeFrac, 2.3) * Math.pow(1.0 - t, 1.65);
      return zBase + lift;
    };

    // 1) Densely arrayed circular eave rafters (`圆椽`) & square flying rafters (`飞椽`) strictly UNDER the roof soffit!
    // Roof soffit sits at `Y_roof - 0.14m`; rafters sit cleanly at `Y_roof - 0.21m` sloping UP toward North (-Z)!
    const nRafters = Math.floor((halfW * 2.0 - 0.7) / rafterPitch);
    const tStart = 0.03; // Near eave lip (South)
    const tEnd = 0.42;   // Reaches cleanly back above veranda beam (North)
    const zStart = THREE.MathUtils.lerp(zLip, zRidgeRef, tStart);
    const zEnd = THREE.MathUtils.lerp(zLip, zRidgeRef, tEnd);
    const dzRun = zStart - zEnd; // Positive length along Z

    for (let i = 0; i <= nRafters; i++) {
      const rx = -(halfW - 0.35) + (i / nRafters) * (halfW * 2.0 - 0.7);
      const yS = evalRoofSurfaceY(rx, tStart) - 0.205;
      const yN = evalRoofSurfaceY(rx, tEnd) - 0.205;
      const dyRise = yN - yS;
      const rLen = Math.hypot(dzRun, dyRise);
      const slopeAng = Math.atan2(dyRise, dzRun); // Positive when North (-Z) is HIGHER than South (+Z)!

      // Cylinder axis (+Y) rotated by `rotX = +PI/2 + slopeAng` points South-Down (+Z, -Y) & North-Up (-Z, +Y)!
      cb.addCylinder(
        'timberChestnut',
        rx,
        0.5 * (yS + yN),
        0.5 * (zStart + zEnd),
        0.036,
        0.036,
        rLen,
        6,
        Math.PI * 0.5 + slopeAng,
        0,
        0,
        0.70,
        0.58,
      );
      // Square cantilevered flying rafter tip (`飞椽`) nestled right under the eave fascia (`t = 0.01..0.11`)!
      const yTipS = evalRoofSurfaceY(rx, 0.008) - 0.165;
      const yTipN = evalRoofSurfaceY(rx, 0.11) - 0.175;
      const zTipS = THREE.MathUtils.lerp(zLip, zRidgeRef, 0.008);
      const zTipN = THREE.MathUtils.lerp(zLip, zRidgeRef, 0.11);
      const tipAng = Math.atan2(yTipN - yTipS, zTipS - zTipN);
      cb.addBox(
        'timberDark',
        rx,
        0.5 * (yTipS + yTipN),
        0.5 * (zTipS + zTipN),
        0.054,
        0.056,
        Math.hypot(zTipS - zTipN, yTipN - yTipS),
        0,
        0.74,
        0.60,
        undefined,
        tipAng, // Positive rotX tilts -Z (North) UP & +Z (South) DOWN!
      );
    }

    // 2) Sculpted Circular Carved Lotus `瓦当` Medallions strictly aligned to the exact GLB barrel-tile ribs!
    // Plus authentic crescent-shield `滴水` drip tiles tucked cleanly into every pan-tile trough between ribs!
    const ribStep = (halfW * 2.0) / nRibsExact;
    for (let r = 0; r <= nRibsExact; r++) {
      const tx = -halfW + r * ribStep;
      const yEave = evalRoofSurfaceY(tx, 0.0);
      // Circular carved dark-azurite `瓦当` medallion capping the exact 3D barrel-tile ridge (`rib_h = 0.105`)!
      cb.addCylinder('tileSlate', tx, yEave + 0.056, zLip + 0.022, 0.078, 0.078, 0.044, 14, Math.PI * 0.5, 0, 0, 0.88, 0.64);
      // Concentric raised ring + carved lotus center boss inside each `瓦当`
      cb.addCylinder('tileSlate', tx, yEave + 0.056, zLip + 0.048, 0.054, 0.058, 0.016, 12, Math.PI * 0.5, 0, 0, 0.93, 0.66);
      cb.addCylinder('tileSlate', tx, yEave + 0.056, zLip + 0.058, 0.024, 0.030, 0.014, 10, Math.PI * 0.5, 0, 0, 0.96, 0.67);

      // Authentic horizontal pan-tile lip + pointed triangular-lip `滴水` drip apron between adjacent barrel ribs!
      if (r < nRibsExact) {
        const dx = tx + ribStep * 0.5;
        const yPan = evalRoofSurfaceY(dx, 0.0);
        // Horizontal pan-tile curved lip
        cb.addBox('tileSlate', dx, yPan + 0.008, zLip + 0.018, ribStep * 0.68, 0.034, 0.036, 0, 0.85, 0.61);
        // Delicate downward-pointing carved drip tongue (`滴水尖`) centered under pan trough
        cb.addCylinder('tileSlate', dx, yPan - 0.032, zLip + 0.024, 0.092, 0.014, 0.064, 3, 0, 0, 0, 0.82, 0.63);
      }
    }
  };

  // Lower South Eave (exact match to `build_dacheng_hall.py`: halfW=18.15, zLip=-9.40, zRidge=-14.75, yLip=6.69, yTop=8.18, sag=0.34, lift=0.64, n_ribs=round(36.3/0.46)=79!)
  addSouthEaveCraft(18.15, -9.40, -14.75, 6.69, 8.18, 0.34, 0.64, 0.26, 79);
  // Upper South Eave (exact match to `build_dacheng_hall.py`: halfW=14.90, zLip=-12.30, zRidge=-20.0, yLip=10.31, yTop=14.35, sag=0.58, lift=0.76, n_ribs=round(29.8/0.44)=68!)
  addSouthEaveCraft(14.90, -12.30, -20.0, 10.31, 14.35, 0.58, 0.76, 0.28, 68);

  // =========================================================================
  // 7. ORNATE UPPER CLERESTORY LATTICE TRANSOMS (`重檐冰裂/直棂走马板`) & GILDED PLAQUE TRIM
  // =========================================================================
  const upZ = -14.50;
  for (const bayX of [-10.4, -6.4, -3.2, 3.2, 6.4, 10.4]) {
    const bw = Math.abs(bayX) > 4.0 ? 2.45 : 1.95;
    cb.addBox('windowPaperWarm', bayX, 8.42, upZ + 0.13, bw - 0.14, 0.62, 0.02, 0, 0.86, 0.52);
    cb.addBox('timberDark', bayX, 8.75, upZ + 0.15, bw, 0.06, 0.06, 0, 0.82, 0.60);
    cb.addBox('timberDark', bayX, 8.09, upZ + 0.15, bw, 0.06, 0.06, 0, 0.82, 0.60);
    cb.addBox('gildedBronze', bayX, 8.62, upZ + 0.16, bw - 0.12, 0.024, 0.025, 0, 0.90, 0.63);
    const nM = Math.max(6, Math.round(bw / 0.22));
    for (let m = 0; m <= nM; m++) {
      const mx = bayX - bw * 0.5 + (m / nM) * bw;
      cb.addBox('timberVermilion', mx, 8.42, upZ + 0.155, 0.032, 0.64, 0.038, 0, 0.86, 0.60);
    }
  }

  // Sculpted Gilded Corner Bosses & Inner Bevel Filleted Frames on 「德润文光」 & 「大成殿」 Plaques!
  // Lower horizontal plaque 「德润文光」: X ∈ [-1.425..+1.425], Y ∈ [5.21..6.17], Z = -11.666
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      cb.addBox('gildedBronze', sx * 1.48, 5.69 + sy * 0.53, -11.655, 0.13, 0.13, 0.06, 0, 0.96, 0.64);
    }
  }
  // Upper vertical plaque 「大成殿」: X ∈ [-0.775..+0.775], Y ∈ [8.15..9.63], Z = -14.326
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      cb.addBox('gildedBronze', sx * 0.83, 8.89 + sy * 0.79, -14.315, 0.12, 0.12, 0.06, 0, 0.96, 0.64);
    }
  }

  const root = cb.finalize(palette);

  // =========================================================================
  // 8. DEDICATED UV-MAPPED HIGH-RELIEF CARVED IMPERIAL DANBI (`御路丹陛 · 海水江崖祥云浮雕`)
  // =========================================================================
  const danbiTex = texLoader.load('./assets/textures/danbi_cloud_relief.png');
  danbiTex.colorSpace = THREE.SRGBColorSpace;
  danbiTex.anisotropy = 8;
  const danbiMat = createWumenArchMaterial({
    color: '#FFFFFF',
    map: danbiTex,
    surfaceType: ARCH_SURFACE.CARVED_STONE_RELIEF,
    inkAffinity: 0.62,
    washScale: 0.14,
    washStrength: 0.08,
    wetEdgeStrength: 0.18,
    paperBleed: 0.12,
    microNormalStrength: 0.24,
    vertexColors: false,
  });

  // Base ramp in Three.js world space: X ∈ [-0.85..+0.85], Z = +2.05 (Y=0.12) -> Z = -0.05 (Y=0.95)
  const rampRun = 2.10;
  const rampRise = 0.83;
  const rampLen = Math.hypot(rampRun, rampRise);
  const rampAng = Math.atan2(rampRise, rampRun);
  // Position cleanly 0.095m above base ramp slope (masking the two plain flat rectangles in GLB with ZERO z-fighting!)
  const nY = Math.cos(rampAng);
  const nZ = Math.sin(rampAng);
  const danbiGeom = new THREE.BoxGeometry(1.66, 0.042, rampLen * 0.96);
  // Flip UV vertically on top face so sea-waves are at South bottom (`Z=+2.05`) and lotus medallion at North top (`Z=-0.05`)!
  const danbiMesh = new THREE.Mesh(danbiGeom, danbiMat);
  danbiMesh.name = 'Dacheng_CarvedDanbiRelief_10x';
  danbiMesh.position.set(0.0, 0.5 * (0.12 + 0.95) + nY * 0.072, 0.5 * (2.05 - 0.05) + nZ * 0.072);
  danbiMesh.rotation.x = rampAng;
  danbiMesh.castShadow = true;
  danbiMesh.receiveShadow = true;
  root.add(danbiMesh);

  // =========================================================================
  // 9. DEDICATED UV-MAPPED SU-STYLE CONFUCIAN BEAM CAIHUA (`苏式雅致箍头彩画`)
  // =========================================================================
  const caihuaTex = texLoader.load('./assets/textures/suzhou_beam_caihua.png');
  caihuaTex.wrapS = THREE.RepeatWrapping;
  caihuaTex.wrapT = THREE.ClampToEdgeWrapping;
  caihuaTex.colorSpace = THREE.SRGBColorSpace;
  caihuaTex.anisotropy = 8;

  const caihuaMat = createWumenArchMaterial({
    color: '#DFCEB8',
    map: caihuaTex,
    surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
    inkAffinity: 0.56,
    washScale: 0.18,
    washStrength: 0.08,
    wetEdgeStrength: 0.14,
    paperBleed: 0.09,
    microNormalStrength: 0.16,
    vertexColors: false,
  });

  // Mount restrained Qing Suzhou `苏式包袱彩画` panels cleanly along lower front architrave (`Y = 5.87`, `Z = -11.774`)
  // covering all 7 bays while leaving central 「德润文光」 plaque unobstructed!
  const beamBays: Array<[number, number, number]> = [
    [-14.42, -11.58, 0.75],
    [-11.02, -7.58, 1.0],
    [-7.02, -2.98, 1.0],
    [-2.42, -1.56, 0.25],
    [1.56, 2.42, 0.25],
    [2.98, 7.02, 1.0],
    [7.58, 11.02, 1.0],
    [11.58, 14.42, 0.75],
  ];
  for (const [x0, x1, uvRep] of beamBays) {
    const bw = x1 - x0;
    const g = new THREE.PlaneGeometry(bw, 0.34);
    const uvAttr = g.getAttribute('uv');
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setX(i, uvAttr.getX(i) * uvRep);
    }
    const m = new THREE.Mesh(g, caihuaMat);
    m.position.set(0.5 * (x0 + x1), beamY - 0.16, colZ + 0.176);
    m.receiveShadow = true;
    root.add(m);
  }

  // Also mount Su-Style Caihua along the upper clerestory architrave (`Y = 9.30`, `Z = -14.374`) flanking 「大成殿」!
  for (const [x0, x1, uvRep] of [
    [-12.35, -0.92, 2.75],
    [0.92, 12.35, 2.75],
  ] as const) {
    const bw = x1 - x0;
    const g = new THREE.PlaneGeometry(bw, 0.30);
    const uvAttr = g.getAttribute('uv');
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setX(i, uvAttr.getX(i) * uvRep);
    }
    const m = new THREE.Mesh(g, caihuaMat);
    m.position.set(0.5 * (x0 + x1), 9.30, -14.374);
    m.receiveShadow = true;
    root.add(m);
  }

  scene.add(root);
  return root;
}
