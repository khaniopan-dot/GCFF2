import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, X } from 'lucide-react';
import type {
  InspectorTarget,
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { ClubDetailBody } from './inspector/ClubDetailBody';
import { CompetitionDetailBody } from './inspector/CompetitionDetailBody';
import { LeagueDetailBody } from './inspector/LeagueDetailBody';
import { ManagerDetailBody } from './inspector/ManagerDetailBody';
import { MatchDetailBody } from './inspector/MatchDetailBody';
import { NationDetailBody } from './inspector/NationDetailBody';
import { ActivePlayerDetailBody, RetiredPlayerDetailBody } from './inspector/PlayerDetailBody';
import { StudioIcon } from './common/StudioIcon';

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
  onUpdateState?: (newState: StateFile) => void;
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
  onUpdateState,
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
      const faMatch = (state.free_agents || []).find(
        (fa) => (target.id && fa.id === target.id) || fa.name === target.name
      );
      if (faMatch) {
        return {
          kind: 'active_player' as const,
          player: faMatch,
          club: 'Free Agency',
          league: 'FA',
        };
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

    if (target.kind === 'competition') {
      return { kind: 'competition' as const, compType: target.compType, id: target.id };
    }

    if (target.kind === 'manager') {
      if (target.status !== 'pool' && target.status !== 'retired') {
        if (target.club && target.league && state.players?.[target.league]?.clubs?.[target.club]?.manager) {
          const cObj = state.players[target.league].clubs[target.club];
          return {
            kind: 'manager' as const,
            status: 'active' as const,
            manager: cObj.manager,
            clubName: target.club,
            leagueCode: target.league,
            clubObj: cObj,
          };
        }
        for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
          for (const [cname, cObj] of Object.entries(lgInfo.clubs || {})) {
            const m = cObj.manager;
            if (!m) continue;
            if ((target.id && m.id === target.id) || (m.name === target.name && (!target.club || target.club === cname))) {
              return {
                kind: 'manager' as const,
                status: 'active' as const,
                manager: m,
                clubName: cname,
                leagueCode: lgCode,
                clubObj: cObj,
              };
            }
          }
        }
      }
      if (target.status !== 'retired') {
        const pm = (state.manager_pool || []).find(
          (m) => (target.id && m.id === target.id) || m.name === target.name
        );
        if (pm) {
          return { kind: 'manager' as const, status: 'pool' as const, manager: pm };
        }
      }
      const rm = (state.retired_managers || []).find(
        (m) => (target.id && m.id === target.id) || m.name === target.name
      );
      if (rm) {
        return { kind: 'manager' as const, status: 'retired' as const, manager: rm };
      }
      // Fallback check active in case status wasn't exact
      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        for (const [cname, cObj] of Object.entries(lgInfo.clubs || {})) {
          const m = cObj.manager;
          if (m && ((target.id && m.id === target.id) || m.name === target.name)) {
            return {
              kind: 'manager' as const,
              status: 'active' as const,
              manager: m,
              clubName: cname,
              leagueCode: lgCode,
              clubObj: cObj,
            };
          }
        }
      }
      return null;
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
      : resolved?.kind === 'competition'
      ? `comp-${resolved.compType}-${resolved.id || 'default'}`
      : resolved?.kind === 'manager'
      ? `mgr-${resolved.status}-${resolved.manager.id || resolved.manager.name}`
      : resolved?.kind === 'match'
      ? `match-${resolved.title}-${resolved.match.h}-${resolved.match.a}-${resolved.match.sc}`
      : 'missing';

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const [showDrawerTop, setShowDrawerTop] = useState(false);

  // Inspector Back/Forward navigation stack
  const [navHistory, setNavHistory] = useState<Array<{ key: string; target: InspectorTarget }>>([]);
  const [navIndex, setNavIndex] = useState(-1);
  const skipPushRef = useRef(false);

  useEffect(() => {
    if (!target) {
      setNavHistory([]);
      setNavIndex(-1);
      skipPushRef.current = false;
      return;
    }
    if (skipPushRef.current) {
      skipPushRef.current = false;
      return;
    }
    setNavHistory((prev) => {
      const sliced = navIndex >= 0 ? prev.slice(0, navIndex + 1) : [];
      if (sliced.length > 0 && sliced[sliced.length - 1].key === resolvedKey) {
        return sliced;
      }
      const next = [...sliced, { key: resolvedKey, target }];
      setNavIndex(next.length - 1);
      return next;
    });
  }, [target, resolvedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex >= 0 && navIndex < navHistory.length - 1;

  const handleGoBack = () => {
    if (!canGoBack) return;
    const prevIdx = navIndex - 1;
    const entry = navHistory[prevIdx];
    if (!entry) return;
    skipPushRef.current = true;
    setNavIndex(prevIdx);
    onInspect(entry.target);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIdx = navIndex + 1;
    const entry = navHistory[nextIdx];
    if (!entry) return;
    skipPushRef.current = true;
    setNavIndex(nextIdx);
    onInspect(entry.target);
  };

  const navStateRef = useRef({
    canGoBack: false,
    canGoForward: false,
    navIndex: -1,
    navHistory: [] as Array<{ key: string; target: InspectorTarget }>,
  });
  navStateRef.current = { canGoBack, canGoForward, navIndex, navHistory };

  // Lock background page scroll and bind Escape-to-close + Alt+Left/Right history shortcuts while drawer is open
  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        const { canGoBack: ok, navIndex: idx, navHistory: hist } = navStateRef.current;
        if (ok && hist[idx - 1]) {
          e.preventDefault();
          skipPushRef.current = true;
          setNavIndex(idx - 1);
          onInspect(hist[idx - 1].target);
        }
      } else if (e.altKey && e.key === 'ArrowRight') {
        const { canGoForward: ok, navIndex: idx, navHistory: hist } = navStateRef.current;
        if (ok && hist[idx + 1]) {
          e.preventDefault();
          skipPushRef.current = true;
          setNavIndex(idx + 1);
          onInspect(hist[idx + 1].target);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [target, onClose, onInspect]);

  // Always start at the top when switching between clubs, players, leagues, or nations
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setShowDrawerTop(false);
  }, [resolvedKey]);

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-4xl flex-col border-l border-white/15 bg-[#0E131D] shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canGoBack}
                onClick={handleGoBack}
                className="rounded border border-white/10 p-1 text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label="Go back in profile history"
                title="Back (Alt+←)"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={handleGoForward}
                className="rounded border border-white/10 p-1 text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label="Go forward in profile history"
                title="Forward (Alt+→)"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="truncate text-xs font-medium text-amber-400">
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
                : resolved?.kind === 'competition'
                ? 'Competition Profile'
                : resolved?.kind === 'manager'
                ? resolved.status === 'active'
                  ? 'Active Manager Dossier'
                  : resolved.status === 'pool'
                  ? 'Free-Agent Manager Profile'
                  : 'Retired Manager Archive'
                : resolved?.kind === 'match'
                ? resolved.title
                : 'Record Not Found'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {bookmarkItem && (
              <button
                type="button"
                onClick={() => onToggleBookmark?.(bookmarkItem)}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isBookmarked ? 'bg-amber-400 text-[#0B0F17]' : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                <StudioIcon name="star" size="xs" muted={!isBookmarked} alt="Bookmark" />
                <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
              </button>
            )}
            {resolved?.kind === 'active_player' && playerIdOrName && (
              <button
                type="button"
                onClick={() => onToggleShortlist?.(playerIdOrName)}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isShortlisted ? 'bg-emerald-400 text-[#0B0F17]' : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                <StudioIcon name="shortlist" size="xs" muted={!isShortlisted} alt="Shortlist" />
                <span>{isShortlisted ? 'Shortlisted' : 'Shortlist'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/10 p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              aria-label="Close inspector"
              title="Close (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div
          ref={scrollBodyRef}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            setShowDrawerTop((prev) => (top > 360 ? true : top < 280 ? false : prev));
          }}
          className="scroll-surface flex-1 overflow-y-auto px-6 py-6"
        >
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
              onUpdateState={onUpdateState}
            />
          )}

          {resolved?.kind === 'retired_player' && (
            <RetiredPlayerDetailBody
              key={resolvedKey}
              player={resolved.player}
              state={state}
              onInspect={onInspect}
              onCompareH2H={onCompareH2H}
              onUpdateState={onUpdateState}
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
              onUpdateState={onUpdateState}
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

          {resolved?.kind === 'competition' && (
            <CompetitionDetailBody
              key={resolvedKey}
              compType={resolved.compType}
              id={resolved.id}
              state={state}
              matchesDb={matchesDb}
              digest={digest}
              onInspect={onInspect}
            />
          )}

          {resolved?.kind === 'manager' && (
            <ManagerDetailBody
              key={resolvedKey}
              kind={resolved.status}
              manager={resolved.manager}
              clubName={resolved.clubName}
              leagueCode={resolved.leagueCode}
              clubObj={resolved.clubObj}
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
              onUpdateState={onUpdateState}
            />
          )}
        </div>

        {showDrawerTop && (
          <button
            type="button"
            onClick={() => scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="absolute bottom-5 right-6 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-lg hover:border-amber-400/50 hover:text-amber-300 transition-colors"
            aria-label="Scroll profile to top"
          >
            <ArrowUp className="h-3.5 w-3.5 text-amber-400" />
            <span>Top</span>
          </button>
        )}
      </aside>
    </div>
  );
}
