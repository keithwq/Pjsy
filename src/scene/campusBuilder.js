import { caption, fact } from '../content/facts.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl, scheduleBackgroundTask, loadWithRetry, mapWithConcurrency } from './quality.js';
import { bridgeLeaf, bridgeStudy } from './ground.js';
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

// Shared ginkgo instances (clear of Ancient Mingluntang |x|<=11, z in [-53.4,-44.6], West Road x in [-24.3,-20.1], and Modern L-Wall z=-69.5!)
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

// Modern-Only Garden Ginkgos (Dacheng North 小花园 graceful accents, Runde South 小园, & Jiashu East/North 小园 — hidden in Ancient era!)
const MODERN_GINKGO_LOCATIONS = [
  [-9.5, -47.5, 0.78, 1.3],
  [9.5, -47.5, 0.78, 4.1],
  [54.6, -28.8, 0.90, 2.1],
  [67.0, -29.2, 0.86, 3.8],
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
    name: '大成殿',
    era: 'both',
    position: [0, 5.0, -18.0],
    enterViewpoint: 'dacheng_in',
    enterLabelModern: '进入展示馆',
    enterLabelAncient: '进入先师庙',
    subtitle: '画面中的殿宇与陈设为示意',
    facts: { ancient: 'move', modern: 'hall' },
  },
  {
    id: 'panchi_bridge',
    name: '泮池与泮桥',
    era: 'both',
    position: [0, 1.8, 14.5],
    subtitle: '看桥拱和水里的倒影',
    description: '桥的形制和位置是画面推想，无法确认明代在这里行礼的细节。',
    facts: { modern: 'guide' },
  },
  {
    id: 'lingxing_gate',
    name: '棂星门 & 万仞宫墙',
    era: 'ancient',
    position: [0, 4.5, 37.0],
    subtitle: '县学入口 · 位置为推想',
    description: '站在照壁前，从石坊望向院子。这些门和墙在迁建时的样子尚未核实。',
  },
  {
    id: 'mingluntang',
    name: '明伦堂（可步入室内）',
    era: 'ancient',
    position: [0, 4.5, -48.5],
    enterViewpointAncient: 'classroom_in',
    enterLabelAncient: '进入明伦堂',
    subtitle: '讲坛与书案',
    description: '在书案前坐一会儿，看看窗外的树。墙边的碑是为场景设计的道具。',
  },
  {
    id: 'modern_wings',
    name: '东翼 · 平江书院、润德楼与嘉树楼（可入内）',
    era: 'modern',
    position: [60, 6.0, -45.0],
    enterViewpointModern: 'classroom_in',
    enterLabelModern: '进入教室',
    subtitle: '图书馆与教学楼',
    description: '沿着银杏树下的雨棚，经过图书馆和小园，就能到润德楼。教室在二楼。',
  },
  {
    id: 'changyuan_pavilion',
    name: '西南区 · 长元学斋双合院综合体（可入内）',
    era: 'modern',
    position: [-50, 4.5, 33.0],
    enterViewpointModern: 'changyuan_in',
    enterLabelModern: '进入德润大礼堂',
    subtitle: '展廊和礼堂',
    description: '穿过展廊，沿红色的阶梯走向舞台。',
  },
  {
    id: 'sports_field',
    name: '西侧 · 行健操场',
    era: 'modern',
    position: [-46.5, 3.0, -34.0],
    enterViewpointModern: 'pe_in',
    enterLabelModern: '进入行健体育室',
    subtitle: '红跑道和篮球场',
    description: '从大殿向西望，红色跑道环绕着球场。跑道旁是体育室。',
  },
  {
    id: 'north_teaching',
    name: '殿后广场与教学楼',
    era: 'modern',
    position: [2.0, 6.0, -78.0],
    subtitle: '小园与北院',
    description: '绕到殿后，穿过树影，从广场上望见教学楼。',
  },
  {
    id: 'zunjingge',
    name: '尊经阁',
    era: 'ancient',
    position: [0, 5.5, -76.0],
    subtitle: '画中的藏书楼',
    description: '沿着明伦堂继续向北走。画面借用藏书楼的意象，位置和层数未经考定。',
  },
  {
    id: 'shepu',
    name: '西侧草地与观德亭',
    era: 'ancient',
    position: [-66, 2.5, -40.0],
    subtitle: '画中的射圃',
    description: '站在亭边切换到当代，看看同一个方向的操场。两处场地的位置都是示意。',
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
function buildInstancedGinkgoGrove(parent, ginkgoRoot, locations = GINKGO_LOCATIONS, study = false) {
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
  const shadowSize = study ? 2.12 : 3.4;
  const shadowGeo = new THREE.PlaneGeometry(shadowSize, shadowSize);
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
    dummy.position.set(gx, study ? 0.215 * sc + 0.004 : 0.028, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  });
  shadowInst.instanceMatrix.needsUpdate = true;
  shadowInst.computeBoundingSphere();
  parent.add(shadowInst);

  // Fallen golden leaf scatter carpet (1 InstancedMesh)
  const carpetGeo = study ? bridgeLeaf() : new THREE.CircleGeometry(0.14, 5);
  carpetGeo.rotateX(-Math.PI / 2);
  const carpetInst = new THREE.InstancedMesh(
    carpetGeo,
    new THREE.MeshStandardMaterial({ color: 0xdca420, roughness: 0.85 }),
    count * 18
  );
  let cIdx = 0;
  locations.forEach(([gx, gz], index) => {
    // Keep the scatter seed tied to the original tree even in a split batch.
    const tIdx = locations === MODERN_GINKGO_LOCATIONS ? index : GINKGO_LOCATIONS.indexOf(locations[index]);
    for (let k = 0; k < 18; k++) {
      if (study) {
        // Five small drifts along the curbs. Keep clear of the raised lawn's
        // west border and use its actual top height, not the navigation plane.
        const drift = k % 5;
        const a = [0.19, 1.37, 2.70, 3.54, 5.35][drift] + 0.20 * Math.sin(k * 3.7 + index);
        // Successive leaves in one drift differ in radius by at least 19 cm,
        // so their coplanar fans cannot overlap and flicker.
        const r = 1.48 + Math.floor(k / 5) * (0.35 + 0.05 * drift) + 0.08 * Math.sin(k * 2.31 + index);
        const x = gx + Math.cos(a) * r;
        const z = gz + Math.sin(a) * r;
        const lawn = index === 0 && x >= -17.16;
        dummy.position.set(x, lawn ? 0.168 : 0.003, z);
        dummy.rotation.set(0, a + k * 1.73, 0);
        dummy.scale.set(0.83 + (k % 4) * 0.109, 1, 0.93 + (k % 3) * 0.071);
        dummy.updateMatrix();
        carpetInst.setMatrixAt(cIdx, dummy.matrix);
        carpetInst.setColorAt(cIdx++, new THREE.Color([0xffedb7, 0xe7c88a, 0xfffbd7][k % 3]));
        continue;
      }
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
    setCount(visible, carpetCount = visible) {
      for (const inst of [...trunkInsts, ...canopyInsts, ...ringInsts, shadowInst]) inst.count = visible;
      carpetInst.count = 18 * carpetCount;
    },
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

// Optional local build only. Rollup drops both asset imports in normal builds.
// The two west trees are selected by coordinates, not by mutable batch indices.
async function buildBridgeGrove(parent, original, loader) {
  if (!bridgeStudy) {
    return buildInstancedGinkgoGrove(parent, original);
  }
  // Inline only in this opt-in build. A ?url import emits files in dist
  // even after the consumer is removed by tree shaking.
  const assets = import.meta.glob('../../.cache/ginkgo-study/*.{glb,webp}', {
    eager: true, query: '?url&inline', import: 'default',
  });
  const tree = assets['../../.cache/ginkgo-study/tree.glb'];
  const leaf = assets['../../.cache/ginkgo-study/frond.webp'];
  if (!tree || !leaf) throw Error('Run node scripts/build-models.mjs --ginkgo-study before starting the study');
  const [model, frond] = await Promise.all([
    loader.loadAsync(tree),
    new THREE.TextureLoader().loadAsync(leaf),
  ]);
  frond.colorSpace = THREE.SRGBColorSpace;
  frond.flipY = false;
  const prototype = enhanceModelMaterials(model.scene, { isTree: true });
  prototype.traverse(obj => {
    if (obj.material?.name.startsWith('ginkgo_frond')) obj.material.map = frond;
  });

  const pair = GINKGO_LOCATIONS.filter(([x, z]) => x === -16.5 && (z === 6.5 || z === 16.5));
  if (pair.length !== 2) throw Error('Bridge tree locations have changed');
  const rest = GINKGO_LOCATIONS.filter(row => !pair.includes(row));
  const base = buildInstancedGinkgoGrove(parent, original, [...rest, ...pair]);
  const group = new THREE.Group();
  group.name = 'BridgeGinkgoStudy';
  parent.add(group);
  const sample = buildInstancedGinkgoGrove(group, prototype, pair, true);
  let modern = false;
  let autumn = true;
  function sync() {
    group.visible = modern && autumn;
    base.setCount(group.visible ? rest.length : GINKGO_LOCATIONS.length,
      modern ? rest.length : GINKGO_LOCATIONS.length);
  }
  return {
    setEra(era) {
      modern = era === 'modern';
      base.setEra(era);
      sync();
    },
    setSeason(season) {
      autumn = season === 'autumn';
      base.setSeason(season);
      sync();
    },
    setCanopyShadow(enabled) {
      base.setCanopyShadow(enabled);
      sample.setCanopyShadow(enabled);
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

// The fixed display and both sliding leaves share a local horizontal axis.
// On the west wall local +X points north, toward decreasing world Z.
function createClassroomBoard() {
  const root = new THREE.Group();
  root.position.set(52.71, 5.55, -42.35);
  root.rotation.y = Math.PI / 2;
  const width = 1.54;
  const rails = new THREE.MeshStandardMaterial({ color: 0x23534b, metalness: 0.02, roughness: 0.82 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(6.26, 1.85, 0.085), rails);
  root.add(backing);

  function face(w, h, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w > 3 ? 1024 : 512;
    canvas.height = 576;
    paint(canvas.getContext('2d'), canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    root.add(panel);
    return panel;
  }

  // Draw a fan-shaped leaf with radiating veins for the sketch lesson.
  function leaf(ctx, filled) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-28, -63, -135, -54, -149, -145);
    ctx.quadraticCurveTo(-120, -199, -71, -204);
    ctx.quadraticCurveTo(-32, -226, -6, -210);
    ctx.lineTo(2, -170);
    ctx.quadraticCurveTo(14, -224, 52, -218);
    ctx.quadraticCurveTo(141, -191, 151, -145);
    ctx.bezierCurveTo(120, -62, 32, -67, 0, 0);
    if (filled) {
      ctx.fillStyle = '#efb936';
      ctx.fill();
    }
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10, 38, -16, 92);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = -5; i <= 5; i++) {
      if (!i) continue;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.quadraticCurveTo(i * 11, -92, i * 27, -204 + 2.2 * i * i);
      ctx.stroke();
    }
  }

  const screen = face(3.08, 1.76, (ctx, w, h) => {
    ctx.fillStyle = '#162026';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef3e8';
    ctx.fillRect(21, 21, w - 42, h - 42);
    ctx.fillStyle = '#24685c';
    ctx.fillRect(86, 107, 66, 11);
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('情景模拟 · 美术课', 86, 175);
    ctx.font = 'bold 111px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#174843';
    ctx.fillText('银杏写生', 78, 307);
    ctx.font = '42px "Microsoft YaHei", sans-serif';
    ctx.fillText('从一片叶子开始', 86, 442);
    ctx.translate(777, 360);
    ctx.rotate(0.33);
    ctx.strokeStyle = '#be8016';
    leaf(ctx, true);
  });
  screen.position.z = 0.052;

  const panels = [-1, 1].map((side) => {
    const mesh = face(width, 1.76, (ctx, w, h) => {
      ctx.fillStyle = '#b2bfc0';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#19443d';
      ctx.fillRect(8, 8, w - 16, h - 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f2eed8';
      ctx.font = 'bold 58px KaiTi, serif';
      ctx.fillText(side < 0 ? '看轮廓' : '画叶脉', w / 2, 108);
      ctx.save();
      ctx.translate(255, 357);
      ctx.rotate(side * 0.16);
      ctx.strokeStyle = side < 0 ? '#e1e9d1' : '#ffda70';
      leaf(ctx, false);
      ctx.restore();
      ctx.fillStyle = '#d7e5d5';
      ctx.font = '36px "Microsoft YaHei", sans-serif';
      ctx.fillText('↔  推拉', w / 2, h - 46);
      ctx.fillRect(side < 0 ? w - 36 : 21, 200, 15, 164);
    });
    mesh.position.set(side * width * 1.5, 0, 0.12);
    return { mesh, side, openness: 1, target: 1 };
  });

  function slide(panel, fraction) {
    panel.openness = THREE.MathUtils.clamp(fraction, 0, 1);
    panel.mesh.position.x = panel.side * width * (0.5 + panel.openness);
  }

  let drag = null;
  return {
    root,
    pick(raycaster) {
      if (!root.visible) return null;
      for (const panel of panels) {
        const hit = raycaster.intersectObject(panel.mesh, false)[0];
        if (hit) return { panel, z: hit.point.z, distance: hit.distance };
      }
      return null;
    },
    start(hit) {
      drag = { ...hit, initial: hit.panel.openness };
    },
    move(ray) {
      if (!drag || Math.abs(ray.direction.x) < 1e-6) return;
      const distance = (root.position.x + 0.12 - ray.origin.x) / ray.direction.x;
      const z = ray.origin.z + distance * ray.direction.z;
      slide(drag.panel, drag.initial + drag.panel.side * (drag.z - z) / width);
    },
    finish(tap, cancel) {
      if (!drag) return;
      const { panel } = drag;
      if (!cancel) panel.target = tap ? 1 - panel.target : Math.round(panel.openness);
      drag = null;
    },
    update(dt) {
      for (const panel of panels) {
        if (panel === drag?.panel || panel.target === panel.openness) continue;
        const delta = THREE.MathUtils.clamp(panel.target - panel.openness, -dt * 3.6, dt * 3.6);
        slide(panel, panel.openness + delta);
      }
    },
  };
}

export async function buildCampus(scene, initialEra = 'modern', onProgress, { onShadowDirty } = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const glbCache = {};
  const inflightLoads = {};

  async function loadModels(names, reportProgress = false, concurrency = 6, { allowPartial = false } = {}) {
    let done = 0;
    await mapWithConcurrency(names, concurrency, async (name) => {
      if (!glbCache[name]) {
        if (!inflightLoads[name]) {
          const prefetched = typeof window !== 'undefined' ? window.__pjsyHeroBuffers?.[name] : null;
          if (prefetched) {
            delete window.__pjsyHeroBuffers[name];
          }
          inflightLoads[name] = loadWithRetry(async (signal) => {
            if (prefetched) {
              try {
                const buf = await prefetched;
                if (buf && buf.byteLength > 0) {
                  return await loader.parseAsync(buf, '');
                }
              } catch {
                // Fallback to direct fetch
              }
            }
            const res = await fetch(assetUrl(`models/${name}.glb`), { signal });
            if (!res.ok) throw new Error(`HTTP ${res.status} loading ${name}.glb`);
            const buf = await res.arrayBuffer();
            if (!buf || buf.byteLength === 0) throw new Error(`Empty GLB buffer for ${name}.glb`);
            return loader.parseAsync(buf, '');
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
        if (allowPartial) {
          try {
            await inflightLoads[name];
          } catch (err) {
            console.warn(`Optional model skipped (${name}):`, err);
          }
        } else {
          await inflightLoads[name];
        }
      }
      done += 1;
      if (reportProgress && onProgress) onProgress(done / names.length, name);
    });
  }

  function prefetchModels(names) {
    const pending = names.filter((name) => !glbCache[name] && !inflightLoads[name]);
    if (!pending.length) return;
    scheduleBackgroundTask(() => {
      mapWithConcurrency(pending, 2, async (name) => {
        if (glbCache[name] || inflightLoads[name]) return;
        inflightLoads[name] = fetch(assetUrl(`models/${name}.glb`), { priority: 'low' })
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .then((buf) => (buf && buf.byteLength > 0 ? loader.parseAsync(buf, '') : null))
          .then((gltf) => {
            if (gltf?.scene) glbCache[name] = gltf.scene;
            delete inflightLoads[name];
          })
          .catch(() => {
            delete inflightLoads[name];
          });
        await inflightLoads[name];
      }).catch(() => {});
    }, 20);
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

  if (initialEra === 'modern') {
    await Promise.all([
      loadModels(SHARED_HERO_FILES, true, 3),
      loadModels(MODERN_HERO_FILES, false, 6, { allowPartial: true }),
    ]);
    if (onProgress) onProgress(1, 'hero_ready');
  } else {
    const firstBatch = [...SHARED_HERO_FILES, ...ANCIENT_EXTERIOR_FILES];
    await loadModels(firstBatch, true, 6);
  }

  // === SHARED HISTORICAL ANCHORS ===
  const dacheng = enhanceModelMaterials(glbCache.dacheng_hall);
  dacheng.position.set(0, 0, -18.0);
  sharedGroup.add(dacheng);
  tagInteractable(dacheng, LANDMARK_META[0]);
  registerOccluders(dacheng, 'shared');

  addLandmarkHitBox(sharedGroup, 0, 7.5, -22.5, 33, 15, 18, LANDMARK_META[0]);

  // Shared scene title, not an attribution to a specific year.
  const dachengPlaque = createPlaqueMesh('大成殿', 1.32, 2.04, 'dacheng_vert_blue');
  dachengPlaque.position.set(0, 8.70, -18.0 + 0.78);
  sharedGroup.add(dachengPlaque);

  // Only the contemporary scene uses the published school motto.
  const motto = fact('motto');
  const derunPlaque = createPlaqueMesh(motto.plaque ?? motto.fallback, 3.72, 1.08, 'derun_wenguang');
  // Hang on the front beam, clear of the projecting centre bracket at Z -15.71.
  derunPlaque.position.set(0, 5.30, -15.54);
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
  const ginkgoGrove = await buildBridgeGrove(sharedGroup, ginkgoProto, loader);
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
  let libArtMounted = false;
  let audArtMounted = false;
  let clsArtMounted = false;
  let modernCampusIntMounted = false;
  let minglunIntMounted = false;
  let dachengIntPromise = null;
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
          const coupletL = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '晨光照进长廊' });
          coupletL.position.set(-1.95, 3.85, -28.04);
          const coupletR = createCulturalArtworkMesh('couplet', 0.32, 2.6, { title: '树影落在石阶' });
          coupletR.position.set(1.95, 3.85, -28.04);
          ancientGroup.add(coupletL, coupletR);

          const shrineBatch = createPlaqueBatchBuilder();
          // Imagined interior, with no claim about a dated inscription.
          shrineBatch.add('先师庙', 3.4, 0.92, 'ancient_gold', { pos: [0, 6.26, -27.90] });
          // Side tablets in the imagined arrangement.
          shrineBatch.add('复圣颜子', 0.34, 0.84, 'ancient_gold', { pos: [5.40, 2.94, -28.85], rotY: -Math.PI / 2 });
          shrineBatch.add('述圣子思子', 0.34, 0.84, 'ancient_gold', { pos: [5.40, 2.94, -27.15], rotY: -Math.PI / 2 });
          shrineBatch.add('宗圣曾子', 0.34, 0.84, 'ancient_gold', { pos: [-5.40, 2.94, -28.85], rotY: Math.PI / 2 });
          shrineBatch.add('亚圣孟子', 0.34, 0.84, 'ancient_gold', { pos: [-5.40, 2.94, -27.15], rotY: Math.PI / 2 });
          // Two rows of tablets.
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
            name: '先师庙 · 殿内陈设',
            role: '画中神龛',
            era: 'ancient',
            isSmallPoi: true,
            position: [0, 3.30, -28.94],
            subtitle: '木主与供案',
            description: '礼器与木主是场景设计，具体年代、题字与排列没有逐件考定。',
          });

          const orchestraHit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.8), hiddenProxyMat);
          orchestraHit.position.set(-4.8, 2.6, -23.2);
          ancientGroup.add(orchestraHit);
          tagInteractable(orchestraHit, {
            name: '殿内的钟与磬',
            role: '释奠礼乐器陈设',
            era: 'ancient',
            isSmallPoi: true,
            position: [-4.8, 2.6, -23.2],
            subtitle: '画中的礼乐陈设',
            description: '左右两边挂着形状不同的乐器。这里的数量与摆放是推想。',
          });

          interiorZones.push({
            era: 'ancient',
            x: 0,
            z: -23.5,
            radius: 25,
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
          const mainScreen = createCulturalArtworkMesh('youjian_gusu_screen', 6.02, 3.40, { title: '艺术创作 · 姑苏水巷' });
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

          // East wing: city details and observation prompts.
          const eastRed = createCulturalArtworkMesh('story_panel', 1.56, 1.08, {
            title: '艺术创作 · 找一找',
            lines: ['从桥上望去，', '哪一条小河', '绕过了白墙？'],
          });
          eastRed.position.set(5.90, 2.78, -17.73);
          eastRed.rotation.y = Math.PI;
          addMuseumObj(eastRed);

          const introBannerSpecs = [
            { x: 7.75, title: '桥洞', sub: '艺术创作', accent: '#2c6b8e', lines: ['水面弯月', '桥下微波'] },
            { x: 9.05, title: '檐角', sub: '艺术创作', accent: '#365878', lines: ['抬头看天', '一角飞檐'] },
            { x: 10.35, title: '树影', sub: '艺术创作', accent: '#2a787c', lines: ['光穿树叶', '落在白墙'] },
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
            { z: -24.10, title: '视 廊', sub: 'VISUAL GALLERY', accent: '#4d7850', lines: ['站在桥上', '寻找远处的塔尖'] },
            { z: -25.45, title: '建 筑', sub: 'ARCHITECTURE', accent: '#9a7c42', lines: ['屋顶斜斜', '墙面映着天光'] },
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
            title: '艺术创作 · 看轮廓',
            lines: ['看屋檐', '看塔影', '看石阶', '看桥拱'],
          });
          kiosk1.position.set(9.26, 2.66, -21.85);
          kiosk1.rotation.y = -Math.PI / 2;
          addMuseumObj(kiosk1);

          const kiosk2 = createCulturalArtworkMesh('kiosk_ui_screen', 0.72, 1.24, {
            title: '艺术创作 · 逛水巷',
            lines: ['沿着石板路', '经过小花园', '走进小巷', '看墙上的光影'],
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

          const northRed = createCulturalArtworkMesh('story_panel', 1.48, 0.98, {
            title: '艺术创作 · 想一想',
            lines: ['回家的路上，', '你最想画下来的是', '哪一座桥？'],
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

          // West wing: six studies of the streetscape.
          const streetBanners = [
            { z: -19.20, title: '倒影', sub: '艺术创作', accent: '#2c5884', lines: ['水面波光', '桥在水中'] },
            { z: -20.00, title: '花窗', sub: '艺术创作', accent: '#566d82', lines: ['窗外竹影', '墙内花枝'] },
            { z: -20.80, title: '门环', sub: '艺术创作', accent: '#2b5888', lines: ['铜色圆环', '木门轻响'] },
            { z: -21.60, title: '小巷', sub: '艺术创作', accent: '#24476c', lines: ['转过街角', '看见小桥'] },
            { z: -22.40, title: '屋脊', sub: '艺术创作', accent: '#48627a', lines: ['一排青瓦', '一片晴空'] },
            { z: -23.20, title: '石阶', sub: '艺术创作', accent: '#223d5a', lines: ['雨落阶前', '水流入河'] },
          ];
          for (const mb of streetBanners) {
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
            name: '大成殿里的古城沙盘',
            role: '展陈示意',
            subtitle: '画中的沙盘和屏幕为艺术创作',
            facts: { modern: 'exhibit' },
          });

          addMuseumPoi(-9.35, 2.30, -22.10, 3.4, 1.4, 2.3, {
            name: '街坊与水巷',
            role: '沙盘示意',
            subtitle: '画中的水巷',
            description: '从上方看，白墙和屋顶之间藏着一条河。试着沿河找桥。',
          });

          addMuseumPoi(-13.40, 3.10, -26.55, 1.4, 2.6, 5.6, {
            name: '山塘街印象',
            role: '画中展廊',
            subtitle: '浮雕与长卷',
            description: '看看展柜上下两层，一条街在两种画法里有什么不同？',
          });

          addMuseumPoi(13.20, 3.20, -26.55, 1.6, 2.8, 5.4, {
            name: '屋顶与塔影',
            role: '轮廓示意',
            subtitle: '街巷、水系与建筑',
            description: '比一比塔尖和屋脊的轮廓。高度与比例都是示意。',
          });

          addMuseumPoi(9.00, 3.05, -29.40, 4.4, 2.4, 0.8, {
            name: '拱形投影墙',
            role: '画中展墙',
            subtitle: '拱桥的轮廓',
            description: '站在弧形墙前，看看屏幕和展台的线条怎样相接。',
          });

          addMuseumPoi(-7.60, 2.50, -26.75, 2.8, 1.6, 1.6, {
            name: '园林与拱门',
            role: '园林示意',
            subtitle: '画中的小园',
            description: '从拱门这边看展台，再换到另一边看看。',
          });

          addMuseumPoi(0.0, 2.65, -21.00, 1.6, 2.6, 0.5, {
            name: '入口处的水巷图',
            role: '入口示意',
            subtitle: '画中的竖屏与灯箱',
            description: '看蓝底上的线条，找一条沿河走的小路。',
          });

          interiorZones.push({
            era: 'modern',
            x: 0,
            z: -23.5,
            radius: 25,
            objects: museumObjects,
          });
        }
      }).catch((err) => {
        dachengIntPromise = null;
        console.warn('Dacheng interior deferred load failed:', err);
      });
    }
    return dachengIntPromise;
  }

  // Interactive Seats & Podiums Markers (from campusRegistry.js)
  const ringGeo = new THREE.RingGeometry(0.24, 0.34, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const hitGeo = new THREE.BoxGeometry(0.95, 1.15, 0.95);
  const classroomSeatGeo = new THREE.BoxGeometry(0.76, 1.05, 0.70);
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

      const hit = new THREE.Mesh(seat.room === 'classroom' ? classroomSeatGeo : hitGeo, hitMat);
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
  let slidingBoard = null;

  function mountModernEra() {
    if (modernBuilt) return;
    modernBuilt = true;

    if (glbCache.modern_south_gate) {
      const southGate = enhanceModelMaterials(glbCache.modern_south_gate);
      southGate.position.set(0, 0, 48.0);
      modernGroup.add(southGate);
      registerOccluders(southGate, 'modern');

      gateLeafL = findGroupNode(southGate, 'sgate/movable_gate_l');
      gateLeafR = findGroupNode(southGate, 'sgate/movable_gate_r');
      if (gateLeafL) gateLeafL.position.x = -gateOpenRatio * 4.35;
      if (gateLeafR) gateLeafR.position.x = gateOpenRatio * 4.35;
    }

    const modernExtPlaques = createPlaqueBatchBuilder();
    // 1:1 from real photo: Front face of central tapered cream-stone screen wall ("蘇州市平江實驗學校" 8-frame green calligraphy)
    modernExtPlaques.add('蘇州市平江實驗學校', 8.3, 1.55, 'school_stele_front', { pos: [0, 1.48, 48.0 + 0.34] });
    // Reverse face: Heritage fair-faced concrete inscription ("長洲縣學")
    modernExtPlaques.add('長洲縣學', 8.3, 1.55, 'changzhou_concrete', { pos: [0, 1.48, 48.0 - 0.34], rotY: Math.PI });

    // Dynamic LED display mounted FLUSH on Changyuan Xuezhai's black LED frame (World X = -33.0 + 12.88 = -20.12, Z = 41.30!)
    ledScreen = createDynamicLedMesh(2.85, 1.58);
    ledScreen.mesh.position.set(-20.03, 1.25, 41.30);
    ledScreen.mesh.rotation.y = Math.PI / 2;
    modernGroup.add(ledScreen.mesh);

    modernExtPlaques.add('校园漫游', 1.04, 0.52, 'guard_blue', { pos: [11.2, 1.95, 48.0 + 1.86] });
    modernExtPlaques.add('干将东路 · 姑苏区', 1.65, 0.46, 'guard_blue', { pos: [-24.0, 2.35, 60.2] });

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

    // Clear Signage & Clickable POIs for Grand Iron Gate (大铁门) & Wide E-Bike Wicket Gate (便门)
    modernExtPlaques.add('平江实验 · 大铁门', 1.12, 0.44, 'school_stele_front', { pos: [33.30, 2.25, 48.66] });
    modernExtPlaques.add('场景示意 · 便门', 2.85, 0.36, 'guard_blue', { pos: [45.05, 3.24, 48.32] });

    const ironGateHit = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.6, 1.6), hiddenProxyMat);
    ironGateHit.position.set(38.2, 1.8, 48.0);
    modernGroup.add(ironGateHit);
    tagInteractable(ironGateHit, {
      name: '平江实验学校 · 东大铁门',
      role: '画中的东门',
      era: 'modern',
      isSmallPoi: true,
      position: [38.2, 1.8, 48.0],
      subtitle: '银杏树下的门',
      description: '门边的树影和白墙，在午后的阳光下格外分明。这里的通行情况为模拟。',
    });

    const wicketGateHit = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.3, 1.6), hiddenProxyMat);
    wicketGateHit.position.set(45.08, 1.6, 48.0);
    modernGroup.add(wicketGateHit);
    tagInteractable(wicketGateHit, {
      name: '大铁门旁的便门',
      role: '场景示意',
      era: 'modern',
      isSmallPoi: true,
      position: [45.08, 1.6, 48.0],
      subtitle: '白墙与小瓦檐',
      description: '铁门旁还有一扇小门。画面只供漫游，不提供入校指引。',
    });

  // 1. Dedicated Walkable 2-Story Recessed Library (平江书院 · 图书馆 at 64.0, -8.0, 1:1 true scale!)
  //    - Narrow 1F Public Entry Foyer + 18-Step Interior Staircase -> Full-Width Spacious 2F Grand Library!
  if (glbCache.modern_library_hall) {
    const libraryHall = enhanceModelMaterials(glbCache.modern_library_hall);
    libraryHall.position.set(64.0, 0, -8.0);
    modernGroup.add(libraryHall);
    tagInteractable(libraryHall, LANDMARK_META[4]);
    registerOccluders(libraryHall, 'modern');
    addLandmarkHitBox(modernGroup, 64.0, 5.5, -8.0, 16.0, 11, 30, LANDMARK_META[4]);

    modernExtPlaques.add('平江书院 · 图书馆（二楼阅览大厅 · 一楼门厅楼梯）', 5.2, 0.88, 'modern_gold', { pos: [55.70, 4.18, -8.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('一楼门厅 · 沿梯上二楼图书馆', 2.4, 0.36, 'guard_blue', { pos: [56.55, 2.55, -8.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('阅 览 室     ·     书 架 与 长 桌', 20.0, 1.05, 'balcony_motto', { pos: [56.52, 4.85, -8.0], rotY: -Math.PI / 2 });
    modernExtPlaques.add('银 杏 树 影     ·     窗 边 静 读', 20.0, 1.05, 'balcony_motto', { pos: [56.52, 7.75, -8.0], rotY: -Math.PI / 2 });

    const libraryIn = findGroupNode(libraryHall, 'library_in');
    interiorZones.push({
      era: 'modern',
      x: 64.0,
      z: -8.0,
      radius: 26,
      objects: [libraryIn].filter(Boolean),
    });
  }

  // Changyuan North Wing (-35.5, 21.0, scale 1.0)
  if (glbCache.modern_academic_wing) {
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
  }

    // 2. SW Corner: Authentic Double-Courtyard Changyuan Xuezhai Complex (x in [-89, -20], z in [15.5, 44.8])
    //    a) Walkable East-South Pavilion (-33.0, 0, 39.5) with Derun Lecture Hall & LED wall
    if (glbCache.modern_changyuan_pavilion) {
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

      const changyuanIn = findGroupNode(changyuanRoot, 'changyuan_in');
      interiorZones.push({
        era: 'modern',
        x: -33.0,
        z: 39.5,
        radius: 24,
        objects: [changyuanIn].filter(Boolean),
      });
    }

    //    b) East-North Wing enclosing Changyuan central garden patio (-35.5, 0, 21.0) — Music room
    addLandmarkHitBox(modernGroup, -35.5, 5.5, 21.0, 29, 11, 11, LANDMARK_META[5]);
    modernExtPlaques.add('长元北楼 · 音乐教室', 5.2, 0.84, 'modern_gold', { pos: [-35.5, 4.15, 26.8], rotY: 0 });
    modernExtPlaques.add('专业音乐教室', 1.65, 0.36, 'modern_gold', { pos: [-39.2, 2.55, 25.82], rotY: 0 });
    modernExtPlaques.add('长元北楼', 2.4, 0.72, 'modern_gold', { pos: [-35.5, 4.15, 15.2], rotY: Math.PI });
    //    North-East 4-Story Parallel Hall (16.5, 0, -85.0) — Exterior only
    addLandmarkHitBox(modernGroup, 16.5, 7.2, -85.0, 29, 15, 11, LANDMARK_META[7]);
    modernExtPlaques.add('北楼', 5.4, 0.86, 'modern_gold', { pos: [16.5, 4.20, -79.2], rotY: 0 });

    //    c) West Courtyard Complex (-70.0, 0, 31.5) streams in Tier-2 background right after first paint!
    addLandmarkHitBox(modernGroup, -70.0, 5.0, 31.5, 38, 10, 26, LANDMARK_META[5]);

    const westCourtHit = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 2.4), hiddenProxyMat);
    westCourtHit.position.set(-69.5, 0.85, 31.5);
    modernGroup.add(westCourtHit);
    tagInteractable(westCourtHit, {
      name: '长元西院 · 苏式镜面水景内庭院',
      role: '江南合院园林',
      era: 'modern',
      isSmallPoi: true,
      position: [-69.5, 0.85, 31.5],
      subtitle: '穿过东侧二层连廊拱门即可步入',
      description: '白墙黛瓦双合院围合而成的静谧苏式天井水院，点缀太湖峰石、修竹花坛与木质憩凳，与平江路历史街区气质一脉相承。',
    });

    // 3. Real-World Teaching Halls (1:1 Match to User Hand-Drawn Campus Map!):
    //    - North Side: NW 3F [-46.5,-85.0] & NE 4F [16.5,-85.0] parallel + North-Center 3F w/ Basement [-14.0,-97.5] behind their middle!
    //    - East Wing (West-aligned along 雨棚 x=43.0):
    //        图书馆 [54.5,-13.0] + East Annex [67.5,-13.0] -> 小园 -> Row 3 润德楼(3F) [60.6,-41.5]
    //        -> 小花园 -> Row 4 11号楼(3F) [59.0,-61.5] -> 嘉树楼(3F更高更窄,靠西) [56.8,-79.5] + 东/北两面小园!
    let rcProto = null;
    let paProto = null;
    if (glbCache.modern_campus_buildings) {
      const campusBldgRoot = enhanceModelMaterials(glbCache.modern_campus_buildings);
      const th4Proto = findGroupNode(campusBldgRoot, 'bldg/teaching_4bay') || findGroupNode(campusBldgRoot, 'bldg/teaching_hall');
      const jsProto = findGroupNode(campusBldgRoot, 'bldg/jiashu_hall') || th4Proto;
      const a4Proto = findGroupNode(campusBldgRoot, 'bldg/north_4f') || th4Proto;
      const sdProto = findGroupNode(campusBldgRoot, 'bldg/stair_down');
      const suProto = findGroupNode(campusBldgRoot, 'bldg/stair_up');
      rcProto = findGroupNode(campusBldgRoot, 'bldg/rain_corridor');
      paProto = findGroupNode(campusBldgRoot, 'bldg/pingjiang_arch_wall');

      // NE Parallel 4-Story North Hall (楼(4层) at 16.5, -85.0)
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
    }

    // Row 3: Dedicated Walkable 2-Story Runde Teaching Hall (润德教学楼 at 60.6, -41.5, scaleX=0.82, West-aligned against 雨棚!)
    // 1F SW Lobby + Dual-Flight U-Turn Staircase -> 2F Teachers' Office straight ahead, turn left onto 2F Veranda Corridor -> Classroom
    if (glbCache.modern_runde_hall) {
      const rundeHall = enhanceModelMaterials(glbCache.modern_runde_hall);
      rundeHall.position.set(60.6, 0, -41.5);
      rundeHall.scale.set(0.82, 1.0, 1.0);
      modernGroup.add(rundeHall);
      tagInteractable(rundeHall, LANDMARK_META[4]);
      registerOccluders(rundeHall, 'modern');
      addLandmarkHitBox(modernGroup, 60.6, 6.0, -41.5, 29.2, 12.0, 11.0, LANDMARK_META[4]);

      modernExtPlaques.add('润德教学楼', 3.6, 0.72, 'modern_gold', { pos: [47.82, 4.08, -32.60] });
      modernExtPlaques.add('← 教室', 1.36, 0.36, 'guard_blue', { pos: [50.80, 6.88, -37.35], rotY: Math.PI });
      modernExtPlaques.add('教师办公室', 1.44, 0.34, 'guard_blue', { pos: [50.80, 6.42, -37.35], rotY: Math.PI });
      modernExtPlaques.add('教室', 0.96, 0.34, 'guard_blue', { pos: [54.65, 6.48, -38.41] });
      modernExtPlaques.add('教室', 0.96, 0.34, 'guard_blue', { pos: [64.43, 6.48, -38.41] });

      const rundeIn = findGroupNode(rundeHall, 'runde_in');
      interiorZones.push({
        era: 'modern',
        x: 59.0,
        z: -41.5,
        radius: 28,
        objects: [rundeIn].filter(Boolean),
      });
    }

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
        '平江书院 · 漫游导览',
        ['东边是图书馆', '拱门旁有一座小园', '试试从窗格里看庭院'],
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
        description: '墙上的漏窗把院子框成一幅画。沿着墙走几步，看看窗里的景色有什么变化。',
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
      modernSecondaryPromise = loadModels(MODERN_SECONDARY_FILES, false, 4, { allowPartial: true }).then(() => {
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
            '情景模拟 · 体育室',
            ['看看球车和球台', '找一找角落里的体操垫'],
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
            subtitle: '球车与球台',
            description: '从球场旁的门走进来，看看架子上有什么。',
          });

          const sannexIn = findGroupNode(sportsAnnex, 'sannex_in');
          interiorZones.push({
            era: 'modern',
            x: -72.4,
            z: -56.0,
            radius: 24,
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
            [-12.0, 42.0, 0.15, { title: '家长作品 · 校园记忆', lines: [caption('pinning'), '更多 → 校史档案 · 查看出处'] }],
            [12.0, 42.0, -0.15, { title: '家长作品 · 校园漫游', lines: [caption('move'), '情景模拟 · 向前走，看看泮桥和大殿'] }],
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
            modernSecPlaques.add('大成殿', 1.05, 0.38, 'heritage_red', { pos: [-11.5, 1.15, -1.64] });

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

  function ensureModernLibraryArt() {
    if (libArtMounted || !modernBuilt) return;
    libArtMounted = true;
    const f1GuideBoard = createExhibitionBoardMesh(
      '情景模拟 · 书院漫游',
      ['从门厅沿楼梯往上走', '二楼有阅览桌和书架'],
      4.6, 1.65, 'museum'
    );
    f1GuideBoard.position.set(62.42, 2.10, -8.0);
    f1GuideBoard.rotation.y = -Math.PI / 2;
    const libFeature = createExhibitionBoardMesh(
      '平江书院 · 窗边静读',
      ['情景模拟 · 挑一个喜欢的位置坐下来'],
      4.6, 1.60, 'scroll_screen'
    );
    libFeature.position.set(64.0, 5.95, -21.90);
    const libMuralN = createCulturalArtworkMesh('ink_landscape', 3.0, 1.60);
    libMuralN.position.set(59.6, 5.95, -21.90);
    const libMuralNE = createCulturalArtworkMesh('ink_plum_bamboo', 3.0, 1.60, { title: '平江书院 · 吴门文脉书香壁画' });
    libMuralNE.position.set(68.4, 5.95, -21.90);
    const libBoardS = createExhibitionBoardMesh(
      '情景模拟 · 阅览大厅',
      ['南边的窗下有一张长凳', '抬头看看书架和墙上的画'],
      4.6, 1.62, 'museum'
    );
    libBoardS.position.set(64.0, 5.80, 5.90);
    libBoardS.rotation.y = Math.PI;
    modernGroup.add(f1GuideBoard, libFeature, libMuralN, libMuralNE, libBoardS);
    interiorZones.push({
      era: 'modern', x: 64.0, z: -8.0, radius: 26,
      objects: [f1GuideBoard, libFeature, libMuralN, libMuralNE, libBoardS],
    });
  }

  function ensureModernAuditoriumArt() {
    if (audArtMounted || !modernBuilt) return;
    audArtMounted = true;
    const derunTitle = createExhibitionBoardMesh(
      '艺术创作 · 礼堂',
      ['幕布还没有拉开', '你希望看到怎样的一场演出？'],
      5.80, 3.15, 'scroll_screen'
    );
    derunTitle.position.set(-24.42, 4.05, 38.25);
    derunTitle.rotation.y = -Math.PI / 2;
    const cyExh1 = createExhibitionBoardMesh(
      '情景模拟 · 展廊',
      ['沿着展廊走，在拐角处找一扇门', '从礼堂的阶梯上可以看见舞台'],
      3.8, 1.55, 'museum'
    );
    cyExh1.position.set(-20.82, 2.00, 37.2);
    cyExh1.rotation.y = -Math.PI / 2;
    const cyExh2 = createExhibitionBoardMesh(
      '家长作品 · 从县学到小学堂',
      [caption('move'), caption('west'), caption('east')],
      4.2, 1.55, 'museum'
    );
    cyExh2.position.set(-26.4, 2.95, 44.72);
    cyExh2.rotation.y = Math.PI;
    const cyExh3 = createCulturalArtworkMesh('ink_landscape', 4.6, 1.65);
    cyExh3.position.set(-33.0, 3.70, 42.54);
    const cyExh4 = createExhibitionBoardMesh(
      '家长作品 · 校园记忆',
      [caption('pinning'), '更多 → 校史档案 · 查看出处'],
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
      description: '从展廊走到礼堂的后排，顺着阶梯向下，看看舞台上的红幕布。',
    });
    interiorZones.push({
      era: 'modern', x: -33.0, z: 39.5, radius: 24,
      objects: [derunTitle, cyExh1, cyExh2, cyExh3, cyExh4, derunHit],
    });
  }

  function ensureModernClassroomArt() {
    if (clsArtMounted || !modernBuilt) return;
    clsArtMounted = true;
    slidingBoard = createClassroomBoard();
    const classroomBoard = slidingBoard.root;
    wallClock = createWallClockMesh(0.56);
    wallClock.mesh.position.set(52.71, 6.90, -39.65);
    wallClock.mesh.rotation.y = Math.PI / 2;
    const classroomBackArt = createCulturalArtworkMesh('blackboard_art', 4.4, 1.62);
    classroomBackArt.position.set(65.56, 5.95, -41.55);
    classroomBackArt.rotation.y = -Math.PI / 2;
    const classroomTimetable = createCulturalArtworkMesh('timetable_wall', 2.6, 1.72);
    classroomTimetable.position.set(65.56, 5.95, -44.85);
    classroomTimetable.rotation.y = -Math.PI / 2;
    const classroomHit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 6.0), hiddenProxyMat);
    classroomHit.position.set(52.75, 5.52, -42.35);
    modernGroup.add(classroomBoard, wallClock.mesh, classroomBackArt, classroomTimetable, classroomHit);
    tagInteractable(classroomHit, {
      name: '教室（润德楼二楼）',
      role: '校园故事 · 教室',
      era: 'modern',
      isSmallPoi: true,
      position: [52.75, 5.52, -42.35],
      subtitle: '上二楼直走见教师办公室，左转沿外走廊步入教室',
      description: '中间是固定电子屏。点击两边的绿板，或拖动它们左右推拉。',
    });
    interiorZones.push({
      era: 'modern', x: 59.0, z: -41.5, radius: 28,
      objects: [classroomBoard, wallClock.mesh, classroomBackArt, classroomTimetable, classroomHit],
    });
  }

  async function ensureModernCampusInteriors() {
    if (modernCampusIntMounted) return;
    if (!modernCampusIntPromise) {
      modernCampusIntPromise = loadModels(['modern_campus_interiors'], false).then(() => {
        if (modernCampusIntMounted) return;
        modernCampusIntMounted = true;
        const ciRoot = enhanceModelMaterials(glbCache.modern_campus_interiors);
        const musicRoom = findGroupNode(ciRoot, 'campus_in/music_room');

        // 1) Music Classroom in Changyuan North Wing West Half (-35.5, 0, 21.0)
        if (musicRoom) {
          musicRoom.position.set(-35.5, 0, 21.0);
          modernGroup.add(musicRoom);
          const musicBoard = createExhibitionBoardMesh(
            '情景模拟 · 音乐教室',
            ['在谱架前坐一会儿', '你想和同伴一起唱哪首歌？'],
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
            subtitle: '钢琴、谱架与合唱台',
            description: '站在钢琴旁，看看合唱台和一排排谱架。画中的排练是想象。',
          });

          interiorZones.push({
            era: 'modern',
            x: -41.0,
            z: 21.0,
            radius: 20,
            objects: [musicRoom, musicBoard, musHit],
          });
        }

      }).catch((err) => {
        modernCampusIntPromise = null;
        console.warn('Music classroom deferred load failed:', err);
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

    // Imagined cloister tablets.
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
      ancientExtPlaques.add('据史推想', 0.92, 0.34, 'stone_carved', { pos: [-12.5, 1.55, -0.96] });
      const steleHit = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.40), hiddenProxyMat);
      steleHit.position.set(-12.5, 1.55, -0.96);
      ancientGroup.add(steleHit);
      tagInteractable(steleHit, {
        name: '庭院石碑',
        role: '场景道具',
        era: 'ancient',
        isSmallPoi: true,
        position: [-12.5, 1.5, -1.2],
        subtitle: '石碑为艺术创作，迁建故事另见府志',
        facts: { ancient: 'works' },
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
          '明伦堂 · 据史推想',
          ['一排书案，几扇窗。坐在这里能看见什么？'],
          4.3, 2.3, 'scroll_screen'
        );
        minglunScreen.position.set(0, 2.18, -48.5 - 3.62);
        ancientGroup.add(minglunScreen);

        const minglunPlum = createCulturalArtworkMesh('ink_plum_bamboo', 3.0, 1.75);
        minglunPlum.position.set(-5.4, 2.0, -48.5 - 3.48);
        const mlCoupletL = createCulturalArtworkMesh('couplet', 0.30, 2.1, { title: '窗边映树影' });
        mlCoupletL.position.set(-2.45, 2.2, -48.5 - 3.55);
        const mlCoupletR = createCulturalArtworkMesh('couplet', 0.30, 2.1, { title: '案上落秋光' });
        mlCoupletR.position.set(2.45, 2.2, -48.5 - 3.55);
        ancientGroup.add(minglunPlum, mlCoupletL, mlCoupletR);

        const wobeiFace = createExhibitionBoardMesh(
          '据史推想 · 堂中卧碑',
          ['画中石碑为示意', '碑文与位置待考'],
          3.0, 1.40, 'ming_wobei'
        );
        wobeiFace.position.set(5.4, 1.64, -48.5 - 3.48);
        ancientGroup.add(wobeiFace);
        tagInteractable(wobeiFace, {
          name: '明伦堂里的卧碑',
          role: '场景道具',
          era: 'ancient',
          isSmallPoi: true,
          position: [5.4, 1.64, -51.98],
          subtitle: '画中石碑为示意',
          description: '看看它与书案的相对位置。我们还不知道当时这里是否摆放过这样的碑。',
        });

        interiorZones.push({
          era: 'ancient',
          x: 0,
          z: -48.5,
          radius: 26,
          objects: [minglunIn, minglunScreen, minglunPlum, mlCoupletL, mlCoupletR, wobeiFace],
        });
      }).catch((err) => {
        minglunIntPromise = null;
        console.warn('Mingluntang interior deferred load failed:', err);
      });
    }
    return minglunIntPromise;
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
          ensureModernSecondary().finally(resolve);
        } else {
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
  const reuploadTextures = { modern: new Set(), ancient: new Set() };

  function collectSharedResources() {
    const sharedGeos = new Set([ringGeo, hitGeo, classroomSeatGeo]);
    const sharedTexs = new Set();
    const record = (root) => {
      if (!root) return;
      root.traverse((o) => {
        if (o.geometry) sharedGeos.add(o.geometry);
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) {
          if (!m) continue;
          for (const k of ['map', 'aoMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap', 'alphaMap']) {
            if (m[k]) sharedTexs.add(m[k]);
          }
        }
      });
    };
    record(sharedGroup);
    return { sharedGeos, sharedTexs, record };
  }

  function scheduleInactiveDispose(eraForTimer) {
    if (inactiveDisposeTimer) {
      clearTimeout(inactiveDisposeTimer);
      inactiveDisposeTimer = null;
    }
    if (!allowInactiveDispose) return;
    const staleEra = eraForTimer === 'ancient' ? 'modern' : 'ancient';
    inactiveDisposeTimer = setTimeout(() => {
      inactiveDisposeTimer = null;
      disposeEraCacheIfInactive(staleEra);
    }, 45000);
  }

  function disposeEraCacheIfInactive(targetEra) {
    if (!allowInactiveDispose || targetEra === currentEra) return;
    const targetGroup = targetEra === 'modern' ? modernGroup : ancientGroup;
    const otherGroup = targetEra === 'modern' ? ancientGroup : modernGroup;
    const { sharedGeos, sharedTexs, record } = collectSharedResources();
    record(otherGroup);

    const dropBucket = reuploadTextures[targetEra];
    targetGroup.traverse((o) => {
      if (o.geometry && !sharedGeos.has(o.geometry)) {
        o.geometry.dispose();
      }
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        if (!m) continue;
        if (m.aoMap && !sharedTexs.has(m.aoMap)) {
          m.aoMap.dispose();
          dropBucket.add(m.aoMap);
        }
        if (m.map && m.map.isCanvasTexture && !sharedTexs.has(m.map)) {
          m.map.dispose();
          dropBucket.add(m.map);
        }
      }
    });
  }

  // Prepare off-screen. Only the latest selection mounts the loaded models.
  async function prepareEra(era) {
    if (era === 'modern' && !modernBuilt) await loadModels(MODERN_HERO_FILES, false, 6);
    if (era === 'ancient' && !ancientBuilt) await loadModels(ANCIENT_EXTERIOR_FILES, false, 6);
  }

  function setEra(era) {
    currentEra = era;
    if (inactiveDisposeTimer) {
      clearTimeout(inactiveDisposeTimer);
      inactiveDisposeTimer = null;
    }
    if (reuploadTextures[era].size > 0) {
      for (const tex of reuploadTextures[era]) {
        if (tex) tex.needsUpdate = true;
      }
      reuploadTextures[era].clear();
    }
    if (era === 'modern' && !modernBuilt) {
      mountModernEra();
      scheduleBackgroundTask(() => ensureModernSecondary(), 80);
    } else if (era === 'ancient' && !ancientBuilt) {
      mountCourtyardDetails();
      mountAncientEra();
    }
    const isAncient = era === 'ancient';
    ancientGroup.visible = isAncient;
    modernGroup.visible = !isAncient;
    ginkgoGrove.setEra(era);
    modernGinkgoGrove.setEra(era);
    if (onShadowDirty) onShadowDirty();

    scheduleInactiveDispose(era);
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
    get classroomBoard() { return slidingBoard; },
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
    setGateOpen(open, instant = false, wicketOpen = open) {
      wicketTargetOpen = wicketOpen ? 1.0 : 0.0;
      if (instant && wicketOpenRatio !== wicketTargetOpen) {
        wicketOpenRatio = wicketTargetOpen;
        if (eastWicketLeaf) eastWicketLeaf.rotation.y = -wicketOpenRatio * 1.16;
        onShadowDirty?.();
      }
      gateTargetOpen = open ? 1.0 : 0.0;
      if (instant && gateOpenRatio !== gateTargetOpen) {
        gateOpenRatio = gateTargetOpen;
        if (gateLeafL && gateLeafR) {
          gateLeafL.position.x = -gateOpenRatio * 4.35;
          gateLeafR.position.x = gateOpenRatio * 4.35;
        }
        if (eastGateLeafL && eastGateLeafR) {
          eastGateLeafL.rotation.y = gateOpenRatio * 0.68;
          eastGateLeafR.rotation.y = -gateOpenRatio * 0.68;
        }
        onShadowDirty?.();
      }
    },
    isGateAnimating() {
      return Math.abs(gateOpenRatio - gateTargetOpen) > 0.004 || Math.abs(wicketOpenRatio - wicketTargetOpen) > 0.004;
    },
    startBackgroundStream,
    prefetchModels,
    prefetchEra(era) {
      if (era === 'ancient' && !ancientBuilt) prefetchModels(ANCIENT_EXTERIOR_FILES);
      else if (era === 'modern' && !modernBuilt) prefetchModels(MODERN_HERO_FILES);
    },
    prefetchSecondary() {
      if (currentEra === 'modern' && !modernSecondaryMounted) prefetchModels(MODERN_SECONDARY_FILES);
    },
    setTreeCanopyShadow(enabled) {
      ginkgoGrove.setCanopyShadow(enabled);
      modernGinkgoGrove.setCanopyShadow(enabled);
    },
    setDisposeInactiveEra(enabled) {
      allowInactiveDispose = !!enabled;
      scheduleInactiveDispose(currentEra);
    },
    setEbikeCount(count) {
      lastEbikeCount = count;
      if (ebikeSystem) ebikeSystem.setVisibleCount(count);
      setActiveEbikeCollisionCount(count);
    },
    setSeason(season) {
      if (bridgeStudy) scene.userData.bridgeAutumn = season === 'autumn';
      ginkgoGrove.setSeason(season);
      modernGinkgoGrove.setSeason(season);
    },
    updateDynamicInfo({ simMinutes, ledTop, ledBottom } = {}) {
      if (typeof simMinutes === 'number') {
        if (wallClock) wallClock.update(simMinutes);
      }
      if (ledScreen && ledTop) {
        ledScreen.update(ledTop, ledBottom || '');
      }
    },
    prepareEra,
    setEra,
    update(dt, elapsed, cameraPos) {
      if (slidingBoard?.root.visible && modernGroup.visible) slidingBoard.update(dt);
      if (flagAnim && modernGroup.visible) {
        if (!cameraPos || (cameraPos.x < 20 && Math.hypot(cameraPos.x + 46.5, cameraPos.z + 67.2) < 165)) {
          flagAnim.update(elapsed);
        }
      }
      if (cameraPos) {
        const highAerial = cameraPos.y > 14.0;
        if (!highAerial) {
          if (!dachengIntMounted && Math.hypot(cameraPos.x, cameraPos.z + 23.5) <= 25) ensureDachengInterior();
          if (currentEra === 'modern') {
            if (!libArtMounted && Math.hypot(cameraPos.x - 64.0, cameraPos.z + 8.0) <= 26) ensureModernLibraryArt();
            if (!audArtMounted && Math.hypot(cameraPos.x + 33.0, cameraPos.z - 39.5) <= 24) ensureModernAuditoriumArt();
            if (!clsArtMounted && Math.hypot(cameraPos.x - 59.0, cameraPos.z + 41.5) <= 28) ensureModernClassroomArt();
            if (!modernCampusIntMounted && Math.hypot(cameraPos.x + 41.0, cameraPos.z - 21.0) <= 20) ensureModernCampusInteriors();
          }
          if (currentEra === 'ancient' && !minglunIntMounted && Math.hypot(cameraPos.x, cameraPos.z + 48.5) <= 26) ensureMinglunInterior();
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
