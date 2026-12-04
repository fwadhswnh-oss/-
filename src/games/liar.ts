import type { GameModule } from '../engine/types';

export const liarGame: GameModule = {
  id: 'liar',
  name: 'من الكاذب؟',
  tagline: 'راوٍ واحد يروي قصة، والذكاء الاصطناعي يقيس نسبة الشك للمرح!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'يُختار لاعب واحد ليروي قصة حول موضوع مفاجئ (إما حقيقية أو مختلقة سراً). يحلل المقدّم كلامه ونسبة تردده ترفيهياً، ثم يصوّت الجميع: صادق أم كاذب؟',
  accentColor: '#F59E0B',
  accentBg: 'bg-amber-500/15',
  accentBorder: 'border-amber-500/35',
  iconName: 'Drama',
  estimatedMinutes: '3–5 دقائق',
  phases: [
    {
      id: 'story',
      title: 'وقت الرواية',
      instruction: 'الراوي يكتب أو يتحدث بقصته الآن — والبقية يراقبون التفاصيل.',
      durationSec: 50,
      kind: 'input',
    },
    {
      id: 'vote',
      title: 'كشف الشك والتصويت',
      instruction: 'شاهد تحليل المقدّم الترفيهي، ثم صوّت: هل الراوي صادق أم كاذب؟',
      durationSec: 25,
      kind: 'vote',
    },
  ],
  aiPrompts: {
    setup: 'liar_setup',
    analyze: 'liar_analyze',
  },

  async init({ room, players, generateAI }) {
    const setup = await generateAI<{ topic: string; hostIntro: string }>('liar_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      playerCount: players.length,
      roundMemory: room.roundMemory || [],
    });

    const connectedPlayers = players.filter((p) => p.connected);
    const pool = connectedPlayers.length > 0 ? connectedPlayers : players;
    const storyteller = pool[Math.floor(Math.random() * pool.length)];
    const isLying = Math.random() < 0.5;

    const secretsByPlayer: Record<
      string,
      { playerId: string; roundNumber: number; role: string; secretText: string; extra?: Record<string, unknown> }
    > = {};

    for (const p of players) {
      if (p.uid === storyteller.uid) {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: isLying ? 'كاذب' : 'صادق',
          secretText: isLying
            ? 'مهمتك السرية: اختلق قصة غير حقيقية ومقنعة عن الموضوع وأقنع أصدقاءك أنها وقعت فعلاً!'
            : 'مهمتك السرية: اروِ قصة حقيقية أو صادقة قدر الإمكان عن الموضوع واجعلهم يصدقونك!',
          extra: { isStoryteller: true, isLying },
        };
      } else {
        secretsByPlayer[p.uid] = {
          playerId: p.uid,
          roundNumber: room.roundNumber,
          role: 'محقق',
          secretText: `راقب رواية "${storyteller.name}" جيداً لتعرف إن كان يختلق التفاصيل أم يروي الحقيقة.`,
          extra: { isStoryteller: false },
        };
      }
    }

    return {
      publicState: {
        topic: setup.topic,
        storytellerId: storyteller.uid,
        storytellerName: storyteller.name,
        storyText: '',
        hesitationCount: 0,
        storyDurationSec: 0,
        aiAnalysis: null,
        votes: {},
        submittedBy: [],
      },
      secretsByPlayer,
      hostComment: setup.hostIntro,
      memoryEntry: `لعبة من الكاذب: ${storyteller.name} روى عن "${setup.topic}"`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };
    const storytellerId = String(next.storytellerId || '');

    if (action.phaseId === 'story' && action.type === 'submit_story') {
      if (action.playerId !== storytellerId) return { publicState: next };
      const text = String(action.payload.text || '').trim().slice(0, 600);
      if (!text) return { publicState: next };
      next.storyText = text;
      next.hesitationCount = Number(action.payload.hesitationCount || 0);
      next.storyDurationSec = Number(action.payload.durationSec || 20);
      next.submittedBy = [action.playerId];
      return {
        publicState: next,
        advancePhaseNow: true,
        momentText: `${String(next.storytellerName || 'الراوي')}: "${text.slice(0, 140)}"`,
      };
    }

    if (action.phaseId === 'vote' && action.type === 'submit_vote') {
      if (action.playerId === storytellerId) return { publicState: next };
      const choice = action.payload.choice === 'lie' ? 'lie' : 'truth';
      const votes = { ...((next.votes as Record<string, string>) || {}) };
      votes[action.playerId] = choice;
      next.votes = votes;

      const eligibleVoters = players.filter((p) => p.connected && p.uid !== storytellerId);
      const allVoted = eligibleVoters.every((p) => Boolean(votes[p.uid]));
      return { publicState: next, advancePhaseNow: allVoted };
    }

    return { publicState: next };
  },

  async onPhaseEnd({ room, players, phaseId, publicState, secretsCache, generateAI }) {
    const next = { ...publicState };

    if (phaseId === 'story') {
      const storyText = String(next.storyText || '').trim() || 'لم يتمكن الراوي من إكمال قصته في الوقت المحدد!';
      next.storyText = storyText;
      const aiAnalysis = await generateAI<{
        suspicionPercent: number;
        verdictLine: string;
        clueHighlight: string;
      }>('liar_analyze', {
        dialect: room.dialect,
        familyMode: room.familyMode,
        storyText,
        hesitationCount: Number(next.hesitationCount || 0),
        durationSec: Number(next.storyDurationSec || 20),
      });
      next.aiAnalysis = aiAnalysis;
      return {
        publicState: next,
        hostComment: aiAnalysis.verdictLine,
      };
    }

    // End of vote phase -> finalize round
    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const storytellerId = String(next.storytellerId || '');
    const tellerSecret = secretsCache[storytellerId];
    const wasLying = Boolean(tellerSecret?.extra?.isLying);

    const maxScore = Math.max(0, ...Object.values(scoreDeltas));
    const winnerIds = Object.entries(scoreDeltas)
      .filter(([, pts]) => pts > 0 && pts === maxScore)
      .map(([uid]) => uid);

    const headline = wasLying ? 'الراوي كان يختلق القصة!' : 'الراوي كان صادقاً تماماً!';
    const summary = `نسبة الشك الترفيهية كانت ${String((next.aiAnalysis as { suspicionPercent?: number })?.suspicionPercent ?? 50)}% — والحقيقة أن ${String(next.storytellerName || '')} كان ${wasLying ? 'كاذباً بارعاً' : 'صادقاً'}.`;

    return {
      publicState: next,
      finishGame: true,
      hostComment: summary,
      memoryEntry: headline,
      roundResults: {
        headline,
        summary,
        revealInfo: `دور ${String(next.storytellerName || '')}: ${wasLying ? 'كاذب 🎭' : 'صادق ✅'}`,
        winnerIds,
        scoreDeltas,
      },
    };
  },

  scoring({ players, publicState, secretsCache }) {
    const deltas: Record<string, number> = {};
    for (const p of players) deltas[p.uid] = 0;

    const storytellerId = String(publicState.storytellerId || '');
    const tellerSecret = secretsCache[storytellerId];
    const wasLying = Boolean(tellerSecret?.extra?.isLying);
    const expectedVote = wasLying ? 'lie' : 'truth';
    const votes = (publicState.votes as Record<string, string>) || {};

    let fooledCount = 0;
    for (const p of players) {
      if (p.uid === storytellerId) continue;
      if (votes[p.uid] === expectedVote) {
        deltas[p.uid] += 100;
      } else if (votes[p.uid]) {
        fooledCount += 1;
      }
    }

    deltas[storytellerId] = (deltas[storytellerId] || 0) + fooledCount * 60 + 20;
    return deltas;
  },
};
