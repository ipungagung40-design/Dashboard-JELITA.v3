import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const ENTRIES_FILE = path.join(DATA_DIR, 'officer-entries.json');
const NOTES_FILE = path.join(DATA_DIR, 'monthly-notes.json');

interface StoredOfficerEntry {
  id: string;
  tahun: number;
  bulan: string;
  namaPetugas: string;
  pendapatanIuran: number;
  pesertaAktif: number;
  totalSurvey: number;
  csat: number | null;
  scr: number | null;
  updatedAt: string;
}

interface StoredMonthlyNote {
  bulanKey: string;
  catatanAnalisa: string;
  tindakLanjut: string;
  targetIuran?: number;
  updatedAt: string;
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile<T>(filePath: string, data: T): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string | number | null>[] } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const parseCsvLine = (line: string): string[] => {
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
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const matrix = lines.map(parseCsvLine);
  let headerIdx = matrix.findIndex((row) => row.filter((c) => c !== '').length >= 2);
  if (headerIdx === -1) headerIdx = 0;

  const headers = matrix[headerIdx].map((h, i) => h || `Kolom_${i + 1}`);
  const rows: Record<string, string | number | null>[] = [];

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const rowArr = matrix[i];
    if (rowArr.every((c) => c === '')) continue;
    const obj: Record<string, string | number | null> = {};
    headers.forEach((h, idx) => {
      obj[h] = rowArr[idx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string;
}

interface GvizCol {
  id: string;
  label: string;
  type: string;
}

interface GvizResponse {
  status: string;
  errors?: Array<{ message?: string; detailed_message?: string }>;
  table?: {
    cols: GvizCol[];
    rows: Array<{ c: Array<GvizCell | null> }>;
  };
}

function parseGvizJson(rawText: string): { headers: string[]; rows: Record<string, string | number | null>[] } {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Format respons Google Sheets tidak valid.');
  }

  const parsed = JSON.parse(rawText.slice(start, end + 1)) as GvizResponse;
  if (parsed.status === 'error') {
    const msg = parsed.errors?.[0]?.detailed_message || parsed.errors?.[0]?.message || 'Gagal membaca sheet.';
    throw new Error(msg);
  }

  const cols = parsed.table?.cols ?? [];
  const rawRows = parsed.table?.rows ?? [];

  const cellValue = (cell: GvizCell | null | undefined): string | number | null => {
    if (!cell) return null;
    if (typeof cell.f === 'string' && cell.f.trim() !== '') return cell.f.trim();
    if (typeof cell.v === 'number') return cell.v;
    if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
    return null;
  };

  const labeledCols = cols.filter((c) => c.label && c.label.trim() !== '');
  let headers: string[] = [];
  let dataStartIndex = 0;

  if (labeledCols.length >= Math.min(2, cols.length)) {
    headers = cols.map((c, idx) => (c.label && c.label.trim() ? c.label.trim() : `Kolom_${idx + 1}`));
  } else {
    const headerRowIndex = rawRows.findIndex((r) => {
      const nonEmpty = (r.c ?? []).filter((cell) => {
        const v = cellValue(cell);
        return v !== null && String(v).trim() !== '';
      });
      return nonEmpty.length >= 2;
    });

    if (headerRowIndex !== -1) {
      headers = (rawRows[headerRowIndex].c ?? []).map((cell, idx) => {
        const v = cellValue(cell);
        return v !== null && String(v).trim() !== '' ? String(v).trim() : `Kolom_${idx + 1}`;
      });
      dataStartIndex = headerRowIndex + 1;
    } else {
      headers = cols.map((c, idx) => c.id || `Kolom_${idx + 1}`);
    }
  }

  const rows: Record<string, string | number | null>[] = [];
  for (let i = dataStartIndex; i < rawRows.length; i++) {
    const cells = rawRows[i].c ?? [];
    const rowObj: Record<string, string | number | null> = {};
    let hasContent = false;
    headers.forEach((h, colIdx) => {
      const val = cellValue(cells[colIdx]);
      if (val !== null && String(val).trim() !== '') {
        hasContent = true;
      }
      rowObj[h] = val;
    });
    if (hasContent) {
      rows.push(rowObj);
    }
  }

  return { headers, rows };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const tabsCache = new Map<string, { tabs: Array<{ name: string; gid: string }>; cachedAt: number }>();

  app.get('/api/sheets/tabs', async (req: Request, res: Response) => {
    const rawId = String(req.query.spreadsheetId || '1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds').trim();
    const spreadsheetId = rawId.replace(/[^a-zA-Z0-9-_]/g, '');

    if (!spreadsheetId) {
      res.status(400).json({ ok: false, tabs: [] });
      return;
    }

    const cached = tabsCache.get(spreadsheetId);
    if (cached && Date.now() - cached.cachedAt < 5 * 60 * 1000) {
      res.json({ ok: true, tabs: cached.tabs });
      return;
    }

    const defaultTabsForKnownSheet =
      spreadsheetId === '1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds'
        ? [
            { name: 'Bulanan', gid: '0' },
            { name: 'Mingguan', gid: '1344782849' },
            { name: 'Harian', gid: '1227811282' },
            { name: 'TL', gid: '946112917' },
          ]
        : [{ name: 'bulanan', gid: '0' }];

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const htmlResp = await fetch(`https://docs.google.com/spreadsheets/d/${spreadsheetId}/htmlview`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CapaianBulananDashboard/1.0)' },
        redirect: 'follow',
      });
      clearTimeout(timeout);
      const html = await htmlResp.text();

      const tabs: Array<{ name: string; gid: string }> = [];
      const seen = new Set<string>();
      const regex = /name:\s*"([^"]+)"[^}]*?gid:\s*"([^"]+)"/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(html)) !== null) {
        const name = match[1];
        const gid = match[2];
        if (!seen.has(name)) {
          seen.add(name);
          tabs.push({ name, gid });
        }
      }

      const resolved = tabs.length > 0 ? tabs : defaultTabsForKnownSheet;
      tabsCache.set(spreadsheetId, { tabs: resolved, cachedAt: Date.now() });
      res.json({ ok: true, tabs: resolved });
    } catch {
      res.json({ ok: true, tabs: defaultTabsForKnownSheet });
    }
  });

  app.get('/api/sheets/fetch', async (req: Request, res: Response) => {
    const rawId = String(req.query.spreadsheetId || '1H0uxbH8DZTm0qSAiOpkTxY-OgwInF3RrR9wtZNPn_ds').trim();
    const sheetName = String(req.query.sheetName || 'bulanan').trim();
    const gid = req.query.gid ? String(req.query.gid).trim() : '';
    const spreadsheetId = rawId.replace(/[^a-zA-Z0-9-_]/g, '');

    if (!spreadsheetId) {
      res.status(400).json({ ok: false, errorCode: 'NOT_FOUND', message: 'ID Spreadsheet tidak valid.' });
      return;
    }

    const sheetParam = gid ? `gid=${encodeURIComponent(gid)}` : `sheet=${encodeURIComponent(sheetName)}`;
    const gvizJsonUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&${sheetParam}`;
    const gvizCsvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&${sheetParam}`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(gvizJsonUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CapaianBulananDashboard/1.0)' },
        redirect: 'follow',
      });
      clearTimeout(timeout);

      const finalUrl = response.url || '';
      const text = await response.text();

      if (
        response.status === 401 ||
        response.status === 403 ||
        finalUrl.includes('accounts.google.com') ||
        text.includes('ServiceLogin') ||
        text.trim().startsWith('<!DOCTYPE html') ||
        text.trim().startsWith('<html')
      ) {
        res.status(403).json({
          ok: false,
          spreadsheetId,
          sheetName,
          headers: [],
          rows: [],
          fetchedAt: new Date().toISOString(),
          errorCode: 'ACCESS_DENIED',
          message:
            'Spreadsheet belum dibuka untuk akses publik. Pastikan di Google Sheets opsi Bagikan diatur ke "Siapa saja yang memiliki link -> Pelihat".',
        });
        return;
      }

      if (response.status === 404) {
        res.status(404).json({
          ok: false,
          spreadsheetId,
          sheetName,
          headers: [],
          rows: [],
          fetchedAt: new Date().toISOString(),
          errorCode: 'NOT_FOUND',
          message: `Spreadsheet atau sheet "${sheetName}" tidak ditemukan.`,
        });
        return;
      }

      try {
        const parsed = parseGvizJson(text);
        res.json({
          ok: true,
          spreadsheetId,
          sheetName,
          headers: parsed.headers,
          rows: parsed.rows,
          fetchedAt: new Date().toISOString(),
        });
        return;
      } catch {
        const csvResp = await fetch(gvizCsvUrl, { redirect: 'follow' });
        const csvText = await csvResp.text();
        if (csvResp.ok && !csvText.trim().startsWith('<')) {
          const parsedCsv = parseCsvText(csvText);
          res.json({
            ok: true,
            spreadsheetId,
            sheetName,
            headers: parsedCsv.headers,
            rows: parsedCsv.rows,
            fetchedAt: new Date().toISOString(),
          });
          return;
        }
        throw new Error(`Sheet "${sheetName}" tidak dapat dibaca. Pastikan nama sheet tepat.`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets.';
      res.status(502).json({
        ok: false,
        spreadsheetId,
        sheetName,
        headers: [],
        rows: [],
        fetchedAt: new Date().toISOString(),
        errorCode: 'NETWORK_ERROR',
        message: `Tidak dapat menjangkau Google Sheets (${message}).`,
      });
    }
  });

  // Persistent monthly notes & follow-ups
  app.get('/api/notes', (_req: Request, res: Response) => {
    const notes = readJsonFile<Record<string, StoredMonthlyNote>>(NOTES_FILE, {});
    res.json({ ok: true, notes });
  });

  app.post('/api/notes', (req: Request, res: Response) => {
    const { bulanKey, catatanAnalisa, tindakLanjut, targetIuran } = req.body as Partial<StoredMonthlyNote>;
    if (!bulanKey) {
      res.status(400).json({ ok: false, message: 'bulanKey wajib diisi.' });
      return;
    }

    const notes = readJsonFile<Record<string, StoredMonthlyNote>>(NOTES_FILE, {});
    notes[bulanKey] = {
      bulanKey,
      catatanAnalisa: String(catatanAnalisa || '').trim(),
      tindakLanjut: String(tindakLanjut || '').trim(),
      targetIuran: targetIuran !== undefined && Number(targetIuran) > 0 ? Number(targetIuran) : undefined,
      updatedAt: new Date().toISOString(),
    };
    writeJsonFile(NOTES_FILE, notes);
    res.json({ ok: true, notes });
  });

  // Persistent local supplemental officer entries
  app.get('/api/entries', (_req: Request, res: Response) => {
    const entries = readJsonFile<StoredOfficerEntry[]>(ENTRIES_FILE, []);
    res.json({ ok: true, entries });
  });

  app.post('/api/entries', (req: Request, res: Response) => {
    const body = req.body as Partial<StoredOfficerEntry>;
    if (!body.bulan || !body.namaPetugas) {
      res.status(400).json({ ok: false, message: 'Bulan dan Nama Petugas wajib diisi.' });
      return;
    }

    const entries = readJsonFile<StoredOfficerEntry[]>(ENTRIES_FILE, []);
    const entryId =
      body.id && String(body.id).trim() !== ''
        ? String(body.id)
        : `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const nextEntry: StoredOfficerEntry = {
      id: entryId,
      tahun: Number(body.tahun) || 2026,
      bulan: String(body.bulan).trim(),
      namaPetugas: String(body.namaPetugas).trim(),
      pendapatanIuran: Number(body.pendapatanIuran) || 0,
      pesertaAktif: Number(body.pesertaAktif) || 0,
      totalSurvey: Number(body.totalSurvey) || 0,
      csat: body.csat !== null && body.csat !== undefined && body.csat !== ('' as unknown as number) ? Number(body.csat) : null,
      scr: body.scr !== null && body.scr !== undefined && body.scr !== ('' as unknown as number) ? Number(body.scr) : null,
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = entries.findIndex((e) => e.id === entryId);
    if (existingIdx >= 0) {
      entries[existingIdx] = nextEntry;
    } else {
      entries.push(nextEntry);
    }

    writeJsonFile(ENTRIES_FILE, entries);
    res.json({ ok: true, entry: nextEntry, entries });
  });

  app.post('/api/entries/bulk', (req: Request, res: Response) => {
    const { items, replace } = req.body as { items?: Partial<StoredOfficerEntry>[]; replace?: boolean };
    if (!Array.isArray(items)) {
      res.status(400).json({ ok: false, message: 'Format data impor tidak valid.' });
      return;
    }

    const current = replace ? [] : readJsonFile<StoredOfficerEntry[]>(ENTRIES_FILE, []);
    const now = new Date().toISOString();

    for (const item of items) {
      if (!item.bulan || !item.namaPetugas) continue;
      current.push({
        id: item.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tahun: Number(item.tahun) || 2026,
        bulan: String(item.bulan).trim(),
        namaPetugas: String(item.namaPetugas).trim(),
        pendapatanIuran: Number(item.pendapatanIuran) || 0,
        pesertaAktif: Number(item.pesertaAktif) || 0,
        totalSurvey: Number(item.totalSurvey) || 0,
        csat: item.csat !== null && item.csat !== undefined ? Number(item.csat) : null,
        scr: item.scr !== null && item.scr !== undefined ? Number(item.scr) : null,
        updatedAt: now,
      });
    }

    writeJsonFile(ENTRIES_FILE, current);
    res.json({ ok: true, entries: current });
  });

  app.delete('/api/entries/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const entries = readJsonFile<StoredOfficerEntry[]>(ENTRIES_FILE, []).filter((e) => e.id !== id);
    writeJsonFile(ENTRIES_FILE, entries);
    res.json({ ok: true, entries });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
