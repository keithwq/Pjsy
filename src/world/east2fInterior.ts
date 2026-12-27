import * as THREE from 'three';
import { GIS_TRUTH } from '@/data/gisTruth';
import { SCROLL_CONFIG, type LayoutPreset } from '@/config/scroll.config';
import {
  ARCH_SURFACE,
  createWumenArchMaterial,
  createWumenTranslucentGlassMaterial,
} from '@/rendering/wumenWatercolorMaterials';
import { DynamicBookMicroEngine } from '@/rendering/dynamicVectorMicroEngine';

export interface HumanFigureAnchor {
  readonly group: THREE.Group;
  readonly position: THREE.Vector3;
  readonly radius: number;
  readonly role: 'lecturing_teacher' | 'office_teacher' | 'student' | 'corridor_teacher';
}

export interface CohesiveEnvelopeState {
  readonly southVerandaGuard: boolean;
  readonly classroomSouthInfill: boolean;
  readonly classroomNorthInfill: boolean;
  readonly classroomEastWall: boolean;
  readonly classroomWestWall: boolean;
  readonly officeSouthWall: boolean;
  readonly officeEastWall: boolean;
  readonly officeWestWall: boolean;
  readonly stairwellOuterWall: boolean;
}

export interface East2FInteriorHandle {
  readonly root: THREE.Group;
  readonly bookMicroEngine: DynamicBookMicroEngine;
  readonly bookWorldCenter: THREE.Vector3;
  readonly bookDeskOrigin: THREE.Vector3;
  readonly officeDoorPivot: THREE.Group;
  readonly classroomDoorPivot: THREE.Group;
  readonly humans: readonly HumanFigureAnchor[];
  readonly setOfficeDoorOpen: (openFraction: number) => void;
  readonly setClassroomDoorOpen: (openFraction: number) => void;
  readonly setDetailVisible: (visible: boolean) => void;
  readonly setSectionCap2FVisible: (visible: boolean) => void;
  readonly setEnvelopeState: (state: CohesiveEnvelopeState) => void;
  readonly update: (elapsedTime: number) => void;
}

/** Attaches uniform baked-style vertex colors (rayAO, exactCurv, partId) for Wumen watercolor shading. */
function paintUniformMeta(geom: THREE.BufferGeometry, ao: number, curv: number, partId: number): THREE.BufferGeometry {
  const count = geom.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = ao;
    arr[i * 3 + 1] = curv;
    arr[i * 3 + 2] = partId;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geom;
}

let interiorPartSeed = 3100;
function nextPid(): number {
  interiorPartSeed += 1;
  return 0.08 + ((interiorPartSeed * 0.6180339887) % 0.86);
}

function makeSolidBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  ao = 0.91,
  curv = 0.56,
  castShadow = true,
): THREE.Mesh {
  const geom = paintUniformMeta(new THREE.BoxGeometry(w, h, d), ao, curv, nextPid());
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function makeGlassPane(w: number, h: number, d: number, glassMat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 14;
  return mesh;
}

/**
 * Builds a poetic faceless Wen Zhengming ink-and-wash figure (`吴门设色写意人物` — ZERO realistic face per SPEC A5!).
 * Strictly `Category 1: HUMAN` (never ghosted, never zoom-targeted, soft 0.55m tangent repulsion!).
 */
function createWumenFigure(
  robeMat: THREE.Material,
  accentMat: THREE.Material,
  hairMat: THREE.Material,
  paperSkinMat: THREE.Material,
  seated: boolean,
  scale = 1.0,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.obstacleCategory = 'HUMAN';

  const bodyH = seated ? 0.52 : 0.92;
  const bodyY = seated ? 0.70 : 0.86;
  const torso = new THREE.Mesh(
    paintUniformMeta(new THREE.CylinderGeometry(0.13 * scale, 0.21 * scale, bodyH * scale, 12), 0.88, 0.54, nextPid()),
    robeMat,
  );
  torso.position.y = bodyY * scale;
  torso.userData.obstacleCategory = 'HUMAN';
  g.add(torso);

  const collar = new THREE.Mesh(
    paintUniformMeta(new THREE.CylinderGeometry(0.145 * scale, 0.165 * scale, 0.10 * scale, 12), 0.92, 0.56, nextPid()),
    accentMat,
  );
  collar.position.y = (bodyY + bodyH * 0.42) * scale;
  collar.userData.obstacleCategory = 'HUMAN';
  g.add(collar);

  const headY = (bodyY + bodyH * 0.5 + 0.14) * scale;
  const head = new THREE.Mesh(
    paintUniformMeta(new THREE.SphereGeometry(0.115 * scale, 12, 10), 0.95, 0.58, nextPid()),
    paperSkinMat,
  );
  head.scale.set(0.92, 1.08, 0.94);
  head.position.y = headY;
  head.userData.obstacleCategory = 'HUMAN';
  g.add(head);

  const hair = new THREE.Mesh(
    paintUniformMeta(new THREE.SphereGeometry(0.122 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), 0.86, 0.52, nextPid()),
    hairMat,
  );
  hair.position.set(0, headY + 0.018 * scale, -0.015 * scale);
  hair.rotation.x = -0.22;
  hair.userData.obstacleCategory = 'HUMAN';
  g.add(hair);

  if (!seated) {
    const legs = new THREE.Mesh(
      paintUniformMeta(new THREE.CylinderGeometry(0.17 * scale, 0.14 * scale, 0.48 * scale, 10), 0.84, 0.50, nextPid()),
      accentMat,
    );
    legs.position.y = 0.24 * scale;
    legs.userData.obstacleCategory = 'HUMAN';
    g.add(legs);
  }

  return g;
}

/**
 * Builds the 64x64 subdivided 3D curved open textbook/workbook mesh (`SPEC §2 & §5.1 LOD 3/4`).
 */
function buildArchedBookPageGeometry(width = 0.36, depth = 0.25): THREE.BufferGeometry {
  const segX = 64;
  const segZ = 32;
  const geom = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const u = x / (width * 0.5);
    const absU = Math.abs(u);
    const arch = 0.016 * Math.sin(absU * Math.PI * 0.92) + 0.004 * (1.0 - Math.exp(-absU * 14.0));
    pos.setY(i, arch);
  }
  geom.computeVertexNormals();
  return geom;
}

interface SchoolWindowMats {
  readonly sillMat: THREE.Material;
  readonly frameMat: THREE.Material;
  readonly railMat: THREE.Material;
  readonly curtainMat: THREE.Material;
  readonly glassMat: THREE.Material;
}

/**
 * Builds ONE 100% open-aperture Contemporary Pingjiang School Bright Window Assembly (`Category 3: FURNITURE_DOOR_WINDOW` — NEVER discarded!):
 * - White interior/exterior projecting window-sill stone (`白色微挑窗台石`)
 * - Recessed `#2E353B` dark charcoal aluminum frame
 * - Upper 3-grid horizontal transom lights (`上三格横亮子窗`, ~0.46m) + Lower 3-sash sliding clear glass (`下三扇通透推拉玻璃窗扇`, ~1.24m)
 * - Translucent pale-celadon sky-light glass (`淡青天光半透玻璃面片`)
 * - Lower slender silver-grey metallic anti-fall guard bars + left/right pale cream curtain pleats!
 */
function createOpenSchoolBrightWindowUnit(
  axis: 'x' | 'z',
  centerX: number,
  centerZ: number,
  spanW: number,
  yLow: number,
  yHigh: number,
  sillDepth: number,
  mats: SchoolWindowMats,
  withGuardBars = true,
): THREE.Group {
  const grp = new THREE.Group();
  const winH = yHigh - yLow;
  const yc = 0.5 * (yLow + yHigh);
  const yTransom = yLow + winH * 0.728; // ~1.24m lower sliding sash + ~0.46m upper 3-grid transom!
  const lowerH = yTransom - yLow;

  const addPart = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    grp.add(mesh);
  };

  if (axis === 'x') {
    // Window spans along X at Z = centerZ
    addPart(makeSolidBox(spanW + 0.14, 0.075, sillDepth, mats.sillMat, 0.96, 0.60), centerX, yLow - 0.035, centerZ);
    // Outer charcoal frame
    addPart(makeSolidBox(spanW + 0.04, 0.055, 0.075, mats.frameMat, 0.88, 0.62), centerX, yHigh - 0.026, centerZ);
    addPart(makeSolidBox(spanW + 0.04, 0.052, 0.075, mats.frameMat, 0.88, 0.62), centerX, yLow + 0.025, centerZ);
    addPart(makeSolidBox(0.055, winH, 0.075, mats.frameMat, 0.88, 0.62), centerX - spanW * 0.5 + 0.026, yc, centerZ);
    addPart(makeSolidBox(0.055, winH, 0.075, mats.frameMat, 0.88, 0.62), centerX + spanW * 0.5 - 0.026, yc, centerZ);
    // Horizontal transom bar
    addPart(makeSolidBox(spanW, 0.052, 0.080, mats.frameMat, 0.89, 0.63), centerX, yTransom, centerZ);
    // 2 vertical mullions dividing BOTH upper 3-grid transom & lower 3-sash sliding glass!
    for (const ox of [-1 / 6, 1 / 6]) {
      const mx = centerX + ox * spanW;
      addPart(makeSolidBox(0.042, yHigh - yTransom, 0.062, mats.frameMat, 0.89, 0.62), mx, 0.5 * (yTransom + yHigh), centerZ);
      addPart(makeSolidBox(0.046, lowerH, 0.056, mats.frameMat, 0.88, 0.62), mx, 0.5 * (yLow + yTransom), centerZ + (ox < 0 ? -0.008 : 0.008));
    }
    // Translucent pale-celadon glass panes (see straight through!)
    addPart(makeGlassPane(spanW - 0.08, winH - 0.08, 0.016, mats.glassMat), centerX, yc, centerZ);

    // Lower slender silver-grey metallic anti-fall guard bars
    if (withGuardBars) {
      const guardH = Math.min(0.42, lowerH * 0.34);
      addPart(makeSolidBox(spanW - 0.10, 0.022, 0.022, mats.railMat, 0.94, 0.62, false), centerX, yLow + guardH, centerZ + 0.032);
      const nBars = Math.max(5, Math.round(spanW / 0.25));
      for (let b = 1; b < nBars; b++) {
        const bx = centerX - spanW * 0.5 + (b / nBars) * spanW;
        addPart(makeSolidBox(0.016, guardH, 0.016, mats.railMat, 0.92, 0.62, false), bx, yLow + guardH * 0.5, centerZ + 0.032);
      }
    }
    // Gathered pale cream curtain pleats at left & right margins
    const cw = Math.min(0.22, spanW * 0.10);
    for (const side of [-1, 1]) {
      const cxC = centerX + side * (spanW * 0.5 - cw * 0.72 - 0.05);
      addPart(makeSolidBox(cw * 0.48, lowerH - 0.08, 0.034, mats.curtainMat, 0.96, 0.60, false), cxC, yLow + lowerH * 0.50, centerZ + 0.055);
      addPart(makeSolidBox(cw * 0.36, lowerH - 0.08, 0.028, mats.curtainMat, 0.91, 0.58, false), cxC - side * cw * 0.36, yLow + lowerH * 0.50, centerZ + 0.058);
    }
  } else {
    // Window spans along Z at X = centerX
    addPart(makeSolidBox(sillDepth, 0.075, spanW + 0.14, mats.sillMat, 0.96, 0.60), centerX, yLow - 0.035, centerZ);
    addPart(makeSolidBox(0.075, 0.055, spanW + 0.04, mats.frameMat, 0.88, 0.62), centerX, yHigh - 0.026, centerZ);
    addPart(makeSolidBox(0.075, 0.052, spanW + 0.04, mats.frameMat, 0.88, 0.62), centerX, yLow + 0.025, centerZ);
    addPart(makeSolidBox(0.075, winH, 0.055, mats.frameMat, 0.88, 0.62), centerX, yc, centerZ - spanW * 0.5 + 0.026);
    addPart(makeSolidBox(0.075, winH, 0.055, mats.frameMat, 0.88, 0.62), centerX, yc, centerZ + spanW * 0.5 - 0.026);
    addPart(makeSolidBox(0.080, 0.052, spanW, mats.frameMat, 0.89, 0.63), centerX, yTransom, centerZ);
    for (const oz of [-1 / 6, 1 / 6]) {
      const mz = centerZ + oz * spanW;
      addPart(makeSolidBox(0.062, yHigh - yTransom, 0.042, mats.frameMat, 0.89, 0.62), centerX, 0.5 * (yTransom + yHigh), mz);
      addPart(makeSolidBox(0.056, lowerH, 0.046, mats.frameMat, 0.88, 0.62), centerX + (oz < 0 ? -0.008 : 0.008), 0.5 * (yLow + yTransom), mz);
    }
    addPart(makeGlassPane(0.016, winH - 0.08, spanW - 0.08, mats.glassMat), centerX, yc, centerZ);
    if (withGuardBars) {
      const guardH = Math.min(0.42, lowerH * 0.34);
      addPart(makeSolidBox(0.022, 0.022, spanW - 0.10, mats.railMat, 0.94, 0.62, false), centerX - 0.032, yLow + guardH, centerZ);
      const nBars = Math.max(4, Math.round(spanW / 0.26));
      for (let b = 1; b < nBars; b++) {
        const bz = centerZ - spanW * 0.5 + (b / nBars) * spanW;
        addPart(makeSolidBox(0.016, guardH, 0.016, mats.railMat, 0.92, 0.62, false), centerX - 0.032, yLow + guardH * 0.5, bz);
      }
    }
    const cw = Math.min(0.22, spanW * 0.10);
    for (const side of [-1, 1]) {
      const czC = centerZ + side * (spanW * 0.5 - cw * 0.72 - 0.05);
      addPart(makeSolidBox(0.034, lowerH - 0.08, cw * 0.48, mats.curtainMat, 0.96, 0.60, false), centerX - 0.055, yLow + lowerH * 0.50, czC);
      addPart(makeSolidBox(0.028, lowerH - 0.08, cw * 0.36, mats.curtainMat, 0.91, 0.58, false), centerX - 0.058, yLow + lowerH * 0.50, czC - side * cw * 0.36);
    }
  }

  return grp;
}

/**
 * Builds a complete Pingjiang School Classroom/Office Door Assembly (`SPEC §3.3.4` & `Category 3: FURNITURE_DOOR_WINDOW`):
 * - Full architectural door frame (`门框`, `Y ∈ [floorY .. floorY + 2.65m]`)
 * - Over-door horizontal transom glass window (`门楣上方横亮子玻璃窗`, `Y ∈ [floorY + 2.18m .. floorY + 2.63m]`)
 * - True hollow-framed Door Leaf (`门扇`, `Y ∈ [floorY + 0.02m .. floorY + 2.15m]`) with an upper vertical rectangular
 *   translucent glass observation window (`门扇上半部竖长透明玻璃观察窗`) + dual-side silver lever handles!
 */
function createSchoolDoorWithTransomAndVisionWindow(
  hingeX: number,
  wallZ: number,
  floorY: number,
  doorWidth: number,
  frameMat: THREE.Material,
  doorWoodMat: THREE.Material,
  handleMat: THREE.Material,
  glassMat: THREE.Material,
): { readonly frameGroup: THREE.Group; readonly leafPivot: THREE.Group } {
  const frameGroup = new THREE.Group();
  const totalH = 2.65;
  const leafTopH = 2.16;
  const transomH = totalH - leafTopH;
  const cx = hingeX + doorWidth * 0.5;

  // Outer door frame jambs, head & transom divider bar
  const jambL = makeSolidBox(0.065, totalH, 0.24, frameMat, 0.88, 0.62);
  jambL.position.set(hingeX + 0.02, floorY + totalH * 0.5, wallZ);
  frameGroup.add(jambL);

  const jambR = makeSolidBox(0.065, totalH, 0.24, frameMat, 0.88, 0.62);
  jambR.position.set(hingeX + doorWidth - 0.02, floorY + totalH * 0.5, wallZ);
  frameGroup.add(jambR);

  const headBar = makeSolidBox(doorWidth + 0.04, 0.06, 0.24, frameMat, 0.89, 0.62);
  headBar.position.set(cx, floorY + totalH - 0.025, wallZ);
  frameGroup.add(headBar);

  const transomBar = makeSolidBox(doorWidth, 0.055, 0.24, frameMat, 0.89, 0.62);
  transomBar.position.set(cx, floorY + leafTopH, wallZ);
  frameGroup.add(transomBar);

  // Over-door horizontal transom glass light (`门顶横亮子玻璃窗`) with central vertical mullion
  const transomMid = makeSolidBox(0.042, transomH - 0.05, 0.08, frameMat, 0.89, 0.62);
  transomMid.position.set(cx, floorY + leafTopH + transomH * 0.5, wallZ);
  frameGroup.add(transomMid);

  const transomGlass = makeGlassPane(doorWidth - 0.10, transomH - 0.08, 0.018, glassMat);
  transomGlass.position.set(cx, floorY + leafTopH + transomH * 0.5, wallZ);
  frameGroup.add(transomGlass);

  // Pivoting Door Leaf (`leafPivot` at `(hingeX + 0.045, floorY + 0.02, wallZ)`)
  const leafPivot = new THREE.Group();
  leafPivot.position.set(hingeX + 0.045, floorY + 0.02, wallZ);

  const lw = doorWidth - 0.09; // ~0.91m clear leaf width
  const lh = leafTopH - 0.045; // ~2.115m clear leaf height
  const thick = 0.058;

  // Construct leaf from 4 solid rails/stiles around a REAL open vertical observation window (`0.32m × 0.82m`)!
  // Observation window X in local [0.30 .. 0.62], Y in local [1.06 .. 1.88]
  const winX0 = lw * 0.33;
  const winX1 = lw * 0.69;
  const winY0 = 1.05;
  const winY1 = 1.87;
  const winW = winX1 - winX0;
  const winH = winY1 - winY0;
  const winCx = 0.5 * (winX0 + winX1);
  const winCy = 0.5 * (winY0 + winY1);

  const botPanel = makeSolidBox(lw, winY0, thick, doorWoodMat, 0.90, 0.58);
  botPanel.position.set(lw * 0.5, winY0 * 0.5, 0);
  leafPivot.add(botPanel);

  const topRail = makeSolidBox(lw, lh - winY1, thick, doorWoodMat, 0.91, 0.58);
  topRail.position.set(lw * 0.5, winY1 + (lh - winY1) * 0.5, 0);
  leafPivot.add(topRail);

  const stileHinge = makeSolidBox(winX0, winH, thick, doorWoodMat, 0.90, 0.58);
  stileHinge.position.set(winX0 * 0.5, winCy, 0);
  leafPivot.add(stileHinge);

  const stileLatch = makeSolidBox(lw - winX1, winH, thick, doorWoodMat, 0.90, 0.58);
  stileLatch.position.set(winX1 + (lw - winX1) * 0.5, winCy, 0);
  leafPivot.add(stileLatch);

  // Dark vision-window trim bezel + translucent observation glass pane (`竖长透明玻璃观察窗`)!
  for (const [bx, by, bw, bh] of [
    [winCx, winY1 - 0.015, winW + 0.03, 0.03],
    [winCx, winY0 + 0.015, winW + 0.03, 0.03],
    [winX0 + 0.015, winCy, 0.03, winH],
    [winX1 - 0.015, winCy, 0.03, winH],
  ] as const) {
    const bMesh = makeSolidBox(bw, bh, thick + 0.012, frameMat, 0.88, 0.63);
    bMesh.position.set(bx, by, 0);
    leafPivot.add(bMesh);
  }
  const visionGlass = makeGlassPane(winW - 0.03, winH - 0.03, 0.016, glassMat);
  visionGlass.position.set(winCx, winCy, 0);
  leafPivot.add(visionGlass);

  // Silver metallic lever door handles on both faces
  for (const sgnZ of [-1, 1]) {
    const escutcheon = makeSolidBox(0.036, 0.14, 0.014, handleMat, 0.95, 0.62, false);
    escutcheon.position.set(lw - 0.085, 1.00, sgnZ * (thick * 0.5 + 0.007));
    leafPivot.add(escutcheon);
    const lever = makeSolidBox(0.115, 0.022, 0.036, handleMat, 0.96, 0.63, false);
    lever.position.set(lw - 0.125, 1.01, sgnZ * (thick * 0.5 + 0.026));
    leafPivot.add(lever);
  }

  return { frameGroup, leafPivot };
}

/**
 * Constructs SPEC §3.3 & §5.3 East 3F Target Teaching Building `2F` Architecture & Interior:
 * - ZERO Fragment-Shader `discard`!
 * - Contemporary Suzhou `2F` South Veranda (`素白方柱 + 0.85m 素白实心半墙 + 0.30m 浅灰双横杆金属护栏`, zero temple-red wood columns!).
 * - 6th-Grade Classroom (`9.0m × 7.2m × 3.22m`) equipped with:
 *     1) Complete **Front Door (`前门`, `X ∈ [38.55..39.55]`)** & **Back Door (`后门`, `X ∈ [45.65..46.65]`)**, each with door frame,
 *        vertical glass observation window (`观察窗`), and over-door horizontal transom glass window (`门顶亮子`)!
 *     2) Complete **South Corridor Bright Windows (`南廊窗A / B`)** & **3 North Daylight Bright Windows (`北采光大窗 1..3`)**
 *        with white window sills, recessed `#2E353B` aluminum frames, upper 3-grid transoms, and lower 3-sash translucent glass!
 * - Category 4 Cohesive Envelope assemblies + Horizontal `#EFE6D4` Silk-Paper Section Cap at `Y = 7.18m`!
 */
export function buildEast2FInterior(
  scene: THREE.Scene,
  layoutPreset: LayoutPreset = SCROLL_CONFIG.spatialCalibration.layoutPreset,
): East2FInteriorHandle {
  const bldg = GIS_TRUTH.campusBuildings.find((b) => b.id === 'east_teaching_building_target_3f') as unknown as {
    interior_2f_topology: {
      floorElevation_m: number;
      stairwell_box_m: [number, number, number, number];
      office_box_m: [number, number, number, number];
      corridor_box_m: [number, number, number, number];
      target_classroom_box_m: [number, number, number, number];
      target_desk_pos_m: [number, number, number];
    };
  };
  const topo = bldg.interior_2f_topology;
  const floorY = 3.96;
  const roomH = 3.22; // top of 2F walls = 7.18m!
  const topY = floorY + roomH; // 7.18m

  const root = new THREE.Group();
  root.name = 'East3F_2F_EnvelopeAndInterior';

  if (layoutPreset === 'east_stair_north_corridor') {
    root.position.set(51.25, 0, -11.5);
    root.rotation.y = Math.PI;
    const inner = new THREE.Group();
    inner.position.set(-51.25, 0, 11.5);
    root.add(inner);
  }
  const container = (root.children[0] as THREE.Group | undefined) ?? root;

  // Separate indoor-only props/figures group (unmounted cleanly at LOD 0 while keeping 2F architectural envelope 100% seamless!)
  const indoorDetailGroup = new THREE.Group();
  indoorDetailGroup.name = 'East3F_2F_IndoorPropsAndFigures';
  container.add(indoorDetailGroup);

  // Materials (ZERO etiquetteCategory shader discard! Luminous warm `#F7F4EC` interior Suzhou lime plaster per SPEC §4.1!)
  const matPlaster = createWumenArchMaterial({
    color: '#F7F4EC',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.64,
    washScale: 0.16,
    washStrength: 0.04,
    wetEdgeStrength: 0.10,
    paperBleed: 0.38,
  });
  const matSpandrelGrey = createWumenArchMaterial({
    color: '#949DA3',
    surfaceType: ARCH_SURFACE.WHITE_PLASTER,
    inkAffinity: 0.62,
    washScale: 0.12,
    washStrength: 0.11,
    wetEdgeStrength: 0.17,
    paperBleed: 0.16,
  });
  const matWhiteSill = createWumenArchMaterial({
    color: '#FAF7EF',
    surfaceType: ARCH_SURFACE.WHITE_PLASTER,
    inkAffinity: 0.66,
    washScale: 0.14,
    washStrength: 0.08,
    wetEdgeStrength: 0.14,
    paperBleed: 0.28,
  });
  const matSilkSectionCap = createWumenArchMaterial({
    color: '#EFE6D4',
    surfaceType: ARCH_SURFACE.WHITE_PLASTER,
    inkAffinity: 0.30,
    washScale: 0.16,
    washStrength: 0.05,
    wetEdgeStrength: 0.08,
    paperBleed: 0.34,
  });
  const matFloor = createWumenArchMaterial({
    color: '#E5DCCB',
    surfaceType: ARCH_SURFACE.ASHLAR_STONE,
    inkAffinity: 0.42,
    washScale: 0.16,
    washStrength: 0.10,
    wetEdgeStrength: 0.14,
    paperBleed: 0.22,
  });
  const matAluminumCharcoal = createWumenArchMaterial({
    color: '#2E353B',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.84,
    washScale: 0.22,
    washStrength: 0.08,
    wetEdgeStrength: 0.16,
    paperBleed: 0.05,
  });
  const matMetalSilver = createWumenArchMaterial({
    color: '#C7CFD5',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.68,
    washScale: 0.20,
    washStrength: 0.08,
    wetEdgeStrength: 0.14,
    paperBleed: 0.18,
  });
  const matCurtainCream = createWumenArchMaterial({
    color: '#F2ECE0',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.40,
    washScale: 0.24,
    washStrength: 0.08,
    wetEdgeStrength: 0.10,
    paperBleed: 0.28,
  });
  const matSchoolDoorWood = createWumenArchMaterial({
    color: '#86533F',
    surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
    inkAffinity: 0.74,
    washScale: 0.18,
    washStrength: 0.13,
    wetEdgeStrength: 0.20,
    paperBleed: 0.15,
  });
  const matHoneyWood = createWumenArchMaterial({
    color: '#C89B66',
    surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
    inkAffinity: 0.66,
    washScale: 0.22,
    washStrength: 0.12,
    wetEdgeStrength: 0.18,
    paperBleed: 0.16,
  });
  const matFurnitureChestnut = createWumenArchMaterial({
    color: '#7F4938',
    surfaceType: ARCH_SURFACE.CHESTNUT_TIMBER,
    inkAffinity: 0.74,
    washScale: 0.20,
    washStrength: 0.14,
    wetEdgeStrength: 0.20,
    paperBleed: 0.15,
  });
  const matTranslucentGlass = createWumenTranslucentGlassMaterial({
    tint: '#A8C9D3',
    opacity: 0.24,
  });

  const winMats: SchoolWindowMats = {
    sillMat: matWhiteSill,
    frameMat: matAluminumCharcoal,
    railMat: matMetalSilver,
    curtainMat: matCurtainCream,
    glassMat: matTranslucentGlass,
  };

  // Minimalist blackboard (`秋日姑苏记`, SPEC A4!)
  const bbCanvas = document.createElement('canvas');
  bbCanvas.width = 512;
  bbCanvas.height = 256;
  const bbCtx = bbCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#2F4640';
  bbCtx.fillRect(0, 0, 512, 256);
  bbCtx.fillStyle = 'rgba(244, 240, 228, 0.86)';
  bbCtx.font = '500 32px "STKaiti", "KaiTi", serif';
  bbCtx.fillText('秋日姑苏记', 56, 78);
  bbCtx.font = '400 22px "STKaiti", "KaiTi", serif';
  bbCtx.fillStyle = 'rgba(238, 234, 222, 0.70)';
  bbCtx.fillText('一、秋光入泮 · 银杏落金', 56, 134);
  bbCtx.fillText('二、厚重大气 · 灵动雅致', 56, 178);
  const bbTex = new THREE.CanvasTexture(bbCanvas);
  bbTex.colorSpace = THREE.SRGBColorSpace;
  const matBlackboard = createWumenArchMaterial({
    color: '#FFFFFF',
    map: bbTex,
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.56,
    washScale: 0.25,
    washStrength: 0.04,
    wetEdgeStrength: 0.08,
    paperBleed: 0.04,
    vertexColors: false,
  });
  const matLampWarm = createWumenArchMaterial({
    color: '#F7D288',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.22,
    washScale: 0.2,
    washStrength: 0.06,
    wetEdgeStrength: 0.06,
    paperBleed: 0.24,
  });
  const matBookCover = createWumenArchMaterial({
    color: '#466470',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.56,
    washScale: 0.4,
    washStrength: 0.10,
    wetEdgeStrength: 0.14,
    paperBleed: 0.10,
  });
  const matGoldLeaf = createWumenArchMaterial({
    color: '#E5B644',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.24,
    washScale: 0.6,
    washStrength: 0.10,
    wetEdgeStrength: 0.10,
    paperBleed: 0.12,
  });

  const matTeacherRobeA = createWumenArchMaterial({ color: '#536D78', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.62, paperBleed: 0.16 });
  const matTeacherRobeB = createWumenArchMaterial({ color: '#8A6754', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.62, paperBleed: 0.16 });
  const matStudentTop = createWumenArchMaterial({ color: '#E8EEF0', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.58, paperBleed: 0.24 });
  const matStudentNavy = createWumenArchMaterial({ color: '#445869', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.62, paperBleed: 0.14 });
  const matHairInk = createWumenArchMaterial({ color: '#2F2C2A', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.68, paperBleed: 0.05 });
  const matPaperSkin = createWumenArchMaterial({ color: '#F0E2CC', surfaceType: ARCH_SURFACE.STANDARD, inkAffinity: 0.48, paperBleed: 0.26 });

  const humans: HumanFigureAnchor[] = [];

  // =========================================================================
  // 1. WEST DOUBLE-RETURN STAIRCASE (`1F -> Mid-Landing -> 180° return facing SOUTH onto 2F platform!`)
  // =========================================================================
  const stairStepsGroup = new THREE.Group();
  stairStepsGroup.name = 'WestDoubleReturnStaircase';
  for (let s = 0; s < 10; s++) {
    const step = makeSolidBox(2.2, 0.18, 0.34, matFloor, 0.88);
    step.position.set(30.4, 0.2 + s * 0.18, -9.6 - s * 0.34);
    stairStepsGroup.add(step);
  }
  const midLanding = makeSolidBox(5.2, 0.22, 2.2, matFloor, 0.86);
  midLanding.position.set(31.8, 1.85, -14.8);
  stairStepsGroup.add(midLanding);
  for (let s = 0; s < 9; s++) {
    const step = makeSolidBox(2.2, 0.18, 0.36, matFloor, 0.90);
    step.position.set(33.2, 2.0 + s * 0.18, -13.4 + s * 0.36);
    stairStepsGroup.add(step);
  }
  // Contemporary Suzhou silver-grey dual-bar metallic stairwell safety handrail
  const stTopRail = makeSolidBox(0.048, 0.048, 4.6, matMetalSilver, 0.95, 0.62);
  stTopRail.position.set(31.8, floorY + 1.02, -11.5);
  stairStepsGroup.add(stTopRail);
  const stMidRail = makeSolidBox(0.036, 0.036, 4.6, matMetalSilver, 0.93, 0.62);
  stMidRail.position.set(31.8, floorY + 0.66, -11.5);
  stairStepsGroup.add(stMidRail);
  const stLowCurb = makeSolidBox(0.14, 0.26, 4.6, matPlaster, 0.93, 0.56);
  stLowCurb.position.set(31.8, floorY + 0.18, -11.5);
  stairStepsGroup.add(stLowCurb);
  for (let bz = -13.6; bz <= -9.35; bz += 0.76) {
    const post = makeSolidBox(0.036, 0.78, 0.036, matMetalSilver, 0.93, 0.62);
    post.position.set(31.8, floorY + 0.64, bz);
    stairStepsGroup.add(post);
  }
  container.add(stairStepsGroup);

  // Stairwell 2F Outer North (`Z = -17.0`) & West (`X = 28.0`) Wall Assembly (`stairwellOuterWallGroup`)
  const stairwellOuterWallGroup = new THREE.Group();
  stairwellOuterWallGroup.name = 'Stairwell2F_OuterWallAssembly';
  {
    // North stairwell wall (`X ∈ [28.0 .. 38.0], Z = -16.88`) with 2 school bright windows
    const nSill = makeSolidBox(10.0, 0.95, 0.24, matPlaster, 0.93);
    nSill.position.set(33.0, floorY + 0.475, -16.88);
    stairwellOuterWallGroup.add(nSill);
    const nTop = makeSolidBox(10.0, 0.57, 0.24, matPlaster, 0.93);
    nTop.position.set(33.0, topY - 0.285, -16.88);
    stairwellOuterWallGroup.add(nTop);
    for (const [px, pw] of [[28.45, 0.90], [33.0, 1.30], [37.55, 0.90]] as const) {
      const pier = makeSolidBox(pw, roomH, 0.26, matPlaster, 0.95);
      pier.position.set(px, floorY + roomH * 0.5, -16.88);
      stairwellOuterWallGroup.add(pier);
    }
    stairwellOuterWallGroup.add(createOpenSchoolBrightWindowUnit('x', 30.6, -16.88, 3.4, floorY + 0.95, floorY + 2.65, 0.28, winMats));
    stairwellOuterWallGroup.add(createOpenSchoolBrightWindowUnit('x', 35.4, -16.88, 3.4, floorY + 0.95, floorY + 2.65, 0.28, winMats));

    // West stairwell wall (`X = 28.12, Z ∈ [-17.0 .. -5.85]`) with stairwell bright windows
    const wSill = makeSolidBox(0.24, 0.95, 11.15, matPlaster, 0.93);
    wSill.position.set(28.12, floorY + 0.475, -11.425);
    stairwellOuterWallGroup.add(wSill);
    const wTop = makeSolidBox(0.24, 0.57, 11.15, matPlaster, 0.93);
    wTop.position.set(28.12, topY - 0.285, -11.425);
    stairwellOuterWallGroup.add(wTop);
    for (const [pz, pd] of [[-16.2, 1.6], [-11.4, 1.4], [-6.65, 1.6]] as const) {
      const pier = makeSolidBox(0.24, roomH, pd, matPlaster, 0.95);
      pier.position.set(28.12, floorY + roomH * 0.5, pz);
      stairwellOuterWallGroup.add(pier);
    }
    stairwellOuterWallGroup.add(createOpenSchoolBrightWindowUnit('z', 28.12, -13.75, 3.3, floorY + 0.95, floorY + 2.65, 0.28, winMats));
    stairwellOuterWallGroup.add(createOpenSchoolBrightWindowUnit('z', 28.12, -9.05, 3.2, floorY + 0.95, floorY + 2.65, 0.28, winMats));
  }
  container.add(stairwellOuterWallGroup);

  // =========================================================================
  // 2. 2F SOUTH VERANDA CORRIDOR (`素白方柱 + 0.85m 素白实心半墙 + 0.30m 浅灰双横杆金属安全护栏`, SPEC §3.3.3 & §5.3!)
  //    Plumb-aligned 1:1 with `eastNorthCampusBuildings.ts` (`X = 38.15, 41.55, 44.95, 48.35`, `Z = -6.14m`)!
  // =========================================================================
  const corrFloor = makeSolidBox(20.4, 0.10, 3.10, matFloor, 0.94);
  corrFloor.position.set(38.2, floorY + 0.03, -7.52);
  container.add(corrFloor);

  const veranda2FSouthGuardGroup = new THREE.Group();
  veranda2FSouthGuardGroup.name = 'Veranda2F_SouthGuardCohesiveAssembly';
  {
    const vx0 = 38.00;
    const vx1 = 48.35;
    const vw = vx1 - vx0;
    const vcx = 0.5 * (vx0 + vx1);

    // 0.85m solid white masonry half-wall (`素白实心砌体半墙栏板`) + crisp white coping
    const halfWall = makeSolidBox(vw, 0.85, 0.18, matPlaster, 0.95, 0.56);
    halfWall.position.set(vcx, floorY + 0.425, -6.13);
    veranda2FSouthGuardGroup.add(halfWall);

    const coping = makeSolidBox(vw + 0.04, 0.045, 0.22, matWhiteSill, 0.97, 0.60);
    coping.position.set(vcx, floorY + 0.865, -6.13);
    veranda2FSouthGuardGroup.add(coping);

    // Upper 0.30m silver-grey dual-horizontal-bar metallic safety guardrail (`总高 1.15m`)
    const midBar = makeSolidBox(vw, 0.032, 0.038, matMetalSilver, 0.95, 0.62);
    midBar.position.set(vcx, floorY + 1.00, -6.13);
    veranda2FSouthGuardGroup.add(midBar);

    const topBar = makeSolidBox(vw, 0.038, 0.046, matMetalSilver, 0.96, 0.63);
    topBar.position.set(vcx, floorY + 1.15, -6.13);
    veranda2FSouthGuardGroup.add(topBar);

    for (let sx = 38.15; sx <= 48.36; sx += 1.70) {
      const stanchion = makeSolidBox(0.032, 0.30, 0.036, matMetalSilver, 0.94, 0.62);
      stanchion.position.set(sx, floorY + 1.015, -6.13);
      veranda2FSouthGuardGroup.add(stanchion);
    }

    // Plumb square white structural columns (`素白方柱` @ `X = 38.15, 41.55, 44.95, 48.35`) + upper white tie beam (`Y = 7.04m`)
    for (const px of [38.15, 41.55, 44.95, 48.35]) {
      const col = makeSolidBox(0.30, roomH, 0.30, matPlaster, 0.95, 0.57);
      col.position.set(px, floorY + roomH * 0.5, -6.14);
      veranda2FSouthGuardGroup.add(col);
    }
    const headerBeam = makeSolidBox(vw, 0.28, 0.30, matPlaster, 0.94, 0.56);
    headerBeam.position.set(vcx, floorY + roomH - 0.14, -6.14);
    veranda2FSouthGuardGroup.add(headerBeam);
  }
  container.add(veranda2FSouthGuardGroup);

  // =========================================================================
  // 3. STRAIGHT-AHEAD RIGHT-HAND TEACHERS' OFFICE (`X ∈ [28.0 .. 38.0m], Z ∈ [-5.85 .. +1.50m]`)
  // =========================================================================
  const officeFloor = makeSolidBox(9.8, 0.10, 7.3, matFloor, 0.93);
  officeFloor.position.set(33.0, floorY + 0.03, -2.18);
  container.add(officeFloor);

  // Permanent low `#EFE6D4` silk-capped perimeter floor curb (`0.12m` high) so cutaway edges always read as crisp architectural plans!
  for (const [cx, cz, cw, cd] of [
    [33.0, 1.38, 9.9, 0.24],
    [37.88, -2.18, 0.24, 7.3],
    [28.12, -2.18, 0.24, 7.3],
  ] as const) {
    const curb = makeSolidBox(cw, 0.12, cd, matSilkSectionCap, 0.95);
    curb.position.set(cx, floorY + 0.08, cz);
    container.add(curb);
  }

  // Office North Partition Wall (`Z = -5.85m`, with half-open door + observation glass + over-door transom at `X ∈ [32.25 .. 33.30]`)
  const offNorthW = makeSolidBox(4.25, roomH, 0.22, matPlaster, 0.91);
  offNorthW.position.set(30.125, floorY + roomH * 0.5, -5.85);
  container.add(offNorthW);
  const offNorthE = makeSolidBox(4.70, roomH, 0.22, matPlaster, 0.91);
  offNorthE.position.set(35.65, floorY + roomH * 0.5, -5.85);
  container.add(offNorthE);
  const offNorthTop = makeSolidBox(1.08, roomH - 2.65, 0.22, matPlaster, 0.91);
  offNorthTop.position.set(32.775, topY - (roomH - 2.65) * 0.5, -5.85);
  container.add(offNorthTop);

  const officeDoorBuilt = createSchoolDoorWithTransomAndVisionWindow(
    32.25,
    -5.85,
    floorY,
    1.05,
    matAluminumCharcoal,
    matSchoolDoorWood,
    matMetalSilver,
    matTranslucentGlass,
  );
  container.add(officeDoorBuilt.frameGroup);
  container.add(officeDoorBuilt.leafPivot);
  const officeDoorPivot = officeDoorBuilt.leafPivot;

  // Office South Exterior Wall Assembly (`Z = +1.38m`, hides cleanly as ONE unit when peeking north into office!)
  const officeSouthWallGroup = new THREE.Group();
  officeSouthWallGroup.name = 'Office2F_SouthWallCohesiveAssembly';
  {
    const sLow = makeSolidBox(10.0, 0.95, 0.24, matPlaster, 0.94);
    sLow.position.set(33.0, floorY + 0.475, 1.38);
    officeSouthWallGroup.add(sLow);
    const sTop = makeSolidBox(10.0, 0.57, 0.24, matPlaster, 0.94);
    sTop.position.set(33.0, topY - 0.285, 1.38);
    officeSouthWallGroup.add(sTop);
    for (const [px, pw] of [[28.5, 1.0], [33.0, 1.30], [37.5, 1.0]] as const) {
      const pier = makeSolidBox(pw, roomH, 0.26, matPlaster, 0.95);
      pier.position.set(px, floorY + roomH * 0.5, 1.38);
      officeSouthWallGroup.add(pier);
    }
    // Grey spandrel accent matching 1F & 3F
    for (const wx of [30.675, 35.325]) {
      const sp = makeSolidBox(2.85, roomH, 0.04, matSpandrelGrey, 0.90);
      sp.position.set(wx, floorY + roomH * 0.5, 1.50);
      officeSouthWallGroup.add(sp);
      officeSouthWallGroup.add(createOpenSchoolBrightWindowUnit('x', wx, 1.38, 2.65, floorY + 0.95, floorY + 2.65, 0.30, winMats));
    }
  }
  container.add(officeSouthWallGroup);

  // Office East Exterior Wall Assembly (`X = 37.88m`, overlooking Garden 1!)
  const officeEastWallGroup = new THREE.Group();
  officeEastWallGroup.name = 'Office2F_EastWallCohesiveAssembly';
  {
    const eLow = makeSolidBox(0.24, 0.95, 7.35, matPlaster, 0.94);
    eLow.position.set(37.88, floorY + 0.475, -2.18);
    officeEastWallGroup.add(eLow);
    const eTop = makeSolidBox(0.24, 0.57, 7.35, matPlaster, 0.94);
    eTop.position.set(37.88, topY - 0.285, -2.18);
    officeEastWallGroup.add(eTop);
    for (const [pz, pd] of [[-5.35, 1.0], [-2.18, 1.15], [1.0, 1.0]] as const) {
      const pier = makeSolidBox(0.26, roomH, pd, matPlaster, 0.95);
      pier.position.set(37.88, floorY + roomH * 0.5, pz);
      officeEastWallGroup.add(pier);
    }
    officeEastWallGroup.add(createOpenSchoolBrightWindowUnit('z', 37.88, -3.80, 2.10, floorY + 0.95, floorY + 2.65, 0.28, winMats));
    officeEastWallGroup.add(createOpenSchoolBrightWindowUnit('z', 37.88, -0.55, 2.10, floorY + 0.95, floorY + 2.65, 0.28, winMats));
  }
  container.add(officeEastWallGroup);

  // Office West Exterior Wall Assembly (`X = 28.12m`)
  const officeWestWallGroup = new THREE.Group();
  officeWestWallGroup.name = 'Office2F_WestWallCohesiveAssembly';
  {
    const wLow = makeSolidBox(0.24, 0.95, 7.35, matPlaster, 0.93);
    wLow.position.set(28.12, floorY + 0.475, -2.18);
    officeWestWallGroup.add(wLow);
    const wTop = makeSolidBox(0.24, 0.57, 7.35, matPlaster, 0.93);
    wTop.position.set(28.12, topY - 0.285, -2.18);
    officeWestWallGroup.add(wTop);
    for (const [pz, pd] of [[-4.85, 2.0], [0.5, 2.0]] as const) {
      const pier = makeSolidBox(0.26, roomH, pd, matPlaster, 0.95);
      pier.position.set(28.12, floorY + roomH * 0.5, pz);
      officeWestWallGroup.add(pier);
    }
    officeWestWallGroup.add(createOpenSchoolBrightWindowUnit('z', 28.12, -2.18, 3.35, floorY + 0.95, floorY + 2.65, 0.28, winMats));
  }
  container.add(officeWestWallGroup);

  // Office Indoor Furniture & 3 Wumen Calligraphic Teacher Figures (mounted inside `indoorDetailGroup`!)
  const officeDeskSpecs: Array<[number, number, number]> = [
    [30.5, -3.4, 0.15],
    [35.2, -3.1, -0.20],
    [32.8, -0.6, 0.0],
  ];
  officeDeskSpecs.forEach(([dx, dz, ry], idx) => {
    const cosR = Math.cos(ry);
    const sinR = Math.sin(ry);
    const placeOnDesk = (lx: number, lz: number): [number, number] => [
      dx + lx * cosR + lz * sinR,
      dz - lx * sinR + lz * cosR,
    ];

    const desk = makeSolidBox(1.65, 0.76, 0.82, matHoneyWood, 0.89);
    desk.position.set(dx, floorY + 0.42, dz);
    desk.rotation.y = ry;
    indoorDetailGroup.add(desk);

    const [lx, lz] = placeOnDesk(0.50, -0.18);
    const lampBase = makeSolidBox(0.14, 0.025, 0.14, matFurnitureChestnut, 0.90);
    lampBase.position.set(lx, floorY + 0.812, lz);
    lampBase.rotation.y = ry;
    indoorDetailGroup.add(lampBase);
    const lampStem = makeSolidBox(0.036, 0.18, 0.036, matFurnitureChestnut, 0.90);
    lampStem.position.set(lx, floorY + 0.90, lz);
    lampStem.rotation.y = ry;
    indoorDetailGroup.add(lampStem);
    const lamp = makeSolidBox(0.22, 0.18, 0.22, matLampWarm, 0.98);
    lamp.position.set(lx, floorY + 1.04, lz);
    lamp.rotation.y = ry;
    indoorDetailGroup.add(lamp);

    const [sx, sz] = placeOnDesk(-0.22, 0.04);
    const stack = makeSolidBox(0.32, 0.08, 0.24, matBookCover, 0.92);
    stack.position.set(sx, floorY + 0.84, sz);
    stack.rotation.y = ry;
    indoorDetailGroup.add(stack);

    const [fx, fz] = placeOnDesk(0.0, 0.56);
    const fig = createWumenFigure(
      idx % 2 === 0 ? matTeacherRobeA : matTeacherRobeB,
      matStudentNavy,
      matHairInk,
      matPaperSkin,
      true,
      1.02,
    );
    fig.position.set(fx, floorY + 0.08, fz);
    fig.rotation.y = Math.PI + ry;
    indoorDetailGroup.add(fig);
    humans.push({ group: fig, position: new THREE.Vector3(fx, floorY + 0.9, fz), radius: 0.55, role: 'office_teacher' });
  });

  const officeShelf = makeSolidBox(0.42, 2.20, 2.5, matFurnitureChestnut, 0.85);
  officeShelf.position.set(28.58, floorY + 1.15, -4.2);
  indoorDetailGroup.add(officeShelf);

  // =========================================================================
  // 4. LEFT-TURN EAST FIRST-ON-LEFT 6TH-GRADE CLASSROOM (`X ∈ [38.0 .. 47.0m], Z ∈ [-16.2 .. -9.0m]`, `9.0m × 7.2m × 3.22m`)
  //    EQUIPPED WITH COMPLETE FRONT & BACK DUAL DOORS + 2 SOUTH CORRIDOR BRIGHT WINDOWS + 3 NORTH DAYLIGHT BRIGHT WINDOWS!
  // =========================================================================
  const clsFloor = makeSolidBox(9.2, 0.10, 7.6, matFloor, 0.93);
  clsFloor.position.set(42.5, floorY + 0.03, -12.6);
  container.add(clsFloor);

  // Permanent `#EFE6D4` low floor-plan curb along classroom South & North wall lines
  for (const [cx, cz, cw, cd] of [
    [42.6, -9.0, 6.1, 0.20],
    [42.5, -16.55, 9.0, 0.68],
  ] as const) {
    const curb = makeSolidBox(cw, 0.10, cd, matSilkSectionCap, 0.95);
    curb.position.set(cx, floorY + 0.06, cz);
    container.add(curb);
  }

  // 4A. West Teaching Wall (`X = 38.0m`) + Minimalist Blackboard (`秋日姑苏记`, SPEC A4!)
  const classroomWestWallGroup = new THREE.Group();
  classroomWestWallGroup.name = 'Classroom2F_WestBlackboardWallAssembly';
  {
    const clsWest = makeSolidBox(0.22, roomH, 7.45, matPlaster, 0.91);
    clsWest.position.set(38.0, floorY + roomH * 0.5, -12.6);
    classroomWestWallGroup.add(clsWest);

    const bbFrame = makeSolidBox(0.09, 1.38, 3.96, matAluminumCharcoal, 0.86);
    bbFrame.position.set(38.13, floorY + 1.66, -12.6);
    classroomWestWallGroup.add(bbFrame);

    const chalkTray = makeSolidBox(0.14, 0.05, 4.02, matMetalSilver, 0.94);
    chalkTray.position.set(38.16, floorY + 0.96, -12.6);
    classroomWestWallGroup.add(chalkTray);

    const blackboard = new THREE.Mesh(new THREE.PlaneGeometry(3.82, 1.26), matBlackboard);
    blackboard.position.set(38.182, floorY + 1.66, -12.6);
    blackboard.rotation.y = Math.PI * 0.5;
    classroomWestWallGroup.add(blackboard);
  }
  container.add(classroomWestWallGroup);

  // 4B. East Partition Wall (`X = 47.0m`, dividing adjacent blank classroom)
  const classroomEastWallGroup = new THREE.Group();
  classroomEastWallGroup.name = 'Classroom2F_EastWallAssembly';
  {
    const clsEast = makeSolidBox(0.22, roomH, 7.45, matPlaster, 0.90);
    clsEast.position.set(47.0, floorY + roomH * 0.5, -12.6);
    classroomEastWallGroup.add(clsEast);
  }
  container.add(classroomEastWallGroup);

  // 4C. SOUTH CORRIDOR PARTITION WALL (`Z = -9.0m`, SPEC §3.3.4):
  //   - Front Door (`前门`, `X ∈ [38.55 .. 39.55m]`, gently open, with observation glass & over-door transom!) — Category 3 (100% permanent!)
  //   - Back Door (`后门`, `X ∈ [45.65 .. 46.65m]`, naturally closed, with observation glass & over-door transom!) — Category 3 (100% permanent!)
  //   - South Corridor Bright Window A (`X ∈ [39.68 .. 42.24m]`) & Window B (`X ∈ [42.96 .. 45.52m]`) — Category 3 (100% permanent!)
  //   - Solid Plaster Wall Infill (`classroomSouthInfillGroup`: west pier, central `0.60m` pier @ `X = 42.60m`, east pier, `0.95m` sill wall, top lintel)
  const frontDoorBuilt = createSchoolDoorWithTransomAndVisionWindow(
    38.55,
    -9.0,
    floorY,
    1.00,
    matAluminumCharcoal,
    matSchoolDoorWood,
    matMetalSilver,
    matTranslucentGlass,
  );
  container.add(frontDoorBuilt.frameGroup);
  container.add(frontDoorBuilt.leafPivot);
  const classroomDoorPivot = frontDoorBuilt.leafPivot;

  const backDoorBuilt = createSchoolDoorWithTransomAndVisionWindow(
    45.65,
    -9.0,
    floorY,
    1.00,
    matAluminumCharcoal,
    matSchoolDoorWood,
    matMetalSilver,
    matTranslucentGlass,
  );
  container.add(backDoorBuilt.frameGroup);
  container.add(backDoorBuilt.leafPivot);

  // Two complete South Corridor Bright Windows (`上三格亮子 + 下三扇推拉透明玻璃`) flanking the central `0.60m` pier (`X = 42.60m`)!
  container.add(createOpenSchoolBrightWindowUnit('x', 40.96, -9.0, 2.52, floorY + 0.95, floorY + 2.65, 0.28, winMats, true));
  container.add(createOpenSchoolBrightWindowUnit('x', 44.24, -9.0, 2.52, floorY + 0.95, floorY + 2.65, 0.28, winMats, true));

  const classroomSouthInfillGroup = new THREE.Group();
  classroomSouthInfillGroup.name = 'Classroom2F_SouthWallInfillAssembly';
  {
    // West pier (`38.00 .. 38.55`), central `0.60m` pier (`42.22 .. 42.98` centered at `42.60`), jamb margins & east pier (`46.65 .. 47.00`)
    for (const [px, pw] of [
      [38.275, 0.55],
      [39.625, 0.15],
      [42.60, 0.76],
      [45.575, 0.15],
      [46.825, 0.35],
    ] as const) {
      const pier = makeSolidBox(pw, roomH, 0.22, matPlaster, 0.93);
      pier.position.set(px, floorY + roomH * 0.5, -9.0);
      classroomSouthInfillGroup.add(pier);
    }
    // 0.95m high white window-sill wall between front & back doors (`X ∈ [39.55 .. 45.65]`)
    const sillWall = makeSolidBox(6.10, 0.95, 0.22, matPlaster, 0.93);
    sillWall.position.set(42.60, floorY + 0.475, -9.0);
    classroomSouthInfillGroup.add(sillWall);

    // Continuous top lintel above doors & corridor windows (`Y ∈ [6.61 .. 7.18m]`)
    const topLintel = makeSolidBox(9.00, roomH - 2.65, 0.22, matPlaster, 0.92);
    topLintel.position.set(42.50, topY - (roomH - 2.65) * 0.5, -9.0);
    classroomSouthInfillGroup.add(topLintel);
  }
  container.add(classroomSouthInfillGroup);

  // 4D. NORTH DAYLIGHT EXTERIOR WALL (`Z = -16.2m` inner face -> `-17.0m` outer structural face, SPEC §3.3.4):
  //   - THREE evenly spaced complete North Daylight Bright Windows (`北窗1 / 北窗2 / 北窗3`, `上三格亮子 + 下三扇推拉透明玻璃`)
  //     looking straight out onto Garden 2's twin oval bluestone planters & Building 3's Suzhou roofs!
  const northWinSpecs: ReadonlyArray<readonly [number, number]> = [
    [39.58, 2.46], // 北窗1: X ∈ [38.35 .. 40.81]
    [42.50, 2.52], // 北窗2: X ∈ [41.24 .. 43.76]
    [45.42, 2.46], // 北窗3: X ∈ [44.19 .. 46.65]
  ];
  for (const [nwx, nww] of northWinSpecs) {
    // Deep white interior-to-exterior window sill slab bridging `Z ∈ [-17.06 .. -16.12m]` (0.94m deep!)
    container.add(createOpenSchoolBrightWindowUnit('x', nwx, -16.56, nww, floorY + 0.95, floorY + 2.65, 0.96, winMats, true));
  }

  const classroomNorthInfillGroup = new THREE.Group();
  classroomNorthInfillGroup.name = 'Classroom2F_NorthWallInfillAssembly';
  {
    // 4 deep white structural piers (`Z ∈ [-17.02 .. -16.18]`, depth `0.84m`) aligning inner `-16.2m` flush to outer `-17.0m`!
    for (const [px, pw] of [
      [38.175, 0.35],
      [41.025, 0.43],
      [43.975, 0.43],
      [46.825, 0.35],
    ] as const) {
      const pier = makeSolidBox(pw, roomH, 0.84, matPlaster, 0.94);
      pier.position.set(px, floorY + roomH * 0.5, -16.60);
      classroomNorthInfillGroup.add(pier);
    }
    // Deep north sill wall (`Y ∈ [3.96 .. 4.91m]`) + upper lintel (`Y ∈ [6.61 .. 7.18m]`) + exterior grey spandrel accent
    const nSill = makeSolidBox(9.00, 0.95, 0.82, matPlaster, 0.93);
    nSill.position.set(42.50, floorY + 0.475, -16.60);
    classroomNorthInfillGroup.add(nSill);

    const nTop = makeSolidBox(9.00, roomH - 2.65, 0.82, matPlaster, 0.93);
    nTop.position.set(42.50, topY - (roomH - 2.65) * 0.5, -16.60);
    classroomNorthInfillGroup.add(nTop);

    const extGreySpandrel = makeSolidBox(2.60, 0.92, 0.04, matSpandrelGrey, 0.90);
    extGreySpandrel.position.set(42.50, floorY + 0.46, -17.02);
    classroomNorthInfillGroup.add(extGreySpandrel);
  }
  container.add(classroomNorthInfillGroup);

  // =========================================================================
  // 5. HORIZONTAL `#EFE6D4` ANTIQUE-SILK SECTION CAPS (`Y = 7.184m`, SPEC §5.3 Category 4!)
  //    Each wall's `#EFE6D4` horizontal pochè cap strip is parented to its own wall assembly so standing
  //    walls display razor-clean `#EFE6D4` cut tops while retreated foreground walls never leave a floating bar!
  // =========================================================================
  const sectionCapMeshes: THREE.Object3D[] = [];
  const attachWallCap = (parentGrp: THREE.Group, cx: number, cz: number, cw: number, cd: number) => {
    const strip = makeSolidBox(cw, 0.026, cd, matSilkSectionCap, 0.98, 0.52, false);
    strip.position.set(cx, topY + 0.004, cz);
    strip.visible = false;
    parentGrp.add(strip);
    sectionCapMeshes.push(strip);
  };

  attachWallCap(classroomNorthInfillGroup, 42.50, -16.60, 9.04, 0.86);
  attachWallCap(classroomSouthInfillGroup, 42.50, -9.00, 9.04, 0.25);
  attachWallCap(classroomWestWallGroup, 38.00, -12.60, 0.25, 7.45);
  attachWallCap(classroomEastWallGroup, 47.00, -12.60, 0.25, 7.45);
  attachWallCap(stairwellOuterWallGroup, 33.00, -16.88, 10.04, 0.28);
  attachWallCap(stairwellOuterWallGroup, 28.12, -11.42, 0.28, 11.20);
  attachWallCap(officeWestWallGroup, 28.12, -2.18, 0.28, 7.40);
  attachWallCap(officeSouthWallGroup, 33.00, 1.38, 10.04, 0.28);
  attachWallCap(officeEastWallGroup, 37.88, -2.18, 0.28, 7.40);
  attachWallCap(veranda2FSouthGuardGroup, 43.18, -6.14, 10.36, 0.32);
  // Permanent standing partitions & East adjacent blank classrooms pochè lid
  attachWallCap(container, 33.00, -5.85, 9.90, 0.25);
  attachWallCap(container, 60.75, -13.00, 27.54, 8.04);
  attachWallCap(container, 61.40, -6.14, 26.25, 0.32);

  // =========================================================================
  // 6. CLASSROOM PODIUM, LECTURING TEACHER, STUDENT DESKS & UNIQUE 10,000x BOOK DESK (SPEC A4!)
  // =========================================================================
  const podiumStep = makeSolidBox(1.30, 0.16, 3.3, matHoneyWood, 0.90);
  podiumStep.position.set(38.82, floorY + 0.13, -12.6);
  indoorDetailGroup.add(podiumStep);

  const lectern = makeSolidBox(0.66, 0.96, 1.10, matFurnitureChestnut, 0.88);
  lectern.position.set(39.38, floorY + 0.65, -12.6);
  indoorDetailGroup.add(lectern);

  const chalkBox = makeSolidBox(0.14, 0.06, 0.18, matPlaster, 0.96);
  chalkBox.position.set(39.42, floorY + 1.16, -12.92);
  indoorDetailGroup.add(chalkBox);

  const lessonBook = makeSolidBox(0.24, 0.025, 0.32, matBookCover, 0.94);
  lessonBook.position.set(39.36, floorY + 1.145, -12.48);
  indoorDetailGroup.add(lessonBook);

  // Strictly ONE lecturing teacher beside south wing of lectern so `秋日姑苏记` chalk lines remain 100% unobstructed!
  const lecturingTeacher = createWumenFigure(matTeacherRobeA, matStudentNavy, matHairInk, matPaperSkin, false, 1.05);
  lecturingTeacher.position.set(38.90, floorY + 0.21, -11.08);
  lecturingTeacher.rotation.y = Math.PI * 0.62;
  indoorDetailGroup.add(lecturingTeacher);
  humans.push({
    group: lecturingTeacher,
    position: new THREE.Vector3(38.90, floorY + 1.1, -11.08),
    radius: 0.55,
    role: 'lecturing_teacher',
  });

  // Student Desk Array — leaving rear aisle (`X ∈ [45.60 .. 46.85]`) cleanly open for the Back Door (`后门`)!
  const [tdX, , tdZ] = topo.target_desk_pos_m; // [43.2, 3.6, -11.2]
  const deskTopY = floorY + 0.76; // 4.72m
  const deskRowsX = [41.1, 43.2, 44.95];
  const deskColsZ = [-14.7, -13.05, -11.2, -9.95];

  for (const dx of deskRowsX) {
    for (const dz of deskColsZ) {
      const isTargetDesk = Math.abs(dx - tdX) < 0.25 && Math.abs(dz - tdZ) < 0.25;
      const top = makeSolidBox(0.66, 0.045, 0.90, matHoneyWood, 0.94);
      top.position.set(dx, deskTopY - 0.02, dz);
      indoorDetailGroup.add(top);

      const apron = makeSolidBox(0.56, 0.14, 0.80, matFurnitureChestnut, 0.88);
      apron.position.set(dx, deskTopY - 0.11, dz);
      indoorDetailGroup.add(apron);

      for (const lx of [-0.27, 0.27]) {
        for (const lz of [-0.37, 0.37]) {
          const leg = makeSolidBox(0.044, 0.70, 0.044, matFurnitureChestnut, 0.85);
          leg.position.set(dx + lx, floorY + 0.38, dz + lz);
          indoorDetailGroup.add(leg);
        }
      }
      const chair = makeSolidBox(0.35, 0.42, 0.37, matHoneyWood, 0.88);
      chair.position.set(dx + 0.50, floorY + 0.24, dz);
      indoorDetailGroup.add(chair);

      if (!isTargetDesk) {
        const student = createWumenFigure(matStudentTop, matStudentNavy, matHairInk, matPaperSkin, true, 0.86);
        student.position.set(dx + 0.48, floorY + 0.06, dz);
        student.rotation.y = -Math.PI * 0.5;
        indoorDetailGroup.add(student);
        humans.push({
          group: student,
          position: new THREE.Vector3(dx + 0.48, floorY + 0.82, dz),
          radius: 0.55,
          role: 'student',
        });
      }
    }
  }

  // =========================================================================
  // 7. THE UNIQUE 10,000x MACRO BOOK + PEN + GOLDEN GINKGO BOOKMARK (SPEC A4 & §5.1 LOD 3/4!)
  // =========================================================================
  const bookMicroEngine = new DynamicBookMicroEngine(2048);
  const bookGroup = new THREE.Group();
  bookGroup.name = 'TargetDesk_10000x_Book';
  bookGroup.position.set(tdX, deskTopY + 0.004, tdZ);
  bookGroup.rotation.y = Math.PI * 0.5;

  const bookCover = makeSolidBox(0.372, 0.008, 0.262, matBookCover, 0.90);
  bookCover.position.y = 0.004;
  bookGroup.add(bookCover);

  const pageStack = makeSolidBox(0.358, 0.012, 0.248, matPlaster, 0.94);
  pageStack.position.y = 0.012;
  bookGroup.add(pageStack);

  const archedSpreadGeom = buildArchedBookPageGeometry(0.36, 0.25);
  const archedSpreadMesh = new THREE.Mesh(archedSpreadGeom, bookMicroEngine.material);
  archedSpreadMesh.position.y = 0.017;
  archedSpreadMesh.name = 'BookPage_10000x_VectorMesh';
  bookGroup.add(archedSpreadMesh);

  const pen = new THREE.Mesh(
    paintUniformMeta(new THREE.CylinderGeometry(0.0055, 0.0042, 0.145, 10), 0.90, 0.62, nextPid()),
    matFurnitureChestnut,
  );
  pen.rotation.set(Math.PI * 0.5, 0.0, 0.26);
  pen.position.set(0.22, 0.009, -0.02);
  bookGroup.add(pen);

  const bmark = new THREE.Mesh(
    paintUniformMeta(new THREE.CircleGeometry(0.032, 10, 0, Math.PI * 0.72), 0.95, 0.55, nextPid()),
    matGoldLeaf,
  );
  bmark.rotation.set(-Math.PI * 0.5, 0.0, -0.4);
  bmark.position.set(0.14, 0.036, -0.105);
  bookGroup.add(bmark);

  indoorDetailGroup.add(bookGroup);

  const sunPatchMat = createWumenArchMaterial({
    color: '#F6DF9F',
    surfaceType: ARCH_SURFACE.STANDARD,
    inkAffinity: 0.0,
    washScale: 0.5,
    washStrength: 0.05,
    wetEdgeStrength: 0.04,
    paperBleed: 0.35,
  });
  const sunPatch = makeSolidBox(0.60, 0.002, 0.82, sunPatchMat, 1.0, 0.5, false);
  sunPatch.position.set(tdX, deskTopY + 0.003, tdZ);
  indoorDetailGroup.add(sunPatch);

  // Courtyard welcoming teacher under Lingxing Covered Corridor (Interaction #01: 晨光问礼)
  const corridorTeacher = createWumenFigure(matTeacherRobeB, matStudentNavy, matHairInk, matPaperSkin, false, 1.05);
  corridorTeacher.position.set(17.2, 0.16, 47.8);
  corridorTeacher.rotation.y = -Math.PI * 0.65;
  scene.add(corridorTeacher);
  humans.push({
    group: corridorTeacher,
    position: new THREE.Vector3(17.2, 1.0, 47.8),
    radius: 0.55,
    role: 'corridor_teacher',
  });

  scene.add(root);

  root.updateMatrixWorld(true);
  const bookWorldCenter = new THREE.Vector3(0.068, 0.031, 0.027);
  bookGroup.localToWorld(bookWorldCenter);
  const bookDeskOrigin = new THREE.Vector3(0, 0, 0);
  bookGroup.localToWorld(bookDeskOrigin);

  let targetOfficeOpen = 0.28;
  let curOfficeOpen = 0.28;
  let targetClassOpen = 0.24;
  let curClassOpen = 0.24;

  const setOfficeDoorOpen = (f: number) => {
    targetOfficeOpen = THREE.MathUtils.clamp(f, 0, 1);
  };
  const setClassroomDoorOpen = (f: number) => {
    targetClassOpen = THREE.MathUtils.clamp(f, 0, 1);
  };
  const setDetailVisible = (visible: boolean) => {
    indoorDetailGroup.visible = visible;
  };
  const setSectionCap2FVisible = (visible: boolean) => {
    for (let i = 0; i < sectionCapMeshes.length; i++) {
      sectionCapMeshes[i].visible = visible;
    }
  };
  const setEnvelopeState = (st: CohesiveEnvelopeState) => {
    veranda2FSouthGuardGroup.visible = st.southVerandaGuard;
    classroomSouthInfillGroup.visible = st.classroomSouthInfill;
    classroomNorthInfillGroup.visible = st.classroomNorthInfill;
    classroomEastWallGroup.visible = st.classroomEastWall;
    classroomWestWallGroup.visible = st.classroomWestWall;
    officeSouthWallGroup.visible = st.officeSouthWall;
    officeEastWallGroup.visible = st.officeEastWall;
    officeWestWallGroup.visible = st.officeWestWall;
    stairwellOuterWallGroup.visible = st.stairwellOuterWall;
  };

  const update = (elapsedTime: number) => {
    curOfficeOpen += (targetOfficeOpen - curOfficeOpen) * 0.08;
    curClassOpen += (targetClassOpen - curClassOpen) * 0.08;
    officeDoorPivot.rotation.y = -curOfficeOpen * Math.PI * 0.52;
    classroomDoorPivot.rotation.y = curClassOpen * Math.PI * 0.52;

    for (let i = 0; i < humans.length; i++) {
      const h = humans[i];
      h.group.scale.y = 1.0 + Math.sin(elapsedTime * 1.4 + i * 1.1) * 0.008;
    }
  };
  update(0);

  return {
    root,
    bookMicroEngine,
    bookWorldCenter,
    bookDeskOrigin,
    officeDoorPivot,
    classroomDoorPivot,
    humans,
    setOfficeDoorOpen,
    setClassroomDoorOpen,
    setDetailVisible,
    setSectionCap2FVisible,
    setEnvelopeState,
    update,
  };
}
