import type { GameModule } from '../engine/types';

const COURT_ROLES = [
  { role: 'المتهم الرئيسي', tip: 'أنكر التهمة أو برّرها بأطرف حجة منطقية!' },
  { role: 'محامي الدفاع', tip: 'دافع عن المتهم مهما كانت الأدلة ضده!' },
  { role: 'المدعي العام', tip: 'أقنع القاضي بأن هذه أخطر جريمة في تاريخ المجلس!' },
  { role: 'شاهد عيان مرتبك', tip: 'اروِ شهادة مضحكة تزيد القضية تعقيداً!' },
  { role: 'خبير الأدلة الجنائية', tip: 'اخترع دليلاً علمياً مضحكاً يحسم القضية!' },
];

export const comedyTrialGame: GameModule = {
  id: 'comedyTrial',
  name: 'المحاكمة الكوميدية',
  tagline: 'قضية عبثية وأدوار متعارضة، والقاضي الذكي يحكم لمن أقنع أكثر!',
  minPlayers: 3,
  maxPlayers: 10,
  rules15s:
    'تفتح المحكمة لقضية كوميدية غريبة ويأخذ كل لاعب دوراً (متهم، محامٍ، مدعٍ، شاهد). قدّم مرافعتك في دقيقة، والقاضي AI يصدر الحكم النهائي والعقوبة الطريفة!',
  accentColor: '#A855F7',
  accentBg: 'bg-purple-500/15',
  accentBorder: 'border-purple-500/35',
  iconName: 'Gavel',
  estimatedMinutes: '3–5 دقائق',
  phases: [
    {
      id: 'pleadings',
      title: 'جلسة المرافعات',
      instruction: 'تقمّص دورك واكتب (أو انطق) مرافعتك المقنعة أمام القاضي!',
      durationSec: 60,
      kind: 'input',
    },
  ],
  aiPrompts: {
    setup: 'trial_setup',
    verdict: 'trial_verdict',
  },

  async init({ room, players, generateAI }) {
    const setup = await generateAI<{
      caseTitle: string;
      caseDetails: string;
      hostOpening: string;
    }>('trial_setup', {
      dialect: room.dialect,
      familyMode: room.familyMode,
      roundMemory: room.roundMemory || [],
    });

    const shuffledPlayers = [...players].sort(() => Math.random() - 0.5);
    const rolesPublic: Record<string, string> = {};
    const secretsByPlayer: Record<
      string,
      { playerId: string; roundNumber: number; role: string; secretText: string }
    > = {};

    shuffledPlayers.forEach((p, idx) => {
      const assigned = COURT_ROLES[idx % COURT_ROLES.length];
      rolesPublic[p.uid] = assigned.role;
      secretsByPlayer[p.uid] = {
        playerId: p.uid,
        roundNumber: room.roundNumber,
        role: assigned.role,
        secretText: `دورك في المحكمة: ${assigned.role} — ${assigned.tip}`,
      };
    });

    return {
      publicState: {
        caseTitle: setup.caseTitle,
        caseDetails: setup.caseDetails,
        rolesByPlayer: rolesPublic,
        pleas: {},
        submittedBy: [],
      },
      secretsByPlayer,
      hostComment: setup.hostOpening,
      memoryEntry: `المحاكمة الكوميدية: ${setup.caseTitle}`,
    };
  },

  async onPlayerAction({ action, players, publicState }) {
    const next = { ...publicState };
    if (action.phaseId === 'pleadings' && action.type === 'submit_plea') {
      const pleaText = String(action.payload.text || '').trim().slice(0, 350);
      if (!pleaText) return { publicState: next };

      const roles = (next.rolesByPlayer as Record<string, string>) || {};
      const player = players.find((p) => p.uid === action.playerId);
      const pleas = {
        ...((next.pleas as Record<string, { playerId: string; name: string; role: string; text: string }>) || {}),
      };
      pleas[action.playerId] = {
        playerId: action.playerId,
        name: player?.name || 'لاعب',
        role: roles[action.playerId] || 'شاهد',
        text: pleaText,
      };

      next.pleas = pleas;
      next.submittedBy = Object.keys(pleas);

      const connected = players.filter((p) => p.connected);
      const allDone = connected.every((p) => Boolean(pleas[p.uid]));
      return {
        publicState: next,
        advancePhaseNow: allDone,
        momentText: `${player?.name || 'مترافع'} (${roles[action.playerId] || ''}): "${pleaText.slice(0, 120)}"`,
      };
    }
    return { publicState: next };
  },

  async onPhaseEnd({ room, players, publicState, secretsCache, generateAI }) {
    const next = { ...publicState };
    const pleasMap =
      (next.pleas as Record<string, { playerId: string; name: string; role: string; text: string }>) || {};
    const pleasList = Object.values(pleasMap);

    let verdict: {
      winnerPlayerId: string;
      runnerUpPlayerId: string;
      verdictSpeech: string;
      funnySentence: string;
    };

    if (pleasList.length === 0) {
      const fallbackWinner = players[0]?.uid || '';
      verdict = {
        winnerPlayerId: fallbackWinner,
        runnerUpPlayerId: players[1]?.uid || fallbackWinner,
        verdictSpeech: 'رفض الجميع الترافع، فحكمت المحكمة بالبراءة المؤقتة بسبب الصمت المريب!',
        funnySentence: 'على الجميع تحضير الشاي في الجولة القادمة.',
      };
    } else {
      verdict = await generateAI('trial_verdict', {
        dialect: room.dialect,
        familyMode: room.familyMode,
        caseTitle: next.caseTitle,
        caseDetails: next.caseDetails,
        pleas: pleasList,
      });
    }

    const validIds = new Set(players.map((p) => p.uid));
    if (!validIds.has(verdict.winnerPlayerId)) {
      verdict.winnerPlayerId = pleasList[0]?.playerId || players[0]?.uid || '';
    }
    if (!validIds.has(verdict.runnerUpPlayerId)) {
      verdict.runnerUpPlayerId =
        pleasList.find((p) => p.playerId !== verdict.winnerPlayerId)?.playerId || '';
    }

    next.verdict = verdict;
    const scoreDeltas = this.scoring({ players, publicState: next, secretsCache });
    const winnerName = players.find((p) => p.uid === verdict.winnerPlayerId)?.name || '';

    return {
      publicState: next,
      finishGame: true,
      hostComment: verdict.verdictSpeech,
      memoryEntry: `حكم القاضي بفوز ${winnerName}`,
      roundResults: {
        headline: `حكمت المحكمة لصالح ${winnerName}!`,
        summary: verdict.verdictSpeech,
        revealInfo: `العقوبة الكوميدية: ${verdict.funnySentence}`,
        winnerIds: [verdict.winnerPlayerId],
        scoreDeltas,
      },
    };
  },

  scoring({ players, publicState }) {
    const deltas: Record<string, number> = {};
    const verdict = (publicState.verdict as { winnerPlayerId?: string; runnerUpPlayerId?: string }) || {};
    const pleas = (publicState.pleas as Record<string, unknown>) || {};

    for (const p of players) {
      if (p.uid === verdict.winnerPlayerId) {
        deltas[p.uid] = 160;
      } else if (p.uid === verdict.runnerUpPlayerId) {
        deltas[p.uid] = 90;
      } else if (pleas[p.uid]) {
        deltas[p.uid] = 40;
      } else {
        deltas[p.uid] = 0;
      }
    }
    return deltas;
  },
};
