import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl, scheduleBackgroundTask, loadWithRetry, mapWithConcurrency } from './quality.js';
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

// 24 Shared Authentic Ginkgo Trees (clear of Ancient Mingluntang |x|<=11, z in [-53.4,-44.6], West Road x in [-24.3,-20.1], and Modern L-Wall z=-69.5!)
const GINKGO_LOCATIONS = [
  // East 80m Ginkgo Forest Belt (12 trees, shifted cleanly south of Modern L-Wall z=-69.5)
  [20.4, -7.5, 1.08, 0.4],
  [20.6, -15.5, 1.12, 2.1],
  [20.4, -24.5, 1.06, 4.0],
  [23.5, 4.0, 1.04, 1.3],
  [22.0, 13.0, 1.02, 3.6],
  [24.5, 22.0, 0.98, 5.1],
  [19.5, 30.0, 0.96, 0.9],
  [25.5, -31.5, 1.08, 2.8],
  [27.0, -40.5, 1.10, 4.6],
  [27.5, -50.5, 1.06, 1.7],
  [27.5, -60.5, 1.04, 3.2],
  [27.5, -66.2, 1.00, 5.4],
  // North Grove framing Dacheng Hall (central sightline to 小花园 & North Plaza kept open; 100% clear of Ancient Mingluntang!)
  [-14.5, -37.2, 1.02, 1.9],
  [14.5, -37.2, 1.02, 4.4],
  [-16.8, -46.2, 0.96, 2.6],
  [16.8, -46.2, 0.96, 5.0],
  // West Courtyard & Lingxing Plaza Framing Ginkgos (strictly clear of West Road, 向下楼梯 & Ancient West Cloister!)
  [-18.2, -3.5, 1.06, 1.1],
  [-18.2, -33.5, 1.04, 5.3],
  [-16.5, 6.5, 1.02, 2.4],
  [-16.5, 16.5, 0.98, 0.6],
  [-16.5, 27.5, 0.96, 4.2],
  [-14.2, 39.2, 0.85, 1.5],
  [15.5, 41.0, 0.95, 3.8],
];

// Modern-Only Garden Ginkgos (Dacheng North 小花园 graceful accents & Jiashu East/North 小园 — hidden in Ancient era!)
const MODERN_GINKGO_LOCATIONS = [
  [-9.5, -47.5, 0.78, 1.3],
  [9.5, -47.5, 0.78, 4.1],
  [76.0, -78.0, 1.00, 1.4],
  [56.0, -94.5, 0.98, 4.9],
  [79.0, -94.5, 0.96, 2.2],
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
    name: '长洲县学大成殿（苏州古城保护展示馆）',
    era: 'both',
    position: [0, 5.0, -18.0],
    enterViewpoint: 'dacheng_in',
    enterLabelModern: '进入展示馆',
    enterLabelAncient: '进入先师庙',
    subtitle: '苏州市文物保护单位 · 明嘉靖二十年迁建 · 清光绪八年(1882)重建 · 2020改建展示馆',
    description: '面阔七间32米、进深六檩17米、高约18米，重檐歇山顶扁作梁架，正门上方悬「大成殿」竖匾与「德润文光」校训横匾。明嘉靖为「先师庙」木主神龛；当代于2020年改造为「苏州历史文化名城保护展示馆」（2024年五一首次对公众开放），内设纯白弧形二层夹层、《又见姑苏繁华梦》大屏与古城全城沙盘、平江街区模型、山塘街木雕长卷、古典园林百园之城与古城肌理等实景展陈。',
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
    enterViewpointAncient: 'classroom_in',
    enterLabelAncient: '进入明伦堂',
    subtitle: '明 · 长洲县学讲学正堂（含洪武卧碑）',
    description: '悬山青瓦、粉墙马头墙规制。堂内设韩训导讲坛与十二张书案，东壁恭立「明太祖洪武卧碑」。',
  },
  {
    id: 'modern_wings',
    name: '东翼 · 平江书院、润德楼与嘉树楼（可入内）',
    era: 'modern',
    position: [60, 6.0, -45.0],
    enterViewpointModern: 'classroom_in',
    enterLabelModern: '进入六(5)班',
    subtitle: '今 · 图书馆与西侧楼梯(上)/雨棚 · 润德楼(3F) · 11号楼(3F) · 嘉树楼及东/北小园',
    description: '银杏大道东沿布置图书馆与西侧上行楼梯、贯穿各排的南北雨棚；由南向北依次为图书馆、两进小园与两排3层教学楼（润德楼2F左为六(5)班、右为六年级办公室）及靠西高挑的「嘉树楼」，嘉树楼东侧与北侧均留出苏式小园。',
  },
  {
    id: 'changyuan_pavilion',
    name: '西南区 · 长元学斋双合院综合体（可入内）',
    era: 'modern',
    position: [-50, 4.5, 33.0],
    enterViewpointModern: 'changyuan_in',
    enterLabelModern: '进入德润大礼堂',
    subtitle: '今 · 干将路与平江路口新建江南文化传习中心（地上3845/地下3040㎡）',
    description: '2021年西区建筑整治改造新建的双进围合苏式院落综合体，含可步入的东院德润报告厅、书画非遗传习室以及紧贴平江路的西院综合楼群。',
  },
  {
    id: 'sports_field',
    name: '西侧行健空间 · 200m跑道与四连片篮球场',
    era: 'modern',
    position: [-46.5, 3.0, -34.0],
    enterViewpointModern: 'pe_in',
    enterLabelModern: '进入行健体育室',
    subtitle: '今 · 大成殿正西侧南北向塑胶操场 · 2×2标准篮球场 · 西北综合楼',
    description: '紧邻大成殿西侧的200米环形红塑胶跑道，内场规整划设4片标准室外篮球场，配西侧体育辅助配房、升旗台与西北教学楼。',
  },
  {
    id: 'north_teaching',
    name: '殿后52m文保控建广场 & 正北主教学楼',
    era: 'modern',
    position: [2.0, 6.0, -78.0],
    enterViewpointModern: 'principal_in',
    enterLabelModern: '进入校长室/行政',
    subtitle: '今 · 文保北控50米开阔条石广场 · 正北54米一字型启智主楼',
    description: '严格遵循苏州市文保单位“北至保护范围外50米”控建红线，大成殿后留出52米古树与条石礼仪广场，最北端矗立一字型主教学楼。',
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

function prepareInstancedGeometry(mesh) {
  // Zero-copy quantized geometry reuse (preserves Int16 KHR_mesh_quantization -> 50% less GPU vertex VRAM!)
  // Only falls back to Float32 baking if the source node carries a mirrored (negative-determinant) transform.
  if (mesh.matrixWorld.determinant() >= 0) {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    return { geo: mesh.geometry, localMatrix: mesh.matrixWorld };
  }
  const geo = mesh.geometry.clone();
  for (const attrName of ['position', 'normal']) {
    const attr = geo.attributes[attrName];
    if (!attr) continue;
    if (attr.isInterleavedBufferAttribute || attr.normalized || !(attr.array instanceof Float32Array)) {
      const arr = new Float32Array(attr.count * attr.itemSize);
      for (let i = 0; i < attr.count; i++) {
        arr[i * 3] = attr.getX(i);
        arr[i * 3 + 1] = attr.getY(i);
        arr[i * 3 + 2] = attr.getZ(i);
      }
      geo.setAttribute(attrName, new THREE.BufferAttribute(arr, attr.itemSize, false));
    }
  }
  geo.applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return { geo, localMatrix: null };
}

function freezeStaticSubtree(root, dynamicSet = null) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (dynamicSet && dynamicSet.has(o)) return;
    if (o.isMesh || o.isInstancedMesh) {
      o.matrixAutoUpdate = false;
    }
  });
}

/**
 * Instantiates all Ancient Ginkgo Trees using ONLY 3 InstancedMeshes (trunk, canopy, tree_ring)
 * + 2 InstancedMeshes for contact shadows & fallen golden leaf carpet (5 Draw Calls for all trees!).
 */
function buildInstancedGinkgoGrove(parent, ginkgoRoot, locations = GINKGO_LOCATIONS) {
  ginkgoRoot.updateMatrixWorld(true);
  const trunkNode = findGroupNode(ginkgoRoot, 'ginkgo/trunk');
  const canopyNode = findGroupNode(ginkgoRoot, 'ginkgo/canopy');
  const ringNode = findGroupNode(ginkgoRoot, 'ginkgo/tree_ring');

  const count = locations.length;
  const dummy = new THREE.Object3D();
  const composedMat = new THREE.Matrix4();

  function makeInstsFromNode(node, { castShadow = true, receiveShadow = true, scaleMult = 1.0, cloneMat = false } = {}) {
    if (!node) return [];
    const meshes = [];
    if (node.isMesh) meshes.push(node);
    else node.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const out = [];
    for (const mesh of meshes) {
      const { geo, localMatrix } = prepareInstancedGeometry(mesh);
      const mat = cloneMat && mesh.material ? mesh.material.clone() : mesh.material;
      const inst = new THREE.InstancedMesh(geo, mat, count);
      inst.castShadow = castShadow;
      inst.receiveShadow = receiveShadow;
      locations.forEach(([gx, gz, sc, ry], i) => {
        dummy.position.set(gx, 0, gz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(sc * scaleMult);
        dummy.updateMatrix();
        if (localMatrix) {
          composedMat.multiplyMatrices(dummy.matrix, localMatrix);
          inst.setMatrixAt(i, composedMat);
        } else {
          inst.setMatrixAt(i, dummy.matrix);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.computeBoundingBox();
      inst.frustumCulled = true;
      parent.add(inst);
      out.push(inst);
    }
    return out;
  }

  const trunkInsts = makeInstsFromNode(trunkNode, { castShadow: true, receiveShadow: true });
  const canopyInsts = makeInstsFromNode(canopyNode, { castShadow: true, receiveShadow: false, cloneMat: true });
  const ringInsts = makeInstsFromNode(ringNode, { castShadow: false, receiveShadow: true });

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
  locations.forEach(([gx, gz, sc], i) => {
    dummy.position.set(gx, 0.028, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  });
  shadowInst.instanceMatrix.needsUpdate = true;
  shadowInst.computeBoundingSphere();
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
  locations.forEach(([gx, gz], tIdx) => {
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
  carpetInst.instanceMatrix.needsUpdate = true;
  carpetInst.computeBoundingSphere();
  parent.add(carpetInst);

  const SEASON_CANOPY_TINTS = {
    spring: 0x6ca848,
    summer: 0x3b7d34,
    autumn: 0xeeb834,
    winter: 0xd49a2a,
  };

  return {
    trunkInst: trunkInsts[0] || null,
    canopyInst: canopyInsts[0] || null,
    ringInst: ringInsts[0] || null,
    setEra(era) {
      for (const r of ringInsts) r.visible = era === 'modern';
    },
    setSeason(season = 'autumn') {
      const hex = SEASON_CANOPY_TINTS[season] ?? 0xeeb834;
      for (const c of canopyInsts) {
        if (c?.material?.color) {
          const isInner = (c.material.name || '').toLowerCase().includes('inner');
          c.material.color.setHex(isInner && season === 'autumn' ? 0xb87618 : hex);
        }
      }
      carpetInst.visible = season === 'autumn' || season === 'winter';
    },
    setCanopyShadow(enabled) {
      for (const c of canopyInsts) c.castShadow = !!enabled;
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
  const composedMat = new THREE.Matrix4();

  ebikeRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const { geo, localMatrix } = prepareInstancedGeometry(obj);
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
      if (localMatrix) {
        composedMat.multiplyMatrices(dummy.matrix, localMatrix);
        inst.setMatrixAt(i, composedMat);
      } else {
        inst.setMatrixAt(i, dummy.matrix);
      }
      if (isPaintBody) {
        inst.setColorAt(i, new THREE.Color(EBIKE_PAINT_PALETTE[i % EBIKE_PAINT_PALETTE.length]));
      } else if (isHelmet) {
        inst.setColorAt(i, new THREE.Color([0xe8b82c, 0x3b82b8, 0xd45248, 0xf0ece2][i % 4]));
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = true;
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
  shInst.instanceMatrix.needsUpdate = true;
  shInst.computeBoundingSphere();
  shInst.frustumCulled = true;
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
 * Helper to create multi-instance prop/building batches from a single Forma bucket node (cuts 10-50 clones to 2-6 Draw Calls!).
 * Preserves KHR_mesh_quantization Int16 vertex buffers (zero Float32 decompression!) & enables accurate frustum culling.
 * Supports both uniform scale [x, y, z, ry, s] and non-uniform scale [x, y, z, ry, sx, sy, sz].
 */
function addInstancedPropBucket(parent, protoNode, transforms, { castShadow = false } = {}) {
  if (!protoNode || transforms.length === 0) return [];
  protoNode.updateMatrixWorld(true);
  const dummy = new THREE.Object3D();
  const composedMat = new THREE.Matrix4();
  const created = [];

  protoNode.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const { geo, localMatrix } = prepareInstancedGeometry(obj);
    const inst = new THREE.InstancedMesh(geo, obj.material, transforms.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    transforms.forEach((tr, i) => {
      const [x, y, z, ry = 0, sx = 1, sy = sx, sz = sx] = tr;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      if (localMatrix) {
        composedMat.multiplyMatrices(dummy.matrix, localMatrix);
        inst.setMatrixAt(i, composedMat);
      } else {
        inst.setMatrixAt(i, dummy.matrix);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.computeBoundingBox();
    inst.frustumCulled = true;
    parent.add(inst);
    created.push(inst);
  });
  return created;
}

export async function buildCampus(scene, initialEra = 'modern', onProgress, { onShadowDirty } = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const glbCache = {};
  const inflightLoads = {};

  async function loadModels(names, reportProgress = false, concurrency = 6) {
    let done = 0;
    await mapWithConcurrency(names, concurrency, async (name) => {
      if (!glbCache[name]) {
        if (!inflightLoads[name]) {
          const prefetched = typeof window !== 'undefined' ? window.__pjsyHeroBuffers?.[name] : null;
          if (prefetched) {
            delete window.__pjsyHeroBuffers[name];
          }
          inflightLoads[name] = loadWithRetry(async () => {
            if (prefetched) {
              try {
                const buf = await prefetched;
                if (buf && buf.byteLength > 0) {
                  return await loader.parseAsync(buf, '');
                }
              } catch {
                // Fallback to direct GLTFLoader fetch
              }
            }
            return loader.loadAsync(assetUrl(`models/${name}.glb`));
          })
            .then((gltf) => {
              glbCache[name] = gltf.scene;
              delete inflightLoads[name];
              return gltf.scene;
            })
            .catch((err) => {
              delete inflightLoads[name];
              throw err;
            });
        }
        await inflightLoads[name];
      }
      done += 1;
      if (reportProgress && onProgress) onProgress(done / names.length, name);
    });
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
  const wallOccluderCache = { modern: null, ancient: null };
  const dynamicNodes = new Set();

  function tagInteractable(obj, meta) {
    obj.userData.interactable = meta;
    interactableMeshes.push(obj);
    if (meta?.isSmallPoi) {
      smallPoiMeshes.push(obj);
    }
  }

  function registerOccluderMesh(mesh, bucket) {
    mesh.updateMatrixWorld(true);
    let box = null;
    if (mesh.isInstancedMesh) {
      if (!mesh.boundingBox) mesh.computeBoundingBox();
      box = mesh.boundingBox ? mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld) : new THREE.Box3().setFromObject(mesh);
    } else {
      box = new THREE.Box3().setFromObject(mesh);
    }
    mesh.userData.__worldBox = box;
    wallOccluders[bucket].push(mesh);
    wallOccluderCache.modern = null;
    wallOccluderCache.ancient = null;
  }

  function addLandmarkHitBox(parent, x, y, z, w, h, d, meta, occluderBucket = null) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hiddenProxyMat);
    box.position.set(x, y, z);
    box.userData.interactable = meta;
    parent.add(box);
    landmarkHitMeshes.push(box);
    if (occluderBucket) {
      registerOccluderMesh(box, occluderBucket);
    }
    return box;
  }

  function registerOccluders(root, bucket) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      let cur = o;
      while (cur && cur !== root) {
        if (/interior|wing_classroom|wing_library|changyuan_in|sannex_in|campus_in|runde_in|library_in/i.test(cur.name || '')) return;
        cur = cur.parent;
      }
      registerOccluderMesh(o, bucket);
    });
  }

  // 1. Tier-1 Critical Hero Exterior Shell ONLY (8 core models -> ultra-fast first paint!)
  //    Tier-2 secondary props/wings & Tier-3 interiors stream in background immediately after first frame!
  const SHARED_HERO_FILES = ['dacheng_hall', 'panchi_bridge', 'ginkgo_tree'];
  const MODERN_HERO_FILES = [
    'modern_south_gate',
    'modern_academic_wing',
    'modern_library_hall',
    'modern_changyuan_pavilion',
    'modern_campus_buildings',
    'modern_runde_hall',
  ];
  const MODERN_SECONDARY_FILES = [
    'courtyard_details',
    'modern_changyuan_west',
    'modern_sports_annex',
    'modern_campus_props',
    'prop_ebike',
  ];
  const ANCIENT_EXTERIOR_FILES = [
    'courtyard_details',
    'ancient_lingxing_gate',
    'ancient_screen_wall',
    'ancient_dacheng_gate',
    'ancient_cloister',
    'ancient_mingluntang',
    'ancient_zunjingge',
    'ancient_props',
  ];

  const firstBatch = [
    ...SHARED_HERO_FILES,
    ...(initialEra === 'ancient' ? ANCIENT_EXTERIOR_FILES : MODERN_HERO_FILES),
  ];
  await loadModels(firstBatch, true, 6);

  // === SHARED HISTORICAL ANCHORS ===
  const dacheng = enhanceModelMaterials(glbCache.dacheng_hall);
  dacheng.position.set(0, 0, -18.0);
  sharedGroup.add(dacheng);
  tagInteractable(dacheng, LANDMARK_META[0]);
  registerOccluders(dacheng, 'shared');

  addLandmarkHitBox(sharedGroup, 0, 7.5, -22.5, 33, 15, 18, LANDMARK_META[0]);

  // Authentic vertical indigo-gold "大成殿" plaque between eaves (verified from real photos sohu_03.jpg & allin1_1.jpg)
  const dachengPlaque = createPlaqueMesh('大成殿', 1.32, 2.04, 'dacheng_vert_blue');
  dachengPlaque.position.set(0, 8.70, -18.0 + 0.78);
  sharedGroup.add(dachengPlaque);

  // Authentic modern horizontal "德润文光" motto plaque right above the open front lattice doors (sohu_03.jpg)
  const derunPlaque = createPlaqueMesh('德润文光', 3.72, 1.08, 'derun_wenguang');
  derunPlaque.position.set(0, 5.26, -18.0 + 0.96);
  modernGroup.add(derunPlaque);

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

  // Shared Ancient Ginkgo Trees in 3 InstancedMeshes (strictly clear of Ancient Mingluntang & West Road!)
  // + Separate Modern-Only Garden Ginkgos in modernGroup (Dacheng North 小花园 & Jiashu East/North 小园)
  const ginkgoProto = enhanceModelMaterials(glbCache.ginkgo_tree, { isTree: true });
  const ginkgoGrove = buildInstancedGinkgoGrove(sharedGroup, ginkgoProto, GINKGO_LOCATIONS);
  const modernGinkgoGrove = buildInstancedGinkgoGrove(modernGroup, ginkgoProto, MODERN_GINKGO_LOCATIONS);

  // Tier-2 Instanced Courtyard Details (mounted automatically once courtyard_details streams in!)
  let courtyardDetailsMounted = false;
  function mountCourtyardDetails() {
    if (courtyardDetailsMounted || !glbCache.courtyard_details) return;
    courtyardDetailsMounted = true;
    const detailRoot = enhanceModelMaterials(glbCache.courtyard_details);
    const taihuProto = findGroupNode(detailRoot, 'detail/taihu_rock');
    const bambooProto = findGroupNode(detailRoot, 'detail/bamboo_clump');
    const sharedDetailGroup = new THREE.Group();
    const modernDetailGroup = new THREE.Group();
    addInstancedPropBucket(sharedDetailGroup, taihuProto, [
      [-19.2, 0, -6.5, 0.4, 1.05], [19.2, 0, -6.5, -0.5, 1.0],
      [-14.0, 0, 27.0, 1.2, 0.9], [14.0, 0, 27.0, -1.0, 0.9],
    ]);
    addInstancedPropBucket(sharedDetailGroup, bambooProto, [
      [-18.5, 0, -5.0, 0.2, 1.0], [22.0, 0, -5.0, 1.1, 1.0],
      [-18.5, 0, -31.5, 2.0, 1.0], [22.0, 0, -29.0, 0.7, 1.0],
      [-18.5, 0, 22.0, 1.5, 1.0], [18.5, 0, 22.0, 2.6, 1.0],
    ]);
    addInstancedPropBucket(modernDetailGroup, taihuProto, [
      [-8.5, 0, -43.0, 0.5, 1.0], [8.5, 0, -52.0, -0.7, 1.0],
      [53.0, 0, -29.2, 0.6, 0.95], [67.0, 0, -51.5, -0.4, 0.92],
      [82.0, 0, -77.5, 0.8, 1.12], [62.0, 0, -94.5, -0.6, 1.05], [82.0, 0, -94.5, 1.1, 1.0],
    ]);
    addInstancedPropBucket(modernDetailGroup, bambooProto, [
      [-12.5, 0, -52.5, 0.8, 1.0], [12.5, 0, -42.5, 1.9, 1.0],
      [84.5, 0, -82.0, 0.9, 1.08], [50.0, 0, -96.5, 2.2, 1.02], [85.0, 0, -96.5, 1.4, 1.0],
    ]);
    addInstancedPropBucket(sharedDetailGroup, findGroupNode(detailRoot, 'detail/hanging_lantern'), [
      [-13.0, 5.25, -15.85], [-8.8, 5.25, -15.85], [-4.6, 5.25, -15.85],
      [4.6, 5.25, -15.85], [8.8, 5.25, -15.85], [13.0, 5.25, -15.85],
    ]);
    sharedGroup.add(sharedDetailGroup);
    modernGroup.add(modernDetailGroup);
    freezeStaticSubtree(sharedDetailGroup, dynamicNodes);
    freezeStaticSubtree(modernDetailGroup, dynamicNodes);
  }
  if (glbCache.courtyard_details) mountCourtyardDetails();

  // Lazy Streamed Interior Zones (mounted in idle background or immediately when entering indoor range!)
  const interiorZones = [];
  let dachengIntMounted = false;
  let modernWingIntMounted = false;
  let modernCampusIntMounted = false;
  let minglunIntMounted = false;
  let dachengIntPromise = null;
  let modernWingIntPromise = null;
  let modernCampusIntPromise = null;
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
          const coupletL = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '道冠百王师表万代' });
          coupletL.position.set(-1.95, 3.85, -28.04);
          const coupletR = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '德参天地教泽群伦' });
          coupletR.position.set(1.95, 3.85, -28.04);
          ancientGroup.add(coupletL, coupletR);

          const shrineBatch = createPlaqueBatchBuilder();
          // Authentic Ming Jiajing (1541) 先师庙 plaque flush on front canopy cornice (removed anachronistic 1684 Qing Kangxi plaque!)
          shrineBatch.add('先师庙', 3.4, 0.92, 'ancient_gold', { pos: [0, 6.26, -27.90] });
          // Authentic Four Correlates (四配 — 东西相向: East +X faces West = 颜子/子思子; West -X faces East = 曾子/孟子!)
          shrineBatch.add('复圣颜子', 0.34, 0.84, 'ancient_gold', { pos: [5.40, 2.94, -28.85], rotY: -Math.PI / 2 });
          shrineBatch.add('述圣子思子', 0.34, 0.84, 'ancient_gold', { pos: [5.40, 2.94, -27.15], rotY: -Math.PI / 2 });
          shrineBatch.add('宗圣曾子', 0.34, 0.84, 'ancient_gold', { pos: [-5.40, 2.94, -28.85], rotY: Math.PI / 2 });
          shrineBatch.add('亚圣孟子', 0.34, 0.84, 'ancient_gold', { pos: [-5.40, 2.94, -27.15], rotY: Math.PI / 2 });
          // Authentic Ming Ten Savants (十哲 — East 5 & West 5 flanking altars facing inward!)
          const eastFive = ['先贤闵子损', '先贤冉子雍', '先贤端木子赐', '先贤仲子由', '先贤卜子商'];
          const westFive = ['先贤冉子耕', '先贤宰予', '先贤冉子求', '先贤言子偃', '先贤颛孙子师'];
          eastFive.forEach((lbl, idx) => {
            shrineBatch.add(lbl, 0.26, 0.68, 'ancient_gold', { pos: [13.60, 2.78, -20.8 - idx * 1.5], rotY: -Math.PI / 2 });
          });
          westFive.forEach((lbl, idx) => {
            shrineBatch.add(lbl, 0.26, 0.68, 'ancient_gold', { pos: [-13.60, 2.78, -20.8 - idx * 1.5], rotY: Math.PI / 2 });
          });
          shrineBatch.add('至圣先师孔子神位', 0.80, 1.52, 'ancient_gold', { pos: [0, 3.30, -28.94] });
          const shrinePlaquesMesh = shrineBatch.build();
          ancientGroup.add(shrinePlaquesMesh);

          const confuciusHit = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.8), hiddenProxyMat);
          confuciusHit.position.set(0, 3.30, -28.94);
          ancientGroup.add(confuciusHit);
          tagInteractable(confuciusHit, {
            name: '至圣先师孔子神位 · 四配十哲（明嘉靖礼制）',
            role: '明代先师庙正位神龛',
            era: 'ancient',
            isSmallPoi: true,
            position: [0, 3.30, -28.94],
            subtitle: '明嘉靖九年(1530)正祀典 · 罢塑像设木主 · 东配颜思、西配曾孟、东西十哲',
            description: '遵明嘉靖正祀典，正殿称「先师庙」，中设「至圣先师孔子神位」木主，东配复圣颜子与述圣子思子、西配宗圣曾子与亚圣孟子（东西相向），两厢分列十哲从祀，供案陈设爵、笾豆、簠簋、帛篚与祝版。',
          });

          const orchestraHit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.8), hiddenProxyMat);
          orchestraHit.position.set(-4.8, 2.6, -23.2);
          ancientGroup.add(orchestraHit);
          tagInteractable(orchestraHit, {
            name: '十六枚编钟编磬与明代八音雅乐',
            role: '释奠礼乐器陈设',
            era: 'ancient',
            isSmallPoi: true,
            position: [-4.8, 2.6, -23.2],
            subtitle: '金声玉振 · 十六枚编钟、十六枚倨句玉磬、建鼓、柷敔与琴瑟',
            description: '县学春秋释奠礼奏雅乐：西设十六枚青铜编钟与建鼓，东设十六枚折角L形玉编磬及起乐「柷」、止乐「敔」，堂前配古琴与大瑟，合称“八音克谐”。',
          });

          interiorZones.push({
            era: 'ancient',
            x: 0,
            z: -23.5,
            radius: 34,
            objects: [ancientShrine, shrinePlaquesMesh, coupletL, coupletR, confuciusHit, orchestraHit],
          });
        }

        if (modernMuseum) {
          modernMuseum.position.set(0, 0, -18.0);
          modernGroup.add(modernMuseum);
          const museumObjects = [modernMuseum];
          const addMuseumObj = (obj) => {
            modernGroup.add(obj);
            museumObjects.push(obj);
            return obj;
          };

          // 1) South Entrance Foyer: Vertical glowing animated 《平江图》 screen + Song 《平江图》 stele rubbing lightbox
          const foyerDigital = createCulturalArtworkMesh('pingjiang_digital_pillar', 1.34, 2.58);
          foyerDigital.position.set(0.0, 2.68, -21.02);
          addMuseumObj(foyerDigital);

          const steleRad = (24 * Math.PI) / 180;
          const steleFace = createCulturalArtworkMesh('pingjiang_stele_rubbing', 1.38, 2.48);
          steleFace.position.set(-4.55 + Math.sin(steleRad) * 0.16, 2.64, -20.25 + Math.cos(steleRad) * 0.16);
          steleFace.rotation.y = steleRad;
          addMuseumObj(steleFace);

          // 2) Central Multimedia Theater: Giant 《又见姑苏繁华梦》 main screen + 2 angled side wing screens
          const mainScreen = createCulturalArtworkMesh('youjian_gusu_screen', 6.02, 3.40, { title: '又见姑苏繁华梦' });
          mainScreen.position.set(0.0, 4.30, -27.68);
          addMuseumObj(mainScreen);

          const wingRad = (34 * Math.PI) / 180;
          const wingL = createCulturalArtworkMesh('youjian_gusu_screen', 1.70, 2.52, { title: '姑苏胜景' });
          wingL.position.set(-3.92 + Math.sin(wingRad) * 0.12, 4.18, -27.18 + Math.cos(wingRad) * 0.12);
          wingL.rotation.y = wingRad;
          addMuseumObj(wingL);

          const wingR = createCulturalArtworkMesh('youjian_gusu_screen', 1.70, 2.52, { title: '水城文脉' });
          wingR.position.set(3.92 - Math.sin(wingRad) * 0.12, 4.18, -27.18 + Math.cos(wingRad) * 0.12);
          wingR.rotation.y = -wingRad;
          addMuseumObj(wingR);

          // 3) East Wing: Red Xi Jinping quote plaque, 3 intro banners, 苏州名城保护法规体系, 4 古城肌理 banners, skyline heights counter & 2 vertical kiosks
          const eastRed = createCulturalArtworkMesh('xi_red_quote', 1.56, 1.08, {
            title: '—— 习近平',
            lines: ['“历史文化是城市的灵魂，', '要像爱惜自己的生命一样', '保护好城市历史文化遗产。”'],
          });
          eastRed.position.set(5.90, 2.78, -17.73);
          eastRed.rotation.y = Math.PI;
          addMuseumObj(eastRed);

          const introBannerSpecs = [
            { x: 7.75, title: '千年古城', sub: '名城典范', accent: '#2c6b8e', lines: ['2500多年以来', '城址未变 格局依旧'] },
            { x: 9.05, title: '遗产名城', sub: '遗产典范', accent: '#365878', lines: ['历史悠久', '独具魅力的吴文化'] },
            { x: 10.35, title: '宜居天堂', sub: '发展典范', accent: '#2a787c', lines: ['物华天宝 人杰地灵', '历久而弥新'] },
          ];
          for (const b of introBannerSpecs) {
            const bm = createCulturalArtworkMesh('exhibit_tall_banner', 1.06, 3.15, b);
            bm.material = bm.material.clone();
            bm.material.side = THREE.DoubleSide;
            bm.position.set(b.x, 3.92, -17.85);
            bm.rotation.y = Math.PI;
            addMuseumObj(bm);
          }

          const lawChart = createCulturalArtworkMesh('suzhou_law_matrix', 3.85, 2.15);
          lawChart.position.set(14.20, 3.48, -21.15);
          lawChart.rotation.y = -Math.PI / 2;
          addMuseumObj(lawChart);

          const textureBannerSpecs = [
            { z: -24.10, title: '视 廊', sub: 'VISUAL GALLERY', accent: '#4d7850', lines: ['虎丘/北寺/瑞光/双塔/寒山寺', '5处古塔视线走廊通透保护'] },
            { z: -25.45, title: '建 筑', sub: 'ARCHITECTURE', accent: '#9a7c42', lines: ['坡屋顶 · 檐口最高双控', '黑白色灰 · 淡素雅特色'] },
            { z: -26.80, title: '街 巷', sub: 'STREETS & LANES', accent: '#36628c', lines: ['小桥流水人家生活画卷', '曲折变化韵律街巷肌理'] },
            { z: -28.15, title: '水 系', sub: 'RIVER SYSTEM', accent: '#34725a', lines: ['水陆并行 · 河街相邻', '东方水城双棋盘水网'] },
          ];
          for (const tb of textureBannerSpecs) {
            const bm = createCulturalArtworkMesh('exhibit_tall_banner', 1.12, 3.05, tb);
            bm.position.set(14.16, 3.96, tb.z);
            bm.rotation.y = -Math.PI / 2;
            addMuseumObj(bm);
          }

          const skylinePanel = createCulturalArtworkMesh('skyline_heights_panel', 5.20, 0.92);
          skylinePanel.position.set(13.00, 2.24, -26.55);
          skylinePanel.rotation.order = 'YXZ';
          skylinePanel.rotation.y = -Math.PI / 2;
          skylinePanel.rotation.x = -Math.PI / 2 + (14 * Math.PI) / 180;
          addMuseumObj(skylinePanel);

          const kiosk1 = createCulturalArtworkMesh('kiosk_ui_screen', 0.72, 1.24, {
            title: '塔寺保护',
            lines: ['长洲县学大成殿', '甲辰巷砖塔', '瑞光塔', '罗汉院双塔'],
          });
          kiosk1.position.set(9.26, 2.66, -21.85);
          kiosk1.rotation.y = -Math.PI / 2;
          addMuseumObj(kiosk1);

          const kiosk2 = createCulturalArtworkMesh('kiosk_ui_screen', 0.72, 1.24, {
            title: '基础设施规划',
            lines: ['古城空间视廊', '古典园林保护', '古建老宅活化', '架空线整治入地'],
          });
          kiosk2.position.set(9.26, 2.66, -26.55);
          kiosk2.rotation.y = -Math.PI / 2;
          addMuseumObj(kiosk2);

          // 4) North Rear Planning & Classical Gardens Zone
          const planArchProj = createCulturalArtworkMesh('planning_arch_proj', 4.10, 2.18);
          planArchProj.position.set(9.00, 3.12, -29.42);
          addMuseumObj(planArchProj);

          const histDistMap = createCulturalArtworkMesh('historic_districts_map', 3.15, 0.86);
          histDistMap.position.set(4.25, 2.18, -29.12);
          histDistMap.rotation.x = -Math.PI / 2 + 0.16;
          addMuseumObj(histDistMap);

          const northRed = createCulturalArtworkMesh('xi_red_quote', 1.48, 0.98, {
            title: '—— 习近平',
            lines: ['“既要保护历史文化底蕴，', '让历史文化和现代生活', '融为一体。”'],
          });
          northRed.position.set(4.25, 3.16, -30.08);
          addMuseumObj(northRed);

          const ringWall = createCulturalArtworkMesh('ring_moat_taohuawu', 4.85, 2.75);
          ringWall.position.set(-7.60, 3.30, -30.10);
          addMuseumObj(ringWall);

          const gardensMap = createCulturalArtworkMesh('classical_gardens_map', 2.38, 1.15);
          gardensMap.position.set(-7.60, 2.15, -26.75);
          gardensMap.rotation.x = -Math.PI / 2;
          addMuseumObj(gardensMap);

          // 5) West Wing: 6 Master Planners vertical banners + Shantang Street painted scroll & counter graphics
          const masterBanners = [
            { z: -19.20, title: '贝聿铭', sub: '与苏州博物馆', accent: '#2c5884', lines: ['现代建筑大师', '不高不大不突出'] },
            { z: -20.00, title: '齐 康', sub: '与古城风貌', accent: '#566d82', lines: ['建筑学者院士', '保护江南水城肌理'] },
            { z: -20.80, title: '阮仪三', sub: '与平江历史街区', accent: '#2b5888', lines: ['古城保护卫士', '留住平江原真风貌'] },
            { z: -21.60, title: '谢孝思', sub: '与苏州文化', accent: '#24476c', lines: ['苏州名城守护者', '倡议建城2500年保护'] },
            { z: -22.40, title: '周干峙', sub: '与古城保护', accent: '#48627a', lines: ['两院院士规划家', '保护古城 开发新区'] },
            { z: -23.20, title: '吴良镛', sub: '与古城保护', accent: '#223d5a', lines: ['人居环境科学泰斗', '有机更新理论先驱'] },
          ];
          for (const mb of masterBanners) {
            const bm = createCulturalArtworkMesh('exhibit_tall_banner', 0.72, 3.05, mb);
            bm.position.set(-14.16, 3.96, mb.z);
            bm.rotation.y = Math.PI / 2;
            addMuseumObj(bm);
          }

          const shantangScroll = createCulturalArtworkMesh('shantang_scroll', 5.36, 0.62);
          shantangScroll.position.set(-14.08, 2.60, -26.55);
          shantangScroll.rotation.y = Math.PI / 2;
          addMuseumObj(shantangScroll);

          const shantangCounterTop = createCulturalArtworkMesh('shantang_counter_top', 5.36, 0.92);
          shantangCounterTop.position.set(-12.88, 2.22, -26.55);
          shantangCounterTop.rotation.order = 'YXZ';
          shantangCounterTop.rotation.y = Math.PI / 2;
          shantangCounterTop.rotation.x = -Math.PI / 2 + (14 * Math.PI) / 180;
          addMuseumObj(shantangCounterTop);

          // 6) Clickable Verified Real-World Exhibition POI Hit Proxies
          const addMuseumPoi = (x, y, z, w, h, d, meta) => {
            const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hiddenProxyMat);
            hit.position.set(x, y, z);
            addMuseumObj(hit);
            tagInteractable(hit, { ...meta, era: 'modern', isSmallPoi: true, position: [x, y, z] });
          };

          addMuseumPoi(0.0, 2.45, -24.80, 5.2, 1.6, 2.9, {
            name: '《又见姑苏繁华梦》大屏与苏州古城全城实体沙盘',
            role: '苏州历史文化名城保护展示馆 · 核心展项',
            subtitle: '2020年改建 · 14.2平方公里古城全景物理模型 + 三联多媒体大屏',
            description: '依托清光绪八年重建的长洲县学大成殿「殿中建馆」打造：正中大屏与双侧翼幕放映《又见姑苏繁华梦》，前方为精密微缩的苏州古城护城河水网、粉墙黛瓦街坊与北寺塔、双塔立体沙盘，四周环绕纯白弧形二层玻璃夹层观景廊道。',
          });

          addMuseumPoi(-9.35, 2.30, -22.10, 3.4, 1.4, 2.3, {
            name: '平江历史文化街区粉墙黛瓦实景模型',
            role: '实景实体沙盘',
            subtitle: '平江河水陆双棋盘格局 · 含平江实验学校与周边传统街坊',
            description: '纯白弧边展台内精细还原平江历史文化街区的粉墙黛瓦民居、平江河与古桥水巷，以及平江实验学校白色教学楼与红色操场，侧壁垂挂吴良镛、周干峙、谢孝思、阮仪三、齐康、贝聿铭六位古城保护名家垂幔。',
          });

          addMuseumPoi(-13.40, 3.10, -26.55, 1.4, 2.6, 5.6, {
            name: '《七里山塘 SHAN TANG STREET》木雕浮雕与风貌长卷',
            role: '重点工程展区',
            subtitle: '全长3600米 · 上层原木建筑浮雕 + 下层彩绘山塘长卷 + 一至四期工程',
            description: '西侧通长白色背光展柜分上下两层：上层以椴木立体浮雕与蓝色山塘河展示街区肌理，下层玻璃展柜陈列连续彩绘《山塘风貌长卷》，前侧斜台配立体“SHAN TANG STREET”字标与一至四期保护修复工程历程。',
          });

          addMuseumPoi(13.20, 3.20, -26.55, 1.6, 2.8, 5.4, {
            name: '《古城肌理》垂幔与古塔高度天际线斜台',
            role: '规划管控展区',
            subtitle: '视廊 · 建筑 · 街巷 · 水系 ｜ 北寺塔76M · 瑞光塔53M · 双塔33M · 玄妙观30M',
            description: '东壁高悬“视廊、建筑、街巷、水系”四幅巨幅垂幔，下方斜台以金色立体剪影对比北寺塔（76米）、瑞光塔（53米）、罗汉院双塔（33米）、玄妙观（30米）、盘门（21米）与苏州文庙大成殿（15米）等古城制高点天际线控制标准。',
          });

          addMuseumPoi(9.00, 3.05, -29.40, 4.4, 2.4, 0.8, {
            name: '《解读 苏州总体规划 / 古城保护脉络》白色拱形投影墙',
            role: '规划解读多媒体展项',
            subtitle: '雕塑感抛物线白墙投影 · 衔接《历史街区保护规划》弧形展台',
            description: '北侧以江南拱桥与远山轮廓为灵感的纯白弧形投影幕，动态演绎1982年首批国家历史文化名城以来的总体规划演进，旁设环抱红木古柱的《历史街区保护规划》弧形展台。',
          });

          addMuseumPoi(-7.60, 2.50, -26.75, 2.8, 1.6, 1.6, {
            name: '《苏州古典园林 · 百园之城》背光桌台与纯白拱门',
            role: '遗产保护展区',
            subtitle: '《苏州园林名录》108处园林立体点位 + 环古城风貌带/桃花坞片区',
            description: '北侧标志性纯白半圆雕塑拱门前设背光桌台，以立体微缩坐标针标注苏州108处古典园林分布，两侧玻璃展匣陈列苏州市人民政府保护文件，后墙展示环古城风貌带与桃花坞综合整治工程。',
          });

          addMuseumPoi(0.0, 2.65, -21.00, 1.6, 2.6, 0.5, {
            name: '南宋《平江图》竖屏数字序景与碑刻拓片灯箱',
            role: '序厅数字交互展项',
            subtitle: '白砾石枯山水弧形底座 + 磨砂珊瑚玻璃隔断 + 全幅《平江图》石刻灯箱',
            description: '步入大成殿正门首先映入眼帘的蓝金动态竖屏《平江图》，两侧环绕置于白色砾石池上的弧形玻璃屏风，西侧立有高耸的南宋《平江图》全幅背光拓片灯箱。',
          });

          interiorZones.push({
            era: 'modern',
            x: 0,
            z: -23.5,
            radius: 34,
            objects: museumObjects,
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
  let modernSecondaryMounted = false;
  let modernSecondaryPromise = null;
  let ancientBuilt = false;
  let flagAnim = null;
  let gateLeafL = null;
  let gateLeafR = null;
  let eastGateLeafL = null;
  let eastGateLeafR = null;
  let eastWicketLeaf = null;
  let gateOpenRatio = 1.0;
  let gateTargetOpen = 1.0;
  let wicketOpenRatio = 1.0;
  let wicketTargetOpen = 1.0;
  let ebikeSystem = null;
  let lastEbikeCount = 0;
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
    if (gateLeafL) gateLeafL.position.x = -gateOpenRatio * 4.35;
    if (gateLeafR) gateLeafR.position.x = gateOpenRatio * 4.35;

    const modernExtPlaques = createPlaqueBatchBuilder();
    // 1:1 from real photo: Front face of central tapered cream-stone screen wall ("蘇州市平江實驗學校" 8-frame green calligraphy)
    modernExtPlaques.add('蘇州市平江實驗學校', 8.3, 1.55, 'school_stele_front', { pos: [0, 1.48, 48.0 + 0.34] });
    // Reverse face: Heritage fair-faced concrete inscription ("長洲縣學")
    modernExtPlaques.add('長洲縣學', 8.3, 1.55, 'changzhou_concrete', { pos: [0, 1.48, 48.0 - 0.34], rotY: Math.PI });

    // Dynamic LED display mounted FLUSH on Changyuan Xuezhai's black LED frame (World X = -33.0 + 12.88 = -20.12, Z = 41.30!)
    ledScreen = createDynamicLedMesh(2.85, 1.58);
    ledScreen.mesh.position.set(-20.03, 1.25, 41.30);
    ledScreen.mesh.rotation.y = Math.PI / 2;
    ledScreen.update('苏州市平江实验学校欢迎您', '博学 · 笃行 · 尚美 · 致远');
    modernGroup.add(ledScreen.mesh);

    modernExtPlaques.add('护学通道', 1.04, 0.52, 'guard_blue', { pos: [11.2, 1.95, 48.0 + 1.86] });
    modernExtPlaques.add('平江实验 · 门岗保安室', 2.25, 0.42, 'guard_blue', { pos: [-13.1, 2.72, 47.24] });
    modernExtPlaques.add('干将东路 · 姑苏区', 1.65, 0.46, 'guard_blue', { pos: [-24.0, 2.35, 60.2] });

    const guardHit = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 2.8), hiddenProxyMat);
    guardHit.position.set(-13.1, 1.4, 45.7);
    modernGroup.add(guardHit);

    tagInteractable(guardHit, {
      name: '南校门 · 护学门岗保安室',
      role: '校园安防与出入口值守空间',
      era: 'modern',
      isSmallPoi: true,
      enterViewpointModern: 'guardhouse_in',
      enterLabelModern: '进入保安室',
      position: [-13.1, 1.5, 45.7],
      subtitle: '可步入透明保安室 · 校园安防监控大屏与护学器械架',
      description: '配备L型值班台、访客登记簿、校园视频监控大屏、防暴盾牌/钢叉架与电动伸缩门控制开关，早晚高峰联动护学岗值守。',
    });

    // Grand Double-Leaf Iron Gate (大铁门) & Independent Side Pedestrian Wicket Gate (大铁门边上的便门)
    // Positioned at South end of Ginkgo Avenue / directly South of Library (x in [33.0..46.5], z = 48.0), 1:1 matching sketch!
    const eastGateGroup = new THREE.Group();
    eastGateGroup.position.set(38.2, 0, 48.0);
    const egPierMat = new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.84 });
    const egBaseMat = new THREE.MeshStandardMaterial({ color: 0x6f706b, roughness: 0.84 });
    const egCapMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.70 });
    const egMetalMat = new THREE.MeshStandardMaterial({ color: 0x1a2029, metalness: 0.82, roughness: 0.30 });
    const egPanelMat = new THREE.MeshStandardMaterial({ color: 0x232b36, metalness: 0.72, roughness: 0.38 });
    const egGoldMat = new THREE.MeshStandardMaterial({ color: 0xd6ab4c, metalness: 0.80, roughness: 0.28 });
    const egLanternMat = new THREE.MeshStandardMaterial({
      color: 0xffefc8,
      emissive: new THREE.Color(0xffb452),
      emissiveIntensity: 0.9,
      roughness: 0.35,
    });
    const egDummy = new THREE.Object3D();

    // 3 Monumental Suzhou White-Plaster & Dark-Tile Gate Piers (scaled cleanly to the 3.68m perimeter white wall!):
    // West Main Pier (-4.90 -> world 33.30), Middle Divider Pier (+4.90 -> world 43.10), East Wicket Pier (+8.80 -> world 47.00, meets SE stepped wall!)
    const pierSpecs = [
      { x: -4.90, w: 1.24, h: 3.65, baseW: 1.46, capW: 1.64, lantern: true },
      { x:  4.90, w: 1.22, h: 3.65, baseW: 1.44, capW: 1.62, lantern: true },
      { x:  8.80, w: 1.04, h: 3.32, baseW: 1.22, capW: 1.38, lantern: false },
    ];
    for (const ps of pierSpecs) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(ps.baseW, 0.50, ps.baseW), egBaseMat);
      base.position.set(ps.x, 0.25, 0);
      base.receiveShadow = true;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(ps.w, ps.h, ps.w), egPierMat);
      shaft.position.set(ps.x, 0.50 + ps.h * 0.5, 0);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const cap1 = new THREE.Mesh(new THREE.BoxGeometry(ps.capW, 0.20, ps.capW), egCapMat);
      cap1.position.set(ps.x, 0.50 + ps.h + 0.10, 0);
      cap1.castShadow = true;
      const cap2 = new THREE.Mesh(new THREE.BoxGeometry(ps.capW * 0.68, 0.22, ps.capW * 0.68), egCapMat);
      cap2.position.set(ps.x, 0.50 + ps.h + 0.31, 0);
      cap2.castShadow = true;
      eastGateGroup.add(base, shaft, cap1, cap2);
      if (ps.lantern) {
        const globe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), egLanternMat);
        globe.position.set(ps.x, 0.50 + ps.h + 0.56, 0);
        const topHat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 4), egCapMat);
        topHat.rotation.y = Math.PI / 4;
        topHat.position.set(ps.x, 0.50 + ps.h + 0.80, 0);
        eastGateGroup.add(globe, topHat);
      }
    }

    // 图1: East Gate Security Guardhouse (东门门卫室) with authentic Suzhou pitched dark-tile gable roof & mullioned glass windows!
    const egGuardGroup = new THREE.Group();
    egGuardGroup.position.set(-7.5, 0, -1.75); // World center (30.7, 0, 46.25), flush against South perimeter wall!
    const egGuardPlinth = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.22, 3.2), egBaseMat);
    egGuardPlinth.position.set(0, 0.11, 0);
    egGuardPlinth.receiveShadow = true;
    const egGuardBody = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.96, 2.95), egPierMat);
    egGuardBody.position.set(0, 1.70, 0);
    egGuardBody.castShadow = true;
    egGuardBody.receiveShadow = true;
    const egGuardWinMat = new THREE.MeshStandardMaterial({
      color: 0x263c4f,
      metalness: 0.30,
      roughness: 0.10,
      emissive: new THREE.Color(0xffd690),
      emissiveIntensity: 0.08,
    });
    // Panoramic guard windows facing East (toward Big Iron Gate), North (toward campus) & South street-side wall window with mullions!
    const egGuardWinE = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.22, 1.92), egGuardWinMat);
    egGuardWinE.position.set(2.01, 1.72, 0);
    const egGuardWinN = new THREE.Mesh(new THREE.BoxGeometry(2.56, 1.22, 0.10), egGuardWinMat);
    egGuardWinN.position.set(0.1, 1.72, -1.49);
    const egGuardWinSFrame = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.24, 0.46), egMetalMat);
    egGuardWinSFrame.position.set(0, 1.62, 1.75); // Pierces South wall at world z=48.0 cleanly!
    const egGuardWinS = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.06, 0.50), egGuardWinMat);
    egGuardWinS.position.set(0, 1.62, 1.75);
    const egGuardMul1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.54), egMetalMat);
    egGuardMul1.position.set(-0.34, 1.62, 1.75);
    const egGuardMul2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.54), egMetalMat);
    egGuardMul2.position.set(0.34, 1.62, 1.75);
    const egGuardTrans = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.54), egMetalMat);
    egGuardTrans.position.set(0, 1.88, 1.75);
    const egGuardSillE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 2.15), egMetalMat);
    egGuardSillE.position.set(2.04, 1.08, 0);
    const egGuardSillS = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.08, 0.58), egMetalMat);
    egGuardSillS.position.set(0, 0.98, 1.75);
    // True Suzhou pitched dark-tile gable roof over East Gate Guardhouse (eave y=3.14 -> ridge y=4.06!)
    const egRoofGeo = new THREE.BufferGeometry();
    const rx = 2.45, rz = 1.98, ry0 = 3.14, ry1 = 4.06;
    const egRoofVerts = new Float32Array([
      -rx, ry0,  rz,   rx, ry0,  rz,   rx, ry1, 0,
      -rx, ry0,  rz,   rx, ry1, 0,    -rx, ry1, 0,
       rx, ry0, -rz,  -rx, ry0, -rz,  -rx, ry1, 0,
       rx, ry0, -rz,  -rx, ry1, 0,     rx, ry1, 0,
      -rx, ry0, -rz,  -rx, ry0,  rz,  -rx, ry1, 0,
       rx, ry0,  rz,   rx, ry0, -rz,   rx, ry1, 0,
      -rx, ry0, -rz,   rx, ry0, -rz,   rx, ry0,  rz,
      -rx, ry0, -rz,   rx, ry0,  rz,  -rx, ry0,  rz,
    ]);
    egRoofGeo.setAttribute('position', new THREE.BufferAttribute(egRoofVerts, 3));
    egRoofGeo.computeVertexNormals();
    const egGuardRoof = new THREE.Mesh(egRoofGeo, egCapMat);
    egGuardRoof.position.set(0, 0, 0.05);
    egGuardRoof.castShadow = true;
    egGuardRoof.receiveShadow = true;
    const egGuardRidge = new THREE.Mesh(new THREE.BoxGeometry(4.96, 0.16, 0.24), egCapMat);
    egGuardRidge.position.set(0, 4.11, 0.05);
    egGuardGroup.add(
      egGuardPlinth, egGuardBody,
      egGuardWinE, egGuardWinN, egGuardWinSFrame, egGuardWinS,
      egGuardMul1, egGuardMul2, egGuardTrans,
      egGuardSillE, egGuardSillS,
      egGuardRoof, egGuardRidge
    );
    eastGateGroup.add(egGuardGroup);

    // 图3: Wide Side Pedestrian & E-Bike Wicket Gate (宽2.85m 电动车可直入便门, x_local in [+5.48..+8.32] -> world x in [43.68..46.52])
    const wicketLintel = new THREE.Mesh(new THREE.BoxGeometry(3.94, 0.56, 0.56), egPierMat);
    wicketLintel.position.set(6.85, 3.24, 0);
    wicketLintel.castShadow = true;
    wicketLintel.receiveShadow = true;
    const wicketEave = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.22, 1.14), egCapMat);
    wicketEave.position.set(6.85, 3.60, 0);
    wicketEave.castShadow = true;
    const wicketRidge = new THREE.Mesh(new THREE.BoxGeometry(4.20, 0.14, 0.32), egCapMat);
    wicketRidge.position.set(6.85, 3.77, 0);
    eastGateGroup.add(wicketLintel, wicketEave, wicketRidge);

    // Steel Ground Thresholds + Smooth Flat E-Bike Ramp Apron through the Side Wicket Gate!
    const egTrack = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.045, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x8e959e, metalness: 0.78, roughness: 0.32 })
    );
    egTrack.position.set(0, 0.022, 0);
    const wkRamp = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 0.035, 1.90),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.72 })
    );
    wkRamp.position.set(6.88, 0.018, 0);
    eastGateGroup.add(egTrack, wkRamp);

    // Monumental Double-Leaf Heavy Iron Gate (高3.32m厚重双开大铁门: 实心铁板裙座 + 粗方钢栅栏 + 枪头装饰 + 镀金校徽拉手)
    function createGrandIronGateLeaf(dir) {
      const leaf = new THREE.Group();
      const leafW = 4.22;
      const midX = dir * (leafW * 0.5);

      // Solid lower embossed steel kick-plate (makes gate unmistakably bold & opaque from aerial + street views!)
      const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, 1.12, 0.06), egPanelMat);
      kickPlate.position.set(midX, 0.74, 0);
      kickPlate.castShadow = true;
      kickPlate.receiveShadow = true;
      const kickTrim = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.10, 0.07, 0.11), egGoldMat);
      kickTrim.position.set(midX, 1.30, 0);

      // Heavy perimeter steel frame rails & stiles
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.13, 0.12), egMetalMat);
      topRail.position.set(midX, 3.16, 0);
      const upperRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.09), egMetalMat);
      upperRail.position.set(midX, 2.86, 0);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.12), egMetalMat);
      midRail.position.set(midX, 1.34, 0);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.13, 0.12), egMetalMat);
      botRail.position.set(midX, 0.18, 0);
      const sideHinge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.14, 0.13), egMetalMat);
      sideHinge.position.set(dir * 0.07, 1.72, 0);
      const sideLatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.36, 0.13), egMetalMat);
      sideLatch.position.set(dir * (leafW - 0.07), 1.82, 0);

      // Stepped-arch raised center crest & gilded medallion + vertical brass pull handle
      const archCap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.11, 0.12), egMetalMat);
      archCap.position.set(dir * (leafW - 0.96), 3.44, 0);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.14), egGoldMat);
      crest.position.set(midX, 2.12, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.18), egGoldMat);
      handle.position.set(dir * (leafW - 0.24), 1.46, 0);

      const picketCount = 17;
      const pickets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.058, 1.0, 0.058), egMetalMat, picketCount);
      const finials = new THREE.InstancedMesh(new THREE.ConeGeometry(0.055, 0.22, 4), egGoldMat, picketCount);
      for (let i = 0; i < picketCount; i++) {
        const u = i / (picketCount - 1);
        const px = dir * (0.24 + u * (leafW - 0.48));
        const topY = u > 0.58 ? 3.42 : 3.18;
        const barH = topY - 1.32;
        egDummy.position.set(px, 1.32 + barH * 0.5, 0);
        egDummy.scale.set(1, barH, 1);
        egDummy.rotation.set(0, 0, 0);
        egDummy.updateMatrix();
        pickets.setMatrixAt(i, egDummy.matrix);

        egDummy.position.set(px, topY + 0.12, 0);
        egDummy.scale.set(1, 1, 1);
        egDummy.rotation.set(0, Math.PI / 4, 0);
        egDummy.updateMatrix();
        finials.setMatrixAt(i, egDummy.matrix);
      }
      pickets.instanceMatrix.needsUpdate = true;
      finials.instanceMatrix.needsUpdate = true;
      pickets.castShadow = true;
      leaf.add(kickPlate, kickTrim, topRail, upperRail, midRail, botRail, sideHinge, sideLatch, archCap, crest, handle, pickets, finials);
      return leaf;
    }

    // Independent Single-Leaf E-Bike & Pedestrian Wicket Gate (宽2.68m 电动车可直接驶入的便门)
    function createSideWicketLeaf() {
      const leaf = new THREE.Group();
      const leafW = 2.68;
      const midX = -leafW * 0.5; // Hinged on East wicket pier, swings inward (-Z)

      const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.12, 0.94, 0.055), egPanelMat);
      kickPlate.position.set(midX, 0.62, 0);
      kickPlate.castShadow = true;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.10, 0.10), egMetalMat);
      topRail.position.set(midX, 2.54, 0);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.09, 0.10), egMetalMat);
      midRail.position.set(midX, 1.12, 0);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.10, 0.10), egMetalMat);
      botRail.position.set(midX, 0.14, 0);
      const stileE = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.50, 0.10), egMetalMat);
      stileE.position.set(-0.05, 1.35, 0);
      const stileW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.50, 0.10), egMetalMat);
      stileW.position.set(-(leafW - 0.05), 1.35, 0);
      const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.15), egGoldMat);
      lockPlate.position.set(-(leafW - 0.18), 1.14, 0);

      const wkPickets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.048, 1.42, 0.048), egMetalMat, 12);
      for (let i = 0; i < 12; i++) {
        const px = -(0.22 + (i / 11) * (leafW - 0.44));
        egDummy.position.set(px, 1.83, 0);
        egDummy.scale.set(1, 1, 1);
        egDummy.rotation.set(0, 0, 0);
        egDummy.updateMatrix();
        wkPickets.setMatrixAt(i, egDummy.matrix);
      }
      wkPickets.instanceMatrix.needsUpdate = true;
      wkPickets.castShadow = true;
      leaf.add(kickPlate, topRail, midRail, botRail, stileE, stileW, lockPlate, wkPickets);
      return leaf;
    }

    eastGateLeafL = createGrandIronGateLeaf(1);
    eastGateLeafL.position.set(-4.26, 0, 0);
    eastGateLeafL.rotation.y = gateOpenRatio * 0.68;
    eastGateLeafR = createGrandIronGateLeaf(-1);
    eastGateLeafR.position.set(4.26, 0, 0);
    eastGateLeafR.rotation.y = -gateOpenRatio * 0.68;

    eastWicketLeaf = createSideWicketLeaf();
    eastWicketLeaf.position.set(8.26, 0, 0);
    eastWicketLeaf.rotation.y = -wicketOpenRatio * 1.16; // Swung wide open (~66° inward) so e-bikes ride straight in!

    eastGateGroup.add(eastGateLeafL, eastGateLeafR, eastWicketLeaf);
    modernGroup.add(eastGateGroup);

    // Clear Signage & Clickable POIs for East Gate Guardhouse (门卫), Grand Iron Gate (大铁门) & Wide E-Bike Wicket Gate (便门)
    modernExtPlaques.add('门卫室', 1.25, 0.36, 'guard_blue', { pos: [32.74, 2.82, 46.25], rotY: Math.PI / 2 });
    modernExtPlaques.add('门卫室', 1.45, 0.34, 'guard_blue', { pos: [30.7, 2.74, 48.26] });
    modernExtPlaques.add('平江实验 · 大铁门', 1.12, 0.44, 'school_stele_front', { pos: [33.30, 2.25, 48.66] });
    modernExtPlaques.add('便门 · 电动车/人行通道', 2.85, 0.36, 'guard_blue', { pos: [45.05, 3.24, 48.32] });

    const eastGuardHit = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.2), hiddenProxyMat);
    eastGuardHit.position.set(30.7, 1.6, 46.0);
    modernGroup.add(eastGuardHit);
    tagInteractable(eastGuardHit, {
      name: '大铁门 · 东门门卫室',
      role: '东大铁门与便门值守岗亭',
      era: 'modern',
      isSmallPoi: true,
      position: [30.7, 1.6, 46.0],
      subtitle: '紧邻大铁门西侧内侧 · 值守大铁门开关与便门电动车进出',
      description: '白墙黛瓦苏式门卫值班室，面向大铁门设宽幅值班窗口，负责大铁门启闭管控、访客登记以及师生电动车经东侧便门有序进出校园。',
    });

    const ironGateHit = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.6, 1.6), hiddenProxyMat);
    ironGateHit.position.set(38.2, 1.8, 48.0);
    modernGroup.add(ironGateHit);
    tagInteractable(ironGateHit, {
      name: '平江实验学校 · 东大铁门',
      role: '银杏大道南口主车行/放学大铁门',
      era: 'modern',
      isSmallPoi: true,
      position: [38.2, 1.8, 48.0],
      subtitle: '干将东路白墙黛瓦围墙东段 · 西临门卫室、东接电动车便门',
      description: '矗立于银杏大道南口、图书馆正南的高大双开厚重实底锻铁大门，西侧配门卫室，东侧紧邻可供电动车直接驶入的宽敞便门。',
    });

    const wicketGateHit = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.3, 1.6), hiddenProxyMat);
    wicketGateHit.position.set(45.08, 1.6, 48.0);
    modernGroup.add(wicketGateHit);
    tagInteractable(wicketGateHit, {
      name: '大铁门旁 · 宽敞便门（电动车可直入）',
      role: '独立苏式小檐单扇人行/非机动车便门',
      era: 'modern',
      isSmallPoi: true,
      position: [45.08, 1.6, 48.0],
      subtitle: '紧邻大铁门东侧 · 2.85米宽平顺坡道，电动车可直接开进校园',
      description: '大铁门东侧独立宽幅便门，带苏式黛瓦小门檐与无高差平顺坡道，日间常开，教职工电动车与步行师生可直接驶入银杏大道与图书馆片区；便门再向东即校外临街商铺。',
    });

  // 1. Dedicated Walkable 2-Story Recessed Library (平江书院 · 图书馆 at 64.0, -8.0, 1:1 true scale!)
  //    - Narrow 1F Public Entry Foyer + 18-Step Interior Staircase -> Full-Width Spacious 2F Grand Library!
  const libraryHall = enhanceModelMaterials(glbCache.modern_library_hall);
  libraryHall.position.set(64.0, 0, -8.0);
  modernGroup.add(libraryHall);
  tagInteractable(libraryHall, LANDMARK_META[4]);
  registerOccluders(libraryHall, 'modern');
  addLandmarkHitBox(modernGroup, 64.0, 5.5, -8.0, 16.0, 11, 30, LANDMARK_META[4]);

  modernExtPlaques.add('平江书院 · 图书馆（二楼阅览大厅 · 一楼门厅楼梯）', 5.2, 0.88, 'modern_gold', { pos: [55.70, 4.18, -8.0], rotY: -Math.PI / 2 });
  modernExtPlaques.add('一楼门厅 · 沿梯上二楼图书馆', 2.4, 0.36, 'guard_blue', { pos: [56.55, 2.55, -8.0], rotY: -Math.PI / 2 });
  modernExtPlaques.add('教 风   —   怀 爱     务 实     精 进', 20.0, 1.05, 'balcony_motto', { pos: [56.52, 4.85, -8.0], rotY: -Math.PI / 2 });
  modernExtPlaques.add('文 明     奋 进     学 风 · 乐 学     勤 学 · 善 学', 20.0, 1.05, 'balcony_motto', { pos: [56.52, 7.75, -8.0], rotY: -Math.PI / 2 });

  const libraryIn = findGroupNode(libraryHall, 'library_in');
  interiorZones.push({
    era: 'modern',
    x: 64.0,
    z: -8.0,
    radius: 46,
    objects: [libraryIn].filter(Boolean),
  });

  // Changyuan North Wing (-35.5, 21.0, scale 1.0)
  const wingProto = enhanceModelMaterials(glbCache.modern_academic_wing);
  const wingInsts = addInstancedPropBucket(
    modernGroup,
    wingProto,
    [[-35.5, 0, 21.0, 0, 1.0, 1.0, 1.0]],
    { castShadow: true }
  );
  for (const wInst of wingInsts) {
    registerOccluderMesh(wInst, 'modern');
  }

    // 2. SW Corner: Authentic Double-Courtyard Changyuan Xuezhai Complex (x in [-89, -20], z in [15.5, 44.8])
    //    a) Walkable East-South Pavilion (-33.0, 0, 39.5) with Derun Lecture Hall & LED wall
    const changyuanRoot = enhanceModelMaterials(glbCache.modern_changyuan_pavilion);
    changyuanRoot.position.set(-33.0, 0, 39.5);
    changyuanRoot.rotation.y = Math.PI;
    modernGroup.add(changyuanRoot);
    tagInteractable(changyuanRoot, LANDMARK_META[5]);
    registerOccluders(changyuanRoot, 'modern');
    addLandmarkHitBox(modernGroup, -33.0, 4.0, 39.5, 26, 8, 12, LANDMARK_META[5]);

    modernExtPlaques.add('长元学斋', 5.2, 1.25, 'changyuan_sign', { pos: [-20.42, 5.85, 39.5], rotY: Math.PI / 2 });
    modernExtPlaques.add('长元学斋', 4.6, 1.10, 'changyuan_sign', { pos: [-33.0, 5.95, 45.16], rotY: 0 });
    modernExtPlaques.add('长元学斋 · 文化展廊 / 德润大礼堂', 3.4, 0.52, 'modern_gold', { pos: [-22.4, 3.85, 33.82], rotY: Math.PI });

    //    b) East-North Wing enclosing Changyuan central garden patio (-35.5, 0, 21.0) — Walkable Music Room & Grade Teacher Offices!
    addLandmarkHitBox(modernGroup, -35.5, 5.5, 21.0, 29, 11, 11, LANDMARK_META[5]);
    modernExtPlaques.add('长元北楼 · 音乐教室 & 一至六年级教师办公室', 5.2, 0.84, 'modern_gold', { pos: [-35.5, 4.15, 26.8], rotY: 0 });
    modernExtPlaques.add('专业音乐教室', 1.65, 0.36, 'modern_gold', { pos: [-39.2, 2.55, 25.82], rotY: 0 });
    modernExtPlaques.add('各年级教师办公室', 1.75, 0.36, 'guard_blue', { pos: [-31.8, 2.55, 25.82], rotY: 0 });
    modernExtPlaques.add('长元北楼', 2.4, 0.72, 'modern_gold', { pos: [-35.5, 4.15, 15.2], rotY: Math.PI });
    //    North-East 4-Story Parallel Hall (16.5, 0, -85.0) — Walkable 1F Principal's Office & Admin Suite!
    addLandmarkHitBox(modernGroup, 16.5, 7.2, -85.0, 29, 15, 11, LANDMARK_META[7]);
    modernExtPlaques.add('启智行政楼(4层) · 校长室 / 行政办公区', 5.4, 0.86, 'modern_gold', { pos: [16.5, 4.20, -79.2], rotY: 0 });
    modernExtPlaques.add('校长办公室', 1.55, 0.36, 'modern_gold', { pos: [12.7, 2.55, -80.18], rotY: 0 });
    modernExtPlaques.add('行政办公 · 校务会议室', 1.95, 0.36, 'guard_blue', { pos: [20.3, 2.55, -80.18], rotY: 0 });

    //    c) West Courtyard Complex (-70.0, 0, 31.5) streams in Tier-2 background right after first paint!
    addLandmarkHitBox(modernGroup, -70.0, 5.0, 31.5, 38, 10, 26, LANDMARK_META[5]);

    const changyuanIn = findGroupNode(changyuanRoot, 'changyuan_in');

    const westCourtHit = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 2.4), hiddenProxyMat);
    westCourtHit.position.set(-69.5, 0.85, 31.5);
    modernGroup.add(westCourtHit);
    tagInteractable(westCourtHit, {
      name: '长元西院 · 苏式镜面水景内庭院',
      role: '开放式江南合院园林',
      era: 'modern',
      isSmallPoi: true,
      position: [-69.5, 0.85, 31.5],
      subtitle: '穿过东侧二层连廊拱门即可步入',
      description: '白墙黛瓦双合院围合而成的静谧苏式天井水院，点缀太湖峰石、修竹花坛与木质憩凳，与平江路历史街区气质一脉相承。',
    });

    interiorZones.push({
      era: 'modern',
      x: -33.0,
      z: 39.5,
      radius: 42,
      objects: [changyuanIn].filter(Boolean),
    });

    // 3. Real-World Teaching Halls (1:1 Match to User Hand-Drawn Campus Map!):
    //    - North Side: NW 3F [-46.5,-85.0] & NE 4F [16.5,-85.0] parallel + North-Center 3F w/ Basement [-14.0,-97.5] behind their middle!
    //    - East Wing (West-aligned along 雨棚 x=43.0):
    //        图书馆 [54.5,-13.0] + East Annex [67.5,-13.0] -> 小园 -> Row 3 润德楼(3F,六(5)班2F) [60.6,-41.5]
    //        -> 小花园 -> Row 4 11号楼(3F) [59.0,-61.5] -> 嘉树楼(3F更高更窄,靠西) [56.8,-79.5] + 东/北两面小园!
    const campusBldgRoot = enhanceModelMaterials(glbCache.modern_campus_buildings);
    const th4Proto = findGroupNode(campusBldgRoot, 'bldg/teaching_4bay') || findGroupNode(campusBldgRoot, 'bldg/teaching_hall');
    const jsProto = findGroupNode(campusBldgRoot, 'bldg/jiashu_hall') || th4Proto;
    const a4Proto = findGroupNode(campusBldgRoot, 'bldg/admin_4f') || th4Proto;
    const sdProto = findGroupNode(campusBldgRoot, 'bldg/stair_down');
    const suProto = findGroupNode(campusBldgRoot, 'bldg/stair_up');
    const rcProto = findGroupNode(campusBldgRoot, 'bldg/rain_corridor');
    const paProto = findGroupNode(campusBldgRoot, 'bldg/pingjiang_arch_wall');

    // NE Parallel 4-Story Walkable Admin Hall (楼(4层) at 16.5, -85.0)
    if (a4Proto) {
      const a4Insts = addInstancedPropBucket(modernGroup, a4Proto, [[16.5, 0, -85.0, 0, 1.0, 1.0, 1.0]], { castShadow: true });
      for (const inst of a4Insts) registerOccluderMesh(inst, 'modern');
    }

    if (th4Proto) {
      // [x, z, rotY, scaleX, scaleY, scaleZ, plaqueLabel, metaIdx]
      const fourBayPlacements = [
        [59.0, -61.5, 0, 0.90, 1.0, 1.0, '教学楼(3层) · 11号楼', 4],
        [-46.5, -85.0, 0, 1.0, 0.96, 1.0, '教学楼(3层) · 西北楼', 6],
        [-14.0, -97.5, 0, 1.0, 1.0, 1.0, '启智主教学楼(3层 · 含地下室)', 7],
      ];
      addInstancedPropBucket(
        modernGroup,
        th4Proto,
        fourBayPlacements.map(([bx, bz, bry, sx, sy, sz]) => [bx, 0, bz, bry, sx, sy, sz]),
        { castShadow: true }
      );
      for (const [bx, bz, bry, sx, sy, sz, label, metaIdx] of fourBayPlacements) {
        const isRot = Math.abs(bry) > 0.5;
        const bw = isRot ? 11.4 * sz : 29.0 * sx;
        const bd = isRot ? 29.0 * sx : 11.4 * sz;
        addLandmarkHitBox(modernGroup, bx, 6.0 * sy, bz, bw, 12.0 * sy, bd, LANDMARK_META[metaIdx], 'modern');
        if (!isRot) {
          modernExtPlaques.add(label, 3.2, 0.72, 'modern_gold', {
            pos: [bx, 3.65 * sy, bz + 5.55 * sz],
            rotY: bry,
          });
        }
      }
    }

    // 嘉树楼 (楼(3层但更高), narrower 3-bay, West-aligned at [56.8, -79.5], opening East & North 小园!)
    if (jsProto) {
      addInstancedPropBucket(modernGroup, jsProto, [[56.8, 0, -79.5, 0, 1.0, 1.0, 1.0]], { castShadow: true });
      addLandmarkHitBox(modernGroup, 56.8, 7.4, -79.5, 22.0, 15.0, 11.4, LANDMARK_META[4], 'modern');
      modernExtPlaques.add('嘉树楼（三层挑高）', 3.4, 0.76, 'modern_gold', { pos: [56.8, 4.30, -73.95], rotY: 0 });
    }

    // Exterior Staircases from Sketch (100% clear of all building porches, corridors, and walkway edges!):
    //  a) 向下楼梯 beside Changyuan East (-17.8, 37.2, scale 0.80) + Basement Entry beside North-Center Hall (-23.5, -88.0, clear of porch!)
    if (sdProto) {
      addInstancedPropBucket(modernGroup, sdProto, [
        [-17.8, 0, 37.2, 0, 0.80],
        [-23.5, 0, -88.0, Math.PI, 0.90],
      ], { castShadow: true });
      modernExtPlaques.add('向下楼梯 · 地下通道', 2.0, 0.42, 'guard_blue', { pos: [-17.8, 2.15, 34.4] });
      modernExtPlaques.add('地下室入口', 1.6, 0.36, 'guard_blue', { pos: [-23.5, 2.25, -89.8] });
    }
    //  b) 楼梯(上) beside West flank of recessed Library (x=52.6, z=+0.5) — ZERO canopy clipping, clean clearance to Library doorway (-8.0)!
    if (suProto) {
      addInstancedPropBucket(modernGroup, suProto, [[52.6, 0, 0.5, 0, 1.0]], { castShadow: true });
      modernExtPlaques.add('楼梯(上)', 1.35, 0.36, 'guard_blue', { pos: [50.85, 3.45, 0.5], rotY: -Math.PI / 2 });
    }

    // Row 3: Dedicated Walkable 2-Story Runde Teaching Hall (润德教学楼 at 60.6, -41.5, scaleX=0.82, West-aligned against 雨棚!)
    // 1F Lobby + Climbable 1F->2F Staircase -> Turn Left: 六(5)班, Turn Right: 六年级办公室!
    const rundeHall = enhanceModelMaterials(glbCache.modern_runde_hall);
    rundeHall.position.set(60.6, 0, -41.5);
    rundeHall.scale.set(0.82, 1.0, 1.0);
    modernGroup.add(rundeHall);
    tagInteractable(rundeHall, LANDMARK_META[4]);
    registerOccluders(rundeHall, 'modern');
    addLandmarkHitBox(modernGroup, 60.6, 6.0, -41.5, 29.2, 12.0, 11.0, LANDMARK_META[4]);

    modernExtPlaques.add('润德教学楼（二楼左：六(5)班 · 右：六年级办公室）', 4.8, 0.80, 'modern_gold', { pos: [61.42, 4.18, -36.12] });
    modernExtPlaques.add('← 左手边：六(5)班教室   |   右手边：六年级教师办公室 →', 4.2, 0.44, 'guard_blue', { pos: [61.42, 6.22, -46.42] });
    modernExtPlaques.add('六(5)班', 0.96, 0.34, 'guard_blue', { pos: [58.39, 6.45, -44.38], rotY: Math.PI });
    modernExtPlaques.add('六年级教师办公室', 1.48, 0.34, 'modern_gold', { pos: [64.54, 6.45, -44.38], rotY: Math.PI });

    const rundeIn = findGroupNode(rundeHall, 'runde_in');
    interiorZones.push({
      era: 'modern',
      x: 60.6,
      z: -41.5,
      radius: 46,
      objects: [rundeIn].filter(Boolean),
    });

    // Wind-and-Rain Corridors (雨棚 along West edge of East Wing at x=43.6 — 3 seamless 16.0m Suzhou white-wall rectangular archway modules terminating flush at L-wall z=-69.5!)
    if (rcProto) {
      addInstancedPropBucket(modernGroup, rcProto, [
        [43.6, 0, -29.5, Math.PI / 2, 1.0, 1.0, 1.0],
        [43.6, 0, -45.5, Math.PI / 2, 1.0, 1.0, 1.0],
        [43.6, 0, -61.5, Math.PI / 2, 1.0, 1.0, 1.0],
      ], { castShadow: true });
    }

    // Pingjiang Academy White-Wall Archway Gatehouse & Hexagonal-Lattice Cultural Courtyard Wall (平江书院拱门白墙与六角漏窗景墙)
    // Mounted at (43.6, 0, -4.0) linking South end of 雨棚 (z=-21.5) -> 平江书院 Archway (z=-8.6) -> SE White Wall corner (47.0, 14.0)!
    if (paProto) {
      const paInsts = addInstancedPropBucket(modernGroup, paProto, [[43.6, 0, -4.0, 0, 1.0, 1.0, 1.0]], { castShadow: true });
      for (const inst of paInsts) registerOccluderMesh(inst, 'modern');
      // Authentic vertical carved-stone "平江書院" gatehouse pier plaque (1:1 from real campus photos!)
      modernExtPlaques.add('平江書院', 1.24, 3.20, 'stone_carved', { pos: [43.11, 2.55, -12.70], rotY: -Math.PI / 2 });
      // Two West-facing framed campus cultural display panels along the Suzhou white wall facing Ginkgo Avenue
      const pjWallBoard1 = createExhibitionBoardMesh(
        '平江书院 · 状元母校书香长廊',
        ['• 东翼「平江书院」传统文化阅读基地', '• 穿拱门即达图书馆与苏式小园', '• 博学笃行 · 尚美致远'],
        1.56, 1.24, 'museum'
      );
      pjWallBoard1.position.set(43.33, 1.80, 3.90);
      pjWallBoard1.rotation.y = -Math.PI / 2;
      const pjWallBoard2 = createCulturalArtworkMesh('ink_plum_bamboo', 1.56, 1.24, { title: '姑苏平江 · 粉墙黛瓦六角漏窗' });
      pjWallBoard2.position.set(43.33, 1.80, 6.00);
      pjWallBoard2.rotation.y = -Math.PI / 2;
      modernGroup.add(pjWallBoard1, pjWallBoard2);

      const pjArchHit = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.8, 9.6), hiddenProxyMat);
      pjArchHit.position.set(43.6, 2.4, -9.2);
      modernGroup.add(pjArchHit);
      tagInteractable(pjArchHit, {
        name: '平江书院 · 苏式白墙拱门与漏窗景墙',
        role: '东翼书院门楼与文化院墙',
        era: 'modern',
        isSmallPoi: true,
        position: [43.6, 2.5, -9.2],
        subtitle: '衔接西沿雨棚与东南围墙 · 竖匾「平江書院」· 三道拱门与六角花窗',
        description: '依实景复现的苏式粉墙黛瓦书院门楼：北接风雨连廊与小园拱门，中立竖匾「平江書院」高挑双檐矩形门洞直对图书馆正门，南连六角漏窗与校园文化橱窗景墙并设南拱门通往东大铁门。',
      });
    }

    const modernPlaquesMesh = modernExtPlaques.build();
    if (modernPlaquesMesh) modernGroup.add(modernPlaquesMesh);

    addLandmarkHitBox(modernGroup, -46.5, 0.75, -34.0, 44, 1.5, 90, LANDMARK_META[6]);

    // Register dynamic animated nodes so static matrix freeze never touches them
    if (gateLeafL) gateLeafL.traverse((o) => dynamicNodes.add(o));
    if (gateLeafR) gateLeafR.traverse((o) => dynamicNodes.add(o));
    if (eastGateLeafL) eastGateLeafL.traverse((o) => dynamicNodes.add(o));
    if (eastGateLeafR) eastGateLeafR.traverse((o) => dynamicNodes.add(o));
    if (eastWicketLeaf) eastWicketLeaf.traverse((o) => dynamicNodes.add(o));
    for (const m of seatMarkers) dynamicNodes.add(m);
    for (const m of podiumMarkers) dynamicNodes.add(m);
    freezeStaticSubtree(modernGroup, dynamicNodes);
  }

  // Tier-2 Modern Secondary Exterior Stream (loads immediately AFTER first paint so hero campus opens ~2x faster!)
  function ensureModernSecondary() {
    if (modernSecondaryMounted) return Promise.resolve();
    if (!modernSecondaryPromise) {
      modernSecondaryPromise = loadModels(MODERN_SECONDARY_FILES, false, 4).then(() => {
        if (modernSecondaryMounted) return;
        modernSecondaryMounted = true;
        mountCourtyardDetails();

        const secGroup = new THREE.Group();
        const modernSecPlaques = createPlaqueBatchBuilder();

        // 1. SW Changyuan West Courtyard Complex (-70.0, 0, 31.5)
        if (glbCache.modern_changyuan_west) {
          const changyuanWest = enhanceModelMaterials(glbCache.modern_changyuan_west);
          changyuanWest.position.set(-70.0, 0, 31.5);
          secGroup.add(changyuanWest);
          tagInteractable(changyuanWest, LANDMARK_META[5]);
          registerOccluders(changyuanWest, 'modern');
          modernSecPlaques.add('长元学斋 · 江南文化传习中心', 4.8, 0.96, 'changyuan_sign', { pos: [-79.4, 4.35, 44.3], rotY: 0 });
          modernSecPlaques.add('长元西院 · 地下入口', 2.6, 0.64, 'guard_blue', { pos: [-82.5, 3.65, 17.8], rotY: Math.PI });
        }

        // 2. West Trackside Walkable PE Room & Sports Equipment Store (-72.4, 0, -56.0)
        if (glbCache.modern_sports_annex) {
          const sportsAnnex = enhanceModelMaterials(glbCache.modern_sports_annex);
          sportsAnnex.position.set(-72.4, 0, -56.0);
          sportsAnnex.scale.set(0.84, 1.0, 1.0);
          secGroup.add(sportsAnnex);
          tagInteractable(sportsAnnex, LANDMARK_META[6]);
          registerOccluders(sportsAnnex, 'modern');
          addLandmarkHitBox(secGroup, -72.4, 2.8, -56.0, 7.2, 5.6, 16.4, LANDMARK_META[6], 'modern');
          modernSecPlaques.add('行健体育室 · 体育器材库', 2.8, 0.56, 'guard_blue', { pos: [-69.1, 3.35, -56.0], rotY: Math.PI / 2 });

          const peBoard = createExhibitionBoardMesh(
            '行健体育室 · 器材管理与体质健康监测',
            ['• 球类器材：篮球、足球、排球与标准室内乒乓球台', '• 田径体操：体操海绵垫、跳箱、跨栏架与体能训练器械', '• 体质监测：身高体重仪、肺活量测验与区运会荣誉奖杯柜'],
            3.8, 1.55, 'museum'
          );
          peBoard.position.set(-75.28, 2.15, -56.0);
          peBoard.rotation.y = Math.PI / 2;
          secGroup.add(peBoard);

          const peHit = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 6.0), hiddenProxyMat);
          peHit.position.set(-72.4, 1.6, -56.0);
          secGroup.add(peHit);
          tagInteractable(peHit, {
            name: '行健体育室与器材库（可步入）',
            role: '体育教研与器材室',
            era: 'modern',
            isSmallPoi: true,
            enterViewpointModern: 'pe_in',
            enterLabelModern: '进入体育室',
            position: [-72.4, 1.6, -56.0],
            subtitle: '紧邻200m跑道 · 乒乓球台 / 球车 / 体操垫 / 体测仪 / 奖杯柜',
            description: '敞开双开门面向西侧操场，室内分区存放篮足球车、体操垫、跳箱跨栏、乒乓球台，并设有体育教师办公桌、体质监测仪与区运动会奖杯荣誉柜。',
          });

          const sannexIn = findGroupNode(sportsAnnex, 'sannex_in');
          interiorZones.push({
            era: 'modern',
            x: -72.4,
            z: -56.0,
            radius: 34,
            objects: [sannexIn, peBoard, peHit].filter(Boolean),
          });
        }

        // 3. Modern Props, Flagpole, Basketball Hoops, Lamps, Benches, Notice Boards & Heritage Steles
        if (glbCache.modern_campus_props) {
          const modernPropsRoot = enhanceModelMaterials(glbCache.modern_campus_props);
          const podiumProto = findGroupNode(modernPropsRoot, 'modern/flag_podium');
          if (podiumProto) {
            const podium = podiumProto.clone();
            podium.position.set(-46.5, 0, -67.2);
            podium.rotation.y = 0;
            secGroup.add(podium);
            flagAnim = createChineseFlag();
            flagAnim.mesh.position.set(-46.5, 11.75, -67.2);
            secGroup.add(flagAnim.mesh);
            dynamicNodes.add(flagAnim.mesh);
          }

          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/basketball_hoop'), [
            [-52.6, 0, -59.2, 0],       [-40.4, 0, -59.2, 0],
            [-52.6, 0, -36.2, Math.PI], [-40.4, 0, -36.2, Math.PI],
            [-52.6, 0, -31.8, 0],       [-40.4, 0, -31.8, 0],
            [-52.6, 0,  -8.8, Math.PI], [-40.4, 0,  -8.8, Math.PI],
          ]);
          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/campus_lamp'), [
            [-6.2, 0, 29.0], [6.2, 0, 29.0], [-6.2, 0, 41.0], [6.2, 0, 41.0],
            [-19.5, 0, -2.0], [22.5, 0, -2.0], [-19.5, 0, -24.0], [22.5, 0, -24.0],
            [-18.0, 0, -48.0], [18.0, 0, -48.0], [-18.0, 0, -76.0], [18.0, 0, -76.0],
            [-26.0, 0, 58.2], [-10.0, 0, 58.2], [10.0, 0, 58.2], [26.0, 0, 58.2],
          ]);
          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/bench'), [
            [-14.5, 0, 31.5, 0.5], [14.5, 0, 31.5, -0.5],
            [-17.8, 0, 14.5, Math.PI / 2], [21.5, 0, 14.5, -Math.PI / 2],
            [-18.2, 0, -22.0, Math.PI / 2], [21.5, 0, -21.0, -Math.PI / 2],
            [-4.2, 0, -47.5, Math.PI / 2], [4.2, 0, -47.5, -Math.PI / 2],
            [74.0, 0, -78.0, -Math.PI / 2], [68.0, 0, -94.5, 0],
          ]);
          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/info_board'), [
            [-12.0, 0, 42.0, 0.15], [12.0, 0, 42.0, -0.15],
          ]);
          for (const [bx, bz, bry, noticeCfg] of [
            [-12.0, 42.0, 0.15, { title: '苏州市平江实验学校 · 校园公告栏', lines: ['• 10:00 阳光大课间 · 西侧200m跑道与北端升旗台', '• 护学通道：17:00 南校门与东大铁门同步开启，人行便门日间常开', '• 古城研学：大成殿校史馆与殿后苏式小花园每日开放'] }],
            [12.0, 42.0, -0.15, { title: '平江实验 · 一体两翼校园导览', lines: ['• 东翼：大铁门/便门、银杏大道、平江书院拱门白墙、图书馆、润德/11号楼与嘉树双小园', '• 西翼：长元学斋双合院（德润报告厅）、向下楼梯与行健操场', '• 北区：开阔北院广场与品字三楼（西北3F / 北中3F含地库 / 东北4F）'] }],
          ]) {
            const nFront = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
            nFront.position.set(bx + Math.sin(bry) * 0.12, 1.55, bz + Math.cos(bry) * 0.12);
            nFront.rotation.y = bry;
            const nBack = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
            nBack.position.set(bx - Math.sin(bry) * 0.12, 1.55, bz - Math.cos(bry) * 0.12);
            nBack.rotation.y = bry + Math.PI;
            secGroup.add(nFront, nBack);
          }

          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/trash_bin'), [
            [-22.0, 0, 31.0], [22.0, 0, 31.0], [-18.5, 0, -34.0], [22.0, 0, -34.0],
          ]);
          addInstancedPropBucket(secGroup, findGroupNode(modernPropsRoot, 'modern/tree_sign'), [
            [-14.2, 0, -14.2, 0.3], [14.2, 0, -14.2, -0.3],
          ]);

          const heritageProto = findGroupNode(modernPropsRoot, 'modern/heritage_stele');
          if (heritageProto) {
            const hStele = heritageProto.clone();
            hStele.position.set(-11.5, 0, -1.8);
            secGroup.add(hStele);
            modernSecPlaques.add('苏州市文物保护单位', 1.05, 0.38, 'heritage_red', { pos: [-11.5, 1.15, -1.64] });

            const gateStele = heritageProto.clone();
            gateStele.position.set(-11.5, 0, 50.8);
            secGroup.add(gateStele);
            modernSecPlaques.add('长洲县学', 1.08, 0.42, 'stone_carved', { pos: [-11.5, 1.25, 50.96] });
          }
        }

        const secPlaquesMesh = modernSecPlaques.build();
        if (secPlaquesMesh) secGroup.add(secPlaquesMesh);

        // 4. Commuter E-Bikes (sync immediately with current dismissal count!)
        if (glbCache.prop_ebike) {
          const ebikeProto = enhanceModelMaterials(glbCache.prop_ebike);
          ebikeSystem = buildInstancedEbikes(secGroup, ebikeProto);
          ebikeSystem.setVisibleCount(lastEbikeCount);
        }

        modernGroup.add(secGroup);
        freezeStaticSubtree(secGroup, dynamicNodes);
        if (onShadowDirty) onShadowDirty();
      }).catch((err) => {
        modernSecondaryPromise = null;
        console.warn('Secondary modern assets failed:', err);
      });
    }
    return modernSecondaryPromise;
  }

  function mountModernInteriorArt() {
    if (modernWingIntMounted || !modernBuilt) return;
    modernWingIntMounted = true;

    const guardCctvBoard = createExhibitionBoardMesh(
      '平江实验安防总控 · 4路高清监控',
      [
        '• CAM-01 南校门护学岗 [在线]   CAM-02 东南大铁门 [在线]',
        '• CAM-03 泮池大成殿中轴 [在线]   CAM-04 西侧行健操场 [在线]',
        '• 门禁联控：自动同步早入校 / 放学电动门开关状态',
      ],
      1.34, 0.80, 'blackboard'
    );
    guardCctvBoard.position.set(-14.81, 1.72, 45.85);
    guardCctvBoard.rotation.y = Math.PI / 2;
    modernGroup.add(guardCctvBoard);

    const f1GuideBoard = createExhibitionBoardMesh(
      '平江书院 · 图书馆导览（一楼狭长门厅 · 请沿楼梯上二楼）',
      ['• 一楼：图书自助归还台、典藏书库外廊与直通二楼宽幅楼梯', '• 二楼：全幅通透阅览大厅、借阅台、胡桃木藏书区与北厅静读区', '• 室外西侧同步设有苏式「楼梯(上)」衔接二楼书院空间'],
      4.6, 1.65, 'museum'
    );
    f1GuideBoard.position.set(62.42, 2.10, -8.0);
    f1GuideBoard.rotation.y = -Math.PI / 2;
    const libFeature = createExhibitionBoardMesh(
      '平江书院 · 二楼图书馆（博学笃行 · 尚美致远）',
      ['读万卷江南诗书   承百年长洲文脉   藏书与静读一体全景阅览大厅'],
      4.6, 1.60, 'scroll_screen'
    );
    libFeature.position.set(64.0, 5.95, -21.90);
    const libMuralN = createCulturalArtworkMesh('ink_landscape', 3.0, 1.60);
    libMuralN.position.set(59.6, 5.95, -21.90);
    const libMuralNE = createCulturalArtworkMesh('ink_plum_bamboo', 3.0, 1.60, { title: '平江书院 · 吴门文脉书香壁画' });
    libMuralNE.position.set(68.4, 5.95, -21.90);
    const libBoardS = createExhibitionBoardMesh(
      '二楼阅览大厅 · 借阅与静读公约',
      ['• 南厅：阳光橡木阅览桌、暖光黄铜台灯与窗畔阅读沙发角', '• 中央与东墙：四组中岛书架与五组通顶胡桃木藏书墙', '• 借还服务：楼梯口即达借阅服务台与自助借还书机'],
      4.6, 1.62, 'museum'
    );
    libBoardS.position.set(64.0, 5.80, 5.90);
    libBoardS.rotation.y = Math.PI;
    modernGroup.add(f1GuideBoard, libFeature, libMuralN, libMuralNE, libBoardS);

    const derunTitle = createExhibitionBoardMesh(
      '苏州市平江实验学校 · 德润大礼堂',
      ['门口朝北 · 文化展廊两次右拐入高区 · 一路向下直抵标准舞台', '平江教育集团教师发展大会 · 江南文化与古城保护学术讲堂'],
      5.80, 3.15, 'scroll_screen'
    );
    derunTitle.position.set(-24.42, 4.05, 38.25);
    derunTitle.rotation.y = -Math.PI / 2;
    const cyExh1 = createExhibitionBoardMesh(
      '长元学斋 · 序厅导览（一路展廊 · 两次右拐步入大礼堂）',
      ['• 沿东展厅南行右拐，穿行21米江南文化展览长廊逐级而上', '• 展廊尽头再次右拐穿过双开隔音门，即达德润大礼堂高区入口', '• 沿礼堂红毯阶梯一路向下，直抵红丝绒大幕标准舞台'],
      3.8, 1.55, 'museum'
    );
    cyExh1.position.set(-20.82, 2.00, 37.2);
    cyExh1.rotation.y = -Math.PI / 2;
    const cyExh2 = createExhibitionBoardMesh(
      '第一展区 · 长洲县学八百年文脉与状元名贤',
      ['• 1541 明嘉靖二十年迁建新学前，与大成殿中轴一脉相承', '• 陆肯堂、陆润庠、文徵明、胡绳等名贤校友群星璀璨', '• 展柜陈列县学拓片与校史典籍复制珍品'],
      4.2, 1.55, 'museum'
    );
    cyExh2.position.set(-26.4, 2.95, 44.72);
    cyExh2.rotation.y = Math.PI;
    const cyExh3 = createCulturalArtworkMesh('ink_landscape', 4.6, 1.65);
    cyExh3.position.set(-33.0, 3.70, 42.54);
    const cyExh4 = createExhibitionBoardMesh(
      '第三展区 · 平江学子美育画廊与非遗传习（前方右拐入大礼堂）',
      ['• 苏绣、桃花坞木版年画、江南丝竹与学生水墨长卷联展', '• 前行至西端高台右拐，穿过双开胡桃木隔音门步入大礼堂后排'],
      4.2, 1.55, 'scroll_screen'
    );
    cyExh4.position.set(-40.2, 4.45, 44.72);
    cyExh4.rotation.y = Math.PI;
    modernGroup.add(derunTitle, cyExh1, cyExh2, cyExh3, cyExh4);

    const derunHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 6.2), hiddenProxyMat);
    derunHit.position.set(-24.48, 4.05, 38.25);
    modernGroup.add(derunHit);
    tagInteractable(derunHit, {
      name: '长元学斋 · 文化展廊与德润大礼堂',
      role: '北入口展廊 + 两层挑空阶梯大礼堂',
      era: 'modern',
      isSmallPoi: true,
      position: [-24.48, 4.05, 38.25],
      subtitle: '门口朝北 · 一路文化展览 · 两次右拐入礼堂高区 · 一路往下直抵标准舞台',
      description: '北侧主门入东序厅，经两次右拐沿21米江南文化展览长廊（配展墙与展柜）缓步登至礼堂后排高区，穿过隔音木门即可沿中央红毯阶梯一路下行直抵红丝绒大幕标准舞台。',
    });

    const cls65Board = createExhibitionBoardMesh(
      '六(5)班 · 今日课题：寻访长洲县学与平江八百年文脉',
      ['1. 语文王老师（班主任）主讲 · 润德楼二楼左手边六(5)班教室', '2. 数学李老师（副班主任）、英语朱老师同在二楼右手边办公室', '3. 博学笃行 · 尚美致远 — 珍惜小学毕业季美好时光'],
      6.0, 1.68, 'blackboard'
    );
    cls65Board.position.set(46.77, 5.52, -40.3);
    cls65Board.rotation.y = Math.PI / 2;
    const cls65Motto = createPlaqueMesh('六(5)班 · 博学 · 笃行 · 尚美 · 致远', 4.4, 0.50, 'modern_gold');
    cls65Motto.position.set(46.76, 6.76, -40.3);
    cls65Motto.rotation.y = Math.PI / 2;
    wallClock = createWallClockMesh(0.56);
    wallClock.mesh.position.set(46.79, 6.68, -37.3);
    wallClock.mesh.rotation.y = Math.PI / 2;
    const cls65BackArt = createCulturalArtworkMesh('blackboard_art', 4.4, 1.62);
    cls65BackArt.position.set(58.70, 5.55, -39.3);
    cls65BackArt.rotation.y = -Math.PI / 2;
    const cls65Timetable = createCulturalArtworkMesh('timetable_wall', 2.6, 1.72);
    cls65Timetable.position.set(58.70, 5.55, -42.7);
    cls65Timetable.rotation.y = -Math.PI / 2;
    const g6OfficeBoard = createExhibitionBoardMesh(
      '润德楼2F · 六年级教师办公室（六(5)班教研组）',
      ['• 班主任 / 语文：王老师（上课时段于二楼左手边六(5)班讲台授课）', '• 副班主任 / 数学：李老师（工位备课、数学思维答疑与作业批改）', '• 英语学科：朱老师（英语口语情景教研与毕业季展示指导）'],
      4.8, 1.68, 'museum'
    );
    g6OfficeBoard.position.set(64.18, 5.55, -40.3);
    g6OfficeBoard.rotation.y = Math.PI / 2;
    const g6DeskSigns = createPlaqueBatchBuilder();
    g6DeskSigns.add('语文 · 王老师（班主任）', 1.05, 0.22, 'modern_gold', { pos: [67.49, 5.06, -41.20], rotY: Math.PI });
    g6DeskSigns.add('数学 · 李老师（副班主任）', 1.12, 0.22, 'guard_blue', { pos: [69.78, 5.06, -41.20], rotY: Math.PI });
    g6DeskSigns.add('英语 · 朱老师', 0.88, 0.22, 'guard_blue', { pos: [72.08, 5.06, -41.20], rotY: Math.PI });
    const g6DeskSignsMesh = g6DeskSigns.build();
    const cls65Hit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 6.0), hiddenProxyMat);
    cls65Hit.position.set(46.85, 5.52, -40.3);
    const g6OffHit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 4.8), hiddenProxyMat);
    g6OffHit.position.set(64.25, 5.55, -40.3);
    modernGroup.add(cls65Board, cls65Motto, wallClock.mesh, cls65BackArt, cls65Timetable, g6OfficeBoard, g6DeskSignsMesh, cls65Hit, g6OffHit);
    tagInteractable(cls65Hit, {
      name: '六(5)班智慧教室（润德楼二楼左手边）',
      role: '核心主力教学教室',
      era: 'modern',
      isSmallPoi: true,
      position: [46.85, 5.52, -40.3],
      subtitle: '班主任语文王老师主讲 · 沿雨棚步入润德楼二楼左转即达',
      description: '十六席现代智慧课桌整齐面向西墙黑板与讲台，背后设六(5)班毕业季银杏黑板报与课程表墙，隔壁同层右手边即是王/李/朱三位老师的二楼办公室。',
    });
    tagInteractable(g6OffHit, {
      name: '六年级教师办公室（润德楼二楼右手边）',
      role: '王老师 / 李老师 / 朱老师 2F 办公区',
      era: 'modern',
      isSmallPoi: true,
      position: [64.25, 5.55, -40.3],
      subtitle: '班主任语文王老师 · 副班主任数学李老师 · 英语朱老师',
      description: '位于润德教学楼二楼楼梯右手边，与六(5)班教室同层相对；内设三位老师专属工位、集体备课长桌、档案柜与饮水机。',
    });

    interiorZones.push(
      { era: 'modern', x: 64.0, z: -8.0, radius: 46, objects: [f1GuideBoard, libFeature, libMuralN, libMuralNE, libBoardS] },
      { era: 'modern', x: -33.0, z: 39.5, radius: 42, objects: [derunTitle, cyExh1, cyExh2, cyExh3, cyExh4, derunHit] },
      { era: 'modern', x: 60.6, z: -41.5, radius: 46, objects: [cls65Board, cls65Motto, wallClock.mesh, cls65BackArt, cls65Timetable, g6OfficeBoard, g6DeskSignsMesh, cls65Hit, g6OffHit] },
    );
  }

  async function ensureModernWingInterior() {
    mountModernInteriorArt();
    return Promise.resolve();
  }

  async function ensureModernCampusInteriors() {
    if (modernCampusIntMounted) return;
    if (!modernCampusIntPromise) {
      modernCampusIntPromise = loadModels(['modern_campus_interiors'], false).then(() => {
        if (modernCampusIntMounted) return;
        modernCampusIntMounted = true;
        const ciRoot = enhanceModelMaterials(glbCache.modern_campus_interiors);
        const musicRoom = findGroupNode(ciRoot, 'campus_in/music_room');
        const teacherOffices = findGroupNode(ciRoot, 'campus_in/teacher_offices');
        const principalAdmin = findGroupNode(ciRoot, 'campus_in/principal_admin');

        // 1) Music Classroom in Changyuan North Wing West Half (-35.5, 0, 21.0)
        if (musicRoom) {
          musicRoom.position.set(-35.5, 0, 21.0);
          modernGroup.add(musicRoom);
          const musicBoard = createExhibitionBoardMesh(
            '专业音乐教室 · 合唱与江南民乐排练',
            ['• 声乐合唱：三层合唱阶梯台 · 三角钢琴伴奏', '• 江南丝竹：古筝、评弹、民乐社团器乐实训', '• 音乐素养：五线谱视唱练耳与经典名曲赏析'],
            4.8, 1.72, 'blackboard'
          );
          musicBoard.position.set(-43.0, 2.15, 15.86);
          modernGroup.add(musicBoard);

          const musHit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), hiddenProxyMat);
          musHit.position.set(-46.1, 1.5, 18.8);
          modernGroup.add(musHit);
          tagInteractable(musHit, {
            name: '长元北楼 · 专业音乐教室（三角钢琴与合唱台）',
            role: '美育艺术功能室',
            era: 'modern',
            isSmallPoi: true,
            position: [-46.1, 1.5, 18.8],
            subtitle: '三角钢琴 · 三层合唱阶梯 · 古筝民乐与五线谱教学',
            description: '室内布置三角钢琴、声学木格栅吸音墙、三层合唱阶梯台、古筝与大鼓民乐角及八席谱架课椅，承载全校音乐课与合唱团排练。',
          });

          interiorZones.push({
            era: 'modern',
            x: -42.5,
            z: 21.0,
            radius: 36,
            objects: [musicRoom, musicBoard, musHit],
          });
        }

        // 2) Grade 1-6 Teacher Offices in Changyuan North Wing East Half (-35.5, 0, 21.0)
        if (teacherOffices) {
          teacherOffices.position.set(-35.5, 0, 21.0);
          modernGroup.add(teacherOffices);
          const offBoard = createExhibitionBoardMesh(
            '平江实验学校 · 一至六年级教师教研办公区',
            ['• 西区：一～三年级教研组（低年级启蒙、识字与习惯养成）', '• 东区：四～六年级教研组（语文数学英科学科集体备课）', '• 今日教研：14:00 跨学科古城研学集体备课会'],
            5.0, 1.72, 'museum'
          );
          offBoard.position.set(-28.4, 2.15, 15.86);
          modernGroup.add(offBoard);

          const offSigns = createPlaqueBatchBuilder();
          offSigns.add('一至三年级教师办公室', 1.85, 0.34, 'guard_blue', { pos: [-31.9, 3.22, 16.0] });
          offSigns.add('四至六年级教师办公室', 1.85, 0.34, 'guard_blue', { pos: [-25.3, 3.22, 16.0] });
          const offSignsMesh = offSigns.build();
          modernGroup.add(offSignsMesh);

          const offHit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 1.4), hiddenProxyMat);
          offHit.position.set(-30.1, 1.4, 23.2);
          modernGroup.add(offHit);
          tagInteractable(offHit, {
            name: '各年级教师办公室（一至六年级教研组）',
            role: '教师日常办公与集体备课空间',
            era: 'modern',
            isSmallPoi: true,
            position: [-30.1, 1.4, 23.2],
            subtitle: '低/高年级分区工位 · 集体备课长桌 · 档案柜与作业架',
            description: '采用半透木格栅划分为一～三年级与四～六年级两个教研组办公区，配置8组教师办公工位、作业批改台、集体备课长桌、档案柜与饮水机。',
          });

          interiorZones.push({
            era: 'modern',
            x: -28.5,
            z: 21.0,
            radius: 36,
            objects: [teacherOffices, offBoard, offSignsMesh, offHit],
          });
        }

        // 3) Principal's Office & Administrative Suite in NE 4-Story Parallel Wing (16.5, 0, -85.0)
        if (principalAdmin) {
          principalAdmin.position.set(16.5, 0, -85.0);
          modernGroup.add(principalAdmin);

          // Mount 《姑苏平江书韵图》 flush on unobstructed West wall of Principal's Office (inner wall X = 2.48 -> 2.54!)
          const prinMural = createCulturalArtworkMesh('ink_landscape', 3.4, 1.85);
          prinMural.position.set(2.54, 2.28, -86.7);
          prinMural.rotation.y = Math.PI / 2;
          const adminBoard = createExhibitionBoardMesh(
            '苏州市平江实验学校 · 行政办公与校务会议室',
            ['• 校长室：治校方略、家校共育与古城教育集团交流接待', '• 教导处 / 德育处：课程教研统筹、学生发展与校园德育', '• 总务处 / 校办：智慧校园运维、文物古建日常巡检保障'],
            4.8, 1.78, 'scroll_screen'
          );
          adminBoard.position.set(20.9, 2.18, -90.18);
          modernGroup.add(prinMural, adminBoard);

          const admSigns = createPlaqueBatchBuilder();
          admSigns.add('校长室 · 博学笃行', 1.85, 0.36, 'modern_gold', { pos: [6.9, 3.22, -90.0] });
          admSigns.add('教导处 · 德育处 · 总务处', 2.25, 0.36, 'guard_blue', { pos: [27.3, 3.22, -90.0] });
          const admSignsMesh = admSigns.build();
          modernGroup.add(admSignsMesh);

          const prinHit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 1.4), hiddenProxyMat);
          prinHit.position.set(6.9, 1.4, -87.1);
          modernGroup.add(prinHit);
          tagInteractable(prinHit, {
            name: '校长办公室（四层启智行政楼1F）',
            role: '学校行政决策与文化接待空间',
            era: 'modern',
            isSmallPoi: true,
            position: [6.9, 1.4, -87.1],
            subtitle: '四层启智行政楼西厅 · 新苏式大班台 / 整墙书柜 / 苏式茶席会客区',
            description: '内设胡桃木校长大班台、整墙教育典籍与奖杯书柜、国旗校旗立架与苏式会客茶席沙发，西墙挂《姑苏平江书韵图》。',
          });

          const admHit = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.6, 1.8), hiddenProxyMat);
          admHit.position.set(20.9, 1.4, -86.6);
          modernGroup.add(admHit);
          tagInteractable(admHit, {
            name: '行政人员办公室与校务会议室',
            role: '教导处 / 德育处 / 总务处 / 校办',
            era: 'modern',
            isSmallPoi: true,
            position: [20.9, 1.4, -86.6],
            subtitle: '四层启智行政楼东厅 · 校务会议长桌与行政办公工位',
            description: '集教导处、德育处、总务处与校办行政工位、8席校务行政会议长桌、多功能打印机与档案柜于一体，支撑全校日常运转。',
          });

          interiorZones.push({
            era: 'modern',
            x: 16.5,
            z: -85.0,
            radius: 42,
            objects: [principalAdmin, prinMural, adminBoard, admSignsMesh, prinHit, admHit],
          });
        }
      });
    }
    return modernCampusIntPromise;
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
    ancientExtPlaques.add('义路', 0.56, 0.96, 'stone_carved', { pos: [-13.8, 2.05, 51.88] });
    ancientExtPlaques.add('礼门', 0.56, 0.96, 'stone_carved', { pos: [13.8, 2.05, 51.88] });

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

    // Historically authentic Ming Jiajing (1541) East & West Cloister enshrined sages
    // (Removed anachronistic living/unborn Wen Zhengming d.1559, Gui Youguang d.1571, Gu Yanwu b.1613!)
    for (const [label, cz] of [['先贤子游', -22], ['先贤周敦颐', -15], ['先贤程颢', -8]]) {
      ancientExtPlaques.add(label, 0.95, 0.34, 'ancient_gold', { pos: [27.18, 2.25, cz], rotY: -Math.PI / 2 });
    }
    for (const [label, cz] of [['先贤董仲舒', -22], ['先贤韩愈', -15], ['先贤朱熹', -8]]) {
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
    for (const m of seatMarkers) dynamicNodes.add(m);
    for (const m of podiumMarkers) dynamicNodes.add(m);
    freezeStaticSubtree(ancientGroup, dynamicNodes);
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
    const tasks = [ensureDachengInterior()];
    if (era === 'modern' && modernBuilt) {
      tasks.push(ensureModernWingInterior(), ensureModernCampusInteriors());
    }
    if (era === 'ancient' && ancientBuilt) tasks.push(ensureMinglunInterior());
    return Promise.all(tasks);
  }

  if (initialEra === 'modern') mountModernEra();
  else mountAncientEra();
  freezeStaticSubtree(sharedGroup, dynamicNodes);

  let backgroundStreamStarted = false;
  let backgroundStreamPromise = null;
  function startBackgroundStream() {
    if (backgroundStreamStarted) return backgroundStreamPromise || Promise.resolve();
    backgroundStreamStarted = true;
    backgroundStreamPromise = new Promise((resolve) => {
      const kick = () => {
        if (currentEra === 'modern') {
          ensureModernSecondary()
            .then(() => ensureEraInteriors('modern'))
            .finally(resolve);
        } else {
          ensureEraInteriors('ancient');
          resolve();
        }
      };
      scheduleBackgroundTask(kick, 40);
    });
    return backgroundStreamPromise;
  }

  let currentEra = initialEra;
  let allowInactiveDispose = false;
  let inactiveDisposeTimer = null;

  function disposeEraCacheIfInactive(targetEra) {
    if (!allowInactiveDispose || targetEra === currentEra) return;
    const filesToDrop = targetEra === 'modern'
      ? [...MODERN_HERO_FILES, ...MODERN_SECONDARY_FILES, 'modern_wing_interiors', 'modern_campus_interiors']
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
      await loadModels(MODERN_HERO_FILES, false, 6);
      mountModernEra();
      scheduleBackgroundTask(() => ensureModernSecondary(), 80);
    } else if (era === 'ancient' && !ancientBuilt) {
      await loadModels(ANCIENT_EXTERIOR_FILES, false, 6);
      mountCourtyardDetails();
      mountAncientEra();
    }
    if (backgroundStreamStarted) {
      scheduleBackgroundTask(() => ensureEraInteriors(era), 180);
    }
    const isAncient = era === 'ancient';
    ancientGroup.visible = isAncient;
    modernGroup.visible = !isAncient;
    ginkgoGrove.setEra(era);
    modernGinkgoGrove.setEra(era);
    if (onShadowDirty) onShadowDirty();

    if (allowInactiveDispose) {
      const staleEra = isAncient ? 'modern' : 'ancient';
      inactiveDisposeTimer = setTimeout(() => disposeEraCacheIfInactive(staleEra), 45000);
    }
  }

  ancientGroup.visible = initialEra === 'ancient';
  modernGroup.visible = initialEra === 'modern';
  ginkgoGrove.setEra(initialEra);
  modernGinkgoGrove.setEra(initialEra);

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
      if (!wallOccluderCache[era]) {
        wallOccluderCache[era] = [...wallOccluders.shared, ...(wallOccluders[era] || [])];
      }
      return wallOccluderCache[era];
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
      return Math.abs(gateOpenRatio - gateTargetOpen) > 0.004 || Math.abs(wicketOpenRatio - wicketTargetOpen) > 0.004;
    },
    startBackgroundStream,
    setTreeCanopyShadow(enabled) {
      ginkgoGrove.setCanopyShadow(enabled);
      modernGinkgoGrove.setCanopyShadow(enabled);
    },
    setDisposeInactiveEra(enabled) {
      allowInactiveDispose = !!enabled;
    },
    setEbikeCount(count) {
      lastEbikeCount = count;
      if (ebikeSystem) ebikeSystem.setVisibleCount(count);
      setActiveEbikeCollisionCount(count);
    },
    setSeason(season) {
      ginkgoGrove.setSeason(season);
      modernGinkgoGrove.setSeason(season);
    },
    updateDynamicInfo({ simMinutes, ledTop, ledBottom } = {}) {
      if (typeof simMinutes === 'number') {
        wicketTargetOpen = simMinutes < 1110 ? 1.0 : 0.0;
        if (wallClock) wallClock.update(simMinutes);
      }
      if (ledScreen && ledTop) {
        ledScreen.update(ledTop, ledBottom || '');
      }
    },
    setEra,
    update(dt, elapsed, cameraPos) {
      if (flagAnim && modernGroup.visible) {
        if (!cameraPos || (cameraPos.x < 20 && Math.hypot(cameraPos.x + 46.5, cameraPos.z + 67.2) < 165)) {
          flagAnim.update(elapsed);
        }
      }
      if (cameraPos) {
        const highAerial = cameraPos.y > 14.0;
        if (!highAerial) {
          if (!dachengIntMounted && Math.hypot(cameraPos.x, cameraPos.z + 23.5) <= 44) ensureDachengInterior();
          if (currentEra === 'modern' && !modernWingIntMounted && (
            Math.hypot(cameraPos.x - 64.0, cameraPos.z + 8.0) <= 50 ||
            Math.hypot(cameraPos.x - 60.6, cameraPos.z + 41.5) <= 50 ||
            Math.hypot(cameraPos.x + 33.0, cameraPos.z - 39.5) <= 48 ||
            Math.hypot(cameraPos.x + 13.1, cameraPos.z - 45.7) <= 32
          )) ensureModernWingInterior();
          if (currentEra === 'modern' && !modernCampusIntMounted && (Math.hypot(cameraPos.x + 35.5, cameraPos.z - 21.0) <= 46 || Math.hypot(cameraPos.x - 16.5, cameraPos.z + 85.0) <= 48)) ensureModernCampusInteriors();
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
        if (eastGateLeafL && eastGateLeafR) {
          eastGateLeafL.rotation.y = gateOpenRatio * 0.68;
          eastGateLeafR.rotation.y = -gateOpenRatio * 0.68;
        }
      }
      if (eastWicketLeaf && Math.abs(wicketOpenRatio - wicketTargetOpen) > 0.0005) {
        wicketOpenRatio = THREE.MathUtils.lerp(wicketOpenRatio, wicketTargetOpen, Math.min(1, dt * 4.2));
        eastWicketLeaf.rotation.y = -wicketOpenRatio * 1.16;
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
