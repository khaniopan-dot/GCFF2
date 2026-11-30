import { useMemo } from 'react';
import { X } from 'lucide-react';
import type {
  InspectorTarget,
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { ClubDetailBody } from './inspector/ClubDetailBody';
import { LeagueDetailBody } from './inspector/LeagueDetailBody';
import { MatchDetailBody } from './inspector/MatchDetailBody';
import { NationDetailBody } from './inspector/NationDetailBody';
import { ActivePlayerDetailBody, RetiredPlayerDetailBody } from './inspector/PlayerDetailBody';

interface InspectorDrawerProps {
  target: InspectorTarget | null;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  bookmarks?: Array<{ type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }>;
  shortlist?: string[];
  onToggleBookmark?: (item: { type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }) => void;
  onToggleShortlist?: (playerIdOrName: string) => void;
  onClose: () => void;
  onInspect: (target: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player' | 'nation', name: string) => void;
}

export function InspectorDrawer({
  target,
  state,
  matchesDb,
  digest,
  bookmarks = [],
  shortlist = [],
  onToggleBookmark,
  onToggleShortlist,
  onClose,
  onInspect,
  onCompareH2H,
}: InspectorDrawerProps) {
  const resolved = useMemo(() => {
    if (!target) return null;

    if (target.kind === 'player') {
      if (!target.retired) {
        for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
          for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
            const found = club.players.find(
              (p) => (target.id && p.id === target.id) || p.name === target.name
            );
            if (found) {
              return { kind: 'active_player' as const, player: found, club: cname, league: lgCode };
            }
          }
        }
      }
      const retired = (state.retired_players || []).find(
        (rp) => (target.id && rp.id === target.id) || rp.name === target.name
      );
      if (retired) {
        return { kind: 'retired_player' as const, player: retired };
      }
      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
          const found = club.players.find((p) => p.name === target.name);
          if (found) return { kind: 'active_player' as const, player: found, club: cname, league: lgCode };
        }
      }
      for (const nat of Object.values(state.nations || {})) {
        const res = (nat.reserve_players || []).find(
          (rp) => (target.id && rp.id === target.id) || rp.name === target.name
        );
        if (res) {
          return {
            kind: 'active_player' as const,
            player: res,
            club: res.domestic_club_label || `${nat.name} Domestic XI`,
            league: nat.domesticLeague || 'NAT',
          };
        }
      }
      return null;
    }

    if (target.kind === 'club') {
      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        const club = lgInfo.clubs?.[target.name];
        if (club) {
          return {
            kind: 'club' as const,
            name: target.name,
            league: lgCode,
            leagueName: lgInfo.name,
            club,
          };
        }
      }
      return null;
    }

    if (target.kind === 'nation') {
      return { kind: 'nation' as const, name: target.name };
    }

    if (target.kind === 'league') {
      return { kind: 'league' as const, code: target.code };
    }

    return { kind: 'match' as const, match: target.match, title: target.title, subtitle: target.subtitle };
  }, [target, state]);

  const bookmarkItem = useMemo(() => {
    if (!resolved) return null;
    if (resolved.kind === 'club') return { type: 'club' as const, id: resolved.name, label: resolved.name, sub: resolved.league };
    if (resolved.kind === 'league') return { type: 'league' as const, id: resolved.code, label: resolved.code };
    if (resolved.kind === 'nation') return { type: 'nation' as const, id: resolved.name, label: resolved.name };
    if (resolved.kind === 'active_player') return { type: 'player' as const, id: resolved.player.id || resolved.player.name, label: resolved.player.name, sub: resolved.club };
    return null;
  }, [resolved]);

  const isBookmarked = bookmarkItem ? bookmarks.some((b) => b.type === bookmarkItem.type && b.id === bookmarkItem.id) : false;
  const playerIdOrName = resolved?.kind === 'active_player' ? (resolved.player.id || resolved.player.name) : null;
  const isShortlisted = playerIdOrName ? shortlist.includes(playerIdOrName) : false;

  if (!target) return null;

  const resolvedKey =
    resolved?.kind === 'active_player'
      ? `ap-${resolved.player.id || resolved.player.name}`
      : resolved?.kind === 'retired_player'
      ? `rp-${resolved.player.id || resolved.player.name}`
      : resolved?.kind === 'club'
      ? `club-${resolved.league}-${resolved.name}`
      : resolved?.kind === 'nation'
      ? `nation-${resolved.name}`
      : resolved?.kind === 'league'
      ? `league-${resolved.code}`
      : resolved?.kind === 'match'
      ? `match-${resolved.title}-${resolved.match.h}-${resolved.match.a}-${resolved.match.sc}`
      : 'missing';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-4xl flex-col border-l border-white/15 bg-[#0E131D] shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="text-xs font-medium text-amber-400">
            {resolved?.kind === 'active_player'
              ? 'Active Player Profile'
              : resolved?.kind === 'retired_player'
              ? 'Retired Legend Archive'
              : resolved?.kind === 'club'
              ? 'Club Dossier'
              : resolved?.kind === 'nation'
              ? 'National Team Dossier'
              : resolved?.kind === 'league'
              ? 'League Profile'
              : resolved?.kind === 'match'
              ? resolved.title
              : 'Record Not Found'}
          </div>
          <div className="flex items-center gap-2">
            {bookmarkItem && (
              <button
                type="button"
                onClick={() => onToggleBookmark?.(bookmarkItem)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isBookmarked ? 'bg-amber-400 text-[#0B0F17]' : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                ★ {isBookmarked ? 'Bookmarked' : 'Bookmark'}
              </button>
            )}
            {resolved?.kind === 'active_player' && playerIdOrName && (
              <button
                type="button"
                onClick={() => onToggleShortlist?.(playerIdOrName)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isShortlisted ? 'bg-emerald-400 text-[#0B0F17]' : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                📌 {isShortlisted ? 'Shortlisted' : 'Shortlist'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/10 p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              aria-label="Close inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {!resolved && (
            <p className="text-sm text-slate-400">
              Could not locate this entity in Season {state.meta.year}.
            </p>
          )}

          {resolved?.kind === 'active_player' && (
            <ActivePlayerDetailBody
              key={resolvedKey}
              player={resolved.player}
              club={resolved.club}
              league={resolved.league}
              state={state}
              matchesDb={matchesDb}
              digest={digest}
              onInspect={onInspect}
              onCompareH2H={onCompareH2H}
            />
          )}

          {resolved?.kind === 'retired_player' && (
            <RetiredPlayerDetailBody
              key={resolvedKey}
              player={resolved.player}
              state={state}
              onInspect={onInspect}
              onCompareH2H={onCompareH2H}
            />
          )}

          {resolved?.kind === 'club' && (
            <ClubDetailBody
              key={resolvedKey}
              name={resolved.name}
              league={resolved.league}
              leagueName={resolved.leagueName}
              club={resolved.club}
              state={state}
              matchesDb={matchesDb}
              digest={digest}
              onInspect={onInspect}
              onCompareH2H={onCompareH2H}
            />
          )}

          {resolved?.kind === 'nation' && (
            <NationDetailBody
              key={resolvedKey}
              nationName={resolved.name}
              state={state}
              matchesDb={matchesDb}
              digest={digest}
              onInspect={onInspect}
              onCompareH2H={onCompareH2H}
            />
          )}

          {resolved?.kind === 'league' && (
            <LeagueDetailBody
              key={resolvedKey}
              leagueCode={resolved.code}
              state={state}
              digest={digest}
              onInspect={onInspect}
            />
          )}

          {resolved?.kind === 'match' && (
            <MatchDetailBody
              key={resolvedKey}
              match={resolved.match}
              subtitle={resolved.subtitle}
              state={state}
              onInspect={onInspect}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
