import { setSouthGateOpen } from '../world/campusRegistry.js';

// Times and activities belong to the campus story.

export const MIN_MINUTE = 6 * 60 + 30;  // 06:30 (390)
export const MAX_MINUTE = 21 * 60;      // 21:00 (1260)

export const EVENT_TYPES = {
  morning_arrival: {
    id: 'morning_arrival',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 0.75,
    bellType: null,
    modernTitle: '早入校 · 泮桥晨光',
    ancientTitle: '晨光 · 过桥赴学',
    modernDesc: '晨光落在泮桥上，同学们陆续走进校园。',
    ancientDesc: '清晨，画中的生员从桥上走过。',
  },
  flag_raising: {
    id: 'flag_raising',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '升旗仪式 · 注目礼',
    ancientTitle: '殿前 · 拱手致礼',
    modernDesc: '画面中的队伍在操场前列队。',
    ancientDesc: '想象生员在殿前行礼的样子。',
  },
  in_class: {
    id: 'in_class',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'class_bell',
    modernTitle: '上课铃响 · 走进教室',
    ancientTitle: '明伦堂 · 先生讲学',
    modernDesc: '铃声响起，同学们回到教室。',
    ancientDesc: '先生在明伦堂讲学，生员围坐在书案旁。',
  },
  calisthenics: {
    id: 'calisthenics',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: 'calisthenics_bell',
    modernTitle: '阳光大课间 · 广播体操',
    ancientTitle: '殿内 · 钟磬声',
    modernDesc: '跟着音乐，操场上的队伍一起伸展手臂。',
    ancientDesc: '想象钟磬响起，生员拱手行礼。',
  },
  recess: {
    id: 'recess',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '大课间 · 活力行健',
    ancientTitle: '庭院 · 课间小聚',
    modernDesc: '下课了。操场上有人跑步，有人打球。',
    ancientDesc: '院里有人散步，有人站在廊下。',
  },
  ginkgo_sketch: {
    id: 'ginkgo_sketch',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '银杏林 · 户外写生',
    ancientTitle: '银杏树下 · 读书',
    modernDesc: '同学们围着银杏树写生，画下飞檐的一角。',
    ancientDesc: '几名生员坐在树下，翻开书卷。',
  },
  noon_study: {
    id: 'noon_study',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '午间自习 · 书院静读',
    ancientTitle: '廊下 · 论学',
    modernDesc: '平江书院阅览大厅静读氛围浓郁，部分同学在银杏长椅与风雨连廊悠闲交流。',
    ancientDesc: '画中生员坐在树下和廊边读书。',
  },
  pre_dismissal: {
    id: 'pre_dismissal',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 0.65,
    bellType: null,
    modernTitle: '放学前夕 · 等在校门外',
    ancientTitle: '散学前 · 整理书卷',
  },
  dismissal: {
    id: 'dismissal',
    gateOpen: true,
    showEbikes: true,
    ebikeRatio: 1.0,
    bellType: 'dismissal_bell',
    modernTitle: '放学时分 · 走过泮桥',
    ancientTitle: '散学 · 辞师归家',
    modernDesc: '同学们背起书包，三三两两地走过泮桥。',
    ancientDesc: '生员收好书，拱手辞别先生。',
  },
  night_quiet: {
    id: 'night_quiet',
    gateOpen: false,
    showEbikes: false,
    ebikeRatio: 0.0,
    bellType: null,
    modernTitle: '夜幕静谧 · 华灯初上',
    ancientTitle: '夜色 · 宫灯映泮池',
    modernDesc: '院子里渐渐静下来，飞檐下的灯一盏盏亮起。',
    ancientDesc: '夜色渐浓，灯影落在水面上。',
  },
};

export const DEFAULT_SCHEDULE = [
  { minute: 7 * 60 + 40,  type: 'morning_arrival', label: '07:40 早入校 / 过桥赴学' },
  { minute: 8 * 60 + 5,   type: 'flag_raising',    label: '08:05 升旗仪式 / 拱手行礼' },
  { minute: 9 * 60 + 0,   type: 'in_class',        label: '09:00 正式上课 / 明伦堂讲学' },
  { minute: 10 * 60 + 0,  type: 'calisthenics',    label: '10:00 阳光大课间 · 广播体操' },
  { minute: 10 * 60 + 25, type: 'recess',          label: '10:25 自由课间 / 庭院小聚' },
  { minute: 12 * 60 + 15, type: 'noon_study',      label: '12:15 午间自习 / 杏坛切磋' },
  { minute: 14 * 60 + 30, type: 'ginkgo_sketch',   label: '14:30 银杏户外写生' },
  { minute: 16 * 60 + 50, type: 'pre_dismissal',   label: '16:50 放学前夕（家长渐聚）' },
  { minute: 17 * 60 + 0,  type: 'dismissal',       label: '17:00 放学接送 / 散学归家' },
  { minute: 18 * 60 + 30, type: 'night_quiet',     label: '18:30 夜幕静谧 / 灯映泮池' },
];

export const DAILY_SCENES = ['morning_arrival', 'in_class', 'recess', 'dismissal']
  .map(type => DEFAULT_SCHEDULE.find(entry => entry.type === type));

export function formatSimTime(minutes) {
  if (!Number.isFinite(minutes)) return '—';
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

// One local clock drives the light, gates, actors and signs in both eras.
export function createDigitalTwinEngine({ initialMinutes = 870, initialSpeed = 0 } = {}) {
  const speeds = [0, 1, 5, 15];
  const clampMinute = (minute) => Math.max(MIN_MINUTE, Math.min(MAX_MINUTE, minute));
  let simMinutes = Number.isFinite(initialMinutes) ? clampMinute(initialMinutes) : 870;
  let speedMult = speeds.includes(initialSpeed) ? initialSpeed : 0;
  const listeners = new Set();
  let resumeSpeed = speedMult || 1;
  let round = 0;

  function getSnapshot() {
    let item = DEFAULT_SCHEDULE[0];
    for (const next of DEFAULT_SCHEDULE) {
      if (next.minute > simMinutes) break;
      item = next;
    }
    const meta = EVENT_TYPES[item.type];
    return {
      round,
      minutes: simMinutes,
      timeText: formatSimTime(simMinutes),
      speedMult,
      eventId: meta.id,
      eventMeta: meta,
      preDismissal: meta.id === 'pre_dismissal',
      gateOpen: meta.gateOpen,
      wicketOpen: meta.id !== 'night_quiet',
      showEbikes: meta.showEbikes,
      ebikeRatio: meta.ebikeRatio,
    };
  }

  let current = getSnapshot();
  setSouthGateOpen(current.gateOpen, current.wicketOpen);

  function emit(reason, instant, next = getSnapshot()) {
    current = next;
    setSouthGateOpen(next.gateOpen, next.wicketOpen);
    for (const fn of listeners) fn(next, { reason, instant });
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot,
    setSpeed(mult) {
      if (!speeds.includes(mult) || mult === speedMult) return;
      if (mult) resumeSpeed = mult;
      speedMult = mult;
      emit('speed', false);
    },
    togglePause() {
      this.setSpeed(speedMult === 0 ? resumeSpeed : 0);
      return speedMult;
    },
    jumpToMinute(minutes, { instant = true } = {}) {
      if (!Number.isFinite(minutes)) return;
      const target = clampMinute(minutes);
      if (target < simMinutes) round++;
      simMinutes = target;
      emit('jump', instant);
    },
    update(dt) {
      if (speedMult === 0 || !Number.isFinite(dt) || dt <= 0) return;
      const from = simMinutes;
      simMinutes += dt * speedMult;
      const wrapped = simMinutes > MAX_MINUTE;
      if (wrapped) {
        const span = MAX_MINUTE - MIN_MINUTE;
        const days = Math.ceil((simMinutes - MAX_MINUTE) / span);
        round += days;
        simMinutes -= days * span;
      }
      if (!wrapped && Math.floor(from) === Math.floor(simMinutes)) return;
      const next = getSnapshot();
      const changed = next.eventId !== current.eventId;
      // The render loop caps a continuous frame at 80 ms. Never replay a gap.
      if (wrapped || dt > 0.08) emit('catchup', true, next);
      else emit(changed ? 'event_transition' : 'tick', changed, next);
    },
  };
}
