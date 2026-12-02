export type AutoRefreshInterval = 0 | 300000 | 900000 | 1800000 | 3600000;

export type ChartMetricKey = 'pendapatanIuran' | 'pesertaAktif' | 'avgScr' | 'avgCsat';

export interface OfficerRow {
  id: string;
  no: number;
  tahun: number;
  bulan: string;
  bulanNum: number;
  bulanKey: string; // e.g. "2026-10"
  bulanLabel: string; // e.g. "Oktober 2026"
  namaPetugas: string;
  pendapatanIuran: number;
  pesertaAktif: number;
  totalSurvey: number;
  csat: number | null;
  scr: number | null;
  source: 'spreadsheet' | 'local';
}

export interface MonthlyNote {
  bulanKey: string;
  catatanAnalisa: string;
  tindakLanjut: string;
  targetIuran?: number;
  updatedAt: string;
}

export interface MonthlyAggregate {
  bulanKey: string;
  tahun: number;
  bulan: string;
  bulanNum: number;
  bulanLabel: string;
  totalPetugas: number;
  petugasProduktif: number;
  zeroIuranCount: number;
  pendapatanIuran: number;
  iuranMoMPct: number | null;
  pesertaAktif: number;
  pesertaMoMPct: number | null;
  totalSurvey: number;
  avgCsat: number | null;
  csatRespondents: number;
  avgScr: number | null;
  scrMoMPct: number | null;
  topPetugas: Array<{ nama: string; iuran: number; scr: number | null }>;
  autoAnalysis: string;
  note?: MonthlyNote;
}

export interface RawSheetResponse {
  ok: boolean;
  spreadsheetId: string;
  sheetName: string;
  headers: string[];
  rows: Record<string, string | number | null>[];
  fetchedAt: string;
  errorCode?: 'ACCESS_DENIED' | 'NOT_FOUND' | 'NETWORK_ERROR' | 'PARSE_ERROR';
  message?: string;
}

export interface SheetConfig {
  spreadsheetUrl: string;
  spreadsheetId: string;
  sheetName: string;
  autoRefreshMs: AutoRefreshInterval;
}
