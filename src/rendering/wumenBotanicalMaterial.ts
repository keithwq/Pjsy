import * as THREE from 'three';
import { bindWumenGlobals, WUMEN_GLOBALS } from './watercolorGlobals';
import { SPATIAL_ETIQUETTE_UNIFORMS } from './spatialEtiquette';

export const BOTANICAL_KIND = {
  GINKGO_SPRIG: 0,
  CYPRESS_TUFT: 1,
} as const;

export type BotanicalKind = (typeof BOTANICAL_KIND)[keyof typeof BOTANICAL_KIND];

/**
 * True 3D Individual Botanical Sprig & Leaf MRT Watercolor Material (ZERO flat 2.5m billboards!).
 * Vertex attributes encoded directly on real 3D bent bilobed ginkgo leaves & twigs:
 *   color.r = selfAO (0.4..1.0)
 *   color.g = tone / twig flag (< 0.18 = dark sepia ink twig; >= 0.18 = mineral gold leaf tone variation!)
 *   color.b = shellDepth (0.0 inner warm ochre crown -> 1.0 outer luminous pale gold sunlit rim!)
 *   uv      = (fanTheta 0..1, radialPos 0..1) for real-time 14.5m dichotomous bifurcating fan veins!
 */
export function createWumenBotanicalMaterial(kind: BotanicalKind): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: {
      ...WUMEN_GLOBALS,
      ...SPATIAL_ETIQUETTE_UNIFORMS,
      uKind: { value: kind },
    },
    vertexShader: /* glsl */ `
      out vec3 vWorldPos;
      out vec3 vWorldNormal;
      out vec3 vViewNormal;
      out float vViewDist;
      out vec2 vLeafUv;
      out vec3 vLeafMeta; // x=selfAO, y=tone/twig, z=shellDepth
      out float vPartId;

      uniform float uTime;
      uniform int uKind;
      uniform vec3 uCamWorldPos;
      uniform vec3 uCamLookTarget;
      uniform float uFoliagePartStrength;

      void main() {
        vLeafUv = uv;
        vLeafMeta = color.rgb;

        vec4 localPos = vec4(position, 1.0);
        vec3 objN = normal;
        float instSeed = 0.25;

        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          mat3 im3 = mat3(instanceMatrix);
          objN = normalize(im3 * objN);
          instSeed = fract(instanceMatrix[3][0] * 0.317 + instanceMatrix[3][2] * 0.619);
        #endif

        #ifdef USE_INSTANCING_COLOR
          // Per-instance crown depth & autumn tone modulation! (Twigs preserve color.g < 0.16!)
          float isTwigV = step(color.g, 0.16);
          vLeafMeta.x = clamp(color.r * instanceColor.r, 0.35, 1.0);
          vLeafMeta.y = mix(clamp(mix(color.g, instanceColor.g, 0.68), 0.20, 0.98), color.g, isTwigV);
          vLeafMeta.z = clamp(mix(color.b, instanceColor.b, 0.78), 0.0, 1.05);
        #endif

        vec4 wp = modelMatrix * localPos;

        // Gentle autumn breeze flutter (stronger at outer leaf tips, anchored cleanly at twigs!)
        float isTwig = step(color.g, 0.16);
        float flutterAmp = (1.0 - isTwig) * (uKind == 0 ? 0.065 : 0.025) * clamp((wp.y - 1.0) / 8.0, 0.0, 1.0);
        float phase = wp.x * 0.65 + wp.z * 0.55 + instSeed * 6.2831;
        wp.x += sin(uTime * 1.45 + phase) * flutterAmp;
        wp.y += cos(uTime * 1.85 + phase * 1.2) * flutterAmp * 0.5;
        wp.z += cos(uTime * 1.15 + phase * 0.9) * flutterAmp;

        // SPEC §5.3 Category 2 (FOLIAGE — 风拂拨枝): gently part leaves radially away from near sightline cone!
        if (uFoliagePartStrength > 0.01) {
          vec3 camToTgt = uCamLookTarget - uCamWorldPos;
          float rayLen = max(length(camToTgt), 0.1);
          vec3 rayDir = camToTgt / rayLen;
          vec3 camToPt = wp.xyz - uCamWorldPos;
          float along = dot(camToPt, rayDir);
          float maxConeDist = min(6.5, rayLen * 0.48);
          if (along > 0.25 && along < maxConeDist) {
            vec3 radial = camToPt - rayDir * along;
            float rDist = length(radial);
            if (rDist < 1.85) {
              vec3 pushDir = rDist > 0.02 ? (radial / rDist) : vec3(1.0, 0.2, 0.0);
              float pushAmt = (1.0 - rDist / 1.85) * (1.0 - along / maxConeDist) * 1.45 * uFoliagePartStrength;
              wp.xyz += pushDir * pushAmt;
            }
          }
        }

        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objN);
        vViewNormal = normalize((viewMatrix * vec4(vWorldNormal, 0.0)).xyz);

        vec4 mvPos = viewMatrix * wp;
        vViewDist = length(mvPos.xyz);
        vPartId = fract(instSeed + color.b * 0.37);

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
      in float vViewDist;
      in vec2 vLeafUv;
      in vec3 vLeafMeta;
      in float vPartId;

      uniform int uKind;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShadowTint;
      uniform vec3 uPaperColor;
      uniform float uDuskGlow;
      uniform sampler2D tNoiseLut;

      void main() {
        float selfAO = clamp(vLeafMeta.x, 0.35, 1.0);
        float tone = vLeafMeta.y;
        float shellDepth = vLeafMeta.z;
        float isTwig = step(tone, 0.16);

        vec3 N = normalize(vWorldNormal);
        vec3 VN = normalize(vViewNormal);
        if (!gl_FrontFacing) {
          N = -N;
          VN = -VN;
        }

        vec4 lut = texture(tNoiseLut, vWorldPos.xz * 0.22 + vec2(vPartId * 0.7));
        float wash = lut.g;
        float gran = lut.r;

        vec3 baseCol;
        float veinTranslucency = 1.0;

        if (isTwig > 0.5) {
          // Hand-brushed dark pine-soot umber twigs (焦墨鹿角细枝 + 飞白苍皮质感)
          float barkGrain = texture(tNoiseLut, vec2(vLeafUv.x * 1.8, vLeafUv.y * 0.55) + vec2(vPartId)).r;
          baseCol = vec3(0.135, 0.088, 0.056) * (0.82 + 0.32 * wash) * (0.88 + 0.24 * barkGrain);
        } else if (uKind == 0) {
          // Wu School Gongbi-Xieyi Mineral-Gold Ginkgo Fan Leaves (文徵明/仇英双勾夹叶 + 藤黄雌黄三矾九染 + 二叉细叶脉!)
          float tNorm = clamp((tone - 0.20) / 0.78, 0.0, 1.0);
          const vec3 OCHRE_AMBER = vec3(0.66, 0.36, 0.042);   // 赭黄暖金
          const vec3 MINERAL_GOLD = vec3(0.88, 0.61, 0.092);  // 雌黄正金
          const vec3 GAMBOGE_SUN = vec3(0.98, 0.81, 0.23);    // 藤黄明金
          const vec3 AUTUMN_OLIVE = vec3(0.46, 0.47, 0.105);  // 秋叶柄微汁绿
          baseCol = mix(OCHRE_AMBER, MINERAL_GOLD, smoothstep(0.0, 0.52, tNorm));
          baseCol = mix(baseCol, GAMBOGE_SUN, smoothstep(0.48, 1.0, tNorm));
          if (tNorm < 0.22) {
            baseCol = mix(baseCol, AUTUMN_OLIVE, smoothstep(0.22, 0.03, tNorm) * 0.40);
          }

          // Subtle petiole-to-blade mineral wash transition (叶基微敛汁绿赭色 -> 扇缘明金)
          float isPetiole = 1.0 - smoothstep(0.11, 0.17, vLeafUv.y);
          float rNorm = clamp((vLeafUv.y - 0.14) / 0.86, 0.0, 1.0);
          baseCol = mix(baseCol, mix(AUTUMN_OLIVE, OCHRE_AMBER, 0.62), isPetiole * 0.58);
          baseCol = mix(baseCol * 0.94, baseCol * 1.06, smoothstep(0.08, 0.88, rNorm));

          // Painterly crown depth gradient: rich amber interior -> luminous pale gold sunlit outer shell!
          float innerDepth = 1.0 - smoothstep(0.12, 0.76, shellDepth);
          baseCol = mix(baseCol, vec3(0.48, 0.22, 0.032), innerDepth * 0.36);
          float outerSunRim = smoothstep(0.58, 1.05, shellDepth);
          baseCol = mix(baseCol, vec3(0.99, 0.87, 0.35), outerSunRim * 0.30);

          // 1. Nyquist-Safe Dichotomous Bifurcating Ginkgo Fan Veins (银杏二叉细叶脉, crisp out to 36m!)
          if (vViewDist < 36.0 && vLeafUv.y > 0.13) {
            float fanTheta = vLeafUv.x - 0.5;
            float fwTheta = max(fwidth(fanTheta), 0.0004);
            float nyq1 = 1.0 - smoothstep(0.0085, 0.020, fwTheta);
            float nyq2 = 1.0 - smoothstep(0.0042, 0.010, fwTheta);
            float veinFade = (1.0 - smoothstep(17.0, 36.0, vViewDist)) * nyq1;

            if (veinFade > 0.01) {
              float v1 = abs(sin(fanTheta * 66.0));
              float v2 = abs(sin(fanTheta * 132.0 + 0.58));
              float splitT = smoothstep(0.28, 0.68, rNorm);
              float ridge1 = smoothstep(0.68, 0.97, v1);
              float ridge2 = mix(ridge1, smoothstep(0.72, 0.98, v2), nyq2);
              float veinRidge = mix(ridge1, ridge2, splitT);

              // Delicate burnt-ochre recessed vein lines + golden sunlit rib translucency!
              vec3 veinInk = mix(baseCol * vec3(0.68, 0.52, 0.30), vec3(0.42, 0.20, 0.035), 0.38);
              baseCol = mix(baseCol, veinInk, veinRidge * 0.42 * veinFade);
              veinTranslucency = 0.86 + 0.40 * (1.0 - veinRidge * 0.65);

              vec2 vGrad = clamp(vec2(dFdx(veinRidge), dFdy(veinRidge)) * 0.11 * veinFade, vec2(-0.18), vec2(0.18));
              VN = normalize(VN + vec3(vGrad.x, -vGrad.y, 0.0));
            }
          }

          // 2. Delicate warm ochre dry-edge watercolor rim along outer fan scallop
          float rimDry = smoothstep(0.82, 0.98, rNorm) * smoothstep(0.28, 0.82, wash);
          baseCol = mix(baseCol, vec3(0.56, 0.27, 0.038), rimDry * 0.28);

          // 3. Sub-Pixel Analytical Gongbi "Jia-Ye" Leaf-Margin & Bilobed Cleft Brushwork (仇英/文徵明工笔赭墨细勾夹叶!)
          // Replaces coarse grey 2px post-pass blobs with razor-sharp 1px burnt-ochre hand-drawn outlines on EVERY fan leaf!
          if (vViewDist < 46.0) {
            float fwX = max(fwidth(vLeafUv.x), 0.0012);
            float fwY = max(fwidth(vLeafUv.y), 0.0012);
            float sideLine = 1.0 - smoothstep(0.32 * fwX, 1.38 * fwX, min(vLeafUv.x, 1.0 - vLeafUv.x));
            float outerLine = (1.0 - smoothstep(0.36 * fwY, 1.48 * fwY, 1.0 - vLeafUv.y)) * step(0.14, vLeafUv.y);
            // Central bilobed V-notch fold crease stroke (二裂缺刻中缝顿笔!)
            float cleftStroke = (1.0 - smoothstep(0.30 * fwX, 1.25 * fwX, abs(vLeafUv.x - 0.5)))
                              * smoothstep(0.56, 0.90, rNorm);
            float jiaYeMask = clamp(max(max(sideLine, outerLine), cleftStroke * 0.80), 0.0, 1.0);
            // Calligraphic brush pressure modulation + smooth distance fade
            float brushNib = 0.66 + 0.34 * wash;
            float jiaYeFade = (1.0 - smoothstep(20.0, 46.0, vViewDist)) * brushNib;
            vec3 jiaYeOchreInk = mix(vec3(0.27, 0.13, 0.025), baseCol * 0.40, 0.30);
            baseCol = mix(baseCol, jiaYeOchreInk, jiaYeMask * 0.76 * jiaYeFade);
          }
        } else {
          // 10x Wen Zhengming Mineral Malachite & Huaqing Cypress / Camphor Foliage (文徵明《古柏图》三矾九染攒鳞柏叶点)
          float tNorm = clamp((tone - 0.20) / 0.78, 0.0, 1.0);
          const vec3 DEEP_HUAQING = vec3(0.024, 0.072, 0.068);  // 浓花青深荫
          const vec3 PINE_MALACHITE = vec3(0.068, 0.178, 0.122); // 头绿苍柏
          const vec3 STONE_GREEN = vec3(0.122, 0.258, 0.156);   // 二绿石青
          const vec3 TENDER_CELADON = vec3(0.245, 0.382, 0.198); // 三绿受光新梢

          baseCol = mix(DEEP_HUAQING, PINE_MALACHITE, smoothstep(0.0, 0.38, tNorm));
          baseCol = mix(baseCol, STONE_GREEN, smoothstep(0.36, 0.76, tNorm));
          baseCol = mix(baseCol, TENDER_CELADON, smoothstep(0.74, 1.0, tNorm));

          // Deep crown interior shading -> luminous celadon outer cloud-pad tips!
          float innerCrown = 1.0 - smoothstep(0.14, 0.68, shellDepth);
          baseCol = mix(baseCol, DEEP_HUAQING * 0.68, innerCrown * 0.45);
          float outerTip = smoothstep(0.58, 1.0, shellDepth);
          baseCol = mix(baseCol, TENDER_CELADON * 1.15, outerTip * 0.34);

          // Fine Gongbi Huaqing-Ink Scale-Needle Striations, Midrib & Leaf Margin (< 44m, Nyquist-safe!)
          if (vViewDist < 44.0) {
            float fwX = max(fwidth(vLeafUv.x), 0.0012);
            float fwY = max(fwidth(vLeafUv.y), 0.0012);
            float fadeG = (1.0 - smoothstep(18.0, 44.0, vViewDist)) * (0.64 + 0.36 * wash);
            // Crisp hairline leaf margin & tip
            float margin = 1.0 - smoothstep(0.28 * fwX, 1.25 * fwX, min(vLeafUv.x, 1.0 - vLeafUv.x));
            float tipLine = 1.0 - smoothstep(0.32 * fwY, 1.32 * fwY, 1.0 - vLeafUv.y);
            float midRib = (1.0 - smoothstep(0.25 * fwX, 1.10 * fwX, abs(vLeafUv.x - 0.5))) * (1.0 - smoothstep(0.70, 0.96, vLeafUv.y));

            // Analytical chevron cypress scale-leaf striations (攒鳞柏叶细纹)!
            float chevronCoord = (vLeafUv.y * 11.5 - abs(vLeafUv.x - 0.5) * 4.8);
            float fwCh = max(fwidth(chevronCoord), 0.004);
            float nyqCh = 1.0 - smoothstep(0.18, 0.44, fwCh);
            float scaleRidge = smoothstep(0.60, 0.94, abs(sin(chevronCoord * 3.14159))) * nyqCh;

            float leafInk = clamp(max(max(margin, tipLine), max(midRib * 0.72, scaleRidge * 0.48)), 0.0, 1.0);
            baseCol = mix(baseCol, DEEP_HUAQING * 0.36, leafInk * 0.66 * fadeG);
            // Delicate mineral highlight along raised scale-needle tips
            float tipGlow = smoothstep(0.68, 0.96, vLeafUv.y) * (1.0 - margin) * fadeG;
            baseCol = mix(baseCol, TENDER_CELADON * 1.22, tipGlow * 0.24);

            vec2 sGrad = clamp(vec2(dFdx(scaleRidge), dFdy(scaleRidge)) * 0.09 * fadeG, vec2(-0.16), vec2(0.16));
            VN = normalize(VN + vec3(sGrad.x, -sGrad.y, 0.0));
          }
        }

        float ndl = dot(N, uSunDir) * 0.5 + 0.5;
        float totalAO = selfAO * mix(0.72, 1.08, clamp(shellDepth, 0.0, 1.0));
        float bl = max(dot(-N, uSunDir), 0.0);
        // Luminous backlit golden sun shining THROUGH individual ginkgo leaves!
        float backlit = (1.0 - isTwig) * (bl * bl) * 0.46 * veinTranslucency * clamp(shellDepth, 0.28, 1.0);

        float lit = clamp((ndl * 0.80 + 0.20) * totalAO + (wash - 0.5) * 0.12, 0.0, 1.30);
        float sBand = smoothstep(0.24, 0.54, lit);
        float hBand = smoothstep(0.74, 1.04, lit);

        vec3 coolShade = baseCol * mix(uShadowTint * 1.10, vec3(0.84), 0.30) * (0.94 + 0.12 * gran);
        vec3 midTone = baseCol * (0.96 + 0.14 * wash);
        vec3 sunHighlight = mix(baseCol * uSunColor * 1.15, uPaperColor, 0.16);

        vec3 col = mix(coolShade, midTone, sBand);
        col = mix(col, sunHighlight, hBand) + baseCol * backlit;

        float bt = max(0.0, 1.0 - abs(lit - 0.48) * 6.8);
        col = mix(col, baseCol * vec3(0.68, 0.58, 0.48), (bt * bt) * 0.20);

        // HARD GATE: Twigs get crisp pine-soot ink lines (0.72), leaves use 0.015 (below post-pass 0.02 threshold -> ZERO muddy grey Sobel halo!)
        float botInkAff = mix(0.015, 0.72, isTwig);
        float botPartId = isTwig > 0.5 ? vPartId : 0.0;

        gColor = vec4(col, botInkAff);
        gNormalId = vec4(VN * 0.5 + 0.5, botPartId);
      }
    `,
  });

  return bindWumenGlobals(mat);
}
