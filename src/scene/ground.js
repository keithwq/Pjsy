import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
 * Builds a single hollow "picture-frame" BufferGeometry covering [-310, 310] x [-326, 294]
 * with the campus core [-74, 90] x [-102, 14] cut out (100% covered in BOTH eras!).
 * Uses exact world-aligned UVs matching PlaneGeometry(620, 620) at (0, -0.08, -16) -> zero visual diff & zero hidden overdraw!
 */
function createHollowEarthGeometry() {
  const X0 = -310, X1 = 310, Z0 = -326, Z1 = 294;
  const HX0 = -74, HX1 = 90, HZ0 = -102, HZ1 = 14;
  const strips = [
    [X0, X1, Z0, HZ0],   // North
    [X0, X1, HZ1, Z1],   // South
    [X0, HX0, HZ0, HZ1], // West
    [HX1, X1, HZ0, HZ1], // East
  ];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;
  for (const [x0, x1, z0, z1] of strips) {
    const u0 = (x0 - X0) / 620;
    const u1 = (x1 - X0) / 620;
    const vTop = (Z1 - z0) / 620;
    const vBot = (Z1 - z1) / 620;
    const pts = [
      [x0, -0.08, z0, u0, vTop],
      [x1, -0.08, z0, u1, vTop],
      [x0, -0.08, z1, u0, vBot],
      [x1, -0.08, z1, u1, vBot],
    ];
    for (const [px, py, pz, u, v] of pts) {
      positions.push(px, py, pz);
      normals.push(0, 1, 0);
      uvs.push(u, v);
    }
    // CCW winding when viewed from +Y
    indices.push(vOff, vOff + 2, vOff + 1, vOff + 2, vOff + 3, vOff + 1);
    vOff += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function freezeStaticGroup(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) {
      o.matrixAutoUpdate = false;
      if (o.isInstancedMesh && typeof o.computeBoundingSphere === 'function') {
        o.computeBoundingSphere();
      }
    }
  });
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
  const wallMatModern = createPhotographicPbrMaterial('plaster', {
    color: 0xf1ece3,
    repeatX: 1,
    repeatY: 1,
    roughness: 0.89,
    normalScale: 0.45,
  });
  const wallMatAncient = createPhotographicPbrMaterial('plaster', {
    color: 0xe6d6bc,
    repeatX: 1,
    repeatY: 1,
    roughness: 0.90,
    normalScale: 0.50,
  });
  const baseMat = createPhotographicPbrMaterial('stone', {
    color: 0x72726d,
    repeatX: 1,
    repeatY: 1,
    roughness: 0.85,
  });
  const tileMat = createPhotographicPbrMaterial('roof_tile', {
    color: 0x9aa4b2,
    repeatX: 1,
    repeatY: 1,
    roughness: 0.76,
    normalScale: 0.90,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x242930,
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

  function makeTransformedRoof(len, x, y, z, rotY) {
    const geo = createGableRoofGeometry();
    const uv = geo.attributes.uv;
    const uScale = Math.max(0.5, len / 3.4);
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uScale, uv.getY(i));
    }
    uv.needsUpdate = true;
    withUv1(geo);
    geo.scale(len / 1.04, 0.28, 0.66 / 1.12);
    if (rotY) geo.rotateY(rotY);
    geo.translate(x, y, z);
    return geo;
  }

  const wallOccluders = { modern: [], ancient: [] };

  // Merge all solid Suzhou perimeter wall segments per era with world-scaled UVs (0 stretching, 0 corner Z-fighting!)
  // + Corner Horse-Head Piers (角柱压顶) & Periodic Pilasters (壁柱) in 3 InstancedMeshes (~7 DCs total per era)
  function addCraftedSolidWalls(parent, segments, corners, wallMat, occluderBucket) {
    const plinthGeos = [];
    const bodyGeos = [];
    const copingGeos = [];
    const ridgeGeos = [];
    const pilasterCoords = [];

    for (const [x, z, len, rotY] of segments) {
      const uvW = Math.max(0.8, len / 4.5);

      const pGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 0.42, 0.52), uvW, 0.45);
      if (rotY) pGeo.rotateY(rotY);
      pGeo.translate(x, 0.21, z);
      plinthGeos.push(pGeo);

      const bGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 2.04, 0.36), uvW, 1.0);
      if (rotY) bGeo.rotateY(rotY);
      bGeo.translate(x, 1.44, z);
      bodyGeos.push(bGeo);

      // Slightly inset coping & ridge so they terminate cleanly inside the corner piers without Z-fighting
      const copeLen = Math.max(1.0, len - 0.36);
      copingGeos.push(makeTransformedRoof(copeLen, x, 2.46, z, rotY));

      const rGeo = scaleBoxUvs(new THREE.BoxGeometry(copeLen, 0.09, 0.11), Math.max(0.5, copeLen / 3.4), 0.3);
      if (rotY) rGeo.rotateY(rotY);
      rGeo.translate(x, 2.77, z);
      ridgeGeos.push(rGeo);

      // Periodic Suzhou wall pilasters every ~15m along long wall spans (skip near ends)
      if (len >= 22) {
        const bays = Math.max(2, Math.round(len / 15.0));
        const dx = Math.cos(rotY);
        const dz = -Math.sin(rotY);
        for (let i = 1; i < bays; i++) {
          const offset = -len * 0.5 + (i / bays) * len;
          pilasterCoords.push([x + dx * offset, z + dz * offset, false]);
        }
      }
    }

    for (const [cx, cz] of corners) {
      pilasterCoords.push([cx, cz, true]);
    }

    const plinthMesh = new THREE.Mesh(mergeGeometries(plinthGeos, false), baseMat);
    plinthMesh.receiveShadow = true;
    plinthGeos.forEach((g) => g.dispose());

    const bodyMesh = new THREE.Mesh(mergeGeometries(bodyGeos, false), wallMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyGeos.forEach((g) => g.dispose());

    const copingMesh = new THREE.Mesh(mergeGeometries(copingGeos, false), tileMat);
    copingMesh.castShadow = true;
    copingMesh.receiveShadow = true;
    copingGeos.forEach((g) => g.dispose());

    const ridgeMesh = new THREE.Mesh(mergeGeometries(ridgeGeos, false), tileMat);
    ridgeMesh.castShadow = true;
    ridgeGeos.forEach((g) => g.dispose());

    parent.add(plinthMesh, bodyMesh, copingMesh, ridgeMesh);
    occluderBucket.push(bodyMesh);

    if (pilasterCoords.length > 0) {
      const dummy = new THREE.Object3D();
      const pierBaseInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 0.46, 1), 0.5, 0.4), baseMat, pilasterCoords.length);
      const pierBodyInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 1, 1), 0.5, 1.0), wallMat, pilasterCoords.length);
      const pierCapInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 0.16, 1), 0.6, 0.4), tileMat, pilasterCoords.length);
      pierBaseInst.receiveShadow = true;
      pierBodyInst.castShadow = true;
      pierBodyInst.receiveShadow = true;
      pierCapInst.castShadow = true;

      pilasterCoords.forEach(([px, pz, isCorner], i) => {
        const w = isCorner ? 0.64 : 0.48;
        const h = isCorner ? 2.42 : 2.18;
        const capW = isCorner ? 0.88 : 0.70;

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(px, 0.23, pz);
        dummy.scale.set(w + 0.12, 1, w + 0.12);
        dummy.updateMatrix();
        pierBaseInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.46 + h * 0.5, pz);
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        pierBodyInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.46 + h + 0.08, pz);
        dummy.scale.set(capW, 1, capW);
        dummy.updateMatrix();
        pierCapInst.setMatrixAt(i, dummy.matrix);
      });

      pierBaseInst.instanceMatrix.needsUpdate = true;
      pierBodyInst.instanceMatrix.needsUpdate = true;
      pierCapInst.instanceMatrix.needsUpdate = true;
      parent.add(pierBaseInst, pierBodyInst, pierCapInst);
    }
  }

  // === MODERN ERA AUTHENTIC POLYGON PERIMETER (Open SE 大铁门 Yard to x=+92, z=+48!) ===
  addCraftedSolidWalls(
    modernParent,
    [
      [4.0, -104.0, 176.0, 0],           // North wall x in [-84, +92]
      [92.0, -28.0, 152.0, Math.PI / 2], // Full East wall z in [-104, +48]
      [-94.0, 32.0, 32.0, Math.PI / 2],  // SW wall along Pingjiang Rd
      [-85.0, 16.0, 18.0, 0],            // West-Mid setback south edge
      [-76.0, -31.0, 94.0, Math.PI / 2], // West-Mid wall behind Pingjiang houses
      [-80.0, -78.0, 8.0, 0],            // NW step edge
      [-84.0, -91.0, 26.0, Math.PI / 2], // NW corner wall
      // L-shaped Interior Courtyard Wall (墙) separating North 4F Hall forecourt from Central Garden & East Canopy
      [9.5, -69.5, 10.0, 0],             // L-wall E-W West wing (x in [4.5..14.5], archway at [14.5..18.5]!)
      [30.0, -69.5, 23.0, 0],            // L-wall E-W East wing (x in [18.5..41.5] meeting East rain canopy!)
      [4.5, -74.5, 10.0, Math.PI / 2],   // L-wall N-S North return leg (x=4.5, z in [-79.5..-69.5])
    ],
    [
      [-84.0, -104.0],
      [92.0, -104.0],
      [92.0, 48.0],
      [-94.0, 48.0],
      [-94.0, 16.0],
      [-76.0, 16.0],
      [-76.0, -78.0],
      [-84.0, -78.0],
      [4.5, -69.5],
      [4.5, -79.5],
      [14.5, -69.5],
      [18.5, -69.5],
      [41.5, -69.5],
    ],
    wallMatModern,
    wallOccluders.modern
  );

  // Batch ALL 3 Modern South Ganjiang Rd Frontage Fence wings into 7 Draw Calls total
  // Features granite plinth, white plaster low wall, bluestone coping slab, wrought-iron picket bars & Suzhou capped piers
  function addModernFenceWings(wings) {
    const plinthGeos = [];
    const lowWallGeos = [];
    const beamGeos = [];
    const pierTransforms = [];
    const barTransforms = [];

    for (const [xStart, xEnd] of wings) {
      const len = Math.abs(xEnd - xStart);
      const cx = (xStart + xEnd) * 0.5;
      const uvScale = Math.max(0.5, len / 4.5);

      const pGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 0.36, 0.50), uvScale, 0.4);
      pGeo.translate(cx, 0.18, 48.0);
      plinthGeos.push(pGeo);

      // Bluestone coping slab on top of the low white plaster wall
      const copeGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 0.07, 0.44), uvScale, 0.2);
      copeGeo.translate(cx, 0.945, 48.0);
      plinthGeos.push(copeGeo);

      const lwGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 0.55, 0.36), uvScale, 0.55);
      lwGeo.translate(cx, 0.635, 48.0);
      lowWallGeos.push(lwGeo);

      const tbGeo = new THREE.BoxGeometry(len, 0.06, 0.08);
      tbGeo.translate(cx, 2.18, 48.0);
      const subTopGeo = new THREE.BoxGeometry(len, 0.04, 0.06);
      subTopGeo.translate(cx, 2.02, 48.0);
      const mbGeo = new THREE.BoxGeometry(len, 0.05, 0.07);
      mbGeo.translate(cx, 1.08, 48.0);
      beamGeos.push(tbGeo, subTopGeo, mbGeo);

      // Evenly spaced intermediate piers strictly INSIDE each span (avoiding gate piers & guardhouse window [-15.6..-10.5])
      if (len >= 9.0) {
        const bays = Math.max(2, Math.round(len / 8.5));
        for (let i = 1; i < bays; i++) {
          const px = xStart + (i / bays) * (xEnd - xStart);
          if (px > -15.8 && px < -10.4) continue; // Keep South panoramic window of Guardhouse unobstructed!
          pierTransforms.push(px);
        }
      }

      const barCount = Math.max(10, Math.floor((len - 0.5) / 0.14));
      for (let i = 0; i < barCount; i++) {
        barTransforms.push(cx - len * 0.5 + 0.25 + (i / barCount) * (len - 0.5));
      }
    }

    const plinth = new THREE.Mesh(mergeGeometries(plinthGeos, false), baseMat);
    plinth.receiveShadow = true;
    plinthGeos.forEach((g) => g.dispose());

    const lowWall = new THREE.Mesh(mergeGeometries(lowWallGeos, false), wallMatModern);
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;
    lowWallGeos.forEach((g) => g.dispose());

    const beams = new THREE.Mesh(mergeGeometries(beamGeos, false), railMat);
    beamGeos.forEach((g) => g.dispose());

    const dummy = new THREE.Object3D();
    if (pierTransforms.length > 0) {
      const pierInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(0.46, 2.28, 0.46), 0.5, 1.0), wallMatModern, pierTransforms.length);
      const capInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(0.64, 0.14, 0.64), 0.6, 0.4), tileMat, pierTransforms.length);
      pierTransforms.forEach((wx, i) => {
        dummy.position.set(wx, 1.14, 48.0);
        dummy.updateMatrix();
        pierInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(wx, 2.35, 48.0);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      });
      pierInst.castShadow = true;
      pierInst.receiveShadow = true;
      pierInst.instanceMatrix.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;
      modernParent.add(pierInst, capInst);
    }

    const barInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.028, 1.20, 0.028), railMat, barTransforms.length);
    barTransforms.forEach((wx, i) => {
      dummy.position.set(wx, 1.60, 48.0);
      dummy.updateMatrix();
      barInst.setMatrixAt(i, dummy.matrix);
    });
    barInst.instanceMatrix.needsUpdate = true;

    modernParent.add(plinth, lowWall, beams, barInst);
    wallOccluders.modern.push(lowWall);
  }

  // Modern South Ganjiang Rd Frontage Fence (x in [-94, +92]):
  // West Wing [-94..-10.5] fronts Changyuan Xuezhai; Main Gateways [-10.5..+10.5]; Grand SE Iron Gate 大铁门 [48.0..58.0]
  addModernFenceWings([
    [-94.0, -10.5],
    [10.5, 48.0],
    [58.0, 92.0],
  ]);

  // === ANCIENT ERA (MING JIAJING 1541) AUTHENTIC CONFUCIAN ACADEMY ENCLOSURE (宫墙) ===
  // South Gongqiang aligns at z = 51.5 with 万仞宫墙 ([-9.2..+9.2]), leaving 4.6m 「义路」[-13.8..-9.2] & 「礼门」[+9.2..+13.8] gateways
  // onto open 新学前古街 (z in [52.4..65.5])!
  addCraftedSolidWalls(
    ancientParent,
    [
      [-2.0, -104.0, 192.0, 0],           // North Gongqiang: x in [-98, +94], z = -104
      [94.0, -26.25, 155.5, Math.PI / 2], // East Gongqiang:  x = +94, z in [-104, +51.5]
      [-98.0, -26.25, 155.5, Math.PI / 2],// West Gongqiang:  x = -98, z in [-104, +51.5]
      [-55.9, 51.5, 84.2, 0],             // South-W Gongqiang: x in [-98, -13.8], z = +51.5
      [53.9, 51.5, 80.2, 0],              // South-E Gongqiang: x in [+13.8, +94], z = +51.5
    ],
    [
      [-98.0, -104.0],
      [94.0, -104.0],
      [94.0, 51.5],
      [-98.0, 51.5],
      [-13.8, 51.5], // 「义路」 West Side Gate Pier
      [13.8, 51.5],  // 「礼门」 East Side Gate Pier
    ],
    wallMatAncient,
    wallOccluders.ancient
  );

  return wallOccluders;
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

  const earth = new THREE.Mesh(createHollowEarthGeometry(), earthMat);
  earth.receiveShadow = true;
  earth.renderOrder = 3; // Drawn last among opaques -> hardware Early-Z rejects all pixels covered by buildings & campus ground!
  sharedParent.add(earth);

  // 1. Pingjiang Canal & Pingjiang Pedestrian Street along West Border (x in [-112, -94.5])
  const pjStreet = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(6.8, 260)), streetStoneMat);
  pjStreet.rotation.x = -Math.PI / 2;
  pjStreet.position.set(-98.0, 0.005, -24);
  pjStreet.receiveShadow = true;
  pjStreet.renderOrder = 2;

  const pjWater = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 260), canalWaterMat);
  pjWater.rotation.x = -Math.PI / 2;
  pjWater.position.set(-106.4, -0.02, -24);
  pjWater.renderOrder = 2;

  const pjBankEGeo = withUv1(new THREE.BoxGeometry(0.65, 0.45, 260));
  pjBankEGeo.translate(-101.4, 0.10, -24);
  const pjBankWGeo = withUv1(new THREE.BoxGeometry(0.65, 0.45, 260));
  pjBankWGeo.translate(-111.4, 0.10, -24);
  const pjBanks = new THREE.Mesh(mergeGeometries([pjBankEGeo, pjBankWGeo], false), bankStoneMat);
  pjBankEGeo.dispose();
  pjBankWGeo.dispose();
  sharedParent.add(pjStreet, pjWater, pjBanks);

  // 2. Ganjiang Canal & Southbound Ganjiang East Rd (Modern South Panorama, z in [66, 86])
  const gjWater = new THREE.Mesh(new THREE.PlaneGeometry(340, 10.0), canalWaterMat);
  gjWater.rotation.x = -Math.PI / 2;
  gjWater.position.set(0, -0.02, 71.2);
  gjWater.renderOrder = 2;

  const gjBankNGeo = withUv1(new THREE.BoxGeometry(340, 0.48, 0.70));
  gjBankNGeo.translate(0, 0.12, 66.0);
  const gjBankSGeo = withUv1(new THREE.BoxGeometry(340, 0.48, 0.70));
  gjBankSGeo.translate(0, 0.12, 76.4);
  const yuanqiaoGeo = withUv1(new THREE.BoxGeometry(10.5, 0.42, 13.5));
  yuanqiaoGeo.translate(-98.0, 0.22, 71.2);
  const gjBanksAndBridge = new THREE.Mesh(mergeGeometries([gjBankNGeo, gjBankSGeo, yuanqiaoGeo], false), bankStoneMat);
  gjBankNGeo.dispose();
  gjBankSGeo.dispose();
  yuanqiaoGeo.dispose();

  const gjRoadS = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 11.5),
    new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.84 })
  );
  gjRoadS.rotation.x = -Math.PI / 2;
  gjRoadS.position.set(0, 0.006, 82.4);
  gjRoadS.receiveShadow = true;
  gjRoadS.renderOrder = 2;

  modernParent.add(gjWater, gjBanksAndBridge, gjRoadS);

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

  // 4. Modern-Era Embedded Historic District Buildings in the West-Mid Exterior Notch
  //    (Pingjiang Rd East shops/houses beside the West track, x in [-93, -78], z in [-74, +12]; SE corner is open 大铁门 yard!)
  const notchHouses = [
    // West-Mid Pingjiang Rd houses (backing right up to West track wall x=-76)
    [-85.5, -64, 14, 8.8, 5.8, Math.PI / 2],
    [-85.5, -45, 15, 8.8, 6.0, Math.PI / 2],
    [-85.5, -26, 15, 8.8, 5.8, Math.PI / 2],
    [-85.5, -7,  15, 8.8, 6.0, Math.PI / 2],
    [-85.5, 8,   11, 8.5, 5.6, 0],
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

  let koiInitDone = false;
  return {
    update(elapsed, skyHex, cameraPos = null) {
      waterUniforms.uTime.value = elapsed;
      if (skyHex !== undefined) {
        waterUniforms.uSkyColor.value.setHex(skyHex);
      }
      // Skip sub-pixel floating leaf & koi matrix uploads when camera is far from Panchi Pond!
      if (koiInitDone && cameraPos && Math.hypot(cameraPos.x, cameraPos.z - 14.5) > 58) {
        return;
      }
      koiInitDone = true;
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

  const perimeterWallOccluders = buildSuzhouPerimeterWalls(sharedGroup, modernGround, ancientGround);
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

  // Stone/Soil Planters under Shared Bamboo Clumps (off West Road x in [-24.3, -20.1]!)
  addCurbedGardenBeds(
    sharedGroup,
    [[-18.5, -5.0, 1.7, 1.7], [22.0, -5.0, 1.7, 1.7], [-18.5, -31.5, 1.7, 1.7], [22.0, -29.0, 1.7, 1.7], [-18.5, 22.0, 1.7, 1.7], [18.5, 22.0, 1.7, 1.7]],
    soilMat,
    curbMat
  );

  // Shared Bluestone Central Axis Walkway (South Gate z=48 -> Panchi -> Dacheng Hall -> North Plaza z=-86)
  const axisMat = createPhotographicPbrMaterial('slate', {
    color: 0x82888d,
    repeatX: 3,
    repeatY: 40,
    roughness: 0.78,
    normalScale: 0.75,
  });
  const axisWalkway = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 134)), axisMat);
  axisWalkway.rotation.x = -Math.PI / 2;
  axisWalkway.position.set(0, 0.02, -19.0);
  axisWalkway.receiveShadow = true;
  axisWalkway.renderOrder = 1;
  sharedGroup.add(axisWalkway);

  // Ancient-only short bluestone extension to 万仞宫墙 (z in [48..52], cleanly absent in Modern pickup apron!)
  const ancientAxisSouth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 4.4)), axisMat);
  ancientAxisSouth.rotation.x = -Math.PI / 2;
  ancientAxisSouth.position.set(0, 0.02, 50.0);
  ancientAxisSouth.receiveShadow = true;
  ancientAxisSouth.renderOrder = 1;
  ancientGround.add(ancientAxisSouth);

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
  ancientBase.renderOrder = 2;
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
  // Merge all 3 Modern Granite Slabs into 1 single Draw Call (preserving exact UV layout!)
  const mMainGeo = withUv1(new THREE.PlaneGeometry(168, 120));
  mMainGeo.rotateX(-Math.PI / 2);
  mMainGeo.translate(8.0, 0, -44.0);
  const mNwGeo = withUv1(new THREE.PlaneGeometry(8, 26));
  mNwGeo.rotateX(-Math.PI / 2);
  mNwGeo.translate(-80.0, 0, -91.0);
  const mSwGeo = withUv1(new THREE.PlaneGeometry(186, 32));
  mSwGeo.rotateX(-Math.PI / 2);
  mSwGeo.translate(-1.0, 0, 32.0);
  const modernBaseMerged = new THREE.Mesh(mergeGeometries([mMainGeo, mNwGeo, mSwGeo], false), modernGraniteMat);
  mMainGeo.dispose();
  mNwGeo.dispose();
  mSwGeo.dispose();
  modernBaseMerged.receiveShadow = true;
  modernBaseMerged.renderOrder = 2;

  modernGround.add(modernBaseMerged);

  // Modern South Gate Exterior Pickup Apron & Ganjiang East Rd Northbound (z = 48.2 .. 65.8)
  const pickupApron = new THREE.Mesh(
    new THREE.PlaneGeometry(208, 17.6),
    new THREE.MeshStandardMaterial({ map: createPickupApronTexture(), roughness: 0.84 })
  );
  pickupApron.rotation.x = -Math.PI / 2;
  pickupApron.position.set(0, 0.015, 57.0);
  pickupApron.receiveShadow = true;
  pickupApron.renderOrder = 1;
  modernGround.add(pickupApron);

  // Lingxing Plaza ceremonial emblem ring (between South Gate & Panchi)
  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 0.75 })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.028, 35.5);
  plazaRing.receiveShadow = true;
  plazaRing.renderOrder = 1;
  modernGround.add(plazaRing);

  // Authentic Suzhou Courtyard Lawns & Sketch-Accurate Gardens:
  // 1) Symmetric formal lawns flanking Central Axis between Panchi & Dacheng Yuetai
  // 2) 大成殿北侧「小花园」 (immediately North of Dacheng Hall!)
  // 3) Changyuan East/West landscaped patios
  // 4) East Wing interleaved「小园 / 小花园」 + 嘉树楼东侧与北侧「小园」 + SE 大铁门绿化岛
  addCurbedGardenBeds(
    modernGround,
    [
      [-11.5, 4.5, 11.5, 13.0],
      [11.5, 4.5, 11.5, 13.0],
      [-9.2, -47.5, 9.2, 13.5],
      [9.2, -47.5, 9.2, 13.5],
      [-34.0, 30.2, 20.0, 5.2],
      [-69.5, 31.5, 16.0, 4.2],
      [76.0, 26.0, 18.0, 11.0],
      // Split East-Wing 小园 & 小花园 flanking Runde Hall & Bldg 11 entrance walks!
      [52.5, -31.8, 9.5, 5.2],
      [69.5, -31.8, 9.5, 5.2],
      [51.5, -51.5, 9.2, 5.2],
      [66.8, -51.5, 9.2, 5.2],
      [79.5, -78.0, 15.5, 12.0],
      [57.0, -94.5, 18.0, 10.0],
      [79.5, -94.5, 15.5, 10.0],
    ],
    lawnMat,
    curbMat
  );

  // West Campus Road (道路: N-S between Sports Field & Dacheng Hall, x=-22.2, 100% clear of trees & stairs!)
  const westRoad = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(4.2, 96)), axisMat);
  westRoad.rotation.x = -Math.PI / 2;
  westRoad.position.set(-22.2, 0.021, -30.0);
  westRoad.receiveShadow = true;
  westRoad.renderOrder = 1;
  modernGround.add(westRoad);

  // Broad East Ginkgo Avenue (银杏大道: x=34.0) linked directly into SE Grand Iron Gate (铁门 x=53) entry apron
  const ginkgoAvenue = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(6.8, 104)), axisMat);
  ginkgoAvenue.rotation.x = -Math.PI / 2;
  ginkgoAvenue.position.set(34.0, 0.022, -14.0);
  ginkgoAvenue.receiveShadow = true;
  ginkgoAvenue.renderOrder = 1;
  modernGround.add(ginkgoAvenue);

  const eastGateLink = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(26.0, 7.6)), axisMat);
  eastGateLink.rotation.x = -Math.PI / 2;
  eastGateLink.position.set(43.5, 0.022, 36.0);
  eastGateLink.receiveShadow = true;
  eastGateLink.renderOrder = 1;
  modernGround.add(eastGateLink);

  const eastGatePath = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.6, 46)), axisMat);
  eastGatePath.rotation.x = -Math.PI / 2;
  eastGatePath.position.set(53.0, 0.022, 25.0);
  eastGatePath.receiveShadow = true;
  eastGatePath.renderOrder = 1;
  modernGround.add(eastGatePath);

  // North Courtyard Plaza (cleanly framed between 大成殿北小花园 z=-54.25 and L-shaped Wall z=-69.5!)
  const northPlazaMat = new THREE.MeshStandardMaterial({ map: createNorthPlazaTexture(), roughness: 0.80 });
  const northPlaza = new THREE.Mesh(new THREE.PlaneGeometry(38, 12.6), northPlazaMat);
  northPlaza.rotation.x = -Math.PI / 2;
  northPlaza.position.set(0.0, 0.024, -62.5);
  northPlaza.receiveShadow = true;
  northPlaza.renderOrder = 1;
  modernGround.add(northPlaza);

  // 08. Authentic West Sports Field (200m Red Oval Track + 4 Regulation Basketball Courts, 44m x 90m)
  // Positioned immediately West of Dacheng Hall (center x = -46.5, z = -34.0 -> x in [-68.5, -24.5], z in [-79.0, +11.0])
  const sportsMat = new THREE.MeshStandardMaterial({ map: createSportsFieldTexture(), roughness: 0.86 });
  const sportsField = new THREE.Mesh(new THREE.PlaneGeometry(44, 90), sportsMat);
  sportsField.rotation.x = -Math.PI / 2;
  sportsField.position.set(-46.5, 0.025, -34.0);
  sportsField.receiveShadow = true;
  sportsField.renderOrder = 1;
  modernGround.add(sportsField);

  // Freeze all static ground/wall/backdrop world matrices (0 per-frame CPU matrix updates!)
  freezeStaticGroup(sharedGroup);
  freezeStaticGroup(ancientGround);
  freezeStaticGroup(modernGround);

  for (const list of [perimeterWallOccluders.modern, perimeterWallOccluders.ancient]) {
    for (const m of list) {
      m.updateMatrixWorld(true);
      m.userData.__worldBox = new THREE.Box3().setFromObject(m);
    }
  }

  const pickupMat = pickupApron.material;

  return {
    ancientGround,
    modernGround,
    water,
    getWallOccluders(era = 'modern') {
      return perimeterWallOccluders[era] || [];
    },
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
