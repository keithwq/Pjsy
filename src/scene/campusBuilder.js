import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  enhanceModelMaterials,
  createPlaqueMesh,
  createExhibitionBoardMesh,
  createCulturalArtworkMesh,
  createWallClockMesh,
  createDynamicLedMesh,
  getContactShadowTexture,
} from '../materials/pbrMaterials.js';
import {
  INTERACTIVE_SEATS,
  PODIUMS,
  EBIKE_PARKING_SLOTS,
  setActiveEbikeCollisionCount,
  sampleGroundFast,
} from '../world/campusRegistry.js';

export function findGroupNode(root, groupPath) {
  const parts = groupPath.split('/');
  const tail = parts[parts.length - 1];
  const underscored = groupPath.replace(/\//g, '__');
  const stripped = groupPath.replace(/\//g, '');
  let found = null;
  root.traverse((obj) => {
    if (found) return;
    if (
      obj.name === groupPath ||
      obj.name === underscored ||
      obj.name === stripped ||
      obj.name === tail ||
      obj.name.endsWith(`/${tail}`) ||
      obj.name.endsWith(`__${tail}`)
    ) {
      found = obj;
    }
  });
  return found;
}

function createChineseFlag() {
  const w = 2.4;
  const h = 1.6;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#de2910';
  ctx.fillRect(0, 0, 480, 320);

  function drawStar(cx, cy, r, rotDeg) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 72 - 90) * (Math.PI / 180);
      const a2 = (i * 72 - 54) * (Math.PI / 180);
      ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
      ctx.lineTo(Math.cos(a2) * r * 0.382, Math.sin(a2) * r * 0.382);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffde00';
    ctx.fill();
    ctx.restore();
  }

  drawStar(80, 80, 45, 0);
  drawStar(160, 32, 14, 22);
  drawStar(192, 64, 14, 45);
  drawStar(192, 112, 14, 0);
  drawStar(160, 144, 14, -22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(w, h, 18, 8);
  geo.translate(w / 2, 0, 0);
  const basePos = new Float32Array(geo.attributes.position.array);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  return {
    mesh,
    update(elapsed) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = basePos[i * 3];
        const by = basePos[i * 3 + 1];
        const u = bx / w;
        const wave = Math.sin(u * 5.2 - elapsed * 4.5) * 0.14 * u + Math.sin(u * 9.0 + by * 2.0 - elapsed * 6.0) * 0.04 * u;
        pos.setZ(i, wave);
        pos.setY(i, by - 0.06 * u * u);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

const GINKGO_LOCATIONS = [
  [-20.5, -10.5, 1.08, 0.3],
  [20.5, -10.5, 1.05, 1.9],
  [-21.0, -21.5, 1.12, 2.7],
  [21.0, -21.5, 1.10, 4.1],
  [-20.5, -31.0, 0.98, 5.2],
  [20.5, -31.0, 1.02, 0.8],
  [-13.5, -35.5, 0.95, 2.1],
  [13.5, -35.5, 0.96, 3.6],
  [-14.5, 12.5, 1.04, 1.4],
  [14.5, 12.5, 1.06, 4.5],
  [-16.0, 23.5, 0.94, 0.7],
  [18.8, 24.5, 0.98, 3.1],
  [-24.0, 28.0, 1.00, 2.3],
  [24.0, 28.0, 1.02, 5.0],
  [-18.0, 41.5, 0.92, 1.1],
  [18.0, 41.5, 0.95, 3.9],
  [-45.0, 18.0, 0.96, 2.8],
  [45.0, 18.0, 0.94, 0.4],
];

const EBIKE_PAINT_PALETTE = [
  0xf2eee4, // 米白
  0x488dae, // 湖蓝
  0x2c3038, // 雅黑
  0x91312c, // 暗红
  0x6b8f74, // 豆绿
  0xa4aab2, // 银灰
];

export const LANDMARK_META = [
  {
    id: 'dacheng_hall',
    name: '长洲县学大成殿（可步入室内）',
    era: 'both',
    position: [0, 5.0, -18.0],
    subtitle: '苏州市文物保护单位 · 明嘉靖迁建今址 · 清光绪八年重修',
    description: '面阔七间（约32米）、重檐歇山顶苏式青黑黛瓦。正门敞开，明代为「先师庙 / 至圣先师孔子神位」，当代为苏州平江校史馆。',
  },
  {
    id: 'panchi_bridge',
    name: '泮池与泮桥',
    era: 'both',
    position: [0, 1.8, 14.5],
    subtitle: '半月形学海 · “入泮”礼仪地标',
    description: '明代生员“入泮”入学需跨过泮桥行礼，今日师生上下学往来其上，池中锦鲤悠游、银杏浮波。',
  },
  {
    id: 'lingxing_gate',
    name: '棂星门 & 万仞宫墙',
    era: 'ancient',
    position: [0, 4.5, 37.0],
    subtitle: '明 · 长洲县学中轴仪门',
    description: '明嘉靖二十年(1541)迁建福宁万寿寺旧址后形成的礼仪中轴：万仞宫墙照壁在前，四柱三间石坊棂星门矗立其北。',
  },
  {
    id: 'mingluntang',
    name: '明伦堂（可步入室内）',
    era: 'ancient',
    position: [0, 4.5, -48.5],
    subtitle: '明 · 长洲县学讲学正堂（含洪武卧碑）',
    description: '悬山青瓦、粉墙马头墙规制。堂内设韩训导讲坛与十二张书案，东壁恭立「明太祖洪武卧碑」。',
  },
  {
    id: 'modern_wings',
    name: '平江书院 & 长元学斋（可入内）',
    era: 'modern',
    position: [31, 6.0, -11.0],
    subtitle: '今 · 苏州市平江实验学校东西两翼',
    description: '东翼一楼为平江书院阅览大厅，西翼一楼为长元学斋智慧教室；09:00 上课全员入室，可入座或接管教师授课。',
  },
  {
    id: 'sports_field',
    name: '行健空间 · 操场与升旗台',
    era: 'modern',
    position: [0, 3.0, -49.0],
    subtitle: '今 · 现代校园运动场地',
    description: '配有塑胶跑道、足球绿茵场、蓝绿标准篮球场及白玉兰升旗台。大课间热火朝天，上课时间全员回班彻底清空。',
  },
];

/**
 * Instantiates all 18 Ancient Ginkgo Trees using ONLY 3 InstancedMeshes (trunk, canopy, tree_ring)
 * + 2 InstancedMeshes for contact shadows & fallen golden leaf carpet (5 Draw Calls for all 18 trees!).
 */
function buildInstancedGinkgoGrove(parent, ginkgoRoot) {
  ginkgoRoot.updateMatrixWorld(true);
  const trunkNode = findGroupNode(ginkgoRoot, 'ginkgo/trunk');
  const canopyNode = findGroupNode(ginkgoRoot, 'ginkgo/canopy');
  const ringNode = findGroupNode(ginkgoRoot, 'ginkgo/tree_ring');

  const count = GINKGO_LOCATIONS.length;
  const dummy = new THREE.Object3D();

  function makeInstFromNode(node, { castShadow = true, receiveShadow = true, scaleMult = 1.0 } = {}) {
    if (!node) return null;
    let mesh = node.isMesh ? node : null;
    if (!mesh) {
      node.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
    }
    if (!mesh) return null;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const inst = new THREE.InstancedMesh(geo, mesh.material, count);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    GINKGO_LOCATIONS.forEach(([gx, gz, sc, ry], i) => {
      dummy.position.set(gx, 0, gz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(sc * scaleMult);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
    return inst;
  }

  const trunkInst = makeInstFromNode(trunkNode, { castShadow: true, receiveShadow: true });
  const canopyInst = makeInstFromNode(canopyNode, { castShadow: true, receiveShadow: false });
  if (canopyInst && canopyInst.material) {
    canopyInst.material = canopyInst.material.clone();
  }
  const ringInst = makeInstFromNode(ringNode, { castShadow: false, receiveShadow: true });

  // Ground soft contact shadows (1 InstancedMesh)
  const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowInst = new THREE.InstancedMesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
    count
  );
  GINKGO_LOCATIONS.forEach(([gx, gz, sc], i) => {
    dummy.position.set(gx, 0.028, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  });
  parent.add(shadowInst);

  // Fallen golden leaf scatter carpet (1 InstancedMesh)
  const carpetGeo = new THREE.CircleGeometry(0.14, 5);
  carpetGeo.rotateX(-Math.PI / 2);
  const carpetInst = new THREE.InstancedMesh(
    carpetGeo,
    new THREE.MeshStandardMaterial({ color: 0xdca420, roughness: 0.85 }),
    count * 18
  );
  let cIdx = 0;
  GINKGO_LOCATIONS.forEach(([gx, gz], tIdx) => {
    for (let k = 0; k < 18; k++) {
      const a = k * 2.3999 + tIdx;
      const r = 1.45 + ((k * 19) % 12) * 0.18;
      dummy.position.set(gx + Math.cos(a) * r, 0.032, gz + Math.sin(a) * r);
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(0.75 + (k % 4) * 0.22);
      dummy.updateMatrix();
      carpetInst.setMatrixAt(cIdx++, dummy.matrix);
    }
  });
  parent.add(carpetInst);

  const SEASON_CANOPY_TINTS = {
    spring: 0x6ca848,
    summer: 0x3b7d34,
    autumn: 0xffffff,
    winter: 0x9b8248,
  };

  return {
    trunkInst,
    canopyInst,
    ringInst,
    setEra(era) {
      if (ringInst) ringInst.visible = era === 'modern';
    },
    setSeason(season = 'autumn') {
      if (canopyInst?.material?.color) {
        canopyInst.material.color.setHex(SEASON_CANOPY_TINTS[season] ?? 0xffffff);
      }
      carpetInst.visible = season === 'autumn' || season === 'winter';
    },
  };
}

/**
 * Instantiates up to 24 Chinese commuter e-bikes along Ganjiang East Road pickup bays
 * in just a handful of InstancedMesh draw calls (0 overhead outside arrival/dismissal!).
 */
function buildInstancedEbikes(parent, ebikeRoot) {
  ebikeRoot.updateMatrixWorld(true);
  const maxCount = EBIKE_PARKING_SLOTS.length;
  const instList = [];
  const dummy = new THREE.Object3D();

  ebikeRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const isPaintBody = (mat?.name || '').toLowerCase().includes('ebike_body');
    const isHelmet = (mat?.name || '').toLowerCase().includes('ebike_helmet');
    const inst = new THREE.InstancedMesh(geo, mat, maxCount);
    inst.castShadow = false;
    inst.receiveShadow = true;

    EBIKE_PARKING_SLOTS.forEach(([ex, ez, ry], i) => {
      dummy.position.set(ex, 0.02, ez);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (isPaintBody) {
        inst.setColorAt(i, new THREE.Color(EBIKE_PAINT_PALETTE[i % EBIKE_PAINT_PALETTE.length]));
      } else if (isHelmet) {
        inst.setColorAt(i, new THREE.Color([0xe8b82c, 0x3b82b8, 0xd45248, 0xf0ece2][i % 4]));
      }
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.count = 0;
    inst.visible = false;
    parent.add(inst);
    instList.push(inst);
  });

  // Soft contact shadows under parked e-bikes (1 InstancedMesh)
  const shGeo = new THREE.PlaneGeometry(1.1, 1.85);
  shGeo.rotateX(-Math.PI / 2);
  const shInst = new THREE.InstancedMesh(
    shGeo,
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.45, depthWrite: false }),
    maxCount
  );
  EBIKE_PARKING_SLOTS.forEach(([ex, ez, ry], i) => {
    dummy.position.set(ex, 0.022, ez);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    shInst.setMatrixAt(i, dummy.matrix);
  });
  shInst.count = 0;
  shInst.visible = false;
  parent.add(shInst);
  instList.push(shInst);

  return {
    setVisibleCount(n) {
      const clamped = Math.max(0, Math.min(maxCount, Math.round(n)));
      for (const inst of instList) {
        inst.count = clamped;
        inst.visible = clamped > 0;
      }
    },
  };
}

/**
 * Helper to create multi-instance prop batches from a single Forma bucket node (cuts 10-20 clones to 2-3 Draw Calls!).
 */
function addInstancedPropBucket(parent, protoNode, transforms, { castShadow = false } = {}) {
  if (!protoNode || transforms.length === 0) return;
  protoNode.updateMatrixWorld(true);
  const dummy = new THREE.Object3D();

  protoNode.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    const inst = new THREE.InstancedMesh(geo, obj.material, transforms.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    transforms.forEach(([x, y, z, ry = 0, sc = 1], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    parent.add(inst);
  });
}

export async function buildCampus(scene, initialEra = 'modern', onProgress) {
  const loader = new GLTFLoader();
  const glbCache = {};

  async function loadModels(names, reportProgress = false) {
    let done = 0;
    await Promise.all(
      names.map(async (name) => {
        if (!glbCache[name]) {
          const gltf = await loader.loadAsync(`/models/${name}.glb`);
          glbCache[name] = gltf.scene;
        }
        done += 1;
        if (reportProgress && onProgress) onProgress(done / names.length, name);
      })
    );
  }

  const sharedGroup = new THREE.Group();
  const ancientGroup = new THREE.Group();
  const modernGroup = new THREE.Group();
  scene.add(sharedGroup, ancientGroup, modernGroup);

  const interactableMeshes = [];
  const seatHitMeshes = [];
  const seatMarkers = [];
  const podiumHitMeshes = [];
  const podiumMarkers = [];
  const wallOccluders = { shared: [], modern: [], ancient: [] };

  function tagInteractable(obj, meta) {
    obj.userData.interactable = meta;
    interactableMeshes.push(obj);
  }

  function registerOccluders(root, bucket) {
    root.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh) {
        wallOccluders[bucket].push(o);
      }
    });
  }

  // 1. Load Shared Anchors + Initial Era ONLY (keeps first-screen download <= 4.5 MB!)
  const SHARED_FILES = ['dacheng_hall', 'dacheng_interior', 'panchi_bridge', 'ginkgo_tree', 'courtyard_details'];
  const MODERN_FILES = ['modern_south_gate', 'modern_academic_wing', 'modern_wing_interiors', 'modern_campus_props', 'prop_ebike'];
  const ANCIENT_FILES = ['ancient_lingxing_gate', 'ancient_screen_wall', 'ancient_dacheng_gate', 'ancient_cloister', 'ancient_mingluntang', 'mingluntang_interior', 'ancient_props'];

  const firstBatch = [...SHARED_FILES, ...(initialEra === 'ancient' ? ANCIENT_FILES : MODERN_FILES)];
  await loadModels(firstBatch, true);

  // === SHARED HISTORICAL ANCHORS ===
  const dacheng = enhanceModelMaterials(glbCache.dacheng_hall);
  dacheng.position.set(0, 0, -18.0);
  sharedGroup.add(dacheng);
  tagInteractable(dacheng, LANDMARK_META[0]);
  registerOccluders(dacheng, 'shared');

  const dachengPlaque = createPlaqueMesh('大成殿', 4.3, 1.48, 'ancient_gold');
  dachengPlaque.position.set(0, 8.85, -18.0 + 0.78);
  sharedGroup.add(dachengPlaque);

  // Suzhou Polychrome Friezes (苏式彩画) & Dragon Danbi Carving on Dacheng Exterior
  for (const [fx, fw] of [[-7.8, 5.2], [0, 4.6], [7.8, 5.2]]) {
    const frieze = createCulturalArtworkMesh('suzhou_caisson_frieze', fw, 0.42);
    frieze.position.set(fx, 6.08, -15.57);
    sharedGroup.add(frieze);
  }
  const dragonDanbi = createCulturalArtworkMesh('dragon_danbi', 1.85, 2.85);
  dragonDanbi.position.set(0, 0.81, -5.1);
  dragonDanbi.rotation.x = -Math.PI / 2 + Math.atan2(1.04, 3.0);
  sharedGroup.add(dragonDanbi);

  const panchi = enhanceModelMaterials(glbCache.panchi_bridge);
  panchi.position.set(0, 0, 14.5);
  sharedGroup.add(panchi);
  tagInteractable(panchi, LANDMARK_META[1]);

  // 18 Ancient Ginkgo Trees in 3 InstancedMeshes!
  const ginkgoProto = enhanceModelMaterials(glbCache.ginkgo_tree, { isTree: true });
  const ginkgoGrove = buildInstancedGinkgoGrove(sharedGroup, ginkgoProto);

  // Instanced Courtyard Details (Taihu Rocks, Arched Bamboo Sprays, Hanging Lanterns)
  const detailRoot = enhanceModelMaterials(glbCache.courtyard_details);
  addInstancedPropBucket(sharedGroup, findGroupNode(detailRoot, 'detail/taihu_rock'), [
    [-19.2, 0, -6.5, 0.4, 1.05], [19.2, 0, -6.5, -0.5, 1.0],
    [-14.0, 0, 27.0, 1.2, 0.9], [14.0, 0, 27.0, -1.0, 0.9],
  ]);
  addInstancedPropBucket(sharedGroup, findGroupNode(detailRoot, 'detail/bamboo_clump'), [
    [-23.5, 0, -5.0, 0.2, 1.0], [23.5, 0, -5.0, 1.1, 1.0],
    [-23.5, 0, -29.0, 2.0, 1.0], [23.5, 0, -29.0, 0.7, 1.0],
    [-25.0, 0, 22.0, 1.5, 1.0], [25.0, 0, 22.0, 2.6, 1.0],
  ]);
  addInstancedPropBucket(sharedGroup, findGroupNode(detailRoot, 'detail/hanging_lantern'), [
    [-13.0, 5.25, -15.85], [-8.8, 5.25, -15.85], [-4.6, 5.25, -15.85],
    [4.6, 5.25, -15.85], [8.8, 5.25, -15.85], [13.0, 5.25, -15.85],
  ]);

  // Dual-Era Dacheng Hall Interiors
  const interiorZones = [];
  const dachengIntRoot = enhanceModelMaterials(glbCache.dacheng_interior);
  const ancientShrine = findGroupNode(dachengIntRoot, 'interior_ancient');
  const modernMuseum = findGroupNode(dachengIntRoot, 'interior_modern');

  if (ancientShrine) {
    ancientShrine.position.set(0, 0, -18.0);
    ancientGroup.add(ancientShrine);
    const xianshiPlaque = createPlaqueMesh('先师庙', 3.4, 1.05, 'ancient_gold');
    xianshiPlaque.position.set(0, 5.45, -18.0 - 10.55);
    ancientGroup.add(xianshiPlaque);
    const wanshiPlaque = createPlaqueMesh('万世师表', 2.4, 0.72, 'ancient_gold');
    wanshiPlaque.position.set(0, 4.75, -28.08);
    ancientGroup.add(wanshiPlaque);
    const coupletL = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '德侔天地道冠古今' });
    coupletL.position.set(-1.95, 3.85, -28.04);
    const coupletR = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '删述六经垂宪万世' });
    coupletR.position.set(1.95, 3.85, -28.04);
    ancientGroup.add(coupletL, coupletR);
    const sagePlaques = [
      ['复圣颜子', -6.45],
      ['宗圣曾子', -5.15],
      ['述圣子思子', 5.15],
      ['亚圣孟子', 6.45],
    ].map(([label, sx]) => {
      const m = createPlaqueMesh(label, 0.34, 0.78, 'ancient_gold');
      m.position.set(sx, 2.86, -28.68);
      ancientGroup.add(m);
      return m;
    });
    // Cleanly clear (8cm forward) of wooden tablet pedestal -> ZERO z-fighting or triangle occlusion!
    const confuciusTablet = createPlaqueMesh('至圣先师孔子神位', 0.80, 1.52, 'ancient_gold');
    confuciusTablet.position.set(0, 3.30, -18.0 - 10.94);
    ancientGroup.add(confuciusTablet);
    tagInteractable(confuciusTablet, {
      name: '至圣先师孔子神位（明嘉靖礼制）',
      role: '明代祭孔礼器神龛',
      era: 'ancient',
      isSmallPoi: true,
      position: [0, 3.30, -28.94],
      subtitle: '明嘉靖九年(1530)正祀典 · 废塑像设木主',
      description: '嘉靖九年世宗更定文庙祀典，孔子改称「至圣先师」，大成殿称「先师庙」，堂前陈设青铜鼎、笾豆、编钟与编磬。',
    });
    interiorZones.push({
      era: 'ancient',
      x: 0,
      z: -23.5,
      radius: 34,
      objects: [ancientShrine, xianshiPlaque, wanshiPlaque, coupletL, coupletR, ...sagePlaques, confuciusTablet],
    });
  }

  if (modernMuseum) {
    modernMuseum.position.set(0, 0, -18.0);
    modernGroup.add(modernMuseum);
    const boardL = createExhibitionBoardMesh(
      '长洲县学 · 八百年文脉源流',
      ['• 1265年(南宋咸淳元年) 初创于苏州旧学前', '• 1541年(明嘉靖二十年) 御史舒汀迁建今址(新学前)', '• 1882年(清光绪八年) 重建现存七间大成殿木构'],
      2.55, 1.95, 'museum'
    );
    boardL.position.set(-3.2, 2.52, -18.0 - 10.64);
    modernGroup.add(boardL);

    const pingjiangMap = createCulturalArtworkMesh('pingjiang_map', 3.0, 1.95);
    pingjiangMap.position.set(0, 2.52, -28.64);
    modernGroup.add(pingjiangMap);

    const boardR = createExhibitionBoardMesh(
      '苏州市平江实验学校 · 文化传承',
      ['• 明代大画家文徵明早年曾入长洲县学为生员', '• 一体两翼五空间：平江书院、长元学斋、行健空间', '• 十八棵百年古银杏见证状元母校薪火相传'],
      2.55, 1.95, 'museum'
    );
    boardR.position.set(3.2, 2.52, -18.0 - 10.64);
    modernGroup.add(boardR);

    const vitrineLabels = [
      ['明刊《长洲县志》', -7.2, -20.32],
      ['明代青铜礼鼎', -7.2, -23.72],
      ['大成殿木构沙盘', -7.2, -27.02],
      ['文徵明行书卷轴', 7.2, -20.32],
      ['南宋《平江图》拓片', 7.2, -23.72],
      ['百年名校荣誉奖杯', 7.2, -27.02],
    ].map(([txt, vx, vz]) => {
      const m = createPlaqueMesh(txt, 1.02, 0.26, 'modern_gold');
      m.position.set(vx, 1.88, vz);
      modernGroup.add(m);
      return m;
    });

    interiorZones.push({
      era: 'modern',
      x: 0,
      z: -23.5,
      radius: 34,
      objects: [modernMuseum, boardL, pingjiangMap, boardR, ...vitrineLabels],
    });
  }

  const dachengInLight = new THREE.PointLight(0xffdca8, 2.1, 24, 1.35);
  dachengInLight.position.set(0, 5.2, -23.5);
  sharedGroup.add(dachengInLight);

  // Interactive Seats & Podiums Markers (from campusRegistry.js)
  const ringGeo = new THREE.RingGeometry(0.24, 0.34, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const hitGeo = new THREE.BoxGeometry(0.95, 1.15, 0.95);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  for (const eraKey of ['ancient', 'modern']) {
    const targetParent = eraKey === 'ancient' ? ancientGroup : modernGroup;
    const seatMat = new THREE.MeshBasicMaterial({
      color: eraKey === 'ancient' ? 0xe4b856 : 0x52c4bc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const seat of INTERACTIVE_SEATS[eraKey]) {
      const sy = sampleGroundFast(seat.x, seat.z, eraKey).y;
      const marker = new THREE.Mesh(ringGeo, seatMat);
      marker.position.set(seat.x, sy + 0.035, seat.z);
      marker.visible = false;
      targetParent.add(marker);
      seatMarkers.push(marker);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(seat.x, sy + 0.58, seat.z);
      hit.userData.seat = seat;
      targetParent.add(hit);
      seatHitMeshes.push(hit);
    }

    const podMat = new THREE.MeshBasicMaterial({
      color: 0xf2a648,
      transparent: true,
      opacity: 0.50,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const pod of PODIUMS[eraKey]) {
      const py = sampleGroundFast(pod.x, pod.z, eraKey).y;
      const marker = new THREE.Mesh(ringGeo, podMat);
      marker.position.set(pod.x, py + 0.04, pod.z);
      marker.scale.setScalar(1.35);
      marker.visible = false;
      targetParent.add(marker);
      podiumMarkers.push(marker);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(pod.x, py + 0.65, pod.z);
      hit.userData.podium = pod;
      targetParent.add(hit);
      podiumHitMeshes.push(hit);
    }
  }

  // Era Builders (lazy-loaded & mounted once)
  let modernBuilt = false;
  let ancientBuilt = false;
  let flagAnim = null;
  let gateLeafL = null;
  let gateLeafR = null;
  let gateOpenRatio = 1.0;
  let gateTargetOpen = 1.0;
  let ebikeSystem = null;
  let ledScreen = null;
  let wallClock = null;

  function mountModernEra() {
    if (modernBuilt) return;
    modernBuilt = true;

    const southGate = enhanceModelMaterials(glbCache.modern_south_gate);
    southGate.position.set(0, 0, 48.0);
    modernGroup.add(southGate);
    registerOccluders(southGate, 'modern');

    gateLeafL = findGroupNode(southGate, 'sgate/movable_gate_l');
    gateLeafR = findGroupNode(southGate, 'sgate/movable_gate_r');

    const gatePlaque = createPlaqueMesh('苏州市平江实验学校', 6.5, 0.98, 'modern_gold');
    gatePlaque.position.set(0, 4.72, 48.0 + 2.02);
    modernGroup.add(gatePlaque);

    ledScreen = createDynamicLedMesh(5.1, 0.46);
    ledScreen.mesh.position.set(0, 3.82, 48.0 + 1.96);
    ledScreen.update('苏州市平江实验学校欢迎您', '博学 · 笃行 · 尚美 · 致远');
    modernGroup.add(ledScreen.mesh);

    const guardSign = createPlaqueMesh('护学通道', 1.08, 0.56, 'guard_blue');
    guardSign.position.set(7.2, 2.05, 48.0 + 2.26);
    modernGroup.add(guardSign);

    const streetSign = createPlaqueMesh('干将东路 · 姑苏区', 1.65, 0.46, 'guard_blue');
    streetSign.position.set(-24.0, 2.35, 60.2);
    modernGroup.add(streetSign);

    const wingProto = enhanceModelMaterials(glbCache.modern_academic_wing);
    const eastWing = wingProto.clone();
    eastWing.position.set(35.0, 0, -11.0);
    eastWing.rotation.y = -Math.PI / 2;
    modernGroup.add(eastWing);
    tagInteractable(eastWing, LANDMARK_META[4]);
    registerOccluders(eastWing, 'modern');

    const eastSign = createPlaqueMesh('平江书院', 3.4, 1.0, 'modern_gold');
    eastSign.position.set(25.9, 4.25, -11.0);
    eastSign.rotation.y = -Math.PI / 2;
    modernGroup.add(eastSign);

    const westWing = wingProto.clone();
    westWing.position.set(-35.0, 0, -11.0);
    westWing.rotation.y = Math.PI / 2;
    modernGroup.add(westWing);
    tagInteractable(westWing, LANDMARK_META[4]);
    registerOccluders(westWing, 'modern');

    const westSign = createPlaqueMesh('长元学斋', 3.4, 1.0, 'modern_gold');
    westSign.position.set(-25.9, 4.25, -11.0);
    westSign.rotation.y = Math.PI / 2;
    modernGroup.add(westSign);

    const wingIntRoot = enhanceModelMaterials(glbCache.modern_wing_interiors);
    const wingLibrary = findGroupNode(wingIntRoot, 'wing_library');
    const wingClassroom = findGroupNode(wingIntRoot, 'wing_classroom');

    if (wingLibrary) {
      wingLibrary.position.set(35.0, 0, -11.0);
      wingLibrary.rotation.y = -Math.PI / 2;
      modernGroup.add(wingLibrary);
      const libFeature = createExhibitionBoardMesh('平江书院 · 博学笃行', ['读万卷江南诗书   承百年长洲文脉'], 5.1, 1.95, 'scroll_screen');
      libFeature.position.set(35.0 + 4.98, 2.05, -11.0);
      libFeature.rotation.y = -Math.PI / 2;
      modernGroup.add(libFeature);
      const libMuralN = createCulturalArtworkMesh('ink_landscape', 3.2, 1.95);
      libMuralN.position.set(39.92, 2.05, -18.2);
      libMuralN.rotation.y = -Math.PI / 2;
      const libMuralS = createCulturalArtworkMesh('ink_landscape', 3.2, 1.95);
      libMuralS.position.set(39.92, 2.05, -3.8);
      libMuralS.rotation.y = -Math.PI / 2;
      modernGroup.add(libMuralN, libMuralS);
      const shelfLabels = [
        ['经史典籍', -21.0],
        ['吴门文脉', -15.5],
        ['科创探索', -6.5],
        ['文学名著', -1.0],
      ].map(([txt, sz]) => {
        const p = createPlaqueMesh(txt, 1.05, 0.28, 'modern_gold');
        p.position.set(39.42, 2.52, sz);
        p.rotation.y = -Math.PI / 2;
        modernGroup.add(p);
        return p;
      });
      const libLight = new THREE.PointLight(0xffe6bd, 1.85, 22, 1.4);
      libLight.position.set(35.0, 3.2, -11.0);
      modernGroup.add(libLight);
      interiorZones.push({
        era: 'modern',
        x: 35.0,
        z: -11.0,
        radius: 32,
        objects: [wingLibrary, libFeature, libMuralN, libMuralS, ...shelfLabels, libLight],
      });
    }

    if (wingClassroom) {
      wingClassroom.position.set(-35.0, 0, -11.0);
      wingClassroom.rotation.y = Math.PI / 2;
      modernGroup.add(wingClassroom);
      const clsBoard = createExhibitionBoardMesh(
        '今日课题：从明代长洲县学到平江实验',
        ['1. 寻访1541年明嘉靖迁建「新学前」文脉源流', '2. 观察大成殿重檐歇山顶结构与古银杏保护', '3. 体验古城文化与当代智慧校园共生之美'],
        6.9, 1.72, 'blackboard'
      );
      clsBoard.position.set(-35.0 - 5.02, 2.15, -11.0);
      clsBoard.rotation.y = Math.PI / 2;
      modernGroup.add(clsBoard);

      const clsMotto = createPlaqueMesh('博学 · 笃行 · 尚美 · 致远', 4.6, 0.52, 'modern_gold');
      clsMotto.position.set(-40.00, 3.38, -11.0);
      clsMotto.rotation.y = Math.PI / 2;
      wallClock = createWallClockMesh(0.58);
      wallClock.mesh.position.set(-39.98, 3.35, -6.8);
      wallClock.mesh.rotation.y = Math.PI / 2;
      const backBlackboard = createCulturalArtworkMesh('blackboard_art', 5.4, 1.65);
      backBlackboard.position.set(-30.38, 2.15, -11.0);
      backBlackboard.rotation.y = -Math.PI / 2;
      const timetableWall = createCulturalArtworkMesh('timetable_wall', 2.8, 1.85);
      timetableWall.position.set(-35.2, 2.15, -24.35);
      const classOath = createCulturalArtworkMesh('campus_notice', 2.8, 1.85, {
        title: '五(2)班 · 阳光班级公约',
        lines: ['1. 课间操队列整齐 精神饱满', '2. 书院阅读轻声细语 爱护典籍', '3. 尊重古迹 守护百年银杏', '4. 放学有序 礼让护学通道'],
      });
      classOath.position.set(-35.2, 2.15, 2.35);
      classOath.rotation.y = Math.PI;
      const doorSign = createPlaqueMesh('五(2)班 · 长元学斋', 1.15, 0.34, 'guard_blue');
      doorSign.position.set(-29.72, 2.55, -14.2);
      doorSign.rotation.y = Math.PI / 2;
      modernGroup.add(clsMotto, wallClock.mesh, backBlackboard, timetableWall, classOath, doorSign);

      const clsLight = new THREE.PointLight(0xfff5e0, 1.95, 22, 1.4);
      clsLight.position.set(-35.0, 3.2, -11.0);
      modernGroup.add(clsLight);
      interiorZones.push({
        era: 'modern',
        x: -35.0,
        z: -11.0,
        radius: 32,
        objects: [wingClassroom, clsBoard, clsMotto, wallClock.mesh, backBlackboard, timetableWall, classOath, clsLight],
      });
    }

    // Modern Props (batched via InstancedMesh!)
    const modernPropsRoot = enhanceModelMaterials(glbCache.modern_campus_props);
    const podiumProto = findGroupNode(modernPropsRoot, 'modern/flag_podium');
    if (podiumProto) {
      const podium = podiumProto.clone();
      podium.position.set(-35.5, 0, -49.0);
      podium.rotation.y = Math.PI / 2;
      modernGroup.add(podium);
      flagAnim = createChineseFlag();
      flagAnim.mesh.position.set(-35.5, 11.75, -49.0);
      modernGroup.add(flagAnim.mesh);
    }

    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/basketball_hoop'), [
      [36.5, 0, -56.2, 0], [36.5, 0, -41.8, Math.PI],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/campus_lamp'), [
      [-6.2, 0, 29.0], [6.2, 0, 29.0], [-6.2, 0, 41.0], [6.2, 0, 41.0],
      [-23.5, 0, -2.0], [23.5, 0, -2.0], [-23.5, 0, -24.0], [23.5, 0, -24.0],
      [-16.0, 0, -35.0], [16.0, 0, -35.0],
      // Ganjiang East Road exterior streetlamps
      [-26.0, 0, 59.8], [-10.0, 0, 59.8], [10.0, 0, 59.8], [26.0, 0, 59.8],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/bench'), [
      [-14.5, 0, 31.5, 0.5], [14.5, 0, 31.5, -0.5],
      [-22.5, 0, 14.5, Math.PI / 2], [22.5, 0, 14.5, -Math.PI / 2],
      [-22.5, 0, -12.0, Math.PI / 2], [22.5, 0, -12.0, -Math.PI / 2],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/info_board'), [
      [-12.0, 0, 42.0, 0.15], [12.0, 0, 42.0, -0.15],
    ]);
    for (const [bx, bz, bry, noticeCfg] of [
      [-12.0, 42.0, 0.15, { title: '苏州平江实验学校 · 校园公告栏', lines: ['• 10:00 阳光大课间 · 行健操场广播体操', '• 护学通道：17:00 南门开启，请有序接送', '• 古城研学：大成殿校史馆每日免费开放'] }],
      [12.0, 42.0, -0.15, { title: '平江实验 · 一体两翼五空间导览', lines: ['• 东翼：平江书院（阅览经典 · 静心自习）', '• 西翼：长元学斋（智慧课堂 · 小组研讨）', '• 北区：行健空间（跑道 · 足球场 · 升旗台）'] }],
    ]) {
      const nFront = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
      nFront.position.set(bx + Math.sin(bry) * 0.12, 1.55, bz + Math.cos(bry) * 0.12);
      nFront.rotation.y = bry;
      const nBack = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
      nBack.position.set(bx - Math.sin(bry) * 0.12, 1.55, bz - Math.cos(bry) * 0.12);
      nBack.rotation.y = bry + Math.PI;
      modernGroup.add(nFront, nBack);
    }

    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/soccer_goal'), [
      [-26.5, 0, -49.0, Math.PI / 2], [4.5, 0, -49.0, -Math.PI / 2],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/trash_bin'), [
      [-22.8, 0, 31.0], [22.8, 0, 31.0], [-22.8, 0, -34.0], [22.8, 0, -34.0],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/tree_sign'), [
      [-14.2, 0, -14.2, 0.3], [14.2, 0, -14.2, -0.3],
    ]);

    const heritageProto = findGroupNode(modernPropsRoot, 'modern/heritage_stele');
    if (heritageProto) {
      const hStele = heritageProto.clone();
      hStele.position.set(-11.5, 0, -1.8);
      modernGroup.add(hStele);
      const hPlaque = createPlaqueMesh('苏州市文物保护单位', 1.05, 0.38, 'heritage_red');
      hPlaque.position.set(-11.5, 1.15, -1.64);
      modernGroup.add(hPlaque);
    }

    const sportsHit = new THREE.Mesh(new THREE.BoxGeometry(84, 1.5, 25), new THREE.MeshBasicMaterial({ visible: false }));
    sportsHit.position.set(0, 0.75, -49.0);
    modernGroup.add(sportsHit);
    tagInteractable(sportsHit, LANDMARK_META[5]);

    // Instanced Commuter E-Bikes along Ganjiang East Road pickup zone
    const ebikeProto = enhanceModelMaterials(glbCache.prop_ebike);
    ebikeSystem = buildInstancedEbikes(modernGroup, ebikeProto);
  }

  function mountAncientEra() {
    if (ancientBuilt) return;
    ancientBuilt = true;

    const lingxing = enhanceModelMaterials(glbCache.ancient_lingxing_gate);
    lingxing.position.set(0, 0, 37.0);
    ancientGroup.add(lingxing);
    tagInteractable(lingxing, LANDMARK_META[2]);
    registerOccluders(lingxing, 'ancient');

    const lingxingPlaque = createPlaqueMesh('棂星门', 2.25, 0.78, 'stone_carved');
    lingxingPlaque.position.set(0, 5.52, 37.24);
    ancientGroup.add(lingxingPlaque);

    const screenWall = enhanceModelMaterials(glbCache.ancient_screen_wall);
    screenWall.position.set(0, 0, 51.5);
    ancientGroup.add(screenWall);
    registerOccluders(screenWall, 'ancient');
    const wanrenPlaque = createPlaqueMesh('万仞宫墙', 6.8, 1.85, 'stone_carved');
    wanrenPlaque.position.set(0, 2.55, 51.96);
    ancientGroup.add(wanrenPlaque);

    const dachengGate = enhanceModelMaterials(glbCache.ancient_dacheng_gate);
    dachengGate.position.set(0, 0, 5.5);
    ancientGroup.add(dachengGate);
    registerOccluders(dachengGate, 'ancient');
    const jimenPlaque = createPlaqueMesh('大成门', 3.0, 1.05, 'ancient_gold');
    jimenPlaque.position.set(0, 3.95, 5.5 + 3.48);
    ancientGroup.add(jimenPlaque);

    const cloisterProto = enhanceModelMaterials(glbCache.ancient_cloister);
    const westCloister = cloisterProto.clone();
    westCloister.position.set(-25.5, 0, -15.0);
    westCloister.rotation.y = Math.PI / 2;
    ancientGroup.add(westCloister);
    registerOccluders(westCloister, 'ancient');

    const eastCloister = cloisterProto.clone();
    eastCloister.position.set(25.5, 0, -15.0);
    eastCloister.rotation.y = -Math.PI / 2;
    ancientGroup.add(eastCloister);
    registerOccluders(eastCloister, 'ancient');

    const minglun = enhanceModelMaterials(glbCache.ancient_mingluntang);
    minglun.position.set(0, 0, -48.5);
    ancientGroup.add(minglun);
    tagInteractable(minglun, LANDMARK_META[3]);
    registerOccluders(minglun, 'ancient');
    const minglunPlaque = createPlaqueMesh('明伦堂', 3.4, 1.15, 'ancient_gold');
    minglunPlaque.position.set(0, 4.35, -48.5 + 4.86);
    ancientGroup.add(minglunPlaque);

    const minglunIn = enhanceModelMaterials(glbCache.mingluntang_interior);
    minglunIn.position.set(0, 0, -48.5);
    ancientGroup.add(minglunIn);
    const minglunScreen = createExhibitionBoardMesh(
      '明伦堂 · 明人伦 育俊彦',
      ['博学之  审问之  慎思之  明辨之  笃行之'],
      4.3, 2.3, 'scroll_screen'
    );
    minglunScreen.position.set(0, 2.18, -48.5 - 3.62);
    ancientGroup.add(minglunScreen);

    const minglunPlum = createCulturalArtworkMesh('ink_plum_bamboo', 3.0, 1.75);
    minglunPlum.position.set(-5.4, 2.0, -48.5 - 3.48);
    const mlCoupletL = createCulturalArtworkMesh('couplet', 0.30, 2.1, { title: '白鹿洞书院揭示' });
    mlCoupletL.position.set(-2.45, 2.2, -48.5 - 3.55);
    const mlCoupletR = createCulturalArtworkMesh('couplet', 0.30, 2.1, { title: '博学审问慎思笃行' });
    mlCoupletR.position.set(2.45, 2.2, -48.5 - 3.55);
    ancientGroup.add(minglunPlum, mlCoupletL, mlCoupletR);

    for (const [label, cz] of [['先贤子游', -22], ['先贤范仲淹', -15], ['先贤朱熹', -8]]) {
      const ep = createPlaqueMesh(label, 0.95, 0.34, 'ancient_gold');
      ep.position.set(27.18, 2.25, cz);
      ep.rotation.y = -Math.PI / 2;
      ancientGroup.add(ep);
    }
    for (const [label, cz] of [['先贤文徵明', -22], ['先贤归有光', -15], ['先贤顾炎武', -8]]) {
      const wp = createPlaqueMesh(label, 0.95, 0.34, 'ancient_gold');
      wp.position.set(-27.18, 2.25, cz);
      wp.rotation.y = Math.PI / 2;
      ancientGroup.add(wp);
    }

    // Cleanly 8cm clear of stone stele front -> ZERO z-fighting!
    const wobeiFace = createExhibitionBoardMesh(
      '明太祖洪武卧碑 · 生员训诫',
      ['一、凡生员当敬受学官教诲 谨守礼法', '二、军民一切利病 不许生员擅自建言', '三、诚心务学 正心修身 以备朝廷选用'],
      3.0, 1.40, 'ming_wobei'
    );
    wobeiFace.position.set(5.4, 1.64, -48.5 - 3.48);
    ancientGroup.add(wobeiFace);
    tagInteractable(wobeiFace, {
      name: '明太祖洪武卧碑',
      role: '明代官学规制核心碑刻',
      era: 'ancient',
      isSmallPoi: true,
      position: [5.4, 1.64, -51.98],
      subtitle: '立于明伦堂东壁 · 明洪武十五年颁布天下府州县学',
      description: '卧碑横卧镌刻朝廷对县学生员的学规训诫：崇尚笃实学行、尊师明伦，是明代长洲县学最具代表性的礼制特征。',
    });

    const minglunLight = new THREE.PointLight(0xffcb82, 1.85, 18, 1.4);
    minglunLight.position.set(0, 3.8, -48.5);
    ancientGroup.add(minglunLight);
    interiorZones.push({
      era: 'ancient',
      x: 0,
      z: -48.5,
      radius: 30,
      objects: [minglunIn, minglunScreen, minglunPlum, mlCoupletL, mlCoupletR, wobeiFace, minglunLight],
    });

    const ancientPropsRoot = enhanceModelMaterials(glbCache.ancient_props);
    const incenseProto = findGroupNode(ancientPropsRoot, 'props/incense_burner');
    if (incenseProto) {
      const burner = incenseProto.clone();
      burner.position.set(0, 1.25, -10.2);
      ancientGroup.add(burner);
    }

    const steleProto = findGroupNode(ancientPropsRoot, 'props/stele');
    if (steleProto) {
      const steleCoords = [[-12.5, 0, -1.2, 0], [12.5, 0, -1.2, 0], [-9.2, 0, 32.5, 0.2], [9.2, 0, 32.5, -0.2]];
      addInstancedPropBucket(ancientGroup, steleProto, steleCoords);
      const steleTitle = createPlaqueMesh('嘉靖迁建长洲县学碑', 0.92, 0.34, 'stone_carved');
      steleTitle.position.set(-12.5, 1.55, -0.96);
      ancientGroup.add(steleTitle);
      tagInteractable(steleTitle, {
        name: '明嘉靖二十年迁建长洲县学碑记',
        role: '明代建校史迹碑刻',
        era: 'ancient',
        isSmallPoi: true,
        position: [-12.5, 1.5, -1.2],
        subtitle: '明嘉靖二十年(1541) · 巡按御史舒汀主持迁建',
        description: '碑载：嘉靖二十年长洲县学由旧学前东迁至福宁万寿寺旧址（即今平江实验学校），大画家文徵明亦早年入县学为生员。',
      });
    }

    addInstancedPropBucket(ancientGroup, findGroupNode(ancientPropsRoot, 'props/palace_lantern'), [
      [-15.0, 1.25, -7.2], [15.0, 1.25, -7.2],
      [-5.5, 0, 11.2], [5.5, 0, 11.2],
      [-5.5, 0, 27.5], [5.5, 0, 27.5],
      [-8.5, 0, 39.5], [8.5, 0, 39.5],
      [-8.5, 0, -40.5], [8.5, 0, -40.5],
    ]);
    addInstancedPropBucket(ancientGroup, findGroupNode(ancientPropsRoot, 'props/scholar_desk'), [
      [-19.5, 0, -16, 1.4], [-19.5, 0, -19.5, 1.4],
      [19.5, 0, -16, -1.4], [19.5, 0, -19.5, -1.4],
    ]);
  }

  if (initialEra === 'modern') mountModernEra();
  else mountAncientEra();

  let currentEra = initialEra;

  async function setEra(era) {
    currentEra = era;
    if (era === 'modern' && !modernBuilt) {
      await loadModels(MODERN_FILES, false);
      mountModernEra();
    } else if (era === 'ancient' && !ancientBuilt) {
      await loadModels(ANCIENT_FILES, false);
      mountAncientEra();
    }
    const isAncient = era === 'ancient';
    ancientGroup.visible = isAncient;
    modernGroup.visible = !isAncient;
    ginkgoGrove.setEra(era);
  }

  ancientGroup.visible = initialEra === 'ancient';
  modernGroup.visible = initialEra === 'modern';
  ginkgoGrove.setEra(initialEra);

  return {
    sharedGroup,
    ancientGroup,
    modernGroup,
    interactableMeshes,
    seatHitMeshes,
    podiumHitMeshes,
    getWallOccluders(era = currentEra) {
      return [...wallOccluders.shared, ...(wallOccluders[era] || [])];
    },
    setSeatMarkersVisible(v) {
      for (const m of seatMarkers) m.visible = v;
    },
    setPodiumMarkersVisible(v) {
      for (const m of podiumMarkers) m.visible = v;
    },
    setGateOpen(open) {
      gateTargetOpen = open ? 1.0 : 0.0;
    },
    setEbikeCount(count) {
      if (ebikeSystem) ebikeSystem.setVisibleCount(count);
      setActiveEbikeCollisionCount(count);
    },
    setSeason(season) {
      ginkgoGrove.setSeason(season);
    },
    updateDynamicInfo({ simMinutes, ledTop, ledBottom } = {}) {
      if (wallClock && typeof simMinutes === 'number') {
        wallClock.update(simMinutes);
      }
      if (ledScreen && ledTop) {
        ledScreen.update(ledTop, ledBottom || '');
      }
    },
    setEra,
    update(dt, elapsed, cameraPos) {
      if (flagAnim && modernGroup.visible) {
        flagAnim.update(elapsed);
      }
      // Roof/distance-aware interior LOD culling (saves ~20-25 Draw Calls in aerial/street views)
      if (cameraPos) {
        const highAerial = cameraPos.y > 14.0;
        for (let i = 0; i < interiorZones.length; i++) {
          const z = interiorZones[i];
          if (z.era !== currentEra) continue;
          const dist = Math.hypot(cameraPos.x - z.x, cameraPos.z - z.z);
          const show = !highAerial && dist <= z.radius;
          for (let k = 0; k < z.objects.length; k++) {
            if (z.objects[k]) z.objects[k].visible = show;
          }
        }
      }
      // Smooth motorized telescopic South Gate open/close animation
      if (gateLeafL && gateLeafR) {
        gateOpenRatio = THREE.MathUtils.lerp(gateOpenRatio, gateTargetOpen, Math.min(1, dt * 3.8));
        gateLeafL.position.x = -gateOpenRatio * 4.35;
        gateLeafR.position.x = gateOpenRatio * 4.35;
      }
      for (let i = 0; i < seatMarkers.length; i++) {
        if (seatMarkers[i].visible) {
          seatMarkers[i].scale.setScalar(1.0 + Math.sin(elapsed * 3.0 + i) * 0.10);
        }
      }
      for (let i = 0; i < podiumMarkers.length; i++) {
        if (podiumMarkers[i].visible) {
          podiumMarkers[i].scale.setScalar(1.3 + Math.sin(elapsed * 3.5 + i) * 0.12);
        }
      }
    },
  };
}
