import * as THREE from 'three';
import { bindWumenGlobals, WUMEN_GLOBALS } from './watercolorGlobals';
import { WC_SHARED_SHADOW_AND_GOBO_GLSL } from './wumenWatercolorMaterials';

/**
 * Luminous Wen Zhengming Mineral-Jade Panchi Water Shader (WebGL2 GLSL3 MRT):
 * - Translucent celadon-jade ink wash with soft Vogel-Disk shadows from Panqiao bridge
 * - Delicate animated concentric ripples & graceful swimming vermilion koi fish
 * - Luminous Jiangnan celadon sky Fresnel reflection
 */
export function createWumenPanchiWaterMaterial(
  poolCenterXZ: readonly [number, number],
  poolRadius: number,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: {
      ...WUMEN_GLOBALS,
      uPoolCenter: { value: new THREE.Vector2(poolCenterXZ[0], poolCenterXZ[1]) },
      uPoolRadius: { value: poolRadius },
    },
    vertexShader: /* glsl */ `
      out vec3 vWorldPos;
      out vec3 vViewNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vViewNormal = normalize((viewMatrix * vec4(mat3(modelMatrix) * normal, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalId;

      in vec3 vWorldPos;
      in vec3 vViewNormal;

      uniform vec2 uPoolCenter;
      uniform float uPoolRadius;

      ${WC_SHARED_SHADOW_AND_GOBO_GLSL}

      float koiShape(vec2 p, vec2 center, float angle, float phase) {
        vec2 d = p - center;
        float ca = cos(angle), sa = sin(angle);
        vec2 loc = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca);
        loc.y += sin(loc.x * 5.2 - phase * 4.5) * 0.055 * smoothstep(0.1, -0.5, loc.x);
        float halfW = mix(0.024, 0.125, smoothstep(-0.48, 0.16, loc.x)) * smoothstep(0.32, 0.05, loc.x);
        return smoothstep(halfW, halfW * 0.42, abs(loc.y)) * step(-0.46, loc.x) * step(loc.x, 0.30);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float dCenter = length(p - uPoolCenter);
        float edgeT = smoothstep(uPoolRadius * 0.40, uPoolRadius * 0.98, dCenter);

        vec4 lutA = texture(tNoiseLut, p * 0.09 + vec2(uTime * 0.012, -uTime * 0.009));
        vec4 lutB = texture(tNoiseLut, p * 0.19 - vec2(uTime * 0.016, uTime * 0.011));
        float ripple = (lutA.g + lutB.r) * 0.5;

        // Luminous mineral celadon-jade watercolor wash
        vec3 deepJade = vec3(0.115, 0.245, 0.225);
        vec3 shallowCeladon = vec3(0.245, 0.410, 0.370);
        vec3 waterCol = mix(deepJade, shallowCeladon, 0.35 + 0.48 * edgeT);
        waterCol *= (0.90 + 0.20 * ripple);

        // Graceful vermilion-gold koi fish swimming on both west & east basins of Panchi
        float koi = 0.0;
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float side = (i < 3) ? -1.0 : 1.0;
          float t = uTime * (0.22 + fi * 0.03) + fi * 1.45;
          vec2 kc = uPoolCenter + vec2(side * (5.2 + sin(t) * 2.4), 4.6 + cos(t * 0.85) * 2.3);
          vec2 kv = vec2(side * cos(t) * 2.4, -sin(t * 0.85) * 1.95);
          koi = max(koi, koiShape(p, kc, atan(kv.y, kv.x), t));
        }
        waterCol = mix(waterCol, vec3(0.76, 0.22, 0.11), koi * 0.58);

        // Bridge & parapet Vogel-Disk watercolor shadow across water surface
        float sh = sampleWatercolorShadow(vWorldPos, vec3(0.0, 1.0, 0.0));
        waterCol *= mix(uShadowTint * 0.92, vec3(1.04), 0.32 + 0.68 * sh);

        // Celadon morning sky Fresnel reflection + delicate fine-brush pale ink wave lines
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vec3((lutA.b - 0.5) * 0.10, 1.0, (lutB.b - 0.5) * 0.10));
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
        waterCol = mix(waterCol, mix(uSkyTint, uPaperColor, 0.32), clamp(fresnel * 0.62 + 0.12, 0.0, 0.70));

        float inkWave = smoothstep(0.64, 0.82, ripple);
        waterCol = mix(waterCol, uPaperColor * 0.96, inkWave * 0.18);

        // Soft pool-edge stone darkening
        float nearBridge = 1.0 - smoothstep(2.2, 3.8, abs(p.x));
        float nearNorthWall = 1.0 - smoothstep(0.0, 1.4, abs(p.y - uPoolCenter.y));
        waterCol *= (1.0 - max(edgeT * 0.18, max(nearBridge * 0.26, nearNorthWall * 0.24)));

        gColor = vec4(waterCol, 0.10);
        gNormalId = vec4(normalize(vViewNormal) * 0.5 + 0.5, 0.0);
      }
    `,
  });

  return bindWumenGlobals(mat);
}

/**
 * Wen Zhengming Gusu Canal Water Shader (干将河 & 平江河水韵着色器 — WebGL2 GLSL3 MRT):
 * - Replaces flat green paint-bucket canal fill with authentic Song-Ming blue-and-green water brushwork:
 *   1) Deep mineral Huaqing-jade shoreline & stone-bridge arch shadow reflections (岸影涵青 · 桥洞积翠)
 *   2) Sinuous fine-brush calligraphic water ripple threads (游丝描水纹 · 细浪鳞鳞)
 *   3) Shimmering white-wall & golden-ginkgo watercolor reflections + drifting golden autumn leaves on water
 */
export function createWumenCanalWaterMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: {
      ...WUMEN_GLOBALS,
    },
    vertexShader: /* glsl */ `
      out vec3 vWorldPos;
      out vec3 vViewNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vViewNormal = normalize((viewMatrix * vec4(mat3(modelMatrix) * normal, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalId;

      in vec3 vWorldPos;
      in vec3 vViewNormal;

      ${WC_SHARED_SHADOW_AND_GOBO_GLSL}

      void main() {
        vec2 p = vWorldPos.xz;
        // Anisotropic flow coordinates aligned roughly along Ganjiang Canal (East-West) & Pingjiang Canal (North-South)
        bool isPingjiangNS = (p.x < -102.0 && p.y < 102.0);
        vec2 flowUv = isPingjiangNS ? vec2(p.y * 0.055, p.x * 0.22) : vec2(p.x * 0.055, p.y * 0.22);

        vec4 lutA = texture(tNoiseLut, flowUv + vec2(uTime * 0.006, -uTime * 0.003));
        vec4 lutB = texture(tNoiseLut, flowUv * 2.3 - vec2(uTime * 0.008, uTime * 0.004));
        float wash = lutA.g * 0.62 + lutB.g * 0.38;

        // 1. Rich Three-Alum Nine-Dyeing Mineral Malachite & Huaqing Jade Base
        vec3 deepHuaqing = vec3(0.068, 0.175, 0.172);   // 浓花青墨玉 (embankment & bridge shadow depth)
        vec3 midMalachite = vec3(0.155, 0.315, 0.285);  // 三绿合花青 (mid-stream jade)
        vec3 litCeladon = vec3(0.320, 0.495, 0.445);    // 受光石绿清波

        vec3 waterCol = mix(deepHuaqing, midMalachite, smoothstep(0.22, 0.68, wash));
        waterCol = mix(waterCol, litCeladon, smoothstep(0.58, 0.92, wash) * 0.65);

        // 2. Shimmering Watercolor Reflection Bands of White Walls, Willows & Golden Ginkgos!
        float reflWave = sin(p.y * 2.4 + lutA.g * 5.2 + uTime * 0.9) * 0.5 + 0.5;
        float wallRefl = smoothstep(0.62, 0.92, reflWave * lutB.g) * 0.22;
        waterCol = mix(waterCol, mix(uPaperColor, vec3(0.86, 0.88, 0.82), 0.4), wallRefl);

        // Warm golden-ochre reflection shimmer near trees & sunlit ripples
        float goldShimmer = smoothstep(0.70, 0.95, lutA.r * reflWave) * 0.16;
        waterCol = mix(waterCol, vec3(0.68, 0.54, 0.24), goldShimmer);

        // 3. Deep Huaqing Arch Reflections under Real Ganjiang Bridges (X ~ -107.5 & +77.5) & 3 Pingjiang Canal Bridges (Z ~ 18.0, 7.2, -82.5)!
        float underBridge1 = exp(-pow((p.x + 107.5) / 5.8, 2.0)) * smoothstep(114.0, 118.0, p.y);
        float underBridge2 = exp(-pow((p.x - 77.5) / 3.6, 2.0)) * smoothstep(84.0, 88.0, p.y);
        float inPjChannel = smoothstep(-132.0, -128.0, p.x) * (1.0 - smoothstep(-118.0, -114.0, p.x));
        float underPjBridges = (
          exp(-pow((p.y - 18.0) / 2.6, 2.0))
          + exp(-pow((p.y - 7.2) / 2.4, 2.0))
          + exp(-pow((p.y + 82.5) / 2.6, 2.0))
        ) * inPjChannel;
        float bridgeShade = clamp(underBridge1 + underBridge2 + underPjBridges, 0.0, 1.0);
        waterCol = mix(waterCol, deepHuaqing * 0.68, bridgeShade * 0.65);

        // Real-time Vogel-Disk watercolor shadow from balustrades, bridges & riverside willows
        float sh = sampleWatercolorShadow(vWorldPos, vec3(0.0, 1.0, 0.0));
        waterCol *= mix(vec3(0.60, 0.68, 0.72), vec3(1.05), 0.25 + 0.75 * sh);

        // 4. Wen Zhengming Fine-Brush Calligraphic "You-Si" Water Lines (游丝水纹: 纤细断续水墨与绢白波线!)
        float wavePhase = (isPingjiangNS ? p.x : p.y) * 3.6 + (lutA.g - 0.5) * 3.4 + sin((isPingjiangNS ? p.y : p.x) * 0.45 + uTime * 0.5) * 0.8;
        float threadLine = smoothstep(0.86, 0.98, sin(wavePhase));
        float threadBreak = smoothstep(0.38, 0.76, lutB.r);
        // Dark pine-ink ripple thread + adjacent luminous silk highlight thread
        waterCol = mix(waterCol, deepHuaqing * 0.55, threadLine * threadBreak * 0.34);
        float silkThread = smoothstep(0.88, 0.99, sin(wavePhase + 1.15)) * threadBreak;
        waterCol = mix(waterCol, mix(uPaperColor, uSkyTint, 0.35), silkThread * 0.28);

        // 5. Occasional Tiny Floating Golden Autumn Ginkgo Leaves Drifting on the Canal!
        vec2 leafGrid = fract(p * 0.36 + vec2(uTime * 0.008, 0.0)) - 0.5;
        vec2 leafCell = floor(p * 0.36 + vec2(uTime * 0.008, 0.0));
        float cellRand = fract(sin(dot(leafCell, vec2(12.9898, 78.233))) * 43758.5453);
        if (cellRand > 0.91) {
          float leafR = length(leafGrid * vec2(1.0, 1.4));
          float leafMask = 1.0 - smoothstep(0.035, 0.065, leafR);
          waterCol = mix(waterCol, vec3(0.86, 0.64, 0.16), leafMask * 0.85);
        }

        // Gentle Jiangnan sky Fresnel reflection
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vec3((lutA.b - 0.5) * 0.12, 1.0, (lutB.b - 0.5) * 0.12));
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);
        waterCol = mix(waterCol, mix(uSkyTint, uPaperColor, 0.42), clamp(fresnel * 0.52 + 0.08, 0.0, 0.58));

        gColor = vec4(waterCol, 0.14);
        gNormalId = vec4(normalize(vViewNormal) * 0.5 + 0.5, 0.0);
      }
    `,
  });

  return bindWumenGlobals(mat);
}
