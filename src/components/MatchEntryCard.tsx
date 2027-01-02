import React from 'react';
import { Bot, Clock, Eye, Plus, Users } from 'lucide-react';
import type { BotDifficulty } from '../types/game';
import type { UiTemplateConfig } from '../config/uiTemplates';
import { F4TName } from './F4TIdentity';

export type EntryCardMode =
  | 'host-friends'
  | 'host-solo'
  | 'guest-waiting'
  | 'guest-open'
  | 'guest-live'
  | 'standalone';

interface MatchEntryCardProps {
  template: UiTemplateConfig;
  mode: EntryCardMode;
  title: string;
  logoSrc: string;
  ownerId?: string | null;
  ownerFallbackLabel?: string;
  inFree4Talk: boolean;
  seatedCount?: number;
  isPlaying?: boolean;
  soloDifficulty?: BotDifficulty;
  kickRemainingSec?: number;
  onSelectOwnerTab?: (tab: 'friends' | 'solo') => void;
  onSelectDifficulty?: (diff: BotDifficulty) => void;
  onCreateMatch?: () => void;
  onPlaySolo?: () => void;
  onPlayLocal2P?: () => void;
  onJoin?: () => void;
  onWatch?: () => void;
}

export const MatchEntryCard: React.FC<MatchEntryCardProps> = ({
  template,
  mode,
  title,
  logoSrc,
  ownerId,
  ownerFallbackLabel = 'Owner',
  inFree4Talk,
  seatedCount = 1,
  isPlaying = false,
  soloDifficulty = 'medium',
  kickRemainingSec = 0,
  onSelectOwnerTab,
  onSelectDifficulty,
  onCreateMatch,
  onPlaySolo,
  onPlayLocal2P,
  onJoin,
  onWatch,
}) => {
  const isHostMode = mode === 'host-friends' || mode === 'host-solo';
  const isGuestCard = mode === 'guest-open' || mode === 'guest-live';

  const statusLine = isPlaying
    ? `${seatedCount}/2 players · Live`
    : `${seatedCount}/2 players · Waiting`;

  const subtitleText =
    mode === 'host-friends'
      ? '2-player match · Host starts match'
      : mode === 'host-solo'
      ? 'Practice solo against AI'
      : mode === 'standalone'
      ? 'Play vs bot or local 2-player'
      : '';

  return (
    <article
      className="relative w-full overflow-hidden flex flex-col items-center p-6 sm:p-7 gap-5"
      style={{
        backgroundColor: template.cardBg,
        border: `1px solid ${template.cardBorder}`,
        borderRadius: template.cardRadius,
        boxShadow: template.cardShadow,
        fontFamily: template.bodyFont,
      }}
    >
      {/* Top hammered brass accent rule */}
      {template.topAccentBar && (
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ background: template.topAccentBar }}
        />
      )}

      {/* Subtle carved wood corner brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-2.5 w-3 h-3 border-t border-l"
        style={{ borderColor: template.divider }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 right-2.5 w-3 h-3 border-t border-r"
        style={{ borderColor: template.divider }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 w-3 h-3 border-b border-l"
        style={{ borderColor: template.divider }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 w-3 h-3 border-b border-r"
        style={{ borderColor: template.divider }}
      />

      {mode === 'guest-waiting' ? (
        <div className="flex flex-col items-center text-center gap-3 py-3">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: template.surfaceSubtle,
              color: template.textByName,
            }}
          >
            <Clock className="w-5 h-5" />
          </div>
          <h2
            className="text-lg font-bold"
            style={{ fontFamily: template.displayFont, color: template.textMain }}
          >
            Waiting for match
          </h2>
          <p className="text-[13px]" style={{ color: template.textMuted }}>
            The host will open a match shortly.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col items-center text-center gap-2.5 w-full">
            <div
              className="relative rounded-full flex items-center justify-center p-1"
              style={{ border: `1px solid ${template.divider}` }}
            >
              <img
                src={logoSrc}
                alt={`${title} logo`}
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-full object-contain block"
                style={{ filter: 'drop-shadow(0 10px 22px rgba(0,0,0,0.38))' }}
              />
            </div>
            <div className="flex flex-col items-center gap-1 w-full">
              <h2
                className="text-[22px] sm:text-[24px] leading-tight font-bold tracking-[0.04em]"
                style={{
                  fontFamily: template.displayFont,
                  color: template.textMain,
                  textWrap: 'balance',
                }}
              >
                {title}
              </h2>
              {!isGuestCard && subtitleText && (
                <p className="text-[12px]" style={{ color: template.textMuted }}>
                  {subtitleText}
                </p>
              )}
            </div>
          </div>

          {/* Centered host credit + clean unboxed status line for Guest views */}
          {isGuestCard && (
            <div
              className="w-full pt-3 flex flex-col items-center text-center gap-1"
              style={{ borderTop: `1px solid ${template.divider}` }}
            >
              <span
                className="text-[11px] font-medium leading-none"
                style={{ color: template.textMuted }}
              >
                by
              </span>
              <div className="w-full flex justify-center">
                <F4TName
                  userId={ownerId}
                  fallbackLabel={ownerFallbackLabel}
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[180px]"
                  fontSize="14px"
                  fontWeight="700"
                  lineHeight="20px"
                  color={template.textByName}
                  textAlign="center"
                />
              </div>
              <div
                className="text-[12px] mt-1 tabular-nums"
                style={{ color: template.textMuted }}
              >
                {statusLine}
              </div>
            </div>
          )}

          {/* Host Mode Tabs + Solo Difficulty */}
          {(isHostMode || mode === 'standalone') && (
            <div
              className="w-full pt-3.5 flex flex-col gap-3"
              style={{ borderTop: `1px solid ${template.divider}` }}
            >
              {isHostMode && (
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl"
                  style={{ backgroundColor: template.tabTrackBg }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectOwnerTab?.('friends')}
                    className="min-h-[38px] text-[13px] rounded-lg font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        mode === 'host-friends' ? template.tabActiveBg : 'transparent',
                      color:
                        mode === 'host-friends'
                          ? template.tabActiveInk
                          : template.tabInactiveText,
                    }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Friends
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectOwnerTab?.('solo')}
                    className="min-h-[38px] text-[13px] rounded-lg font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        mode === 'host-solo' ? template.tabActiveBg : 'transparent',
                      color:
                        mode === 'host-solo' ? template.tabActiveInk : template.tabInactiveText,
                    }}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Solo
                  </button>
                </div>
              )}

              {(mode === 'host-solo' || mode === 'standalone') && (
                <div className="flex items-center justify-between gap-2.5">
                  <span
                    className="text-xs font-semibold shrink-0"
                    style={{ color: template.textMuted }}
                  >
                    Bot
                  </span>
                  <div
                    className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-lg"
                    style={{ backgroundColor: template.tabTrackBg }}
                  >
                    {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => {
                      const active = soloDifficulty === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => onSelectDifficulty?.(lvl)}
                          className="min-h-[32px] text-xs rounded-md font-bold capitalize transition whitespace-nowrap cursor-pointer"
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

          {/* Action Buttons */}
          <div className="w-full flex flex-col gap-2.5 mt-auto">
            {mode === 'host-friends' && (
              <button
                type="button"
                onClick={onCreateMatch}
                className="w-full min-h-[46px] text-sm px-5 rounded-xl font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-105 active:scale-[0.99]"
                style={{
                  backgroundColor: template.accentBg,
                  color: template.accentInk,
                }}
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Create Match
              </button>
            )}

            {mode === 'host-solo' && (
              <button
                type="button"
                onClick={onPlaySolo}
                className="w-full min-h-[46px] text-sm px-5 rounded-xl font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-105 active:scale-[0.99]"
                style={{
                  backgroundColor: template.accentBg,
                  color: template.accentInk,
                }}
              >
                <Bot className="w-4 h-4" />
                Play vs Bot
              </button>
            )}

            {mode === 'standalone' && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onPlaySolo}
                  className="min-h-[46px] text-sm px-3 rounded-xl font-bold transition whitespace-nowrap cursor-pointer hover:brightness-105 active:scale-[0.99]"
                  style={{
                    backgroundColor: template.accentBg,
                    color: template.accentInk,
                  }}
                >
                  vs Bot
                </button>
                <button
                  type="button"
                  onClick={onPlayLocal2P}
                  className="min-h-[46px] text-sm px-3 rounded-xl font-semibold transition whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: template.secondaryBg,
                    border: `1px solid ${template.secondaryBorder}`,
                    color: template.secondaryText,
                  }}
                >
                  Local 2P
                </button>
              </div>
            )}

            {mode === 'guest-open' && (
              <>
                <button
                  type="button"
                  disabled={kickRemainingSec > 0}
                  onClick={onJoin}
                  className="w-full min-h-[46px] text-sm px-5 rounded-xl font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:brightness-105 active:scale-[0.99]"
                  style={{
                    backgroundColor: template.accentBg,
                    color: template.accentInk,
                  }}
                >
                  {kickRemainingSec > 0 ? (
                    <>
                      <Clock className="w-4 h-4" />
                      Rejoin in {kickRemainingSec}s
                    </>
                  ) : (
                    <>
                      <Users className="w-4 h-4" />
                      Join
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={kickRemainingSec > 0}
                  onClick={onWatch}
                  className="w-full min-h-[42px] text-[13px] px-4 rounded-xl font-semibold transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: template.secondaryBg,
                    border: `1px solid ${template.secondaryBorder}`,
                    color: template.secondaryText,
                  }}
                >
                  <Eye className="w-4 h-4" />
                  Watch Match
                </button>
              </>
            )}

            {mode === 'guest-live' && (
              <button
                type="button"
                disabled={kickRemainingSec > 0}
                onClick={onWatch}
                className="w-full min-h-[46px] text-sm px-5 rounded-xl font-bold transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:brightness-105 active:scale-[0.99]"
                style={{
                  backgroundColor: template.accentBg,
                  color: template.accentInk,
                }}
              >
                {kickRemainingSec > 0 ? (
                  <>
                    <Clock className="w-4 h-4" />
                    Rejoin in {kickRemainingSec}s
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Watch Match
                  </>
                )}
              </button>
            )}
          </div>
        </>
      )}
    </article>
  );
};
