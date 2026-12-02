import React, { useMemo, useState } from 'react';
import type { ChartMetricKey, MonthlyAggregate } from '../types/dashboard';
import {
  formatCompactAxis,
  formatNumberID,
  formatRupiahCompact,
} from '../utils/sheetParser';

interface MonthlyChartProps {
  months: MonthlyAggregate[];
  selectedMonthKey: string | null;
  onSelectMonthKey: (bulanKey: string | null) => void;
}

const METRIC_OPTIONS: Array<{ key: ChartMetricKey; label: string }> = [
  { key: 'pendapatanIuran', label: 'Pendapatan Iuran' },
  { key: 'pesertaAktif', label: 'Peserta Aktif' },
  { key: 'avgScr', label: 'SCR (%)' },
  { key: 'avgCsat', label: 'CSAT (%)' },
];

export const MonthlyChart: React.FC<MonthlyChartProps> = ({
  months,
  selectedMonthKey,
  onSelectMonthKey,
}) => {
  const [metric, setMetric] = useState<ChartMetricKey>('pendapatanIuran');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 920;
  const height = 300;
  const padding = { top: 24, right: 24, bottom: 44, left: 66 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const values = useMemo(() => {
    return months.map((m) => {
      if (metric === 'pendapatanIuran') return m.pendapatanIuran;
      if (metric === 'pesertaAktif') return m.pesertaAktif;
      if (metric === 'avgScr') return m.avgScr ?? 0;
      return m.avgCsat ?? 0;
    });
  }, [months, metric]);

  const statsSummary = useMemo(() => {
    const validPairs = months
      .map((m) => {
        const val =
          metric === 'pendapatanIuran'
            ? m.pendapatanIuran
            : metric === 'pesertaAktif'
              ? m.pesertaAktif
              : metric === 'avgScr'
                ? m.avgScr
                : m.avgCsat;
        return val !== null && val > 0 ? { bulan: m.bulan, val } : null;
      })
      .filter((x): x is { bulan: string; val: number } => x !== null);

    if (validPairs.length === 0) return null;

    const sorted = [...validPairs].sort((a, b) => b.val - a.val);
    const avg = validPairs.reduce((s, x) => s + x.val, 0) / validPairs.length;
    return {
      peak: sorted[0],
      low: sorted[sorted.length - 1],
      avg,
    };
  }, [months, metric]);

  const maxVal = useMemo(() => {
    if (metric === 'avgCsat') return 105;
    if (metric === 'avgScr') {
      const top = Math.max(10, ...values);
      return Math.ceil((top * 1.15) / 2) * 2;
    }
    const top = Math.max(10, ...values);
    return top * 1.15;
  }, [values, metric]);

  const yTicks = useMemo(() => {
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => (maxVal / steps) * i);
  }, [maxVal]);

  if (months.length === 0) return null;

  const slotWidth = plotWidth / months.length;
  const barWidth = Math.min(40, Math.max(18, slotWidth * 0.5));

  const getY = (val: number) => padding.top + plotHeight - (val / maxVal) * plotHeight;
  const getXCenter = (idx: number) => padding.left + slotWidth * idx + slotWidth / 2;

  const formatSingleVal = (val: number): string => {
    if (metric === 'pendapatanIuran') return formatRupiahCompact(val);
    if (metric === 'pesertaAktif') return `${formatNumberID(Math.round(val))}`;
    return `${formatNumberID(val, 2)}%`;
  };

  const formatMetricValue = (m: MonthlyAggregate): string => {
    if (metric === 'pendapatanIuran') return formatRupiahCompact(m.pendapatanIuran);
    if (metric === 'pesertaAktif') return `${formatNumberID(m.pesertaAktif)} peserta`;
    if (metric === 'avgScr') return m.avgScr !== null ? `${formatNumberID(m.avgScr, 2)}%` : 'Belum ada data';
    return m.avgCsat !== null
      ? `${formatNumberID(m.avgCsat, 2)}% (${formatNumberID(m.totalSurvey)} survei)`
      : 'Belum ada survei';
  };

  const formatTick = (tick: number): string => {
    if (metric === 'avgCsat' || metric === 'avgScr') {
      return `${formatNumberID(tick, metric === 'avgScr' ? 1 : 0)}%`;
    }
    return formatCompactAxis(tick);
  };

  const hoveredMonth = hoveredIdx !== null ? months[hoveredIdx] : null;
  const isTrendMode = metric === 'avgScr' || metric === 'avgCsat';

  const validTrendPoints = months
    .map((m, idx) => {
      const val = metric === 'avgScr' ? m.avgScr : m.avgCsat;
      if (val === null) return null;
      return { idx, x: getXCenter(idx), y: getY(val), val, month: m };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const linePath = validTrendPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    validTrendPoints.length > 1
      ? `${linePath} L ${validTrendPoints[validTrendPoints.length - 1].x.toFixed(1)} ${(padding.top + plotHeight).toFixed(1)} L ${validTrendPoints[0].x.toFixed(1)} ${(padding.top + plotHeight).toFixed(1)} Z`
      : '';

  return (
    <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Visualisasi Capaian per Bulan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik batang atau titik bulan pada grafik untuk menyorot analisa bulan tersebut
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 rounded-xl self-start lg:self-auto">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMetric(opt.key)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 ${
                metric === opt.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Peak / Avg / Low Strip */}
      {statsSummary && (
        <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-slate-600">
            <div>
              <span className="text-slate-400">Tertinggi: </span>
              <span className="font-semibold text-slate-900 font-mono tabular-nums">
                {formatSingleVal(statsSummary.peak.val)}
              </span>{' '}
              <span className="text-slate-500">({statsSummary.peak.bulan})</span>
            </div>
            <div>
              <span className="text-slate-400">Rata-rata: </span>
              <span className="font-semibold text-slate-900 font-mono tabular-nums">
                {formatSingleVal(statsSummary.avg)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Terendah: </span>
              <span className="font-semibold text-slate-900 font-mono tabular-nums">
                {formatSingleVal(statsSummary.low.val)}
              </span>{' '}
              <span className="text-slate-500">({statsSummary.low.bulan})</span>
            </div>
          </div>

          {selectedMonthKey && (
            <button
              type="button"
              onClick={() => onSelectMonthKey(null)}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 underline underline-offset-2 whitespace-nowrap"
            >
              Tampilkan semua bulan
            </button>
          )}
        </div>
      )}

      <div className="relative w-full overflow-x-auto pt-1">
        <div className="min-w-[560px] relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Grafik capaian kinerja bulanan"
          >
            <defs>
              <linearGradient id="tealBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0D9488" />
                <stop offset="100%" stopColor="#0F766E" />
              </linearGradient>
              <linearGradient id="slateBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="100%" stopColor="#1E293B" />
              </linearGradient>
              <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0D9488" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((tick, idx) => {
              const y = getY(tick);
              return (
                <g key={idx}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={padding.left - 12}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[11px] font-mono tabular-nums"
                  >
                    {formatTick(tick)}
                  </text>
                </g>
              );
            })}

            {!isTrendMode &&
              months.map((m, idx) => {
                const val = values[idx];
                const cx = getXCenter(idx);
                const topY = getY(val);
                const baseY = padding.top + plotHeight;
                const isSelected = selectedMonthKey === m.bulanKey;
                const isHovered = hoveredIdx === idx;
                const isDimmed = selectedMonthKey !== null && !isSelected;

                const targetVal =
                  metric === 'pendapatanIuran' && m.note?.targetIuran ? m.note.targetIuran : null;

                return (
                  <g
                    key={m.bulanKey}
                    className="cursor-pointer transition-opacity duration-150"
                    style={{ opacity: isDimmed ? 0.35 : 1 }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => onSelectMonthKey(isSelected ? null : m.bulanKey)}
                  >
                    <rect
                      x={padding.left + slotWidth * idx}
                      y={padding.top}
                      width={slotWidth}
                      height={plotHeight + 28}
                      fill="transparent"
                    />
                    {isHovered && (
                      <rect
                        x={padding.left + slotWidth * idx + 4}
                        y={padding.top}
                        width={slotWidth - 8}
                        height={plotHeight}
                        rx={8}
                        fill="#F1F5F9"
                      />
                    )}
                    <rect
                      x={cx - barWidth / 2}
                      y={topY}
                      width={barWidth}
                      height={Math.max(3, baseY - topY)}
                      rx={6}
                      fill={
                        metric === 'pendapatanIuran'
                          ? 'url(#tealBarGrad)'
                          : 'url(#slateBarGrad)'
                      }
                    />
                    {targetVal && targetVal <= maxVal && (
                      <line
                        x1={cx - barWidth / 2 - 4}
                        y1={getY(targetVal)}
                        x2={cx + barWidth / 2 + 4}
                        y2={getY(targetVal)}
                        stroke="#D97706"
                        strokeWidth={2}
                      />
                    )}
                    <text
                      x={cx}
                      y={baseY + 22}
                      textAnchor="middle"
                      className={`text-[11px] ${
                        isSelected || isHovered
                          ? 'fill-slate-900 font-semibold'
                          : 'fill-slate-500'
                      }`}
                    >
                      {m.bulan}
                    </text>
                  </g>
                );
              })}

            {isTrendMode && (
              <>
                {areaPath && <path d={areaPath} fill="url(#trendAreaFill)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {months.map((m, idx) => {
                  const cx = getXCenter(idx);
                  const baseY = padding.top + plotHeight;
                  const val = metric === 'avgScr' ? m.avgScr : m.avgCsat;
                  const isSelected = selectedMonthKey === m.bulanKey;
                  const isHovered = hoveredIdx === idx;

                  return (
                    <g
                      key={m.bulanKey}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => onSelectMonthKey(isSelected ? null : m.bulanKey)}
                    >
                      <rect
                        x={padding.left + slotWidth * idx}
                        y={padding.top}
                        width={slotWidth}
                        height={plotHeight + 28}
                        fill="transparent"
                      />
                      {val !== null && (
                        <circle
                          cx={cx}
                          cy={getY(val)}
                          r={isSelected || isHovered ? 6.5 : 4.5}
                          fill="#FFFFFF"
                          stroke="#0D9488"
                          strokeWidth={2.5}
                        />
                      )}
                      <text
                        x={cx}
                        y={baseY + 22}
                        textAnchor="middle"
                        className={`text-[11px] ${
                          isSelected || isHovered
                            ? 'fill-slate-900 font-semibold'
                            : 'fill-slate-500'
                        }`}
                      >
                        {m.bulan}
                      </text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>

          {hoveredMonth && hoveredIdx !== null && (
            <div
              className="pointer-events-none absolute top-2 z-10 bg-slate-900 text-white rounded-xl px-4 py-3 text-xs shadow-xl min-w-[230px]"
              style={{
                left: `${Math.min(68, Math.max(6, ((hoveredIdx + 0.5) / months.length) * 100 - 12))}%`,
              }}
            >
              <div className="font-semibold text-white mb-2">{hoveredMonth.bulanLabel}</div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-300">Capaian</span>
                  <span className="font-mono tabular-nums font-semibold text-teal-300">
                    {formatMetricValue(hoveredMonth)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-300">Petugas Menyetor</span>
                  <span className="font-mono tabular-nums">
                    {hoveredMonth.petugasProduktif} / {hoveredMonth.totalPetugas}
                  </span>
                </div>
                {hoveredMonth.iuranMoMPct !== null && metric === 'pendapatanIuran' && (
                  <div className="flex justify-between gap-4 pt-1.5 border-t border-slate-700/80">
                    <span className="text-slate-300">Pertumbuhan MoM</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        hoveredMonth.iuranMoMPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {hoveredMonth.iuranMoMPct >= 0 ? '+' : ''}
                      {formatNumberID(hoveredMonth.iuranMoMPct, 1)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
