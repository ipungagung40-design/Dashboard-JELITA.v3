import type { MonthlyAggregate, MonthlyNote, OfficerRow } from '../types/dashboard';

const MONTH_NUMBER_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2, peb: 2, pebruari: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

const FULL_MONTH_NAMES: Record<number, string> = {
  1: 'Januari',
  2: 'Februari',
  3: 'Maret',
  4: 'April',
  5: 'Mei',
  6: 'Juni',
  7: 'Juli',
  8: 'Agustus',
  9: 'September',
  10: 'Oktober',
  11: 'November',
  12: 'Desember',
};

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match && match[1] ? match[1] : trimmed;
}

export function parseNumericID(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (val === null || val === undefined) return 0;
  let str = String(val).trim();
  if (!str || str === '-' || str === 'N/A') return 0;

  str = str.replace(/^(rp|idr|usd|\$)\s*/i, '').replace(/%/g, '').trim();

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      str = str.replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    const parts = str.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/\./g, '');
    }
  }

  str = str.replace(/[^\d.-]/g, '');
  const parsed = Number.parseFloat(str);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseOptionalPercent(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  if (!str || str === '-' || str === 'N/A') return null;
  const num = parseNumericID(str);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : null;
}

export function resolveMonthNumber(bulan: string): number {
  const clean = bulan.toLowerCase().trim();
  if (MONTH_NUMBER_MAP[clean]) return MONTH_NUMBER_MAP[clean];
  for (const [k, num] of Object.entries(MONTH_NUMBER_MAP)) {
    if (clean.startsWith(k)) return num;
  }
  return 0;
}

function findHeaderKey(headers: string[], candidates: string[]): string {
  for (const cand of candidates) {
    const exact = headers.find((h) => h.toLowerCase().trim() === cand);
    if (exact) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.find((h) => h.toLowerCase().includes(cand));
    if (partial) return partial;
  }
  return '';
}

export function mapRawRowsToOfficerRows(
  rows: Record<string, string | number | null>[],
  headers: string[],
  source: 'spreadsheet' | 'local' = 'spreadsheet'
): OfficerRow[] {
  const kNo = findHeaderKey(headers, ['no']);
  const kTahun = findHeaderKey(headers, ['tahun', 'year']);
  const kBulan = findHeaderKey(headers, ['bulan', 'month', 'periode']);
  const kPetugas = findHeaderKey(headers, ['nama petugas', 'petugas', 'nama', 'agent', 'pic']);
  const kIuran = findHeaderKey(headers, ['pendapatan iuran', 'iuran', 'pendapatan', 'capaian', 'realisasi']);
  const kPeserta = findHeaderKey(headers, ['peserta aktif', 'peserta', 'aktif']);
  const kSurvey = findHeaderKey(headers, ['total survey', 'survey', 'survei']);
  const kCsat = findHeaderKey(headers, ['csat']);
  const kScr = findHeaderKey(headers, ['scr']);

  const result: OfficerRow[] = [];

  rows.forEach((row, idx) => {
    const bulanRaw = kBulan ? String(row[kBulan] ?? '').trim() : '';
    const namaRaw = kPetugas ? String(row[kPetugas] ?? '').trim() : '';
    if (!bulanRaw && !namaRaw) return;

    const tahun = kTahun ? Math.round(parseNumericID(row[kTahun])) || 2026 : 2026;
    const bulanNum = resolveMonthNumber(bulanRaw) || ((idx % 12) + 1);
    const fullMonth = FULL_MONTH_NAMES[bulanNum] || bulanRaw || `Bulan ${bulanNum}`;
    const bulanKey = `${tahun}-${String(bulanNum).padStart(2, '0')}`;
    const bulanLabel = `${fullMonth} ${tahun}`;

    const totalSurvey = kSurvey ? Math.round(parseNumericID(row[kSurvey])) : 0;
    const rawCsat = kCsat ? parseOptionalPercent(row[kCsat]) : null;
    // Ignore 0.00% CSAT when there are 0 surveys submitted so average CSAT stays accurate
    const csat = rawCsat !== null && (totalSurvey > 0 || rawCsat > 0) ? rawCsat : null;
    const scr = kScr ? parseOptionalPercent(row[kScr]) : null;

    result.push({
      id: `${source}-${bulanKey}-${idx}-${namaRaw}`.toLowerCase().replace(/\s+/g, '_'),
      no: kNo ? Math.round(parseNumericID(row[kNo])) || idx + 1 : idx + 1,
      tahun,
      bulan: bulanRaw || fullMonth,
      bulanNum,
      bulanKey,
      bulanLabel,
      namaPetugas: namaRaw || `Petugas ${idx + 1}`,
      pendapatanIuran: kIuran ? parseNumericID(row[kIuran]) : 0,
      pesertaAktif: kPeserta ? Math.round(parseNumericID(row[kPeserta])) : 0,
      totalSurvey,
      csat,
      scr,
      source,
    });
  });

  return result;
}

export function aggregateByMonth(
  rows: OfficerRow[],
  notesMap: Record<string, MonthlyNote>
): MonthlyAggregate[] {
  const groups = new Map<string, OfficerRow[]>();
  for (const r of rows) {
    const arr = groups.get(r.bulanKey);
    if (arr) {
      arr.push(r);
    } else {
      groups.set(r.bulanKey, [r]);
    }
  }

  const sortedKeys = Array.from(groups.keys()).sort();
  const aggregates: MonthlyAggregate[] = [];

  for (let i = 0; i < sortedKeys.length; i++) {
    const key = sortedKeys[i];
    const groupRows = groups.get(key)!;
    const first = groupRows[0];

    const pendapatanIuran = groupRows.reduce((s, r) => s + r.pendapatanIuran, 0);
    const pesertaAktif = groupRows.reduce((s, r) => s + r.pesertaAktif, 0);
    const totalSurvey = groupRows.reduce((s, r) => s + r.totalSurvey, 0);

    const produktifRows = groupRows.filter((r) => r.pendapatanIuran > 0);
    const zeroIuranCount = groupRows.length - produktifRows.length;

    const csatRows = groupRows.filter((r) => r.csat !== null);
    const avgCsat =
      csatRows.length > 0
        ? Number((csatRows.reduce((s, r) => s + (r.csat || 0), 0) / csatRows.length).toFixed(2))
        : null;

    const scrRows = groupRows.filter((r) => r.scr !== null);
    const avgScr =
      scrRows.length > 0
        ? Number((scrRows.reduce((s, r) => s + (r.scr || 0), 0) / scrRows.length).toFixed(2))
        : null;

    const prev = i > 0 ? aggregates[i - 1] : null;
    const iuranMoMPct =
      prev && prev.pendapatanIuran > 0
        ? Number((((pendapatanIuran - prev.pendapatanIuran) / prev.pendapatanIuran) * 100).toFixed(1))
        : null;
    const pesertaMoMPct =
      prev && prev.pesertaAktif > 0
        ? Number((((pesertaAktif - prev.pesertaAktif) / prev.pesertaAktif) * 100).toFixed(1))
        : null;
    const scrMoMPct =
      prev && prev.avgScr !== null && avgScr !== null
        ? Number((avgScr - prev.avgScr).toFixed(2))
        : null;

    const topPetugas = [...groupRows]
      .sort((a, b) => b.pendapatanIuran - a.pendapatanIuran)
      .slice(0, 3)
      .map((r) => ({ nama: r.namaPetugas, iuran: r.pendapatanIuran, scr: r.scr }));

    const iuranDeltaText =
      iuranMoMPct !== null
        ? ` (${iuranMoMPct >= 0 ? '+' : ''}${formatNumberID(iuranMoMPct, 1)}% dibanding bulan sebelumnya)`
        : '';

    const parts: string[] = [
      `Total pendapatan iuran mencapai ${formatRupiahCompact(pendapatanIuran)}${iuranDeltaText} dari ${formatNumberID(pesertaAktif)} peserta aktif dengan ${produktifRows.length} dari ${groupRows.length} petugas mencatatkan setoran.`,
    ];

    if (avgScr !== null) {
      const scrDelta =
        scrMoMPct !== null ? ` (${scrMoMPct >= 0 ? '+' : ''}${formatNumberID(scrMoMPct, 2)} poin)` : '';
      parts.push(`Rata-rata SCR tercatat ${formatNumberID(avgScr, 2)}%${scrDelta}.`);
    }

    if (avgCsat !== null && totalSurvey > 0) {
      parts.push(
        `Kepuasan pelanggan (CSAT) berada di ${formatNumberID(avgCsat, 2)}% dari ${formatNumberID(totalSurvey)} survei masuk.`
      );
    }

    if (topPetugas[0] && topPetugas[0].iuran > 0) {
      parts.push(
        `Kontributor tertinggi: ${topPetugas[0].nama} (${formatRupiahCompact(topPetugas[0].iuran)}).`
      );
    }

    aggregates.push({
      bulanKey: key,
      tahun: first.tahun,
      bulan: first.bulan,
      bulanNum: first.bulanNum,
      bulanLabel: first.bulanLabel,
      totalPetugas: groupRows.length,
      petugasProduktif: produktifRows.length,
      zeroIuranCount,
      pendapatanIuran,
      iuranMoMPct,
      pesertaAktif,
      pesertaMoMPct,
      totalSurvey,
      avgCsat,
      csatRespondents: csatRows.length,
      avgScr,
      scrMoMPct,
      topPetugas,
      autoAnalysis: parts.join(' '),
      note: notesMap[key],
    });
  }

  return aggregates;
}

export function parseDelimitedText(text: string): {
  headers: string[];
  rows: Record<string, string | number | null>[];
} {
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleanText) return { headers: [], rows: [] };

  const lines = cleanText.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;

  let delimiter = ',';
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) {
    delimiter = '\t';
  } else if (semiCount > commaCount) {
    delimiter = ';';
  }

  const parseLine = (line: string): string[] => {
    if (delimiter === '\t') return line.split('\t').map((c) => c.trim());
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const parsedLines = lines.map(parseLine);
  let headerIdx = parsedLines.findIndex((row) => row.filter((c) => c !== '').length >= 2);
  if (headerIdx === -1) headerIdx = 0;

  const headers = parsedLines[headerIdx].map((h, i) => h || `Kolom_${i + 1}`);
  const rows: Record<string, string | number | null>[] = [];
  for (let i = headerIdx + 1; i < parsedLines.length; i++) {
    const cells = parsedLines[i];
    if (cells.every((c) => c === '')) continue;
    const obj: Record<string, string | number | null> = {};
    headers.forEach((h, colIdx) => {
      obj[h] = cells[colIdx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export function formatNumberID(num: number, decimals = 0): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatRupiahFull(num: number): string {
  return `Rp ${formatNumberID(Math.round(num), 0)}`;
}

export function formatRupiahCompact(num: number): string {
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `Rp ${formatNumberID(num / 1_000_000_000, 2)} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${formatNumberID(num / 1_000_000, 2)} Jt`;
  }
  if (abs >= 10_000) {
    return `Rp ${formatNumberID(num / 1_000, 1)} Rb`;
  }
  return formatRupiahFull(num);
}

export function formatCompactAxis(num: number): string {
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) return `${formatNumberID(num / 1_000_000_000, 1)}M`;
  if (abs >= 1_000_000) return `${formatNumberID(num / 1_000_000, 1)}Jt`;
  if (abs >= 1_000) return `${formatNumberID(num / 1_000, 0)}Rb`;
  return formatNumberID(num, 0);
}

export function officerRowsToDelimited(rows: OfficerRow[], delimiter: ',' | '\t' = ','): string {
  const headers = ['No', 'Tahun', 'Bulan', 'Nama Petugas', 'Pendapatan iuran', 'Peserta aktif', 'Total Survey', 'CSAT', 'SCR'];
  const esc = (v: string | number | null): string => {
    const s = v === null || v === undefined ? '' : String(v);
    if (delimiter === '\t') return s.replace(/\t/g, ' ').replace(/\n/g, ' ');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(delimiter)];
  for (const r of rows) {
    lines.push(
      [
        esc(r.no),
        esc(r.tahun),
        esc(r.bulan),
        esc(r.namaPetugas),
        esc(formatNumberID(r.pendapatanIuran)),
        esc(formatNumberID(r.pesertaAktif)),
        esc(r.totalSurvey || ''),
        esc(r.csat !== null ? `${formatNumberID(r.csat, 2)}%` : ''),
        esc(r.scr !== null ? `${formatNumberID(r.scr, 2)}%` : ''),
      ].join(delimiter)
    );
  }
  return lines.join('\n');
}
