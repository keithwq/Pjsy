import * as THREE from 'three';
import {
  createPhotographicPbrMaterial,
  createScaledCanvas,
  getFoliageCardTexture,
  getSuzhouOldTownFacadeTextures,
  registerGlowMaterial,
} from '../materials/pbrMaterials.js';

function withUv1(geo) {
  if (geo.attributes.uv && !geo.attributes.uv1) {
    geo.setAttribute('uv1', geo.attributes.uv);
  }
  return geo;
}

/**
 * Real-World Suzhou Pingjiang West Sports Field Texture (44m x 90m)
 * Based on Esri Zoom-19 aerial & OSM ways 1565169255-1565169258:
 * - Standard 200m North-South red synthetic oval running track (6 lanes)
 * - Infield holds a crisp 2x2 grid of 4 regulation green outdoor basketball courts
 *   with terracotta key lanes, 3-point arcs, center circles, and sidelines.
 */
function createSportsFieldTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(512, 1024);

  // Subtle Suzhou granite outer apron (blends seamlessly into campus granite ground)
  ctx.fillStyle = '#9c9992';
  ctx.fillRect(0, 0, w, h);

  // 1. 200m Red Synthetic Oval Track (fills 44m x 90m cleanly)
  const padX = 24;
  const padY = 26;
  const tw = w - padX * 2;   // 464 px (~40m)
  const th = h - padY * 2;   // 972 px (~85.5m)
  const tr = tw / 2;         // 232 px

  function drawVerticalStadium(x, y, width, height, radius) {
    const r = Math.max(4, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + width, y + height - r);
    ctx.arc(x + r, y + height - r, r, 0, Math.PI);
    ctx.closePath();
  }

  // Outer red rubber track fill
  drawVerticalStadium(padX, padY, tw, th, tr);
  ctx.fillStyle = '#a44333';
  ctx.fill();

  // Subtle granular rubber texture
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 120, 95, 0.06)' : 'rgba(65, 22, 18, 0.06)';
    ctx.fillRect((i * 89) % w, (i * 173) % h, 2, 2);
  }

  // 6 Track Lane Striping (white lines)
  ctx.strokeStyle = 'rgba(246, 244, 238, 0.85)';
  ctx.lineWidth = 1.6;
  const laneStep = 13.5;
  for (let i = 0; i <= 6; i++) {
    const inset = i * laneStep;
    drawVerticalStadium(padX + inset, padY + inset, tw - inset * 2, th - inset * 2, tr - inset);
    ctx.stroke();
  }

  // Infield Apron (terracotta red apron around the 2x2 basketball courts, matching real aerial!)
  const inPad = 6 * laneStep + 3;
  drawVerticalStadium(padX + inPad, padY + inPad, tw - inPad * 2, th - inPad * 2, tr - inPad);
  ctx.fillStyle = '#9c4031';
  ctx.fill();

  // North semi-circle long-jump / activity arc accents
  ctx.strokeStyle = 'rgba(246, 244, 238, 0.60)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(w / 2, padY + tr - 48, 34, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // 2. 2x2 Grid of 4 Standard Outdoor Basketball Courts (exact match to OSM & Zoom-19 aerial!)
  // Each court: ~11m wide x ~24m tall in world units -> ~126px wide x ~274px tall on 512x1024 canvas
  const courtW = 128;
  const courtH = 268;
  const gapX = 14;
  const gapY = 26;
  const gridW = courtW * 2 + gapX;
  const gridH = courtH * 2 + gapY;
  const startX = (w - gridW) * 0.5;
  const startY = (h - gridH) * 0.5;

  function drawBasketballCourt(cx, cy, cw, ch) {
    // Terracotta border apron
    ctx.fillStyle = '#be5c46';
    ctx.fillRect(cx - 5, cy - 5, cw + 10, ch + 10);

    // Classic green synthetic basketball court surface
    ctx.fillStyle = '#3b7352';
    ctx.fillRect(cx, cy, cw, ch);

    // Subtle court grain
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    for (let s = 0; s < 6; s++) {
      ctx.fillRect(cx, cy + s * (ch / 6), cw, ch / 12);
    }

    // Terracotta paint keys (top & bottom)
    const keyW = cw * 0.36;
    const keyH = ch * 0.19;
    const keyX = cx + (cw - keyW) * 0.5;
    ctx.fillStyle = '#c4634a';
    ctx.fillRect(keyX, cy, keyW, keyH);
    ctx.fillRect(keyX, cy + ch - keyH, keyW, keyH);

    // Center circle terracotta fill
    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + ch * 0.5, cw * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Crisp White Court Lines
    ctx.strokeStyle = 'rgba(248, 247, 242, 0.92)';
    ctx.lineWidth = 2.0;
    ctx.strokeRect(cx, cy, cw, ch);

    // Half-court line & center circle
    ctx.beginPath();
    ctx.moveTo(cx, cy + ch * 0.5);
    ctx.lineTo(cx + cw, cy + ch * 0.5);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + ch * 0.5, cw * 0.14, 0, Math.PI * 2);
    ctx.stroke();

    // Paint key outlines & free-throw circles
    ctx.strokeRect(keyX, cy, keyW, keyH);
    ctx.strokeRect(keyX, cy + ch - keyH, keyW, keyH);
    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + keyH, keyW * 0.48, 0, Math.PI, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + ch - keyH, keyW * 0.48, Math.PI, Math.PI * 2, false);
    ctx.stroke();

    // 3-Point Arcs
    const threeR = cw * 0.42;
    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + 16, threeR, 0.16 * Math.PI, 0.84 * Math.PI, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + cw * 0.5, cy + ch - 16, threeR, 1.16 * Math.PI, 1.84 * Math.PI, false);
    ctx.stroke();
  }

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      drawBasketballCourt(
        startX + col * (courtW + gapX),
        startY + row * (courtH + gapY),
        courtW,
        courtH
      );
    }
  }

  // East-side straight sprint start/finish lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(padX + tw - 6 * laneStep, startY + gridH * 0.5);
  ctx.lineTo(padX + tw, startY + gridH * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Striped granite ceremonial plaza behind Dacheng Hall (44m x 39m)
 * Faithfully reproduces the iconic horizontal banded stone plaza in the 52m heritage buffer zone.
 */
function createNorthPlazaTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(512, 512);
  ctx.fillStyle = '#c5bfb4';
  ctx.fillRect(0, 0, w, h);

  // Horizontal light/dark Suzhou granite paving bands matching aerial view
  const bandCount = 10;
  const bandH = h / bandCount;
  for (let i = 0; i < bandCount; i++) {
    const y = i * bandH;
    ctx.fillStyle = i % 2 === 0 ? '#ccc6bc' : '#beb8ac';
    ctx.fillRect(0, y, w, bandH);
    // Dark granite accent runner strips
    ctx.fillStyle = 'rgba(104, 102, 96, 0.42)';
    ctx.fillRect(0, y, w, 5);
  }

  // Subtle flagstone joint grid
  ctx.strokeStyle = 'rgba(80, 78, 72, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Subtle stone speckle
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,56,48,0.06)';
    ctx.fillRect((i * 67) % w, (i * 113) % h, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPickupApronTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(1024, 256);

  // North sidewalk & pickup zone (z = 48.2 .. 58.2)
  ctx.fillStyle = '#b8b4ac';
  ctx.fillRect(0, 0, w, 138);

  ctx.strokeStyle = 'rgba(70, 72, 76, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 22) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 138); ctx.stroke();
  }
  for (let y = 0; y < 138; y += 22) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const drawBay = (x, y, bw, bh, label) => {
    ctx.fillStyle = 'rgba(42, 108, 128, 0.16)';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#f2f0ea';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = 'rgba(246, 244, 236, 0.88)';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, y + bh / 2 + 6);
  };
  drawBay(290, 20, 175, 96, '非机动车护学停放区');
  drawBay(560, 20, 175, 96, '非机动车护学停放区');

  // Granite curb
  ctx.fillStyle = '#8b8a84';
  ctx.fillRect(0, 134, w, 8);
  // Ganjiang East Road Northbound/Westbound asphalt lanes
  ctx.fillStyle = '#3c4046';
  ctx.fillRect(0, 142, w, 114);

  // Yellow curb edge line + dashed white lane divider
  ctx.fillStyle = '#dfae38';
  ctx.fillRect(0, 145, w, 3);
  ctx.strokeStyle = 'rgba(242, 242, 238, 0.80)';
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.moveTo(0, 198);
  ctx.lineTo(w, 198);
  ctx.stroke();
  ctx.setLineDash([]);

  // School gate zebra crosswalk
  ctx.fillStyle = 'rgba(244, 243, 238, 0.85)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(466 + i * 12, 152, 6, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGableRoofGeometry() {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.52, 0,  0.56,   0.52, 0,  0.56,   0.52, 1, 0,
    -0.52, 0,  0.56,   0.52, 1, 0,      -0.52, 1, 0,
     0.52, 0, -0.56,  -0.52, 0, -0.56,  -0.52, 1, 0,
     0.52, 0, -0.56,  -0.52, 1, 0,       0.52, 1, 0,
    -0.52, 0, -0.56,  -0.52, 0,  0.56,  -0.52, 1, 0,
     0.52, 0,  0.56,   0.52, 0, -0.56,   0.52, 1, 0,
    -0.52, 0, -0.56,   0.52, 0, -0.56,   0.52, 0, 0.56,
    -0.52, 0, -0.56,   0.52, 0,  0.56,  -0.52, 0, 0.56,
  ]);
  const uvs = new Float32Array([
    0,0, 2,0, 2,1,  0,0, 2,1, 0,1,
    0,0, 2,0, 2,1,  0,0, 2,1, 0,1,
    0,0, 1,0, 0.5,1,
    0,0, 1,0, 0.5,1,
    0,0, 1,0, 1,1,  0,0, 1,1, 0,1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildSuzhouPerimeterWalls(sharedParent, modernParent, ancientParent) {
  const wallMat = createPhotographicPbrMaterial('plaster', {
    color: 0xf0ebe2,
    repeatX: 24,
    repeatY: 1.2,
    roughness: 0.90,
    normalScale: 0.45,
  });
  const baseMat = createPhotographicPbrMaterial('stone', {
    color: 0x70706c,
    repeatX: 24,
    repeatY: 0.4,
    roughness: 0.86,
  });
  const tileMat = createPhotographicPbrMaterial('roof_tile', {
    color: 0x9aa4b2,
    repeatX: 40,
    repeatY: 1,
    roughness: 0.76,
    normalScale: 0.90,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.36,
    metalness: 0.76,
  });

  function scaleBoxUvs(geo, scaleX, scaleY = 1) {
    const uv = geo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * scaleX, uv.getY(i) * scaleY);
      }
      uv.needsUpdate = true;
    }
    return withUv1(geo);
  }

  const roofGeo = createGableRoofGeometry();
  const wallDummy = new THREE.Object3D();

  // Batch all solid perimeter walls per era into ONLY 4 InstancedMeshes (saves ~32 Draw Calls!)
  function addInstancedSolidWalls(parent, segments) {
    const n = segments.length;
    if (!n) return;
    const plinthInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 0.38, 0.50)), baseMat, n);
    const bodyInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 1.82, 0.34)), wallMat, n);
    const copingInst = new THREE.InstancedMesh(roofGeo, tileMat, n);
    const ridgeInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 0.08, 0.10)), tileMat, n);
    plinthInst.receiveShadow = true;
    bodyInst.castShadow = true;
    bodyInst.receiveShadow = true;
    copingInst.castShadow = true;
    ridgeInst.castShadow = true;

    segments.forEach(([x, z, len, rotY], i) => {
      wallDummy.rotation.set(0, rotY, 0);
      wallDummy.position.set(x, 0.19, z);
      wallDummy.scale.set(len, 1, 1);
      wallDummy.updateMatrix();
      plinthInst.setMatrixAt(i, wallDummy.matrix);

      wallDummy.position.set(x, 1.29, z);
      wallDummy.scale.set(len, 1, 1);
      wallDummy.updateMatrix();
      bodyInst.setMatrixAt(i, wallDummy.matrix);

      wallDummy.position.set(x, 2.20, z);
      wallDummy.scale.set((len + 0.24) / 1.04, 0.25, 0.58 / 1.12);
      wallDummy.updateMatrix();
      copingInst.setMatrixAt(i, wallDummy.matrix);

      wallDummy.position.set(x, 2.46, z);
      wallDummy.scale.set(len + 0.28, 1, 1);
      wallDummy.updateMatrix();
      ridgeInst.setMatrixAt(i, wallDummy.matrix);
    });
    plinthInst.instanceMatrix.needsUpdate = true;
    bodyInst.instanceMatrix.needsUpdate = true;
    copingInst.instanceMatrix.needsUpdate = true;
    ridgeInst.instanceMatrix.needsUpdate = true;
    parent.add(plinthInst, bodyInst, copingInst, ridgeInst);
  }

  // === MODERN ERA AUTHENTIC POLYGON PERIMETER (Matches OSM way/407520104 & Esri Zoom-19!) ===
  addInstancedSolidWalls(modernParent, [
    [4.0, -104.0, 176.0, 0],           // North wall x in [-84, +92]
    [92.0, -44.0, 120.0, Math.PI / 2], // East wall z in [-104, +16]
    [63.0, 16.0, 58.0, 0],             // SE setback north edge
    [34.0, 32.0, 32.0, Math.PI / 2],   // SE setback west edge
    [-94.0, 32.0, 32.0, Math.PI / 2],  // SW wall along Pingjiang Rd
    [-85.0, 16.0, 18.0, 0],            // West-Mid setback south edge
    [-76.0, -31.0, 94.0, Math.PI / 2], // West-Mid wall behind Pingjiang houses
    [-80.0, -78.0, 8.0, 0],            // NW step edge
    [-84.0, -91.0, 26.0, Math.PI / 2], // NW corner wall
  ]);

  function addModernFenceWing(xStart, xEnd) {
    const len = Math.abs(xEnd - xStart);
    const cx = (xStart + xEnd) * 0.5;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, 48.0);
    const uvScale = Math.max(0.25, len / 96.0);

    const plinth = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 0.35, 0.48), uvScale, 1), baseMat);
    plinth.position.y = 0.175;
    plinth.receiveShadow = true;

    const lowWall = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 0.55, 0.36), uvScale, 1), wallMat);
    lowWall.position.y = 0.625;
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), railMat);
    topBeam.position.y = 2.12;
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.07), railMat);
    midBeam.position.y = 1.04;

    grp.add(plinth, lowWall, topBeam, midBeam);

    const span = Math.max(4, len - 1.2);
    const pierCount = Math.max(2, Math.floor(span / 8.5));
    const pierGeo = withUv1(new THREE.BoxGeometry(0.46, 2.20, 0.46));
    const pierInst = new THREE.InstancedMesh(pierGeo, wallMat, pierCount);
    const capGeo = withUv1(new THREE.BoxGeometry(0.60, 0.12, 0.60));
    const capInst = new THREE.InstancedMesh(capGeo, tileMat, pierCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pierCount; i++) {
      const lx = -span * 0.5 + (i / (pierCount - 1)) * span;
      dummy.position.set(lx, 1.10, 0);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lx, 2.26, 0);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    }
    pierInst.castShadow = true;
    grp.add(pierInst, capInst);

    const barCount = Math.max(10, Math.floor((len - 0.6) / 0.14));
    const barGeo = new THREE.BoxGeometry(0.028, 1.16, 0.028);
    const barInst = new THREE.InstancedMesh(barGeo, railMat, barCount);
    for (let i = 0; i < barCount; i++) {
      const lx = -len * 0.5 + 0.3 + (i / barCount) * (len - 0.6);
      dummy.position.set(lx, 1.54, 0);
      dummy.updateMatrix();
      barInst.setMatrixAt(i, dummy.matrix);
    }
    grp.add(barInst);
    modernParent.add(grp);
  }

  // Modern South Ganjiang Rd Frontage Fence (x in [-94, +34]):
  // West Wing [-94..-10.5] fronts Changyuan Xuezhai West+East courts; Main Gateways at [-10.5..+10.5]; East Gate [20.5..27.5]
  addModernFenceWing(-94.0, -10.5);
  addModernFenceWing(10.5, 20.5);
  addModernFenceWing(27.5, 34.0);

  // === ANCIENT ERA (MING JIAJING 1541) FULL RECTANGULAR ENCLOSURE ===
  addInstancedSolidWalls(ancientParent, [
    [-2.0, -104.0, 192.0, 0],
    [94.0, -21.0, 166.0, Math.PI / 2],
    [-98.0, -21.0, 166.0, Math.PI / 2],
    [-55.0, 62.0, 86.0, 0],
    [53.0, 62.0, 82.0, 0],
  ]);
}

/**
 * Authentic Suzhou Canals & Historic District Backdrop
 * - South: Ganjiang Canal (干将河, z in [66, 76]) + Ganjiang Rd South lanes
 * - West: Pingjiang Historic Pedestrian Street (平江路, x in [-101.5, -95]) + Pingjiang Canal (平江河, x in [-111.5, -101.5])
 * - Perimeter Old-Town Courtyard Houses (North Zhuchangxuedi, East Cangjie lane, West Pingjiang Rd)
 */
function buildDistantSuzhouBackdrop(sharedParent, modernParent) {
  const roofMat = createPhotographicPbrMaterial('roof_tile', {
    color: 0x9aa4b2,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.78,
    normalScale: 0.85,
  });
  const trunkMat = createPhotographicPbrMaterial('bark', { color: 0x968574, roughness: 0.92 });
  const earthMat = createPhotographicPbrMaterial('grass', {
    color: 0x728064,
    repeatX: 60,
    repeatY: 60,
    roughness: 0.95,
    normalScale: 0.45,
  });
  const bankStoneMat = createPhotographicPbrMaterial('stone', {
    color: 0x8d8b84,
    repeatX: 28,
    repeatY: 1,
    roughness: 0.84,
  });
  const canalWaterMat = new THREE.MeshStandardMaterial({
    color: 0x265955,
    roughness: 0.16,
    metalness: 0.18,
  });
  const streetStoneMat = createPhotographicPbrMaterial('slate', {
    color: 0x8c8f92,
    repeatX: 3,
    repeatY: 36,
    roughness: 0.80,
  });

  const earth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(620, 620)), earthMat);
  earth.rotation.x = -Math.PI / 2;
  earth.position.set(0, -0.08, -16);
  earth.receiveShadow = true;
  sharedParent.add(earth);

  // 1. Pingjiang Canal & Pingjiang Pedestrian Street along West Border (x in [-112, -94.5])
  const pjStreet = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(6.8, 260)), streetStoneMat);
  pjStreet.rotation.x = -Math.PI / 2;
  pjStreet.position.set(-98.0, 0.005, -24);
  pjStreet.receiveShadow = true;

  const pjWater = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 260), canalWaterMat);
  pjWater.rotation.x = -Math.PI / 2;
  pjWater.position.set(-106.4, -0.02, -24);

  const pjBankE = new THREE.Mesh(withUv1(new THREE.BoxGeometry(0.65, 0.45, 260)), bankStoneMat);
  pjBankE.position.set(-101.4, 0.10, -24);
  const pjBankW = new THREE.Mesh(withUv1(new THREE.BoxGeometry(0.65, 0.45, 260)), bankStoneMat);
  pjBankW.position.set(-111.4, 0.10, -24);
  sharedParent.add(pjStreet, pjWater, pjBankE, pjBankW);

  // 2. Ganjiang Canal & Southbound Ganjiang East Rd (Modern South Panorama, z in [66, 86])
  const gjWater = new THREE.Mesh(new THREE.PlaneGeometry(340, 10.0), canalWaterMat);
  gjWater.rotation.x = -Math.PI / 2;
  gjWater.position.set(0, -0.02, 71.2);

  const gjBankN = new THREE.Mesh(withUv1(new THREE.BoxGeometry(340, 0.48, 0.70)), bankStoneMat);
  gjBankN.position.set(0, 0.12, 66.0);
  const gjBankS = new THREE.Mesh(withUv1(new THREE.BoxGeometry(340, 0.48, 0.70)), bankStoneMat);
  gjBankS.position.set(0, 0.12, 76.4);

  const gjRoadS = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 11.5),
    new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.84 })
  );
  gjRoadS.rotation.x = -Math.PI / 2;
  gjRoadS.position.set(0, 0.006, 82.4);
  gjRoadS.receiveShadow = true;

  // Yuanqiao Bridge (苑桥) connecting Pingjiang Rd across Ganjiang Rd/Canal at SW corner
  const yuanqiao = new THREE.Mesh(withUv1(new THREE.BoxGeometry(10.5, 0.42, 13.5)), bankStoneMat);
  yuanqiao.position.set(-98.0, 0.22, 71.2);
  modernParent.add(gjWater, gjBankN, gjBankS, gjRoadS, yuanqiao);

  // 3. Surrounding Suzhou Historic Courtyard Houses (Outside Perimeter)
  const gableRoofGeo = createGableRoofGeometry();
  const dummy = new THREE.Object3D();

  const oldTownCoords = [
    // North of campus wall (Zhuchangxuedi 邾长学地, z < -114)
    [-76, -122, 22, 9.0, 5.8, 0], [-42, -124, 24, 9.0, 6.2, 0], [-6, -122, 24, 9.0, 6.0, 0], [30, -124, 24, 9.0, 6.0, 0], [66, -122, 24, 9.0, 5.8, 0],
    [-60, -146, 24, 9.5, 6.2, 0], [-14, -148, 26, 9.5, 6.4, 0], [34, -146, 24, 9.5, 6.0, 0], [78, -144, 22, 9.0, 5.8, 0],
    // West across Pingjiang Canal (x < -120)
    [-124, -84, 18, 8.5, 6.0, Math.PI / 2], [-124, -48, 20, 8.5, 6.4, Math.PI / 2], [-124, -12, 18, 8.5, 5.8, Math.PI / 2], [-124, 24, 18, 8.5, 6.0, Math.PI / 2],
    [-146, -66, 22, 9.5, 6.4, Math.PI / 2], [-146, -26, 22, 9.5, 6.2, Math.PI / 2], [-146, 14, 22, 9.5, 6.0, Math.PI / 2],
    // East across Cangjie side lane (Yunxiuyuan 蕴秀园, x > 106)
    [108, -86, 18, 8.5, 6.2, Math.PI / 2], [110, -50, 20, 8.5, 6.4, Math.PI / 2], [108, -14, 18, 8.5, 5.8, Math.PI / 2], [108, 22, 18, 8.5, 6.0, Math.PI / 2],
    [132, -66, 22, 9.5, 6.2, Math.PI / 2], [132, -26, 22, 9.5, 6.4, Math.PI / 2], [132, 16, 20, 9.0, 6.0, Math.PI / 2],
    // South across Ganjiang Canal (z > 96)
    [-68, 98, 26, 11.0, 7.2, 0], [-20, 100, 28, 11.0, 7.6, 0], [32, 98, 26, 11.0, 7.2, 0], [82, 100, 24, 10.5, 7.0, 0],
  ];

  const oTex = getSuzhouOldTownFacadeTextures();
  const oldBodyMat = new THREE.MeshStandardMaterial({
    map: oTex.map,
    emissive: new THREE.Color(0xffb860),
    emissiveMap: oTex.emissiveMap,
    emissiveIntensity: 0.0,
    roughness: 0.84,
  });
  registerGlowMaterial(oldBodyMat, 0.85);

  const oBodyInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 1, 1)), oldBodyMat, oldTownCoords.length);
  const oRoofInst = new THREE.InstancedMesh(gableRoofGeo, roofMat, oldTownCoords.length);

  oldTownCoords.forEach(([x, z, w, d, h, ry], idx) => {
    dummy.position.set(x, h * 0.5, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    oBodyInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, h, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(w, 2.4, d);
    dummy.updateMatrix();
    oRoofInst.setMatrixAt(idx, dummy.matrix);
  });
  sharedParent.add(oBodyInst, oRoofInst);

  // 4. Modern-Era Embedded Historic District Buildings in the Two Real Exterior Notches:
  //    a) West-Mid Notch (Pingjiang Rd East shops/houses beside the West track, x in [-93, -78], z in [-74, +12])
  //    b) SE Notch (Ganjiang Rd frontage shops & FamilyMart east of the South gate, x in [+37, +90], z in [+20, +45])
  const notchHouses = [
    // West-Mid Pingjiang Rd houses (backing right up to West track wall x=-76)
    [-85.5, -64, 14, 8.8, 5.8, Math.PI / 2],
    [-85.5, -45, 15, 8.8, 6.0, Math.PI / 2],
    [-85.5, -26, 15, 8.8, 5.8, Math.PI / 2],
    [-85.5, -7,  15, 8.8, 6.0, Math.PI / 2],
    [-85.5, 8,   11, 8.5, 5.6, 0],
    // SE Ganjiang Rd frontage commercial/heritage block
    [48.0, 24.5, 22, 9.2, 6.2, 0],
    [75.0, 24.5, 24, 9.2, 6.0, 0],
    [50.0, 40.0, 24, 9.6, 6.4, 0],
    [77.0, 40.0, 22, 9.6, 6.2, 0],
  ];
  const nBodyInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 1, 1)), oldBodyMat, notchHouses.length);
  const nRoofInst = new THREE.InstancedMesh(gableRoofGeo, roofMat, notchHouses.length);
  notchHouses.forEach(([hx, hz, hw, hd, hh, hry], idx) => {
    dummy.position.set(hx, hh * 0.5, hz);
    dummy.rotation.set(0, hry, 0);
    dummy.scale.set(hw, hh, hd);
    dummy.updateMatrix();
    nBodyInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(hx, hh, hz);
    dummy.rotation.set(0, hry, 0);
    dummy.scale.set(hw, 2.3, hd);
    dummy.updateMatrix();
    nRoofInst.setMatrixAt(idx, dummy.matrix);
  });
  nBodyInst.instanceMatrix.needsUpdate = true;
  nRoofInst.instanceMatrix.needsUpdate = true;
  modernParent.add(nBodyInst, nRoofInst);

  // 5. Botanical Crossed Alpha-Cutout Card Perimeter & Canal-Side Trees
  const treePositions = [];
  // Ganjiang Canal embankment trees (south side of Ganjiang Rd)
  for (let gx = -92; gx <= 96; gx += 16) {
    treePositions.push([gx, 65.0, 0.88 + ((Math.abs(gx) % 3) * 0.1), gx * 0.3, false]);
    treePositions.push([gx + 8, 77.2, 0.90 + ((Math.abs(gx) % 2) * 0.12), gx * 0.5, false]);
  }
  // Pingjiang Canal willow/camphor trees
  for (let pz = -92; pz <= 52; pz += 18) {
    treePositions.push([-102.2, pz, 0.86, pz * 0.4, false]);
  }
  // Outer ring trees
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const rad = 128 + (i % 3) * 12;
    const tx = Math.cos(ang) * rad;
    const tz = -18 + Math.sin(ang) * rad;
    if (tx > -104 && tx < 100 && tz > -110 && tz < 86) continue;
    treePositions.push([tx, tz, 0.98 + (i % 3) * 0.22, i * 1.1, i % 4 === 0]);
  }

  const trunkGeo = withUv1(new THREE.CylinderGeometry(0.20, 0.30, 3.2, 6));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const cardGeo = new THREE.PlaneGeometry(5.0, 4.4);
  const cardMat = new THREE.MeshStandardMaterial({
    map: getFoliageCardTexture(),
    alphaTest: 0.32,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.86,
    envMapIntensity: 0.35,
  });
  const cardInst = new THREE.InstancedMesh(cardGeo, cardMat, treePositions.length * 3);
  const colGreen = new THREE.Color(0x9fb886);
  const colGold = new THREE.Color(0xdcb448);

  let cIdx = 0;
  treePositions.forEach(([tx, tz, sc, ry, isGold], idx) => {
    dummy.position.set(tx, 1.6 * sc, tz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const col = isGold ? colGold : colGreen;
    for (let k = 0; k < 3; k++) {
      dummy.position.set(tx, (4.3 + (k === 2 ? 0.75 : 0)) * sc, tz);
      dummy.rotation.set((k - 1) * 0.14, ry + k * (Math.PI / 3), 0);
      dummy.scale.set(sc * (k === 2 ? 0.85 : 1.05), sc * 0.95, sc);
      dummy.updateMatrix();
      cardInst.setMatrixAt(cIdx, dummy.matrix);
      cardInst.setColorAt(cIdx, col);
      cIdx++;
    }
  });
  if (cardInst.instanceColor) cardInst.instanceColor.needsUpdate = true;
  sharedParent.add(trunkInst, cardInst);
}

function buildPanchiWater(parent) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 9.48, Math.PI, Math.PI * 2, false);
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape, 32);
  geom.rotateX(-Math.PI / 2);

  const bedMat = new THREE.MeshStandardMaterial({ color: 0x142c2a, roughness: 0.92 });
  const bedMesh = new THREE.Mesh(geom.clone(), bedMat);
  bedMesh.position.set(0, 0.032, 14.5);
  bedMesh.receiveShadow = true;
  parent.add(bedMesh);

  const waterUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x164c4a) },
    uShallowColor: { value: new THREE.Color(0x368076) },
    uSkyColor: { value: new THREE.Color(0xa6d0e8) },
  };

  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUvLocal;
      void main() {
        vUvLocal = position.xz;
        vec3 pos = position;
        pos.y += sin(pos.x * 1.6 + uTime * 2.0) * 0.012 + cos(pos.z * 1.9 - uTime * 1.7) * 0.012;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      varying vec3 vWorldPos;
      varying vec2 vUvLocal;
      void main() {
        float dist = length(vUvLocal);
        float edge = smoothstep(4.5, 9.45, dist);
        float rimAO = smoothstep(8.7, 9.5, dist) * 0.35;
        float w1 = sin(vUvLocal.x * 1.55 + vUvLocal.y * 1.05 + uTime * 1.35);
        float w2 = cos(vUvLocal.x * 2.35 - vUvLocal.y * 1.95 - uTime * 1.10);
        float w3 = sin(dist * 3.1 - uTime * 1.65) * 0.45;
        float caustic = pow(clamp(0.5 + 0.5 * sin(vUvLocal.x * 3.2 + w2 * 1.4 - uTime * 1.2), 0.0, 1.0), 4.0) * 0.09;
        vec3 n = normalize(vec3((w1 + w2 * 0.7 + w3) * 0.052, 1.0, (w2 - w1 * 0.6 + w3) * 0.052));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        vec3 waterCol = mix(uDeepColor, uShallowColor, edge * 0.62) + vec3(caustic * 0.4, caustic * 0.85, caustic * 0.75);
        vec3 col = mix(waterCol, uSkyColor, clamp(fresnel * 0.68 + 0.14, 0.0, 0.84));
        col *= (1.0 - rimAO);
        gl_FragColor = vec4(col, 0.78);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(geom, waterMat);
  waterMesh.position.set(0, 0.095, 14.5);
  parent.add(waterMesh);

  const floatGeo = new THREE.CircleGeometry(0.11, 5);
  floatGeo.rotateX(-Math.PI / 2);
  const floatInst = new THREE.InstancedMesh(floatGeo, new THREE.MeshStandardMaterial({ color: 0xdfa822, roughness: 0.75 }), 16);
  const floatData = [];
  for (let i = 0; i < 16; i++) {
    const ang = 0.25 + ((i * 0.41) % (Math.PI - 0.5));
    const rad = 2.6 + (i % 5) * 1.35;
    floatData.push({ bx: Math.cos(ang) * rad, bz: 14.5 + Math.sin(ang) * rad, phase: i * 0.7 });
  }
  parent.add(floatInst);

  const koiGeo = new THREE.ConeGeometry(0.08, 0.38, 6);
  koiGeo.rotateX(Math.PI / 2);
  const koiInst = new THREE.InstancedMesh(koiGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }), 6);
  const koiColors = [0xe85a2a, 0xf2f0eb, 0xe89a28, 0xd93b26, 0xf0c248, 0xe66530];
  const kois = [];
  for (let i = 0; i < 6; i++) {
    koiInst.setColorAt(i, new THREE.Color(koiColors[i]));
    kois.push({
      angle0: 0.35 + (i / 6) * (Math.PI - 0.7),
      radius: 3.2 + (i % 3) * 1.7,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + i * 0.02),
    });
  }
  if (koiInst.instanceColor) koiInst.instanceColor.needsUpdate = true;
  parent.add(koiInst);

  const dummy = new THREE.Object3D();
  const lilyGeo = new THREE.CircleGeometry(0.32, 10, 0.25, Math.PI * 1.85);
  lilyGeo.rotateX(-Math.PI / 2);
  const lilyInst = new THREE.InstancedMesh(
    lilyGeo,
    new THREE.MeshStandardMaterial({ color: 0x3b7642, roughness: 0.62 }),
    18
  );
  for (let i = 0; i < 18; i++) {
    const side = i < 9 ? 0.22 + (i / 9) * 1.05 : 1.88 + ((i - 9) / 9) * 1.05;
    const rad = 5.4 + (i % 3) * 1.35;
    dummy.position.set(Math.cos(side) * rad, 0.104, 14.5 + Math.sin(side) * rad);
    dummy.rotation.set(0, i * 1.4, 0);
    dummy.scale.setScalar(0.72 + (i % 3) * 0.22);
    dummy.updateMatrix();
    lilyInst.setMatrixAt(i, dummy.matrix);
  }
  parent.add(lilyInst);

  return {
    update(elapsed, skyHex) {
      waterUniforms.uTime.value = elapsed;
      if (skyHex !== undefined) {
        waterUniforms.uSkyColor.value.setHex(skyHex);
      }
      for (let i = 0; i < floatData.length; i++) {
        const fl = floatData[i];
        dummy.position.set(
          fl.bx + Math.sin(elapsed * 0.35 + fl.phase) * 0.18,
          0.102,
          fl.bz + Math.cos(elapsed * 0.28 + fl.phase) * 0.16
        );
        dummy.rotation.set(0, elapsed * 0.15 + fl.phase, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        floatInst.setMatrixAt(i, dummy.matrix);
      }
      floatInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < kois.length; i++) {
        const k = kois[i];
        const a = 0.25 + ((k.angle0 + elapsed * k.speed * 0.25 + 100) % (Math.PI - 0.5));
        dummy.position.set(Math.cos(a) * k.radius, 0.055 + Math.sin(elapsed * 2 + k.radius) * 0.015, 14.5 + Math.sin(a) * k.radius);
        dummy.rotation.set(0, -a + (k.speed > 0 ? 0 : Math.PI), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        koiInst.setMatrixAt(i, dummy.matrix);
      }
      koiInst.instanceMatrix.needsUpdate = true;
    },
  };
}

function addCurbedGardenBeds(parent, bedCoords, grassMat, curbMat) {
  const dummy = new THREE.Object3D();
  const curbInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 0.18, 1)), curbMat, bedCoords.length);
  const turfInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 0.21, 1)), grassMat, bedCoords.length);
  curbInst.receiveShadow = true;
  turfInst.receiveShadow = true;

  bedCoords.forEach(([bx, bz, bw, bd], i) => {
    dummy.position.set(bx, 0.06, bz);
    dummy.scale.set(bw + 0.32, 1, bd + 0.32);
    dummy.updateMatrix();
    curbInst.setMatrixAt(i, dummy.matrix);

    dummy.scale.set(bw, 1, bd);
    dummy.updateMatrix();
    turfInst.setMatrixAt(i, dummy.matrix);
  });
  parent.add(curbInst, turfInst);
}

export function createGroundSystem(scene) {
  const sharedGroup = new THREE.Group();
  const ancientGround = new THREE.Group();
  const modernGround = new THREE.Group();
  scene.add(sharedGroup, ancientGround, modernGround);

  buildSuzhouPerimeterWalls(sharedGroup, modernGround, ancientGround);
  buildDistantSuzhouBackdrop(sharedGroup, modernGround);
  const water = buildPanchiWater(sharedGroup);

  const curbMat = createPhotographicPbrMaterial('stone', {
    color: 0x999790,
    repeatX: 4,
    repeatY: 1,
    roughness: 0.82,
  });

  const lawnMat = createPhotographicPbrMaterial('grass', {
    color: 0xb0be8f,
    repeatX: 4,
    repeatY: 4,
    roughness: 0.92,
    normalScale: 0.65,
  });

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3a2b, roughness: 0.94 });

  // Stone/Soil Planters under Bamboo Clumps
  addCurbedGardenBeds(
    sharedGroup,
    [[-22.0, -5.0, 1.7, 1.7], [22.0, -5.0, 1.7, 1.7], [-22.0, -29.0, 1.7, 1.7], [22.0, -29.0, 1.7, 1.7], [-18.5, 22.0, 1.7, 1.7], [18.5, 22.0, 1.7, 1.7]],
    soilMat,
    curbMat
  );

  // Shared Bluestone Central Axis Walkway (South Gate -> Panchi -> Dacheng Hall -> North Plaza)
  const axisMat = createPhotographicPbrMaterial('slate', {
    color: 0x82888d,
    repeatX: 3,
    repeatY: 44,
    roughness: 0.78,
    normalScale: 0.75,
  });
  const axisWalkway = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 148)), axisMat);
  axisWalkway.rotation.x = -Math.PI / 2;
  axisWalkway.position.set(0, 0.02, -21);
  axisWalkway.receiveShadow = true;
  sharedGroup.add(axisWalkway);

  // === ANCIENT ERA GROUND ===
  const ancientPavingMat = createPhotographicPbrMaterial('paving', {
    color: 0xa4a9ac,
    repeatX: 44,
    repeatY: 42,
    roughness: 0.86,
    normalScale: 0.80,
  });
  const ancientBase = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(192, 168)), ancientPavingMat);
  ancientBase.rotation.x = -Math.PI / 2;
  ancientBase.position.set(-2, 0, -20);
  ancientBase.receiveShadow = true;
  ancientGround.add(ancientBase);

  addCurbedGardenBeds(
    ancientGround,
    [[-38, -15, 14, 34], [38, -15, 14, 34], [-28, -48, 22, 18], [28, -48, 22, 18], [-64, -40, 38, 52]],
    lawnMat,
    curbMat
  );

  // === MODERN ERA GROUND (Real Stepped Polygon Footprint Matching Esri Zoom-19!) ===
  const modernGraniteMat = createPhotographicPbrMaterial('paving', {
    color: 0xcbc7bf,
    repeatX: 42,
    repeatY: 32,
    roughness: 0.82,
    normalScale: 0.60,
  });
  // Main North+Central+East Campus Slab (x in [-76, +92], z in [-104, +16])
  const modernBaseMain = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(168, 120)), modernGraniteMat);
  modernBaseMain.rotation.x = -Math.PI / 2;
  modernBaseMain.position.set(8.0, 0, -44.0);
  modernBaseMain.receiveShadow = true;

  // NW Corner Extension Slab (x in [-84, -76], z in [-104, -78])
  const modernBaseNW = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(8, 26)), modernGraniteMat);
  modernBaseNW.rotation.x = -Math.PI / 2;
  modernBaseNW.position.set(-80.0, 0, -91.0);
  modernBaseNW.receiveShadow = true;

  // South-West + South-Center Slab (Changyuan Xuezhai West+East Courts + Lingxing Plaza, x in [-94, +34], z in [+16, +48])
  const modernBaseSW = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(128, 32)), modernGraniteMat);
  modernBaseSW.rotation.x = -Math.PI / 2;
  modernBaseSW.position.set(-30.0, 0, 32.0);
  modernBaseSW.receiveShadow = true;

  modernGround.add(modernBaseMain, modernBaseNW, modernBaseSW);

  // Modern South Gate Exterior Pickup Apron & Ganjiang East Rd Northbound (z = 48.2 .. 65.8)
  const pickupApron = new THREE.Mesh(
    new THREE.PlaneGeometry(208, 17.6),
    new THREE.MeshStandardMaterial({ map: createPickupApronTexture(), roughness: 0.84 })
  );
  pickupApron.rotation.x = -Math.PI / 2;
  pickupApron.position.set(0, 0.015, 57.0);
  pickupApron.receiveShadow = true;
  modernGround.add(pickupApron);

  // Lingxing Plaza ceremonial emblem ring (between South Gate & Panchi)
  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 0.75 })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.028, 35.5);
  plazaRing.receiveShadow = true;
  modernGround.add(plazaRing);

  // Authentic Suzhou Courtyard Lawns:
  // 1) Symmetric formal lawns flanking Central Axis between Panchi & Dacheng Yuetai
  // 2) Changyuan East Court central landscaped patio (between South Pavilion & North Wing)
  // 3) Four East-Wing multi-courtyard gardens (between the 5 parallel Suzhou teaching rows!)
  addCurbedGardenBeds(
    modernGround,
    [
      [-11.5, 4.5, 11.5, 13.0],
      [11.5, 4.5, 11.5, 13.0],
      [-34.0, 30.2, 20.0, 5.2],
      [-69.5, 31.5, 16.0, 4.2],
      [63.5, -4.0, 28.0, 7.2],
      [63.5, -27.5, 28.0, 8.2],
      [62.0, -52.5, 32.0, 9.5],
      [62.0, -79.5, 34.0, 11.5],
    ],
    lawnMat,
    curbMat
  );

  // East Gate connector path (x=24, z=48 -> north along East Ginkgo Avenue)
  const eastGatePath = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(5.2, 92)), axisMat);
  eastGatePath.rotation.x = -Math.PI / 2;
  eastGatePath.position.set(24.5, 0.022, 2.0);
  eastGatePath.receiveShadow = true;
  modernGround.add(eastGatePath);

  // 05. Authentic 52m Heritage-Controlled North Ceremonial Plaza behind Dacheng Hall (44m x 39m)
  const northPlazaMat = new THREE.MeshStandardMaterial({ map: createNorthPlazaTexture(), roughness: 0.80 });
  const northPlaza = new THREE.Mesh(new THREE.PlaneGeometry(44, 39), northPlazaMat);
  northPlaza.rotation.x = -Math.PI / 2;
  northPlaza.position.set(0.0, 0.024, -65.5);
  northPlaza.receiveShadow = true;
  modernGround.add(northPlaza);

  // 08. Authentic West Sports Field (200m Red Oval Track + 4 Regulation Basketball Courts, 44m x 90m)
  // Positioned immediately West of Dacheng Hall (center x = -46.5, z = -34.0 -> x in [-68.5, -24.5], z in [-79.0, +11.0])
  const sportsMat = new THREE.MeshStandardMaterial({ map: createSportsFieldTexture(), roughness: 0.86 });
  const sportsField = new THREE.Mesh(new THREE.PlaneGeometry(44, 90), sportsMat);
  sportsField.rotation.x = -Math.PI / 2;
  sportsField.position.set(-46.5, 0.025, -34.0);
  sportsField.receiveShadow = true;
  modernGround.add(sportsField);

  const pickupMat = pickupApron.material;

  return {
    ancientGround,
    modernGround,
    water,
    setEra(era) {
      ancientGround.visible = era === 'ancient';
      modernGround.visible = era === 'modern';
    },
    setGroundWetness(wetness = 0, isSnow = false) {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      axisMat.roughness = THREE.MathUtils.lerp(0.78, 0.36, w);
      ancientPavingMat.roughness = THREE.MathUtils.lerp(0.86, 0.40, w);
      modernGraniteMat.roughness = THREE.MathUtils.lerp(0.82, 0.38, w);
      pickupMat.roughness = THREE.MathUtils.lerp(0.84, 0.36, w);
      sportsMat.roughness = THREE.MathUtils.lerp(0.86, 0.46, w);
      northPlazaMat.roughness = THREE.MathUtils.lerp(0.80, 0.42, w);

      modernGraniteMat.color.setHex(isSnow ? 0xe5eaf0 : 0xcbc7bf);
      ancientPavingMat.color.setHex(isSnow ? 0xd8dfe6 : 0xa4a9ac);
      lawnMat.color.setHex(isSnow ? 0xdde5eb : 0xb0be8f);
    },
  };
}
