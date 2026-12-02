import React, { useState } from 'react';
import { Check, ExternalLink, RefreshCw, Upload } from 'lucide-react';
import type { AutoRefreshInterval, SheetConfig } from '../types/dashboard';
import { extractSpreadsheetId } from '../utils/sheetParser';

interface SyncSettingsViewProps {
  config: SheetConfig;
  rowCount: number;
  monthCount: number;
  syncError: string | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSaveConfig: (next: SheetConfig) => void;
  onSyncNow: () => Promise<void>;
  onOpenImport: () => void;
}

const INTERVAL_OPTIONS: Array<{ value: AutoRefreshInterval; label: string }> = [
  { value: 0, label: 'Manual (Klik Perbarui Data)' },
  { value: 300000, label: 'Otomatis setiap 5 menit' },
  { value: 900000, label: 'Otomatis setiap 15 menit' },
  { value: 1800000, label: 'Otomatis setiap 30 menit' },
  { value: 3600000, label: 'Otomatis setiap 1 jam' },
];

export const SyncSettingsView: React.FC<SyncSettingsViewProps> = ({
  config,
  rowCount,
  monthCount,
  syncError,
  lastSyncedAt,
  isSyncing,
  onSaveConfig,
  onSyncNow,
  onOpenImport,
}) => {
  const [urlInput, setUrlInput] = useState(config.spreadsheetUrl);
  const [sheetInput, setSheetInput] = useState(config.sheetName);
  const [intervalInput, setIntervalInput] = useState<AutoRefreshInterval>(config.autoRefreshMs);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(urlInput);
    onSaveConfig({
      spreadsheetUrl: urlInput.trim(),
      spreadsheetId: id,
      sheetName: sheetInput.trim() || 'bulanan',
      autoRefreshMs: intervalInput,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pengaturan Sumber Spreadsheet</h2>
            <p className="text-xs text-slate-500 mt-1">
              Data diambil secara berkala dari Google Spreadsheet pada tab{' '}
              <span className="font-mono text-slate-700">{config.sheetName}</span>.
            </p>
          </div>
          <a
            href={config.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
          >
            Buka Google Sheet
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={handleSave} className="pt-5 space-y-4">
          <div>
            <label htmlFor="sheet-url" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tautan atau ID Google Spreadsheet
            </label>
            <input
              id="sheet-url"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sheet-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Sheet (Tab)
              </label>
              <input
                id="sheet-name"
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                required
              />
            </div>

            <div>
              <label htmlFor="sync-interval" className="block text-xs font-medium text-slate-700 mb-1.5">
                Jadwal Pembaruan Berkala
              </label>
              <select
                id="sync-interval"
                value={intervalInput}
                onChange={(e) => setIntervalInput(Number(e.target.value) as AutoRefreshInterval)}
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                {INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-slate-500">
              {lastSyncedAt ? (
                <>
                  Terakhir disinkronkan:{' '}
                  <span className="font-mono text-slate-700">
                    {new Date(lastSyncedAt).toLocaleString('id-ID')}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{rowCount}</span> baris ({monthCount} bulan)
                </>
              ) : (
                'Menunggu sinkronisasi pertama'
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Impor CSV
              </button>
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Tersimpan
                  </>
                ) : (
                  'Simpan Pengaturan'
                )}
              </button>
            </div>
          </div>
        </form>

        {syncError && (
          <div className="mt-5 p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1.5">
            <p className="font-semibold">Sinkronisasi terkendala:</p>
            <p>{syncError}</p>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Cara Kerja Pembaruan Berkala</h3>
        <ul className="list-disc list-inside text-xs text-slate-600 space-y-1.5 leading-relaxed">
          <li>
            Setiap kali Anda menambahkan baris bulan baru (misalnya <span className="font-mono">Nov</span> atau{' '}
            <span className="font-mono">Des</span>) atau memperbarui angka pada sheet{' '}
            <span className="font-mono">{config.sheetName}</span> di Google Sheets, dashboard akan otomatis menarik data terbaru sesuai jadwal di atas atau saat tombol <strong>Perbarui Data</strong> ditekan.
          </li>
          <li>
            Total pendapatan iuran, jumlah peserta aktif, rata-rata SCR, rata-rata CSAT, serta ringkasan analisa per bulan akan dihitung ulang secara otomatis.
          </li>
          <li>
            Anda dapat menambahkan catatan evaluasi lapangan dan target bulanan langsung pada tiap kartu bulan di halaman <strong>Ringkasan & Analisa</strong>.
          </li>
        </ul>
      </section>
    </div>
  );
};
