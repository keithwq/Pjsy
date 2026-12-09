import * as THREE from 'three';

export function createAtmosphereSystem(scene) {
  // 1. Falling Golden Ginkgo Leaves (260 instanced fan-shaped leaves)
  const leafCount = 260;
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.lineTo(-0.09, 0.14);
  leafShape.quadraticCurveTo(0, 0.21, 0.09, 0.14);
  leafShape.closePath();

  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xf1c232,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.count = 120;
  scene.add(leaves);
  let activeLeafCount = 120;

  const leafData = [];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({
      x: (Math.random() - 0.5) * 90,
      y: 1.5 + Math.random() * 11,
      z: (Math.random() - 0.5) * 95,
      speedY: 0.35 + Math.random() * 0.45,
      swayAmp: 0.4 + Math.random() * 0.9,
      swayFreq: 0.6 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      spinX: (Math.random() - 0.5) * 2.5,
      spinY: (Math.random() - 0.5) * 2.5,
      scale: 0.8 + Math.random() * 0.65,
    });
  }

  // 1b. Weather Rain Streaks (420 Instanced Quads = 1 Draw Call)
  const RAIN_COUNT = 420;
  const rainGeo = new THREE.PlaneGeometry(0.025, 0.88);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xd8e8f6,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rainInst.visible = false;
  scene.add(rainInst);
  const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
    ox: (Math.random() - 0.5) * 62,
    y: Math.random() * 24,
    oz: (Math.random() - 0.5) * 62,
    spd: 17 + Math.random() * 7,
  }));

  // 1c. Winter Snow Particles (260 Instanced Soft Flakes = 1 Draw Call)
  const SNOW_COUNT = 260;
  const snowGeo = new THREE.PlaneGeometry(0.16, 0.16);
  const snowMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8ff,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, SNOW_COUNT);
  snowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  snowInst.visible = false;
  scene.add(snowInst);
  const snowDrops = Array.from({ length: SNOW_COUNT }, () => ({
    ox: -12 + (Math.random() - 0.5) * 110,
    y: Math.random() * 24,
    oz: -18 + (Math.random() - 0.5) * 110,
    spd: 1.5 + Math.random() * 1.2,
    phase: Math.random() * Math.PI * 2,
  }));

  // 1d. Panchi & Courtyard Rain Ripples (36 Expanding Rings = 1 Draw Call)
  const RIPPLE_POOL = 36;
  const rainRippleGeo = new THREE.RingGeometry(0.16, 0.21, 16);
  rainRippleGeo.rotateX(-Math.PI / 2);
  const rainRippleMat = new THREE.MeshBasicMaterial({
    color: 0xd0e4f2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rainRipples = new THREE.InstancedMesh(rainRippleGeo, rainRippleMat, RIPPLE_POOL);
  rainRipples.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rainRipples.visible = false;
  scene.add(rainRipples);
  const ripplePool = Array.from({ length: RIPPLE_POOL }, (_, idx) => {
    const overPanchi = idx < 22;
    const ang = Math.random() * Math.PI;
    const rad = Math.random() * 12.0;
    return {
      x: overPanchi ? Math.cos(ang) * rad : (Math.random() - 0.5) * 44,
      y: overPanchi ? 0.08 : 0.04,
      z: overPanchi ? 14.5 + Math.sin(ang) * rad * 0.72 : (Math.random() - 0.5) * 60,
      phase: Math.random(),
    };
  });

  // 1e. Circling Campus Birds (12 Low-Poly Swallows = 1 Draw Call)
  const BIRD_COUNT = 12;
  const birdShape = new THREE.BufferGeometry();
  const birdVerts = new Float32Array([
    -0.28, 0.06, -0.05,   0, 0, 0.14,    0, 0.01, -0.08,
     0.28, 0.06, -0.05,   0, 0.01, -0.08, 0, 0, 0.14,
  ]);
  birdShape.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
  birdShape.computeVertexNormals();
  const birdsInst = new THREE.InstancedMesh(
    birdShape,
    new THREE.MeshBasicMaterial({ color: 0x2a313a, side: THREE.DoubleSide }),
    BIRD_COUNT
  );
  birdsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(birdsInst);

  // 1f. Soft Warm Lantern Glow Halos (Additive radial canvas glow = 1 Draw Call)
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
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.85, 1.85), haloMat, HALO_COORDS.length);
  haloInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  haloInst.visible = false;
  scene.add(haloInst);

  // 2. Incense Smoke Wisps over Bronze Cauldron on Yuetai (1 InstancedMesh = 1 Draw Call instead of 14!)
  const WISP_COUNT = 14;
  const wispGeo = new THREE.SphereGeometry(0.18, 7, 7);
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xeae6dc,
    transparent: true,
    opacity: 0.20,
    depthWrite: false,
  });
  const smokeInst = new THREE.InstancedMesh(wispGeo, wispMat, WISP_COUNT);
  smokeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smokeInst.position.set(0, 3.6, -10.2);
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
  let lanternGlowBoost = 0.25;
  const dummy = new THREE.Object3D();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return {
    setLeafCount(count) {
      activeLeafCount = Math.max(20, Math.min(leafCount, count));
      leaves.count = activeLeafCount;
    },
    setWeather(weather = {}, season = 'autumn') {
      currentWeather = { ...currentWeather, ...weather };
      currentSeason = season || currentSeason;
      const p = currentWeather.precip || 'none';
      const isRain = p === 'rain' || p === 'heavy_rain';
      const isHeavy = p === 'heavy_rain';
      rainInst.visible = isRain;
      rainInst.count = isHeavy ? RAIN_COUNT : 240;
      rainMat.opacity = isHeavy ? 0.56 : 0.40;
      snowInst.visible = p === 'snow';
      rainRipples.visible = isRain;
      rainRipples.count = isHeavy ? RIPPLE_POOL : 22;
      birdsInst.visible = !isRain && p !== 'snow' && p !== 'fog';

      const leafColors = {
        spring: 0x86be52,
        summer: 0x4b8f3c,
        autumn: 0xf1c232,
        winter: 0xc29838,
      };
      leafMat.color.setHex(leafColors[currentSeason] ?? 0xf1c232);
    },
    setLanternGlow(boost = 0.25) {
      lanternGlowBoost = boost;
      const show = boost > 0.75;
      haloInst.visible = show;
      if (show) {
        haloMat.opacity = Math.min(0.75, (boost - 0.65) * 0.30);
      }
    },
    triggerEraRipple(era) {
      if (reducedMotion) return;
      rippleTime = 0;
      ripple.visible = true;
      rippleMat.color.setHex(era === 'ancient' ? 0xd9a844 : 0x4ca6c8);
    },
    setEra(era) {
      smokeInst.visible = era === 'ancient';
    },
    update(dt, elapsed, cameraPos = null) {
      const windRad = ((currentWeather.windDirDeg ?? 115) * Math.PI) / 180;
      const windFactor = Math.min(2.5, (currentWeather.windSpeed ?? 9) / 12);
      const windX = Math.sin(windRad) * windFactor * 0.45;
      const windZ = Math.cos(windRad) * windFactor * 0.45;

      // Update falling ginkgo leaves with seasonal count & wind drift
      const showLeaves = currentSeason === 'autumn' || currentSeason === 'winter';
      leaves.visible = showLeaves || activeLeafCount > 40;
      const leafLimit = showLeaves ? activeLeafCount : Math.min(30, activeLeafCount);
      leaves.count = leafLimit;
      for (let i = 0; i < leafLimit; i++) {
        const d = leafData[i];
        d.y -= d.speedY * dt;
        d.x += windX * dt;
        d.z += windZ * dt;
        if (d.y < 0.08 || Math.abs(d.x) > 52 || Math.abs(d.z) > 56) {
          d.y = 9.5 + Math.random() * 3.5;
          d.x = (Math.random() - 0.5) * 90;
          d.z = (Math.random() - 0.5) * 95;
        }
        const px = d.x + Math.sin(elapsed * d.swayFreq + d.phase) * d.swayAmp;
        const pz = d.z + Math.cos(elapsed * d.swayFreq * 0.8 + d.phase) * d.swayAmp;
        dummy.position.set(px, d.y, pz);
        dummy.rotation.set(elapsed * d.spinX + d.phase, elapsed * d.spinY, d.phase);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;

      // Update Rain Streaks anchored around camera focus so rain fills viewer field cleanly
      const anchorX = cameraPos ? THREE.MathUtils.clamp(cameraPos.x, -45, 45) : 0;
      const anchorZ = cameraPos ? THREE.MathUtils.clamp(cameraPos.z, -55, 60) : 0;
      if (rainInst.visible) {
        const cnt = rainInst.count;
        for (let i = 0; i < cnt; i++) {
          const r = rainDrops[i];
          r.y -= r.spd * dt;
          if (r.y < 0.05) r.y = 20 + Math.random() * 5;
          dummy.position.set(anchorX + r.ox, r.y, anchorZ + r.oz);
          dummy.rotation.set(0.08 * windFactor, Math.atan2(anchorX - (anchorX + r.ox), anchorZ - (anchorZ + r.oz)), -0.11 * windFactor);
          dummy.scale.set(1, currentWeather.precip === 'heavy_rain' ? 1.35 : 1.0, 1);
          dummy.updateMatrix();
          rainInst.setMatrixAt(i, dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;
      }

      // Update Snow Particles
      if (snowInst.visible) {
        for (let i = 0; i < SNOW_COUNT; i++) {
          const s = snowDrops[i];
          s.y -= s.spd * dt;
          if (s.y < 0.06) s.y = 19 + Math.random() * 4;
          const sx = anchorX + s.ox + Math.sin(elapsed * 1.4 + s.phase) * 0.7;
          const sz = anchorZ + s.oz + Math.cos(elapsed * 1.1 + s.phase) * 0.7;
          dummy.position.set(sx, s.y, sz);
          dummy.rotation.set(elapsed + s.phase, elapsed * 0.7, 0);
          dummy.scale.setScalar(0.9 + (i % 3) * 0.25);
          dummy.updateMatrix();
          snowInst.setMatrixAt(i, dummy.matrix);
        }
        snowInst.instanceMatrix.needsUpdate = true;
      }

      // Update Rain Ripples over Panchi & Courtyard
      if (rainRipples.visible) {
        const cnt = rainRipples.count;
        for (let i = 0; i < cnt; i++) {
          const rp = ripplePool[i];
          const p = (elapsed * 1.35 + rp.phase) % 1;
          dummy.position.set(rp.x, rp.y, rp.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.3 + p * 2.4);
          dummy.updateMatrix();
          rainRipples.setMatrixAt(i, dummy.matrix);
        }
        rainRipples.instanceMatrix.needsUpdate = true;
      }

      // Update Circling Campus Swallows
      if (birdsInst.visible) {
        for (let i = 0; i < BIRD_COUNT; i++) {
          const a = elapsed * (0.28 + (i % 3) * 0.05) + (i / BIRD_COUNT) * Math.PI * 2;
          const rx = 20 + (i % 4) * 5.5;
          const rz = 26 + (i % 3) * 6.0;
          const bx = Math.cos(a) * rx;
          const bz = -6 + Math.sin(a) * rz;
          const by = 16.5 + (i % 4) * 1.8 + Math.sin(elapsed * 1.5 + i) * 0.6;
          dummy.position.set(bx, by, bz);
          dummy.rotation.set(0, Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz), Math.sin(elapsed * 9 + i) * 0.15);
          dummy.scale.setScalar(0.95);
          dummy.updateMatrix();
          birdsInst.setMatrixAt(i, dummy.matrix);
        }
        birdsInst.instanceMatrix.needsUpdate = true;
      }

      // Update Billboard Lantern Glow Halos
      if (haloInst.visible) {
        for (let i = 0; i < HALO_COORDS.length; i++) {
          const [hx, hy, hz] = HALO_COORDS[i];
          dummy.position.set(hx, hy, hz);
          if (cameraPos) dummy.lookAt(cameraPos.x, cameraPos.y, cameraPos.z);
          else dummy.rotation.set(0, 0, 0);
          const sc = (1.0 + Math.min(0.6, (lanternGlowBoost - 0.8) * 0.25)) * (0.95 + Math.sin(elapsed * 3.1 + i) * 0.05);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          haloInst.setMatrixAt(i, dummy.matrix);
        }
        haloInst.instanceMatrix.needsUpdate = true;
      }

      // Update incense wisps (1 single InstancedMesh buffer upload!)
      if (smokeInst.visible) {
        for (let i = 0; i < WISP_COUNT; i++) {
          const ph = i / WISP_COUNT;
          const t = (elapsed * 0.24 + ph) % 1;
          const fade = Math.sin(t * Math.PI);
          dummy.position.set(
            Math.sin(t * 6.0 + ph * 10) * 0.22 * t,
            t * 3.6,
            Math.cos(t * 5.0 + ph * 7) * 0.18 * t
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar((0.55 + t * 2.1) * Math.max(0.05, fade));
          dummy.updateMatrix();
          smokeInst.setMatrixAt(i, dummy.matrix);
        }
        smokeInst.instanceMatrix.needsUpdate = true;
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
