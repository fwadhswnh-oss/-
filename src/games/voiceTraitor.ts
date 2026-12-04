import type { GameModule } from '../engine/types';

export const voiceTraitorGame: GameModule = {
  id: 'voiceTraitor',
  name: 'الخائن الصوتي',
  tagline: 'محقق ذكي يطارد التناقضات في إجاباتكم لكشف الخائن السري!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'يعرف الجميع القصة الحقيقية ما عدا خائناً واحداً يجهل التفاصيل. يطرح المحقق الذكي سؤالين على الجميع، ثم يكشف التناقضات لتصوّتوا على الخائن!',
  accentColor: '#06B6D4',
  accentBg: 'bg-cyan-500/15',
  accentBorder: 'border-cyan-500/35',
  iconName: 'Mic',
  estimatedMinutes: '4–6 دقائق',
  phases: [
    {
      id: 'interrogation',
      title: 'جلسة الاستجواب',
      instruction: 'أجب عن أسئلة المحقق الذكي بسرعة وإقناع (صوتياً أو كتابة).',
      durationSec: 60,
      kind: 'input',
    },
    {
      id: 'vote',
      title: 'تقرير المحقق والتصويت',
      instruction: 'اقرأ تحليل المحقق للتناقضات وصوّت على الخائن.',
      durationSec: 30,
      kind: 'vote',
    },
  ],
  aiPrompts: {
    setup: 'traitor_setup',
    clues: 'traitor_clues',
  },

  async init({ room, players, generateAI }) {
    const setup = await generateAI<{
      scenario: string;
      coverStory: string;
      questions: string[];
    }>('traitor_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      roundMemory: room.roundMemory || [],
    });

    const pool = players.filter((p) => p.connected);
    const activePool = pool.length > 0 ? pool : players;
    const traitor = activePool[Math.floor(Math.random() * activePool.length)];

    const secretsByPlayer: Record<
      string,
      { playerId: string; roundNumber: number; role: string; secretText: string; extra?: Record<string, unknown> }
    > = {};

    for (const p of players) {
      if (p.uid === traitor.uid) {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: 'الخائن السري',
          secretText:
            'أنت الخائن! لا تعرف تفاصيل القصة الحقيقية. اقرأ الأسئلة وارتجل إجابات ذكية تبدو مطابقة للبقية!',
          extra: { isTraitor: true },
        };
      } else {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: 'بريء',
          secretText: `الحقيقة المتفق عليها: ${setup.coverStory}`,
          extra: { isTraitor: false, coverStory: setup.coverStory },
        };
      }
    }

    return {
      publicState: {
        scenario: setup.scenario,
        questions: setup.questions.slice(0, 2),
        answers: {},
        submittedBy: [],
        investigatorReport: null,
        votes: {},
      },
      secretsByPlayer,
      hostComment: `تحقيق عاجل! ${setup.scenario} — والمحقق الذكي يراقب كل كلمة.`,
      memoryEntry: `الخائن الصوتي: ${setup.scenario}`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };

    if (action.phaseId === 'interrogation' && action.type === 'submit_answers') {
      const a1 = String(action.payload.answer1 || '').trim().slice(0, 240);
      const a2 = String(action.payload.answer2 || '').trim().slice(0, 240);
      if (!a1 && !a2) return { publicState: next };

      const answers = {
        ...((next.answers as Record<string, { name: string; answer1: string; answer2: string }>) || {}),
      };
      const player = players.find((p) => p.uid === action.playerId);
      answers[action.playerId] = {
        name: player?.name || 'لاعب',
        answer1: a1 || '...',
        answer2: a2 || '...',
      };
      next.answers = answers;
      next.submittedBy = Object.keys(answers);

      const connected = players.filter((p) => p.connected);
      const allDone = connected.every((p) => Boolean(answers[p.uid]));
      return { publicState: next, advancePhaseNow: allDone };
    }

    if (action.phaseId === 'vote' && action.type === 'submit_vote') {
      const targetId = String(action.payload.targetId || '');
      if (!targetId || targetId === action.playerId) return { publicState: next };

      const votes = { ...((next.votes as Record<string, string>) || {}) };
      votes[action.playerId] = targetId;
      next.votes = votes;

      const connected = players.filter((p) => p.connected);
      const allVoted = connected.every((p) => Boolean(votes[p.uid]));
      return { publicState: next, advancePhaseNow: allVoted };
    }

    return { publicState: next };
  },

  async onPhaseEnd({ room, players, phaseId, publicState, secretsCache, generateAI }) {
    const next = { ...publicState };

    if (phaseId === 'interrogation') {
      const answersMap =
        (next.answers as Record<string, { name: string; answer1: string; answer2: string }>) || {};
      const firstInnocentSecret = Object.values(secretsCache).find((s) => !s.extra?.isTraitor);
      const coverStory = String(firstInnocentSecret?.extra?.coverStory || '');
      next.coverStoryReveal = coverStory;

      const report = await generateAI<{
        suspiciousSummary: string;
        topSuspectNames: string[];
      }>('traitor_clues', {
        dialect: room.dialect,
        familyMode: room.familyMode,
        scenario: next.scenario,
        coverStory,
        answers: Object.values(answersMap),
      });

      next.investigatorReport = report;
      return {
        publicState: next,
        hostComment: report.suspiciousSummary,
      };
    }

    // Vote ended
    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const traitorUid = Object.keys(secretsCache).find((uid) => Boolean(secretsCache[uid]?.extra?.isTraitor)) || '';
    const traitorPlayer = players.find((p) => p.uid === traitorUid);

    const votes = (next.votes as Record<string, string>) || {};
    const tally: Record<string, number> = {};
    for (const target of Object.values(votes)) {
      tally[target] = (tally[target] || 0) + 1;
    }
    const maxVotes = Math.max(0, ...Object.values(tally));
    const traitorCaught = maxVotes > 0 && tally[traitorUid] === maxVotes;

    const maxPts = Math.max(0, ...Object.values(scoreDeltas));
    const winnerIds = Object.entries(scoreDeltas)
      .filter(([, pts]) => pts > 0 && pts === maxPts)
      .map(([uid]) => uid);

    const headline = traitorCaught
      ? `تم الإيقاع بالخائن ${traitorPlayer?.name || ''}!`
      : `نجا الخائن ${traitorPlayer?.name || ''} بخداعكم!`;
    const summary = `الحقيقة المتفق عليها كانت: "${String(next.coverStoryReveal || '')}".`;

    return {
      publicState: next,
      finishGame: true,
      hostComment: headline,
      memoryEntry: headline,
      roundResults: {
        headline,
        summary,
        revealInfo: `الخائن السري كان: ${traitorPlayer?.name || 'غير معروف'}`,
        winnerIds,
        scoreDeltas,
      },
    };
  },

  scoring({ players, publicState, secretsCache }) {
    const deltas: Record<string, number> = {};
    for (const p of players) deltas[p.uid] = 0;

    const traitorUid = Object.keys(secretsCache).find((uid) => Boolean(secretsCache[uid]?.extra?.isTraitor)) || '';
    const votes = (publicState.votes as Record<string, string>) || {};

    const tally: Record<string, number> = {};
    for (const target of Object.values(votes)) {
      tally[target] = (tally[target] || 0) + 1;
    }
    const maxVotes = Math.max(0, ...Object.values(tally));
    const traitorCaught = maxVotes > 0 && tally[traitorUid] === maxVotes;

    if (traitorCaught) {
      for (const p of players) {
        if (p.uid !== traitorUid && votes[p.uid] === traitorUid) {
          deltas[p.uid] += 130;
        } else if (p.uid !== traitorUid) {
          deltas[p.uid] += 50;
        }
      }
    } else if (traitorUid) {
      deltas[traitorUid] = 180;
    }

    return deltas;
  },
};
