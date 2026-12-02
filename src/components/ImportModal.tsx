import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import type { OfficerRow } from '../types/dashboard';
import { mapRawRowsToOfficerRows, parseDelimitedText } from '../utils/sheetParser';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (rows: OfficerRow[], replaceExisting: boolean) => Promise<void>;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onImport }) => {
  const [rawText, setRawText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const preview = useMemo(() => {
    if (!rawText.trim()) return { headers: [], rows: [] as OfficerRow[] };
    const { headers, rows } = parseDelimitedText(rawText);
    const mapped = mapRawRowsToOfficerRows(rows, headers, 'local');
    return { headers, rows: mapped };
  }, [rawText]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async () => {
    if (preview.rows.length === 0) {
      setErrorMsg('Tidak ada baris data valid yang terdeteksi.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await onImport(preview.rows, replaceExisting);
      setRawText('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
              Tempel atau Impor Data CSV
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Salin baris dari sheet <span className="font-mono">bulanan</span> lalu tempel di bawah, atau unggah file CSV
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Pilih File CSV
              <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileUpload} className="sr-only" />
            </label>
            <span className="text-xs text-slate-500">
              Mendukung pemisah Tab, Koma, atau Titik Koma
            </span>
          </div>

          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Tahun,Bulan,Nama Petugas,Pendapatan iuran,Peserta aktif,Total Survey,CSAT,SCR"
            className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
          />

          {preview.rows.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>
                Terdeteksi <strong className="font-mono tabular-nums">{preview.rows.length}</strong> baris data petugas.
              </span>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Ganti semua entri tambahan lokal sebelumnya
          </label>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting || preview.rows.length === 0}
              onClick={handleSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Mengimpor...' : `Impor ${preview.rows.length} Baris`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
