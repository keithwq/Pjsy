import { memoryPage, stops } from '../scene/giftRoute.js';
import { assetUrl } from '../scene/quality.js';
import { caption, fact, sceneNote } from '../content/facts.js';
import { formatSimTime, MAX_MINUTE, MIN_MINUTE } from '../sim/digitalTwinEngine.js';
import { SCENE_TIMES } from '../sim/realWorldSync.js';

// Feature-detected progressive enhancement polyfills
if (!('popover' in HTMLElement.prototype)) {
  import('@oddbird/popover-polyfill');
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  import('invokers-polyfill');
}

export const plain = (value, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

export function isPopoverOpen(el) {
  if (!el) return false;
  if (el.classList?.contains(':popover-open')) return true;
  try {
    return !!el.matches?.(':popover-open');
  } catch {
    return false;
  }
}

export function findOpenPopover(root = document) {
  try {
    const polyfilled = root.querySelector?.('[popover].\\:popover-open');
    if (polyfilled) return polyfilled;
  } catch {
    // Ignore selector issues on restricted DOM targets
  }
  try {
    return root.querySelector?.('[popover]:popover-open') || null;
  } catch {
    return null;
  }
}

function bounded(value, min, max) {
  return Number.isFinite(value) ? Math.max(min, Math.min(value, max)) : min;
}

export function initHud({
  initialEra,
  initialQuality,
  autoDetectedQuality,
  onToggleEra,
  onSelectEra,
  onSelectTimePreset,
  onSelectQuality,
  onJumpSimMinute,
  onToggleClockPause,
  onCycleClockSpeed,
  onSelectWeatherMode,
  onToggleSound,
  onToggleMotion,
  onOpenFullMap,
  onCloseMiniMap,
  onOpenMiniMap,
  onToggleMiniMap,
  onChooseRole,
  onTakeoverActor,
  onReleaseTakeover,
  onSetViewMode,
  onExitWalkMode,
  onStudentEmote,
  onStudentGuide,
  onTeacherLecture,
  onStandUp,
  onWalkToMeta,
  onFocusMeta,
  onEnterMeta,
  onSelectViewpoint,
  onStartStory,
  onStoryAction,
  onStartCruise,
  onStopCruise,
  onToggleCruisePause,
  onJumpCruiseStop,
  onSetCruiseSpeed,
  onSetAutoEraSwitch,
}) {
  const eraTitle = document.getElementById('era-title');
  const btnEraAncient = document.getElementById('btn-era-ancient');
  const btnEraModern = document.getElementById('btn-era-modern');
  const btnEraToggle = document.getElementById('btn-era-toggle');

  // Clock & Schedule
  const simClockText = document.getElementById('sim-clock-text');
  const simEventTag = document.getElementById('sim-event-tag');
  const simTimeSlider = document.getElementById('sim-time-slider');
  const simSliderVal = document.getElementById('sim-slider-val');
  const btnClockPause = document.getElementById('btn-clock-pause');
  const btnClockSpeed = document.getElementById('btn-clock-speed');
  const sceneChips = document.querySelectorAll('.event-jump-chip[data-minute]');
  const lightChips = document.querySelectorAll('.time-chip[data-time]');
  const weatherPillIcon = document.getElementById('weather-pill-icon');
  const weatherDetailText = document.getElementById('weather-detail-text');
  const btnMotionToggle = document.getElementById('btn-motion-toggle');
  const motionBadge = document.getElementById('motion-status-badge');
  btnMotionToggle.addEventListener('click', onToggleMotion);
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  const soundStatusBadge = document.getElementById('sound-status-badge');
  const moreQualityBadge = document.getElementById('more-quality-badge');
  const btnMinimapRestore = document.getElementById('btn-minimap-restore');
  const minimapStatusBadge = document.getElementById('minimap-status-badge');
  const btnMapShowMini = document.getElementById('btn-map-show-mini');
  const mapDialog = document.getElementById('map-dialog');
  const btnAboutOpen = document.getElementById('btn-about-open');
  const btnTimeOpen = document.getElementById('btn-time-open');
  const timePopover = document.getElementById('time-popover');
  const morePopover = document.getElementById('more-popover');
  const speechBubblesEl = document.getElementById('speech-bubbles');
  const eventToast = document.getElementById('event-toast');

  // Popovers & Buttons
  const schedulePopover = document.getElementById('schedule-popover');
  const rolePopover = document.getElementById('role-popover');
  const tourPopover = document.getElementById('tour-popover');
  const btnMapOpen = document.getElementById('btn-map-open');
  const btnMiniExpand = document.getElementById('btn-mini-expand');
  const btnMiniClose = document.getElementById('btn-mini-close');

  // Viewpoint Strip
  const vpBar = document.getElementById('viewpoint-bar');
  const vpBtnDacheng = document.getElementById('vp-btn-dacheng');
  const vpBtnDachengIn = document.getElementById('vp-btn-dacheng-in');
  const vpBtnCls = document.getElementById('vp-btn-cls');
  const vpBtnLib = document.getElementById('vp-btn-lib');
  const vpBtnCy = document.getElementById('vp-btn-cy');
  const vpBtnGate = document.getElementById('vp-btn-gate');
  const vpBtnNorth = document.getElementById('vp-btn-north');
  const vpBtnAllIndoor = document.getElementById('vp-btn-all-indoor');
  const popBtnCls = document.getElementById('pop-btn-cls');
  const popBtnLib = document.getElementById('pop-btn-lib');
  const popBtnCy = document.getElementById('pop-btn-cy');
  const popBtnGate = document.getElementById('pop-btn-gate');
  const onboardingTip = document.getElementById('onboarding-tip');
  const onboardingClose = document.getElementById('onboarding-close');

  const qualityHint = document.getElementById('quality-hint');
  const walkHint = document.getElementById('walk-hint');
  const btnWalkExit = document.getElementById('btn-walk-exit');

  // Controlled Role Bar
  const roleBar = document.getElementById('role-control-bar');
  const rcBadge = document.getElementById('rc-badge');
  const rcDesc = document.getElementById('rc-desc');
  const btnActEmote = document.getElementById('btn-act-emote');
  const btnActGuide = document.getElementById('btn-act-guide');
  const btnActLecture = document.getElementById('btn-act-lecture');
  const btnActStand = document.getElementById('btn-act-stand');
  const btnActExit = document.getElementById('btn-act-exit');

  // Cruise Bar
  const cruiseBar = document.getElementById('cruise-bar');
  const cruiseRouteLabel = document.getElementById('cruise-route-label');
  const cruiseStopTitle = document.getElementById('cruise-stop-title');
  const cruiseNarration = document.getElementById('cruise-narration');
  const cruiseProgressFill = document.getElementById('cruise-progress-fill');
  const cruisePauseBtn = document.getElementById('cruise-pause');
  const cruisePrevBtn = document.getElementById('cruise-prev');
  const cruiseNextBtn = document.getElementById('cruise-next');
  const cruiseSpeedBtn = document.getElementById('cruise-speed');
  const cruiseStopBtn = document.getElementById('cruise-stop');
  const chkAutoEra = document.getElementById('chk-auto-era');

  // Inspector Card
  const inspectorCard = document.getElementById('inspector-card');
  const inspectorRole = document.getElementById('inspector-role');
  const inspectorName = document.getElementById('inspector-name');
  const inspectorSubtitle = document.getElementById('inspector-subtitle');
  const inspectorDesc = document.getElementById('inspector-desc');
  const inspectorEnterHint = document.getElementById('inspector-enter-hint');
  const inspectorEnterBtn = document.getElementById('inspector-enter-btn');
  const inspectorFocusBtn = document.getElementById('inspector-focus-btn');
  const inspectorTakeoverBtn = document.getElementById('inspector-takeover-btn');
  const inspectorWalkBtn = document.getElementById('inspector-walk-btn');
  const inspectorClose = document.getElementById('inspector-close');

  let currentEra = initialEra;
  let currentMode = 'orbit';
  let controlledActor = null;
  let seatedLabel = '';
  let walkingToSeat = false;
  let inspectedMeta = null;
  let activeRouteId = 'daily_theater';
  let cruiseSpeedMult = 1.0;
  let toastTimer = null;

  const dismissOnboarding = () => {
    if (onboardingTip) onboardingTip.hidden = true;
  };
  onboardingClose?.addEventListener('click', dismissOnboarding);
  setTimeout(dismissOnboarding, 14000);
  window.addEventListener('pointerdown', (e) => {
    if (!e.target?.closest?.('#onboarding-tip')) {
      setTimeout(dismissOnboarding, 900);
    }
  }, { once: true });

  let cueActive = false;
  let recoveryActive = false;
  let retryInflight = false;
  function hideRecoveryBanner() {
    recoveryActive = false;
    retryInflight = false;
    if (!eventToast) return;
    eventToast.classList.remove('is-interactive');
    eventToast.replaceChildren();
    eventToast.hidden = true;
  }
  function showToast(msg) {
    cueActive = false;
    recoveryActive = false;
    retryInflight = false;
    if (!eventToast) return;
    eventToast.classList.remove('is-interactive');
    if (!plain(msg)) {
      eventToast.hidden = true;
      eventToast.replaceChildren();
      clearTimeout(toastTimer);
      return;
    }
    eventToast.textContent = msg;
    eventToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (!recoveryActive) eventToast.hidden = true;
    }, 4200);
  }
  function showRecoveryBanner({ message, retryLabel = '重试切换', stayLabel = '留在当前', onRetry, onStay } = {}) {
    cueActive = false;
    if (!eventToast) return;
    clearTimeout(toastTimer);
    recoveryActive = true;
    retryInflight = false;
    eventToast.classList.add('is-interactive');
    const msgEl = document.createElement('span');
    msgEl.className = 'toast-msg';
    msgEl.textContent = plain(message, '加载未完成，已留在原处。');
    const actionsEl = document.createElement('span');
    actionsEl.className = 'toast-actions';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'toast-btn is-primary';
    retryBtn.textContent = retryLabel;
    retryBtn.addEventListener('click', async () => {
      if (retryInflight || typeof onRetry !== 'function') return;
      retryInflight = true;
      retryBtn.disabled = true;
      retryBtn.textContent = '正在重试…';
      try {
        await onRetry();
      } finally {
        retryInflight = false;
        if (recoveryActive && eventToast.contains(retryBtn)) {
          retryBtn.disabled = false;
          retryBtn.textContent = retryLabel;
        }
      }
    });
    const stayBtn = document.createElement('button');
    stayBtn.type = 'button';
    stayBtn.className = 'toast-btn';
    stayBtn.textContent = stayLabel;
    stayBtn.addEventListener('click', () => {
      hideRecoveryBanner();
      if (typeof onStay === 'function') onStay();
    });
    actionsEl.append(retryBtn, stayBtn);
    eventToast.replaceChildren(msgEl, actionsEl);
    eventToast.hidden = false;
    focusTarget(retryBtn);
  }

  // Build the archive only when opened. Each source expands locally.
  function renderArchive(era) {
    const root = document.getElementById('archive-content');
    const lead = document.createElement('p');
    lead.className = 'dialog-lead';
    lead.textContent = '家长作品 · ' + sceneNote[era] + ' 展开条目可查出处。';
    root.replaceChildren(lead);
    const history = [
      ['县学与今天的校址', 'move', 'works', 'lecture', 'origin'],
      ['小学堂与学校今名', 'west', 'east', 'name'],
      ['大成殿与展馆', 'hall', 'exhibit'],
    ];
    const life = ['校园里的故事', 'pinning', 'guide', 'motto', 'badge'];
    const groups = era === 'ancient' ? [...history, life] : [life, ...history];
    for (const [heading, ...ids] of groups) {
      const section = document.createElement('section');
      section.className = 'dialog-card';
      const title = document.createElement('h2');
      title.textContent = heading;
      section.append(title);
      for (const id of ids) {
        const item = fact(id);
        const details = document.createElement('details');
        details.dataset.fact = id;
        const summary = document.createElement('summary');
        summary.textContent = caption(id);
        const note = document.createElement('p');
        note.textContent = item.scope;
        details.append(summary, note);
        if (item.source) {
          const source = document.createElement('small');
          source.textContent = `${item.source.title} · ${item.checked} 核对`;
          details.append(source);
        }
        section.append(details);
      }
      root.append(section);
    }
  }

  function renderEraState(era) {
    currentEra = era;
    const isAncient = era === 'ancient';
    const sceneType = isAncient ? '据史推想' : '情景模拟';
    document.querySelector('#btn-clock-open .scene-tag').textContent = sceneType;
    document.getElementById('map-caption').textContent = `家长作品 · ${sceneType} · 地图仅作导览`;
    if (document.getElementById('about-dialog').open) renderArchive(era);
    document.body.dataset.era = era;
    rolePopover.querySelector('[data-choose-role="student"]').textContent = isAncient ? '当一回生员' : '当一回学生';
    rolePopover.querySelector('[data-choose-role="teacher"]').textContent = isAncient ? '当一回先生' : '当一回老师';
    btnEraAncient.classList.toggle('is-active', isAncient);
    btnEraModern.classList.toggle('is-active', !isAncient);

    if (isAncient) {
      eraTitle.textContent = '明 · 长洲县学';
      if (vpBtnDacheng) vpBtnDacheng.textContent = '先师庙';
      if (vpBtnDachengIn) vpBtnDachengIn.textContent = '庙内';
      if (vpBtnCls) vpBtnCls.textContent = '明伦堂';
      if (vpBtnLib) vpBtnLib.textContent = '东庑';
      if (vpBtnCy) vpBtnCy.textContent = '西庑';
      if (vpBtnGate) vpBtnGate.textContent = '棂星门';
      if (vpBtnNorth) vpBtnNorth.textContent = '尊经阁';
      if (popBtnCls) popBtnCls.textContent = '明伦堂室内';
      if (popBtnLib) popBtnLib.textContent = '东庑廊下';
      if (popBtnCy) popBtnCy.textContent = '西庑廊下';
      if (popBtnGate) popBtnGate.textContent = '新学前古街';
      btnActEmote.textContent = '拱手致礼';
    } else {
      eraTitle.textContent = '苏州市平江实验学校';
      if (vpBtnDacheng) vpBtnDacheng.textContent = '大成殿';
      if (vpBtnDachengIn) vpBtnDachengIn.textContent = '殿内';
      if (vpBtnCls) vpBtnCls.textContent = '教室';
      if (vpBtnLib) vpBtnLib.textContent = '平江书院';
      if (vpBtnCy) vpBtnCy.textContent = '大礼堂';
      if (vpBtnGate) vpBtnGate.textContent = '南门';
      if (vpBtnNorth) vpBtnNorth.textContent = '行健操场';
      if (popBtnCls) popBtnCls.textContent = '教室(2F)';
      if (popBtnLib) popBtnLib.textContent = '平江书院内';
      if (popBtnCy) popBtnCy.textContent = '长元大报告厅';
      if (popBtnGate) popBtnGate.textContent = '门外接送区';
      btnActEmote.textContent = '举手发言';
    }
    const lifePreview = document.querySelector('[data-route="campus_life"] span');
    if (lifePreview) lifePreview.textContent = !isAncient && fact('pinning').source
      ? '入学礼佩章回忆 → 银杏树下 → 操场'
      : '泮桥 → 银杏树下 → 庭院';
    const chipLabels = isAncient
      ? {
          460: '07:40 过桥赴学',
          485: '08:05 仪门集礼',
          540: '09:00 明伦讲学',
          600: '10:00 殿内钟磬',
          625: '10:25 庭院小聚',
          735: '12:15 斋舍自修',
          870: '14:30 树下读书',
          1020: '17:00 散学归途',
          1110: '18:30 灯映泮池',
        }
      : {
          460: '07:40 早入校',
          485: '08:05 升旗礼',
          540: '09:00 正式上课',
          600: '10:00 课间操',
          625: '10:25 自由课间',
          735: '12:15 午间自习',
          870: '14:30 银杏写生',
          1020: '17:00 放学接送',
          1110: '18:30 夜幕静谧',
        };
    document.querySelectorAll('.event-jump-chip[data-minute]').forEach((chip) => {
      const m = chip.dataset.minute;
      if (chipLabels[m]) chip.textContent = chipLabels[m];
    });
    renderControlledBar();
  }

  function renderControlledBar() {
    const isControlling = !!controlledActor && (currentMode === 'actor_tp' || currentMode === 'actor_fp' || currentMode === 'locked');
    document.body.classList.toggle('is-controlling', isControlling);
    roleBar.hidden = !isControlling;
    walkHint.hidden = currentMode !== 'walk';
    cruiseBar.hidden = currentMode !== 'cruise';
    vpBar.hidden = currentMode === 'cruise';
    placeToggle.hidden = currentMode === 'cruise';
    document.body.dataset.navigation = currentMode;
    if (!isControlling) closeSheet(viewOptions);
    if (currentMode === 'cruise') closeSheet(placeMenu);

    if (!isControlling) return;
    const isTeacher = controlledActor.role === 'teacher';
    const roleTag = isTeacher
      ? (currentEra === 'ancient' ? '县学先生' : '现代教师')
      : (currentEra === 'ancient' ? '明代县学生员' : '现代学生');
    rcBadge.textContent = [seatedLabel ? '已就坐' : '', plain(controlledActor.name), roleTag].filter(Boolean).join(' · ');
    if (rcDesc) {
      rcDesc.textContent = isTeacher
        ? '点「模拟授课」走向讲台或开始讲课'
        : '点击地面/空座/地图行走入座（双击慢跑），或点「日程导引」前往当前课堂';
    }

    btnActEmote.hidden = isTeacher;
    btnActGuide.hidden = isTeacher || walkingToSeat || !!seatedLabel;
    btnActLecture.hidden = !isTeacher;
    btnActStand.hidden = !seatedLabel && !walkingToSeat;
    btnActStand.textContent = walkingToSeat ? '取消入座' : '起身';

    document.querySelectorAll('.spov-btn[data-view-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.viewMode === currentMode);
      b.setAttribute('aria-pressed', String(b.dataset.viewMode === currentMode));
    });
  }

  function renderQualityState(tier) {
    if (!['low', 'balanced', 'high'].includes(tier)) return;
    document.body.dataset.quality = tier;
    document.querySelectorAll('.quality-chip[data-quality]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.quality === tier);
    });
    const labels = { low: '流畅模式', balanced: '均衡模式', high: '臻享模式' };
    const shortLabels = { low: '流畅', balanced: '均衡', high: '臻享' };
    if (qualityHint) {
      qualityHint.textContent = labels[tier] || '均衡模式';
    }
    if (moreQualityBadge) {
      moreQualityBadge.textContent = shortLabels[tier] || '均衡';
    }
  }

  function renderMiniMapVisible(visible) {
    if (minimapStatusBadge) {
      minimapStatusBadge.textContent = visible ? '显示中' : '已关闭';
      minimapStatusBadge.classList.toggle('is-on', visible);
    }
    if (btnMapShowMini) {
      btnMapShowMini.hidden = !!visible;
    }
  }

  // Event Bindings
  btnEraToggle?.addEventListener('click', () => onToggleEra());
  btnEraAncient.addEventListener('click', () => onSelectEra('ancient'));
  btnEraModern.addEventListener('click', () => onSelectEra('modern'));

  btnClockPause.addEventListener('click', onToggleClockPause);
  btnClockSpeed.addEventListener('click', onCycleClockSpeed);
  btnSoundToggle?.addEventListener('click', () => {
    if (onToggleSound) onToggleSound();
  });
  btnTimeOpen?.addEventListener('click', () => {
    closeSheet(morePopover);
    timePopover?.showPopover?.();
  });
  btnAboutOpen?.addEventListener('click', () => {
    renderArchive(currentEra);
    document.getElementById('tab-about-layout').click();
    document.querySelector('#about-dialog .dialog-body').scrollTop = 0;
    closeSheet(morePopover);
  });
  document.getElementById('btn-walk-open').addEventListener('click', () => {
    rolePopover.hidePopover?.();
    onSetViewMode('walk');
  });
  btnWalkExit?.addEventListener('click', () => {
    if (onExitWalkMode) onExitWalkMode();
    focusTarget(document.getElementById('btn-role-open'));
  });

  // Single-focus card tabs (ARIA tablist with selection-follows-focus keyboard navigation)
  document.querySelectorAll('[data-card-tabs]').forEach((tablist) => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const container = tablist.parentElement;
    if (!tabs.length || !container) return;

    function selectTab(nextTab, { focus = false } = {}) {
      for (const tab of tabs) {
        const isSelected = tab === nextTab;
        tab.setAttribute('aria-selected', String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
        const panel = container.querySelector(`[role="tabpanel"][aria-labelledby="${tab.id}"]`);
        if (panel) panel.hidden = !isSelected;
      }
      if (focus) {
        nextTab.focus();
        nextTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', (e) => {
        let targetIdx = null;
        if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') targetIdx = 0;
        else if (e.key === 'End') targetIdx = tabs.length - 1;
        if (targetIdx !== null) {
          e.preventDefault();
          selectTab(tabs[targetIdx], { focus: true });
        }
      });
    });
  });

  const placeMenu = document.getElementById('place-menu');
  const viewOptions = document.getElementById('view-options');
  const placeToggle = document.getElementById('place-toggle');
  const compact = matchMedia('(max-width: 820px), (max-height: 520px)');
  const focusTarget = (target) => {
    if (target?.getClientRects().length) target.focus({ preventScroll: true });
    else document.getElementById('viewport').focus({ preventScroll: true });
  };
  const openSheet = (element) => isPopoverOpen(element);
  function closeSheet(element) {
    if (openSheet(element)) element.hidePopover?.();
  }
  function sizeControls() {
    for (const el of [placeMenu, viewOptions]) {
      closeSheet(el);
      el.toggleAttribute('popover', compact.matches);
      el.classList.toggle('glass-popover', compact.matches);
    }
  }
  sizeControls();
  compact.addEventListener('change', sizeControls);
  let tourTrigger = document.getElementById('btn-cruise-open');
  let mapTrigger = btnMapOpen;
  tourTrigger.addEventListener('click', () => { tourTrigger = document.getElementById('btn-cruise-open'); });
  const popoverTriggers = {
    'more-popover': () => document.getElementById('btn-more-open'),
    'schedule-popover': () => document.getElementById('btn-clock-open'),
    'role-popover': () => document.getElementById('btn-role-open'),
    'tour-popover': () => tourTrigger,
    'time-popover': () => document.getElementById('btn-more-open'),
    'place-menu': () => placeToggle,
    'view-options': () => document.getElementById('btn-views'),
  };
  for (const [id, trigger] of Object.entries(popoverTriggers)) {
    const panel = document.getElementById(id);
    panel.addEventListener('toggle', (event) => {
      if (event.newState === 'open') {
        panel.scrollTop = 0;
        if (!panel.contains(document.activeElement)) {
          focusTarget([...panel.querySelectorAll('button, input')].find((el) => el.getClientRects().length));
        }
      } else if (!document.querySelector('dialog[open]') && !findOpenPopover() &&
        (panel.contains(document.activeElement) || document.activeElement === document.body || document.activeElement === trigger())) {
        focusTarget(trigger());
      }
    });
  }
  const aboutDialog = document.getElementById('about-dialog');
  aboutDialog.addEventListener('close', () => focusTarget(popoverTriggers['more-popover']()));
  mapDialog.addEventListener('close', () => focusTarget(mapTrigger));
  for (const dlg of [aboutDialog, mapDialog]) {
    dlg?.addEventListener('click', (e) => {
      if (e.target !== dlg || (e.clientX === 0 && e.clientY === 0)) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        dlg.close();
      }
    });
  }
  mapDialog.querySelector('[data-choice-cancel]').addEventListener('click', () => {
    focusTarget(document.getElementById('map-place'));
  });
  viewOptions.addEventListener('click', (e) => {
    if (e.target?.closest?.('button')) closeSheet(viewOptions);
  });
  placeMenu.addEventListener('click', (e) => {
    if (e.target?.closest?.('[data-vp]')) closeSheet(placeMenu);
  });
  function closeInspector() {
    inspectorCard.hidden = true;
    if (inspectedMeta?.isSeat) {
      focusTarget(btnActStand.hidden ? btnActGuide : btnActStand);
    } else {
      focusTarget();
    }
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    const sheet = findOpenPopover();
    if (sheet) {
      e.preventDefault();
      e.stopPropagation();
      closeSheet(sheet);
      focusTarget(popoverTriggers[sheet.id]?.());
    } else if (!inspectorCard.hidden) {
      e.stopPropagation();
      closeInspector();
    }
  });
  document.querySelectorAll('.weather-chip[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectWeatherMode?.(btn.dataset.weather);
    });
  });

  let draggingTime = false;
  simTimeSlider.addEventListener('pointerdown', () => { draggingTime = true; });
  const releaseSlider = () => { draggingTime = false; };
  window.addEventListener('pointerup', releaseSlider);
  window.addEventListener('pointercancel', releaseSlider);
  window.addEventListener('blur', releaseSlider);
  simTimeSlider.addEventListener('input', () => {
    const m = Number(simTimeSlider.value);
    simSliderVal.textContent = formatSimTime(m);
  });
  simTimeSlider.addEventListener('change', () => {
    onJumpSimMinute(Number(simTimeSlider.value));
  });

  sceneChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.minute);
      if (!Number.isFinite(m) || m < MIN_MINUTE || m > MAX_MINUTE) return;
      onJumpSimMinute(m);
      closeSheet(schedulePopover);
    });
  });

  rolePopover?.querySelectorAll('[data-choose-role]').forEach((button) => {
    button.addEventListener('click', () => {
      rolePopover.hidePopover?.();
      onChooseRole(button.dataset.chooseRole);
    });
  });

  // Map buttons
  btnMapOpen?.addEventListener('click', () => { mapTrigger = btnMapOpen; onOpenFullMap(); });
  btnMiniExpand?.addEventListener('click', () => { mapTrigger = btnMiniExpand; onOpenFullMap(); });
  btnMiniClose?.addEventListener('click', () => {
    if (onCloseMiniMap) onCloseMiniMap();
    showToast('已关闭小地图，可在顶部「更多」或「地图」中重新开启');
  });
  btnMinimapRestore?.addEventListener('click', () => {
    if (onToggleMiniMap) {
      const opened = onToggleMiniMap();
      if (opened) closeSheet(morePopover);
    }
  });
  btnMapShowMini?.addEventListener('click', () => {
    if (onOpenMiniMap) onOpenMiniMap();
    if (mapDialog?.open) mapDialog.close();
    showToast('已重新显示右下角场景平面图');
  });

  // Controlled Role Bar Actions
  document.querySelectorAll('.spov-btn[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSetViewMode(btn.dataset.viewMode);
    });
  });
  btnActEmote.addEventListener('click', () => onStudentEmote());
  btnActGuide.addEventListener('click', () => onStudentGuide());
  btnActLecture.addEventListener('click', () => onTeacherLecture());
  btnActStand.addEventListener('click', () => {
    onStandUp();
    focusTarget(btnActGuide);
  });
  btnActExit.addEventListener('click', () => {
    onReleaseTakeover();
    focusTarget(document.getElementById('btn-role-open'));
  });

  const storyCard = document.getElementById('story-card');
  const storyActions = document.getElementById('story-actions');
  const soundLine = document.createElement('div');
  soundLine.className = 'story-audio';
  const subtitle = document.createElement('span');
  subtitle.id = 'story-caption';
  subtitle.setAttribute('role', 'status');
  const cc = document.createElement('button');
  cc.type = 'button';
  cc.setAttribute('aria-controls', subtitle.id);
  cc.setAttribute('aria-label', '音效字幕');
  const storySound = document.createElement('button');
  storySound.type = 'button';
  storySound.setAttribute('aria-label', '校园声景');
  storySound.addEventListener('click', () => onToggleSound());
  let captions = true;
  let captionTimer;
  function syncCaption() {
    cc.textContent = captions ? '字幕开' : '字幕关';
    cc.setAttribute('aria-pressed', String(captions));
    subtitle.hidden = !captions;
  }
  cc.addEventListener('click', () => {
    captions = !captions;
    syncCaption();
  });
  syncCaption();
  soundLine.append(subtitle, storySound, cc);
  storyCard.append(soundLine);

  function describeSound(stage, paused, choice) {
    clearTimeout(captionTimer);
    let description = '风声与水声';
    if (['welcome', 'waiting', 'meeting', 'together', 'loading', 'unavailable'].includes(stage)) description = '轻轻的风声';
    if (paused) description = '停步 · ' + description;
    if (stage === 'memory') description = choice === 'window' ? '窗边 · 轻风' : '树下 · 风声';
    if (stage === 'farewell') {
      description = '告别铃 · 合成创作';
      captionTimer = setTimeout(() => { subtitle.textContent = '轻轻的风声'; }, 1560);
    }
    subtitle.textContent = description;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && document.body.dataset.story === 'farewell') {
      clearTimeout(captionTimer);
      subtitle.textContent = '轻轻的风声';
    }
  });
  const storySources = document.createElement('details');
  const storyPair = document.createElement('div');
  storyPair.style.cssText = 'display:flex;gap:6px;margin-bottom:8px';
  storySources.style.cssText = 'font-size:13px;line-height:1.6;margin:6px 0;color:#d7dfd8';
  storyActions.before(storyPair, storySources);
  document.getElementById('story-start').addEventListener('click', () => {
    closeSheet(tourPopover);
    onStartStory();
  });
  storyCard.addEventListener('click', event => {
    const button = event.target?.closest?.('[data-story-action]');
    if (!button || event.detail > 1) return;
    onStoryAction(button.dataset.storyAction);
  });

  function renderStory(state) {
    const { stage, paused, solo, era } = state;
    const focusInside = storyCard.contains(document.activeElement);
    storyCard.hidden = !stage;
    describeSound(stage, paused, state.choice);
    if (!stage) {
      delete document.body.dataset.story;
      if (focusInside) focusTarget(document.getElementById('btn-cruise-open'));
      return;
    }
    document.body.dataset.story = stage;
    const pages = {
      loading: ['平江校园', '再走一次泮桥', '正在准备桥边的场景…', []],
      unavailable: ['平江校园', '同伴还没到', '可以再试一次，或先自由逛逛。',
        [['retry', '重试'], ...(era === 'modern' ? [['solo', '自己过桥']] : [])]],
      welcome: ['入学那天 · 艺术创作', '再走一次泮桥',
        solo ? '从这里出发，走到桥顶看看。' : '桥边有人朝我招手。“等你呢，一起走吧！”',
        [['follow', solo ? '出发' : '跟上同学'], ['skip', '直达桥顶'], ['choose', '直达日常']]],
      walking: ['入学那天 · 艺术创作', paused ? '在这里停一停' : '走上泮桥',
        '抬头看，桥那边露出了什么？', [['pause', paused ? '继续走' : '暂停'], ['skip', '直达桥顶']]],
      looking: ['今天 · 泮桥', '抬头看看', '顺着桥往前看。', [['pause', paused ? '继续看' : '暂停'], ['skip', '直达桥顶']]],
      bridge: ['今天 · 泮桥', '桥那边的大成殿', '记住屋檐的样子。站在原地，看看从前。', [['past', '看明代县学'], ['choose', '去校园里走走'], ['back', '回到桥边']]],
      switching: ['泮桥 · 同一视角', '换一段时光', '正在准备另一边的风景…', [['today', '留在今天']]],
      past: ['明代县学 · 据史推想', '屋檐藏到哪儿了？', '想象中的大成门挡住了殿的一部分。门的位置是推想。', [['today', '回到今天']]],
      pair: ['同位对照 · 示意', '暂时换不了景', '右图的大成门遮住了部分殿身。', [['retry', '重试'], ['today', '回到今天']]],
    };
    if (stage === 'bridge' && state.visitedPast) {
      pages.bridge[2] = '门不见了，又看见那片屋檐了。接下来，去哪儿坐一会儿？';
      pages.bridge[3] = [['choose', '去校园里走走'], ['past', '再看县学'], ['back', '回到桥边']];
    }
    const [kicker, title, line, actions] = memoryPage(state) || pages[stage];
    document.getElementById('story-kicker').textContent = kicker;
    document.getElementById('story-title').textContent = title;
    document.getElementById('story-line').textContent = line;
    storyPair.hidden = stage !== 'pair';
    if (stage === 'pair') storyPair.before(storyActions);
    else storySources.after(storyActions);
    // Keep the local pair ready before the visitor requests another era.
    if (['welcome', 'bridge', 'pair'].includes(stage) && !storyPair.childElementCount) {
      for (const [id, label] of [['modern', '今天 · 情景模拟'], ['ancient', '明代 · 据史推想']]) {
        const figure = document.createElement('figure');
        figure.style.cssText = 'margin:0;flex:1;min-width:0;font-size:12px';
        const image = document.createElement('img');
        image.addEventListener('error', () => {
          image.replaceWith(document.createTextNode(image.alt + ' · '));
        }, { once: true });
        image.src = assetUrl('gift/' + id + '.webp');
        image.style.width = '100%';
        image.alt = id === 'modern' ? '前方能看到大成殿' : '设想的大成门遮住部分殿身';
        figure.append(image, label);
        storyPair.append(figure);
      }
    }
    const stop = stage === 'waiting' ? stops.welcome :
      ['past', 'pair'].includes(stage) ? stops.bridge : stops[stage];
    storySources.hidden = !stop?.facts;
    storySources.open = false;
    storySources.replaceChildren();
    if (stop?.facts) {
      const summary = document.createElement('summary');
      const greeting = stage === 'welcome' || stage === 'waiting';
      summary.textContent = greeting ? '故事里的迎接有出处吗？' : '哪些有记载？';
      summary.style.cssText = 'color:#f1dba6;cursor:pointer;padding:4px 0';
      storySources.append(summary);
      for (const key of stop.facts) {
        const item = fact(key);
        const row = document.createElement('p');
        row.textContent = [item.category + ' · ' + item.text, item.source?.title, item.scope].filter(Boolean).join(' ');
        storySources.append(row);
      }
      storySources.append(greeting ? '桥边等候和对白是创作。' : '门与殿的相对位置是据史推想。');
    }
    storyActions.replaceChildren(...actions.map(([action, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.storyAction = action;
      button.textContent = label;
      return button;
    }));
    storyCard.scrollTop = 0;
    if (focusInside) focusTarget(storyActions.firstElementChild || document.getElementById('story-exit'));
  }

  // Cruise
  function startCruise(routeId = activeRouteId) {
    activeRouteId = routeId;
    document.querySelectorAll('.route-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.route === routeId));
    onStartCruise(routeId);
    closeSheet(tourPopover);
  }
  document.querySelectorAll('.route-btn[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => startCruise(btn.dataset.route));
  });
  cruisePauseBtn.addEventListener('click', () => onToggleCruisePause());
  cruisePrevBtn.addEventListener('click', () => onJumpCruiseStop(-1));
  cruiseNextBtn.addEventListener('click', () => onJumpCruiseStop(1));
  cruiseSpeedBtn.addEventListener('click', () => {
    cruiseSpeedMult = cruiseSpeedMult === 1.0 ? 1.5 : cruiseSpeedMult === 1.5 ? 2.0 : 1.0;
    cruiseSpeedBtn.textContent = `${cruiseSpeedMult.toFixed(1)}×`;
    onSetCruiseSpeed(cruiseSpeedMult);
  });
  cruiseStopBtn.addEventListener('click', () => {
    onStopCruise();
    focusTarget(document.getElementById('btn-cruise-open'));
  });
  chkAutoEra.addEventListener('change', () => onSetAutoEraSwitch(chkAutoEra.checked));

  // Lighting & Quality
  lightChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectTimePreset(btn.dataset.time);
    });
  });
  document.querySelectorAll('.quality-chip[data-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectQuality(btn.dataset.quality);
      renderQualityState(btn.dataset.quality);
    });
  });

  // Viewpoint buttons
  function jumpViewpoint(id) {
    document.querySelectorAll('.vp-btn[data-vp]').forEach((b) => b.classList.toggle('is-active', b.dataset.vp === id));
    onSelectViewpoint(id);
  }
  document.querySelectorAll('.vp-btn[data-vp]').forEach((btn) => {
    btn.addEventListener('click', () => jumpViewpoint(btn.dataset.vp));
  });
  vpBtnAllIndoor?.addEventListener('click', () => {
    tourTrigger = compact.matches ? placeToggle : vpBtnAllIndoor;
    closeSheet(placeMenu);
    const indoorTab = document.getElementById('tab-tour-indoor');
    indoorTab?.click();
    tourPopover?.showPopover?.();
  });
  document.querySelectorAll('.indoor-jump').forEach((btn) => {
    btn.addEventListener('click', () => {
      jumpViewpoint(btn.dataset.vp);
      closeSheet(tourPopover);
    });
  });

  // Inspector Card
  inspectorClose.addEventListener('click', closeInspector);
  inspectorEnterBtn?.addEventListener('click', () => {
    if (inspectedMeta && onEnterMeta) {
      onEnterMeta(inspectedMeta);
      inspectorCard.hidden = true;
    }
  });
  inspectorFocusBtn?.addEventListener('click', () => {
    if (inspectedMeta && onFocusMeta) {
      onFocusMeta(inspectedMeta);
    }
  });
  inspectorTakeoverBtn.addEventListener('click', () => {
    if (inspectedMeta?.actorId) {
      onTakeoverActor(inspectedMeta.actorId);
      inspectorCard.hidden = true;
    }
  });
  inspectorWalkBtn.addEventListener('click', () => {
    if (inspectedMeta && onWalkToMeta) onWalkToMeta(inspectedMeta);
  });

  renderEraState(initialEra);
  renderQualityState(initialQuality);

  return {
    syncEra(era) {
      inspectedMeta = null;
      inspectorCard.hidden = true;
      speechBubblesEl?.replaceChildren();
      renderEraState(era);
    },
    syncQuality(tier) { renderQualityState(tier); },
    syncMode(mode, actor) {
      currentMode = mode;
      controlledActor = actor || null;
      renderControlledBar();
    },
    setSeated(seat, state) {
      const wasGuide = document.activeElement === btnActGuide;
      walkingToSeat = state === 'going';
      seatedLabel = state === 'seated' ? plain(seat.label) : '';
      renderControlledBar();
      if (walkingToSeat) {
        if (wasGuide) focusTarget(btnActStand);
        this.showInspector({
          isSeat: true, id: seat.id, name: seat.label, era: seat.era,
          subtitle: '正在前往座位，可随时取消。', description: seat.quote,
        });
        return;
      }
      const message = {
        seated: '已就坐。点「起身」继续漫游。',
        cancelled: '已取消入座，可以重新选座。',
        stood: '已起身，可以继续漫游。',
        occupied: '这里已有同学，请选一个空位。',
      }[state];
      if (inspectedMeta?.isSeat && inspectedMeta.id === seat.id && !inspectorCard.hidden) {
        inspectorSubtitle.textContent = message;
      } else if (state === 'occupied') showToast(message);
    },
    syncClock(snap) {
      if (!Number.isFinite(snap?.minutes)) return;
      const minutes = bounded(snap.minutes, MIN_MINUTE, MAX_MINUTE);
      const time = formatSimTime(minutes);
      if (simClockText.textContent !== time) simClockText.textContent = time;
      if (!draggingTime) {
        simTimeSlider.value = String(Math.floor(minutes));
        simSliderVal.textContent = time;
      }
      const title = plain(currentEra === 'ancient' ? snap.eventMeta?.ancientTitle : snap.eventMeta?.modernTitle);
      if (simEventTag) simEventTag.textContent = snap.preDismissal && currentEra === 'modern'
        ? '放学前夕' : title.split('·')[0].trim();
      const speed = bounded(snap.speedMult, 0, 15);
      btnClockSpeed.textContent = `${speed || 1}×`;
      btnClockPause.textContent = speed === 0 ? '▶' : '⏸';
      btnClockPause.title = speed === 0 ? '播放模拟时间' : '暂停模拟时间';
      btnClockPause.setAttribute('aria-label', btnClockPause.title);
      for (const chip of sceneChips) {
        const active = Number(chip.dataset.minute) === Math.floor(minutes);
        chip.classList.toggle('is-active', active);
        chip.setAttribute('aria-pressed', String(active));
      }
      for (const chip of lightChips) {
        chip.classList.toggle('is-active', SCENE_TIMES[chip.dataset.time] === Math.floor(minutes));
      }
    },
    syncActiveViewpoint(id) {
      document.querySelectorAll('.vp-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.vp === id));
    },
    syncWeather(weather) {
      if (!plain(weather?.label)) return;
      if (weatherPillIcon) weatherPillIcon.textContent = plain(weather.icon, '☀');
      if (weatherDetailText) weatherDetailText.textContent = `银杏季 · 模拟天气 · ${weather.label}`;
      document.querySelectorAll('.weather-chip[data-weather]').forEach((btn) => {
        const selected = btn.dataset.weather === weather.mode;
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });
    },
    syncMotion(enabled) {
      document.body.classList.toggle('reduce-motion', enabled);
      btnMotionToggle.setAttribute('aria-pressed', String(enabled));
      motionBadge.textContent = enabled ? '已减少' : '正常';
      motionBadge.classList.toggle('is-on', enabled);
    },
    syncSound(muted) {
      btnSoundToggle?.setAttribute('aria-pressed', String(!muted));
      storySound.textContent = muted ? '静音' : '有声';
      storySound.setAttribute('aria-pressed', String(!muted));
      if (soundStatusBadge) {
        soundStatusBadge.textContent = muted ? '🔇 静音' : '🔊 开启';
        soundStatusBadge.classList.toggle('is-on', !muted);
      }
    },
    syncMiniMapVisible(visible) {
      renderMiniMapVisible(visible);
    },
    updateSpeechBubbles(items) {
      if (!speechBubblesEl) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const inset = Math.min(120, vw / 2);
      let used = 0;
      for (const item of Array.isArray(items) ? items : []) {
        if (!plain(item?.line) || !Number.isFinite(item.sx) || !Number.isFinite(item.sy)) continue;
        let bubble = speechBubblesEl.children[used++];
        if (!bubble) {
          bubble = document.createElement('div');
          bubble.className = 'speech-bubble';
          bubble.append(document.createElement('strong'), document.createTextNode(''));
          speechBubblesEl.append(bubble);
        }
        const speaker = plain(item.name);
        const prefix = speaker ? `虚构${speaker} · ` : '虚构角色 · ';
        if (bubble.firstChild.textContent !== prefix) bubble.firstChild.textContent = prefix;
        if (bubble.lastChild.data !== item.line) bubble.lastChild.data = item.line;
        bubble.style.left = `${Math.round(bounded(item.sx, inset, vw - inset))}px`;
        bubble.style.top = `${Math.round(bounded(item.sy, Math.min(90, vh / 2), vh - Math.min(90, vh / 2)))}px`;
      }
      while (speechBubblesEl.childElementCount > used) speechBubblesEl.lastChild.remove();
    },
    showToast,
    showRecoveryBanner,
    hideRecoveryBanner,
    showCue(title) {
      if (recoveryActive) return;
      showToast('模拟片段 · ' + title);
      cueActive = true;
    },
    clearCue() {
      if (cueActive) showToast('');
    },
    renderStory,
    renderCruiseState(state) {
      if (!state?.isPlaying) return;
      const total = Math.floor(bounded(state.stopTotal, 0, 10000));
      const step = Math.floor(bounded(state.stopIndex, 0, Math.max(total - 1, 0))) + 1;
      const route = plain(state.routeLabel, '校园巡览');
      cruiseRouteLabel.textContent = '家长作品 · ' + (total ? `${route} (${step}/${total})` : route);
      cruiseStopTitle.textContent = plain(state.stopTitle);
      const narration = plain(state.narration);
      const category = state.era === 'ancient' ? '据史推想' : '情景模拟';
      cruiseNarration.textContent = narration.startsWith('【') ? narration : `【${category}】${narration}`;
      cruiseProgressFill.style.width = `${Math.round(bounded(state.progress, 0, 1) * 100)}%`;
      cruisePauseBtn.textContent = state.isPaused ? '继续' : '暂停';
    },
    showInspector(meta) {
      if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
        inspectedMeta = null;
        inspectorCard.hidden = true;
        return;
      }
      inspectedMeta = meta;
      const ancient = currentEra === 'ancient';
      const factId = meta.facts?.[currentEra];
      const label = meta.isActor ? '艺术创作' : ancient ? '据史推想' : '情景模拟';
      inspectorRole.textContent = '家长作品 · ' + label;
      inspectorName.textContent = plain(meta.name);
      inspectorSubtitle.textContent = plain(meta.subtitle);
      inspectorDesc.textContent = factId ? caption(factId) + ' 见「更多 → 校史档案」。' : plain(meta.description);
      const enterVp = plain(ancient ? meta.enterViewpointAncient : meta.enterViewpointModern, plain(meta.enterViewpoint));
      const enterLabel = plain(ancient ? meta.enterLabelAncient : meta.enterLabelModern, plain(meta.enterLabel, '进入室内'));
      if (inspectorEnterBtn) {
        inspectorEnterBtn.hidden = !enterVp;
        if (enterVp) {
          inspectorEnterBtn.textContent = `🚪 ${enterLabel}`;
        }
      }
      if (inspectorEnterHint) {
        if (enterVp) {
          const isWalking = currentMode === 'walk' || currentMode === 'actor_tp' || currentMode === 'actor_fp' || currentMode === 'locked';
          inspectorEnterHint.textContent = isWalking
            ? `步入指引：可直接从正门走入，或点击下方「${enterLabel}」一键直达室内。`
            : `步入指引：点下方「${enterLabel}」一键直达、双击建筑模型，或切换「漫游」从正门走入。`;
          inspectorEnterHint.hidden = false;
        } else {
          inspectorEnterHint.hidden = true;
        }
      }
      if (inspectorFocusBtn) {
        inspectorFocusBtn.hidden = !(!controlledActor && meta.position && !meta.isActor && !meta.isSeat);
      }
      const canTakeover = !!(meta.isActor && (meta.actorRole === 'student' || meta.actorRole === 'teacher'));
      inspectorTakeoverBtn.hidden = !canTakeover;
      inspectorWalkBtn.hidden = !(controlledActor && meta.position && !meta.isActor && !meta.isSeat);
      inspectorCard.hidden = false;
      inspectorCard.scrollTop = 0;
    },
    startDefaultCruise() { startCruise(activeRouteId); },
  };
}
