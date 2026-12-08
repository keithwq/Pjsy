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
 * Generates North-South Athletic Track + Soccer Turf + South Basketball Court texture (44m x 74m)
 */
function createSportsFieldTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(512, 1024);

  ctx.fillStyle = '#3f6834';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 175, 85, 0.08)' : 'rgba(28, 56, 22, 0.08)';
    ctx.fillRect((i * 73) % w, (i * 137) % h, 3, 3);
  }

  // North-South Stadium Oval Track (top 68% of canvas)
  const tx = 62;
  const ty = 48;
  const tw = 388;
  const th = 640;
  const tr = tw / 2;

  function drawVerticalStadium(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.arc(x + radius, y + radius, radius, Math.PI, 0);
    ctx.lineTo(x + width, y + height - radius);
    ctx.arc(x + radius, y + height - radius, radius, 0, Math.PI);
    ctx.closePath();
  }

  drawVerticalStadium(tx, ty, tw, th, tr);
  ctx.fillStyle = '#a84432';
  ctx.fill();

  ctx.strokeStyle = 'rgba(246, 245, 240, 0.88)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 5; i++) {
    const pad = i * 14;
    drawVerticalStadium(tx + pad, ty + pad, tw - pad * 2, th - pad * 2, tr - pad);
    ctx.stroke();
  }

  const innerPad = 78;
  drawVerticalStadium(tx + innerPad, ty + innerPad, tw - innerPad * 2, th - innerPad * 2, tr - innerPad);
  ctx.save();
  ctx.clip();
  const stripeH = 38;
  for (let sy = ty; sy < ty + th; sy += stripeH) {
    ctx.fillStyle = ((sy / stripeH) | 0) % 2 === 0 ? '#387033' : '#437f3b';
    ctx.fillRect(tx, sy, tw, stripeH);
  }
  ctx.restore();

  // Soccer field pitch markings
  const fx = tx + 102;
  const fy = ty + 148;
  const fw = tw - 204;
  const fh = th - 296;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(fx, fy, fw, fh);
  ctx.beginPath();
  ctx.moveTo(fx, fy + fh / 2);
  ctx.lineTo(fx + fw, fy + fh / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(fx + fw / 2, fy + fh / 2, 34, 0, Math.PI * 2);
  ctx.stroke();

  // South Basketball Court (bottom section of West Sports Zone)
  const bx = 112;
  const by = 735;
  const bw = 288;
  const bh = 232;
  ctx.fillStyle = '#255563';
  ctx.fillRect(bx - 16, by - 14, bw + 32, bh + 28);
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
  ctx.arc(bx + bw / 2, by + bh / 2, 28, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPickupApronTexture() {
  const { canvas, ctx, W: w, H: h } = createScaledCanvas(1024, 256);

  ctx.fillStyle = '#b4b1aa';
  ctx.fillRect(0, 0, w, 146);

  ctx.strokeStyle = 'rgba(70, 72, 76, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 146); ctx.stroke();
  }
  for (let y = 0; y < 146; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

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

  ctx.fillStyle = '#8b8a84';
  ctx.fillRect(0, 142, w, 8);
  ctx.fillStyle = '#3c4046';
  ctx.fillRect(0, 150, w, 106);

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

  function addSolidWall(parent, x, z, len, rotY) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    const uvScale = Math.max(0.25, len / 96.0);

    const plinth = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 0.55, 0.65), uvScale, 1), baseMat);
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 2.95, 0.44), uvScale, 1), wallMat);
    body.position.y = 2.02;
    body.castShadow = true;
    body.receiveShadow = true;

    // Pitched Suzhou dark-tile coping & ridge
    const roofGeo = createGableRoofGeometry();
    const coping = new THREE.Mesh(roofGeo, tileMat);
    coping.scale.set(0.76, 0.36, len + 0.3);
    coping.rotation.y = Math.PI / 2;
    coping.position.y = 3.48;
    coping.castShadow = true;

    const ridge = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len + 0.34, 0.12, 0.14), uvScale, 1), tileMat);
    ridge.position.y = 3.84;
    ridge.castShadow = true;

    grp.add(plinth, body, coping, ridge);

    // Segmented Suzhou wall piers (buttresses) every ~9m
    const pierCount = Math.max(2, Math.floor(len / 9.0) + 1);
    const pierGeo = withUv1(new THREE.BoxGeometry(0.58, 3.50, 0.58));
    const pierInst = new THREE.InstancedMesh(pierGeo, wallMat, pierCount);
    const pCapGeo = withUv1(new THREE.BoxGeometry(0.74, 0.16, 0.74));
    const pCapInst = new THREE.InstancedMesh(pCapGeo, tileMat, pierCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pierCount; i++) {
      const lx = -len * 0.5 + (i / (pierCount - 1)) * len;
      dummy.position.set(lx, 1.75, 0);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lx, 3.56, 0);
      dummy.updateMatrix();
      pCapInst.setMatrixAt(i, dummy.matrix);
    }
    pierInst.castShadow = true;
    pierInst.receiveShadow = true;
    grp.add(pierInst, pCapInst);

    // Decorative Suzhou lattice windows (漏窗) every ~18m
    const winCount = Math.floor(len / 18.0);
    if (winCount > 0) {
      const winFrameGeo = new THREE.BoxGeometry(1.45, 1.10, 0.48);
      const winFrameInst = new THREE.InstancedMesh(winFrameGeo, railMat, winCount);
      const winInnerGeo = new THREE.BoxGeometry(1.22, 0.88, 0.50);
      const winInnerInst = new THREE.InstancedMesh(winInnerGeo, tileMat, winCount);
      for (let i = 0; i < winCount; i++) {
        const lx = -len * 0.5 + ((i + 0.5) / winCount) * len;
        dummy.position.set(lx, 2.15, 0);
        dummy.updateMatrix();
        winFrameInst.setMatrixAt(i, dummy.matrix);
        winInnerInst.setMatrixAt(i, dummy.matrix);
      }
      grp.add(winFrameInst, winInnerInst);
    }

    parent.add(grp);
  }

  // Expanded Authentic Campus Walls: x in [-98, 72] (170m), z in [-104, 48] (152m)
  addSolidWall(sharedParent, -13, -104, 170, 0);
  addSolidWall(sharedParent, 72, -28, 152, Math.PI / 2);
  addSolidWall(sharedParent, -98, -28, 152, Math.PI / 2);

  function addModernFenceWing(xStart, xEnd) {
    const len = Math.abs(xEnd - xStart);
    const cx = (xStart + xEnd) * 0.5;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, 48.0);
    const uvScale = Math.max(0.25, len / 96.0);

    const plinth = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 0.48, 0.60), uvScale, 1), baseMat);
    plinth.position.y = 0.24;
    plinth.receiveShadow = true;

    const lowWall = new THREE.Mesh(scaleBoxUvs(new THREE.BoxGeometry(len, 0.82, 0.42), uvScale, 1), wallMat);
    lowWall.position.y = 0.89;
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.10, 0.14), railMat);
    topBeam.position.y = 2.62;
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.12), railMat);
    midBeam.position.y = 1.42;

    grp.add(plinth, lowWall, topBeam, midBeam);

    // Inset piers slightly from ends so they do not clip corner walls or gate far-piers
    const span = Math.max(4, len - 1.2);
    const pierCount = Math.max(2, Math.floor(span / 8.5));
    const pierGeo = withUv1(new THREE.BoxGeometry(0.62, 2.95, 0.62));
    const pierInst = new THREE.InstancedMesh(pierGeo, wallMat, pierCount);
    const capGeo = withUv1(new THREE.BoxGeometry(0.84, 0.20, 0.84));
    const capInst = new THREE.InstancedMesh(capGeo, tileMat, pierCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pierCount; i++) {
      const lx = -span * 0.5 + (i / (pierCount - 1)) * span;
      dummy.position.set(lx, 1.475, 0);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lx, 3.04, 0);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    }
    pierInst.castShadow = true;
    grp.add(pierInst, capInst);

    // Realistic 15cm iron picket spacing
    const barCount = Math.max(10, Math.floor((len - 0.6) / 0.15));
    const barGeo = new THREE.BoxGeometry(0.036, 1.32, 0.036);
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

  addModernFenceWing(-98.0, -12.8);
  addModernFenceWing(12.8, 72.0);

  // Ancient era side extensions z in [48, 62]
  addSolidWall(ancientParent, 72, 55, 14, Math.PI / 2);
  addSolidWall(ancientParent, -98, 55, 14, Math.PI / 2);
  addSolidWall(ancientParent, -55, 62, 86, 0);
  addSolidWall(ancientParent, 42, 62, 60, 0);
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

/**
 * Authentic Pingjiang Historic District Low-Rise Courtyard Houses Backdrop (NO grey horizon spheres!)
 * Visible outside the expanded perimeter walls in both Modern 2026 & Ming 1541 eras.
 */
function buildDistantSuzhouBackdrop(parent) {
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

  const earth = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(560, 560)), earthMat);
  earth.rotation.x = -Math.PI / 2;
  earth.position.set(-13, -0.06, -18);
  earth.receiveShadow = true;
  parent.add(earth);

  const gableRoofGeo = createGableRoofGeometry();
  const dummy = new THREE.Object3D();

  // Authentic Low-Rise Suzhou Historic Courtyard Houses Surrounding North (Yinguoxiang), West (Pingjiang Rd), East
  const oldTownCoords = [
    // North of campus wall (z < -114)
    [-82, -122, 22, 9.0, 5.8, 0], [-48, -124, 24, 9.0, 6.2, 0], [-12, -122, 22, 9.0, 5.8, 0], [22, -124, 24, 9.0, 6.0, 0], [56, -122, 22, 9.0, 5.8, 0],
    [-64, -146, 24, 9.5, 6.2, 0], [-20, -148, 26, 9.5, 6.4, 0], [28, -146, 24, 9.5, 6.0, 0], [68, -144, 20, 9.0, 5.8, 0],
    // West of campus wall (Pingjiang Historical Quarter, x < -108)
    [-116, -86, 18, 8.5, 6.0, Math.PI / 2], [-118, -50, 20, 8.5, 6.4, Math.PI / 2], [-116, -14, 18, 8.5, 5.8, Math.PI / 2], [-116, 22, 18, 8.5, 6.0, Math.PI / 2],
    [-138, -68, 22, 9.5, 6.4, Math.PI / 2], [-138, -28, 22, 9.5, 6.2, Math.PI / 2], [-138, 12, 22, 9.5, 6.0, Math.PI / 2],
    // East of campus wall (x > 82)
    [90, -84, 18, 8.5, 6.2, Math.PI / 2], [92, -48, 18, 8.5, 6.4, Math.PI / 2], [90, -12, 18, 8.5, 5.8, Math.PI / 2], [90, 24, 18, 8.5, 5.8, Math.PI / 2],
    [114, -64, 22, 9.5, 6.2, Math.PI / 2], [114, -24, 22, 9.5, 6.4, Math.PI / 2], [114, 18, 20, 9.0, 6.0, Math.PI / 2],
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
  parent.add(oBodyInst, oRoofInst);

  // Botanical Crossed Alpha-Cutout Card Perimeter Trees outside walls
  const treePositions = [];
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    const rad = 112 + (i % 4) * 10;
    const tx = -13 + Math.cos(ang) * rad;
    const tz = -22 + Math.sin(ang) * rad;
    if (tz > 48 && Math.abs(tx) < 48) continue;
    if (tx > -104 && tx < 78 && tz > -110 && tz < 54) continue;
    treePositions.push([tx, tz, 0.95 + (i % 3) * 0.25, i * 1.1, i % 4 === 0]);
  }

  const trunkGeo = withUv1(new THREE.CylinderGeometry(0.22, 0.34, 3.4, 6));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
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

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3a2b, roughness: 0.94 });

  // Stone/Soil Planters under all 6 Bamboo Clumps (so bamboo never sprouts straight from flat pavers!)
  addCurbedGardenBeds(
    sharedGroup,
    [[-23.5, -5.0, 1.7, 1.7], [23.5, -5.0, 1.7, 1.7], [-23.5, -29.0, 1.7, 1.7], [23.5, -29.0, 1.7, 1.7], [-25.0, 22.0, 1.7, 1.7], [25.0, 22.0, 1.7, 1.7]],
    soilMat,
    curbMat
  );

  // Shared Bluestone Central Axis Walkway
  const axisMat = createPhotographicPbrMaterial('slate', {
    color: 0x82888d,
    repeatX: 3,
    repeatY: 42,
    roughness: 0.78,
    normalScale: 0.75,
  });
  const axisWalkway = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(7.2, 138)), axisMat);
  axisWalkway.rotation.x = -Math.PI / 2;
  axisWalkway.position.set(0, 0.02, -16);
  axisWalkway.receiveShadow = true;
  sharedGroup.add(axisWalkway);

  // === ANCIENT ERA GROUND ===
  const ancientPavingMat = createPhotographicPbrMaterial('paving', {
    color: 0xa4a9ac,
    repeatX: 40,
    repeatY: 42,
    roughness: 0.86,
    normalScale: 0.80,
  });
  const ancientBase = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(170, 168)), ancientPavingMat);
  ancientBase.rotation.x = -Math.PI / 2;
  ancientBase.position.set(-13, 0, -20);
  ancientBase.receiveShadow = true;
  ancientGround.add(ancientBase);

  // Ancient Courtyard Garden Beds & West Shepu Archery Field Lawn
  addCurbedGardenBeds(
    ancientGround,
    [[-38, -15, 14, 34], [38, -15, 14, 34], [-28, -48, 22, 18], [28, -48, 22, 18], [-68, -40, 38, 52]],
    lawnMat,
    curbMat
  );

  // === MODERN ERA GROUND ===
  const modernGraniteMat = createPhotographicPbrMaterial('paving', {
    color: 0xcbc7bf,
    repeatX: 40,
    repeatY: 38,
    roughness: 0.82,
    normalScale: 0.60,
  });
  const modernBase = new THREE.Mesh(withUv1(new THREE.PlaneGeometry(170, 154)), modernGraniteMat);
  modernBase.rotation.x = -Math.PI / 2;
  modernBase.position.set(-13, 0, -28);
  modernBase.receiveShadow = true;
  modernGround.add(modernBase);

  // Modern South Gate Exterior Pickup Apron & Ganjiang East Road (z = 48.2 .. 73.2)
  const pickupApron = new THREE.Mesh(
    new THREE.PlaneGeometry(172, 25),
    new THREE.MeshStandardMaterial({ map: createPickupApronTexture(), roughness: 0.84 })
  );
  pickupApron.rotation.x = -Math.PI / 2;
  pickupApron.position.set(-13, 0.015, 60.7);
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
    [[-22, 24, 14, 14], [22, 24, 14, 14], [-34, 24, 10, 14], [52, 24, 16, 16], [-18, -46, 22, 12], [18, -46, 22, 12]],
    lawnMat,
    curbMat
  );

  // Modern West Sports Field (行健空间 — North-South oriented West of Dacheng Hall, 44m x 74m!)
  const sportsMat = new THREE.MeshStandardMaterial({ map: createSportsFieldTexture(), roughness: 0.86 });
  const sportsField = new THREE.Mesh(new THREE.PlaneGeometry(44, 74), sportsMat);
  sportsField.rotation.x = -Math.PI / 2;
  sportsField.position.set(-67.5, 0.025, -39.0);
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

      // Subtle snow frosting on ground surfaces during winter snow mode
      modernGraniteMat.color.setHex(isSnow ? 0xe5eaf0 : 0xcbc7bf);
      ancientPavingMat.color.setHex(isSnow ? 0xd8dfe6 : 0xa4a9ac);
      lawnMat.color.setHex(isSnow ? 0xdde5eb : 0xb0be8f);
    },
  };
}
