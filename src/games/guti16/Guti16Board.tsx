import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ComboEvent,
  Guti16State,
  PlayerSlot,
  ReactionBubble,
} from '../../types/game';
import {
  GUTI16_EDGES,
  GUTI16_NODES,
  getValidTargetsForGuti16Piece,
  playerHasAnyCapture,
} from './engine';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/haptics';
import {
  getGutiBoardTheme,
  getGutiPieceTheme,
  type GutiBoardThemeId,
  type GutiPieceThemeId,
} from '../../config/themes';

interface Guti16BoardProps {
  state: Guti16State;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  boardThemeId?: GutiBoardThemeId;
  pieceThemeId?: GutiPieceThemeId;
  hintMove?: { from: number; to: number } | null;
  comboEvent?: ComboEvent | null;
  reactions?: ReactionBubble[];
  onMove: (from: number, to: number) => void;
  onEndChain: () => void;
}

interface GlideState {
  from: number;
  to: number;
  player: PlayerSlot;
  isCapture: boolean;
  /** Optional custom starting coordinates in SVG viewBox space (for smooth drag snap-back). */
  startX?: number;
  startY?: number;
  duration: number;
}

const SPARK_VECTORS = [
  { sx: 0, sy: -26 },
  { sx: 23, sy: -13 },
  { sx: 23, sy: 13 },
  { sx: 0, sy: 26 },
  { sx: -23, sy: 13 },
  { sx: -23, sy: -13 },
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const CapturedTray: React.FC<{
  count: number;
  beadClass: string;
}> = ({ count, beadClass }) => {
  return (
    <div
      className={`h-[26px] min-w-[92px] max-w-[304px] px-2.5 rounded-full flex items-center justify-center gap-1.5 border transition-colors duration-200 ${
        count > 0
          ? 'bg-[#120a07]/72 border-[#6e4c34]/45 shadow-[inset_0_1px_4px_rgba(0,0,0,0.62)]'
          : 'bg-[#120a07]/38 border-[#6e4c34]/22 shadow-[inset_0_1px_3px_rgba(0,0,0,0.42)]'
      }`}
      aria-label={`Captured beads: ${count}`}
    >
      {count === 0 ? (
        <span
          className="h-[3px] w-10 rounded-full bg-[#6e4c34]/30"
          aria-hidden="true"
        />
      ) : (
        <>
          <div className="flex items-center -space-x-[3px] shrink-0">
            {Array.from({ length: count }).map((_, i) => (
              <span
                key={i}
                className={`w-[11px] h-[11px] sm:w-3 sm:h-3 rounded-full border shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.72),0_0_0_1px_rgba(248,239,226,0.24)] ${beadClass}`}
                aria-hidden="true"
              />
            ))}
          </div>
          <span className="font-f4t text-[11px] font-semibold text-[#e6d3bd] tabular-nums leading-none pl-0.5 shrink-0">
            ×{count}
          </span>
        </>
      )}
    </div>
  );
};

export const Guti16Board: React.FC<Guti16BoardProps> = ({
  state,
  canInteract,
  mySlot,
  boardThemeId = 'classic',
  pieceThemeId = 'classic',
  hintMove = null,
  comboEvent = null,
  reactions = [],
  onMove,
  onEndChain,
}) => {
  const boardTheme = getGutiBoardTheme(boardThemeId);
  const pieceTheme = getGutiPieceTheme(pieceThemeId);
  const isDarkBoard =
    boardThemeId === 'walnut' ||
    boardThemeId === 'emerald' ||
    boardThemeId === 'slate';

  // Rotate board 180° for Player 2 so each player always sees their own beads at the bottom
  const isFlipped = mySlot === 1;
  const displayNodes = useMemo(
    () =>
      GUTI16_NODES.map((n) =>
        isFlipped ? { ...n, x: 360 - n.x, y: 520 - n.y } : n
      ),
    [isFlipped]
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const boardFrameRef = useRef<HTMLDivElement | null>(null);
  const dragBeadRef = useRef<SVGGElement | null>(null);
  const dragLineRef = useRef<SVGLineElement | null>(null);
  const glideBeadRef = useRef<SVGGElement | null>(null);
  const glideInnerRef = useRef<SVGGElement | null>(null);
  const glideShadowRef = useRef<SVGCircleElement | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const dragRafRef = useRef<number | null>(null);

  const dragRef = useRef<{
    from: number;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    steps: number[];
    jumps: { from: number; mid: number; to: number }[];
    snapTarget: number | null;
  } | null>(null);

  const [selected, setSelected] = useState<number | null>(null);
  const [draggingFrom, setDraggingFrom] = useState<number | null>(null);
  const [dragInitPos, setDragInitPos] = useState<{ x: number; y: number } | null>(null);
  const [snapTarget, setSnapTarget] = useState<number | null>(null);
  const [glide, setGlide] = useState<GlideState | null>(null);
  const [captureFlash, setCaptureFlash] = useState<{ idx: number; key: number } | null>(null);
  const [landingRipple, setLandingRipple] = useState<{ idx: number; key: number } | null>(null);

  const lastMoveSeenRef = useRef<number>(state.moveCount);
  const skipNextGlideRef = useRef<boolean>(false);
  const fxCounterRef = useRef<number>(0);

  useEffect(() => {
    if (state.chainPiece !== null) {
      setSelected(state.chainPiece);
    } else {
      setSelected(null);
    }
    setDraggingFrom(null);
    setDragInitPos(null);
    setSnapTarget(null);
    dragRef.current = null;
  }, [state.turn, state.moveCount, state.chainPiece, state.winner]);

  // Smooth slide / capture-hop animation for moves that weren't just dragged directly
  useEffect(() => {
    if (state.moveCount > 0 && state.moveCount !== lastMoveSeenRef.current && state.lastMove) {
      lastMoveSeenRef.current = state.moveCount;
      const { from, to, player, captured } = state.lastMove;
      const isCapture = captured !== null;
      const fxKey = ++fxCounterRef.current;

      const timers: number[] = [];

      if (isCapture) {
        setCaptureFlash({ idx: captured, key: fxKey });
        timers.push(window.setTimeout(() => setCaptureFlash(null), 500));
      }

      if (skipNextGlideRef.current) {
        skipNextGlideRef.current = false;
        setLandingRipple({ idx: to, key: fxKey });
        timers.push(window.setTimeout(() => setLandingRipple(null), 380));
        return () => {
          timers.forEach((id) => window.clearTimeout(id));
        };
      }

      if (prefersReducedMotion()) {
        return () => {
          timers.forEach((id) => window.clearTimeout(id));
        };
      }

      const duration = isCapture ? 290 : 215;
      setGlide({ from, to, player, isCapture, duration });
      timers.push(
        window.setTimeout(() => {
          setGlide(null);
          setLandingRipple({ idx: to, key: fxKey });
        }, duration + 10)
      );
      timers.push(window.setTimeout(() => setLandingRipple(null), duration + 380));

      return () => {
        timers.forEach((id) => window.clearTimeout(id));
      };
    }
    lastMoveSeenRef.current = state.moveCount;
    skipNextGlideRef.current = false;
  }, [state.moveCount, state.lastMove]);

  // GPU-composited glide & parabolic capture hop via Web Animations API
  useEffect(() => {
    if (!glide) return;
    const outer = glideBeadRef.current;
    const inner = glideInnerRef.current;
    const shadow = glideShadowRef.current;
    if (!outer) return;

    const fromX = glide.startX ?? displayNodes[glide.from].x;
    const fromY = glide.startY ?? displayNodes[glide.from].y;
    const toPt = displayNodes[glide.to];

    const anims: Animation[] = [];

    if (typeof outer.animate === 'function') {
      const moveAnim = outer.animate(
        [
          { transform: `translate3d(${fromX}px, ${fromY}px, 0)` },
          { transform: `translate3d(${toPt.x}px, ${toPt.y}px, 0)` },
        ],
        {
          duration: glide.duration,
          easing: glide.isCapture
            ? 'cubic-bezier(0.25, 0.85, 0.35, 1)'
            : 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        }
      );
      anims.push(moveAnim);

      if (inner && typeof inner.animate === 'function') {
        const hopFrames = glide.isCapture
          ? [
              { transform: 'translate3d(0, 0, 0) scale(1)' },
              { transform: 'translate3d(0, -9px, 0) scale(1.26)', offset: 0.45 },
              { transform: 'translate3d(0, 0, 0) scale(0.96)', offset: 0.86 },
              { transform: 'translate3d(0, 0, 0) scale(1)' },
            ]
          : [
              { transform: 'scale(1.06)' },
              { transform: 'scale(1.02)', offset: 0.7 },
              { transform: 'scale(1)' },
            ];
        anims.push(
          inner.animate(hopFrames, {
            duration: glide.duration,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          })
        );
      }

      if (shadow && typeof shadow.animate === 'function' && glide.isCapture) {
        anims.push(
          shadow.animate(
            [
              { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 0.36 },
              { transform: 'translate3d(0, 7px, 0) scale(0.86)', opacity: 0.22, offset: 0.45 },
              { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 0.36 },
            ],
            {
              duration: glide.duration,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'forwards',
            }
          )
        );
      }
    } else {
      outer.style.transition = 'none';
      outer.style.transform = `translate3d(${fromX}px, ${fromY}px, 0)`;
      requestAnimationFrame(() => {
        if (!glideBeadRef.current) return;
        glideBeadRef.current.style.transition = `transform ${glide.duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        glideBeadRef.current.style.transform = `translate3d(${toPt.x}px, ${toPt.y}px, 0)`;
      });
    }

    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [glide, displayNodes]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
    };
  }, []);

  // Trigger subtle board shake without remounting SVG or interrupting bead animations
  useEffect(() => {
    if (!comboEvent || comboEvent.count < 2 || prefersReducedMotion()) return;
    const el = boardFrameRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { transform: 'translate3d(0, 0, 0)' },
        { transform: 'translate3d(-4px, 1px, 0)', offset: 0.18 },
        { transform: 'translate3d(4px, -1px, 0)', offset: 0.36 },
        { transform: 'translate3d(-3px, 1px, 0)', offset: 0.54 },
        { transform: 'translate3d(2px, 0, 0)', offset: 0.72 },
        { transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 320,
        easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)',
      }
    );
    return () => anim.cancel();
  }, [comboEvent]);

  const isMyInteractiveTurn =
    canInteract &&
    state.winner === null &&
    (mySlot === null || state.turn === mySlot);

  // Precompute jump-capable beads ONCE per state change
  const jumpCapableSet = useMemo(() => {
    const s = new Set<number>();
    if (!isMyInteractiveTurn) return s;
    for (const node of GUTI16_NODES) {
      if (state.board[node.idx] !== state.turn) continue;
      if (state.chainPiece !== null && state.chainPiece !== node.idx) continue;
      if (getValidTargetsForGuti16Piece(state, node.idx).jumps.length > 0) {
        s.add(node.idx);
      }
    }
    return s;
  }, [state, isMyInteractiveTurn]);

  const activeFrom = draggingFrom ?? selected;
  const activeTargets = useMemo(
    () =>
      activeFrom !== null
        ? getValidTargetsForGuti16Piece(state, activeFrom)
        : { steps: [], jumps: [] },
    [state, activeFrom]
  );

  const captureAvailable =
    isMyInteractiveTurn && playerHasAnyCapture(state, state.turn);

  const clientToSvg = (clientX: number, clientY: number) => {
    const rect = cachedRectRef.current ?? svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 180, y: 260 };
    return {
      x: ((clientX - rect.left) / rect.width) * 360,
      y: ((clientY - rect.top) / rect.height) * 520,
    };
  };

  const applyDragTransform = () => {
    dragRafRef.current = null;
    const d = dragRef.current;
    const el = dragBeadRef.current;
    if (!d || !el) return;
    el.style.transform = `translate3d(${d.x}px, ${d.y}px, 0)`;

    const line = dragLineRef.current;
    if (line) {
      const targetPt = d.snapTarget !== null ? displayNodes[d.snapTarget] : d;
      line.setAttribute('x2', String(targetPt.x));
      line.setAttribute('y2', String(targetPt.y));
    }
  };

  const handleEmptyTargetClick = (idx: number) => {
    if (!isMyInteractiveTurn) return;
    if (state.chainPiece !== null) {
      const jump = activeTargets.jumps.find((j) => j.to === idx);
      if (jump) {
        haptic([14, 22, 14]);
        onMove(state.chainPiece, idx);
      }
      return;
    }
    if (selected !== null && state.board[idx] === null) {
      const jump = activeTargets.jumps.find((j) => j.to === idx);
      const isStep = activeTargets.steps.includes(idx);
      if (jump || isStep) {
        haptic(jump ? [12, 20, 12] : 12);
        onMove(selected, idx);
        setSelected(null);
      }
    }
  };

  const handlePiecePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    idx: number
  ) => {
    if (!isMyInteractiveTurn) return;
    if (state.board[idx] !== state.turn) return;
    if (state.chainPiece !== null && state.chainPiece !== idx) return;
    e.stopPropagation();

    const svg = svgRef.current;
    cachedRectRef.current = svg ? svg.getBoundingClientRect() : null;
    const pt = clientToSvg(e.clientX, e.clientY);
    const targets = getValidTargetsForGuti16Piece(state, idx);

    try {
      svg?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture issues
    }

    dragRef.current = {
      from: idx,
      pointerId: e.pointerId,
      startX: pt.x,
      startY: pt.y,
      x: pt.x,
      y: pt.y,
      moved: false,
      steps: targets.steps,
      jumps: targets.jumps,
      snapTarget: null,
    };
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    d.x = pt.x;
    d.y = pt.y;

    if (!d.moved && Math.hypot(pt.x - d.startX, pt.y - d.startY) > 9) {
      d.moved = true;
      sound.playSelect();
      haptic(8);
      setSelected(d.from);
      setDraggingFrom(d.from);
      setDragInitPos({ x: pt.x, y: pt.y });
    }

    if (!d.moved) return;

    const allTargets = [...d.jumps.map((j) => j.to), ...d.steps];
    let best: number | null = null;
    let bestDist = 46;
    for (const t of allTargets) {
      const dist = Math.hypot(displayNodes[t].x - pt.x, displayNodes[t].y - pt.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = t;
      }
    }
    if (best !== d.snapTarget) {
      d.snapTarget = best;
      if (best !== null) haptic(5);
      setSnapTarget(best);
    }

    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(applyDragTransform);
    }
  };

  const handleBoardPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;

    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }

    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    const { from, moved, snapTarget: target, steps, jumps, x, y } = d;
    dragRef.current = null;
    cachedRectRef.current = null;
    setDraggingFrom(null);
    setDragInitPos(null);
    setSnapTarget(null);

    if (!moved) {
      // Crisp tap behavior with one-tap smart move
      if (state.chainPiece !== null) return;
      if (selected === from) {
        setSelected(null);
        return;
      }
      const totalMoves = steps.length + jumps.length;
      if (totalMoves === 1) {
        const dest = jumps[0]?.to ?? steps[0];
        haptic(jumps.length > 0 ? [12, 20, 12] : 12);
        onMove(from, dest);
        setSelected(null);
        return;
      }
      sound.playSelect();
      haptic(8);
      setSelected(from);
      return;
    }

    if (target !== null) {
      const isJump = jumps.some((j) => j.to === target);
      skipNextGlideRef.current = true;
      haptic(isJump ? [12, 20, 12] : 12);
      onMove(from, target);
      setSelected(null);
    } else {
      // Smooth elastic snap-back to origin when released off-target
      if (!prefersReducedMotion()) {
        const player = state.board[from] ?? state.turn;
        setGlide({
          from,
          to: from,
          player,
          isCapture: false,
          startX: x,
          startY: y,
          duration: 165,
        });
        window.setTimeout(() => {
          setGlide((cur) => (cur && cur.from === from && cur.to === from ? null : cur));
        }, 175);
      }
      setSelected(from);
    }
  };

  const hintText =
    state.winner !== null
      ? 'Match complete'
      : !canInteract
      ? 'Waiting for opponent'
      : state.chainPiece !== null
      ? 'Chain jump ready! Drag/tap target or End Chain'
      : selected !== null
      ? activeTargets.jumps.length > 0
        ? 'Drag or tap gold dot to capture'
        : activeTargets.steps.length > 0
        ? 'Drag or tap green dot to slide'
        : state.forcedCapture && captureAvailable
        ? 'Pick a gold-ringed bead to capture'
        : 'Pick another bead'
      : state.forcedCapture && captureAvailable
      ? 'Capture available — drag or tap gold-ringed bead'
      : 'Drag or tap a bead (1-tap auto-slides)';

  const lastFromPt = state.lastMove ? displayNodes[state.lastMove.from] : null;
  const lastToPt = state.lastMove ? displayNodes[state.lastMove.to] : null;
  const lastWasCapture = state.lastMove?.captured !== null;
  const dragOriginPt = draggingFrom !== null ? displayNodes[draggingFrom] : null;
  const hintFromPt = hintMove ? displayNodes[hintMove.from] : null;
  const hintToPt = hintMove ? displayNodes[hintMove.to] : null;

  const comboLabel =
    comboEvent && comboEvent.count >= 2
      ? comboEvent.count === 2
        ? 'DOUBLE!'
        : comboEvent.count === 3
        ? 'TRIPLE!'
        : comboEvent.count === 4
        ? 'MEGA!'
        : 'UNSTOPPABLE!'
      : '';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-1.5">
      {/* Top tray: fixed height so board never jumps on capture */}
      <div className="compact-hide-landscape shrink-0">
        <CapturedTray
          count={isFlipped ? state.captured[0] : state.captured[1]}
          beadClass={isFlipped ? pieceTheme.trayP1Class : pieceTheme.trayP0Class}
        />
      </div>

      <div
        ref={boardFrameRef}
        className={`relative h-full max-h-[500px] w-auto max-w-full aspect-[360/520] compact-board-wrap rounded-2xl border-2 shadow-[0_20px_46px_rgba(0,0,0,0.52),inset_0_2px_6px_rgba(255,240,210,0.28)] p-1.5 sm:p-2.5 transition-colors duration-200 ${boardTheme.outerClass}`}
      >
        <div
          className={`w-full h-full rounded-xl border overflow-hidden relative shadow-[inset_0_2px_10px_rgba(0,0,0,0.24)] transition-colors duration-200 ${boardTheme.innerClass}`}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 360 520"
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={handleBoardPointerUp}
            className="w-full h-full block select-none touch-none"
            role="img"
            aria-label="16 Guti Sholo Guti board"
          >
            <defs>
              <radialGradient id="guti16P0" cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor={pieceTheme.p0Stops[0]} />
                <stop offset="52%" stopColor={pieceTheme.p0Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p0Stops[2]} />
              </radialGradient>
              <radialGradient id="guti16P1" cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor={pieceTheme.p1Stops[0]} />
                <stop offset="46%" stopColor={pieceTheme.p1Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p1Stops[2]} />
              </radialGradient>
              {/* Subtle organic wood grain / woven surface texture */}
              <pattern
                id="guti16WoodGrain"
                width="360"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 9 Q90 5 180 10 T360 8"
                  fill="none"
                  stroke={isDarkBoard ? 'rgba(255,244,214,0.035)' : 'rgba(92,50,18,0.06)'}
                  strokeWidth="1.2"
                />
                <path
                  d="M0 21 Q110 26 220 19 T360 22"
                  fill="none"
                  stroke={isDarkBoard ? 'rgba(0,0,0,0.09)' : 'rgba(92,50,18,0.045)'}
                  strokeWidth="1.5"
                />
                <path
                  d="M0 33 Q75 29 195 35 T360 32"
                  fill="none"
                  stroke={isDarkBoard ? 'rgba(255,244,214,0.025)' : 'rgba(255,246,220,0.08)'}
                  strokeWidth="1"
                />
                <path
                  d="M0 44 Q130 40 245 45 T360 42"
                  fill="none"
                  stroke={isDarkBoard ? 'rgba(0,0,0,0.08)' : 'rgba(76,40,14,0.05)'}
                  strokeWidth="1.1"
                />
              </pattern>
              {/* Soft edge vignette for sculpted depth */}
              <radialGradient id="guti16Vignette" cx="50%" cy="50%" r="72%">
                <stop offset="56%" stopColor="rgba(0,0,0,0)" />
                <stop
                  offset="100%"
                  stopColor={isDarkBoard ? 'rgba(0,0,0,0.34)' : 'rgba(66,34,10,0.22)'}
                />
              </radialGradient>
            </defs>

            {/* Surface grain & vignette */}
            <rect
              x={0}
              y={0}
              width={360}
              height={520}
              fill="url(#guti16WoodGrain)"
              className="pointer-events-none"
            />
            <rect
              x={0}
              y={0}
              width={360}
              height={520}
              fill="url(#guti16Vignette)"
              className="pointer-events-none"
            />

            {/* Subtle center 5x5 battlefield inlay */}
            <rect
              x={48}
              y={148}
              width={264}
              height={224}
              rx={8}
              fill={boardTheme.fieldTint}
              stroke={boardTheme.edgeHighlight}
              strokeWidth={1}
              strokeOpacity={0.28}
              className="pointer-events-none"
            />

            {/* Subtle corner inlay ticks on outer board */}
            <g
              stroke={boardTheme.edgeStroke}
              strokeWidth={1.2}
              opacity={0.22}
              fill="none"
              className="pointer-events-none"
            >
              <path d="M16 28 V16 H28" />
              <path d="M332 16 H344 V28" />
              <path d="M16 492 V504 H28" />
              <path d="M332 504 H344 V492" />
            </g>

            {/* Drawn Sholo Guti lines */}
            {GUTI16_EDGES.map(([a, b]) => {
              const p1 = displayNodes[a];
              const p2 = displayNodes[b];
              return (
                <g key={`${a}-${b}`} className="pointer-events-none">
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={boardTheme.edgeHighlight}
                    strokeWidth={4.6}
                    strokeLinecap="round"
                    opacity={0.28}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={boardTheme.edgeStroke}
                    strokeWidth={2.7}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Last-move trail line so opponent moves read immediately */}
            {lastFromPt && lastToPt && draggingFrom === null && (
              <g className="pointer-events-none">
                <line
                  x1={lastFromPt.x}
                  y1={lastFromPt.y}
                  x2={lastToPt.x}
                  y2={lastToPt.y}
                  stroke={lastWasCapture ? '#f59e0b' : isDarkBoard ? '#fef08a' : '#fff8e1'}
                  strokeWidth={lastWasCapture ? 4.2 : 3.2}
                  strokeLinecap="round"
                  strokeDasharray={lastWasCapture ? '6 5' : '4 5'}
                  opacity={lastWasCapture ? 0.56 : 0.42}
                />
                <circle
                  cx={lastFromPt.x}
                  cy={lastFromPt.y}
                  r={7.5}
                  fill={lastWasCapture ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255, 248, 225, 0.2)'}
                  stroke={lastWasCapture ? '#f59e0b' : isDarkBoard ? '#fde68a' : '#fffbeb'}
                  strokeWidth={1.6}
                  opacity={0.78}
                />
              </g>
            )}

            {/* Jump path dashed preview arrows for active bead */}
            {activeTargets.jumps.map((j) => {
              const fromPt = displayNodes[j.from];
              const toPt = displayNodes[j.to];
              return (
                <line
                  key={`arrow-${j.from}-${j.to}`}
                  x1={fromPt.x}
                  y1={fromPt.y}
                  x2={toPt.x}
                  y2={toPt.y}
                  stroke="#d97706"
                  strokeWidth={4}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  opacity={0.85}
                  className="pointer-events-none"
                />
              );
            })}

            {/* Smart move hint guide arrow & pulsing rings */}
            {hintFromPt && hintToPt && (
              <g className="pointer-events-none">
                <line
                  x1={hintFromPt.x}
                  y1={hintFromPt.y}
                  x2={hintToPt.x}
                  y2={hintToPt.y}
                  stroke="#38bdf8"
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeDasharray="8 6"
                  opacity={0.92}
                  className="hint-arrow-flow"
                />
                <circle
                  cx={hintFromPt.x}
                  cy={hintFromPt.y}
                  r={21}
                  fill="rgba(56, 189, 248, 0.16)"
                  stroke="#38bdf8"
                  strokeWidth={2.8}
                  className="hint-ring-pulse"
                />
                <circle
                  cx={hintToPt.x}
                  cy={hintToPt.y}
                  r={18}
                  fill="rgba(56, 189, 248, 0.28)"
                  stroke="#7dd3fc"
                  strokeWidth={3}
                  className="hint-ring-pulse"
                />
                <circle cx={hintToPt.x} cy={hintToPt.y} r={5} fill="#e0f2fe" />
              </g>
            )}

            {/* Live drag guide line (updated via rAF ref, zero re-renders) */}
            {draggingFrom !== null && dragOriginPt && dragInitPos && (
              <line
                ref={dragLineRef}
                x1={dragOriginPt.x}
                y1={dragOriginPt.y}
                x2={snapTarget !== null ? displayNodes[snapTarget].x : dragInitPos.x}
                y2={snapTarget !== null ? displayNodes[snapTarget].y : dragInitPos.y}
                stroke={
                  snapTarget !== null && activeTargets.jumps.some((j) => j.to === snapTarget)
                    ? '#facc15'
                    : '#f4be2a'
                }
                strokeWidth={3}
                strokeDasharray="4 4"
                strokeLinecap="round"
                opacity={0.72}
                className="pointer-events-none"
              />
            )}

            {/* Landing ripple on move settle */}
            {landingRipple !== null && (
              <circle
                key={`land-${landingRipple.key}`}
                cx={displayNodes[landingRipple.idx].x}
                cy={displayNodes[landingRipple.idx].y}
                r={16}
                fill="none"
                stroke="#fde68a"
                strokeWidth={2.6}
                className="landing-ripple pointer-events-none"
              />
            )}

            {/* Capture pop ripple + radial spark burst */}
            {captureFlash !== null && (
              <g key={`cap-${captureFlash.key}`} className="pointer-events-none">
                <circle
                  cx={displayNodes[captureFlash.idx].x}
                  cy={displayNodes[captureFlash.idx].y}
                  r={18}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth={3.6}
                  className="capture-ring"
                />
                <circle
                  cx={displayNodes[captureFlash.idx].x}
                  cy={displayNodes[captureFlash.idx].y}
                  r={12}
                  fill="rgba(251, 191, 36, 0.25)"
                  stroke="#fde047"
                  strokeWidth={2.4}
                  className="capture-ring-inner"
                />
                {SPARK_VECTORS.map((v, i) => (
                  <circle
                    key={i}
                    cx={displayNodes[captureFlash.idx].x}
                    cy={displayNodes[captureFlash.idx].y}
                    r={2.8}
                    fill={i % 2 === 0 ? '#fde047' : '#fb7185'}
                    className="capture-spark"
                    style={
                      {
                        '--sx': `${v.sx}px`,
                        '--sy': `${v.sy}px`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </g>
            )}

            {/* Empty points & target highlights */}
            {displayNodes.map((node) => {
              const piece = state.board[node.idx];
              const isStepTarget = activeTargets.steps.includes(node.idx);
              const isJumpTarget = activeTargets.jumps.some((j) => j.to === node.idx);
              const isSnapping = snapTarget === node.idx;
              const isOriginGhost = draggingFrom === node.idx;

              return (
                <g
                  key={`pt-${node.idx}`}
                  onClick={() => handleEmptyTargetClick(node.idx)}
                  className={isStepTarget || isJumpTarget ? 'cursor-pointer' : 'cursor-default'}
                >
                  <circle cx={node.x} cy={node.y} r={24} fill="transparent" />

                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={4.5}
                    fill={boardTheme.nodeFill}
                    stroke={boardTheme.nodeStroke}
                    strokeWidth={1}
                  />

                  {/* Ghost origin silhouette while dragging a bead */}
                  {isOriginGhost && (
                    <g className="pointer-events-none">
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={13.5}
                        fill={state.turn === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                        opacity={0.28}
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={15.5}
                        fill="none"
                        stroke="#f4be2a"
                        strokeWidth={1.8}
                        strokeDasharray="4 3"
                        opacity={0.75}
                      />
                    </g>
                  )}

                  {isStepTarget && piece === null && (
                    <g className={!isSnapping ? 'target-dot-pulse' : undefined}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 20 : 13.5}
                        fill={
                          isSnapping
                            ? 'rgba(34, 197, 94, 0.48)'
                            : 'rgba(22, 163, 74, 0.3)'
                        }
                        stroke={isSnapping ? '#4ade80' : '#15803d'}
                        strokeWidth={isSnapping ? 3.5 : 2.4}
                        className="guti-target-circle"
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 4.8 : 4}
                        fill="#dcfce7"
                      />
                    </g>
                  )}

                  {isJumpTarget && piece === null && (
                    <g className={!isSnapping ? 'target-dot-pulse' : undefined}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 22 : 16}
                        fill={
                          isSnapping
                            ? 'rgba(250, 204, 21, 0.58)'
                            : 'rgba(234, 179, 8, 0.4)'
                        }
                        stroke={isSnapping ? '#fde047' : '#b45309'}
                        strokeWidth={isSnapping ? 3.8 : 3}
                        className="guti-target-circle"
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 5.2 : 4.5}
                        fill="#fef3c7"
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Pieces */}
            {displayNodes.map((node) => {
              const piece = state.board[node.idx];
              if (piece === null) return null;
              if (draggingFrom === node.idx) return null;
              if (glide?.to === node.idx) return null;

              const isSelected = selected === node.idx;
              const isCapturedMid = activeTargets.jumps.some((j) => j.mid === node.idx);
              const isLastTo = state.lastMove?.to === node.idx;
              const ownCanJump = jumpCapableSet.has(node.idx);
              const draggable =
                isMyInteractiveTurn &&
                piece === state.turn &&
                (state.chainPiece === null || state.chainPiece === node.idx);

              return (
                <g
                  key={`bead-${node.idx}`}
                  onPointerDown={(e) => handlePiecePointerDown(e, node.idx)}
                  className={draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}
                >
                  <circle cx={node.x} cy={node.y} r={22} fill="transparent" />
                  <g className={draggable ? 'guti-piece-interactive' : undefined}>
                    {isCapturedMid && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={19}
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth={3}
                        strokeDasharray="4 2"
                      />
                    )}
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={18.8}
                        fill="none"
                        stroke="#f4be2a"
                        strokeWidth={3.4}
                      />
                    )}
                    {!isSelected && ownCanJump && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={17.8}
                        fill="none"
                        stroke="#fef08a"
                        strokeWidth={2.4}
                        className="capture-ready-ring"
                      />
                    )}
                    {isLastTo && !isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={16.8}
                        fill="none"
                        stroke={lastWasCapture ? '#fde047' : '#ffffff'}
                        strokeWidth={lastWasCapture ? 2.2 : 1.9}
                        opacity={0.78}
                      />
                    )}
                    {/* Ground shadow */}
                    <circle
                      cx={node.x}
                      cy={node.y + 2.5}
                      r={13.6}
                      fill="rgba(16, 8, 2, 0.36)"
                    />
                    {/* Bead body */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={13.5}
                      fill={piece === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                      stroke={piece === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                      strokeWidth={2}
                    />
                    {/* Subtle carved inner rim */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={9.6}
                      fill="none"
                      stroke={piece === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                      strokeWidth={0.9}
                      opacity={0.62}
                    />
                    {/* Specular gloss */}
                    <circle
                      cx={node.x - 3.6}
                      cy={node.y - 4.1}
                      r={2.9}
                      fill="rgba(255,255,255,0.52)"
                    />
                  </g>
                </g>
              );
            })}

            {/* Gliding / hopping bead (GPU Web Animations API) */}
            {glide && (
              <g
                ref={glideBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${glide.startX ?? displayNodes[glide.from].x}px, ${glide.startY ?? displayNodes[glide.from].y}px, 0)`,
                }}
              >
                <circle
                  ref={glideShadowRef}
                  cx={0}
                  cy={2.8}
                  r={13.6}
                  fill="rgba(16, 8, 2, 0.36)"
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                />
                <g
                  ref={glideInnerRef}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={13.5}
                    fill={glide.player === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                    stroke={glide.player === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                    strokeWidth={2}
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={9.6}
                    fill="none"
                    stroke={glide.player === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                    strokeWidth={0.9}
                    opacity={0.62}
                  />
                  <circle cx={-3.6} cy={-4.1} r={2.9} fill="rgba(255,255,255,0.52)" />
                </g>
              </g>
            )}

            {/* Actively dragged bead (zero React re-renders per pixel) */}
            {draggingFrom !== null && dragInitPos && (
              <g
                ref={dragBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${dragInitPos.x}px, ${dragInitPos.y}px, 0)`,
                }}
              >
                <circle cx={0} cy={7} r={15.2} fill="rgba(16, 8, 2, 0.32)" />
                <circle cx={0} cy={0} r={20} fill="none" stroke="#f4be2a" strokeWidth={2.8} opacity={0.92} />
                <circle
                  cx={0}
                  cy={0}
                  r={15.2}
                  fill={state.turn === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                  stroke={state.turn === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                  strokeWidth={2}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={10.8}
                  fill="none"
                  stroke={state.turn === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                  strokeWidth={1}
                  opacity={0.62}
                />
                <circle cx={-4.2} cy={-4.6} r={3.3} fill="rgba(255,255,255,0.56)" />
              </g>
            )}
          </svg>

          {/* Multi-capture Combo Popup */}
          {comboEvent && comboEvent.count >= 2 && (
            <div
              key={`combo-${comboEvent.id}`}
              className="pointer-events-none absolute left-1/2 top-1/2 z-20 combo-pop flex flex-col items-center"
              aria-live="polite"
            >
              <div className="px-4 py-1.5 rounded-2xl bg-gradient-to-b from-[#3d1e0d]/95 to-[#1c0d07]/95 border-2 border-[#facc15] shadow-[0_12px_32px_rgba(0,0,0,0.65),0_0_24px_rgba(250,204,21,0.45)] flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-f4t text-2xl sm:text-3xl font-black text-[#fde047] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] tabular-nums">
                  ×{comboEvent.count}
                </span>
                <span className="font-f4t text-sm sm:text-base font-extrabold tracking-wider text-[#fff7d6] uppercase">
                  {comboLabel}
                </span>
              </div>
            </div>
          )}

          {/* Floating Emoji Reactions */}
          {reactions.length > 0 && (
            <div
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
              aria-hidden="true"
            >
              {reactions.map((r) => (
                <div
                  key={r.id}
                  className="reaction-float absolute bottom-[22%] flex flex-col items-center gap-0.5"
                  style={
                    {
                      left: `${r.xPercent}%`,
                      '--rx': `${r.driftX}px`,
                    } as React.CSSProperties
                  }
                >
                  <span className="text-[30px] sm:text-[34px] leading-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]">
                    {r.emoji}
                  </span>
                  {r.label && (
                    <span className="font-f4t text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a100c]/88 border border-[#d99b38]/55 text-[#f8efe2] whitespace-nowrap">
                      {r.label}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom tray: fixed height so board never jumps on capture */}
      <div className="compact-hide-landscape shrink-0">
        <CapturedTray
          count={isFlipped ? state.captured[1] : state.captured[0]}
          beadClass={isFlipped ? pieceTheme.trayP0Class : pieceTheme.trayP1Class}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-2">
        {canInteract && state.chainPiece !== null && (
          <button
            type="button"
            onClick={onEndChain}
            className="font-f4t min-h-[40px] px-4 py-1.5 rounded-lg bg-[#d99b38] text-[#1b1109] font-bold text-xs sm:text-sm hover:brightness-105 active:translate-y-px transition whitespace-nowrap cursor-pointer"
          >
            End Chain Turn
          </button>
        )}
        <p className="font-f4t text-xs text-[#ccb59c] text-center compact-hide-landscape">
          {hintText}
        </p>
      </div>
    </div>
  );
};
