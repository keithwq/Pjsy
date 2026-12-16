import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createPhotographicPbrMaterial,
  createScaledCanvas,
  getFoliageCardTexture,
} from '../materials/pbrMaterials.js';

// Local bridge study only. Ground, water and airborne leaves share a
// silhouette and a size reference, not a simulated continuous trajectory.
export const bridgeStudy = import.meta.env.VITE_GINKGO_STUDY === '1'
  && new URLSearchParams(location.search).get('grove') !== 'off';

export function bridgeLeaf() {
  const fan = new THREE.Shape();
  fan.moveTo(-0.003, -0.058);
  fan.lineTo(-0.002, -0.016);
  fan.lineTo(-0.062, 0.018);
  fan.quadraticCurveTo(-0.048, 0.055, -0.012, 0.059);
  fan.lineTo(0.002, 0.035);
  fan.lineTo(0.009, 0.058);
  fan.quadraticCurveTo(0.046, 0.057, 0.062, 0.023);
  fan.lineTo(0.003, -0.016);
  fan.lineTo(0.002, -0.058);
  fan.closePath();
  return new THREE.ShapeGeometry(fan, 4);
}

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

function fillGrainPattern(ctx, w, h, lightColor, darkColor, count = 180) {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d');
  for (let i = 0; i < count; i++) {
    tctx.fillStyle = i % 2 === 0 ? lightColor : darkColor;
    tctx.fillRect((i * 29) & 63, (i * 47) & 63, 2, 2);
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.save();
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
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

  // Subtle granular rubber texture (single tiled pattern instead of 4200 fillRects!)
  fillGrainPattern(ctx, w, h, 'rgba(220, 120, 95, 0.06)', 'rgba(65, 22, 18, 0.06)', 180);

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
  // Clean 54px (~4.4m) center divider gap so center hoops NEVER collide back-to-back!
  const courtW = 128;
  const courtH = 252;
  const gapX = 14;
  const gapY = 54;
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
 * Striped granite ceremonial plaza behind Dacheng Hall
 * Soft, refined Suzhou granite bands (low-frequency anti-aliased tones -> ZERO aerial moire/zebra flicker!)
 */
function createNorthPlazaTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(512, 512);
  ctx.fillStyle = '#c2bdb3';
  ctx.fillRect(0, 0, w, h);

  // Gentle alternating warm/cool Suzhou granite ashlar courses (no harsh high-contrast thin bars!)
  const bandCount = 6;
  const bandH = h / bandCount;
  for (let i = 0; i < bandCount; i++) {
    const y = i * bandH;
    ctx.fillStyle = i % 2 === 0 ? '#c6c1b7' : '#bcb7ad';
    ctx.fillRect(0, y, w, bandH);
    ctx.fillStyle = 'rgba(116, 112, 105, 0.14)';
    ctx.fillRect(0, y, w, 3);
  }

  // Subtle flagstone joint grid
  ctx.strokeStyle = 'rgba(85, 82, 76, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Subtle natural stone grain (single tiled pattern instead of 2400 fillRects!)
  fillGrainPattern(ctx, w, h, 'rgba(255,255,255,0.04)', 'rgba(60,56,48,0.04)', 160);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
    ctx.fillStyle = 'rgba(28, 86, 108, 0.34)';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#f8f6f0';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x, y, bw, bh);
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18, 34, 46, 0.65)';
    ctx.fillText(label, x + bw / 2 + 1, y + bh / 2 + 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + bw / 2, y + bh / 2 + 6);
  };
  drawBay(290, 20, 175, 96, '非机动车护学停放区');
  drawBay(562, 20, 108, 96, '非机动车护学区');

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

  // School main gate zebra crosswalk (x ~ 0) & East Grand Iron Gate / Wicket entry crosswalk (x ~ 39.5 -> px ~ 706)
  ctx.fillStyle = 'rgba(244, 243, 238, 0.85)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(466 + i * 12, 152, 6, 92);
  }
  // Open curb apron & crosswalk in front of Grand Iron Gate & E-Bike Side Wicket Gate (x in [33.5..47.0] -> px in [677..743])
  ctx.fillStyle = 'rgba(220, 218, 212, 0.58)';
  ctx.fillRect(676, 10, 68, 124);
  // Subtle green-teal non-motorized entry strip directly into the Side Wicket Gate (便门 x ~ 45.1 -> px ~ 734)
  ctx.fillStyle = 'rgba(42, 138, 118, 0.34)';
  ctx.fillRect(726, 6, 16, 128);
  ctx.fillStyle = 'rgba(244, 243, 238, 0.82)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(682 + i * 12, 152, 6, 92);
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
    geo.scale(len / 1.04, 0.34, 0.78 / 1.12);
    if (rotY) geo.rotateY(rotY);
    geo.translate(x, y, z);
    return geo;
  }

  const wallOccluders = { modern: [], ancient: [] };

  // Merge all solid Suzhou perimeter wall segments per era with world-scaled UVs (0 stretching, 0 corner Z-fighting!)
  // Stately 3.68m Suzhou white-plaster compound walls (0.50m plinth + 2.80m white plaster + 0.38m dark-tile coping/ridge)
  // + Corner Horse-Head Piers (角柱压顶) & Periodic Pilasters (壁柱) in 3 InstancedMeshes (~7 DCs total per era)
  function addCraftedSolidWalls(parent, segments, corners, wallMat, occluderBucket) {
    const plinthGeos = [];
    const bodyGeos = [];
    const copingGeos = [];
    const ridgeGeos = [];
    const pilasterCoords = [];

    for (const [x, z, len, rotY] of segments) {
      const uvW = Math.max(0.8, len / 4.5);

      const pGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 0.50, 0.56), uvW, 0.45);
      if (rotY) pGeo.rotateY(rotY);
      pGeo.translate(x, 0.25, z);
      plinthGeos.push(pGeo);

      const bGeo = scaleBoxUvs(new THREE.BoxGeometry(len, 2.80, 0.40), uvW, 1.35);
      if (rotY) bGeo.rotateY(rotY);
      bGeo.translate(x, 1.90, z);
      bodyGeos.push(bGeo);

      // Slightly inset coping & ridge so they terminate cleanly inside the corner piers without Z-fighting
      const copeLen = Math.max(1.0, len - 0.42);
      copingGeos.push(makeTransformedRoof(copeLen, x, 3.30, z, rotY));

      const rGeo = scaleBoxUvs(new THREE.BoxGeometry(copeLen, 0.10, 0.13), Math.max(0.5, copeLen / 3.4), 0.3);
      if (rotY) rGeo.rotateY(rotY);
      rGeo.translate(x, 3.68, z);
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
      const pierBaseInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 0.52, 1), 0.5, 0.45), baseMat, pilasterCoords.length);
      const pierBodyInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 1, 1), 0.5, 1.35), wallMat, pilasterCoords.length);
      const pierCapInst = new THREE.InstancedMesh(scaleBoxUvs(new THREE.BoxGeometry(1, 0.18, 1), 0.6, 0.4), tileMat, pilasterCoords.length);
      pierBaseInst.receiveShadow = true;
      pierBodyInst.castShadow = true;
      pierBodyInst.receiveShadow = true;
      pierCapInst.castShadow = true;

      pilasterCoords.forEach(([px, pz, isCorner], i) => {
        const w = isCorner ? 0.72 : 0.54;
        const h = isCorner ? 3.16 : 2.94;
        const capW = isCorner ? 0.98 : 0.78;

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(px, 0.26, pz);
        dummy.scale.set(w + 0.12, 1, w + 0.12);
        dummy.updateMatrix();
        pierBaseInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.52 + h * 0.5, pz);
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        pierBodyInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.52 + h + 0.09, pz);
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

  // === MODERN ERA AUTHENTIC SUZHOU SOLID WHITE-PLASTER DARK-TILE PERIMETER WALLS (全线纯白墙黛瓦实心围墙) ===
  // Matches Esri aerial & user sketch 1:1:
  // - South frontage along Ganjiang East Rd (z=48.0): solid white wall [-94..-10.84], stele gateways [-10.8..+10.8],
  //   solid white wall [+10.84..+32.84], Grand Iron Gate + E-Bike Side Wicket Gate [+33.0..+47.0]!
  // - SE Corner East of Side Wicket Gate (x in [47..92], z in [14..48]) is OUTSIDE school (leased-out Ganjiang street shops!),
  //   so the school's solid white perimeter wall steps North from (47.0, 48.0) -> (47.0, 14.0) -> (92.0, 14.0)!
  addCraftedSolidWalls(
    modernParent,
    [
      [4.0, -104.0, 176.0, 0],           // North wall x in [-84, +92]
      [92.0, -45.0, 118.0, Math.PI / 2], // East wall z in [-104, +14] (stops at SE leased-out setback!)
      [69.5, 14.0, 45.0, 0],             // SE setback North wall x in [+47, +92], z = +14 (south of Library)
      [47.0, 31.0, 34.0, Math.PI / 2],   // SE setback West wall x = +47, z in [+14, +48] (meets East pier of 便门!)
      [-94.0, 32.0, 32.0, Math.PI / 2],  // SW wall along Pingjiang Rd
      [-85.0, 16.0, 18.0, 0],            // West-Mid setback south edge
      [-76.0, -31.0, 94.0, Math.PI / 2], // West-Mid wall behind Pingjiang houses
      [-80.0, -78.0, 8.0, 0],            // NW step edge
      [-84.0, -91.0, 26.0, Math.PI / 2], // NW corner wall
      // South Ganjiang East Rd Solid Suzhou White-Plaster Dark-Tile Perimeter Walls (z = 48.0)
      [-52.42, 48.0, 83.16, 0],          // South-West solid wall x in [-94.0, -10.84]
      [21.84, 48.0, 22.00, 0],           // South-Mid solid wall x in [+10.84, +32.84] (between Stele & Grand Iron Gate)
    ],
    [
      [-84.0, -104.0],
      [92.0, -104.0],
      [92.0, 14.0],
      [47.0, 14.0],
      [-94.0, 48.0],
      [-94.0, 16.0],
      [-76.0, 16.0],
      [-76.0, -78.0],
      [-84.0, -78.0],
    ],
    wallMatModern,
    wallOccluders.modern
  );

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

  // Blend only the outside of the existing ground into the current sky. The
  // entire campus and both canals stay opaque. Use the same pass in both eras.
  earthMat.transparent = true;
  earthMat.depthWrite = false;
  earthMat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vEarthOffset;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vEarthOffset = position.xz - vec2(0.0, -16.0);'
    );
    shader.fragmentShader = 'varying vec2 vEarthOffset;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a *= 1.0 - smoothstep(200.0, 257.0, length(vEarthOffset));\n#include <opaque_fragment>'
    );
  };
  const earth = new THREE.Mesh(createHollowEarthGeometry(), earthMat);
  earth.receiveShadow = true;
  earth.renderOrder = -10; // Behind glass, foliage and water in the transparent pass.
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

  // 3. All off-campus buildings/houses removed per user request (keeping canals, roads, trees & living pickup scene clean!)
  const dummy = new THREE.Object3D();

  // 4. Botanical Crossed Alpha-Cutout Card Perimeter & Canal-Side Trees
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
  // Small, uneven silhouettes beyond the walls. Leave gaps between groups,
  // keep the canal views open and reuse the same instance buffers.
  const groves = [
    [-132, -67, 3], [-91, -138, 4], [-59, -147, 2], [-15, -136, 3],
    [12, -148, 2], [71, -143, 4], [123, -98, 3], [141, -35, 2],
    [126, 39, 3], [74, 113, 2], [19, 124, 4], [-66, 113, 3],
  ];
  for (const [x, z, count] of groves) {
    for (let i = 0; i < count; i++) {
      const angle = x * 0.21 + i * 2.4;
      const scale = 0.92 + 0.21 * Math.cos(angle * 1.7);
      treePositions.push([x + Math.cos(angle) * i * 2.9, z + Math.sin(angle) * i * 2.2,
        scale, angle, i === 3]);
    }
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
    // The surrounding terrain is at -0.08 m, below the campus pavement.
    dummy.position.set(tx, 1.6 * sc - 0.10, tz);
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

function buildPanchiWater(parent, scene) {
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

      // Reflect just the near face of panchi_bridge.forma in the pond plane.
      // Local Z starts at the straight bank. The arch springs at water level.
      vec3 bridgeReflection(vec3 water, vec3 viewDir, vec2 ripple) {
        float edgeX = abs(vUvLocal.x) - 1.65;
        float along = vUvLocal.y - 4.85;
        float shoulder = smoothstep(1.30, 1.47, abs(along));
        float cover = 1.0 - smoothstep(-0.12, 0.42, edgeX);
        water *= 1.0 - cover * mix(0.35, 0.52, shoulder);

        // A ray from the mirrored eye must meet the side in front of it.
        // Looking down from the deck or along the span leaves only contact shade.
        float facing = sign(vUvLocal.x) * viewDir.x;
        float weight = smoothstep(0.06, 0.36, facing)
                     * (1.0 - smoothstep(0.68, 0.94, viewDir.y))
                     * (1.0 - smoothstep(13.0, 29.0, distance(cameraPosition, vWorldPos)));
        if (weight <= 0.0 || edgeX <= 0.0) return water;

        float travel = edgeX / max(facing, 0.06);
        vec2 hit = vec2(along, 0.0) + travel * vec2(-viewDir.z, viewDir.y);
        // Keep the join fixed. Let the reflection soften and break up out on the water.
        hit += ripple * min(travel * 0.048, 0.13);
        float blur = 0.035 + min(travel * 0.026, 0.14);
        float crest = 0.215 + 1.52 * cos(min(abs(hit.x), 5.95) * (3.141593 / 11.9));
        float span = 1.0 - smoothstep(4.48, 4.85, abs(hit.x));
        float belowDeck = 1.0 - smoothstep(crest - blur, crest + blur, hit.y);
        float radius = length(hit);
        float solid = smoothstep(1.41 - blur, 1.41 + blur, radius);
        float ring = 1.0 - smoothstep(1.55 - blur, 1.55 + blur, radius);
        vec3 stone = mix(vec3(0.39, 0.35, 0.29), vec3(0.64, 0.59, 0.50), ring);
        stone *= 0.30 + 0.70 * uSkyColor.b;
        float openingShade = 1.0 - 0.45 * smoothstep(0.0, 0.48, travel);
        vec3 reflected = mix(water * openingShade, stone, solid);
        return mix(water, reflected, weight * span * belowDeck * 0.64);
      }

      void main() {
        float dist = length(vUvLocal);
        float edge = smoothstep(4.5, 9.45, dist);
        float bank = min(9.4 - dist, vUvLocal.y - 0.055);
        float rimAO = (1.0 - smoothstep(0.0, 0.72, bank)) * 0.35;
        float w1 = sin(vUvLocal.x * 1.55 + vUvLocal.y * 1.05 + uTime * 1.35);
        float w2 = cos(vUvLocal.x * 2.35 - vUvLocal.y * 1.95 - uTime * 1.10);
        float w3 = sin(dist * 3.1 - uTime * 1.65) * 0.45;
        float caustic = pow(clamp(0.5 + 0.5 * sin(vUvLocal.x * 3.2 + w2 * 1.4 - uTime * 1.2), 0.0, 1.0), 4.0) * 0.09;
        vec3 n = normalize(vec3((w1 + w2 * 0.7 + w3) * 0.052, 1.0, (w2 - w1 * 0.6 + w3) * 0.052));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        vec3 waterCol = mix(uDeepColor, uShallowColor, edge * 0.62) + vec3(caustic * 0.4, caustic * 0.85, caustic * 0.75);
        vec3 col = mix(waterCol, uSkyColor, clamp(fresnel * 0.68 + 0.14, 0.0, 0.84));
        col = bridgeReflection(col, viewDir, vec2(w1 + w3, w2 - w3));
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
  const fanGeo = bridgeStudy ? bridgeLeaf().rotateX(-Math.PI / 2) : null;
  const floatInst = new THREE.InstancedMesh(floatGeo, new THREE.MeshStandardMaterial({ color: 0xdfa822, roughness: 0.75 }), 16);
  const floatData = [];
  for (let i = 0; i < 16; i++) {
    const ang = 0.25 + ((i * 0.41) % (Math.PI - 0.5));
    const rad = 2.6 + (i % 5) * 1.35;
    floatData.push({ bx: Math.cos(ang) * rad, bz: Math.sin(ang) * rad, phase: i * 0.7 });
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

  // Reuse the actual triangulation rather than assuming a fan from the centre.
  // Cache each drifting leaf's face until it crosses an edge.
  const surface = [];
  const sample = new THREE.Vector3(), weights = new THREE.Vector3();
  if (bridgeStudy) {
    const pos = geom.getAttribute('position');
    for (let i = 0; i < geom.index.count; i += 3) {
      const corners = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, geom.index.getX(i + k)));
      surface.push(new THREE.Triangle(...corners));
    }
  }
  function pondSurface(leaf, x, z, time) {
    sample.set(x, 0, z);
    if (!leaf.face?.containsPoint(sample)) leaf.face = surface.find(t => t.containsPoint(sample));
    if (!leaf.face) return 0.095;
    const { a, b, c } = leaf.face;
    leaf.face.getBarycoord(sample, weights);
    const wave = p => Math.sin(p.x * 1.6 + time * 2) + Math.cos(p.z * 1.9 - time * 1.7);
    return 0.095 + 0.012 * (wave(a) * weights.x + wave(b) * weights.y + wave(c) * weights.z);
  }
  let koiInitDone = false;
  let modern = true;
  return {
    setEra(era) {
      modern = era === 'modern';
      // A distant switch still needs one fresh set of matrices and bounds.
      koiInitDone = false;
    },
    update(elapsed, skyHex, cameraPos = null) {
      waterUniforms.uTime.value = elapsed;
      if (skyHex !== undefined) {
        waterUniforms.uSkyColor.value.setHex(skyHex);
      }
      const local = bridgeStudy && modern;
      if (bridgeStudy) floatInst.visible = !local || scene.userData.bridgeAutumn !== false;
      // Skip sub-pixel floating leaf & koi matrix uploads when camera is far from Panchi Pond!
      if (koiInitDone && cameraPos && Math.hypot(cameraPos.x, cameraPos.z - 14.5) > 58) {
        return;
      }
      if (bridgeStudy && !koiInitDone) {
        floatInst.geometry = local ? fanGeo : floatGeo;
        floatInst.count = local ? 10 : floatData.length;
      }
      for (let i = 0; i < floatInst.count; i++) {
        const fl = floatData[i];
        const x = (local ? Math.min(-2.15, -Math.abs(fl.bx)) : fl.bx) + Math.sin(elapsed * 0.35 + fl.phase) * 0.18;
        const z = fl.bz + Math.cos(elapsed * 0.28 + fl.phase) * 0.16;
        const height = local ? pondSurface(fl, x, z, elapsed) + 0.004 : 0.102;
        dummy.position.set(x, height, z + 14.5);
        dummy.rotation.set(0, elapsed * 0.15 + fl.phase, 0);
        dummy.scale.setScalar(local ? 0.81 + (i % 4) * 0.11 : 1);
        dummy.updateMatrix();
        floatInst.setMatrixAt(i, dummy.matrix);
      }
      floatInst.instanceMatrix.needsUpdate = true;
      if (!koiInitDone) {
        floatInst.computeBoundingSphere();
        floatInst.boundingSphere.radius += 0.55;
        koiInitDone = true;
      }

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
  const water = buildPanchiWater(sharedGroup, scene);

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

  // Shared Bluestone Central Axis Walkway — split cleanly around Modern North Plaza (z in [-69..-56]) to eliminate coplanar Z-fighting!
  const axisMat = createPhotographicPbrMaterial('slate', {
    color: 0x82888d,
    repeatX: 3,
    repeatY: 32,
    roughness: 0.78,
    normalScale: 0.75,
  });
  const axisWalkwaySouth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 104)), axisMat);
  axisWalkwaySouth.rotation.x = -Math.PI / 2;
  axisWalkwaySouth.position.set(0, 0.02, -4.0);
  axisWalkwaySouth.receiveShadow = true;
  axisWalkwaySouth.renderOrder = 1;
  const axisWalkwayNorth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 17)), axisMat);
  axisWalkwayNorth.rotation.x = -Math.PI / 2;
  axisWalkwayNorth.position.set(0, 0.02, -77.5);
  axisWalkwayNorth.receiveShadow = true;
  axisWalkwayNorth.renderOrder = 1;
  sharedGroup.add(axisWalkwaySouth, axisWalkwayNorth);

  // Ancient-only middle segment through z in [-69..-56] (where Modern has northPlaza)
  const ancientAxisMid = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.4, 13.4)), axisMat);
  ancientAxisMid.rotation.x = -Math.PI / 2;
  ancientAxisMid.position.set(0, 0.02, -62.5);
  ancientAxisMid.receiveShadow = true;
  ancientAxisMid.renderOrder = 1;
  ancientGround.add(ancientAxisMid);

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
  // Merge all 3 Modern Granite Slabs into 1 single Draw Call (strictly inside stepped campus perimeter, excluding SE leased-out notch!)
  const mMainGeo = withUv1(new THREE.PlaneGeometry(168, 118));
  mMainGeo.rotateX(-Math.PI / 2);
  mMainGeo.translate(8.0, 0, -45.0);
  const mNwGeo = withUv1(new THREE.PlaneGeometry(8, 26));
  mNwGeo.rotateX(-Math.PI / 2);
  mNwGeo.translate(-80.0, 0, -91.0);
  const mSwGeo = withUv1(new THREE.PlaneGeometry(141, 34));
  mSwGeo.rotateX(-Math.PI / 2);
  mSwGeo.translate(-23.5, 0, 31.0);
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
      // Split East-Wing 小园 (centered at z=-29.2 between recessed Library & Runde Hall!) & 小花园 flanking Bldg 11!
      [53.0, -29.2, 9.8, 5.8],
      [69.5, -29.2, 9.8, 5.8],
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

  // Broad East Ginkgo Avenue (银杏大道: x=34.0, z in [-66..+14]) & non-overlapping East Gate Forecourt (z in [+14..+48])
  const ginkgoAvenue = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(6.8, 80)), axisMat);
  ginkgoAvenue.rotation.x = -Math.PI / 2;
  ginkgoAvenue.position.set(34.0, 0.022, -26.0);
  ginkgoAvenue.receiveShadow = true;
  ginkgoAvenue.renderOrder = 1;
  modernGround.add(ginkgoAvenue);

  const eastGatePath = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(13.6, 34)), axisMat);
  eastGatePath.rotation.x = -Math.PI / 2;
  eastGatePath.position.set(39.8, 0.022, 31.0);
  eastGatePath.receiveShadow = true;
  eastGatePath.renderOrder = 1;
  modernGround.add(eastGatePath);

  const eastGateLink = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(20.0, 6.8)), axisMat);
  eastGateLink.rotation.x = -Math.PI / 2;
  eastGateLink.position.set(47.4, 0.022, 10.2);
  eastGateLink.receiveShadow = true;
  eastGateLink.renderOrder = 1;
  modernGround.add(eastGateLink);

  // North Courtyard Plaza (cleanly framed between 大成殿北小花园 z=-56 and L-shaped Wall z=-69 -> ZERO overlap with axisWalkway!)
  const northPlazaMat = new THREE.MeshStandardMaterial({ map: createNorthPlazaTexture(), roughness: 0.82 });
  const northPlaza = new THREE.Mesh(new THREE.PlaneGeometry(38, 13.0), northPlazaMat);
  northPlaza.rotation.x = -Math.PI / 2;
  northPlaza.position.set(0.0, 0.034, -62.5);
  northPlaza.receiveShadow = true;
  northPlaza.renderOrder = 1;
  modernGround.add(northPlaza);

  // 08. Authentic West Sports Field (200m Red Oval Track + 4 Regulation Basketball Courts, 44m x 90m)
  // Positioned immediately West of Dacheng Hall (center x = -46.5, z = -34.0 -> x in [-68.5, -24.5], z in [-79.0, +11.0])
  const sportsMat = new THREE.MeshStandardMaterial({ map: createSportsFieldTexture(), roughness: 0.86 });
  const sportsField = new THREE.Mesh(new THREE.PlaneGeometry(44, 90), sportsMat);
  sportsField.rotation.x = -Math.PI / 2;
  sportsField.position.set(-46.5, 0.035, -34.0);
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
      if (bridgeStudy) water.setEra(era);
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
