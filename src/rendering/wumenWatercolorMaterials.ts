import * as THREE from 'three';
import { bindWumenGlobals, WUMEN_GLOBALS } from './watercolorGlobals';

export const ARCH_SURFACE = {
  STANDARD: 0,
  ASHLAR_STONE: 1,
  ROOF_TILE: 2,
  WHITE_PLASTER: 3,
  CHESTNUT_TIMBER: 4,
  GINKGO_BARK_WHITEWASH: 5,
  LAWN_MINERAL: 6,
  HORIZON_SILK_GROUND: 7,
  GUSU_STREET_WASH: 8,
  CYPRESS_BARK: 9,
  PLAQUE_GOLD_LACQUER: 10,
  SANCTUM_INTERIOR: 11,
  CARVED_STONE_RELIEF: 12,
} as const;

export type ArchSurfaceType = (typeof ARCH_SURFACE)[keyof typeof ARCH_SURFACE];

export const WC_SHARED_SHADOW_AND_GOBO_GLSL = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTint;
  uniform vec3 uShadowTint;
  uniform vec3 uPaperColor;
  uniform float uDuskGlow;
  uniform sampler2D tNoiseLut;
  uniform sampler2D tCraftMicro;
  uniform sampler2D tShadowMap;
  uniform mat4 uShadowMatrix;
  uniform float uShadowTexel;
  uniform float uHorizonFogStart;
  uniform float uHorizonFogEnd;

  const float UnpackDownscale = 255.0 / 256.0;
  const vec4 PackFactors = vec4(256.0 * 256.0 * 256.0, 256.0 * 256.0, 256.0, 1.0);
  const vec4 UnpackFactors4 = vec4(UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a);

  float wcUnpackDepth(const in vec4 v) {
    return dot(v, UnpackFactors4);
  }

  // 8-Tap Interleaved-Gradient-Rotated Vogel-Disk Soft Watercolor Shadow Penumbra (tuned for fine 3cm rafters & mullions!)
  float sampleWatercolorShadow(vec3 worldPos, vec3 worldNormal) {
    vec4 sc = uShadowMatrix * vec4(worldPos + worldNormal * 0.032, 1.0);
    vec3 proj = sc.xyz / max(sc.w, 0.0001);
    float cmp = proj.z - 0.00048;
    if (proj.x <= 0.002 || proj.x >= 0.998 || proj.y <= 0.002 || proj.y >= 0.998 || cmp >= 0.999) {
      return 1.0;
    }
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float rot = ign * 6.2831853;
    float r = uShadowTexel * 2.15;
    float s = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float rad = sqrt((fi + 0.5) * 0.125) * r;
      float th = fi * 2.39996323 + rot;
      s += step(cmp, wcUnpackDepth(texture(tShadowMap, proj.xy + vec2(cos(th), sin(th)) * rad)));
    }
    return s * 0.125;
  }

  // Animated lacy ginkgo & cypress canopy dappled sunlight gobo across courtyard stone, walls & lawns!
  float sampleCanopyGobo(vec3 worldPos, vec3 sunDir, float time) {
    float tPlane = max(0.0, (9.5 - worldPos.y) / max(sunDir.y, 0.25));
    vec2 canopyXZ = worldPos.xz + sunDir.xz * tPlane;

    // Aligned strictly to GIS east & west ginkgo avenues (|X| in [13..28], Z in [-46..36]) + twin cypresses!
    float inGinkgoAvenue = smoothstep(11.0, 16.0, abs(canopyXZ.x))
                         * (1.0 - smoothstep(26.0, 32.0, abs(canopyXZ.x)))
                         * smoothstep(-52.0, -42.0, canopyXZ.y)
                         * (1.0 - smoothstep(32.0, 40.0, canopyXZ.y));
    float inCypressZone = exp(-dot(canopyXZ - vec2(-4.4, 2.4), canopyXZ - vec2(-4.4, 2.4)) * 0.11)
                        + exp(-dot(canopyXZ - vec2( 4.6, 2.2), canopyXZ - vec2( 4.6, 2.2)) * 0.11);
    float zone = clamp(inGinkgoAvenue + inCypressZone * 0.92, 0.0, 1.0) * (1.0 - smoothstep(7.5, 12.0, worldPos.y));
    if (zone < 0.015) return 1.0;

    vec2 windShift = vec2(sin(time * 0.85) * 0.018, cos(time * 0.72) * 0.015);
    float dapple = texture(tNoiseLut, canopyXZ * 0.11 + windShift).a;
    return mix(1.0, mix(0.66, 1.12, smoothstep(0.26, 0.74, dapple)), zone * 0.78);
  }

  // Warm interior palace-lantern candle bounce inside Dacheng Hall's central ajar doors
  vec3 evaluateSanctumWarmLight(vec3 worldPos, vec3 worldN, float duskGlow) {
    if (worldPos.z > -10.8 || worldPos.z < -28.0 || abs(worldPos.x) > 10.0 || worldPos.y < 0.8 || worldPos.y > 6.5) {
      return vec3(0.0);
    }
    vec3 L1 = vec3(-1.35, 4.35, -16.1) - worldPos;
    vec3 L2 = vec3( 1.35, 4.35, -16.1) - worldPos;
    float d1 = dot(L1, L1);
    float d2 = dot(L2, L2);
    float n1 = max(dot(worldN, L1 * inversesqrt(max(d1, 0.05))), 0.0) * 0.68 + 0.32;
    float n2 = max(dot(worldN, L2 * inversesqrt(max(d2, 0.05))), 0.0) * 0.68 + 0.32;
    float att = n1 / (1.0 + d1 * 0.19) + n2 / (1.0 + d2 * 0.19);
    return vec3(1.0, 0.56, 0.18) * (att * (0.48 + 0.60 * duskGlow));
  }
`;

let partSeedCounter = 1;

export interface WumenArchMaterialOptions {
  color?: string;
  map?: THREE.Texture | null;
  surfaceType?: ArchSurfaceType;
  inkAffinity?: number;
  washScale?: number;
  washStrength?: number;
  wetEdgeStrength?: number;
  paperBleed?: number;
  whitewashHeight?: number;
  microNormalStrength?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
}

/**
 * 10x Museum-Grade Wen Zhengming Gongbi-Jiehua Xuan-Paper Watercolor Uber Material (WebGL2 GLSL3 MRT):
 * - Consumes vertex-baked COLOR_0 = (rayAO, exactCurv, partId) from Blender/procedural builders!
 * - Dual-octave seamless 4-channel `tCraftMicro` (chiseled granite, aged timber+lacquer, twisted bark, lime plaster)
 * - 8-Step Binary-Refined GPU Parallax Occlusion Micro-Relief (POM) + 3-Tap Micro-Crevice Self-Shadowing (< 42m)
 * - Dedicated museum-grade modes for Carved Gold-Lacquer Plaques, Deep Atmospheric Sanctum, Carved Stone Relief,
 *   and Helical Twisted Dragon Cypress Bark (`拧筋苍柏解索皴`).
 * - Albedo-gated sky bounce (ZERO milky grey washout on dark plaques, beams, or shadowed recesses!).
 */
export function createWumenArchMaterial({
  color = '#ECE5D8',
  map = null,
  surfaceType = ARCH_SURFACE.STANDARD,
  inkAffinity = 0.72,
  washScale = 0.11,
  washStrength = 0.15,
  wetEdgeStrength = 0.26,
  paperBleed = 0.22,
  whitewashHeight = -10.0,
  microNormalStrength = 0.28,
  vertexColors = true,
  side = THREE.FrontSide,
}: WumenArchMaterialOptions = {}): THREE.ShaderMaterial {
  const defaultPartId = ((partSeedCounter++ * 0.6180339887) % 0.86) + 0.08;

  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
  }

  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side,
    vertexColors,
    defines: {
      ...(map ? { HAS_ATLAS_MAP: 1 } : {}),
      ...(vertexColors ? { HAS_BAKED_VCOL: 1 } : {}),
    },
    uniforms: {
      ...WUMEN_GLOBALS,
      uBaseColor: { value: new THREE.Color().setStyle(color, THREE.SRGBColorSpace) },
      tAtlas: { value: map },
      uSurfaceType: { value: surfaceType },
      uInkAffinity: { value: inkAffinity },
      uWashScale: { value: washScale },
      uWashStrength: { value: washStrength },
      uWetEdge: { value: wetEdgeStrength },
      uPaperBleed: { value: paperBleed },
      uWhitewashH: { value: whitewashHeight },
      uMicroNormStr: { value: microNormalStrength },
      uDefaultPartId: { value: defaultPartId },
    },
    vertexShader: /* glsl */ `
      uniform float uDefaultPartId;

      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      out vec3 vViewNormal;
      out vec3 vViewPos;
      out vec3 vWorldView;
      out vec2 vUv;
      out vec3 vBakedMeta;

      void main() {
        vUv = uv;
        #ifdef HAS_BAKED_VCOL
          vBakedMeta = color.rgb;
        #else
          vBakedMeta = vec3(0.92, 0.50, uDefaultPartId);
        #endif

        vec4 localPos = vec4(position, 1.0);
        vec3 objN = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          mat3 im3 = mat3(instanceMatrix);
          vec3 s2 = vec3(dot(im3[0], im3[0]), dot(im3[1], im3[1]), dot(im3[2], im3[2]));
          objN = im3 * (objN / max(s2, vec3(0.0001)));
        #endif

        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vWorldView = cameraPosition - wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objN);
        vViewNormal = normalize((viewMatrix * vec4(vWorldNormal, 0.0)).xyz);

        vec4 mvPos = viewMatrix * wp;
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalId;

      in vec3 vWorldPos;
      in vec3 vWorldNormal;
      in vec3 vViewNormal;
      in vec3 vViewPos;
      in vec3 vWorldView;
      in vec2 vUv;
      in vec3 vBakedMeta;

      uniform vec3 uBaseColor;
      #ifdef HAS_ATLAS_MAP
        uniform sampler2D tAtlas;
      #endif
      uniform int uSurfaceType;
      uniform float uInkAffinity;
      uniform float uWashScale;
      uniform float uWashStrength;
      uniform float uWetEdge;
      uniform float uPaperBleed;
      uniform float uWhitewashH;
      uniform float uMicroNormStr;

      ${WC_SHARED_SHADOW_AND_GOBO_GLSL}

      // Samples the dedicated domain-specific micro-craft height channel from tCraftMicro
      float sampleCraftHeight(vec2 uvCraft, int surfType) {
        vec4 cm = texture(tCraftMicro, uvCraft);
        if (surfType == 1 || surfType == 12) return cm.r;           // Chiseled Jinshan granite
        if (surfType == 4) return cm.g;                             // Aged timber + lacquer crackle
        if (surfType == 5 || surfType == 9) return cm.b;            // Braided 解索皴 bark
        if (surfType == 3) return cm.a;                             // Hand-troweled lime plaster
        if (surfType == 2) return mix(cm.r, cm.a, 0.45);            // Kiln clay roof tile pore
        return mix(cm.r, cm.a, 0.5);
      }

      void main() {
        float rayAO = clamp(vBakedMeta.x, 0.22, 1.0);
        float exactCurv = clamp(vBakedMeta.y, 0.0, 1.0);
        float partId = vBakedMeta.z;

        vec3 worldN = normalize(vWorldNormal);
        vec3 viewN = normalize(vViewNormal);
        if (!gl_FrontFacing) {
          worldN = -worldN;
          viewN = -viewN;
        }
        float viewDist = length(vViewPos);
        vec3 worldV = normalize(vWorldView);

        // =====================================================================
        // DEDICATED MUSEUM-GRADE SHADER PATH: DEEP ATMOSPHERIC CONFUCIAN SANCTUM
        // Replaces the flat bright orange Sanctum_Glow box with deep lacquered shadows
        // and warm radial palace-lantern candle radiance!
        // =====================================================================
        if (uSurfaceType == 11) {
          // Radial distance from the dual central palace lanterns hanging at (±1.15, 4.15, -16.4)
          float dLanternL = length((vWorldPos.xy - vec2(-1.05, 4.15)) * vec2(0.85, 0.72));
          float dLanternR = length((vWorldPos.xy - vec2( 1.05, 4.15)) * vec2(0.85, 0.72));
          float dCenter = length((vWorldPos.xy - vec2(0.0, 3.65)) * vec2(0.55, 0.48));
          float lanternAura = exp(-dLanternL * 0.95) * 0.65 + exp(-dLanternR * 0.95) * 0.65 + exp(-dCenter * 0.55) * 0.52;
          float flicker = 0.96 + 0.04 * sin(uTime * 3.1 + vWorldPos.x * 2.2);

          // Recessed inner dark lacquer hall shadow -> rich warm amber candlelight core!
          vec3 deepSanctumLacquer = vec3(0.048, 0.022, 0.014);
          vec3 warmCinnabarGlow = vec3(0.46, 0.17, 0.045);
          vec3 candleGoldCore = vec3(0.95, 0.62, 0.19);

          float washTex = texture(tNoiseLut, vWorldPos.xy * 0.25).g;
          float woodTex = texture(tCraftMicro, vWorldPos.xy * 0.65).g;
          // Subtle inner gilded vertical pillar & beam silhouette modulation inside the sanctum depth
          float colRib = smoothstep(0.68, 0.95, abs(sin(vWorldPos.x * 2.4)));
          vec3 col = mix(deepSanctumLacquer, warmCinnabarGlow, clamp(lanternAura * 0.78, 0.0, 1.0));
          col = mix(col, candleGoldCore, clamp(pow(lanternAura, 1.85) * 0.82 * flicker, 0.0, 0.92));
          // Vertical height falloff: warm near lanterns & upper coffered ceiling, deeper near floor
          float floorDark = smoothstep(1.50, 3.10, vWorldPos.y);
          col *= (0.42 + 0.68 * floorDark) * (0.88 + 0.20 * washTex) * (0.90 + 0.18 * woodTex);
          col = mix(col, col * 0.72, colRib * 0.22);

          gColor = vec4(col, 0.16);
          gNormalId = vec4(viewN * 0.5 + 0.5, 0.0);
          return;
        }

        // Triplanar world projection for seamless GPU Parallax Occlusion Micro-Relief (ZERO UV stretch!)
        vec2 lutCoord;
        vec2 pomView2D;
        vec2 sunDir2D;
        if (abs(worldN.y) > 0.55) {
          lutCoord = vWorldPos.xz;
          pomView2D = worldV.xz / max(abs(worldV.y), 0.32);
          sunDir2D = uSunDir.xz;
        } else if (abs(worldN.x) > abs(worldN.z)) {
          lutCoord = vWorldPos.zy;
          pomView2D = worldV.zy / max(abs(worldV.x), 0.32);
          sunDir2D = uSunDir.zy;
        } else {
          lutCoord = vWorldPos.xy;
          pomView2D = worldV.xy / max(abs(worldV.z), 0.32);
          sunDir2D = uSunDir.xy;
        }
        pomView2D = clamp(pomView2D, vec2(-1.65), vec2(1.65));

        vec2 microFreq = vec2(1.35, 1.35);
        float pomDepthScale = 0.008;
        if (uSurfaceType == 1 || uSurfaceType == 12) {
          microFreq = vec2(1.45, 1.45);
          pomDepthScale = 0.015; // Hand-chiseled Suzhou Jinshan granite grooves!
        } else if (uSurfaceType == 2) {
          microFreq = vec2(2.2, 2.2);
          pomDepthScale = 0.012; // Hand-fired Jiangnan clay roof-tile pores
        } else if (uSurfaceType == 3) {
          microFreq = vec2(0.85, 0.65);
          pomDepthScale = 0.007; // Hand-troweled clam-shell lime plaster
        } else if (uSurfaceType == 4) {
          microFreq = vec2(1.95, 0.62);
          pomDepthScale = 0.011; // Aged nanmu/chestnut timber vessels + lacquer crackle
        } else if (uSurfaceType == 5 || uWhitewashH > 0.0) {
          microFreq = vec2(1.65, 0.68);
          pomDepthScale = 0.022; // Deeply furrowed century-old ginkgo bark plates!
        } else if (uSurfaceType == 9) {
          microFreq = vec2(1.85, 0.72);
          pomDepthScale = 0.026; // Helical braided peeling Dragon Cypress bark!
        }

        // 8-Step Binary-Refined GPU Parallax Occlusion Raymarch + 3-Tap Micro-Crevice Self-Shadowing (extended to 42m!)
        bool hasPom = (uSurfaceType == 1 || uSurfaceType == 2 || uSurfaceType == 3 || uSurfaceType == 4 || uSurfaceType == 5 || uSurfaceType == 9 || uSurfaceType == 12 || uWhitewashH > 0.0);
        float pomFade = hasPom ? (1.0 - smoothstep(18.0, 42.0, viewDist)) : 0.0;
        vec2 mUv = lutCoord * microFreq;
        float microSelfShadow = 1.0;

        if (pomFade > 0.01) {
          vec2 stepUv = (-pomView2D * pomDepthScale * pomFade) / 8.0;
          vec2 curUv = mUv;
          vec2 prevUv = curUv;
          float layerH = 1.0;
          float prevMapH = sampleCraftHeight(curUv, uSurfaceType);
          float curMapH = prevMapH;
          for (int s = 0; s < 8; s++) {
            if (layerH <= curMapH) break;
            prevUv = curUv;
            prevMapH = curMapH;
            curUv += stepUv;
            layerH -= 0.125;
            curMapH = sampleCraftHeight(curUv, uSurfaceType);
          }
          float loH = layerH;
          float hiH = layerH + 0.125;
          vec2 loUv = curUv;
          vec2 hiUv = prevUv;
          for (int b = 0; b < 2; b++) {
            vec2 midUv = 0.5 * (loUv + hiUv);
            float midH = 0.5 * (loH + hiH);
            float midMap = sampleCraftHeight(midUv, uSurfaceType);
            if (midH <= midMap) {
              loUv = midUv; loH = midH; curMapH = midMap;
            } else {
              hiUv = midUv; hiH = midH; prevMapH = midMap;
            }
          }
          float afterDiff = curMapH - loH;
          float beforeDiff = hiH - prevMapH;
          float wPom = clamp(afterDiff / max(afterDiff + beforeDiff, 0.0001), 0.0, 1.0);
          mUv = mix(loUv, hiUv, wPom);

          // 3-tap micro-crevice self-shadowing along projected sun vector!
          float hBase = sampleCraftHeight(mUv, uSurfaceType);
          vec2 sStep = normalize(sunDir2D + vec2(0.0001)) * (1.5 / 1024.0);
          float hSun1 = sampleCraftHeight(mUv + sStep, uSurfaceType);
          float hSun2 = sampleCraftHeight(mUv + sStep * 2.4, uSurfaceType);
          float hSun3 = sampleCraftHeight(mUv + sStep * 4.2, uSurfaceType);
          float occCrevice = max(0.0, max(hSun1 - hBase, max((hSun2 - hBase) * 0.78, (hSun3 - hBase) * 0.54)));
          microSelfShadow = 1.0 - clamp(occCrevice * 1.85 * pomFade, 0.0, 0.28);
        }

        vec4 lutMacro = texture(tNoiseLut, lutCoord * uWashScale);
        vec4 lutMicro = texture(tNoiseLut, mUv * 0.75 + vec2(0.37, 0.71));
        vec4 craftLo = texture(tCraftMicro, mUv);
        vec4 craftHi = texture(tCraftMicro, mUv * 2.65 + vec2(0.41, 0.19));
        float washCloud = lutMacro.g;
        float craftH = sampleCraftHeight(mUv, uSurfaceType);
        float mineralGran = mix(lutMicro.r, craftH, hasPom ? 0.65 : 0.25);
        float paperTooth = lutMicro.r;

        vec3 albedo = uBaseColor;
        float microInkBoost = 0.0;
        float microFade = (1.0 - smoothstep(22.0, 52.0, viewDist)) * uMicroNormStr;
        float nearDetailFade = 1.0 - smoothstep(22.0, 50.0, viewDist);

        #ifdef HAS_ATLAS_MAP
          vec4 texCol = texture(tAtlas, vUv);
          albedo *= texCol.rgb;
        #endif

        // =====================================================================
        // DEDICATED MUSEUM-GRADE SHADER PATH: CARVED GOLD-LEAF & EBONY LACQUER PLAQUES
        // Keeps 「德润文光」 & 「大成殿」 rich obsidian-indigo lacquer + radiant burnished
        // mineral gold-leaf calligraphy with 3D carved bevel luster even under deep eaves!
        // =====================================================================
        if (uSurfaceType == 10) {
          float lumTex = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
          float goldChroma = max(0.0, (albedo.r - albedo.b) * 1.45);
          // Smooth mask isolating carved gold-leaf calligraphy & huiwen border from dark ebony lacquer
          float isGold = smoothstep(0.08, 0.28, goldChroma) * smoothstep(0.06, 0.24, lumTex);
          // Vermilion carved seal stamp 「長洲學宮」 mask
          float isSeal = smoothstep(0.14, 0.34, albedo.r - albedo.g * 1.15) * (1.0 - isGold * 0.65);

          // Analytical 3D carved gold stroke bevel normal from screen-space texture luminance gradient!
          vec2 gGrad = clamp(vec2(dFdx(lumTex), dFdy(lumTex)) * 3.8 * nearDetailFade, vec2(-0.35), vec2(0.35));
          viewN = normalize(viewN + vec3(-gGrad.x, gGrad.y, 0.0));

          // Direct sun + warm sunlit courtyard upward bounce so eave-shaded plaques stay luminous & legible!
          float ndlP = max(dot(worldN, uSunDir), 0.0);
          float shP = (ndlP > 0.01) ? sampleWatercolorShadow(vWorldPos, worldN) : 0.0;
          float plaqueLight = mix(0.76, 1.14, ndlP * (0.28 + 0.72 * shP));

          // Subtle antique HORIZONTAL hardwood lacquer grain + satin clearcoat Fresnel sheen
          float lacqGrain = texture(tCraftMicro, vec2(lutCoord.y * 1.45, lutCoord.x * 0.42)).g;
          float fresP = pow(1.0 - clamp(abs(dot(worldN, worldV)), 0.0, 1.0), 3.0);
          vec3 H_p = normalize(uSunDir + worldV);
          vec3 H_bounce = normalize(normalize(vec3(0.15, -0.45, 0.88)) + worldV);
          float goldSpec = pow(max(dot(worldN, H_p), 0.0), 14.0) * 0.42
                         + pow(max(dot(worldN, H_bounce), 0.0), 9.0) * 0.34;

          // Deep velvety obsidian-indigo lacquer background (ZERO milky grey lift!)
          vec3 lacquerCol = albedo * (0.86 + 0.26 * lacqGrain) * mix(0.84, 1.08, plaqueLight);
          lacquerCol += vec3(0.018, 0.024, 0.032) * fresP;

          // Radiant burnished mineral gold leaf (赤金泥金) catching courtyard sun bounce!
          vec3 goldCol = albedo * vec3(1.18, 1.12, 0.96) * (0.94 + 0.22 * plaqueLight + goldSpec * 0.55);
          goldCol += vec3(0.28, 0.20, 0.055) * (0.24 + 0.42 * fresP) * isGold;

          // Authentic cinnabar stone-seal ink
          vec3 sealCol = albedo * vec3(1.12, 0.96, 0.92) * (0.90 + 0.18 * plaqueLight);

          vec3 finalPlaque = mix(lacquerCol, goldCol, isGold);
          finalPlaque = mix(finalPlaque, sealCol, isSeal * 0.85);
          finalPlaque *= (0.94 + 0.12 * washCloud);

          gColor = vec4(finalPlaque, 0.46);
          gNormalId = vec4(viewN * 0.5 + 0.5, partId);
          return;
        }

        // =====================================================================
        // SURFACE-SPECIFIC 10x WEN ZHENGMING GONGBI-JIEHUA CRAFT CHARACTER
        // =====================================================================
        if (uSurfaceType == 1 || uSurfaceType == 12) {
          // 10x Suzhou Jinshan Granite (剁斧金山石 · 矿物微粒 · 百年踏磨飞白 · 青苔雨渍)
          float stoneShift = fract(partId * 13.7) - 0.5;
          float hueShift = fract(partId * 29.3) - 0.5;
          float chiselLo = craftLo.r;
          float chiselHi = craftHi.r;
          float chiselMix = mix(chiselLo, chiselHi, 0.44);
          float cunStreak = texture(tNoiseLut, vec2(lutCoord.x * 0.46, lutCoord.y * 1.25) + vec2(washCloud * 0.14)).g;

          albedo *= vec3(
            0.97 + stoneShift * 0.13 + hueShift * 0.045,
            0.99 + stoneShift * 0.12,
            1.01 + stoneShift * 0.12 - hueShift * 0.045
          );
          // Multi-scale chiseled hammer marks + dry-brush Cun (斧劈干擦皴 + 细剁斧石面)
          albedo = mix(albedo * 0.87, albedo * 1.07, smoothstep(0.22, 0.78, cunStreak));
          albedo *= (0.89 + 0.22 * chiselMix * nearDetailFade + 0.11 * (1.0 - nearDetailFade));

          // Extra carved relief derivative bump for Imperial Danbi & Carved Stone Reliefs (uSurfaceType == 12)
          if (uSurfaceType == 12) {
            float rLum = dot(albedo, vec3(0.299, 0.587, 0.114));
            vec2 rGrad = clamp(vec2(dFdx(rLum), dFdy(rLum)) * 4.5 * nearDetailFade, vec2(-0.42), vec2(0.42));
            viewN = normalize(viewN + vec3(-rGrad.x, rGrad.y, 0.0));
            // Subtle Huaqing ink wash nestled inside deeply carved stone recesses
            float carveRecess = smoothstep(0.56, 0.30, rLum);
            albedo = mix(albedo, albedo * vec3(0.84, 0.89, 0.91), carveRecess * 0.34);
          }

          // Fine Gongbi Running-Bond Suzhou Jinshan Granite Flagstone Coursing on Courtyard Paving (< 44m)!
          if (uSurfaceType == 1 && worldN.y > 0.84 && viewDist < 44.0) {
            float rowIdx = floor(vWorldPos.z / 0.48);
            float colX = vWorldPos.x + mod(rowIdx, 2.0) * 0.48;
            float colIdx = floor(colX / 0.96);
            float uStone = fract(colX / 0.96);
            float vStone = fract(vWorldPos.z / 0.48);
            float fwU = max(fwidth(colX / 0.96), 0.002);
            float fwV = max(fwidth(vWorldPos.z / 0.48), 0.002);
            float nyqStone = (1.0 - smoothstep(0.16, 0.36, max(fwU, fwV))) * (1.0 - smoothstep(20.0, 44.0, viewDist));
            if (nyqStone > 0.01) {
              float seamU = 1.0 - smoothstep(0.28 * fwU, 1.35 * fwU, min(uStone, 1.0 - uStone));
              float seamV = 1.0 - smoothstep(0.32 * fwV, 1.45 * fwV, min(vStone, 1.0 - vStone));
              float flagSeam = max(seamU, seamV) * (0.48 + 0.52 * cunStreak);
              float slabHash = fract(sin(rowIdx * 12.9898 + colIdx * 78.233) * 43758.5453) - 0.5;
              albedo *= (1.0 + slabHash * 0.075 * nyqStone);
              // Subtle moss-touched dark granite mortar seam
              vec3 seamTone = mix(albedo * vec3(0.68, 0.72, 0.72), vec3(0.30, 0.39, 0.30), smoothstep(0.55, 0.85, washCloud) * 0.35);
              albedo = mix(albedo, seamTone, flagSeam * 0.28 * nyqStone);
            }
          }

          // Vertical stone faces carry richer cool Huaqing mineral patina + damp stone-green moss near base
          float isVertStone = 1.0 - abs(worldN.y);
          albedo = mix(albedo, albedo * vec3(0.86, 0.91, 0.93), isVertStone * 0.36);
          float vertMask = smoothstep(0.32, 0.80, isVertStone);
          float nearWaterZone = smoothstep(26.0, 34.0, vWorldPos.z) * (1.0 - smoothstep(46.0, 52.0, vWorldPos.z))
                              + smoothstep(88.0, 96.0, vWorldPos.z);
          float groundFoot = (1.0 - smoothstep(-0.22, 0.54, vWorldPos.y + (washCloud - 0.5) * 0.24)) * vertMask;
          float mossAmt = clamp(groundFoot * (0.40 + 0.58 * nearWaterZone) * smoothstep(0.34, 0.78, cunStreak), 0.0, 0.54);
          albedo = mix(albedo, vec3(0.23, 0.34, 0.27), mossAmt);
        } else if (uSurfaceType == 2) {
          // 10x Suzhou Three-Alum Nine-Dyeing Azurite Clay Tiles (三矾九染头青花青小青瓦 · 片片叠瓦 · 瓦缝微苔)
          float hGrad = clamp((vWorldPos.y - 2.4) / 8.0, 0.0, 1.0);
          float tileVar = fract(partId * 19.1) - 0.5;
          float glazeWash = texture(tNoiseLut, lutCoord * 0.20 + vec2(0.41, 0.17)).g;
          float clayPore = mix(craftLo.r, craftHi.r, 0.45);
          vec3 deepHuaqing = albedo * vec3(0.64, 0.78, 0.92);
          vec3 upperAzurite = albedo * vec3(0.90, 1.04, 1.12);
          albedo = mix(deepHuaqing, upperAzurite, smoothstep(0.14, 0.88, hGrad * 0.55 + glazeWash * 0.45));
          albedo *= (1.0 + tileVar * 0.14) * (0.93 + 0.14 * clayPore * nearDetailFade);
          float skyFace = max(0.0, worldN.y);
          albedo = mix(albedo, albedo * (1.05 + uSkyTint * 0.24), skyFace * 0.24);

          // High-Craft Analytical Suzhou Overlapping Clay Tile Courses (21cm 仰俯瓦垄 + 22cm 叠瓦搭接唇影 + 单片窑变, < 56m!)
          float horizNLen = length(worldN.xz);
          if (horizNLen > 0.12 && worldN.y > 0.18 && viewDist < 56.0) {
            vec2 slopeDir = worldN.xz / horizNLen;
            vec2 eaveDir = vec2(-slopeDir.y, slopeDir.x);
            float tileAcross = dot(vWorldPos.xz, eaveDir) / 0.205; // Delicate 20.5cm Suzhou clay barrel pitch
            float tileDown = dot(vWorldPos.xz, slopeDir) / 0.235;  // 23.5cm overlapping tile scale lip
            float fwT = max(fwidth(tileAcross), 0.002);
            float nyqTile = (1.0 - smoothstep(0.18, 0.44, fwT)) * (1.0 - smoothstep(26.0, 56.0, viewDist));
            if (nyqTile > 0.01) {
              float ribPhase = fract(tileAcross);
              float ribWave = cos(ribPhase * 6.2831853);
              float trough = smoothstep(0.14, -0.88, ribWave);
              float crest = smoothstep(0.42, 0.96, ribWave);
              // Per-tile hand-fired kiln hue variation (authentic Suzhou Qing-grey / ochre-ash / indigo variation!)
              float colId = floor(tileAcross);
              float rowId = floor(tileDown);
              float kilnHash = fract(sin(colId * 17.13 + rowId * 91.71) * 43758.5453) - 0.5;
              albedo *= (1.0 + kilnHash * 0.11 * nyqTile);

              // Overlapping curved tile lip drop-shadow + dry-edge highlight (叠瓦片片分明)
              float fwD = max(fwidth(tileDown), 0.002);
              float nyqD = 1.0 - smoothstep(0.18, 0.44, fwD);
              float rowFrac = fract(tileDown);
              float lipShadow = smoothstep(0.18, 0.0, rowFrac) * nyqD;
              float lipHighlight = smoothstep(0.84, 0.98, rowFrac) * nyqD;

              albedo = mix(albedo, deepHuaqing * 0.62, trough * 0.34 * nyqTile);
              albedo = mix(albedo, mix(upperAzurite * 1.15, uPaperColor, 0.16), crest * 0.22 * nyqTile);
              albedo = mix(albedo, deepHuaqing * 0.54, lipShadow * 0.34 * nyqTile);
              albedo = mix(albedo, mix(upperAzurite * 1.18, uPaperColor, 0.22), lipHighlight * 0.16 * nyqTile);
              // Faint damp moss tucking into shaded tile troughs
              float tileMoss = trough * smoothstep(0.62, 0.88, glazeWash) * 0.18 * nyqTile;
              albedo = mix(albedo, vec3(0.24, 0.34, 0.26), tileMoss);

              vec2 rGrad = clamp(vec2(dFdx(ribWave - lipShadow * 0.5), dFdy(ribWave - lipShadow * 0.5)) * 0.12 * nyqTile, vec2(-0.22), vec2(0.22));
              viewN = normalize(viewN + vec3(rGrad.x, -rGrad.y, 0.0));
            }
          }
        } else if (uSurfaceType == 3) {
          // 10x Suzhou Clam-Shell Whitewashed Plaster (姑苏蛤粉老墙 · 批灰肌理 · 檐下雨痕 · 墙根潮苔, ZERO clipped flat white!)
          float vertWall = 1.0 - smoothstep(0.45, 0.85, abs(worldN.y));
          float plasterTrowel = mix(craftLo.a, craftHi.a, 0.42);
          // Delicate vertical Jiangnan eaves rainwater runoff streaks (烟雨流痕)
          float rainStreak = texture(tNoiseLut, vec2(lutCoord.x * 0.55 + (washCloud - 0.5) * 0.12, lutCoord.y * 0.09)).g;
          float baseDamp = (1.0 - smoothstep(0.35, 1.75, vWorldPos.y + (washCloud - 0.5) * 0.52)) * vertWall;
          float eaveStain = (smoothstep(2.05, 2.75, vWorldPos.y + (rainStreak - 0.5) * 0.45) * (1.0 - smoothstep(3.4, 4.3, vWorldPos.y))
                          + smoothstep(4.65, 5.95, vWorldPos.y + (rainStreak - 0.5) * 0.55)) * vertWall;
          // Warm oyster-shell parchment depth so plaster stays richly textured instead of flat white!
          albedo *= vec3(0.955, 0.945, 0.922);
          albedo *= (0.91 + 0.16 * plasterTrowel * nearDetailFade + 0.06 * washCloud);
          vec3 dampTint = mix(vec3(0.56, 0.62, 0.56), vec3(0.45, 0.53, 0.49), lutMicro.g);
          albedo = mix(albedo, dampTint, clamp(baseDamp, 0.0, 1.0) * 0.26);
          albedo = mix(albedo, vec3(0.68, 0.63, 0.54), clamp(eaveStain * (0.48 + 0.52 * rainStreak), 0.0, 1.0) * 0.25);
        } else if (uSurfaceType == 8) {
          // Ganjiang East Road Pale-Slate Pine-Ink & Mineral Wash
          float broadStroke = texture(tNoiseLut, vec2(vWorldPos.x * 0.018, vWorldPos.z * 0.085)).g;
          float dryFeibai = smoothstep(0.60, 0.88, texture(tNoiseLut, vec2(vWorldPos.x * 0.035 + 0.3, vWorldPos.z * 0.14)).r);
          vec3 slateInkWash = mix(vec3(0.41, 0.43, 0.44), vec3(0.53, 0.54, 0.52), broadStroke);
          albedo = mix(slateInkWash, mix(slateInkWash * 1.16, uPaperColor * 0.86, 0.45), dryFeibai * 0.24);
        } else if (uSurfaceType == 4) {
          // 10x Chestnut & Vermilion Aged Timber (栗壳朱砂老杉木 · 细密木纹与百年大漆冰裂断纹)
          float grainLo = craftLo.g;
          float grainHi = craftHi.g;
          float woodGrain = texture(tNoiseLut, vec2(lutCoord.x * 1.35, lutCoord.y * 0.24)).g;
          // Fine vertical wood fiber + aged lacquer variation
          float woodFactor = 0.82 + 0.22 * mix(grainLo, grainHi, 0.45) + 0.12 * woodGrain;
          albedo *= mix(0.92 + 0.14 * woodGrain, woodFactor, nearDetailFade);
          // Subtle aged lacquer patination along lower door/column bases
          float baseWear = (1.0 - smoothstep(1.48, 2.35, vWorldPos.y)) * (1.0 - abs(worldN.y));
          albedo = mix(albedo, albedo * vec3(0.76, 0.72, 0.68), clamp(baseWear, 0.0, 1.0) * 0.26);
        } else if (uSurfaceType == 9) {
          // 10x Wen Zhengming Helical Twisted Ancient Dragon Cypress Bark (文徵明《古柏图》拧筋苍柏麻皮解索皴!)
          float furrow = clamp((0.54 - exactCurv) * 1.95, 0.0, 0.55);
          // Helical spiral coordinate wrapping organically up the gnarled cypress trunk (拧筋螺旋)
          float angleU = atan(worldN.z, worldN.x) * 0.62 + vWorldPos.y * 0.52 + vWorldPos.x * 0.18;
          vec2 barkWarp = vec2((washCloud - 0.5) * 0.22, (lutMicro.g - 0.5) * 0.14);
          float barkMain = texture(tCraftMicro, vec2(angleU * 1.15, vWorldPos.y * 0.36) + barkWarp).b;
          float barkFine = texture(tCraftMicro, vec2(angleU * 2.85, vWorldPos.y * 0.92) - barkWarp * 0.5).b;
          float barkFiber = mix(barkMain, barkFine, 0.45 * nearDetailFade);

          // Deep 焦墨 umber fissures vs sun-bleached peeling silver-ochre outer bark ribbons (苍灰枯笔飞白)
          float deepFissure = smoothstep(0.50, 0.15, barkFiber);
          float dryPeelStrip = smoothstep(0.56, 0.86, barkFiber);
          float bristleCun = smoothstep(0.64, 0.90, abs(sin(angleU * 26.0 + (barkMain - 0.5) * 5.6))) * nearDetailFade;

          vec3 fissureInk = vec3(0.068, 0.044, 0.030);      // 焦墨赭裂缝
          vec3 cedarInner = albedo * vec3(0.96, 0.82, 0.72); // 苍褐内皮
          vec3 silverPeel = vec3(0.50, 0.46, 0.40);          // 苍灰飞白外皮

          vec3 barkCol = mix(cedarInner, silverPeel, dryPeelStrip * 0.62);
          barkCol = mix(barkCol, fissureInk, clamp(deepFissure * 0.80 + furrow * 0.62 + bristleCun * 0.30, 0.0, 0.88));

          // Delicate ancient jade-lichen flecks (石绿苔点) nestled in damp crevices & lower root buttresses
          float rootZone = 1.0 - smoothstep(0.10, 1.55, vWorldPos.y + (washCloud - 0.5) * 0.35);
          float lichenNoise = smoothstep(0.56, 0.80, texture(tNoiseLut, vec2(angleU * 1.4, vWorldPos.y * 0.85)).g);
          float lichenAmt = clamp((rootZone * 0.46 + deepFissure * 0.22) * lichenNoise, 0.0, 0.46);
          albedo = mix(barkCol, vec3(0.24, 0.36, 0.26), lichenAmt);
          microInkBoost += deepFissure * 0.18;
        } else if (uSurfaceType == 5 || uWhitewashH > 0.0) {
          // 10x Century-Old Ginkgo Bark (明代解索皴/龟裂苍皮) + Bristle-Seepage Lime Whitewash!
          float furrow = clamp((0.54 - exactCurv) * 1.80, 0.0, 0.48);
          float angleU = atan(worldN.z, worldN.x) * 0.78 + vWorldPos.x * 0.14;
          vec2 barkWarp = vec2((washCloud - 0.5) * 0.24, (lutMicro.g - 0.5) * 0.14);
          float barkCraft = texture(tCraftMicro, vec2(angleU * 1.25, vWorldPos.y * 0.42) + barkWarp).b;
          float barkFine = texture(tCraftMicro, vec2(angleU * 3.10, vWorldPos.y * 1.05) - barkWarp * 0.5).b;
          float barkMix = mix(barkCraft, barkFine, 0.42 * nearDetailFade);
          float barkCrevice = smoothstep(0.52, 0.16, barkMix);
          float fineJiesuo = smoothstep(0.68, 0.90, abs(sin(angleU * 20.0 + (barkCraft - 0.5) * 4.5))) * nearDetailFade;
          float warmPlate = smoothstep(0.54, 0.86, barkMix) * 0.14;
          albedo *= (1.0 + warmPlate - furrow * 0.54 - barkCrevice * 0.36 - fineJiesuo * 0.20);
          if (uWhitewashH > 0.0) {
            float bristle = (texture(tNoiseLut, vec2(angleU * 2.1, vWorldPos.y * 0.55) + barkWarp * 0.5).r - 0.5) * 0.26
                          + (barkCraft - 0.5) * 0.18;
            float limeMask = 1.0 - smoothstep(uWhitewashH - 0.11, uWhitewashH + 0.13, vWorldPos.y + bristle);
            vec3 limeCol = vec3(0.89, 0.86, 0.78);
            float rootMoss = 1.0 - smoothstep(0.0, 0.42, vWorldPos.y + (barkFine - 0.5) * 0.16);
            limeCol = mix(limeCol, vec3(0.43, 0.52, 0.35), rootMoss * 0.44);
            float crevicePeek = barkCrevice * smoothstep(uWhitewashH - 0.48, uWhitewashH + 0.08, vWorldPos.y) * 0.54;
            albedo = mix(albedo, limeCol * (1.0 - furrow * 0.40 - barkCrevice * 0.26), clamp(limeMask * (0.94 - crevicePeek), 0.0, 0.94));
          }
        } else if (uSurfaceType == 6) {
          // Wen Zhengming Mineral Stone-Green Lawn (石绿三矾九染草坪与微苔点)
          float grassBlade = mix(texture(tNoiseLut, lutCoord * 1.85).r, craftHi.r, 0.45);
          float mossPool = texture(tNoiseLut, lutCoord * 0.14 + vec2(0.2, 0.5)).g;
          albedo = mix(albedo * 0.86, albedo * 1.12, mossPool);
          albedo *= (0.92 + 0.16 * grassBlade);
        }

        // Crisp Multi-Octave Micro-Normal Perturbation from Dedicated Craft Heightfield!
        if (microFade > 0.004 && uSurfaceType != 7) {
          float eps = 1.25 / 1024.0;
          float h0 = sampleCraftHeight(mUv, uSurfaceType);
          float hx = sampleCraftHeight(mUv + vec2(eps, 0.0), uSurfaceType);
          float hy = sampleCraftHeight(mUv + vec2(0.0, eps), uSurfaceType);
          float normGain = (uSurfaceType == 9 || uSurfaceType == 5) ? 5.6 : (uSurfaceType == 1 || uSurfaceType == 12) ? 4.4 : 3.4;
          vec2 mGrad = clamp(vec2(hx - h0, hy - h0) * (normGain * microFade), vec2(-0.34), vec2(0.34));
          viewN = normalize(viewN + vec3(mGrad.x, mGrad.y, 0.0));
        }

        // Real-time 8-Tap Vogel-Disk Soft Watercolor Shadow + Animated Canopy Gobo!
        float ndl = max(dot(worldN, uSunDir), 0.0);
        float sunShadow = (ndl > 0.01) ? sampleWatercolorShadow(vWorldPos, worldN) : 0.0;
        float gobo = (vWorldPos.y > 7.5) ? 1.0 : sampleCanopyGobo(vWorldPos, uSunDir, uTime);

        float hemi = worldN.y * 0.22 + 0.37;
        float directTerm = ndl * (0.22 + 0.78 * sunShadow) * gobo * microSelfShadow * 1.12;
        float rawIllum = hemi * rayAO + directTerm * mix(0.54, 1.0, rayAO);
        float lit = clamp(rawIllum + (washCloud - 0.5) * 0.12, 0.0, 1.32);

        float shadowBand = smoothstep(0.27, 0.56, lit);
        float highBand = smoothstep(0.79, 1.12, lit);
        float granFactor = 1.0 + (mineralGran - 0.5) * (0.18 * (1.0 - highBand * 0.55));

        vec3 baseAlbedo = max(albedo, vec3(0.012));
        // Richer mineral Huaqing-indigo cool shadows (三矾九染花青墨暗部)
        vec3 coolShadow = baseAlbedo * mix(uShadowTint * 0.90, vec3(0.52, 0.57, 0.63), 0.24) * granFactor;
        vec3 midPigment = baseAlbedo * (1.0 + (washCloud - 0.48) * uWashStrength * 2.05) * granFactor;
        // Preserve fine plaster/stone surface relief in sunlit highlights (prevent flat white washout!)
        float safePaperBleed = (uSurfaceType == 3) ? (uPaperBleed * 0.22) : (uPaperBleed * 0.42);
        vec3 litPigment = mix(midPigment * uSunColor * 1.05, uPaperColor, safePaperBleed);

        vec3 wcColor = mix(coolShadow, midPigment, shadowBand);
        wcColor = mix(wcColor, litPigment, highBand);

        // Warm palace-lantern candle bounce inside & around Dacheng Hall's open doors
        wcColor += baseAlbedo * evaluateSanctumWarmLight(vWorldPos, worldN, uDuskGlow) * 1.35;

        // Concave Crevice Huaqing Pigment Pooling (凹角花青积墨)
        float grooveConcave = max(0.0, 0.48 - exactCurv) * 1.75;
        float aoCrevice = pow(1.0 - rayAO, 1.35) * 0.62;
        float poolAmt = clamp(aoCrevice + grooveConcave * 0.50, 0.0, 0.64);
        vec3 huaqingPool = baseAlbedo * mix(uShadowTint * 0.64, vec3(0.28, 0.27, 0.32), 0.52);
        wcColor = mix(wcColor, huaqingPool, poolAmt);
        microInkBoost += grooveConcave * 0.22;

        // Convex Bevel Xuan-Paper Dry-Brush White Highlight (凸棱宣纸飞白留白高光!)
        float convexBevel = max(0.0, exactCurv - 0.54) * 1.85;
        float dryBrushMask = convexBevel * (0.55 + 0.45 * paperTooth);
        vec3 dryBrushHighlight = mix(wcColor * 1.46 + vec3(0.022), uPaperColor, 0.34);
        wcColor = mix(wcColor, dryBrushHighlight, clamp(dryBrushMask * 0.38, 0.0, 0.30));

        // Wet-Edge Watercolor Terminator Pigment Ring (明暗交界湿画颜料沉淀边!)
        float td = max(0.0, 1.0 - abs(lit - 0.47) * 7.5);
        float terminatorEdge = td * td;
        vec3 viewDir = normalize(vViewPos);
        float fr = 1.0 - abs(dot(viewN, viewDir));
        float wetRim = clamp(terminatorEdge * 0.70 + (fr * fr * fr) * 0.34, 0.0, 1.0) * (0.62 + 0.72 * mineralGran);
        vec3 concentratedPigment = baseAlbedo * mix(vec3(0.54, 0.48, 0.44), uShadowTint, 0.48);
        wcColor = mix(wcColor, concentratedPigment, wetRim * uWetEdge);

        // Albedo-weighted sky bounce (NEVER washes dark lacquers/bark into dusty grey!)
        wcColor += uSkyTint * mix(baseAlbedo, vec3(0.24), 0.16) * 0.048 * clamp(vWorldPos.y * 0.08, 0.0, 1.0);

        // Subtle antique ceramic/lacquer sheen on roof tiles & chestnut/vermilion timber
        if (uSurfaceType == 2 || uSurfaceType == 4) {
          vec3 halfW = normalize(uSunDir + worldV);
          float ndhW = max(dot(worldN, halfW), 0.0);
          float s2 = ndhW * ndhW;
          float s4 = s2 * s2;
          float s16 = s4 * s4 * s4 * s4;
          float sheenStr = (uSurfaceType == 2) ? 0.16 : 0.11;
          wcColor += uSunColor * s16 * sheenStr * (0.35 + 0.65 * sunShadow);
        }

        float outPartId = partId;
        float finalInkAff = (uSurfaceType == 7 || uSurfaceType == 8) ? 0.0 : clamp(uInkAffinity + microInkBoost, 0.0, 1.0);

        // Soft silk-paper dissolution at outer Gusu horizon skirt
        if (uSurfaceType == 7) {
          float farDist = length(vWorldPos.xz - vec2(0.0, 0.0));
          float dissolve = smoothstep(165.0, 305.0, farDist + (washCloud - 0.5) * 14.0);
          wcColor = mix(wcColor, uPaperColor, dissolve);
          outPartId = 0.0;
          finalInkAff = 0.0;
        }

        gColor = vec4(wcColor, finalInkAff);
        gNormalId = vec4(viewN * 0.5 + 0.5, outPartId);
      }
    `,
  });

  return bindWumenGlobals(mat);
}

export interface WumenTranslucentGlassOptions {
  tint?: string;
  opacity?: number;
}

/**
 * MRT-safe WebGL2 GLSL3 Translucent Celadon Sky-Light Window Glass Material (`淡青天光半透玻璃面片`):
 */
export function createWumenTranslucentGlassMaterial({
  tint = '#A8C8D2',
  opacity = 0.26,
}: WumenTranslucentGlassOptions = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...WUMEN_GLOBALS,
      uGlassTint: { value: new THREE.Color().setStyle(tint, THREE.SRGBColorSpace) },
      uGlassOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      out vec3 vViewNormal;
      out vec3 vWorldView;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldView = cameraPosition - wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewNormal = normalize((viewMatrix * vec4(vWorldNormal, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalId;

      in vec3 vWorldPos;
      in vec3 vWorldNormal;
      in vec3 vViewNormal;
      in vec3 vWorldView;

      uniform vec3 uGlassTint;
      uniform float uGlassOpacity;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTint;
      uniform vec3 uPaperColor;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 VN = normalize(vViewNormal);
        if (!gl_FrontFacing) {
          N = -N;
          VN = -VN;
        }
        vec3 V = normalize(vWorldView);
        float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.2);

        float diagCoord = (vWorldPos.x + vWorldPos.z) * 1.15 + vWorldPos.y * 1.55;
        float glintA = smoothstep(0.72, 0.98, sin(diagCoord * 2.1));
        float glintB = smoothstep(0.84, 0.99, sin(diagCoord * 4.7 + 1.2));
        float skyGlint = glintA * 0.18 + glintB * 0.12;

        vec3 H = normalize(uSunDir + V);
        float sunSpec = pow(max(dot(N, H), 0.0), 24.0) * 0.24;

        vec3 skyRefl = mix(uGlassTint, mix(uSkyTint, uPaperColor, 0.35), 0.42 + fresnel * 0.35);
        vec3 glassCol = skyRefl + vec3(0.95, 0.97, 0.98) * skyGlint + uSunColor * sunSpec;
        float alpha = clamp(uGlassOpacity + fresnel * 0.16 + skyGlint * 0.14, 0.14, 0.48);

        gColor = vec4(glassCol, alpha);
        gNormalId = vec4(VN * 0.5 + 0.5, 0.0);
      }
    `,
  });

  return bindWumenGlobals(mat);
}
