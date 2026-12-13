import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetUrl, yieldToMain, loadWithRetry, mapWithConcurrency } from '../scene/quality.js';
import { enhanceModelMaterials, getContactShadowTexture } from '../materials/pbrMaterials.js';
import {
  INTERACTIVE_SEATS,
  PODIUMS,
  EBIKE_PARKING_SLOTS,
  CALISTHENICS_FORMATION,
  FLAG_RAISING_FORMATION,
  BASKETBALL_COURTS,
  getTrackLanePerimeter,
  sampleTrackLane,
  findSparsePath,
  smoothWaypoints,
  resolveWalkCollision,
  resolveActorAvoidance,
  sampleGroundFast,
  getSpaceAt,
  isPositionIndoor,
} from '../world/campusRegistry.js';

/**
 * Unified First-Class Actor System (AI <-> Seamless Player Takeover)
 * - Eliminates separate fake player avatars: ANY modern or ancient student/teacher can be taken over directly!
 * - Lazy-loads the inactive era's 9 gender/role sculpted character GLBs on demand.
 * - Supports 12 skeletal clips: Idle, Walk, Jog, Sit, Lecture, Bow, Wave, RaiseHand, SitRaiseHand, Calisthenics, Talk, UmbrellaWalk.
 * - Includes lightweight 2D separation steering, 15Hz distant NPC throttling, and Parent/E-Bike pickup choreography.
 */

const overrideMatCache = new Map();
const atlasAvgLumCache = new WeakMap();
let tinyMeasureCanvas = null;
let tinyMeasureCtx = null;

/**
 * Computes exact normalized sRGB average luminance [0..1] of the primary & pants swatch quadrants
 * ONCE per prototype texture using a tiny 32x32 scratch canvas (<0.05ms, zero 1024px Canvas allocation!).
 */
function getAtlasQuadrantAvgLum(baseTex) {
  if (!baseTex?.image) return [0.35, 0.35];
  if (atlasAvgLumCache.has(baseTex)) return atlasAvgLumCache.get(baseTex);

  const img = baseTex.image;
  const w = img.width || 1024;
  const h = img.height || 1024;
  const cell = Math.round(w * 0.25);
  const S = 32;
  if (!tinyMeasureCanvas) {
    tinyMeasureCanvas = document.createElement('canvas');
    tinyMeasureCanvas.width = S;
    tinyMeasureCanvas.height = S;
    tinyMeasureCtx = tinyMeasureCanvas.getContext('2d', { willReadFrequently: true });
  }
  const sampleQuad = (sx, sy) => {
    tinyMeasureCtx.clearRect(0, 0, S, S);
    tinyMeasureCtx.drawImage(img, sx, sy, cell, cell, 0, 0, S, S);
    const d = tinyMeasureCtx.getImageData(0, 0, S, S).data;
    let sum = 0;
    const n = S * S;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      sum += 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2];
    }
    return Math.max(14, sum / n) / 255.0;
  };
  const pair = [sampleQuad(cell * 2, 0), sampleQuad(cell * 3, 0)];
  atlasAvgLumCache.set(baseTex, pair);
  return pair;
}

/**
 * 100% Lossless GPU Shader Character Variant Material (Zero 1024x1024 CanvasTexture cloning!)
 * - All color variants of the same character archetype share ONE single GPU texture & ONE WebGL program!
 * - Executes the exact luminance-preserving cloth weave recolor in fragment shader for the primary/pants UV cells.
 * - Saves ~100–165 MB uncompressed GPU VRAM on mobile & iGPUs while keeping pixel-identical cloth weave!
 */
function getAtlasVariantMaterial(sourceMat, { primaryHex, pantsHex } = {}) {
  if (primaryHex === undefined && pantsHex === undefined) return sourceMat;
  const key = `${sourceMat.uuid}|${primaryHex ?? ''}|${pantsHex ?? ''}`;
  if (overrideMatCache.has(key)) return overrideMatCache.get(key);

  const m = sourceMat.clone();
  const [avgPrimary, avgPants] = getAtlasQuadrantAvgLum(sourceMat.map);
  const uPrimaryTint = new THREE.Vector4(
    primaryHex !== undefined ? ((primaryHex >> 16) & 255) / 255 : 0,
    primaryHex !== undefined ? ((primaryHex >> 8) & 255) / 255 : 0,
    primaryHex !== undefined ? (primaryHex & 255) / 255 : 0,
    primaryHex !== undefined ? 1.0 : 0.0
  );
  const uPantsTint = new THREE.Vector4(
    pantsHex !== undefined ? ((pantsHex >> 16) & 255) / 255 : 0,
    pantsHex !== undefined ? ((pantsHex >> 8) & 255) / 255 : 0,
    pantsHex !== undefined ? (pantsHex & 255) / 255 : 0,
    pantsHex !== undefined ? 1.0 : 0.0
  );
  const uTintAvgLum = new THREE.Vector2(avgPrimary, avgPants);

  m.userData.__sourceMatUuid = sourceMat.uuid;
  m.customProgramCacheKey = () => 'pjsy-char-atlas-tint-v1';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPrimaryTint = { value: uPrimaryTint };
    shader.uniforms.uPantsTint = { value: uPantsTint };
    shader.uniforms.uTintAvgLum = { value: uTintAvgLum };
    shader.fragmentShader = `
      uniform vec4 uPrimaryTint;
      uniform vec4 uPantsTint;
      uniform vec2 uTintAvgLum;
      vec3 pjsyLinToSrgb(vec3 c) {
        vec3 lo = c * 12.92;
        vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), c));
      }
      vec3 pjsySrgbToLin(vec3 c) {
        vec3 lo = c / 12.92;
        vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), c));
      }
      ${shader.fragmentShader}
    `.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        if (uPrimaryTint.w > 0.5 && vMapUv.x >= 0.5 && vMapUv.x < 0.75 && vMapUv.y >= 0.0 && vMapUv.y < 0.25) {
          vec3 srgbC = pjsyLinToSrgb(sampledDiffuseColor.rgb);
          float lum = dot(srgbC, vec3(0.2126, 0.7152, 0.0722));
          float rel = clamp(lum / max(uTintAvgLum.x, 0.055), 0.76, 1.24);
          sampledDiffuseColor.rgb = pjsySrgbToLin(clamp(uPrimaryTint.rgb * rel, 0.0, 1.0));
        } else if (uPantsTint.w > 0.5 && vMapUv.x >= 0.75 && vMapUv.y >= 0.0 && vMapUv.y < 0.25) {
          vec3 srgbC = pjsyLinToSrgb(sampledDiffuseColor.rgb);
          float lum = dot(srgbC, vec3(0.2126, 0.7152, 0.0722));
          float rel = clamp(lum / max(uTintAvgLum.y, 0.055), 0.76, 1.24);
          sampledDiffuseColor.rgb = pjsySrgbToLin(clamp(uPantsTint.rgb * rel, 0.0, 1.0));
        }
        diffuseColor *= sampledDiffuseColor;
      #endif`
    );
  };
  m.needsUpdate = true;
  overrideMatCache.set(key, m);
  return m;
}

function findClip(clips, name) {
  const low = name.toLowerCase();
  const exact = clips.find((c) => c.name.toLowerCase() === low || c.name.toLowerCase().includes(low));
  if (exact) return exact;
  if (low === 'sitraisehand') {
    const sit = clips.find((c) => c.name.toLowerCase() === 'sit');
    const raise = clips.find((c) => c.name.toLowerCase().includes('raisehand'));
    if (sit && raise) {
      const rightArmTrack = (tr) => /^(Shoulder\.R|UpperArm\.R|Forearm\.R|Hand\.R|Head)\./i.test(tr.name);
      const tracks = [
        ...sit.tracks.filter((tr) => !rightArmTrack(tr)).map((tr) => tr.clone()),
        ...raise.tracks.filter((tr) => rightArmTrack(tr)).map((tr) => tr.clone()),
      ];
      return new THREE.AnimationClip('SitRaiseHand', Math.max(sit.duration, raise.duration), tracks);
    }
    if (sit) return sit;
  }
  return clips[0] || null;
}

function buildRigInstance(proto, { primaryHex, pantsHex } = {}) {
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(proto.scene);
  root.add(model);

  let lod0Mesh = null;
  let lod1Mesh = null;

  model.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    child.castShadow = false;
    child.receiveShadow = true;
    const isArr = Array.isArray(child.material);
    const mats = isArr ? child.material : [child.material];
    const nextMats = mats.map((mat) => getAtlasVariantMaterial(mat, { primaryHex, pantsHex }));
    child.material = isArr ? nextMats : nextMats[0];

    if (child.isSkinnedMesh) {
      if ((child.name || '').includes('LOD1')) {
        lod1Mesh = child;
      } else if (!lod0Mesh) {
        lod0Mesh = child;
      }
    }
  });

  // Share ONE single Skeleton & GPU bone DataTexture across LOD0 (~2850 tris) and LOD1 (~880 tris)!
  if (lod0Mesh && lod1Mesh) {
    lod1Mesh.bind(lod0Mesh.skeleton, lod0Mesh.bindMatrix);
    lod1Mesh.visible = false;
    lod0Mesh.visible = true;
  }

  let activeLod = 0;
  function setLodLevel(level) {
    if (!lod0Mesh || !lod1Mesh || activeLod === level) return;
    activeLod = level;
    lod0Mesh.visible = level === 0;
    lod1Mesh.visible = level === 1;
  }

  // Virtual shadow flag (rendered in ONE shared InstancedMesh per era -> 1 Draw Call for all 60 actors!)
  const contactShadow = { visible: true };

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clipName of [
    'Idle', 'Walk', 'Jog', 'Sit', 'Lecture', 'Bow', 'Wave', 'RaiseHand', 'SitRaiseHand',
    'Calisthenics', 'Talk', 'UmbrellaWalk',
  ]) {
    const clip = findClip(proto.animations, clipName);
    if (clip) actions[clipName] = mixer.clipAction(clip);
  }

  let currentAction = null;
  let currentActionName = '';

  function playAction(name, { timeScale = 1.0, fade = 0.22, startAt = null } = {}) {
    const next = actions[name] || actions.Idle;
    if (!next) return;
    next.setEffectiveTimeScale(timeScale);
    if (startAt !== null) next.time = startAt % Math.max(0.1, next.getClip().duration);
    if (currentAction === next) return;
    next.reset().setEffectiveWeight(1.0).play();
    if (currentAction) {
      currentAction.crossFadeTo(next, fade, true);
    }
    currentAction = next;
    currentActionName = name;
  }

  model.updateMatrixWorld(true);
  const headBone = model.getObjectByName('Head') || model.getObjectByName('head');
  const spineBone = model.getObjectByName('Spine') || model.getObjectByName('spine_02');
  const tmpQuat = new THREE.Quaternion();
  const rootQuat = model.getWorldQuaternion(new THREE.Quaternion());
  const headLocalUp = new THREE.Vector3(0, 1, 0);
  if (headBone) {
    headBone.getWorldQuaternion(tmpQuat).premultiply(rootQuat.clone().invert());
    headLocalUp.applyQuaternion(tmpQuat.invert()).normalize();
  }
  const spineLocalFwd = new THREE.Vector3(0, 0, 1);
  if (spineBone) {
    spineBone.getWorldQuaternion(tmpQuat).premultiply(rootQuat.clone().invert());
    spineLocalFwd.applyQuaternion(tmpQuat.invert()).normalize();
  }
  return {
    root,
    model,
    lod0Mesh,
    lod1Mesh,
    contactShadow,
    mixer,
    actions,
    headBone,
    spineBone,
    headLocalUp,
    spineLocalFwd,
    playAction,
    setLodLevel,
    getLodLevel: () => activeLod,
    getActionName: () => currentActionName,
    setHeadHidden(hidden) {
      if (headBone) headBone.scale.setScalar(hidden ? 0.001 : 1.0);
    },
  };
}

// =========================================================================
// ROSTER GENERATORS (Modern 2026 & Ming 1541)
// =========================================================================
const MODERN_TEACHER_SPECS = [
  { id: 'mod_t_jin', name: '金校长', gender: 'm', title: '苏州市平江实验学校 · 校长（启智行政楼）', room: 'principal_admin', podiumId: 'pod_principal', color: 0x1e2c40, quote: '“欢迎来到苏州市平江实验学校！守护八百年长洲县学文脉，践行博学、笃行、尚美、致远！”' },
  { id: 'mod_t_wang_yuwen', name: '王老师', gender: 'f', title: '六(5)班班主任 · 语文老师（润德楼2F讲台/办公室）', room: 'classroom', podiumId: 'pod_classroom', color: 0x6b3a44, quote: '“我是六(5)班班主任兼语文王老师，平时在润德楼2楼办公室办公，上课时段在楼梯左手边六(5)班讲台授课！”' },
  { id: 'mod_t_li_math', name: '李老师', gender: 'm', title: '六(5)班副班主任 · 数学老师（润德楼2F办公室）', room: 'g6_office_2f', podiumId: 'pod_office_math', color: 0x2a445e, quote: '“我是六(5)班副班主任兼数学李老师，就在润德楼2楼右手边六年级教师办公室备课批改作业，离六(5)班只隔一个楼梯厅！”' },
  { id: 'mod_t_zhu_eng', name: '朱老师', gender: 'f', title: '六(5)班英语老师（润德楼2F办公室）', room: 'g6_office_2f', podiumId: 'pod_office_eng', color: 0x3b5868, quote: '“Hello everyone! 我是六(5)班英语朱老师，和王老师、李老师同在润德楼2楼办公室办公，欢迎来练口语！”' },
  { id: 'mod_t_gu', name: '顾老师', gender: 'f', title: '平江书院 · 图书馆阅读指导师', room: 'library', podiumId: 'pod_library', color: 0x6b434b, quote: '“平江书院南厅藏书丰富，窗外便是百年银杏与大成殿，欢迎共读吴门诗书。”' },
  { id: 'mod_t_sun', name: '孙老师', gender: 'm', title: '长元学斋 · 江南文化与美育导师', room: 'changyuan', podiumId: 'pod_changyuan', color: 0x2e4152, quote: '“长元学斋是校园西区新建的江南文化传习中心，内设书法苏绣非遗、德润报告厅与北楼专业音乐教室。”' },
  { id: 'mod_t_lin', name: '林老师', gender: 'f', title: '大成殿 · 苏州古城保护展示馆导师', room: 'museum', podiumId: 'pod_museum', color: 0x3a5266, quote: '“大成殿内现为苏州历史文化名城保护展示馆，露明扁作梁架下呈现着《又见姑苏繁华梦》大屏、古城沙盘与山塘平江实景模型。”' },
  { id: 'mod_t_zhao', name: '赵教练', gender: 'm', title: '行健体育室 · 体育教研组长', room: 'sports', podiumId: 'pod_sports', color: 0x264c6e, quote: '“西侧行健操场与体育室器材齐备，大课间跑步打球热火朝天，上课铃响立刻清场！”' },
  { id: 'mod_t_zhou', name: '周老师', gender: 'f', title: '南校门 · 护学值守教师', room: 'gate', podiumId: 'pod_gate_guard', color: 0x5c4c42, quote: '“上学与放学时段在南校门护学岗引导同学们安全有序与干将东路家长汇合。”' },
];

const MODERN_STUDENT_NAMES = [
  '张思远', '陈雨桐', '陆子墨', '周欣然', '吴宇轩', '沈若曦', '顾嘉诚', '顾清妍',
  '徐浩然', '叶婉清', '范子轩', '钱诗涵', '王俊杰', '苏锦书', '程明朗', '林知夏',
  '朱逸飞', '许诺妍', '何景行', '马清禾', '唐子昂', '高语桐', '郑博文', '黄思语',
  '胡沐阳', '谢安琪', '宋晨曦', '梁知微', '潘宇辰', '袁可馨', '董浩宇', '蒋书瑶',
  '蔡明轩', '曹诗语', '丁子谦', '田若溪', '姜星河', '魏初晴', '韩嘉木', '吕静好',
];

const ANCIENT_TEACHER_SPECS = [
  { id: 'anc_t_han', name: '韩训导', title: '明 · 明伦堂掌教训导', room: 'mingluntang', podiumId: 'pod_mingluntang', color: 0x224c58, quote: '“明伦堂东壁恭立明太祖洪武卧碑，巳时会讲诸生当潜心研习《四书集注》！”' },
  { id: 'anc_t_chen', name: '陈教谕', title: '明 · 长洲县学教谕（乌纱补服）', room: 'yuetai', podiumId: 'pod_yuetai_anc', color: 0x1c4a52, quote: '“嘉靖二十年舒御史迁县学于福宁万寿寺故址，诸生当敬业明伦、承续吴门文脉！”' },
  { id: 'anc_t_shen', name: '沈赞礼官', title: '明 · 先师庙司礼官', room: 'xianshimiao', podiumId: 'pod_xianshimiao', color: 0x5c2020, quote: '“遵嘉靖九年礼制，庙设「至圣先师孔子神位」木主，编钟编磬分列东西。”' },
  { id: 'anc_t_song', name: '宋训导', title: '明 · 西庑经师', room: 'cloister_w', podiumId: 'pod_west_cloister', color: 0x26483e, quote: '“西庑敞廊清幽雅静，午后常与诸生切磋经义辞章。”' },
  { id: 'anc_t_zheng', name: '郑训导', title: '明 · 东庑经师', room: 'cloister_e', podiumId: 'pod_east_cloister', color: 0x2d4a58, quote: '“东庑从祀先贤，步入廊下可瞻仰历代大儒风骨。”' },
];

const ANCIENT_STUDENT_NAMES = [
  '文衡', '陆明', '顾清', '范思', '尤谦', '叶文', '徐礼', '钱安',
  '王修', '沈知', '吴敏', '张远', '周正', '程朗', '祝衡', '唐寅生',
  '吴子敬', '俞伯温', '归有德', '申时清', '申时行', '王鏊之', '袁宏道', '文彭',
  '文嘉', '陆师道', '彭年', '陈淳', '周天球', '钱谷', '王宠', '蔡羽',
  '汤珍', '皇甫汸', '黄省曾', '杨循吉', '都穆', '徐祯卿',
];

const PARENT_COAT_COLORS = [0x9e886c, 0x3b526b, 0x6e4742, 0x455a4a, 0x7c6f64, 0x2f3542, 0x8a6d52, 0x4e5c70];
const MING_ROBE_COLORS = [0x8fb0a8, 0x9ebbb4, 0x829fae, 0x739087, 0x90a890, 0x6a879a];

export async function createActorSystem(scene, initialEra = 'modern', { deferInitialLoad = false, onEraReady = null } = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const protos = {};
  const eraSpawned = { modern: false, ancient: false };
  const eraSpawning = { modern: null, ancient: null };

  const eraGroups = {
    modern: new THREE.Group(),
    ancient: new THREE.Group(),
  };
  scene.add(eraGroups.modern, eraGroups.ancient);

  // ONE shared InstancedMesh for ALL active characters' ground contact shadows (1 Draw Call!)
  const shadowGeo = new THREE.PlaneGeometry(0.76, 0.76);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowInst = new THREE.InstancedMesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
    }),
    96
  );
  shadowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadowInst.count = 0;
  scene.add(shadowInst);
  const shadowDummy = new THREE.Object3D();

  // ONE shared InstancedMesh Umbrella Pool (canopy + handle = 2 Draw Calls for rainy days!)
  const MAX_UMBRELLAS = 80;
  const umbCanopyGeo = new THREE.ConeGeometry(0.56, 0.24, 10, 1, true);
  umbCanopyGeo.translate(0, 0.08, 0);
  const umbCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const umbCanopyInst = new THREE.InstancedMesh(umbCanopyGeo, umbCanopyMat, MAX_UMBRELLAS);
  umbCanopyInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  umbCanopyInst.count = 0;
  umbCanopyInst.visible = false;

  const umbShaftGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.72, 6);
  umbShaftGeo.translate(0, -0.26, 0);
  const umbShaftMat = new THREE.MeshStandardMaterial({ color: 0x2c241d, roughness: 0.65 });
  const umbShaftInst = new THREE.InstancedMesh(umbShaftGeo, umbShaftMat, MAX_UMBRELLAS);
  umbShaftInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  umbShaftInst.count = 0;
  umbShaftInst.visible = false;
  scene.add(umbCanopyInst, umbShaftInst);
  const umbDummy = new THREE.Object3D();
  const MODERN_UMBRELLA_COLORS = [0x3b82b8, 0xd45a4e, 0x3b8c75, 0xe0a838, 0x62549a, 0x4b5563];
  const ANCIENT_UMBRELLA_COLOR = 0xd9b372;

  // 4 Interactive 3D Basketballs (one per regulation court on the West Sports Field, recess mini-theater)
  function createBasketballTexture() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d45e24';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = 'rgba(130,45,12,0.22)';
    for (let y = 0; y < 64; y += 3) {
      for (let x = (y % 6 === 0 ? 0 : 1); x < 128; x += 3) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.strokeStyle = '#201b18';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.lineTo(128, 32);
    ctx.moveTo(32, 0);
    ctx.lineTo(32, 64);
    ctx.moveTo(96, 0);
    ctx.lineTo(96, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 32, 22, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const bballGeo = new THREE.SphereGeometry(0.125, 14, 10);
  const bballMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createBasketballTexture(),
    roughness: 0.62,
    metalness: 0.02,
  });
  const basketballGames = BASKETBALL_COURTS.map((court, ci) => {
    const mesh = new THREE.Mesh(bballGeo, bballMat);
    mesh.position.set(court.cx, 0.145, court.cz);
    mesh.visible = false;
    eraGroups.modern.add(mesh);
    return {
      index: ci,
      court,
      mesh,
      phase: 'dribble', // dribble -> pass -> shoot -> rebound
      timer: (ci * 0.73) % 2.4,
      dur: 2.3 + (ci % 2) * 0.45,
      attackNorth: ci % 2 === 0,
      side: ci % 2 === 0 ? 1 : -1,
      handlerSlot: 0,
      wingSlot: 1,
      defenderSlot: 2,
      startPos: new THREE.Vector3(court.cx, 1.0, court.cz),
      endPos: new THREE.Vector3(court.cx, 1.0, court.cz),
      bounceX: court.cx,
      bounceZ: court.cz,
    };
  });

  const actors = []; // Unified list of all modern & ancient actors
  const interactableMeshes = [];

  async function loadProto(key, file) {
    if (protos[key]) return protos[key];
    const gltf = await loadWithRetry(() => loader.loadAsync(assetUrl(`models/${file}`)));
    protos[key] = {
      scene: enhanceModelMaterials(gltf.scene, { isCharacter: true }),
      animations: gltf.animations || [],
    };
    return protos[key];
  }

  async function ensureEraLoaded(era, allowYield = false) {
    if (eraSpawned[era]) return;
    if (eraSpawning[era]) return eraSpawning[era];
    eraSpawning[era] = (async () => {
      if (era === 'modern') {
        await mapWithConcurrency([
          ['modern_student_m', 'char_modern_student_m.glb'],
          ['modern_student_f', 'char_modern_student_f.glb'],
          ['modern_teacher_m', 'char_modern_teacher_m.glb'],
          ['modern_teacher_f', 'char_modern_teacher_f.glb'],
          ['modern_guard', 'char_modern_guard.glb'],
          ['modern_parent_m', 'char_modern_parent_m.glb'],
          ['modern_parent_f', 'char_modern_parent_f.glb'],
        ], 4, ([k, f]) => loadProto(k, f));
        if (allowYield) await yieldToMain();
        await spawnModernRoster(allowYield);
      } else {
        await mapWithConcurrency([
          ['ancient_teacher', 'char_ming_teacher.glb'],
          ['ancient_student', 'char_ming_student.glb'],
        ], 2, ([k, f]) => loadProto(k, f));
        if (allowYield) await yieldToMain();
        await spawnAncientRoster(allowYield);
      }
      eraSpawned[era] = true;
      eraSpawning[era] = null;
      applyQualityBudget();
      if (lastEventSnap) {
        applyScheduleEvent(lastEventSnap, { instant: true, onlyEra: era });
      }
      if (typeof onEraReady === 'function') onEraReady(era);
    })();
    return eraSpawning[era];
  }

  function registerActor(actor, group) {
    group.add(actor.rig.root);
    actor.velX = 0;
    actor.velZ = 0;
    actor.headYaw = 0;
    actor.yieldAngle = 0;
    actor.blinkTimer = 1.8 + ((actors.length * 1.37) % 3.6);
    actor.blinkProgress = 0;
    actor.bestGoalDist = Infinity;
    actor.noProgressTime = 0;
    actor.stuckTime = 0;
    actor.jogActive = false;
    actor.jogOnTrack = false;
    actor.jogPending = false;
    actor.trackLane = 0.65;
    actor.curTrackLane = 0.65;
    actor.trackArc = 0;
    actor.trackSpeed = 2.6;
    actor.basketballCourt = null;
    actor.basketballSlot = -1;
    actor.strollZone = null;
    actor.strollTimer = 0;
    actor.socialTalkTimer = 3.0 + (actors.length % 5) * 1.3;
    actor.umbrellaColor = MODERN_UMBRELLA_COLORS[actors.length % MODERN_UMBRELLA_COLORS.length];
    const meta = {
      actorId: actor.id,
      isActor: true,
      name: actor.name,
      role: actor.title,
      era: actor.era,
      actorRole: actor.role,
      subtitle: actor.activityText,
      description: actor.quote,
      position: actor.rig.root.position,
    };
    actor.meta = meta;
    actor.rig.root.traverse((obj) => {
      if (obj.isMesh && obj !== actor.rig.contactShadow) {
        obj.userData.interactable = meta;
        interactableMeshes.push(obj);
      }
    });
    actors.push(actor);
  }

  async function spawnModernRoster(allowYield = false) {
    const seats = INTERACTIVE_SEATS.modern;
    const clsSeats = seats.filter((s) => s.room === 'classroom');
    const libSeats = seats.filter((s) => s.room === 'library');
    const musSeats = seats.filter((s) => s.room === 'museum');
    const podiums = PODIUMS.modern;

    // 1. Teachers (6 — dedicated sculpted male & female prototypes!)
    MODERN_TEACHER_SPECS.forEach((sp, i) => {
      const proto = sp.gender === 'f' ? protos.modern_teacher_f : protos.modern_teacher_m;
      const rig = buildRigInstance(proto, {
        primaryHex: sp.color,
      });
      const pod = podiums.find((p) => p.id === sp.podiumId) || podiums[0];
      const y = sampleGroundFast(pod.x, pod.z, 'modern').y;
      rig.root.position.set(pod.x, y, pod.z);
      rig.root.rotation.y = pod.yaw;
      rig.playAction('Idle', { startAt: i * 0.35 });

      registerActor({
        id: sp.id,
        name: sp.name,
        title: sp.title,
        era: 'modern',
        role: 'teacher',
        room: sp.room,
        podiumId: sp.podiumId,
        quote: sp.quote,
        eyeHeight: sp.gender === 'f' ? 1.50 : 1.60,
        rig,
        path: [],
        goalAction: 'Lecture',
        goalYaw: pod.yaw,
        speed: 1.35,
        state: 'idle',
        activityText: '校内巡视备课',
        controlledByPlayer: false,
        priority: i,
        seed: i * 1.41 + 0.3,
        activeSeat: null,
        pairedId: null,
        jogLoop: null,
        jogPhase: 0,
      }, eraGroups.modern);
    });

    // 2. Students (40 — dedicated boy & girl school uniform prototypes!)
    const cySeats = seats.filter((s) => s.room === 'changyuan');
    for (let i = 0; i < MODERN_STUDENT_NAMES.length; i++) {
      const name = MODERN_STUDENT_NAMES[i];
      if (allowYield && i > 0 && i % 16 === 0) await yieldToMain();
      const isGirl = i % 2 === 1;
      const uniHex = [0x1b2f56, 0x1f3664, 0x182a4c][i % 3];
      const rig = buildRigInstance(isGirl ? protos.modern_student_f : protos.modern_student_m, {
        primaryHex: uniHex,
      });
      rig.root.scale.setScalar(0.95 + (i % 3) * 0.03);

      let room = 'classroom';
      let seat = null;
      if (i < clsSeats.length) {
        room = 'classroom';
        seat = clsSeats[i];
      } else if (i < clsSeats.length + libSeats.length) {
        room = 'library';
        seat = libSeats[i - clsSeats.length];
      } else if (i < clsSeats.length + libSeats.length + cySeats.length) {
        room = 'changyuan';
        seat = cySeats[i - clsSeats.length - libSeats.length];
      } else if (i < clsSeats.length + libSeats.length + cySeats.length + musSeats.length) {
        room = 'museum';
        seat = musSeats[i - clsSeats.length - libSeats.length - cySeats.length];
      } else {
        room = i % 2 === 0 ? 'north_teaching' : 'changyuan';
      }

      const sx = seat ? seat.x : (room === 'north_teaching' ? 14.0 + (i % 4) * 3.0 : -33.5);
      const sz = seat ? seat.z : (room === 'north_teaching' ? -55.0 - (i % 3) * 2.0 : -15.0);
      rig.root.position.set(sx, sampleGroundFast(sx, sz, 'modern').y, sz);
      rig.playAction('Idle', { startAt: i * 0.21 });

      registerActor({
        id: `mod_s_${i}`,
        name,
        title: `学生 · ${room === 'classroom' ? '六(5)班' : room === 'library' ? '平江书院阅读社' : room === 'changyuan' ? '长元学斋传习社' : room === 'north_teaching' ? '启智教学楼' : '校史馆研学队'}`,
        era: 'modern',
        role: 'student',
        room,
        seatId: seat ? seat.id : null,
        quote: '“在百年古银杏与大成殿环绕的平江实验学校学习生活，每一天都充满活力！”',
        eyeHeight: 1.38,
        rig,
        path: [],
        goalAction: 'Idle',
        goalYaw: 0,
        speed: 1.55 + (i % 4) * 0.12,
        state: 'idle',
        activityText: '校园学习中',
        controlledByPlayer: false,
        priority: i,
        seed: i * 1.19 + 0.5,
        activeSeat: null,
        pairedId: i < 16 ? `mod_p_${i}` : null,
        jogLoop: i < 8 ? i : null,
        jogPhase: i * 0.125,
      }, eraGroups.modern);
    }

    if (allowYield) await yieldToMain();

    // 3. Parents (16 — dedicated mom trench coat & dad commuter jacket prototypes!) + 2 Dedicated Security Guards!
    for (let i = 0; i < 16; i++) {
      const isMom = i % 2 === 0;
      const rig = buildRigInstance(isMom ? protos.modern_parent_f : protos.modern_parent_m, {
        primaryHex: PARENT_COAT_COLORS[i % PARENT_COAT_COLORS.length],
      });
      const slot = EBIKE_PARKING_SLOTS[i % EBIKE_PARKING_SLOTS.length];
      const px = slot[0] + (slot[0] < 0 ? 0.9 : -0.9);
      const pz = slot[1] - 0.6;
      rig.root.position.set(px, sampleGroundFast(px, pz, 'modern').y, pz);
      rig.root.rotation.y = Math.atan2(-px, 48.0 - pz);
      rig.playAction('Wave', { startAt: i * 0.3 });

      registerActor({
        id: `mod_p_${i}`,
        name: `${MODERN_STUDENT_NAMES[i]}家长`,
        title: isMom ? '接送家长 · 干将东路护学区' : '接送家长 · 电动自行车接娃',
        era: 'modern',
        role: 'parent',
        room: 'street',
        slotIndex: i,
        quote: '“把电动车规范停在干将东路护学停放带，等孩子放学走出南校门一起回家！”',
        eyeHeight: isMom ? 1.50 : 1.59,
        rig,
        path: [],
        goalAction: 'Wave',
        goalYaw: Math.atan2(-px, 48.0 - pz),
        speed: 1.35,
        state: 'waving',
        activityText: '干将东路门外挥手等候接娃',
        controlledByPlayer: false,
        priority: i,
        seed: i * 1.7 + 0.2,
        activeSeat: null,
        pairedId: `mod_s_${i}`,
        jogLoop: null,
        jogPhase: 0,
      }, eraGroups.modern);
    }

    // 2 Dedicated School Security Guards (Peaked Cap + Hi-Vis Safety Vest + Uniform!) at South Gate
    for (let g = 0; g < 2; g++) {
      const rig = buildRigInstance(protos.modern_guard);
      const gx = g === 0 ? -4.2 : 4.2;
      const gz = 49.0;
      rig.root.position.set(gx, 0.02, gz);
      rig.root.rotation.y = 0;
      rig.playAction('Idle', { startAt: g * 0.5 });

      registerActor({
        id: `mod_g_${g}`,
        name: g === 0 ? '张师傅（校园保安）' : '刘师傅（护学安保）',
        title: '安保 · 南校门护学岗值守',
        era: 'modern',
        role: 'guard',
        room: 'gate',
        quote: '“校园南门电动伸缩门按作息精准启闭，全力守护平江学子出行安全！”',
        eyeHeight: 1.62,
        rig,
        path: [],
        goalAction: 'Idle',
        goalYaw: 0,
        speed: 1.2,
        state: 'idle',
        activityText: '南校门执勤值守',
        controlledByPlayer: false,
        priority: g,
        seed: g * 2.1,
        activeSeat: null,
        pairedId: null,
        jogLoop: null,
        jogPhase: 0,
      }, eraGroups.modern);
    }
  }

  async function spawnAncientRoster(allowYield = false) {
    const seats = INTERACTIVE_SEATS.ancient;
    const mlSeats = seats.filter((s) => s.room === 'mingluntang');
    const xsSeats = seats.filter((s) => s.room === 'xianshimiao');
    const podiums = PODIUMS.ancient;

    // 1. Ming Teachers (5)
    ANCIENT_TEACHER_SPECS.forEach((sp, i) => {
      const rig = buildRigInstance(protos.ancient_teacher, {
        primaryHex: sp.color,
      });
      const pod = podiums.find((p) => p.id === sp.podiumId) || podiums[0];
      rig.root.position.set(pod.x, sampleGroundFast(pod.x, pod.z, 'ancient').y, pod.z);
      rig.root.rotation.y = pod.yaw;
      rig.playAction('Lecture', { startAt: i * 0.35 });

      registerActor({
        id: sp.id,
        name: sp.name,
        title: sp.title,
        era: 'ancient',
        role: 'teacher',
        room: sp.room,
        podiumId: sp.podiumId,
        quote: sp.quote,
        eyeHeight: 1.60,
        rig,
        path: [],
        goalAction: 'Lecture',
        goalYaw: pod.yaw,
        speed: 1.15,
        state: 'lecturing',
        activityText: '讲授儒家经典',
        controlledByPlayer: false,
        priority: i,
        seed: i * 1.53,
        activeSeat: null,
        pairedId: null,
        jogLoop: null,
        jogPhase: 0,
      }, eraGroups.ancient);
    });

    if (allowYield) await yieldToMain();

    // 2. Ming Scholars (38)
    ANCIENT_STUDENT_NAMES.forEach((name, i) => {
      const rig = buildRigInstance(protos.ancient_student, {
        primaryHex: MING_ROBE_COLORS[i % MING_ROBE_COLORS.length],
      });
      rig.root.scale.setScalar(0.95 + (i % 3) * 0.025);

      let room = 'mingluntang';
      let seat = null;
      if (i < mlSeats.length) {
        room = 'mingluntang';
        seat = mlSeats[i];
      } else if (i < mlSeats.length + xsSeats.length) {
        room = 'xianshimiao';
        seat = xsSeats[i - mlSeats.length];
      } else if (i % 2 === 0) {
        room = 'cloister_e';
      } else {
        room = 'cloister_w';
      }

      const sx = seat ? seat.x : (room === 'cloister_e' ? 25.0 : -25.0);
      const sz = seat ? seat.z : (-22.0 + (i % 8) * 2.2);
      rig.root.position.set(sx, sampleGroundFast(sx, sz, 'ancient').y, sz);
      rig.playAction('Idle', { startAt: i * 0.25 });

      registerActor({
        id: `anc_s_${i}`,
        name: `生员 · ${name}`,
        title: '明 · 长洲县学生员（方巾襕衫）',
        era: 'ancient',
        role: 'student',
        room,
        seatId: seat ? seat.id : null,
        quote: '“戴四方平定巾、着玉色皂缘襕衫，在长洲县学研经明伦、不负先贤！”',
        eyeHeight: 1.52,
        rig,
        path: [],
        goalAction: 'Idle',
        goalYaw: 0,
        speed: 1.18 + (i % 3) * 0.08,
        state: 'idle',
        activityText: '县学研读经典',
        controlledByPlayer: false,
        priority: i,
        seed: i * 1.29 + 0.4,
        activeSeat: null,
        pairedId: null,
        jogLoop: null,
        jogPhase: 0,
      }, eraGroups.ancient);
    });
  }

  let currentEra = initialEra;
  let maxActorsBudget = 52;
  let farThrottleEnabled = true;
  let lod1DistSq = 34 * 34;
  let allowInactiveDispose = false;
  let inactiveDisposeTimer = null;
  let frameCounter = 0;
  let lastEventSnap = null;
  let controlledActorId = null;
  let lectureBoostUntil = 0;
  let lectureBoostRoom = null;
  let weatherState = { precip: 'none', code: 0, tempC: 16 };

  const viewFrustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const actorBoundSphere = new THREE.Sphere(new THREE.Vector3(), 1.25);
  const umbColorTmp = new THREE.Color();
  let lastShadowSig = '';

  function disposeInactiveEraActors(targetEra) {
    if (!allowInactiveDispose || targetEra === currentEra || !eraSpawned[targetEra]) return;
    const grp = eraGroups[targetEra];
    for (let i = actors.length - 1; i >= 0; i--) {
      if (actors[i].era === targetEra) {
        const a = actors[i];
        a.rig.mixer.stopAllAction();
        grp.remove(a.rig.root);
        actors.splice(i, 1);
      }
    }
    for (let i = interactableMeshes.length - 1; i >= 0; i--) {
      if (interactableMeshes[i].userData?.interactable?.era === targetEra) {
        interactableMeshes.splice(i, 1);
      }
    }
    const keys = targetEra === 'modern'
      ? ['modern_teacher_m', 'modern_teacher_f', 'modern_student_m', 'modern_student_f', 'modern_parent_m', 'modern_parent_f', 'modern_guard']
      : ['ancient_teacher', 'ancient_student'];
    const disposedMatUuids = new Set();
    for (const k of keys) {
      if (protos[k]?.scene) {
        protos[k].scene.traverse((o) => {
          if (o.isMesh) {
            o.geometry?.dispose?.();
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (!m) continue;
              disposedMatUuids.add(m.uuid);
              m.map?.dispose?.();
              m.aoMap?.dispose?.();
              m.dispose?.();
            }
          }
        });
        delete protos[k];
      }
    }
    for (const [cacheKey, mat] of overrideMatCache.entries()) {
      if (disposedMatUuids.has(mat.userData?.__sourceMatUuid)) {
        mat.dispose?.();
        overrideMatCache.delete(cacheKey);
      }
    }
    eraSpawned[targetEra] = false;
    lastShadowSig = '';
  }

  function isRainyWeather() {
    return weatherState.precip === 'rain' || weatherState.precip === 'heavy_rain';
  }

  function applyQualityBudget() {
    let counts = { modern: 0, ancient: 0 };
    for (const a of actors) {
      if (a.controlledByPlayer) {
        a.budgetVisible = true;
        continue;
      }
      const isPeakParent = a.role === 'parent';
      if (isPeakParent) {
        const showP = lastEventSnap ? lastEventSnap.showEbikes : false;
        const maxP = Math.max(6, Math.round((lastEventSnap?.ebikeRatio || 0) * Math.min(16, maxActorsBudget * 0.35)));
        a.budgetVisible = showP && a.priority < maxP;
      } else {
        counts[a.era] += 1;
        a.budgetVisible = counts[a.era] <= maxActorsBudget;
      }
      a.rig.root.visible = a.budgetVisible;
    }
  }

  function assignActorTarget(actor, tx, tz, { action = 'Idle', yaw = 0, text = '', instant = false, seat = null, jog = false } = {}) {
    if (actor.controlledByPlayer) return;
    actor.goalAction = action;
    actor.goalYaw = yaw;
    actor.activityText = text || actor.activityText;
    actor.meta.subtitle = actor.activityText;
    actor.targetSeat = seat || null;
    actor.isJogging = !!jog;
    actor.jogActive = false;
    actor.jogOnTrack = false;
    actor.jogPending = false;
    actor.basketballCourt = null;
    actor.basketballSlot = -1;
    actor.strollZone = null;
    actor.strollTimer = 0;
    actor.bestGoalDist = Infinity;
    actor.noProgressTime = 0;
    actor.stuckTime = 0;

    const safe = resolveWalkCollision(tx, tz, actor.era, true, { exemptSeatId: seat?.id || null });
    if (instant) {
      actor.path = [];
      actor.velX = 0;
      actor.velZ = 0;
      actor.rig.root.position.set(safe.x, sampleGroundFast(safe.x, safe.z, actor.era).y, safe.z);
      actor.rig.root.rotation.y = yaw;
      actor.state = action.toLowerCase();
      actor.rig.contactShadow.visible = action !== 'Sit';
      actor.rig.playAction(action, { startAt: actor.seed * 0.37 });
    } else {
      const cur = actor.rig.root.position;
      const rawWps = findSparsePath(cur.x, cur.z, safe.x, safe.z, actor.era, { ignoreGateLock: true });
      actor.path = smoothWaypoints(rawWps, actor.era, true);
      actor.state = jog ? 'jogging' : 'walking';
      actor.rig.contactShadow.visible = true;
    }
  }

  function assignTrackRunner(actor, runnerIdx, totalRunners, snapThis, text) {
    const laneChoices = [0.65, 1.85, 3.05, 4.25];
    const laneIdx = laneChoices[runnerIdx % laneChoices.length];
    const perim = getTrackLanePerimeter(laneIdx);
    const startArc = ((runnerIdx / Math.max(1, totalRunners)) * perim + (runnerIdx % 2) * 3.1) % perim;
    const pt = sampleTrackLane(startArc, laneIdx);
    assignActorTarget(actor, pt.x, pt.z, {
      action: 'Jog',
      yaw: pt.yaw,
      text,
      instant: snapThis,
      jog: true,
    });
    actor.trackLane = laneIdx;
    actor.curTrackLane = laneIdx;
    actor.trackArc = startArc;
    actor.trackSpeed = 2.45 + (runnerIdx % 4) * 0.16;
    actor.jogActive = true;
    actor.jogLoop = runnerIdx;
    actor.jogOnTrack = snapThis;
    actor.jogPending = !snapThis;
  }

  function applyScheduleEvent(snap, { instant = false, onlyEra = null } = {}) {
    lastEventSnap = snap;
    applyQualityBudget();

    const ev = snap.eventId;
    const preDis = snap.preDismissal;

    for (const actor of actors) {
      if (onlyEra && actor.era !== onlyEra) continue;
      if (actor.controlledByPlayer) continue;
      const idx = actor.priority;

      // On instant jump, snap 72% immediately into steady-state & let 28% actively walk into place so scene feels alive!
      const snapThis = instant && (idx % 10 < 7);

      if (actor.era === 'modern') {
        if (actor.role === 'guard') {
          const gx = idx === 0 ? -4.2 : 4.2;
          const gz = snap.gateOpen ? 49.2 : 47.0;
          assignActorTarget(actor, gx, gz, {
            action: snap.gateOpen ? 'Wave' : 'Idle',
            yaw: 0,
            text: snap.gateOpen ? '南校门护学岗引导交通' : '南门值班室值守',
            instant: true,
          });
          continue;
        }

        if (actor.role === 'parent') {
          const slot = EBIKE_PARKING_SLOTS[actor.slotIndex % EBIKE_PARKING_SLOTS.length];
          const px = slot[0] + (slot[0] < 0 ? 1.05 : -1.05);
          const pz = slot[1] - 0.85;
          const yawToGate = Math.atan2(-px, 48.0 - pz);
          if (ev === 'dismissal' && !instant && idx % 3 === 0) {
            assignActorTarget(actor, px * 0.65, 50.8 + (idx % 3) * 0.9, {
              action: 'Wave',
              yaw: yawToGate,
              text: '南门外挥手迎接放学孩子',
              instant: false,
            });
          } else {
            assignActorTarget(actor, px, pz, {
              action: ev === 'dismissal' || preDis ? 'Wave' : 'Idle',
              yaw: yawToGate,
              text: ev === 'dismissal' ? '电动车旁挥手接娃回家' : '干将东路护学区等候孩子',
              instant: true,
            });
          }
          continue;
        }

        if (actor.role === 'teacher') {
          const pod = PODIUMS.modern.find((p) => p.id === actor.podiumId) || PODIUMS.modern[0];
          if (ev === 'in_class') {
            if (actor.room === 'gate') {
              assignActorTarget(actor, 3.4, 47.0, {
                action: 'Idle',
                yaw: Math.PI,
                text: '南校门值班室安全值守中',
                instant: snapThis,
              });
            } else if (actor.room === 'sports') {
              assignActorTarget(actor, -73.0, -51.2, {
                action: 'Idle',
                yaw: Math.PI / 2,
                text: '行健体育室 · 器材整理与体测教研中',
                instant: snapThis,
              });
            } else if (actor.room === 'principal_admin') {
              const pSeat = pod.seatId ? INTERACTIVE_SEATS.modern.find((s) => s.id === pod.seatId) : null;
              assignActorTarget(actor, pSeat ? pSeat.x : pod.x, pSeat ? pSeat.z : pod.z, {
                action: pSeat ? 'Sit' : 'Idle',
                yaw: pSeat ? pSeat.yaw : pod.yaw,
                text: '启智行政楼校长室 · 统筹校务与教研',
                instant: snapThis,
                seat: pSeat || null,
              });
            } else if (actor.room === 'teacher_offices' || actor.room === 'g6_office_2f') {
              const oSeat = pod.seatId ? INTERACTIVE_SEATS.modern.find((s) => s.id === pod.seatId) : null;
              assignActorTarget(actor, oSeat ? oSeat.x : pod.x, oSeat ? oSeat.z : pod.z, {
                action: oSeat ? 'Sit' : 'Idle',
                yaw: oSeat ? oSeat.yaw : pod.yaw,
                text: `${pod.label} · 备课与批改作业中`,
                instant: snapThis,
                seat: oSeat || null,
              });
            } else {
              assignActorTarget(actor, pod.x, pod.z, {
                action: 'Lecture',
                yaw: pod.yaw,
                text: `${pod.label} · 正式授课中`,
                instant: snapThis,
              });
            }
          } else if (ev === 'calisthenics') {
            if (actor.room === 'sports') {
              assignActorTarget(actor, -46.5, -71.0, { action: 'Calisthenics', yaw: 0, text: '操场北端领操台带领全校广播体操', instant: snapThis });
            } else {
              assignActorTarget(actor, -34.5, -45.0 + (idx % 6) * 3.6, { action: 'Idle', yaw: -Math.PI / 2, text: actor.id === 'mod_t_jin' ? '金校长巡视全校阳光课间操' : '西侧行健操场课间操督导', instant: snapThis });
            }
          } else if (ev === 'flag_raising') {
            if (actor.id === 'mod_t_jin') {
              assignActorTarget(actor, -46.5, -63.5, { action: 'Lecture', yaw: 0, text: '金校长于操场北端升旗台国旗下讲话', instant: snapThis });
            } else {
              assignActorTarget(actor, -54.0 + idx * 3.0, -61.5, { action: 'Idle', yaw: 0, text: '北端升旗台前肃立观礼', instant: snapThis });
            }
          } else if (ev === 'ginkgo_sketch') {
            if (actor.room === 'museum' || actor.room === 'changyuan') {
              assignActorTarget(actor, actor.room === 'changyuan' ? -18.0 : 0.0, actor.room === 'changyuan' ? -15.0 : -13.2, { action: 'Lecture', yaw: 0, text: '银杏庭院户外写生微课指导', instant: snapThis });
            } else {
              assignActorTarget(actor, (idx % 2 === 0 ? -15.5 : 22.0), -16.5, { action: 'Talk', yaw: idx % 2 === 0 ? -0.8 : 0.8, text: '指导学生描绘百年银杏林带', instant: snapThis });
            }
          } else if (ev === 'rainy_indoor_break') {
            if (actor.room === 'sports') {
              assignActorTarget(actor, -33.0, 36.6, { action: 'Calisthenics', yaw: 0, text: '长元学斋室内课间操指导', instant: snapThis });
            } else {
              assignActorTarget(actor, pod.x, pod.z, { action: 'Talk', yaw: pod.yaw, text: `${pod.label} · 雨天室内课间交流`, instant: snapThis });
            }
          } else if (ev === 'weekend_heritage_tour') {
            if (actor.room === 'museum') {
              assignActorTarget(actor, 0.0, -27.0, { action: 'Lecture', yaw: 0, text: '周末校史馆公益导览讲解', instant: snapThis });
            } else {
              assignActorTarget(actor, (idx - 2) * 3.5, 22.0, { action: 'Talk', yaw: 0.4, text: '周末古城文化研学接待', instant: snapThis });
            }
          } else if (ev === 'dismissal' || ev === 'morning_arrival') {
            if (actor.room === 'gate' || idx === 4 || idx === 5) {
              const gx = idx === 4 ? 3.2 : -3.2;
              assignActorTarget(actor, gx, 49.4, {
                action: 'Wave',
                yaw: 0,
                text: '南校门护学岗引导师生家长',
                instant: snapThis,
              });
            } else {
              assignActorTarget(actor, (idx - 2) * 2.4, 34.0 + idx * 2.2, {
                action: 'Idle',
                yaw: 0,
                text: ev === 'dismissal' ? '护送路队前往南校门' : '棂星广场迎接学生入校',
                instant: snapThis,
              });
            }
          } else if (ev === 'recess' || ev === 'winter_run') {
            if (actor.room === 'sports') {
              assignActorTarget(actor, -64.5, -34.0, { action: 'Lecture', yaw: Math.PI / 2, text: ev === 'winter_run' ? '200m跑道冬季阳光长跑指导' : '四连片篮球场与跑道体育课指导', instant: snapThis });
            } else if (actor.room === 'museum') {
              assignActorTarget(actor, 0.0, -13.2, { action: 'Lecture', yaw: 0, text: '大成殿月台古城微课', instant: snapThis });
            } else {
              assignActorTarget(actor, (idx - 2) * 5.0, 29.0, { action: 'Talk', yaw: 0.4, text: '大课间庭院巡视交流', instant: snapThis });
            }
          } else if (ev === 'night_quiet') {
            if (actor.room === 'gate' || actor.room === 'library') {
              assignActorTarget(actor, pod.x, pod.z, { action: 'Idle', yaw: pod.yaw, text: actor.room === 'gate' ? '南门晚间值守' : '书院晚间备课', instant: true });
            } else {
              actor.rig.root.visible = false;
            }
          } else {
            // Lunch / noon office hours: Teacher Wang sits cleanly at her 2F Grade 6 Office desk!
            if (actor.id === 'mod_t_wang_yuwen') {
              const wSeat = INTERACTIVE_SEATS.modern.find((s) => s.id === 'seat_g6_wang');
              assignActorTarget(actor, wSeat ? wSeat.x : 67.49, wSeat ? wSeat.z : -41.52, {
                action: wSeat ? 'Sit' : 'Idle',
                yaw: 0,
                text: '润德楼2F办公室 · 午间批改六(5)班语文作业',
                instant: snapThis,
                seat: wSeat || null,
              });
            } else if (pod.seatId) {
              const oSeat = INTERACTIVE_SEATS.modern.find((s) => s.id === pod.seatId);
              assignActorTarget(actor, oSeat ? oSeat.x : pod.x, oSeat ? oSeat.z : pod.z, {
                action: oSeat ? 'Sit' : 'Idle',
                yaw: oSeat ? oSeat.yaw : pod.yaw,
                text: `${pod.label} · 午间答疑`,
                instant: snapThis,
                seat: oSeat || null,
              });
            } else {
              assignActorTarget(actor, pod.x, pod.z, { action: 'Idle', yaw: pod.yaw, text: `${pod.label} · 午间答疑`, instant: snapThis });
            }
          }
          continue;
        }

        // Modern Students
        const mySeat = INTERACTIVE_SEATS.modern.find((s) => s.id === actor.seatId);
        if (ev === 'in_class') {
          if (mySeat) {
            if (!snapThis && instant) {
              const doorX = mySeat.room === 'changyuan' ? -33.0 : mySeat.room === 'classroom' ? 61.4 : mySeat.room === 'library' ? 48.0 : 0.0;
              const doorZ = mySeat.room === 'changyuan' ? 33.4 : mySeat.room === 'classroom' ? -35.2 : mySeat.room === 'museum' ? -15.5 : -13.0;
              actor.rig.root.position.set(doorX, sampleGroundFast(doorX, doorZ, 'modern').y, doorZ);
            }
            assignActorTarget(actor, mySeat.x, mySeat.z, {
              action: idx % 5 === 0 ? 'SitRaiseHand' : 'Sit',
              yaw: mySeat.yaw,
              text: `${mySeat.label} · 专心听讲中`,
              instant: snapThis,
              seat: mySeat,
            });
          } else {
            // Remaining students attend classes in 11号楼 & North Main Hall (clear of basement stair at -23.5,-88.0!)
            const col = idx % 4;
            const isNorthHall = idx % 3 === 0;
            const ix = isNorthHall ? (-17.5 + col * 3.8) : (51.0 + col * 4.8);
            const iz = isNorthHall ? -88.5 : -54.2;
            assignActorTarget(actor, ix, iz, { action: 'Idle', yaw: Math.PI, text: isNorthHall ? '正北启智主楼 · 课堂学习中' : '东区11号楼 · 上课中', instant: snapThis });
          }
        } else if (ev === 'calisthenics') {
          if (idx < CALISTHENICS_FORMATION.length) {
            const f = CALISTHENICS_FORMATION[idx];
            assignActorTarget(actor, f.x, f.z, {
              action: 'Calisthenics',
              yaw: f.yaw,
              text: '西侧四连片篮球场 · 广播体操方阵',
              instant: snapThis,
            });
          } else if (idx < 34) {
            const k = idx - CALISTHENICS_FORMATION.length;
            const bx = -41.5 + (k % 2) * 3.0;
            const bz = -48.5 + Math.floor(k / 2) * 5.6;
            assignActorTarget(actor, bx, bz, { action: 'Calisthenics', yaw: -Math.PI / 2, text: '西侧操场队列齐做广播体操', instant: snapThis });
          } else {
            const gz = -18.0 - (idx - 34) * 5.2;
            assignActorTarget(actor, -34.0, gz, { action: 'Talk', yaw: -Math.PI / 2, text: '操场东侧跑道热身准备', instant: snapThis });
          }
        } else if (ev === 'flag_raising') {
          if (idx < FLAG_RAISING_FORMATION.length) {
            const f = FLAG_RAISING_FORMATION[idx];
            assignActorTarget(actor, f.x, f.z, {
              action: 'Idle',
              yaw: f.yaw,
              text: '升旗仪式 · 行注目礼',
              instant: snapThis,
            });
          } else {
            const k = idx - FLAG_RAISING_FORMATION.length;
            assignActorTarget(actor, -45.5 + (k % 3) * 2.8, -46.5 + Math.floor(k / 3) * 4.6, {
              action: 'Idle',
              yaw: Math.PI,
              text: '升旗仪式 · 整齐列队肃立',
              instant: snapThis,
            });
          }
        } else if (ev === 'ginkgo_sketch') {
          if (idx < 14) {
            const gx = (idx % 2 === 0 ? -16.5 : 22.5) + ((idx % 4) - 1.5) * 1.4;
            const gz = -26.0 + (idx % 7) * 5.6;
            assignActorTarget(actor, gx, gz, { action: idx % 3 === 0 ? 'Talk' : 'Idle', yaw: idx % 2 === 0 ? -0.9 : 0.9, text: '东侧80m古银杏林带 · 现场写生', instant: snapThis });
          } else if (idx < 26) {
            const k = idx - 14;
            assignActorTarget(actor, -5.0 + (k % 4) * 3.2, -9.2 + Math.floor(k / 4) * 1.6, { action: 'Idle', yaw: Math.PI, text: '大成殿月台 · 临摹古建飞檐', instant: snapThis });
          } else {
            assignActorTarget(actor, -11.5 + (idx % 6) * 4.5, -58.0 - (idx % 3) * 4.2, { action: 'Talk', yaw: 0.2, text: '殿后52m文保广场写生交流', instant: snapThis });
          }
        } else if (ev === 'winter_run') {
          if (idx < 18) {
            assignTrackRunner(actor, idx, 18, snapThis, '冬季阳光跑 · 200m红跑道耐力长跑');
          } else {
            const k = idx - 18;
            const c = BASKETBALL_COURTS[k % 4];
            const col = Math.floor(k / 4) % 3;
            const row = Math.floor(k / 12);
            const wx = c.cx - 2.6 + col * 2.6;
            const wz = c.cz - 2.4 + row * 4.8;
            assignActorTarget(actor, wx, wz, {
              action: 'Calisthenics',
              yaw: -Math.PI / 2,
              text: '篮球场内场热身拉伸操',
              instant: snapThis,
            });
          }
        } else if (ev === 'rainy_indoor_break') {
          if (mySeat && idx < 24) {
            assignActorTarget(actor, mySeat.x, mySeat.z, {
              action: idx % 4 === 0 ? 'SitRaiseHand' : 'Sit',
              yaw: mySeat.yaw,
              text: `${mySeat.label} · 雨天室内眼保健操与阅读`,
              instant: snapThis,
              seat: mySeat,
            });
          } else {
            const isEast = idx % 2 === 0;
            const cx = isEast ? 29.2 : (-38.0 + (idx % 5) * 2.5);
            const cz = isEast ? (-20.5 + (idx % 8) * 2.2) : 33.4;
            assignActorTarget(actor, cx, cz, {
              action: 'Talk',
              yaw: isEast ? -Math.PI / 2 : 0,
              text: isEast ? '东翼风雨连廊 · 听雨读书交流' : '长元学斋中庭檐廊 · 室内课间活动',
              instant: snapThis,
            });
          }
        } else if (ev === 'weekend_heritage_tour') {
          if (idx < 14) {
            const isL = idx % 2 === 0;
            assignActorTarget(actor, isL ? -3.4 : 3.4, -20.5 - (idx % 4) * 1.9, {
              action: idx % 3 === 0 ? 'Talk' : 'Idle',
              yaw: isL ? -0.6 : 0.6,
              text: '周末文化开放日 · 校史馆参观研学',
              instant: snapThis,
            });
          } else if (idx < 24 && mySeat) {
            assignActorTarget(actor, mySeat.x, mySeat.z, { action: 'Sit', yaw: mySeat.yaw, text: `${mySeat.label} · 周末社团研学`, instant: snapThis, seat: mySeat });
          } else {
            actor.rig.root.visible = false;
          }
        } else if (ev === 'dismissal') {
          const slot = EBIKE_PARKING_SLOTS[idx % EBIKE_PARKING_SLOTS.length];
          const gx = slot[0] + (slot[0] < 0 ? 1.65 : -1.65);
          const gz = slot[1] - 0.55;
          if (instant && !snapThis) {
            const prog = (idx % 6) / 5;
            const mx = (idx % 2 === 0 ? 0.65 : -0.65) + (prog > 0.5 ? (idx % 5 - 2) * 1.2 : 0);
            const mz = 15.0 + prog * 34.0;
            actor.rig.root.position.set(mx, sampleGroundFast(mx, mz, 'modern').y, mz);
          }
          assignActorTarget(actor, gx, gz, {
            action: idx % 3 === 0 ? 'Wave' : 'Talk',
            yaw: Math.atan2(slot[0] - gx, slot[1] - gz),
            text: '放学走出南门与家长汇合回家',
            instant: snapThis && idx < 22,
          });
        } else if (ev === 'morning_arrival') {
          const destX = mySeat ? mySeat.x : (idx % 2 === 0 ? -33.5 : 35.5);
          const destZ = mySeat ? mySeat.z : -14.0;
          if (instant && !snapThis) {
            const mx = (idx % 5 - 2) * 1.3;
            const mz = 53.0 - (idx % 7) * 5.2;
            actor.rig.root.position.set(mx, sampleGroundFast(mx, mz, 'modern').y, mz);
          }
          assignActorTarget(actor, destX, destZ, {
            action: mySeat ? 'Sit' : 'Idle',
            yaw: mySeat ? mySeat.yaw : 0,
            text: '清晨跨过泮桥步行前往教学楼',
            instant: snapThis && idx < 16,
            seat: mySeat,
          });
        } else if (ev === 'recess') {
          if (idx < 8) {
            assignTrackRunner(actor, idx, 8, snapThis, '西侧200m红跑道大课间慢跑');
          } else if (idx < 20) {
            // 12 players across all 4 regulation outdoor basketball courts (3 per court: handler, wing, defender)!
            const k = idx - 8;
            const courtIdx = k % 4;
            const slot = Math.floor(k / 4); // 0=handler, 1=wing, 2=defender
            const court = BASKETBALL_COURTS[courtIdx];
            const offsets = [
              [-1.4, 2.2],
              [2.6, -1.8],
              [0.0, -3.6],
            ];
            const [ox, oz] = offsets[slot];
            const bx = court.cx + ox;
            const bz = court.cz + oz;
            assignActorTarget(actor, bx, bz, {
              action: 'Idle',
              yaw: Math.atan2(court.cx - bx, court.cz - bz),
              text: '西侧四连片篮球场分组对抗',
              instant: snapThis,
            });
            actor.basketballCourt = courtIdx;
            actor.basketballSlot = slot;
          } else if (idx < 28) {
            const k = idx - 20;
            const col = k % 4;
            const row = Math.floor(k / 4);
            const yx = -4.2 + col * 2.8;
            const yz = -9.2 + row * 1.45;
            assignActorTarget(actor, yx, yz, {
              action: k % 3 === 0 ? 'RaiseHand' : 'Idle',
              yaw: Math.atan2(-yx, -13.2 - yz),
              text: '大成殿月台户外古城微课',
              instant: snapThis,
            });
          } else {
            // Paired social clusters in Courtyard & North Plaza + periodic scenic strolling
            const k = idx - 28;
            const pairIdx = Math.floor(k / 2);
            const isPartnerB = k % 2 === 1;
            const isNorthPlaza = pairIdx % 2 === 0;
            const anchorX = isNorthPlaza
              ? (-10.0 + (pairIdx % 4) * 6.5)
              : (pairIdx % 4 === 1 ? -14.2 : 14.2);
            const anchorZ = isNorthPlaza
              ? (-60.5 - Math.floor(pairIdx / 4) * 5.4)
              : (26.5 - (pairIdx % 4) * 6.4);
            const sep = 0.72;
            const gx = anchorX + (isPartnerB ? sep : -sep);
            const gz = anchorZ + (isPartnerB ? 0.18 : -0.18);
            const yaw = Math.atan2(anchorX - gx, anchorZ - gz);
            assignActorTarget(actor, gx, gz, {
              action: isPartnerB ? 'Idle' : 'Talk',
              yaw,
              text: isNorthPlaza ? '殿后52m开阔广场课间交流' : '银杏庭院课间结伴交流',
              instant: snapThis,
            });
            if (k % 4 === 0) {
              actor.strollZone = isNorthPlaza ? 'north_plaza' : 'courtyard';
              actor.strollTimer = 14.0 + (k % 5) * 3.5;
            }
          }
        } else if (ev === 'night_quiet') {
          if (idx < 4 && mySeat && mySeat.room === 'library') {
            assignActorTarget(actor, mySeat.x, mySeat.z, { action: 'Sit', yaw: mySeat.yaw, text: '平江书院晚间自主阅读', instant: true, seat: mySeat });
          } else {
            actor.rig.root.visible = false;
          }
        } else {
          if (mySeat && idx < 22) {
            assignActorTarget(actor, mySeat.x, mySeat.z, {
              action: 'Sit',
              yaw: mySeat.yaw,
              text: preDis ? `${mySeat.label} · 整理书包准备放学` : `${mySeat.label} · 午间静心阅读`,
              instant: snapThis,
              seat: mySeat,
            });
          } else {
            const gx = (idx % 2 === 0 ? -14.5 : 14.5) + ((idx % 5) - 2) * 1.5;
            const gz = 30.0 - (idx % 7) * 6.0;
            assignActorTarget(actor, gx, gz, {
              action: 'Talk',
              yaw: idx * 0.7,
              text: preDis ? '放学前夕庭院集结整队' : '银杏庭院午间漫步',
              instant: snapThis,
            });
          }
        }
      } else {
        // ANCIENT ERA (Ming Jiajing 1541 Changzhou County School)
        if (actor.role === 'teacher') {
          const pod = PODIUMS.ancient.find((p) => p.id === actor.podiumId) || PODIUMS.ancient[0];
          if (ev === 'dismissal') {
            assignActorTarget(actor, (idx - 2) * 3.0, 32.0, { action: 'Bow', yaw: 0, text: '棂星门内送别散学生员', instant: snapThis });
          } else {
            assignActorTarget(actor, pod.x, pod.z, {
              action: ev === 'recess' && pod.id === 'pod_xianshimiao' ? 'Bow' : 'Lecture',
              yaw: pod.yaw,
              text: `${pod.label} · 讲学授经`,
              instant: snapThis,
            });
          }
          continue;
        }

        const mySeat = INTERACTIVE_SEATS.ancient.find((s) => s.id === actor.seatId);
        if (ev === 'in_class') {
          // Mingluntang full lecture + Xianshimiao quiet study
          if (mySeat) {
            assignActorTarget(actor, mySeat.x, mySeat.z, {
              action: 'Sit',
              yaw: mySeat.yaw,
              text: `${mySeat.label} · 听韩训导会讲`,
              instant: snapThis,
              seat: mySeat,
            });
          } else {
            // Scholars listening inside Mingluntang aisles & East/West Cloister corridors!
            const inEast = idx % 2 === 0;
            const cx = inEast ? 25.0 : -25.0;
            const cz = -23.0 + (idx % 9) * 2.1;
            assignActorTarget(actor, cx, cz, {
              action: 'Idle',
              yaw: inEast ? -Math.PI / 2 : Math.PI / 2,
              text: inEast ? '东庑廊下研读经典' : '西庑廊下诵读经义',
              instant: snapThis,
            });
          }
        } else if (ev === 'recess') {
          // Midday Shidian Ritual in Xianshimiao & Yuetai (cleanly spaced away from (0, -10.2) burner!)
          if (idx < 10) {
            const col = idx % 5;
            const row = Math.floor(idx / 5);
            const sx = -4.2 + col * 2.1;
            const sz = -23.8 + row * 1.9;
            assignActorTarget(actor, sx, sz, { action: 'Bow', yaw: Math.PI, text: '先师庙内肃行释奠礼', instant: snapThis });
          } else if (idx < 22) {
            // Flanking Yuetai rows leaving wide 2.4m clear corridor around (0, -10.2) incense burner!
            const k = idx - 10;
            const side = k % 2 === 0 ? -1 : 1;
            const col = Math.floor(k / 2) % 3;
            const row = Math.floor(k / 6);
            const yx = side * (2.6 + col * 1.8);
            const yz = -9.4 + row * 1.65;
            assignActorTarget(actor, yx, yz, { action: 'Bow', yaw: Math.atan2(-yx, -13.2 - yz), text: '大成殿月台肃立行礼', instant: snapThis });
          } else {
            const inEast = idx % 2 === 0;
            assignActorTarget(actor, inEast ? 25.0 : -25.0, -21.0 + (idx % 7) * 2.4, {
              action: 'Idle',
              yaw: inEast ? -Math.PI / 2 : Math.PI / 2,
              text: '东西庑廊下候礼论学',
              instant: snapThis,
            });
          }
        } else if (ev === 'dismissal') {
          // Scholars exiting through Lingxing Gate to Xinxueqian Street (z=54..61)
          const tx = ((idx % 9) - 4) * 4.2;
          const tz = 55.0 + (idx % 3) * 2.2;
          if (instant && !snapThis) {
            const mz = 16.0 + (idx % 6) * 6.5;
            actor.rig.root.position.set((idx % 2 === 0 ? 0.65 : -0.65), sampleGroundFast(0, mz, 'ancient').y, mz);
          }
          assignActorTarget(actor, tx, tz, { action: 'Bow', yaw: 0, text: '申末散学步出棂星门归家', instant: snapThis && idx < 20 });
        } else if (ev === 'morning_arrival') {
          const tx = mySeat ? mySeat.x : (idx % 2 === 0 ? 25.0 : -25.0);
          const tz = mySeat ? mySeat.z : -15.0;
          if (instant && !snapThis) {
            const mz = 50.0 - (idx % 7) * 5.2;
            actor.rig.root.position.set(idx % 2 === 0 ? -11.0 : 11.0, 0.02, mz);
          }
          assignActorTarget(actor, tx, tz, { action: mySeat ? 'Sit' : 'Idle', yaw: mySeat ? mySeat.yaw : 0, text: '辰时跨过泮桥入泮求学', instant: snapThis && idx < 16, seat: mySeat });
        } else if (ev === 'night_quiet') {
          if (idx < 4 && mySeat) {
            assignActorTarget(actor, mySeat.x, mySeat.z, { action: 'Sit', yaw: mySeat.yaw, text: '明伦堂挑灯夜读', instant: true, seat: mySeat });
          } else {
            actor.rig.root.visible = false;
          }
        } else {
          // noon_study
          if (mySeat && idx < 16) {
            assignActorTarget(actor, mySeat.x, mySeat.z, { action: 'Sit', yaw: mySeat.yaw, text: `${mySeat.label} · 静读经典`, instant: snapThis, seat: mySeat });
          } else {
            const inEast = idx % 2 === 0;
            assignActorTarget(actor, inEast ? 25.0 : -25.0, -21.0 + (idx % 7) * 2.4, {
              action: 'Idle',
              yaw: inEast ? -Math.PI / 2 : Math.PI / 2,
              text: '东西庑廊下与银杏庭院切磋',
              instant: snapThis,
            });
          }
        }
      }
    }
  }

  // Load initial era immediately unless caller defers character streaming until after first paint!
  if (!deferInitialLoad) {
    await ensureEraLoaded(initialEra);
  }
  eraGroups.modern.visible = initialEra === 'modern';
  eraGroups.ancient.visible = initialEra === 'ancient';

  return {
    interactableMeshes,
    ensureEraLoaded,
    startBackgroundLoad() {
      return ensureEraLoaded(currentEra, true);
    },
    async setEra(era) {
      currentEra = era;
      if (inactiveDisposeTimer) {
        clearTimeout(inactiveDisposeTimer);
        inactiveDisposeTimer = null;
      }
      if (!eraSpawned[era]) {
        await ensureEraLoaded(era, true);
      }
      eraGroups.modern.visible = era === 'modern';
      eraGroups.ancient.visible = era === 'ancient';
      if (allowInactiveDispose) {
        const staleEra = era === 'ancient' ? 'modern' : 'ancient';
        inactiveDisposeTimer = setTimeout(() => disposeInactiveEraActors(staleEra), 45000);
      }
    },
    setQualityBudget(maxActors, farThrottle, lod1Distance = 20, disposeInactive = false) {
      maxActorsBudget = maxActors;
      farThrottleEnabled = farThrottle;
      lod1DistSq = lod1Distance * lod1Distance;
      allowInactiveDispose = !!disposeInactive;
      applyQualityBudget();
    },
    setWeather(nextWeather) {
      if (nextWeather) weatherState = { ...weatherState, ...nextWeather };
    },
    applyScheduleEvent,
    getActors(era = currentEra) {
      return actors.filter((a) => a.era === era && a.budgetVisible);
    },
    getRoster(era = currentEra) {
      // Returns teachers & students first for Takeover Roster UI
      return actors
        .filter((a) => a.era === era && (a.role === 'teacher' || a.role === 'student'))
        .map((a) => ({
          id: a.id,
          name: a.name,
          role: a.role,
          title: a.title,
          activity: a.activityText,
          spaceName: getSpaceAt(a.rig.root.position.x, a.rig.root.position.z, era)?.shortName || '校园中轴',
          controlled: a.controlledByPlayer,
        }));
    },
    getActorById(id) {
      return actors.find((a) => a.id === id) || null;
    },
    takeoverActor(actorId) {
      if (controlledActorId) {
        const prev = actors.find((a) => a.id === controlledActorId);
        if (prev) {
          prev.controlledByPlayer = false;
          prev.rig.setHeadHidden(false);
          if (lastEventSnap) applyScheduleEvent(lastEventSnap, { instant: false, onlyEra: prev.era });
        }
      }
      const next = actors.find((a) => a.id === actorId);
      if (!next) {
        controlledActorId = null;
        return null;
      }
      next.controlledByPlayer = true;
      next.path = [];
      next.velX = 0;
      next.velZ = 0;
      next.jogActive = false;
      next.rig.root.visible = true;
      controlledActorId = next.id;
      return next;
    },
    releaseTakeover() {
      if (!controlledActorId) return;
      const prev = actors.find((a) => a.id === controlledActorId);
      if (prev) {
        prev.controlledByPlayer = false;
        prev.rig.setHeadHidden(false);
        if (lastEventSnap) applyScheduleEvent(lastEventSnap, { instant: false, onlyEra: prev.era });
      }
      controlledActorId = null;
    },
    getControlledActor() {
      return controlledActorId ? actors.find((a) => a.id === controlledActorId) || null : null;
    },
    triggerTeacherLecture(room, elapsed) {
      lectureBoostRoom = room;
      lectureBoostUntil = elapsed + 10.0;
      for (const a of actors) {
        if (a.era === currentEra && a.role === 'student' && !a.controlledByPlayer && a.room === room) {
          if (a.priority % 2 === 0) {
            const isSeated = a.state === 'sit' || a.goalAction === 'Sit' || !!a.seatId;
            a.rig.playAction(isSeated ? 'SitRaiseHand' : 'RaiseHand', { timeScale: 1.0, fade: 0.25 });
            a.activityText = '认真听讲并举手互动！';
            a.meta.subtitle = a.activityText;
          }
        }
      }
    },
    getNearbyDialogueHints(cameraPos) {
      if (!cameraPos) return [];
      const ev = lastEventSnap?.eventId || 'noon_study';
      const rainy = isRainyWeather();
      const hints = [];
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.era !== currentEra || !a.rig.root.visible || a.controlledByPlayer) continue;
        const pos = a.rig.root.position;
        const d = Math.hypot(pos.x - cameraPos.x, pos.z - cameraPos.z);
        if (d < 2.2 || d > 11.0) continue;
        // Deterministic periodic chatter window so bubbles gently rotate every ~9s
        const phase = Math.floor(performance.now() / 4500) + a.priority;
        if (phase % 5 !== 0) continue;

        let line = a.activityText;
        if (rainy && !isPositionIndoor(pos.x, pos.z, currentEra)) {
          line = currentEra === 'ancient' ? '烟雨姑苏，撑油纸伞徐步入堂。' : '下雨啦，撑好雨伞走风雨连廊~';
        } else if (ev === 'calisthenics') {
          line = '一二三四，五六七八！阳光广播体操真精神！';
        } else if (ev === 'dismissal' && a.role === 'parent') {
          line = '车停在护学区啦，孩子出来就能看见！';
        } else if (ev === 'dismissal' && a.role === 'student') {
          line = '放学啦！走出南校门和爸爸妈妈回家~';
        } else if (ev === 'in_class' && a.role === 'teacher') {
          line = currentEra === 'ancient' ? '诸生且听讲《四书》义理！' : '请同学们结合大成殿历史思考今天课题。';
        }
        hints.push({
          id: a.id,
          name: a.name,
          line,
          x: pos.x,
          y: pos.y + (a.eyeHeight || 1.5) + 0.42,
          z: pos.z,
          dist: d,
        });
      }
      hints.sort((u, v) => u.dist - v.dist);
      return hints.slice(0, 2);
    },
    update(dt, elapsed, cameraOrPos) {
      frameCounter += 1;
      const isCamera = !!(cameraOrPos && cameraOrPos.isCamera);
      const cameraPos = isCamera ? cameraOrPos.position : cameraOrPos;
      if (isCamera) {
        projScreenMatrix.multiplyMatrices(cameraOrPos.projectionMatrix, cameraOrPos.matrixWorldInverse);
        viewFrustum.setFromProjectionMatrix(projScreenMatrix);
      }
      const highAerial = cameraPos ? cameraPos.y > 14.0 : false;
      const rainy = isRainyWeather();
      const activeList = [];
      const collidablePool = [];
      let anyMoverCount = 0;

      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.era !== currentEra) continue;
        if (!a.budgetVisible) {
          a.rig.root.visible = false;
          continue;
        }
        if (a.controlledByPlayer) {
          a.rig.root.visible = true;
          a.rig.setLodLevel(0);
          collidablePool.push(a);
          anyMoverCount += 1;
          continue;
        }

        let occludedIndoor = false;
        if (cameraPos) {
          const px = a.rig.root.position.x;
          const pz = a.rig.root.position.z;
          let cx = 0;
          let cz = 0;
          let rad = 0;
          if (Math.abs(px) <= 13.8 && pz <= -18.2 && pz >= -30.5) {
            cx = 0; cz = -23.5; rad = 34;
          } else if (a.era === 'modern' && px >= 30.8 && px <= 41.6 && pz <= 3.0 && pz >= -25.0) {
            cx = 36.0; cz = -11.0; rad = 34;
          } else if (a.era === 'modern' && px >= -45.0 && px <= -21.0 && pz >= 34.6 && pz <= 44.5) {
            cx = -33.0; cz = 39.5; rad = 34;
          } else if (a.era === 'ancient' && Math.abs(px) <= 10.5 && pz <= -44.2 && pz >= -53.2) {
            cx = 0; cz = -48.5; rad = 30;
          }
          if (rad > 0 && (highAerial || Math.hypot(cameraPos.x - cx, cameraPos.z - cz) > rad)) {
            occludedIndoor = true;
          }
        }
        a.rig.root.visible = !occludedIndoor;
        if (a.path.length > 0 || a.jogActive) anyMoverCount += 1;
        activeList.push(a);
        collidablePool.push(a);
      }

      const controlled = controlledActorId ? actors.find((x) => x.id === controlledActorId) : null;
      const evId = lastEventSnap?.eventId;
      const safeDt = Math.max(0.004, dt);

      // 0. Update 4-court 3D Basketball Scrimmage mini-theater (modern recess only!)
      const bballActiveIds = new Set();
      const showBasketball = currentEra === 'modern' && evId === 'recess';
      for (let ci = 0; ci < basketballGames.length; ci++) {
        const g = basketballGames[ci];
        g.mesh.visible = showBasketball;
        if (!showBasketball) continue;

        const court = g.court;
        const slots = [null, null, null];
        for (let j = 0; j < activeList.length; j++) {
          const p = activeList[j];
          if (p.basketballCourt === ci && p.basketballSlot >= 0 && p.basketballSlot < 3 && p.path.length === 0) {
            slots[p.basketballSlot] = p;
          }
        }
        const ready = slots.filter(Boolean);
        if (ready.length < 2) {
          g.mesh.position.set(court.cx, 0.145, court.cz);
          continue;
        }
        for (const p of ready) bballActiveIds.add(p.id);

        const handler = slots[g.handlerSlot] || ready[0];
        const wing = slots[g.wingSlot] || ready[1] || handler;
        const defender = slots[g.defenderSlot] || ready[2] || wing;
        const hoop = g.attackNorth ? court.hoopN : court.hoopS;
        const dirZ = g.attackNorth ? -1 : 1;
        const rimX = hoop.x;
        const rimZ = hoop.z + (g.attackNorth ? 0.42 : -0.42);

        const moveBballPlayer = (p, tx, tz, faceX, faceZ, maxSpd, isShooting = false) => {
          if (!p) return;
          const pp = p.rig.root.position;
          const clampedX = THREE.MathUtils.clamp(tx, court.minX + 0.65, court.maxX - 0.65);
          const clampedZ = THREE.MathUtils.clamp(tz, court.minZ + 1.45, court.maxZ - 1.45);
          const ddx = clampedX - pp.x;
          const ddz = clampedZ - pp.z;
          const ddist = Math.hypot(ddx, ddz);
          const prevX = pp.x;
          const prevZ = pp.z;
          if (ddist > 0.14 && !isShooting) {
            const spd = Math.min(maxSpd, ddist * 2.4);
            const av = resolveActorAvoidance(pp.x, pp.z, ddx / ddist, ddz / ddist, p.id, collidablePool, {
              minDist: 0.70,
              lookAhead: 2.2,
              selfSpeed: spd,
              goalX: clampedX,
              goalZ: clampedZ,
            });
            const stepX = pp.x + av.vx * spd * av.speedScale * dt + av.pushX * 0.35;
            const stepZ = pp.z + av.vz * spd * av.speedScale * dt + av.pushZ * 0.35;
            const nx = resolveWalkCollision(stepX, stepZ, 'modern', true);
            pp.set(nx.x, sampleGroundFast(nx.x, nx.z, 'modern').y, nx.z);
          }
          const stepDist = Math.hypot(pp.x - prevX, pp.z - prevZ);
          const actSpd = stepDist / safeDt;
          p.velX = (pp.x - prevX) / safeDt;
          p.velZ = (pp.z - prevZ) / safeDt;
          let targetYaw = Math.atan2(faceX - pp.x, faceZ - pp.z);
          if (actSpd > 0.45 && !isShooting) {
            const moveYaw = Math.atan2(pp.x - prevX, pp.z - prevZ);
            // Blend facing smoothly so defender can sidestep toward ball while movers face travel direction
            targetYaw = p === defender ? targetYaw : moveYaw;
          }
          const dy = Math.atan2(Math.sin(targetYaw - p.rig.root.rotation.y), Math.cos(targetYaw - p.rig.root.rotation.y));
          const maxTurn = 6.2 * dt;
          p.rig.root.rotation.y += THREE.MathUtils.clamp(dy, -maxTurn, maxTurn);
          if (isShooting) {
            p.rig.playAction('RaiseHand', { timeScale: 1.25, fade: 0.14 });
          } else if (actSpd > 1.35) {
            p.rig.playAction('Jog', { timeScale: THREE.MathUtils.clamp(actSpd / 2.25, 0.78, 1.35), fade: 0.16 });
          } else if (actSpd > 0.22) {
            p.rig.playAction('Walk', { timeScale: THREE.MathUtils.clamp(actSpd / 1.18, 0.72, 1.35), fade: 0.16 });
          } else {
            p.rig.playAction('Idle', { fade: 0.18 });
          }
        };

        g.timer += dt;
        const tNorm = Math.min(1, g.timer / Math.max(0.2, g.dur));

        if (g.phase === 'dribble') {
          const hTargetX = court.cx + g.side * 1.65;
          const hTargetZ = court.cz + dirZ * 4.2;
          const wTargetX = court.cx - g.side * 2.95;
          const wTargetZ = court.cz + dirZ * 5.0;
          moveBballPlayer(handler, hTargetX, hTargetZ, rimX, rimZ, 2.05, false);
          moveBballPlayer(wing, wTargetX, wTargetZ, handler.rig.root.position.x, handler.rig.root.position.z, 1.85, false);
          const hp = handler.rig.root.position;
          const dTargetX = THREE.MathUtils.lerp(hp.x, rimX, 0.36);
          const dTargetZ = THREE.MathUtils.lerp(hp.z, rimZ, 0.36);
          moveBballPlayer(defender, dTargetX, dTargetZ, hp.x, hp.z, 1.75, false);

          const hy = handler.rig.root.rotation.y;
          const dribbleBounce = Math.abs(Math.sin(elapsed * 7.4 + ci * 1.7));
          g.mesh.position.set(
            hp.x + Math.sin(hy) * 0.34 - Math.cos(hy) * 0.24,
            hp.y + 0.13 + dribbleBounce * 0.82,
            hp.z + Math.cos(hy) * 0.34 + Math.sin(hy) * 0.24
          );
          g.mesh.rotation.x += dt * 5.5;

          if (g.timer >= g.dur) {
            g.timer = 0;
            const doPass = wing !== handler && ((Math.floor(elapsed) + ci) % 3 !== 0);
            if (doPass) {
              g.phase = 'pass';
              g.dur = 0.56;
              g.startPos.copy(g.mesh.position);
              g.endPos.set(wing.rig.root.position.x, wing.rig.root.position.y + 1.08, wing.rig.root.position.z);
            } else {
              g.phase = 'shoot';
              g.dur = 1.02;
              g.startPos.set(hp.x, hp.y + 1.68, hp.z);
              g.endPos.set(rimX, 3.05, rimZ);
            }
          }
        } else if (g.phase === 'pass') {
          const hp = handler.rig.root.position;
          const wp = wing.rig.root.position;
          moveBballPlayer(handler, hp.x, hp.z, wp.x, wp.z, 0.4, false);
          moveBballPlayer(wing, wp.x, wp.z, hp.x, hp.z, 0.8, false);
          moveBballPlayer(defender, THREE.MathUtils.lerp(wp.x, rimX, 0.42), THREE.MathUtils.lerp(wp.z, rimZ, 0.42), wp.x, wp.z, 2.0, false);

          g.endPos.set(wp.x, wp.y + 1.06, wp.z);
          g.mesh.position.lerpVectors(g.startPos, g.endPos, tNorm);
          g.mesh.position.y += Math.sin(tNorm * Math.PI) * 0.65;
          g.mesh.rotation.z += dt * 7.0;

          if (g.timer >= g.dur) {
            const oldHandler = g.handlerSlot;
            g.handlerSlot = g.wingSlot;
            g.wingSlot = oldHandler;
            const shooter = slots[g.handlerSlot] || wing;
            g.phase = 'shoot';
            g.timer = 0;
            g.dur = 1.05;
            g.startPos.set(shooter.rig.root.position.x, shooter.rig.root.position.y + 1.68, shooter.rig.root.position.z);
            g.endPos.set(rimX, 3.05, rimZ);
          }
        } else if (g.phase === 'shoot') {
          const hp = handler.rig.root.position;
          moveBballPlayer(handler, hp.x, hp.z, rimX, rimZ, 0.2, tNorm < 0.55);
          moveBballPlayer(wing, court.cx - g.side * 1.9, court.cz + dirZ * 6.8, rimX, rimZ, 1.5, false);
          moveBballPlayer(defender, court.cx + g.side * 0.9, court.cz + dirZ * 7.2, rimX, rimZ, 1.7, false);

          g.mesh.position.lerpVectors(g.startPos, g.endPos, tNorm);
          g.mesh.position.y += Math.sin(tNorm * Math.PI) * 1.75;
          g.mesh.rotation.x -= dt * 8.5;

          if (g.timer >= g.dur) {
            g.phase = 'rebound';
            g.timer = 0;
            g.dur = 1.48;
            g.startPos.set(rimX, 3.02, rimZ);
            const rAngle = ((ci * 1.9 + elapsed * 0.7) % 1.4) - 0.7;
            g.bounceX = THREE.MathUtils.clamp(rimX + Math.sin(rAngle) * 2.1, court.minX + 1.2, court.maxX - 1.2);
            g.bounceZ = THREE.MathUtils.clamp(rimZ - dirZ * (1.8 + Math.abs(Math.cos(rAngle)) * 1.2), court.minZ + 1.8, court.maxZ - 1.8);
          }
        } else {
          // rebound: ball drops cleanly through net/rim & bounces while rebounder jogs in to collect
          moveBballPlayer(defender, g.bounceX, g.bounceZ, g.bounceX, g.bounceZ, 2.35, false);
          moveBballPlayer(handler, court.cx + g.side * 2.4, court.cz + dirZ * 1.4, g.bounceX, g.bounceZ, 1.5, false);
          moveBballPlayer(wing, court.cx - g.side * 2.4, court.cz - dirZ * 1.2, g.bounceX, g.bounceZ, 1.5, false);

          const bx = THREE.MathUtils.lerp(g.startPos.x, g.bounceX, Math.min(1, tNorm * 1.25));
          const bz = THREE.MathUtils.lerp(g.startPos.z, g.bounceZ, Math.min(1, tNorm * 1.25));
          const dropY = tNorm < 0.32
            ? THREE.MathUtils.lerp(3.02, 0.14, tNorm / 0.32)
            : 0.14 + Math.abs(Math.sin((tNorm - 0.32) * Math.PI * 2.6)) * (1.0 - tNorm) * 1.15;
          g.mesh.position.set(bx, dropY, bz);
          g.mesh.rotation.x += dt * 4.0;

          if (g.timer >= g.dur) {
            // Rotate roles & occasionally switch attack basket for dynamic court flow
            const prevH = g.handlerSlot;
            g.handlerSlot = g.defenderSlot;
            g.defenderSlot = g.wingSlot;
            g.wingSlot = prevH;
            g.attackNorth = !g.attackNorth;
            g.side = -g.side;
            g.phase = 'dribble';
            g.timer = 0;
            g.dur = 2.2 + ((ci + Math.floor(elapsed)) % 3) * 0.4;
          }
        }
      }

      // 1. Update movement, steering, obstacle & human avoidance, and natural kinematics
      for (let i = 0; i < activeList.length; i++) {
        const a = activeList[i];
        const pos = a.rig.root.position;
        let turnLean = 0;

        if (bballActiveIds.has(a.id)) {
          // Handled by the 4-court basketball scrimmage theater above
        } else if (a.jogActive && a.jogOnTrack && (evId === 'recess' || evId === 'winter_run')) {
          // Exact 200m Stadium track running (arc-length parameterized, zero hoops in path, zero backwards running!)
          const perim = getTrackLanePerimeter(a.curTrackLane);
          let desiredLane = a.trackLane;
          // Overtake slower runners ahead in the same lane smoothly on the outer lane
          for (let j = 0; j < activeList.length; j++) {
            const other = activeList[j];
            if (other === a || !other.jogOnTrack) continue;
            if (Math.abs((other.curTrackLane ?? other.trackLane) - a.curTrackLane) > 0.85) continue;
            let ahead = (other.trackArc - a.trackArc) % perim;
            if (ahead < 0) ahead += perim;
            if (ahead > 0.1 && ahead < 3.0 && (other.trackSpeed || 2.5) <= a.trackSpeed + 0.05) {
              desiredLane = Math.min(5.2, a.trackLane + 1.15);
              break;
            }
          }
          a.curTrackLane = THREE.MathUtils.lerp(a.curTrackLane, desiredLane, Math.min(1, dt * 2.6));
          const lanePerim = getTrackLanePerimeter(a.curTrackLane);
          const curPt = sampleTrackLane(a.trackArc, a.curTrackLane);
          const distFromLane = Math.hypot(pos.x - curPt.x, pos.z - curPt.z);
          const lookPt = distFromLane > 2.4
            ? curPt
            : sampleTrackLane(a.trackArc + 1.85, a.curTrackLane);

          const jdx = lookPt.x - pos.x;
          const jdz = lookPt.z - pos.z;
          const jdist = Math.hypot(jdx, jdz) || 1;
          const jSpd = a.trackSpeed || 2.6;
          const jAvoid = resolveActorAvoidance(pos.x, pos.z, jdx / jdist, jdz / jdist, a.id, collidablePool, {
            minDist: 0.72,
            lookAhead: 3.4,
            timeHorizon: 2.2,
            selfSpeed: jSpd,
          });

          const prevX = pos.x;
          const prevZ = pos.z;
          const targetVx = jAvoid.vx * jSpd * jAvoid.speedScale;
          const targetVz = jAvoid.vz * jSpd * jAvoid.speedScale;
          const blendR = Math.min(1, dt * 7.5);
          a.velX = THREE.MathUtils.lerp(a.velX || 0, targetVx, blendR);
          a.velZ = THREE.MathUtils.lerp(a.velZ || 0, targetVz, blendR);

          const jNext = resolveWalkCollision(
            pos.x + a.velX * dt + jAvoid.pushX * 0.35,
            pos.z + a.velZ * dt + jAvoid.pushZ * 0.35,
            a.era,
            true
          );
          pos.set(jNext.x, sampleGroundFast(jNext.x, jNext.z, a.era).y, jNext.z);

          const stepX = pos.x - prevX;
          const stepZ = pos.z - prevZ;
          const actualStep = Math.hypot(stepX, stepZ);
          const actualSpd = actualStep / safeDt;
          a.velX = stepX / safeDt;
          a.velZ = stepZ / safeDt;

          // Advance trackArc strictly by forward projection along lane tangent so runner never rubber-bands!
          const forwardProj = Math.max(0, stepX * curPt.tx + stepZ * curPt.tz);
          if (distFromLane <= 2.4) {
            a.trackArc = (a.trackArc + Math.max(forwardProj, actualStep * 0.5)) % lanePerim;
          }

          const desiredYaw = actualSpd >= 0.22 ? Math.atan2(stepX, stepZ) : curPt.yaw;
          const diff = Math.atan2(Math.sin(desiredYaw - a.rig.root.rotation.y), Math.cos(desiredYaw - a.rig.root.rotation.y));
          const maxTurn = 5.4 * dt;
          a.rig.root.rotation.y += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
          turnLean = THREE.MathUtils.clamp(diff * 0.14, -0.09, 0.09);

          if (actualSpd < 0.24) {
            a.rig.playAction('Idle', { fade: 0.2 });
          } else {
            a.rig.playAction('Jog', { timeScale: THREE.MathUtils.clamp(actualSpd / 2.45, 0.72, 1.38), fade: 0.16 });
          }
        } else if (a.path.length > 0) {
          const tgt = a.path[0];
          const finalWp = a.path[a.path.length - 1];
          const dx = tgt.x - pos.x;
          const dz = tgt.z - pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist < (a.bestGoalDist ?? Infinity) - 0.08) {
            a.bestGoalDist = dist;
            a.noProgressTime = 0;
          } else {
            a.noProgressTime = (a.noProgressTime || 0) + dt;
          }

          // Look-ahead blend toward second waypoint for natural arc turns
          let aimX = tgt.x;
          let aimZ = tgt.z;
          if (a.path.length > 1 && dist < 1.35) {
            const blend = 1.0 - dist / 1.35;
            aimX = THREE.MathUtils.lerp(tgt.x, a.path[1].x, blend * 0.65);
            aimZ = THREE.MathUtils.lerp(tgt.z, a.path[1].z, blend * 0.65);
          }

          const finishArrival = () => {
            a.path = [];
            a.velX = 0;
            a.velZ = 0;
            a.stuckTime = 0;
            a.noProgressTime = 0;
            a.bestGoalDist = Infinity;
            if (a.jogPending && a.jogActive) {
              a.jogPending = false;
              a.jogOnTrack = true;
              a.state = 'jogging';
              a.rig.playAction('Jog', { fade: 0.18 });
              return;
            }
            a.state = a.goalAction.toLowerCase();
            a.rig.contactShadow.visible = a.goalAction !== 'Sit';
            const initClip = a.goalAction === 'Calisthenics' ? 'Calisthenics' : a.goalAction;
            a.rig.playAction(initClip, { fade: 0.25, startAt: a.goalAction === 'Calisthenics' ? elapsed : null });
          };

          const isFinalWp = a.path.length === 1;
          if (!isFinalWp && (dist < 0.56 || (dist < 1.15 && a.noProgressTime > 1.0))) {
            a.path.shift();
            a.bestGoalDist = Infinity;
            a.noProgressTime = 0;
          } else if (isFinalWp && (dist < 0.42 || (dist < 1.32 && a.noProgressTime > 1.25))) {
            finishArrival();
          } else {
            const adx = aimX - pos.x;
            const adz = aimZ - pos.z;
            const adist = Math.hypot(adx, adz) || 1;
            const desiredVx = adx / adist;
            const desiredVz = adz / adist;
            const baseSpd = a.isJogging ? 2.55 : a.speed;

            const avoid = resolveActorAvoidance(pos.x, pos.z, desiredVx, desiredVz, a.id, collidablePool, {
              minDist: 0.74,
              lookAhead: 3.6,
              timeHorizon: 2.5,
              selfSpeed: baseSpd,
              goalX: finalWp.x,
              goalZ: finalWp.z,
            });

            // Anti-orbit arrival: if final destination is already occupied by a standing peer, stop politely beside them!
            if (isFinalWp && dist < 1.18 && avoid.goalBlocked) {
              finishArrival();
              continue;
            }

            // Smooth velocity inertia + soft deceleration near final waypoint & polite collision yielding
            const arrivalEase = isFinalWp && dist < 1.05 ? Math.max(0.42, dist / 1.05) : 1.0;
            const targetSpd = baseSpd * arrivalEase * avoid.speedScale;
            const targetVx = avoid.vx * targetSpd;
            const targetVz = avoid.vz * targetSpd;
            const accelRate = Math.min(1, dt * 6.8);
            a.velX = THREE.MathUtils.lerp(a.velX || 0, targetVx, accelRate);
            a.velZ = THREE.MathUtils.lerp(a.velZ || 0, targetVz, accelRate);

            const prevX = pos.x;
            const prevZ = pos.z;
            const candX = pos.x + a.velX * dt + avoid.pushX * 0.42;
            const candZ = pos.z + a.velZ * dt + avoid.pushZ * 0.42;
            let next = resolveWalkCollision(candX, candZ, a.era, true, {
              exemptSeatId: a.targetSeat?.id || null,
            });

            // Wall / obstacle tangent slide so actors glide cleanly around hoops, pillars & corners instead of stalling
            const wallDx = next.x - candX;
            const wallDz = next.z - candZ;
            const wallPush = Math.hypot(wallDx, wallDz);
            if (wallPush > 0.025) {
              const nx = wallDx / wallPush;
              const nz = wallDz / wallPush;
              let tx = -nz;
              let tz = nx;
              if (tx * desiredVx + tz * desiredVz < 0) {
                tx = -tx;
                tz = -tz;
              }
              const slideDist = Math.min(baseSpd * dt * 0.65, 0.14);
              next = resolveWalkCollision(next.x + tx * slideDist, next.z + tz * slideDist, a.era, true, {
                exemptSeatId: a.targetSeat?.id || null,
              });
            }

            const postSep = resolveActorAvoidance(next.x, next.z, 0, 0, a.id, collidablePool, { minDist: 0.72 });
            if (Math.abs(postSep.pushX) > 0.004 || Math.abs(postSep.pushZ) > 0.004) {
              next = resolveWalkCollision(next.x + postSep.pushX * 0.35, next.z + postSep.pushZ * 0.35, a.era, true, {
                exemptSeatId: a.targetSeat?.id || null,
              });
            }
            pos.x = next.x;
            pos.z = next.z;
            pos.y = sampleGroundFast(next.x, next.z, a.era).y;

            const stepX = pos.x - prevX;
            const stepZ = pos.z - prevZ;
            const actualStep = Math.hypot(stepX, stepZ);
            const actualSpd = actualStep / safeDt;

            // Always sync velocity to actual post-collision displacement so peer CPA prediction stays truthful
            a.velX = stepX / safeDt;
            a.velZ = stepZ / safeDt;

            if (actualSpd < 0.14) {
              a.stuckTime = (a.stuckTime || 0) + dt;
              if (a.stuckTime > 1.8 && a.path.length > 1) {
                a.path.shift();
                a.stuckTime = 0;
                a.bestGoalDist = Infinity;
                a.noProgressTime = 0;
              } else if (a.stuckTime > 3.6) {
                const finSep = resolveActorAvoidance(finalWp.x, finalWp.z, 0, 0, a.id, collidablePool, { minDist: 0.72 });
                const fin = resolveWalkCollision(finalWp.x + finSep.pushX, finalWp.z + finSep.pushZ, a.era, true, {
                  exemptSeatId: a.targetSeat?.id || null,
                });
                pos.set(fin.x, sampleGroundFast(fin.x, fin.z, a.era).y, fin.z);
                finishArrival();
                continue;
              }
            } else {
              a.stuckTime = 0;
            }

            // Strictly align heading with actual forward displacement; never spin in place when stalled!
            if (actualSpd >= 0.18) {
              const ty = Math.atan2(stepX, stepZ);
              const diff = Math.atan2(Math.sin(ty - a.rig.root.rotation.y), Math.cos(ty - a.rig.root.rotation.y));
              const maxTurn = 5.2 * dt;
              a.rig.root.rotation.y += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
              turnLean = THREE.MathUtils.clamp(diff * 0.14, -0.09, 0.09);
            }

            const indoorNow = isPositionIndoor(pos.x, pos.z, a.era);
            if (actualSpd < 0.18) {
              a.rig.playAction('Idle', { fade: 0.22 });
            } else if (a.isJogging) {
              a.rig.playAction('Jog', { timeScale: THREE.MathUtils.clamp(actualSpd / 2.35, 0.78, 1.45), fade: 0.18 });
            } else if (rainy && !indoorNow && a.rig.actions.UmbrellaWalk) {
              a.rig.playAction('UmbrellaWalk', { timeScale: THREE.MathUtils.clamp(actualSpd / 1.18, 0.75, 1.45), fade: 0.2 });
            } else {
              a.rig.playAction('Walk', { timeScale: THREE.MathUtils.clamp(actualSpd / 1.18, 0.75, 1.45), fade: 0.18 });
            }
          }
        } else {
          // Stationary actor: yield smoothly when movers pass nearby (skip seated/formation actors)
          a.velX = 0;
          a.velZ = 0;
          const isSeated = a.state === 'sit' || a.goalAction === 'Sit';
          if (!isSeated && !a.jogActive && a.goalAction !== 'Calisthenics' && anyMoverCount > 0) {
            const avoid = resolveActorAvoidance(pos.x, pos.z, 0, 0, a.id, collidablePool, { minDist: 0.72, lookAhead: 1.8 });
            if (Math.abs(avoid.pushX) > 0.002 || Math.abs(avoid.pushZ) > 0.002) {
              const next = resolveWalkCollision(pos.x + avoid.pushX * 0.42, pos.z + avoid.pushZ * 0.42, a.era, true, {
                exemptSeatId: a.targetSeat?.id || null,
              });
              pos.x = next.x;
              pos.z = next.z;
              pos.y = sampleGroundFast(next.x, next.z, a.era).y;
            }
          }

          // Campus micro-behaviors: natural Talk/Idle turn-taking & periodic scenic courtyard strolling
          if (!isSeated && !a.jogActive && a.basketballCourt === null && a.role === 'student') {
            if (a.goalAction === 'Talk' || (a.goalAction === 'Idle' && (evId === 'recess' || evId === 'ginkgo_sketch'))) {
              a.socialTalkTimer = (a.socialTalkTimer || 4.0) - dt;
              if (a.socialTalkTimer <= 0) {
                a.socialTalkTimer = 4.5 + ((a.seed * 7.3 + elapsed) % 4.5);
                const curAct = a.rig.getActionName();
                if (curAct === 'Talk' || curAct === 'Idle') {
                  a.rig.playAction(curAct === 'Talk' ? 'Idle' : 'Talk', { fade: 0.35 });
                }
              }
            }
            if (a.strollZone && (evId === 'recess' || evId === 'noon_study' || evId === 'ginkgo_sketch')) {
              a.strollTimer = (a.strollTimer || 16.0) - dt;
              if (a.strollTimer <= 0) {
                a.strollTimer = 18.0 + ((a.seed * 11.1 + elapsed) % 10.0);
                const h = Math.sin(elapsed * 0.67 + a.seed * 4.3);
                const h2 = Math.cos(elapsed * 0.53 + a.seed * 2.9);
                const sx = a.strollZone === 'north_plaza'
                  ? THREE.MathUtils.clamp(h * 11.5, -13.0, 13.0)
                  : (h >= 0 ? 14.5 + h2 * 3.0 : -14.5 + h2 * 3.0);
                const sz = a.strollZone === 'north_plaza'
                  ? -63.0 + h2 * 6.0
                  : 14.0 + h2 * 13.0;
                const safe = resolveWalkCollision(sx, sz, a.era, true);
                const rawWps = findSparsePath(pos.x, pos.z, safe.x, safe.z, a.era, { ignoreGateLock: true });
                if (rawWps.length > 0) {
                  a.path = smoothWaypoints(rawWps, a.era, true);
                  a.bestGoalDist = Infinity;
                  a.noProgressTime = 0;
                  a.goalYaw = Math.atan2(safe.x - pos.x, safe.z - pos.z);
                }
              }
            }
          }

          // Polite yield turn toward nearby player if stationary & not in formation
          let desiredYaw = a.goalYaw;
          let targetHeadLook = 0;
          if (controlled && !isSeated && a.goalAction !== 'Calisthenics') {
            const cp = controlled.rig.root.position;
            const cdx = cp.x - pos.x;
            const cdz = cp.z - pos.z;
            const cdist = Math.hypot(cdx, cdz);
            if (cdist < 2.8 && cdist > 0.2) {
              const angleToPlayer = Math.atan2(cdx, cdz);
              const rel = Math.atan2(Math.sin(angleToPlayer - a.goalYaw), Math.cos(angleToPlayer - a.goalYaw));
              targetHeadLook = THREE.MathUtils.clamp(rel, -0.55, 0.55);
              if (cdist < 1.6) {
                desiredYaw = angleToPlayer;
              }
            }
          }
          a.headYaw = THREE.MathUtils.lerp(a.headYaw || 0, targetHeadLook, Math.min(1, dt * 6));

          const diff = Math.atan2(Math.sin(desiredYaw - a.rig.root.rotation.y), Math.cos(desiredYaw - a.rig.root.rotation.y));
          if (Math.abs(diff) > 0.02) {
            a.rig.root.rotation.y += diff * Math.min(1, dt * 5);
          }

          // Restore seated action after teacher lecture boost ends
          if (lectureBoostRoom && elapsed > lectureBoostUntil && a.room === lectureBoostRoom && a.goalAction === 'Sit') {
            a.rig.playAction('Sit', { fade: 0.3 });
          }
        }

        // 2. Skip skeletal mixer update when occluded indoors OR outside camera frustum (0Hz off-screen!)
        //    Switch SkinnedMesh LOD0 (~2850 tris) <-> LOD1 (~880 tris) by distance, with 3-tier distance mixer throttle!
        if (!a.rig.root.visible) continue;
        if (isCamera) {
          actorBoundSphere.center.set(pos.x, pos.y + 0.85, pos.z);
          if (!viewFrustum.intersectsSphere(actorBoundSphere)) {
            continue;
          }
        }
        const distSq = cameraPos ? pos.distanceToSquared(cameraPos) : 0;
        const nextLod = distSq > lod1DistSq ? 1 : 0;
        a.rig.setLodLevel(nextLod);

        // Lightweight runtime eye blinking on close-up LOD0 characters (0 draw calls, 1 morph target!)
        if (nextLod === 0 && a.rig.lod0Mesh?.morphTargetInfluences?.length > 0) {
          a.blinkTimer -= dt;
          if (a.blinkTimer <= 0) {
            a.blinkProgress += dt / 0.16; // crisp 160ms natural blink
            if (a.blinkProgress >= 1.0) {
              a.blinkProgress = 0;
              a.blinkTimer = 2.6 + ((a.seed * 9.7 + elapsed * 0.73) % 3.8);
              a.rig.lod0Mesh.morphTargetInfluences[0] = 0;
            } else {
              a.rig.lod0Mesh.morphTargetInfluences[0] = Math.sin(a.blinkProgress * Math.PI);
            }
          } else if (a.rig.lod0Mesh.morphTargetInfluences[0] > 0) {
            a.rig.lod0Mesh.morphTargetInfluences[0] = 0;
          }
        }

        let mixerUpdated = false;
        if (farThrottleEnabled && distSq > 38 * 38) {
          if ((frameCounter + i) % 4 === 0) {
            a.rig.mixer.update(dt * 4);
            mixerUpdated = true;
          }
        } else if (farThrottleEnabled && distSq > 18 * 18) {
          if ((frameCounter + i) % 2 === 0) {
            a.rig.mixer.update(dt * 2);
            mixerUpdated = true;
          }
        } else {
          a.rig.mixer.update(dt);
          mixerUpdated = true;
        }

        // Subtle procedural secondary motion (turning lean & head glance) ONLY on frames where mixer updated bones
        if (mixerUpdated) {
          if (a.rig.spineBone && Math.abs(turnLean) > 0.005) {
            a.rig.spineBone.rotateOnAxis(a.rig.spineLocalFwd, THREE.MathUtils.clamp(turnLean, -0.16, 0.16));
          }
          if (a.rig.headBone && Math.abs(a.headYaw || 0) > 0.01) {
            a.rig.headBone.rotateOnAxis(a.rig.headLocalUp, THREE.MathUtils.clamp(a.headYaw, -0.58, 0.58));
          }
        }
      }

      // 3. Batch ALL visible actor contact shadows into ONE single InstancedMesh Draw Call (dirty-checked!)
      let shIdx = 0;
      let shChecksum = 0;
      for (let i = 0; i < actors.length && shIdx < 96; i++) {
        const a = actors[i];
        if (a.era !== currentEra || !a.rig.root.visible || !a.rig.contactShadow.visible) continue;
        const p = a.rig.root.position;
        shChecksum += Math.round(p.x * 200) * 31 + Math.round(p.y * 200) * 17 + Math.round(p.z * 200) * 13 + shIdx;
        shIdx++;
      }
      const nextShadowSig = `${currentEra}|${shIdx}|${shChecksum}`;
      if (nextShadowSig !== lastShadowSig) {
        lastShadowSig = nextShadowSig;
        let writeIdx = 0;
        for (let i = 0; i < actors.length && writeIdx < 96; i++) {
          const a = actors[i];
          if (a.era !== currentEra || !a.rig.root.visible || !a.rig.contactShadow.visible) continue;
          const p = a.rig.root.position;
          shadowDummy.position.set(p.x, p.y + 0.02, p.z);
          shadowDummy.rotation.set(0, 0, 0);
          shadowDummy.scale.setScalar(1.0);
          shadowDummy.updateMatrix();
          shadowInst.setMatrixAt(writeIdx++, shadowDummy.matrix);
        }
        shadowInst.count = writeIdx;
        shadowInst.visible = writeIdx > 0;
        shadowInst.instanceMatrix.needsUpdate = true;
      }

      // 4. Batch Rainy-Day Outdoor Umbrellas into 2 InstancedMeshes (Canopy + Shaft)!
      let uIdx = 0;
      if (rainy) {
        for (let i = 0; i < actors.length && uIdx < MAX_UMBRELLAS; i++) {
          const a = actors[i];
          if (a.era !== currentEra || !a.rig.root.visible) continue;
          const pos = a.rig.root.position;
          if (a.state === 'sit' || a.goalAction === 'Calisthenics' || isPositionIndoor(pos.x, pos.z, currentEra)) continue;
          const yaw = a.rig.root.rotation.y;
          // Position slightly ahead & right of character's shoulder at umbrella height
          const ox = pos.x + Math.sin(yaw) * 0.16 - Math.cos(yaw) * 0.22;
          const oz = pos.z + Math.cos(yaw) * 0.16 + Math.sin(yaw) * 0.22;
          const oy = pos.y + (a.eyeHeight || 1.5) + 0.36;
          umbDummy.position.set(ox, oy, oz);
          umbDummy.rotation.set(0.06, yaw, -0.05);
          umbDummy.scale.setScalar(1.0);
          umbDummy.updateMatrix();
          umbCanopyInst.setMatrixAt(uIdx, umbDummy.matrix);
          umbShaftInst.setMatrixAt(uIdx, umbDummy.matrix);
          umbColorTmp.setHex(currentEra === 'ancient' ? ANCIENT_UMBRELLA_COLOR : a.umbrellaColor);
          umbCanopyInst.setColorAt(uIdx, umbColorTmp);
          uIdx++;
        }
      }
      umbCanopyInst.count = uIdx;
      umbShaftInst.count = uIdx;
      umbCanopyInst.visible = uIdx > 0;
      umbShaftInst.visible = uIdx > 0;
      if (uIdx > 0) {
        umbCanopyInst.instanceMatrix.needsUpdate = true;
        umbShaftInst.instanceMatrix.needsUpdate = true;
        if (umbCanopyInst.instanceColor) umbCanopyInst.instanceColor.needsUpdate = true;
      }
    },
  };
}
