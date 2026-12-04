import { useCallback, useEffect, useRef, useState } from 'react';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { soundFx } from '../lib/audio';
import { callAI } from './aiClient';
import { getGameModule } from './registry';
import type {
  DialectId,
  GameId,
  MomentHighlight,
  Player,
  PlayerAction,
  PlayerSecret,
  RoomDoc,
  RoomMode,
} from './types';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useRoomEngine(user: User | null) {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [mySecret, setMySecret] = useState<PlayerSecret | null>(null);
  const [moments, setMoments] = useState<MomentHighlight[]>([]);
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Host-only round secrets cache (persisted in sessionStorage for refresh resilience)
  const secretsCacheRef = useRef<Record<string, Omit<PlayerSecret, 'updatedAt'>>>({});
  const processedActionsRef = useRef<Set<string>>(new Set());
  const phaseLockRef = useRef<boolean>(false);

  const isHost = Boolean(user && room && room.hostId === user.uid);
  const currentGame = getGameModule(room?.gameId);
  const currentPhase =
    currentGame && room?.phaseId
      ? currentGame.phases.find((p) => p.id === room.phaseId) ?? null
      : null;

  // Persist / restore host secrets cache
  const saveHostSecretsCache = useCallback(
    (code: string, roundNum: number, secrets: Record<string, Omit<PlayerSecret, 'updatedAt'>>) => {
      secretsCacheRef.current = secrets;
      try {
        sessionStorage.setItem(`ghurfa_secrets_${code}_${roundNum}`, JSON.stringify(secrets));
      } catch {
        // ignore storage quota
      }
    },
    [],
  );

  const getHostSecretsCache = useCallback((code: string, roundNum: number) => {
    if (Object.keys(secretsCacheRef.current).length > 0) {
      return secretsCacheRef.current;
    }
    try {
      const raw = sessionStorage.getItem(`ghurfa_secrets_${code}_${roundNum}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Omit<PlayerSecret, 'updatedAt'>>;
        secretsCacheRef.current = parsed;
        return parsed;
      }
    } catch {
      // ignore
    }
    return secretsCacheRef.current;
  }, []);

  // Create a new room
  const createRoom = useCallback(
    async (playerName: string, avatar: string): Promise<string> => {
      if (!user) throw new Error('يجب تسجيل الدخول أولاً.');
      let code = generateRoomCode();
      for (let i = 0; i < 5; i++) {
        const snap = await getDoc(doc(db, 'rooms', code));
        if (!snap.exists()) break;
        code = generateRoomCode();
      }

      const now = new Date().toISOString();
      const roomPayload: RoomDoc = {
        code,
        hostId: user.uid,
        status: 'lobby',
        roundNumber: 0,
        dialect: 'khaliji',
        mode: 'friends',
        familyMode: false,
        hostComment: 'أهلاً بالجميع في الغرفة! اختاروا لعبتكم الأولى لنبدأ الضحك.',
        roundMemory: [],
        memberIds: [user.uid],
        createdAt: now,
        updatedAt: now,
      };

      const playerPayload: Player = {
        uid: user.uid,
        name: playerName.trim().slice(0, 32),
        avatar: avatar.slice(0, 16),
        score: 0,
        isHost: true,
        connected: true,
        roomCode: code,
        joinedAt: now,
        lastSeenAt: now,
      };

      try {
        await setDoc(doc(db, 'rooms', code), roomPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${code}`);
      }

      try {
        await setDoc(doc(db, 'rooms', code, 'players', user.uid), playerPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${code}/players/${user.uid}`);
      }

      setRoomCode(code);
      return code;
    },
    [user],
  );

  // Join existing room
  const joinRoom = useCallback(
    async (rawCode: string, playerName: string, avatar: string): Promise<string> => {
      if (!user) throw new Error('يجب تسجيل الدخول أولاً.');
      const code = rawCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(code)) {
        throw new Error('كود الغرفة يجب أن يتكون من 4 حروف أو أرقام.');
      }

      let roomSnap;
      try {
        roomSnap = await getDoc(doc(db, 'rooms', code));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
      }

      if (!roomSnap.exists()) {
        throw new Error('لم يتم العثور على غرفة بهذا الكود.');
      }

      const existingPlayersSnap = await getDocs(
        query(collection(db, 'rooms', code, 'players'), where('roomCode', '==', code)),
      );
      const alreadyJoined = existingPlayersSnap.docs.some((d) => d.id === user.uid);
      if (!alreadyJoined && existingPlayersSnap.size >= 10) {
        throw new Error('الغرفة ممتلئة (الحد الأقصى 10 لاعبين).');
      }

      const roomData = roomSnap.data() as RoomDoc;
      const now = new Date().toISOString();
      const playerRef = doc(db, 'rooms', code, 'players', user.uid);

      if (alreadyJoined) {
        try {
          await updateDoc(playerRef, {
            name: playerName.trim().slice(0, 32),
            avatar: avatar.slice(0, 16),
            connected: true,
            lastSeenAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}/players/${user.uid}`);
        }
      } else {
        const playerPayload: Player = {
          uid: user.uid,
          name: playerName.trim().slice(0, 32),
          avatar: avatar.slice(0, 16),
          score: 0,
          isHost: roomData.hostId === user.uid,
          connected: true,
          roomCode: code,
          joinedAt: now,
          lastSeenAt: now,
        };
        try {
          await setDoc(playerRef, playerPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${code}/players/${user.uid}`);
        }
      }

      try {
        await updateDoc(doc(db, 'rooms', code), {
          memberIds: arrayUnion(user.uid),
          updatedAt: now,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
      }

      setRoomCode(code);
      return code;
    },
    [user],
  );

  // Leave room
  const leaveRoom = useCallback(async () => {
    if (user && roomCode) {
      try {
        await updateDoc(doc(db, 'rooms', roomCode, 'players', user.uid), {
          connected: false,
          lastSeenAt: new Date().toISOString(),
        });
      } catch {
        // ignore on exit
      }
    }
    setRoomCode(null);
    setRoom(null);
    setPlayers([]);
    setMySecret(null);
    setMoments([]);
    processedActionsRef.current.clear();
  }, [user, roomCode]);

  // Real-time listeners for Room, Players, Own Secret, Moments
  useEffect(() => {
    if (!user || !roomCode) return;

    const unsubRoom = onSnapshot(
      doc(db, 'rooms', roomCode),
      (snap) => {
        if (snap.exists()) {
          setRoom(snap.data() as RoomDoc);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}`),
    );

    const unsubPlayers = onSnapshot(
      query(collection(db, 'rooms', roomCode, 'players'), where('roomCode', '==', roomCode)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Player);
        list.sort((a, b) => (a.joinedAt > b.joinedAt ? 1 : -1));
        setPlayers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomCode}/players`),
    );

    const unsubSecret = onSnapshot(
      doc(db, 'rooms', roomCode, 'secrets', user.uid),
      (snap) => {
        if (snap.exists()) {
          setMySecret(snap.data() as PlayerSecret);
        } else {
          setMySecret(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/secrets/${user.uid}`),
    );

    const unsubMoments = onSnapshot(
      query(collection(db, 'rooms', roomCode, 'moments'), where('roomCode', '==', roomCode)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MomentHighlight);
        list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        setMoments(list.slice(0, 20));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomCode}/moments`),
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubSecret();
      unsubMoments();
    };
  }, [user, roomCode]);

  // Countdown tick synced to Host's phaseEndsAt
  useEffect(() => {
    if (!room?.phaseEndsAt || (room.status !== 'rules' && room.status !== 'playing')) {
      setSecondsLeft(0);
      return;
    }

    const updateTick = () => {
      const diff = Math.max(0, Math.ceil((room.phaseEndsAt! - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTick();
    const id = setInterval(updateTick, 500);
    return () => clearInterval(id);
  }, [room?.phaseEndsAt, room?.status]);

  // Advance phase or conclude round (Host only)
  const advancePhase = useCallback(async () => {
    if (!isHost || !room || !roomCode || !currentGame || phaseLockRef.current) return;
    phaseLockRef.current = true;

    try {
      const now = new Date().toISOString();
      if (room.status === 'rules') {
        const firstPhase = currentGame.phases[0];
        soundFx.phaseStart();
        await updateDoc(doc(db, 'rooms', roomCode), {
          status: 'playing',
          phaseIndex: 0,
          phaseId: firstPhase.id,
          phaseEndsAt: Date.now() + firstPhase.durationSec * 1000,
          updatedAt: now,
        });
        return;
      }

      if (room.status === 'playing' && room.phaseId) {
        setIsAiBusy(true);
        const secretsCache = getHostSecretsCache(roomCode, room.roundNumber);
        const phaseEndRes = await currentGame.onPhaseEnd({
          room,
          players,
          phaseId: room.phaseId,
          publicState: room.publicState || {},
          secretsCache,
          generateAI: (type, ctx = {}) =>
            callAI(type, {
              dialect: room.dialect,
              familyMode: room.familyMode,
              roundMemory: room.roundMemory || [],
              ...ctx,
            }),
        });

        const nextMemory = [...(room.roundMemory || [])];
        if (phaseEndRes.memoryEntry) {
          nextMemory.push(phaseEndRes.memoryEntry);
        }
        const boundedMemory = nextMemory.slice(-10);

        const nextPhaseIdx = (room.phaseIndex ?? 0) + 1;
        if (phaseEndRes.finishGame || nextPhaseIdx >= currentGame.phases.length) {
          // Finalize game -> update player scores and move to results
          const results = phaseEndRes.roundResults;
          if (results) {
            const batch = writeBatch(db);
            for (const p of players) {
              const delta = results.scoreDeltas[p.uid] || 0;
              if (delta > 0) {
                batch.update(doc(db, 'rooms', roomCode, 'players', p.uid), {
                  score: p.score + delta,
                  lastSeenAt: now,
                });
              }
            }
            await batch.commit();
          }

          soundFx.victory();
          await updateDoc(doc(db, 'rooms', roomCode), {
            status: 'results',
            publicState: phaseEndRes.publicState,
            hostComment: phaseEndRes.hostComment || room.hostComment || '',
            roundResults: results || {
              headline: 'انتهت الجولة!',
              summary: 'تجهزوا للجولة التالية!',
              winnerIds: [],
              scoreDeltas: {},
            },
            roundMemory: boundedMemory,
            updatedAt: now,
          });
        } else {
          const nextPhase = currentGame.phases[nextPhaseIdx];
          soundFx.phaseStart();
          await updateDoc(doc(db, 'rooms', roomCode), {
            phaseIndex: nextPhaseIdx,
            phaseId: nextPhase.id,
            phaseEndsAt: Date.now() + nextPhase.durationSec * 1000,
            publicState: phaseEndRes.publicState,
            hostComment: phaseEndRes.hostComment || room.hostComment || '',
            roundMemory: boundedMemory,
            updatedAt: now,
          });
        }
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'حدث خطأ أثناء الانتقال للمرحلة التالية.');
    } finally {
      setIsAiBusy(false);
      phaseLockRef.current = false;
    }
  }, [isHost, room, roomCode, currentGame, players, getHostSecretsCache]);

  // Host timer watcher
  useEffect(() => {
    if (!isHost || !room?.phaseEndsAt) return;
    if (room.status !== 'rules' && room.status !== 'playing') return;

    const msLeft = room.phaseEndsAt - Date.now();
    if (msLeft <= 0) {
      advancePhase();
      return;
    }
    const timer = setTimeout(() => {
      advancePhase();
    }, msLeft + 150);

    return () => clearTimeout(timer);
  }, [isHost, room?.phaseEndsAt, room?.status, room?.phaseId, advancePhase]);

  // Host listener for player actions
  useEffect(() => {
    if (!isHost || !user || !roomCode || !room || room.status !== 'playing' || !currentGame) {
      return;
    }

    const q = query(collection(db, 'rooms', roomCode, 'actions'), where('hostId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      async (snap) => {
        const pending = snap.docs
          .map((d) => d.data() as PlayerAction)
          .filter(
            (a) =>
              a.roundNumber === room.roundNumber &&
              a.phaseId === room.phaseId &&
              !processedActionsRef.current.has(a.actionId),
          );

        if (pending.length === 0) return;

        let workingState = { ...(room.publicState || {}) };
        let shouldAdvance = false;
        let momentToSave: { authorId: string; text: string } | null = null;
        let hostCommentUpdate: string | undefined;

        for (const action of pending) {
          processedActionsRef.current.add(action.actionId);
          const res = await currentGame.onPlayerAction({
            room,
            players,
            action,
            publicState: workingState,
          });
          workingState = res.publicState;
          if (res.advancePhaseNow) shouldAdvance = true;
          if (res.momentText) {
            momentToSave = { authorId: action.playerId, text: res.momentText };
          }
          if (res.hostComment) hostCommentUpdate = res.hostComment;
        }

        const now = new Date().toISOString();
        await updateDoc(doc(db, 'rooms', roomCode), {
          publicState: workingState,
          ...(hostCommentUpdate ? { hostComment: hostCommentUpdate } : {}),
          updatedAt: now,
        });

        if (momentToSave) {
          const momentId = makeId('mom');
          await setDoc(doc(db, 'rooms', roomCode, 'moments', momentId), {
            momentId,
            authorId: momentToSave.authorId,
            roomCode,
            gameId: currentGame.id,
            text: momentToSave.text.slice(0, 500),
            createdAt: now,
          });
        }

        // Clean up processed action documents
        for (const action of pending) {
          deleteDoc(doc(db, 'rooms', roomCode, 'actions', action.actionId)).catch(() => undefined);
        }

        if (shouldAdvance) {
          setTimeout(() => advancePhase(), 350);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomCode}/actions`),
    );

    return () => unsub();
  }, [isHost, user, roomCode, room, currentGame, players, advancePhase]);

  // Host actions: update settings, start game, return to lobby
  const updateRoomSettings = useCallback(
    async (patch: { dialect?: DialectId; mode?: RoomMode; familyMode?: boolean }) => {
      if (!isHost || !roomCode) return;
      try {
        await updateDoc(doc(db, 'rooms', roomCode), {
          ...patch,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomCode}`);
      }
    },
    [isHost, roomCode],
  );

  const startGame = useCallback(
    async (gameId: GameId) => {
      if (!isHost || !room || !roomCode) return;
      const game = getGameModule(gameId);
      if (!game) return;
      if (players.length < game.minPlayers) {
        setAiError(`تحتاج لعبة "${game.name}" إلى ${game.minPlayers} لاعبين على الأقل.`);
        return;
      }

      setAiError(null);
      setIsAiBusy(true);
      processedActionsRef.current.clear();

      try {
        const nextRound = (room.roundNumber || 0) + 1;
        const initRes = await game.init({
          room: { ...room, roundNumber: nextRound },
          players,
          generateAI: (type, ctx = {}) =>
            callAI(type, {
              dialect: room.dialect,
              familyMode: room.familyMode,
              roundMemory: room.roundMemory || [],
              ...ctx,
            }),
        });

        const now = new Date().toISOString();
        saveHostSecretsCache(roomCode, nextRound, initRes.secretsByPlayer);

        const batch = writeBatch(db);
        for (const [playerId, secret] of Object.entries(initRes.secretsByPlayer)) {
          batch.set(doc(db, 'rooms', roomCode, 'secrets', playerId), {
            ...secret,
            roundNumber: nextRound,
            updatedAt: now,
          });
        }
        await batch.commit();

        const nextMemory = [...(room.roundMemory || [])];
        if (initRes.memoryEntry) nextMemory.push(initRes.memoryEntry);

        soundFx.phaseStart();
        await updateDoc(doc(db, 'rooms', roomCode), {
          status: 'rules',
          gameId,
          roundNumber: nextRound,
          phaseIndex: 0,
          phaseId: game.phases[0].id,
          phaseEndsAt: Date.now() + 15_000,
          publicState: initRes.publicState,
          hostComment: initRes.hostComment,
          roundMemory: nextMemory.slice(-10),
          updatedAt: now,
        });
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'تعذّر بدء اللعبة، حاول مجدداً.');
      } finally {
        setIsAiBusy(false);
      }
    },
    [isHost, room, roomCode, players, saveHostSecretsCache],
  );

  const returnToLobby = useCallback(async () => {
    if (!isHost || !roomCode) return;
    try {
      await updateDoc(doc(db, 'rooms', roomCode), {
        status: 'lobby',
        phaseEndsAt: 0,
        hostComment: 'جولة رائعة! اختاروا اللعبة التالية أو كرّروا التحدي.',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomCode}`);
    }
  }, [isHost, roomCode]);

  const markPlayerDisconnected = useCallback(
    async (targetUid: string, connected: boolean) => {
      if (!isHost || !roomCode) return;
      try {
        await updateDoc(doc(db, 'rooms', roomCode, 'players', targetUid), {
          connected,
          lastSeenAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomCode}/players/${targetUid}`);
      }
    },
    [isHost, roomCode],
  );

  // Player action dispatch
  const submitAction = useCallback(
    async (type: string, payload: Record<string, unknown>) => {
      if (!user || !room || !roomCode || !room.phaseId) return;
      const actionId = makeId('act');
      const actionDoc: PlayerAction = {
        actionId,
        playerId: user.uid,
        hostId: room.hostId,
        roundNumber: room.roundNumber,
        phaseId: room.phaseId,
        type,
        payload,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'rooms', roomCode, 'actions', actionId), actionDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${roomCode}/actions/${actionId}`);
      }
    },
    [user, room, roomCode],
  );

  return {
    roomCode,
    room,
    players,
    mySecret,
    moments,
    isHost,
    currentGame,
    currentPhase,
    secondsLeft,
    isAiBusy,
    aiError,
    setAiError,
    createRoom,
    joinRoom,
    leaveRoom,
    updateRoomSettings,
    startGame,
    advancePhase,
    returnToLobby,
    markPlayerDisconnected,
    submitAction,
  };
}
