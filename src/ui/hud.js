import { formatSimTime } from '../sim/digitalTwinEngine.js';
import { computeSolarFor } from '../sim/realWorldSync.js';

// Feature-detected progressive enhancement polyfills
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('@oddbird/popover-polyfill');
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  import('invokers-polyfill');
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
  onToggleClockMode,
  onSelectWeatherMode,
  onToggleSound,
  onOpenPredictDialog,
  onApplyPrediction,
  onTestBell,
  onStartCalisthenics,
  onAddLedgerEvent,
  onApplyCustomEvent,
  onOpenFullMap,
  onCloseMiniMap,
  onOpenMiniMap,
  onToggleMiniMap,
  onRequestRoster,
  onTakeoverActor,
  onReleaseTakeover,
  onSetViewMode,
  onExitWalkMode,
  onStudentEmote,
  onStudentGuide,
  onTeacherLecture,
  onTeacherBell,
  onStandUp,
  onWalkToMeta,
  onFocusMeta,
  onEnterMeta,
  onSelectViewpoint,
  onStartCruise,
  onStopCruise,
  onToggleCruisePause,
  onJumpCruiseStop,
  onSetCruiseSpeed,
  onSetAutoEraSwitch,
}) {
  const eraBadge = document.getElementById('era-badge');
  const eraTitle = document.getElementById('era-title');
  const eraSubtitle = document.getElementById('era-subtitle');
  const btnEraAncient = document.getElementById('btn-era-ancient');
  const btnEraModern = document.getElementById('btn-era-modern');
  const btnEraToggle = document.getElementById('btn-era-toggle');

  // Clock & Schedule
  const simClockText = document.getElementById('sim-clock-text');
  const simEventTag = document.getElementById('sim-event-tag');
  const simEventDesc = document.getElementById('sim-event-desc');
  const simTimeSlider = document.getElementById('sim-time-slider');
  const simSliderVal = document.getElementById('sim-slider-val');
  const btnClockPause = document.getElementById('btn-clock-pause');
  const btnClockSpeed = document.getElementById('btn-clock-speed');
  const btnClockMode = document.getElementById('btn-clock-mode');
  const weatherPillIcon = document.getElementById('weather-pill-icon');
  const weatherPillTemp = document.getElementById('weather-pill-temp');
  const weatherDetailText = document.getElementById('weather-detail-text');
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
  const btnPredictOpen = document.getElementById('btn-predict-open');
  const predictDialog = document.getElementById('predict-dialog');
  const predictBadge = document.getElementById('predict-badge');
  const predictConf = document.getElementById('predict-confidence');
  const predictTitle = document.getElementById('predict-title');
  const predictSummary = document.getElementById('predict-summary');
  const predictEbikeEst = document.getElementById('predict-ebike-est');
  const predictSpaceBars = document.getElementById('predict-space-bars');
  const predictMultiYearList = document.getElementById('predict-multiyear-list');
  const predictRecentList = document.getElementById('predict-recent-list');
  const btnPredictApply = document.getElementById('btn-predict-apply');
  const btnPredictCali = document.getElementById('btn-predict-calisthenics');
  const btnPredictBell = document.getElementById('btn-predict-bell');
  const ledgerTitleInput = document.getElementById('ledger-title');
  const ledgerTypeSelect = document.getElementById('ledger-type');
  const btnLedgerAdd = document.getElementById('btn-ledger-add');
  const speechBubblesEl = document.getElementById('speech-bubbles');
  const customEventTime = document.getElementById('custom-event-time');
  const customEventType = document.getElementById('custom-event-type');
  const btnApplyCustomEvent = document.getElementById('btn-apply-custom-event');
  const eventToast = document.getElementById('event-toast');

  // Popovers & Buttons
  const schedulePopover = document.getElementById('schedule-popover');
  const rosterPopover = document.getElementById('roster-popover');
  const rosterListEl = document.getElementById('roster-list');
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
  const btnActCalisthenics = document.getElementById('btn-act-calisthenics');
  const btnActBellClass = document.getElementById('btn-act-bell-class');
  const btnActBellDismiss = document.getElementById('btn-act-bell-dismiss');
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
  let rosterFilter = 'all';
  let inspectedMeta = null;
  let activeRouteId = 'daily_theater';
  let cruiseSpeedMult = 1.0;
  let toastTimer = null;
  let lastWeatherSnapshot = null;
  let lastSimMinutes = null;
  let lastClockMode = 'sim';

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

  function updateWeatherDetailText() {
    if (!weatherDetailText || !lastWeatherSnapshot) return;
    const w = lastWeatherSnapshot;
    const srcLabel = w.source === 'live' ? 'Open-Meteo实时' : w.source === 'manual' ? '手动天气演练' : '姑苏气候基准';
    let elevDeg = w.sunElevationDeg;
    if (lastClockMode !== 'realtime' && typeof lastSimMinutes === 'number') {
      elevDeg = computeSolarFor(w.realDate || new Date(), lastSimMinutes).sunElevationDeg;
    }
    const sunLabel = elevDeg <= 0 ? `夜幕（太阳已落山 ${elevDeg}°）` : `太阳高度角 ${elevDeg}°`;
    weatherDetailText.textContent = `${w.icon} ${w.label} · ${w.tempC}°C · 湿度 ${w.humidity}% · ${sunLabel}（${srcLabel}）`;
  }

  function showToast(msg) {
    if (!eventToast || !msg) return;
    eventToast.textContent = msg;
    eventToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { eventToast.hidden = true; }, 4200);
  }

  function renderEraState(era) {
    currentEra = era;
    document.body.dataset.era = era;
    const isAncient = era === 'ancient';
    btnEraAncient.classList.toggle('is-active', isAncient);
    btnEraModern.classList.toggle('is-active', !isAncient);

    if (isAncient) {
      eraBadge.textContent = '1541';
      eraTitle.textContent = '明 · 长洲县学';
      if (eraSubtitle) eraSubtitle.textContent = '舒汀迁建今址 · 先师庙 / 明伦堂卧碑 / 尊经阁 / 射圃';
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
      btnActBellClass.textContent = '云板讲学';
      btnActBellDismiss.textContent = '云板散学';
    } else {
      eraBadge.textContent = '2026';
      eraTitle.textContent = '苏州市平江实验学校';
      if (eraSubtitle) eraSubtitle.textContent = '干将东路518号 · 长洲县学旧址 · 一体两翼五空间';
      if (vpBtnDacheng) vpBtnDacheng.textContent = '大成殿';
      if (vpBtnDachengIn) vpBtnDachengIn.textContent = '殿内';
      if (vpBtnCls) vpBtnCls.textContent = '六(5)班';
      if (vpBtnLib) vpBtnLib.textContent = '平江书院';
      if (vpBtnCy) vpBtnCy.textContent = '大礼堂';
      if (vpBtnGate) vpBtnGate.textContent = '南门';
      if (vpBtnNorth) vpBtnNorth.textContent = '行健操场';
      if (popBtnCls) popBtnCls.textContent = '六(5)班(2F)';
      if (popBtnLib) popBtnLib.textContent = '平江书院内';
      if (popBtnCy) popBtnCy.textContent = '长元大报告厅';
      if (popBtnGate) popBtnGate.textContent = '门外接送区';
      btnActEmote.textContent = '举手发言';
      btnActBellClass.textContent = '上课铃';
      btnActBellDismiss.textContent = '放学铃';
    }
    const chipLabels = isAncient
      ? {
          460: '辰初 07:40 入泮',
          485: '辰正 08:05 仪门集礼',
          540: '巳时 09:00 明伦讲学',
          600: '午初 10:00 释奠雅乐',
          625: '午正 10:25 射圃游艺',
          735: '未初 12:15 斋舍自修',
          870: '申初 14:30 银杏咏怀',
          1020: '申末 17:00 散学归途',
          1110: '戌初 18:30 闭门静谧',
        }
      : {
          460: '07:40 早入校',
          485: '08:05 升旗礼',
          540: '09:00 正式上课',
          600: '10:00 课间操 ★',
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

    if (!isControlling) return;
    const isTeacher = controlledActor.role === 'teacher';
    const roleTag = isTeacher
      ? (currentEra === 'ancient' ? '明代教谕/训导' : '现代教师')
      : (currentEra === 'ancient' ? '明代县学生员' : '现代学生');
    rcBadge.textContent = seatedLabel
      ? `已就坐 · ${controlledActor.name}`
      : `${controlledActor.name} · ${roleTag}`;
    if (rcDesc) {
      rcDesc.textContent = isTeacher
        ? '支持讲台「开讲授课」触发全班举手、随时敲铃号令全校迁徙'
        : '点击地面/空座/地图行走入座（双击慢跑），或点「日程导引」前往当前课堂';
    }

    btnActEmote.hidden = isTeacher;
    btnActGuide.hidden = isTeacher;
    btnActLecture.hidden = !isTeacher;
    if (btnActCalisthenics) btnActCalisthenics.hidden = !isTeacher;
    btnActBellClass.hidden = !isTeacher;
    btnActBellDismiss.hidden = !isTeacher;
    btnActStand.hidden = !seatedLabel;

    document.querySelectorAll('.spov-btn[data-view-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.viewMode === currentMode);
    });
  }

  function renderRoster() {
    if (!rosterListEl || !onRequestRoster) return;
    const list = onRequestRoster();
    const filtered = rosterFilter === 'all' ? list : list.filter((x) => x.role === rosterFilter);
    rosterListEl.innerHTML = '';
    for (const item of filtered.slice(0, 32)) {
      const row = document.createElement('div');
      row.className = `roster-item${item.controlled ? ' is-controlled' : ''}`;
      row.innerHTML = `
        <div class="roster-info">
          <span class="roster-name">${item.name} · <small>${item.spaceName}</small></span>
          <span class="roster-meta">${item.activity}</span>
        </div>
        <button type="button" class="roster-take-btn">${item.controlled ? '控制中' : '接管'}</button>
      `;
      row.querySelector('.roster-take-btn').addEventListener('click', () => {
        onTakeoverActor(item.id);
        if (rosterPopover?.matches?.(':popover-open')) rosterPopover.hidePopover?.();
      });
      rosterListEl.appendChild(row);
    }
  }

  function renderQualityState(tier) {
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
  btnEraToggle?.addEventListener('click', async () => {
    const next = await onToggleEra();
    renderEraState(next);
  });
  btnEraAncient.addEventListener('click', async () => {
    await onSelectEra('ancient');
    renderEraState('ancient');
  });
  btnEraModern.addEventListener('click', async () => {
    await onSelectEra('modern');
    renderEraState('modern');
  });

  btnClockPause.addEventListener('click', () => {
    const spd = onToggleClockPause();
    btnClockPause.textContent = spd === 0 ? '▶' : '⏸';
  });
  btnClockSpeed.addEventListener('click', () => {
    const spd = onCycleClockSpeed();
    btnClockSpeed.textContent = `${spd}×`;
    btnClockPause.textContent = spd === 0 ? '▶' : '⏸';
  });
  btnClockMode?.addEventListener('click', () => {
    if (onToggleClockMode) onToggleClockMode();
  });
  btnSoundToggle?.addEventListener('click', () => {
    if (onToggleSound) onToggleSound();
  });
  btnTimeOpen?.addEventListener('click', () => {
    if (morePopover?.matches?.(':popover-open')) morePopover.hidePopover?.();
    timePopover?.showPopover?.();
  });
  btnPredictOpen?.addEventListener('click', () => {
    if (morePopover?.matches?.(':popover-open')) morePopover.hidePopover?.();
    if (onOpenPredictDialog) onOpenPredictDialog();
    predictDialog?.showModal?.();
  });
  btnAboutOpen?.addEventListener('click', () => {
    if (morePopover?.matches?.(':popover-open')) morePopover.hidePopover?.();
  });
  btnWalkExit?.addEventListener('click', () => {
    if (onExitWalkMode) onExitWalkMode();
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

  // Return focus to trigger button when dismissing a popover via its internal close button
  const popoverTriggerMap = {
    'more-popover': 'btn-more-open',
    'schedule-popover': 'btn-clock-open',
    'roster-popover': 'btn-roster-open',
    'tour-popover': 'btn-cruise-open',
    'time-popover': 'btn-more-open',
  };
  document.querySelectorAll('.popover-close-btn[popovertarget]').forEach((closeBtn) => {
    closeBtn.addEventListener('click', () => {
      const targetId = closeBtn.getAttribute('popovertarget');
      const triggerId = popoverTriggerMap[targetId];
      if (triggerId) {
        requestAnimationFrame(() => document.getElementById(triggerId)?.focus?.());
      }
    });
  });
  btnPredictApply?.addEventListener('click', () => {
    if (onApplyPrediction) onApplyPrediction();
    predictDialog?.close?.();
  });
  btnPredictCali?.addEventListener('click', () => {
    if (onStartCalisthenics) onStartCalisthenics();
    predictDialog?.close?.();
  });
  btnPredictBell?.addEventListener('click', () => {
    if (onTestBell) onTestBell();
  });
  btnLedgerAdd?.addEventListener('click', () => {
    if (onAddLedgerEvent) {
      onAddLedgerEvent({
        title: ledgerTitleInput?.value || '',
        eventType: ledgerTypeSelect?.value || 'calisthenics',
      });
      if (ledgerTitleInput) ledgerTitleInput.value = '';
    }
  });
  document.querySelectorAll('.weather-chip[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.weather-chip[data-weather]').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (onSelectWeatherMode) onSelectWeatherMode(btn.dataset.weather);
    });
  });

  simTimeSlider.addEventListener('input', () => {
    const m = Number(simTimeSlider.value);
    simSliderVal.textContent = formatSimTime(m);
  });
  simTimeSlider.addEventListener('change', () => {
    onJumpSimMinute(Number(simTimeSlider.value));
  });

  document.querySelectorAll('.event-jump-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.minute);
      onJumpSimMinute(m);
      if (schedulePopover?.matches?.(':popover-open')) schedulePopover.hidePopover?.();
    });
  });

  btnApplyCustomEvent.addEventListener('click', () => {
    const [hh, mm] = (customEventTime.value || '15:30').split(':').map(Number);
    const totalMin = (hh || 15) * 60 + (mm || 0);
    onApplyCustomEvent(totalMin, customEventType.value);
    showToast(`已设定 ${formatSimTime(totalMin)} 自定义校园事件并跳转！`);
    if (schedulePopover?.matches?.(':popover-open')) schedulePopover.hidePopover?.();
  });

  // Roster refresh when popover opens
  rosterPopover?.addEventListener('toggle', (e) => {
    if (e.newState === 'open') renderRoster();
  });
  document.querySelectorAll('[data-roster-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rosterFilter = btn.dataset.rosterFilter;
      document.querySelectorAll('[data-roster-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderRoster();
    });
  });

  // Map buttons
  btnMapOpen?.addEventListener('click', () => onOpenFullMap());
  btnMiniExpand?.addEventListener('click', () => onOpenFullMap());
  btnMiniClose?.addEventListener('click', () => {
    if (onCloseMiniMap) onCloseMiniMap();
    showToast('已关闭小地图，可在顶部「更多」或「地图」中重新开启');
  });
  btnMinimapRestore?.addEventListener('click', () => {
    if (onToggleMiniMap) {
      const opened = onToggleMiniMap();
      if (opened && morePopover?.matches?.(':popover-open')) morePopover.hidePopover?.();
    }
  });
  btnMapShowMini?.addEventListener('click', () => {
    if (onOpenMiniMap) onOpenMiniMap();
    if (mapDialog?.open) mapDialog.close();
    showToast('已重新显示右下角实时平面图');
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
  btnActCalisthenics?.addEventListener('click', () => onStartCalisthenics && onStartCalisthenics());
  btnActBellClass.addEventListener('click', () => onTeacherBell('in_class'));
  btnActBellDismiss.addEventListener('click', () => onTeacherBell('dismissal'));
  btnActStand.addEventListener('click', () => onStandUp());
  btnActExit.addEventListener('click', () => onReleaseTakeover());

  // Cruise
  function startCruise(routeId = activeRouteId) {
    activeRouteId = routeId;
    document.querySelectorAll('.route-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.route === routeId));
    onStartCruise(routeId);
    if (tourPopover?.matches?.(':popover-open')) tourPopover.hidePopover?.();
  }
  document.querySelectorAll('.route-btn').forEach((btn) => {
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
  cruiseStopBtn.addEventListener('click', () => onStopCruise());
  chkAutoEra.addEventListener('change', () => onSetAutoEraSwitch(chkAutoEra.checked));

  // Lighting & Quality
  document.querySelectorAll('.time-chip[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.time-chip[data-time]').forEach((b) => b.classList.toggle('is-active', b === btn));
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
    const indoorTab = document.getElementById('tab-tour-indoor');
    indoorTab?.click();
    tourPopover?.showPopover?.();
  });
  document.querySelectorAll('.indoor-jump').forEach((btn) => {
    btn.addEventListener('click', () => {
      jumpViewpoint(btn.dataset.vp);
      if (tourPopover?.matches?.(':popover-open')) tourPopover.hidePopover?.();
    });
  });

  // Inspector Card
  inspectorClose.addEventListener('click', () => { inspectorCard.hidden = true; });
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
    syncEra(era) { renderEraState(era); },
    syncQuality(tier) { renderQualityState(tier); },
    syncMode(mode, actor) {
      currentMode = mode;
      controlledActor = actor || null;
      renderControlledBar();
    },
    // FIX: Dynamically sync inspector card subtitle when seated / stood up!
    setSeated(seat) {
      seatedLabel = seat ? seat.label : '';
      renderControlledBar();
      if (!inspectorCard.hidden && inspectedMeta?.isSeat) {
        if (seat) {
          inspectorSubtitle.textContent = `已就坐 · ${seat.label}（点击「起身」或任意地面恢复行走）`;
        } else {
          inspectorSubtitle.textContent = '已起身 · 可继续在校园内自由漫步';
        }
      }
    },
    syncClock(snap) {
      simClockText.textContent = snap.timeText;
      if (document.activeElement !== simTimeSlider) {
        simTimeSlider.value = String(Math.round(snap.minutes));
        simSliderVal.textContent = snap.timeText;
      }
      const title = currentEra === 'ancient' ? snap.eventMeta.ancientTitle : snap.eventMeta.modernTitle;
      const desc = currentEra === 'ancient' ? snap.eventMeta.ancientDesc : snap.eventMeta.modernDesc;
      if (simEventTag) simEventTag.textContent = snap.preDismissal && currentEra === 'modern' ? '放学前夕' : title.split('·')[0].trim();
      if (simEventDesc) simEventDesc.textContent = `${title}：${desc}`;
      btnClockSpeed.textContent = `${snap.speedMult}×`;
      btnClockPause.textContent = snap.speedMult === 0 ? '▶' : '⏸';
      if (btnClockMode) {
        const isRt = snap.clockMode === 'realtime';
        btnClockMode.textContent = isRt ? '实时' : '仿真';
        btnClockMode.classList.toggle('is-realtime', isRt);
      }
      lastSimMinutes = snap.minutes;
      lastClockMode = snap.clockMode;
      updateWeatherDetailText();
    },
    syncActiveViewpoint(id) {
      document.querySelectorAll('.vp-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.vp === id));
    },
    syncClockMode(mode) {
      lastClockMode = mode;
      if (btnClockMode) {
        const isRt = mode === 'realtime';
        btnClockMode.textContent = isRt ? '实时' : '仿真';
        btnClockMode.classList.toggle('is-realtime', isRt);
      }
      updateWeatherDetailText();
    },
    syncWeather(weather) {
      if (!weather) return;
      lastWeatherSnapshot = weather;
      if (weatherPillIcon) weatherPillIcon.textContent = weather.icon || '☀';
      if (weatherPillTemp) weatherPillTemp.textContent = `${weather.tempC ?? 18}°C`;
      updateWeatherDetailText();
      document.querySelectorAll('.weather-chip[data-weather]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.weather === (weather.mode || 'auto'));
      });
    },
    syncSound(muted) {
      if (soundStatusBadge) {
        soundStatusBadge.textContent = muted ? '🔇 静音' : '🔊 开启';
        soundStatusBadge.classList.toggle('is-on', !muted);
      }
    },
    syncMiniMapVisible(visible) {
      renderMiniMapVisible(visible);
    },
    renderPrediction(pred) {
      if (!pred) return;
      if (predictBadge) predictBadge.textContent = pred.badge || '实时推演';
      if (predictConf) predictConf.textContent = `置信度 ${pred.confidence}%`;
      if (predictTitle) predictTitle.textContent = pred.title;
      if (predictSummary) predictSummary.textContent = pred.summary;
      if (predictEbikeEst) predictEbikeEst.textContent = String(pred.expectedEbikes ?? 0);
      if (predictSpaceBars) {
        predictSpaceBars.innerHTML = (pred.spaceDistribution || [])
          .map((sp) => `
            <div class="space-bar-row">
              <span>${sp.label}</span>
              <div class="space-bar-track"><div class="space-bar-fill" style="width:${sp.pct}%"></div></div>
              <span>${sp.pct}%</span>
            </div>
          `)
          .join('');
      }
      if (predictMultiYearList) {
        predictMultiYearList.innerHTML = (pred.multiYearRecords || [])
          .map((r) => `<li><strong>${r.year}年${r.month}月${r.day}日 · ${r.title}</strong><span>${r.note}（距今同日 ±${r.dayDiff} 天）</span></li>`)
          .join('');
      }
      if (predictRecentList) {
        predictRecentList.innerHTML = (pred.recent30dFactors || [])
          .map((f) => `<li><strong>${f.dateStr} · ${f.title}（权重 ${f.weight}）</strong><span>${f.note}</span></li>`)
          .join('');
      }
    },
    updateSpeechBubbles(items) {
      if (!speechBubblesEl) return;
      if (!items || items.length === 0) {
        speechBubblesEl.innerHTML = '';
        return;
      }
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      speechBubblesEl.innerHTML = items
        .map((it) => {
          const sx = Math.round(Math.max(120, Math.min(vw - 120, it.sx)));
          const sy = Math.round(Math.max(90, Math.min(vh - 90, it.sy)));
          return `<div class="speech-bubble" style="left:${sx}px;top:${sy}px"><strong>${it.name}:</strong>${it.line}</div>`;
        })
        .join('');
    },
    openPredictModal() {
      predictDialog?.showModal?.();
    },
    showToast,
    renderCruiseState(state) {
      if (!state.isPlaying) return;
      cruiseRouteLabel.textContent = `${state.routeLabel} (${state.stopIndex + 1}/${state.stopTotal})`;
      cruiseStopTitle.textContent = state.stopTitle;
      cruiseNarration.textContent = state.narration;
      cruiseProgressFill.style.width = `${Math.round(state.progress * 100)}%`;
      cruisePauseBtn.textContent = state.isPaused ? '继续' : '暂停';
    },
    showInspector(meta) {
      inspectedMeta = meta;
      inspectorRole.textContent = meta.role || (meta.era === 'ancient' ? '历史遗存' : '校园地标');
      inspectorName.textContent = meta.name || '';
      inspectorSubtitle.textContent = meta.subtitle || '';
      inspectorDesc.textContent = meta.description || '';
      const enterVp = currentEra === 'ancient'
        ? (meta.enterViewpointAncient || meta.enterViewpoint)
        : (meta.enterViewpointModern || meta.enterViewpoint);
      const enterLabel = enterVp
        ? (currentEra === 'ancient'
          ? (meta.enterLabelAncient || meta.enterLabel || '进入室内')
          : (meta.enterLabelModern || meta.enterLabel || '进入室内'))
        : '';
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
        inspectorFocusBtn.hidden = !(!controlledActor && meta.position && !meta.isSeat);
      }
      const canTakeover = !!(meta.isActor && (meta.actorRole === 'student' || meta.actorRole === 'teacher'));
      inspectorTakeoverBtn.hidden = !canTakeover;
      inspectorWalkBtn.hidden = !(controlledActor && meta.position && !meta.isSeat);
      inspectorCard.hidden = false;
    },
    startDefaultCruise() { startCruise(activeRouteId); },
  };
}
