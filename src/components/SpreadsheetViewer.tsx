import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { RawSheetResponse } from '../types/dashboard';
import { formatNumberID, parseNumericID } from '../utils/sheetParser';

interface SpreadsheetViewerProps {
  spreadsheetId: string;
  spreadsheetUrl: string;
  initialSheetName: string;
  initialRawSheet: RawSheetResponse | null;
}

interface SheetTabInfo {
  name: string;
  gid: string;
}

function getColumnLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

export const SpreadsheetViewer: React.FC<SpreadsheetViewerProps> = ({
  spreadsheetId,
  spreadsheetUrl,
  initialSheetName,
  initialRawSheet,
}) => {
  const [tabs, setTabs] = useState<SheetTabInfo[]>(() =>
    spreadsheetId === '1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds'
      ? [
          { name: 'Bulanan', gid: '0' },
          { name: 'Mingguan', gid: '1344782849' },
          { name: 'Harian', gid: '1227811282' },
          { name: 'TL', gid: '946112917' },
        ]
      : [{ name: initialSheetName || 'bulanan', gid: '0' }]
  );
  const [activeSheetName, setActiveSheetName] = useState<string>(initialSheetName || 'Bulanan');
  const [customSheetInput, setCustomSheetInput] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'embed'>('grid');

  const [sheetData, setSheetData] = useState<RawSheetResponse | null>(initialRawSheet);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  // Sync with parent initialRawSheet if still on initial sheet
  useEffect(() => {
    if (initialRawSheet && activeSheetName.toLowerCase() === initialSheetName.toLowerCase()) {
      setSheetData(initialRawSheet);
    }
  }, [initialRawSheet, activeSheetName, initialSheetName]);

  // Discover tabs in the spreadsheet
  useEffect(() => {
    let mounted = true;
    const loadTabs = async () => {
      try {
        const res = await fetch(`/api/sheets/tabs?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.tabs) && data.tabs.length > 0) {
          setTabs(data.tabs);
        }
      } catch {
        // fallback stays
      }
    };
    loadTabs();
    return () => {
      mounted = false;
    };
  }, [spreadsheetId]);

  const fetchSheet = useCallback(
    async (targetName: string, gid?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          spreadsheetId,
          sheetName: targetName,
        });
        if (gid) params.set('gid', gid);

        const res = await fetch(`/api/sheets/fetch?${params.toString()}`);
        const data = (await res.json()) as RawSheetResponse;
        if (!res.ok || !data.ok) {
          setErrorMsg(data.message || `Gagal memuat sheet "${targetName}".`);
          return;
        }
        setSheetData(data);
        setActiveSheetName(targetName);
        setSortCol(null);
        setPage(1);
      } catch {
        setErrorMsg('Gagal terhubung ke Google Sheets.');
      } finally {
        setLoading(false);
      }
    },
    [spreadsheetId]
  );

  const headers = sheetData?.headers || [];
  const rawRows = sheetData?.rows || [];

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = q
      ? rawRows.filter((row) =>
          headers.some((h) => String(row[h] ?? '').toLowerCase().includes(q))
        )
      : rawRows;

    if (!sortCol) return filtered;

    return [...filtered].sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      const sa = va === null || va === undefined ? '' : String(va).trim();
      const sb = vb === null || vb === undefined ? '' : String(vb).trim();

      const numA = parseNumericID(sa);
      const numB = parseNumericID(sb);
      const aIsNum = sa !== '' && sa !== '-' && /^[\d.,%\sRp-]+$/i.test(sa);
      const bIsNum = sb !== '' && sb !== '-' && /^[\d.,%\sRp-]+$/i.test(sb);

      if (aIsNum && bIsNum) {
        return sortDir === 'asc' ? numA - numB : numB - numA;
      }
      const cmp = sa.localeCompare(sb, 'id', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rawRows, headers, searchQuery, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, safePage, pageSize]);

  const handleSortClick = (header: string) => {
    if (sortCol === header) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(header);
      setSortDir('asc');
    }
    setPage(1);
  };

  const buildDelimited = (delimiter: ',' | '\t'): string => {
    const esc = (v: string | number | null): string => {
      const s = v === null || v === undefined ? '' : String(v);
      if (delimiter === '\t') return s.replace(/\t/g, ' ').replace(/\n/g, ' ');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [headers.map(esc).join(delimiter)];
    for (const row of filteredAndSortedRows) {
      lines.push(headers.map((h) => esc(row[h] ?? '')).join(delimiter));
    }
    return lines.join('\n');
  };

  const handleDownloadCsv = () => {
    const csv = buildDelimited(',');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spreadsheet-${activeSheetName}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTsv = async () => {
    const tsv = buildDelimited('\t');
    await navigator.clipboard.writeText(tsv);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2000);
  };

  const handleLoadCustomSheet = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customSheetInput.trim();
    if (!trimmed) return;
    if (!tabs.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      setTabs((prev) => [...prev, { name: trimmed, gid: '' }]);
    }
    fetchSheet(trimmed);
    setCustomSheetInput('');
  };

  return (
    <div className="space-y-4">
      {/* Header & Sheet Tabs Control Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Data Lengkap Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sheet aktif: <span className="font-mono text-slate-700 font-medium">{activeSheetName}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{formatNumberID(rawRows.length)}</span> baris
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{headers.length}</span> kolom
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tabel Interaktif
              </button>
              <button
                type="button"
                onClick={() => setViewMode('embed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'embed'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Embed Google Sheets
              </button>
            </div>

            <button
              type="button"
              onClick={() => fetchSheet(activeSheetName)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Muat Ulang
            </button>

            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100 transition-colors whitespace-nowrap"
            >
              Buka Asli
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Sheet Switcher & Custom Sheet Loader */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Tab Sheet:</span>
            {tabs.map((tab) => {
              const isActive = tab.name.toLowerCase() === activeSheetName.toLowerCase();
              return (
                <button
                  key={tab.name}
                  type="button"
                  onClick={() => fetchSheet(tab.name, tab.gid || undefined)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.name}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleLoadCustomSheet} className="flex items-center gap-2">
            <input
              type="text"
              value={customSheetInput}
              onChange={(e) => setCustomSheetInput(e.target.value)}
              placeholder="Buka nama tab sheet lain..."
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 w-48"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Muat Tab
            </button>
          </form>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
            {errorMsg}
          </div>
        )}
      </section>

      {viewMode === 'embed' ? (
        /* Native Google Sheets Embed View */
        <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <iframe
            title={`Pratinjau Google Spreadsheet ${activeSheetName}`}
            src={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/htmlembed?widget=true&headers=false`}
            className="w-full h-[680px] border-0"
          />
        </section>
      ) : (
        /* Interactive Spreadsheet Table View */
        <section className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari di seluruh kolom spreadsheet..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Jumlah baris per halaman"
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value={25}>25 baris</option>
                <option value={50}>50 baris</option>
                <option value={100}>100 baris</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyTsv}
                disabled={filteredAndSortedRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {copiedFeedback ? 'Tersalin' : 'Salin Tabel'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={filteredAndSortedRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Unduh CSV
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Memuat data dari sheet <span className="font-mono">{activeSheetName}</span>...
            </div>
          ) : headers.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Tidak ada data yang dapat ditampilkan dari sheet ini.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    {/* Spreadsheet column letter bar */}
                    <tr className="border-b border-slate-200 bg-slate-100/80 text-[10px] font-mono text-slate-400">
                      <th className="py-1.5 px-3 text-center w-12 border-r border-slate-200">#</th>
                      {headers.map((h, idx) => (
                        <th key={`col-letter-${h}`} className="py-1.5 px-4 text-center border-r border-slate-200/70 last:border-r-0">
                          {getColumnLetter(idx)}
                        </th>
                      ))}
                    </tr>
                    {/* Actual Sheet Headers */}
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                      <th className="py-2.5 px-3 text-center text-slate-400 font-mono border-r border-slate-200">
                        1
                      </th>
                      {headers.map((h) => {
                        const isSorted = sortCol === h;
                        return (
                          <th
                            key={h}
                            onClick={() => handleSortClick(h)}
                            className="py-2.5 px-4 whitespace-nowrap cursor-pointer hover:bg-slate-100/80 transition-colors border-r border-slate-200/60 last:border-r-0 select-none"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {h}
                              {isSorted ? (
                                sortDir === 'asc' ? (
                                  <ArrowUp className="w-3 h-3 text-teal-700" aria-hidden="true" />
                                ) : (
                                  <ArrowDown className="w-3 h-3 text-teal-700" aria-hidden="true" />
                                )
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-300" aria-hidden="true" />
                              )}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pagedRows.map((row, rIdx) => {
                      const rowNum = (safePage - 1) * pageSize + rIdx + 2;
                      return (
                        <tr key={rIdx} className="hover:bg-teal-50/40 transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-[11px] text-slate-400 bg-slate-50/50 border-r border-slate-200/80 whitespace-nowrap">
                            {rowNum}
                          </td>
                          {headers.map((h) => {
                            const val = row[h];
                            const strVal = val === null || val === undefined || String(val).trim() === '' ? '—' : String(val);
                            const looksNumeric =
                              strVal !== '—' && /^[\d.,%\sRp+-]+$/i.test(strVal) && /\d/.test(strVal);

                            return (
                              <td
                                key={`${rIdx}-${h}`}
                                className={`py-2.5 px-4 whitespace-nowrap border-r border-slate-100 last:border-r-0 ${
                                  looksNumeric
                                    ? 'text-right font-mono tabular-nums text-slate-800'
                                    : strVal === '—'
                                      ? 'text-slate-300 text-center'
                                      : 'text-slate-800'
                                }`}
                              >
                                {strVal}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600">
                <div>
                  Menampilkan{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {filteredAndSortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                    {Math.min(safePage * pageSize, filteredAndSortedRows.length)}
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatNumberID(filteredAndSortedRows.length)}
                  </span>{' '}
                  baris
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Sebelumnya
                  </button>
                  <span className="font-mono tabular-nums text-slate-700 px-1">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"
                  >
                    Berikutnya
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
