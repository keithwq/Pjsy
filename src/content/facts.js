// Published subset of specs/sdd/P1-C/facts-{history,life}.csv. References are
// bibliographic data, never URLs to fetch. Withdraw an entry here and rebuild.
const lectureSource = {
  ref: 'H2', title: '《苏州府志》学校二·长洲县学首段（识典古籍）',
  url: 'https://www.shidianguji.com/book/HY0272/chapter/1kasozvzycnja',
};
const originSource = {
  ref: 'H1', title: '苏州市平江实验学校《学校简介》原苏州平江区实验小学历史沿革',
  url: 'https://pjyxw.gusuedu.cn/xxgk/xxjj.htm',
};
const moveSource = {
  ref: 'H1', title: '苏州市教育局《2018家庭教育学术年会苏州市平江实验学校分会场》学校介绍段',
  url: 'https://jyj.suzhou.gov.cn/szjyj/2018jjnhfhcxx/201812/43bcb0b81ff8445783f2983fba5f91c2.shtml',
};
const hallSource = {
  ref: 'H3', title: '姑苏区《姑苏区文保单位安全责任人公告》第 3 页第 66 项',
  url: 'https://www.gusu.gov.cn/gsq/c100269/202310/b014d5b3a2404982bb763af3d4ead65b/files/5426d6f71e20479e8e9c3789caed64b8.pdf#page=3',
};
const exhibitSource = {
  ref: 'H4', title: '姑苏区发展和改革局《关于姑苏区2021年国民经济和社会发展计划执行情况与2022年国民经济和社会发展计划草案的报告》第 2 页',
  url: 'https://www.suzhou.gov.cn/szsrmzf/ssw/202210/b6a542ab1ba3454d9ca2fb2550553992/files/c5b80cf0ded243c1a1c18db02a7cf434.pdf#page=2',
};
const badgeSource = {
  ref: 'H5', title: '苏州市平江实验学校《2025级“大成·启蒙”入学礼》行礼佩章段',
  url: 'https://pjyxw.gusuedu.cn/info/1110/15820.htm',
};
const guideSource = {
  ref: 'H1', title: '苏州市教育局《2018家庭教育学术年会苏州市平江实验学校分会场》家长导游团段',
  url: 'https://jyj.suzhou.gov.cn/szjyj/2018jjnhfhcxx/201812/43bcb0b81ff8445783f2983fba5f91c2.shtml',
};
const mottoSource = {
  ref: 'H8', title: '《江苏教育》2017 年第 58 期《弘“德润文光” 创课程文化——江苏省苏州市平江实验学校课程文化建设纪实》第一节',
  url: 'https://www.fx361.com/page/2017/1215/19412849.shtml',
};

const entries = {
  pinning: {
    subject: '入学礼佩章', period: '2026 年秋', category: '艺术创作',
    source: { ref: 'H5 补充', title: '家长回忆 · 入学礼佩章' }, attribution: '据家长回忆',
    text: '2026 年秋的入学礼上，六年级同学给一年级新生佩章。',
    scope: '按家长回忆讲述，未获该届校方记录。画中人物为虚构，不指定个人或复刻徽章。',
    fallback: '在桥边等一等同伴',
  },
  lecture: {
    subject: '早期讲堂', period: '景定二年', source: lectureSource,
    text: '府志记下了南宋景定二年创建讲堂的事。',
    scope: '与校方沿革起点分列，不作今址建校年。', fallback: '讲堂沿革待考',
  },
  origin: {
    subject: '学校沿革', period: '1265', source: originSource,
    text: '学校把自己的历史追溯到 1265 年的长洲县学。',
    scope: '只说明校方如何追溯，今名和现存建筑另考。', fallback: '沿革待考',
  },
  move: {
    subject: '长洲县学', period: '明嘉靖二十年', source: moveSource,
    text: '1541 年，长洲县学迁到今天平江实验学校所在的地方。',
    scope: '迁址年份不能确定画中各座建筑的年代和位置。', fallback: '迁址年代待考',
  },
  works: {
    subject: '县学营建', period: '明嘉靖至万历', source: lectureSource,
    text: '府志记载，嘉靖二十年迁建后，县学又经历了多次修葺。',
    scope: '多人商议，寺名全称和当时布局未定。', fallback: '历次营建待考',
  },
  west: {
    subject: '近代小学堂', period: '1905', source: originSource,
    text: '1905 年，西廊设官立初等小学堂五校。',
    scope: '次年东廊另列，不能合成同一所小学的成立日期。', fallback: '西廊沿革待考',
  },
  east: {
    subject: '近代小学堂', period: '1906', source: originSource,
    text: '1906 年，东廊设官立初等小学堂十三校。',
    scope: '“十三校”沿用当时校名。', fallback: '东廊沿革待考',
  },
  name: {
    subject: '学校今名', period: '1998', source: originSource,
    text: '1998 年，苏州平江区实验小学和苏州第十一中学合并组建苏州市平江实验学校。',
    scope: '只说明今名来历，学段后来又有变化。', fallback: '今名来历待考',
  },
  hall: {
    subject: '长洲县学大成殿', period: '公告所列', source: hallSource,
    text: '姑苏区的文保公告把长洲县学大成殿列为市级文物保护单位。',
    scope: '未据此认定重建年份、殿的尺寸或保护距离。', fallback: '大殿资料待核',
  },
  exhibit: {
    subject: '古城保护展示馆', period: '2021 年计划执行情况', source: exhibitSource,
    text: '姑苏区回顾 2021 年工作时，提到了大成殿里的古城保护展示馆。',
    scope: '不能确定首次开放时间、对象或当前安排。画中展陈为创作。', fallback: '展陈示意',
  },
  badge: {
    subject: '入学礼', period: '2025 级', source: badgeSource,
    text: '2025 级入学礼上，六年级同学为一年级新生戴上校徽。',
    scope: '只记这一次。画中师生均为虚构，不复刻校徽。', fallback: '在桥边等一等同伴',
  },
  guide: {
    subject: '家长导览', period: '2018', source: guideSource,
    text: '2018 年的一次活动中，家长带着来访者看校园十八景。',
    scope: '十八景指景点，和树木数量分开。未核定现行名单。', fallback: '看看桥边的景色',
  },
  motto: {
    subject: '校训', period: '2017', source: mottoSource,
    text: '2017 年的课程纪实把“德润文光”列为平江实验学校的校训。',
    scope: '只取四字，以普通字体排印。没有据此认定明代匾文。', fallback: '银杏树下',
    plaque: '德润文光',
  },
};

export const sceneNote = {
  ancient: '据史推想 · 殿堂的位置、衣着和礼仪是对明代县学的想象。',
  modern: '情景模拟 · 人物和对白为艺术创作，作息和天气均为模拟。',
};

const unavailable = {
  category: '艺术创作', subject: '场景说明', text: '资料待核，画面仅作示意。',
  scope: '原条目暂不展示。', fallback: '场景示意',
};

export function fact(id) {
  const entry = Object.hasOwn(entries, id) && entries[id];
  if (!entry?.text || !entry.source?.title || !entry.scope) return unavailable;
  return { category: '有记载', checked: '2026-12-14', ...entry };
}

export function caption(id) {
  const { category, text, attribution } = fact(id);
  const label = attribution ? `${category} · ${attribution}` : category;
  return `【${label}】${text}`;
}

export function gateLines(time = '', activity = '') {
  const motto = fact('motto');
  return {
    ledTop: motto.plaque ? `家长作品 · 有记载 · 校训「${motto.plaque}」` : '家长作品 · 校园漫游',
    ledBottom: ['情景模拟', time, activity].filter(Boolean).join(' · '),
  };
}
