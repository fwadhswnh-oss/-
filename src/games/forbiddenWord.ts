import type { GameModule } from '../engine/types';

function normalizeArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim()
    .toLowerCase();
}

function containsForbidden(answer: string, word: string): boolean {
  const normAnswer = normalizeArabic(answer);
  const normWord = normalizeArabic(word);
  if (!normAnswer || !normWord) return false;
  const tokens = normAnswer.split(/[\s،,.!?؟؛:]+/).filter(Boolean);
  return tokens.includes(normWord) || normAnswer.includes(normWord);
}

export const forbiddenWordGame: GameModule = {
  id: 'forbiddenWord',
  name: 'مصيدة الكلمة الممنوعة',
  tagline: 'كلمة عادية ممنوعة عليك سراً… والمقدّم يستدرجك لتنطقها!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'لكل لاعب كلمة يومية سرية ممنوعة عليه. يطرح المقدّم سؤالين فخّين في جولتين سريعتين؛ أجب بذكاء وتجنّب كلمتك الممنوعة وإلا وقعت في المصيدة!',
  accentColor: '#F43F5E',
  accentBg: 'bg-rose-500/15',
  accentBorder: 'border-rose-500/35',
  iconName: 'ShieldAlert',
  estimatedMinutes: '3–4 دقائق',
  phases: [
    {
      id: 'trap_1',
      title: 'الفخ الأول',
      instruction: 'أجب عن سؤال المقدّم دون أن تكتب أو تنطق كلمتك السرية الممنوعة!',
      durationSec: 40,
      kind: 'input',
    },
    {
      id: 'trap_2',
      title: 'الفخ الثاني السريع',
      instruction: 'الضغط يشتد! أجب عن السؤال الثاني دون الوقوع في الكلمة الممنوعة.',
      durationSec: 35,
      kind: 'input',
    },
  ],
  aiPrompts: {
    setup: 'forbidden_setup',
  },

  async init({ room, players, generateAI }) {
    const setup = await generateAI<{
      forbiddenWords: string[];
      baitQuestion1: string;
      baitQuestion2: string;
    }>('forbidden_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      playerCount: players.length,
      roundMemory: room.roundMemory || [],
    });

    const secretsByPlayer: Record<
      string,
      {
        playerId: string;
        roundNumber: number;
        role: string;
        secretText: string;
        forbiddenWord: string;
      }
    > = {};

    players.forEach((p, idx) => {
      const word = setup.forbiddenWords[idx % setup.forbiddenWords.length] || 'والله';
      secretsByPlayer[p.uid] = {
        playerId: p.uid,
        roundNumber: room.roundNumber,
        role: 'ناجٍ محتمل',
        forbiddenWord: word,
        secretText: `احذر! الكلمة الممنوعة عليك هي: "${word}". إياك أن تكتبها أو تنطقها!`,
      };
    });

    return {
      publicState: {
        baitQuestion1: setup.baitQuestion1,
        baitQuestion2: setup.baitQuestion2,
        trappedPlayers: [],
        answersRound1: {},
        answersRound2: {},
        submittedBy: [],
      },
      secretsByPlayer,
      hostComment: `انتبهوا لكلماتكم! الفخ الأول جاهز: "${setup.baitQuestion1}"`,
      memoryEntry: `مصيدة الكلمة الممنوعة`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };
    const text = String(action.payload.text || '').trim().slice(0, 220);
    if (!text) return { publicState: next };

    const trapped = new Set<string>((next.trappedPlayers as string[]) || []);
    if (trapped.has(action.playerId)) return { publicState: next };

    const clientTripped = Boolean(action.payload.tripped);
    const player = players.find((p) => p.uid === action.playerId);

    if (action.phaseId === 'trap_1' && action.type === 'submit_trap_answer') {
      const answers1 = {
        ...((next.answersRound1 as Record<string, { name: string; text: string; tripped: boolean }>) || {}),
      };
      answers1[action.playerId] = {
        name: player?.name || 'لاعب',
        text,
        tripped: clientTripped,
      };
      if (clientTripped) trapped.add(action.playerId);
      next.answersRound1 = answers1;
      next.trappedPlayers = Array.from(trapped);
      next.submittedBy = Object.keys(answers1);

      const connected = players.filter((p) => p.connected);
      const allDone = connected.every((p) => Boolean(answers1[p.uid]));
      return {
        publicState: next,
        advancePhaseNow: allDone,
        momentText: clientTripped ? `💥 ${player?.name || ''} وقع في مصيدة الكلمة الممنوعة!` : undefined,
      };
    }

    if (action.phaseId === 'trap_2' && action.type === 'submit_trap_answer') {
      const answers2 = {
        ...((next.answersRound2 as Record<string, { name: string; text: string; tripped: boolean }>) || {}),
      };
      answers2[action.playerId] = {
        name: player?.name || 'لاعب',
        text,
        tripped: clientTripped,
      };
      if (clientTripped) trapped.add(action.playerId);
      next.answersRound2 = answers2;
      next.trappedPlayers = Array.from(trapped);
      next.submittedBy = Object.keys(answers2);

      const eligible = players.filter((p) => p.connected && !trapped.has(p.uid));
      const allDone = eligible.every((p) => Boolean(answers2[p.uid]));
      return {
        publicState: next,
        advancePhaseNow: allDone,
        momentText: clientTripped ? `💥 ${player?.name || ''} سقط في الفخ الثاني!` : undefined,
      };
    }

    return { publicState: next };
  },

  async onPhaseEnd({ players, phaseId, publicState, secretsCache }) {
    const next = { ...publicState };
    const trapped = new Set<string>((next.trappedPlayers as string[]) || []);

    // Host-side authoritative verification against secretsCache
    const targetMap =
      phaseId === 'trap_1'
        ? ((next.answersRound1 as Record<string, { name: string; text: string; tripped: boolean }>) || {})
        : ((next.answersRound2 as Record<string, { name: string; text: string; tripped: boolean }>) || {});

    for (const [uid, ans] of Object.entries(targetMap)) {
      const forbidden = secretsCache[uid]?.forbiddenWord || '';
      if (forbidden && containsForbidden(ans.text, forbidden)) {
        ans.tripped = true;
        trapped.add(uid);
      }
    }
    next.trappedPlayers = Array.from(trapped);

    if (phaseId === 'trap_1') {
      next.submittedBy = [];
      return {
        publicState: next,
        hostComment: `الفخ الثاني! ${String(next.baitQuestion2 || '')}`,
      };
    }

    // End of game
    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const survivors = players.filter((p) => !trapped.has(p.uid));
    const winnerIds = survivors.map((p) => p.uid);

    const revealedWords = players
      .map((p) => `${p.name}: "${secretsCache[p.uid]?.forbiddenWord || ''}"`)
      .join(' · ');

    const headline =
      survivors.length > 0
        ? `نجا ${survivors.map((s) => s.name).join(' و ')} من المصيدة!`
        : 'طاحت المصيدة على الجميع بلا استثناء!';

    return {
      publicState: next,
      finishGame: true,
      hostComment: headline,
      memoryEntry: headline,
      roundResults: {
        headline,
        summary: `الكلمات الممنوعة كانت: ${revealedWords}`,
        revealInfo:
          trapped.size > 0
            ? `ضحايا المصيدة: ${players
                .filter((p) => trapped.has(p.uid))
                .map((p) => p.name)
                .join('، ')}`
            : 'لم يقع أي لاعب في الفخ!',
        winnerIds,
        scoreDeltas,
      },
    };
  },

  scoring({ players, publicState }) {
    const deltas: Record<string, number> = {};
    const trapped = new Set<string>((publicState.trappedPlayers as string[]) || []);
    const a1 = (publicState.answersRound1 as Record<string, unknown>) || {};
    const a2 = (publicState.answersRound2 as Record<string, unknown>) || {};

    for (const p of players) {
      if (trapped.has(p.uid)) {
        deltas[p.uid] = 20;
      } else if (a1[p.uid] || a2[p.uid]) {
        deltas[p.uid] = 150;
      } else {
        deltas[p.uid] = 60;
      }
    }
    return deltas;
  },
};
