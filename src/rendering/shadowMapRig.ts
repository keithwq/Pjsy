import * as THREE from 'three';
import { WUMEN_GLOBALS } from './watercolorGlobals';

const SHADOW_DEPTH_VERT = /* glsl */ `
  void main() {
    vec4 localPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * localPos;
  }
`;

// Exact Three.js RGBA depth packing so Vogel-Disk 8-tap sampling works cleanly on all WebGL2 GPUs
const SHADOW_DEPTH_FRAG = /* glsl */ `
  precision highp float;
  layout(location = 0) out vec4 fragColor;

  const float PackUpscale = 256.0 / 255.0;
  const vec3 PackFactors = vec3(256.0 * 256.0 * 256.0, 256.0 * 256.0, 256.0);
  const float ShiftRight8 = 1.0 / 256.0;

  vec4 packDepthToRGBA(const in float v) {
    vec4 r = vec4(fract(v * PackFactors), v);
    r.yzw -= r.xyz * ShiftRight8;
    return r * PackUpscale;
  }

  void main() {
    fragColor = packDepthToRGBA(gl_FragCoord.z);
  }
`;

/**
 * 2048x2048 / 4096x4096 Dedicated Watercolor Directional Shadow Map Rig.
 * Feeds WUMEN_GLOBALS.tShadowMap & WUMEN_GLOBALS.uShadowMatrix for 8-Tap Interleaved-Gradient
 * Vogel-Disk soft cool-blue-grey watercolor shadows (zero jagged shadow acne, zero dark mud!).
 */
export class WumenShadowRig {
  public readonly shadowCamera: THREE.OrthographicCamera;
  public readonly shadowTarget: THREE.WebGLRenderTarget;
  private readonly depthOverrideMat: THREE.ShaderMaterial;
  private readonly biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0,
  );
  private readonly shadowVP = new THREE.Matrix4();
  private readonly focusCenter = new THREE.Vector3(0, 2, 6);

  constructor(size: number = 4096, halfExtent: number = 58) {
    this.shadowCamera = new THREE.OrthographicCamera(
      -halfExtent, halfExtent, halfExtent, -halfExtent, 5.0, 220.0,
    );
    this.shadowTarget = new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.shadowTarget.texture.name = 'WumenWatercolorShadowMap';

    this.depthOverrideMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SHADOW_DEPTH_VERT,
      fragmentShader: SHADOW_DEPTH_FRAG,
      side: THREE.DoubleSide,
    });

    WUMEN_GLOBALS.tShadowMap.value = this.shadowTarget.texture;
    WUMEN_GLOBALS.uShadowTexel.value = 1.0 / size;
  }

  public setFocus(center: THREE.Vector3, halfExtent?: number): void {
    this.focusCenter.copy(center);
    if (halfExtent !== undefined) {
      this.shadowCamera.left = -halfExtent;
      this.shadowCamera.right = halfExtent;
      this.shadowCamera.top = halfExtent;
      this.shadowCamera.bottom = -halfExtent;
      this.shadowCamera.updateProjectionMatrix();
    }
  }

  /**
   * Render shadow casters cleanly into RGBA depth target.
   * For static architecture & trees, only needs re-rendering when sun direction or scene changes!
   */
  public renderShadowMap(renderer: THREE.WebGLRenderer, shadowCasterScene: THREE.Scene): void {
    const sunDir = WUMEN_GLOBALS.uSunDir.value;
    this.shadowCamera.position.copy(this.focusCenter).addScaledVector(sunDir, 95.0);
    this.shadowCamera.lookAt(this.focusCenter);
    this.shadowCamera.updateMatrixWorld(true);

    this.shadowVP.multiplyMatrices(this.shadowCamera.projectionMatrix, this.shadowCamera.matrixWorldInverse);
    WUMEN_GLOBALS.uShadowMatrix.value.multiplyMatrices(this.biasMatrix, this.shadowVP);

    const prevOverride = shadowCasterScene.overrideMaterial;
    const prevTarget = renderer.getRenderTarget();
    const prevClearCol = new THREE.Color();
    renderer.getClearColor(prevClearCol);
    const prevClearAlpha = renderer.getClearAlpha();

    // Hide sky dome during shadow pass if present
    const sky = shadowCasterScene.getObjectByName('WumenSilkSky');
    const prevSkyVis = sky ? sky.visible : true;
    if (sky) sky.visible = false;

    shadowCasterScene.overrideMaterial = this.depthOverrideMat;
    renderer.setRenderTarget(this.shadowTarget);
    renderer.setClearColor(0xffffff, 1.0);
    renderer.clear(true, true, false);
    renderer.render(shadowCasterScene, this.shadowCamera);

    if (sky) sky.visible = prevSkyVis;
    shadowCasterScene.overrideMaterial = prevOverride;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearCol, prevClearAlpha);
  }

  public dispose(): void {
    this.shadowTarget.dispose();
    this.depthOverrideMat.dispose();
  }
}
