import { SCROLL_CONFIG } from '@/config/scroll.config';
import { type ScrollMode, type ScrollStateSnapshot } from '@/state/scrollStateMachine';
import { type SeasonPresetId } from '@/rendering/seasonLighting';
import { formatScaleLabel, type TouchDragMode } from '@/camera/wumenScaleCamera';

export interface ScrollHudCallbacks {
  onOpenFromCover: () => void;
  onFinishPrologue: () => void;
  onEnterFreeRoam: () => void;
  onOpenCampusMap: () => void;
  onResumeOrStartTour: () => void;
  onToggleTourPlayPause: () => void;
  onJumpTourAct: (act: number) => void;
  onSelectSeason: (season: SeasonPresetId) => void;
  onJumpScale: (scale: number) => void;
  onToggleTouchDragMode: () => TouchDragMode;
  onCaptureSnapshot: () => void;
  onToggleMute: () => boolean;
  onStartRecorder?: () => void;
}

/**
 * SPEC §1.3, §6.2 & §9.2: Ming Antique-Silk HUD & Cinema Overlay Controller
 * - Physically isolated by SCROLL_CONFIG.edition ('tribute' | 'ceremony') with ZERO UI edition toggle!
 * - Implements 2.0s inactivity Zero-UI Cinema auto-fade in GuidedTour mode!
 * - Optional hidden ?recorder=1 auditorium 1080P video capture button!
 */
export class ScrollHud {
  private readonly coverEl: HTMLElement;
  private readonly prologueEl: HTMLElement | null;
  private readonly creditsEl: HTMLElement;
  private readonly topBarEl: HTMLElement;
  private readonly bottomBarEl: HTMLElement;
  private readonly tourSubtitleWrap: HTMLElement;
  private readonly tourActEl: HTMLElement;
  private readonly tourSubEl: HTMLElement;
  private readonly scaleReadoutEl: HTMLElement;
  private readonly resumeTourBtn: HTMLButtonElement;
  private readonly touchModeBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly tourPlayBtn: HTMLButtonElement;
  private readonly tourBarGroup: HTMLElement;
  private readonly roamBarGroup: HTMLElement;

  private currentMode: ScrollMode = 'CoverEnvelope';
  private idleTimer: number | null = null;
  private isCinemaHidden = false;

  constructor(parent: HTMLElement, private readonly cb: ScrollHudCallbacks) {
    const isTribute = import.meta.env.VITE_EDITION !== 'ceremony';
    const showRecorder = new URLSearchParams(window.location.search).get('recorder') === '1';

    // 1. Cover Silk Envelope (CoverEnvelope)
    this.coverEl = document.createElement('div');
    this.coverEl.id = 'cover-envelope';
    this.coverEl.className = 'silk-modal';
    this.coverEl.innerHTML = `
      <div class="silk-card">
        <div class="cover-seal">德润文光</div>
        <h1 class="cover-title">${SCROLL_CONFIG.title}</h1>
        <p class="cover-sub">${SCROLL_CONFIG.credits.schoolTitle} · 干将东路五一八号</p>
        <div class="cover-actions">
          <button type="button" class="silk-btn primary" data-cover="open">${isTribute ? '启封展卷' : '展卷巡礼'}</button>
          <button type="button" class="silk-btn" data-cover="roam">自由漫游</button>
          <button type="button" class="silk-btn" data-cover="map">校园舆图</button>
        </div>
      </div>
    `;
    parent.appendChild(this.coverEl);

    // 2. Tribute-Only Prologue Letter (STRICTLY omitted from DOM in ceremony edition!)
    if (isTribute) {
      this.prologueEl = document.createElement('div');
      this.prologueEl.id = 'prologue-letter';
      this.prologueEl.className = 'silk-modal hidden';
      const prologueSeg = SCROLL_CONFIG.narrationSegments.find((s) => s.id === '00_prologue');
      this.prologueEl.innerHTML = `
        <div class="silk-card">
          <div class="cover-seal">献礼缘起</div>
          <h2 class="cover-title" style="font-size: 24px;">敬呈恩师与平江</h2>
          <p class="prologue-body">${prologueSeg?.subtitle ?? ''}</p>
          <div class="cover-actions">
            <button type="button" class="silk-btn primary" data-prologue="enter">步入平江</button>
            <button type="button" class="silk-btn" data-prologue="roam">自由漫游</button>
          </div>
        </div>
      `;
      parent.appendChild(this.prologueEl);
    } else {
      this.prologueEl = null;
    }

    // 3. Closing Credits Overlay (physically isolated tribute vs ceremony credits per SPEC §1.3!)
    this.creditsEl = document.createElement('div');
    this.creditsEl.id = 'tour-credits';
    this.creditsEl.className = 'silk-modal hidden';
    const tributeFooterHtml = isTribute
      ? `<p style="font-size:13px;color:#6a5644;margin-top:12px;">创作缘起 · 特别铭记陪伴成长的王老师、李老师、朱老师 · ${SCROLL_CONFIG.credits.studentDisplay}${SCROLL_CONFIG.credits.parentDisplay} 敬献</p>`
      : `<p style="font-size:14px;color:#5a4634;margin-top:12px;">${SCROLL_CONFIG.credits.studentDisplay}${SCROLL_CONFIG.credits.parentDisplay} 敬献</p>`;
    this.creditsEl.innerHTML = `
      <div class="silk-card">
        <div class="cover-seal">德润文光 · 大成未来</div>
        <h2 class="cover-title" style="font-size: 26px;">谨以此卷致敬</h2>
        <p class="cover-sub" style="font-size: 16px; color: #34281e; margin-bottom: 10px;">
          ${SCROLL_CONFIG.credits.schoolTitle}全体${isTribute ? '师长' : '教职员工'}
        </p>
        ${tributeFooterHtml}
        <div class="cover-actions" style="margin-top: 22px;">
          <button type="button" class="silk-btn primary" data-credits="replay">重展长卷</button>
          <button type="button" class="silk-btn" data-credits="roam">漫游校园</button>
          <button type="button" class="silk-btn" data-credits="map">校园舆图</button>
        </div>
      </div>
    `;
    parent.appendChild(this.creditsEl);

    // 4. Top Bar (Title + Map + Resume Tour + Snapshot + Mute + Hidden Recorder — locked to single Golden Autumn season!)
    this.topBarEl = document.createElement('div');
    this.topBarEl.className = 'hud-bar hud-top hidden';
    this.topBarEl.innerHTML = `
      <div class="hud-pill">
        <span class="seal">德润文光</span>
        <span class="name">${SCROLL_CONFIG.title}</span>
      </div>
      <div class="hud-pill" style="flex-wrap: wrap;">
        <button type="button" class="silk-btn compact" data-top="map">校园舆图</button>
        <button type="button" class="silk-btn compact primary hidden" data-top="resume">续播巡礼</button>
        <button type="button" class="silk-btn compact" data-top="snapshot">丹青留影</button>
        <button type="button" class="silk-btn compact" data-top="mute">声场开</button>
        ${showRecorder ? '<button type="button" class="silk-btn compact primary" data-top="record">录制1080P典礼视频</button>' : ''}
      </div>
    `;
    parent.appendChild(this.topBarEl);

    // 5. Guided Tour Subtitles (always visible in Cinema Mode!)
    this.tourSubtitleWrap = document.createElement('div');
    this.tourSubtitleWrap.className = 'tour-subtitle-wrap hidden';
    this.tourSubtitleWrap.innerHTML = `
      <div class="tour-act-tag">第一幕 · 入泮</div>
      <div class="tour-subtitle"></div>
    `;
    parent.appendChild(this.tourSubtitleWrap);
    this.tourActEl = this.tourSubtitleWrap.querySelector('.tour-act-tag') as HTMLElement;
    this.tourSubEl = this.tourSubtitleWrap.querySelector('.tour-subtitle') as HTMLElement;

    // 6. Bottom Bar (Tour Controls OR FreeRoam Touch Toggle + Antique Scale Ruler)
    this.bottomBarEl = document.createElement('div');
    this.bottomBarEl.className = 'hud-bar hud-bottom hidden';
    this.bottomBarEl.innerHTML = `
      <div class="hud-pill" data-group="tour-controls">
        <button type="button" class="silk-btn compact primary" data-tour="playpause">暂停</button>
        <button type="button" class="silk-btn compact" data-act="1">入泮</button>
        <button type="button" class="silk-btn compact" data-act="2">树人</button>
        <button type="button" class="silk-btn compact" data-act="3">师恩</button>
        <button type="button" class="silk-btn compact" data-act="4">远航</button>
        <button type="button" class="silk-btn compact" data-tour="roam">切入漫游</button>
      </div>
      <div class="hud-pill" data-group="roam-left">
        <button type="button" class="silk-btn compact" data-roam="touchmode">触控：移</button>
        <button type="button" class="silk-btn compact" data-scale="1">返观全校</button>
      </div>
      <div class="scale-ruler" data-group="scale-ruler" aria-label="万倍微距比例尺">
        <span class="scale-readout">10× 庭院</span>
        <button type="button" class="silk-btn compact" data-scale="1">1×</button>
        <button type="button" class="silk-btn compact" data-scale="10">10×</button>
        <button type="button" class="silk-btn compact" data-scale="100">100×</button>
        <button type="button" class="silk-btn compact" data-scale="1000">1千×</button>
        <button type="button" class="silk-btn compact" data-scale="10000">1万×</button>
      </div>
    `;
    parent.appendChild(this.bottomBarEl);

    this.resumeTourBtn = this.topBarEl.querySelector('[data-top="resume"]') as HTMLButtonElement;
    this.muteBtn = this.topBarEl.querySelector('[data-top="mute"]') as HTMLButtonElement;
    this.touchModeBtn = this.bottomBarEl.querySelector('[data-roam="touchmode"]') as HTMLButtonElement;
    this.tourPlayBtn = this.bottomBarEl.querySelector('[data-tour="playpause"]') as HTMLButtonElement;
    this.tourBarGroup = this.bottomBarEl.querySelector('[data-group="tour-controls"]') as HTMLElement;
    this.roamBarGroup = this.bottomBarEl.querySelector('[data-group="roam-left"]') as HTMLElement;
    this.scaleReadoutEl = this.bottomBarEl.querySelector('.scale-readout') as HTMLElement;

    this.bindEvents();
  }

  public syncState(snap: ScrollStateSnapshot): void {
    this.currentMode = snap.mode;
    this.coverEl.classList.toggle('hidden', snap.mode !== 'CoverEnvelope');
    this.prologueEl?.classList.toggle('hidden', snap.mode !== 'PrologueLetter');
    if (snap.mode !== 'GuidedTour') {
      this.creditsEl.classList.add('hidden');
    }

    const showLiveHud = snap.mode === 'GuidedTour' || snap.mode === 'FreeRoam';
    this.topBarEl.classList.toggle('hidden', !showLiveHud);
    this.bottomBarEl.classList.toggle('hidden', !showLiveHud);
    this.tourSubtitleWrap.classList.toggle('hidden', snap.mode !== 'GuidedTour');

    this.tourBarGroup.classList.toggle('hidden', snap.mode !== 'GuidedTour');
    this.roamBarGroup.classList.toggle('hidden', snap.mode !== 'FreeRoam');
    this.resumeTourBtn.classList.toggle('hidden', !(snap.mode === 'FreeRoam' && snap.hasInterruptedTour));

    if (snap.mode === 'GuidedTour') {
      this.bumpCinemaActivity();
    } else {
      this.clearCinemaFade();
    }
  }

  public updateScaleReadout(zScale: number): void {
    this.scaleReadoutEl.textContent = formatScaleLabel(zScale);
  }

  public updateTourSubtitle(actTitle: string, subtitle: string, actIndex: number, isPlaying: boolean): void {
    this.tourActEl.textContent = actTitle;
    this.tourSubEl.textContent = subtitle;
    this.tourPlayBtn.textContent = isPlaying ? '暂停' : '继续';
    this.bottomBarEl.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.act) === actIndex);
    });
  }

  public showClosingCredits(visible: boolean): void {
    this.creditsEl.classList.toggle('hidden', !visible);
  }

  public setActiveSeasonUi(id: SeasonPresetId): void {
    this.topBarEl.querySelectorAll<HTMLButtonElement>('[data-season]').forEach((b) => {
      b.classList.toggle('active', b.dataset.season === id);
    });
  }

  /** SPEC §6.2 Zero-UI Cinema Mode: fades out all tour HUD after 2.0s of pointer inactivity! */
  private bumpCinemaActivity(): void {
    this.clearCinemaFade();
    if (this.currentMode !== 'GuidedTour') return;
    this.idleTimer = window.setTimeout(() => {
      if (this.currentMode === 'GuidedTour') {
        this.isCinemaHidden = true;
        this.topBarEl.classList.add('cinema-fade');
        this.bottomBarEl.classList.add('cinema-fade');
      }
    }, 2000);
  }

  private clearCinemaFade(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.isCinemaHidden) {
      this.isCinemaHidden = false;
      this.topBarEl.classList.remove('cinema-fade');
      this.bottomBarEl.classList.remove('cinema-fade');
    }
  }

  private bindEvents(): void {
    // Cover buttons
    this.coverEl.querySelector('[data-cover="open"]')?.addEventListener('click', () => this.cb.onOpenFromCover());
    this.coverEl.querySelector('[data-cover="roam"]')?.addEventListener('click', () => this.cb.onEnterFreeRoam());
    this.coverEl.querySelector('[data-cover="map"]')?.addEventListener('click', () => this.cb.onOpenCampusMap());

    // Prologue buttons (tribute only)
    this.prologueEl?.querySelector('[data-prologue="enter"]')?.addEventListener('click', () => this.cb.onFinishPrologue());
    this.prologueEl?.querySelector('[data-prologue="roam"]')?.addEventListener('click', () => this.cb.onEnterFreeRoam());

    // Closing credits buttons
    this.creditsEl.querySelector('[data-credits="replay"]')?.addEventListener('click', () => {
      this.showClosingCredits(false);
      this.cb.onJumpTourAct(1);
    });
    this.creditsEl.querySelector('[data-credits="roam"]')?.addEventListener('click', () => {
      this.showClosingCredits(false);
      this.cb.onEnterFreeRoam();
    });
    this.creditsEl.querySelector('[data-credits="map"]')?.addEventListener('click', () => {
      this.showClosingCredits(false);
      this.cb.onOpenCampusMap();
    });

    // Top HUD actions
    this.topBarEl.querySelector('[data-top="map"]')?.addEventListener('click', () => this.cb.onOpenCampusMap());
    this.resumeTourBtn.addEventListener('click', () => this.cb.onResumeOrStartTour());
    this.topBarEl.querySelector('[data-top="snapshot"]')?.addEventListener('click', () => this.cb.onCaptureSnapshot());
    this.muteBtn.addEventListener('click', () => {
      const muted = this.cb.onToggleMute();
      this.muteBtn.textContent = muted ? '静音中' : '声场开';
    });
    this.topBarEl.querySelector('[data-top="record"]')?.addEventListener('click', () => this.cb.onStartRecorder?.());

    // Tour & Scale Ruler controls
    this.tourPlayBtn.addEventListener('click', () => this.cb.onToggleTourPlayPause());
    this.bottomBarEl.querySelector('[data-tour="roam"]')?.addEventListener('click', () => this.cb.onEnterFreeRoam());
    this.bottomBarEl.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onJumpTourAct(Number(btn.dataset.act)));
    });
    this.bottomBarEl.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onJumpScale(Number(btn.dataset.scale)));
    });
    this.touchModeBtn.addEventListener('click', () => {
      const next = this.cb.onToggleTouchDragMode();
      this.touchModeBtn.textContent = next === 'orbit' ? '触控：观' : '触控：移';
      this.touchModeBtn.classList.toggle('active', next === 'orbit');
    });

    window.addEventListener('pointermove', () => this.bumpCinemaActivity());
    window.addEventListener('pointerdown', () => this.bumpCinemaActivity());
  }
}
