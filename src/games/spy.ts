import type { GameModule } from '../engine/types';

export const spyGame: GameModule = {
  id: 'spy',
  name: 'الجاسوس',
  tagline: 'الكل يعرف الكلمة السرية إلا الجاسوس… لمّح بذكاء دون أن تكشفها!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'يعرف جميع اللاعبين الكلمة السرية ما عدا جاسوساً واحداً يعرف الفئة فقط. يكتب كل لاعب تلميحاً غامضاً، ثم تصوّتون على الجاسوس بينما يحاول الجاسوس تخمين الكلمة!',
  accentColor: '#10B981',
  accentBg: 'bg-emerald-500/15',
  accentBorder: 'border-emerald-500/35',
  iconName: 'EyeOff',
  estimatedMinutes: '3–5 دقائق',
  phases: [
    {
      id: 'hints',
      title: 'جولة التلميحات',
      instruction: 'اكتب تلميحاً ذكياً من عبارة قصيرة لا يكشف الكلمة للجاسوس.',
      durationSec: 45,
      kind: 'input',
    },
    {
      id: 'vote_guess',
      title: 'التصويت وتخمين الجاسوس',
      instruction: 'المواطنون يصوّتون على الجاسوس، والجاسوس يخمن الكلمة السرية!',
      durationSec: 30,
      kind: 'vote',
    },
  ],
  aiPrompts: {
    setup: 'spy_setup',
  },

  async init({ room, players, generateAI }) {
    const setup = await generateAI<{
      category: string;
      secretWord: string;
      decoyChoices: string[];
    }>('spy_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      roundMemory: room.roundMemory || [],
    });

    const choices = Array.from(new Set([setup.secretWord, ...setup.decoyChoices])).slice(0, 4);
    if (!choices.includes(setup.secretWord)) {
      choices[0] = setup.secretWord;
    }
    const shuffledChoices = [...choices].sort(() => Math.random() - 0.5);

    const pool = players.filter((p) => p.connected);
    const activePool = pool.length > 0 ? pool : players;
    const spy = activePool[Math.floor(Math.random() * activePool.length)];

    const secretsByPlayer: Record<
      string,
      { playerId: string; roundNumber: number; role: string; secretText: string; extra?: Record<string, unknown> }
    > = {};

    for (const p of players) {
      if (p.uid === spy.uid) {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: 'الجاسوس',
          secretText: `أنت الجاسوس! الفئة هي: "${setup.category}" — راقب تلميحاتهم لتخمين الكلمة السرية!`,
          extra: { isSpy: true, secretWord: setup.secretWord },
        };
      } else {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: 'مواطن',
          secretText: `الكلمة السرية: "${setup.secretWord}" (الفئة: ${setup.category}). لمّح لها دون فضحها!`,
          extra: { isSpy: false, secretWord: setup.secretWord },
        };
      }
    }

    return {
      publicState: {
        category: setup.category,
        decoyChoices: shuffledChoices,
        hints: {},
        submittedBy: [],
        votes: {},
        spyGuess: '',
      },
      secretsByPlayer,
      hostComment: `الفئة اليوم هي "${setup.category}"… أحدكم جاسوس لا يعرف الكلمة!`,
      memoryEntry: `الجاسوس: فئة ${setup.category}`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };

    if (action.phaseId === 'hints' && action.type === 'submit_hint') {
      const hint = String(action.payload.text || '').trim().slice(0, 120);
      if (!hint) return { publicState: next };
      const player = players.find((p) => p.uid === action.playerId);
      const hints = { ...((next.hints as Record<string, { name: string; text: string }>) || {}) };
      hints[action.playerId] = { name: player?.name || 'لاعب', text: hint };
      next.hints = hints;
      next.submittedBy = Object.keys(hints);

      const connected = players.filter((p) => p.connected);
      const allDone = connected.every((p) => Boolean(hints[p.uid]));
      return { publicState: next, advancePhaseNow: allDone };
    }

    if (action.phaseId === 'vote_guess') {
      if (action.type === 'submit_vote') {
        const targetId = String(action.payload.targetId || '');
        if (!targetId || targetId === action.playerId) return { publicState: next };
        const votes = { ...((next.votes as Record<string, string>) || {}) };
        votes[action.playerId] = targetId;
        next.votes = votes;
      } else if (action.type === 'submit_spy_guess') {
        next.spyGuess = String(action.payload.word || '').trim();
        next.spyGuessBy = action.playerId;
      }

      const votes = (next.votes as Record<string, string>) || {};
      const connected = players.filter((p) => p.connected);
      const hasSpyGuess = Boolean(next.spyGuess);
      const nonSpyAnswered = connected.filter((p) => p.uid !== next.spyGuessBy).every((p) => Boolean(votes[p.uid]));
      return { publicState: next, advancePhaseNow: hasSpyGuess && nonSpyAnswered };
    }

    return { publicState: next };
  },

  async onPhaseEnd({ players, phaseId, publicState, secretsCache }) {
    const next = { ...publicState };
    if (phaseId === 'hints') {
      return {
        publicState: next,
        hostComment: 'انتهت التلميحات! حان وقت كشف الجاسوس… وتخمينه الحاسم!',
      };
    }

    const spyUid = Object.keys(secretsCache).find((uid) => Boolean(secretsCache[uid]?.extra?.isSpy)) || '';
    const spyPlayer = players.find((p) => p.uid === spyUid);
    const secretWord = String(Object.values(secretsCache)[0]?.extra?.secretWord || '');
    const spyGuess = String(next.spyGuess || '');
    const spyGuessedCorrectly = Boolean(secretWord && spyGuess === secretWord);

    const votes = (next.votes as Record<string, string>) || {};
    const tally: Record<string, number> = {};
    for (const target of Object.values(votes)) {
      tally[target] = (tally[target] || 0) + 1;
    }
    const maxVotes = Math.max(0, ...Object.values(tally));
    const spyCaught = maxVotes > 0 && tally[spyUid] === maxVotes;

    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const maxPts = Math.max(0, ...Object.values(scoreDeltas));
    const winnerIds = Object.entries(scoreDeltas)
      .filter(([, pts]) => pts > 0 && pts === maxPts)
      .map(([uid]) => uid);

    let headline = '';
    if (spyGuessedCorrectly) {
      headline = `الجاسوس ${spyPlayer?.name || ''} خمن الكلمة "${secretWord}" وفاز!`;
    } else if (spyCaught) {
      headline = `تم القبض على الجاسوس ${spyPlayer?.name || ''}!`;
    } else {
      headline = `أفلت الجاسوس ${spyPlayer?.name || ''} من التصويت!`;
    }

    return {
      publicState: next,
      finishGame: true,
      hostComment: headline,
      memoryEntry: headline,
      roundResults: {
        headline,
        summary: `الكلمة السرية كانت "${secretWord}". تخمين الجاسوس: "${spyGuess || 'لم يخمن'}".`,
        revealInfo: `الجاسوس السري: ${spyPlayer?.name || ''}`,
        winnerIds,
        scoreDeltas,
      },
    };
  },

  scoring({ players, publicState, secretsCache }) {
    const deltas: Record<string, number> = {};
    for (const p of players) deltas[p.uid] = 0;

    const spyUid = Object.keys(secretsCache).find((uid) => Boolean(secretsCache[uid]?.extra?.isSpy)) || '';
    const secretWord = String(Object.values(secretsCache)[0]?.extra?.secretWord || '');
    const spyGuess = String(publicState.spyGuess || '');
    const spyGuessedRight = Boolean(secretWord && spyGuess === secretWord);

    const votes = (publicState.votes as Record<string, string>) || {};
    const tally: Record<string, number> = {};
    for (const target of Object.values(votes)) {
      tally[target] = (tally[target] || 0) + 1;
    }
    const maxVotes = Math.max(0, ...Object.values(tally));
    const spyCaught = maxVotes > 0 && tally[spyUid] === maxVotes;

    if (spyGuessedRight || !spyCaught) {
      if (spyUid) deltas[spyUid] = spyGuessedRight ? 180 : 140;
      for (const p of players) {
        if (p.uid !== spyUid && votes[p.uid] === spyUid) {
          deltas[p.uid] += 40;
        }
      }
    } else {
      for (const p of players) {
        if (p.uid !== spyUid) {
          deltas[p.uid] += votes[p.uid] === spyUid ? 120 : 60;
        }
      }
    }

    return deltas;
  },
};
