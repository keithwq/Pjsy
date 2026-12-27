import * as THREE from 'three';

/**
 * Zero-download GPU Procedural 4-Channel Master Xuan-Paper / Watercolor / POM Relief / Canopy Gobo LUT.
 * Synthesizes a seamless torus-periodic 1024x1024 mipmapped texture directly on the GPU in < 1ms:
 *   R: 300g Cold-Press Xuan-Paper & antique Ming silk organic fibers + fine paper tooth
 *   G: Double-warped wet-on-wet watercolor cloud wash & organic cauliflower backrun
 *   B: Sub-millimeter Parallax Occlusion Micro-Relief heightmap (granite chisel grooves & bark furrows)
 *   A: Seamless lacy golden ginkgo canopy dappled sunlight gobo
 */
export function bakeGpuMasterWatercolorLut(
  renderer: THREE.WebGLRenderer,
  size: number = 1024,
): THREE.Texture {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    stencilBuffer: false,
  });
  rt.texture.colorSpace = THREE.NoColorSpace;
  rt.texture.name = `WumenMasterLUT_${size}`;

  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const bakeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 fragColor;
      in vec2 vUv;

      float hashTile(vec2 p, vec2 period) {
        vec2 q = mod(p, period);
        vec3 p3 = fract(vec3(q.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float tileNoise(vec2 uv, float freq) {
        vec2 p = uv * freq;
        vec2 per = vec2(freq);
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hashTile(i, per), hashTile(i + vec2(1.0, 0.0), per), u.x),
          mix(hashTile(i + vec2(0.0, 1.0), per), hashTile(i + vec2(1.0, 1.0), per), u.x),
          u.y
        );
      }

      float tileFbm(vec2 uv, float baseFreq) {
        float v = 0.0;
        float a = 0.52;
        float f = baseFreq;
        for (int i = 0; i < 4; i++) {
          v += a * tileNoise(uv, f);
          f *= 2.0;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // R: 300g Cold-Press Mulberry Xuan-Paper & subtle antique Shu-Juan silk fibers (ZERO grid moiré!)
        float fineTooth = tileNoise(vUv, 256.0) * 0.42 + tileNoise(vUv, 128.0) * 0.34 + tileNoise(vUv, 48.0) * 0.24;
        float fWarp = (tileFbm(vUv, 12.0) - 0.5) * 4.8;
        float fiber1 = smoothstep(0.80, 0.99, 0.5 + 0.5 * sin((vUv.x * 3.0 + vUv.y * 1.0) * 6.2831853 * 22.0 + fWarp));
        float fiber2 = smoothstep(0.82, 0.99, 0.5 + 0.5 * sin((vUv.x * 2.0 - vUv.y * 3.0) * 6.2831853 * 19.0 - fWarp));
        float paperR = clamp(fineTooth * 0.86 + (fiber1 + fiber2) * 0.085, 0.0, 1.0);

        // G: Double-warped wet-on-wet watercolor cloud wash & organic backrun field
        vec2 warp1 = vec2(tileFbm(vUv, 5.0), tileFbm(vUv + vec2(0.37, 0.61), 5.0)) - 0.5;
        vec2 warp2 = vec2(tileFbm(fract(vUv + warp1 * 0.11), 9.0), tileFbm(fract(vUv + vec2(0.71, 0.23) - warp1 * 0.08), 9.0)) - 0.5;
        float washBase = tileFbm(fract(vUv + warp1 * 0.07 + warp2 * 0.045), 8.0);
        float backrun = smoothstep(0.56, 0.82, washBase) * 0.14;
        float washG = clamp(washBase * 0.92 + backrun, 0.0, 1.0);

        // B: Sub-millimeter Parallax Occlusion Micro-Relief (hand-chiseled granite grooves & bark fissures)
        float gran = tileNoise(vUv, 160.0) * 0.42 + tileNoise(vUv, 64.0) * 0.33;
        float chiselWave = 0.5 + 0.5 * sin(vUv.x * 6.2831853 * 28.0 + (washG - 0.5) * 4.2);
        float reliefB = clamp(gran * 0.62 + chiselWave * 0.38, 0.0, 1.0);

        // A: Seamless lacy ginkgo canopy dappled sunlight gobo
        float gobo1 = tileFbm(vUv, 10.0);
        float gobo2 = tileNoise(vUv, 26.0);
        float goboA = smoothstep(0.26, 0.74, gobo1 * 0.68 + gobo2 * 0.32);

        fragColor = vec4(paperR, washG, reliefB, goboA);
      }
    `,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
  bakeScene.add(quad);

  const prevTarget = renderer.getRenderTarget();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;

  renderer.setRenderTarget(rt);
  renderer.render(bakeScene, bakeCam);

  renderer.setRenderTarget(prevTarget);
  renderer.shadowMap.enabled = prevShadow;

  quad.geometry.dispose();
  bakeMat.dispose();

  rt.texture.userData.renderTarget = rt;
  return rt.texture;
}
