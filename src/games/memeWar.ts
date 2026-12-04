import type { GameModule } from '../engine/types';

export const MEME_TEMPLATES = [
  {
    id: 'shocked_cat',
    title: 'قط مصدوم أمام كوب القهوة المسكوب',
    url: '/src/assets/images/meme_tpl_shocked_cat_1796249364623.jpg',
  },
  {
    id: 'dramatic_camel',
    title: 'جمل بنظارة شمسية ينظر بشك',
    url: '/src/assets/images/meme_tpl_dramatic_camel_1796249366062.jpg',
  },
  {
    id: 'tired_falcon',
    title: 'صقر نعسان أمام اللابتوب آخر الليل',
    url: '/src/assets/images/meme_tpl_tired_falcon_1796249366000.jpg',
  },
  {
    id: 'grand_chef',
    title: 'شيف فخور يقدم توست محروق على طبق فضي',
    url: '/src/assets/images/meme_tpl_grand_chef_1796249366028.jpg',
  },
];

export const memeWarGame: GameModule = {
  id: 'memeWar',
  name: 'حرب الميمز',
  tagline: 'صورة كوميدية، تعليقاتكم الساخرة، وتصويت سري — والفائز يُصدَّر كصورة ميم!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'تظهر صورة طريفة للجميع مع فكرة ملهمة من المقدّم. يكتب كل لاعب أطرف تعليق عليها، ثم يصوّت الجميع سراً لأفضل تعليق وتُصدَّر صورة الميم الفائزة للمشاركة!',
  accentColor: '#84CC16',
  accentBg: 'bg-lime-500/15',
  accentBorder: 'border-lime-500/35',
  iconName: 'ImagePlus',
  estimatedMinutes: '3–4 دقائق',
  phases: [
    {
      id: 'caption',
      title: 'تأليف الميم',
      instruction: 'اكتب أطرف تعليق عربي يناسب هذه الصورة!',
      durationSec: 45,
      kind: 'input',
    },
    {
      id: 'vote',
      title: 'التصويت السري',
      instruction: 'اختر أطرف تعليق (لا يمكنك التصويت لنفسك).',
      durationSec: 25,
      kind: 'vote',
    },
  ],
  aiPrompts: {
    setup: 'meme_setup',
  },

  async init({ room, players, generateAI }) {
    const tpl = MEME_TEMPLATES[room.roundNumber % MEME_TEMPLATES.length];
    const setup = await generateAI<{ promptAngle: string; hostTease: string }>('meme_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      imageTitle: tpl.title,
      roundMemory: room.roundMemory || [],
    });

    const secretsByPlayer: Record<
      string,
      { playerId: string; roundNumber: number; role: string; secretText: string }
    > = {};
    for (const p of players) {
      secretsByPlayer[p.uid] = {
        playerId: p.uid,
        roundNumber: room.roundNumber,
        role: 'صانع ميمز',
        secretText: 'تعليقك سيظهر مجهول الهوية أثناء التصويت — أبدع بأقصر جملة مضحكة!',
      };
    }

    return {
      publicState: {
        imageUrl: tpl.url,
        imageTitle: tpl.title,
        promptAngle: setup.promptAngle,
        captions: {},
        submittedBy: [],
        votes: {},
      },
      secretsByPlayer,
      hostComment: setup.hostTease,
      memoryEntry: `حرب الميمز: ${tpl.title}`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };

    if (action.phaseId === 'caption' && action.type === 'submit_caption') {
      const text = String(action.payload.text || '').trim().slice(0, 140);
      if (!text) return { publicState: next };
      const player = players.find((p) => p.uid === action.playerId);
      const captions = {
        ...((next.captions as Record<string, { authorId: string; authorName: string; text: string }>) || {}),
      };
      captions[action.playerId] = {
        authorId: action.playerId,
        authorName: player?.name || 'لاعب',
        text,
      };
      next.captions = captions;
      next.submittedBy = Object.keys(captions);

      const connected = players.filter((p) => p.connected);
      const allDone = connected.every((p) => Boolean(captions[p.uid]));
      return { publicState: next, advancePhaseNow: allDone };
    }

    if (action.phaseId === 'vote' && action.type === 'submit_vote') {
      const targetAuthorId = String(action.payload.targetId || '');
      if (!targetAuthorId || targetAuthorId === action.playerId) return { publicState: next };
      const votes = { ...((next.votes as Record<string, string>) || {}) };
      votes[action.playerId] = targetAuthorId;
      next.votes = votes;

      const connected = players.filter((p) => p.connected);
      const allVoted = connected.every((p) => Boolean(votes[p.uid]));
      return { publicState: next, advancePhaseNow: allVoted };
    }

    return { publicState: next };
  },

  async onPhaseEnd({ players, phaseId, publicState, secretsCache }) {
    const next = { ...publicState };
    if (phaseId === 'caption') {
      return {
        publicState: next,
        hostComment: 'انتهى التأليف! صوّتوا الآن لأقوى تعليق دون معرفة صاحبه!',
      };
    }

    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const captions =
      (next.captions as Record<string, { authorId: string; authorName: string; text: string }>) || {};

    const maxScore = Math.max(0, ...Object.values(scoreDeltas));
    const winnerIds = Object.entries(scoreDeltas)
      .filter(([, pts]) => pts > 0 && pts === maxScore)
      .map(([uid]) => uid);

    const topId = winnerIds[0] || Object.keys(captions)[0] || '';
    const winningCaption = captions[topId];

    const headline = winningCaption
      ? `تُوّج ميم "${winningCaption.authorName}" بلقب أطرف تعليق!`
      : 'انتهت حرب الميمز بالتعادل!';

    return {
      publicState: next,
      finishGame: true,
      hostComment: headline,
      memoryEntry: winningCaption ? `فاز ميم: "${winningCaption.text}"` : headline,
      roundResults: {
        headline,
        summary: winningCaption
          ? `التعليق الفائز: "${winningCaption.text}"`
          : 'لم يرسل أحد تعليقات في هذه الجولة.',
        winnerIds,
        scoreDeltas,
        memeExport: winningCaption
          ? {
              imageUrl: String(next.imageUrl || ''),
              caption: winningCaption.text,
              authorName: winningCaption.authorName,
            }
          : undefined,
      },
    };
  },

  scoring({ players, publicState }) {
    const deltas: Record<string, number> = {};
    for (const p of players) deltas[p.uid] = 0;

    const votes = (publicState.votes as Record<string, string>) || {};
    const tally: Record<string, number> = {};
    for (const authorId of Object.values(votes)) {
      tally[authorId] = (tally[authorId] || 0) + 1;
      deltas[authorId] = (deltas[authorId] || 0) + 75;
    }
    const maxVotes = Math.max(0, ...Object.values(tally));
    if (maxVotes > 0) {
      for (const [uid, count] of Object.entries(tally)) {
        if (count === maxVotes) {
          deltas[uid] = (deltas[uid] || 0) + 100;
        }
      }
    }
    return deltas;
  },
};
