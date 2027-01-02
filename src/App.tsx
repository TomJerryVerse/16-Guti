/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Clock,
  Handshake,
  Lightbulb,
  Palette,
  RotateCcw,
  Settings,
  Smile,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { f4tSdk } from './free4talk/sdk';
import {
  GAME_META,
  type BannerNotice,
  type BotDifficulty,
  type CarromState,
  type ComboEvent,
  type F4TMessagePayload,
  type GameId,
  type GameStats,
  type Guti16Cell,
  type Guti16State,
  type Guti3State,
  type LobbyState,
  type PlayMode,
  type PlayerSlot,
  type ReactionBubble,
  type RoomSettings,
  type SeatInfo,
} from './types/game';
import { AvatarTimerRing } from './components/AvatarTimerRing';
import { DevTestDock } from './components/DevTestDock';
import { DrawOfferModal } from './components/DrawOfferModal';
import { F4TName } from './components/F4TIdentity';
import { LobbyPanel } from './components/LobbyPanel';
import { MatchEntryCard, type EntryCardMode } from './components/MatchEntryCard';
import { ResultModal } from './components/ResultModal';
import { RulesModal } from './components/RulesModal';
import { StatsModal } from './components/StatsModal';
import { ThemePickerModal } from './components/ThemePickerModal';
import {
  applyGuti3Move,
  chooseGuti3BotMove,
  createGuti3State,
} from './games/guti3/engine';
import { Guti3Board } from './games/guti3/Guti3Board';
import {
  applyGuti16Move,
  chooseGuti16BotMove,
  createGuti16State,
  endGuti16Chain,
} from './games/guti16/engine';
import { Guti16Board } from './games/guti16/Guti16Board';
import {
  baselineYForSlot,
  createCarromState,
  findClosestClearBaselineX,
  resolveCarromShotEnd,
  type ShotTelemetry,
} from './games/carrom/physics';
import { chooseCarromBotShot } from './games/carrom/bot';
import { CarromBoard } from './games/carrom/CarromBoard';
import { sound } from './utils/sound';
import { haptic } from './utils/haptics';
import {
  clearStats,
  loadStats,
  recordBestCombo,
  recordMatchResult,
} from './utils/stats';
import {
  CURRENT_VARIANT,
  DEFAULT_GAME_ID,
  IS_SINGLE_GAME,
} from './config/appVariant';
import {
  loadThemePrefs,
  saveThemePrefs,
  type ThemePreferences,
} from './config/themes';
import { CARVED_TEAK_THEME } from './config/uiTemplates';

const QUICK_REACTIONS = ['👏', '🔥', '😮', '😂', '🤝', '🎯'];

function createChainJumpDemoState(): Guti16State {
  const board: Guti16Cell[] = Array(37).fill(null);
  // Player 0 bead ready to jump 3 opponent beads in a single chain:
  // 26 (6,0) -> over 21 (5,0) -> 16 (4,0) -> over 17 (4,1) -> 18 (4,2) -> over 14 (3,3) -> 10 (2,4)
  board[26] = 0;
  board[34] = 0;
  board[36] = 0;
  board[32] = 0;
  board[21] = 1;
  board[17] = 1;
  board[14] = 1;
  board[0] = 1;
  board[2] = 1;

  return {
    board,
    turn: 0,
    counts: [4, 5],
    captured: [11, 12],
    forcedCapture: false,
    chainPiece: null,
    moveCount: 23,
    quietMoves: 0,
    winner: null,
    winReason: null,
    lastMove: null,
  };
}

const KICK_COOLDOWN_MS = 30_000;
const TURN_TIMER_SEC = 30;
const KICK_STORAGE_KEY = 'dbg_kicked_until';
const GAME_ORDER: GameId[] = CURRENT_VARIANT.games;
const GAME_LOGO_SRC: Record<GameId, string> = {
  guti3: IS_SINGLE_GAME ? './logo.png' : './logo-guti3.png',
  guti16: IS_SINGLE_GAME ? './logo.png' : './logo-guti16.png',
  carrom: IS_SINGLE_GAME ? './logo.png' : './logo-carrom.png',
};

function createDefaultSettings(): RoomSettings {
  return {
    guti3Variant: 'slide',
    guti16ForcedCapture: false,
    carromFlipView: true,
    turnTimerEnabled: false,
    botDifficulty: 'medium',
  };
}

function createEmptyLobby(ownerId: string | null, gameId: GameId = 'guti3'): LobbyState {
  return {
    active: false,
    ownerId,
    gameId,
    screen: 'TITLE',
    seats: [
      { slot: 0, kind: 'empty' },
      { slot: 1, kind: 'empty' },
    ],
    spectatorIds: [],
    settings: createDefaultSettings(),
    kickedUntil: {},
    matchNumber: 0,
  };
}

function readPersistedKickDeadline(): number {
  try {
    const raw = sessionStorage.getItem(KICK_STORAGE_KEY);
    if (!raw) return 0;
    const val = Number(raw);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function writePersistedKickDeadline(until: number) {
  try {
    if (until > Date.now()) {
      sessionStorage.setItem(KICK_STORAGE_KEY, String(until));
    } else {
      sessionStorage.removeItem(KICK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues in sandboxed iframes
  }
}

export default function App() {
  // Free4Talk environment state
  const [, setSdkTick] = useState(0);
  const inFree4Talk = f4tSdk.inFree4Talk;
  const meId = f4tSdk.me?.id ?? (inFree4Talk ? null : 'local-player');
  const isRoomOwner = f4tSdk.isMeOwner();
  const isMinimized = inFree4Talk && f4tSdk.displayMode === 'MINIMIZED';

  // UI & room state
  const [selectedTitleGame, setSelectedTitleGame] = useState<GameId>(DEFAULT_GAME_ID);
  const [playMode, setPlayMode] = useState<PlayMode>('friends');
  const [ownerTab, setOwnerTab] = useState<'friends' | 'solo'>('friends');
  const [lobby, setLobby] = useState<LobbyState>(() => createEmptyLobby(null, DEFAULT_GAME_ID));
  const [joinedRoom, setJoinedRoom] = useState<boolean>(false);
  const [soloDifficulty, setSoloDifficulty] = useState<BotDifficulty>('medium');
  const [rulesOpenFor, setRulesOpenFor] = useState<GameId | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [banner, setBanner] = useState<BannerNotice | null>(null);
  const [seriesWins, setSeriesWins] = useState<[number, number]>([0, 0]);
  const [undoCount, setUndoCount] = useState<number>(0);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(TURN_TIMER_SEC);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [themeOpen, setThemeOpen] = useState<boolean>(false);
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePrefs());
  const [statsOpen, setStatsOpen] = useState<boolean>(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState<boolean>(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setSettingsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsMenuOpen]);
  const [stats, setStats] = useState<GameStats>(() => loadStats());
  const [reactions, setReactions] = useState<ReactionBubble[]>([]);
  const [reactionTrayOpen, setReactionTrayOpen] = useState<boolean>(false);
  const [comboEvent, setComboEvent] = useState<ComboEvent | null>(null);
  const [hintMove, setHintMove] = useState<{ from: number; to: number } | null>(null);
  const [drawModal, setDrawModal] = useState<{
    mode: 'incoming' | 'confirm-self';
    fromSlot: PlayerSlot | null;
  } | null>(null);
  const [drawOfferPending, setDrawOfferPending] = useState<boolean>(false);
  const [previewResult, setPreviewResult] = useState<PlayerSlot | 'draw' | null>(null);

  const activeTemplate = CARVED_TEAK_THEME;

  const handleThemeChange = useCallback((patch: Partial<ThemePreferences>) => {
    setThemePrefs((prev) => {
      const next = { ...prev, ...patch };
      saveThemePrefs(next);
      return next;
    });
  }, []);

  // Kick cooldown tracking for Guest UX
  const [kickedUntilLocal, setKickedUntilLocal] = useState<number>(() =>
    readPersistedKickDeadline()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Active game states
  const [guti3State, setGuti3State] = useState<Guti3State>(() => createGuti3State('slide'));
  const [guti16State, setGuti16State] = useState<Guti16State>(() => createGuti16State(false));
  const [carromState, setCarromState] = useState<CarromState>(() => createCarromState());
  const [carromPendingShot, setCarromPendingShot] = useState<{
    shotId: number;
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    turn: PlayerSlot;
    isBotPreview?: boolean;
  } | null>(null);
  const [carromStrikerPreview, setCarromStrikerPreview] = useState<number | null>(null);

  // Refs for authoritative host handlers & timers
  const lobbyRef = useRef<LobbyState>(lobby);
  const guti3Ref = useRef<Guti3State>(guti3State);
  const guti16Ref = useRef<Guti16State>(guti16State);
  const carromRef = useRef<CarromState>(carromState);
  const guti3HistoryRef = useRef<Guti3State[]>([]);
  const guti16HistoryRef = useRef<Guti16State[]>([]);
  const lastScoredMatchRef = useRef<string | null>(null);
  const playModeRef = useRef<PlayMode>(playMode);
  const seqRef = useRef<number>(0);
  const shotCounterRef = useRef<number>(1);
  const bannerIdRef = useRef<number>(1);
  const botTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const lastBroadcastPreviewRef = useRef<number>(0);
  const comboTrackRef = useRef<{ player: PlayerSlot | null; count: number }>({
    player: null,
    count: 0,
  });
  const comboIdRef = useRef<number>(1);
  const comboTimerRef = useRef<number | null>(null);
  const reactionIdRef = useRef<number>(1);
  const lastReactionAtRef = useRef<number>(0);
  const hintTimerRef = useRef<number | null>(null);
  const skipNextStatsRef = useRef<boolean>(false);

  lobbyRef.current = lobby;
  guti3Ref.current = guti3State;
  guti16Ref.current = guti16State;
  carromRef.current = carromState;
  playModeRef.current = playMode;

  const showBanner = useCallback((notice: Omit<BannerNotice, 'id'>) => {
    const id = bannerIdRef.current++;
    setBanner({ ...notice, id });
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner((prev) => (prev?.id === id ? null : prev));
    }, 2250);
  }, []);

  const triggerCombo = useCallback(
    (count: number, recordForMe = false) => {
      if (count < 2) return;
      const id = comboIdRef.current++;
      setComboEvent({ id, count });
      sound.playCombo(count);
      haptic([18, 26, 22]);
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
      }
      comboTimerRef.current = window.setTimeout(() => {
        setComboEvent((prev) => (prev?.id === id ? null : prev));
      }, 1400);
      if (recordForMe) {
        setStats((prev) => recordBestCombo(prev, count));
      }
    },
    []
  );

  const spawnReaction = useCallback(
    (emoji: string, fromSlot: PlayerSlot | null, label?: string) => {
      const id = reactionIdRef.current++;
      const xPercent = 22 + Math.random() * 56;
      const driftX = Math.round((Math.random() - 0.5) * 34);
      const bubble: ReactionBubble = { id, emoji, fromSlot, xPercent, driftX, label };
      setReactions((prev) => [...prev.slice(-5), bubble]);
      sound.playReaction();
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2050);
    },
    []
  );

  const clearHint = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHintMove(null);
  }, []);

  // Tick timer only while kick cooldown is active
  const activeKickRemainingSec = Math.max(
    0,
    Math.ceil((kickedUntilLocal - nowMs) / 1000)
  );

  useEffect(() => {
    if (kickedUntilLocal <= Date.now()) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= kickedUntilLocal) {
        writePersistedKickDeadline(0);
        window.clearInterval(t);
      }
    }, 250);
    return () => window.clearInterval(t);
  }, [kickedUntilLocal]);

  // Helper: is the current user acting as the authoritative host for this room?
  const isAuthoritativeHost = useCallback((): boolean => {
    if (playModeRef.current !== 'friends') return true;
    if (!f4tSdk.inFree4Talk) return true;
    return f4tSdk.isMeOwner();
  }, []);

  const broadcastLobby = useCallback((nextLobby: LobbyState) => {
    if (f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
      f4tSdk.broadcast({ type: 'LOBBY_SYNC', lobby: nextLobby }, 'TCP');
    }
  }, []);

  const broadcastGameState = useCallback(
    (gameId: GameId, state: Guti3State | Guti16State | CarromState) => {
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast({ type: 'STATE_SYNC', gameId, state, seq: seqRef.current }, 'TCP');
      }
    },
    []
  );

  const commitLobby = useCallback(
    (nextLobby: LobbyState) => {
      lobbyRef.current = nextLobby;
      setLobby(nextLobby);
      broadcastLobby(nextLobby);
    },
    [broadcastLobby]
  );

  const initializeGameState = useCallback(
    (gameId: GameId, settings: RoomSettings) => {
      setCarromPendingShot(null);
      setCarromStrikerPreview(null);
      guti3HistoryRef.current = [];
      guti16HistoryRef.current = [];
      setUndoCount(0);
      setTurnSecondsLeft(TURN_TIMER_SEC);
      comboTrackRef.current = { player: null, count: 0 };
      setComboEvent(null);
      setHintMove(null);
      setDrawModal(null);
      setDrawOfferPending(false);
      setPreviewResult(null);
      setReactionTrayOpen(false);
      if (gameId === 'guti3') {
        const s = createGuti3State(settings.guti3Variant);
        guti3Ref.current = s;
        setGuti3State(s);
        return s;
      }
      if (gameId === 'guti16') {
        const s = createGuti16State(settings.guti16ForcedCapture);
        guti16Ref.current = s;
        setGuti16State(s);
        return s;
      }
      const s = createCarromState();
      carromRef.current = s;
      setCarromState(s);
      return s;
    },
    []
  );

  // Authoritative helper: add a user into first open seat (or spectators if full)
  const addUserToLobby = useCallback(
    (current: LobbyState, userId: string): { next: LobbyState; rejectedKickUntil?: number } => {
      const now = Date.now();
      const kickedUntil = current.kickedUntil[userId] ?? 0;
      if (kickedUntil > now) {
        return { next: current, rejectedKickUntil: kickedUntil };
      }

      // Already seated?
      if (current.seats.some((s) => s.kind === 'human' && s.userId === userId)) {
        return { next: current };
      }

      const seats: [SeatInfo, SeatInfo] = [
        { ...current.seats[0] },
        { ...current.seats[1] },
      ];
      let spectatorIds = current.spectatorIds.filter((id) => id !== userId);

      // Prefer first empty seat; otherwise put as spectator
      const emptyIdx = seats.findIndex((s) => s.kind === 'empty');
      if (emptyIdx !== -1) {
        seats[emptyIdx] = { slot: emptyIdx as PlayerSlot, kind: 'human', userId };
      } else {
        spectatorIds = [...spectatorIds, userId];
      }

      const nextKicked = { ...current.kickedUntil };
      if (userId in nextKicked) delete nextKicked[userId];

      return {
        next: {
          ...current,
          seats,
          spectatorIds,
          kickedUntil: nextKicked,
        },
      };
    },
    []
  );

  const removeUserFromLobby = useCallback((current: LobbyState, userId: string): LobbyState => {
    const seats: [SeatInfo, SeatInfo] = [
      current.seats[0].kind === 'human' && current.seats[0].userId === userId
        ? { slot: 0, kind: 'empty' }
        : { ...current.seats[0] },
      current.seats[1].kind === 'human' && current.seats[1].userId === userId
        ? { slot: 1, kind: 'empty' }
        : { ...current.seats[1] },
    ];
    const spectatorIds = current.spectatorIds.filter((id) => id !== userId);
    return { ...current, seats, spectatorIds };
  }, []);

  // Process a validated 3 Guti move (authoritative host or local)
  const commitGuti3Move = useCallback(
    (from: number | null, to: number, expectedSlot?: PlayerSlot) => {
      const current = guti3Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = applyGuti3Move(current, from, to);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti3HistoryRef.current = [...guti3HistoryRef.current, current];
        setUndoCount(guti3HistoryRef.current.length);
      }
      guti3Ref.current = next;
      setGuti3State(next);
      broadcastGameState('guti3', next);

      if (next.winner !== null) {
        sound.playWin();
        haptic([20, 30, 20]);
      } else {
        sound.playMove();
      }
      return true;
    },
    [broadcastGameState]
  );

  // Process a validated 16 Guti move (authoritative host or local)
  const commitGuti16Move = useCallback(
    (from: number, to: number, expectedSlot?: PlayerSlot) => {
      const current = guti16Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = applyGuti16Move(current, from, to);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti16HistoryRef.current = [...guti16HistoryRef.current, current];
        setUndoCount(guti16HistoryRef.current.length);
      }
      guti16Ref.current = next;
      setGuti16State(next);
      clearHint();
      broadcastGameState('guti16', next);

      const mover = current.turn;
      if (next.lastMove?.captured !== null) {
        if (comboTrackRef.current.player === mover) {
          comboTrackRef.current.count += 1;
        } else {
          comboTrackRef.current = { player: mover, count: 1 };
        }
        const comboCount = comboTrackRef.current.count;
        const myCurrentSeat =
          playModeRef.current === 'local'
            ? mover
            : lobbyRef.current.seats.find(
                (s) => s.kind === 'human' && s.userId === (f4tSdk.me?.id ?? 'local-player')
              )?.slot ?? null;
        if (next.winner !== null) {
          if (comboCount >= 2) {
            triggerCombo(comboCount, myCurrentSeat === mover);
          }
          sound.playWin();
          haptic([20, 30, 20]);
        } else if (comboCount >= 2) {
          triggerCombo(comboCount, myCurrentSeat === mover);
        } else {
          sound.playCapture();
        }
      } else {
        comboTrackRef.current = { player: null, count: 0 };
        if (next.winner !== null) {
          sound.playWin();
          haptic([20, 30, 20]);
        } else {
          sound.playMove();
        }
      }
      return true;
    },
    [broadcastGameState, clearHint, triggerCombo]
  );

  const commitGuti16EndChain = useCallback(
    (expectedSlot?: PlayerSlot) => {
      const current = guti16Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = endGuti16Chain(current);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti16HistoryRef.current = [...guti16HistoryRef.current, current];
        setUndoCount(guti16HistoryRef.current.length);
      }
      comboTrackRef.current = { player: null, count: 0 };
      clearHint();
      guti16Ref.current = next;
      setGuti16State(next);
      broadcastGameState('guti16', next);
      sound.playMove();
      return true;
    },
    [broadcastGameState, clearHint]
  );

  const commitGuti16MutualDraw = useCallback(() => {
    const cur = guti16Ref.current;
    if (cur.winner !== null) return;
    const drawn: Guti16State = {
      ...cur,
      chainPiece: null,
      winner: 'draw',
      winReason: 'mutual_draw',
    };
    comboTrackRef.current = { player: null, count: 0 };
    clearHint();
    setDrawModal(null);
    setDrawOfferPending(false);
    guti16Ref.current = drawn;
    setGuti16State(drawn);
    broadcastGameState('guti16', drawn);
    showBanner({ text: 'Match ended in a mutual draw', tone: 'gold' });
    sound.playDrawOffer();
  }, [broadcastGameState, clearHint, showBanner]);

  // Authoritative Carrom shot trigger
  const launchCarromShot = useCallback(
    (
      sx: number,
      sy: number,
      vx: number,
      vy: number,
      expectedSlot?: PlayerSlot,
      isBotPreview = false
    ) => {
      const current = carromRef.current;
      if (current.phase !== 'aim' || current.winner !== null) return false;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;

      const clampedX = findClosestClearBaselineX(sx, current.turn, current.coins);
      const clampedY = baselineYForSlot(current.turn);
      const shotId = shotCounterRef.current++;

      const nextState: CarromState = {
        ...current,
        phase: 'moving',
        shotId,
        striker: {
          ...current.striker,
          x: clampedX,
          y: clampedY,
          vx,
          vy,
          pocketed: false,
        },
      };
      carromRef.current = nextState;
      setCarromState(nextState);
      setCarromStrikerPreview(null);
      setCarromPendingShot({
        shotId,
        sx: clampedX,
        sy: clampedY,
        vx,
        vy,
        turn: current.turn,
        isBotPreview,
      });

      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        f4tSdk.broadcast(
          {
            type: 'CARROM_SHOT',
            shotId,
            sx: clampedX,
            sy: clampedY,
            vx,
            vy,
            turn: current.turn,
          },
          'TCP'
        );
      }
      return true;
    },
    []
  );

  // Free4Talk postMessage handler
  const handleF4TMessage = useCallback(
    (fromId: string, payload: F4TMessagePayload) => {
      const myRoleIsOwner = f4tSdk.isMeOwner();
      const myUserId = f4tSdk.me?.id ?? null;

      // ── Authoritative Host handles Guest requests ──
      if (myRoleIsOwner && playModeRef.current === 'friends') {
        const curLobby = lobbyRef.current;
        if (!curLobby.active && payload.type !== 'REQ_SYNC') return;

        if (payload.type === 'REQ_SYNC') {
          if (curLobby.active) {
            f4tSdk.sendTo(fromId, { type: 'LOBBY_SYNC', lobby: curLobby }, 'TCP');
            if (curLobby.screen === 'PLAYING') {
              seqRef.current += 1;
              const gs =
                curLobby.gameId === 'guti3'
                  ? guti3Ref.current
                  : curLobby.gameId === 'guti16'
                  ? guti16Ref.current
                  : carromRef.current;
              f4tSdk.sendTo(
                fromId,
                { type: 'STATE_SYNC', gameId: curLobby.gameId, state: gs, seq: seqRef.current },
                'TCP'
              );
            }
          }
          return;
        }

        if (payload.type === 'REQ_JOIN') {
          const { next, rejectedKickUntil } = addUserToLobby(curLobby, fromId);
          if (rejectedKickUntil) {
            f4tSdk.sendTo(
              fromId,
              { type: 'KICKED', targetId: fromId, until: rejectedKickUntil },
              'TCP'
            );
            return;
          }

          // Auto-seat & auto-start when both seats fill in a waiting 2-player lobby
          const bothFilled =
            next.seats[0].kind !== 'empty' && next.seats[1].kind !== 'empty';
          const isPlayerJoining = next.seats.some(
            (s) => s.kind === 'human' && s.userId === fromId
          );

          if (curLobby.screen === 'LOBBY' && bothFilled && isPlayerJoining) {
            const fresh = initializeGameState(next.gameId, next.settings);
            const startedLobby: LobbyState = {
              ...next,
              screen: 'PLAYING',
              matchNumber: next.matchNumber + 1,
            };
            commitLobby(startedLobby);
            broadcastGameState(startedLobby.gameId, fresh);
            showBanner({ userId: fromId, suffix: 'joined — match started!', tone: 'emerald' });
            return;
          }

          commitLobby(next);
          showBanner({
            userId: fromId,
            suffix: isPlayerJoining ? 'joined the match' : 'is watching',
            tone: 'emerald',
          });
          if (next.screen === 'PLAYING') {
            seqRef.current += 1;
            const gs =
              next.gameId === 'guti3'
                ? guti3Ref.current
                : next.gameId === 'guti16'
                ? guti16Ref.current
                : carromRef.current;
            f4tSdk.sendTo(
              fromId,
              { type: 'STATE_SYNC', gameId: next.gameId, state: gs, seq: seqRef.current },
              'TCP'
            );
          }
          return;
        }

        if (payload.type === 'REQ_WATCH') {
          const now = Date.now();
          const kickedUntil = curLobby.kickedUntil[fromId] ?? 0;
          if (kickedUntil > now) {
            f4tSdk.sendTo(
              fromId,
              { type: 'KICKED', targetId: fromId, until: kickedUntil },
              'TCP'
            );
            return;
          }
          const cleared = removeUserFromLobby(curLobby, fromId);
          const spectators = cleared.spectatorIds.includes(fromId)
            ? cleared.spectatorIds
            : [...cleared.spectatorIds, fromId];
          const next: LobbyState = { ...cleared, spectatorIds: spectators };
          commitLobby(next);
          showBanner({ userId: fromId, suffix: 'is watching', tone: 'neutral' });
          if (next.screen === 'PLAYING') {
            seqRef.current += 1;
            const gs =
              next.gameId === 'guti3'
                ? guti3Ref.current
                : next.gameId === 'guti16'
                ? guti16Ref.current
                : carromRef.current;
            f4tSdk.sendTo(
              fromId,
              { type: 'STATE_SYNC', gameId: next.gameId, state: gs, seq: seqRef.current },
              'TCP'
            );
          }
          return;
        }

        if (payload.type === 'REQ_LEAVE') {
          const next = removeUserFromLobby(curLobby, fromId);
          commitLobby(next);
          return;
        }

        if (payload.type === 'REQ_STAND') {
          const seats: [SeatInfo, SeatInfo] = [
            curLobby.seats[0].kind === 'human' && curLobby.seats[0].userId === fromId
              ? { slot: 0, kind: 'empty' }
              : { ...curLobby.seats[0] },
            curLobby.seats[1].kind === 'human' && curLobby.seats[1].userId === fromId
              ? { slot: 1, kind: 'empty' }
              : { ...curLobby.seats[1] },
          ];
          const spectators = curLobby.spectatorIds.includes(fromId)
            ? curLobby.spectatorIds
            : [...curLobby.spectatorIds, fromId];
          commitLobby({ ...curLobby, seats, spectatorIds: spectators });
          return;
        }

        if (payload.type === 'REQ_SIT') {
          const kickedUntil = curLobby.kickedUntil[fromId] ?? 0;
          if (kickedUntil > Date.now()) return;
          const targetSeat = curLobby.seats[payload.slot];
          if (targetSeat.kind !== 'empty') return;
          const cleared = removeUserFromLobby(curLobby, fromId);
          const seats: [SeatInfo, SeatInfo] = [{ ...cleared.seats[0] }, { ...cleared.seats[1] }];
          seats[payload.slot] = { slot: payload.slot, kind: 'human', userId: fromId };
          commitLobby({ ...cleared, seats });
          return;
        }

        // Gameplay requests (strictly validated against seated player slot!)
        const senderSeat = curLobby.seats.find(
          (s) => s.kind === 'human' && s.userId === fromId
        );
        if (!senderSeat) return;

        if (payload.type === 'REQ_GUTI3_MOVE' && curLobby.gameId === 'guti3') {
          commitGuti3Move(payload.from, payload.to, senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_GUTI16_MOVE' && curLobby.gameId === 'guti16') {
          commitGuti16Move(payload.from, payload.to, senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_GUTI16_END_CHAIN' && curLobby.gameId === 'guti16') {
          commitGuti16EndChain(senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_CARROM_STRIKER' && curLobby.gameId === 'carrom') {
          if (carromRef.current.turn === senderSeat.slot && carromRef.current.phase === 'aim') {
            setCarromStrikerPreview(payload.xNorm);
            for (const p of f4tSdk.participants) {
              if (p.id !== f4tSdk.me?.id && p.id !== fromId) {
                f4tSdk.sendTo(
                  p.id,
                  { type: 'CARROM_STRIKER_PREVIEW', xNorm: payload.xNorm, turn: senderSeat.slot },
                  'UDP'
                );
              }
            }
          }
          return;
        }
        if (payload.type === 'REQ_CARROM_SHOT' && curLobby.gameId === 'carrom') {
          if (curLobby.screen !== 'PLAYING') return;
          launchCarromShot(
            payload.sx,
            payload.sy,
            payload.vx,
            payload.vy,
            senderSeat.slot,
            false
          );
          return;
        }
        if (payload.type === 'REQ_REMATCH') {
          const fresh = initializeGameState(curLobby.gameId, curLobby.settings);
          commitLobby({ ...curLobby, matchNumber: curLobby.matchNumber + 1, screen: 'PLAYING' });
          broadcastGameState(curLobby.gameId, fresh);
          return;
        }
        if (payload.type === 'REQ_DRAW_OFFER' && curLobby.gameId === 'guti16') {
          if (guti16Ref.current.winner !== null) return;
          setDrawModal({ mode: 'incoming', fromSlot: senderSeat.slot });
          sound.playDrawOffer();
          return;
        }
        if (payload.type === 'REQ_DRAW_RESPONSE' && curLobby.gameId === 'guti16') {
          setDrawOfferPending(false);
          if (payload.accept) {
            commitGuti16MutualDraw();
          } else {
            showBanner({ text: 'Draw offer declined', tone: 'neutral' });
          }
          return;
        }
        if (payload.type === 'REACTION') {
          spawnReaction(payload.emoji, senderSeat.slot);
          // Re-broadcast to everyone else in the room (e.g. spectators)
          for (const p of f4tSdk.participants) {
            if (p.id !== f4tSdk.me?.id && p.id !== fromId) {
              f4tSdk.sendTo(
                p.id,
                { type: 'REACTION', emoji: payload.emoji, fromSlot: senderSeat.slot },
                'UDP'
              );
            }
          }
          return;
        }
        return;
      }

      // ── Guests listen to Owner broadcasts ──
      if (payload.type === 'LOBBY_SYNC') {
        const incoming = payload.lobby;
        lobbyRef.current = incoming;
        setLobby(incoming);

        // If Owner's kickedUntil lists me, sync local cooldown
        if (myUserId && incoming.kickedUntil[myUserId]) {
          const until = incoming.kickedUntil[myUserId];
          if (until > Date.now()) {
            setKickedUntilLocal(until);
            setNowMs(Date.now());
            writePersistedKickDeadline(until);
            setJoinedRoom(false);
          }
        }

        const stillPresent =
          !!myUserId &&
          (incoming.seats.some((s) => s.kind === 'human' && s.userId === myUserId) ||
            incoming.spectatorIds.includes(myUserId));
        if (stillPresent) {
          setJoinedRoom(true);
        } else if (joinedRoom && !stillPresent) {
          setJoinedRoom(false);
        }
        return;
      }

      if (payload.type === 'LOBBY_CLOSED') {
        const empty = createEmptyLobby(null, lobbyRef.current.gameId);
        lobbyRef.current = empty;
        setLobby(empty);
        setJoinedRoom(false);
        setCarromPendingShot(null);
        showBanner({ text: 'Room closed by host', tone: 'neutral' });
        return;
      }

      if (payload.type === 'KICKED') {
        if (myUserId && payload.targetId === myUserId) {
          setKickedUntilLocal(payload.until);
          setNowMs(Date.now());
          writePersistedKickDeadline(payload.until);
          setJoinedRoom(false);
          showBanner({ text: 'Removed from room · wait 30s to rejoin', tone: 'crimson' });
        }
        return;
      }

      if (payload.type === 'STATE_SYNC' || payload.type === 'CARROM_SYNC') {
        if (payload.type === 'CARROM_SYNC') {
          carromRef.current = payload.state;
          setCarromState(payload.state);
          setCarromPendingShot(null);
          if (payload.state.winner !== null) {
            sound.playWin();
            haptic([20, 30, 20]);
          }
        } else if (payload.gameId === 'guti3') {
          const s = payload.state as Guti3State;
          guti3Ref.current = s;
          setGuti3State(s);
          if (s.winner !== null) {
            sound.playWin();
            haptic([20, 30, 20]);
          } else sound.playMove();
        } else if (payload.gameId === 'guti16') {
          const s = payload.state as Guti16State;
          const prevMover = s.lastMove?.player ?? null;
          guti16Ref.current = s;
          setGuti16State(s);
          clearHint();
          if (s.lastMove?.captured !== null && prevMover !== null) {
            if (comboTrackRef.current.player === prevMover) {
              comboTrackRef.current.count += 1;
            } else {
              comboTrackRef.current = { player: prevMover, count: 1 };
            }
            const myCurSlot =
              lobbyRef.current.seats.find((seat) => seat.kind === 'human' && seat.userId === myUserId)
                ?.slot ?? null;
            if (comboTrackRef.current.count >= 2) {
              triggerCombo(comboTrackRef.current.count, myCurSlot === prevMover);
            } else if (s.winner === null) {
              sound.playCapture();
            }
          } else {
            comboTrackRef.current = { player: null, count: 0 };
            if (s.winner === null) sound.playMove();
          }
          if (s.winner !== null) {
            setDrawModal(null);
            setDrawOfferPending(false);
            if (s.winner === 'draw') {
              sound.playDrawOffer();
            } else {
              sound.playWin();
              haptic([20, 30, 20]);
            }
          }
        } else {
          const s = payload.state as CarromState;
          carromRef.current = s;
          setCarromState(s);
          setCarromPendingShot(null);
        }
        return;
      }

      if (payload.type === 'REACTION') {
        spawnReaction(payload.emoji, payload.fromSlot);
        return;
      }

      if (payload.type === 'DRAW_OFFERED') {
        setDrawModal({ mode: 'incoming', fromSlot: payload.fromSlot });
        sound.playDrawOffer();
        return;
      }

      if (payload.type === 'DRAW_DECLINED') {
        setDrawOfferPending(false);
        showBanner({ text: 'Draw offer declined', tone: 'neutral' });
        return;
      }

      if (payload.type === 'CARROM_STRIKER_PREVIEW') {
        const myCurrentSeat = lobbyRef.current.seats.find(
          (s) => s.kind === 'human' && s.userId === myUserId
        );
        if (myCurrentSeat && myCurrentSeat.slot === payload.turn) return;
        setCarromStrikerPreview(payload.xNorm);
        return;
      }

      if (payload.type === 'CARROM_SHOT') {
        // Ignore stale or already-resolved shots so a late packet never re-locks the Guest
        if (
          payload.shotId < carromRef.current.shotId ||
          (payload.shotId === carromRef.current.shotId && carromRef.current.phase !== 'moving')
        ) {
          return;
        }
        setCarromStrikerPreview(null);
        const movingState: CarromState = {
          ...carromRef.current,
          turn: payload.turn,
          phase: 'moving',
          shotId: payload.shotId,
        };
        carromRef.current = movingState;
        setCarromState(movingState);
        setCarromPendingShot({
          shotId: payload.shotId,
          sx: payload.sx,
          sy: payload.sy,
          vx: payload.vx,
          vy: payload.vy,
          turn: payload.turn,
          isBotPreview: false,
        });
      }
    },
    [
      addUserToLobby,
      broadcastGameState,
      clearHint,
      commitGuti16EndChain,
      commitGuti16Move,
      commitGuti16MutualDraw,
      commitGuti3Move,
      commitLobby,
      initializeGameState,
      joinedRoom,
      launchCarromShot,
      removeUserFromLobby,
      showBanner,
      spawnReaction,
      triggerCombo,
    ]
  );

  // Keep latest message handler ref so SDK listener never goes stale
  const handleF4TMessageRef = useRef(handleF4TMessage);
  handleF4TMessageRef.current = handleF4TMessage;

  // Initialize Free4Talk SDK ONCE
  useEffect(() => {
    const cleanup = f4tSdk.init(
      () => {
        setSdkTick((n) => n + 1);
      },
      (fromId, payload) => {
        handleF4TMessageRef.current(fromId, payload);
      }
    );
    return cleanup;
  }, []);

  // When a Guest enters inside Free4Talk, request current room state reliably even if ME & PARTICIPANT_LIST arrive out of order
  const currentOwnerId = inFree4Talk ? f4tSdk.getOwnerId() : null;
  useEffect(() => {
    if (!inFree4Talk || !meId || !f4tSdk.hasParticipantList || isRoomOwner || !currentOwnerId) {
      return;
    }
    if (lobby.active) return;

    f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
    let attempts = 0;
    const retry = window.setInterval(() => {
      attempts += 1;
      if (lobbyRef.current.active || attempts >= 4) {
        window.clearInterval(retry);
        return;
      }
      f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
    }, 2500);

    return () => window.clearInterval(retry);
  }, [inFree4Talk, meId, isRoomOwner, currentOwnerId, lobby.active]);

  // Self-heal Guest if Carrom stays in 'moving' after local animation ends (dropped CARROM_SYNC)
  useEffect(() => {
    if (!inFree4Talk || isRoomOwner || playMode !== 'friends') return;
    if (lobby.screen !== 'PLAYING' || lobby.gameId !== 'carrom') return;
    if (carromState.phase !== 'moving' || carromPendingShot !== null) return;
    if (!currentOwnerId) return;

    const timer = window.setTimeout(() => {
      if (carromRef.current.phase === 'moving') {
        f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    inFree4Talk,
    isRoomOwner,
    playMode,
    lobby.screen,
    lobby.gameId,
    carromState.phase,
    carromPendingShot,
    currentOwnerId,
  ]);

  // Clean up disconnected participants from lobby if Owner
  useEffect(() => {
    if (!inFree4Talk || !isRoomOwner || !lobby.active || !f4tSdk.hasParticipantList) return;
    let changed = false;
    let next = lobby;
    for (const s of lobby.seats) {
      if (s.kind === 'human' && s.userId && s.userId !== meId && !f4tSdk.isParticipantPresent(s.userId)) {
        next = removeUserFromLobby(next, s.userId);
        changed = true;
      }
    }
    for (const uid of lobby.spectatorIds) {
      if (uid !== meId && !f4tSdk.isParticipantPresent(uid)) {
        next = removeUserFromLobby(next, uid);
        changed = true;
      }
    }
    if (changed) commitLobby(next);
  }, [inFree4Talk, isRoomOwner, lobby, meId, removeUserFromLobby, commitLobby]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      if (comboTimerRef.current !== null) window.clearTimeout(comboTimerRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  // ── Determine active screen for current user ──
  const isHost = isAuthoritativeHost();
  const effectiveScreen =
    playMode === 'friends' && inFree4Talk && !isRoomOwner && !joinedRoom
      ? 'TITLE'
      : lobby.screen;

  const activeGameId = lobby.gameId;
  const activeSeat =
    playMode === 'local'
      ? null
      : lobby.seats.find((s) => s.kind === 'human' && s.userId === meId) ?? null;
  const mySlot: PlayerSlot | null =
    playMode === 'local' ? null : activeSeat?.slot ?? null;

  // Can current client make moves right now?
  const currentTurnSlot: PlayerSlot =
    activeGameId === 'guti3'
      ? guti3State.turn
      : activeGameId === 'guti16'
      ? guti16State.turn
      : carromState.turn;

  const currentSeatInfo = lobby.seats[currentTurnSlot];
  const isHumanTurn = currentSeatInfo.kind === 'human';
  const canInteractBoard =
    effectiveScreen === 'PLAYING' &&
    (playMode === 'local'
      ? true
      : isHumanTurn && mySlot === currentTurnSlot);

  // ── Automatic Bot Turns (Host/Solo only) ──
  useEffect(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }

    if (effectiveScreen !== 'PLAYING' || !isHost) return;
    if (playMode === 'local') return;

    const seat = lobby.seats[currentTurnSlot];
    if (seat.kind !== 'bot') return;

    const difficulty = seat.botDifficulty ?? lobby.settings.botDifficulty;

    if (activeGameId === 'guti3') {
      if (guti3State.winner !== null) return;
      botTimerRef.current = window.setTimeout(() => {
        const move = chooseGuti3BotMove(guti3Ref.current, difficulty);
        if (move) commitGuti3Move(move.from, move.to, currentTurnSlot);
      }, 560);
      return;
    }

    if (activeGameId === 'guti16') {
      if (guti16State.winner !== null) return;
      botTimerRef.current = window.setTimeout(() => {
        const choice = chooseGuti16BotMove(guti16Ref.current, difficulty);
        if (!choice) return;
        if ('endChain' in choice) {
          commitGuti16EndChain(currentTurnSlot);
        } else {
          commitGuti16Move(choice.from, choice.to, currentTurnSlot);
        }
      }, guti16State.chainPiece !== null ? 450 : 640);
      return;
    }

    if (activeGameId === 'carrom') {
      if (carromState.winner !== null || carromState.phase !== 'aim') return;
      botTimerRef.current = window.setTimeout(() => {
        const shot = chooseCarromBotShot(carromRef.current, currentTurnSlot, difficulty);
        launchCarromShot(shot.sx, shot.sy, shot.vx, shot.vy, currentTurnSlot, true);
      }, 650);
    }
  }, [
    effectiveScreen,
    isHost,
    playMode,
    lobby.seats,
    lobby.settings.botDifficulty,
    activeGameId,
    currentTurnSlot,
    guti3State.moveCount,
    guti3State.winner,
    guti16State.moveCount,
    guti16State.chainPiece,
    guti16State.winner,
    carromState.phase,
    carromState.shotCount,
    carromState.winner,
    commitGuti3Move,
    commitGuti16Move,
    commitGuti16EndChain,
    launchCarromShot,
  ]);

  // ── Session Series Scoreboard & Optional 30s Turn Timer ──
  const activeMatchWinner: PlayerSlot | 'draw' | null =
    effectiveScreen !== 'PLAYING'
      ? null
      : activeGameId === 'guti3'
      ? guti3State.winner
      : activeGameId === 'guti16'
      ? guti16State.winner
      : carromState.winner;

  useEffect(() => {
    if (effectiveScreen !== 'PLAYING' || activeMatchWinner === null) {
      setShowResultModal(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowResultModal(true);
    }, activeMatchWinner === 'draw' ? 420 : 1150);
    return () => window.clearTimeout(timer);
  }, [effectiveScreen, activeMatchWinner, lobby.matchNumber, activeGameId]);

  useEffect(() => {
    if (effectiveScreen !== 'PLAYING' || activeMatchWinner === null) return;
    const key = `${lobby.matchNumber}:${activeGameId}`;
    if (lastScoredMatchRef.current === key) return;
    lastScoredMatchRef.current = key;

    if (activeMatchWinner === 0 || activeMatchWinner === 1) {
      setSeriesWins((prev) =>
        activeMatchWinner === 0 ? [prev[0] + 1, prev[1]] : [prev[0], prev[1] + 1]
      );
    }

    if (skipNextStatsRef.current) {
      skipNextStatsRef.current = false;
      return;
    }

    // Record local stats & win streak for human players
    if (mySlot !== null || playMode === 'local') {
      const refSlot: PlayerSlot = mySlot ?? 0;
      const oppSlot: PlayerSlot = refSlot === 0 ? 1 : 0;
      const outcome: 'win' | 'loss' | 'draw' =
        activeMatchWinner === 'draw'
          ? 'draw'
          : activeMatchWinner === refSlot
          ? 'win'
          : 'loss';
      const oppSeat = lobby.seats[oppSlot];
      const oppLabel =
        oppSeat.kind === 'bot'
          ? `Bot (${oppSeat.botDifficulty ?? lobby.settings.botDifficulty})`
          : playMode === 'local'
          ? oppSlot === 0
            ? 'Seat 1'
            : 'Seat 2'
          : 'Opponent';
      const myCaps =
        activeGameId === 'guti16'
          ? guti16State.captured[refSlot]
          : activeGameId === 'carrom'
          ? refSlot === 0
            ? carromState.pocketedWhite
            : carromState.pocketedBlack
          : 0;
      const oppCaps =
        activeGameId === 'guti16'
          ? guti16State.captured[oppSlot]
          : activeGameId === 'carrom'
          ? oppSlot === 0
            ? carromState.pocketedWhite
            : carromState.pocketedBlack
          : 0;
      const reason =
        activeGameId === 'guti16'
          ? guti16State.winReason === 'mutual_draw'
            ? 'Mutual Draw'
            : guti16State.winReason === 'captured_all'
            ? 'All 16 Captured'
            : guti16State.winReason === 'no_moves'
            ? 'No Legal Moves'
            : undefined
          : undefined;

      setStats((prev) =>
        recordMatchResult(prev, {
          gameId: activeGameId,
          outcome,
          mode: playMode,
          opponentLabel: oppLabel,
          myCaptures: myCaps,
          oppCaptures: oppCaps,
          reason,
        })
      );
    }
  }, [
    effectiveScreen,
    activeMatchWinner,
    lobby.matchNumber,
    lobby.seats,
    lobby.settings.botDifficulty,
    activeGameId,
    mySlot,
    playMode,
    guti16State.captured,
    guti16State.winReason,
    carromState.pocketedWhite,
    carromState.pocketedBlack,
  ]);

  const turnKey =
    activeGameId === 'guti3'
      ? `${lobby.matchNumber}:g3:${currentTurnSlot}:${guti3State.moveCount}`
      : activeGameId === 'guti16'
      ? `${lobby.matchNumber}:g16:${currentTurnSlot}:${guti16State.moveCount}:${guti16State.chainPiece ?? ''}`
      : `${lobby.matchNumber}:cr:${currentTurnSlot}:${carromState.shotCount}:${carromState.phase}`;

  const turnTimerRunning =
    effectiveScreen === 'PLAYING' &&
    lobby.settings.turnTimerEnabled &&
    activeMatchWinner === null &&
    currentSeatInfo.kind === 'human' &&
    (activeGameId !== 'carrom' || carromState.phase === 'aim');

  useEffect(() => {
    if (!turnTimerRunning) {
      setTurnSecondsLeft(TURN_TIMER_SEC);
      return;
    }
    setTurnSecondsLeft(TURN_TIMER_SEC);
    const interval = window.setInterval(() => {
      setTurnSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [turnTimerRunning, turnKey]);

  // Subtle low-timer tick warning for urgency
  useEffect(() => {
    if (turnTimerRunning && turnSecondsLeft > 0 && turnSecondsLeft <= 5) {
      sound.playTickWarning();
    }
  }, [turnTimerRunning, turnSecondsLeft]);

  useEffect(() => {
    if (!turnTimerRunning || !isHost || turnSecondsLeft > 0) return;
    if (activeGameId === 'guti3') {
      const move = chooseGuti3BotMove(guti3Ref.current, 'easy');
      if (move) {
        commitGuti3Move(move.from, move.to, currentTurnSlot);
        showBanner({ text: "Time's up — auto move", tone: 'gold' });
      }
      return;
    }
    if (activeGameId === 'guti16') {
      const choice = chooseGuti16BotMove(guti16Ref.current, 'easy');
      if (!choice) return;
      if ('endChain' in choice) {
        commitGuti16EndChain(currentTurnSlot);
      } else {
        commitGuti16Move(choice.from, choice.to, currentTurnSlot);
      }
      showBanner({ text: "Time's up — auto move", tone: 'gold' });
      return;
    }
    if (activeGameId === 'carrom') {
      const cur = carromRef.current;
      if (cur.phase !== 'aim' || cur.winner !== null) return;
      const nextTurn: PlayerSlot = cur.turn === 0 ? 1 : 0;
      const nextState: CarromState = {
        ...cur,
        turn: nextTurn,
        phase: 'aim',
        striker: {
          x: findClosestClearBaselineX(cur.striker.x, nextTurn, cur.coins),
          y: baselineYForSlot(nextTurn),
          vx: 0,
          vy: 0,
          pocketed: false,
        },
        lastEvent: {
          text: "Time's up — turn passed",
          player: cur.turn,
          tone: 'neutral',
          id: Date.now(),
        },
      };
      carromRef.current = nextState;
      setCarromState(nextState);
      setCarromPendingShot(null);
      setCarromStrikerPreview(null);
      showBanner({ text: "Time's up — turn passed", tone: 'neutral' });
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast({ type: 'CARROM_SYNC', state: nextState, seq: seqRef.current }, 'TCP');
      }
    }
  }, [
    turnTimerRunning,
    turnSecondsLeft,
    isHost,
    activeGameId,
    currentTurnSlot,
    commitGuti3Move,
    commitGuti16Move,
    commitGuti16EndChain,
    showBanner,
  ]);

  const handleUndo = () => {
    if (playMode === 'friends' || activeGameId === 'carrom') return;
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (activeGameId === 'guti3') {
      const stack = guti3HistoryRef.current;
      if (stack.length === 0) return;
      let nextStack = [...stack];
      let prevState = nextStack.pop()!;
      if (playMode === 'solo') {
        while (prevState.turn !== 0 && nextStack.length > 0) {
          prevState = nextStack.pop()!;
        }
        if (prevState.turn !== 0) return;
      }
      guti3HistoryRef.current = nextStack;
      setUndoCount(nextStack.length);
      guti3Ref.current = prevState;
      setGuti3State(prevState);
      sound.playSelect();
      return;
    }
    if (activeGameId === 'guti16') {
      const stack = guti16HistoryRef.current;
      if (stack.length === 0) return;
      let nextStack = [...stack];
      let prevState = nextStack.pop()!;
      if (playMode === 'solo') {
        while (prevState.turn !== 0 && nextStack.length > 0) {
          prevState = nextStack.pop()!;
        }
        if (prevState.turn !== 0) return;
      }
      guti16HistoryRef.current = nextStack;
      setUndoCount(nextStack.length);
      guti16Ref.current = prevState;
      setGuti16State(prevState);
      sound.playSelect();
    }
  };

  // ── User Actions ──
  const handleCreateFriendsRoom = (gameId: GameId) => {
    if (inFree4Talk && !isRoomOwner) return;
    playModeRef.current = 'friends';
    setPlayMode('friends');
    setSeriesWins([0, 0]);
    lastScoredMatchRef.current = null;
    const ownerId = meId ?? f4tSdk.getOwnerId();
    const freshLobby: LobbyState = {
      active: true,
      ownerId,
      gameId,
      screen: 'LOBBY',
      seats: [
        ownerId ? { slot: 0, kind: 'human', userId: ownerId } : { slot: 0, kind: 'empty' },
        { slot: 1, kind: 'empty' },
      ],
      spectatorIds: [],
      settings: {
        ...createDefaultSettings(),
        botDifficulty: soloDifficulty,
      },
      kickedUntil: {},
      matchNumber: 0,
    };
    setJoinedRoom(true);
    commitLobby(freshLobby);
    showBanner({ text: `${GAME_META[gameId].title} lobby opened`, tone: 'gold' });
  };

  const handleStartSolo = (gameId: GameId) => {
    playModeRef.current = 'solo';
    setPlayMode('solo');
    setSeriesWins([0, 0]);
    lastScoredMatchRef.current = null;
    const uid = meId ?? 'local-player';
    const settings: RoomSettings = {
      ...createDefaultSettings(),
      botDifficulty: soloDifficulty,
    };
    const nextLobby: LobbyState = {
      active: true,
      ownerId: uid,
      gameId,
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: uid },
        { slot: 1, kind: 'bot', botDifficulty: soloDifficulty },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 1,
    };
    initializeGameState(gameId, settings);
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
  };

  const handleStartLocal2P = (gameId: GameId) => {
    playModeRef.current = 'local';
    setPlayMode('local');
    setSeriesWins([0, 0]);
    lastScoredMatchRef.current = null;
    const settings = createDefaultSettings();
    const nextLobby: LobbyState = {
      active: true,
      ownerId: 'local-host',
      gameId,
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: 'local-p1' },
        { slot: 1, kind: 'human', userId: 'local-p2' },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 1,
    };
    initializeGameState(gameId, settings);
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
  };

  const handleGuestJoinRoom = () => {
    if (activeKickRemainingSec > 0) return;
    const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
    if (!ownerId || !inFree4Talk) return;
    f4tSdk.sendTo(ownerId, { type: 'REQ_JOIN' }, 'TCP');
  };

  const handleGuestWatchMatch = () => {
    if (activeKickRemainingSec > 0) return;
    const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
    if (!ownerId || !inFree4Talk) return;
    f4tSdk.sendTo(ownerId, { type: 'REQ_WATCH' }, 'TCP');
  };

  const handleLeaveRoom = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_LEAVE' }, 'TCP');
      setJoinedRoom(false);
      return;
    }
    handleCloseRoom();
  };

  const handleCloseRoom = () => {
    if (playMode === 'friends' && inFree4Talk && isRoomOwner) {
      f4tSdk.broadcast({ type: 'LOBBY_CLOSED' }, 'TCP');
    }
    const empty = createEmptyLobby(null, lobby.gameId);
    lobbyRef.current = empty;
    setLobby(empty);
    setJoinedRoom(false);
    setCarromPendingShot(null);
    setSeriesWins([0, 0]);
    lastScoredMatchRef.current = null;
    guti3HistoryRef.current = [];
    guti16HistoryRef.current = [];
    setUndoCount(0);
    setPlayMode('friends');
  };

  const handleSelectGame = (gameId: GameId) => {
    if (!isHost) return;
    setSeriesWins([0, 0]);
    lastScoredMatchRef.current = null;
    commitLobby({ ...lobby, gameId });
  };

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    if (!isHost) return;
    commitLobby({ ...lobby, settings: { ...lobby.settings, ...patch } });
  };

  const handleSit = (slot: PlayerSlot) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_SIT', slot }, 'TCP');
      return;
    }
    if (!meId) return;
    const cleared = removeUserFromLobby(lobby, meId);
    const seats: [SeatInfo, SeatInfo] = [{ ...cleared.seats[0] }, { ...cleared.seats[1] }];
    if (seats[slot].kind === 'empty') {
      seats[slot] = { slot, kind: 'human', userId: meId };
      commitLobby({ ...cleared, seats });
    }
  };

  const handleStand = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_STAND' }, 'TCP');
      return;
    }
    if (!meId) return;
    const cleared = removeUserFromLobby(lobby, meId);
    const spectators = cleared.spectatorIds.includes(meId)
      ? cleared.spectatorIds
      : [...cleared.spectatorIds, meId];
    commitLobby({ ...cleared, spectatorIds: spectators });
  };

  const handleAddBot = (slot: PlayerSlot) => {
    if (!isHost) return;
    const seats: [SeatInfo, SeatInfo] = [{ ...lobby.seats[0] }, { ...lobby.seats[1] }];
    seats[slot] = { slot, kind: 'bot', botDifficulty: lobby.settings.botDifficulty };
    commitLobby({ ...lobby, seats });
  };

  const handleRemoveBot = (slot: PlayerSlot) => {
    if (!isHost) return;
    const seats: [SeatInfo, SeatInfo] = [{ ...lobby.seats[0] }, { ...lobby.seats[1] }];
    seats[slot] = { slot, kind: 'empty' };
    commitLobby({ ...lobby, seats });
  };

  const handleKick = (targetId: string) => {
    if (!isHost || !targetId || targetId === meId) return;
    const until = Date.now() + KICK_COOLDOWN_MS;
    const stripped = removeUserFromLobby(lobby, targetId);
    const nextLobby: LobbyState = {
      ...stripped,
      kickedUntil: { ...stripped.kickedUntil, [targetId]: until },
    };
    commitLobby(nextLobby);
    if (inFree4Talk) {
      f4tSdk.sendTo(targetId, { type: 'KICKED', targetId, until }, 'TCP');
    }
    showBanner({ userId: targetId, suffix: 'kicked (30s cooldown)', tone: 'crimson' });
  };

  const handleStartMatch = () => {
    if (!isHost) return;
    const bothFilled = lobby.seats[0].kind !== 'empty' && lobby.seats[1].kind !== 'empty';
    if (!bothFilled) return;
    const fresh = initializeGameState(lobby.gameId, lobby.settings);
    const nextLobby: LobbyState = {
      ...lobby,
      screen: 'PLAYING',
      matchNumber: lobby.matchNumber + 1,
    };
    commitLobby(nextLobby);
    broadcastGameState(lobby.gameId, fresh);
  };

  const handleRematch = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_REMATCH' }, 'TCP');
      return;
    }
    const fresh = initializeGameState(lobby.gameId, lobby.settings);
    const nextLobby: LobbyState = {
      ...lobby,
      screen: 'PLAYING',
      matchNumber: lobby.matchNumber + 1,
    };
    commitLobby(nextLobby);
    broadcastGameState(lobby.gameId, fresh);
  };

  const handleBackToLobby = () => {
    if (playMode === 'solo' || playMode === 'local') {
      handleCloseRoom();
      return;
    }
    if (inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_LEAVE' }, 'TCP');
      setJoinedRoom(false);
      setCarromPendingShot(null);
      return;
    }
    commitLobby({ ...lobby, screen: 'LOBBY' });
    setCarromPendingShot(null);
  };

  // Board move dispatchers
  const handleGuti3Move = (from: number | null, to: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI3_MOVE', from, to }, 'TCP');
      return;
    }
    commitGuti3Move(from, to, mySlot ?? undefined);
  };

  const handleGuti16Move = (from: number, to: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI16_MOVE', from, to }, 'TCP');
      return;
    }
    commitGuti16Move(from, to, mySlot ?? undefined);
  };

  const handleGuti16EndChain = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI16_END_CHAIN' }, 'TCP');
      return;
    }
    commitGuti16EndChain(mySlot ?? undefined);
  };

  const handleCarromStrikerMove = (xNorm: number) => {
    const now = performance.now();
    if (now - lastBroadcastPreviewRef.current < 45) return;
    lastBroadcastPreviewRef.current = now;

    if (playMode === 'friends' && inFree4Talk) {
      if (!isRoomOwner) {
        const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
        if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_CARROM_STRIKER', xNorm }, 'UDP');
      } else {
        f4tSdk.broadcast(
          { type: 'CARROM_STRIKER_PREVIEW', xNorm, turn: carromRef.current.turn },
          'UDP'
        );
      }
    }
  };

  const handleCarromShoot = (sx: number, sy: number, vx: number, vy: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_CARROM_SHOT', sx, sy, vx, vy }, 'TCP');
      return;
    }
    launchCarromShot(sx, sy, vx, vy, mySlot ?? undefined, false);
  };

  const handleCarromShotSettled = useCallback(
    (finalSim: CarromState, telemetry: ShotTelemetry, shotId: number) => {
      // Only authoritative host/local resolves rules and broadcasts final snapshot
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && !f4tSdk.isMeOwner()) {
        // Guests simply wait ~150ms for Owner's CARROM_SYNC (already visually settled)
        setCarromPendingShot((prev) => (prev?.shotId === shotId ? null : prev));
        return;
      }

      const resolved = resolveCarromShotEnd(finalSim, telemetry);
      carromRef.current = resolved;
      setCarromState(resolved);
      setCarromPendingShot(null);

      if (resolved.lastEvent?.text) {
        showBanner({
          text: resolved.lastEvent.text,
          tone:
            resolved.lastEvent.tone === 'bad'
              ? 'crimson'
              : resolved.lastEvent.tone === 'queen' || resolved.lastEvent.tone === 'good'
              ? 'gold'
              : 'neutral',
        });
      }

      if (resolved.winner !== null) {
        sound.playWin();
        haptic([20, 30, 20]);
      }

      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast(
          { type: 'CARROM_SYNC', state: resolved, seq: seqRef.current },
          'TCP'
        );
      }
    },
    [showBanner]
  );

  // ── New feature handlers (Hint, Reaction, Draw Offer, Test Lab) ──
  const handleShowHint = () => {
    if (activeGameId !== 'guti16' || !canInteractBoard || guti16Ref.current.winner !== null) {
      showBanner({ text: 'Hint works on your turn in 16 Guti', tone: 'neutral' });
      return;
    }
    const suggestion = chooseGuti16BotMove(guti16Ref.current, 'hard');
    if (!suggestion) return;
    if ('endChain' in suggestion) {
      showBanner({ text: 'No more jumps — tap End Chain Turn', tone: 'gold' });
      return;
    }
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    setHintMove({ from: suggestion.from, to: suggestion.to });
    sound.playHint();
    hintTimerRef.current = window.setTimeout(() => {
      setHintMove(null);
      hintTimerRef.current = null;
    }, 4500);
  };

  const handleSendReaction = (emoji: string) => {
    const now = Date.now();
    if (now - lastReactionAtRef.current < 450) return;
    lastReactionAtRef.current = now;
    setReactionTrayOpen(false);
    spawnReaction(emoji, mySlot);
    if (playMode === 'friends' && inFree4Talk) {
      if (!isRoomOwner) {
        const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
        if (ownerId) {
          f4tSdk.sendTo(ownerId, { type: 'REACTION', emoji, fromSlot: mySlot }, 'UDP');
        }
      } else {
        f4tSdk.broadcast({ type: 'REACTION', emoji, fromSlot: mySlot }, 'UDP');
      }
    }
  };

  const handleOfferDraw = () => {
    if (activeGameId !== 'guti16' || guti16Ref.current.winner !== null) return;
    if (playMode !== 'friends') {
      setDrawModal({ mode: 'confirm-self', fromSlot: mySlot ?? 0 });
      sound.playDrawOffer();
      return;
    }
    if (!inFree4Talk) {
      setDrawModal({ mode: 'confirm-self', fromSlot: mySlot ?? 0 });
      return;
    }
    if (!isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) {
        f4tSdk.sendTo(ownerId, { type: 'REQ_DRAW_OFFER' }, 'TCP');
        setDrawOfferPending(true);
        showBanner({ text: 'Draw offer sent to opponent', tone: 'gold' });
      }
      return;
    }
    f4tSdk.broadcast({ type: 'DRAW_OFFERED', fromSlot: mySlot ?? 0 }, 'TCP');
    setDrawOfferPending(true);
    showBanner({ text: 'Draw offer sent to opponent', tone: 'gold' });
  };

  const handleAcceptDraw = () => {
    if (!drawModal) return;
    if (drawModal.mode === 'confirm-self') {
      commitGuti16MutualDraw();
      return;
    }
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_DRAW_RESPONSE', accept: true }, 'TCP');
      setDrawModal(null);
      return;
    }
    commitGuti16MutualDraw();
  };

  const handleDeclineDraw = () => {
    if (!drawModal) return;
    const wasIncoming = drawModal.mode === 'incoming';
    setDrawModal(null);
    if (wasIncoming && playMode === 'friends' && inFree4Talk) {
      if (!isRoomOwner) {
        const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
        if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_DRAW_RESPONSE', accept: false }, 'TCP');
      } else {
        f4tSdk.broadcast({ type: 'DRAW_DECLINED', bySlot: mySlot ?? 0 }, 'TCP');
      }
    }
  };

  // Temporary AI Studio Test Lab actions
  const handleStartChainJumpDemo = () => {
    const demoState = createChainJumpDemoState();
    const uid = meId ?? 'local-player';
    const settings: RoomSettings = {
      ...createDefaultSettings(),
      botDifficulty: soloDifficulty,
    };
    const nextLobby: LobbyState = {
      active: true,
      ownerId: uid,
      gameId: 'guti16',
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: uid },
        { slot: 1, kind: 'bot', botDifficulty: soloDifficulty },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: lobby.matchNumber + 1,
    };
    playModeRef.current = 'solo';
    setPlayMode('solo');
    guti16HistoryRef.current = [];
    setUndoCount(0);
    comboTrackRef.current = { player: null, count: 0 };
    clearHint();
    setPreviewResult(null);
    setDrawModal(null);
    guti16Ref.current = demoState;
    setGuti16State(demoState);
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
    showBanner({ text: 'Jump left bead up → right → diag for 3× combo!', tone: 'gold' });
  };

  const handleTestPreviewTimer = () => {
    if (effectiveScreen !== 'PLAYING') {
      handleStartChainJumpDemo();
    }
    setLobby((prev) => ({
      ...prev,
      settings: { ...prev.settings, turnTimerEnabled: true },
    }));
    window.setTimeout(() => setTurnSecondsLeft(8), 40);
    showBanner({ text: 'Timer Ring preview: 8s left', tone: 'gold' });
  };

  const handleTestRecordSampleWin = () => {
    setStats((prev) =>
      recordMatchResult(prev, {
        gameId: 'guti16',
        outcome: 'win',
        mode: 'solo',
        opponentLabel: 'Bot (medium)',
        myCaptures: 16,
        oppCaptures: 6,
        reason: 'All 16 Captured',
      })
    );
    showBanner({ text: 'Added sample win to Stats & Streak', tone: 'emerald' });
  };

  const handleTestPreviewResult = (outcome: 'win' | 'loss' | 'draw') => {
    if (effectiveScreen !== 'PLAYING') {
      handleStartChainJumpDemo();
    }
    const target: PlayerSlot | 'draw' =
      outcome === 'draw' ? 'draw' : outcome === 'win' ? (mySlot ?? 0) : (mySlot ?? 0) === 0 ? 1 : 0;
    setPreviewResult(target);
    if (outcome === 'draw') sound.playDrawOffer();
    else sound.playWin();
  };

  // Determine active winner & summary text for ResultModal
  const activeWinner: PlayerSlot | 'draw' | null =
    effectiveScreen !== 'PLAYING'
      ? null
      : activeGameId === 'guti3'
      ? guti3State.winner
      : activeGameId === 'guti16'
      ? guti16State.winner
      : carromState.winner;

  const modalWinner = previewResult ?? activeWinner;

  const resultSummary =
    activeGameId === 'guti3'
      ? modalWinner === 'draw'
        ? 'Three repeated board positions ended the game in a draw.'
        : 'Aligned three beads across the board to win the match.'
      : activeGameId === 'guti16'
      ? modalWinner === 'draw'
        ? guti16State.winReason === 'mutual_draw'
          ? 'Both players agreed to end this match in a draw.'
          : 'Eighty moves passed without a capture — match drawn.'
        : guti16State.winReason === 'captured_all' || previewResult !== null
        ? 'Captured all 16 opponent beads!'
        : 'Left the opponent with zero legal moves!'
      : 'Cleared all 9 coins with the Red Queen decided!';

  const getFallbackSeatName = (slot: PlayerSlot): string => {
    const seat = lobby.seats[slot];
    if (seat.kind === 'bot') return 'Bot';
    if (playMode === 'local') return slot === 0 ? 'Seat 1' : 'Seat 2';
    if (seat.userId && seat.userId === meId) return 'You';
    return slot === 0 ? 'Seat 1' : 'Seat 2';
  };

  // ── Free4Talk Minimized Mode Bar ──
  if (isMinimized) {
    const activeTurnSeat = lobby.seats[currentTurnSlot];
    return (
      <div className="h-[100dvh] w-full bg-[#1a100c] border border-[#4f3529] px-3 flex items-center justify-between gap-2 font-f4t overflow-hidden">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold text-[#e8b838] whitespace-nowrap truncate">
            {lobby.active ? GAME_META[lobby.gameId].title : CURRENT_VARIANT.name}
          </span>
          {lobby.active && lobby.screen === 'PLAYING' && (
            <>
              <span aria-hidden="true" className="text-[#4a806f]">·</span>
              <div className="flex items-center gap-1 min-w-0">
                <F4TName
                  userId={activeTurnSeat.userId}
                  fallbackLabel={getFallbackSeatName(currentTurnSlot)}
                  isBot={activeTurnSeat.kind === 'bot'}
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[74px]"
                  fontSize="12px"
                  fontWeight="700"
                  lineHeight="16px"
                  color="#F4F1E8"
                  textAlign="right"
                />
                <span className="inline-flex h-[16px] items-center text-[12px] leading-[16px] text-[#d6e4dc] whitespace-nowrap">
                  &apos;s turn
                </span>
              </div>
            </>
          )}
        </div>
        <span className="text-xs font-semibold text-[#b4cabf] whitespace-nowrap shrink-0 tabular-nums">
          {lobby.screen === 'PLAYING'
            ? activeGameId === 'guti16'
              ? `${guti16State.counts[0]}-${guti16State.counts[1]}`
              : activeGameId === 'carrom'
              ? `${carromState.pocketedWhite}-${carromState.pocketedBlack}`
              : `Move ${guti3State.moveCount}`
            : lobby.active
            ? 'Lobby'
            : 'Ready'}
        </span>
      </div>
    );
  }

  const matchHud =
    effectiveScreen === 'PLAYING' ? (
      <div className="flex items-center justify-center gap-1 sm:gap-2 min-w-0">
        {/* Seat 0 avatar-only compact pill */}
        <div
          title={getFallbackSeatName(0)}
          className={`h-7 sm:h-[30px] rounded-full pl-0.5 pr-1.5 sm:pr-2 border flex items-center gap-1 transition shrink-0 ${
            activeWinner === 0
              ? 'bg-[#3d281f] border-[#d99b38] win-seat-highlight'
              : currentTurnSlot === 0 && activeWinner === null
              ? 'bg-[#322018] border-[#d99b38] shadow-[0_0_8px_rgba(217,155,56,0.28)]'
              : 'bg-[#1c110d] border-[#4f3529]'
          }`}
        >
          <AvatarTimerRing
            userId={lobby.seats[0].userId}
            isBot={lobby.seats[0].kind === 'bot'}
            inFree4Talk={inFree4Talk && playMode === 'friends'}
            active={turnTimerRunning && currentTurnSlot === 0}
            secondsLeft={turnSecondsLeft}
            totalSeconds={TURN_TIMER_SEC}
            sizePx={22}
          />
          {activeGameId !== 'guti3' && (
            <span className="text-[10px] sm:text-[11px] font-bold text-[#e8d5bd] tabular-nums shrink-0 leading-none">
              {activeGameId === 'guti16'
                ? guti16State.counts[0]
                : `${carromState.pocketedWhite}/9`}
            </span>
          )}
          <span
            className="w-2 h-2 rounded-full bg-[#f4e4bd] border border-[#8b6b23] shrink-0"
            aria-hidden="true"
          />
        </div>

        {/* Center score (+ stacked timer seconds when running) & compact action icons */}
        <div className="flex items-center gap-1 shrink-0">
          {(playMode === 'solo' || playMode === 'local') && activeGameId !== 'carrom' && (
            <button
              type="button"
              disabled={undoCount === 0 || activeWinner !== null}
              onClick={handleUndo}
              title="Undo move"
              className="w-[22px] h-[22px] sm:w-6 sm:h-6 rounded-md bg-[#261812] border border-[#6e4c34] text-[#ccb59c] hover:text-[#d99b38] hover:border-[#d99b38] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition cursor-pointer"
              aria-label="Undo move"
            >
              <Undo2 className="w-3 h-3" />
            </button>
          )}
          <div className="flex flex-col items-center justify-center min-w-[26px] leading-none px-0.5">
            <span
              className="text-[11px] sm:text-xs font-bold text-[#e8b838] tabular-nums whitespace-nowrap leading-none"
              title="Series score"
            >
              {seriesWins[0]}–{seriesWins[1]}
            </span>
            {turnTimerRunning && (
              <span
                className={`text-[9px] font-bold tabular-nums leading-none mt-[2px] ${
                  turnSecondsLeft <= 7
                    ? 'text-[#f87171]'
                    : turnSecondsLeft <= 12
                    ? 'text-[#fbbf24]'
                    : 'text-[#e8b838]/90'
                }`}
              >
                {turnSecondsLeft}s
              </span>
            )}
          </div>
          {activeGameId === 'carrom' && (
            <span
              title={
                carromState.queenStatus === 'on_board'
                  ? 'Queen on board'
                  : carromState.queenStatus === 'pending_0'
                  ? 'Cover Queen (Seat 1)'
                  : carromState.queenStatus === 'pending_1'
                  ? 'Cover Queen (Seat 2)'
                  : carromState.queenStatus === 'covered_0'
                  ? 'Queen covered by Seat 1'
                  : 'Queen covered by Seat 2'
              }
              className={`inline-flex items-center gap-0.5 h-5 px-1 rounded border text-[9px] font-bold leading-none shrink-0 ${
                carromState.queenStatus.startsWith('pending')
                  ? 'bg-[#3d1f14] border-[#e8b838] text-[#fde047]'
                  : carromState.queenStatus.startsWith('covered')
                  ? 'bg-[#1f3d2f] border-[#34c77b] text-[#bbf7d0]'
                  : 'bg-[#261812] border-[#6e4c34] text-[#fca5a5]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] shrink-0" aria-hidden="true" />
              Q
            </span>
          )}
          {isHost && (
            <button
              type="button"
              onClick={handleRematch}
              title="Restart match"
              className="w-[22px] h-[22px] sm:w-6 sm:h-6 rounded-md bg-[#261812] border border-[#6e4c34] text-[#ccb59c] hover:text-[#d99b38] hover:border-[#d99b38] flex items-center justify-center transition cursor-pointer"
              aria-label="Restart match"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Seat 1 avatar-only compact pill */}
        <div
          title={getFallbackSeatName(1)}
          className={`h-7 sm:h-[30px] rounded-full pl-1.5 sm:pl-2 pr-0.5 border flex items-center gap-1 transition shrink-0 ${
            activeWinner === 1
              ? 'bg-[#3d281f] border-[#d99b38] win-seat-highlight'
              : currentTurnSlot === 1 && activeWinner === null
              ? 'bg-[#322018] border-[#d99b38] shadow-[0_0_8px_rgba(217,155,56,0.28)]'
              : 'bg-[#1c110d] border-[#4f3529]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 border ${
              activeGameId === 'carrom'
                ? 'bg-[#25262a] border-[#9ca3af]'
                : 'bg-[#c93531] border-[#fca5a5]'
            }`}
            aria-hidden="true"
          />
          {activeGameId !== 'guti3' && (
            <span className="text-[10px] sm:text-[11px] font-bold text-[#e8d5bd] tabular-nums shrink-0 leading-none">
              {activeGameId === 'guti16'
                ? guti16State.counts[1]
                : `${carromState.pocketedBlack}/9`}
            </span>
          )}
          <AvatarTimerRing
            userId={lobby.seats[1].userId}
            isBot={lobby.seats[1].kind === 'bot'}
            inFree4Talk={inFree4Talk && playMode === 'friends'}
            active={turnTimerRunning && currentTurnSlot === 1}
            secondsLeft={turnSecondsLeft}
            totalSeconds={TURN_TIMER_SEC}
            sizePx={22}
          />
        </div>
      </div>
    ) : null;

  return (
    <div
      className="app-root font-f4t"
      style={{
        ...(activeTemplate.cssVars as React.CSSProperties),
        background: activeTemplate.rootBg,
        color: activeTemplate.textMain,
        fontFamily: activeTemplate.bodyFont,
      }}
    >
      {/* Ultra-Compact Single-Row Top Bar with centered avatar-only match HUD & integrated timer border */}
      <header
        className="compact-header relative shrink-0 flex items-center justify-between gap-1 sm:gap-2 px-1.5 sm:px-3 py-1.5 min-h-[44px]"
        style={{
          backgroundColor: activeTemplate.headerBg,
          borderBottom: `1px solid ${activeTemplate.headerBorder}`,
        }}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
          {effectiveScreen !== 'TITLE' && (
            <button
              type="button"
              onClick={effectiveScreen === 'PLAYING' ? handleBackToLobby : handleLeaveRoom}
              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-80"
              style={{ color: activeTemplate.textMain }}
              aria-label={effectiveScreen === 'PLAYING' ? 'Back to lobby' : 'Back to home'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          {IS_SINGLE_GAME && (
            <img
              src="./logo.png"
              alt={`${CURRENT_VARIANT.name} logo`}
              width={20}
              height={20}
              referrerPolicy="no-referrer"
              className={`w-5 h-5 rounded-full object-contain shrink-0 ${
                effectiveScreen === 'PLAYING' ? 'hidden sm:block' : 'block'
              }`}
            />
          )}
          <span
            className={`text-[13px] sm:text-[14px] font-bold tracking-tight whitespace-nowrap shrink-0 ${
              effectiveScreen === 'PLAYING' ? 'hidden md:inline' : 'inline'
            }`}
            style={{ color: activeTemplate.textMain, fontFamily: activeTemplate.displayFont }}
          >
            {CURRENT_VARIANT.name}
          </span>
        </div>

        {/* Centered avatar-only match HUD on ALL screen sizes during active match */}
        {effectiveScreen === 'PLAYING' && (
          <div className="flex items-center justify-center flex-1 min-w-0 px-0.5">
            {matchHud}
          </div>
        )}

        <div ref={settingsMenuRef} className="relative flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setSettingsMenuOpen((v) => !v)}
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center cursor-pointer transition hover:opacity-90"
            style={{
              backgroundColor: settingsMenuOpen
                ? '#3b2518'
                : activeTemplate.surfaceSubtle,
              border: `1px solid ${
                settingsMenuOpen ? '#d99b38' : activeTemplate.headerBorder
              }`,
              color: settingsMenuOpen ? '#fde68a' : activeTemplate.textMain,
            }}
            aria-label="Open settings menu"
            aria-expanded={settingsMenuOpen}
            aria-haspopup="menu"
            title="Settings"
          >
            <Settings
              className={`w-4 h-4 sm:w-3.5 sm:h-3.5 transition-transform duration-200 ${
                settingsMenuOpen ? 'rotate-45' : ''
              }`}
            />
          </button>

          {settingsMenuOpen && (
            <div
              role="menu"
              aria-label="Settings menu"
              className="absolute right-0 top-[calc(100%+8px)] z-50 w-[196px] rounded-xl bg-[#20130e]/98 backdrop-blur-md border border-[#6e4c34] shadow-[0_18px_42px_rgba(0,0,0,0.68)] p-1.5 flex flex-col gap-0.5 fade-in-slide font-f4t"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  setStatsOpen(true);
                }}
                className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-left text-xs font-semibold text-[#f8efe2] hover:bg-[#322018] transition cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#d99b38] shrink-0" />
                <span>Stats &amp; History</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  setThemeOpen(true);
                }}
                className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-left text-xs font-semibold text-[#f8efe2] hover:bg-[#322018] transition cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-[#d99b38] shrink-0" />
                <span>Board &amp; Guti Style</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  setRulesOpenFor(effectiveScreen === 'TITLE' ? selectedTitleGame : activeGameId);
                }}
                className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-left text-xs font-semibold text-[#f8efe2] hover:bg-[#322018] transition cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#d99b38] shrink-0" />
                <span>Game Rules</span>
              </button>

              <div className="my-1 h-px bg-[#6e4c34]/40" />

              <button
                type="button"
                role="menuitem"
                onClick={() => setMuted(sound.toggleMute())}
                className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#f8efe2] hover:bg-[#322018] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#fca5a5] shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#34c77b] shrink-0" />
                  )}
                  <span>Sound</span>
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                    muted
                      ? 'bg-[#461817] text-[#fca5a5]'
                      : 'bg-[#173d2d] text-[#86efac]'
                  }`}
                >
                  {muted ? 'Off' : 'On'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Sleek turn timer progress bar integrated into the header bottom border */}
        {effectiveScreen === 'PLAYING' && turnTimerRunning && activeWinner === null && (
          <div
            className="pointer-events-none absolute left-0 right-0 bottom-[-1px] h-[3px] bg-[#2a1a12]/90 overflow-hidden"
            aria-hidden="true"
          >
            <div
              className={`h-full transition-[width,background-color] duration-1000 linear ${
                turnSecondsLeft <= 7
                  ? 'bg-[#ef4444] shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                  : turnSecondsLeft <= 12
                  ? 'bg-[#f59e0b] shadow-[0_0_6px_rgba(245,158,11,0.65)]'
                  : 'bg-[#d99b38] shadow-[0_0_6px_rgba(217,155,56,0.5)]'
              }`}
              style={{ width: `${(turnSecondsLeft / TURN_TIMER_SEC) * 100}%` }}
            />
          </div>
        )}
      </header>

      {/* Floating event banner (pure translate animation, ZERO scale overshoot!) */}
      {banner && (
        <div
          key={banner.id}
          className={`banner-anim pointer-events-none fixed left-1/2 top-[14%] sm:top-[18%] z-40 max-w-[94vw] px-4 py-2 rounded-xl border shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center gap-1.5 text-[13px] font-bold leading-[18px] ${
            banner.tone === 'crimson'
              ? 'bg-[#461817] border-[#a83b36] text-[#ffe5e3]'
              : banner.tone === 'gold'
              ? 'bg-[#362b0c] border-[#e8b838] text-[#fff4c9]'
              : banner.tone === 'emerald'
              ? 'bg-[#0e3828] border-[#34c77b] text-[#dcffec]'
              : 'bg-[#103028] border-[#286353] text-[#f4f1e8]'
          }`}
        >
          {banner.prefix && (
            <span className="inline-flex h-[18px] items-center leading-[18px] whitespace-nowrap">
              {banner.prefix}
            </span>
          )}
          {banner.userId && (
            <F4TName
              userId={banner.userId}
              fallbackLabel="Player"
              inFree4Talk={inFree4Talk}
              widthClass="w-[88px]"
              fontSize="13px"
              fontWeight="700"
              lineHeight="18px"
              color={
                banner.tone === 'crimson'
                  ? '#FFE5E3'
                  : banner.tone === 'gold'
                  ? '#FFF4C9'
                  : banner.tone === 'emerald'
                  ? '#DCFFEC'
                  : '#F4F1E8'
              }
              textAlign={banner.prefix ? 'left' : 'right'}
            />
          )}
          {banner.suffix && (
            <span className="inline-flex h-[18px] items-center leading-[18px] whitespace-nowrap">
              {banner.suffix}
            </span>
          )}
          {banner.text && (
            <span className="inline-flex h-[18px] items-center leading-[18px] truncate">
              {banner.text}
            </span>
          )}
        </div>
      )}

      {/* ─── TITLE SCREEN ────────────────────────────────────────────────── */}
      {effectiveScreen === 'TITLE' && (
        <main className="flex-1 min-h-0 overflow-y-auto nice-scroll px-3 sm:px-6 py-5 sm:py-8 flex flex-col items-center justify-center">
          <div className="w-full max-w-[840px] flex flex-col gap-5 sm:gap-6">
            {!IS_SINGLE_GAME && (
              <div className="text-center flex flex-col items-center gap-2">
                <h1
                  className="text-[clamp(1.65rem,3.6vw,2.35rem)] font-bold tracking-tight leading-tight"
                  style={{
                    color: activeTemplate.textMain,
                    fontFamily: activeTemplate.displayFont,
                  }}
                >
                  {CURRENT_VARIANT.heroTitle}
                </h1>
              </div>
            )}

            {/* Guest waiting / Join / Watch Match card inside Free4Talk */}
            {inFree4Talk && !isRoomOwner ? (
              <div className="w-full max-w-[380px] mx-auto">
                {!lobby.active ? (
                  <MatchEntryCard
                    template={activeTemplate}
                    mode="guest-waiting"
                    title={CURRENT_VARIANT.name}
                    logoSrc="./logo.png"
                    inFree4Talk={inFree4Talk}
                  />
                ) : (
                  <MatchEntryCard
                    template={activeTemplate}
                    mode={
                      lobby.seats.some((s) => s.kind === 'empty') &&
                      lobby.screen !== 'PLAYING'
                        ? 'guest-open'
                        : 'guest-live'
                    }
                    title={GAME_META[lobby.gameId].title}
                    logoSrc={GAME_LOGO_SRC[lobby.gameId]}
                    ownerId={lobby.ownerId}
                    ownerFallbackLabel="Owner"
                    inFree4Talk={inFree4Talk}
                    seatedCount={lobby.seats.filter((s) => s.kind !== 'empty').length}
                    isPlaying={lobby.screen === 'PLAYING'}
                    kickRemainingSec={activeKickRemainingSec}
                    onJoin={handleGuestJoinRoom}
                    onWatch={handleGuestWatchMatch}
                  />
                )}
              </div>
            ) : (
              /* Owner (in Free4Talk) OR Standalone mode */
              <div
                className={
                  IS_SINGLE_GAME
                    ? 'w-full max-w-[380px] mx-auto grid grid-cols-1 gap-4'
                    : 'grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch'
                }
              >
                {GAME_ORDER.map((id) => {
                  const meta = GAME_META[id];
                  const mode: EntryCardMode =
                    inFree4Talk && isRoomOwner
                      ? ownerTab === 'friends'
                        ? 'host-friends'
                        : 'host-solo'
                      : 'standalone';
                  return (
                    <div key={id} onClick={() => setSelectedTitleGame(id)}>
                      <MatchEntryCard
                        template={activeTemplate}
                        mode={mode}
                        title={meta.title}
                        logoSrc={GAME_LOGO_SRC[id]}
                        inFree4Talk={inFree4Talk}
                        soloDifficulty={soloDifficulty}
                        onSelectOwnerTab={setOwnerTab}
                        onSelectDifficulty={setSoloDifficulty}
                        onCreateMatch={() => handleCreateFriendsRoom(id)}
                        onPlaySolo={() => handleStartSolo(id)}
                        onPlayLocal2P={() => handleStartLocal2P(id)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {/* ─── LOBBY SCREEN ────────────────────────────────────────────────── */}
      {effectiveScreen === 'LOBBY' && (
        <LobbyPanel
          lobby={lobby}
          inFree4Talk={inFree4Talk}
          meId={meId}
          isOwner={isHost}
          template={activeTemplate}
          onSelectGame={handleSelectGame}
          onUpdateSettings={handleUpdateSettings}
          onSit={handleSit}
          onStand={handleStand}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onKick={handleKick}
          onStart={handleStartMatch}
          onCloseRoom={handleCloseRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* ─── ACTIVE GAME TABLE ───────────────────────────────────────────── */}
      {effectiveScreen === 'PLAYING' && (
        <main className="compact-game-pad flex-1 min-h-0 px-2 sm:px-4 py-1.5 sm:py-2 flex flex-col items-center gap-1 overflow-hidden">
          {activeWinner !== null ? (
            <div className="shrink-0 flex items-center justify-center text-xs font-bold leading-[16px] text-[#e8b838] fade-in-slide">
              {activeWinner === 'draw' ? 'Match Drawn' : 'Winning Move!'}
            </div>
          ) : playMode === 'friends' && mySlot === null ? (
            <div className="shrink-0 flex items-center justify-center text-[11px] font-semibold leading-[15px] text-[#b4cabf]">
              Spectating
            </div>
          ) : null}

          {/* Game Board Area */}
          <div key={`${activeGameId}-${lobby.matchNumber}`} className="flex-1 min-h-0 w-full flex items-center justify-center board-enter">
            {activeGameId === 'guti3' && (
              <Guti3Board
                state={guti3State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                boardThemeId={themePrefs.gutiBoard}
                pieceThemeId={themePrefs.gutiPieces}
                onMove={handleGuti3Move}
              />
            )}
            {activeGameId === 'guti16' && (
              <Guti16Board
                state={guti16State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                boardThemeId={themePrefs.gutiBoard}
                pieceThemeId={themePrefs.gutiPieces}
                hintMove={hintMove}
                comboEvent={comboEvent}
                reactions={reactions}
                onMove={handleGuti16Move}
                onEndChain={handleGuti16EndChain}
              />
            )}
            {activeGameId === 'carrom' && (
              <CarromBoard
                state={carromState}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                flipForP2={lobby.settings.carromFlipView && playMode === 'friends'}
                boardThemeId={themePrefs.carromBoard}
                coinThemeId={themePrefs.carromCoins}
                pendingShot={carromPendingShot}
                strikerPreviewXNorm={carromStrikerPreview}
                onStrikerMove={handleCarromStrikerMove}
                onShoot={handleCarromShoot}
                onShotSettled={handleCarromShotSettled}
              />
            )}
          </div>

          {/* Slim Quick Controls Bar for 16 Guti (Hint, Reactions, Timer, Draw) */}
          {activeGameId === 'guti16' && activeWinner === null && (
            <div className="relative shrink-0 flex items-center justify-center gap-1.5 pb-0.5 compact-hide-landscape">
              {reactionTrayOpen && (
                <div className="absolute bottom-9 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-[#20130e]/95 border border-[#d99b38]/65 shadow-[0_10px_28px_rgba(0,0,0,0.55)] fade-in-slide">
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSendReaction(emoji)}
                      className="w-8 h-8 rounded-full hover:bg-[#3a251c] active:scale-90 transition text-lg leading-none flex items-center justify-center cursor-pointer"
                      aria-label={`Send ${emoji} reaction`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleShowHint}
                disabled={!canInteractBoard}
                className="font-f4t h-7 px-2.5 rounded-full bg-[#261812] border border-[#6e4c34]/75 text-[#e8d5bd] hover:border-[#38bdf8] hover:text-[#7dd3fc] disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                title="Show best move hint"
              >
                <Lightbulb className="w-3 h-3 text-[#38bdf8]" />
                <span>Hint</span>
              </button>

              <button
                type="button"
                onClick={() => setReactionTrayOpen((v) => !v)}
                className={`font-f4t h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  reactionTrayOpen
                    ? 'bg-[#3b2518] border-[#d99b38] text-[#fde68a]'
                    : 'bg-[#261812] border-[#6e4c34]/75 text-[#e8d5bd] hover:border-[#d99b38]'
                }`}
                title="Send quick reaction emoji"
              >
                <Smile className="w-3 h-3 text-[#facc15]" />
                <span>React</span>
              </button>

              {isHost && (
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSettings({
                      turnTimerEnabled: !lobby.settings.turnTimerEnabled,
                    })
                  }
                  className={`font-f4t h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                    lobby.settings.turnTimerEnabled
                      ? 'bg-[#3b2518] border-[#d99b38] text-[#fde68a]'
                      : 'bg-[#261812] border-[#6e4c34]/75 text-[#e8d5bd] hover:border-[#d99b38]'
                  }`}
                  title="Toggle 30s turn timer ring"
                >
                  <Clock className="w-3 h-3 text-[#d99b38]" />
                  <span>{lobby.settings.turnTimerEnabled ? 'Timer On' : 'Timer'}</span>
                </button>
              )}

              {(mySlot !== null || playMode === 'local') && (
                <button
                  type="button"
                  disabled={drawOfferPending}
                  onClick={handleOfferDraw}
                  className="font-f4t h-7 px-2.5 rounded-full bg-[#261812] border border-[#6e4c34]/75 text-[#e8d5bd] hover:border-[#d99b38] disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                  title="Offer a draw"
                >
                  <Handshake className="w-3 h-3 text-[#d99b38]" />
                  <span>{drawOfferPending ? 'Sent…' : 'Draw'}</span>
                </button>
              )}
            </div>
          )}
        </main>
      )}

      {/* Match Result Modal (delayed ~1.15s so players see the winning move clearly) */}
      {((activeWinner !== null && showResultModal) || previewResult !== null) && modalWinner !== null && (
        <ResultModal
          gameId={activeGameId}
          winner={modalWinner}
          summaryText={resultSummary}
          seats={lobby.seats}
          inFree4Talk={inFree4Talk && playMode === 'friends'}
          canRematch={isHost || playMode !== 'friends'}
          seriesScore={seriesWins}
          winStreak={stats.currentStreak}
          isMyWin={
            modalWinner !== 'draw' &&
            (playMode === 'local' ? modalWinner === 0 : modalWinner === mySlot)
          }
          backLabel={playMode === 'friends' && inFree4Talk && !isRoomOwner ? 'Leave Table' : 'Back to Lobby'}
          onRematch={() => {
            setPreviewResult(null);
            handleRematch();
          }}
          onBackToLobby={() => {
            setPreviewResult(null);
            handleBackToLobby();
          }}
          onOpenStats={() => {
            setPreviewResult(null);
            setStatsOpen(true);
          }}
        />
      )}

      {/* Draw Offer Modal */}
      {drawModal && (
        <DrawOfferModal
          mode={drawModal.mode}
          senderLabel={
            drawModal.fromSlot !== null
              ? getFallbackSeatName(drawModal.fromSlot)
              : 'Opponent'
          }
          onAccept={handleAcceptDraw}
          onDecline={handleDeclineDraw}
        />
      )}

      {/* Stats & Match History Modal */}
      {statsOpen && (
        <StatsModal
          stats={stats}
          onClear={() => setStats(clearStats())}
          onClose={() => setStatsOpen(false)}
        />
      )}

      {/* Rules Modal */}
      {rulesOpenFor !== null && (
        <RulesModal gameId={rulesOpenFor} onClose={() => setRulesOpenFor(null)} />
      )}

      {/* Board & Guti Style Picker */}
      {themeOpen && (
        <ThemePickerModal
          initialTab={effectiveScreen === 'TITLE' ? selectedTitleGame : activeGameId}
          prefs={themePrefs}
          onChange={handleThemeChange}
          onClose={() => setThemeOpen(false)}
        />
      )}

      {/* Temporary AI Studio Feature Test Lab — strictly hidden in Free4Talk & production builds */}
      {!inFree4Talk &&
        (import.meta.env.DEV ||
          (typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' ||
              window.location.hostname === '127.0.0.1' ||
              window.location.hostname.endsWith('.run.app')))) &&
        !(
          typeof document !== 'undefined' &&
          document.referrer.includes('free4talk.com')
        ) &&
        !(
          typeof window !== 'undefined' &&
          Array.from(
            (window.location as unknown as { ancestorOrigins?: DOMStringList })
              .ancestorOrigins ?? []
          ).some((origin) => origin.includes('free4talk.com'))
        ) && (
          <DevTestDock
            isPlayingGuti16={effectiveScreen === 'PLAYING' && activeGameId === 'guti16'}
            onStartChainJumpDemo={handleStartChainJumpDemo}
            onTriggerCombo={(count) => {
              if (effectiveScreen !== 'PLAYING') {
                handleStartChainJumpDemo();
              }
              triggerCombo(count, false);
            }}
            onSendTestReaction={() => {
              if (effectiveScreen !== 'PLAYING') {
                handleStartChainJumpDemo();
              }
              const emoji =
                QUICK_REACTIONS[Math.floor(Math.random() * QUICK_REACTIONS.length)];
              spawnReaction(emoji, 1, 'Opponent');
            }}
            onPreviewTimerLow={handleTestPreviewTimer}
            onTriggerHint={() => {
              if (effectiveScreen !== 'PLAYING') {
                handleStartChainJumpDemo();
                window.setTimeout(() => {
                  const s = chooseGuti16BotMove(guti16Ref.current, 'hard');
                  if (s && !('endChain' in s)) {
                    setHintMove({ from: s.from, to: s.to });
                    sound.playHint();
                  }
                }, 80);
                return;
              }
              handleShowHint();
            }}
            onTriggerDrawOffer={() => {
              if (effectiveScreen !== 'PLAYING') {
                handleStartChainJumpDemo();
              }
              setDrawModal({ mode: 'incoming', fromSlot: 1 });
              sound.playDrawOffer();
            }}
            onRecordSampleWin={handleTestRecordSampleWin}
            onOpenStats={() => setStatsOpen(true)}
            onPreviewResult={handleTestPreviewResult}
          />
        )}
    </div>
  );
}
