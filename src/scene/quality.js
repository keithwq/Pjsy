import * as THREE from 'three';

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    desc: '手机与老旧核显省电优先',
    maxDpr: 1.0,
    shadowSize: 1024,
    shadowType: THREE.PCFShadowMap,
    useBloom: false,
    maxActors: 36,
    maxEbikes: 10,
    maxAnisotropy: 2,
    npcFarThrottle: true,
    fallingLeaves: 48,
  },
  balanced: {
    id: 'balanced',
    label: '核显均衡',
    desc: '默认推荐：普通办公电脑核显流畅写实',
    maxDpr: 1.0,
    shadowSize: 1024,
    shadowType: THREE.PCFShadowMap,
    useBloom: false,
    maxActors: 55,
    maxEbikes: 16,
    maxAnisotropy: 4,
    npcFarThrottle: true,
    fallingLeaves: 85,
  },
  high: {
    id: 'high',
    label: '臻享',
    desc: '高分辨率、软阴影与泛光特效（独显）',
    maxDpr: 1.5,
    shadowSize: 2048,
    shadowType: THREE.PCFSoftShadowMap,
    useBloom: true,
    maxActors: 65,
    maxEbikes: 24,
    maxAnisotropy: 8,
    npcFarThrottle: false,
    fallingLeaves: 150,
  },
};

export function detectDefaultQuality(renderer) {
  const isCoarsePointer = typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 820);

  if (isCoarsePointer) {
    return 'low';
  }

  let gpuName = '';
  try {
    const gl = renderer?.getContext?.();
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
    if (dbg) {
      gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch {
    // Ignore context query errors
  }

  const lower = gpuName.toLowerCase();
  if (/swiftshader|llvmpipe|software|adreno|mali|powervr/.test(lower)) {
    return 'low';
  }

  // First hardware baseline: office iGPU & unknown desktop GPUs always start on 'balanced'
  // (maxDpr=1.0, 1024px PCF shadows, zero EffectComposer/Bloom FBO overhead).
  // Users on dedicated GPUs can manually opt into 'high' (臻享).
  return 'balanced';
}
