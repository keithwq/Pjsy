import * as THREE from 'three';
import { WUMEN_GLOBALS } from './watercolorGlobals';

const POST_VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * True Unified Wen Zhengming Xuan-Paper Watercolor Post-Processing Pipeline (WebGL2 GLSL3):
 * - 3-Tier Calligraphic Warm-Sepia Ink Contours:
 *     Tier 1: 0.84px Symmetric 5-tap subpixel depth contour with subtle paper-fiber tremor
 *     Tier 2: 0.68px Architectural view-normal fold creases
 *     Tier 3: Dry-brush Part-ID joinery seams (every individual ashlar stone & timber joint hand-inked!)
 * - True 5-Point Discrete Laplacian Curvature Pigment Pooling + Convex Bevel Xuan-Paper White Lift!
 * - Edge-Guided Subpixel Antialiasing + Contrast-Adaptive Micro-Detail Sharpening (CAS)
 * - Luminous Jiangnan Celadon-Morning Sky with drifting silk watercolor clouds & distant blue-green hills
 * - Gentle Shallow Cinematic DoF + Warm Golden Autumn Morning Sun Shafts (God Rays)
 * - Dual-Scale 300g Cold-Press Handmade Mulberry Xuan-Paper & Antique Silk Tactile Fiber Relief
 */
const POST_FRAG = /* glsl */ `
  precision highp float;
  #include <packing>

  layout(location = 0) out vec4 fragColor;

  in vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tNormalId;
  uniform sampler2D tDepth;
  uniform sampler2D tNoiseLut;
  uniform vec2 uResolution;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uFocusDepth;
  uniform float uDofStrength;
  uniform vec2 uSunScreenPos;
  uniform float uGodRayStrength;
  uniform vec3 uCamPos;
  uniform vec3 uCamForward;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform vec3 uSunDir;
  uniform vec3 uSkyTint;
  uniform vec3 uSunColor;
  uniform vec3 uShadowTint;
  uniform vec3 uPaperColor;
  uniform float uDuskGlow;
  uniform float uTime;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float linearDepth(vec2 uv) {
    float fragCoordZ = texture(tDepth, clamp(uv, 0.001, 0.999)).x;
    if (fragCoordZ >= 0.9999) return uCameraFar;
    float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
    return -viewZ;
  }

  vec3 evaluateJiangnanSilkSky(vec2 uv) {
    vec2 ndc = uv * 2.0 - 1.0;
    vec3 rayDir = normalize(uCamForward + ndc.x * uAspect * uTanHalfFov * uCamRight + ndc.y * uTanHalfFov * uCamUp);
    float elev = clamp(rayDir.y, -0.06, 1.0);

    // High-key luminous Jiangnan celadon-morning to warm antique silk (#F3EAD8) horizon!
    vec3 zenithCeladon = mix(vec3(0.585, 0.725, 0.815), uSkyTint * 0.86, 0.30);
    vec3 midJadeMist = mix(vec3(0.815, 0.875, 0.895), uSkyTint, 0.36);
    vec3 horizonSilk = mix(vec3(0.955, 0.918, 0.848), uPaperColor, 0.42);

    vec3 skyCol = mix(horizonSilk, midJadeMist, smoothstep(-0.02, 0.22, elev));
    skyCol = mix(skyCol, zenithCeladon, smoothstep(0.18, 0.64, elev));

    // Distant Wen Zhengming blue-green misty mountains along horizon (二叠淡墨青绿远山)
    float az = atan(rayDir.x, -rayDir.z);
    float farRidge1 = 0.072 + 0.028 * sin(az * 2.0 + 0.4) + 0.015 * sin(az * 5.0 - 1.1) + 0.006 * cos(az * 11.0);
    float farMask1 = (1.0 - smoothstep(farRidge1 - 0.016, farRidge1 + 0.018, elev)) * smoothstep(-0.01, 0.020, elev);
    skyCol = mix(skyCol, mix(horizonSilk, vec3(0.50, 0.63, 0.65), 0.34), farMask1 * 0.52);
    float farRidge2 = 0.044 + 0.018 * sin(az * 3.0 + 1.9) + 0.010 * cos(az * 7.0 + 0.3);
    float farMask2 = (1.0 - smoothstep(farRidge2 - 0.012, farRidge2 + 0.014, elev)) * smoothstep(-0.01, 0.016, elev);
    skyCol = mix(skyCol, mix(horizonSilk, vec3(0.42, 0.56, 0.57), 0.36), farMask2 * 0.48);

    // Soft drifting silk watercolor clouds
    vec2 skyPlane = rayDir.xz / max(elev + 0.22, 0.14);
    float cloudA = texture(tNoiseLut, skyPlane * 0.10 + vec2(uTime * 0.003, -uTime * 0.0014)).g;
    float cloudB = texture(tNoiseLut, skyPlane * 0.22 - vec2(uTime * 0.002, uTime * 0.001)).b;
    float silkCloud = smoothstep(0.40, 0.78, cloudA * 0.65 + cloudB * 0.35);
    float cloudBand = smoothstep(0.0, 0.12, elev) * (1.0 - smoothstep(0.35, 0.74, elev));
    skyCol = mix(skyCol, mix(vec3(0.975, 0.948, 0.895), uSunColor, 0.20), silkCloud * cloudBand * 0.32);

    // Warm autumn morning solar Mie scattering aura
    float sunDot = max(dot(rayDir, normalize(uSunDir)), 0.0);
    float mieWide = pow(sunDot, 4.2) * 0.15;
    float mieCore = pow(sunDot, 20.0) * 0.20;
    float horizonGlow = exp(-max(elev, 0.0) * 9.0) * (0.35 + 0.65 * sunDot) * 0.10;
    skyCol += uSunColor * (mieWide + mieCore + horizonGlow);

    return clamp(skyCol, 0.0, 1.0);
  }

  vec3 sampleWatercolorMasterpiece(vec2 uv, vec4 pLut, vec4 pLutFine, out float centerDepth, out float isSky, out float outWashMask, out float outWorldUp) {
    vec2 texel = 1.0 / uResolution;
    float dprScale = clamp(uResolution.y / 1080.0, 1.0, 1.85);

    // Delicate Gongbi-Jiehua wolf-hair needle brush modulation (游丝铁线描: fine hairline crispness, ZERO fat cartoon marker!)
    float strokeWave = texture(tNoiseLut, (uv * uResolution) / (300.0 * dprScale) + vec2(0.13, 0.29)).g;
    float brushPress = 0.62 + 0.54 * smoothstep(0.20, 0.86, strokeWave);
    vec2 tremor = (vec2(pLut.r, pLutFine.g) - 0.5) * texel * (0.28 * dprScale);

    vec4 centerSample = texture(tColor, uv);
    outWashMask = smoothstep(0.0, 0.14, centerSample.a);
    centerDepth = linearDepth(uv);
    isSky = step(uCameraFar * 0.96, centerDepth);
    outWorldUp = 0.0;
    if (isSky > 0.5) {
      outWashMask = 0.0;
      return evaluateJiangnanSilkSky(uv);
    }

    // TIER 1: Hairline-Fine Museum Gongbi Silhouette Stroke (0.50–0.85px tapered pine-soot line!) + 5-Point Curvature
    vec2 stepSil = texel * dprScale * (0.50 + 0.24 * brushPress);
    float zC = centerDepth;
    float zL = linearDepth(uv + tremor - vec2(stepSil.x, 0.0));
    float zR = linearDepth(uv + tremor + vec2(stepSil.x, 0.0));
    float zD = linearDepth(uv + tremor - vec2(0.0, stepSil.y));
    float zU = linearDepth(uv + tremor + vec2(0.0, stepSil.y));

    float gx = 0.5 * (zR - zL);
    float gy = 0.5 * (zU - zD);
    float gradZ = length(vec2(gx, gy)) / max(zC * 0.20, 0.28);
    float tier1Silhouette = smoothstep(0.048, 0.145, gradZ);

    float zCrossAvg = 0.25 * (zL + zR + zD + zU);
    float localValid = 1.0 - smoothstep(0.45, 1.30, abs(zCrossAvg - zC));
    float macroCurv = (zC - zCrossAvg) / max(zC * 0.022, 0.048) * localValid;

    // TIER 2: Fine Architectural Fold Lines from HalfFloat View-Space Normals!
    vec2 stepFine = texel * dprScale * (0.44 + 0.18 * brushPress);
    vec4 nC = texture(tNormalId, uv + tremor * 0.40);
    vec4 nL = texture(tNormalId, uv + tremor * 0.40 - vec2(stepFine.x, 0.0));
    vec4 nR = texture(tNormalId, uv + tremor * 0.40 + vec2(stepFine.x, 0.0));
    vec4 nD = texture(tNormalId, uv + tremor * 0.40 - vec2(0.0, stepFine.y));
    vec4 nU = texture(tNormalId, uv + tremor * 0.40 + vec2(0.0, stepFine.y));

    vec3 vnC = normalize(nC.xyz * 2.0 - 1.0);
    vec3 vnL = nL.xyz * 2.0 - 1.0;
    vec3 vnR = nR.xyz * 2.0 - 1.0;
    vec3 vnD = nD.xyz * 2.0 - 1.0;
    vec3 vnU = nU.xyz * 2.0 - 1.0;

    // Exact world-up normal component reconstructed in view space (eliminates CAD grid on flat sunlit ground!)
    vec3 viewWorldUp = normalize(vec3(uCamRight.y, uCamUp.y, -uCamForward.y));
    outWorldUp = dot(vnC, viewWorldUp);

    float normFold = 0.55 * (length(vnR - vnL) + length(vnU - vnD));
    float rawTier2 = smoothstep(0.24, 0.62, normFold);
    float tier2Structure = rawTier2 * (1.0 - tier1Silhouette);

    float microBevel = 0.5 * ((vnR.x - vnL.x) + (vnU.y - vnD.y)) * (1.0 - tier1Silhouette);

    // TIER 3: Delicate Broken Dry-Brush Joinery Seams (游丝飞白石缝/木卯, suppressed on flat sunlit paving!)
    float dxId = max(abs(nR.w - nC.w), abs(nC.w - nL.w));
    float dyId = max(abs(nU.w - nC.w), abs(nC.w - nD.w));
    dxId = min(dxId, 1.0 - dxId);
    dyId = min(dyId, 1.0 - dyId);
    float partIdEdge = smoothstep(0.036, 0.125, dxId + dyId) * step(0.03, nC.w);

    // 8-Tap Interleaved-Gradient-Rotated Watercolor Screen-Space Contact AO (微距花青淡墨接触阴影!)
    // Grounds every stair riser, stone planter, column base, balustrade medallion, rafter & dougong joint!
    float ssaoAccum = 0.0;
    if (zC < 95.0 && outWashMask > 0.05) {
      float ignAo = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float rotAo = ignAo * 6.2831853;
      float aoRadPx = clamp(240.0 / max(zC, 2.2), 3.0, 15.0) * dprScale;
      float aoRange = clamp(zC * 0.048, 0.12, 1.25);
      for (int k = 0; k < 8; k++) {
        float fk = float(k);
        float rk = sqrt((fk + 0.5) * 0.125) * aoRadPx;
        float thk = fk * 2.39996323 + rotAo;
        vec2 sUvAo = uv + vec2(cos(thk), sin(thk)) * rk * texel;
        float zS = linearDepth(sUvAo);
        float dz = zC - zS;
        // Positive dz means neighbor occluder is closer than center within local contact range
        float occ = smoothstep(0.014 * aoRange, 0.42 * aoRange, dz) * (1.0 - smoothstep(0.55 * aoRange, 1.45 * aoRange, dz));
        ssaoAccum += occ;
      }
      ssaoAccum = clamp((ssaoAccum * 0.125) * 1.35 * (1.0 - smoothstep(48.0, 95.0, zC)), 0.0, 0.52);
    }

    // Soft Edge-Guided Subpixel Antialiasing + Contrast-Adaptive Micro-Detail Sharpening (CAS)
    vec2 stepSub = texel * dprScale * 0.62;
    vec3 cL = texture(tColor, uv - vec2(stepSub.x, 0.0)).rgb;
    vec3 cR = texture(tColor, uv + vec2(stepSub.x, 0.0)).rgb;
    vec3 cD = texture(tColor, uv - vec2(0.0, stepSub.y)).rgb;
    vec3 cU = texture(tColor, uv + vec2(0.0, stepSub.y)).rgb;
    vec3 neighMean = 0.25 * (cL + cR + cD + cU);
    vec3 neighMin = min(centerSample.rgb, min(min(cL, cR), min(cD, cU)));
    vec3 neighMax = max(centerSample.rgb, max(max(cL, cR), max(cD, cU)));

    float edgeFactor = clamp(tier1Silhouette * 1.05 + rawTier2 * 0.64 + partIdEdge * 0.30, 0.0, 1.0);
    // Gate dark-neighbor silhouette bleed on ultra-low-ink gongbi foliage (centerSample.a < 0.06) so leaves NEVER get muddy grey rims!
    float silBleedGate = smoothstep(0.025, 0.14, centerSample.a);
    vec3 wetBleedCol = mix(neighMean, neighMin, 0.18 * pLut.g);
    vec3 aaTarget = mix(0.5 * (centerSample.rgb + neighMean), wetBleedCol, 0.30 * silBleedGate);
    vec3 aaCol = mix(centerSample.rgb, aaTarget, edgeFactor * mix(0.14, 0.48, silBleedGate));
    float localContrast = dot(neighMax - neighMin, vec3(0.299, 0.587, 0.114));
    // Crisp CAS micro-sharpening brings out chiseled granite, carved wood lattice, cypress needles & calligraphy!
    float casWeight = (1.0 - edgeFactor * 0.72) * (1.0 - smoothstep(0.22, 0.58, localContrast)) * 0.24;
    vec3 shadedCol = clamp(aaCol + (centerSample.rgb - neighMean) * casWeight, vec3(0.0), neighMax * 1.08 + vec3(0.01));

    // Apply Translucent Wu School Huaqing-Sepia Contact AO + Concave Curvature Pooling!
    float totalPool = clamp(macroCurv * 0.30 + max(0.0, -microBevel) * 0.26 + ssaoAccum * 0.78, 0.0, 0.54) * outWashMask;
    vec3 pooledPigment = shadedCol * mix(uShadowTint * 0.72, vec3(0.27, 0.29, 0.32), 0.50);
    shadedCol = mix(shadedCol, pooledPigment, totalPool);

    // Convex Bevel Xuan-Paper Fei-Bai White Highlight (凸棱宣纸飞白留白!)
    float bevelLift = clamp(max(0.0, microBevel) * 0.26 + max(0.0, -macroCurv) * 0.06, 0.0, 0.24) * outWashMask;
    shadedCol = mix(shadedCol, mix(shadedCol * 1.44 + vec3(0.024), uPaperColor, 0.40), bevelLift * (0.65 + 0.35 * pLutFine.r));

    // Ink Affinity Gating & Calligraphic "Sunlit-Light / Shadow-Deep" Law (阳淡阴浓 · 游丝惜墨!)
    float rawAff = clamp(centerSample.a, 0.0, 1.0);
    float outerAff = smoothstep(0.02, 0.16, rawAff) * mix(0.48, 0.96, rawAff);
    float innerAff = smoothstep(0.26, 0.88, rawAff);

    float lumShaded = dot(shadedCol, vec3(0.2126, 0.7152, 0.0722));
    float shadeInkWeight = mix(1.18, 0.62, smoothstep(0.28, 0.76, lumShaded));
    float flatGroundSuppress = 1.0 - smoothstep(0.76, 0.95, outWorldUp) * smoothstep(0.36, 0.68, lumShaded) * 0.84;

    float nibGrain = (0.62 + 0.26 * pLut.r + 0.14 * pLutFine.r) * (0.76 + 0.32 * brushPress);
    float dryBreak = smoothstep(0.42, 0.86, mix(pLut.b, strokeWave, 0.46));

    float distFadeSil = 1.0 - smoothstep(68.0, 185.0, zC) * 0.46;
    float distFadeFine = 1.0 - smoothstep(26.0, 92.0, zC) * 0.76;

    // Refined Hairline Museum Gongbi Line Weights (NO heavy black outlines around trunks/planters!)
    float wTier1 = tier1Silhouette * 0.64 * nibGrain * shadeInkWeight * distFadeSil * outerAff;
    float wTier2 = tier2Structure * 0.42 * nibGrain * shadeInkWeight * flatGroundSuppress * distFadeFine * innerAff;
    float wTier3 = partIdEdge * 0.19 * dryBreak * flatGroundSuppress * distFadeFine * innerAff;
    float cornerPool = clamp(tier1Silhouette * rawTier2 * 0.36, 0.0, 0.24) * innerAff;

    float inkMask = clamp(wTier1 + wTier2 + wTier3 + cornerPool, 0.0, 0.78);

    // Warm Ming Pine-Soot & Sepia-Huaqing Gongbi Ink (墨分五色: 温润松烟细墨，不生硬死黑!)
    const vec3 WARM_PINE_INK = vec3(0.068, 0.046, 0.035);
    const vec3 DEEP_SONG_INK = vec3(0.032, 0.028, 0.030);
    vec3 fineNibInk = mix(shadedCol * 0.32, WARM_PINE_INK, 0.64);
    vec3 outerNibInk = mix(shadedCol * 0.22, DEEP_SONG_INK, 0.78);
    vec3 inkColor = mix(fineNibInk, outerNibInk, clamp(tier1Silhouette * 1.1 + cornerPool, 0.0, 1.0));

    return mix(shadedCol, inkColor, inkMask);
  }

  vec3 linearToSrgb(vec3 c) {
    c = max(c, vec3(0.0));
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    float zCenter;
    float skyFlag;
    float washMask;
    float worldUp;
    vec2 paperUv = (vUv * uResolution) / 512.0;
    vec4 pLut = texture(tNoiseLut, paperUv * 1.32);
    vec4 pLutFine = texture(tNoiseLut, paperUv * 4.45 + vec2(0.19, 0.43));
    vec3 baseCol = sampleWatercolorMasterpiece(vUv, pLut, pLutFine, zCenter, skyFlag, washMask, worldUp);

    // Subtle Cinematic Shallow DoF (keeps hero architecture razor sharp while softly breathing at far edges!)
    float focalHalfBand = max(14.0, uFocusDepth * 0.34);
    float depthDiff = skyFlag > 0.5 ? 0.0 : max(0.0, abs(zCenter - uFocusDepth) - focalHalfBand) / max(uFocusDepth * 0.75, 10.0);
    float coc = clamp(depthDiff * 0.55 * uDofStrength, 0.0, 0.75);

    vec3 dofCol = baseCol;
    if (uDofStrength > 0.04 && coc > 0.035) {
      float aspectY = uResolution.x / max(uResolution.y, 1.0);
      vec2 blurRadius = (vec2(coc * 3.8) / uResolution) * vec2(1.0, min(1.35, aspectY));
      vec3 acc = baseCol * 2.2;
      float wSum = 2.2;
      for (int i = 1; i <= 8; i++) {
        float fi = float(i);
        float r = sqrt(fi / 8.0);
        float theta = fi * 2.39996323;
        vec2 sUv = clamp(vUv + vec2(cos(theta), sin(theta)) * r * blurRadius, 0.002, 0.998);
        float sDepth = linearDepth(sUv);
        vec3 sCol = sDepth >= uCameraFar * 0.96 ? evaluateJiangnanSilkSky(sUv) : texture(tColor, sUv).rgb;
        float w = sDepth < zCenter - 2.5 ? 0.28 : 1.0;
        acc += sCol * w;
        wSum += w;
      }
      dofCol = acc / wSum;
    }

    // Reconstruct 3D World Position for Authentic Wu School Floating Silk Mist & Xuan-Paper Cloud Breath (以云烟破界画之板!)
    if (skyFlag < 0.5 && uFocusDepth > 2.5) {
      vec2 ndc = vUv * 2.0 - 1.0;
      vec3 rayDir = normalize(uCamForward + ndc.x * uAspect * uTanHalfFov * uCamRight + ndc.y * uTanHalfFov * uCamUp);
      float cosFwd = max(dot(rayDir, uCamForward), 0.12);
      vec3 worldPos = uCamPos + rayDir * (zCenter / cosFwd);

      // 1) Organic 3D drifting silk-cloud ribbons across peripheral wings & canal air (以云烟破界画之板 — softly veils boxy side buildings!)
      float cloudA = texture(tNoiseLut, worldPos.xz * 0.0095 + vec2(uTime * 0.0016, -uTime * 0.0008)).g;
      float cloudB = texture(tNoiseLut, worldPos.xz * 0.024 - vec2(uTime * 0.0011, uTime * 0.0013)).g;
      float cloudRibbon = smoothstep(0.30, 0.82, cloudA * 0.65 + cloudB * 0.35);

      // Protect hero focal architecture completely from milky foreground fog!
      // Only peripheral side wings (> 30m from focus) and deep backgrounds breathe in Wu School silk mist.
      vec3 focalWorld = uCamPos + uCamForward * uFocusDepth;
      float distFromFocal = length((worldPos.xz - focalWorld.xz) * vec2(0.82, 1.0));
      float periphVeil = smoothstep(max(30.0, uFocusDepth * 0.68), max(92.0, uFocusDepth * 1.65), distFromFocal);
      float heightMist = (1.0 - smoothstep(0.4, 8.5, worldPos.y)) * 0.34 + smoothstep(4.5, 13.0, worldPos.y) * 0.56;
      // Gentle water-vapor mist rising along slender 8.3m Ganjiang River
      float canalVapor = smoothstep(88.0, 98.0, worldPos.z) * (1.0 - smoothstep(112.0, 124.0, worldPos.z)) * (1.0 - smoothstep(-0.2, 4.2, worldPos.y));
      // Scroll corner Xuan-paper breathing cloud ONLY on distant backdrop (NEVER fogging hero plaques/eaves!)
      float distCloudGate = smoothstep(32.0, 90.0, zCenter);
      float cornerCloud = smoothstep(0.54, 0.98, length((vUv - 0.5) * vec2(1.15, 1.25))) * cloudRibbon * 0.26 * distCloudGate;

      float silkCloudAmt = clamp(periphVeil * heightMist * (0.20 + 0.44 * cloudRibbon) + canalVapor * cloudRibbon * 0.28 + cornerCloud, 0.0, 0.58);
      float farHaze = smoothstep(max(uFocusDepth + 68.0, 125.0), max(uFocusDepth + 210.0, 290.0), zCenter) * 0.56;
      float totalMist = clamp(silkCloudAmt + farHaze, 0.0, 0.68);

      vec3 silkMistCol = mix(uPaperColor, vec3(0.962, 0.934, 0.876), 0.60);
      dofCol = mix(dofCol, silkMistCol, totalMist);
    }

    // Subtle Warm Golden Autumn Morning Sun Shafts (God Rays)
    vec2 clampedSun = clamp(uSunScreenPos, vec2(-0.25), vec2(1.25));
    float sunProx = exp(-distance(vUv, clampedSun) * 1.45);
    if (uGodRayStrength >= 0.04 && sunProx >= 0.10) {
      vec2 rayDelta = (clampedSun - vUv) * (0.58 / 4.0);
      vec2 marchUv = vUv + rayDelta * (hash12(vUv * uResolution) * 0.72);
      float shaftAcc = 0.0;
      float decay = 1.0;
      for (int i = 0; i < 4; i++) {
        marchUv += rayDelta;
        shaftAcc += step(uCameraFar * 0.92, linearDepth(marchUv)) * decay;
        decay *= 0.78;
      }
      shaftAcc /= 4.0;
      float geoMask = mix(0.14, 0.84, washMask * (1.0 - skyFlag));
      dofCol += uSunColor * shaftAcc * sunProx * uGodRayStrength * geoMask * 0.24;
    }

    // Dual-Scale 300g Handmade Mulberry Xuan-Paper & Woven Ming Shu-Juan Silk Relief (古绢丝缕与宣纸帘纹!)
    vec2 sunDir2D = normalize(clampedSun - vec2(0.5, 0.45) + vec2(0.001));
    float macroSheen = (pLut.b - pLut.g) * dot(vec2(0.7, 0.7), sunDir2D) * 0.030;
    float fineMulberry = (pLutFine.r - 0.5) * 0.017 + (pLutFine.b - pLutFine.g) * 0.012;
    float paperGrain = (pLut.r - 0.5) * 0.020 + macroSheen + fineMulberry;
    dofCol += paperGrain;

    // Mounted Antique Handscroll Tea-Silk Margin Warmth (古画装裱绢边微熏茶色暗角)
    vec2 centered = (vUv - 0.5) * vec2(1.06, 1.12);
    float cinemaVig = smoothstep(0.56, 1.04, length(centered));
    vec3 antiqueTeaMount = dofCol * vec3(0.92, 0.87, 0.80);
    dofCol = mix(dofCol, antiqueTeaMount, cinemaVig * 0.36);

    // Three-Alum Nine-Dyeing Mineral Chroma, Ink-Bone Depth & Gentle Plaster Highlight Protection!
    float lumPost = dot(max(dofCol, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
    float midMask = (1.0 - smoothstep(0.62, 1.05, lumPost)) * smoothstep(0.02, 0.20, lumPost);
    dofCol = max(vec3(0.0), mix(vec3(lumPost), dofCol, 1.0 + 0.24 * midMask));
    // Gentle painterly S-curve preserving deep obsidian lacquer & pine-soot darks while protecting warm clam-shell walls!
    vec3 sCurve = smoothstep(vec3(-0.012), vec3(1.035), dofCol);
    dofCol = mix(dofCol, sCurve, 0.22);
    // Soft highlight shoulder compression above 0.78 so sunlit Suzhou plaster NEVER blows out to flat #FFFFFF!
    dofCol = (dofCol * (vec3(1.0) + dofCol * 0.14)) / (vec3(1.0) + dofCol * 0.21);
    dofCol = clamp(dofCol, 0.0, 1.0);

    fragColor = vec4(linearToSrgb(dofCol), 1.0);
  }
`;

export class WumenPostPass {
  private sceneRT: THREE.WebGLRenderTarget;
  private readonly postScene: THREE.Scene;
  private readonly postCam: THREE.OrthographicCamera;
  private readonly material: THREE.ShaderMaterial;
  private readonly clearNormalBuf = new Float32Array([0.5, 0.5, 1.0, 0.0]);
  private readonly camFwd = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly camUp = new THREE.Vector3();
  private readonly sunScreenVec = new THREE.Vector3();

  constructor(width: number, height: number, dpr: number) {
    const rw = Math.max(1, Math.floor(width * dpr));
    const rh = Math.max(1, Math.floor(height * dpr));

    this.sceneRT = this.createMrtTarget(rw, rh);
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tColor: { value: this.sceneRT.textures[0] },
        tNormalId: { value: this.sceneRT.textures[1] },
        tDepth: { value: this.sceneRT.depthTexture },
        tNoiseLut: WUMEN_GLOBALS.tNoiseLut,
        uResolution: { value: new THREE.Vector2(rw, rh) },
        uCameraNear: { value: 0.25 },
        uCameraFar: { value: 450.0 },
        uFocusDepth: { value: 55.0 },
        uDofStrength: { value: 0.35 },
        uSunScreenPos: { value: new THREE.Vector2(0.72, 0.86) },
        uGodRayStrength: { value: 0.32 },
        uCamPos: { value: new THREE.Vector3(0, 10, 40) },
        uCamForward: { value: new THREE.Vector3(0, 0, -1) },
        uCamRight: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(17.0)) },
        uAspect: { value: rw / Math.max(rh, 1) },
        uSunDir: WUMEN_GLOBALS.uSunDir,
        uSkyTint: WUMEN_GLOBALS.uSkyTint,
        uSunColor: WUMEN_GLOBALS.uSunColor,
        uShadowTint: WUMEN_GLOBALS.uShadowTint,
        uPaperColor: WUMEN_GLOBALS.uPaperColor,
        uDuskGlow: WUMEN_GLOBALS.uDuskGlow,
        uTime: WUMEN_GLOBALS.uTime,
      },
    });
    // Re-bind shared uniform object refs directly so async LUT upgrades propagate automatically!
    Object.assign(this.material.uniforms, {
      tNoiseLut: WUMEN_GLOBALS.tNoiseLut,
      uSunDir: WUMEN_GLOBALS.uSunDir,
      uSkyTint: WUMEN_GLOBALS.uSkyTint,
      uSunColor: WUMEN_GLOBALS.uSunColor,
      uShadowTint: WUMEN_GLOBALS.uShadowTint,
      uPaperColor: WUMEN_GLOBALS.uPaperColor,
      uDuskGlow: WUMEN_GLOBALS.uDuskGlow,
      uTime: WUMEN_GLOBALS.uTime,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.postScene.add(quad);
  }

  private createMrtTarget(rw: number, rh: number): THREE.WebGLRenderTarget {
    const depthTex = new THREE.DepthTexture(rw, rh);
    depthTex.format = THREE.DepthFormat;
    depthTex.type = THREE.UnsignedIntType;

    const rt = new THREE.WebGLRenderTarget(rw, rh, {
      count: 2,
      samples: 0,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: depthTex,
    });
    rt.textures[0].name = 'WumenColorInkAff_16F';
    rt.textures[1].name = 'WumenViewNormalPartId_16F';
    return rt;
  }

  public setSize(width: number, height: number, dpr: number): void {
    const rw = Math.max(1, Math.floor(width * dpr));
    const rh = Math.max(1, Math.floor(height * dpr));
    if (this.sceneRT.depthTexture) this.sceneRT.depthTexture.dispose();
    this.sceneRT.dispose();
    this.sceneRT = this.createMrtTarget(rw, rh);
    this.material.uniforms.tColor.value = this.sceneRT.textures[0];
    this.material.uniforms.tNormalId.value = this.sceneRT.textures[1];
    this.material.uniforms.tDepth.value = this.sceneRT.depthTexture;
    this.material.uniforms.uResolution.value.set(rw, rh);
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    focusDepth: number,
    dofStrength: number = 0.34,
    godRayStrength: number = 0.30,
  ): void {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    this.camRight.set(e[0], e[1], e[2]).normalize();
    this.camUp.set(e[4], e[5], e[6]).normalize();
    this.camFwd.set(-e[8], -e[9], -e[10]).normalize();

    const u = this.material.uniforms;
    u.uCamPos.value.copy(camera.position);
    u.uCamForward.value.copy(this.camFwd);
    u.uCamRight.value.copy(this.camRight);
    u.uCamUp.value.copy(this.camUp);
    u.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    u.uAspect.value = camera.aspect;
    u.uCameraNear.value = camera.near;
    u.uCameraFar.value = camera.far;
    u.uFocusDepth.value = focusDepth;
    u.uDofStrength.value = dofStrength;
    u.uGodRayStrength.value = godRayStrength;

    // Project sun direction onto screen space for morning God Rays
    this.sunScreenVec.copy(camera.position).addScaledVector(WUMEN_GLOBALS.uSunDir.value, 180.0).project(camera);
    u.uSunScreenPos.value.set(this.sunScreenVec.x * 0.5 + 0.5, this.sunScreenVec.y * 0.5 + 0.5);

    renderer.setRenderTarget(this.sceneRT);
    renderer.setClearColor(WUMEN_GLOBALS.uPaperColor.value, 0.0);
    renderer.clear(true, true, false);

    // Clear MRT attachment 1 (ViewNormal + PartID) cleanly to neutral forward normal & partId=0
    const gl = renderer.getContext() as WebGL2RenderingContext;
    gl.clearBufferfv(gl.COLOR, 1, this.clearNormalBuf);

    renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCam);
  }

  public dispose(): void {
    if (this.sceneRT.depthTexture) this.sceneRT.depthTexture.dispose();
    this.sceneRT.dispose();
    this.material.dispose();
  }
}
