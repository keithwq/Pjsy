/**
 * 《银杏长卷 · 德润文光》单一权威配置契约（SPEC §8.2）
 * - 物理双版本隔离：由构建环境变量 VITE_EDITION 锁定（'tribute' | 'ceremony'），界面绝无切换开关！
 * - 所有文案严守 SPEC §1.2 A1–A5 红线：去个人传记化、去官方宣传词、立八百年学宫雅正风骨、克制留白。
 * - 支持家长与女儿录制 6 段原声音频（public/audio/voice/<id>.mp3）热替换，引擎自动读取音频时长同步运镜。
 */

export type ScrollEdition = 'tribute' | 'ceremony';
export type LayoutPreset = 'west_double_stair_south_corridor' | 'east_stair_north_corridor';

export interface NarrationSegmentConfig {
  readonly id: '00_prologue' | '01_rupan' | '02_shuren' | '03_shien_a' | '04_shien_b' | '05_yuanhang';
  readonly act: number;
  readonly actTitle: string;
  readonly subtitle: string;
  readonly audioSrc: string;
  readonly fallbackDurationSec: number;
}

export interface ScrollConfig {
  readonly edition: ScrollEdition;
  readonly title: string;
  /** 家长与女儿录好 6 段音频放入 public/audio/voice/ 后改为 true 即可无缝开启真声同步 */
  readonly enableCustomVoiceFiles: boolean;
  readonly credits: {
    readonly studentDisplay: string;
    readonly parentDisplay: string;
    readonly schoolTitle: string;
    readonly officeGreetingAudio: {
      readonly tributeSrc: string;
      readonly ceremonySrc: string;
    };
    readonly officeGreetingText: {
      readonly tribute: string;
      readonly ceremony: string;
    };
    readonly specialThanksTeachers: ReadonlyArray<{
      readonly surnameTitle: string;
      readonly roleNote: string;
    }>;
  };
  readonly spatialCalibration: {
    readonly eastTeachingBuildingFloors: 3;
    readonly layoutPreset: LayoutPreset;
  };
  readonly bookMicroPage: {
    readonly chapterHeading: string;
    readonly pageTextLines: readonly string[];
    readonly redInkAnnotation: string;
    readonly dateStamp: string;
  };
  readonly narrationSegments: readonly NarrationSegmentConfig[];
}

const RESOLVED_EDITION: ScrollEdition =
  import.meta.env.VITE_EDITION === 'ceremony' ? 'ceremony' : 'tribute';

const TRIBUTE_PROLOGUE: NarrationSegmentConfig[] =
  RESOLVED_EDITION === 'tribute'
    ? [
        {
          id: '00_prologue',
          act: 0,
          actTitle: '献礼缘起',
          subtitle:
            '六年时光，幸得王老师、李老师、朱老师春风化雨般陪伴；因这份温暖，我们与父母共绘这幅画卷，谨献予恩师与平江。',
          audioSrc: './audio/voice/00_prologue.mp3',
          fallbackDurationSec: 14,
        },
      ]
    : [];

export const SCROLL_CONFIG: ScrollConfig = {
  edition: RESOLVED_EDITION,
  title: '银杏长卷 · 德润文光',
  enableCustomVoiceFiles: false,
  credits: {
    studentDisplay: RESOLVED_EDITION === 'tribute' ? '二〇二七届银杏学子' : '二〇二七届毕业学子',
    parentDisplay: '及家长',
    schoolTitle: '苏州市平江实验学校',
    officeGreetingAudio: {
      tributeSrc: './audio/voice/greeting_office_tribute.mp3',
      ceremonySrc: './audio/voice/greeting_office_ceremony.mp3',
    },
    officeGreetingText: {
      tribute: RESOLVED_EDITION === 'tribute' ? '王老师好，李老师好，朱老师好！' : '老师们好！',
      ceremony: '老师们好！',
    },
    specialThanksTeachers:
      RESOLVED_EDITION === 'tribute'
        ? [
            { surnameTitle: '王老师', roleNote: '班主任 · 语文' },
            { surnameTitle: '李老师', roleNote: '副班主任 · 数学' },
            { surnameTitle: '朱老师', roleNote: '英语' },
          ]
        : [],
  },
  spatialCalibration: {
    eastTeachingBuildingFloors: 3,
    layoutPreset: 'west_double_stair_south_corridor',
  },
  bookMicroPage: {
    chapterHeading: '秋日姑苏记',
    pageTextLines: [
      '晨光初透干将东路，微风轻拂',
      '棂星门前的青石板。走过半月',
      '泮池上的石拱泮桥，池水清浅，',
      '几尾红鲤在桥影间缓缓游过。',
      '',
      '大成殿檐角铜铃清越，十八株',
      '百年古银杏将满院秋色染成',
      '温润的金黄。推开二楼南廊',
      '的第一扇木门，阳光斜斜落在',
      '摊开的书页上，耳畔是师长',
      '温和从容的讲读声。',
    ],
    redInkAnnotation: '笔意清润，静待花开。',
    dateStamp: '秋日午后',
  },
  narrationSegments: [
    ...TRIBUTE_PROLOGUE,
    {
      id: '01_rupan',
      act: 1,
      actTitle: '第一幕 · 入泮',
      subtitle: '干将河畔晨光微起，推开棂星门、踏过石拱泮桥，八百年长洲学宫的清雅气韵，皆从清晨一声“老师早”开始。',
      audioSrc: './audio/voice/01_rupan.mp3',
      fallbackDurationSec: 36,
    },
    {
      id: '02_shuren',
      act: 2,
      actTitle: '第二幕 · 树人',
      subtitle: '大成殿前“德润文光”静悬重檐，十八株百年古银杏年年落金；古碑静默，时光邮筒里藏着少年最清澈的心愿。',
      audioSrc: './audio/voice/02_shuren.mp3',
      fallbackDurationSec: 38,
    },
    {
      id: '03_shien_a',
      act: 3,
      actTitle: '第三幕 · 师恩',
      subtitle: '顺风雨连廊步上东区三层楼的二楼南廊，转角办公室里灯光常暖，推开左手第一间教室门，朗朗声落满向阳书案。',
      audioSrc: './audio/voice/03_shien_a.mp3',
      fallbackDurationSec: 36,
    },
    {
      id: '04_shien_b',
      act: 3,
      actTitle: '第三幕 · 师恩',
      subtitle: '夕阳穿过南窗，停在课本纸纹上那一笔温润的红墨批注里——点滴细微的守望，成了离开校园后最久远的底气。',
      audioSrc: './audio/voice/04_shien_b.mp3',
      fallbackDurationSec: 32,
    },
    {
      id: '05_yuanhang',
      act: 4,
      actTitle: '第四幕 · 远航',
      subtitle: '一片银杏叶穿窗掠过长元学斋的琴声与晴空下的绿茵场；德润文光，大成未来，此去远行，常念平江。',
      audioSrc: './audio/voice/05_yuanhang.mp3',
      fallbackDurationSec: 40,
    },
  ],
};
