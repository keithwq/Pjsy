import * as THREE from 'three';
import { SCROLL_CONFIG } from '@/config/scroll.config';
import { bindWumenGlobals, WUMEN_GLOBALS } from '@/rendering/watercolorGlobals';

export interface VectorUvRect {
  uMin: number;
  vMin: number;
  uSpan: number;
  vSpan: number;
}

/**
 * Shared WebGL2 GLSL3 Dual-Sampler Dynamic Vector Tile Material:
 * - Samples high-DPI `tVectorTile` (2048x2048 zoomed viewport) inside `uTileRect`,
 *   and smoothly falls back (`smoothstep` feather) to `tBaseFull` (1024x1024 full surface)
 *   outside `uTileRect` — 100% ZERO UV clamping stripe smears when panning at 1,000x..10,000x!
 */
function createDualTileMicroMaterial(
  zoomedTex: THREE.CanvasTexture,
  baseFullTex: THREE.CanvasTexture,
  options: {
    hasBookSpineCrease?: boolean;
    partId?: number;
    edgeInkMax?: number;
  } = {},
): THREE.ShaderMaterial {
  const hasSpine = options.hasBookSpineCrease ? 1.0 : 0.0;
  const partId = options.partId ?? 0.42;
  const edgeInkMax = options.edgeInkMax ?? 0.46;

  return bindWumenGlobals(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: {
        ...WUMEN_GLOBALS,
        tVectorTile: { value: zoomedTex },
        tBaseFull: { value: baseFullTex },
        uTileRect: { value: new THREE.Vector4(0.0, 0.0, 1.0, 1.0) },
        uMicroDetailBoost: { value: 0.0 },
        uHasSpine: { value: hasSpine },
        uPartId: { value: partId },
        uEdgeInkMax: { value: edgeInkMax },
      },
      vertexShader: /* glsl */ `
        out vec2 vUv;
        out vec3 vWorldPos;
        out vec3 vWorldNormal;
        out vec3 vViewNormal;

        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewNormal = normalize((viewMatrix * vec4(vWorldNormal, 0.0)).xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;

        layout(location = 0) out vec4 gColor;
        layout(location = 1) out vec4 gNormalId;

        in vec2 vUv;
        in vec3 vWorldPos;
        in vec3 vWorldNormal;
        in vec3 vViewNormal;

        uniform sampler2D tVectorTile;
        uniform sampler2D tBaseFull;
        uniform sampler2D tNoiseLut;
        uniform vec4 uTileRect;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uPaperColor;
        uniform float uMicroDetailBoost;
        uniform float uHasSpine;
        uniform float uPartId;
        uniform float uEdgeInkMax;

        void main() {
          vec2 localUv = (vUv - uTileRect.xy) / max(uTileRect.zw, vec2(0.0001));
          // Smooth interior blend mask so pixels outside the zoomed tile sample tBaseFull cleanly (ZERO edge smear!)
          float inU = smoothstep(0.0, 0.035, localUv.x) * (1.0 - smoothstep(0.965, 1.0, localUv.x));
          float inV = smoothstep(0.0, 0.035, localUv.y) * (1.0 - smoothstep(0.965, 1.0, localUv.y));
          float tileBlend = (uTileRect.z >= 0.995) ? 1.0 : clamp(inU * inV, 0.0, 1.0);

          vec3 tileCol = texture(tVectorTile, clamp(localUv, 0.001, 0.999)).rgb;
          vec3 baseCol = texture(tBaseFull, clamp(vUv, 0.001, 0.999)).rgb;
          vec3 inkSurf = mix(baseCol, tileCol, tileBlend);

          float fiberA = texture(tNoiseLut, vUv * 28.0).r;
          float fiberB = texture(tNoiseLut, vUv * 125.0 + vec2(0.31, 0.67)).b;
          float paperMicro = mix(fiberA, fiberB, 0.55) - 0.5;
          inkSurf *= (1.0 + paperMicro * (0.042 + 0.052 * uMicroDetailBoost));

          float spineShadow = 1.0;
          if (uHasSpine > 0.5) {
            float spineDist = abs(vUv.x - 0.5);
            spineShadow = 1.0 - exp(-spineDist * 26.0) * 0.24;
          }

          vec3 N = normalize(vWorldNormal);
          vec3 VN = normalize(vViewNormal);
          if (!gl_FrontFacing) {
            N = -N;
            VN = -VN;
          }
          float ndl = max(dot(N, uSunDir), 0.0) * 0.55 + 0.45;
          vec3 warmLit = mix(vec3(0.91, 0.87, 0.81), uSunColor * 1.05, ndl);
          vec3 finalCol = inkSurf * warmLit * spineShadow;

          float borderDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
          float edgeInkAff = mix(0.012, uEdgeInkMax, 1.0 - smoothstep(0.0, 0.018, borderDist));

          gColor = vec4(finalCol, edgeInkAff);
          gNormalId = vec4(VN * 0.5 + 0.5, uPartId);
        }
      `,
    }),
  );
}

function configureCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * SPEC §2 & §5.1 (LOD 4): Dynamic Viewport Vector UV Tile Engine (2048x2048 Offscreen Canvas2D)
 * -----------------------------------------------------------------------------------------------
 * 1. `DynamicBookMicroEngine`: 10,000x curved 3D textbook double-page spread + soft-bleed vermilion comment
 * 2. `DynamicSteleMicroEngine`: 5,000x Changyuan County School Stele chiseled Ming-Qing rubbing
 * 3. `DynamicGinkgoLeafMicroEngine`: 10,000x golden ginkgo fan leaf dichotomous vascular veins
 */
export class DynamicBookMicroEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  public readonly baseTexture: THREE.CanvasTexture;
  public readonly material: THREE.ShaderMaterial;

  private lastRect: VectorUvRect = { uMin: -1, vMin: -1, uSpan: -1, vSpan: -1 };
  private readonly tileSize: number;

  constructor(tileSize = 2048) {
    this.tileSize = tileSize;
    this.canvas = document.createElement('canvas');
    this.canvas.width = tileSize;
    this.canvas.height = tileSize;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context for DynamicBookMicroEngine');
    this.ctx = ctx;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 1024;
    this.baseCanvas.height = 1024;
    const baseCtx = this.baseCanvas.getContext('2d')!;
    this.rasterizeSpreadToContext(baseCtx, 1024, { uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 });

    this.texture = configureCanvasTexture(this.canvas);
    this.baseTexture = configureCanvasTexture(this.baseCanvas);
    this.baseTexture.needsUpdate = true;

    this.material = createDualTileMicroMaterial(this.texture, this.baseTexture, {
      hasBookSpineCrease: true,
      partId: 0.42,
      edgeInkMax: 0.45,
    });

    this.updateForRect({ uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 }, 0);
  }

  public updateForZoom(zScale: number, focusU = 0.72, focusV = 0.36): void {
    let span = 1.0;
    if (zScale > 240) {
      const t = THREE.MathUtils.clamp((Math.log10(zScale) - Math.log10(240)) / (4.0 - Math.log10(240)), 0, 1);
      span = THREE.MathUtils.lerp(1.0, 0.085, Math.pow(t, 0.85));
    }
    const clampedU = THREE.MathUtils.clamp(focusU, 0.04, 0.96);
    const clampedV = THREE.MathUtils.clamp(focusV, 0.04, 0.96);
    const uMin = THREE.MathUtils.clamp(clampedU - span * 0.5, 0.0, 1.0 - span);
    const vMin = THREE.MathUtils.clamp(clampedV - span * 0.5, 0.0, 1.0 - span);
    const microBoost = THREE.MathUtils.clamp((Math.log10(Math.max(zScale, 1)) - 2.2) / 1.8, 0, 1);
    this.updateForRect({ uMin, vMin, uSpan: span, vSpan: span }, microBoost);
  }

  public updateForRect(rect: VectorUvRect, microBoost: number): void {
    this.material.uniforms.uMicroDetailBoost.value = microBoost;
    const eps = Math.max(0.004, rect.uSpan * 0.06);
    if (
      Math.abs(rect.uMin - this.lastRect.uMin) < eps &&
      Math.abs(rect.vMin - this.lastRect.vMin) < eps &&
      Math.abs(rect.uSpan - this.lastRect.uSpan) < eps * 0.8
    ) {
      return;
    }

    this.lastRect = { ...rect };
    this.material.uniforms.uTileRect.value.set(rect.uMin, rect.vMin, rect.uSpan, rect.vSpan);
    this.rasterizeSpreadToContext(this.ctx, this.tileSize, rect);
    this.texture.needsUpdate = true;
  }

  private rasterizeSpreadToContext(ctx: CanvasRenderingContext2D, S: number, rect: VectorUvRect): void {
    ctx.save();
    ctx.fillStyle = '#F7F1E2';
    ctx.fillRect(0, 0, S, S);

    const toX = (u: number) => ((u - rect.uMin) / rect.uSpan) * S;
    const toY = (v: number) => (1.0 - (v - rect.vMin) / rect.vSpan) * S;
    const sc = S / rect.uSpan;

    // Microscopic organic mulberry Xuan-cotton paper fibers (dense multi-scale weave visible at 1,000x..10,000x!)
    ctx.strokeStyle = 'rgba(176, 156, 124, 0.17)';
    ctx.lineWidth = Math.max(0.65, 0.00038 * sc);
    const nFibers = rect.uSpan < 0.35 ? 420 : 96;
    for (let i = 0; i < nFibers; i++) {
      const fx = (i * 0.381966011) % 1.0;
      const fy = (i * 0.618033988 + 0.17) % 1.0;
      if (fx < rect.uMin - 0.04 || fx > rect.uMin + rect.uSpan + 0.04) continue;
      if (fy < rect.vMin - 0.04 || fy > rect.vMin + rect.vSpan + 0.04) continue;
      const fl = rect.uSpan < 0.35 ? 0.009 : 0.018;
      ctx.beginPath();
      ctx.moveTo(toX(fx), toY(fy));
      ctx.quadraticCurveTo(
        toX(fx + fl * 0.6 * Math.sin(i * 1.3)),
        toY(fy + fl * 0.5 * Math.cos(i * 1.1)),
        toX(fx + fl * Math.cos(i * 2.1)),
        toY(fy + fl * 0.8 * Math.sin(i * 1.7)),
      );
      ctx.stroke();
    }

    // Center stitched book gutter & classical Suzhou margin frames
    ctx.strokeStyle = 'rgba(128, 112, 92, 0.32)';
    ctx.lineWidth = Math.max(1.0, 0.0018 * sc);
    ctx.beginPath();
    ctx.moveTo(toX(0.5), toY(0.02));
    ctx.lineTo(toX(0.5), toY(0.98));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(138, 124, 102, 0.34)';
    ctx.lineWidth = Math.max(1.0, 0.0014 * sc);
    for (const [x0, x1] of [
      [0.055, 0.465],
      [0.535, 0.945],
    ]) {
      ctx.strokeRect(toX(x0), toY(0.92), (x1 - x0) * sc, 0.84 * sc);
    }

    ctx.strokeStyle = 'rgba(155, 146, 130, 0.25)';
    ctx.lineWidth = Math.max(0.8, 0.0009 * sc);
    for (let r = 0; r < 11; r++) {
      const ly = 0.82 - r * 0.062;
      ctx.beginPath();
      ctx.moveTo(toX(0.56), toY(ly));
      ctx.lineTo(toX(0.92), toY(ly));
      ctx.stroke();
    }

    // Left Page: Crisp printed classical reading passage
    const { chapterHeading, pageTextLines, redInkAnnotation, dateStamp } = SCROLL_CONFIG.bookMicroPage;
    ctx.fillStyle = '#2A2520';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(8, 0.026 * sc)}px "STKaiti", "KaiTi", "FangSong", serif`;
    ctx.fillText(chapterHeading, toX(0.085), toY(0.855));

    ctx.font = `400 ${Math.max(7, 0.0195 * sc)}px "STKaiti", "KaiTi", "Songti SC", serif`;
    ctx.fillStyle = '#332E28';
    pageTextLines.forEach((line, idx) => {
      if (!line) return;
      ctx.fillText(line, toX(0.085), toY(0.78 - idx * 0.056));
    });

    // Small ginkgo leaf vignette at bottom-left
    ctx.strokeStyle = 'rgba(178, 128, 38, 0.48)';
    ctx.lineWidth = Math.max(0.8, 0.0012 * sc);
    ctx.beginPath();
    ctx.arc(toX(0.12), toY(0.14), 0.022 * sc, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.lineTo(toX(0.12), toY(0.11));
    ctx.closePath();
    ctx.stroke();

    // Right Page: Student neat reading notes + 10,000x Vermilion Teacher Comment (natural capillary ink halo, ZERO double-ghost!)
    ctx.fillStyle = '#3A3A40';
    ctx.font = `400 ${Math.max(7, 0.021 * sc)}px "STKaiti", "KaiTi", serif`;
    const studentLines = [
      '秋风掠过银杏枝头，',
      '满院落下温润的金叶。',
      '走廊尽头书声朗朗，',
      '阳光正落在窗前书页。',
    ];
    studentLines.forEach((line, idx) => {
      ctx.fillText(line, toX(0.58), toY(0.795 - idx * 0.062));
    });

    ctx.save();
    ctx.shadowColor = 'rgba(184, 59, 42, 0.30)';
    ctx.shadowBlur = Math.max(1.5, 0.0024 * sc);
    ctx.strokeStyle = 'rgba(184, 59, 42, 0.82)';
    ctx.lineWidth = Math.max(1.2, 0.0023 * sc);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(toX(0.58), toY(0.585));
    ctx.bezierCurveTo(toX(0.68), toY(0.582), toX(0.76), toY(0.588), toX(0.85), toY(0.584));
    ctx.stroke();

    const annU = 0.595;
    const annV = 0.39;
    ctx.fillStyle = '#B83B2A';
    ctx.font = `600 ${Math.max(10, 0.030 * sc)}px "STKaiti", "KaiTi", "Songti SC", serif`;
    ctx.fillText(redInkAnnotation, toX(annU), toY(annV));

    ctx.strokeStyle = '#B83B2A';
    ctx.lineWidth = Math.max(1.2, 0.0025 * sc);
    ctx.beginPath();
    ctx.moveTo(toX(0.79), toY(0.32));
    ctx.lineTo(toX(0.815), toY(0.295));
    ctx.lineTo(toX(0.865), toY(0.352));
    ctx.stroke();

    ctx.fillStyle = 'rgba(184, 59, 42, 0.80)';
    ctx.font = `400 ${Math.max(7, 0.0165 * sc)}px "STKaiti", "KaiTi", serif`;
    ctx.fillText(dateStamp, toX(0.77), toY(0.24));
    ctx.restore();

    ctx.restore();
  }
}

/**
 * 5,000x Dynamic Vector Stone-Rubbing Micro Engine for the Primary Changyuan County School Stele (`长元县学古碑`)!
 */
export class DynamicSteleMicroEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  public readonly baseTexture: THREE.CanvasTexture;
  public readonly material: THREE.ShaderMaterial;
  private lastRect: VectorUvRect = { uMin: -1, vMin: -1, uSpan: -1, vSpan: -1 };
  private readonly tileSize: number;

  constructor(tileSize = 2048) {
    this.tileSize = tileSize;
    this.canvas = document.createElement('canvas');
    this.canvas.width = tileSize;
    this.canvas.height = tileSize;
    this.ctx = this.canvas.getContext('2d')!;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 1024;
    this.baseCanvas.height = 1024;
    this.rasterizeStele(this.baseCanvas.getContext('2d')!, 1024, { uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 });

    this.texture = configureCanvasTexture(this.canvas);
    this.baseTexture = configureCanvasTexture(this.baseCanvas);
    this.baseTexture.needsUpdate = true;

    this.material = createDualTileMicroMaterial(this.texture, this.baseTexture, {
      hasBookSpineCrease: false,
      partId: 0.51,
      edgeInkMax: 0.52,
    });
    this.updateForRect({ uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 }, 0);
  }

  public updateForZoom(zScale: number, focusU = 0.50, focusV = 0.50): void {
    let span = 1.0;
    if (zScale > 120) {
      const t = THREE.MathUtils.clamp((Math.log10(zScale) - Math.log10(120)) / (Math.log10(5000) - Math.log10(120)), 0, 1);
      span = THREE.MathUtils.lerp(1.0, 0.105, Math.pow(t, 0.85));
    }
    const uMin = THREE.MathUtils.clamp(focusU - span * 0.5, 0.0, 1.0 - span);
    const vMin = THREE.MathUtils.clamp(focusV - span * 0.5, 0.0, 1.0 - span);
    const boost = THREE.MathUtils.clamp((Math.log10(Math.max(zScale, 1)) - 1.9) / 1.8, 0, 1);
    this.updateForRect({ uMin, vMin, uSpan: span, vSpan: span }, boost);
  }

  public updateForRect(rect: VectorUvRect, microBoost: number): void {
    this.material.uniforms.uMicroDetailBoost.value = microBoost;
    const eps = Math.max(0.004, rect.uSpan * 0.06);
    if (
      Math.abs(rect.uMin - this.lastRect.uMin) < eps &&
      Math.abs(rect.vMin - this.lastRect.vMin) < eps &&
      Math.abs(rect.uSpan - this.lastRect.uSpan) < eps * 0.8
    ) {
      return;
    }
    this.lastRect = { ...rect };
    this.material.uniforms.uTileRect.value.set(rect.uMin, rect.vMin, rect.uSpan, rect.vSpan);
    this.rasterizeStele(this.ctx, this.tileSize, rect);
    this.texture.needsUpdate = true;
  }

  private rasterizeStele(ctx: CanvasRenderingContext2D, S: number, rect: VectorUvRect): void {
    ctx.save();
    // Weathered Qing Jinshan青石金石碑面底色
    ctx.fillStyle = '#CFC8B7';
    ctx.fillRect(0, 0, S, S);

    const toX = (u: number) => ((u - rect.uMin) / rect.uSpan) * S;
    const toY = (v: number) => (1.0 - (v - rect.vMin) / rect.vSpan) * S;
    const sc = S / rect.uSpan;

    // Multi-scale chiseled granite crystal & moss weathering fissures
    const nGranite = rect.uSpan < 0.35 ? 1100 : 420;
    for (let i = 0; i < nGranite; i++) {
      const u = (i * 0.3712913) % 1.0;
      const v = (i * 0.6180339 + 0.11) % 1.0;
      if (u < rect.uMin - 0.04 || u > rect.uMin + rect.uSpan + 0.04) continue;
      if (v < rect.vMin - 0.04 || v > rect.vMin + rect.vSpan + 0.04) continue;
      const rad = (rect.uSpan < 0.35 ? 0.00055 : 0.0012) * (1 + (i % 4) * 0.45) * sc;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(68, 72, 64, 0.14)' : i % 3 === 1 ? 'rgba(246, 240, 228, 0.16)' : 'rgba(116, 108, 92, 0.12)';
      ctx.fillRect(toX(u), toY(v), rad * 1.35, rad * 0.85);
    }

    // Fine diagonal stone-chisel crack lines (`金石风化冰裂纹`)
    ctx.strokeStyle = 'rgba(82, 78, 70, 0.24)';
    ctx.lineWidth = Math.max(0.75, 0.00065 * sc);
    for (let c = 0; c < 26; c++) {
      const u0 = (c * 0.29 + 0.12) % 0.88 + 0.06;
      const v0 = (c * 0.43 + 0.09) % 0.82 + 0.08;
      ctx.beginPath();
      ctx.moveTo(toX(u0), toY(v0));
      ctx.lineTo(toX(u0 + 0.045 * Math.cos(c * 1.7)), toY(v0 + 0.038 * Math.sin(c * 1.3)));
      ctx.stroke();
    }

    // Double incised classical stele border
    ctx.strokeStyle = 'rgba(64, 60, 54, 0.62)';
    ctx.lineWidth = Math.max(1.2, 0.0038 * sc);
    ctx.strokeRect(toX(0.085), toY(0.93), 0.83 * sc, 0.86 * sc);
    ctx.lineWidth = Math.max(0.8, 0.0016 * sc);
    ctx.strokeRect(toX(0.105), toY(0.912), 0.79 * sc, 0.824 * sc);

    // Monumental Stele Header (`碑额`: 長洲縣學記) with incised stone-highlight & deep-ink rubbing cavity
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headFont = `600 ${Math.max(10, 0.052 * sc)}px "STKaiti", "KaiTi", "Songti SC", serif`;
    ctx.font = headFont;
    ctx.fillStyle = 'rgba(248, 243, 232, 0.55)';
    ctx.fillText('長 洲 縣 學 記', toX(0.5012), toY(0.8262));
    ctx.fillStyle = '#2E302E';
    ctx.fillText('長 洲 縣 學 記', toX(0.50), toY(0.825));

    // Seven symmetrical vertical epigraphic columns (`ci = 3` sits EXACTLY at `cu = 0.500`, and `k = 3` `'光'` sits at `cv = 0.500`!)
    const cols = [
      '姑蘇學宮肇自宋元',
      '泮水澄明古杏參天',
      '名賢輩出禮樂昭明',
      '德潤文光弦歌不絕',
      '厚重大氣靈動雅致',
      '修德懷愛博學篤行',
      '崇德尚美樂學善思',
    ];
    ctx.font = `600 ${Math.max(8, 0.044 * sc)}px "STKaiti", "KaiTi", "Songti SC", serif`;
    cols.forEach((col, ci) => {
      const cu = 0.776 - ci * 0.092; // ci = 3 => cu = 0.500!
      for (let k = 0; k < col.length; k++) {
        const cv = 0.725 - k * 0.075; // k = 3 => cv = 0.500!
        if (cu < rect.uMin - 0.08 || cu > rect.uMin + rect.uSpan + 0.08) continue;
        if (cv < rect.vMin - 0.08 || cv > rect.vMin + rect.vSpan + 0.08) continue;
        // Chiseled upper-left sunlit granite lip + lower-right V-cut shadow + deep pine-ink incised groove
        ctx.fillStyle = 'rgba(252, 247, 236, 0.64)';
        ctx.fillText(col[k], toX(cu - 0.0011), toY(cv + 0.0011));
        ctx.fillStyle = 'rgba(72, 66, 58, 0.38)';
        ctx.fillText(col[k], toX(cu + 0.0010), toY(cv - 0.0010));
        ctx.fillStyle = '#242726';
        ctx.fillText(col[k], toX(cu), toY(cv));
      }
    });

    ctx.restore();
  }
}

/**
 * 10,000x Dynamic Vector Botanical Micro Engine for the Picked Golden Ginkgo Fan Leaf (`【拾叶观脉】`)!
 * Renders razor-sharp dichotomous vascular veins (`二叉分歧叶脉`), cellular mineral gold wash,
 * and warm ochre gongbi margin lines up to 10,000x!
 */
export class DynamicGinkgoLeafMicroEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  public readonly baseTexture: THREE.CanvasTexture;
  public readonly material: THREE.ShaderMaterial;
  private lastRect: VectorUvRect = { uMin: -1, vMin: -1, uSpan: -1, vSpan: -1 };
  private readonly tileSize: number;

  constructor(tileSize = 2048) {
    this.tileSize = tileSize;
    this.canvas = document.createElement('canvas');
    this.canvas.width = tileSize;
    this.canvas.height = tileSize;
    this.ctx = this.canvas.getContext('2d')!;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 1024;
    this.baseCanvas.height = 1024;
    this.rasterizeLeafVeins(this.baseCanvas.getContext('2d')!, 1024, { uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 });

    this.texture = configureCanvasTexture(this.canvas);
    this.baseTexture = configureCanvasTexture(this.baseCanvas);
    this.baseTexture.needsUpdate = true;

    this.material = createDualTileMicroMaterial(this.texture, this.baseTexture, {
      hasBookSpineCrease: false,
      partId: 0.63,
      edgeInkMax: 0.14,
    });
    this.updateForRect({ uMin: 0, vMin: 0, uSpan: 1, vSpan: 1 }, 0);
  }

  public updateForZoom(zScale: number, focusU = 0.52, focusV = 0.62): void {
    let span = 1.0;
    if (zScale > 180) {
      const t = THREE.MathUtils.clamp((Math.log10(zScale) - Math.log10(180)) / (4.0 - Math.log10(180)), 0, 1);
      span = THREE.MathUtils.lerp(1.0, 0.085, Math.pow(t, 0.85));
    }
    const uMin = THREE.MathUtils.clamp(focusU - span * 0.5, 0.0, 1.0 - span);
    const vMin = THREE.MathUtils.clamp(focusV - span * 0.5, 0.0, 1.0 - span);
    const boost = THREE.MathUtils.clamp((Math.log10(Math.max(zScale, 1)) - 2.1) / 1.8, 0, 1);
    this.updateForRect({ uMin, vMin, uSpan: span, vSpan: span }, boost);
  }

  public updateForRect(rect: VectorUvRect, microBoost: number): void {
    this.material.uniforms.uMicroDetailBoost.value = microBoost;
    const eps = Math.max(0.004, rect.uSpan * 0.06);
    if (
      Math.abs(rect.uMin - this.lastRect.uMin) < eps &&
      Math.abs(rect.vMin - this.lastRect.vMin) < eps &&
      Math.abs(rect.uSpan - this.lastRect.uSpan) < eps * 0.8
    ) {
      return;
    }
    this.lastRect = { ...rect };
    this.material.uniforms.uTileRect.value.set(rect.uMin, rect.vMin, rect.uSpan, rect.vSpan);
    this.rasterizeLeafVeins(this.ctx, this.tileSize, rect);
    this.texture.needsUpdate = true;
  }

  private rasterizeLeafVeins(ctx: CanvasRenderingContext2D, S: number, rect: VectorUvRect): void {
    ctx.save();
    const toX = (u: number) => ((u - rect.uMin) / rect.uSpan) * S;
    const toY = (v: number) => (1.0 - (v - rect.vMin) / rect.vSpan) * S;
    const sc = S / rect.uSpan;

    // Warm mineral autumn gold gradient (`#C98A26` petiole throat -> `#E8BE4A` sunlit fan blade)
    const grad = ctx.createRadialGradient(toX(0.5), toY(0.14), 0.02 * sc, toX(0.5), toY(0.14), 0.92 * sc);
    grad.addColorStop(0.0, '#BA7D22');
    grad.addColorStop(0.32, '#DDA838');
    grad.addColorStop(0.82, '#ECC454');
    grad.addColorStop(1.0, '#D4982A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Dichotomous radiating vascular veins (`银杏标志性无中脉二叉分歧叶脉`: 28 primary -> 56 secondary -> 112 tertiary!)
    const drawVeinTier = (nRays: number, vStart: number, vEnd: number, alpha: number, widthUv: number) => {
      ctx.strokeStyle = `rgba(142, 86, 20, ${alpha})`;
      ctx.lineWidth = Math.max(0.75, widthUv * sc);
      ctx.lineCap = 'round';
      for (let i = 0; i < nRays; i++) {
        const uEnd = 0.02 + (i + 0.5) / nRays * 0.96;
        // Skip central V-cleft notch near u = 0.5, v > 0.72
        if (Math.abs(uEnd - 0.5) < 0.032 && vEnd > 0.74) continue;
        const uStart = 0.5 + (uEnd - 0.5) * ((vStart - 0.14) / 0.86);
        const uMid = 0.5 * (uStart + uEnd) + Math.sin(i * 1.9) * 0.004;
        const vMid = 0.5 * (vStart + vEnd);
        ctx.beginPath();
        ctx.moveTo(toX(uStart), toY(vStart));
        ctx.quadraticCurveTo(toX(uMid), toY(vMid), toX(uEnd), toY(vEnd));
        ctx.stroke();
      }
    };

    drawVeinTier(28, 0.14, 0.99, 0.54, 0.0024);
    drawVeinTier(56, 0.34, 0.995, 0.44, 0.0015);
    drawVeinTier(112, 0.54, 1.00, 0.36, 0.00095);

    // Microscopic elongated mesophyll cellular ridges & resin-canal golden glands visible above 1,500x!
    if (rect.uSpan < 0.45) {
      // Fine radial & transverse cellular cross-bridges between dichotomous vascular bundles
      ctx.strokeStyle = 'rgba(138, 82, 18, 0.22)';
      ctx.lineWidth = Math.max(0.7, 0.00045 * sc);
      for (let r = 0; r < 24; r++) {
        const vr = 0.24 + (r / 24) * 0.72;
        if (vr < rect.vMin - 0.03 || vr > rect.vMin + rect.vSpan + 0.03) continue;
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {
          const us = rect.uMin + (s / 40) * rect.uSpan;
          const wave = Math.sin(us * 220.0 + r * 1.7) * 0.0014;
          const px = toX(us);
          const py = toY(vr + wave);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(156, 94, 20, 0.28)';
      for (let i = 0; i < 640; i++) {
        const gu = (i * 0.381966011) % 1.0;
        const gv = 0.16 + ((i * 0.618033988) % 0.82);
        if (gu < rect.uMin - 0.02 || gu > rect.uMin + rect.uSpan + 0.02) continue;
        if (gv < rect.vMin - 0.02 || gv > rect.vMin + rect.vSpan + 0.02) continue;
        ctx.beginPath();
        ctx.arc(toX(gu), toY(gv), Math.max(0.85, 0.00065 * sc), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gongbi warm-ochre margin accent along central cleft & scalloped outer rim
    ctx.strokeStyle = 'rgba(116, 66, 16, 0.68)';
    ctx.lineWidth = Math.max(1.2, 0.0028 * sc);
    ctx.beginPath();
    ctx.moveTo(toX(0.468), toY(0.99));
    ctx.lineTo(toX(0.50), toY(0.66));
    ctx.lineTo(toX(0.532), toY(0.99));
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Generates crisp companion stone rubbing textures for the 3 flanking Changyuan Steles (`长元县学古碑群`).
 */
export function createCompanionSteleTexture(title: string, columns: readonly string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#CEC7B6';
  ctx.fillRect(0, 0, 768, 1024);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 397) % 768;
    const y = (i * 613) % 1024;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(84,78,70,0.09)' : 'rgba(248,242,232,0.10)';
    ctx.fillRect(x, y, 3, 2);
  }

  ctx.strokeStyle = 'rgba(68, 64, 58, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(64, 68, 640, 888);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(78, 82, 612, 860);

  ctx.fillStyle = '#2F312F';
  ctx.font = '600 44px "STKaiti", "KaiTi", serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, 168);

  ctx.font = '400 30px "STKaiti", "KaiTi", serif';
  const stepX = 500 / Math.max(1, columns.length);
  columns.forEach((col, ci) => {
    const cx = 605 - ci * stepX;
    for (let k = 0; k < col.length; k++) {
      ctx.fillText(col[k], cx, 265 + k * 68);
    }
  });

  return configureCanvasTexture(canvas);
}

export function createChangyuanSteleTexture(): THREE.CanvasTexture {
  return createCompanionSteleTexture('長 洲 縣 學 記', [
    '姑蘇學宮肇自宋元',
    '泮水澄明古杏參天',
    '德潤文光弦歌不絕',
    '厚重大氣靈動雅致',
    '修德懷愛博學篤行',
    '崇德尚美樂學善思',
  ]);
}
