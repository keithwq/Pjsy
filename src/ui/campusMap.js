import {
  CAMPUS_BOUNDS,
  CAMPUS_SPACES,
  EBIKE_PARKING_SLOTS,
  isSouthGateOpen,
} from '../world/campusRegistry.js';

/**
 * Interactive Dual-Era Real-Time Campus Floorplan Map (Mini-Map + Full-View Interactive Map)
 * - Pure Canvas 2D vector rendering (0 extra textures, throttled ~12Hz for office iGPUs)
 * - 1:1 coordinate projection from campusRegistry.js
 * - Shows live students (cyan), teachers (gold), parents (orange), parked e-bikes, gate status, and player cone
 * - Click any space to fly in (Orbit) or Walk/Teleport (Controlled Actor); click any dot to inspect/takeover!
 */

const WORLD_W = CAMPUS_BOUNDS.xMax - CAMPUS_BOUNDS.xMin;
const WORLD_H = CAMPUS_BOUNDS.zMax - CAMPUS_BOUNDS.zMin;

export function createCampusMap({
  miniCanvas,
  fullCanvas,
  miniWrap,
  fullDialog,
  statsEl,
  spaceChoiceEl,
  onFlyToSpace,
  onWalkToSpace,
  onTeleportToSpace,
  onPickActor,
  onMiniVisibilityChange,
}) {
  let era = 'modern';
  let isMiniCollapsed = window.innerWidth <= 820;
  let lastDrawTime = 0;
  let cachedActors = [];
  let cachedEbikeCount = 0;
  let cachedPlayerPos = { x: 0, z: 20 };
  let cachedPlayerYaw = 0;
  let hasControlledActor = false;
  let pendingSpace = null;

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
    const placedLabels = [];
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
          if (!isFull) {
            if (!miniPriority.has(sp.id)) return;
            const collides = placedLabels.some(
              (p) => Math.abs(p.x - cx) < 52 && Math.abs(p.y - cy) < 16
            );
            if (collides) return;
          }
          placedLabels.push({ x: cx, y: cy });
          ctx.fillStyle = sp.indoor ? '#f8ecd0' : 'rgba(232, 236, 240, 0.82)';
          ctx.font = `${isFull ? '600 11px' : '500 8.5px'} "PingFang SC", "Microsoft YaHei", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sp.shortName, cx, cy);
        }
      };
      drawRect(sp.rect, true);
      if (sp.extraRect) drawRect(sp.extraRect, isFull);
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
      // Draw L-shaped interior courtyard wall (墙) on 2D floorplan
      ctx.strokeStyle = 'rgba(240, 212, 130, 0.65)';
      ctx.lineWidth = isFull ? 2.2 : 1.3;
      const lw1 = toPt(1.2, -78.5);
      const lw2 = toPt(1.2, -69.5);
      const lw3 = toPt(14.5, -69.5);
      const lw4 = toPt(18.5, -69.5);
      const lw5 = toPt(42.2, -69.5);
      ctx.beginPath();
      ctx.moveTo(lw1.x, lw1.y);
      ctx.lineTo(lw2.x, lw2.y);
      ctx.lineTo(lw3.x, lw3.y);
      ctx.moveTo(lw4.x, lw4.y);
      ctx.lineTo(lw5.x, lw5.y);
      // Pingjiang Academy Archway White Wall along x=43.6 (3 archway openings) + return to SE wall (47, 14)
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
    const pad = isFull ? 24 : 10;

    // Blit pre-rendered static floorplan in 1 GPU-accelerated drawImage call (cuts 90% of 2D canvas CPU work!)
    ctx.drawImage(getStaticFloorplanCanvas(W, H, isFull), 0, 0);

    const toPt = (x, z) => worldToCanvas(x, z, W, H, pad);

    // Modern z=48 Flanking Main Gateways ([-10.2..-4.8] & [4.8..10.2]) & East Gate ([20.5..27.5])
    if (era === 'modern') {
      const gateColor = isSouthGateOpen() ? '#34d399' : '#f87171';
      ctx.strokeStyle = gateColor;
      ctx.lineWidth = isFull ? 4 : 2.5;
      for (const [gx0, gx1] of [[-10.2, -4.8], [4.8, 10.2]]) {
        const gL = toPt(gx0, 48.0);
        const gR = toPt(gx1, 48.0);
        ctx.beginPath();
        ctx.moveTo(gL.x, gL.y);
        ctx.lineTo(gR.x, gR.y);
        ctx.stroke();
      }

      // Grand Double-Leaf Iron Gate 大铁门 [33.8..42.6] & Side Pedestrian Wicket Gate 便门 [43.5..46.0]
      const egL = toPt(33.8, 48.0);
      const egR = toPt(42.6, 48.0);
      ctx.strokeStyle = gateColor;
      ctx.beginPath();
      ctx.moveTo(egL.x, egL.y);
      ctx.lineTo(egR.x, egR.y);
      ctx.stroke();

      const wkL = toPt(43.6, 48.0);
      const wkR = toPt(46.6, 48.0);
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(wkL.x, wkL.y);
      ctx.lineTo(wkR.x, wkR.y);
      ctx.stroke();

      // Parked E-Bikes (orange squares) along Ganjiang East Road
      if (cachedEbikeCount > 0) {
        ctx.fillStyle = '#f59e0b';
        const cnt = Math.min(cachedEbikeCount, EBIKE_PARKING_SLOTS.length);
        for (let i = 0; i < cnt; i++) {
          const [ex, ez] = EBIKE_PARKING_SLOTS[i];
          const p = toPt(ex, ez);
          const sz = isFull ? 5 : 3;
          ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
        }
      }
    }

    // Live Actor Heat Dots
    for (const a of cachedActors) {
      const p = toPt(a.rig.root.position.x, a.rig.root.position.z);
      const r = a.controlledByPlayer ? (isFull ? 6.5 : 4.2) : (isFull ? 4.2 : 2.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (a.controlledByPlayer) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      } else if (a.role === 'teacher') {
        ctx.fillStyle = '#f5c542';
        ctx.fill();
      } else if (a.role === 'parent' || a.role === 'guard') {
        ctx.fillStyle = '#fb923c';
        ctx.fill();
      } else {
        ctx.fillStyle = '#4de0d2';
        ctx.fill();
      }
    }

    // Player / Camera Position & Direction Cone
    if (cachedPlayerPos) {
      const pp = toPt(cachedPlayerPos.x, cachedPlayerPos.z);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(-cachedPlayerYaw + Math.PI / 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, isFull ? 22 : 14, -0.45, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, isFull ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function handleCanvasClick(canvas, e, isFull) {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const pad = isFull ? 24 : 10;

    // 1. Check clicked actor dot first (in full map)
    if (isFull && onPickActor) {
      for (const a of cachedActors) {
        if (a.role !== 'student' && a.role !== 'teacher') continue;
        const p = worldToCanvas(a.rig.root.position.x, a.rig.root.position.z, canvas.width, canvas.height, pad);
        if (Math.hypot(p.x - cx, p.y - cy) <= 10) {
          onPickActor(a);
          if (fullDialog?.open) fullDialog.close();
          return;
        }
      }
    }

    // 2. Check clicked campus space polygon
    const wpt = canvasToWorld(cx, cy, canvas.width, canvas.height, pad);
    const spaces = CAMPUS_SPACES[era] || CAMPUS_SPACES.modern;
    let hitSpace = null;
    for (const sp of spaces) {
      const r = sp.rect;
      if (wpt.x >= r.xMin && wpt.x <= r.xMax && wpt.z >= r.zMin && wpt.z <= r.zMax) {
        hitSpace = sp;
        break;
      }
      if (sp.extraRect) {
        const er = sp.extraRect;
        if (wpt.x >= er.xMin && wpt.x <= er.xMax && wpt.z >= er.zMin && wpt.z <= er.zMax) {
          hitSpace = sp;
          break;
        }
      }
    }

    if (!hitSpace) return;

    if (hasControlledActor && spaceChoiceEl) {
      pendingSpace = hitSpace;
      const title = spaceChoiceEl.querySelector('[data-choice-title]');
      if (title) title.textContent = `前往：${hitSpace.name}`;
      spaceChoiceEl.hidden = false;
    } else if (onFlyToSpace) {
      onFlyToSpace(hitSpace);
      if (isFull && fullDialog?.open) fullDialog.close();
    }
  }

  if (miniCanvas) {
    miniCanvas.addEventListener('click', (e) => handleCanvasClick(miniCanvas, e, false));
  }
  if (fullCanvas) {
    fullCanvas.addEventListener('click', (e) => handleCanvasClick(fullCanvas, e, true));
  }

  if (spaceChoiceEl) {
    spaceChoiceEl.querySelector('[data-choice-walk]')?.addEventListener('click', () => {
      if (pendingSpace && onWalkToSpace) onWalkToSpace(pendingSpace);
      spaceChoiceEl.hidden = true;
      if (fullDialog?.open) fullDialog.close();
    });
    spaceChoiceEl.querySelector('[data-choice-tp]')?.addEventListener('click', () => {
      if (pendingSpace && onTeleportToSpace) onTeleportToSpace(pendingSpace);
      spaceChoiceEl.hidden = true;
      if (fullDialog?.open) fullDialog.close();
    });
    spaceChoiceEl.querySelector('[data-choice-cancel]')?.addEventListener('click', () => {
      spaceChoiceEl.hidden = true;
    });
  }

  function updateStatsText() {
    if (!statsEl) return;
    let indoor = 0;
    let sports = 0;
    let outsideGate = 0;
    for (const a of cachedActors) {
      const { x, z } = a.rig.root.position;
      if (era === 'modern' && z > 48.0) outsideGate += 1;
      else if (era === 'modern' && x >= -75 && x <= -24 && z >= -81 && z <= 12.5) sports += 1;
      else if (
        (Math.abs(x) <= 14.5 && z <= -17.0 && z >= -30.5) ||
        (era === 'modern' && x >= 30.0 && x <= 42.0 && z <= 4.0 && z >= -26.0) ||
        (era === 'modern' && x >= -45.0 && x <= -21.0 && z <= 44.5 && z >= 34.6) ||
        (era === 'ancient' && z <= -44.2 && z >= -53.2 && Math.abs(x) <= 14.0) ||
        (era === 'ancient' && Math.abs(x) >= 22.8 && Math.abs(x) <= 28.0 && z <= -3.0 && z >= -27.0)
      ) {
        indoor += 1;
      }
    }
    if (era === 'modern') {
      const gateStr = isSouthGateOpen() ? '南门已开' : '南门关闭';
      statsEl.textContent = `${gateStr} · 室内 ${indoor} 人 · 西侧操场 ${sports} 人 · 门外 ${outsideGate} 人 / ${cachedEbikeCount} 辆电动车`;
    } else {
      statsEl.textContent = `室内讲学/廊庑 ${indoor} 人 · 庭院射圃与街道 ${Math.max(0, cachedActors.length - indoor)} 人`;
    }
  }

  if (!isMiniCollapsed && miniCanvas) {
    drawMap(miniCanvas, false);
  }

  return {
    setEra(nextEra) {
      era = nextEra;
      lastDrawTime = 0;
    },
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
    openFull() {
      if (fullDialog && !fullDialog.open) {
        if (spaceChoiceEl) spaceChoiceEl.hidden = true;
        fullDialog.showModal();
        drawMap(fullCanvas, true);
        updateStatsText();
      }
    },
    update(nowMs, { actors, ebikeCount, playerPos, playerYaw, controlled }) {
      cachedActors = actors || [];
      cachedEbikeCount = ebikeCount || 0;
      cachedPlayerPos = playerPos;
      cachedPlayerYaw = playerYaw;
      hasControlledActor = !!controlled;

      // Throttle canvas redraw to ~12 Hz (ultra-lightweight on office iGPUs!)
      if (nowMs - lastDrawTime < 85) return;
      lastDrawTime = nowMs;

      if (!isMiniCollapsed && miniCanvas) {
        drawMap(miniCanvas, false);
      }
      if (fullDialog?.open && fullCanvas) {
        drawMap(fullCanvas, true);
        updateStatsText();
      }
    },
  };
}
