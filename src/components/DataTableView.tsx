import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import type { MonthlyAggregate, OfficerRow } from '../types/dashboard';
import { formatNumberID, formatRupiahFull, officerRowsToDelimited } from '../utils/sheetParser';

interface DataTableViewProps {
  rows: OfficerRow[];
  months: MonthlyAggregate[];
  onEditLocal: (row: OfficerRow) => void;
  onDeleteLocal: (id: string) => Promise<void>;
}

type SortKey = 'default' | 'iuran_desc' | 'iuran_asc' | 'peserta_desc' | 'scr_desc' | 'csat_desc';

const PAGE_SIZE = 25;

export const DataTableView: React.FC<DataTableViewProps> = ({
  rows,
  months,
  onEditLocal,
  onDeleteLocal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('iuran_desc');
  const [page, setPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = rows.filter((r) => {
      if (monthFilter !== 'all' && r.bulanKey !== monthFilter) return false;
      if (!q) return true;
      return r.namaPetugas.toLowerCase().includes(q) || r.bulanLabel.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'iuran_desc') return b.pendapatanIuran - a.pendapatanIuran;
      if (sortBy === 'iuran_asc') return a.pendapatanIuran - b.pendapatanIuran;
      if (sortBy === 'peserta_desc') return b.pesertaAktif - a.pesertaAktif;
      if (sortBy === 'scr_desc') return (b.scr ?? -1) - (a.scr ?? -1);
      if (sortBy === 'csat_desc') return (b.csat ?? -1) - (a.csat ?? -1);
      return a.bulanNum - b.bulanNum || a.no - b.no;
    });
  }, [rows, searchQuery, monthFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const handleDownloadCsv = () => {
    const csv = officerRowsToDelimited(filteredRows, ',');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-bulanan-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTsv = async () => {
    const tsv = officerRowsToDelimited(filteredRows, '\t');
    await navigator.clipboard.writeText(tsv);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama petugas..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-colors"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter bulan"
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">Semua Bulan ({rows.length} baris)</option>
            {months.map((m) => (
              <option key={m.bulanKey} value={m.bulanKey}>
                {m.bulanLabel} ({m.totalPetugas})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortKey);
              setPage(1);
            }}
            aria-label="Urutkan data"
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="iuran_desc">Urut: Iuran Tertinggi</option>
            <option value="iuran_asc">Urut: Iuran Terendah</option>
            <option value="peserta_desc">Urut: Peserta Terbanyak</option>
            <option value="scr_desc">Urut: SCR Tertinggi</option>
            <option value="csat_desc">Urut: CSAT Tertinggi</option>
            <option value="default">Urut: Urutan Sheet</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyTsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            {copiedFeedback ? 'Tersalin' : 'Salin ke Sheets'}
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Unduh CSV
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        {pagedRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Tidak ada baris petugas yang sesuai filter pencarian.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-5 whitespace-nowrap">Periode</th>
                    <th className="py-3 px-4 whitespace-nowrap">Nama Petugas</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        Pendapatan Iuran
                        <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </span>
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Peserta Aktif</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total Survey</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">CSAT</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">SCR</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {pagedRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/90 transition-colors">
                      <td className="py-2.5 px-5 text-slate-600 whitespace-nowrap">
                        {row.bulan} {row.tahun}
                        {row.source === 'local' && (
                          <span className="ml-1.5 text-[11px] text-teal-700">· Lokal</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {row.namaPetugas}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {row.pendapatanIuran > 0 ? formatRupiahFull(row.pendapatanIuran) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.pesertaAktif > 0 ? formatNumberID(row.pesertaAktif) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.totalSurvey > 0 ? formatNumberID(row.totalSurvey) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.csat !== null ? `${formatNumberID(row.csat, 2)}%` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.scr !== null ? `${formatNumberID(row.scr, 2)}%` : '-'}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        {row.source === 'local' ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditLocal(row)}
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md"
                              aria-label={`Edit ${row.namaPetugas}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === row.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteLocal(row.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-md"
                                aria-label={`Hapus ${row.namaPetugas}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Sheet</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <div>
                Menampilkan{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredRows.length)}
                </span>{' '}
                dari{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatNumberID(filteredRows.length)}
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
      </div>
    </div>
  );
};
