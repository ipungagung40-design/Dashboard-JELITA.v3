import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { MonthlyAggregate } from '../types/dashboard';
import { formatRupiahCompact } from '../utils/sheetParser';

interface NoteModalProps {
  isOpen: boolean;
  monthData: MonthlyAggregate | null;
  onClose: () => void;
  onSave: (payload: {
    bulanKey: string;
    catatanAnalisa: string;
    tindakLanjut: string;
    targetIuran?: number;
  }) => Promise<void>;
}

export const NoteModal: React.FC<NoteModalProps> = ({
  isOpen,
  monthData,
  onClose,
  onSave,
}) => {
  const [catatanAnalisa, setCatatanAnalisa] = useState('');
  const [tindakLanjut, setTindakLanjut] = useState('');
  const [targetIuran, setTargetIuran] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && monthData) {
      setCatatanAnalisa(monthData.note?.catatanAnalisa || '');
      setTindakLanjut(monthData.note?.tindakLanjut || '');
      setTargetIuran(monthData.note?.targetIuran ? String(monthData.note.targetIuran) : '');
    }
  }, [isOpen, monthData]);

  if (!isOpen || !monthData) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        bulanKey: monthData.bulanKey,
        catatanAnalisa: catatanAnalisa.trim(),
        tindakLanjut: tindakLanjut.trim(),
        targetIuran: targetIuran ? Number(targetIuran) : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="note-modal-title" className="text-base font-semibold text-slate-900">
              Catatan Analisa — {monthData.bulanLabel}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Realisasi saat ini: {formatRupiahCompact(monthData.pendapatanIuran)}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="note-target" className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Pendapatan Iuran Bulan Ini (Opsional, dalam Rupiah)
            </label>
            <input
              id="note-target"
              type="number"
              min="0"
              step="any"
              value={targetIuran}
              onChange={(e) => setTargetIuran(e.target.value)}
              placeholder="Contoh: 2500000000"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="note-analysis" className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan & Analisa Tambahan
            </label>
            <textarea
              id="note-analysis"
              rows={4}
              value={catatanAnalisa}
              onChange={(e) => setCatatanAnalisa(e.target.value)}
              placeholder="Tuliskan temuan lapangan, penyebab kenaikan/penurunan, atau faktor eksternal pada bulan ini..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="note-followup" className="block text-xs font-medium text-slate-700 mb-1.5">
              Rekomendasi / Tindak Lanjut
            </label>
            <textarea
              id="note-followup"
              rows={2}
              value={tindakLanjut}
              onChange={(e) => setTindakLanjut(e.target.value)}
              placeholder="Langkah perbaikan atau fokus tim untuk bulan berikutnya..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Menyimpan...' : 'Simpan Analisa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
