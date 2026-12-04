import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './lib/firebase';
import { useRoomEngine } from './engine/useRoomEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthEntryScreen } from './components/AuthEntryScreen';
import { LobbyView } from './components/LobbyView';
import { RulesView } from './components/RulesView';
import { GameArenaView } from './components/GameArenaView';
import { ResultsView } from './components/ResultsView';

function GhurfaApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const engine = useRoomEngine(user);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-slate-200 flex items-center justify-center">
        <p className="text-sm text-slate-400">جاري تجهيز الغرفة…</p>
      </div>
    );
  }

  if (!engine.roomCode || !engine.room || !user) {
    return (
      <AuthEntryScreen
        user={user}
        onCreateRoom={async (name, avatar) => {
          await engine.createRoom(name, avatar);
        }}
        onJoinRoom={async (code, name, avatar) => {
          await engine.joinRoom(code, name, avatar);
        }}
      />
    );
  }

  const { room } = engine;

  if (room.status === 'rules' && engine.currentGame) {
    return (
      <RulesView
        game={engine.currentGame}
        roundNumber={room.roundNumber}
        secondsLeft={engine.secondsLeft}
        isHost={engine.isHost}
        onSkipRules={engine.advancePhase}
      />
    );
  }

  if (room.status === 'playing' && engine.currentGame && engine.currentPhase) {
    return (
      <GameArenaView
        room={room}
        game={engine.currentGame}
        phase={engine.currentPhase}
        players={engine.players}
        currentUid={user.uid}
        mySecret={engine.mySecret}
        secondsLeft={engine.secondsLeft}
        isHost={engine.isHost}
        isAiBusy={engine.isAiBusy}
        aiError={engine.aiError}
        onSubmitAction={engine.submitAction}
        onAdvancePhase={engine.advancePhase}
        onTogglePlayerConnected={engine.markPlayerDisconnected}
      />
    );
  }

  if (room.status === 'results') {
    return (
      <ResultsView
        room={room}
        game={engine.currentGame}
        players={engine.players}
        moments={engine.moments}
        isHost={engine.isHost}
        onReturnToLobby={engine.returnToLobby}
      />
    );
  }

  return (
    <LobbyView
      room={room}
      players={engine.players}
      currentUid={user.uid}
      isHost={engine.isHost}
      isAiBusy={engine.isAiBusy}
      aiError={engine.aiError}
      onClearError={() => engine.setAiError(null)}
      onUpdateSettings={engine.updateRoomSettings}
      onStartGame={engine.startGame}
      onLeaveRoom={engine.leaveRoom}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GhurfaApp />
    </ErrorBoundary>
  );
}
