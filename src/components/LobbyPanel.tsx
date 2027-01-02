import React from 'react';
import { Bot, Eye, Play, ShieldAlert, UserMinus, Users, X } from 'lucide-react';
import {
  GAME_META,
  type BotDifficulty,
  type GameId,
  type LobbyState,
  type PlayerSlot,
  type RoomSettings,
} from '../types/game';
import { F4TAvatar, F4TName } from './F4TIdentity';
import { CURRENT_VARIANT, IS_SINGLE_GAME } from '../config/appVariant';
import { CARVED_TEAK_THEME, type UiTemplateConfig } from '../config/uiTemplates';

interface LobbyPanelProps {
  lobby: LobbyState;
  inFree4Talk: boolean;
  meId: string | null;
  isOwner: boolean;
  template?: UiTemplateConfig;
  onSelectGame: (gameId: GameId) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onSit: (slot: PlayerSlot) => void;
  onStand: () => void;
  onAddBot: (slot: PlayerSlot) => void;
  onRemoveBot: (slot: PlayerSlot) => void;
  onKick: (userId: string) => void;
  onStart: () => void;
  onCloseRoom: () => void;
  onLeaveRoom: () => void;
}

const GAME_ORDER: GameId[] = CURRENT_VARIANT.games;

export const LobbyPanel: React.FC<LobbyPanelProps> = ({
  lobby,
  inFree4Talk,
  meId,
  isOwner,
  template = CARVED_TEAK_THEME,
  onSelectGame,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onKick,
  onStart,
  onCloseRoom,
  onLeaveRoom,
}) => {
  const bothSeatsReady = lobby.seats[0].kind !== 'empty' && lobby.seats[1].kind !== 'empty';
  const meta = GAME_META[lobby.gameId];

  const getSeatLabel = (slot: PlayerSlot) => {
    if (lobby.gameId === 'carrom') return slot === 0 ? 'Player 1 · White' : 'Player 2 · Black';
    return slot === 0 ? 'Player 1 · Ivory' : 'Player 2 · Crimson';
  };

  return (
    <div
      className="w-full max-w-[720px] mx-auto px-3 sm:px-5 py-4 sm:py-6 overflow-y-auto nice-scroll flex-1 min-h-0 flex flex-col gap-5 fade-in-slide"
      style={{ fontFamily: template.bodyFont }}
    >
      {/* Header row */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3.5"
        style={{ borderBottom: `1px solid ${template.divider}` }}
      >
        <div className="min-w-0">
          <div
            className="flex items-center gap-2 text-[20px] font-bold leading-tight"
            style={{ fontFamily: template.displayFont, color: template.textMain }}
          >
            <span className="truncate">{meta.title}</span>
            <span aria-hidden="true" style={{ color: template.textMuted }}>
              ·
            </span>
            <span
              className="text-[13px] font-semibold whitespace-nowrap"
              style={{ fontFamily: template.bodyFont, color: template.textMuted }}
            >
              Waiting for opponent
            </span>
          </div>
          <div
            className="flex items-center gap-1 text-[12px] leading-[18px] mt-1"
            style={{ color: template.textMuted }}
          >
            <span className="inline-flex h-[18px] items-center leading-[18px]">Hosted by</span>
            <F4TName
              userId={lobby.ownerId}
              fallbackLabel="Host"
              inFree4Talk={inFree4Talk}
              widthClass="w-[110px]"
              fontSize="12px"
              fontWeight="700"
              lineHeight="18px"
              color={template.textByName}
              textAlign="left"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isOwner ? (
            <button
              type="button"
              onClick={onCloseRoom}
              className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
              style={{
                backgroundColor: template.secondaryBg,
                border: `1px solid ${template.secondaryBorder}`,
                color: template.secondaryText,
              }}
            >
              <X className="w-3.5 h-3.5" />
              Cancel Match
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: template.secondaryBg,
                border: `1px solid ${template.secondaryBorder}`,
                color: template.secondaryText,
              }}
            >
              Leave
            </button>
          )}
        </div>
      </div>

      {/* Game selector (only shown in multi-game bundle) */}
      {!IS_SINGLE_GAME && (
        <div>
          <div className="text-xs font-semibold mb-2" style={{ color: template.textMuted }}>
            Selected game
          </div>
          <div className="grid grid-cols-3 gap-2">
            {GAME_ORDER.map((id) => {
              const active = lobby.gameId === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!isOwner}
                  onClick={() => onSelectGame(id)}
                  className="min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap truncate cursor-pointer disabled:cursor-default"
                  style={{
                    backgroundColor: active ? template.accentBg : template.cardBg,
                    color: active ? template.accentInk : template.textMain,
                    border: `1px solid ${active ? template.accentBg : template.cardBorder}`,
                  }}
                >
                  {GAME_META[id].title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Simplified 2-player matchup cards (no manual seating required) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {lobby.seats.map((seat) => {
          const isMine = seat.kind === 'human' && seat.userId === meId;
          const canKick = isOwner && seat.kind === 'human' && seat.userId && seat.userId !== meId;

          return (
            <div
              key={seat.slot}
              className="rounded-xl p-4 flex flex-col gap-3 min-w-0"
              style={{
                backgroundColor: template.cardBg,
                border: `1px solid ${template.cardBorder}`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className="text-xs font-semibold flex items-center gap-2 min-w-0 truncate"
                  style={{ color: template.textMuted }}
                >
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 border ${
                      seat.slot === 0
                        ? 'bg-[#f4e4bd] border-[#8b6b23]'
                        : lobby.gameId === 'carrom'
                        ? 'bg-[#25262a] border-[#9ca3af]'
                        : 'bg-[#c93531] border-[#fca5a5]'
                    }`}
                  />
                  <span className="truncate">{getSeatLabel(seat.slot)}</span>
                </div>
                {isMine && (
                  <span
                    className="text-[11px] font-bold whitespace-nowrap shrink-0"
                    style={{ color: template.textByName }}
                  >
                    You
                  </span>
                )}
              </div>

              {seat.kind === 'empty' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 min-h-[44px]">
                  <span className="text-[13px]" style={{ color: template.textMuted }}>
                    Waiting for friend to join...
                  </span>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => onAddBot(seat.slot)}
                      className="min-h-[36px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                      style={{
                        backgroundColor: template.secondaryBg,
                        border: `1px solid ${template.secondaryBorder}`,
                        color: template.secondaryText,
                      }}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Play vs Bot
                    </button>
                  )}
                </div>
              ) : seat.kind === 'bot' ? (
                <div className="flex items-center justify-between gap-2 min-h-[44px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <F4TAvatar isBot inFree4Talk={inFree4Talk} sizeClass="w-9 h-9" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate" style={{ color: template.textMain }}>
                        Bot Opponent
                      </div>
                      <div className="text-xs capitalize" style={{ color: template.textMuted }}>
                        {seat.botDifficulty ?? lobby.settings.botDifficulty}
                      </div>
                    </div>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => onRemoveBot(seat.slot)}
                      className="min-h-[34px] px-3 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: template.secondaryBg,
                        border: `1px solid ${template.secondaryBorder}`,
                        color: template.secondaryText,
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 min-h-[44px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <F4TAvatar
                      userId={seat.userId}
                      inFree4Talk={inFree4Talk}
                      sizeClass="w-9 h-9"
                    />
                    <F4TName
                      userId={seat.userId}
                      fallbackLabel={seat.userId === meId ? 'You' : `Player ${seat.slot + 1}`}
                      inFree4Talk={inFree4Talk}
                      widthClass="w-[120px] sm:w-[140px]"
                      fontSize="14px"
                      fontWeight="700"
                      lineHeight="20px"
                      color={template.textMain}
                      textAlign="left"
                    />
                  </div>
                  {canKick && (
                    <button
                      type="button"
                      onClick={() => onKick(seat.userId!)}
                      title="Kick player (30s cooldown)"
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#4a1d1b] border border-[#8c3632] text-[#ffd7d5] text-xs font-semibold hover:bg-[#622624] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Kick
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Match Options */}
      <div
        className="rounded-xl p-3.5 flex flex-wrap items-center gap-x-5 gap-y-3"
        style={{
          backgroundColor: template.surfaceSubtle,
          border: `1px solid ${template.divider}`,
        }}
      >
        {lobby.gameId === 'guti3' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: template.textMuted }}>
              Mode:
            </span>
            {isOwner ? (
              <div
                className="flex items-center gap-1 p-0.5 rounded-lg"
                style={{ backgroundColor: template.tabTrackBg }}
              >
                {(['slide', 'place_and_slide'] as const).map((v) => {
                  const active = lobby.settings.guti3Variant === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onUpdateSettings({ guti3Variant: v })}
                      className="px-2.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active ? template.accentBg : 'transparent',
                        color: active ? template.accentInk : template.tabInactiveText,
                      }}
                    >
                      {v === 'slide' ? 'Classic Slide' : 'Place & Slide'}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs font-bold" style={{ color: template.textMain }}>
                {lobby.settings.guti3Variant === 'slide' ? 'Classic Slide' : 'Place & Slide'}
              </span>
            )}
          </div>
        )}

        {lobby.gameId === 'guti16' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: template.textMuted }}>
              Forced capture:
            </span>
            {isOwner ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ guti16ForcedCapture: !lobby.settings.guti16ForcedCapture })
                }
                className="min-h-[32px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: lobby.settings.guti16ForcedCapture
                    ? template.accentBg
                    : template.cardBg,
                  color: lobby.settings.guti16ForcedCapture
                    ? template.accentInk
                    : template.textMain,
                  border: `1px solid ${
                    lobby.settings.guti16ForcedCapture ? template.accentBg : template.cardBorder
                  }`,
                }}
              >
                {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
              </button>
            ) : (
              <span className="text-xs font-bold" style={{ color: template.textMain }}>
                {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
              </span>
            )}
          </div>
        )}

        {lobby.gameId === 'carrom' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: template.textMuted }}>
              Flip Player 2 view:
            </span>
            {isOwner ? (
              <button
                type="button"
                onClick={() => onUpdateSettings({ carromFlipView: !lobby.settings.carromFlipView })}
                className="min-h-[32px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: lobby.settings.carromFlipView
                    ? template.accentBg
                    : template.cardBg,
                  color: lobby.settings.carromFlipView ? template.accentInk : template.textMain,
                  border: `1px solid ${
                    lobby.settings.carromFlipView ? template.accentBg : template.cardBorder
                  }`,
                }}
              >
                {lobby.settings.carromFlipView ? 'On' : 'Off'}
              </button>
            ) : (
              <span className="text-xs font-bold" style={{ color: template.textMain }}>
                {lobby.settings.carromFlipView ? 'On' : 'Off'}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold" style={{ color: template.textMuted }}>
            Turn timer (30s):
          </span>
          {isOwner ? (
            <button
              type="button"
              onClick={() => onUpdateSettings({ turnTimerEnabled: !lobby.settings.turnTimerEnabled })}
              className="min-h-[32px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: lobby.settings.turnTimerEnabled
                  ? template.accentBg
                  : template.cardBg,
                color: lobby.settings.turnTimerEnabled ? template.accentInk : template.textMain,
                border: `1px solid ${
                  lobby.settings.turnTimerEnabled ? template.accentBg : template.cardBorder
                }`,
              }}
            >
              {lobby.settings.turnTimerEnabled ? 'On' : 'Off'}
            </button>
          ) : (
            <span className="text-xs font-bold" style={{ color: template.textMain }}>
              {lobby.settings.turnTimerEnabled ? 'On' : 'Off'}
            </span>
          )}
        </div>

        {isOwner && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: template.textMuted }}>
              Bot level:
            </span>
            <div
              className="flex items-center gap-1 p-0.5 rounded-lg"
              style={{ backgroundColor: template.tabTrackBg }}
            >
              {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => {
                const active = lobby.settings.botDifficulty === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdateSettings({ botDifficulty: lvl })}
                    className="px-2.5 py-1.5 rounded-md text-xs font-bold capitalize transition whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: active ? template.diffActiveBg : 'transparent',
                      color: active ? template.diffActiveInk : template.tabInactiveText,
                    }}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Spectators */}
      {lobby.spectatorIds.length > 0 && (
        <div className="flex flex-col gap-2">
          <div
            className="text-xs font-semibold inline-flex items-center gap-1.5"
            style={{ color: template.textMuted }}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Watching ({lobby.spectatorIds.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {lobby.spectatorIds.map((uid) => (
              <div
                key={uid}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5"
                style={{
                  backgroundColor: template.cardBg,
                  border: `1px solid ${template.cardBorder}`,
                }}
              >
                <F4TAvatar userId={uid} inFree4Talk={inFree4Talk} sizeClass="w-6 h-6" />
                <F4TName
                  userId={uid}
                  fallbackLabel="Spectator"
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[86px]"
                  fontSize="12px"
                  fontWeight="600"
                  lineHeight="16px"
                  color={template.textMain}
                />
                {isOwner && uid !== meId && (
                  <button
                    type="button"
                    onClick={() => onKick(uid)}
                    className="text-[11px] font-bold text-[#ff9f9b] hover:text-white px-1.5 py-0.5 rounded cursor-pointer"
                    title="Kick spectator (30s cooldown)"
                  >
                    Kick
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Start bar */}
      <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs inline-flex items-center gap-1.5" style={{ color: template.textMuted }}>
          <Users className="w-3.5 h-3.5 shrink-0" />
          {bothSeatsReady
            ? isOwner
              ? 'Both players are ready. Start whenever set.'
              : 'Waiting for the host to start the match.'
            : isOwner
            ? 'Match starts automatically when a friend clicks Join.'
            : 'Watching as a spectator.'}
        </p>

        {isOwner && (
          <button
            type="button"
            disabled={!bothSeatsReady}
            onClick={onStart}
            className="min-h-[44px] px-6 rounded-xl font-bold text-sm hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: template.accentBg,
              color: template.accentInk,
            }}
          >
            <Play className="w-4 h-4 fill-current" />
            Start Match
          </button>
        )}
      </div>

      {inFree4Talk && isOwner && (
        <div
          className="flex items-center gap-1.5 text-[11px]"
          style={{ color: template.textMuted }}
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Kicked players must wait 30 seconds before rejoining.</span>
        </div>
      )}
    </div>
  );
};
