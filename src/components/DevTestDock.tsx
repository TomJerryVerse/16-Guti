import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Eye,
  FlaskConical,
  Gamepad2,
  Handshake,
  Home,
  LayoutTemplate,
  Lightbulb,
  Smile,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';

export type LobbyPreviewMode =
  | null
  | 'host-waiting'
  | 'host-bot'
  | 'host-full'
  | 'spectator-open'
  | 'spectator-full';

interface DevTestDockProps {
  isPlayingGuti16: boolean;
  lobbyPreview: LobbyPreviewMode;
  onStartChainJumpDemo: () => void;
  onTriggerCombo: (count: number) => void;
  onSendTestReaction: () => void;
  onTriggerHint: () => void;
  onTriggerDrawOffer: () => void;
  onRecordSampleWin: () => void;
  onOpenStats: () => void;
  onOpenRules: () => void;
  onPreviewResult: (outcome: 'win' | 'loss' | 'draw') => void;
  onPreviewLobby: (mode: LobbyPreviewMode) => void;
  onGoHome: () => void;
}

/**
 * Temporary AI Studio test panel requested by the user to preview and test
 * all newly added 16 Guti features & screen templates without needing a second
 * Free4Talk player. Strictly hidden in Free4Talk and production builds.
 */
export const DevTestDock: React.FC<DevTestDockProps> = ({
  isPlayingGuti16,
  lobbyPreview,
  onStartChainJumpDemo,
  onTriggerCombo,
  onSendTestReaction,
  onTriggerHint,
  onTriggerDrawOffer,
  onRecordSampleWin,
  onOpenStats,
  onOpenRules,
  onPreviewResult,
  onPreviewLobby,
  onGoHome,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'features' | 'templates'>('templates');

  const closePreviewIfActive = () => {
    if (lobbyPreview !== null) onPreviewLobby(null);
  };

  return (
    <div className="fixed bottom-2.5 right-2.5 z-40 flex flex-col items-end gap-2 font-f4t">
      {open && (
        <div className="w-[276px] max-h-[74dvh] overflow-y-auto nice-scroll rounded-2xl bg-[#20130e]/95 backdrop-blur-md border border-[#d99b38]/75 shadow-[0_20px_48px_rgba(0,0,0,0.68)] p-3 flex flex-col gap-2.5 modal-card-in">
          <div className="flex items-center justify-between border-b border-[#6e4c34]/45 pb-2">
            <div className="flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-[#d99b38]" />
              <span className="text-xs font-bold text-[#f8efe2]">Test Lab</span>
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#d99b38]/20 text-[#e8b838]">
                Temp
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-6 h-6 rounded-md bg-[#2c1b14] text-[#ccb59c] hover:text-[#f8efe2] flex items-center justify-center cursor-pointer"
              aria-label="Close test lab"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Dedicated switcher: Screen Templates vs In-Game Features */}
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#140c09]">
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`h-7 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                tab === 'templates'
                  ? 'bg-[#d99b38] text-[#1b1109]'
                  : 'text-[#ccb59c] hover:text-[#f8efe2]'
              }`}
            >
              <LayoutTemplate className="w-3 h-3" />
              Screens
            </button>
            <button
              type="button"
              onClick={() => setTab('features')}
              className={`h-7 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                tab === 'features'
                  ? 'bg-[#d99b38] text-[#1b1109]'
                  : 'text-[#ccb59c] hover:text-[#f8efe2]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              Features
            </button>
          </div>

          {tab === 'templates' ? (
            <div className="flex flex-col gap-1.5">
              <div className="text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider">
                Lobby Screens
              </div>
              <div className="flex flex-col gap-1.5">
                {(
                  [
                    { id: 'host-waiting', label: 'Host · Waiting', icon: Users },
                    { id: 'host-bot', label: 'Host · Bot Added', icon: UserCheck },
                    { id: 'host-full', label: 'Host · Full + Viewers', icon: Users },
                    { id: 'spectator-open', label: 'Spectator · Open Seat', icon: Eye },
                    { id: 'spectator-full', label: 'Spectator · Full', icon: Eye },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = lobbyPreview === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onPreviewLobby(active ? null : id);
                        setOpen(false);
                      }}
                      className={`w-full min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-between cursor-pointer transition ${
                        active
                          ? 'bg-[#d99b38]/20 border-[#d99b38] text-[#fde68a]'
                          : 'bg-[#2c1b14] border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#d99b38]" />
                        {label}
                      </span>
                      {active && <span className="text-[9px] font-bold uppercase">On</span>}
                    </button>
                  );
                })}
              </div>

              <div className="text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider pt-1">
                Main Views
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    closePreviewIfActive();
                    onGoHome();
                    setOpen(false);
                  }}
                  className="min-h-[32px] px-2 rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Home className="w-3 h-3 text-[#d99b38]" />
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePreviewIfActive();
                    onStartChainJumpDemo();
                    setOpen(false);
                  }}
                  className="min-h-[32px] px-2 rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Gamepad2 className="w-3 h-3 text-[#d99b38]" />
                  Game Board
                </button>
              </div>

              <div className="text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider pt-1">
                Popups &amp; Modals
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenStats();
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <BarChart3 className="w-3 h-3 text-[#d99b38]" />
                  Stats
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenRules();
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <BookOpen className="w-3 h-3 text-[#d99b38]" />
                  Rules
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePreviewIfActive();
                    onTriggerDrawOffer();
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Handshake className="w-3 h-3 text-[#d99b38]" />
                  Draw
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPreviewResult('win');
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#34c77b]/45 text-[#86efac] hover:border-[#34c77b] text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Trophy className="w-2.5 h-2.5" />
                  Win
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewResult('loss');
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#e0524e]/45 text-[#fca5a5] hover:border-[#e0524e] text-[10px] font-bold cursor-pointer transition"
                >
                  Loss
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewResult('draw');
                    setOpen(false);
                  }}
                  className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#d99b38]/45 text-[#fde68a] hover:border-[#d99b38] text-[10px] font-bold cursor-pointer transition"
                >
                  Draw End
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  closePreviewIfActive();
                  onStartChainJumpDemo();
                  setOpen(false);
                }}
                className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#d99b38] text-[#1b1109] font-bold text-[11px] hover:brightness-105 transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isPlayingGuti16 ? 'Load 3× Chain Jump Board' : 'Start 3× Chain Jump Demo'}
              </button>

              <div className="text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider pt-1">
                Combo Popup + Sound
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[2, 3, 4].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      closePreviewIfActive();
                      onTriggerCombo(c);
                    }}
                    className="min-h-[30px] rounded-lg bg-[#2c1b14] border border-[#6e4c34]/65 text-[#fde68a] hover:border-[#d99b38] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <Zap className="w-3 h-3" />×{c}
                  </button>
                ))}
              </div>

              <div className="text-[10px] font-semibold text-[#ccb59c] uppercase tracking-wider pt-1">
                Live Board Features
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    closePreviewIfActive();
                    onSendTestReaction();
                  }}
                  className="min-h-[32px] px-2 rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Smile className="w-3 h-3 text-[#facc15]" />
                  Reaction
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePreviewIfActive();
                    onTriggerHint();
                  }}
                  className="min-h-[32px] px-2 rounded-lg bg-[#2c1b14] border border-[#6e4c34]/60 text-[#f8efe2] hover:border-[#d99b38] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <Lightbulb className="w-3 h-3 text-[#38bdf8]" />
                  Move Hint
                </button>
                <button
                  type="button"
                  onClick={onRecordSampleWin}
                  className="col-span-2 min-h-[32px] px-2 rounded-lg bg-[#173d2d] border border-[#34c77b]/45 text-[#bbf7d0] hover:brightness-110 text-[11px] font-semibold cursor-pointer transition"
                >
                  +1 Sample Win
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        {lobbyPreview !== null && (
          <button
            type="button"
            onClick={() => onPreviewLobby(null)}
            className="h-9 px-2.5 rounded-full bg-[#3d211d]/95 border border-[#c9563c]/80 text-[#ffe0d9] shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:brightness-110 active:scale-95 transition flex items-center gap-1 text-[11px] font-bold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Exit Preview
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-9 px-3 rounded-full bg-[#261812]/95 border border-[#d99b38]/80 text-[#f8efe2] shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-[#332018] hover:border-[#f4be2a] active:scale-95 transition flex items-center gap-1.5 text-xs font-bold cursor-pointer"
          aria-label="Open feature and screen test lab"
        >
          <FlaskConical className="w-3.5 h-3.5 text-[#d99b38]" />
          <span>Test Lab</span>
        </button>
      </div>
    </div>
  );
};
