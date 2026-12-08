import * as THREE from 'three';
import {
  createPhotographicPbrMaterial,
  getFoliageCardTexture,
  getNorthSchoolFacadeTextures,
  getSuzhouOldTownFacadeTextures,
  registerGlowMaterial,
} from '../materials/pbrMaterials.js';

function withUv1(geo) {
  if (geo.attributes.uv && !geo.attributes.uv1) {
    geo.setAttribute('uv1', geo.attributes.uv);
  }
  return geo;
}

function createSportsFieldTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3f6834';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 175, 85, 0.08)' : 'rgba(28, 56, 22, 0.08)';
    ctx.fillRect((i * 73) % w, (i * 137) % h, 3, 3);
  }

  const tx = 55;
  const ty = 65;
  const tw = 615;
  const th = 382;
  const tr = th / 2;

  function drawStadiumPath(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.arc(x + width - radius, y + radius, radius, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + radius, y + height);
    ctx.arc(x + radius, y + radius, radius, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
  }

  drawStadiumPath(tx, ty, tw, th, tr);
  ctx.fillStyle = '#a84432';
  ctx.fill();

  ctx.strokeStyle = 'rgba(246, 245, 240, 0.88)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 5; i++) {
    const pad = i * 13;
    drawStadiumPath(tx + pad, ty + pad, tw - pad * 2, th - pad * 2, tr - pad);
    ctx.stroke();
  }

  const innerPad = 74;
  drawStadiumPath(tx + innerPad, ty + innerPad, tw - innerPad * 2, th - innerPad * 2, tr - innerPad);
  ctx.save();
  ctx.clip();
  const stripeW = 36;
  for (let sx = tx; sx < tx + tw; sx += stripeW) {
    ctx.fillStyle = ((sx / stripeW) | 0) % 2 === 0 ? '#387033' : '#437f3b';
    ctx.fillRect(sx, ty, stripeW, th);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(tx + 120, ty + 100, tw - 240, th - 200);
  ctx.beginPath();
  ctx.moveTo(tx + tw / 2, ty + 100);
  ctx.lineTo(tx + tw / 2, ty + th - 100);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(tx + tw / 2, ty + th / 2, 37, 0, Math.PI * 2);
  ctx.stroke();

  const bx = 712;
  const by = 107;
  const bw = 265;
  const bh = 297;
  ctx.fillStyle = '#255563';
  ctx.fillRect(bx - 12, by - 12, bw + 24, bh + 24);
  ctx.fillStyle = '#2d6a61';
  ctx.fillRect(bx, by, bw, bh);

  ctx.strokeStyle = '#f3f2ed';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.beginPath();
  ctx.moveTo(bx, by + bh / 2);
  ctx.lineTo(bx + bw, by + bh / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx + bw / 2, by + bh / 2, 29, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates crisp Ganjiang East Road pedestrian pickup apron + painted non-motorized e-bike bays + crosswalk texture.
 */
function createPickupApronTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Granite pedestrian apron
  ctx.fillStyle = '#b4b1aa';
  ctx.fillRect(0, 0, w, 146);

  // Subtle tile grid lines
  ctx.strokeStyle = 'rgba(70, 72, 76, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 146); ctx.stroke();
  }
  for (let y = 0; y < 146; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Painted Non-Motorized E-Bike Parking Bays (West & East of central gate walkway)
  const drawBay = (x, y, bw, bh, label) => {
    ctx.fillStyle = 'rgba(42, 108, 128, 0.16)';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#f2f0ea';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = 'rgba(246, 244, 236, 0.85)';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, y + bh / 2 + 6);
  };
  drawBay(195, 22, 230, 100, '非机动车护学停放区');
  drawBay(599, 22, 230, 100, '非机动车护学停放区');

  // Curb edge
  ctx.fillStyle = '#8b8a84';
  ctx.fillRect(0, 142, w, 8);

  // Asphalt Ganjiang East Road carriageway
  ctx.fillStyle = '#3c4046';
  ctx.fillRect(0, 150, w, 106);

  // Yellow curb line & dashed lane divider
  ctx.fillStyle = '#dfae38';
  ctx.fillRect(0, 153, w, 3);
  ctx.strokeStyle = 'rgba(242, 242, 238, 0.78)';
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.moveTo(0, 204);
  ctx.lineTo(w, 204);
  ctx.stroke();
  ctx.setLineDash([]);

  // Zebra pedestrian crosswalk directly facing South Gate (x center)
  ctx.fillStyle = 'rgba(244, 243, 238, 0.85)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(462 + i * 13, 160, 7, 84);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildSuzhouPerimeterWalls(sharedParent, modernParent, ancientParent) {
  const wallMat = createPhotographicPbrMaterial('plaster', {
    color: 0xf0ebe2,
    repeatX: 16,
    repeatY: 1.2,
    roughness: 0.90,
    normalScale: 0.45,
  });
  const baseMat = createPhotographicPbrMaterial('stone', {
    color: 0x70706c,
    repeatX: 16,
    repeatY: 0.4,
    roughness: 0.86,
  });
  const tileMat = createPhotographicPbrMaterial('roof_tile', {
    color: 0x9aa4b2,
    repeatX: 28,
    repeatY: 1,
    roughness: 0.76,
    normalScale: 0.90,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.36,
    metalness: 0.76,
  });

  function addSolidWall(parent, x, z, len, rotY) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;

    const plinth = new THREE.Mesh(withUv1(new THREE.BoxGeometry(len, 0.55, 0.65)), baseMat);
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(withUv1(new THREE.BoxGeometry(len, 2.95, 0.44)), wallMat);
    body.position.y = 2.02;
    body.castShadow = true;
    body.receiveShadow = true;

    const coping = new THREE.Mesh(withUv1(new THREE.BoxGeometry(len + 0.3, 0.24, 0.76)), tileMat);
    coping.position.y = 3.60;
    coping.castShadow = true;

    grp.add(plinth, body, coping);
    parent.add(grp);
  }

  // Shared North Wall (z=-64) & East/West Walls spanning z in [-64, 48] (len=112, center z=-8)
  addSolidWall(sharedParent, 0, -64, 112, 0);
  addSolidWall(sharedParent, 56, -8, 112, Math.PI / 2);
  addSolidWall(sharedParent, -56, -8, 112, Math.PI / 2);

  // MODERN SOUTH WALL AT z = 48.0: Seamlessly meets modern_south_gate far piers at x = +-12.6 to x = +-56!
  // Low stone plinth + Suzhou white base + see-through wrought-iron fence + Daiwa coping
  function addModernFenceWing(xStart, xEnd) {
    const len = Math.abs(xEnd - xStart);
    const cx = (xStart + xEnd) * 0.5;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, 48.0);

    const plinth = new THREE.Mesh(withUv1(new THREE.BoxGeometry(len, 0.48, 0.60)), baseMat);
    plinth.position.y = 0.24;
    plinth.receiveShadow = true;

    const lowWall = new THREE.Mesh(withUv1(new THREE.BoxGeometry(len, 0.82, 0.42)), wallMat);
    lowWall.position.y = 0.89;
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.10, 0.14), railMat);
    topBeam.position.y = 2.62;
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.12), railMat);
    midBeam.position.y = 1.42;

    grp.add(plinth, lowWall, topBeam, midBeam);

    // Instanced piers + vertical fence pickets (2 Draw Calls per wing!)
    const pierCount = Math.max(2, Math.floor(len / 8.5));
    const pierGeo = withUv1(new THREE.BoxGeometry(0.62, 2.95, 0.62));
    const pierInst = new THREE.InstancedMesh(pierGeo, wallMat, pierCount);
    const capGeo = withUv1(new THREE.BoxGeometry(0.84, 0.20, 0.84));
    const capInst = new THREE.InstancedMesh(capGeo, tileMat, pierCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pierCount; i++) {
      const lx = -len * 0.5 + (i / (pierCount - 1)) * len;
      dummy.position.set(lx, 1.475, 0);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lx, 3.04, 0);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    }
    pierInst.castShadow = true;
    grp.add(pierInst, capInst);

    const barCount = Math.floor(len / 0.55);
    const barGeo = new THREE.BoxGeometry(0.045, 1.32, 0.045);
    const barInst = new THREE.InstancedMesh(barGeo, railMat, barCount);
    for (let i = 0; i < barCount; i++) {
      const lx = -len * 0.5 + 0.3 + (i / barCount) * (len - 0.6);
      dummy.position.set(lx, 1.98, 0);
      dummy.updateMatrix();
      barInst.setMatrixAt(i, dummy.matrix);
    }
    grp.add(barInst);
    modernParent.add(grp);
  }

  addModernFenceWing(-56.0, -12.8);
  addModernFenceWing(12.8, 56.0);

  // Ancient era side extensions z in [48, 62]
  addSolidWall(ancientParent, 56, 55, 14, Math.PI / 2);
  addSolidWall(ancientParent, -56, 55, 14, Math.PI / 2);
  addSolidWall(ancientParent, -34, 62, 44, 0);
  addSolidWall(ancientParent, 34, 62, 44, 0);
}

/**
 * Builds a unit 1x1x1 pitched double-slope gable roof prism (ridge along X, slopes along +/-Z)
 * replacing crude 4-sided pyramid cones!
 */
function createGableRoofGeometry() {
  const geo = new THREE.BufferGeometry();
  // Base y in [0, 1], x in [-0.52, 0.52], z in [-0.56, 0.56]
  const verts = new Float32Array([
    // South slope
    -0.52, 0,  0.56,   0.52, 0,  0.56,   0.52, 1, 0,
    -0.52, 0,  0.56,   0.52, 1, 0,      -0.52, 1, 0,
    // North slope
     0.52, 0, -0.56,  -0.52, 0, -0.56,  -0.52, 1, 0,
     0.52, 0, -0.56,  -0.52, 1, 0,       0.52, 1, 0,
    // West gable triangle
    -0.52, 0, -0.56,  -0.52, 0,  0.56,  -0.52, 1, 0,
    // East gable triangle
     0.52, 0,  0.56,   0.52, 0, -0.56,   0.52, 1, 0,
    // Bottom cap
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

/**
 * Instanced Windowed North School Rows + Suzhou Old Town Backdrop + Alpha-Card Perimeter Trees
 */
function buildDistantSuzhouBackdrop(parent) {
  const roofMat = createPhotographicPbrMaterial('roof_tile', {
    color: 0x9aa4b2,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.78,
    normalScale: 0.85,
  });
  const gablePlasterMat = createPhotographicPbrMaterial('plaster', {
    color: 0xebe5da,
    repeatX: 1,
    repeatY: 1,
    roughness: 0.88,
  });
  const trunkMat = createPhotographicPbrMaterial('bark', { color: 0x968574, roughness: 0.92 });
  const earthMat = createPhotographicPbrMaterial('grass', {
    color: 0x768568,
    repeatX: 50,
    repeatY: 50,
    roughness: 0.95,
    normalScale: 0.45,
  });

  const earth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(520, 520)), earthMat);
  earth.rotation.x = -Math.PI / 2;
  earth.position.y = -0.06;
  earth.receiveShadow = true;
  parent.add(earth);

  const gableRoofGeo = createGableRoofGeometry();
  const dummy = new THREE.Object3D();

  // 1. North Multi-Story Windowed Campus School Buildings (2 rows directly north of Sports Field!)
  const northSchoolCoords = [
    [-46, -80, 24, 10.5, 10.2, 0],
    [-14, -82, 26, 10.5, 10.6, 0],
    [20,  -81, 24, 10.5, 10.2, 0],
    [50,  -80, 22, 10.0, 9.8,  0],
    [-42, -104, 26, 10.5, 11.2, 0],
    [6,   -106, 28, 10.5, 11.6, 0],
    [48,  -102, 24, 10.0, 10.6, 0],
  ];
  const nTex = getNorthSchoolFacadeTextures();
  const northBodyMat = new THREE.MeshStandardMaterial({
    map: nTex.map,
    emissive: new THREE.Color(0xffcf82),
    emissiveMap: nTex.emissiveMap,
    emissiveIntensity: 0.22,
    roughness: 0.78,
  });
  registerGlowMaterial(northBodyMat, 0.75);

  const nBodyInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(1, 1, 1)), northBodyMat, northSchoolCoords.length);
  const nRoofInst = new THREE.InstancedMesh(gableRoofGeo, roofMat, northSchoolCoords.length);
  const nGableInst = new THREE.InstancedMesh(withUv1(new THREE.BoxGeometry(0.45, 1, 1)), gablePlasterMat, northSchoolCoords.length * 2);

  northSchoolCoords.forEach(([x, z, w, d, h, ry], idx) => {
    dummy.position.set(x, h * 0.5, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    nBodyInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, h, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(w, 2.8, d);
    dummy.updateMatrix();
    nRoofInst.setMatrixAt(idx, dummy.matrix);

    // Flanking Matouqiang stepped gable silhouettes
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -w * 0.505 : w * 0.505;
      dummy.position.set(x + sx, h * 0.55 + 0.8, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(1, h * 1.1 + 1.6, d * 0.96);
      dummy.updateMatrix();
      nGableInst.setMatrixAt(idx * 2 + s, dummy.matrix);
    }
  });
  parent.add(nBodyInst, nRoofInst, nGableInst);

  // 2. East & West Suzhou Historic Old Town Courtyard Houses (windowed timber lattice facades!)
  const oldTownCoords = [
    [-75, -52, 16, 8.5, 6.0, Math.PI / 2], [-76, -24, 18, 8.5, 6.4, Math.PI / 2], [-74, 8, 15, 8.0, 5.8, Math.PI / 2], [-76, 38, 17, 8.5, 6.0, Math.PI / 2],
    [76,  -50, 17, 8.5, 6.2, Math.PI / 2], [78,  -18, 18, 8.5, 6.6, Math.PI / 2], [75,  16, 16, 8.0, 5.8, Math.PI / 2], [74,  44, 15, 8.0, 5.6, Math.PI / 2],
    [-98, -32, 22, 10,  7.2, 0],           [-96, 18,  22, 10,  6.4, Math.PI / 2], [98,  -26, 22, 10,  6.8, Math.PI / 2], [96,  24, 20, 9.5, 6.0, 0],
  ];
  const oTex = getSuzhouOldTownFacadeTextures();
  const oldBodyMat = new THREE.MeshStandardMaterial({
    map: oTex.map,
    emissive: new THREE.Color(0xffb860),
    emissiveMap: oTex.emissiveMap,
    emissiveIntensity: 0.25,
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
  parent.add(oBodyInst, oRoofInst);

  // Botanical Crossed Alpha-Cutout Card Perimeter Trees (ZERO plastic spheres, 2 Draw Calls!)
  const treePositions = [];
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const rad = 70 + (i % 5) * 9;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    if (tz > 48 && Math.abs(tx) < 36) continue;
    treePositions.push([tx, tz, 0.95 + (i % 3) * 0.25, i * 1.1, i % 4 === 0]);
  }

  const trunkGeo = withUv1(new THREE.CylinderGeometry(0.22, 0.34, 3.4, 6));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

  // 3 crossed botanical foliage cards per distant tree
  const cardGeo = new THREE.PlaneGeometry(5.2, 4.6);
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
    dummy.position.set(tx, 1.7 * sc, tz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const col = isGold ? colGold : colGreen;
    for (let k = 0; k < 3; k++) {
      dummy.position.set(tx, (4.5 + (k === 2 ? 0.8 : 0)) * sc, tz);
      dummy.rotation.set((k - 1) * 0.14, ry + k * (Math.PI / 3), 0);
      dummy.scale.set(sc * (k === 2 ? 0.85 : 1.05), sc * 0.95, sc);
      dummy.updateMatrix();
      cardInst.setMatrixAt(cIdx, dummy.matrix);
      cardInst.setColorAt(cIdx, col);
      cIdx++;
    }
  });
  if (cardInst.instanceColor) cardInst.instanceColor.needsUpdate = true;
  parent.add(trunkInst, cardInst);

  // Soft Misty Distant Jiangnan Hills (rounded low mountain ridges, 1 InstancedMesh Draw Call!)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x7d8f94, roughness: 0.96, metalness: 0.0 });
  const hillInst = new THREE.InstancedMesh(new THREE.SphereGeometry(48, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hillMat, 18);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dist = 205 + (i % 3) * 18;
    dummy.position.set(Math.cos(a) * dist, -1.5, Math.sin(a) * dist);
    dummy.rotation.set(0, a + Math.PI / 2, 0);
    dummy.scale.set(1.9 + (i % 3) * 0.35, 0.28 + (i % 3) * 0.08, 0.85);
    dummy.updateMatrix();
    hillInst.setMatrixAt(i, dummy.matrix);
  }
  parent.add(hillInst);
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

  // Instanced floating ginkgo leaves & koi (2 Draw Calls instead of 22!)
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

  // Instanced Emerald Lotus Lily Pads in Panchi Pond (1 Draw Call!)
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
  buildDistantSuzhouBackdrop(sharedGroup);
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

  // Shared Bluestone Central Axis Walkway
  const axisMat = createPhotographicPbrMaterial('slate', {
    color: 0x82888d,
    repeatX: 3,
    repeatY: 36,
    roughness: 0.78,
    normalScale: 0.75,
  });
  const axisWalkway = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.2, 114)), axisMat);
  axisWalkway.rotation.x = -Math.PI / 2;
  axisWalkway.position.set(0, 0.02, -4);
  axisWalkway.receiveShadow = true;
  sharedGroup.add(axisWalkway);

  // === ANCIENT ERA GROUND ===
  const ancientPavingMat = createPhotographicPbrMaterial('paving', {
    color: 0xa4a9ac,
    repeatX: 28,
    repeatY: 32,
    roughness: 0.86,
    normalScale: 0.80,
  });
  const ancientBase = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(112, 134)), ancientPavingMat);
  ancientBase.rotation.x = -Math.PI / 2;
  ancientBase.position.set(0, 0, 2);
  ancientBase.receiveShadow = true;
  ancientGround.add(ancientBase);

  addCurbedGardenBeds(
    ancientGround,
    [[-38, -15, 14, 34], [38, -15, 14, 34], [-28, -48, 22, 18], [28, -48, 22, 18]],
    lawnMat,
    curbMat
  );

  // === MODERN ERA GROUND ===
  const modernGraniteMat = createPhotographicPbrMaterial('paving', {
    color: 0xcbc7bf,
    repeatX: 28,
    repeatY: 30,
    roughness: 0.82,
    normalScale: 0.60,
  });
  const modernBase = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(112, 113)), modernGraniteMat);
  modernBase.rotation.x = -Math.PI / 2;
  modernBase.position.set(0, 0, -8);
  modernBase.receiveShadow = true;
  modernGround.add(modernBase);

  // Modern South Gate Exterior Pickup Apron & Ganjiang East Road (z = 48.2 .. 73.2)
  const pickupApron = new THREE.Mesh(
    new THREE.PlaneGeometry(114, 25),
    new THREE.MeshStandardMaterial({ map: createPickupApronTexture(), roughness: 0.84 })
  );
  pickupApron.rotation.x = -Math.PI / 2;
  pickupApron.position.set(0, 0.015, 60.7);
  pickupApron.receiveShadow = true;
  modernGround.add(pickupApron);

  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 0.75 })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.028, 35.5);
  plazaRing.receiveShadow = true;
  modernGround.add(plazaRing);

  addCurbedGardenBeds(
    modernGround,
    [[-22, 24, 14, 14], [22, 24, 14, 14], [-44, 24, 14, 18], [44, 24, 14, 18]],
    lawnMat,
    curbMat
  );

  // Modern North Sports Field (行健空间)
  const sportsMat = new THREE.MeshStandardMaterial({ map: createSportsFieldTexture(), roughness: 0.84 });
  const sportsField = new THREE.Mesh(new THREE.PlaneGeometry(92, 27), sportsMat);
  sportsField.rotation.x = -Math.PI / 2;
  sportsField.position.set(6, 0.025, -49.0);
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
    setGroundWetness(wetness = 0) {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      axisMat.roughness = THREE.MathUtils.lerp(0.78, 0.20, w);
      ancientPavingMat.roughness = THREE.MathUtils.lerp(0.86, 0.26, w);
      modernGraniteMat.roughness = THREE.MathUtils.lerp(0.82, 0.24, w);
      pickupMat.roughness = THREE.MathUtils.lerp(0.84, 0.22, w);
      sportsMat.roughness = THREE.MathUtils.lerp(0.84, 0.34, w);
    },
  };
}
