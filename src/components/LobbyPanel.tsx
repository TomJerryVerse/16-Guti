import React from 'react';
import { Bot, Eye, LogOut, Play, UserMinus, UserPlus, X } from 'lucide-react';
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
  onSit,
  onAddBot,
  onRemoveBot,
  onKick,
  onStart,
  onCloseRoom,
  onLeaveRoom,
}) => {
  const bothSeatsReady = lobby.seats[0].kind !== 'empty' && lobby.seats[1].kind !== 'empty';
  const hasBot = lobby.seats.some((s) => s.kind === 'bot');
  const openSeat = lobby.seats.find((s) => s.kind === 'empty') ?? null;
  const amSeated = lobby.seats.some((s) => s.kind === 'human' && s.userId === meId);
  const meta = GAME_META[lobby.gameId];

  const getSeatColorName = (slot: PlayerSlot) => {
    if (lobby.gameId === 'carrom') return slot === 0 ? 'White' : 'Black';
    return slot === 0 ? 'Ivory' : 'Crimson';
  };

  const getBeadDotClass = (slot: PlayerSlot) => {
    if (slot === 0) return 'bg-[#f4e4bd] border-[#8b6b23]';
    if (lobby.gameId === 'carrom') return 'bg-[#25262a] border-[#9ca3af]';
    return 'bg-[#c93531] border-[#fca5a5]';
  };

  const ruleSummaryParts: string[] = [];
  if (lobby.gameId === 'guti3') {
    ruleSummaryParts.push(
      lobby.settings.guti3Variant === 'slide' ? 'Classic slide' : 'Place & slide'
    );
  } else if (lobby.gameId === 'carrom') {
    ruleSummaryParts.push(lobby.settings.carromFlipView ? 'Flipped P2 view' : 'Shared board view');
  }

  const hasHostToggle = lobby.gameId === 'guti3' || lobby.gameId === 'carrom' || hasBot;

  const spectatorCount = lobby.spectatorIds.length;
  const statusLine = bothSeatsReady
    ? isOwner
      ? 'Ready to start'
      : 'Waiting for host to start'
    : 'Waiting for opponent';

  const renderMatchupSeat = (seat: LobbyState['seats'][number]) => {
    const isMine = seat.kind === 'human' && seat.userId === meId;
    const canKick = isOwner && seat.kind === 'human' && seat.userId && seat.userId !== meId;

    return (
      <div className="flex flex-col items-center text-center gap-2 min-w-0">
        {seat.kind === 'empty' ? (
          <div
            className="w-14 h-14 rounded-full border border-dashed flex items-center justify-center"
            style={{
              borderColor: template.cardBorder,
              backgroundColor: template.surfaceSubtle,
            }}
          >
            <UserPlus className="w-5 h-5 opacity-55" style={{ color: template.textMuted }} />
          </div>
        ) : seat.kind === 'bot' ? (
          <F4TAvatar isBot inFree4Talk={inFree4Talk} sizeClass="w-14 h-14" />
        ) : (
          <div
            className="rounded-full p-[2px]"
            style={{
              border: isMine
                ? `2px solid ${template.accentBg}`
                : `1px solid ${template.cardBorder}`,
            }}
          >
            <F4TAvatar userId={seat.userId} inFree4Talk={inFree4Talk} sizeClass="w-14 h-14" />
          </div>
        )}

        <div className="flex flex-col items-center gap-0.5 min-w-0 w-full">
          {seat.kind === 'empty' ? (
            <span
              className="text-[13px] font-semibold truncate max-w-full"
              style={{ color: template.textMuted }}
            >
              Open seat
            </span>
          ) : seat.kind === 'bot' ? (
            <span
              className="text-[13px] font-bold truncate max-w-full"
              style={{ color: template.textMain }}
            >
              Bot
            </span>
          ) : (
            <F4TName
              userId={seat.userId}
              fallbackLabel={isMine ? 'You' : `Player ${seat.slot + 1}`}
              inFree4Talk={inFree4Talk}
              widthClass="w-[108px]"
              fontSize="13px"
              fontWeight="700"
              lineHeight="18px"
              color={template.textMain}
              textAlign="center"
            />
          )}

          <div
            className="flex items-center justify-center gap-1.5 text-[11px] font-medium"
            style={{ color: template.textMuted }}
          >
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 border ${getBeadDotClass(
                seat.slot
              )}`}
              aria-hidden="true"
            />
            <span>{getSeatColorName(seat.slot)}</span>
          </div>

          {/* Host per-seat micro-action */}
          {isOwner && seat.kind === 'empty' && (
            <button
              type="button"
              onClick={() => onAddBot(seat.slot)}
              className="mt-1.5 h-7 px-2.5 rounded-lg text-[11px] font-bold transition hover:brightness-110 active:translate-y-px whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
              style={{
                backgroundColor: template.secondaryBg,
                border: `1px solid ${template.secondaryBorder}`,
                color: template.secondaryText,
              }}
            >
              <Bot className="w-3 h-3 shrink-0" />
              Add Bot
            </button>
          )}
          {isOwner && seat.kind === 'bot' && (
            <button
              type="button"
              onClick={() => onRemoveBot(seat.slot)}
              className="mt-1.5 h-7 px-2.5 rounded-lg text-[11px] font-semibold transition hover:brightness-110 whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
              style={{
                backgroundColor: template.secondaryBg,
                border: `1px solid ${template.secondaryBorder}`,
                color: template.textMuted,
              }}
            >
              Remove
            </button>
          )}
          {canKick && (
            <button
              type="button"
              onClick={() => onKick(seat.userId!)}
              title="Kick player (30s cooldown)"
              className="mt-1.5 h-7 px-2.5 rounded-lg bg-[#4a1d1b] border border-[#8c3632] text-[#ffd7d5] text-[11px] font-semibold hover:bg-[#622624] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
            >
              <UserMinus className="w-3 h-3 shrink-0" />
              Kick
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="flex-1 min-h-0 w-full flex items-center justify-center px-4 py-6 overflow-y-auto nice-scroll fade-in-slide"
      style={{ fontFamily: template.bodyFont }}
    >
      <div
        className={`w-full ${
          isOwner ? 'max-w-[420px]' : 'max-w-[400px]'
        } rounded-2xl p-6 sm:p-7 flex flex-col items-center gap-5`}
        style={{
          backgroundColor: template.cardBg,
          border: `1px solid ${template.cardBorder}`,
          boxShadow: template.cardShadow,
        }}
      >
        {/* Centered minimal header */}
        <div className="text-center flex flex-col items-center gap-1">
          <h2
            className="text-[22px] font-bold tracking-wide leading-tight"
            style={{ fontFamily: template.displayFont, color: template.textMain }}
          >
            {meta.title}
          </h2>
          <p className="text-[13px] font-medium" style={{ color: template.textMuted }}>
            {statusLine}
          </p>
        </div>

        {/* Game selector (host only, multi-game bundle only) */}
        {isOwner && !IS_SINGLE_GAME && (
          <div
            className="w-full grid grid-cols-3 gap-1 p-1 rounded-xl"
            style={{ backgroundColor: template.tabTrackBg }}
          >
            {GAME_ORDER.map((id) => {
              const active = lobby.gameId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectGame(id)}
                  className="h-9 px-2 rounded-lg text-xs font-bold transition whitespace-nowrap truncate cursor-pointer"
                  style={{
                    backgroundColor: active ? template.accentBg : 'transparent',
                    color: active ? template.accentInk : template.tabInactiveText,
                  }}
                >
                  {GAME_META[id].title}
                </button>
              );
            })}
          </div>
        )}

        {/* Side-by-side VS matchup — zero nested boxes */}
        <div className="w-full grid grid-cols-[1fr_auto_1fr] items-start gap-2 pt-1">
          {renderMatchupSeat(lobby.seats[0])}
          <div
            className="pt-4 text-[12px] font-bold uppercase tracking-widest select-none"
            style={{
              fontFamily: template.displayFont,
              color: template.textByName,
              opacity: 0.78,
            }}
          >
            vs
          </div>
          {renderMatchupSeat(lobby.seats[1])}
        </div>

        {/* Middle section: only shown when there are active controls or metadata */}
        {(isOwner
          ? hasHostToggle || spectatorCount > 0
          : ruleSummaryParts.length > 0 || spectatorCount > 0) && (
        <div
          className="w-full pt-4 flex flex-col gap-3"
          style={{ borderTop: `1px solid ${template.divider}` }}
        >
          {isOwner ? (
            <>
              {hasHostToggle && (
              <div className="flex flex-col gap-2.5">
                {lobby.gameId === 'guti3' && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-semibold" style={{ color: template.textMuted }}>
                      Mode
                    </span>
                    <div
                      className="flex items-center gap-0.5 p-0.5 rounded-lg"
                      style={{ backgroundColor: template.tabTrackBg }}
                    >
                      {(['slide', 'place_and_slide'] as const).map((v) => {
                        const active = lobby.settings.guti3Variant === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => onUpdateSettings({ guti3Variant: v })}
                            className="h-7 px-2.5 rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                            style={{
                              backgroundColor: active ? template.accentBg : 'transparent',
                              color: active ? template.accentInk : template.tabInactiveText,
                            }}
                          >
                            {v === 'slide' ? 'Classic' : 'Place & Slide'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {lobby.gameId === 'carrom' && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-semibold" style={{ color: template.textMuted }}>
                      Flip Player 2 view
                    </span>
                    <div
                      className="flex items-center gap-0.5 p-0.5 rounded-lg"
                      style={{ backgroundColor: template.tabTrackBg }}
                    >
                      {[false, true].map((val) => {
                        const active = lobby.settings.carromFlipView === val;
                        return (
                          <button
                            key={String(val)}
                            type="button"
                            onClick={() => onUpdateSettings({ carromFlipView: val })}
                            className="h-7 min-w-[44px] px-2.5 rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                            style={{
                              backgroundColor: active ? template.accentBg : 'transparent',
                              color: active ? template.accentInk : template.tabInactiveText,
                            }}
                          >
                            {val ? 'On' : 'Off'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Bot level only shown when a Bot is actually in the room */}
                {hasBot && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-semibold" style={{ color: template.textMuted }}>
                      Bot level
                    </span>
                    <div
                      className="flex items-center gap-0.5 p-0.5 rounded-lg"
                      style={{ backgroundColor: template.tabTrackBg }}
                    >
                      {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => {
                        const active = lobby.settings.botDifficulty === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => onUpdateSettings({ botDifficulty: lvl })}
                            className="h-7 px-2.5 rounded-md text-[11px] font-bold capitalize transition whitespace-nowrap cursor-pointer"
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
              )}

              {/* Quiet inline spectators list for Host moderation */}
              {spectatorCount > 0 && (
                <div
                  className={hasHostToggle ? 'pt-3 flex flex-col gap-2' : 'flex flex-col gap-2'}
                  style={hasHostToggle ? { borderTop: `1px solid ${template.divider}` } : undefined}
                >
                  <div
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums"
                    style={{ color: template.textMuted }}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>Watching ({spectatorCount})</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {lobby.spectatorIds.map((uid) => (
                      <div key={uid} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <F4TAvatar userId={uid} inFree4Talk={inFree4Talk} sizeClass="w-6 h-6" />
                          <F4TName
                            userId={uid}
                            fallbackLabel="Spectator"
                            inFree4Talk={inFree4Talk}
                            widthClass="w-[140px]"
                            fontSize="12px"
                            fontWeight="600"
                            lineHeight="16px"
                            color={template.textMain}
                            textAlign="left"
                          />
                        </div>
                        {uid !== meId && (
                          <button
                            type="button"
                            onClick={() => onKick(uid)}
                            title="Kick spectator (30s cooldown)"
                            className="text-[11px] font-semibold text-[#ff9f9b] hover:text-white px-2 py-0.5 rounded transition cursor-pointer whitespace-nowrap"
                          >
                            Kick
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-center">
              {ruleSummaryParts.length > 0 && (
                <div
                  className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[12px] font-medium"
                  style={{ color: template.textMuted }}
                >
                  {ruleSummaryParts.map((part, i) => (
                    <React.Fragment key={part}>
                      {i > 0 && (
                        <span aria-hidden="true" style={{ opacity: 0.55 }}>
                          ·
                        </span>
                      )}
                      <span>{part}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
              {spectatorCount > 0 && (
                <div
                  className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[11px] font-medium"
                  style={{ color: template.textMuted, opacity: 0.92 }}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  {lobby.spectatorIds.map((uid, i) => (
                    <React.Fragment key={uid}>
                      {i > 0 && (
                        <span aria-hidden="true" style={{ opacity: 0.5 }}>
                          ,
                        </span>
                      )}
                      <F4TName
                        userId={uid}
                        fallbackLabel={uid === meId ? 'You' : 'Guest'}
                        inFree4Talk={inFree4Talk}
                        widthClass="w-[80px]"
                        fontSize="11px"
                        fontWeight="600"
                        lineHeight="16px"
                        color={template.textMain}
                        textAlign="center"
                      />
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* Bottom action buttons */}
        <div className="w-full flex items-center justify-center gap-2.5 pt-1">
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={onCloseRoom}
                className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold transition hover:brightness-110 active:translate-y-px whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: template.secondaryBg,
                  border: `1px solid ${template.secondaryBorder}`,
                  color: template.secondaryText,
                }}
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                Cancel
              </button>
              <button
                type="button"
                disabled={!bothSeatsReady}
                onClick={onStart}
                className="flex-1 min-h-[42px] px-4 rounded-xl text-[13px] font-bold transition hover:brightness-105 active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: template.accentBg,
                  color: template.accentInk,
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                Start Match
              </button>
            </>
          ) : (
            <>
              {!amSeated && openSeat && (
                <button
                  type="button"
                  onClick={() => onSit(openSeat.slot)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl text-[13px] font-bold transition hover:brightness-105 active:translate-y-px whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5"
                  style={{
                    backgroundColor: template.accentBg,
                    color: template.accentInk,
                  }}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  Join Match
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className={`${
                  !amSeated && openSeat ? 'min-w-[100px]' : 'w-full'
                } min-h-[42px] px-4 rounded-xl text-[13px] font-semibold transition hover:brightness-110 active:translate-y-px whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5`}
                style={{
                  backgroundColor: template.secondaryBg,
                  border: `1px solid ${template.secondaryBorder}`,
                  color: template.secondaryText,
                }}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                Leave
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
