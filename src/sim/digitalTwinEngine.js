import { setSouthGateOpen } from '../world/campusRegistry.js';

/**
 * 24-Hour Spatio-Temporal Digital Twin Simulation Kernel (06:30 ~ 21:00)
 * - Default boot at 16:50 (1x = 1 sim min / real sec) -> showcases 17:00 dismissal & parent e-bike pickup!
 * - Drives continuous solar lighting, motorized south gate open/close, dual-era scheduled events,
 *   custom user-defined time events, and teacher bell commands.
 */

export const MIN_MINUTE = 6 * 60 + 30;  // 06:30 (390)
export const MAX_MINUTE = 21 * 60;      // 21:00 (1260)

export const EVENT_TYPES = {
  morning_arrival: {
    id: 'morning_arrival',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 0.75,
    bellType: null,
    modernTitle: '早入校 · 护学迎晨',
    ancientTitle: '辰时入泮 · 诸生赴学',
    modernDesc: '南门电动门大开，干将东路送学电动车云集，护学老师值守，学生跨泮桥有序进入两翼教学楼。',
    ancientDesc: '古城新学前街晨雾初散，生员戴方巾着襕衫捧典籍跨泮桥、穿大成门入泮作揖。',
  },
  flag_raising: {
    id: 'flag_raising',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '升旗仪式 · 注目礼',
    ancientTitle: '朔望释菜礼 · 敬圣',
    modernDesc: '全体师生整齐列队于行健升旗台前，向白玉兰旗台国旗行注目礼，聆听国旗下微课。',
    ancientDesc: '明代县学朔望齐集大成殿月台与先师庙行礼致敬。',
  },
  in_class: {
    id: 'in_class',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'class_bell',
    modernTitle: '正式上课 · 全员入室',
    ancientTitle: '巳时会讲 · 明伦堂授经',
    modernDesc: '上课铃响！全校学生沿路网步入平江书院教学区、长元学斋与北区启智教学楼上课，西侧行健操场彻底清空。',
    ancientDesc: '明伦堂内韩训导登坛授经（旁立明太祖洪武卧碑），全体生员端坐书案研读，庭院肃静。',
  },
  calisthenics: {
    id: 'calisthenics',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '阳光大课间 · 广播体操',
    ancientTitle: '午初释奠礼 · 雅乐迎圣',
    modernDesc: '广播体操进行曲奏响！全校师生集结行健操场整齐列队，随着节拍开展广播体操锻炼。',
    ancientDesc: '司礼官与礼生入先师庙「至圣先师孔子神位」前肃行拱手释奠礼，乐生列班肃立。',
  },
  recess: {
    id: 'recess',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '大课间 · 活力行健',
    ancientTitle: '午初释奠礼 · 雅乐迎圣',
    modernDesc: '下课铃响！同学们涌向西侧行健操场慢跑、篮球对抗，并在古银杏庭院与月台开展研学微课。',
    ancientDesc: '司礼官与礼生入先师庙「至圣先师孔子神位」前肃行拱手释奠礼，西侧射圃亦有生员习射。',
  },
  ginkgo_sketch: {
    id: 'ginkgo_sketch',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '古银杏林 · 户外写生',
    ancientTitle: '杏坛雅集 · 文徵明遗风',
    modernDesc: '美术与校本研学课开启：师生围绕百年古银杏与大成殿月台写生临摹古城飞檐。',
    ancientDesc: '诸生于杏坛古银杏下雅集研墨、吟诵诗画，传承吴门风雅。',
  },
  winter_run: {
    id: 'winter_run',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '冬季阳光跑 · 强健体魄',
    ancientTitle: '射圃体健 · 强身明礼',
    modernDesc: '冬季微寒晴日，同学们环绕行健操场红色塑胶跑道开展集体耐力慢跑与热身拉伸。',
    ancientDesc: '诸生演练射礼与舒展体魄，崇尚文武兼修。',
  },
  rainy_indoor_break: {
    id: 'rainy_indoor_break',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '雨天室内操 · 风雨连廊',
    ancientTitle: '烟雨姑苏 · 廊下诵读',
    modernDesc: '遇降水天气，操场队列转入长元学斋室内眼保健操与东西翼风雨连廊听雨读书。',
    ancientDesc: '江南烟雨霏霏，诸生撑油纸伞徐步入堂，东西庑敞廊下书声清越。',
  },
  weekend_heritage_tour: {
    id: 'weekend_heritage_tour',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 0.32,
    bellType: null,
    modernTitle: '周末研学开放 · 校史导览',
    ancientTitle: '乡贤访学 · 文庙瞻仰',
    modernDesc: '周末公益文化开放日：访客与亲子学生参观大成殿校史馆《平江图》及平江书院经典典籍。',
    ancientDesc: '乡贤士子入文庙瞻仰先师庙与洪武卧碑，畅谈吴门经史。',
  },
  noon_study: {
    id: 'noon_study',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '午间自习 · 书院静读',
    ancientTitle: '杏坛切磋 · 廊下论学',
    modernDesc: '平江书院阅览大厅静读氛围浓郁，部分同学在银杏长椅与风雨连廊悠闲交流。',
    ancientDesc: '生员于十八古银杏石案及东庑、西庑敞廊下静读论学，清风徐来。',
  },
  dismissal: {
    id: 'dismissal',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 1.0,
    bellType: 'dismissal_bell',
    modernTitle: '放学高峰 · 门外电动车接送',
    ancientTitle: '申末散学 · 辞师归家',
    modernDesc: '放学铃响！教室清空，学生成群跨泮桥走出南校门；干将东路护学区停满电动车，家长挥手接娃并肩离校！',
    ancientDesc: '申末(17:00)散学：生员整理典籍拱手辞师，步出棂星门与万仞宫墙，新学前街家仆迎候归家。',
  },
  night_quiet: {
    id: 'night_quiet',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '夜幕静谧 · 华灯初上',
    ancientTitle: '戌初闭门 · 宫灯映泮池',
    modernDesc: '南校门电动门合拢，门外接送车流散去，校园路灯与大成殿飞檐暖灯次第点亮。',
    ancientDesc: '戌时学宫夜色沉静，大成殿、大成门与棂星门宫灯柔和映照半月泮池水面。',
  },
};

export const DEFAULT_SCHEDULE = [
  { minute: 7 * 60 + 40,  type: 'morning_arrival', label: '07:40 早入校 / 辰时入泮' },
  { minute: 8 * 60 + 5,   type: 'flag_raising',    label: '08:05 升旗仪式 / 敬圣礼' },
  { minute: 9 * 60 + 0,   type: 'in_class',        label: '09:00 正式上课 / 巳时会讲' },
  { minute: 10 * 60 + 0,  type: 'calisthenics',    label: '10:00 阳光大课间 · 广播体操' },
  { minute: 10 * 60 + 25, type: 'recess',          label: '10:25 自由课间 / 午初释奠礼' },
  { minute: 12 * 60 + 15, type: 'noon_study',      label: '12:15 午间自习 / 杏坛切磋' },
  { minute: 14 * 60 + 30, type: 'ginkgo_sketch',   label: '14:30 古银杏户外写生' },
  { minute: 16 * 60 + 50, type: 'noon_study',      label: '16:50 放学前夕（家长渐聚）', preDismissal: true },
  { minute: 17 * 60 + 0,  type: 'dismissal',       label: '17:00 放学接送 / 申末散学' },
  { minute: 18 * 60 + 30, type: 'night_quiet',     label: '18:30 夜幕静谧 / 戌初闭门' },
];

export function formatSimTime(minutes) {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createDigitalTwinEngine({ initialMinutes = 16 * 60 + 50, initialSpeed = 1 } = {}) {
  let simMinutes = initialMinutes;
  let speedMult = initialSpeed; // 0 (paused), 1, 5, 15 (sim minutes per real second)
  let clockMode = 'sim'; // 'sim' | 'realtime'
  let predictedOverrideId = null;
  let schedule = DEFAULT_SCHEDULE.map((e) => ({ ...e }));
  let currentEventId = null;
  let currentPreDismissal = false;
  let bellToast = null;
  let lastBellType = null;

  const listeners = new Set();

  function getRealSuzhouMinutes() {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const bj = new Date(utcMs + 8 * 3600000);
    return bj.getHours() * 60 + bj.getMinutes() + bj.getSeconds() / 60;
  }

  function resolveEventForMinute(min) {
    if (clockMode === 'realtime' && predictedOverrideId && EVENT_TYPES[predictedOverrideId]) {
      return { type: predictedOverrideId, preDismissal: false };
    }
    let active = schedule[0];
    for (const item of schedule) {
      if (min >= item.minute) active = item;
    }
    return active;
  }

  function getSnapshot() {
    const activeItem = resolveEventForMinute(simMinutes);
    const meta = EVENT_TYPES[activeItem.type] || EVENT_TYPES.noon_study;
    // Between 16:40 and 17:00, parents & e-bikes start gathering outside the south gate even before dismissal bell!
    const preDismissal =
      clockMode !== 'realtime' &&
      (!!activeItem.preDismissal || (simMinutes >= 16 * 60 + 40 && simMinutes < 17 * 60));
    const gateOpen = meta.gateOpen || preDismissal;
    const showEbikes = meta.showEbikes || preDismissal;
    const ebikeRatio = meta.showEbikes ? meta.ebikeRatio : preDismissal ? 0.65 : 0;

    return {
      minutes: simMinutes,
      timeText: formatSimTime(simMinutes),
      speedMult,
      clockMode,
      eventId: meta.id,
      eventMeta: meta,
      preDismissal,
      gateOpen,
      showEbikes,
      ebikeRatio,
      bellToast,
      bellType: lastBellType,
      schedule,
    };
  }

  function emit(reason, instant = false) {
    const snap = getSnapshot();
    setSouthGateOpen(snap.gateOpen);
    for (const fn of listeners) {
      fn(snap, { reason, instant });
    }
    lastBellType = null;
  }

  // Initialize starting state
  {
    const initItem = resolveEventForMinute(simMinutes);
    currentEventId = initItem.type;
    currentPreDismissal = !!initItem.preDismissal;
    setSouthGateOpen(getSnapshot().gateOpen);
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot,
    setSpeed(mult) {
      clockMode = 'sim';
      predictedOverrideId = null;
      speedMult = mult;
      emit('speed', false);
    },
    togglePause() {
      if (clockMode === 'realtime') {
        clockMode = 'sim';
        predictedOverrideId = null;
      }
      speedMult = speedMult === 0 ? 1 : 0;
      emit('speed', false);
      return speedMult;
    },
    setClockMode(mode, pred = null) {
      clockMode = mode === 'realtime' ? 'realtime' : 'sim';
      if (clockMode === 'realtime') {
        simMinutes = getRealSuzhouMinutes();
        predictedOverrideId = pred?.activityId || null;
        const item = resolveEventForMinute(simMinutes);
        currentEventId = item.type;
        currentPreDismissal = false;
        bellToast = pred ? `已同步实时苏州时间 (${formatSimTime(simMinutes)}) · ${pred.title}` : `已切换至现实实时同步 (${formatSimTime(simMinutes)})`;
        lastBellType = pred?.bellType || null;
        emit('clock_mode', true);
      } else {
        predictedOverrideId = null;
        simMinutes = Math.max(MIN_MINUTE, Math.min(MAX_MINUTE, simMinutes));
        bellToast = '已切换回 24h 仿真演练时钟';
        lastBellType = null;
        emit('clock_mode', false);
      }
      return clockMode;
    },
    getClockMode: () => clockMode,
    applyPredictedState(pred, { instant = false, era = 'modern' } = {}) {
      if (!pred || !EVENT_TYPES[pred.activityId]) return;
      predictedOverrideId = pred.activityId;
      currentEventId = pred.activityId;
      currentPreDismissal = false;
      bellToast = `时空预测生效：${pred.title}（置信度 ${pred.confidence}%）`;
      lastBellType = era === 'ancient' && pred.bellType ? 'ming_cloud_gong' : (pred.bellType || null);
      const snap = {
        ...getSnapshot(),
        eventId: pred.activityId,
        eventMeta: EVENT_TYPES[pred.activityId],
        preDismissal: false,
        gateOpen: EVENT_TYPES[pred.activityId].gateOpen,
        showEbikes: EVENT_TYPES[pred.activityId].showEbikes,
        ebikeRatio: EVENT_TYPES[pred.activityId].ebikeRatio,
        bellToast,
        bellType: lastBellType,
      };
      setSouthGateOpen(snap.gateOpen);
      for (const fn of listeners) {
        fn(snap, { reason: 'prediction', instant });
      }
      lastBellType = null;
    },
    jumpToMinute(targetMinutes, { instant = true, forceEventId = null } = {}) {
      clockMode = 'sim';
      predictedOverrideId = null;
      simMinutes = Math.max(MIN_MINUTE, Math.min(MAX_MINUTE, targetMinutes));
      const item = forceEventId
        ? { type: forceEventId, preDismissal: false }
        : resolveEventForMinute(simMinutes);
      currentEventId = item.type;
      currentPreDismissal = !!item.preDismissal;
      bellToast = null;
      lastBellType = null;
      emit('jump', instant);
    },
    jumpToPresetEvent(eventId, { instant = true } = {}) {
      const found = schedule.find((s) => s.type === eventId && !s.preDismissal);
      if (found) {
        this.jumpToMinute(found.minute, { instant });
      }
    },
    scheduleCustomEvent(minutes, eventType, customLabel = '') {
      const m = Math.max(MIN_MINUTE, Math.min(MAX_MINUTE, Math.round(minutes)));
      const meta = EVENT_TYPES[eventType] || EVENT_TYPES.in_class;
      // Replace existing event at same minute or append
      schedule = schedule.filter((s) => Math.abs(s.minute - m) > 2);
      schedule.push({
        minute: m,
        type: meta.id,
        label: customLabel || `${formatSimTime(m)} ${meta.modernTitle}`,
        custom: true,
      });
      schedule.sort((a, b) => a.minute - b.minute);
      this.jumpToMinute(m, { instant: true });
    },
    ringBell(eventType, era = 'modern') {
      const meta = EVENT_TYPES[eventType];
      if (!meta) return;
      if (clockMode === 'realtime') predictedOverrideId = meta.id;
      currentEventId = meta.id;
      currentPreDismissal = false;
      const bellType = era === 'ancient'
        ? 'ming_cloud_gong'
        : (meta.bellType || (eventType === 'dismissal' ? 'dismissal_bell' : eventType === 'calisthenics' || eventType === 'flag_raising' ? 'calisthenics_bell' : 'class_bell'));
      bellToast = era === 'ancient'
        ? (eventType === 'in_class' ? '击云板：巳时讲学开始，诸生速入明伦堂！' : eventType === 'calisthenics' ? '钟磬齐鸣：大成殿释奠礼雅乐迎圣！' : '击云板：申末散学，诸生辞师归家！')
        : (eventType === 'calisthenics' ? '广播体操铃声奏响！全校师生请速赴行健操场集结列队！' :
           eventType === 'flag_raising' ? '升旗号角奏响！全体师生请前往升旗台肃立！' :
           eventType === 'in_class' ? '上课铃响！全校师生请迅速回到教室！' : '放学铃响！请排队跨泮桥前往南门接送区！');
      lastBellType = bellType;
      // Force event override without snapping (everyone walks live!)
      const snap = {
        ...getSnapshot(),
        eventId: meta.id,
        eventMeta: meta,
        preDismissal: false,
        gateOpen: meta.gateOpen,
        showEbikes: meta.showEbikes,
        ebikeRatio: meta.ebikeRatio,
        bellToast,
        bellType,
      };
      setSouthGateOpen(snap.gateOpen);
      for (const fn of listeners) {
        fn(snap, { reason: 'bell', instant: false });
      }
      lastBellType = null;
    },
    update(dt) {
      if (clockMode === 'realtime') {
        simMinutes = getRealSuzhouMinutes();
        return;
      }
      if (speedMult <= 0) return;
      // 1x = 1 sim minute per real second
      simMinutes += dt * speedMult;
      if (simMinutes > MAX_MINUTE) {
        simMinutes = MIN_MINUTE;
      }

      const active = resolveEventForMinute(simMinutes);
      const pre = !!active.preDismissal || (simMinutes >= 16 * 60 + 40 && simMinutes < 17 * 60);
      if (active.type !== currentEventId || pre !== currentPreDismissal) {
        currentEventId = active.type;
        currentPreDismissal = pre;
        const meta = EVENT_TYPES[active.type];
        lastBellType = meta?.bellType || null;
        bellToast = active.type === 'calisthenics'
          ? '10:00 广播体操铃响：全校同学奔赴行健操场列队做操！'
          : active.type === 'in_class'
            ? '上课铃响：正式上课，全校师生进入教学空间'
            : active.type === 'dismissal'
              ? '放学铃响：南门开启，家长电动车接送高峰开始'
              : null;
        emit('event_transition', false);
      }
    },
  };
}
