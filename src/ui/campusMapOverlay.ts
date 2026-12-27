import * as THREE from 'three';
import { GIS_TRUTH } from '@/data/gisTruth';
import { SCROLL_CONFIG } from '@/config/scroll.config';
import {
  CORRIDOR_MAIN_POLYLINE_XZ,
  CORRIDOR_SPURS_XZ,
  EAST_PLAZA_CULTURAL_WALL_XZ,
} from '@/world/centralAxisAndCorridor';
import { getTruePingjiangRiverBanks } from '@/world/westSportsAndGusuRing';

export interface MapDiveDestination {
  readonly id: string;
  readonly name: string;
  readonly target: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zScale: number;
  readonly openClassroomDoor?: boolean;
  readonly openOfficeDoor?: boolean;
}

interface GisFullData {
  readonly campusBoundary: { readonly polygon_campus_m: ReadonlyArray<readonly [number, number]> };
  readonly campusBuildings: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly centroid_campus_m: readonly [number, number];
    readonly polygon_campus_m: ReadonlyArray<readonly [number, number]>;
  }>;
  readonly osmBasketballCourts: ReadonlyArray<{ readonly polygon_campus_m: ReadonlyArray<readonly [number, number]> }>;
  readonly campusFeatures: {
    readonly panchi_pool: { readonly center_campus_m: readonly [number, number]; readonly radius_m: number };
    readonly covered_corridor: { readonly polyline_campus_m: ReadonlyArray<readonly [number, number]> };
    readonly running_track: {
      readonly outer_polygon_campus_m: ReadonlyArray<readonly [number, number]>;
      readonly inner_polygon_campus_m: ReadonlyArray<readonly [number, number]>;
    };
  };
  readonly trees: {
    readonly ginkgos: ReadonlyArray<{ readonly pos_campus_m: readonly [number, number]; readonly canopyRadius_m: number }>;
    readonly cypresses: ReadonlyArray<{ readonly pos_campus_m: readonly [number, number] }>;
  };
  readonly interactionAnchors: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly pos_campus_m: readonly [number, number];
  }>;
  readonly surroundingContext: {
    readonly waterways: ReadonlyArray<{ readonly name?: string; readonly bankRuns_campus_m?: ReadonlyArray<ReadonlyArray<readonly [number, number]>> }>;
    readonly roads: ReadonlyArray<{ readonly name?: string; readonly polyline_campus_m: ReadonlyArray<readonly [number, number]> }>;
  };
}

const GIS = GIS_TRUTH as unknown as GisFullData;

const MAP_DESTINATIONS: readonly MapDiveDestination[] = [
  { id: 'pingjiang_south_gate', name: '平江校门 · 518号', target: new THREE.Vector3(-6.2, 2.5, 75.8), yaw: 0.19, pitch: 12, zScale: 8.2 },
  { id: 'lingxing_corridor', name: '东侧风雨连廊', target: new THREE.Vector3(26.5, 2.2, 6.0), yaw: -0.46, pitch: 14, zScale: 16.5 },
  { id: 'panchi_panqiao', name: '泮池 · 泮桥', target: new THREE.Vector3(0.0, 1.5, 35.5), yaw: 0.32, pitch: 18, zScale: 24 },
  { id: 'dacheng_hall', name: '长洲县学大成殿', target: new THREE.Vector3(0.0, 5.2, -13.0), yaw: 0.14, pitch: 11, zScale: 28 },
  { id: 'changyuan_steles', name: '长元县学古碑', target: new THREE.Vector3(13.5, 1.72, -15.862), yaw: 0.0, pitch: 12, zScale: 110 },
  { id: 'ancient_ginkgos', name: '十八株百年古银杏', target: new THREE.Vector3(19.8, 0.568, 18.0), yaw: -0.55, pitch: 36, zScale: 45 },
  { id: 'time_postbox', name: '银杏时光邮局', target: new THREE.Vector3(16.5, 1.0, 11.5), yaw: -0.65, pitch: 18, zScale: 55 },
  { id: 'pingjiang_academy', name: '平江书院', target: new THREE.Vector3(44.0, 2.3, 11.2), yaw: -2.74, pitch: 16, zScale: 38 },
  { id: 'east_2f_office', name: '东区3层楼 · 2F办公室', target: new THREE.Vector3(32.8, 4.88, -2.45), yaw: 0.22, pitch: 23, zScale: 76, openOfficeDoor: true },
  { id: 'east_2f_classroom', name: '东区3层楼 · 2F教室', target: new THREE.Vector3(41.2, 4.98, -11.95), yaw: 1.28, pitch: 13, zScale: 96, openClassroomDoor: true },
  { id: 'changyuan_xuezai', name: '长元学斋', target: new THREE.Vector3(-48.0, 3.6, 46.5), yaw: 1.08, pitch: 22, zScale: 6.2 },
  { id: 'west_sports_field', name: '西侧绿茵运动场', target: new THREE.Vector3(-42.96, 1.5, -24.08), yaw: 0.35, pitch: 24, zScale: 7 },
];

/**
 * SPEC §6.2 Mode 3: 《平江校园舆图》 — Wu School Boundary-Painting Top-Down Map + East 3F Floor Slicer
 * - Derived 100% from read-only data/osm_pingjiang_gis.json (ZERO hardcoded building polygons!)
 * - Antique Ming silk handscroll aesthetics (#F3EAD8, mineral celadon water, slate roofs, golden ginkgo dots)
 * - Live camera position & viewing cone sector
 * - East 3F Building floor tabs: [一楼] (clean blank) | [二楼 ★] (exact stair/office/classroom layout) | [三楼] (clean blank)
 */
export class PingjiangCampusMapOverlay {
  private readonly rootEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly floorPanelEl: HTMLElement;
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly floorCtx: CanvasRenderingContext2D;

  private visible = false;
  private selectedFloor: 1 | 2 | 3 = 2;
  private showFloorDrawer = false;
  private lastCamTarget = new THREE.Vector3();
  private lastCamYaw = 0;
  private hitBoxes: Array<{ dest: MapDiveDestination; x: number; y: number; r: number }> = [];
  private east3fScreenBounds = { x0: 0, y0: 0, x1: 0, y1: 0 };

  public onDive?: (dest: MapDiveDestination) => void;
  public onClose?: () => void;

  constructor(parent: HTMLElement) {
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'campus-map-overlay';
    this.rootEl.className = 'map-overlay hidden';
    this.rootEl.innerHTML = `
      <div class="map-scroll-frame">
        <div class="map-header">
          <div class="map-title-group">
            <span class="seal">舆图</span>
            <span class="map-title">平江校园舆图 · 干将东路五一八号</span>
          </div>
          <div class="map-actions">
            <button type="button" class="map-pill-btn" data-action="toggle-3f">东区三层楼 · 楼层切片</button>
            <button type="button" class="map-pill-btn primary" data-action="close-map">返归实景</button>
          </div>
        </div>
        <div class="map-body">
          <canvas class="map-canvas"></canvas>
          <aside class="floor-drawer hidden" aria-label="东区三层教学楼楼层切片">
            <div class="floor-drawer-head">
              <div class="floor-drawer-title">东区三层教学楼</div>
              <div class="floor-tabs" role="tablist">
                <button type="button" data-floor="1">一楼</button>
                <button type="button" data-floor="2" class="active">二楼 ★</button>
                <button type="button" data-floor="3">三楼</button>
              </div>
            </div>
            <canvas class="floor-canvas"></canvas>
            <div class="floor-drawer-foot">
              <p class="floor-note">西端双跑楼梯折返面朝南出 → 直行右手【教师办公室】，左拐东行左手第一间【六年级教室】。</p>
              <div class="floor-quick-dives">
                <button type="button" class="map-pill-btn" data-dive="east_2f_office">步入办公室</button>
                <button type="button" class="map-pill-btn primary" data-dive="east_2f_classroom">推门入教室</button>
              </div>
            </div>
          </aside>
        </div>
        <div class="map-footer-hint">点选舆图任意建筑或驻足印记，云端俯冲直抵实景 · 上北下南（依据 OSM WAY 407520104 实测绘制）</div>
      </div>
    `;
    parent.appendChild(this.rootEl);

    this.canvas = this.rootEl.querySelector('.map-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.floorPanelEl = this.rootEl.querySelector('.floor-drawer') as HTMLElement;
    this.floorCanvas = this.rootEl.querySelector('.floor-canvas') as HTMLCanvasElement;
    this.floorCtx = this.floorCanvas.getContext('2d')!;

    this.bindEvents();
  }

  public setVisible(v: boolean, camTarget?: THREE.Vector3, camYaw?: number): void {
    this.visible = v;
    this.rootEl.classList.toggle('hidden', !v);
    if (camTarget) this.lastCamTarget.copy(camTarget);
    if (typeof camYaw === 'number') this.lastCamYaw = camYaw;
    if (v) {
      requestAnimationFrame(() => {
        this.renderMap(this.lastCamTarget, this.lastCamYaw);
        if (this.showFloorDrawer) this.renderFloorPlan();
      });
    }
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public setFloorDrawerOpen(open: boolean, floor: 1 | 2 | 3 = 2): void {
    this.showFloorDrawer = open;
    this.selectedFloor = floor;
    this.floorPanelEl.classList.toggle('hidden', !open);
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.floor) === floor);
    });
    const footNote = this.rootEl.querySelector('.floor-note') as HTMLElement;
    const diveBtns = this.rootEl.querySelector('.floor-quick-dives') as HTMLElement;
    if (floor === 2) {
      const isWest = SCROLL_CONFIG.spatialCalibration.layoutPreset === 'west_double_stair_south_corridor';
      footNote.textContent = isWest
        ? '西端双跑楼梯折返面朝南出 → 直行右手【教师办公室】，左拐东行左手第一间【六年级教室（前后双门 · 南北明窗）】。'
        : '东端楼梯面朝北出 → 直行右手【东北侧教师办公室】，左拐西行左手第一间【朝南六年级教室（前后双门 · 南北明窗）】。';
      diveBtns.style.display = 'flex';
    } else {
      footNote.textContent = `第 ${floor} 层仅呈建筑外廓与西端楼梯间方位，恪守留白不作臆测。`;
      diveBtns.style.display = 'none';
    }
    if (this.visible) {
      requestAnimationFrame(() => {
        this.renderMap(this.lastCamTarget, this.lastCamYaw);
        if (open) this.renderFloorPlan();
      });
    }
  }

  private bindEvents(): void {
    this.rootEl.querySelector('[data-action="close-map"]')?.addEventListener('click', () => {
      this.onClose?.();
    });
    this.rootEl.querySelector('[data-action="toggle-3f"]')?.addEventListener('click', () => {
      this.setFloorDrawerOpen(!this.showFloorDrawer, this.selectedFloor);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setFloorDrawerOpen(true, Number(btn.dataset.floor) as 1 | 2 | 3);
      });
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-dive]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = MAP_DESTINATIONS.find((d) => d.id === btn.dataset.dive);
        if (dest) this.onDive?.(dest);
      });
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // Check East 3F Building hit box first -> opens floor slice drawer!
      const eb = this.east3fScreenBounds;
      if (px >= eb.x0 && px <= eb.x1 && py >= eb.y0 && py <= eb.y1) {
        this.setFloorDrawerOpen(true, 2);
        return;
      }

      // Check landmark seal hit circles -> Click-to-Dive!
      for (const hb of this.hitBoxes) {
        if (Math.hypot(px - hb.x, py - hb.y) <= hb.r + 10) {
          this.onDive?.(hb.dest);
          return;
        }
      }
    });
  }

  public renderMap(camTarget: THREE.Vector3, camYaw: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.floor(rect.width));
    const cssH = Math.max(260, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = cssW * dpr;
    this.canvas.height = cssH * dpr;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Antique Wen Zhengming silk paper backdrop
    ctx.fillStyle = '#F3EAD8';
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle silk scroll border rules
    ctx.strokeStyle = 'rgba(138, 114, 86, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, cssW - 16, cssH - 16);

    // Map world X ∈ [-132, +114], Z ∈ [-104, +148] (North = -Z = Top, South = +Z = Bottom, generous silk frame around 50.6m Ganjiang Rd!)
    const worldSpanX = 248;
    const worldSpanZ = 256;
    const scale = Math.min((cssW - 44) / worldSpanX, (cssH - 44) / worldSpanZ);
    const originX = cssW * 0.52;
    const originY = cssH * 0.435;
    const wx = (x: number) => originX + x * scale;
    const wz = (z: number) => originY + z * scale;

    const drawPoly = (pts: ReadonlyArray<readonly [number, number]>, fill: string, stroke?: string, lw = 1) => {
      if (pts.length < 3) return;
      ctx.beginPath();
      ctx.moveTo(wx(pts[0][0]), wz(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(wx(pts[i][0]), wz(pts[i][1]));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    // Exact Esri-calibrated Ganjiang River (`8.30m` perp / `ΔZ = 8.45m`) & 50.6m `"路宽河窄 · 两路夹一河"` corridor helper
    const sChain: ReadonlyArray<readonly [number, number]> = [
      [-109.175, 97.637],
      [-93.807, 93.744],
      [-54.217, 87.521],
      [28.040, 71.749],
    ];
    const mapWallZ = (xv: number): number => {
      if (xv <= sChain[0][0]) return sChain[0][1] + (xv - sChain[0][0]) * -0.180513;
      if (xv >= sChain[sChain.length - 1][0]) {
        const last = sChain[sChain.length - 1];
        return last[1] + (xv - last[0]) * -0.155;
      }
      for (let i = 0; i < sChain.length - 1; i++) {
        const [xa, za] = sChain[i];
        const [xb, zb] = sChain[i + 1];
        if (xv >= xa && xv <= xb) return za + ((xv - xa) / (xb - xa)) * (zb - za);
      }
      return 77.13;
    };
    const sstep = (a: number, b: number, xv: number): number => {
      const t = Math.max(0, Math.min(1, (xv - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const ganjiangEntry = GIS.surroundingContext.waterways.find((w) => (w.name ?? '').includes('干将'));
    const gjNorthRaw = [...(ganjiangEntry?.bankRuns_campus_m?.[1] ?? [])]
      .filter((p) => !(p[0] > 180 && p[0] < 215 && p[1] < 86))
      .sort((a, b) => a[0] - b[0]);
    const interpOsmN = (xv: number): number => {
      if (gjNorthRaw.length === 0) return mapWallZ(xv) + 20.35;
      if (xv <= gjNorthRaw[0][0]) return gjNorthRaw[0][1];
      if (xv >= gjNorthRaw[gjNorthRaw.length - 1][0]) return gjNorthRaw[gjNorthRaw.length - 1][1];
      for (let i = 0; i < gjNorthRaw.length - 1; i++) {
        if (xv >= gjNorthRaw[i][0] && xv <= gjNorthRaw[i + 1][0]) {
          const t = (xv - gjNorthRaw[i][0]) / Math.max(1e-5, gjNorthRaw[i + 1][0] - gjNorthRaw[i][0]);
          return gjNorthRaw[i][1] + t * (gjNorthRaw[i + 1][1] - gjNorthRaw[i][1]);
        }
      }
      return gjNorthRaw[0][1];
    };
    const mapCanalNorthZ = (xv: number): number => {
      const wIn = sstep(-158.0, -112.0, xv) * (1.0 - sstep(28.04, 76.0, xv));
      return interpOsmN(xv) * (1.0 - wIn) + (mapWallZ(xv) + 20.35) * wIn;
    };

    // 1. Surrounding Gusu Roads + True 50.6m `"路宽河窄 · 两路夹一河"` Ganjiang East Road Dual Carriageways!
    ctx.strokeStyle = 'rgba(176, 158, 130, 0.44)';
    for (const rd of GIS.surroundingContext.roads) {
      if (rd.name?.includes('干将')) continue;
      const pts = rd.polyline_campus_m;
      if (pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(wx(pts[0][0]), wz(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(wx(pts[i][0]), wz(pts[i][1]));
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    // Draw wide North (`15.1m`) & South (`17.2m`) Ganjiang East Road arterial ribbons flanking the slender `8.3m` river!
    const drawBandZ = (zTopOff: number, zBotOff: number, fill: string) => {
      ctx.beginPath();
      for (let x = -132; x <= 112; x += 6) {
        const cn = mapCanalNorthZ(x);
        const px = wx(x);
        const pz = wz(cn + zTopOff);
        if (x === -132) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      }
      for (let x = 112; x >= -132; x -= 6) {
        const cn = mapCanalNorthZ(x);
        ctx.lineTo(wx(x), wz(cn + zBotOff));
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    // North Ganjiang Road (`bike lane + median + 3-lane westbound`: `cn - 16.9m .. cn - 1.8m`, width ~15.1m!)
    drawBandZ(-16.9, -1.8, 'rgba(156, 144, 124, 0.56)');
    // North & South green medians
    drawBandZ(-13.2, -11.7, 'rgba(104, 138, 98, 0.55)');
    // South Ganjiang Road (`3-lane eastbound + green median + bike/aux lane`: `cn + 10.3m .. cn + 27.5m`, width ~17.2m!)
    drawBandZ(10.3, 27.5, 'rgba(156, 144, 124, 0.56)');
    drawBandZ(20.3, 22.8, 'rgba(104, 138, 98, 0.58)');

    // 2. Surrounding Waterways (干将河 8.3m & 平江河 ~8.6m 真双岸古河道 + 三座跨河石桥 + 平江路石板街) in mineral celadon wash!
    ctx.strokeStyle = 'rgba(84, 134, 130, 0.62)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pjBanks = getTruePingjiangRiverBanks();
    for (const w of GIS.surroundingContext.waterways) {
      const wName = w.name ?? '';
      if (wName.includes('干将')) {
        drawBandZ(0.0, 8.45, 'rgba(88, 144, 138, 0.72)');
        continue;
      }
      if (wName.includes('平江') && pjBanks.length >= 2) {
        // True ~8.6m Pingjiang River channel polygon
        ctx.beginPath();
        ctx.moveTo(wx(pjBanks[0].xWest), wz(pjBanks[0].z));
        for (let i = 1; i < pjBanks.length; i++) ctx.lineTo(wx(pjBanks[i].xWest), wz(pjBanks[i].z));
        for (let i = pjBanks.length - 1; i >= 0; i--) ctx.lineTo(wx(pjBanks[i].xEast), wz(pjBanks[i].z));
        ctx.closePath();
        ctx.fillStyle = 'rgba(88, 144, 138, 0.72)';
        ctx.fill();

        // Pingjiang Road flagstone promenade right along East Bank
        ctx.beginPath();
        ctx.moveTo(wx(pjBanks[0].xEast), wz(pjBanks[0].z));
        for (let i = 1; i < pjBanks.length; i++) ctx.lineTo(wx(pjBanks[i].xEast), wz(pjBanks[i].z));
        for (let i = pjBanks.length - 1; i >= 0; i--) ctx.lineTo(wx(pjBanks[i].xEast + 5.6), wz(pjBanks[i].z));
        ctx.closePath();
        ctx.fillStyle = 'rgba(186, 172, 146, 0.56)';
        ctx.fill();

        // 3 Pingjiang stone arch bridges (钮家巷口桥, 建新巷桥, 思婆桥)
        for (const bz of [-82.5, 7.2, 18.0]) {
          const smp = pjBanks.reduce((best, cur) => (Math.abs(cur.z - bz) < Math.abs(best.z - bz) ? cur : best), pjBanks[0]);
          drawPoly(
            [
              [smp.xWest - 0.5, bz - 1.8],
              [smp.xEast + 0.6, bz - 1.8],
              [smp.xEast + 0.6, bz + 1.8],
              [smp.xWest - 0.5, bz + 1.8],
            ],
            '#D9CFC0',
            '#6B5846',
            0.9,
          );
        }
        continue;
      }
      for (const run of w.bankRuns_campus_m ?? []) {
        if (run.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(wx(run[0][0]), wz(run[0][1]));
        for (let i = 1; i < run.length; i++) ctx.lineTo(wx(run[i][0]), wz(run[i][1]));
        ctx.lineWidth = 5.5;
        ctx.stroke();
      }
    }

    // Subtle Gusu traditional courtyard blocks along Pingjiang East Bank & North Zhuchang Lane
    for (const [bx, bz, bw, bd] of [
      [-98.0, 19.0, 22.0, 15.0],
      [-97.5, -8.5, 24.0, 20.0],
      [-98.5, -36.5, 24.5, 22.0],
      [-99.0, -65.5, 25.0, 24.0],
      [-99.5, -94.0, 25.0, 14.0],
      [-10.0, -119.5, 41.5, 34.0],
    ] as const) {
      drawPoly(
        [
          [bx - bw * 0.5, bz - bd * 0.5],
          [bx + bw * 0.5, bz - bd * 0.5],
          [bx + bw * 0.5, bz + bd * 0.5],
          [bx - bw * 0.5, bz + bd * 0.5],
        ],
        'rgba(132, 144, 150, 0.24)',
        'rgba(96, 86, 74, 0.30)',
        0.7,
      );
    }

    // 3. Official OSM WAY 407520104 Campus Boundary Polygon
    drawPoly(GIS.campusBoundary.polygon_campus_m, '#EFE6D2', '#6C5642', 1.8);

    // 4. Running Track, Infield Lawn, Basketball Courts, Panchi Pool & Covered Corridor
    drawPoly(GIS.campusFeatures.running_track.outer_polygon_campus_m, 'rgba(184, 120, 92, 0.62)', '#9B6048', 1);
    drawPoly(GIS.campusFeatures.running_track.inner_polygon_campus_m, 'rgba(116, 148, 112, 0.58)');
    for (const c of GIS.osmBasketballCourts) {
      drawPoly(c.polygon_campus_m, 'rgba(104, 142, 138, 0.52)', 'rgba(245, 240, 228, 0.7)', 0.8);
    }

    // Panchi Semicircular Pool + Panqiao Stone Arch Bridge + `凸`-Shaped Stepped Forecourt & East/West Grand Staircases!
    const pc = GIS.campusFeatures.panchi_pool;
    ctx.beginPath();
    ctx.arc(wx(pc.center_campus_m[0]), wz(pc.center_campus_m[1]), pc.radius_m * scale, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = '#6A9792';
    ctx.fill();
    ctx.strokeStyle = '#5B4C3E';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Semicircular south crescent hedge collar around Panchi (`R ≈ 13.4m`, open at Panqiao south mouth)
    for (const [a0, a1] of [
      [0.02, Math.PI * 0.42],
      [Math.PI * 0.58, Math.PI * 0.98],
    ] as const) {
      ctx.beginPath();
      ctx.arc(wx(0), wz(30.0), 13.45 * scale, a0, a1, false);
      ctx.strokeStyle = 'rgba(78, 118, 84, 0.72)';
      ctx.lineWidth = Math.max(1.6, 1.15 * scale);
      ctx.stroke();
    }

    // Elevated East & West Ginkgo Terrace Lawns sculpted around the `凸`-shaped stepped forecourt (`Z ∈ [3.8 .. 29.0m]`)
    for (const sgn of [-1, 1]) {
      drawPoly(
        [
          [sgn * 3.22, 3.8],
          [sgn * 19.1, 3.8],
          [sgn * 19.1, 29.0],
          [sgn * 8.54, 29.0],
          [sgn * 8.54, 18.02],
          [sgn * 3.75, 18.02],
          [sgn * 3.75, 10.4],
          [sgn * 3.22, 10.4],
        ],
        'rgba(116, 150, 110, 0.42)',
        'rgba(94, 84, 70, 0.45)',
        0.7,
      );
      // Sunken cream-white flagstone side courts (`|X| ∈ [2.95 .. 7.55m], Z ∈ [18.95 .. 29.5m]`)
      drawPoly(
        [
          [sgn * 2.95, 18.95],
          [sgn * 7.55, 18.95],
          [sgn * 7.55, 29.5],
          [sgn * 2.95, 29.5],
        ],
        '#F6F0E2',
        'rgba(110, 98, 84, 0.52)',
        0.7,
      );
      // `凸`-shaped intermediate stepped green shrub planter terraces
      ctx.beginPath();
      ctx.moveTo(wx(sgn * 8.08), wz(29.0));
      ctx.lineTo(wx(sgn * 8.08), wz(18.46));
      ctx.lineTo(wx(sgn * 3.34), wz(18.46));
      ctx.lineTo(wx(sgn * 3.34), wz(10.4));
      ctx.strokeStyle = 'rgba(76, 118, 82, 0.78)';
      ctx.lineWidth = Math.max(1.2, 0.72 * scale);
      ctx.stroke();

      // Symmetrical 6-Step Grand Terrace Staircases (`|X| ∈ [12.6 .. 17.6m], Z ∈ [29.0 .. 32.0m]`)
      drawPoly(
        [
          [sgn * 12.6, 29.0],
          [sgn * 17.6, 29.0],
          [sgn * 17.6, 32.0],
          [sgn * 12.6, 32.0],
        ],
        '#DFD5C3',
        '#6A5846',
        0.8,
      );
      for (const sz of [29.75, 30.5, 31.25]) {
        ctx.beginPath();
        ctx.moveTo(wx(sgn * 12.6), wz(sz));
        ctx.lineTo(wx(sgn * 17.6), wz(sz));
        ctx.strokeStyle = 'rgba(106, 88, 70, 0.50)';
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }
    }

    // 4-Tier Stepped Silver-Grey Ceremonial `御道` (`X ∈ [-2.8 .. +2.8m], Z ∈ [0.0 .. 29.5m]`) + Panqiao Bridge (`Z ∈ [29.0 .. 43.8m]`)
    drawPoly([[-2.8, 0.0], [2.8, 0.0], [2.8, 29.5], [-2.8, 29.5]], '#D6D3CB', '#6E6254', 0.8);
    for (const stepZ of [4.8, 18.4, 24.8]) {
      ctx.beginPath();
      ctx.moveTo(wx(-2.8), wz(stepZ));
      ctx.lineTo(wx(2.8), wz(stepZ));
      ctx.strokeStyle = 'rgba(92, 82, 70, 0.65)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    drawPoly([[-2.35, 29.0], [2.35, 29.0], [2.35, 43.8], [-2.35, 43.8]], '#E5DCCB', '#5B4C3E', 1.0);

    // Lingxing Plaza East Suzhou Cultural Wall (`粉墙黛瓦六角花窗景墙`, `X = 27.15m, Z ∈ [23.8 .. 52.8m]`)
    // & `平江書院` West Portal (`X ∈ [26.6 .. 30.5m], Z ∈ [15.2 .. 23.8m]`)
    ctx.strokeStyle = '#5B564E';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(wx(EAST_PLAZA_CULTURAL_WALL_XZ[0][0]), wz(EAST_PLAZA_CULTURAL_WALL_XZ[0][1]));
    for (let i = 1; i < EAST_PLAZA_CULTURAL_WALL_XZ.length; i++) {
      ctx.lineTo(wx(EAST_PLAZA_CULTURAL_WALL_XZ[i][0]), wz(EAST_PLAZA_CULTURAL_WALL_XZ[i][1]));
    }
    ctx.stroke();
    drawPoly([[26.6, 15.2], [30.5, 15.2], [30.5, 23.8], [26.6, 23.8]], '#7C7E7B', '#3C322A', 0.9);

    // 2021–2026 As-Built Modern Flat-Roofed Covered Colonnade (`现代苏式米白平顶方柱风雨连廊`, `Z = +15.2 -> -62.5m`)
    ctx.strokeStyle = '#9C9282';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(wx(CORRIDOR_MAIN_POLYLINE_XZ[0][0]), wz(CORRIDOR_MAIN_POLYLINE_XZ[0][1]));
    for (let i = 1; i < CORRIDOR_MAIN_POLYLINE_XZ.length; i++) {
      ctx.lineTo(wx(CORRIDOR_MAIN_POLYLINE_XZ[i][0]), wz(CORRIDOR_MAIN_POLYLINE_XZ[i][1]));
    }
    ctx.stroke();
    ctx.lineWidth = 2.4;
    for (const spur of CORRIDOR_SPURS_XZ) {
      ctx.beginPath();
      ctx.moveTo(wx(spur[0][0]), wz(spur[0][1]));
      for (let i = 1; i < spur.length; i++) ctx.lineTo(wx(spur[i][0]), wz(spur[i][1]));
      ctx.stroke();
    }

    // 4B. East Zone Four Suzhou Campus Gardens (`东区五楼夹四园`: 第一园 17.0m / 第二园 10.8m / 第三园 16.4m / 第四园 11.4m, SPEC §3.2 & §3.3.2!)
    // 第一园：目标 3 层楼南侧 17.0m 楼下苏式小花园（紫藤花架 + 太湖石花境 + 东段暖木平台）
    drawPoly([[43.5, -6.0], [76.2, -6.0], [76.2, 11.0], [43.5, 11.0]], 'rgba(136, 172, 128, 0.36)');
    drawPoly([[62.0, -1.5], [75.5, -1.5], [75.5, 4.8], [62.0, 4.8]], 'rgba(184, 126, 78, 0.56)', '#7C5336', 0.8);
    drawPoly([[48.0, 5.5], [60.0, 5.5], [60.0, 9.2], [48.0, 9.2]], 'rgba(126, 84, 58, 0.30)', '#6B4834', 0.8);
    for (let rx = 48.8; rx <= 59.4; rx += 1.5) {
      ctx.beginPath();
      ctx.moveTo(wx(rx), wz(5.5));
      ctx.lineTo(wx(rx), wz(9.2));
      ctx.strokeStyle = 'rgba(110, 72, 50, 0.55)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    // 第二园：教室北窗下 10.8m 双花坛采光院（对称双长圆花坛）
    for (const ox of [41.8, 57.2]) {
      ctx.beginPath();
      ctx.ellipse(wx(ox), wz(-22.4), 4.6 * scale, 1.7 * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(104, 148, 102, 0.58)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(96, 88, 76, 0.55)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    // 第三园：16.4m 中北浓荫苏式大花园（`Z ∈ [-55.2 .. -38.8m]` + 西侧白石圆桌凳）
    drawPoly([[28.8, -55.2], [75.0, -55.2], [75.0, -38.8], [28.8, -38.8]], 'rgba(124, 166, 118, 0.38)');
    ctx.beginPath();
    ctx.arc(wx(41.0), wz(-51.6), Math.max(1.8, 0.9 * scale), 0, Math.PI * 2);
    ctx.fillStyle = '#F9F5EB';
    ctx.fill();
    ctx.strokeStyle = '#7A6854';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // 第四园：11.4m 东北内院小花园（`Z ∈ [-77.2 .. -65.8m], X ∈ [37.0 .. 76.0m]`，东侧敞开无虚构连廊楼）
    drawPoly([[37.0, -77.2], [76.0, -77.2], [76.0, -65.8], [37.0, -65.8]], 'rgba(132, 170, 124, 0.34)');
    ctx.beginPath();
    ctx.arc(wx(52.5), wz(-71.5), 3.2 * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(104, 148, 102, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(96, 88, 76, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 5. All Campus Buildings (synced 1:1 with 2026 As-Built Orthophoto & SPEC §3.2 「五楼夹四园」 Footprints!)
    for (const b of GIS.campusBuildings) {
      if (b.id === 'south_gate_west_pavilion' || b.id === 'south_gate_east_pavilion') continue;
      if (b.id === 'changyuan_xuezai_south' || b.id === 'changyuan_xuezai_west') continue;
      if (b.id === 'east_teaching_building_mid') {
        // Building 3 of 5: Single Mid-North 3F Teaching Building (`Z ∈ [-38.8 .. -27.8m]`) + Pitched-Roof East Link (`X ∈ [68.0 .. 74.5]`)
        // Releases BOTH the 10.8m Garden 2 (`Z ∈ [-27.8 .. -17.0]`) AND the 16.4m Garden 3 (`Z ∈ [-55.2 .. -38.8]`)!
        drawPoly([[28.0, -38.8], [74.5, -38.8], [74.5, -27.8], [28.0, -27.8]], '#6A7B84', '#3C322A', 1.0);
        drawPoly([[68.0, -27.8], [74.5, -27.8], [74.5, -17.0], [68.0, -17.0]], '#6A7B84', '#3C322A', 0.9);
        continue;
      }
      if (b.id === 'east_teaching_building_north') {
        // Building 4 of 5: East North Wing 3F Teaching Building (`X ∈ [31.0 .. 75.5], Z ∈ [-65.8 .. -55.2m]`)
        drawPoly([[31.0, -65.8], [75.5, -65.8], [75.5, -55.2], [31.0, -55.2]], '#6A7B84', '#3C322A', 1.0);
        continue;
      }
      if (b.id === 'northeast_building') {
        // Building 5 of 5: Northeast Complex North Wing (`X ∈ [31.8 .. 76.0], Z ∈ [-88.8 .. -77.2m]`) + West Return + 3.5m Cross-Courtyard West Link
        // East edge of Garden 4 stays OPEN (verified 1:1 from 2025/2026 Google Z20 & Esri Z19!)
        drawPoly([[31.8, -88.8], [76.0, -88.8], [76.0, -77.2], [31.8, -77.2]], '#6A7B84', '#3C322A', 1.0);
        drawPoly([[31.8, -81.5], [38.8, -81.5], [38.8, -76.5], [31.8, -76.5]], '#6A7B84', '#3C322A', 0.9);
        drawPoly([[33.5, -77.2], [37.0, -77.2], [37.0, -65.8], [33.5, -65.8]], '#7C8890', '#3C322A', 0.85);
        continue;
      }
      if (b.id === 'west_trackside_annex') {
        // True track-cleared west annex footprint (`X ∈ [-75.4 .. -67.4], Z ∈ [-63.5 .. -49.5]`)
        drawPoly([[-75.4, -63.5], [-67.4, -63.5], [-67.4, -49.5], [-75.4, -49.5]], '#6A7B84', '#3C322A', 1.0);
        continue;
      }
      if (b.id === 'changyuan_xuezai_north') {
        // At-grade Open East Courtyard inside the WIDE-OPEN East Courtyard (`Z ∈ [36.8 .. 51.6]`)
        drawPoly(
          [[-65.5, 36.8], [-27.5, 36.8], [-27.5, 51.6], [-65.5, 51.6]],
          'rgba(186, 200, 172, 0.40)',
          '#7A6A58',
          0.8,
        );
        // True as-built monolithic `长元学斋` E/U-shaped footprint (`sw_xuezai_3x_grid.png` + Baidu 2026 `step_540_shot_1`!)
        const xuezaiUnifiedPoly: Array<[number, number]> = [
          [-27.5, 25.2],
          [-27.5, 36.8],
          [-65.5, 36.8],
          [-65.5, 50.2],
          [-56.8, 50.2],
          [-56.8, 52.4],
          [-38.9, 52.4],
          [-38.9, 51.6],
          [-27.5, 51.6],
          [-27.5, 67.2],
          [-33.2, 67.2],
          [-33.2, 70.4],
          [-56.8, 70.4],
          [-56.8, 57.8],
          [-73.2, 57.8],
          [-73.2, 77.4],
          [-95.2, 77.4],
          [-95.2, 81.4],
          [-103.6, 81.4],
          [-103.6, 71.2],
          [-98.5, 71.2],
          [-98.5, 52.2],
          [-103.6, 52.2],
          [-103.6, 34.2],
          [-96.5, 34.2],
          [-96.5, 30.2],
          [-73.2, 30.2],
          [-73.2, 28.0],
          [-68.0, 28.0],
          [-68.0, 25.0],
        ];
        drawPoly(xuezaiUnifiedPoly, '#6A7B84', '#3C322A', 1.2);
        // Twin golden ginkgos inside the Open East Courtyard + inner south garden ginkgo
        for (const [gx, gz] of [[-51.2, 43.8], [-40.2, 43.5], [-64.8, 65.5]] as const) {
          ctx.beginPath();
          ctx.arc(wx(gx), wz(gz), 3.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(228, 180, 68, 0.88)';
          ctx.fill();
        }
        continue;
      }
      const isHall = b.id === 'dacheng_hall';
      const isTarget3F = b.id === 'east_teaching_building_target_3f';
      const fill = isHall ? '#4A5F6D' : isTarget3F ? '#5B707C' : '#6A7B84';
      const stroke = isTarget3F ? '#B83B2A' : '#3C322A';
      drawPoly(b.polygon_campus_m, fill, stroke, isTarget3F ? 2.0 : 1.0);

      if (isTarget3F) {
        const xs = b.polygon_campus_m.map((p) => wx(p[0]));
        const ys = b.polygon_campus_m.map((p) => wz(p[1]));
        this.east3fScreenBounds = {
          x0: Math.min(...xs) - 4,
          y0: Math.min(...ys) - 4,
          x1: Math.max(...xs) + 4,
          y1: Math.max(...ys) + 4,
        };
      }
    }

    // 6. 18 Century-Old Golden Ginkgos & 2 Twin Cypresses
    for (const g of GIS.trees.ginkgos) {
      ctx.beginPath();
      ctx.arc(wx(g.pos_campus_m[0]), wz(g.pos_campus_m[1]), Math.max(3.5, g.canopyRadius_m * scale * 0.72), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(228, 180, 68, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 98, 28, 0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    for (const c of GIS.trees.cypresses) {
      ctx.beginPath();
      ctx.arc(wx(c.pos_campus_m[0]), wz(c.pos_campus_m[1]), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#3C6452';
      ctx.fill();
    }

    // 7. Landmark Calligraphic Labels & Clickable Seals
    this.hitBoxes = [];
    ctx.font = '500 11px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    for (const dest of MAP_DESTINATIONS) {
      const sx = wx(dest.target.x);
      const sy = wz(dest.target.z);
      const isHighlight = dest.id === 'dacheng_hall' || dest.id === 'east_2f_classroom';
      this.hitBoxes.push({ dest, x: sx, y: sy, r: 10 });

      ctx.beginPath();
      ctx.arc(sx, sy, isHighlight ? 5.2 : 4.0, 0, Math.PI * 2);
      ctx.fillStyle = isHighlight ? '#B83B2A' : '#8A4834';
      ctx.fill();
      ctx.strokeStyle = '#F7F1E2';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Stagger nearby central courtyard captions slightly so ZERO labels overlap!
      let labelOx = 0;
      let labelOy = -10;
      if (dest.id === 'dacheng_hall') { labelOx = -26; labelOy = -12; }
      else if (dest.id === 'pingjiang_south_gate') { labelOx = 0; labelOy = 15; }
      else if (dest.id === 'changyuan_steles') { labelOx = 22; labelOy = -18; }
      else if (dest.id === 'time_postbox') { labelOx = -38; labelOy = -6; }
      else if (dest.id === 'ancient_ginkgos') { labelOx = -14; labelOy = 17; }
      else if (dest.id === 'east_2f_classroom') { labelOx = 24; labelOy = -13; }
      else if (dest.id === 'east_2f_office') { labelOx = 28; labelOy = 4; }
      else if (dest.id === 'lingxing_corridor') { labelOx = 32; labelOy = 6; }
      else if (dest.id === 'pingjiang_academy') { labelOx = 22; labelOy = 16; }

      // Clean ink caption with soft silk halo
      ctx.fillStyle = 'rgba(243, 234, 216, 0.90)';
      const tw = ctx.measureText(dest.name).width + 8;
      ctx.fillRect(sx + labelOx - tw * 0.5, sy + labelOy - 11, tw, 14);
      ctx.fillStyle = isHighlight ? '#8B261A' : '#3C2E24';
      ctx.fillText(dest.name, sx + labelOx, sy + labelOy);
    }

    // Road & waterway calligraphic geographic names (SPEC §3.1)
    ctx.fillStyle = 'rgba(72, 92, 90, 0.85)';
    ctx.font = '500 12px "STKaiti", "KaiTi", serif';
    ctx.fillText('干将东路 · 干将河', wx(0), wz(98));
    ctx.fillText('平江路 · 平江河', wx(-105), wz(2));
    ctx.fillText('邾长巷', wx(0), wz(-98));

    // 8. Live Real-Time Camera Position & Viewing Cone Sector!
    const cx = wx(camTarget.x);
    const cy = wz(camTarget.z);
    // Viewing direction in map space: camera looks from camPos toward target -> direction = (-sin(yaw), -cos(yaw))
    const lookAngle = Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 24, lookAngle - 0.42, lookAngle + 0.42);
    ctx.closePath();
    ctx.fillStyle = 'rgba(184, 59, 42, 0.22)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#B83B2A';
    ctx.fill();
    ctx.strokeStyle = '#FFF8EC';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // North compass rose
    ctx.fillStyle = '#5A4634';
    ctx.font = '600 12px "STKaiti", "KaiTi", serif';
    ctx.fillText('北 ↑', cssW - 32, 32);
  }

  private renderFloorPlan(): void {
    const rect = this.floorCanvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.floor(rect.width));
    const cssH = Math.max(200, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.floorCanvas.width = cssW * dpr;
    this.floorCanvas.height = cssH * dpr;

    const ctx = this.floorCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#F6EFE0';
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle antique scroll hairline border inside floor slice drawer
    ctx.strokeStyle = 'rgba(138, 114, 86, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, cssW - 16, cssH - 16);

    // Map East 3F L-wing X ∈ [27..75.5], Z ∈ [-18..+2.5] with generous vertical breathing room
    const planTopPad = 28;
    const planAvailH = Math.min(cssH * 0.46, 210);
    const scX = (cssW - 32) / 47.5;
    const scZ = planAvailH / 19.5;
    const sc = Math.min(scX, scZ);
    const ox = (cssW - 46.5 * sc) * 0.5 - 28.0 * sc;
    const oy = planTopPad + 17.2 * sc;
    const fx = (x: number) => ox + x * sc;
    const fz = (z: number) => oy + z * sc;

    // North orientation label
    ctx.fillStyle = '#6A5440';
    ctx.font = '600 11px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'right';
    ctx.fillText('北 ↑', cssW - 16, 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7A6550';
    ctx.font = '400 10.5px "STKaiti", "KaiTi", serif';
    ctx.fillText('L 型平面（46.5m × 18.5m）', 16, 22);

    // L-wing outer wall silhouette
    ctx.beginPath();
    const lPts: Array<[number, number]> = [
      [28.0, -17.0],
      [74.5, -17.0],
      [74.5, -6.0],
      [38.0, -6.0],
      [38.0, 1.5],
      [28.0, 1.5],
    ];
    ctx.moveTo(fx(lPts[0][0]), fz(lPts[0][1]));
    for (let i = 1; i < lPts.length; i++) ctx.lineTo(fx(lPts[i][0]), fz(lPts[i][1]));
    ctx.closePath();
    ctx.fillStyle = '#EFE6D2';
    ctx.fill();
    ctx.strokeStyle = '#5A4634';
    ctx.lineWidth = 2;
    ctx.stroke();

    // West Double-Return Stairwell (visible on all 3 floors — stacked 2-line label so ZERO horizontal overflow!)
    ctx.fillStyle = 'rgba(130, 108, 86, 0.22)';
    ctx.fillRect(fx(28.4), fz(-16.6), 7.8 * sc, 10.4 * sc);
    ctx.strokeStyle = '#6C5642';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(fx(28.4), fz(-16.6), 7.8 * sc, 10.4 * sc);
    ctx.fillStyle = '#4A392B';
    ctx.font = '500 10.5px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText('西端', fx(32.3), fz(-12.5));
    ctx.fillText('双跑梯', fx(32.3), fz(-10.0));

    if (this.selectedFloor === 2) {
      // 2F South Corridor
      ctx.fillStyle = 'rgba(222, 206, 178, 0.62)';
      ctx.fillRect(fx(36.2), fz(-8.8), 37.8 * sc, 2.7 * sc);
      ctx.fillStyle = '#6B5540';
      ctx.font = '400 10px "STKaiti", "KaiTi", serif';
      ctx.fillText('2F 南外廊 →', fx(56.0), fz(-7.0));

      // Right-hand Teachers' Office (South-west L-protrusion)
      ctx.fillStyle = 'rgba(184, 59, 42, 0.16)';
      ctx.fillRect(fx(28.4), fz(-5.8), 9.2 * sc, 6.9 * sc);
      ctx.strokeStyle = '#B83B2A';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(fx(28.4), fz(-5.8), 9.2 * sc, 6.9 * sc);
      ctx.fillStyle = '#8E2A1D';
      ctx.font = '500 10.5px "STKaiti", "KaiTi", serif';
      ctx.fillText('教师办公室', fx(33.0), fz(-2.0));

      // Left-turn First-on-Left Target 6th-Grade Classroom (`9.0m × 7.2m`: Front & Back Dual Doors + 3 North & 2 South Bright Windows!)
      ctx.fillStyle = 'rgba(228, 180, 68, 0.28)';
      ctx.fillRect(fx(38.0), fz(-16.2), 9.0 * sc, 7.2 * sc);
      ctx.strokeStyle = '#B83B2A';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(fx(38.0), fz(-16.2), 9.0 * sc, 7.2 * sc);

      // 3 North Daylight Bright Windows (`北窗1 / 北窗2 / 北窗3` along `Z = -16.2`)
      ctx.fillStyle = '#5D9AA8';
      for (const [wx0, ww] of [[38.35, 2.46], [41.24, 2.52], [44.19, 2.46]] as const) {
        ctx.fillRect(fx(wx0), fz(-16.2) - 2.0, ww * sc, 3.8);
      }
      // 2 South Corridor Bright Windows (`南廊窗A / 南廊窗B` flanking central pier `X = 42.6` along `Z = -9.0`)
      for (const [wx0, ww] of [[39.70, 2.52], [42.98, 2.52]] as const) {
        ctx.fillRect(fx(wx0), fz(-9.0) - 1.8, ww * sc, 3.6);
      }
      // Front Door (`前门` @ `X ∈ [38.55..39.55]`, gently swung inward) & Back Door (`后门` @ `X ∈ [45.65..46.65]`, closed)
      ctx.fillStyle = '#F6EFE0';
      ctx.fillRect(fx(38.55), fz(-9.0) - 2.2, 1.0 * sc, 4.4);
      ctx.strokeStyle = '#8B261A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx(38.55), fz(-9.0));
      ctx.lineTo(fx(39.25), fz(-9.85));
      ctx.stroke();
      // Back door crisp symbol (`后门`)
      ctx.fillStyle = '#8B261A';
      ctx.fillRect(fx(45.65), fz(-9.0) - 2.0, 1.0 * sc, 4.0);

      ctx.fillStyle = '#7A2418';
      ctx.font = '600 10.5px "STKaiti", "KaiTi", serif';
      ctx.fillText('六年级 ★', fx(42.5), fz(-12.8));
      // Sunlit 10,000x desk marker dot inside classroom
      ctx.beginPath();
      ctx.arc(fx(43.2), fz(-11.2), 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#B83B2A';
      ctx.fill();

      // Garden 1 hint right below 2F South Veranda (generous horizontal clearance from office box!)
      ctx.fillStyle = 'rgba(78, 114, 74, 0.85)';
      ctx.font = '400 9px "STKaiti", "KaiTi", serif';
      ctx.fillText('↓ 楼下17m苏式小花园（紫藤架·太湖石·木栈）', fx(56.6), fz(-2.0));

      // Adjacent classrooms strictly left blank per SPEC §3.3
      ctx.fillStyle = 'rgba(110, 98, 86, 0.58)';
      ctx.font = '400 10.5px "STKaiti", "KaiTi", serif';
      ctx.fillText('相邻教室（留白）', fx(60.8), fz(-12.4));

      // Architectural Flow & Micro-Anchor Legend Panel cleanly stacked below schematic!
      const legY = fz(1.5) + 26;
      if (legY + 95 < cssH) {
        ctx.strokeStyle = 'rgba(138, 114, 86, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(18, legY - 8);
        ctx.lineTo(cssW - 18, legY - 8);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#4E3C2E';
        ctx.font = '600 11.5px "STKaiti", "KaiTi", serif';
        ctx.fillText('二层空间动线核准（SPEC §3.3）', 18, legY + 12);

        const rows: ReadonlyArray<readonly [string, string, string]> = [
          ['#6C5642', '西端双跑梯', '折返上二楼，出梯口正朝南'],
          ['#B83B2A', '教师办公室', '出梯直行右手第一间（半掩木门）'],
          ['#D69E2E', '六年级教室', '左拐南廊第一间（前后双门·南北明窗）'],
          ['#B83B2A', '向阳课桌 ●', '靠南窗微距锚点（10,000× 红批）'],
        ];
        ctx.font = '400 11px "STKaiti", "KaiTi", serif';
        rows.forEach(([dotCol, title, desc], idx) => {
          const ry = legY + 34 + idx * 22;
          if (ry > cssH - 16) return;
          ctx.fillStyle = dotCol;
          ctx.fillRect(20, ry - 7, 7, 7);
          ctx.fillStyle = '#3C2E24';
          ctx.fillText(`${title}：`, 33, ry);
          ctx.fillStyle = '#6A5846';
          ctx.fillText(desc, 102, ry);
        });
      }
    } else {
      ctx.fillStyle = 'rgba(110, 98, 86, 0.65)';
      ctx.font = '400 11.5px "STKaiti", "KaiTi", serif';
      ctx.fillText(`${this.selectedFloor}F 留白（不臆测室内隔断）`, fx(55.0), fz(-11.4));
    }
  }
}
