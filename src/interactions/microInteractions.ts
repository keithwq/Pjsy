import * as THREE from 'three';
import { SCROLL_CONFIG } from '@/config/scroll.config';
import { type WumenAudioEngine } from '@/audio/wumenAudioEngine';
import { type WumenScaleCamera } from '@/camera/wumenScaleCamera';
import { type East2FInteriorHandle } from '@/world/east2fInterior';

export interface MicroInteractionDef {
  readonly id: string;
  readonly placeName: string;
  readonly sealText: string;
  readonly anchorPos: THREE.Vector3;
  readonly minScale: number;
  readonly maxScale: number;
  readonly radiusM: number;
  readonly cue: 'bell' | 'knock' | 'water' | 'page' | 'postbox' | 'guqin' | 'school_bell';
  readonly colophon: string;
  readonly diveTarget?: { pos: THREE.Vector3; yaw: number; pitch: number; zScale: number };
}

/**
 * SPEC §7: The 12 Restrained On-Site Micro-Interactions (一处一韵 · 克制留白)
 * - ZERO progress counters (no 3/12), ZERO badges, ZERO encyclopedia white popup cards!
 * - At most ONE floating translucent ink seal appears when in proximity & scale range.
 * - Includes #12 【丹青留影】 silk-bordered PNG snapshot exporter!
 */
export class PingjiangMicroInteractionManager {
  private readonly items: readonly MicroInteractionDef[];
  private activeItem: MicroInteractionDef | null = null;
  private colophonTimer: number | null = null;

  private readonly sealBtn: HTMLButtonElement;
  private readonly colophonEl: HTMLElement;

  constructor(
    parent: HTMLElement,
    bookWorldCenter: THREE.Vector3,
    private readonly scaleCam: WumenScaleCamera,
    private readonly interior2F: East2FInteriorHandle,
    private readonly audio: WumenAudioEngine,
  ) {
    const officeGreeting =
      SCROLL_CONFIG.edition === 'tribute'
        ? SCROLL_CONFIG.credits.officeGreetingText.tribute
        : SCROLL_CONFIG.credits.officeGreetingText.ceremony;

    this.items = [
      {
        id: '01_lingxing_corridor',
        placeName: '平江实验学校 · 东侧风雨连廊',
        sealText: '晨光问礼',
        anchorPos: new THREE.Vector3(25.8, 2.1, 16.5),
        minScale: 6,
        maxScale: 45,
        radiusM: 22,
        cue: 'bell',
        colophon: '“老师早！”——晨光穿过风雨连廊，六年岁月皆自一声问早始。',
      },
      {
        id: '02_panchi_panqiao',
        placeName: '平江实验学校 · 泮池泮桥',
        sealText: '凭栏观鱼',
        anchorPos: new THREE.Vector3(0.0, 0.85, 35.5),
        minScale: 8,
        maxScale: 65,
        radiusM: 22,
        cue: 'water',
        colophon: '桥影涵清浅，红鲤戏半池。',
        diveTarget: { pos: new THREE.Vector3(0, -0.45, 34.5), yaw: 0.28, pitch: 38, zScale: 32 },
      },
      {
        id: '03_dacheng_hall',
        placeName: '平江实验学校 · 长洲县学大成殿',
        sealText: '推扉听铃',
        anchorPos: new THREE.Vector3(0.0, 5.2, -13.0),
        minScale: 8,
        maxScale: 85,
        radiusM: 24,
        cue: 'bell',
        colophon: '重檐飞角悬清铃，“德润文光”静照八百年学宫。',
        diveTarget: { pos: new THREE.Vector3(0, 5.65, -13.0), yaw: 0.14, pitch: 10, zScale: 40 },
      },
      {
        id: '04_changyuan_steles',
        placeName: '平江实验学校 · 长元县学古碑',
        sealText: '拂尘观碑',
        anchorPos: new THREE.Vector3(13.5, 1.72, -15.86),
        minScale: 12,
        maxScale: 5000,
        radiusM: 12,
        cue: 'page',
        colophon: '青石斑驳刻旧章，风拂碑面听松声。',
        diveTarget: { pos: new THREE.Vector3(13.5, 1.72, -15.86), yaw: 0.0, pitch: 10, zScale: 380 },
      },
      {
        id: '05_ancient_ginkgos',
        placeName: '平江实验学校 · 百年古银杏',
        sealText: '拾叶观脉',
        anchorPos: new THREE.Vector3(19.8, 0.58, 18.0),
        minScale: 8,
        maxScale: 10000,
        radiusM: 18,
        cue: 'page',
        colophon: '秋风摇落满院金，细观扇叶脉络间。',
        diveTarget: { pos: new THREE.Vector3(19.8, 0.568, 18.0), yaw: -0.55, pitch: 48, zScale: 420 },
      },
      {
        id: '06_time_postbox',
        placeName: '平江实验学校 · 银杏时光邮局',
        sealText: '寄语未来',
        anchorPos: new THREE.Vector3(16.5, 1.1, 11.5),
        minScale: 12,
        maxScale: 120,
        radiusM: 12,
        cue: 'postbox',
        colophon: '十岁封存的少年心愿，终在银杏树下迎来回响。',
      },
      {
        id: '07_pingjiang_academy',
        placeName: '平江实验学校 · 平江书院',
        sealText: '书院展卷',
        anchorPos: new THREE.Vector3(44.0, 2.2, 11.2),
        minScale: 10,
        maxScale: 150,
        radiusM: 22,
        cue: 'page',
        colophon: '明窗净几风翻页，一室书香伴松阴。',
        diveTarget: { pos: new THREE.Vector3(44.0, 1.85, 11.4), yaw: -2.74, pitch: 14, zScale: 48 },
      },
      {
        id: '08_east_2f_office',
        placeName: '平江实验学校 · 二楼教师办公室',
        sealText: '叩门致意',
        anchorPos: new THREE.Vector3(33.0, 4.9, -2.5),
        minScale: 22,
        maxScale: 240,
        radiusM: 12,
        cue: 'knock',
        colophon: `“${officeGreeting}”——半掩木门灯影暖，案头清茶微生烟。`,
        diveTarget: { pos: new THREE.Vector3(33.0, 4.9, -2.5), yaw: 0.24, pitch: 16, zScale: 95 },
      },
      {
        id: '09_east_2f_classroom',
        placeName: '平江实验学校 · 二楼六年级教室',
        sealText: '推门入席',
        anchorPos: new THREE.Vector3(41.8, 5.0, -12.1),
        minScale: 20,
        maxScale: 1800,
        radiusM: 12,
        cue: 'page',
        colophon: '推开南廊第一扇木门，阳光正落在摊开的书页红批上。',
        diveTarget: { pos: bookWorldCenter.clone(), yaw: 1.18, pitch: 52, zScale: 7800 },
      },
      {
        id: '10_changyuan_xuezai',
        placeName: '平江实验学校 · 长元学斋',
        sealText: '学斋听琴',
        anchorPos: new THREE.Vector3(-30.5, 3.8, 32.5),
        minScale: 8,
        maxScale: 90,
        radiusM: 26,
        cue: 'guqin',
        colophon: '花窗外丝竹清越，江南雅韵入耳来。',
      },
      {
        id: '11_west_sports_field',
        placeName: '平江实验学校 · 绿茵运动场',
        sealText: '晴空听铃',
        anchorPos: new THREE.Vector3(-42.96, 1.5, -24.08),
        minScale: 4,
        maxScale: 55,
        radiusM: 34,
        cue: 'school_bell',
        colophon: '晴空流云掠过跑道，下课铃声清朗如初。',
      },
    ];

    this.sealBtn = document.createElement('button');
    this.sealBtn.type = 'button';
    this.sealBtn.id = 'micro-seal-btn';
    this.sealBtn.className = 'micro-seal hidden';
    this.sealBtn.addEventListener('click', () => this.triggerActive());
    parent.appendChild(this.sealBtn);

    this.colophonEl = document.createElement('div');
    this.colophonEl.id = 'micro-colophon';
    this.colophonEl.className = 'micro-colophon hidden';
    parent.appendChild(this.colophonEl);
  }

  public getNearestPlaceLabel(target: THREE.Vector3): string {
    let best = '平江实验学校 · 大成古杏';
    let bestD = Infinity;
    for (const item of this.items) {
      const d = target.distanceTo(item.anchorPos);
      if (d < bestD) {
        bestD = d;
        best = item.placeName;
      }
    }
    return best;
  }

  public update(enabled: boolean, target: THREE.Vector3, zScale: number): void {
    if (!enabled) {
      this.activeItem = null;
      this.sealBtn.classList.add('hidden');
      return;
    }

    let best: MicroInteractionDef | null = null;
    let bestD = Infinity;
    for (const item of this.items) {
      if (zScale < item.minScale || zScale > item.maxScale) continue;
      const d = target.distanceTo(item.anchorPos);
      if (d <= item.radiusM && d < bestD) {
        best = item;
        bestD = d;
      }
    }

    if (best !== this.activeItem) {
      this.activeItem = best;
      if (best) {
        this.sealBtn.textContent = `【${best.sealText}】`;
        this.sealBtn.classList.remove('hidden');
      } else {
        this.sealBtn.classList.add('hidden');
      }
    }
  }

  private triggerActive(): void {
    const item = this.activeItem;
    if (!item) return;

    this.audio.playCue(item.cue);
    if (item.id === '08_east_2f_office') {
      this.interior2F.setOfficeDoorOpen(0.82);
      const voiceSrc =
        SCROLL_CONFIG.edition === 'tribute'
          ? SCROLL_CONFIG.credits.officeGreetingAudio.tributeSrc
          : SCROLL_CONFIG.credits.officeGreetingAudio.ceremonySrc;
      void this.audio.tryPlayVoice(voiceSrc, SCROLL_CONFIG.enableCustomVoiceFiles);
    } else if (item.id === '09_east_2f_classroom') {
      this.interior2F.setClassroomDoorOpen(0.92);
    }

    if (item.diveTarget) {
      this.scaleCam.flyTo(
        item.diveTarget.pos,
        item.diveTarget.yaw,
        item.diveTarget.pitch,
        item.diveTarget.zScale,
        1.45,
      );
    }

    this.showColophon(item.colophon);
  }

  public showColophon(text: string): void {
    this.colophonEl.textContent = text;
    this.colophonEl.classList.remove('hidden');
    if (this.colophonTimer !== null) clearTimeout(this.colophonTimer);
    this.colophonTimer = window.setTimeout(() => {
      this.colophonEl.classList.add('hidden');
    }, 4200);
  }

  /**
   * Interaction #12: 【丹青留影】 — Mounts current live WebGL2 scroll frame onto an antique silk
   * border with current location colophon & vermilion "德润文光" seal, exporting a crisp local PNG!
   */
  public captureSilkSnapshot(webglCanvas: HTMLCanvasElement, target: THREE.Vector3): void {
    this.audio.playCue('shutter');
    const padX = 56;
    const padTop = 48;
    const padBot = 92;
    const w = webglCanvas.width;
    const h = webglCanvas.height;

    const out = document.createElement('canvas');
    out.width = w + padX * 2;
    out.height = h + padTop + padBot;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // Warm antique silk scroll mounting (#F3EAD8)
    ctx.fillStyle = '#F3EAD8';
    ctx.fillRect(0, 0, out.width, out.height);

    // Subtle double hairline ink mounting border
    ctx.strokeStyle = 'rgba(110, 86, 62, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX - 10, padTop - 10, w + 20, h + 20);
    ctx.strokeStyle = 'rgba(110, 86, 62, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX - 16, padTop - 16, w + 32, h + 32);

    ctx.drawImage(webglCanvas, padX, padTop, w, h);

    // Bottom right colophon & vermilion seal "德润文光"
    const placeLabel = this.getNearestPlaceLabel(target);
    const baseY = padTop + h + 56;
    ctx.fillStyle = '#3D3128';
    ctx.font = `500 ${Math.max(22, Math.round(out.width * 0.015))}px "STKaiti", "KaiTi", serif`;
    ctx.textAlign = 'left';
    ctx.fillText(placeLabel, padX, baseY);

    // Vermilion seal box on right
    const sealW = Math.max(92, Math.round(out.width * 0.06));
    const sealH = Math.max(34, Math.round(out.width * 0.022));
    const sealX = out.width - padX - sealW;
    const sealY = baseY - sealH * 0.78;
    ctx.fillStyle = '#B83B2A';
    ctx.fillRect(sealX, sealY, sealW, sealH);
    ctx.fillStyle = '#F7F1E2';
    ctx.font = `600 ${Math.max(16, Math.round(sealH * 0.56))}px "STKaiti", "KaiTi", serif`;
    ctx.textAlign = 'center';
    ctx.fillText('德润文光', sealX + sealW * 0.5, sealY + sealH * 0.72);

    const a = document.createElement('a');
    a.download = `平江银杏长卷_${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();

    this.showColophon(`丹青已装裱留影：${placeLabel}`);
  }
}
