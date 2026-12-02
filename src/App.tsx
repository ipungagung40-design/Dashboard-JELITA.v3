import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  ClipboardPaste,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Smile,
  Table2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DataTableView } from './components/DataTableView';
import { EntryModal } from './components/EntryModal';
import { ImportModal } from './components/ImportModal';
import { MonthlyChart } from './components/MonthlyChart';
import { NoteModal } from './components/NoteModal';
import { PendapatanIuranView } from './components/PendapatanIuranView';
import { Sparkline } from './components/Sparkline';
import { SpreadsheetViewer } from './components/SpreadsheetViewer';
import { SyncSettingsView } from './components/SyncSettingsView';
import type {
  MonthlyAggregate,
  MonthlyNote,
  OfficerRow,
  RawSheetResponse,
  SheetConfig,
} from './types/dashboard';
import {
  aggregateByMonth,
  formatNumberID,
  formatRupiahCompact,
  mapRawRowsToOfficerRows,
  resolveMonthNumber,
} from './utils/sheetParser';

const DEFAULT_CONFIG: SheetConfig = {
  spreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds/edit?usp=sharing',
  spreadsheetId: '1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds',
  sheetName: 'bulanan',
  autoRefreshMs: 900000,
};

const CONFIG_STORAGE_KEY = 'capaian_bulanan_config_v2';

type ActiveTab = 'overview' | 'iuran' | 'table' | 'spreadsheet' | 'settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState<SheetConfig>(() => {
    try {
      const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (saved) return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_CONFIG;
  });

  const [rawSheet, setRawSheet] = useState<RawSheetResponse | null>(null);
  const [localRows, setLocalRows] = useState<OfficerRow[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, MonthlyNote>>({});

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [sortOrderDesc, setSortOrderDesc] = useState<boolean>(true);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<OfficerRow | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [noteModalMonth, setNoteModalMonth] = useState<MonthlyAggregate | null>(null);

  const fetchNotes = useCallback(async () => {
    try {
      const res = await fetch('/api/notes');
      if (!res.ok) return;
      const data = await res.json();
      if (data.notes && typeof data.notes === 'object') {
        setNotesMap(data.notes);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchLocalEntries = useCallback(async () => {
    try {
      const res = await fetch('/api/entries');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.entries)) {
        const mapped: OfficerRow[] = data.entries.map((item: any, idx: number) => {
          const tahun = Number(item.tahun) || 2026;
          const bulan = String(item.bulan || 'Jan');
          const bulanNum = resolveMonthNumber(bulan) || 1;
          const monthNames = [
            '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
          ];
          return {
            id: String(item.id),
            no: idx + 1,
            tahun,
            bulan,
            bulanNum,
            bulanKey: `${tahun}-${String(bulanNum).padStart(2, '0')}`,
            bulanLabel: `${monthNames[bulanNum] || bulan} ${tahun}`,
            namaPetugas: String(item.namaPetugas || ''),
            pendapatanIuran: Number(item.pendapatanIuran) || 0,
            pesertaAktif: Number(item.pesertaAktif) || 0,
            totalSurvey: Number(item.totalSurvey) || 0,
            csat: item.csat !== null && item.csat !== undefined ? Number(item.csat) : null,
            scr: item.scr !== null && item.scr !== undefined ? Number(item.scr) : null,
            source: 'local',
          };
        });
        setLocalRows(mapped);
      }
    } catch {
      // ignore
    }
  }, []);

  const syncGoogleSheet = useCallback(
    async (targetConfig: SheetConfig = config) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const params = new URLSearchParams({
          spreadsheetId: targetConfig.spreadsheetId,
          sheetName: targetConfig.sheetName,
        });
        const res = await fetch(`/api/sheets/fetch?${params.toString()}`);
        const data = (await res.json()) as RawSheetResponse;

        if (!res.ok || !data.ok) {
          setSyncError(
            data.message ||
              'Gagal membaca spreadsheet. Pastikan akses link diatur ke Pelihat (Viewer).'
          );
          return;
        }

        setRawSheet(data);
        setLastSyncedAt(data.fetchedAt || new Date().toISOString());
      } catch {
        setSyncError('Tidak dapat terhubung ke server sinkronisasi Google Sheets.');
      } finally {
        setIsSyncing(false);
      }
    },
    [config]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.all([fetchNotes(), fetchLocalEntries(), syncGoogleSheet(config)]);
      if (active) setIsInitialLoading(false);
    };
    init();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!config.autoRefreshMs || config.autoRefreshMs <= 0) return;
    const timer = setInterval(() => {
      syncGoogleSheet(config);
    }, config.autoRefreshMs);
    return () => clearInterval(timer);
  }, [config, syncGoogleSheet]);

  const sheetRows = useMemo(() => {
    if (!rawSheet || !rawSheet.ok || rawSheet.rows.length === 0) return [];
    return mapRawRowsToOfficerRows(rawSheet.rows, rawSheet.headers, 'spreadsheet');
  }, [rawSheet]);

  const allOfficerRows = useMemo(() => {
    return [...sheetRows, ...localRows];
  }, [sheetRows, localRows]);

  const availableYears = useMemo(() => {
    return Array.from(new Set(allOfficerRows.map((r) => r.tahun))).sort((a, b) => b - a);
  }, [allOfficerRows]);

  const yearFilteredRows = useMemo(() => {
    if (selectedYear === 'all') return allOfficerRows;
    return allOfficerRows.filter((r) => r.tahun === selectedYear);
  }, [allOfficerRows, selectedYear]);

  const monthlyAggregates = useMemo(() => {
    return aggregateByMonth(yearFilteredRows, notesMap);
  }, [yearFilteredRows, notesMap]);

  const displayedMonths = useMemo(() => {
    const base = selectedMonthKey
      ? monthlyAggregates.filter((m) => m.bulanKey === selectedMonthKey)
      : monthlyAggregates;
    return sortOrderDesc ? [...base].reverse() : base;
  }, [monthlyAggregates, selectedMonthKey, sortOrderDesc]);

  const sparklines = useMemo(() => {
    return {
      iuran: monthlyAggregates.map((m) => m.pendapatanIuran),
      peserta: monthlyAggregates.map((m) => m.pesertaAktif),
      scr: monthlyAggregates.filter((m) => m.avgScr !== null).map((m) => m.avgScr as number),
      csat: monthlyAggregates.filter((m) => m.avgCsat !== null).map((m) => m.avgCsat as number),
    };
  }, [monthlyAggregates]);

  const activeKpiSummary = useMemo(() => {
    if (monthlyAggregates.length === 0) return null;

    if (selectedMonthKey) {
      const target = monthlyAggregates.find((m) => m.bulanKey === selectedMonthKey);
      if (target) {
        return {
          scopeLabel: target.bulanLabel,
          totalIuran: target.pendapatanIuran,
          iuranSubtitle:
            target.iuranMoMPct !== null
              ? `${target.iuranMoMPct >= 0 ? '+' : ''}${formatNumberID(target.iuranMoMPct, 1)}% dibanding bulan lalu`
              : `${target.petugasProduktif} dari ${target.totalPetugas} petugas aktif`,
          pesertaVal: target.pesertaAktif,
          pesertaTitle: 'Peserta Aktif',
          pesertaSubtitle:
            target.pesertaMoMPct !== null
              ? `${target.pesertaMoMPct >= 0 ? '+' : ''}${formatNumberID(target.pesertaMoMPct, 1)}% dibanding bulan lalu`
              : `${target.totalPetugas} petugas terdata`,
          avgScr: target.avgScr,
          scrSubtitle:
            target.scrMoMPct !== null
              ? `${target.scrMoMPct >= 0 ? '+' : ''}${formatNumberID(target.scrMoMPct, 2)} poin MoM`
              : 'Rata-rata SCR petugas',
          avgCsat: target.avgCsat,
          csatSubtitle:
            target.totalSurvey > 0
              ? `Dari ${formatNumberID(target.totalSurvey)} survei masuk`
              : 'Belum ada survei pada bulan ini',
        };
      }
    }

    const totalIuran = monthlyAggregates.reduce((s, m) => s + m.pendapatanIuran, 0);
    const avgPeserta = Math.round(
      monthlyAggregates.reduce((s, m) => s + m.pesertaAktif, 0) / monthlyAggregates.length
    );
    const latestMonth = monthlyAggregates[monthlyAggregates.length - 1];

    const scrMonths = monthlyAggregates.filter((m) => m.avgScr !== null);
    const avgScr =
      scrMonths.length > 0
        ? Number((scrMonths.reduce((s, m) => s + (m.avgScr || 0), 0) / scrMonths.length).toFixed(2))
        : null;
    const bestScrMonth = [...scrMonths].sort((a, b) => (b.avgScr || 0) - (a.avgScr || 0))[0];

    const csatMonths = monthlyAggregates.filter((m) => m.avgCsat !== null);
    const avgCsat =
      csatMonths.length > 0
        ? Number((csatMonths.reduce((s, m) => s + (m.avgCsat || 0), 0) / csatMonths.length).toFixed(2))
        : null;
    const totalSurvey = monthlyAggregates.reduce((s, m) => s + m.totalSurvey, 0);

    return {
      scopeLabel: `${monthlyAggregates.length} Bulan Terdata`,
      totalIuran,
      iuranSubtitle: `Terbaru (${latestMonth.bulan}): ${formatRupiahCompact(latestMonth.pendapatanIuran)}`,
      pesertaVal: avgPeserta,
      pesertaTitle: 'Rata-rata Peserta Aktif',
      pesertaSubtitle: `Terbaru (${latestMonth.bulan}): ${formatNumberID(latestMonth.pesertaAktif)}`,
      avgScr,
      scrSubtitle: bestScrMonth
        ? `Tertinggi: ${bestScrMonth.bulan} (${formatNumberID(bestScrMonth.avgScr || 0, 2)}%)`
        : 'Belum ada data SCR',
      avgCsat,
      csatSubtitle:
        totalSurvey > 0
          ? `${formatNumberID(totalSurvey)} total survei (${csatMonths.length} bulan)`
          : 'Belum ada data survei',
    };
  }, [monthlyAggregates, selectedMonthKey]);

  const handleSaveConfig = (next: SheetConfig) => {
    setConfig(next);
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    syncGoogleSheet(next);
  };

  const handleSaveNote = async (payload: {
    bulanKey: string;
    catatanAnalisa: string;
    tindakLanjut: string;
    targetIuran?: number;
  }) => {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.notes) setNotesMap(data.notes);
    }
  };

  const handleSaveEntry = async (payload: {
    id?: string;
    tahun: number;
    bulan: string;
    namaPetugas: string;
    pendapatanIuran: number;
    pesertaAktif: number;
    totalSurvey: number;
    csat: number | null;
    scr: number | null;
  }) => {
    const res = await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Gagal menyimpan data.');
    }
    await fetchLocalEntries();
  };

  const handleImportRows = async (rows: OfficerRow[], replaceExisting: boolean) => {
    const res = await fetch('/api/entries/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        replace: replaceExisting,
        items: rows,
      }),
    });
    if (!res.ok) throw new Error('Gagal mengimpor data.');
    await fetchLocalEntries();
  };

  const handleDeleteLocal = async (id: string) => {
    const res = await fetch(`/api/entries/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await fetchLocalEntries();
  };

  const navItems: Array<{ id: ActiveTab; label: string; Icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Ringkasan & Analisa', Icon: LayoutDashboard },
    { id: 'iuran', label: 'Pendapatan Iuran', Icon: Wallet },
    { id: 'table', label: 'Data Petugas', Icon: Table2 },
    { id: 'spreadsheet', label: 'Data Spreadsheet', Icon: FileSpreadsheet },
    { id: 'settings', label: 'Sumber & Sinkronisasi', Icon: Settings2 },
  ];

  const pageTitle =
    activeTab === 'overview'
      ? 'Ringkasan & Analisa Bulanan'
      : activeTab === 'iuran'
        ? 'Pendapatan Iuran'
        : activeTab === 'table'
          ? 'Rincian Data Petugas'
          : activeTab === 'spreadsheet'
            ? 'Tampilan Data Spreadsheet'
            : 'Sumber Data & Sinkronisasi';

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Deep Slate Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-slate-100 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                <BarChart2 className="w-4 h-4 text-teal-400" aria-hidden="true" />
              </div>
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap truncate">
                Capaian Bulanan
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 text-slate-400 hover:text-white lg:hidden"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3.5 space-y-1" aria-label="Navigasi utama">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-xl transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-teal-500/15 text-teal-300'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-teal-400' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
          <div className="space-y-1">
            <div className="font-medium text-slate-300">Sumber Spreadsheet</div>
            <div className="font-mono text-[11px] text-slate-400 truncate">
              Sheet: {config.sheetName}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {formatNumberID(allOfficerRows.length)} baris · {monthlyAggregates.length} bulan
            </div>
          </div>
          <a
            href={config.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-xl hover:bg-slate-700/80 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
            Buka Google Sheet
            <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 truncate">
                {pageTitle}
              </h1>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                Sheet {config.sheetName}
                <span aria-hidden="true"> · </span>
                {lastSyncedAt
                  ? `Sinkronisasi ${new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'Menunggu sinkronisasi'}
                {allOfficerRows.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">
                      {formatNumberID(allOfficerRows.length)} data petugas
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => syncGoogleSheet(config)}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isSyncing ? 'Menyinkronkan...' : 'Perbarui Data'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingRow(null);
                setEntryModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-xl hover:bg-teal-800 shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Data
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto space-y-6">
          {syncError && allOfficerRows.length > 0 && activeTab !== 'settings' && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{syncError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="font-medium text-amber-900 underline underline-offset-2 whitespace-nowrap self-start sm:self-auto"
              >
                Periksa Pengaturan
              </button>
            </div>
          )}

          {activeTab === 'settings' ? (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              <SyncSettingsView
                config={config}
                rowCount={allOfficerRows.length}
                monthCount={monthlyAggregates.length}
                syncError={syncError}
                lastSyncedAt={lastSyncedAt}
                isSyncing={isSyncing}
                onSaveConfig={handleSaveConfig}
                onSyncNow={() => syncGoogleSheet(config)}
                onOpenImport={() => setImportModalOpen(true)}
              />
            </motion.div>
          ) : activeTab === 'spreadsheet' ? (
            <motion.div
              key="spreadsheet"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              <SpreadsheetViewer
                spreadsheetId={config.spreadsheetId}
                spreadsheetUrl={config.spreadsheetUrl}
                initialSheetName={config.sheetName}
                initialRawSheet={rawSheet}
              />
            </motion.div>
          ) : isInitialLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white border border-slate-200 rounded-2xl p-5 h-32" />
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-6 h-80" />
            </div>
          ) : allOfficerRows.length === 0 ? (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 max-w-2xl mx-auto shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-start gap-3.5">
                <FileSpreadsheet className="w-6 h-6 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Menunggu Data dari Sheet <span className="font-mono">{config.sheetName}</span>
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {syncError ||
                      'Data dari spreadsheet belum termuat. Coba sinkronkan kembali atau tempel data CSV langsung.'}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => syncGoogleSheet(config)}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Coba Sinkronkan Lagi
                </button>

                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                  Tempel / Impor CSV
                </button>
              </div>
            </section>
          ) : activeTab === 'iuran' ? (
            <motion.div
              key="iuran"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              <PendapatanIuranView rows={yearFilteredRows} months={monthlyAggregates} />
            </motion.div>
          ) : activeTab === 'table' ? (
            <motion.div
              key="table"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              <DataTableView
                rows={yearFilteredRows}
                months={monthlyAggregates}
                onEditLocal={(row) => {
                  setEditingRow(row);
                  setEntryModalOpen(true);
                }}
                onDeleteLocal={handleDeleteLocal}
              />
            </motion.div>
          ) : (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {availableYears.length > 1 && (
                    <select
                      value={selectedYear}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedYear(val === 'all' ? 'all' : Number(val));
                        setSelectedMonthKey(null);
                      }}
                      aria-label="Pilih tahun"
                      className="px-3.5 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="all">Semua Tahun</option>
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          Tahun {y}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={selectedMonthKey || 'all'}
                    onChange={(e) =>
                      setSelectedMonthKey(e.target.value === 'all' ? null : e.target.value)
                    }
                    aria-label="Filter bulan"
                    className="px-3.5 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="all">Semua Bulan ({monthlyAggregates.length})</option>
                    {monthlyAggregates.map((m) => (
                      <option key={m.bulanKey} value={m.bulanKey}>
                        {m.bulanLabel}
                      </option>
                    ))}
                  </select>

                  {selectedMonthKey && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonthKey(null)}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800 underline underline-offset-2 whitespace-nowrap"
                    >
                      Reset filter bulan
                    </button>
                  )}
                </div>

                {activeKpiSummary && (
                  <div className="text-xs text-slate-500">
                    Cakupan data: <strong className="text-slate-800">{activeKpiSummary.scopeLabel}</strong>
                  </div>
                )}
              </div>

              {/* 4-Column KPI Summary with Sparklines */}
              {activeKpiSummary && (
                <section
                  aria-label="Ringkasan capaian utama"
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                >
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-xs font-medium text-slate-500">Total Iuran</span>
                      </div>
                      <Sparkline values={sparklines.iuran} color="#0D9488" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
                        {formatRupiahCompact(activeKpiSummary.totalIuran)}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {activeKpiSummary.iuranSubtitle}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-xs font-medium text-slate-500">
                          {activeKpiSummary.pesertaTitle}
                        </span>
                      </div>
                      <Sparkline values={sparklines.peserta} color="#475569" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
                        {formatNumberID(activeKpiSummary.pesertaVal)}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {activeKpiSummary.pesertaSubtitle}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                          <Activity className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-xs font-medium text-slate-500">Rata-rata SCR</span>
                      </div>
                      <Sparkline values={sparklines.scr} color="#0D9488" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
                        {activeKpiSummary.avgScr !== null
                          ? `${formatNumberID(activeKpiSummary.avgScr, 2)}%`
                          : '—'}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {activeKpiSummary.scrSubtitle}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                          <Smile className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-xs font-medium text-slate-500">Rata-rata CSAT</span>
                      </div>
                      <Sparkline values={sparklines.csat} color="#059669" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
                        {activeKpiSummary.avgCsat !== null
                          ? `${formatNumberID(activeKpiSummary.avgCsat, 2)}%`
                          : '—'}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {activeKpiSummary.csatSubtitle}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Chart */}
              <MonthlyChart
                months={monthlyAggregates}
                selectedMonthKey={selectedMonthKey}
                onSelectMonthKey={setSelectedMonthKey}
              />

              {/* Monthly Analysis Section */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Hasil Analisa per Bulan
                    </h2>
                    <p className="text-xs text-slate-500">
                      Analisa otomatis berdasarkan data aktual spreadsheet serta catatan tindak lanjut tim
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSortOrderDesc((prev) => !prev)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto whitespace-nowrap"
                  >
                    {sortOrderDesc ? 'Urutan: Terbaru dahulu' : 'Urutan: Terlama dahulu'}
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {displayedMonths.map((m) => {
                    const targetPct =
                      m.note?.targetIuran && m.note.targetIuran > 0
                        ? Number(((m.pendapatanIuran / m.note.targetIuran) * 100).toFixed(1))
                        : null;
                    const topMaxIuran = m.topPetugas[0]?.iuran || 1;

                    return (
                      <article
                        key={m.bulanKey}
                        className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-5"
                      >
                        <div className="space-y-4">
                          {/* Month Title & MoM Indicator */}
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-base font-semibold text-slate-900">{m.bulanLabel}</h3>
                              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span className="font-mono tabular-nums">
                                  {m.petugasProduktif}/{m.totalPetugas} petugas aktif menyetor
                                </span>
                                {m.iuranMoMPct !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`inline-flex items-center gap-0.5 font-mono tabular-nums font-medium ${
                                        m.iuranMoMPct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                      }`}
                                    >
                                      {m.iuranMoMPct >= 0 ? (
                                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                      {m.iuranMoMPct >= 0 ? '+' : ''}
                                      {formatNumberID(m.iuranMoMPct, 1)}% MoM
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setNoteModalMonth(m)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              {m.note?.catatanAnalisa ? 'Edit Analisa' : 'Tambah Catatan'}
                            </button>
                          </div>

                          {/* 4 Compact Metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 border-y border-slate-100 text-xs">
                            <div>
                              <div className="text-slate-400">Iuran</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-sm">
                                {formatRupiahCompact(m.pendapatanIuran)}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Peserta Aktif</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-sm">
                                {formatNumberID(m.pesertaAktif)}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Rata-rata SCR</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-sm">
                                {m.avgScr !== null ? `${formatNumberID(m.avgScr, 2)}%` : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">CSAT ({m.totalSurvey})</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-sm">
                                {m.avgCsat !== null ? `${formatNumberID(m.avgCsat, 2)}%` : '—'}
                              </div>
                            </div>
                          </div>

                          {/* Optional User Target Progress */}
                          {m.note?.targetIuran && targetPct !== null && (
                            <div className="space-y-1.5 text-xs">
                              <div className="flex justify-between text-slate-600">
                                <span>
                                  Target:{' '}
                                  <span className="font-mono tabular-nums font-medium text-slate-800">
                                    {formatRupiahCompact(m.note.targetIuran)}
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumberID(targetPct, 1)}% tercapai
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    targetPct >= 100
                                      ? 'bg-teal-600'
                                      : targetPct >= 80
                                        ? 'bg-amber-500'
                                        : 'bg-rose-500'
                                  }`}
                                  style={{ width: `${Math.min(100, targetPct)}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Auto Analysis Prose */}
                          <div className="space-y-2 text-[13px] leading-relaxed">
                            <p className="text-slate-600">{m.autoAnalysis}</p>

                            {m.note?.catatanAnalisa && (
                              <div className="pt-2.5 border-t border-slate-100 text-slate-700">
                                <span className="font-semibold text-slate-900">Catatan Tim: </span>
                                {m.note.catatanAnalisa}
                              </div>
                            )}

                            {m.note?.tindakLanjut && (
                              <div className="text-slate-700">
                                <span className="font-semibold text-slate-900">Tindak Lanjut: </span>
                                {m.note.tindakLanjut}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Top 3 Performers Ranked Mini-List */}
                        {m.topPetugas.length > 0 && m.topPetugas[0].iuran > 0 && (
                          <div className="pt-3.5 border-t border-slate-100 space-y-2">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Kontributor Iuran Tertinggi
                            </div>
                            <div className="space-y-1.5">
                              {m.topPetugas.map((p, idx) => {
                                const barPct = Math.max(8, (p.iuran / topMaxIuran) * 100);
                                return (
                                  <div key={p.nama} className="flex items-center gap-3 text-xs">
                                    <span className="w-4 font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                                      {idx + 1}.
                                    </span>
                                    <span className="text-slate-700 font-medium truncate min-w-0 flex-1">
                                      {p.nama}
                                    </span>
                                    <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block shrink-0">
                                      <div
                                        className="h-full bg-teal-600 rounded-full"
                                        style={{ width: `${barPct}%` }}
                                      />
                                    </div>
                                    <span className="font-mono tabular-nums font-medium text-slate-900 shrink-0">
                                      {formatRupiahCompact(p.iuran)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            </motion.div>
          )}
        </main>
      </div>

      <NoteModal
        isOpen={noteModalMonth !== null}
        monthData={noteModalMonth}
        onClose={() => setNoteModalMonth(null)}
        onSave={handleSaveNote}
      />

      <EntryModal
        isOpen={entryModalOpen}
        initialRow={editingRow}
        onClose={() => setEntryModalOpen(false)}
        onSave={handleSaveEntry}
      />

      <ImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportRows}
      />
    </div>
  );
}
