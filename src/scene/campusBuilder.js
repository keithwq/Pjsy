import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl, scheduleBackgroundTask } from './quality.js';
import {
  enhanceModelMaterials,
  createPlaqueMesh,
  createPlaqueBatchBuilder,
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
  const geo = new THREE.PlaneGeometry(w, h, 14, 6);
  geo.translate(w / 2, 0, 0);
  const timeUniform = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlagTime = timeUniform;
    shader.vertexShader = `uniform float uFlagTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float flagU = clamp(transformed.x / ${w.toFixed(2)}, 0.0, 1.0);
      float flagWave = sin(flagU * 5.2 - uFlagTime * 4.5) * 0.14 * flagU
                     + sin(flagU * 9.0 + transformed.y * 2.0 - uFlagTime * 6.0) * 0.04 * flagU;
      transformed.z += flagWave;
      transformed.y -= 0.06 * flagU * flagU;`
    );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;

  return {
    mesh,
    update(elapsed) {
      timeUniform.value = elapsed;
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
  [-26.0, 12.0, 0.96, 2.8],
  [26.0, 12.0, 0.94, 0.4],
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
    name: '平江书院 & 五(2)教学楼（可入内）',
    era: 'modern',
    position: [36, 6.0, -11.0],
    subtitle: '今 · 苏州市平江实验学校东翼书院与教学楼',
    description: '一楼南厅为「平江书院」传统文化阅读大厅，北厅为「五(2)班」智慧教室，楼上及北区为常规教学空间。',
  },
  {
    id: 'changyuan_pavilion',
    name: '长元学斋 · 江南文化传习中心',
    era: 'modern',
    position: [-34, 4.0, -11.0],
    subtitle: '今 · 校园西区低层苏式院落（2021年新建投用）',
    description: '古银杏环绕的低层白墙黛瓦庭院，内设书画/美术/音乐/手工传习室及德润报告厅，可随时步入参观。',
  },
  {
    id: 'sports_field',
    name: '西侧行健空间 · 操场与体育馆',
    era: 'modern',
    position: [-67.5, 3.0, -39.0],
    subtitle: '今 · 大成殿西侧现代运动场地',
    description: '并校改造后操场西移以独立保护大成殿与古银杏，配南北向塑胶跑道、足球场、篮球场、升旗台与西北体育馆。',
  },
  {
    id: 'north_teaching',
    name: '北区 · 启智与崇文教学楼群',
    era: 'modern',
    position: [14.5, 6.0, -66.0],
    subtitle: '今 · 围墙内多层日常教学楼群',
    description: '全部教学大楼、科创综合楼与风雨连廊均坐落于校园围墙之内，保障一至九年级日常教学。',
  },
  {
    id: 'zunjingge',
    name: '尊经阁（明代藏书楼）',
    era: 'ancient',
    position: [0, 5.5, -76.0],
    subtitle: '明 · 长洲县学中轴后方两层藏书阁',
    description: '位于明伦堂之后，典藏儒家经史典籍，与大成殿、明伦堂构成完整的“前庙后学”学宫规制。',
  },
  {
    id: 'shepu',
    name: '长洲县学射圃与观德亭',
    era: 'ancient',
    position: [-66, 2.5, -40.0],
    subtitle: '明 · 西侧习射练武场',
    description: '县学生员习射“六艺”之所，设观德亭与草靶，与当代西侧行健操场形成古今体育时空呼应。',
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
    setCanopyShadow(enabled) {
      if (canopyInst) canopyInst.castShadow = !!enabled;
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

export async function buildCampus(scene, initialEra = 'modern', onProgress, { onShadowDirty } = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const glbCache = {};
  const inflightLoads = {};

  async function loadModels(names, reportProgress = false) {
    let done = 0;
    await Promise.all(
      names.map(async (name) => {
        if (!glbCache[name]) {
          if (!inflightLoads[name]) {
            inflightLoads[name] = loader
              .loadAsync(assetUrl(`models/${name}.glb`))
              .then((gltf) => {
                glbCache[name] = gltf.scene;
                delete inflightLoads[name];
                return gltf.scene;
              });
          }
          await inflightLoads[name];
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
  const smallPoiMeshes = [];
  const landmarkHitMeshes = [];
  const hiddenProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const seatHitMeshes = [];
  const seatMarkers = [];
  const podiumHitMeshes = [];
  const podiumMarkers = [];
  const wallOccluders = { shared: [], modern: [], ancient: [] };

  function tagInteractable(obj, meta) {
    obj.userData.interactable = meta;
    interactableMeshes.push(obj);
    if (meta?.isSmallPoi) {
      smallPoiMeshes.push(obj);
    }
  }

  function addLandmarkHitBox(parent, x, y, z, w, h, d, meta, occluderBucket = null) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hiddenProxyMat);
    box.position.set(x, y, z);
    box.userData.interactable = meta;
    parent.add(box);
    landmarkHitMeshes.push(box);
    if (occluderBucket) {
      wallOccluders[occluderBucket].push(box);
    }
    return box;
  }

  function registerOccluders(root, bucket) {
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      let cur = o;
      while (cur && cur !== root) {
        if (/interior|wing_classroom|wing_library|changyuan_in/i.test(cur.name || '')) return;
        cur = cur.parent;
      }
      wallOccluders[bucket].push(o);
    });
  }

  // 1. Critical First-Screen Exterior Shell ONLY (interiors stream in idle background -> ultra-fast first paint!)
  const SHARED_EXTERIOR_FILES = ['dacheng_hall', 'panchi_bridge', 'ginkgo_tree', 'courtyard_details'];
  const MODERN_EXTERIOR_FILES = ['modern_south_gate', 'modern_academic_wing', 'modern_changyuan_pavilion', 'modern_campus_buildings', 'modern_campus_props', 'prop_ebike'];
  const ANCIENT_EXTERIOR_FILES = ['ancient_lingxing_gate', 'ancient_screen_wall', 'ancient_dacheng_gate', 'ancient_cloister', 'ancient_mingluntang', 'ancient_zunjingge', 'ancient_props'];

  const firstBatch = [
    ...SHARED_EXTERIOR_FILES,
    ...(initialEra === 'ancient' ? ANCIENT_EXTERIOR_FILES : MODERN_EXTERIOR_FILES),
  ];
  await loadModels(firstBatch, true);

  // === SHARED HISTORICAL ANCHORS ===
  const dacheng = enhanceModelMaterials(glbCache.dacheng_hall);
  dacheng.position.set(0, 0, -18.0);
  sharedGroup.add(dacheng);
  tagInteractable(dacheng, LANDMARK_META[0]);
  registerOccluders(dacheng, 'shared');

  addLandmarkHitBox(sharedGroup, 0, 7.5, -22.5, 33, 15, 18, LANDMARK_META[0]);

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
  addLandmarkHitBox(sharedGroup, 0, 1.8, 17.5, 20, 3.8, 13, LANDMARK_META[1]);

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

  // Lazy Streamed Interior Zones (mounted in idle background or immediately when entering indoor range!)
  const interiorZones = [];
  let dachengIntMounted = false;
  let modernWingIntMounted = false;
  let minglunIntMounted = false;
  let dachengIntPromise = null;
  let modernWingIntPromise = null;
  let minglunIntPromise = null;

  async function ensureDachengInterior() {
    if (dachengIntMounted) return;
    if (!dachengIntPromise) {
      dachengIntPromise = loadModels(['dacheng_interior'], false).then(() => {
        if (dachengIntMounted) return;
        dachengIntMounted = true;
        const dachengIntRoot = enhanceModelMaterials(glbCache.dacheng_interior);
        const ancientShrine = findGroupNode(dachengIntRoot, 'interior_ancient');
        const modernMuseum = findGroupNode(dachengIntRoot, 'interior_modern');

        if (ancientShrine) {
          ancientShrine.position.set(0, 0, -18.0);
          ancientGroup.add(ancientShrine);
          const coupletL = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '德侔天地道冠古今' });
          coupletL.position.set(-1.95, 3.85, -28.04);
          const coupletR = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '删述六经垂宪万世' });
          coupletR.position.set(1.95, 3.85, -28.04);
          ancientGroup.add(coupletL, coupletR);

          const shrineBatch = createPlaqueBatchBuilder();
          shrineBatch.add('先师庙', 3.4, 1.05, 'ancient_gold', { pos: [0, 5.45, -28.55] });
          shrineBatch.add('万世师表', 2.4, 0.72, 'ancient_gold', { pos: [0, 4.75, -28.08] });
          for (const [label, sx] of [['复圣颜子', -6.45], ['宗圣曾子', -5.15], ['述圣子思子', 5.15], ['亚圣孟子', 6.45]]) {
            shrineBatch.add(label, 0.34, 0.78, 'ancient_gold', { pos: [sx, 2.86, -28.68] });
          }
          shrineBatch.add('至圣先师孔子神位', 0.80, 1.52, 'ancient_gold', { pos: [0, 3.30, -28.94] });
          const shrinePlaquesMesh = shrineBatch.build();
          ancientGroup.add(shrinePlaquesMesh);

          const confuciusHit = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.56), hiddenProxyMat);
          confuciusHit.position.set(0, 3.30, -28.94);
          ancientGroup.add(confuciusHit);
          tagInteractable(confuciusHit, {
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
            objects: [ancientShrine, shrinePlaquesMesh, coupletL, coupletR, confuciusHit],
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

          const vitrineBatch = createPlaqueBatchBuilder();
          for (const [txt, vx, vz] of [
            ['明刊《长洲县志》', -7.2, -20.32],
            ['明代青铜礼鼎', -7.2, -23.72],
            ['大成殿木构沙盘', -7.2, -27.02],
            ['文徵明行书卷轴', 7.2, -20.32],
            ['南宋《平江图》拓片', 7.2, -23.72],
            ['百年名校荣誉奖杯', 7.2, -27.02],
          ]) {
            vitrineBatch.add(txt, 1.02, 0.26, 'modern_gold', { pos: [vx, 1.88, vz] });
          }
          const vitrinePlaquesMesh = vitrineBatch.build();
          modernGroup.add(vitrinePlaquesMesh);

          interiorZones.push({
            era: 'modern',
            x: 0,
            z: -23.5,
            radius: 34,
            objects: [modernMuseum, boardL, pingjiangMap, boardR, vitrinePlaquesMesh],
          });
        }
      });
    }
    return dachengIntPromise;
  }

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

    const modernExtPlaques = createPlaqueBatchBuilder();
    modernExtPlaques.add('苏州市平江实验学校', 6.5, 0.98, 'modern_gold', { pos: [0, 4.72, 48.0 + 2.02] });

    ledScreen = createDynamicLedMesh(5.1, 0.46);
    ledScreen.mesh.position.set(0, 3.82, 48.0 + 1.96);
    ledScreen.update('苏州市平江实验学校欢迎您', '博学 · 笃行 · 尚美 · 致远');
    modernGroup.add(ledScreen.mesh);

    modernExtPlaques.add('护学通道', 1.08, 0.56, 'guard_blue', { pos: [7.2, 2.05, 48.0 + 2.26] });
    modernExtPlaques.add('干将东路 · 姑苏区', 1.65, 0.46, 'guard_blue', { pos: [-24.0, 2.35, 60.2] });

    // 1. East Wing: Pingjiang Academy & Teaching Building (36.0, 0, -11.0)
    const wingProto = enhanceModelMaterials(glbCache.modern_academic_wing);
    const eastWing = wingProto.clone();
    eastWing.position.set(36.0, 0, -11.0);
    eastWing.rotation.y = -Math.PI / 2;
    modernGroup.add(eastWing);
    tagInteractable(eastWing, LANDMARK_META[4]);
    registerOccluders(eastWing, 'modern');
    addLandmarkHitBox(modernGroup, 36.0, 5.5, -11.0, 16, 11, 32, LANDMARK_META[4]);

    modernExtPlaques.add('平江书院 · 教学楼', 3.6, 0.96, 'modern_gold', { pos: [26.9, 4.25, -11.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('平江书院 · 阅览大厅', 1.35, 0.34, 'modern_gold', { pos: [31.1, 2.55, -7.8], rotY: -Math.PI / 2 });
    modernExtPlaques.add('五(2)班 · 平江教学区', 1.35, 0.34, 'guard_blue', { pos: [31.1, 2.55, -14.2], rotY: -Math.PI / 2 });

    // 2. West Wing: Authentic Low-Rise Changyuan Xuezhai Pavilion (-34.0, 0, -11.0)
    const changyuanRoot = enhanceModelMaterials(glbCache.modern_changyuan_pavilion);
    changyuanRoot.position.set(-34.0, 0, -11.0);
    changyuanRoot.rotation.y = Math.PI / 2;
    modernGroup.add(changyuanRoot);
    tagInteractable(changyuanRoot, LANDMARK_META[5]);
    registerOccluders(changyuanRoot, 'modern');
    addLandmarkHitBox(modernGroup, -34.0, 4.0, -11.0, 14, 8, 28, LANDMARK_META[5]);

    modernExtPlaques.add('长元学斋', 2.8, 0.84, 'modern_gold', { pos: [-26.5, 3.92, -11.0], rotY: Math.PI / 2 });

    const changyuanIn = findGroupNode(changyuanRoot, 'changyuan_in');
    const derunTitle = createExhibitionBoardMesh('长元学斋 · 德润报告厅', ['江南文化传习中心   美育与科创报告厅'], 4.8, 1.85, 'scroll_screen');
    derunTitle.position.set(-34.2, 2.05, -0.18);
    derunTitle.rotation.y = Math.PI;
    const cyArtBoard = createExhibitionBoardMesh(
      '江南文化传习室 · 书画音乐非遗',
      ['• 书法与吴门山水研习长案', '• 民乐/古琴/苏绣非遗手工社团', '• 2021年苏州市平江实验学校西区新建投用'],
      4.4, 1.72, 'museum'
    );
    cyArtBoard.position.set(-34.2, 2.05, -22.58);
    const cyMural = createCulturalArtworkMesh('ink_plum_bamboo', 3.0, 1.75);
    cyMural.position.set(-38.38, 2.05, -16.8);
    cyMural.rotation.y = Math.PI / 2;
    modernGroup.add(derunTitle, cyArtBoard, cyMural);

    interiorZones.push({
      era: 'modern',
      x: -34.0,
      z: -11.0,
      radius: 34,
      objects: [changyuanIn, derunTitle, cyArtBoard, cyMural].filter(Boolean),
    });

    // 3. Multi-Story Teaching Complex (Instanced!), NW Gymnasium & Wind-and-Rain Corridors (Instanced!)
    const campusBldgRoot = enhanceModelMaterials(glbCache.modern_campus_buildings);
    const thProto = findGroupNode(campusBldgRoot, 'bldg/teaching_hall');
    const gymProto = findGroupNode(campusBldgRoot, 'bldg/gymnasium');
    const rcProto = findGroupNode(campusBldgRoot, 'bldg/rain_corridor');

    if (thProto) {
      const teachingPlacements = [
        [-14.0, -66.0, 0, '启智教学楼'],
        [28.5, -66.0, 0, '崇文教学楼'],
        [14.5, -89.0, 0, '科创综合楼'],
        [56.5, -19.5, -Math.PI / 2, '润德教学楼'],
      ];
      addInstancedPropBucket(
        modernGroup,
        thProto,
        teachingPlacements.map(([bx, bz, bry]) => [bx, 0, bz, bry, 1]),
        { castShadow: true }
      );
      for (const [bx, bz, bry, label] of teachingPlacements) {
        const isRotated = Math.abs(bry) > 0.5;
        addLandmarkHitBox(
          modernGroup,
          bx,
          6.0,
          bz,
          isRotated ? 12.5 : 32.5,
          12.0,
          isRotated ? 32.5 : 12.5,
          LANDMARK_META[7],
          'modern'
        );
        modernExtPlaques.add(label, 2.8, 0.72, 'modern_gold', {
          pos: [bx + Math.sin(bry) * 5.65, 3.65, bz + Math.cos(bry) * 5.65],
          rotY: bry,
        });
      }
    }
    if (gymProto) {
      const gym = gymProto.clone();
      gym.position.set(-69.0, 0, -88.0);
      modernGroup.add(gym);
      tagInteractable(gym, LANDMARK_META[6]);
      registerOccluders(gym, 'modern');
      addLandmarkHitBox(modernGroup, -69.0, 6.0, -88.0, 35, 12, 18, LANDMARK_META[6]);
      modernExtPlaques.add('行健体育馆', 3.4, 0.86, 'modern_gold', { pos: [-69.0, 4.4, -79.8] });
    }
    if (rcProto) {
      addInstancedPropBucket(
        modernGroup,
        rcProto,
        [
          [-17.5, 0, 34.5, 0, 1],
          [17.5, 0, 34.5, 0, 1],
          [24.0, 0, -45.5, Math.PI / 2, 1],
        ],
        { castShadow: true }
      );
    }

    // Modern Props & West Sports Field Equipment
    const modernPropsRoot = enhanceModelMaterials(glbCache.modern_campus_props);
    const podiumProto = findGroupNode(modernPropsRoot, 'modern/flag_podium');
    if (podiumProto) {
      const podium = podiumProto.clone();
      podium.position.set(-89.5, 0, -44.0);
      podium.rotation.y = Math.PI / 2;
      modernGroup.add(podium);
      flagAnim = createChineseFlag();
      flagAnim.mesh.position.set(-89.5, 11.75, -44.0);
      modernGroup.add(flagAnim.mesh);
    }

    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/basketball_hoop'), [
      [-66.0, 0, -20.5, 0], [-66.0, 0, -3.5, Math.PI],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/campus_lamp'), [
      [-6.2, 0, 29.0], [6.2, 0, 29.0], [-6.2, 0, 41.0], [6.2, 0, 41.0],
      [-23.5, 0, -2.0], [23.5, 0, -2.0], [-23.5, 0, -24.0], [23.5, 0, -24.0],
      [-16.0, 0, -35.0], [16.0, 0, -35.0],
      [-43.0, 0, -20.0], [-43.0, 0, -48.0],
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
      [-12.0, 42.0, 0.15, { title: '苏州市平江实验学校 · 校园公告栏', lines: ['• 10:00 阳光大课间 · 西侧行健操场广播体操', '• 护学通道：17:00 南门开启，请有序接送', '• 古城研学：大成殿古城保护展示馆每日开放'] }],
      [12.0, 42.0, -0.15, { title: '平江实验 · 一体两翼五空间导览', lines: ['• 东翼：平江书院（阅览大厅 · 五(2)教学区）', '• 西翼：长元学斋（江南文化传习中心 · 德润厅）', '• 西区：行健操场 · 北区：启智/崇文教学楼'] }],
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
      [-67.5, 0, -56.0, 0], [-67.5, 0, -30.0, Math.PI],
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
      modernExtPlaques.add('苏州市文物保护单位', 1.05, 0.38, 'heritage_red', { pos: [-11.5, 1.15, -1.64] });

      const gateStele = heritageProto.clone();
      gateStele.position.set(-11.5, 0, 50.8);
      modernGroup.add(gateStele);
      modernExtPlaques.add('长洲县学', 1.08, 0.42, 'stone_carved', { pos: [-11.5, 1.25, 50.96] });
    }

    const modernPlaquesMesh = modernExtPlaques.build();
    if (modernPlaquesMesh) modernGroup.add(modernPlaquesMesh);

    addLandmarkHitBox(modernGroup, -67.5, 0.75, -39.0, 44, 1.5, 74, LANDMARK_META[6]);

    const ebikeProto = enhanceModelMaterials(glbCache.prop_ebike);
    ebikeSystem = buildInstancedEbikes(modernGroup, ebikeProto);
  }

  async function ensureModernWingInterior() {
    if (modernWingIntMounted) return;
    if (!modernWingIntPromise) {
      modernWingIntPromise = loadModels(['modern_wing_interiors'], false).then(() => {
        if (modernWingIntMounted) return;
        modernWingIntMounted = true;
        const wingIntRoot = enhanceModelMaterials(glbCache.modern_wing_interiors);
        const wingLibrary = findGroupNode(wingIntRoot, 'wing_library');
        const wingClassroom = findGroupNode(wingIntRoot, 'wing_classroom');

        if (wingLibrary) {
          wingLibrary.position.set(36.0, 0, -11.0);
          wingLibrary.rotation.y = -Math.PI / 2;
          modernGroup.add(wingLibrary);
          const libFeature = createExhibitionBoardMesh('平江书院 · 博学笃行', ['读万卷江南诗书   承百年长洲文脉'], 4.8, 1.85, 'scroll_screen');
          libFeature.position.set(40.92, 2.08, -3.5);
          libFeature.rotation.y = -Math.PI / 2;
          const libMuralS = createCulturalArtworkMesh('ink_landscape', 3.0, 1.85);
          libMuralS.position.set(40.92, 2.08, 0.8);
          libMuralS.rotation.y = -Math.PI / 2;
          modernGroup.add(libFeature, libMuralS);
          interiorZones.push({
            era: 'modern',
            x: 36.0,
            z: -4.0,
            radius: 34,
            objects: [wingLibrary, libFeature, libMuralS],
          });
        }

        if (wingClassroom) {
          wingClassroom.position.set(36.0, 0, -11.0);
          wingClassroom.rotation.y = -Math.PI / 2;
          modernGroup.add(wingClassroom);

          const clsBoard = createExhibitionBoardMesh(
            '今日课题：从明代长洲县学到平江实验',
            ['1. 寻访1541年明嘉靖迁建「新学前」文脉源流', '2. 观察大成殿重檐歇山顶结构与十八古银杏', '3. 体验古城文脉保护与现代校园共生之美'],
            6.1, 1.68, 'blackboard'
          );
          clsBoard.position.set(36.0, 2.12, -24.76);

          const clsMotto = createPlaqueMesh('博学 · 笃行 · 尚美 · 致远', 4.2, 0.50, 'modern_gold');
          clsMotto.position.set(36.0, 3.38, -24.74);

          wallClock = createWallClockMesh(0.56);
          wallClock.mesh.position.set(39.6, 3.30, -24.70);

          const backBlackboard = createCulturalArtworkMesh('blackboard_art', 4.8, 1.65);
          backBlackboard.position.set(41.22, 2.12, -18.5);
          backBlackboard.rotation.y = -Math.PI / 2;

          const timetableWall = createCulturalArtworkMesh('timetable_wall', 2.8, 1.85);
          timetableWall.position.set(41.22, 2.12, -13.6);
          timetableWall.rotation.y = -Math.PI / 2;

          modernGroup.add(clsBoard, clsMotto, wallClock.mesh, backBlackboard, timetableWall);
          interiorZones.push({
            era: 'modern',
            x: 36.0,
            z: -18.0,
            radius: 34,
            objects: [wingClassroom, clsBoard, clsMotto, wallClock.mesh, backBlackboard, timetableWall],
          });
        }
      });
    }
    return modernWingIntPromise;
  }

  function mountAncientEra() {
    if (ancientBuilt) return;
    ancientBuilt = true;

    const ancientExtPlaques = createPlaqueBatchBuilder();

    const lingxing = enhanceModelMaterials(glbCache.ancient_lingxing_gate);
    lingxing.position.set(0, 0, 37.0);
    ancientGroup.add(lingxing);
    tagInteractable(lingxing, LANDMARK_META[2]);
    registerOccluders(lingxing, 'ancient');
    addLandmarkHitBox(ancientGroup, 0, 3.8, 37.0, 15, 7.6, 3.0, LANDMARK_META[2]);
    addLandmarkHitBox(ancientGroup, 0, 2.2, 51.5, 20, 4.5, 2.2, LANDMARK_META[2]);

    ancientExtPlaques.add('棂星门', 2.25, 0.78, 'stone_carved', { pos: [0, 5.52, 37.24] });

    const screenWall = enhanceModelMaterials(glbCache.ancient_screen_wall);
    screenWall.position.set(0, 0, 51.5);
    ancientGroup.add(screenWall);
    registerOccluders(screenWall, 'ancient');
    ancientExtPlaques.add('万仞宫墙', 6.8, 1.85, 'stone_carved', { pos: [0, 2.55, 51.96] });

    const dachengGate = enhanceModelMaterials(glbCache.ancient_dacheng_gate);
    dachengGate.position.set(0, 0, 5.5);
    ancientGroup.add(dachengGate);
    registerOccluders(dachengGate, 'ancient');
    ancientExtPlaques.add('大成门', 3.0, 1.05, 'ancient_gold', { pos: [0, 3.95, 5.5 + 3.48] });

    const cloisterProto = enhanceModelMaterials(glbCache.ancient_cloister);
    addInstancedPropBucket(
      ancientGroup,
      cloisterProto,
      [
        [-25.5, 0, -15.0, Math.PI / 2, 1],
        [25.5, 0, -15.0, -Math.PI / 2, 1],
      ],
      { castShadow: true }
    );
    addLandmarkHitBox(ancientGroup, -25.5, 3.0, -15.0, 6.0, 6.0, 26.0, null, 'ancient');
    addLandmarkHitBox(ancientGroup, 25.5, 3.0, -15.0, 6.0, 6.0, 26.0, null, 'ancient');

    const minglun = enhanceModelMaterials(glbCache.ancient_mingluntang);
    minglun.position.set(0, 0, -48.5);
    ancientGroup.add(minglun);
    tagInteractable(minglun, LANDMARK_META[3]);
    registerOccluders(minglun, 'ancient');
    addLandmarkHitBox(ancientGroup, 0, 4.5, -48.5, 23, 9.0, 11.5, LANDMARK_META[3]);
    ancientExtPlaques.add('明伦堂', 3.4, 1.15, 'ancient_gold', { pos: [0, 4.35, -48.5 + 4.86] });

    for (const [label, cz] of [['先贤子游', -22], ['先贤范仲淹', -15], ['先贤朱熹', -8]]) {
      ancientExtPlaques.add(label, 0.95, 0.34, 'ancient_gold', { pos: [27.18, 2.25, cz], rotY: -Math.PI / 2 });
    }
    for (const [label, cz] of [['先贤文徵明', -22], ['先贤归有光', -15], ['先贤顾炎武', -8]]) {
      ancientExtPlaques.add(label, 0.95, 0.34, 'ancient_gold', { pos: [-27.18, 2.25, cz], rotY: Math.PI / 2 });
    }

    // Zunjingge (尊经阁) & West Shepu Archery Field (射圃观德亭 + 草靶)
    const zjRoot = enhanceModelMaterials(glbCache.ancient_zunjingge);
    const zunjingNode = findGroupNode(zjRoot, 'anc/zunjingge');
    const apNode = findGroupNode(zjRoot, 'anc/archery_pavilion');
    const atNode = findGroupNode(zjRoot, 'anc/archery_target');

    if (zunjingNode) {
      zunjingNode.position.set(0, 0, -76.0);
      ancientGroup.add(zunjingNode);
      tagInteractable(zunjingNode, LANDMARK_META[8]);
      registerOccluders(zunjingNode, 'ancient');
      addLandmarkHitBox(ancientGroup, 0, 5.5, -76.0, 20, 11, 13, LANDMARK_META[8]);
      ancientExtPlaques.add('尊经阁', 2.8, 0.96, 'ancient_gold', { pos: [0, 4.75, -76.0 + 5.25] });
    }
    if (apNode) {
      apNode.position.set(-54.0, 0, -40.0);
      ancientGroup.add(apNode);
      tagInteractable(apNode, LANDMARK_META[9]);
      registerOccluders(apNode, 'ancient');
      addLandmarkHitBox(ancientGroup, -54.0, 3.0, -40.0, 10, 6, 10, LANDMARK_META[9]);
      ancientExtPlaques.add('射圃观德亭', 2.2, 0.68, 'ancient_gold', { pos: [-54.0, 3.15, -37.2] });
    }
    if (atNode) {
      addInstancedPropBucket(ancientGroup, atNode, [
        [-82.0, 0, -32.0, Math.PI / 2],
        [-82.0, 0, -40.0, Math.PI / 2],
        [-82.0, 0, -48.0, Math.PI / 2],
      ], { castShadow: true });
    }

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
      ancientExtPlaques.add('嘉靖迁建长洲县学碑', 0.92, 0.34, 'stone_carved', { pos: [-12.5, 1.55, -0.96] });
      const steleHit = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.40), hiddenProxyMat);
      steleHit.position.set(-12.5, 1.55, -0.96);
      ancientGroup.add(steleHit);
      tagInteractable(steleHit, {
        name: '明嘉靖二十年迁建长洲县学碑记',
        role: '明代建校史迹碑刻',
        era: 'ancient',
        isSmallPoi: true,
        position: [-12.5, 1.5, -1.2],
        subtitle: '明嘉靖二十年(1541) · 巡按御史舒汀主持迁建',
        description: '碑载：嘉靖二十年长洲县学由旧学前东迁至福宁万寿寺旧址（即今平江实验学校），大画家文徵明亦早年入县学为生员。',
      });
    }

    const ancientPlaquesMesh = ancientExtPlaques.build();
    if (ancientPlaquesMesh) ancientGroup.add(ancientPlaquesMesh);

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

  async function ensureMinglunInterior() {
    if (minglunIntMounted) return;
    if (!minglunIntPromise) {
      minglunIntPromise = loadModels(['mingluntang_interior'], false).then(() => {
        if (minglunIntMounted) return;
        minglunIntMounted = true;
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

        interiorZones.push({
          era: 'ancient',
          x: 0,
          z: -48.5,
          radius: 30,
          objects: [minglunIn, minglunScreen, minglunPlum, mlCoupletL, mlCoupletR, wobeiFace],
        });
      });
    }
    return minglunIntPromise;
  }

  function ensureEraInteriors(era) {
    ensureDachengInterior();
    if (era === 'modern' && modernBuilt) ensureModernWingInterior();
    if (era === 'ancient' && ancientBuilt) ensureMinglunInterior();
  }

  if (initialEra === 'modern') mountModernEra();
  else mountAncientEra();

  // Stream interiors in low-priority background task after critical first paint!
  scheduleBackgroundTask(() => ensureEraInteriors(initialEra), 420);

  let currentEra = initialEra;
  let allowInactiveDispose = false;
  let inactiveDisposeTimer = null;

  function disposeEraCacheIfInactive(targetEra) {
    if (!allowInactiveDispose || targetEra === currentEra) return;
    const filesToDrop = targetEra === 'modern'
      ? [...MODERN_EXTERIOR_FILES, 'modern_wing_interiors']
      : [...ANCIENT_EXTERIOR_FILES, 'mingluntang_interior'];
    for (const fname of filesToDrop) {
      const cached = glbCache[fname];
      if (!cached) continue;
      cached.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m?.aoMap) m.aoMap.dispose();
          }
        }
      });
      delete glbCache[fname];
    }
  }

  async function setEra(era) {
    currentEra = era;
    if (inactiveDisposeTimer) {
      clearTimeout(inactiveDisposeTimer);
      inactiveDisposeTimer = null;
    }
    if (era === 'modern' && !modernBuilt) {
      await loadModels(MODERN_EXTERIOR_FILES, false);
      mountModernEra();
    } else if (era === 'ancient' && !ancientBuilt) {
      await loadModels(ANCIENT_EXTERIOR_FILES, false);
      mountAncientEra();
    }
    scheduleBackgroundTask(() => ensureEraInteriors(era), 120);
    const isAncient = era === 'ancient';
    ancientGroup.visible = isAncient;
    modernGroup.visible = !isAncient;
    ginkgoGrove.setEra(era);
    if (onShadowDirty) onShadowDirty();

    if (allowInactiveDispose) {
      const staleEra = isAncient ? 'modern' : 'ancient';
      inactiveDisposeTimer = setTimeout(() => disposeEraCacheIfInactive(staleEra), 45000);
    }
  }

  ancientGroup.visible = initialEra === 'ancient';
  modernGroup.visible = initialEra === 'modern';
  ginkgoGrove.setEra(initialEra);

  return {
    sharedGroup,
    ancientGroup,
    modernGroup,
    interactableMeshes,
    smallPoiMeshes,
    landmarkHitMeshes: landmarkHitMeshes.filter((m) => !!m.userData.interactable),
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
    isGateAnimating() {
      return Math.abs(gateOpenRatio - gateTargetOpen) > 0.004;
    },
    setTreeCanopyShadow(enabled) {
      ginkgoGrove.setCanopyShadow(enabled);
    },
    setDisposeInactiveEra(enabled) {
      allowInactiveDispose = !!enabled;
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
        if (!cameraPos || (cameraPos.x < 10 && Math.hypot(cameraPos.x + 89.5, cameraPos.z + 44.0) < 155)) {
          flagAnim.update(elapsed);
        }
      }
      if (cameraPos) {
        const highAerial = cameraPos.y > 14.0;
        if (!highAerial) {
          if (!dachengIntMounted && Math.hypot(cameraPos.x, cameraPos.z + 23.5) <= 44) ensureDachengInterior();
          if (currentEra === 'modern' && !modernWingIntMounted && Math.hypot(cameraPos.x - 36.0, cameraPos.z + 11.0) <= 46) ensureModernWingInterior();
          if (currentEra === 'ancient' && !minglunIntMounted && Math.hypot(cameraPos.x, cameraPos.z + 48.5) <= 42) ensureMinglunInterior();
        }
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
      if (gateLeafL && gateLeafR && Math.abs(gateOpenRatio - gateTargetOpen) > 0.0005) {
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
