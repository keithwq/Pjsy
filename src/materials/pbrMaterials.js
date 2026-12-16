import { caption, gateLines } from '../content/facts.js';
import * as THREE from 'three';
import { assetUrl } from '../scene/quality.js';

const textureCache = new Map();
const sharedScalarMatCache = new Map();
const artworkMatCache = new Map();
const imageLoader = new THREE.ImageLoader();
const glowMaterials = new Set();
const registeredPbrEntries = [];

let currentAnisotropy = 4;
let currentUseDetailMaps = true;
let currentCanvasScale = 1.0;

export function getCanvasTextureScale() {
  return currentCanvasScale;
}

export function createScaledCanvas(logicalW, logicalH) {
  const sc = currentCanvasScale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(32, Math.round(logicalW * sc));
  canvas.height = Math.max(32, Math.round(logicalH * sc));
  const ctx = canvas.getContext('2d');
  if (sc !== 1.0) {
    ctx.scale(sc, sc);
  }
  return { canvas, ctx, W: logicalW, H: logicalH };
}

export function registerGlowMaterial(mat, baseEmissiveIntensity = 0.5) {
  if (!mat) return mat;
  mat.userData.__baseEmissive = baseEmissiveIntensity;
  glowMaterials.add(mat);
  return mat;
}

export function setCampusWindowGlow(boost = 0.35) {
  const effBoost = boost <= 0.42 ? 0.0 : boost;
  for (const mat of glowMaterials) {
    const base = mat.userData.__baseEmissive ?? 0.5;
    if (mat.emissiveIntensity !== undefined) {
      mat.emissiveIntensity = base * effBoost;
    }
  }
}

let whitePlaceholderCanvas = null;
function getWhitePlaceholderCanvas() {
  if (!whitePlaceholderCanvas) {
    whitePlaceholderCanvas = document.createElement('canvas');
    whitePlaceholderCanvas.width = 2;
    whitePlaceholderCanvas.height = 2;
    const ctx = whitePlaceholderCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 2, 2);
  }
  return whitePlaceholderCanvas;
}

function loadSharedTexture(url, { srgb = true, repeatX = 1, repeatY = 1, flipY = true } = {}) {
  const key = `${url}|${repeatX}|${repeatY}|${flipY}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const tex = new THREE.Texture(srgb ? getWhitePlaceholderCanvas() : undefined);
  // Prevent black-ground flash on Frame 1 before diffuse WebP finishes streaming,
  // and swap tex.source on load so WebGL2 reallocates instead of updating a 2x2 texStorage2D.
  if (srgb) tex.needsUpdate = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.flipY = flipY;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = currentAnisotropy;
  textureCache.set(key, tex);

  imageLoader.load(url, (img) => {
    tex.dispose();
    tex.source = new THREE.Source(img);
    tex.needsUpdate = true;
  });
  return tex;
}

export function setGlobalAnisotropy(anisotropy) {
  currentAnisotropy = anisotropy;
  for (const tex of textureCache.values()) {
    if (tex && tex.isTexture) {
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true;
    }
  }
}

function applyDetailMapsToEntry(entry, enable) {
  const { mat, slot, repeatX, repeatY, flipY, normalScale, preserveCyclesAo, aoIntensity } = entry;
  if (!mat) return;
  if (enable) {
    const base = `textures/pbr/${slot}`;
    const normalMap = loadSharedTexture(assetUrl(`${base}/nor_gl.webp`), { srgb: false, repeatX, repeatY, flipY });
    const ormMap = loadSharedTexture(assetUrl(`${base}/orm.webp`), { srgb: false, repeatX, repeatY, flipY });
    let changed = false;
    if (mat.normalMap !== normalMap) {
      mat.normalMap = normalMap;
      mat.normalScale = new THREE.Vector2(normalScale, normalScale);
      changed = true;
    }
    if (mat.roughnessMap !== ormMap) {
      mat.roughnessMap = ormMap;
      changed = true;
    }
    if (!preserveCyclesAo && mat.aoMap !== ormMap) {
      mat.aoMap = ormMap;
      mat.aoMapIntensity = aoIntensity;
      changed = true;
    }
    if (changed) mat.needsUpdate = true;
  } else {
    let changed = false;
    if (mat.normalMap) {
      mat.normalMap = null;
      changed = true;
    }
    if (mat.roughnessMap) {
      mat.roughnessMap = null;
      changed = true;
    }
    if (!preserveCyclesAo && mat.aoMap) {
      mat.aoMap = null;
      changed = true;
    }
    if (changed) mat.needsUpdate = true;
  }
}

export function setMaterialDetailQuality({ useDetailMaps = true, canvasScale = 1.0 } = {}) {
  currentCanvasScale = Math.max(0.35, Math.min(1.0, canvasScale));
  if (currentUseDetailMaps !== useDetailMaps) {
    currentUseDetailMaps = useDetailMaps;
    for (const entry of registeredPbrEntries) {
      applyDetailMapsToEntry(entry, useDetailMaps);
    }
  }
}

/**
 * Loads global singleton 512px Poly Haven CC0 photographic WebP + packed ORM map sets
 * (On mobile `low` tier, skips downloading normal & ORM maps completely!)
 */
export function createPhotographicPbrMaterial(
  slot,
  {
    color = 0xffffff,
    repeatX = 1,
    repeatY = 1,
    roughness = 0.85,
    normalScale = 0.72,
    aoIntensity = 0.85,
  } = {}
) {
  const base = `textures/pbr/${slot}`;
  const map = loadSharedTexture(assetUrl(`${base}/diff.webp`), { srgb: true, repeatX, repeatY });

  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    roughness,
    aoMapIntensity: aoIntensity,
    metalness: 0.02,
    envMapIntensity: 0.68,
  });

  const entry = {
    mat,
    slot,
    repeatX,
    repeatY,
    flipY: true,
    normalScale,
    preserveCyclesAo: false,
    aoIntensity,
  };
  registeredPbrEntries.push(entry);
  if (currentUseDetailMaps) {
    applyDetailMapsToEntry(entry, true);
  }
  return mat;
}

/**
 * Shared radial soft contact shadow texture under trees, characters & e-bikes (zero shadow-pass cost).
 */
export function getContactShadowTexture() {
  if (textureCache.has('contact_shadow')) return textureCache.get('contact_shadow');
  const S = 96;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.06, S * 0.5, S * 0.5, S * 0.48);
  g.addColorStop(0, 'rgba(8, 10, 14, 0.56)');
  g.addColorStop(0.45, 'rgba(8, 10, 14, 0.26)');
  g.addColorStop(1, 'rgba(8, 10, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set('contact_shadow', tex);
  return tex;
}

/**
 * Shared botanical leaf card texture for distant perimeter trees (replaces plastic spheres).
 */
export function getFoliageCardTexture() {
  if (textureCache.has('foliage_card')) return textureCache.get('foliage_card');
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // Paint clustered organic willow/camphor leaves with alpha gaps
  const colors = ['#2f4f28', '#3c6231', '#4b7339', '#284523', '#5a7f42'];
  for (let i = 0; i < 62; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 62) * (S * 0.40);
    const x = S * 0.5 + Math.cos(a) * r;
    const y = S * 0.5 + Math.sin(a) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + (i % 5) * 0.4);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, 10 + (i % 4) * 2.2, 5 + (i % 3) * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set('foliage_card', tex);
  return tex;
}

// Material name -> shared 512px PBR singleton binding spec
// Preserves each building's unique Cycles-baked UVMap_AO (mat.aoMap) on UV channel 1!
const SHARED_PBR_BINDINGS = {
  suzhou_white_plaster: { slot: 'plaster', color: 0xf4efe6, roughness: 0.90, normalScale: 0.42, env: 0.62 },
  dark_roof_tile:       { slot: 'roof_tile', color: 0x9aa4b2, roughness: 0.78, normalScale: 0.92, env: 0.55 },
  ridge_tile:           { slot: 'roof_tile', color: 0xb2bac6, roughness: 0.70, normalScale: 0.80, env: 0.62 },
  vermilion_wood:       { slot: 'dark_wood', color: 0xa23326, roughness: 0.48, normalScale: 0.44, env: 0.65 },
  carved_lacquer_red:   { slot: 'dark_wood', color: 0xb43929, roughness: 0.42, normalScale: 0.40, env: 0.68 },
  aged_timber:          { slot: 'dark_wood', color: 0x70422b, roughness: 0.56, normalScale: 0.48, env: 0.58 },
  lattice_wood:         { slot: 'dark_wood', color: 0x683a24, roughness: 0.56, normalScale: 0.45, env: 0.58 },
  timber_louver:        { slot: 'oak_wood',  color: 0xe0c5a4, roughness: 0.50, normalScale: 0.42, env: 0.64 },
  oak_floor:            { slot: 'oak_wood',  color: 0xdcc09e, roughness: 0.48, normalScale: 0.38, env: 0.66 },
  granite_stone:        { slot: 'slate',     color: 0xc9c6bf, roughness: 0.84, normalScale: 0.55, env: 0.58 },
  carved_marble:        { slot: 'slate',     color: 0xe4e0d8, roughness: 0.64, normalScale: 0.34, env: 0.66 },
  bluestone_paving:     { slot: 'paving',    color: 0xa2acb3, roughness: 0.82, normalScale: 0.65, env: 0.58 },
  // Reuse the fine grain and coursed atlases without the broken slate joints.
  // These gains compensate for the dark source maps in linear colour space.
  panchi_deck:          { slot: 'paving',    color: 0xf2f4f4, gain: 1.95, roughness: 0.83, normalScale: 0.26, env: 0.58 },
  panchi_ashlar:        { slot: 'paving',    color: 0xfff3df, gain: 3.50, roughness: 0.84, normalScale: 0.18, env: 0.56 },
  panchi_limestone:     { slot: 'plaster',   color: 0xf5f8ff, gain: 1.32, roughness: 0.74, normalScale: 0.17, env: 0.62 },
  golden_brick:         { slot: 'slate',     color: 0x4b5056, roughness: 0.36, normalScale: 0.30, env: 0.95 },
  terrazzo_floor:       { slot: 'plaster',   color: 0xdcd8ce, roughness: 0.46, normalScale: 0.14, env: 0.62 },
  ginkgo_bark:          { slot: 'bark',      color: 0xb4a28e, roughness: 0.92, normalScale: 0.82, env: 0.45 },
};

function bindSharedSlotMaps(mat, binding) {
  const base = `textures/pbr/${binding.slot}`;
  mat.map = loadSharedTexture(assetUrl(`${base}/diff.webp`), { srgb: true, flipY: false });
  mat.color.setHex(binding.color);
  if (binding.gain) mat.color.multiplyScalar(binding.gain);
  mat.roughness = binding.roughness;
  mat.envMapIntensity = binding.env;

  const entry = {
    mat,
    slot: binding.slot,
    repeatX: 1,
    repeatY: 1,
    flipY: false,
    normalScale: binding.normalScale,
    preserveCyclesAo: true,
    aoIntensity: mat.aoMapIntensity ?? 0.85,
  };
  registeredPbrEntries.push(entry);
  if (currentUseDetailMaps) {
    applyDetailMapsToEntry(entry, true);
  }
  mat.needsUpdate = true;
}

/**
 * Mounts global shared 512px photographic WebP PBR maps onto lightweight Blender-baked GLB meshes
 * while STRICTLY preserving every building's unique Cycles-baked UVMap_AO (`mat.aoMap`).
 */
export function enhanceModelMaterials(root, { isCharacter = false, isTree = false } = {}) {
  const frondTex = isTree
    ? loadSharedTexture(assetUrl('textures/custom/ginkgo_frond.webp'), { srgb: true, flipY: false })
    : null;

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const isArr = Array.isArray(obj.material);
    const mats = isArr ? obj.material : [obj.material];
    const nextMats = mats.map((mat) => {
      const baseName = (mat.name || '').split('.')[0].toLowerCase();

      // Preserve Cycles-baked UVMap_AO on UV channel 1 (bright warm depth on characters, clean plaster walls)
      if (mat.aoMap) {
        mat.aoMapIntensity = isCharacter ? 0.48 : (baseName === 'suzhou_white_plaster' ? 0.42 : 0.90);
      }

      if (baseName === 'desk_abs' || baseName === 'chair_abs') {
        mat.aoMapIntensity = 0.46;
        mat.roughness = 0.45;
        mat.emissive.copy(mat.color);
        mat.emissiveIntensity = baseName === 'desk_abs' ? 0.16 : 0.24;
      } else if (isTree && baseName.includes('ginkgo_frond')) {
        mat.map = frondTex;
        mat.alphaMap = null;
        // Saturated autumn warm gold & amber inner canopy (eliminates HDRI bright-white washout!)
        mat.color.setHex(baseName.includes('inner') ? 0xb87618 : 0xeeb834);
        const bridgeFrond = baseName.startsWith('ginkgo_frond_study_');
        mat.alphaTest = bridgeFrond ? 0.45 : 0.36;
        if (bridgeFrond) {
          // Soft, warm fill on the leaf backs without another light or pass.
          mat.emissive.setHex(baseName.includes('inner') ? 0x361b04 : 0x623206);
          mat.emissiveIntensity = 0.35;
        }
        mat.transparent = false;
        mat.side = THREE.DoubleSide;
        mat.depthWrite = true;
        mat.roughness = baseName.includes('inner') ? 0.80 : 0.72;
        mat.metalness = 0.0;
        mat.envMapIntensity = baseName.includes('inner') ? 0.28 : 0.38;
        mat.needsUpdate = true;
      } else if (obj.name === 'dacheng_hall__granite_stone') {
        // The terrace needs continuous courses rather than broken wall slate.
        bindSharedSlotMaps(mat, {
          slot: 'paving', color: 0xfff7ec, gain: 3.4, roughness: 0.84, normalScale: 0.18, env: 0.58,
        });
      } else if (obj.name === 'panchi_bridge__granite_stone') {
        // The story samples the walking surface by this exported node name.
        // The curb still references the original GLTF material and its slate maps.
        mat = mat.clone();
        bindSharedSlotMaps(mat, SHARED_PBR_BINDINGS.panchi_deck);
      } else if (!isCharacter && SHARED_PBR_BINDINGS[baseName]) {
        bindSharedSlotMaps(mat, SHARED_PBR_BINDINGS[baseName]);
        // GLTFLoader wraps multi-primitive timber meshes in a named Group.
        if (obj.name === 'dacheng_hall__vermilion_wood' || obj.parent?.name === 'dacheng_hall__vermilion_wood') {
          // A little warm reflected light under the eaves. Keep the grain
          // and occlusion, without lifting the whole scene's exposure.
          mat.aoMapIntensity = 0.58;
          mat.emissiveMap = mat.map;
          mat.emissive.setHex(0xc67458);
          mat.emissiveIntensity = 0.24;
        }
      } else if (baseName.includes('reflective_glass')) {
        mat.roughness = 0.06;
        mat.metalness = 0.14;
        mat.envMapIntensity = 1.25;
      } else if (baseName.includes('gold_') || baseName.includes('aged_bronze')) {
        mat.envMapIntensity = 1.15;
      } else if (baseName === 'exhibit_white' || baseName === 'exhibit_grey_wall') {
        mat.envMapIntensity = 0.85;
        mat.emissive = new THREE.Color(baseName === 'exhibit_white' ? 0xf6f7fa : 0xd0d4da);
        mat.emissiveIntensity = baseName === 'exhibit_white' ? 0.22 : 0.12;
      } else if (baseName === 'lantern_silk' || baseName === 'window_shoji' || baseName === 'classroom_interior') {
        mat.envMapIntensity = 0.55;
        if (!mat.emissive || mat.emissive.getHex() === 0) {
          mat.emissive = new THREE.Color(baseName === 'lantern_silk' ? 0xff9b3d : 0xffdf9e);
        }
        registerGlowMaterial(mat, baseName === 'lantern_silk' ? 1.2 : 0.75);
      } else {
        if (mat.map) mat.map.anisotropy = currentAnisotropy;
        mat.envMapIntensity = isCharacter ? 0.58 : 0.68;
      }

      // Lossless global deduplication for pure scalar materials (no unique aoMap/map/emissive)
      if (!isCharacter && !isTree && !mat.aoMap && !mat.map && !mat.emissiveMap && baseName) {
        const dedupKey = `${baseName}|${mat.color?.getHex() ?? 0}|${mat.transparent ? mat.opacity.toFixed(2) : '1'}|${mat.roughness?.toFixed(2) ?? ''}|${mat.metalness?.toFixed(2) ?? ''}|${mat.side}`;
        const existing = sharedScalarMatCache.get(dedupKey);
        if (existing) {
          mat.dispose?.();
          return existing;
        }
        sharedScalarMatCache.set(dedupKey, mat);
      }
      return mat;
    });
    obj.material = isArr ? nextMats : nextMats[0];

    const primaryMat = nextMats[0];
    const isTranslucent = primaryMat.transparent && primaryMat.opacity < 0.75;
    // Office iGPU optimization: characters use zero-cost ground contact shadows instead of shadow-map passes!
    obj.castShadow = !isCharacter && !isTranslucent;
    obj.receiveShadow = !isTranslucent;
  });

  return root;
}

function renderPlaqueCanvas(text, style = 'ancient_gold', width = 3.0, height = 1.0) {
  const aspect = Math.max(0.2, Math.min(10.0, width / Math.max(0.1, height)));
  const isVertical = aspect < 0.75;
  const logicalW = isVertical ? 256 : Math.min(2048, Math.max(256, Math.round(256 * aspect)));
  const logicalH = isVertical ? Math.min(1024, Math.max(320, Math.round(256 / aspect))) : 256;
  const { canvas, ctx, W, H } = createScaledCanvas(logicalW, logicalH);

  if (style === 'ancient_gold') {
    ctx.fillStyle = '#1b1612';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d4aa48';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.fillStyle = '#e7c15a';
    const fontSize = isVertical
      ? Math.min(82, Math.floor((H - 64) / Math.max(1, text.length)))
      : Math.min(116, Math.floor((W - 80) / Math.max(1, text.length) * 0.92));
    ctx.font = `bold ${Math.max(36, fontSize)}px "STKaiti", "KaiTi", "Noto Serif SC", "Songti SC", serif`;
  } else if (style === 'dacheng_vert_blue') {
    // Keep the bottom of 殿 above the projecting tiles from both viewing heights.
    ctx.fillStyle = '#1b355e';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#9e231c';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, W - 22, H - 22);
    ctx.strokeStyle = '#e4be5c';
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.fillStyle = '#f2cf6d';
    const step = (H - 38 - 78) / text.length;
    ctx.font = `bold ${Math.floor(step * 0.93)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [...text].forEach((ch, i) => ctx.fillText(ch, W / 2, 38 + step * (i + 0.5)));
    return canvas;
  } else if (style === 'derun_wenguang') {
    // Contemporary sign, using typeset text only.
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#a8221c';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    ctx.strokeStyle = '#dfba58';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, W - 36, H - 36);
    ctx.strokeStyle = 'rgba(223, 186, 88, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    const chars = text.replace(/\s+/g, '').split('');
    ctx.fillStyle = '#ebd07c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.min(120, Math.floor(H * 0.56));
    ctx.font = `bold ${fontSize}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    // Traditional right-to-left order.
    const rightStart = W * 0.84;
    const leftEnd = W * 0.16;
    chars.forEach((ch, idx) => {
      const t = chars.length > 1 ? idx / (chars.length - 1) : 0.5;
      const cx = rightStart - t * (rightStart - leftEnd);
      ctx.fillText(ch, cx, H * 0.52);
    });
    return canvas;
  } else if (style === 'school_stele_front') {
    // Typeset entrance sign.
    ctx.fillStyle = '#ded7c6';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c4bba5';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    const chars = text.replace(/\s+/g, '').split('');
    const n = Math.max(1, chars.length);
    const padL = W * 0.05;
    const padR = W * 0.11;
    const usableW = W - padL - padR;
    const cellW = usableW / n;
    const boxSize = Math.min(cellW * 0.88, H * 0.68);
    const topY = (H - boxSize) * 0.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const cx = padL + cellW * (i + 0.5);
      const bx = cx - boxSize * 0.5;
      ctx.fillStyle = '#e5dfd0';
      ctx.fillRect(bx, topY, boxSize, boxSize);
      ctx.strokeStyle = '#aba18c';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, topY, boxSize, boxSize);
      ctx.fillStyle = '#23593a';
      ctx.font = `bold ${Math.floor(boxSize * 0.72)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
      ctx.fillText(chars[i], cx, H * 0.52);
    }
    return canvas;
  } else if (style === 'changzhou_concrete') {
    // 1:1 from real photo: Fair-faced architectural concrete with vertical panel seams, tie-rod holes & deep-green "長洲縣學"
    ctx.fillStyle = '#bcbcb6';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(70, 72, 68, 0.25)';
    ctx.lineWidth = 2;
    const cols = 8;
    for (let c = 1; c < cols; c++) {
      const lx = (W / cols) * c;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, H);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(55, 58, 54, 0.48)';
    for (let c = 0; c < cols; c++) {
      for (const rx of [0.22, 0.78]) {
        for (const ry of [0.22, 0.55, 0.85]) {
          ctx.beginPath();
          ctx.arc((c + rx) * (W / cols), H * ry, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const chars = text.replace(/\s+/g, '').split('');
    ctx.fillStyle = '#1f4d35';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.floor(H * 0.48)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    chars.forEach((ch, idx) => {
      const cx = W * (0.20 + idx * (0.60 / Math.max(1, chars.length - 1)));
      ctx.fillText(ch, cx, H * 0.52);
    });
    return canvas;
  } else if (style === 'changyuan_sign') {
    // 1:1 from real photo: White horizontal stone plaque with Chinese fretwork end caps & "长元学斋 CHANGYUANXUEZHAI"
    ctx.fillStyle = '#edece6';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c8c5bc';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    // Left & right fretwork lattice end borders
    const fw = W * 0.085;
    for (const fx of [14, W - 14 - fw]) {
      ctx.strokeStyle = '#3a3b3d';
      ctx.lineWidth = 5;
      ctx.strokeRect(fx, 18, fw, H - 36);
      ctx.lineWidth = 3;
      ctx.strokeRect(fx + 10, 30, fw - 20, (H - 72) * 0.45);
      ctx.strokeRect(fx + 10, H * 0.52, fw - 20, (H - 72) * 0.45);
    }
    // Semi-circular cultural logo on left of title
    const logoX = W * 0.27;
    const logoY = H * 0.56;
    const logoR = H * 0.28;
    ctx.strokeStyle = '#2c2d30';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(logoX, logoY, logoR, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(logoX, logoY, logoR * 0.55, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#252629';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.floor(H * 0.36)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    ctx.fillText(text, W * 0.36, H * 0.44);
    ctx.font = `600 ${Math.floor(H * 0.13)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    ctx.fillText('CHANGYUANXUEZHAI', W * 0.365, H * 0.72);
    return canvas;
  } else if (style === 'balcony_motto') {
    // Balcony panels in the modern scene.
    ctx.fillStyle = '#ece9e2';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#d4cfc4';
    ctx.fillRect(0, 0, W, 10);
    ctx.fillRect(0, H - 8, W, 8);
    const segs = 6;
    ctx.strokeStyle = 'rgba(130, 126, 118, 0.35)';
    ctx.lineWidth = 3;
    for (let s = 1; s < segs; s++) {
      const lx = (W / segs) * s;
      ctx.beginPath();
      ctx.moveTo(lx, 10);
      ctx.lineTo(lx, H - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#1e3566';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.min(82, Math.floor(H * 0.56));
    ctx.font = `bold ${fontSize}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    ctx.fillText(text, W / 2, H * 0.54);
    return canvas;
  } else if (style === 'stone_carved') {
    ctx.fillStyle = '#9e9b93';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#68655e';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#292724';
    const fontSize = Math.min(92, Math.floor((W - 80) / Math.max(1, text.length) * 0.9));
    ctx.font = `bold ${Math.max(36, fontSize)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
  } else if (style === 'heritage_red') {
    ctx.fillStyle = '#c8c5bd';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#55524c';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#8b1e16';
    const fontSize = Math.min(72, Math.floor((W - 72) / Math.max(1, text.length) * 0.9));
    ctx.font = `bold ${Math.max(32, fontSize)}px "Noto Serif SC", "SimSun", serif`;
  } else if (style === 'guard_blue') {
    ctx.fillStyle = '#143c78';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f2f6fb';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#ffffff';
    const fontSize = Math.min(84, Math.floor((W - 72) / Math.max(1, text.length) * 0.9));
    ctx.font = `bold ${Math.max(32, fontSize)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  } else {
    ctx.fillStyle = '#232830';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c7a455';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#eccf7e';
    const fontSize = Math.min(92, Math.floor((W - 80) / Math.max(1, text.length) * 0.92));
    ctx.font = `bold ${Math.max(36, fontSize)}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isVertical) {
    const chars = text.split('');
    const step = (H - 64) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => ctx.fillText(ch, W / 2, 36 + step * (idx + 0.5)));
  } else {
    ctx.fillText(text, W / 2, H / 2 + 4);
  }
  return canvas;
}

export function createPlaqueTexture(text, style = 'ancient_gold', width = 3.0, height = 1.0) {
  const cacheKey = `plaque|${text}|${style}|${width.toFixed(2)}|${height.toFixed(2)}|${currentCanvasScale}`;
  if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);

  const canvas = renderPlaqueCanvas(text, style, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = currentAnisotropy;
  textureCache.set(cacheKey, tex);
  return tex;
}

export function createPlaqueMesh(text, width, height, style = 'ancient_gold') {
  const tex = createPlaqueTexture(text, style, width, height);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: style === 'stone_carved' || style === 'heritage_red' || style === 'school_stele_front' || style === 'changzhou_concrete' || style === 'changyuan_sign' || style === 'balcony_motto' ? 0.78 : 0.38,
    metalness: style === 'ancient_gold' || style === 'modern_gold' ? 0.42 : 0.04,
  });
  if (style === 'dacheng_vert_blue' || style === 'derun_wenguang') {
    mat.roughness = 0.72;
    mat.emissiveMap = tex;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 0.24;
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Lossless Multi-Plaque Texture Atlas & Static Geometry Merger
 * - Packs N plaques at 100% of their original pixel dimensions with 8px bleed-extruded mipmap gutters
 * - Bakes per-plaque exact roughness & metalness into a companion ORM atlas (zero shading compromise!)
 * - Collapses 12~15 separate plaque Draw Calls & materials into 1 single Mesh Draw Call!
 */
export function createPlaqueBatchBuilder() {
  const items = [];
  const dummy = new THREE.Object3D();

  return {
    add(text, width, height, style = 'ancient_gold', { pos = [0, 0, 0], rotY = 0, rotX = 0 } = {}) {
      const srcCanvas = renderPlaqueCanvas(text, style, width, height);
      const roughness = style === 'stone_carved' || style === 'heritage_red' || style === 'school_stele_front' || style === 'changzhou_concrete' || style === 'changyuan_sign' || style === 'balcony_motto' ? 0.78 : 0.38;
      const metalness = style === 'ancient_gold' || style === 'modern_gold' ? 0.42 : 0.04;
      items.push({
        srcCanvas,
        wPx: srcCanvas.width,
        hPx: srcCanvas.height,
        width,
        height,
        roughness,
        metalness,
        pos,
        rotY,
        rotX,
      });
    },
    build() {
      if (items.length === 0) return null;
      const PAD = 8;
      const maxSingleW = items.reduce((m, it) => Math.max(m, it.wPx + PAD * 2), 256);
      const atlasW = Math.max(maxSingleW, Math.min(2048, Math.pow(2, Math.ceil(Math.log2(maxSingleW)))));

      // Shelf bin-packing at 100% native pixel resolution
      let curX = PAD;
      let curY = PAD;
      let rowH = 0;
      for (const it of items) {
        if (curX + it.wPx + PAD > atlasW && curX > PAD) {
          curX = PAD;
          curY += rowH + PAD * 2;
          rowH = 0;
        }
        it.px = curX;
        it.py = curY;
        curX += it.wPx + PAD * 2;
        rowH = Math.max(rowH, it.hPx);
      }
      const rawAtlasH = curY + rowH + PAD;
      const atlasH = Math.pow(2, Math.ceil(Math.log2(Math.max(128, rawAtlasH))));

      const colCanvas = document.createElement('canvas');
      colCanvas.width = atlasW;
      colCanvas.height = atlasH;
      const colCtx = colCanvas.getContext('2d');
      colCtx.fillStyle = '#1e1c1a';
      colCtx.fillRect(0, 0, atlasW, atlasH);

      const ormCanvas = document.createElement('canvas');
      ormCanvas.width = atlasW;
      ormCanvas.height = atlasH;
      const ormCtx = ormCanvas.getContext('2d');
      ormCtx.fillStyle = 'rgb(255, 128, 12)';
      ormCtx.fillRect(0, 0, atlasW, atlasH);

      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];
      let vertOffset = 0;

      const vTmp = new THREE.Vector3();
      const nTmp = new THREE.Vector3();

      for (const it of items) {
        const { srcCanvas, px, py, wPx, hPx, roughness, metalness, width, height, pos, rotY, rotX } = it;
        // Extrude 4px border margin around each sub-image so mipmapping never bleeds adjacent plaques
        colCtx.drawImage(srcCanvas, 0, 0, wPx, 1, px, py - 4, wPx, 4);
        colCtx.drawImage(srcCanvas, 0, hPx - 1, wPx, 1, px, py + hPx, wPx, 4);
        colCtx.drawImage(srcCanvas, 0, 0, 1, hPx, px - 4, py, 4, hPx);
        colCtx.drawImage(srcCanvas, wPx - 1, 0, 1, hPx, px + wPx, py, 4, hPx);
        colCtx.drawImage(srcCanvas, px, py, wPx, hPx);

        const rByte = Math.round(roughness * 255);
        const mByte = Math.round(metalness * 255);
        ormCtx.fillStyle = `rgb(255, ${rByte}, ${mByte})`;
        ormCtx.fillRect(px - 4, py - 4, wPx + 8, hPx + 8);

        // Append transformed 4-vertex quad into merged BufferGeometry
        dummy.position.set(pos[0], pos[1], pos[2]);
        dummy.rotation.set(rotX, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        const hw = width * 0.5;
        const hh = height * 0.5;
        const u0 = px / atlasW;
        const u1 = (px + wPx) / atlasW;
        // Canvas y=0 is top -> Three.js flipY=true UV v=1 is top!
        const vTop = 1.0 - py / atlasH;
        const vBot = 1.0 - (py + hPx) / atlasH;

        const corners = [
          [-hw, hh, 0, u0, vTop],
          [hw, hh, 0, u1, vTop],
          [-hw, -hh, 0, u0, vBot],
          [hw, -hh, 0, u1, vBot],
        ];
        nTmp.set(0, 0, 1).transformDirection(dummy.matrix);
        for (const [cx, cy, cz, u, v] of corners) {
          vTmp.set(cx, cy, cz).applyMatrix4(dummy.matrix);
          positions.push(vTmp.x, vTmp.y, vTmp.z);
          normals.push(nTmp.x, nTmp.y, nTmp.z);
          uvs.push(u, v);
        }
        indices.push(
          vertOffset, vertOffset + 2, vertOffset + 1,
          vertOffset + 2, vertOffset + 3, vertOffset + 1
        );
        vertOffset += 4;
      }

      const colTex = new THREE.CanvasTexture(colCanvas);
      colTex.colorSpace = THREE.SRGBColorSpace;
      colTex.anisotropy = currentAnisotropy;
      textureCache.set(`plaque_atlas_${textureCache.size}`, colTex);
      items.length = 0;

      const ormTex = new THREE.CanvasTexture(ormCanvas);
      ormTex.colorSpace = THREE.NoColorSpace;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeBoundingSphere();

      const mat = new THREE.MeshStandardMaterial({
        map: colTex,
        roughnessMap: ormTex,
        metalnessMap: ormTex,
        roughness: 1.0,
        metalness: 1.0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}

export function createExhibitionBoardMesh(title, lines, width, height, style = 'museum') {
  const aspect = Math.max(0.8, Math.min(4.2, width / Math.max(0.2, height)));
  const { canvas, ctx, W, H } = createScaledCanvas(Math.round(512 * aspect), 512);

  if (style === 'blackboard') {
    ctx.fillStyle = '#1b4032';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#704424';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    ctx.fillStyle = '#f3e59a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(title, W / 2, 94);
    ctx.fillStyle = '#eef2ee';
    ctx.textAlign = 'left';
    ctx.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
    const leftPad = Math.max(72, W * 0.10);
    lines.forEach((ln, i) => ctx.fillText(ln, leftPad, 182 + i * 74));
  } else if (style === 'scroll_screen') {
    ctx.fillStyle = '#e7ddc6';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#4a2614';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.strokeStyle = '#a87d34';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, W - 64, H - 64);
    ctx.fillStyle = '#1e1b18';
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px "STKaiti", "KaiTi", "Noto Serif SC", serif';
    ctx.fillText(title, W / 2, 160);
    ctx.fillStyle = '#42382e';
    ctx.font = '32px "STKaiti", "KaiTi", "Noto Serif SC", serif';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, 270 + i * 62));
  } else if (style === 'ming_wobei') {
    ctx.fillStyle = '#252729';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8b7952';
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = '#5f5b52';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.fillStyle = '#e6cf8b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px "STKaiti", "KaiTi", "Noto Serif SC", serif';
    ctx.fillText(title, W / 2, 100);
    ctx.fillStyle = '#d4ccb8';
    ctx.font = '28px "STKaiti", "KaiTi", "Noto Serif SC", serif';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, 188 + i * 66));
  } else {
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#382315';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = '#8e211b';
    ctx.fillRect(34, 42, W - 68, 82);
    ctx.fillStyle = '#f6df98';
    ctx.font = 'bold 31px "PingFang SC", "Noto Serif SC", serif';
    ctx.fillText(title, 58, 94);
    ctx.fillStyle = '#2a2622';
    ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, 58, 190 + i * 60, W - 116));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = currentAnisotropy;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: style === 'ming_wobei' ? 0.72 : 0.52,
    metalness: 0.04,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
}

/**
 * High-res procedural North School Building 3-Story Facade + Emissive Window Glow Map
 * (Eliminates windowless white boxes on north campus rows at 0 KB disk cost!)
 */
export function getNorthSchoolFacadeTextures() {
  if (textureCache.has('north_facade')) return textureCache.get('north_facade');
  const S = 512;
  const { canvas: c, ctx } = createScaledCanvas(S, S);
  const { canvas: ec, ctx: ectx } = createScaledCanvas(S, S);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, S, S);

  // Off-white Suzhou plaster wall
  ctx.fillStyle = '#ede8de';
  ctx.fillRect(0, 0, S, S);

  // Granite plinth band at ground base
  ctx.fillStyle = '#7b7a74';
  ctx.fillRect(0, S - 36, S, 36);

  // Horizontal dark metal floor cornices + vertical cedar louver accents
  const floorYs = [24, 184, 344];
  for (let fy = 0; fy < 3; fy++) {
    const y0 = floorYs[fy];
    ctx.fillStyle = '#333840';
    ctx.fillRect(0, y0 - 8, S, 10);

    // 4 bays of detailed classroom windows across each floor
    for (let col = 0; col < 4; col++) {
      const wx = 20 + col * 124;
      const wy = y0 + 18;
      const ww = 92;
      const wh = 104;

      // Cedar louver strip between bays
      ctx.fillStyle = '#7e502d';
      ctx.fillRect(wx - 13, y0 + 2, 7, 146);

      // Dark aluminum outer frame
      ctx.fillStyle = '#252930';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      // Reflective glass with warm interior hint
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, '#2a4154');
      grad.addColorStop(0.6, '#39556c');
      grad.addColorStop(1, '#586974');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Window blinds & warm light strip
      ctx.fillStyle = 'rgba(245, 224, 184, 0.28)';
      ctx.fillRect(wx + 4, wy + 10, ww - 8, 22);

      // Window mullions (3 panes x 2 rows)
      ctx.fillStyle = '#24282f';
      ctx.fillRect(wx + ww * 0.33, wy, 4, wh);
      ctx.fillRect(wx + ww * 0.66, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.36, ww, 4);

      // Granite sill
      ctx.fillStyle = '#a4a199';
      ctx.fillRect(wx - 6, wy + wh + 3, ww + 12, 8);

      // Emissive window glow mask (selective classrooms lit warmly)
      if ((fy * 4 + col) % 3 !== 1) {
        ectx.fillStyle = (fy + col) % 2 === 0 ? '#ffd894' : '#f2c478';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = currentAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  const pair = { map, emissiveMap };
  textureCache.set('north_facade', pair);
  return pair;
}

/**
 * High-res Suzhou Historic Old Town House Facade (white plaster + timber flower windows + brick plinth)
 */
export function getSuzhouOldTownFacadeTextures() {
  if (textureCache.has('oldtown_facade')) return textureCache.get('oldtown_facade');
  const S = 512;
  const { canvas: c, ctx } = createScaledCanvas(S, S);
  const { canvas: ec, ctx: ectx } = createScaledCanvas(S, S);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#eae4d8';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#5a5c5e';
  ctx.fillRect(0, S - 54, S, 54);
  ctx.fillStyle = '#3f2416';
  ctx.fillRect(0, S * 0.50, S, 10);

  for (let row = 0; row < 2; row++) {
    const wy = row === 0 ? 74 : 292;
    for (let col = 0; col < 3; col++) {
      const wx = 44 + col * 156;
      const ww = 108;
      const wh = 120;
      ctx.fillStyle = '#3f2214';
      ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      ctx.fillStyle = row === 1 && col === 1 ? '#4d2b19' : '#d8b77e';
      ctx.fillRect(wx, wy, ww, wh);
      // Timber lattice bars
      ctx.fillStyle = '#3d2112';
      for (let gx = 1; gx <= 3; gx++) ctx.fillRect(wx + (ww * gx) / 4, wy, 3, wh);
      for (let gy = 1; gy <= 3; gy++) ctx.fillRect(wx, wy + (wh * gy) / 4, ww, 3);
      if (!(row === 1 && col === 1) && (row + col) % 2 === 0) {
        ectx.fillStyle = '#ffc772';
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = currentAnisotropy;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

  const pair = { map, emissiveMap };
  textureCache.set('oldtown_facade', pair);
  return pair;
}

/**
 * Generates rich illustrated Canvas cultural murals, blackboards, posters, Suzhou polychrome friezes & Song maps!
 */
export function createCulturalArtworkMesh(kind, width, height, { title = '', lines = [], accent = '#2e6c8e', sub = '' } = {}) {
  const isVert = height > width * 1.15;
  const aspect = Math.max(0.35, Math.min(5.0, width / Math.max(0.2, height)));
  const logicalW = kind === 'couplet' ? 160 : isVert ? 384 : Math.min(1600, Math.round(512 * aspect));
  const logicalH = kind === 'couplet' ? 1024 : isVert ? Math.min(1024, Math.round(384 / aspect)) : 512;
  const artKey = `${kind}|${logicalW}x${logicalH}|${currentCanvasScale}|${title}|${sub}|${accent}|${lines.join('\n')}`;
  if (artworkMatCache.has(artKey)) {
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), artworkMatCache.get(artKey));
  }
  const { canvas, ctx, W, H } = createScaledCanvas(logicalW, logicalH);
  let emissiveBoost = 0;

  if (kind === 'blackboard_art') {
    // Student Hand-Drawn Classroom Back Blackboard Newspaper 《平江少年 · 银杏季》
    ctx.fillStyle = '#183a2d';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#6f4424';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    // Decorative floral chalk border
    ctx.strokeStyle = 'rgba(245, 224, 140, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.setLineDash([]);
    // Header title
    ctx.fillStyle = '#f8df7c';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px "STKaiti", "PingFang SC", sans-serif';
    ctx.fillText('银杏树下 · 家长作品', W / 2, 84);
    // Chalk Ginkgo Leaves Illustration on left
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(92 + (i % 2) * 44, 170 + i * 48);
      ctx.rotate((i - 2) * 0.35);
      ctx.fillStyle = i % 2 === 0 ? '#f0c84b' : '#e6a832';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.arc(0, -4, 22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Two columns of handwritten-style chalk notes
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9ee8d8';
    ctx.font = 'bold 26px "PingFang SC", sans-serif';
    ctx.fillText('古今校址', 210, 154);
    ctx.fillStyle = '#eef4f0';
    ctx.font = '21px "PingFang SC", sans-serif';
    const story = caption('move');
    ctx.fillText(story.slice(0, 15), 210, 194, 370);
    ctx.fillText(story.slice(15), 210, 228, 370);
    ctx.fillStyle = '#ffb899';
    ctx.font = 'bold 26px "PingFang SC", sans-serif';
    ctx.fillText('艺术创作 · 画一片秋天', 210, 326);
    ctx.fillStyle = '#eef4f0';
    ctx.font = '21px "PingFang SC", sans-serif';
    ctx.fillText('找一片扇形的叶子', 210, 366);
    ctx.fillText('画出细细的叶脉', 210, 400);
    ctx.fillText('把它送给同桌', 210, 434);
  } else if (kind === 'timetable_wall') {
    // Classroom Schedule + Student Calligraphy/Painting Gallery
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#3b647d';
    ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = '#254b63';
    ctx.fillRect(28, 28, W - 56, 58);
    ctx.fillStyle = '#f8e6a8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px "PingFang SC", sans-serif';
    ctx.fillText('情景模拟 · 校园一日', W / 2, 66);
    // Left table
    ctx.strokeStyle = '#9aa8b4';
    ctx.lineWidth = 2;
    for (let r = 0; r < 6; r++) {
      ctx.strokeRect(36, 108 + r * 58, 360, 58);
    }
    const rows = [
      '清晨 · 走过小桥',
      '上午 · 翻开书本',
      '课间 · 操场跑步',
      '午间 · 树下静读',
      '午后 · 画一片秋叶',
      '放学 · 挥手道别',
    ];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#222830';
    ctx.font = '20px "PingFang SC", sans-serif';
    rows.forEach((txt, idx) => ctx.fillText(txt, 50, 144 + idx * 58));
    // Right: Student Ink Painting & Award Certificate
    ctx.fillStyle = '#faf7ef';
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 6;
    ctx.fillRect(430, 114, 150, 210);
    ctx.strokeRect(430, 114, 150, 210);
    // Mini ginkgo tree sketch inside painting
    ctx.strokeStyle = '#3d2b1f';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(505, 305); ctx.lineTo(505, 215); ctx.stroke();
    ctx.fillStyle = '#d99e26';
    ctx.beginPath(); ctx.arc(505, 195, 45, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.font = '16px "STKaiti", serif';
    ctx.fillText('艺术创作 · 秋杏', 442, 352);

    ctx.fillStyle = '#fff3d4';
    ctx.strokeStyle = '#c83e31';
    ctx.fillRect(602, 114, 134, 210);
    ctx.strokeRect(602, 114, 134, 210);
    ctx.fillStyle = '#a8221b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px "STKaiti", serif';
    ctx.fillText('银杏', 669, 178);
    ctx.fillText('写生', 669, 224);
    ctx.fillStyle = '#4a3a24';
    ctx.font = '16px "PingFang SC", sans-serif';
    ctx.fillText('情景模拟', 669, 286);
  } else if (kind === 'pingjiang_map') {
    // Song Dynasty 1229 《平江图》 Stone Stele Line Engraving
    ctx.fillStyle = '#2c2f33';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#a89a74';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.strokeStyle = 'rgba(218, 206, 172, 0.45)';
    ctx.lineWidth = 2;
    // Suzhou canal & street grid lines
    for (let gx = 80; gx < W - 60; gx += 72) {
      ctx.beginPath(); ctx.moveTo(gx, 72); ctx.lineTo(gx, H - 56); ctx.stroke();
    }
    for (let gy = 96; gy < H - 56; gy += 64) {
      ctx.beginPath(); ctx.moveTo(64, gy); ctx.lineTo(W - 64, gy); ctx.stroke();
    }
    // Double moat perimeter
    ctx.strokeStyle = 'rgba(130, 184, 180, 0.65)';
    ctx.lineWidth = 5;
    ctx.strokeRect(56, 68, W - 112, H - 118);
    // Highlight Changzhou County School site
    ctx.fillStyle = 'rgba(214, 162, 62, 0.35)';
    ctx.fillRect(W * 0.56, H * 0.44, 130, 96);
    ctx.strokeStyle = '#f2cc68';
    ctx.lineWidth = 3;
    ctx.strokeRect(W * 0.56, H * 0.44, 130, 96);
    ctx.fillStyle = '#f6df96';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "STKaiti", serif';
    ctx.fillText('艺术创作 · 水巷与街坊', W / 2, 48);
    ctx.font = 'bold 22px "STKaiti", serif';
    ctx.fillText('桥边', W * 0.56 + 65, H * 0.44 + 54);
  } else if (kind === 'ink_landscape') {
    // Pingjiang Academy Library Mural: 《姑苏平江书韵图》
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#efe6cf');
    sky.addColorStop(1, '#dfd2b4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Distant misty Jiangnan mountains
    ctx.fillStyle = 'rgba(92, 114, 118, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.quadraticCurveTo(180, 170, 380, 270);
    ctx.quadraticCurveTo(560, 150, W, 290);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    // Canal & stone arch bridge silhouette
    ctx.fillStyle = 'rgba(72, 112, 114, 0.45)';
    ctx.fillRect(0, 380, W, 132);
    ctx.strokeStyle = '#4a3726';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(384, 410, 74, Math.PI, 0);
    ctx.stroke();
    // Golden ginkgo accents
    ctx.fillStyle = 'rgba(218, 156, 36, 0.72)';
    ctx.beginPath(); ctx.arc(150, 275, 58, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(620, 255, 52, 0, Math.PI * 2); ctx.fill();
    // Border & calligraphic title
    ctx.strokeStyle = '#4a2614';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    ctx.fillStyle = '#241c14';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px "STKaiti", serif';
    ctx.fillText('艺术创作 · 书院秋色', W / 2, 82);
    ctx.fillStyle = '#9e261c';
    ctx.fillRect(W - 95, 48, 34, 34);
    ctx.fillStyle = '#faf2de';
    ctx.font = 'bold 18px "STKaiti", serif';
    ctx.fillText('秋', W - 78, 71);
  } else if (kind === 'suzhou_caisson_frieze') {
    // Suzhou Polychrome Bagfu Frieze (苏式彩画)
    ctx.fillStyle = '#183f3d';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d4a63e';
    ctx.lineWidth = 18;
    ctx.strokeRect(14, 24, W - 28, H - 48);
    for (let i = 0; i < 6; i++) {
      const cx = 74 + i * 124;
      ctx.fillStyle = i % 2 === 0 ? '#8e241b' : '#24586c';
      ctx.beginPath();
      ctx.arc(cx, H / 2, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e5be58';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  } else if (kind === 'dragon_danbi') {
    // Carved Marble Cloud-Dragon Danbi Relief
    ctx.fillStyle = '#dcd9d0';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8b877d';
    ctx.lineWidth = 14;
    ctx.strokeRect(16, 16, W - 32, H - 32);
    ctx.strokeStyle = '#6c685f';
    ctx.lineWidth = 6;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(W / 2 + Math.sin(i * 1.4) * 90, 90 + i * 82, 68, 0.2, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#b49448';
    ctx.beginPath();
    ctx.arc(W / 2, 130, 32, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'ink_plum_bamboo') {
    // Mingluntang Pine-Bamboo-Plum Scholar Painting
    ctx.fillStyle = '#ebe1c8';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#3b2416';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    // Bamboo stalks
    ctx.strokeStyle = '#2f4b32';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(220, H - 40); ctx.lineTo(245, 70); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(270, H - 40); ctx.lineTo(290, 120); ctx.stroke();
    // Plum branch & blossoms
    ctx.strokeStyle = '#3c2b22';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(560, H - 60); ctx.quadraticCurveTo(460, 260, 380, 150); ctx.stroke();
    for (const [bx, by] of [[440, 240], [400, 180], [375, 145], [490, 290]]) {
      ctx.fillStyle = '#c43e36';
      ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#1f1a15';
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px "STKaiti", serif';
    ctx.fillText(title || '艺术创作 · 梅与竹', W / 2, 64);
  } else if (kind === 'campus_notice') {
    ctx.fillStyle = '#f6f3ea';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#184066';
    ctx.fillRect(0, 0, W, 94);
    ctx.fillStyle = '#f8df86';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "PingFang SC", sans-serif';
    ctx.fillText(title || '家长作品 · 校园故事', W / 2, 58, W - 72);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#222830';
    ctx.font = '24px "PingFang SC", sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, 44, 160 + i * 56, W - 88));
  } else if (kind === 'couplet') {
    ctx.fillStyle = '#2d140e';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = '#f0cc6c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = (title || '').split('');
    const step = (H - 80) / Math.max(1, chars.length);
    ctx.font = `bold ${Math.min(72, Math.floor(step * 0.82))}px "STKaiti", serif`;
    chars.forEach((ch, idx) => ctx.fillText(ch, W / 2, 44 + step * (idx + 0.5)));
  } else if (kind === 'youjian_gusu_screen') {
    // Real photo allin1_2.jpg: Giant multimedia screen "又见姑苏繁华梦" over aerial Suzhou Old City + North Temple Pagoda + canal bridge
    emissiveBoost = 0.85;
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.56);
    sky.addColorStop(0, '#1d72cc');
    sky.addColorStop(0.65, '#6cb7f0');
    sky.addColorStop(1, '#cbe7fa');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Soft white sky clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    for (const [cx, cy, rx, ry] of [[W*0.18, H*0.16, 110, 26], [W*0.52, H*0.12, 160, 32], [W*0.82, H*0.22, 130, 28]]) {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Distant skyline & greenery
    ctx.fillStyle = '#7ea6b8';
    ctx.fillRect(0, H * 0.44, W, H * 0.14);
    ctx.fillStyle = '#2d6e4e';
    ctx.fillRect(0, H * 0.52, W, H * 0.48);
    // Winding outer moat & canal (turquoise water)
    ctx.fillStyle = '#328ea4';
    ctx.beginPath();
    ctx.moveTo(W * 0.34, H);
    ctx.quadraticCurveTo(W * 0.62, H * 0.72, W, H * 0.56);
    ctx.lineTo(W, H * 0.78);
    ctx.quadraticCurveTo(W * 0.72, H * 0.86, W * 0.62, H);
    ctx.closePath();
    ctx.fill();
    // White stone arch bridge over moat
    ctx.fillStyle = '#ece9e1';
    ctx.beginPath();
    ctx.arc(W * 0.67, H * 0.82, 46, Math.PI, 0);
    ctx.lineTo(W * 0.76, H * 0.88);
    ctx.lineTo(W * 0.58, H * 0.88);
    ctx.closePath();
    ctx.fill();
    // White-wall grey-roof historic quarter blocks on left & center
    for (let i = 0; i < 18; i++) {
      const bx = 26 + (i % 6) * 62 + (Math.floor(i / 6) * 24);
      const by = H * 0.58 + Math.floor(i / 6) * 44;
      ctx.fillStyle = '#e8e5dc';
      ctx.fillRect(bx, by, 44, 24);
      ctx.fillStyle = '#2e343d';
      ctx.fillRect(bx - 3, by - 8, 50, 10);
    }
    // Iconic North Temple Pagoda (北寺塔) rising at center-right horizon
    const px = W * 0.58;
    ctx.fillStyle = '#7a3b2c';
    ctx.fillRect(px - 14, H * 0.38, 28, H * 0.18);
    ctx.fillStyle = '#242a34';
    for (let t = 0; t < 6; t++) {
      const tw = 38 - t * 3.5;
      ctx.fillRect(px - tw * 0.5, H * (0.53 - t * 0.026), tw, 6);
    }
    ctx.fillRect(px - 2, H * 0.32, 4, 28);
    // Lush green tree canopy clusters
    ctx.fillStyle = '#48984c';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc(W * (0.14 + i * 0.062), H * (0.64 + (i % 3) * 0.07), 22 + (i % 3) * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Typeset title for the imaginary exhibition.
    ctx.save();
    ctx.shadowColor = 'rgba(12, 42, 84, 0.72)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(H * 0.145)}px "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    ctx.fillText(title || '艺术创作 · 水城秋色', W * 0.5, H * 0.28);
    ctx.restore();
  } else if (kind === 'pingjiang_digital_pillar') {
    // Real photo allin2_1.jpg: Vertical glowing royal-blue animated 《平江图》 entrance screen
    emissiveBoost = 0.88;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a38e8');
    bg.addColorStop(0.55, '#1448d8');
    bg.addColorStop(1, '#08227a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Faint Song 《平江图》 map gridlines in upper half
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.14, H * 0.12, W * 0.72, H * 0.62);
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(W * (0.14 + i * 0.12), H * 0.12); ctx.lineTo(W * (0.14 + i * 0.12), H * 0.74); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W * 0.14, H * (0.12 + i * 0.10)); ctx.lineTo(W * 0.86, H * (0.12 + i * 0.10)); ctx.stroke();
    }
    // Nighttime Suzhou canal houses & red lantern reflections along lower sides
    ctx.fillStyle = '#182442';
    ctx.fillRect(0, H * 0.48, W * 0.26, H * 0.34);
    ctx.fillRect(W * 0.74, H * 0.48, W * 0.26, H * 0.34);
    ctx.fillStyle = '#ff6b4a';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(W * 0.78 + i * 16, H * 0.58, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Luminous blue canal reflections & black-ink central stele tablet
    ctx.fillStyle = 'rgba(20, 24, 40, 0.78)';
    ctx.fillRect(W * 0.32, H * 0.24, W * 0.36, H * 0.42);
    ctx.fillStyle = '#061542';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(W * 0.11)}px "STKaiti", serif`;
    ctx.fillText('画 巷 水', W * 0.5, H * 0.085);
    ctx.fillStyle = '#e8f4ff';
    ctx.font = `bold ${Math.round(W * 0.22)}px "STKaiti", "KaiTi", serif`;
    ['水', '巷', '画'].forEach((ch, idx) => {
      ctx.fillText(ch, W * 0.5, H * (0.34 + idx * 0.125));
    });
    // Upward animated chevron hint
    ctx.strokeStyle = 'rgba(220, 242, 255, 0.85)';
    ctx.lineWidth = 5;
    for (let k = 0; k < 2; k++) {
      const cy = H * (0.80 + k * 0.045);
      ctx.beginPath(); ctx.moveTo(W * 0.42, cy + 16); ctx.lineTo(W * 0.5, cy); ctx.lineTo(W * 0.58, cy + 16); ctx.stroke();
    }
  } else if (kind === 'pingjiang_stele_rubbing') {
    // Real photo sohu_11.jpg: Vertical backlit black-and-white Song dynasty 《平江图》 full stone stele rubbing
    emissiveBoost = 0.65;
    ctx.fillStyle = '#f2f3f5';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#14161b';
    ctx.fillRect(W * 0.08, H * 0.06, W * 0.84, H * 0.88);
    // Carved arched stele crown with twin dragons & central "平江圖" cartouche
    ctx.strokeStyle = 'rgba(218, 224, 232, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.22, W * 0.34, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#14161b';
    ctx.fillRect(W * 0.41, H * 0.11, W * 0.18, H * 0.13);
    ctx.strokeRect(W * 0.41, H * 0.11, W * 0.18, H * 0.13);
    ctx.fillStyle = '#e6eaf0';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(W * 0.095)}px "STKaiti", serif`;
    ['水', '巷', '画'].forEach((ch, idx) => ctx.fillText(ch, W * 0.5, H * (0.148 + idx * 0.036)));
    // Detailed rectangular Suzhou city moat & double-chessboard water-street grid
    ctx.strokeStyle = 'rgba(212, 220, 230, 0.62)';
    ctx.lineWidth = 3;
    ctx.strokeRect(W * 0.16, H * 0.28, W * 0.68, H * 0.58);
    ctx.strokeRect(W * 0.20, H * 0.31, W * 0.60, H * 0.52);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(205, 214, 226, 0.42)';
    for (let x = 1; x < 7; x++) {
      const lx = W * (0.20 + x * 0.085);
      ctx.beginPath(); ctx.moveTo(lx, H * 0.31); ctx.lineTo(lx, H * 0.83); ctx.stroke();
    }
    for (let y = 1; y < 12; y++) {
      const ly = H * (0.31 + y * 0.043);
      ctx.beginPath(); ctx.moveTo(W * 0.20, ly); ctx.lineTo(W * 0.80, ly); ctx.stroke();
    }
  } else if (kind === 'story_panel') {
    // Original questions for visitors.
    emissiveBoost = 0.68;
    ctx.fillStyle = '#c81c18';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, W - 32, H - 32);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = `bold ${Math.round(H * 0.092)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const panelLines = lines.length ? lines : ['桥下的水流向哪里？'];
    panelLines.forEach((ln, idx) => {
      ctx.fillText(ln, W * 0.09, H * (0.28 + idx * 0.16), W * 0.82);
    });
    ctx.textAlign = 'right';
    ctx.font = `bold ${Math.round(H * 0.082)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(title || '艺术创作', W * 0.91, H * 0.84);
  } else if (kind === 'exhibit_tall_banner') {
    // Real photos sohu_02/04/10/12/16.jpg: Tall vertical printed silk exhibition banners
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, accent || '#2e6c8e');
    grad.addColorStop(0.55, '#dce4ea');
    grad.addColorStop(1, accent || '#2e6c8e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Stylized Suzhou architectural vignette in upper half
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(W * 0.12, H * 0.08, W * 0.76, H * 0.36);
    ctx.fillStyle = 'rgba(30, 42, 58, 0.45)';
    ctx.beginPath();
    ctx.moveTo(W * 0.22, H * 0.44);
    ctx.lineTo(W * 0.50, H * 0.16);
    ctx.lineTo(W * 0.78, H * 0.44);
    ctx.closePath();
    ctx.fill();
    // Crisp dark readability scrim in lower half
    ctx.fillStyle = 'rgba(18, 30, 46, 0.48)';
    ctx.fillRect(0, H * 0.48, W, H * 0.52);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(W * 0.16)}px "STKaiti", "Noto Serif SC", serif`;
    ctx.fillText(title || '古城肌理', W * 0.5, H * 0.58);
    if (sub) {
      ctx.fillStyle = 'rgba(244, 230, 184, 0.92)';
      ctx.font = `600 ${Math.round(W * 0.068)}px "Segoe UI", "PingFang SC", sans-serif`;
      ctx.fillText(sub, W * 0.5, H * 0.65);
    }
    ctx.fillStyle = 'rgba(245, 247, 250, 0.92)';
    ctx.font = `${Math.round(W * 0.062)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, W * 0.5, H * (0.74 + idx * 0.065));
    });
    // Crisp white bottom weighted bar (sohu_02/12.jpg)
    ctx.fillStyle = '#f5f6f8';
    ctx.fillRect(0, H - 14, W, 14);
  } else if (kind === 'suzhou_law_matrix') {
    // Real photo sohu_10.jpg: "苏州名城保护法规体系" structured blue-white legislative matrix
    ctx.fillStyle = '#e9ecef';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#33465c';
    ctx.textAlign = 'left';
    ctx.font = `bold ${Math.round(H * 0.095)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText('艺术创作 · 看一座城', 48, 72);
    ctx.fillStyle = '#6c7c8e';
    ctx.font = `500 ${Math.round(H * 0.036)}px "Segoe UI", sans-serif`;
    ctx.fillText('LOOKING AT THE CITY', 48, 102);
    const cols = ['看屋顶', '走过桥', '听流水', '穿小巷'];
    const colW = (W - 96) / 4;
    cols.forEach((cTitle, ci) => {
      const cx = 48 + ci * colW;
      ctx.fillStyle = '#7e9bb6';
      ctx.fillRect(cx, 124, colW - 14, 40);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "PingFang SC", sans-serif';
      ctx.fillText(cTitle, cx + (colW - 14) * 0.5, 150);
      for (let r = 0; r < 6; r++) {
        ctx.fillStyle = r % 2 === 0 ? '#ffffff' : '#d6e3ef';
        ctx.fillRect(cx, 174 + r * 48, colW - 14, 40);
        ctx.fillStyle = '#3b5876';
        ctx.fillRect(cx + 8, 186 + r * 48, 10, 16);
      }
    });
  } else if (kind === 'skyline_heights_panel') {
    // Real photos sohu_02.jpg & sohu_12.jpg: White slanted elevation counter comparing Suzhou historic tower/hall heights
    ctx.fillStyle = '#f5f4f0';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 8;
    const pts = [
      { x: 0.10, h: 0.42, lbl: '罗汉院双塔' },
      { x: 0.25, h: 0.36, lbl: '玄妙观' },
      { x: 0.42, h: 0.78, lbl: '北寺塔' },
      { x: 0.58, h: 0.24, lbl: '殿宇' },
      { x: 0.74, h: 0.62, lbl: '瑞光塔' },
      { x: 0.89, h: 0.30, lbl: '盘门' },
    ];
    ctx.beginPath();
    ctx.moveTo(20, H * 0.86);
    pts.forEach((p) => {
      const px = W * p.x;
      ctx.lineTo(px - 36, H * 0.86);
      ctx.lineTo(px, H * (0.86 - p.h * 0.58));
      ctx.lineTo(px + 36, H * 0.86);
    });
    ctx.lineTo(W - 20, H * 0.86);
    ctx.stroke();
    ctx.textAlign = 'center';
    pts.forEach((p) => {
      const px = W * p.x;
      ctx.fillStyle = '#c9402e';
      ctx.font = 'bold 26px "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText("示意", px, H * 0.24);
      ctx.fillStyle = '#242930';
      ctx.font = 'bold 24px "PingFang SC", sans-serif';
      ctx.fillText(p.lbl, px, H * 0.36);
    });
  } else if (kind === 'planning_arch_proj') {
    // Real photos allin1_4.jpg & sohu_07.jpg: Curved projection arch "解读 苏州总体规划 / 古城保护脉络"
    emissiveBoost = 0.78;
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.28, 30, W * 0.5, H * 0.5, W * 0.6);
    bg.addColorStop(0, '#5a6066');
    bg.addColorStop(0.55, '#2b3036');
    bg.addColorStop(1, '#181c20');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Glowing white titles
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(H * 0.125)}px "STKaiti", "Noto Serif SC", serif`;
    ctx.fillText('艺术创作', W * 0.5, H * 0.30);
    ctx.fillText('沿着水巷看古城', W * 0.5, H * 0.45);
    // Horizontal golden flare line
    const fl = ctx.createLinearGradient(W * 0.15, 0, W * 0.85, 0);
    fl.addColorStop(0, 'rgba(255,255,255,0)');
    fl.addColorStop(0.5, 'rgba(255,244,210,0.85)');
    fl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fl;
    ctx.fillRect(W * 0.12, H * 0.36, W * 0.76, 4);
    // Colorful curved Suzhou landmark skyline panorama at bottom (Huqiu, Panmen, Beisita, Suzhou Museum, Gate of Orient)
    ctx.fillStyle = '#2d8842';
    ctx.fillRect(W * 0.08, H * 0.74, W * 0.84, H * 0.10);
    // Huqiu Pagoda (left)
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(W * 0.18, H * 0.58, 22, H * 0.24);
    // North Temple Pagoda (center)
    ctx.fillStyle = '#b64430';
    ctx.fillRect(W * 0.48, H * 0.52, 28, H * 0.30);
    // Suzhou Museum white geometric facade (center-right)
    ctx.fillStyle = '#f2f2f0';
    ctx.fillRect(W * 0.54, H * 0.66, 78, H * 0.16);
    // Gate of the Orient (far right)
    ctx.fillStyle = '#7cb6e8';
    ctx.fillRect(W * 0.76, H * 0.54, 44, H * 0.28);
    ctx.fillStyle = '#20262c';
    ctx.fillRect(W * 0.775, H * 0.64, 16, H * 0.18);
    // Water reflection band
    ctx.fillStyle = 'rgba(40, 74, 110, 0.62)';
    ctx.fillRect(W * 0.06, H * 0.84, W * 0.88, H * 0.14);
  } else if (kind === 'historic_districts_map') {
    // Real photo allin1_3.jpg: Curved white table "历史街区保护规划" with glowing blue moat & 5 highlighted districts
    emissiveBoost = 0.55;
    ctx.fillStyle = '#dfdbd4';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2b323b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "PingFang SC", sans-serif';
    ctx.fillText('艺术创作 · 街巷印象', W * 0.5, 58);
    // Outer blue moat polygon
    ctx.strokeStyle = '#3cb4e5';
    ctx.lineWidth = 8;
    ctx.fillStyle = '#53627a';
    ctx.fillRect(W * 0.36, H * 0.22, W * 0.28, H * 0.62);
    ctx.strokeRect(W * 0.36, H * 0.22, W * 0.28, H * 0.62);
    // Highlighted districts (Pingjiang cyan, Shantang cyan diagonal, Zhuozhengyuan/Changmen coral)
    ctx.fillStyle = '#4de8f0';
    ctx.fillRect(W * 0.54, H * 0.34, W * 0.09, H * 0.20);
    ctx.strokeStyle = '#4de8f0';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(W * 0.36, H * 0.30); ctx.lineTo(W * 0.22, H * 0.18); ctx.stroke();
    ctx.fillStyle = '#e06658';
    ctx.fillRect(W * 0.52, H * 0.24, W * 0.08, H * 0.08);
    ctx.fillRect(W * 0.38, H * 0.34, W * 0.07, H * 0.12);
    ctx.fillRect(W * 0.56, H * 0.58, W * 0.07, H * 0.12);
    // Labels
    ctx.fillStyle = '#1f2630';
    ctx.font = 'bold 20px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('河街并行', W * 0.33, H * 0.36);
    ctx.fillText('城门倒影', W * 0.33, H * 0.56);
    ctx.fillText('曲径通幽', W * 0.33, H * 0.76);
    ctx.textAlign = 'left';
    ctx.fillText('一窗一景', W * 0.67, H * 0.28);
    ctx.fillText('流水人家', W * 0.67, H * 0.46);
    ctx.fillText('石板小巷', W * 0.67, H * 0.68);
  } else if (kind === 'classical_gardens_map') {
    // Real photo sohu_16.jpg: Backlit tabletop map "苏州古典园林 · 百园之城"
    emissiveBoost = 0.72;
    ctx.fillStyle = '#eff2f5';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#48a4ec';
    ctx.fillRect(W * 0.18, H * 0.08, W * 0.64, H * 0.84);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(W * 0.24, H * 0.16, W * 0.52, H * 0.68);
    ctx.fillStyle = '#1e5a96';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "PingFang SC", sans-serif';
    ctx.fillText('艺术创作 · 园林一角', W * 0.5, H * 0.28);
    ctx.font = '20px "PingFang SC", sans-serif';
    ctx.fillText('隔着花窗，你能看见什么？', W * 0.5, H * 0.38);
    ctx.fillStyle = '#3874b4';
    ctx.font = 'bold 22px "PingFang SC", sans-serif';
    ctx.fillText('石径 · 花窗 · 池水 · 树影', W * 0.5, H * 0.76);
  } else if (kind === 'ring_moat_taohuawu') {
    // Real photo sohu_16.jpg: White wall behind sculptural arch "环古城风貌带 / 桃花坞历史文化片区"
    ctx.fillStyle = '#f2f2ef';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2d465c';
    ctx.textAlign = 'left';
    ctx.font = 'bold 30px "PingFang SC", sans-serif';
    ctx.fillText('画里的水岸', 40, 80);
    ctx.fillText('画里的街巷', W * 0.38, 80);
    ctx.fillStyle = '#5a6672';
    ctx.font = '17px "PingFang SC", sans-serif';
    ctx.fillText('河岸上的人家', 40, 122);
    ctx.fillText('桥洞里的倒影', 40, 152);
    ctx.fillText('长长的石板路', W * 0.38, 122);
    ctx.fillText('墙头的一枝花', W * 0.38, 152);
    // Vertical engineering strips on right (人民路综合整治 / 架空线整治入地)
    const strips = ['小桥', '流水', '人家'];
    strips.forEach((st, idx) => {
      const sx = W * (0.76 + idx * 0.075);
      ctx.fillStyle = '#e2e4e6';
      ctx.fillRect(sx, 175, 42, 290);
      ctx.fillStyle = '#384654';
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "PingFang SC", sans-serif';
      st.split('').forEach((ch, ci) => ctx.fillText(ch, sx + 21, 208 + ci * 32));
    });
    // Photo thumbnail swatches
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#4d826e' : '#3d6688';
      ctx.fillRect(40 + i * 134, 248, 118, 118);
    }
  } else if (kind === 'shantang_scroll') {
    // Real photos sohu_05/08/09/15.jpg: Continuous traditional painted scroll of Shantang Street
    emissiveBoost = 0.35;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#efe8d4');
    bg.addColorStop(1, '#dfd6bc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Winding Shantang Canal water across lower scroll
    ctx.fillStyle = '#8cb6b2';
    ctx.fillRect(0, H * 0.62, W, H * 0.24);
    // Continuous Jiangnan waterfront shops, white gables, grey pitched roofs, willow trees & bridges
    for (let i = 0; i < 24; i++) {
      const hx = i * (W / 24);
      const hh = 76 + (i % 4) * 24;
      ctx.fillStyle = '#f2eee2';
      ctx.fillRect(hx + 4, H * 0.62 - hh, W / 24 - 8, hh);
      ctx.fillStyle = '#3c4248';
      ctx.fillRect(hx, H * 0.62 - hh - 16, W / 24, 18);
      if (i % 3 === 0) {
        ctx.fillStyle = '#5a8a52';
        ctx.beginPath(); ctx.arc(hx + 20, H * 0.56, 28, 0, Math.PI * 2); ctx.fill();
      }
      if (i % 6 === 2) {
        // Stone arch bridge
        ctx.strokeStyle = '#6c685e';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(hx + 28, H * 0.78, 36, Math.PI, 0); ctx.stroke();
      }
    }
  } else if (kind === 'shantang_counter_top') {
    // Real photos sohu_05/08/15.jpg: White counter graphics "SHAN TANG STREET"
    ctx.fillStyle = '#f5f4f0';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#7c2e5a';
    ctx.textAlign = 'left';
    ctx.font = 'bold 54px "Segoe UI", "Arial Black", sans-serif';
    ctx.fillText('SHAN TANG STREET', 36, 98);
    ctx.fillStyle = '#b43026';
    ctx.font = 'bold 42px "STKaiti", serif';
    ctx.fillText('艺术创作 · 山塘街印象', 36, 178);
    ctx.fillStyle = '#2d343c';
    ctx.font = '24px "PingFang SC", sans-serif';
    ctx.fillText('一边是河，一边是街，白墙下是什么颜色的倒影？', 36, 276);
  } else if (kind === 'kiosk_ui_screen') {
    // Real photos allin2_2.jpg & allin2_3.jpg: Vertical dark-blue & gold Suzhou interactive touchscreen UI
    emissiveBoost = 0.85;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d2666');
    bg.addColorStop(0.55, '#1b4796');
    bg.addColorStop(1, '#10244d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(W * 0.13)}px "STKaiti", "Noto Serif SC", serif`;
    ctx.fillText(title || '塔寺保护', W * 0.5, H * 0.14);
    // Circular Suzhou pagoda emblem
    ctx.fillStyle = '#6eb8e8';
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.36, W * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f4d068';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#a83c2a';
    ctx.fillRect(W * 0.44, H * 0.24, W * 0.12, H * 0.20);
    // Bright yellow interactive menu pills (verified from allin2_2/2_3.jpg!)
    const menuItems = lines.length > 0 ? lines : ['长洲县学大成殿', '甲辰巷砖塔', '瑞光塔', '双塔'];
    menuItems.forEach((item, idx) => {
      const py = H * (0.58 + idx * 0.088);
      ctx.fillStyle = '#f5ca2e';
      ctx.fillRect(W * 0.16, py, W * 0.68, H * 0.066);
      ctx.fillStyle = '#182230';
      ctx.font = `bold ${Math.round(W * 0.062)}px "PingFang SC", sans-serif`;
      ctx.fillText(item, W * 0.5, py + H * 0.044);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = currentAnisotropy;
  textureCache.set(`art_${artKey}`, tex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: kind === 'dragon_danbi' ? 0.65 : emissiveBoost > 0 ? 0.32 : 0.52,
    metalness: 0.04,
    ...(emissiveBoost > 0
      ? { emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: emissiveBoost }
      : {}),
  });
  artworkMatCache.set(artKey, mat);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
}

/**
 * Real-Time Analog Wall Clock (hands rotate automatically with simMinutes!)
 */
export function createWallClockMesh(diameter = 0.62) {
  const grp = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#faf8f2';
  ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#242a34';
  ctx.lineWidth = 10;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = '#1d222a';
    ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92);
    ctx.lineTo(128 + Math.sin(a) * 108, 128 - Math.cos(a) * 108);
    ctx.stroke();
  }
  const dialTex = new THREE.CanvasTexture(c);
  dialTex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(diameter * 0.5, 24),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.45 })
  );
  grp.add(face);

  const hourHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, diameter * 0.25, 0.014),
    new THREE.MeshBasicMaterial({ color: 0x1a1e24 })
  );
  hourHand.geometry.translate(0, diameter * 0.11, 0.01);
  const minHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, diameter * 0.36, 0.014),
    new THREE.MeshBasicMaterial({ color: 0xb42a22 })
  );
  minHand.geometry.translate(0, diameter * 0.16, 0.014);
  grp.add(hourHand, minHand);

  return {
    mesh: grp,
    update(simMinutes) {
      const m = ((simMinutes % 720) + 720) % 720;
      const hrs = m / 60;
      const mins = m % 60;
      hourHand.rotation.z = -(hrs / 12) * Math.PI * 2;
      minHand.rotation.z = -(mins / 60) * Math.PI * 2;
    },
  };
}

/**
 * Simulated school gate display. Reuse the canvas across updates.
 */
export function createDynamicLedMesh(width = 5.1, height = 0.48) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xffb84d),
    emissiveMap: tex,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  let lastKey = '';

  function update(line1, line2 = '') {
    const key = `${line1}|${line2}`;
    if (key === lastKey) return;
    lastKey = key;
    ctx.fillStyle = '#0e1318';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#4e3518';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
    ctx.fillStyle = '#ffbe55';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(line1, c.width / 2, line2 ? 38 : 56);
    if (line2) {
      ctx.fillStyle = '#9be8d8';
      ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(line2, c.width / 2, 74);
    }
    tex.needsUpdate = true;
  }

  const { ledTop, ledBottom } = gateLines();
  update(ledTop, ledBottom);
  return { mesh, update };
}
