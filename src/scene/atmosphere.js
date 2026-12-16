import * as THREE from 'three';
import { bridgeLeaf, bridgeStudy } from './ground.js';

function makeIdentityInstanced(geo, mat, count, boundCenter, boundRadius) {
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const idMat = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    inst.setMatrixAt(i, idMat);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.boundingSphere = new THREE.Sphere(new THREE.Vector3(...boundCenter), boundRadius);
  inst.frustumCulled = true;
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  return inst;
}

export function createAtmosphereSystem(scene) {
  const uTime = { value: 0 };
  const uWind = { value: new THREE.Vector2(0.3, -0.15) };
  const uAnchor = { value: new THREE.Vector2(0, 0) };
  const uRainCfg = { value: new THREE.Vector2(0.75, 1.0) }; // (windFactor, yScale)
  const uHaloBoost = { value: 1.0 };

  // 1. Falling Golden Ginkgo Leaves (260 GPU-driven instanced fan-shaped leaves = 0 CPU matrix loops!)
  const leafCount = 260;
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.lineTo(-0.09, 0.14);
  leafShape.quadraticCurveTo(0, 0.21, 0.09, 0.14);
  leafShape.closePath();

  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
  const leafOriginArr = new Float32Array(leafCount * 4);
  const leafMotionArr = new Float32Array(leafCount * 4);
  const leafSpinArr = new Float32Array(leafCount * 2);
  for (let i = 0; i < leafCount; i++) {
    leafOriginArr[i * 4] = (Math.random() - 0.5) * 90;
    leafOriginArr[i * 4 + 1] = Math.random() * 12.7;
    leafOriginArr[i * 4 + 2] = (Math.random() - 0.5) * 95;
    leafOriginArr[i * 4 + 3] = 0.8 + Math.random() * 0.65;
    leafMotionArr[i * 4] = 0.35 + Math.random() * 0.45;
    leafMotionArr[i * 4 + 1] = 0.4 + Math.random() * 0.9;
    leafMotionArr[i * 4 + 2] = 0.6 + Math.random() * 1.1;
    leafMotionArr[i * 4 + 3] = Math.random() * Math.PI * 2;
    leafSpinArr[i * 2] = (Math.random() - 0.5) * 2.5;
    leafSpinArr[i * 2 + 1] = (Math.random() - 0.5) * 2.5;
  }
  leafGeo.setAttribute('aLeafOrigin', new THREE.InstancedBufferAttribute(leafOriginArr, 4));
  leafGeo.setAttribute('aLeafMotion', new THREE.InstancedBufferAttribute(leafMotionArr, 4));
  leafGeo.setAttribute('aLeafSpin', new THREE.InstancedBufferAttribute(leafSpinArr, 2));

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xf1c232,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const westGrove = { value: 0 };
  leafMat.customProgramCacheKey = () => bridgeStudy ? 'pjsy-bridge-leaves' : 'pjsy-gpu-leaf-v1';
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uWind = uWind;
    if (bridgeStudy) shader.uniforms.uWestGrove = westGrove;
    shader.vertexShader = `
      ${bridgeStudy ? 'uniform float uWestGrove;' : ''}
      uniform float uTime;
      uniform vec2 uWind;
      attribute vec4 aLeafOrigin;
      attribute vec4 aLeafMotion;
      attribute vec2 aLeafSpin;
      mat3 pjsyEulerLeaf(float rx, float ry, float rz) {
        float cx = cos(rx), sx = sin(rx);
        float cy = cos(ry), sy = sin(ry);
        float cz = cos(rz), sz = sin(rz);
        return mat3(
          cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz,
          cy * sz, cx * cz + sx * sy * sz, cx * sy * sz - cz * sx,
          -sy,     cy * sx,                cx * cy
        );
      }
      ${shader.vertexShader}
    `
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        mat3 pjsyLeafRot = pjsyEulerLeaf(uTime * aLeafSpin.x + aLeafMotion.w, uTime * aLeafSpin.y, aLeafMotion.w);
        objectNormal = pjsyLeafRot * objectNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float lY = 12.8 - mod(aLeafOrigin.y + uTime * aLeafMotion.x, 12.7);
        float lX = mod(aLeafOrigin.x + uWind.x * uTime + 45.0, 90.0) - 45.0 + sin(uTime * aLeafMotion.z + aLeafMotion.w) * aLeafMotion.y;
        float lZ = mod(aLeafOrigin.z + uWind.y * uTime + 47.5, 95.0) - 47.5 + cos(uTime * aLeafMotion.z * 0.8 + aLeafMotion.w) * aLeafMotion.y;
        ${bridgeStudy ? `
          vec2 edge = abs(vec2(lX + 16.5, lZ - 11.5)) - vec2(4.5, 9.5);
          transformed *= mix(1.0, smoothstep(0.0, 1.0, max(edge.x, edge.y)), uWestGrove);
        ` : ''}
        transformed = pjsyLeafRot * (transformed * aLeafOrigin.w) + vec3(lX, lY, lZ);`
      );
  };

  const leaves = makeIdentityInstanced(leafGeo, leafMat, leafCount, [0, 6, 0], 85);
  leaves.count = 120;
  scene.add(leaves);
  let activeLeafCount = 120;

  // Only the two nearest trees get individual notched fans. Pool a handful
  // under their crowns, fading at both ends without crossing the bridge axis.
  const localLeaves = bridgeStudy ? makeIdentityInstanced(bridgeLeaf(), leafMat.clone(), 10,
    [-16.5, 3.5, 11.5], 10) : null;
  const falling = new THREE.Object3D();
  if (localLeaves) {
    localLeaves.visible = false;
    scene.add(localLeaves);
  }

  // 1b. Weather Rain Streaks (420 GPU-driven Instanced Quads = 1 Draw Call, 0 CPU updates!)
  const RAIN_COUNT = 420;
  const rainGeo = new THREE.PlaneGeometry(0.025, 0.88);
  const rainParamArr = new Float32Array(RAIN_COUNT * 4);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainParamArr[i * 4] = (Math.random() - 0.5) * 62;
    rainParamArr[i * 4 + 1] = Math.random() * 24;
    rainParamArr[i * 4 + 2] = (Math.random() - 0.5) * 62;
    rainParamArr[i * 4 + 3] = 17 + Math.random() * 7;
  }
  rainGeo.setAttribute('aRainParam', new THREE.InstancedBufferAttribute(rainParamArr, 4));
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xd8e8f6,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  rainMat.customProgramCacheKey = () => 'pjsy-gpu-rain-v1';
  rainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uAnchor = uAnchor;
    shader.uniforms.uRainCfg = uRainCfg;
    shader.vertexShader = `
      uniform float uTime;
      uniform vec2 uAnchor;
      uniform vec2 uRainCfg;
      attribute vec4 aRainParam;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float rY = 24.0 - mod(aRainParam.y + uTime * aRainParam.w, 23.95);
      vec3 rPos = vec3(uAnchor.x + aRainParam.x, rY, uAnchor.y + aRainParam.z);
      vec2 toCam = normalize(vec2(cameraPosition.x - rPos.x, cameraPosition.z - rPos.z) + vec2(1e-4));
      vec3 rRight = vec3(toCam.y, 0.0, -toCam.x);
      vec3 rUp = normalize(vec3(uRainCfg.x * 0.11, 1.0, uRainCfg.x * 0.08));
      transformed = rPos + rRight * transformed.x + rUp * (transformed.y * uRainCfg.y);`
    );
  };
  const rainInst = makeIdentityInstanced(rainGeo, rainMat, RAIN_COUNT, [0, 12, 0], 140);
  rainInst.visible = false;
  scene.add(rainInst);

  // 1c. Winter Snow Particles (260 GPU-driven Instanced Soft Flakes = 1 Draw Call!)
  const SNOW_COUNT = 260;
  const snowGeo = new THREE.PlaneGeometry(0.16, 0.16);
  const snowParamArr = new Float32Array(SNOW_COUNT * 4);
  const snowExtraArr = new Float32Array(SNOW_COUNT * 2);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowParamArr[i * 4] = -12 + (Math.random() - 0.5) * 110;
    snowParamArr[i * 4 + 1] = Math.random() * 24;
    snowParamArr[i * 4 + 2] = -18 + (Math.random() - 0.5) * 110;
    snowParamArr[i * 4 + 3] = 1.5 + Math.random() * 1.2;
    snowExtraArr[i * 2] = Math.random() * Math.PI * 2;
    snowExtraArr[i * 2 + 1] = 0.9 + (i % 3) * 0.25;
  }
  snowGeo.setAttribute('aSnowParam', new THREE.InstancedBufferAttribute(snowParamArr, 4));
  snowGeo.setAttribute('aSnowExtra', new THREE.InstancedBufferAttribute(snowExtraArr, 2));
  const snowMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8ff,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  snowMat.customProgramCacheKey = () => 'pjsy-gpu-snow-v1';
  snowMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uAnchor = uAnchor;
    shader.vertexShader = `
      uniform float uTime;
      uniform vec2 uAnchor;
      attribute vec4 aSnowParam;
      attribute vec2 aSnowExtra;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float sY = 23.0 - mod(aSnowParam.y + uTime * aSnowParam.w, 22.94);
      float ph = aSnowExtra.x;
      float sX = uAnchor.x + aSnowParam.x + sin(uTime * 1.4 + ph) * 0.7;
      float sZ = uAnchor.y + aSnowParam.z + cos(uTime * 1.1 + ph) * 0.7;
      float ang = uTime + ph;
      float ca = cos(ang), sa = sin(ang);
      vec3 sp = transformed * aSnowExtra.y;
      transformed = vec3(sp.x * ca - sp.y * sa, sp.x * sa + sp.y * ca, sp.z) + vec3(sX, sY, sZ);`
    );
  };
  const snowInst = makeIdentityInstanced(snowGeo, snowMat, SNOW_COUNT, [0, 12, 0], 150);
  snowInst.visible = false;
  scene.add(snowInst);

  // 1d. Panchi & Courtyard Rain Ripples (36 GPU-driven Expanding Rings = 1 Draw Call!)
  const RIPPLE_POOL = 36;
  const rainRippleGeo = new THREE.RingGeometry(0.16, 0.21, 16);
  rainRippleGeo.rotateX(-Math.PI / 2);
  const rippleArr = new Float32Array(RIPPLE_POOL * 4);
  for (let idx = 0; idx < RIPPLE_POOL; idx++) {
    const overPanchi = idx < 22;
    const ang = Math.random() * Math.PI;
    const rad = Math.random() * 12.0;
    rippleArr[idx * 4] = overPanchi ? Math.cos(ang) * rad : (Math.random() - 0.5) * 44;
    rippleArr[idx * 4 + 1] = overPanchi ? 0.08 : 0.04;
    rippleArr[idx * 4 + 2] = overPanchi ? 14.5 + Math.sin(ang) * rad * 0.72 : (Math.random() - 0.5) * 60;
    rippleArr[idx * 4 + 3] = Math.random();
  }
  rainRippleGeo.setAttribute('aRipple', new THREE.InstancedBufferAttribute(rippleArr, 4));
  const rainRippleMat = new THREE.MeshBasicMaterial({
    color: 0xd0e4f2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  rainRippleMat.customProgramCacheKey = () => 'pjsy-gpu-ripple-v1';
  rainRippleMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = `
      uniform float uTime;
      attribute vec4 aRipple;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float rp = fract(uTime * 1.35 + aRipple.w);
      transformed = transformed * (0.3 + rp * 2.4) + aRipple.xyz;`
    );
  };
  const rainRipples = makeIdentityInstanced(rainRippleGeo, rainRippleMat, RIPPLE_POOL, [0, 0.1, 0], 45);
  rainRipples.visible = false;
  scene.add(rainRipples);

  // 1e. Circling Campus Birds (12 GPU-driven Low-Poly Swallows = 1 Draw Call!)
  const BIRD_COUNT = 12;
  const birdShape = new THREE.BufferGeometry();
  const birdVerts = new Float32Array([
    -0.28, 0.06, -0.05,   0, 0, 0.14,    0, 0.01, -0.08,
     0.28, 0.06, -0.05,   0, 0.01, -0.08, 0, 0, 0.14,
  ]);
  birdShape.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
  birdShape.computeVertexNormals();
  const birdParamArr = new Float32Array(BIRD_COUNT * 4);
  for (let i = 0; i < BIRD_COUNT; i++) {
    birdParamArr[i * 4] = i;
    birdParamArr[i * 4 + 1] = 20 + (i % 4) * 5.5;
    birdParamArr[i * 4 + 2] = 26 + (i % 3) * 6.0;
    birdParamArr[i * 4 + 3] = 16.5 + (i % 4) * 1.8;
  }
  birdShape.setAttribute('aBird', new THREE.InstancedBufferAttribute(birdParamArr, 4));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a313a, side: THREE.DoubleSide });
  birdMat.customProgramCacheKey = () => 'pjsy-gpu-bird-v1';
  birdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = `
      uniform float uTime;
      attribute vec4 aBird;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float bi = aBird.x;
      float bSpd = 0.28 + mod(bi, 3.0) * 0.05;
      float bAng = uTime * bSpd + (bi / 12.0) * 6.2831853;
      float bx = cos(bAng) * aBird.y;
      float bz = -6.0 + sin(bAng) * aBird.z;
      float by = aBird.w + sin(uTime * 1.5 + bi) * 0.6;
      float yaw = atan(-sin(bAng) * aBird.y, cos(bAng) * aBird.z);
      float roll = sin(uTime * 9.0 + bi) * 0.15;
      float cr = cos(roll), sr = sin(roll);
      vec3 bp = transformed * 0.95;
      bp.xy = vec2(bp.x * cr - bp.y * sr, bp.x * sr + bp.y * cr);
      float cy = cos(yaw), sy = sin(yaw);
      transformed = vec3(bp.x * cy + bp.z * sy + bx, bp.y + by, -bp.x * sy + bp.z * cy + bz);`
    );
  };
  const birdsInst = makeIdentityInstanced(birdShape, birdMat, BIRD_COUNT, [0, 19, -6], 45);
  scene.add(birdsInst);

  // 1f. Soft Warm Lantern Glow Halos (GPU Billboarded Additive Radial Glow = 1 Draw Call, 0 CPU lookAt!)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gctx = glowCanvas.getContext('2d');
  const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 178, 82, 0.35)');
  grad.addColorStop(1, 'rgba(255, 160, 60, 0.0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const HALO_COORDS = [
    [-13.0, 5.25, -15.85], [-8.8, 5.25, -15.85], [-4.6, 5.25, -15.85],
    [4.6, 5.25, -15.85], [8.8, 5.25, -15.85], [13.0, 5.25, -15.85],
    [-6.2, 4.1, 29.0], [6.2, 4.1, 29.0], [-6.2, 4.1, 41.0], [6.2, 4.1, 41.0],
    [-22.5, 4.1, -2.0], [22.5, 4.1, -2.0], [-22.5, 4.1, -24.0], [22.5, 4.1, -24.0],
    [-18.0, 4.1, -48.0], [18.0, 4.1, -48.0], [-18.0, 4.1, -76.0], [18.0, 4.1, -76.0],
  ];
  const haloGeo = new THREE.PlaneGeometry(1.85, 1.85);
  const haloArr = new Float32Array(HALO_COORDS.length * 4);
  HALO_COORDS.forEach(([hx, hy, hz], i) => {
    haloArr[i * 4] = hx;
    haloArr[i * 4 + 1] = hy;
    haloArr[i * 4 + 2] = hz;
    haloArr[i * 4 + 3] = i;
  });
  haloGeo.setAttribute('aHalo', new THREE.InstancedBufferAttribute(haloArr, 4));
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  haloMat.customProgramCacheKey = () => 'pjsy-gpu-halo-v1';
  haloMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uHaloBoost = uHaloBoost;
    shader.vertexShader = `
      uniform float uTime;
      uniform float uHaloBoost;
      attribute vec4 aHalo;
      ${shader.vertexShader}
    `.replace(
      '#include <project_vertex>',
      `float hSc = uHaloBoost * (0.95 + sin(uTime * 3.1 + aHalo.w) * 0.05);
      vec4 mvPosition = modelViewMatrix * vec4(aHalo.xyz, 1.0);
      mvPosition.xy += transformed.xy * hSc;
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  const haloInst = makeIdentityInstanced(haloGeo, haloMat, HALO_COORDS.length, [0, 4.5, -18], 85);
  haloInst.visible = false;
  scene.add(haloInst);

  // 2. Incense Smoke Wisps over Bronze Cauldron on Yuetai (14 GPU-driven wisps = 1 Draw Call, 0 CPU uploads!)
  const WISP_COUNT = 14;
  const wispGeo = new THREE.SphereGeometry(0.18, 7, 7);
  const wispPhaseArr = new Float32Array(WISP_COUNT);
  for (let i = 0; i < WISP_COUNT; i++) wispPhaseArr[i] = i / WISP_COUNT;
  wispGeo.setAttribute('aWispPhase', new THREE.InstancedBufferAttribute(wispPhaseArr, 1));
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xeae6dc,
    transparent: true,
    opacity: 0.20,
    depthWrite: false,
  });
  wispMat.customProgramCacheKey = () => 'pjsy-gpu-wisp-v1';
  wispMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = `
      uniform float uTime;
      attribute float aWispPhase;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float wt = fract(uTime * 0.24 + aWispPhase);
      float wFade = max(0.05, sin(wt * 3.14159265));
      float wSc = (0.55 + wt * 2.1) * wFade;
      vec3 wOff = vec3(sin(wt * 6.0 + aWispPhase * 10.0) * 0.22 * wt, wt * 3.6, cos(wt * 5.0 + aWispPhase * 7.0) * 0.18 * wt);
      transformed = transformed * wSc + wOff;`
    );
  };
  const smokeInst = new THREE.InstancedMesh(wispGeo, wispMat, WISP_COUNT);
  const idMat = new THREE.Matrix4();
  for (let i = 0; i < WISP_COUNT; i++) smokeInst.setMatrixAt(i, idMat);
  smokeInst.instanceMatrix.needsUpdate = true;
  smokeInst.position.set(0, 3.6, -10.2);
  smokeInst.updateMatrix();
  smokeInst.matrixAutoUpdate = false;
  smokeInst.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.0, 0), 3.0);
  smokeInst.frustumCulled = true;
  smokeInst.visible = false;
  scene.add(smokeInst);

  // 3. Temporal Era-Switch Ripple Ring
  const rippleGeo = new THREE.RingGeometry(0.85, 1.0, 64);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xe6be5a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ripple = new THREE.Mesh(rippleGeo, rippleMat);
  ripple.position.set(0, 0.28, 0);
  ripple.visible = false;
  scene.add(ripple);

  let rippleTime = -1;
  let currentWeather = { precip: 'none', windSpeed: 9, windDirDeg: 115 };
  let currentSeason = 'autumn';
  let reducedMotion = false;
  let ancient = false;

  function syncWindUniforms() {
    const windRad = ((currentWeather.windDirDeg ?? 115) * Math.PI) / 180;
    const windFactor = Math.min(2.5, (currentWeather.windSpeed ?? 9) / 12);
    uWind.value.set(Math.sin(windRad) * windFactor * 0.45, Math.cos(windRad) * windFactor * 0.45);
    uRainCfg.value.set(windFactor, currentWeather.precip === 'heavy_rain' ? 1.35 : 1.0);
  }
  syncWindUniforms();

  return {
    setReducedMotion(enabled) {
      reducedMotion = enabled;
      if (enabled) {
        rippleTime = -1;
        ripple.visible = false;
      }
      smokeInst.visible = ancient && !enabled;
      this.setWeather(currentWeather, currentSeason);
    },
    setLeafCount(count) {
      activeLeafCount = Math.max(20, Math.min(leafCount, count));
      const showLeaves = currentSeason === 'autumn' || currentSeason === 'winter';
      leaves.visible = !reducedMotion && (showLeaves || activeLeafCount > 40);
      leaves.count = showLeaves ? activeLeafCount : Math.min(30, activeLeafCount);
    },
    setWeather(weather = {}, season = 'autumn') {
      currentWeather = { ...currentWeather, ...weather };
      currentSeason = season || currentSeason;
      syncWindUniforms();
      const p = currentWeather.precip || 'none';
      const isRain = p === 'rain' || p === 'heavy_rain';
      const isHeavy = p === 'heavy_rain';
      rainInst.visible = isRain && !reducedMotion;
      rainInst.count = isHeavy ? RAIN_COUNT : 240;
      rainMat.opacity = isHeavy ? 0.56 : 0.40;
      snowInst.visible = !reducedMotion && p === 'snow';
      rainRipples.visible = !reducedMotion && isRain;
      rainRipples.count = isHeavy ? RIPPLE_POOL : 22;
      birdsInst.visible = !reducedMotion && !isRain && p !== 'snow' && p !== 'fog';

      const showLeaves = currentSeason === 'autumn' || currentSeason === 'winter';
      leaves.visible = !reducedMotion && (showLeaves || activeLeafCount > 40);
      leaves.count = showLeaves ? activeLeafCount : Math.min(30, activeLeafCount);

      const leafColors = {
        spring: 0x86be52,
        summer: 0x4b8f3c,
        autumn: 0xf1c232,
        winter: 0xc29838,
      };
      leafMat.color.setHex(leafColors[currentSeason] ?? 0xf1c232);
    },
    setLanternGlow(boost = 0.25) {
      const show = boost > 0.75;
      haloInst.visible = show;
      if (show) {
        haloMat.opacity = Math.min(0.75, (boost - 0.65) * 0.30);
        uHaloBoost.value = 1.0 + Math.min(0.6, (boost - 0.8) * 0.25);
      }
    },
    triggerEraRipple(era) {
      if (reducedMotion) return;
      rippleTime = 0;
      ripple.visible = true;
      rippleMat.color.setHex(era === 'ancient' ? 0xd9a844 : 0x4ca6c8);
    },
    setEra(era) {
      ancient = era === 'ancient';
      smokeInst.visible = ancient && !reducedMotion;
    },
    update(dt, elapsed, cameraPos = null, isCameraIndoor = false) {
      if (localLeaves) {
        westGrove.value = ancient ? 0 : 1;
        localLeaves.visible = !ancient && !reducedMotion && currentSeason === 'autumn'
          && currentWeather.precip !== 'snow';
        if (localLeaves.visible) {
          localLeaves.count = Math.min(10, Math.ceil(activeLeafCount / 8));
          for (let i = 0; i < localLeaves.count; i++) {
            const phase = (i * 0.618 + elapsed * (0.069 + 0.008 * (i % 4))) % 1;
            const a = i * 2.4 + elapsed * 0.81;
            falling.position.set(-16.5 + Math.cos(i * 3.7) * 2.4 + Math.sin(a) * 0.43,
              6.9 - 6.55 * phase, (i % 2 ? 16.5 : 6.5) + Math.sin(i * 1.7) * 2.1 + Math.cos(a) * 0.4);
            falling.rotation.set(a, a * 0.63, i + Math.sin(a));
            falling.scale.setScalar((0.85 + (i % 3) * 0.14) * Math.min(1, phase * 12, (1 - phase) * 12));
            falling.updateMatrix();
            localLeaves.setMatrixAt(i, falling.matrix);
          }
          localLeaves.instanceMatrix.needsUpdate = true;
        }
      }
      if (reducedMotion) return;
      uTime.value = elapsed;
      const showRain = !isCameraIndoor && (currentWeather.precip === 'rain' || currentWeather.precip === 'heavy_rain');
      const showSnow = !isCameraIndoor && currentWeather.precip === 'snow';
      if (rainInst.visible !== showRain) rainInst.visible = showRain;
      if (snowInst.visible !== showSnow) snowInst.visible = showSnow;
      if (cameraPos && (rainInst.visible || snowInst.visible)) {
        uAnchor.value.set(
          THREE.MathUtils.clamp(cameraPos.x, -45, 45),
          THREE.MathUtils.clamp(cameraPos.z, -55, 60)
        );
      }

      // Update temporal transition ripple
      if (rippleTime >= 0) {
        rippleTime += dt;
        const dur = 1.05;
        if (rippleTime >= dur) {
          rippleTime = -1;
          ripple.visible = false;
        } else {
          const t = rippleTime / dur;
          const ease = 1 - Math.pow(1 - t, 3);
          ripple.scale.setScalar(1 + ease * 72);
          rippleMat.opacity = (1 - t) * 0.55;
        }
      }
    },
  };
}
