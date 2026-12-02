import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { OfficerRow } from '../types/dashboard';

interface EntryModalProps {
  isOpen: boolean;
  initialRow?: OfficerRow | null;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    tahun: number;
    bulan: string;
    namaPetugas: string;
    pendapatanIuran: number;
    pesertaAktif: number;
    totalSurvey: number;
    csat: number | null;
    scr: number | null;
  }) => Promise<void>;
}

const MONTH_OPTIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const EntryModal: React.FC<EntryModalProps> = ({
  isOpen,
  initialRow,
  onClose,
  onSave,
}) => {
  const [tahun, setTahun] = useState('2026');
  const [bulan, setBulan] = useState('Nov');
  const [namaPetugas, setNamaPetugas] = useState('');
  const [pendapatanIuran, setPendapatanIuran] = useState('');
  const [pesertaAktif, setPesertaAktif] = useState('');
  const [totalSurvey, setTotalSurvey] = useState('');
  const [csat, setCsat] = useState('');
  const [scr, setScr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (initialRow) {
        setTahun(String(initialRow.tahun));
        setBulan(initialRow.bulan);
        setNamaPetugas(initialRow.namaPetugas);
        setPendapatanIuran(String(initialRow.pendapatanIuran));
        setPesertaAktif(String(initialRow.pesertaAktif));
        setTotalSurvey(String(initialRow.totalSurvey));
        setCsat(initialRow.csat !== null ? String(initialRow.csat) : '');
        setScr(initialRow.scr !== null ? String(initialRow.scr) : '');
      } else {
        setTahun('2026');
        setBulan('Nov');
        setNamaPetugas('');
        setPendapatanIuran('');
        setPesertaAktif('');
        setTotalSurvey('');
        setCsat('');
        setScr('');
      }
      setErrorMsg('');
    }
  }, [isOpen, initialRow]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaPetugas.trim()) {
      setErrorMsg('Nama petugas wajib diisi.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await onSave({
        id: initialRow?.source === 'local' ? initialRow.id : undefined,
        tahun: Number(tahun) || 2026,
        bulan,
        namaPetugas: namaPetugas.trim(),
        pendapatanIuran: Number(pendapatanIuran) || 0,
        pesertaAktif: Number(pesertaAktif) || 0,
        totalSurvey: Number(totalSurvey) || 0,
        csat: csat.trim() !== '' ? Number(csat) : null,
        scr: scr.trim() !== '' ? Number(scr) : null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="entry-modal-title" className="text-base font-semibold text-slate-900">
              {initialRow ? 'Perbarui Data Petugas' : 'Tambah Data Capaian Bulanan'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengikuti struktur kolom sheet <span className="font-mono">bulanan</span>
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
          {errorMsg && (
            <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="entry-tahun" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tahun
              </label>
              <input
                id="entry-tahun"
                type="number"
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                required
              />
            </div>
            <div>
              <label htmlFor="entry-bulan" className="block text-xs font-medium text-slate-700 mb-1.5">
                Bulan
              </label>
              <select
                id="entry-bulan"
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="entry-petugas" className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Petugas
            </label>
            <input
              id="entry-petugas"
              type="text"
              value={namaPetugas}
              onChange={(e) => setNamaPetugas(e.target.value)}
              placeholder="Nama lengkap petugas"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="entry-iuran" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pendapatan Iuran (Rp)
              </label>
              <input
                id="entry-iuran"
                type="number"
                step="any"
                value={pendapatanIuran}
                onChange={(e) => setPendapatanIuran(e.target.value)}
                placeholder="15000000"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
            <div>
              <label htmlFor="entry-peserta" className="block text-xs font-medium text-slate-700 mb-1.5">
                Peserta Aktif
              </label>
              <input
                id="entry-peserta"
                type="number"
                value={pesertaAktif}
                onChange={(e) => setPesertaAktif(e.target.value)}
                placeholder="500"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="entry-survey" className="block text-xs font-medium text-slate-700 mb-1.5">
                Total Survey
              </label>
              <input
                id="entry-survey"
                type="number"
                value={totalSurvey}
                onChange={(e) => setTotalSurvey(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
            <div>
              <label htmlFor="entry-csat" className="block text-xs font-medium text-slate-700 mb-1.5">
                CSAT (%)
              </label>
              <input
                id="entry-csat"
                type="number"
                step="0.01"
                value={csat}
                onChange={(e) => setCsat(e.target.value)}
                placeholder="95.5"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
            <div>
              <label htmlFor="entry-scr" className="block text-xs font-medium text-slate-700 mb-1.5">
                SCR (%)
              </label>
              <input
                id="entry-scr"
                type="number"
                step="0.01"
                value={scr}
                onChange={(e) => setScr(e.target.value)}
                placeholder="10.2"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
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
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
