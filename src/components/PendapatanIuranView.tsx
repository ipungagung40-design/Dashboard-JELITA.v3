import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Search,
  Wallet,
} from 'lucide-react';
import type { MonthlyAggregate, OfficerRow } from '../types/dashboard';
import { formatNumberID, formatRupiahCompact, formatRupiahFull } from '../utils/sheetParser';

interface PendapatanIuranViewProps {
  rows: OfficerRow[];
  months: MonthlyAggregate[];
}

interface OfficerBreakdown {
  namaPetugas: string;
  byMonth: Record<string, number>;
  totalIuran: number;
  activeMonths: number;
  avgPerMonth: number;
  totalPeserta: number;
}

type BreakdownSortKey = 'total_desc' | 'total_asc' | 'name_asc' | 'avg_desc';

const PAGE_SIZE = 25;

export const PendapatanIuranView: React.FC<PendapatanIuranViewProps> = ({
  rows,
  months,
}) => {
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<BreakdownSortKey>('total_desc');
  const [page, setPage] = useState(1);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const visibleMonths = useMemo(() => {
    if (selectedMonthKey === 'all') return months;
    return months.filter((m) => m.bulanKey === selectedMonthKey);
  }, [months, selectedMonthKey]);

  const grandTotalIuran = useMemo(() => {
    return visibleMonths.reduce((sum, m) => sum + m.pendapatanIuran, 0);
  }, [visibleMonths]);

  const peakMonth = useMemo(() => {
    if (months.length === 0) return null;
    return [...months].sort((a, b) => b.pendapatanIuran - a.pendapatanIuran)[0];
  }, [months]);

  const grandTotalPetugasProduktif = useMemo(() => {
    if (visibleMonths.length === 1) return visibleMonths[0].petugasProduktif;
    const activeNames = new Set(
      rows
        .filter((r) => r.pendapatanIuran > 0 && visibleMonths.some((m) => m.bulanKey === r.bulanKey))
        .map((r) => r.namaPetugas)
    );
    return activeNames.size;
  }, [rows, visibleMonths]);

  const officerBreakdowns = useMemo<OfficerBreakdown[]>(() => {
    const allowedMonthKeys = new Set(visibleMonths.map((m) => m.bulanKey));
    const map = new Map<string, OfficerBreakdown>();

    for (const r of rows) {
      if (!allowedMonthKeys.has(r.bulanKey)) continue;
      let item = map.get(r.namaPetugas);
      if (!item) {
        item = {
          namaPetugas: r.namaPetugas,
          byMonth: {},
          totalIuran: 0,
          activeMonths: 0,
          avgPerMonth: 0,
          totalPeserta: 0,
        };
        map.set(r.namaPetugas, item);
      }
      item.byMonth[r.bulanKey] = (item.byMonth[r.bulanKey] || 0) + r.pendapatanIuran;
      item.totalIuran += r.pendapatanIuran;
      item.totalPeserta += r.pesertaAktif;
      if (r.pendapatanIuran > 0) {
        item.activeMonths += 1;
      }
    }

    const monthCount = Math.max(1, visibleMonths.length);
    return Array.from(map.values()).map((item) => ({
      ...item,
      avgPerMonth: Math.round(item.totalIuran / monthCount),
    }));
  }, [rows, visibleMonths]);

  const topContributor = useMemo(() => {
    if (officerBreakdowns.length === 0) return null;
    return [...officerBreakdowns].sort((a, b) => b.totalIuran - a.totalIuran)[0];
  }, [officerBreakdowns]);

  const filteredBreakdowns = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = q
      ? officerBreakdowns.filter((o) => o.namaPetugas.toLowerCase().includes(q))
      : officerBreakdowns;

    return [...list].sort((a, b) => {
      if (sortBy === 'total_desc') return b.totalIuran - a.totalIuran;
      if (sortBy === 'total_asc') return a.totalIuran - b.totalIuran;
      if (sortBy === 'avg_desc') return b.avgPerMonth - a.avgPerMonth;
      return a.namaPetugas.localeCompare(b.namaPetugas, 'id');
    });
  }, [officerBreakdowns, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredBreakdowns.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedBreakdowns = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBreakdowns.slice(start, start + PAGE_SIZE);
  }, [filteredBreakdowns, safePage]);

  const maxMonthlyIuran = useMemo(() => {
    return Math.max(1, ...months.map((m) => m.pendapatanIuran));
  }, [months]);

  const maxOfficerIuran = useMemo(() => {
    return Math.max(1, ...officerBreakdowns.map((o) => o.totalIuran));
  }, [officerBreakdowns]);

  const buildBreakdownDelimited = (delimiter: ',' | '\t'): string => {
    const monthHeaders = visibleMonths.map((m) => `${m.bulan} ${m.tahun}`);
    const headers = [
      'No',
      'Nama Petugas',
      ...monthHeaders,
      'Total Pendapatan Iuran',
      'Rata-rata per Bulan',
      'Kontribusi (%)',
    ];

    const esc = (v: string | number): string => {
      const s = String(v ?? '');
      if (delimiter === '\t') return s.replace(/\t/g, ' ').replace(/\n/g, ' ');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };

    const lines = [headers.join(delimiter)];
    filteredBreakdowns.forEach((item, idx) => {
      const share = grandTotalIuran > 0 ? ((item.totalIuran / grandTotalIuran) * 100).toFixed(2) : '0.00';
      const monthCells = visibleMonths.map((m) => formatNumberID(item.byMonth[m.bulanKey] || 0));
      lines.push(
        [
          esc(idx + 1),
          esc(item.namaPetugas),
          ...monthCells.map(esc),
          esc(formatNumberID(item.totalIuran)),
          esc(formatNumberID(item.avgPerMonth)),
          esc(`${share.replace('.', ',')}%`),
        ].join(delimiter)
      );
    });
    return lines.join('\n');
  };

  const handleDownloadCsv = () => {
    const csv = buildBreakdownDelimited(',');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `breakdown-pendapatan-iuran-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTsv = async () => {
    const tsv = buildBreakdownDelimited('\t');
    await navigator.clipboard.writeText(tsv);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* 3-Column Highlight Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Sorotan pendapatan iuran">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">
              {selectedMonthKey === 'all' ? 'Total Akumulasi Iuran' : `Total Iuran ${visibleMonths[0]?.bulanLabel || ''}`}
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
              {formatRupiahCompact(grandTotalIuran)}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              Rata-rata{' '}
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {formatRupiahCompact(Math.round(grandTotalIuran / Math.max(1, visibleMonths.length)))}
              </span>{' '}
              per bulan
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Bulan Pendapatan Tertinggi</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
              {peakMonth ? formatRupiahCompact(peakMonth.pendapatanIuran) : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 truncate">
              {peakMonth
                ? `${peakMonth.bulanLabel} · ${peakMonth.petugasProduktif} petugas menyetor`
                : 'Belum ada data'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <CalendarRange className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Kontributor Terbesar</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums tracking-tight text-emerald-700">
              {topContributor ? formatRupiahCompact(topContributor.totalIuran) : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 font-medium truncate">
              {topContributor
                ? `${topContributor.namaPetugas} (${formatNumberID(
                    grandTotalIuran > 0 ? (topContributor.totalIuran / grandTotalIuran) * 100 : 0,
                    1
                  )}%)`
                : 'Belum ada data'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Tabel 1: Total Pendapatan Iuran per Bulan */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Total Pendapatan Iuran per Bulan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik baris bulan untuk menyaring breakdown petugas pada bulan tersebut
            </p>
          </div>
          {selectedMonthKey !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonthKey('all');
                setPage(1);
              }}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 underline underline-offset-2 self-start sm:self-auto whitespace-nowrap"
            >
              Tampilkan semua bulan
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-5 whitespace-nowrap">Bulan / Periode</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Petugas Menyetor</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Total Pendapatan Iuran</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Rata-rata / Petugas</th>
                <th className="py-3 px-4 whitespace-nowrap min-w-[160px]">Porsi Total</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Pertumbuhan MoM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {months.map((m) => {
                const isSelected = selectedMonthKey === m.bulanKey;
                const totalAllMonths = months.reduce((s, x) => s + x.pendapatanIuran, 0);
                const sharePct =
                  totalAllMonths > 0 ? (m.pendapatanIuran / totalAllMonths) * 100 : 0;
                const relWidth = (m.pendapatanIuran / maxMonthlyIuran) * 100;
                const avgPerOfficer =
                  m.petugasProduktif > 0 ? Math.round(m.pendapatanIuran / m.petugasProduktif) : 0;

                return (
                  <tr
                    key={m.bulanKey}
                    onClick={() => {
                      setSelectedMonthKey(isSelected ? 'all' : m.bulanKey);
                      setPage(1);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">
                      {m.bulanLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {m.petugasProduktif} / {m.totalPetugas}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiahFull(m.pendapatanIuran)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatRupiahFull(avgPerOfficer)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                          <div
                            className="h-full bg-teal-600 rounded-full"
                            style={{ width: `${relWidth}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-slate-600">
                          {formatNumberID(sharePct, 1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.iuranMoMPct !== null ? (
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 font-medium ${
                            m.iuranMoMPct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {m.iuranMoMPct >= 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {m.iuranMoMPct >= 0 ? '+' : ''}
                          {formatNumberID(m.iuranMoMPct, 1)}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-900">
                <td className="py-3.5 px-5 whitespace-nowrap">
                  Total Keseluruhan ({months.length} Bulan)
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                  —
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatRupiahFull(months.reduce((s, m) => s + m.pendapatanIuran, 0))}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {months.length > 0
                    ? `${formatRupiahFull(
                        Math.round(
                          months.reduce((s, m) => s + m.pendapatanIuran, 0) / months.length
                        )
                      )} /bln`
                    : '—'}
                </td>
                <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                  100,0%
                </td>
                <td className="py-3.5 px-5 text-right text-slate-400">—</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Tabel 2: Breakdown Pendapatan Iuran Berdasarkan Nama Petugas */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-5 border-b border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Breakdown Pendapatan Iuran Berdasarkan Nama Petugas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rincian kontribusi per petugas{' '}
                {selectedMonthKey === 'all'
                  ? `selama ${visibleMonths.length} bulan`
                  : `pada ${visibleMonths[0]?.bulanLabel || ''}`}{' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="font-mono tabular-nums">{grandTotalPetugasProduktif}</span> petugas menyetor
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyTsv}
                disabled={filteredBreakdowns.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {copiedFeedback ? 'Tersalin' : 'Salin ke Sheets'}
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={filteredBreakdowns.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Unduh CSV
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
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
              value={selectedMonthKey}
              onChange={(e) => {
                setSelectedMonthKey(e.target.value);
                setPage(1);
              }}
              aria-label="Filter bulan breakdown"
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="all">Semua Bulan ({months.length})</option>
              {months.map((m) => (
                <option key={m.bulanKey} value={m.bulanKey}>
                  {m.bulanLabel}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as BreakdownSortKey);
                setPage(1);
              }}
              aria-label="Urutkan breakdown petugas"
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="total_desc">Urut: Total Iuran Tertinggi</option>
              <option value="total_asc">Urut: Total Iuran Terendah</option>
              <option value="avg_desc">Urut: Rata-rata Tertinggi</option>
              <option value="name_asc">Urut: Nama Petugas (A–Z)</option>
            </select>
          </div>
        </div>

        {pagedBreakdowns.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Tidak ada nama petugas yang cocok dengan pencarian.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap w-12">No</th>
                    <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                      Nama Petugas
                    </th>
                    {visibleMonths.map((m) => (
                      <th key={m.bulanKey} className="py-3 px-3.5 text-right whitespace-nowrap">
                        {m.bulan}
                      </th>
                    ))}
                    <th className="py-3 px-4 text-right whitespace-nowrap bg-slate-100/70 text-slate-700">
                      Total Iuran
                    </th>
                    {visibleMonths.length > 1 && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">Rata-rata / Bln</th>
                    )}
                    <th className="py-3 px-5 whitespace-nowrap min-w-[140px]">Kontribusi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {pagedBreakdowns.map((officer, idx) => {
                    const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                    const sharePct =
                      grandTotalIuran > 0 ? (officer.totalIuran / grandTotalIuran) * 100 : 0;
                    const relOfficerWidth = (officer.totalIuran / maxOfficerIuran) * 100;

                    return (
                      <tr key={officer.namaPetugas} className="hover:bg-slate-50/90 transition-colors">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              rowNumber <= 3 && sortBy === 'total_desc'
                                ? 'font-bold text-teal-700'
                                : 'text-slate-400'
                            }
                          >
                            {rowNumber}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap sticky left-0 bg-white z-10 border-r border-slate-100">
                          {officer.namaPetugas}
                        </td>
                        {visibleMonths.map((m) => {
                          const val = officer.byMonth[m.bulanKey] || 0;
                          return (
                            <td
                              key={m.bulanKey}
                              className={`py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                val > 0 ? 'text-slate-700' : 'text-slate-300'
                              }`}
                            >
                              {val > 0 ? formatNumberID(val) : '-'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap bg-slate-50/70">
                          {formatRupiahFull(officer.totalIuran)}
                        </td>
                        {visibleMonths.length > 1 && (
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {formatRupiahFull(officer.avgPerMonth)}
                          </td>
                        )}
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                              <div
                                className="h-full bg-teal-600 rounded-full"
                                style={{ width: `${relOfficerWidth}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-slate-600">
                              {formatNumberID(sharePct, 2)}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-900">
                    <td className="py-3.5 px-4" />
                    <td className="py-3.5 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                      Total ({filteredBreakdowns.length} Petugas)
                    </td>
                    {visibleMonths.map((m) => {
                      const colSum = filteredBreakdowns.reduce(
                        (s, o) => s + (o.byMonth[m.bulanKey] || 0),
                        0
                      );
                      return (
                        <td
                          key={m.bulanKey}
                          className="py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap"
                        >
                          {formatNumberID(colSum)}
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap bg-slate-100">
                      {formatRupiahFull(
                        filteredBreakdowns.reduce((s, o) => s + o.totalIuran, 0)
                      )}
                    </td>
                    {visibleMonths.length > 1 && (
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRupiahFull(
                          Math.round(
                            filteredBreakdowns.reduce((s, o) => s + o.totalIuran, 0) /
                              Math.max(1, visibleMonths.length)
                          )
                        )}
                      </td>
                    )}
                    <td className="py-3.5 px-5 font-mono tabular-nums whitespace-nowrap">
                      {grandTotalIuran > 0
                        ? `${formatNumberID(
                            (filteredBreakdowns.reduce((s, o) => s + o.totalIuran, 0) /
                              grandTotalIuran) *
                              100,
                            1
                          )}%`
                        : '0,0%'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <div>
                Menampilkan{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredBreakdowns.length)}
                </span>{' '}
                dari{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatNumberID(filteredBreakdowns.length)}
                </span>{' '}
                petugas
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
    </div>
  );
};
