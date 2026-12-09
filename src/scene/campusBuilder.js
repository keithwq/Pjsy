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

// 26 Authentic Ginkgo Trees matching Esri Zoom-19 aerial canopy pattern:
// - Dense 80m East Ginkgo Avenue separating Heritage Axis from the 5 East-Wing courtyard halls
// - Clustered north grove immediately behind Dacheng Hall (clear of ancient Mingluntang!)
// - West & South ceremonial framing ring (clear of West 200m track & ancient East/West Cloisters!)
const GINKGO_LOCATIONS = [
  // East 80m Ginkgo Forest Belt (11 trees)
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
  [27.5, -70.5, 1.02, 5.4],
  // North Grove immediately behind Dacheng Hall (clear of ancient Mingluntang |x|<=11, z in [-53.4,-44.6])
  [-13.5, -36.5, 1.04, 1.9],
  [-5.5, -37.2, 1.08, 3.5],
  [5.5, -37.2, 1.06, 0.7],
  [13.5, -36.5, 1.02, 4.4],
  [-16.5, -45.5, 0.98, 2.6],
  [16.5, -45.5, 1.00, 5.0],
  // West Courtyard & Lingxing Plaza Framing Ginkgos (clear of West track x <= -24.5 & West Cloister)
  [-20.4, -9.5, 1.10, 1.1],
  [-20.6, -19.5, 1.12, 3.9],
  [-20.4, -29.5, 1.02, 5.3],
  [-16.5, 6.5, 1.02, 2.4],
  [-16.5, 16.5, 0.98, 0.6],
  [-16.5, 27.5, 0.96, 4.2],
  [-15.5, 41.0, 0.94, 1.5],
  [15.5, 41.0, 0.95, 3.8],
  // North Passage & NE Courtyard Accent Trees
  [-29.5, -83.5, 1.04, 2.0],
  [54.0, -79.5, 0.96, 4.9],
  [68.0, -79.5, 0.98, 1.2],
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
    name: '东翼 · 平江书院与五排合院教学区（可入内）',
    era: 'modern',
    position: [52, 6.0, -28.0],
    subtitle: '今 · 古银杏带以东五进苏式书院合院教学楼群',
    description: '西侧临古银杏林带为一楼可步入的「平江书院」阅览大厅与「五(2)班」智慧教室，向东延展五排东西向黛瓦教学楼与四进江南绿化合院。',
  },
  {
    id: 'changyuan_pavilion',
    name: '西南区 · 长元学斋双合院综合体（可入内）',
    era: 'modern',
    position: [-50, 4.5, 33.0],
    subtitle: '今 · 干将路与平江路口新建江南文化传习中心（地上3845/地下3040㎡）',
    description: '2021年西区建筑整治改造新建的双进围合苏式院落综合体，含可步入的东院德润报告厅、书画非遗传习室以及紧贴平江路的西院综合楼群。',
  },
  {
    id: 'sports_field',
    name: '西侧行健空间 · 200m跑道与四连片篮球场',
    era: 'modern',
    position: [-46.5, 3.0, -34.0],
    subtitle: '今 · 大成殿正西侧南北向塑胶操场 · 2×2标准篮球场 · 西北综合楼',
    description: '紧邻大成殿西侧的200米环形红塑胶跑道，内场规整划设4片标准室外篮球场，配西侧体育辅助配房、升旗台与西北教学楼。',
  },
  {
    id: 'north_teaching',
    name: '殿后52m文保控建广场 & 正北主教学楼',
    era: 'modern',
    position: [2.0, 6.0, -78.0],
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
function buildInstancedGinkgoGrove(parent, ginkgoRoot) {
  ginkgoRoot.updateMatrixWorld(true);
  const trunkNode = findGroupNode(ginkgoRoot, 'ginkgo/trunk');
  const canopyNode = findGroupNode(ginkgoRoot, 'ginkgo/canopy');
  const ringNode = findGroupNode(ginkgoRoot, 'ginkgo/tree_ring');

  const count = GINKGO_LOCATIONS.length;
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
      GINKGO_LOCATIONS.forEach(([gx, gz, sc, ry], i) => {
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
  GINKGO_LOCATIONS.forEach(([gx, gz, sc], i) => {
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

  async function loadModels(names, reportProgress = false) {
    let done = 0;
    await mapWithConcurrency(names, 4, async (name) => {
      if (!glbCache[name]) {
        if (!inflightLoads[name]) {
          inflightLoads[name] = loadWithRetry(() => loader.loadAsync(assetUrl(`models/${name}.glb`)))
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
        if (/interior|wing_classroom|wing_library|changyuan_in/i.test(cur.name || '')) return;
        cur = cur.parent;
      }
      registerOccluderMesh(o, bucket);
    });
  }

  // 1. Critical First-Screen Exterior Shell ONLY (interiors stream in idle background -> ultra-fast first paint!)
  const SHARED_EXTERIOR_FILES = ['dacheng_hall', 'panchi_bridge', 'ginkgo_tree', 'courtyard_details'];
  const MODERN_EXTERIOR_FILES = [
    'modern_south_gate',
    'modern_academic_wing',
    'modern_changyuan_pavilion',
    'modern_changyuan_west',
    'modern_east_connector',
    'modern_sports_annex',
    'modern_campus_buildings',
    'modern_campus_props',
    'prop_ebike',
  ];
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
    [60.0, 0, -79.5, 0.8, 1.15], [64.0, 0, -52.5, -0.6, 0.95],
  ]);
  addInstancedPropBucket(sharedGroup, findGroupNode(detailRoot, 'detail/bamboo_clump'), [
    [-22.0, 0, -5.0, 0.2, 1.0], [22.0, 0, -5.0, 1.1, 1.0],
    [-22.0, 0, -29.0, 2.0, 1.0], [22.0, 0, -29.0, 0.7, 1.0],
    [-18.5, 0, 22.0, 1.5, 1.0], [18.5, 0, 22.0, 2.6, 1.0],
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
    // 1:1 from real photo: Front face of central tapered cream-stone screen wall ("蘇州市平江實驗學校" 8-frame green calligraphy)
    modernExtPlaques.add('蘇州市平江實驗學校', 8.3, 1.55, 'school_stele_front', { pos: [0, 1.48, 48.0 + 0.34] });
    // Reverse face: Heritage fair-faced concrete inscription ("長洲縣學")
    modernExtPlaques.add('長洲縣學', 8.3, 1.55, 'changzhou_concrete', { pos: [0, 1.48, 48.0 - 0.34], rotY: Math.PI });

    // Dynamic LED display mounted on Changyuan Xuezhai's sculptural curved entrance wall (matches real photo!)
    ledScreen = createDynamicLedMesh(2.85, 1.58);
    ledScreen.mesh.position.set(-20.41, 1.25, 37.7);
    ledScreen.mesh.rotation.y = Math.PI / 2;
    ledScreen.update('苏州市平江实验学校欢迎您', '博学 · 笃行 · 尚美 · 致远');
    modernGroup.add(ledScreen.mesh);

    modernExtPlaques.add('护学通道', 1.04, 0.52, 'guard_blue', { pos: [11.2, 1.95, 48.0 + 1.86] });
    modernExtPlaques.add('干将东路 · 姑苏区', 1.65, 0.46, 'guard_blue', { pos: [-24.0, 2.35, 60.2] });

    // East Gate (东侧门 / 东南2门) at x=24.0, z=48.0 — batched into 3 Draw Calls (down from 5)
    const eastGateGroup = new THREE.Group();
    eastGateGroup.position.set(24.0, 0, 48.0);
    const egPierMat = new THREE.MeshStandardMaterial({ color: 0xdcd6c7, roughness: 0.78 });
    const egCapMat = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.72 });
    const egDummy = new THREE.Object3D();
    const egPierInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 2.30, 0.82), egPierMat, 2);
    egPierInst.castShadow = true;
    egPierInst.receiveShadow = true;
    const egCapInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.14, 0.98), egCapMat, 2);
    [-3.6, 3.6].forEach((px, i) => {
      egDummy.position.set(px, 1.15, 0);
      egDummy.updateMatrix();
      egPierInst.setMatrixAt(i, egDummy.matrix);
      egDummy.position.set(px, 2.37, 0);
      egDummy.updateMatrix();
      egCapInst.setMatrixAt(i, egDummy.matrix);
    });
    egPierInst.instanceMatrix.needsUpdate = true;
    egCapInst.instanceMatrix.needsUpdate = true;
    egPierInst.computeBoundingSphere();
    egCapInst.computeBoundingSphere();
    eastGateGroup.add(egPierInst, egCapInst);
    const egTrack = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.03, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xb0b4ba, metalness: 0.8, roughness: 0.3 })
    );
    egTrack.position.set(0, 0.015, 0);
    eastGateGroup.add(egTrack);
    modernGroup.add(eastGateGroup);
    modernExtPlaques.add('平江实验学校 · 东门', 1.6, 0.42, 'school_stele_front', { pos: [27.6, 1.65, 48.44] });

    // 1. East Wing (36.0, 0, -11.0) + Changyuan North Wing (-35.5, 0, 21.0) batched into 1 InstancedMesh set (saves 8 Draw Calls!)
    const wingProto = enhanceModelMaterials(glbCache.modern_academic_wing);
    const wingInsts = addInstancedPropBucket(
      modernGroup,
      wingProto,
      [
        [36.0, 0, -11.0, -Math.PI / 2, 1.0],
        [-35.5, 0, 21.0, 0, 1.0],
      ],
      { castShadow: true }
    );
    for (const wInst of wingInsts) {
      registerOccluderMesh(wInst, 'modern');
    }
    addLandmarkHitBox(modernGroup, 36.0, 5.5, -11.0, 16, 11, 32, LANDMARK_META[4]);

    modernExtPlaques.add('平江书院（图书馆 · 音乐教室 · 教学区）', 4.6, 0.88, 'modern_gold', { pos: [26.9, 4.25, -11.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('平江书院 · 图书馆', 1.45, 0.36, 'modern_gold', { pos: [31.1, 2.55, -7.8], rotY: -Math.PI / 2 });
    modernExtPlaques.add('音乐教室 · 五(2)班教室', 1.55, 0.36, 'guard_blue', { pos: [31.1, 2.55, -14.2], rotY: -Math.PI / 2 });
    // 1:1 from real photo: White balcony parapet mottos in navy-blue calligraphy facing the East courtyard
    modernExtPlaques.add('教 风   —   怀 爱     务 实     精 进', 20.0, 1.05, 'balcony_motto', { pos: [30.72, 4.85, -11.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('文 明     奋 进     学 风 · 乐 学     勤 学 · 善 学', 20.0, 1.05, 'balcony_motto', { pos: [30.72, 7.65, -11.0], rotY: -Math.PI / 2 });

    // 2. SW Corner: Authentic Double-Courtyard Changyuan Xuezhai Complex (x in [-89, -20], z in [15.5, 44.8])
    //    a) Walkable East-South Pavilion (-33.0, 0, 39.5) with Derun Lecture Hall & LED wall
    const changyuanRoot = enhanceModelMaterials(glbCache.modern_changyuan_pavilion);
    changyuanRoot.position.set(-33.0, 0, 39.5);
    changyuanRoot.rotation.y = Math.PI;
    modernGroup.add(changyuanRoot);
    tagInteractable(changyuanRoot, LANDMARK_META[5]);
    registerOccluders(changyuanRoot, 'modern');
    addLandmarkHitBox(modernGroup, -33.0, 4.0, 39.5, 26, 8, 12, LANDMARK_META[5]);

    modernExtPlaques.add('长元学斋', 5.2, 1.25, 'changyuan_sign', { pos: [-20.76, 5.85, 39.5], rotY: Math.PI / 2 });
    modernExtPlaques.add('长元学斋', 4.6, 1.10, 'changyuan_sign', { pos: [-33.0, 5.95, 44.36], rotY: 0 });

    //    b) East-North Wing enclosing Changyuan central garden patio (-35.5, 0, 21.0) — instanced above!
    addLandmarkHitBox(modernGroup, -35.5, 5.5, 21.0, 29, 11, 11, LANDMARK_META[5]);
    modernExtPlaques.add('长元北楼 · 艺术与综合教学楼', 3.8, 0.84, 'modern_gold', { pos: [-35.5, 4.15, 26.8], rotY: 0 });
    modernExtPlaques.add('长元北楼', 2.4, 0.72, 'modern_gold', { pos: [-35.5, 4.15, 15.2], rotY: Math.PI });

    //    c) Newly Modeled West Courtyard Complex (-70.0, 0, 31.5) abutting Pingjiang Rd & Ganjiang Rd junction!
    const changyuanWest = enhanceModelMaterials(glbCache.modern_changyuan_west);
    changyuanWest.position.set(-70.0, 0, 31.5);
    modernGroup.add(changyuanWest);
    tagInteractable(changyuanWest, LANDMARK_META[5]);
    registerOccluders(changyuanWest, 'modern');
    addLandmarkHitBox(modernGroup, -70.0, 5.0, 31.5, 38, 10, 26, LANDMARK_META[5]);
    modernExtPlaques.add('长元学斋 · 江南文化传习中心', 4.8, 0.96, 'changyuan_sign', { pos: [-79.4, 4.35, 44.3], rotY: 0 });
    modernExtPlaques.add('长元西院 · 地下入口', 2.6, 0.64, 'guard_blue', { pos: [-82.5, 3.65, 17.8], rotY: Math.PI });

    const changyuanIn = findGroupNode(changyuanRoot, 'changyuan_in');
    const derunTitle = createExhibitionBoardMesh('长元学斋 · 德润报告厅', ['江南文化传习中心   美育与科创报告厅'], 4.8, 1.85, 'scroll_screen');
    derunTitle.position.set(-22.2, 2.05, 39.5);
    derunTitle.rotation.y = -Math.PI / 2;
    const cyArtBoard = createExhibitionBoardMesh(
      '江南文化传习室 · 书画音乐非遗',
      ['• 书法与吴门山水研习长案', '• 民乐/古琴/苏绣非遗手工社团', '• 2021年苏州市平江实验学校西区新建投用'],
      4.4, 1.72, 'museum'
    );
    cyArtBoard.position.set(-43.8, 2.05, 39.5);
    cyArtBoard.rotation.y = Math.PI / 2;
    modernGroup.add(derunTitle, cyArtBoard);

    interiorZones.push({
      era: 'modern',
      x: -33.0,
      z: 39.5,
      radius: 34,
      objects: [changyuanIn, derunTitle, cyArtBoard].filter(Boolean),
    });

    // 3. Real-World Teaching Halls:
    //    - 5 Parallel East-West Suzhou Courtyard Rows in East Wing (x ~ 60..64, z from +7.5 to -93.5)
    //    - North Main 54m Linear Teaching Hall (x ~ 2, z = -94, clearing the 52m heritage north buffer!)
    //    - NW Teaching / Gym Wing North of the 200m Track (x = -56, z = -93)
    const campusBldgRoot = enhanceModelMaterials(glbCache.modern_campus_buildings);
    const thProto = findGroupNode(campusBldgRoot, 'bldg/teaching_hall');
    const rcProto = findGroupNode(campusBldgRoot, 'bldg/rain_corridor');

    if (thProto) {
      // [x, z, rotY, scaleX, scaleY, scaleZ, plaqueLabel, metaIdx]
      const teachingPlacements = [
        // East Wing: 5 parallel Suzhou Daiwa rows enclosing 4 green courtyards
        [64.0,   7.5, 0, 1.12, 0.88, 0.96, '8号楼 · 东区南院', 4],
        [64.5, -15.5, 0, 1.10, 0.94, 0.96, '润德教学楼', 4],
        [60.5, -39.5, 0, 1.34, 0.96, 1.00, '10号楼 · 信息科创楼', 4],
        [60.5, -65.5, 0, 1.34, 0.96, 1.00, '11号楼 · 云教室教研楼', 4],
        [60.5, -93.5, 0, 1.36, 0.96, 1.04, '崇文书院 · 东北合院', 4],
        // North Main 54m Teaching Hall (two cleanly joined 26.8m bays at z = -94 behind the 52m north plaza!)
        [-11.4, -94.0, 0, 0.84, 0.98, 1.02, '启智主教学楼（西）', 7],
        [15.4,  -94.0, 0, 0.84, 0.98, 1.02, '启智主教学楼（东）', 7],
        // NW Wing immediately North of the 200m track
        [-56.0, -93.0, 0, 1.18, 0.92, 0.98, '行健体育馆 · 西北教学楼', 6],
      ];
      // Batch ALL 8 teaching halls into InstancedMeshes (~42 Draw Calls saved for office iGPUs!)
      addInstancedPropBucket(
        modernGroup,
        thProto,
        teachingPlacements.map(([bx, bz, bry, sx, sy, sz]) => [bx, 0, bz, bry, sx, sy, sz]),
        { castShadow: true }
      );
      for (const [bx, bz, bry, sx, sy, sz, label, metaIdx] of teachingPlacements) {
        const bw = 32.2 * sx;
        const bd = 11.4 * sz;
        addLandmarkHitBox(
          modernGroup,
          bx,
          6.0 * sy,
          bz,
          bw,
          12.0 * sy,
          bd,
          LANDMARK_META[metaIdx],
          'modern'
        );
        modernExtPlaques.add(label, 3.1, 0.72, 'modern_gold', {
          pos: [bx, 3.65 * sy, bz + 5.55 * sz],
          rotY: bry,
        });
      }
    }

    // East Wing Two-Story Continuous Corridor Spine (x = 84.8, 4 instanced bays linking all 5 East rows!)
    const eastConnProto = enhanceModelMaterials(glbCache.modern_east_connector);
    addInstancedPropBucket(modernGroup, eastConnProto, [
      [84.8, 0, -4.0, 0, 1.0],
      [84.8, 0, -28.0, 0, 1.0],
      [84.8, 0, -52.0, 0, 1.0],
      [84.8, 0, -78.0, 0, 1.0],
    ], { castShadow: true });

    // West Trackside Auxiliary Sports Equipment Pavilion (-72.4, 0, -56.0)
    const sportsAnnex = enhanceModelMaterials(glbCache.modern_sports_annex);
    sportsAnnex.position.set(-72.4, 0, -56.0);
    sportsAnnex.scale.set(0.84, 1.0, 1.0);
    modernGroup.add(sportsAnnex);
    tagInteractable(sportsAnnex, LANDMARK_META[6]);
    registerOccluders(sportsAnnex, 'modern');
    addLandmarkHitBox(modernGroup, -72.4, 2.8, -56.0, 7.2, 5.6, 16.4, LANDMARK_META[6], 'modern');
    modernExtPlaques.add('行健体育器材室', 2.4, 0.56, 'guard_blue', { pos: [-68.9, 3.1, -56.0], rotY: Math.PI / 2 });

    // Wind-and-Rain Corridors (新建380㎡风雨连廊 — Instanced!)
    if (rcProto) {
      addInstancedPropBucket(modernGroup, rcProto, [
        [-15.5, 0, 34.5, 0, 1.0],
        [15.5, 0, 34.5, 0, 1.0],
        [24.5, 0, 11.5, Math.PI / 2, 1.0],
      ], { castShadow: true });
    }

    // Modern Props & Authentic West Track 4-Court Basketball Equipment
    const modernPropsRoot = enhanceModelMaterials(glbCache.modern_campus_props);
    const podiumProto = findGroupNode(modernPropsRoot, 'modern/flag_podium');
    if (podiumProto) {
      const podium = podiumProto.clone();
      podium.position.set(-71.2, 0, -34.0);
      podium.rotation.y = Math.PI / 2;
      modernGroup.add(podium);
      flagAnim = createChineseFlag();
      flagAnim.mesh.position.set(-71.2, 11.75, -34.0);
      modernGroup.add(flagAnim.mesh);
    }

    // 8 Regulation Basketball Hoops aligned 1:1 with the 2x2 basketball courts inside the 200m track!
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/basketball_hoop'), [
      [-52.6, 0, -59.0, 0],       [-40.4, 0, -59.0, 0],
      [-52.6, 0, -34.8, Math.PI], [-40.4, 0, -34.8, Math.PI],
      [-52.6, 0, -33.2, 0],       [-40.4, 0, -33.2, 0],
      [-52.6, 0,  -9.0, Math.PI], [-40.4, 0,  -9.0, Math.PI],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/campus_lamp'), [
      [-6.2, 0, 29.0], [6.2, 0, 29.0], [-6.2, 0, 41.0], [6.2, 0, 41.0],
      [-22.5, 0, -2.0], [22.5, 0, -2.0], [-22.5, 0, -24.0], [22.5, 0, -24.0],
      [-18.0, 0, -48.0], [18.0, 0, -48.0], [-18.0, 0, -76.0], [18.0, 0, -76.0],
      [-26.0, 0, 58.2], [-10.0, 0, 58.2], [10.0, 0, 58.2], [26.0, 0, 58.2],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/bench'), [
      [-14.5, 0, 31.5, 0.5], [14.5, 0, 31.5, -0.5],
      [-21.5, 0, 14.5, Math.PI / 2], [21.5, 0, 14.5, -Math.PI / 2],
      [-21.5, 0, -12.0, Math.PI / 2], [21.5, 0, -12.0, -Math.PI / 2],
    ]);
    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/info_board'), [
      [-12.0, 0, 42.0, 0.15], [12.0, 0, 42.0, -0.15],
    ]);
    for (const [bx, bz, bry, noticeCfg] of [
      [-12.0, 42.0, 0.15, { title: '苏州市平江实验学校 · 校园公告栏', lines: ['• 10:00 阳光大课间 · 西侧200m跑道与四连片篮球场', '• 护学通道：17:00 南门开启，请有序接送', '• 古城研学：大成殿文保红线52m控建广场每日开放'] }],
      [12.0, 42.0, -0.15, { title: '平江实验 · 一体两翼五空间导览', lines: ['• 东翼：古银杏林带 · 平江书院与五排合院教学区', '• 西翼：长元学斋双合院（德润报告厅）与行健操场', '• 北区：殿后52m文保控建广场与启智主教学楼'] }],
    ]) {
      const nFront = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
      nFront.position.set(bx + Math.sin(bry) * 0.12, 1.55, bz + Math.cos(bry) * 0.12);
      nFront.rotation.y = bry;
      const nBack = createCulturalArtworkMesh('campus_notice', 2.05, 1.18, noticeCfg);
      nBack.position.set(bx - Math.sin(bry) * 0.12, 1.55, bz - Math.cos(bry) * 0.12);
      nBack.rotation.y = bry + Math.PI;
      modernGroup.add(nFront, nBack);
    }

    addInstancedPropBucket(modernGroup, findGroupNode(modernPropsRoot, 'modern/trash_bin'), [
      [-22.0, 0, 31.0], [22.0, 0, 31.0], [-22.0, 0, -34.0], [22.0, 0, -34.0],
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

    addLandmarkHitBox(modernGroup, -46.5, 0.75, -34.0, 44, 1.5, 90, LANDMARK_META[6]);

    const ebikeProto = enhanceModelMaterials(glbCache.prop_ebike);
    ebikeSystem = buildInstancedEbikes(modernGroup, ebikeProto);

    // Register dynamic animated nodes so static matrix freeze never touches them
    if (gateLeafL) gateLeafL.traverse((o) => dynamicNodes.add(o));
    if (gateLeafR) gateLeafR.traverse((o) => dynamicNodes.add(o));
    if (flagAnim?.mesh) dynamicNodes.add(flagAnim.mesh);
    for (const m of seatMarkers) dynamicNodes.add(m);
    for (const m of podiumMarkers) dynamicNodes.add(m);
    freezeStaticSubtree(modernGroup, dynamicNodes);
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
    ensureDachengInterior();
    if (era === 'modern' && modernBuilt) ensureModernWingInterior();
    if (era === 'ancient' && ancientBuilt) ensureMinglunInterior();
  }

  if (initialEra === 'modern') mountModernEra();
  else mountAncientEra();
  freezeStaticSubtree(sharedGroup, dynamicNodes);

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
        if (!cameraPos || (cameraPos.x < 20 && Math.hypot(cameraPos.x + 71.2, cameraPos.z + 34.0) < 165)) {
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
