import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { assetUrl } from './quality.js';
import { setCampusWindowGlow } from '../materials/pbrMaterials.js';

export const TIME_PRESETS = {
  morning: {
    label: '清晨薄雾',
    simMinute: 7 * 60 + 40,
    hdr: assetUrl('textures/hdri/morning_puresky_1k.hdr'),
    procKey: 'proc_morning',
    elevation: 22,
    azimuth: 118,
    sunColor: 0xffe8cc,
    sunIntensity: 2.75,
    hemiSky: 0x9ec4e4,
    hemiGround: 0x453d33,
    hemiIntensity: 0.44,
    envIntensity: 0.72,
    fogColor: 0xcfdbe4,
    fogDensity: 0.0032,
    exposure: 1.00,
    lanternBoost: 0.55,
  },
  autumn: {
    label: '秋阳金辉',
    simMinute: 10 * 60 + 15,
    hdr: assetUrl('textures/hdri/autumn_puresky_1k.hdr'),
    procKey: 'proc_autumn',
    elevation: 38,
    azimuth: 148,
    sunColor: 0xfff0d4,
    sunIntensity: 3.25,
    hemiSky: 0xaad0ee,
    hemiGround: 0x4b4032,
    hemiIntensity: 0.46,
    envIntensity: 0.78,
    fogColor: 0xd8d3c8,
    fogDensity: 0.0020,
    exposure: 1.00,
    lanternBoost: 0.25,
  },
  sunset: {
    label: '暮色余晖',
    simMinute: 17 * 60 + 0,
    hdr: assetUrl('textures/hdri/dusk_1k.hdr'),
    procKey: 'proc_sunset',
    elevation: 13,
    azimuth: 238,
    sunColor: 0xffb162,
    sunIntensity: 2.65,
    hemiSky: 0xd69b7c,
    hemiGround: 0x3b3129,
    hemiIntensity: 0.38,
    envIntensity: 0.65,
    fogColor: 0xc99c80,
    fogDensity: 0.0028,
    exposure: 1.02,
    lanternBoost: 1.35,
  },
  night: {
    label: '华灯初上',
    simMinute: 19 * 60 + 30,
    hdr: null,
    procKey: null,
    elevation: -4,
    azimuth: 255,
    sunColor: 0x8aa8dc,
    sunIntensity: 0.68,
    hemiSky: 0x26385c,
    hemiGround: 0x161412,
    hemiIntensity: 0.32,
    envIntensity: 0.24,
    fogColor: 0x141e30,
    fogDensity: 0.0040,
    exposure: 0.96,
    lanternBoost: 3.2,
  },
};

const SOLAR_KEYS = [
  { m: 390,  el: 8,   az: 102, sun: 0xffcf9e, sInt: 1.85, sky: 0x8cb4d8, gnd: 0x38322b, hInt: 0.36, env: 0.58, fog: 0xc2cfd9, fDen: 0.0038, exp: 0.98, lnt: 1.10, hdr: TIME_PRESETS.morning.hdr, proc: 'proc_morning' },
  { m: 480,  el: 24,  az: 118, sun: 0xffeacc, sInt: 2.80, sky: 0x9fc5e6, gnd: 0x453d33, hInt: 0.44, env: 0.72, fog: 0xd0dce5, fDen: 0.0030, exp: 1.00, lnt: 0.45, hdr: TIME_PRESETS.morning.hdr, proc: 'proc_morning' },
  { m: 600,  el: 42,  az: 145, sun: 0xfff1d8, sInt: 3.30, sky: 0xaad0ee, gnd: 0x4d4335, hInt: 0.48, env: 0.78, fog: 0xd8d5cc, fDen: 0.0020, exp: 1.00, lnt: 0.20, hdr: TIME_PRESETS.autumn.hdr, proc: 'proc_autumn' },
  { m: 780,  el: 48,  az: 185, sun: 0xfff5e2, sInt: 3.40, sky: 0xb2d5f2, gnd: 0x504538, hInt: 0.48, env: 0.80, fog: 0xdad7cf, fDen: 0.0019, exp: 1.00, lnt: 0.15, hdr: TIME_PRESETS.autumn.hdr, proc: 'proc_autumn' },
  { m: 960,  el: 24,  az: 224, sun: 0xffdfae, sInt: 3.05, sky: 0xb4c8de, gnd: 0x493d30, hInt: 0.43, env: 0.74, fog: 0xd6cab9, fDen: 0.0024, exp: 1.01, lnt: 0.40, hdr: TIME_PRESETS.autumn.hdr, proc: 'proc_autumn' },
  { m: 1020, el: 14,  az: 238, sun: 0xffb368, sInt: 2.75, sky: 0xd69c7e, gnd: 0x3d3229, hInt: 0.39, env: 0.66, fog: 0xca9f84, fDen: 0.0028, exp: 1.02, lnt: 1.15, hdr: TIME_PRESETS.sunset.hdr, proc: 'proc_sunset' },
  { m: 1080, el: 4,   az: 248, sun: 0xff8a46, sInt: 1.55, sky: 0x74647a, gnd: 0x262120, hInt: 0.32, env: 0.44, fog: 0x625668, fDen: 0.0036, exp: 0.98, lnt: 2.40, hdr: TIME_PRESETS.sunset.hdr, proc: 'proc_sunset' },
  { m: 1140, el: -4,  az: 256, sun: 0x8aa8dc, sInt: 0.68, sky: 0x26385c, gnd: 0x161412, hInt: 0.32, env: 0.24, fog: 0x141e30, fDen: 0.0040, exp: 0.96, lnt: 3.20, hdr: null, proc: null },
  { m: 1260, el: -8,  az: 262, sun: 0x7d9bd2, sInt: 0.62, sky: 0x1f2f50, gnd: 0x12100e, hInt: 0.30, env: 0.22, fog: 0x111a2b, fDen: 0.0042, exp: 0.95, lnt: 3.30, hdr: null, proc: null },
];

const PROCEDURAL_SKY_PALETTES = {
  proc_morning: { zenith: '#5e92c2', mid: '#abc9e2', horizon: '#e6ddd4', ground: '#4a4339', sun: '#fff2d8', sunY: 0.36 },
  proc_autumn:  { zenith: '#4c86c4', mid: '#98c2e8', horizon: '#e4dfd3', ground: '#52473a', sun: '#fff6df', sunY: 0.26 },
  proc_sunset:  { zenith: '#3f587d', mid: '#9c7d82', horizon: '#e69f73', ground: '#3e332b', sun: '#ffc078', sunY: 0.43 },
};

export function createEnvironment(scene, renderer, initialPreset = {}) {
  const initialShadowSize = initialPreset.shadowSize || 1024;
  let shadowFrustum = initialPreset.shadowFrustum || 76;
  let useHdri = initialPreset.useHdri !== false;
  let deferHdriLoad = !!initialPreset.deferHdri;
  let usePointLights = !!initialPreset.usePointLights;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbeLoader = new RGBELoader();
  const hdrCache = new Map();
  const hdrInflight = new Map();

  // Freeze continuous per-frame shadow rendering: static architecture only refreshes when solar angle or focus shifts!
  renderer.shadowMap.autoUpdate = false;
  let shadowDirtyFrames = 3;
  let lastShadowEl = -999;
  let lastShadowAz = -999;
  let lastFocusSnapX = -12;
  let lastFocusSnapZ = -24;

  const sunVec = new THREE.Vector3();
  const lightDir = new THREE.Vector3(-0.4, 0.7, 0.5).normalize();
  const sunLight = new THREE.DirectionalLight(0xfff0d2, 3.15);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -shadowFrustum;
  sunLight.shadow.camera.right = shadowFrustum;
  sunLight.shadow.camera.top = shadowFrustum;
  sunLight.shadow.camera.bottom = -shadowFrustum;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.024;
  sunLight.target.position.set(lastFocusSnapX, 0, lastFocusSnapZ);
  scene.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xaad0ee, 0x4b4032, 0.50);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x95b8dc, 0.26);
  fillLight.position.set(-45, 32, -38);
  scene.add(fillLight);

  const fog = new THREE.FogExp2(0xd8d3c8, 0.0022);
  scene.fog = fog;
  scene.background = new THREE.Color(0xd8d3c8);
  scene.backgroundBlurriness = 0.02;

  // Zero-PointLight Dusk/Night Ground Warm Light Pools (1 single InstancedMesh Draw Call, 0 PBR light-loop ALU!)
  const LAMP_GROUND_COORDS = [
    [0, 0.036, -18, 9.5],
    [-12, 0.036, 5.5, 8.0],
    [12, 0.036, 5.5, 8.0],
    [0, 0.036, 48.0, 10.5],
    [-16, 0.036, 56.0, 9.0],
    [16, 0.036, 56.0, 9.0],
    [0, 0.036, -46, 8.5],
  ];
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 64;
  poolCanvas.height = 64;
  const pctx = poolCanvas.getContext('2d');
  const pgrad = pctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  pgrad.addColorStop(0, 'rgba(255, 196, 110, 0.52)');
  pgrad.addColorStop(0.5, 'rgba(255, 168, 78, 0.18)');
  pgrad.addColorStop(1, 'rgba(255, 150, 60, 0.0)');
  pctx.fillStyle = pgrad;
  pctx.fillRect(0, 0, 64, 64);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundPoolInst = new THREE.InstancedMesh(poolGeo, poolMat, LAMP_GROUND_COORDS.length);
  const poolDummy = new THREE.Object3D();
  LAMP_GROUND_COORDS.forEach(([lx, ly, lz, sc], idx) => {
    poolDummy.position.set(lx, ly, lz);
    poolDummy.scale.set(sc, 1, sc);
    poolDummy.updateMatrix();
    groundPoolInst.setMatrixAt(idx, poolDummy.matrix);
  });
  groundPoolInst.instanceMatrix.needsUpdate = true;
  groundPoolInst.computeBoundingSphere();
  groundPoolInst.matrixAutoUpdate = false;
  groundPoolInst.visible = false;
  scene.add(groundPoolInst);

  // Lazy High-Tier Consolidated PointLights (ONLY created & mounted when user selects 'high' 臻享!)
  let highTierLights = null;
  function syncHighTierPointLights(enable, energy) {
    if (!enable) {
      if (highTierLights) {
        for (const pt of highTierLights) scene.remove(pt);
        highTierLights = null;
      }
      return;
    }
    if (!highTierLights) {
      const coords = [
        [0, 4.4, -22.5],     // Dacheng Hall interior
        [0, 4.2, 48.0],      // South Gate
        [64.0, 6.2, -8.0],   // East Wing (2F Grand Library)
        [-33.0, 5.4, 38.25], // SW Corner Changyuan Exhibition Gallery & Grand Auditorium
      ];
      highTierLights = coords.map(([x, y, z]) => {
        const pt = new THREE.PointLight(0xffc278, 0, 30, 1.45);
        pt.position.set(x, y, z);
        scene.add(pt);
        return pt;
      });
    }
    const baseIndoor = 1.65;
    highTierLights[0].intensity = Math.max(baseIndoor, energy);
    highTierLights[1].intensity = energy;
    highTierLights[2].intensity = baseIndoor;
    highTierLights[3].intensity = baseIndoor;
  }

  let currentPreset = 'sunset';
  let activeEnvKey = '__init__';
  let currentSkyHex = 0xd69c7e;
  let currentLanternBoost = 1.0;
  let lastAppliedSig = '';

  const cA = new THREE.Color();
  const cB = new THREE.Color();

  function buildProceduralSkyPair(procKey) {
    if (hdrCache.has(procKey)) return hdrCache.get(procKey);
    const pal = PROCEDURAL_SKY_PALETTES[procKey] || PROCEDURAL_SKY_PALETTES.proc_autumn;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0.0, pal.zenith);
    g.addColorStop(0.36, pal.mid);
    g.addColorStop(0.50, pal.horizon);
    g.addColorStop(0.54, pal.ground);
    g.addColorStop(1.0, '#1e1b17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);

    const sx = 64;
    const sy = Math.round(64 * pal.sunY);
    const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, 18);
    sg.addColorStop(0, pal.sun);
    sg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 128, 64);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const rt = pmrem.fromEquirectangular(tex);
    tex.dispose();
    const pair = { bg: rt.texture, env: rt.texture, rt, procedural: true };
    hdrCache.set(procKey, pair);
    return pair;
  }

  async function ensureHdri(hdrPath) {
    if (!hdrPath) return null;
    if (hdrCache.has(hdrPath)) return hdrCache.get(hdrPath);
    if (hdrInflight.has(hdrPath)) return hdrInflight.get(hdrPath);
    const task = (async () => {
      let tex = null;
      if (typeof fetch === 'function') {
        const res = await fetch(hdrPath, { priority: 'low' });
        if (!res.ok) throw new Error(`HDR fetch failed: ${res.status}`);
        const buf = await res.arrayBuffer();
        const parsed = rgbeLoader.parse(buf);
        tex = new THREE.DataTexture(parsed.data, parsed.width, parsed.height, THREE.RGBAFormat, parsed.type);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.flipY = true;
        tex.needsUpdate = true;
      } else {
        tex = await rgbeLoader.loadAsync(hdrPath);
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const rt = pmrem.fromEquirectangular(tex);
      tex.dispose();
      const pair = { bg: rt.texture, env: rt.texture, rt, procedural: false };
      if (useHdri) {
        hdrCache.set(hdrPath, pair);
      } else {
        rt.dispose();
        return null;
      }
      return pair;
    })().finally(() => {
      hdrInflight.delete(hdrPath);
    });
    hdrInflight.set(hdrPath, task);
    return task;
  }

  function applySkyEnvironment(hdrPath, procKey) {
    const canFetchHdri = useHdri && !deferHdriLoad;
    const targetKey = !hdrPath ? 'night_dark' : canFetchHdri ? hdrPath : (procKey || 'proc_autumn');
    if (targetKey === activeEnvKey) return;
    activeEnvKey = targetKey;

    if (!hdrPath) {
      scene.background = new THREE.Color(0x111a2b);
      const fallbackEnv = hdrCache.get(TIME_PRESETS.sunset.hdr) || buildProceduralSkyPair('proc_sunset');
      scene.environment = fallbackEnv.env;
      return;
    }

    if (!canFetchHdri) {
      const pair = buildProceduralSkyPair(procKey || 'proc_autumn');
      scene.background = pair.bg;
      scene.environment = pair.env;
      return;
    }

    // Apply procedural pair immediately as zero-latency placeholder while HDR streams in at low priority
    if (!hdrCache.has(hdrPath)) {
      const instantPair = buildProceduralSkyPair(procKey || 'proc_autumn');
      scene.background = instantPair.bg;
      scene.environment = instantPair.env;
    }
    ensureHdri(hdrPath).then((pair) => {
      if (activeEnvKey !== hdrPath || !pair) return;
      scene.background = pair.bg;
      scene.environment = pair.env;
    }).catch(() => {});
  }

  function markShadowDirty(frames = 2) {
    shadowDirtyFrames = Math.max(shadowDirtyFrames, frames);
  }

  function updateBySimMinutes(minutes, { sunElevationDeg = null, sunAzimuthDeg = null, weather = null, force = false } = {}) {
    const cond = weather?.condition || 'clear';
    const qMin = Math.round(minutes * 20);
    const qEl = sunElevationDeg !== null ? Math.round(sunElevationDeg * 10) : 'auto';
    const qAz = sunAzimuthDeg !== null ? Math.round(sunAzimuthDeg * 10) : 'auto';
    const sig = `${qMin}|${qEl}|${qAz}|${cond}|${useHdri ? 1 : 0}|${usePointLights ? 1 : 0}`;
    if (!force && sig === lastAppliedSig) return;
    lastAppliedSig = sig;

    const effMin = (minutes < 390 || minutes > 1260) ? 1200 : minutes;
    let k0 = SOLAR_KEYS[0];
    let k1 = SOLAR_KEYS[SOLAR_KEYS.length - 1];
    for (let i = 0; i < SOLAR_KEYS.length - 1; i++) {
      if (effMin >= SOLAR_KEYS[i].m && effMin <= SOLAR_KEYS[i + 1].m) {
        k0 = SOLAR_KEYS[i];
        k1 = SOLAR_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(1, k1.m - k0.m);
    const t = THREE.MathUtils.clamp((effMin - k0.m) / span, 0, 1);

    const el = sunElevationDeg !== null ? sunElevationDeg : THREE.MathUtils.lerp(k0.el, k1.el, t);
    const az = sunAzimuthDeg !== null ? sunAzimuthDeg : THREE.MathUtils.lerp(k0.az, k1.az, t);
    const phi = THREE.MathUtils.degToRad(90 - el);
    const theta = THREE.MathUtils.degToRad(az);
    sunVec.setFromSphericalCoords(1, phi, theta);

    lightDir.copy(sunVec);
    if (el < 2) lightDir.set(-0.45, 0.65, 0.60).normalize();
    sunLight.position.copy(lightDir).multiplyScalar(145).add(sunLight.target.position);

    if (Math.abs(el - lastShadowEl) >= 0.35 || Math.abs(az - lastShadowAz) >= 0.35) {
      lastShadowEl = el;
      lastShadowAz = az;
      markShadowDirty(1);
    }

    sunLight.color.copy(cA.setHex(k0.sun)).lerp(cB.setHex(k1.sun), t);
    sunLight.intensity = THREE.MathUtils.lerp(k0.sInt, k1.sInt, t);

    hemiLight.color.copy(cA.setHex(k0.sky)).lerp(cB.setHex(k1.sky), t);
    currentSkyHex = hemiLight.color.getHex();
    hemiLight.groundColor.copy(cA.setHex(k0.gnd)).lerp(cB.setHex(k1.gnd), t);
    hemiLight.intensity = THREE.MathUtils.lerp(k0.hInt, k1.hInt, t);
    fillLight.intensity = el < 2 ? 0.16 : 0.26;

    fog.color.copy(cA.setHex(k0.fog)).lerp(cB.setHex(k1.fog), t);
    fog.density = THREE.MathUtils.lerp(k0.fDen, k1.fDen, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(k0.exp, k1.exp, t);
    scene.environmentIntensity = THREE.MathUtils.lerp(k0.env, k1.env, t);

    currentLanternBoost = THREE.MathUtils.lerp(k0.lnt, k1.lnt, t);

    let windowGlow = effMin >= 1110 ? 1.15 : effMin >= 1030 ? ((effMin - 1030) / 80) * 0.95 : 0.08;
    const isDark = effMin >= 1110;

    if (cond === 'cloudy') {
      sunLight.intensity *= 0.62;
      hemiLight.intensity *= 1.08;
      fog.color.lerp(cA.setHex(isDark ? 0x1a2638 : 0xb2bec8), 0.55);
      fog.density = Math.max(fog.density, 0.0034);
      windowGlow = Math.max(windowGlow, 0.25);
    } else if (cond === 'rain') {
      sunLight.intensity *= 0.38;
      hemiLight.intensity *= 0.95;
      fog.color.lerp(cA.setHex(isDark ? 0x16202e : 0x768594), 0.72);
      fog.density = Math.max(fog.density, 0.0056);
      renderer.toneMappingExposure *= 0.94;
      currentLanternBoost = Math.max(currentLanternBoost, 1.45);
      windowGlow = Math.max(windowGlow, 0.62);
    } else if (cond === 'heavy_rain') {
      sunLight.intensity *= 0.24;
      hemiLight.intensity *= 0.85;
      fog.color.lerp(cA.setHex(isDark ? 0x101822 : 0x556474), 0.85);
      fog.density = Math.max(fog.density, 0.0086);
      renderer.toneMappingExposure *= 0.90;
      currentLanternBoost = Math.max(currentLanternBoost, 2.15);
      windowGlow = Math.max(windowGlow, 0.95);
    } else if (cond === 'fog') {
      sunLight.intensity *= 0.45;
      fog.color.lerp(cA.setHex(isDark ? 0x1c2532 : 0xc8d2d8), 0.82);
      fog.density = Math.max(fog.density, 0.0135);
      currentLanternBoost = Math.max(currentLanternBoost, 1.35);
      windowGlow = Math.max(windowGlow, 0.52);
    } else if (cond === 'snow') {
      sunLight.intensity *= 0.58;
      hemiLight.intensity *= 1.15;
      fog.color.lerp(cA.setHex(isDark ? 0x1d293b : 0xdce6f0), 0.78);
      fog.density = Math.max(fog.density, 0.0064);
      currentLanternBoost = Math.max(currentLanternBoost, 1.25);
      windowGlow = Math.max(windowGlow, 0.55);
    }

    setCampusWindowGlow(windowGlow);

    const lampEnergy = currentLanternBoost > 0.8 ? (currentLanternBoost - 0.6) * 4.2 : 0;
    groundPoolInst.visible = lampEnergy > 0.05;
    if (groundPoolInst.visible) {
      poolMat.opacity = Math.min(0.85, lampEnergy * 0.085);
    }
    syncHighTierPointLights(usePointLights, lampEnergy);

    const useDarkSky = isDark || cond === 'heavy_rain' || cond === 'rain' || cond === 'fog' || cond === 'snow';
    const desiredHdr = isDark ? null : (t < 0.5 ? k0.hdr : k1.hdr);
    const desiredProc = isDark ? null : (t < 0.5 ? k0.proc : k1.proc);
    applySkyEnvironment(desiredHdr, desiredProc);
    if (useDarkSky && !desiredHdr) {
      scene.background = fog.color.clone();
    }

    if (effMin < 540) currentPreset = 'morning';
    else if (effMin < 990) currentPreset = 'autumn';
    else if (effMin < 1110) currentPreset = 'sunset';
    else currentPreset = 'night';
  }

  function updateBySolarAndWeather(opts) {
    updateBySimMinutes(opts?.minutes ?? 1010, opts);
  }

  function applyPreset(name) {
    const p = TIME_PRESETS[name] || TIME_PRESETS.autumn;
    updateBySimMinutes(p.simMinute, { force: true });
  }

  function setQualityOptions({
    shadowSize = 1024,
    shadowType = THREE.PCFShadowMap,
    frustum = 76,
    enableHdri = true,
    enablePointLights = false,
  } = {}) {
    let shadowChanged = false;
    if (sunLight.shadow.mapSize.x !== shadowSize) {
      sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      shadowChanged = true;
    }
    if (shadowFrustum !== frustum) {
      shadowFrustum = frustum;
      sunLight.shadow.camera.left = -frustum;
      sunLight.shadow.camera.right = frustum;
      sunLight.shadow.camera.top = frustum;
      sunLight.shadow.camera.bottom = -frustum;
      sunLight.shadow.camera.updateProjectionMatrix();
      shadowChanged = true;
    }
    if (renderer.shadowMap.type !== shadowType) {
      renderer.shadowMap.type = shadowType;
      shadowChanged = true;
    }
    const hadHdri = useHdri;
    const envChanged = (useHdri !== enableHdri) || (usePointLights !== enablePointLights);
    useHdri = enableHdri;
    usePointLights = enablePointLights;
    if (hadHdri && !enableHdri) {
      const procFallback = hdrCache.get('proc_autumn') || buildProceduralSkyPair('proc_autumn');
      scene.background = procFallback.bg;
      scene.environment = procFallback.env;
      for (const [k, entry] of hdrCache.entries()) {
        if (entry && !entry.procedural) {
          entry.rt?.dispose?.();
          hdrCache.delete(k);
        }
      }
    }
    if (envChanged) {
      activeEnvKey = '__dirty__';
      lastAppliedSig = '';
    }
    if (shadowChanged) {
      markShadowDirty(2);
    }
  }

  function tickShadow(focusPos, dynamicMoving = false) {
    if (focusPos && shadowFrustum < 95) {
      // In high aerial panorama (y > 22m), keep shadow frustum centered on heritage core to avoid orbit-drag redraw spikes!
      const isHighAerial = focusPos.y > 22;
      const snapX = isHighAerial ? 0 : THREE.MathUtils.clamp(Math.round(focusPos.x / 14) * 14, -72, 48);
      const snapZ = isHighAerial ? -18 : THREE.MathUtils.clamp(Math.round(focusPos.z / 14) * 14, -76, 44);
      if (snapX !== lastFocusSnapX || snapZ !== lastFocusSnapZ) {
        lastFocusSnapX = snapX;
        lastFocusSnapZ = snapZ;
        sunLight.target.position.set(snapX, 0, snapZ);
        sunLight.target.updateMatrixWorld();
        sunLight.position.copy(lightDir).multiplyScalar(145).add(sunLight.target.position);
        markShadowDirty(1);
      }
    }
    if (dynamicMoving) {
      renderer.shadowMap.needsUpdate = true;
    } else if (shadowDirtyFrames > 0) {
      shadowDirtyFrames -= 1;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  updateBySimMinutes(16 * 60 + 50, { force: true });

  return {
    sunLight,
    hemiLight,
    setQualityOptions,
    setShadowQuality(shadowSize, shadowType) {
      setQualityOptions({
        shadowSize,
        shadowType,
        frustum: shadowFrustum,
        enableHdri: useHdri,
        enablePointLights: usePointLights,
      });
    },
    setHdriDeferred(deferred) {
      const next = !!deferred;
      if (deferHdriLoad !== next) {
        deferHdriLoad = next;
        activeEnvKey = '__dirty__';
        lastAppliedSig = '';
      }
    },
    requestShadowRefresh: () => markShadowDirty(2),
    tickShadow,
    updateBySimMinutes,
    updateBySolarAndWeather,
    setTimePreset: applyPreset,
    getTimePreset: () => currentPreset,
    getSkyHex: () => currentSkyHex,
    getLanternBoost: () => currentLanternBoost,
  };
}
