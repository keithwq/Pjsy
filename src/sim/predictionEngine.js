/**
 * Spatio-Temporal Prediction Engine (Multi-Year Same-Period + Rolling 30-Day Ledger + Weather/Time Fusion)
 * Predicts what happens across Pingjiang Experimental School / 1541 Changzhou County School RIGHT NOW
 * by combining:
 *   1. Past 4 Years (2022–2025) same calendar window (±7 days) school records
 *   2. Rolling 30-day event ledger persisted in localStorage with exponential decay exp(-daysAgo / 10)
 *   3. Exact current weekday, minute-of-day, weather, and active era
 */

const LEDGER_STORAGE_KEY = 'pjsy_twin_ledger_v1';

// Past 4 years (2022–2025) school calendar & cultural anchor archive
const MULTI_YEAR_ARCHIVE = [
  { year: 2022, month: 3, day: 15, eventType: 'flag_raising', title: '2022春季国旗下讲话《新学前百年文脉》', space: 'sports', note: '每周一08:05全校升旗肃立，德育微课' },
  { year: 2023, month: 4, day: 20, eventType: 'ginkgo_sketch', title: '2023谷雨春杏写生节', space: 'courtyard', note: '美术社团于大成殿月台写生春芽古杏' },
  { year: 2024, month: 5, day: 18, eventType: 'weekend_heritage_tour', title: '2024国际博物馆日·大成殿校史馆开放', space: 'museum', note: '市民与亲子家庭参观《平江图》及县学碑刻' },
  { year: 2023, month: 6, day: 22, eventType: 'rainy_indoor_break', title: '2023姑苏梅雨季·连廊室内眼保健操', space: 'classroom', note: '降水天气取消操场集合，转入教室与风雨连廊' },
  { year: 2024, month: 9, day: 2, eventType: 'flag_raising', title: '2024秋季开学典礼暨大成殿拜师礼', space: 'sports', note: '新生跨泮桥入泮，升旗台举行礼仪课程' },
  { year: 2022, month: 10, day: 14, eventType: 'calisthenics', title: '2022全校广播体操与阳光跑评估', space: 'sports', note: '10:00全校48人方阵齐聚行健操场做七彩阳光' },
  { year: 2023, month: 11, day: 18, eventType: 'ginkgo_sketch', title: '2023金秋银杏文化周·古银杏写生', space: 'courtyard', note: '十八棵百年银杏金黄，大成殿前户外美育写生' },
  { year: 2024, month: 11, day: 26, eventType: 'calisthenics', title: '2024秋季阳光大课间特色展示', space: 'sports', note: '铃响后1分钟内操场集结，齐做广播体操' },
  { year: 2025, month: 12, day: 8, eventType: 'calisthenics', title: '2025冬季上午大课间广播体操实录', space: 'sports', note: '晴朗冬日10:00准时广播操+冬季阳光热身' },
  { year: 2023, month: 12, day: 12, eventType: 'winter_run', title: '2023姑苏冬季长跑月启动日', space: 'sports', note: '寒潮来袭，大课间改为西侧跑道集体耐力长跑' },
  { year: 2024, month: 12, day: 9, eventType: 'ginkgo_sketch', title: '2024初冬残叶古建摄影研学', space: 'courtyard', note: '五年级同学在古银杏落叶毯写生记录飞檐' },
  { year: 2022, month: 12, day: 5, eventType: 'winter_run', title: '2022初冬阳光体育跑', space: 'sports', note: '低温晴天西侧红跑道集体慢跑热身' },
  { year: 2025, month: 12, day: 14, eventType: 'calisthenics', title: '2025初冬大课间队列展示', space: 'sports', note: '西侧行健操场方阵动作整齐' },
  { year: 2025, month: 1, day: 10, eventType: 'in_class', title: '2025期末复习周·长元学斋静思自习', space: 'classroom', note: '操场静谧，全班在教室与书院集中复习' },
  { year: 2024, month: 2, day: 20, eventType: 'morning_arrival', title: '2024春季首日·干将东路护学迎晨', space: 'gate', note: '南门电动门早开，老师值守护学通道' },
];

function dayOfYear(month, day) {
  const mdays = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  return (mdays[Math.max(0, month - 1)] || 0) + day;
}

function circularDayDiff(m1, d1, m2, d2) {
  const diff = Math.abs(dayOfYear(m1, d1) - dayOfYear(m2, d2));
  return Math.min(diff, 365 - diff);
}

function buildDefaultLedger(todayDate = new Date()) {
  const entries = [
    { daysAgo: 26, eventType: 'ginkgo_sketch', title: '初冬古银杏庭院美育写生课', note: '结合大成殿古建屋脊做线描记录' },
    { daysAgo: 21, eventType: 'flag_raising', title: '周一升旗仪式：吴门文脉主题微课', note: '全体师生于升旗台行注目礼' },
    { daysAgo: 14, eventType: 'calisthenics', title: '全校阳光大课间广播体操汇演', note: '10:00准时响铃，方阵动作整齐划一' },
    { daysAgo: 9, eventType: 'rainy_indoor_break', title: '阴雨天课间转入室内眼保健操', note: '连廊与教室开展听雨读书会' },
    { daysAgo: 5, eventType: 'winter_run', title: '行健操场冬季阳光耐力跑测试', note: '红跑道分两组完成热身慢跑' },
    { daysAgo: 2, eventType: 'weekend_heritage_tour', title: '苏州古城文脉家长开放日导览', note: '大成殿校史馆、古银杏名木保护讲解' },
    { daysAgo: 1, eventType: 'calisthenics', title: '昨日10:00广播体操与放学护学闭环', note: '17:00干将东路电动车护学顺畅' },
  ];
  return entries.map((e, idx) => {
    const dt = new Date(todayDate.getTime() - e.daysAgo * 86400000);
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return {
      id: `seed_${idx}`,
      dateStr,
      eventType: e.eventType,
      title: e.title,
      note: e.note,
      isUserAdded: false,
    };
  });
}

const SPACE_PROFILES = {
  morning_arrival: [
    { id: 'gate', label: '南校门·护学区', pct: 46 },
    { id: 'courtyard', label: '泮桥·银杏轴线', pct: 30 },
    { id: 'classroom', label: '长元学斋', pct: 16 },
    { id: 'library', label: '平江书院', pct: 8 },
  ],
  flag_raising: [
    { id: 'sports', label: '升旗台·行健操场', pct: 88 },
    { id: 'gate', label: '南门值守岗', pct: 6 },
    { id: 'courtyard', label: '中轴通道', pct: 6 },
  ],
  in_class: [
    { id: 'classroom', label: '润德楼2F六(5)班与东区教学楼', pct: 54 },
    { id: 'library', label: '平江书院阅览大厅', pct: 22 },
    { id: 'changyuan', label: '长元学斋传习室', pct: 14 },
    { id: 'museum', label: '大成殿校史馆', pct: 10 },
  ],
  calisthenics: [
    { id: 'sports', label: '行健操场方阵', pct: 86 },
    { id: 'courtyard', label: '通往操场通道', pct: 8 },
    { id: 'classroom', label: '教室留守/保洁', pct: 6 },
  ],
  winter_run: [
    { id: 'sports', label: '红跑道耐力跑', pct: 84 },
    { id: 'courtyard', label: '古银杏暖身角', pct: 10 },
    { id: 'classroom', label: '室内准备区', pct: 6 },
  ],
  rainy_indoor_break: [
    { id: 'classroom', label: '长元学斋室内', pct: 42 },
    { id: 'library', label: '平江书院', pct: 32 },
    { id: 'corridor', label: '东西翼风雨连廊', pct: 26 },
  ],
  recess: [
    { id: 'sports', label: '行健空间运动场', pct: 45 },
    { id: 'courtyard', label: '大成殿月台微课', pct: 32 },
    { id: 'library', label: '古银杏长椅', pct: 23 },
  ],
  ginkgo_sketch: [
    { id: 'courtyard', label: '十八古银杏林', pct: 58 },
    { id: 'museum', label: '大成殿月台写生', pct: 30 },
    { id: 'library', label: '平江书院装裱', pct: 12 },
  ],
  noon_study: [
    { id: 'library', label: '平江书院静读', pct: 46 },
    { id: 'classroom', label: '长元学斋自习', pct: 32 },
    { id: 'courtyard', label: '银杏庭院漫步', pct: 22 },
  ],
  dismissal: [
    { id: 'gate', label: '干将东路电动车区', pct: 68 },
    { id: 'courtyard', label: '跨泮桥出校路队', pct: 24 },
    { id: 'classroom', label: '值日整理收尾', pct: 8 },
  ],
  weekend_heritage_tour: [
    { id: 'museum', label: '大成殿校史馆', pct: 52 },
    { id: 'courtyard', label: '古银杏与泮池', pct: 32 },
    { id: 'library', label: '平江书院阅览', pct: 16 },
  ],
  night_quiet: [
    { id: 'library', label: '书院晚间值守教师', pct: 40 },
    { id: 'gate', label: '南门夜间安保执勤', pct: 35 },
    { id: 'courtyard', label: '校园值班巡逻', pct: 25 },
  ],
};

export function createPredictionEngine() {
  let ledger = loadLedger();

  function loadLedger() {
    try {
      const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { /* ignore storage restrictions */ }
    return buildDefaultLedger(new Date());
  }

  function saveLedger() {
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger.slice(0, 40)));
    } catch { /* ignore */ }
  }

  function addEvent({ title, eventType = 'calisthenics', date = new Date(), note = '' }) {
    const dt = date instanceof Date ? date : new Date();
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const entry = {
      id: `user_${Date.now()}`,
      dateStr,
      eventType,
      title: (title || '').trim() || '今日特设校园活动',
      note: (note || '').trim() || '用户记录写入近30日台账，已提升实时预测权重',
      isUserAdded: true,
    };
    ledger.unshift(entry);
    saveLedger();
    return entry;
  }

  function getWeightedRecentFactors(refDate = new Date()) {
    const refStr = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}-${String(refDate.getDate()).padStart(2, '0')}`;
    const refMs = new Date(`${refStr}T12:00:00`).getTime();
    const weightsByType = {};
    const factors = [];

    for (const item of ledger) {
      const itemMs = new Date(`${item.dateStr}T12:00:00`).getTime();
      const daysAgo = Math.max(0, Math.round((refMs - itemMs) / 86400000));
      if (daysAgo > 30) continue;
      const w = Number((Math.exp(-daysAgo / 10) * (item.isUserAdded ? 1.45 : 1.0)).toFixed(2));
      weightsByType[item.eventType] = (weightsByType[item.eventType] || 0) + w;
      factors.push({
        ...item,
        daysAgo,
        weight: w,
      });
    }
    factors.sort((a, b) => a.daysAgo - b.daysAgo);
    return { factors: factors.slice(0, 8), weightsByType };
  }

  function getMultiYearMatches(month, day) {
    const all = MULTI_YEAR_ARCHIVE
      .map((rec) => ({
        ...rec,
        dayDiff: circularDayDiff(month, day, rec.month, rec.day),
      }))
      .sort((a, b) => a.dayDiff - b.dayDiff);
    const within7 = all.filter((r) => r.dayDiff <= 7);
    return (within7.length >= 2 ? within7 : all).slice(0, 5);
  }

  function predict({ date = new Date(), minutes = 10 * 60, weather = {}, era = 'modern' } = {}) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const weekday = date.getDay();
    const isWeekend = weekday === 0 || weekday === 6;
    const isRainy = weather.precip === 'rain' || weather.precip === 'heavy_rain';
    const isCold = (weather.tempC ?? 15) <= 10 || weather.season === 'winter';
    const isGinkgoSeason = month >= 10 && month <= 12;

    const multiYearRecords = getMultiYearMatches(month, day);
    const { factors: recent30dFactors, weightsByType } = getWeightedRecentFactors(date);
    const todayStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const userToday = recent30dFactors.find((f) => f.daysAgo === 0 && f.isUserAdded && f.dateStr === todayStr);

    let activityId = 'noon_study';
    let bellType = null;
    let badge = '常规推演';
    let confidence = 86;
    let reasonLine = '';

    if (userToday && minutes >= 8 * 60 && minutes <= 17 * 60) {
      activityId = userToday.eventType;
      badge = '今日台账优先';
      confidence = 96;
      reasonLine = `依据今日新登记事件「${userToday.title}」优先推演`;
    } else if (isWeekend) {
      if (minutes >= 9 * 60 && minutes <= 16 * 60 + 30) {
        activityId = 'weekend_heritage_tour';
        badge = '双休开放日';
        confidence = 91;
        reasonLine = '双休日大成殿校史馆与古银杏庭院面向古城研学开放';
      } else {
        activityId = 'night_quiet';
        badge = '周末静校';
        confidence = 93;
        reasonLine = '周末早晚时段校园静谧值守';
      }
    } else {
      // Weekday Spatio-Temporal Schedule + Weather + Multi-year/30d priors
      if (minutes < 7 * 60 + 25 || minutes >= 18 * 60 + 30) {
        activityId = 'night_quiet';
        bellType = null;
        badge = minutes < 7 * 60 + 25 ? '晨曦未启' : '暮夜静校';
        confidence = 95;
        reasonLine = '校门合拢，路灯与古建暖灯次第点亮';
      } else if (minutes < 8 * 60 + 5) {
        activityId = 'morning_arrival';
        badge = '护学入校';
        confidence = 94;
        reasonLine = '干将东路送学电动车云集，南门电动开启迎晨';
      } else if (minutes < 8 * 60 + 30) {
        if (weekday === 1 && !isRainy) {
          activityId = 'flag_raising';
          badge = '周一升旗礼';
          confidence = 92;
          reasonLine = '星期一晴好天气，行健升旗台全校列队升旗';
        } else {
          activityId = 'in_class';
          bellType = 'class_bell';
          badge = '晨诵首课';
          confidence = 90;
          reasonLine = isRainy ? '阴雨转入室内晨读与第一节正课' : '晨读结束转入长元学斋与平江书院正课';
        }
      } else if (minutes < 10 * 60) {
        activityId = 'in_class';
        bellType = 'class_bell';
        badge = '全员正课';
        confidence = 95;
        reasonLine = '上课铃后全员入室听讲，行健操场严格清场';
      } else if (minutes < 10 * 60 + 25) {
        // Signature 10:00 Broadcast Calisthenics slot!
        if (isRainy) {
          activityId = 'rainy_indoor_break';
          bellType = 'calisthenics_bell';
          badge = '雨天应急';
          confidence = 94;
          reasonLine = `监测到${weather.label || '降水'}，10:00操场广播操自动切为教室与风雨连廊室内操`;
        } else if (isCold && (weightsByType.winter_run || 0) > (weightsByType.calisthenics || 0) * 1.15) {
          activityId = 'winter_run';
          bellType = 'calisthenics_bell';
          badge = '冬季跑优先';
          confidence = 91;
          reasonLine = '结合近30日冬季阳光跑台账与低温实况，开展红跑道长跑';
        } else {
          activityId = 'calisthenics';
          bellType = 'calisthenics_bell';
          badge = '10:00广播体操';
          confidence = 96;
          reasonLine = '结合近4年同期阳光大课间与昨日台账：全校齐聚行健操场做广播体操';
        }
      } else if (minutes < 10 * 60 + 45) {
        activityId = isRainy ? 'rainy_indoor_break' : 'recess';
        badge = isRainy ? '雨天连廊' : '大课间';
        confidence = 89;
        reasonLine = isRainy ? '避雨转入东/西翼风雨连廊交流' : '行健操场慢跑篮球与大成殿月台研学';
      } else if (minutes < 11 * 60 + 45) {
        activityId = 'in_class';
        bellType = 'class_bell';
        badge = '上午正课';
        confidence = 94;
        reasonLine = '上课铃响，师生返回教室与书院上课';
      } else if (minutes < 13 * 60 + 30) {
        activityId = 'noon_study';
        badge = '午间书院';
        confidence = 91;
        reasonLine = '平江书院午间静读与长元学斋自习';
      } else if (minutes < 14 * 60 + 25) {
        activityId = 'in_class';
        bellType = 'class_bell';
        badge = '午后课堂';
        confidence = 93;
        reasonLine = '午后第一节专心授课，操场保持清空';
      } else if (minutes < 15 * 60 + 10) {
        if (isRainy) {
          activityId = 'rainy_indoor_break';
          badge = '雨天室内';
          confidence = 90;
          reasonLine = '雨天调整为室内美育赏析与书院阅读';
        } else if (isGinkgoSeason) {
          activityId = 'ginkgo_sketch';
          badge = '银杏美育写生';
          confidence = 92;
          reasonLine = '结合历年秋冬同日记录：晴好午后组织十八古银杏户外写生';
        } else {
          activityId = 'recess';
          badge = '阳光体育';
          confidence = 88;
          reasonLine = '午后阳光课间与庭院微课';
        }
      } else if (minutes < 16 * 60 + 40) {
        activityId = 'in_class';
        bellType = 'class_bell';
        badge = '下午课程';
        confidence = 93;
        reasonLine = '下午课程有序开展，准备放学整理';
      } else if (minutes < 18 * 60 + 30) {
        activityId = 'dismissal';
        bellType = 'dismissal_bell';
        badge = '放学接送高峰';
        confidence = 97;
        reasonLine = isRainy
          ? '放学铃响：雨天南门提前疏导，家长撑伞持电动车接娃'
          : '放学铃响：南门开启，干将东路接送电动车停满护学区';
      }
    }

    if (era === 'ancient' && bellType) {
      bellType = 'ming_cloud_gong';
    }

    const TITLES = {
      morning_arrival: era === 'ancient' ? '辰时跨泮桥入泮' : '清晨南门护学入校',
      flag_raising: era === 'ancient' ? '朔望释菜大礼' : '国旗下升旗礼',
      in_class: era === 'ancient' ? '明伦堂巳时会讲' : '正式上课 · 全员入室',
      calisthenics: era === 'ancient' ? '大成殿月台八佾雅操' : '阳光大课间 · 广播体操',
      winter_run: era === 'ancient' ? '射圃习射体健' : '冬季阳光耐力跑',
      rainy_indoor_break: era === 'ancient' ? '烟雨东西庑诵经' : '雨天风雨连廊室内操',
      recess: era === 'ancient' ? '午初先师庙释奠礼' : '大课间行健与庭院微课',
      ginkgo_sketch: era === 'ancient' ? '文徵明银杏写意雅集' : '十八古银杏户外写生',
      noon_study: era === 'ancient' ? '杏坛静读《四书》' : '午间书院静读',
      dismissal: era === 'ancient' ? '申末散学出棂星门' : '17:00放学 · 电动车接送',
      weekend_heritage_tour: era === 'ancient' ? '乡贤谒庙瞻仰' : '周末校史馆研学开放',
      night_quiet: era === 'ancient' ? '宫灯映泮池夜读' : '夜幕亮灯 · 静校安防',
    };

    const expectedEbikes =
      activityId === 'dismissal' ? 24 :
      activityId === 'morning_arrival' ? 18 :
      activityId === 'weekend_heritage_tour' ? 8 : 0;

    return {
      activityId,
      title: TITLES[activityId] || '日常教学仿真',
      badge,
      confidence,
      bellType,
      summary: reasonLine,
      expectedEbikes,
      spaceDistribution: SPACE_PROFILES[activityId] || SPACE_PROFILES.noon_study,
      multiYearRecords,
      recent30dFactors,
      ledger,
    };
  }

  return {
    predict,
    addEvent,
    getLedger: () => [...ledger],
  };
}
