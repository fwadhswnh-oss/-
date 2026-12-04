import { Type, type Schema } from '@google/genai';

export type DialectId = 'khaliji' | 'shami' | 'egyptian' | 'msa';

export type AiRequestType =
  | 'host_comment'
  | 'liar_setup'
  | 'liar_analyze'
  | 'traitor_setup'
  | 'traitor_clues'
  | 'trial_setup'
  | 'trial_verdict'
  | 'spy_setup'
  | 'forbidden_setup'
  | 'meme_setup';

export const DIALECT_PERSONAS: Record<DialectId, string> = {
  khaliji:
    'أنت مقدّم برنامج ألعاب جماعية بلهجة خليجية شبابية مرحة وخفيفة دم (مثل: يا هلا بالربع، كفو، وش هالسالفة، الله يستر). جملتك سريعة وذكية.',
  shami:
    'أنت مقدّم برنامج ألعاب جماعية بلهجة شامية مهضومة ومرحة (مثل: يا مية أهلا، شو هالقصة، والله شكلك متورط، عاشت إيدك). جملتك خفيفة وظريفة.',
  egyptian:
    'أنت مقدّم برنامج ألعاب جماعية بلهجة مصرية دمها خفيف وذكية (مثل: يا نهار أبيض، إيه الحلاوة دي، شكلك كدا مش تمام، عاش يا بطل). جملتك سريعة ومضحكة.',
  msa:
    'أنت مقدّم برنامج ألعاب جماعية بفصحى عربية مبسطة رشيقة ومرحة تناسب الجميع بدون تعقيد.',
};

export interface PromptTemplateSpec {
  useStrongReasoning: boolean;
  schema: Schema;
  buildPrompt: (context: Record<string, unknown>) => string;
  validate: (data: unknown) => boolean;
}

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

const isStringArray = (v: unknown, minLen = 1): v is string[] =>
  Array.isArray(v) && v.length >= minLen && v.every(isNonEmptyString);

export const AI_TEMPLATES: Record<AiRequestType, PromptTemplateSpec> = {
  host_comment: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        comment: { type: Type.STRING, description: 'تعليق قصير جداً من جملة أو جملتين فقط.' },
      },
      required: ['comment'],
    },
    buildPrompt: (ctx) =>
      `علّق كمقدّم برنامج في جملة أو جملتين بحد أقصى على هذه اللحظة من اللعبة "${String(ctx.gameName || '')}":
الحدث: ${String(ctx.event || '')}
ملخص الجولة: ${JSON.stringify(ctx.roundMemory || [])}
تذكّر: لا تسخر من الدين أو العرق أو المظهر أو الأسماء؛ السخرية لطيفة وعلى الأداء فقط.`,
    validate: (d: unknown) => {
      const obj = d as { comment?: unknown };
      return Boolean(obj && isNonEmptyString(obj.comment));
    },
  },

  liar_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: 'موضوع قصة طريف وموقف غريب يرويه اللاعب.' },
        hostIntro: { type: Type.STRING, description: 'جملة افتتاحية حماسية من المقدّم.' },
      },
      required: ['topic', 'hostIntro'],
    },
    buildPrompt: (ctx) =>
      `اقترح موقفاً طريفاً ومحدداً للعبة "من الكاذب؟" يروي عنه أحد اللاعبين قصة (حقيقية أو مختلقة)، مثل: "أغرب عذر قلته عند التأخر" أو "موقف محرج في مطعم".
المشاركون: ${String(ctx.playerCount || 4)} لاعبين.
اجعل الموقف ملائماً لجميع الأعمار ومرحاً.`,
    validate: (d: unknown) => {
      const obj = d as { topic?: unknown; hostIntro?: unknown };
      return Boolean(obj && isNonEmptyString(obj.topic) && isNonEmptyString(obj.hostIntro));
    },
  },

  liar_analyze: {
    useStrongReasoning: true,
    schema: {
      type: Type.OBJECT,
      properties: {
        suspicionPercent: { type: Type.INTEGER, description: 'نسبة الشك الترفيهية من 5 إلى 98.' },
        verdictLine: { type: Type.STRING, description: 'تحليل كوميدي لطيف من جملتين يوضح سبب الشك.' },
        clueHighlight: { type: Type.STRING, description: 'أكثر عبارة مثيرة للشك في القصة.' },
      },
      required: ['suspicionPercent', 'verdictLine', 'clueHighlight'],
    },
    buildPrompt: (ctx) =>
      `أنت محلل ترفيهي للمرح فقط في لعبة "من الكاذب؟".
القصة المروية: "${String(ctx.storyText || '')}"
عدد التوقفات/الترددات النصية الملحوظة: ${String(ctx.hesitationCount || 0)}
مدة السرد بالثواني: ${String(ctx.durationSec || 20)}
قدّر نسبة شك ترفيهية (5 إلى 98) وعلّق بخفة دم على التفاصيل أو التناقض الظريف في القصة دون إهانة شخصية.`,
    validate: (d: unknown) => {
      const obj = d as {
        suspicionPercent?: unknown;
        verdictLine?: unknown;
        clueHighlight?: unknown;
      };
      return Boolean(
        obj &&
          typeof obj.suspicionPercent === 'number' &&
          obj.suspicionPercent >= 0 &&
          obj.suspicionPercent <= 100 &&
          isNonEmptyString(obj.verdictLine) &&
          isNonEmptyString(obj.clueHighlight),
      );
    },
  },

  traitor_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        scenario: { type: Type.STRING, description: 'سيناريو تحقيق كوميدي قصير.' },
        coverStory: { type: Type.STRING, description: 'القصة المتفق عليها التي يعرفها المحققون ولا يعرف تفاصيلها الخائن.' },
        questions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'سؤالان ذكيان لكشف التناقض بين اللاعبين.',
        },
      },
      required: ['scenario', 'coverStory', 'questions'],
    },
    buildPrompt: () =>
      `أنشئ سيناريو للعبة "الخائن الصوتي":
1) scenario: مكان/واقعة مضحكة حدثت للمجموعة (مثل: اختفاء صندوق البيتزا في رحلة برية).
2) coverStory: تفصيل دقيق يعرفه الأبرياء فقط (مثل: كنا في استراحة الشمال الساعة 9 مساءً وشربنا شاي بالنعناع).
3) questions: سؤالان محددان يسألهما المحقق للجميع لكشف من يرتجل أو يتناقض.`,
    validate: (d: unknown) => {
      const obj = d as { scenario?: unknown; coverStory?: unknown; questions?: unknown };
      return Boolean(
        obj &&
          isNonEmptyString(obj.scenario) &&
          isNonEmptyString(obj.coverStory) &&
          isStringArray(obj.questions, 2),
      );
    },
  },

  traitor_clues: {
    useStrongReasoning: true,
    schema: {
      type: Type.OBJECT,
      properties: {
        suspiciousSummary: { type: Type.STRING, description: 'ملاحظة ذكية عن التناقضات بين الإجابات دون التصريح بالاسم الحقيقي.' },
        topSuspectNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'اسمان من اللاعبين حامت حول إجابتهما الشكوك ترفيهياً.',
        },
      },
      required: ['suspiciousSummary', 'topSuspectNames'],
    },
    buildPrompt: (ctx) =>
      `أنت المحقق الذكي في لعبة "الخائن الصوتي".
السيناريو: ${String(ctx.scenario || '')}
الحقيقة المتفق عليها: ${String(ctx.coverStory || '')}
إجابات اللاعبين: ${JSON.stringify(ctx.answers || [])}
حلّل التناقضات في الإجابات بذكاء وخفة دم، واذكر أسماءً حامت حولها الشكوك دون كشف الخائن بشكل مباشر قاطع لتبقى متعة التصويت.`,
    validate: (d: unknown) => {
      const obj = d as { suspiciousSummary?: unknown; topSuspectNames?: unknown };
      return Boolean(
        obj && isNonEmptyString(obj.suspiciousSummary) && Array.isArray(obj.topSuspectNames),
      );
    },
  },

  trial_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        caseTitle: { type: Type.STRING, description: 'عنوان القضية الكوميدية.' },
        caseDetails: { type: Type.STRING, description: 'تفاصيل الجريمة السخيفة المضحكة في سطرين.' },
        hostOpening: { type: Type.STRING, description: 'افتتاحية القاضي الساخرة.' },
      },
      required: ['caseTitle', 'caseDetails', 'hostOpening'],
    },
    buildPrompt: () =>
      `اخترع قضية محاكمة كوميدية عربية طريفة وعائلية (مثل: "سرقة شاحن الهاتف الأصلي قبل السفر بـ 5 دقائق" أو "تغيير ريموت التلفزيون أثناء المباراة").`,
    validate: (d: unknown) => {
      const obj = d as { caseTitle?: unknown; caseDetails?: unknown; hostOpening?: unknown };
      return Boolean(
        obj &&
          isNonEmptyString(obj.caseTitle) &&
          isNonEmptyString(obj.caseDetails) &&
          isNonEmptyString(obj.hostOpening),
      );
    },
  },

  trial_verdict: {
    useStrongReasoning: true,
    schema: {
      type: Type.OBJECT,
      properties: {
        winnerPlayerId: { type: Type.STRING, description: 'معرّف اللاعب الأكثر إقناعاً أو إضحاكاً.' },
        runnerUpPlayerId: { type: Type.STRING, description: 'معرّف المركز الثاني.' },
        verdictSpeech: { type: Type.STRING, description: 'حكم القاضي الكوميدي النهائي مع سبب الفوز.' },
        funnySentence: { type: Type.STRING, description: 'عقوبة كوميدية خفيفة للمدان (مثل: يدفع القهوة للجميع).' },
      },
      required: ['winnerPlayerId', 'runnerUpPlayerId', 'verdictSpeech', 'funnySentence'],
    },
    buildPrompt: (ctx) =>
      `أنت القاضي في "المحاكمة الكوميدية".
القضية: ${String(ctx.caseTitle || '')} — ${String(ctx.caseDetails || '')}
المرافعات والأدوار: ${JSON.stringify(ctx.pleas || [])}
اختر winnerPlayerId (من قائمة playerId الموجودة حرفياً) لأقوى وأظرف مرافعة، و runnerUpPlayerId مختلفاً إن وجد أكثر من لاعب، واكتب حكماً كوميدياً رشيقاً وعقوبة طريفة غير مؤذية.`,
    validate: (d: unknown) => {
      const obj = d as {
        winnerPlayerId?: unknown;
        runnerUpPlayerId?: unknown;
        verdictSpeech?: unknown;
        funnySentence?: unknown;
      };
      return Boolean(
        obj &&
          isNonEmptyString(obj.winnerPlayerId) &&
          isNonEmptyString(obj.verdictSpeech) &&
          isNonEmptyString(obj.funnySentence),
      );
    },
  },

  spy_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'الفئة العامة مثل: أماكن، أطعمة، مهن.' },
        secretWord: { type: Type.STRING, description: 'الكلمة السرية المحددة.' },
        decoyChoices: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4 كلمات من نفس الفئة تتضمن الكلمة السرية واحدةً منها ليحاول الجاسوس تخمينها.',
        },
      },
      required: ['category', 'secretWord', 'decoyChoices'],
    },
    buildPrompt: () =>
      `اختر كلمة سرية عربية واضحة ومشهورة للعبة "الجاسوس" (مكان، أكلة، مهنة، أو نشاط يومي)، مع فئتها، و4 خيارات متقاربة في decoyChoices يكون أحدها exact match لـ secretWord.`,
    validate: (d: unknown) => {
      const obj = d as { category?: unknown; secretWord?: unknown; decoyChoices?: unknown };
      return Boolean(
        obj &&
          isNonEmptyString(obj.category) &&
          isNonEmptyString(obj.secretWord) &&
          isStringArray(obj.decoyChoices, 4),
      );
    },
  },

  forbidden_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        forbiddenWords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'قائمة كلمات عربية شائعة جداً في الكلام اليومي (كلمة لكل لاعب).',
        },
        baitQuestion1: { type: Type.STRING, description: 'سؤال فخ أول يستدرج اللاعبين لنطق كلمات شائعة.' },
        baitQuestion2: { type: Type.STRING, description: 'سؤال فخ ثانٍ سريع ومستفز للمشاركة.' },
      },
      required: ['forbiddenWords', 'baitQuestion1', 'baitQuestion2'],
    },
    buildPrompt: (ctx) =>
      `أنت تعدّ فخاً في لعبة "مصيدة الكلمة الممنوعة".
عدد اللاعبين: ${String(ctx.playerCount || 4)}
اعطني ${Math.max(4, Number(ctx.playerCount || 4))} كلمات عربية يومية شائعة جداً من كلمة واحدة بدون تشكيل (مثل: والله، أكيد، طبعاً، يمكن، صراحة، مستحيل، لا، نعم، دائماً، لازم)، وسؤالين فخّين يجعلان الإجابة الطبيعية تميل لاستعمال تلك الكلمات.`,
    validate: (d: unknown) => {
      const obj = d as {
        forbiddenWords?: unknown;
        baitQuestion1?: unknown;
        baitQuestion2?: unknown;
      };
      return Boolean(
        obj &&
          isStringArray(obj.forbiddenWords, 3) &&
          isNonEmptyString(obj.baitQuestion1) &&
          isNonEmptyString(obj.baitQuestion2),
      );
    },
  },

  meme_setup: {
    useStrongReasoning: false,
    schema: {
      type: Type.OBJECT,
      properties: {
        promptAngle: { type: Type.STRING, description: 'توجيه مضحك لكتابة تعليق الميم.' },
        hostTease: { type: Type.STRING, description: 'تعليق خفيف من المقدّم يحفّز الإبداع.' },
      },
      required: ['promptAngle', 'hostTease'],
    },
    buildPrompt: (ctx) =>
      `في لعبة "حرب الميمز"، الصورة المعروضة هي: "${String(ctx.imageTitle || 'صورة كوميدية')}".
اكتب سياقاً طريفاً (مثل: "عندما تصل رسالة المدير الساعة 11 ليلاً...") يلهم اللاعبين لكتابة أطرف تعليق عربي.`,
    validate: (d: unknown) => {
      const obj = d as { promptAngle?: unknown; hostTease?: unknown };
      return Boolean(obj && isNonEmptyString(obj.promptAngle) && isNonEmptyString(obj.hostTease));
    },
  },
};
