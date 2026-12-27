import * as THREE from 'three';
import { bakeGpuMasterWatercolorLut } from './gpuMasterLut';

const FALLBACK_WHITE_TEX = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
FALLBACK_WHITE_TEX.needsUpdate = true;

const FALLBACK_LUT_TEX = new THREE.DataTexture(new Uint8Array(4 * 4 * 4).fill(128), 4, 4, THREE.RGBAFormat);
FALLBACK_LUT_TEX.wrapS = THREE.RepeatWrapping;
FALLBACK_LUT_TEX.wrapT = THREE.RepeatWrapping;
FALLBACK_LUT_TEX.needsUpdate = true;

const FALLBACK_CRAFT_TEX = new THREE.DataTexture(new Uint8Array(4 * 4 * 4).fill(128), 4, 4, THREE.RGBAFormat);
FALLBACK_CRAFT_TEX.wrapS = THREE.RepeatWrapping;
FALLBACK_CRAFT_TEX.wrapT = THREE.RepeatWrapping;
FALLBACK_CRAFT_TEX.needsUpdate = true;

/**
 * Shared global uniforms driving the entire Wen Zhengming Xuan-Paper Watercolor Engine.
 * High-key luminous Jiangnan celadon-morning / golden-autumn atmosphere (SPEC §4.1 & §4.2).
 */
export interface WumenWatercolorGlobals {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyTint: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uPaperColor: { value: THREE.Color };
  uDuskGlow: { value: number };
  tNoiseLut: { value: THREE.Texture };
  tCraftMicro: { value: THREE.Texture };
  tShadowMap: { value: THREE.Texture };
  uShadowMatrix: { value: THREE.Matrix4 };
  uShadowTexel: { value: number };
  uHorizonFogStart: { value: number };
  uHorizonFogEnd: { value: number };
}

export const WUMEN_GLOBALS: WumenWatercolorGlobals = {
  uTime: { value: 0 },
  // Oblique golden autumn sun from SE-South-High casting crisp diagonal watercolor shadows across courtyard!
  uSunDir: { value: new THREE.Vector3(0.50, 0.68, 0.53).normalize() },
  uSunColor: { value: new THREE.Color('#FFF2D6') },    // Warm 4300K golden autumn sun
  uSkyTint: { value: new THREE.Color('#DCE7EE') },     // Luminous Jiangnan celadon-mist sky
  uShadowTint: { value: new THREE.Color('#6A7B8E') },  // Translucent cool mineral slate-blue watercolor shadow!
  uPaperColor: { value: new THREE.Color('#F3EAD8') },  // SPEC §4.1 Wen Zhengming warm antique silk (#F3EAD8)
  uDuskGlow: { value: 0.0 },
  tNoiseLut: { value: FALLBACK_LUT_TEX },
  tCraftMicro: { value: FALLBACK_CRAFT_TEX },
  tShadowMap: { value: FALLBACK_WHITE_TEX },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowTexel: { value: 1.0 / 2048.0 },
  uHorizonFogStart: { value: 115.0 },
  uHorizonFogEnd: { value: 245.0 },
};

let lutInitialized = false;

/**
 * Progressive 2-stage GPU LUT boot + 4-channel seamless Gongbi Micro-Craft Atlas loader:
 * - Synchronous 256x256 instant frame-0 LUT (< 2ms)
 * - Async idle upgrade to full 1024x1024 ultra-fine Master LUT
 * - Seamless 1024x1024 RGBA `wumen_craft_micro_2k.png` (R=chiseled granite, G=timber+lacquer, B=bark 解索皴, A=plaster+silk)
 */
export function initWumenMasterLut(renderer: THREE.WebGLRenderer): void {
  if (lutInitialized) return;
  lutInitialized = true;

  const fastTex = bakeGpuMasterWatercolorLut(renderer, 256);
  WUMEN_GLOBALS.tNoiseLut.value = fastTex;

  const texLoader = new THREE.TextureLoader();
  texLoader.load(
    './assets/textures/wumen_craft_micro_2k.png',
    (tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      WUMEN_GLOBALS.tCraftMicro.value = tex;
    },
    undefined,
    () => {
      // Retain neutral fallback if texture unavailable
    },
  );

  const scheduleUpgrade =
    typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
      ? (fn: () => void) => window.requestIdleCallback(fn, { timeout: 600 })
      : (fn: () => void) => setTimeout(fn, 180);

  scheduleUpgrade(() => {
    try {
      const gl = renderer.getContext();
      if (gl && gl.isContextLost()) return;
      const hiTex = bakeGpuMasterWatercolorLut(renderer, 1024);
      WUMEN_GLOBALS.tNoiseLut.value = hiTex;
      if (fastTex.userData?.renderTarget) {
        (fastTex.userData.renderTarget as THREE.WebGLRenderTarget).dispose();
      } else {
        fastTex.dispose();
      }
    } catch {
      // Keep 256x256 LUT if context unavailable
    }
  });
}

export function bindWumenGlobals<T extends THREE.ShaderMaterial>(mat: T): T {
  Object.assign(mat.uniforms, WUMEN_GLOBALS);
  return mat;
}
