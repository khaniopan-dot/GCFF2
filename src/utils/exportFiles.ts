import type { MatchesDatabase, StateFile } from '../types/gcff';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportStateJson(state: StateFile) {
  downloadTextFile(
    `state_${state.meta.year}.json`,
    JSON.stringify(state),
    'application/json;charset=utf-8'
  );
}

export function exportMatchesJson(matchesDb: MatchesDatabase) {
  downloadTextFile(
    `db_matches_${matchesDb.year}.json`,
    JSON.stringify(matchesDb),
    'application/json;charset=utf-8'
  );
}

export function exportClubsJson(state: StateFile) {
  const clubsOnly: Record<string, { name: string; clubs: Record<string, unknown> }> = {};
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    clubsOnly[lgCode] = { name: lgInfo.name, clubs: {} };
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      const { players: _players, ...rest } = cinfo;
      clubsOnly[lgCode].clubs[cname] = rest;
    }
  }
  downloadTextFile(
    `gcff_${state.meta.year}_clubs.json`,
    JSON.stringify(clubsOnly),
    'application/json;charset=utf-8'
  );
}

export function exportPlayersJson(state: StateFile) {
  downloadTextFile(
    `gcff_${state.meta.year}_players.json`,
    JSON.stringify(state.players),
    'application/json;charset=utf-8'
  );
}

export function exportYearbookTxt(year: number, text: string) {
  downloadTextFile(`yearbook_${year}.txt`, text, 'text/plain;charset=utf-8');
}

export function exportWeekbookTxt(year: number, week: number, text: string) {
  downloadTextFile(`weekbook_${year}_wk${week}.txt`, text, 'text/plain;charset=utf-8');
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  downloadTextFile(filename, lines.join('\r\n'), 'text/csv;charset=utf-8');
}
