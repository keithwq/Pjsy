import {
  CAMPUS_BOUNDS,
  CAMPUS_SPACES,
  getSpaceAt,
} from '../world/campusRegistry.js';

// Both maps use the same static public floor plan and hit testing.
const WORLD_W = CAMPUS_BOUNDS.xMax - CAMPUS_BOUNDS.xMin;
const WORLD_H = CAMPUS_BOUNDS.zMax - CAMPUS_BOUNDS.zMin;

export function createCampusMap({
  miniCanvas,
  fullCanvas,
  miniWrap,
  fullDialog,
  captionEl,
  placeSelect,
  isControlling,
  spaceChoiceEl,
  onFlyToSpace,
  onWalkToSpace,
  onTeleportToSpace,
  onMiniVisibilityChange,
}) {
  let era = 'modern';
  let isMiniCollapsed = window.innerWidth <= 820;
  const directionLabels = document.querySelectorAll('[data-map-direction]');
  const directions = ['南', '东南', '东', '东北', '北', '西北', '西', '西南'];
  let heading = -1;
  let pendingSpace = null;
  let viewX = 0;
  let viewZ = 30;
  let viewYaw = Math.PI;
  let hasView = false;
  let lastDrawnX = Infinity;
  let lastDrawnZ = Infinity;
  let lastDrawnYaw = Infinity;

  function setMiniOpen(open) {
    const nextCollapsed = !open;
    isMiniCollapsed = nextCollapsed;
    if (miniWrap) {
      miniWrap.hidden = nextCollapsed;
      miniWrap.classList.toggle('is-collapsed', nextCollapsed);
    }
    if (!nextCollapsed && miniCanvas) {
      drawMap(miniCanvas, false);
    }
    if (onMiniVisibilityChange) onMiniVisibilityChange(!nextCollapsed);
    return !nextCollapsed;
  }

  if (miniWrap) {
    miniWrap.hidden = isMiniCollapsed;
    miniWrap.classList.toggle('is-collapsed', isMiniCollapsed);
  }
  window.addEventListener('resize', () => {
    const narrow = window.innerWidth <= 820;
    if (narrow && !isMiniCollapsed) {
      setMiniOpen(false);
    }
  });

  function worldToCanvas(wx, wz, width, height, pad = 12) {
    const drawW = width - pad * 2;
    const drawH = height - pad * 2;
    const scale = Math.min(drawW / WORLD_W, drawH / WORLD_H);
    const ox = (width - WORLD_W * scale) * 0.5;
    const oz = (height - WORLD_H * scale) * 0.5;
    return {
      x: ox + (wx - CAMPUS_BOUNDS.xMin) * scale,
      y: oz + (wz - CAMPUS_BOUNDS.zMin) * scale,
      scale,
    };
  }

  function canvasToWorld(cx, cy, width, height, pad = 12) {
    const drawW = width - pad * 2;
    const drawH = height - pad * 2;
    const scale = Math.min(drawW / WORLD_W, drawH / WORLD_H);
    const ox = (width - WORLD_W * scale) * 0.5;
    const oz = (height - WORLD_H * scale) * 0.5;
    return {
      x: CAMPUS_BOUNDS.xMin + (cx - ox) / scale,
      z: CAMPUS_BOUNDS.zMin + (cy - oz) / scale,
    };
  }

  const staticBgCache = new Map();

  function getStaticFloorplanCanvas(W, H, isFull) {
    const key = `${era}|${W}x${H}|${isFull ? 1 : 0}`;
    if (staticBgCache.has(key)) return staticBgCache.get(key);

    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const ctx = bg.getContext('2d');
    const pad = isFull ? 24 : 10;

    ctx.fillStyle = era === 'ancient' ? '#191612' : '#121822';
    ctx.fillRect(0, 0, W, H);

    const toPt = (x, z) => worldToCanvas(x, z, W, H, pad);

    // Surrounding Suzhou Canals: Ganjiang Canal (South) & Pingjiang Canal (West)
    if (era === 'modern') {
      const gjA = toPt(-98, 65.5);
      const gjB = toPt(94, 68.0);
      ctx.fillStyle = 'rgba(34, 128, 122, 0.36)';
      ctx.fillRect(gjA.x, gjA.y, gjB.x - gjA.x, Math.max(4, gjB.y - gjA.y));
    }
    const pjA = toPt(-98, -106);
    const pjB = toPt(-95, 68);
    ctx.fillStyle = 'rgba(34, 128, 122, 0.30)';
    ctx.fillRect(pjA.x, pjA.y, Math.max(3, pjB.x - pjA.x), pjB.y - pjA.y);

    // Campus perimeter wall frame (Authentic Esri/OSM stepped polygon in Modern era!)
    ctx.strokeStyle = 'rgba(224, 184, 92, 0.46)';
    ctx.lineWidth = isFull ? 2 : 1.2;
    if (era === 'modern') {
      const pts = [
        toPt(-84, -104),
        toPt(92, -104),
        toPt(92, 14),
        toPt(47, 14),
        toPt(47, 48),
        toPt(-94, 48),
        toPt(-94, 16),
        toPt(-76, 16),
        toPt(-76, -78),
        toPt(-84, -78),
      ];
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.stroke();
    } else {
      const pTL = toPt(-98, -104);
      const pBR = toPt(94, 51.5);
      ctx.strokeRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
    }

    // Central bluestone axis stripe
    const axL = toPt(-3.6, -86);
    const axR = toPt(3.6, 62);
    ctx.fillStyle = 'rgba(180, 192, 200, 0.14)';
    ctx.fillRect(axL.x, axL.y, axR.x - axL.x, axR.y - axL.y);

    // Draw all spaces of the current era (with anti-overlap guard on compact minimap)
    const spaces = CAMPUS_SPACES[era] || CAMPUS_SPACES.modern;
    const labels = [];
    const miniPriority = new Set([
      'mod_dacheng_inside', 'mod_sports_field', 'mod_east_courts', 'mod_changyuan_inside',
      'mod_north_plaza', 'mod_north_teaching', 'mod_south_gate',
      'anc_xianshimiao', 'anc_mingluntang', 'anc_zunjingge', 'anc_shepu', 'anc_cloisters', 'anc_lingxing',
    ]);
    for (const sp of spaces) {
      const drawRect = (r, showLabel) => {
        const a = toPt(r.xMin, r.zMin);
        const b = toPt(r.xMax, r.zMax);
        ctx.fillStyle = sp.color + (sp.indoor ? '58' : '30');
        ctx.strokeStyle = sp.indoor ? 'rgba(246, 232, 190, 0.65)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = sp.indoor ? (isFull ? 1.8 : 1.1) : 1;
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        if (showLabel) {
          const cx = (a.x + b.x) * 0.5;
          const cy = (a.y + b.y) * 0.5;
          if (isFull || miniPriority.has(sp.id)) labels.push({ sp, cx, cy });
        }
      };
      drawRect(sp.rect, true);
      if (sp.extraRect) drawRect(sp.extraRect, false);
    }

    // Half-moon Panchi pond highlight
    const pondC = toPt(0, 14.5);
    ctx.fillStyle = 'rgba(42, 145, 138, 0.55)';
    ctx.beginPath();
    ctx.arc(pondC.x, pondC.y, 9.5 * pondC.scale, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();

    // Modern Real-World Architectural Footprints on 2D Floorplan: 200m Track + 4 Courts + East 5 Rows
    if (era === 'modern') {
      const trA = toPt(-68.0, -78.0);
      const trB = toPt(-25.0, 10.0);
      const trW = trB.x - trA.x;
      const trH = trB.y - trA.y;
      const trR = trW * 0.48;
      ctx.fillStyle = 'rgba(176, 68, 50, 0.45)';
      ctx.beginPath();
      ctx.roundRect(trA.x, trA.y, trW, trH, trR);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 128, 86, 0.72)';
      for (const [cx, cz] of [[-52.6, -47.7], [-40.4, -47.7], [-52.6, -20.3], [-40.4, -20.3]]) {
        const c1 = toPt(cx - 5.1, cz - 10.7);
        const c2 = toPt(cx + 5.1, cz + 10.7);
        ctx.fillRect(c1.x, c1.y, c2.x - c1.x, c2.y - c1.y);
      }
      ctx.fillStyle = 'rgba(220, 228, 236, 0.24)';
      for (const [x1, z1, x2, z2] of [
        [57.1, -22.6, 71.8, 6.6], [46.0, -47.0, 75.2, -36.0], [46.0, -67.0, 72.0, -56.0], [46.0, -85.2, 67.6, -73.8],
        [42.0, -69.5, 45.2, -21.5], [51.0, -5.7, 54.2, 6.7], [-19.2, 34.3, -16.4, 40.1], [-25.1, -91.3, -21.9, -84.7],
        [28.6, 44.5, 32.8, 47.8],
        [-61.0, -90.5, -32.0, -79.5], [2.0, -90.5, 31.0, -79.5], [-28.5, -103.0, 0.5, -92.0],
        [-89, 18.5, -51, 44.5], [-50, 15.5, -21, 26.5],
      ]) {
        const b1 = toPt(x1, z1);
        const b2 = toPt(x2, z2);
        ctx.fillRect(b1.x, b1.y, b2.x - b1.x, b2.y - b1.y);
      }
      // North-end Flagpole Podium marker inside north D-zone (-46.5, -67.2)
      const fp1 = toPt(-49.2, -69.2);
      const fp2 = toPt(-43.8, -65.2);
      ctx.fillStyle = 'rgba(248, 210, 96, 0.55)';
      ctx.fillRect(fp1.x, fp1.y, fp2.x - fp1.x, fp2.y - fp1.y);
      // Draw Pingjiang Academy Archway White Wall along x=43.6 (3 archway openings) + return to SE wall (47, 14)
      ctx.strokeStyle = 'rgba(240, 212, 130, 0.65)';
      ctx.lineWidth = isFull ? 2.2 : 1.3;
      ctx.beginPath();
      for (const [ax1, az1, ax2, az2] of [
        [43.6, -21.5, 43.6, -20.2],
        [43.6, -17.2, 43.6, -11.4],
        [43.6, -5.8,  43.6,  7.5],
        [43.6, 11.5,  43.6, 14.0],
        [43.6, 14.0,  47.0, 14.0],
      ]) {
        const p1 = toPt(ax1, az1);
        const p2 = toPt(ax2, az2);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
      ctx.stroke();
    }

    // Draw the names last. Small or crowded rooms remain selectable in the list.
    ctx.font = `600 ${isFull ? 12 : 9}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(14,20,28,.9)';
    const placed = [];
    labels.sort((a, b) => Number(b.sp.indoor) - Number(a.sp.indoor));
    for (const { sp, cx, cy } of labels) {
      const caption = sp.shortName;
      const half = ctx.measureText(caption).width / 2 + 3;
      if (placed.some((p) => Math.abs(p.cx - cx) < p.half + half && Math.abs(p.cy - cy) < (isFull ? 17 : 13))) continue;
      placed.push({ cx, cy, half });
      ctx.fillStyle = sp.indoor ? '#f8ecd0' : '#e1e9ee';
      ctx.strokeText(caption, cx, cy);
      ctx.fillText(caption, cx, cy);
    }

    // Compass N tag
    ctx.fillStyle = 'rgba(224, 184, 92, 0.78)';
    ctx.font = `bold ${isFull ? 12 : 10}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('N ↑', pad, pad + 6);

    staticBgCache.set(key, bg);
    return bg;
  }

  function drawMap(canvas, isFull) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.drawImage(getStaticFloorplanCanvas(W, H, isFull), 0, 0);
    if (!hasView) return;

    const pad = isFull ? 24 : 10;
    const clampedX = Math.max(CAMPUS_BOUNDS.xMin, Math.min(CAMPUS_BOUNDS.xMax, viewX));
    const clampedZ = Math.max(CAMPUS_BOUNDS.zMin, Math.min(CAMPUS_BOUNDS.zMax, viewZ));
    const pt = worldToCanvas(clampedX, clampedZ, W, H, pad);
    const angle = Math.PI * 0.5 - viewYaw;
    const coneR = isFull ? 36 : 20;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.arc(pt.x, pt.y, coneR, angle - 0.48, angle + 0.48);
    ctx.closePath();
    ctx.fillStyle = 'rgba(240, 196, 92, 0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 216, 130, 0.62)';
    ctx.lineWidth = isFull ? 1.4 : 1.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isFull ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#f5c85c';
    ctx.fill();
    ctx.lineWidth = isFull ? 1.8 : 1.3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  function handleCanvasClick(canvas, e, isFull) {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const pad = isFull ? 24 : 10;

    const wpt = canvasToWorld(cx, cy, canvas.width, canvas.height, pad);
    selectSpace(getSpaceAt(wpt.x, wpt.z, era));
  }

  function clearChoice() {
    pendingSpace = null;
    if (spaceChoiceEl) spaceChoiceEl.hidden = true;
    if (placeSelect) placeSelect.value = '';
  }

  function openFull() {
    if (!fullDialog || fullDialog.open) return;
    clearChoice();
    fullDialog.showModal();
    drawMap(fullCanvas, true);
  }

  function selectSpace(space) {
    if (!space) return;
    if (isControlling() && spaceChoiceEl) {
      openFull();
      pendingSpace = space;
      if (placeSelect) placeSelect.value = space.id;
      const title = spaceChoiceEl.querySelector('[data-choice-title]');
      if (title) title.textContent = `前往 ${space.shortName}`;
      spaceChoiceEl.hidden = false;
    } else {
      onFlyToSpace(space);
      if (fullDialog?.open) fullDialog.close();
    }
  }

  fullDialog?.addEventListener('close', clearChoice);
  placeSelect?.addEventListener('change', () => {
    const space = CAMPUS_SPACES[era].find((s) => s.id === placeSelect.value);
    if (space) selectSpace(space);
    else clearChoice();
  });

  if (miniCanvas) {
    miniCanvas.addEventListener('click', (e) => handleCanvasClick(miniCanvas, e, false));
  }
  if (fullCanvas) {
    fullCanvas.addEventListener('click', (e) => handleCanvasClick(fullCanvas, e, true));
  }

  for (const [action, go] of [['walk', onWalkToSpace], ['tp', onTeleportToSpace]]) {
    spaceChoiceEl?.querySelector(`[data-choice-${action}]`)?.addEventListener('click', () => {
      if (pendingSpace && isControlling()) go(pendingSpace);
      clearChoice();
      if (fullDialog?.open) fullDialog.close();
    });
  }
  spaceChoiceEl?.querySelector('[data-choice-cancel]')?.addEventListener('click', clearChoice);

  function setEra(nextEra) {
    era = nextEra;
    clearChoice();
    const label = era === 'modern' ? '平江校园' : '长洲县学';
    if (captionEl) captionEl.textContent = `${label} · 情景模拟，点击地图或选择地点`;
    placeSelect?.replaceChildren(new Option('选择地点…', ''), ...CAMPUS_SPACES[era].map(
      (space) => new Option(space.shortName, space.id)
    ));
    if (!isMiniCollapsed) drawMap(miniCanvas, false);
    if (fullDialog?.open) drawMap(fullCanvas, true);
  }

  setEra(era);
  function syncHeadingLabel(yaw) {
    const next = (Math.round(yaw * 4 / Math.PI) + 8) % 8;
    if (next === heading || !Number.isFinite(next)) return;
    heading = next;
    for (const label of directionLabels) label.textContent = '面向' + directions[next];
  }

  return {
    setEra,
    isMiniOpen() {
      return !isMiniCollapsed;
    },
    openMini() {
      return setMiniOpen(true);
    },
    closeMini() {
      return setMiniOpen(false);
    },
    toggleMini() {
      return setMiniOpen(isMiniCollapsed);
    },
    openFull,
    updateDirection(yaw) {
      syncHeadingLabel(yaw);
    },
    updateView(pos, yaw) {
      syncHeadingLabel(yaw);
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && Number.isFinite(yaw)) {
        viewX = pos.x;
        viewZ = pos.z;
        viewYaw = yaw;
        hasView = true;
      }
      if (!hasView) return;
      const posChanged = Math.hypot(viewX - lastDrawnX, viewZ - lastDrawnZ) > 0.15;
      const yawDiff = Math.abs(Math.atan2(Math.sin(viewYaw - lastDrawnYaw), Math.cos(viewYaw - lastDrawnYaw)));
      if (!posChanged && yawDiff <= 0.012) return;
      lastDrawnX = viewX;
      lastDrawnZ = viewZ;
      lastDrawnYaw = viewYaw;
      if (!isMiniCollapsed && miniCanvas) drawMap(miniCanvas, false);
      if (fullDialog?.open && fullCanvas) drawMap(fullCanvas, true);
    },
  };
}
