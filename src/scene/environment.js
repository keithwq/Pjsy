import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { setCampusWindowGlow } from '../materials/pbrMaterials.js';

export const TIME_PRESETS = {
  morning: {
    label: '清晨薄雾',
    simMinute: 7 * 60 + 40,
    hdr: `${import.meta.env.BASE_URL}textures/hdri/morning_puresky_1k.hdr`,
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
    hdr: `${import.meta.env.BASE_URL}textures/hdri/autumn_puresky_1k.hdr`,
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
    hdr: `${import.meta.env.BASE_URL}textures/hdri/dusk_1k.hdr`,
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

// Keyframes across 06:30 ~ 21:00 for continuous smooth solar & lighting interpolation
const SOLAR_KEYS = [
  { m: 390,  el: 8,   az: 102, sun: 0xffcf9e, sInt: 1.85, sky: 0x8cb4d8, gnd: 0x38322b, hInt: 0.36, env: 0.58, fog: 0xc2cfd9, fDen: 0.0038, exp: 0.98, lnt: 1.10, hdr: TIME_PRESETS.morning.hdr },
  { m: 480,  el: 24,  az: 118, sun: 0xffeacc, sInt: 2.80, sky: 0x9fc5e6, gnd: 0x453d33, hInt: 0.44, env: 0.72, fog: 0xd0dce5, fDen: 0.0030, exp: 1.00, lnt: 0.45, hdr: TIME_PRESETS.morning.hdr },
  { m: 600,  el: 42,  az: 145, sun: 0xfff1d8, sInt: 3.30, sky: 0xaad0ee, gnd: 0x4d4335, hInt: 0.48, env: 0.78, fog: 0xd8d5cc, fDen: 0.0020, exp: 1.00, lnt: 0.20, hdr: TIME_PRESETS.autumn.hdr },
  { m: 780,  el: 48,  az: 185, sun: 0xfff5e2, sInt: 3.40, sky: 0xb2d5f2, gnd: 0x504538, hInt: 0.48, env: 0.80, fog: 0xdad7cf, fDen: 0.0019, exp: 1.00, lnt: 0.15, hdr: TIME_PRESETS.autumn.hdr },
  { m: 960,  el: 24,  az: 224, sun: 0xffdfae, sInt: 3.05, sky: 0xb4c8de, gnd: 0x493d30, hInt: 0.43, env: 0.74, fog: 0xd6cab9, fDen: 0.0024, exp: 1.01, lnt: 0.40, hdr: TIME_PRESETS.autumn.hdr },
  { m: 1020, el: 14,  az: 238, sun: 0xffb368, sInt: 2.75, sky: 0xd69c7e, gnd: 0x3d3229, hInt: 0.39, env: 0.66, fog: 0xca9f84, fDen: 0.0028, exp: 1.02, lnt: 1.15, hdr: TIME_PRESETS.sunset.hdr },
  { m: 1080, el: 4,   az: 248, sun: 0xff8a46, sInt: 1.55, sky: 0x74647a, gnd: 0x262120, hInt: 0.32, env: 0.44, fog: 0x625668, fDen: 0.0036, exp: 0.98, lnt: 2.40, hdr: TIME_PRESETS.sunset.hdr },
  { m: 1140, el: -4,  az: 256, sun: 0x8aa8dc, sInt: 0.68, sky: 0x26385c, gnd: 0x161412, hInt: 0.32, env: 0.24, fog: 0x141e30, fDen: 0.0040, exp: 0.96, lnt: 3.20, hdr: null },
  { m: 1260, el: -8,  az: 262, sun: 0x7d9bd2, sInt: 0.62, sky: 0x1f2f50, gnd: 0x12100e, hInt: 0.30, env: 0.22, fog: 0x111a2b, fDen: 0.0042, exp: 0.95, lnt: 3.30, hdr: null },
];

export function createEnvironment(scene, renderer, initialShadowSize = 1024) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbeLoader = new RGBELoader();
  const hdrCache = new Map();

  const sunVec = new THREE.Vector3();
  const sunLight = new THREE.DirectionalLight(0xfff0d2, 3.15);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 104;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.024;
  sunLight.target.position.set(-12, 0, -24);
  scene.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xaad0ee, 0x4b4032, 0.46);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x95b8dc, 0.24);
  fillLight.position.set(-45, 32, -38);
  scene.add(fillLight);

  const fog = new THREE.FogExp2(0xd8d3c8, 0.0022);
  scene.fog = fog;
  scene.background = new THREE.Color(0xd8d3c8);
  scene.backgroundBlurriness = 0.02;

  // Campus, Street & Gate Warm Night Lamps (automatically brighten after 17:45!)
  const warmLights = [];
  const lightCoords = [
    [0, 3.6, -18],
    [-12, 3.2, 5.5],
    [12, 3.2, 5.5],
    [0, 4.2, 48.0],
    [-16, 4.0, 56.0],
    [16, 4.0, 56.0],
    [0, 3.4, -46],
  ];
  for (const [x, y, z] of lightCoords) {
    const pt = new THREE.PointLight(0xffb866, 0, 28, 1.55);
    pt.position.set(x, y, z);
    scene.add(pt);
    warmLights.push(pt);
  }

  let currentPreset = 'sunset';
  let activeHdrPath = '__init__';
  let currentSkyHex = 0xd69c7e;
  let currentLanternBoost = 1.0;

  const cA = new THREE.Color();
  const cB = new THREE.Color();

  async function ensureHdri(hdrPath) {
    if (!hdrPath) return null;
    if (hdrCache.has(hdrPath)) return hdrCache.get(hdrPath);
    const tex = await rgbeLoader.loadAsync(hdrPath);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pmrem.fromEquirectangular(tex);
    tex.dispose();
    const pair = { bg: rt.texture, env: rt.texture };
    hdrCache.set(hdrPath, pair);
    return pair;
  }

  function applyHdri(hdrPath) {
    if (hdrPath === activeHdrPath) return;
    activeHdrPath = hdrPath;
    if (hdrPath) {
      ensureHdri(hdrPath).then((pair) => {
        if (activeHdrPath !== hdrPath || !pair) return;
        scene.background = pair.bg;
        scene.environment = pair.env;
      }).catch((err) => {
        console.warn('HDRI load fallback:', err);
      });
    } else {
      scene.background = new THREE.Color(0x111a2b);
      if (hdrCache.has(TIME_PRESETS.sunset.hdr)) {
        scene.environment = hdrCache.get(TIME_PRESETS.sunset.hdr).env;
      }
    }
  }

  function updateBySimMinutes(minutes, { sunElevationDeg = null, sunAzimuthDeg = null, weather = null } = {}) {
    // Handle late-night / pre-dawn real-time hours cleanly using night keyframe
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

    const lightDir = sunVec.clone();
    if (el < 2) lightDir.set(-0.45, 0.65, 0.60).normalize();
    sunLight.position.copy(lightDir).multiplyScalar(145).add(sunLight.target.position);

    sunLight.color.copy(cA.setHex(k0.sun)).lerp(cB.setHex(k1.sun), t);
    sunLight.intensity = THREE.MathUtils.lerp(k0.sInt, k1.sInt, t);

    hemiLight.color.copy(cA.setHex(k0.sky)).lerp(cB.setHex(k1.sky), t);
    currentSkyHex = hemiLight.color.getHex();
    hemiLight.groundColor.copy(cA.setHex(k0.gnd)).lerp(cB.setHex(k1.gnd), t);
    hemiLight.intensity = THREE.MathUtils.lerp(k0.hInt, k1.hInt, t);
    fillLight.intensity = el < 2 ? 0.14 : 0.24;

    fog.color.copy(cA.setHex(k0.fog)).lerp(cB.setHex(k1.fog), t);
    fog.density = THREE.MathUtils.lerp(k0.fDen, k1.fDen, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(k0.exp, k1.exp, t);
    scene.environmentIntensity = THREE.MathUtils.lerp(k0.env, k1.env, t);

    currentLanternBoost = THREE.MathUtils.lerp(k0.lnt, k1.lnt, t);

    // Weather-driven lighting, fog & warm window illumination modifiers
    const cond = weather?.condition || 'clear';
    let windowGlow = effMin >= 1110 ? 1.15 : effMin >= 1030 ? (effMin - 1030) / 80 * 0.95 : 0.08;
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
    for (const pt of warmLights) {
      pt.intensity = lampEnergy;
    }

    const useDarkSky = isDark || cond === 'heavy_rain' || cond === 'rain' || cond === 'fog' || cond === 'snow';
    const desiredHdr = isDark ? null : (t < 0.5 ? k0.hdr : k1.hdr);
    applyHdri(desiredHdr);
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
    updateBySimMinutes(p.simMinute);
  }

  function setShadowQuality(shadowSize, shadowType) {
    if (sunLight.shadow.mapSize.x !== shadowSize) {
      sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
    if (renderer.shadowMap.type !== shadowType) {
      renderer.shadowMap.type = shadowType;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  updateBySimMinutes(16 * 60 + 50);

  return {
    sunLight,
    hemiLight,
    setShadowQuality,
    updateBySimMinutes,
    updateBySolarAndWeather,
    setTimePreset: applyPreset,
    getTimePreset: () => currentPreset,
    getSkyHex: () => currentSkyHex,
    getLanternBoost: () => currentLanternBoost,
  };
}
