"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Text, Grid } from "@react-three/drei";
import {
  LayoutDashboard, Building2, Wallet, ClipboardCheck, FileText,
  Activity, Users, Package, TrendingUp, TrendingDown, Menu, X,
  RefreshCw, AlertCircle, CheckCircle2, Clock, ArrowUpRight,
  ShieldCheck, LogOut, Minus,
} from "lucide-react";

type DashboardData = {
  success: boolean;
  user: { id: string; fullName: string; role: string };
  stats: {
    totalAssets: number;
    availableAssets: number;
    assignedAssets: number;
    maintenanceAssets: number;
    disposedAssets: number;
    lostAssets: number;
    pendingDisposals: number;
    pendingMaintenance: number;
    pendingMovements: number;
    departmentCount: number;
    employeeCount: number;
  };
  financials: {
    totalPurchaseValue: number;
    accumulatedDepreciation: number;
    netBookValue: number;
    assetsWithoutPurchasePrice: number;
    currency: string;
    previousMonthNetBookValue?: number | null;
  };
  trends: {
    months: string[];
    depreciation: number[];
    disposals: number[];
    maintenance: number[];
    movements: number[];
  };
  categories: {
    id: string;
    name: string;
    code: string;
    totalAssets: number;
  }[];
  disposalRequests: {
    id: string;
    reason: string;
    approvalStatus: string;
    submittedAt: string;
    asset?: { assetCode?: string; name?: string };
    submittedBy?: { fullName?: string };
    reviewedBy?: { fullName?: string };
  }[];
  recentAssets: {
    id: string;
    assetCode: string;
    name: string;
    status: string;
    condition: string;
    purchasePrice: number | null;
    currency: string;
    createdAt: string;
    category?: { name: string; code: string };
    department?: { name: string };
  }[];
  recentActivities: {
    id: string;
    action: string;
    entity: string;
    entityId: string;
    description: string;
    createdAt: string;
    performedBy?: string;
    performedByUser?: { fullName: string };
  }[];
};

const money = (value: number, currency = "TZS") =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value || 0);

const dateFormat = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const shortDate = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function StatCard({
  title, value, description, icon: Icon, color,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
          <p className="mt-2 text-xs text-slate-500">{description}</p>
        </div>
        <div className={`rounded-xl p-3 ${color}`}><Icon size={22} /></div>
      </div>
    </div>
  );
}

function SectionTitle({
  title, description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function LiveBadge() {
  return (
    <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span className="text-[10px] font-extrabold tracking-wider text-emerald-700">LIVE</span>
    </div>
  );
}

/* -------------------------------------------------------
   FINANCIAL BAR CHART
   Animated bars + moving light wave inside each bar.
------------------------------------------------------- */


function ChartControl({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-pressed={active} className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${active ? "border-blue-600 bg-blue-600 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50"}`}>{children}</button>;
}

function downloadChartCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  URL.revokeObjectURL(url);
}

type ThreeDBarSeries = { key: string; label: string; color: string; values: number[] };
function ThreeDRotatingBarChart({
  months, series, selectedIndex, onSelect,
}: {
  months: string[];
  series: ThreeDBarSeries[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const maxValue = Math.max(...series.flatMap((s) => s.values), 1);
  const spacing = Math.max(1.15, Math.min(1.8, 12 / Math.max(months.length, 1)));
  const groupWidth = Math.min(0.78, 0.72 / Math.max(series.length, 1));
  const chartWidth = Math.max((months.length - 1) * spacing + 2, 4);
  const chartHeight = 5.2;
  const formatAxis = (value: number) => new Intl.NumberFormat("en-TZ", { notation: "compact", maximumFractionDigits: 1 }).format(value);

  return <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-gradient-to-b from-slate-50 to-white">
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-[11px] text-slate-500">
      <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-blue-500"/> Interactive 3D bar graph</span>
      <span>Drag to rotate 360° · Scroll to zoom · Right-click to pan</span>
    </div>
    <div className="h-[390px] w-full sm:h-[460px]">
      <Canvas camera={{ position: [0, 8, Math.max(13, months.length * 1.15)], fov: 42, near: 0.1, far: 150 }} dpr={[1, 2]} gl={{ antialias: true }}>
        <color attach="background" args={["#F8FAFC"]}/>
        <ambientLight intensity={1.15}/>
        <directionalLight position={[5, 10, 8]} intensity={2} castShadow/>
        <pointLight position={[-7, 6, -5]} intensity={0.8} color="#60A5FA"/>
        <group position={[0, 0, 0]}>
          <Grid args={[chartWidth + 3, 7]} cellSize={0.5} cellThickness={0.5} cellColor="#CBD5E1" sectionSize={2} sectionThickness={1} sectionColor="#94A3B8" fadeDistance={35} fadeStrength={1} infiniteGrid={false}/>
          {months.map((month, monthIndex) => {
            const x = monthIndex * spacing - ((months.length - 1) * spacing) / 2;
            return <group key={`${month}-${monthIndex}`} position={[x, 0, 0]}>
              {series.map((item, seriesIndex) => {
                const value = item.values[monthIndex] ?? 0;
                const barHeight = Math.max((value / maxValue) * chartHeight, 0.025);
                const offset = (seriesIndex - (series.length - 1) / 2) * groupWidth;
                const selected = selectedIndex === monthIndex;
                return <group key={item.key} position={[offset, 0, 0]}>
                  <mesh position={[0, barHeight / 2, 0]} castShadow receiveShadow onClick={(event) => { event.stopPropagation(); onSelect(monthIndex); }}>
                    <boxGeometry args={[groupWidth * 0.78, barHeight, groupWidth * 0.78]}/>
                    <meshStandardMaterial color={selected ? "#F59E0B" : item.color} roughness={0.28} metalness={0.22}/>
                  </mesh>
                  <mesh position={[0, barHeight + 0.012, 0]}>
                    <boxGeometry args={[groupWidth * 0.8, 0.025, groupWidth * 0.8]}/>
                    <meshStandardMaterial color={selected ? "#FDE68A" : "#E2E8F0"} metalness={0.2} roughness={0.25}/>
                  </mesh>
                  <Text
  position={[0, barHeight + 0.22, 0]}
  fontSize={0.16}
  color="#0F172A"
  anchorX="center"
  anchorY="bottom"
  outlineWidth={0.004}
  outlineColor="#FFFFFF"
>
  {formatAxis(value)}
</Text>
                </group>;
              })}
              <Text position={[0, -0.08, 1.05]} fontSize={0.17} color={selectedIndex === monthIndex ? "#1D4ED8" : "#475569"} anchorX="center" anchorY="middle" maxWidth={1.15} textAlign="center">{month.replace(" ", "\n")}</Text>
              {selectedIndex === monthIndex && <mesh position={[0, 0.012, 0]}><boxGeometry args={[1.05, 0.025, 0.9]}/><meshStandardMaterial color="#F59E0B" transparent opacity={0.35}/></mesh>}
            </group>;
          })}
        </group>
        <OrbitControls makeDefault enableRotate enableZoom enablePan minDistance={6} maxDistance={55} minPolarAngle={0.08} maxPolarAngle={Math.PI - 0.08} target={[0, 2, 0]} rotateSpeed={0.9} zoomSpeed={0.9} panSpeed={0.8}/>
      </Canvas>
    </div>
  </div>;
}




function FinancialTrendChart({
  months,
  values,
  currency,
}: {
  months: string[];
  values: number[];
  currency: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [range, setRange] = useState<3 | 6 | 12>(12);

  const start = Math.max(0, months.length - range);
  const visibleMonths = months.slice(start);

  const visibleValues = visibleMonths.map((_, i) => {
    const n = Number(values[start + i] ?? 0);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  });

  const selectedIndex =
    activeIndex !== null &&
    activeIndex >= start &&
    activeIndex < months.length
      ? activeIndex - start
      : Math.max(visibleMonths.length - 1, 0);

  const maxValue = Math.max(...visibleValues, 1);
  const latest = visibleValues[visibleValues.length - 1] ?? 0;

  const width = 1100;
  const height = 430;
  const left = 85;
  const right = 45;
  const top = 55;
  const bottom = 85;

  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const baseline = top + plotH;

  const slot = plotW / Math.max(visibleMonths.length, 1);
  const barWidth = Math.min(48, slot * 0.42);
  const depth = 12;

  const x = (i: number) => left + slot * i + slot / 2;
  const y = (value: number) =>
    baseline - (value / maxValue) * (plotH * 0.82);

  const points = visibleValues.map((value, i) => ({
    x: x(i),
    y: y(value),
    value,
  }));

  const trendPath = points.length
    ? points.reduce((path, point, i) => {
        if (i === 0) return `M ${point.x} ${point.y}`;

        const previous = points[i - 1];
        const controlX = (previous.x + point.x) / 2;

        return `${path} C ${controlX} ${previous.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
      }, "")
    : "";

  const areaPath = points.length
    ? `${trendPath} L ${points[points.length - 1].x} ${baseline} L ${points[0].x} ${baseline} Z`
    : "";

  const csvRows: (string | number)[][] = [
    ["Month", "Monthly depreciation", `Currency: ${currency}`],
    ...visibleMonths.map((month, i) => [
      month,
      visibleValues[i],
      currency,
    ]),
  ];

  const selectedMonth = visibleMonths[selectedIndex] ?? "No period";
  const selectedValue = visibleValues[selectedIndex] ?? 0;

  return (
    <div className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_20px_60px_-25px_rgba(15,23,42,0.18)]">

      {/* Premium Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-5 pt-6 md:px-8">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-200">
            <Wallet size={23} />
          </div>

          <div>
            <h3 className="text-xl font-extrabold tracking-tight text-slate-900">
              Financial Performance
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Monthly depreciation analysis · {currency}
            </p>
          </div>
        </div>

        <LiveBadge />
      </div>

      {/* Executive Summary Cards */}
      <div className="grid gap-4 px-6 md:grid-cols-2 md:px-8">

        <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-[#EFF6FF] via-white to-[#E0EAFF] p-5">
          <div className="relative z-10">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700">
                Latest Monthly Depreciation
              </p>
            </div>

            <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950 md:text-3xl">
              {money(latest, currency)}
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Latest recorded financial period
            </p>
          </div>

          <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-blue-300/20 blur-2xl" />
          <div className="absolute -bottom-12 right-12 h-28 w-28 rounded-full bg-indigo-300/20 blur-2xl" />
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-slate-100 p-5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Reporting Period
            </p>
          </div>

          <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 md:text-3xl">
            {visibleMonths[visibleMonths.length - 1] || "No period"}
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Current reporting range
          </p>

          <div className="absolute -bottom-10 -right-8 h-32 w-32 rounded-full bg-indigo-200/20 blur-2xl" />
        </div>
      </div>

      {/* Chart Toolbar */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4 px-6 md:px-8">
        <div>
          <p className="text-sm font-bold text-slate-800">
            Depreciation Overview
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Monthly financial movement and trend
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([3, 6, 12] as const).map((n) => (
            <ChartControl
              key={n}
              active={range === n}
              onClick={() => {
                setRange(n);
                setActiveIndex(null);
              }}
            >
              {n} months
            </ChartControl>
          ))}

          <button
            type="button"
            onClick={() =>
              downloadChartCsv("KLICL-financial-trend.csv", csvRows)
            }
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            <span className="text-base">↓</span>
            CSV
          </button>
        </div>
      </div>

      {/* Dimensional Financial Chart */}
      {visibleMonths.length === 0 ? (
        <div className="flex h-72 items-center justify-center text-sm text-slate-400">
          No financial trend data available.
        </div>
      ) : (
        <div className="mt-4 px-3 pb-1 md:px-6">
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-auto min-w-[650px] w-full"
              role="img"
              aria-label="Premium dimensional monthly depreciation chart with trend line"
            >
              <defs>
                {/* Glass Front Gradient */}
                <linearGradient
                  id="kliclBarFront"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#DBEAFE" stopOpacity="0.72" />
                  <stop offset="28%" stopColor="#60A5FA" stopOpacity="0.48" />
                  <stop offset="65%" stopColor="#3B82F6" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.58" />
                </linearGradient>

                {/* Glass Side Gradient */}
                <linearGradient
                  id="kliclBarSide"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="0"
                >
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#1E40AF" stopOpacity="0.72" />
                </linearGradient>

                {/* Glass Top Gradient */}
                <linearGradient
                  id="kliclBarTop"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.48" />
                </linearGradient>

                {/* Trend Area */}
                <linearGradient id="kliclTrendArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
                </linearGradient>

                {/* Bar Shadow */}
                <filter
                  id="kliclBarShadow"
                  x="-40%"
                  y="-30%"
                  width="190%"
                  height="180%"
                >
                  <feDropShadow
                    dx="0"
                    dy="7"
                    stdDeviation="6"
                    floodColor="#1D4ED8"
                    floodOpacity="0.16"
                  />
                </filter>

                {/* Trend Shadow */}
                <filter
                  id="kliclTrendShadow"
                  x="-30%"
                  y="-30%"
                  width="160%"
                  height="160%"
                >
                  <feDropShadow
                    dx="0"
                    dy="3"
                    stdDeviation="3"
                    floodColor="#0F172A"
                    floodOpacity="0.20"
                  />
                </filter>
              </defs>

              {/* Chart Grid */}
              {[0, 1, 2, 3, 4].map((k) => {
                const yy = top + (k * plotH) / 4;
                const value = maxValue * (1 - k / 4);

                return (
                  <g key={k}>
                    <line
                      x1={left}
                      x2={width - right}
                      y1={yy}
                      y2={yy}
                      stroke="#E7EDF5"
                      strokeWidth="1"
                      strokeDasharray="4 7"
                    />

                    <text
                      x={left - 15}
                      y={yy + 4}
                      textAnchor="end"
                      fontSize="12"
                      fontWeight="500"
                      fill="#94A3B8"
                    >
                      {new Intl.NumberFormat("en-TZ", {
                        notation: "compact",
                        maximumFractionDigits: 1,
                      }).format(value)}
                    </text>
                  </g>
                );
              })}

              {/* Soft Trend Area */}
              {points.length > 1 && (
                <path
                  d={areaPath}
                  fill="url(#kliclTrendArea)"
                />
              )}

              {/* Transparent Glass 3D Bars */}
              {visibleValues.map((value, i) => {
                const barX = x(i) - barWidth / 2;
                const barY = y(value);
                const barHeight = Math.max(baseline - barY, 1);
                const isSelected = i === selectedIndex;

                const frontTopLeft = `${barX},${barY}`;
                const frontTopRight = `${barX + barWidth},${barY}`;
                const sideTop = `${barX + barWidth + depth},${barY - depth * 0.65}`;
                const sideBottom = `${barX + barWidth + depth},${baseline - depth * 0.65}`;

                return (
                  <g
                    key={`${visibleMonths[i]}-${i}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveIndex(start + i)}
                    onClick={() => setActiveIndex(start + i)}
                    opacity={isSelected ? 1 : 0.88}
                  >
                    {/* Selected Month Background */}
                    {isSelected && (
                      <rect
                        x={x(i) - slot * 0.43}
                        y={top - 8}
                        width={slot * 0.86}
                        height={plotH + 20}
                        rx="13"
                        fill="#EFF6FF"
                        opacity="0.8"
                      />
                    )}

                    {/* Soft Glass Shadow */}
                    <ellipse
                      cx={x(i) + depth * 0.35}
                      cy={baseline + 3}
                      rx={barWidth * 0.65}
                      ry="6"
                      fill="#1E40AF"
                      opacity="0.10"
                    />

                    {/* Glass Side */}
                    <polygon
                      points={`${frontTopRight} ${sideTop} ${sideBottom} ${barX + barWidth},${baseline}`}
                      fill="url(#kliclBarSide)"
                      stroke="#BFDBFE"
                      strokeOpacity="0.45"
                      strokeWidth="0.8"
                    />

                    {/* Glass Front */}
                    <rect
                      x={barX}
                      y={barY}
                      width={barWidth}
                      height={barHeight}
                      rx="5"
                      fill="url(#kliclBarFront)"
                      stroke="#DBEAFE"
                      strokeWidth="1"
                      strokeOpacity="0.8"
                      filter="url(#kliclBarShadow)"
                    />

                    {/* Glass Reflection */}
                    <rect
                      x={barX + barWidth * 0.12}
                      y={barY + 5}
                      width={Math.max(barWidth * 0.14, 2)}
                      height={Math.max(barHeight - 10, 0)}
                      rx="2"
                      fill="#FFFFFF"
                      opacity="0.30"
                      pointerEvents="none"
                    />

                    {/* Glass Edge Highlight */}
                    <path
                      d={`M ${barX + barWidth * 0.08} ${barY + 2}
                          L ${barX + barWidth * 0.08} ${baseline - 3}`}
                      stroke="#FFFFFF"
                      strokeWidth="1"
                      strokeOpacity="0.38"
                      fill="none"
                      pointerEvents="none"
                    />

                    {/* Glass Top */}
                    <polygon
                      points={`${frontTopLeft} ${frontTopRight} ${sideTop} ${barX},${barY - depth * 0.65}`}
                      fill="url(#kliclBarTop)"
                      stroke="#FFFFFF"
                      strokeWidth="0.8"
                      strokeOpacity="0.75"
                    />

                    {/* Selected Glass Border */}
                    {isSelected && (
                      <rect
                        x={barX}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx="5"
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="1.5"
                      />
                    )}

                    {/* Click Area */}
                    <rect
                      x={x(i) - slot / 2}
                      y={top}
                      width={slot}
                      height={plotH}
                      fill="transparent"
                    />
                  </g>
                );
              })}

              {/* Smooth Financial Trend Line */}
              {points.length > 1 && (
                <path
                  d={trendPath}
                  fill="none"
                  stroke="#172554"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#kliclTrendShadow)"
                  pointerEvents="none"
                />
              )}

              {/* Trend Line Markers */}
              {points.map((point, i) => (
                <g
                  key={`trend-point-${i}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIndex(start + i)}
                  onClick={() => setActiveIndex(start + i)}
                >
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={i === selectedIndex ? 10 : 7}
                    fill="#FFFFFF"
                    stroke={i === selectedIndex ? "#F59E0B" : "#172554"}
                    strokeWidth="3.5"
                  />

                  {i === selectedIndex && (
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r="15"
                      fill="#F59E0B"
                      opacity="0.12"
                    />
                  )}

                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="17"
                    fill="transparent"
                  />
                </g>
              ))}

              {/* Month Labels */}
              {visibleMonths.map((month, i) => (
                <text
                  key={`month-${i}`}
                  x={x(i)}
                  y={height - 28}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight={i === selectedIndex ? "800" : "500"}
                  fill={i === selectedIndex ? "#1D4ED8" : "#64748B"}
                >
                  {month}
                </text>
              ))}

              {/* Selected Period Guide */}
              {points.length > 0 && (
                <line
                  x1={x(selectedIndex)}
                  x2={x(selectedIndex)}
                  y1={top}
                  y2={baseline}
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                  strokeDasharray="5 6"
                  opacity="0.7"
                  pointerEvents="none"
                />
              )}
            </svg>
          </div>
        </div>
      )}

      {/* Selected Period Details */}
      {visibleMonths.length > 0 && (
        <div className="mx-6 mb-5 mt-2 rounded-2xl border border-blue-100 bg-gradient-to-r from-[#EFF6FF] via-white to-[#EEF2FF] p-5 md:mx-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-600">
                Selected Financial Period
              </p>

              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {selectedMonth}
              </p>
            </div>

            <span className="rounded-full border border-blue-100 bg-white px-3 py-1.5 text-[10px] font-bold text-blue-700 shadow-sm">
              {activeIndex === null
                ? "Latest reporting period"
                : "Selected period"}
            </span>
          </div>

          <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950">
            {money(selectedValue, currency)}
          </p>

          <p className="mt-1 text-[11px] text-slate-500">
            Depreciation recorded for this reporting period.
          </p>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-100 px-6 py-5 md:px-8">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-gradient-to-b from-blue-400 to-blue-700" />
          <span className="text-[11px] font-semibold text-slate-500">
            Monthly Depreciation
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-[3px] w-6 rounded-full bg-[#172554]" />
          <span className="text-[11px] font-semibold text-slate-500">
            Performance Trend
          </span>
        </div>
      </div>
    </div>
  );
}

function OperationalTrendChart({ months, disposals, maintenance, movements }: { months: string[]; disposals: number[]; maintenance: number[]; movements: number[] }) {
  const [activeIndex,setActiveIndex]=useState<number|null>(null);
  const [range,setRange]=useState<3|6|12>(12);
  const [chartType,setChartType]=useState<"bar"|"line"|"area">("bar");
  const [shown,setShown]=useState({disposals:true,maintenance:true,movements:true});
  const definitions=[{key:"disposals" as const,label:"Disposal Requests",color:"#D97706",values:disposals},{key:"maintenance" as const,label:"Maintenance",color:"#7C3AED",values:maintenance},{key:"movements" as const,label:"Asset Movements",color:"#059669",values:movements}];
  const start=Math.max(0,months.length-range), visibleMonths=months.slice(start);
  const series=definitions.map(s=>({...s,safeValues:visibleMonths.map((_,i)=>{const n=Number(s.values[start+i]??0);return Number.isFinite(n)?Math.max(0,n):0;})}));
  const activeSeries=series.filter(s=>shown[s.key]);
  const maxValue=Math.max(...activeSeries.flatMap(s=>s.safeValues),1);
  const selectedIndex=activeIndex!==null&&activeIndex>=start&&activeIndex<months.length?activeIndex-start:Math.max(visibleMonths.length-1,0);
  const width=1000,height=360,left=65,right=30,top=28,bottom=62,plotW=width-left-right,plotH=height-top-bottom;
  const x=(i:number)=>visibleMonths.length<=1?left+plotW/2:left+i*plotW/(visibleMonths.length-1);
  const y=(v:number)=>top+plotH-(v/maxValue)*plotH;
  const csvRows:(string|number)[][]=[["Month","Disposal Requests","Maintenance","Asset Movements"],...visibleMonths.map((m,i)=>[m,series[0].safeValues[i],series[1].safeValues[i],series[2].safeValues[i]])];
  return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><div className="rounded-lg bg-violet-50 p-2 text-violet-700"><Activity size={19}/></div><h3 className="text-lg font-bold text-slate-900">Operational Performance</h3></div><p className="mt-2 text-xs text-slate-500">Monthly company asset activities and operational records.</p></div><LiveBadge/></div>
    <div className="mt-5 flex flex-wrap gap-2">{series.map(s=><button key={s.key} type="button" aria-pressed={shown[s.key]} onClick={()=>setShown(p=>({...p,[s.key]:!p[s.key]}))} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${shown[s.key]?"border-slate-300 bg-slate-50 text-slate-800":"border-slate-200 bg-white text-slate-400 opacity-70"}`}><span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor:s.color}}/>{s.label}</button>)}</div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{([3,6,12] as const).map(n=><ChartControl key={n} active={range===n} onClick={()=>{setRange(n);setActiveIndex(null);}}>{n} months</ChartControl>)}</div><div className="flex flex-wrap gap-2">{(["bar","line","area"] as const).map(t=><ChartControl key={t} active={chartType===t} onClick={()=>setChartType(t)}>{t==="bar"?"3D BAR":t.toUpperCase()}</ChartControl>)}<ChartControl active={false} onClick={()=>downloadChartCsv("KLICL-operational-trend.csv",csvRows)}>↓ CSV</ChartControl></div></div>
    {visibleMonths.length===0?<div className="flex h-64 items-center justify-center text-sm text-slate-400">No operational trend data available.</div>:activeSeries.length===0?<div className="flex h-64 items-center justify-center text-sm text-slate-400">Turn on at least one activity series to display the chart.</div>:chartType==="bar"?<ThreeDRotatingBarChart months={visibleMonths} series={activeSeries.map(s=>({key:s.key,label:s.label,color:s.color,values:s.safeValues}))} selectedIndex={selectedIndex} onSelect={(i)=>setActiveIndex(start+i)}/>:<div className="mt-4 overflow-x-auto rounded-xl border border-slate-100 bg-slate-50/60 p-2"><svg viewBox={`0 0 ${width} ${height}`} className="h-auto min-w-[600px] w-full" role="img" aria-label="Operational activity chart">{[0,1,2,3,4].map(k=>{const yy=top+k*plotH/4,val=Math.round(maxValue*(1-k/4));return <g key={k}><line x1={left} x2={width-right} y1={yy} y2={yy} stroke="#E2E8F0" strokeDasharray="5 5"/><text x={left-12} y={yy+4} textAnchor="end" fontSize="11" fill="#64748B">{val}</text></g>;})}
      {activeSeries.map(s=>{const line=s.safeValues.map((v,i)=>`${i?"L":"M"} ${x(i)} ${y(v)}`).join(" ");const area=`${line} L ${x(visibleMonths.length-1)} ${top+plotH} L ${x(0)} ${top+plotH} Z`;return <g key={s.key}>{chartType==="area"&&<path d={area} fill={s.color} fillOpacity=".12"/>}<path d={line} fill="none" stroke={s.color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>{s.safeValues.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={i===selectedIndex?7:4.5} fill={s.color} stroke="white" strokeWidth="2"/>)}</g>;})}
      {visibleMonths.map((m,i)=><g key={`${m}-${i}`}><rect x={x(i)-plotW/Math.max(visibleMonths.length,1)/2} y={top} width={plotW/Math.max(visibleMonths.length,1)} height={plotH} fill="transparent" className="cursor-crosshair" onMouseEnter={()=>setActiveIndex(start+i)} onClick={()=>setActiveIndex(start+i)}/>{(visibleMonths.length<=8||i===0||i===visibleMonths.length-1)&&<text x={x(i)} y={height-24} textAnchor="middle" fontSize="11" fill="#64748B">{m}</text>}</g>)}<line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={top+plotH} stroke="#94A3B8" strokeDasharray="4 4" pointerEvents="none"/></svg></div>}
    {visibleMonths.length>0&&<div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-slate-900">{visibleMonths[selectedIndex]}</p><span className="text-[10px] text-slate-400">{activeIndex===null?"Latest reporting period":"Selected reporting period"}</span></div><div className="mt-3 grid gap-3 sm:grid-cols-3">{series.map(s=><div key={s.key} className={!shown[s.key]?"opacity-40":""}><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor:s.color}}/><p className="text-[11px] text-slate-500">{s.label}</p></div><p className="mt-1 text-lg font-bold text-slate-900">{(s.safeValues[selectedIndex]??0).toLocaleString()}</p></div>)}</div></div>}
    <p className="mt-4 text-[11px] leading-5 text-slate-400">The BAR view is a fully rotatable 3D grouped-bar graph. Drag to rotate 360°, scroll to zoom, and select a month. Line and Area remain 2D. Activity series can be toggled independently.</p>
  </div>;
}


function NBVTrend({
  currentValue, previousValue,
}: {
  currentValue: number;
  previousValue?: number | null;
}) {
  if (previousValue === undefined || previousValue === null) {
    return (
      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
        <Minus size={15} />
        <span>Previous month comparison unavailable</span>
      </div>
    );
  }

  const difference = currentValue - previousValue;
  const percentage = previousValue !== 0
    ? (Math.abs(difference) / Math.abs(previousValue)) * 100
    : currentValue === 0 ? 0 : null;

  if (difference > 0) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800">
        <TrendingUp size={16} />
        <span>{percentage === null ? "Increased from zero" : `+${percentage.toFixed(2)}% vs previous month`}</span>
      </div>
    );
  }

  if (difference < 0) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-red-700">
        <TrendingDown size={16} />
        <span>{percentage === null ? "Decreased from previous month" : `-${percentage.toFixed(2)}% vs previous month`}</span>
      </div>
    );
  }

  return (
    <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-500">
      <Minus size={16} />
      <span>0.00% change vs previous month</span>
    </div>
  );
}

export default function ManagingDirectorDashboard() {
  const router = useRouter();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

useEffect(() => {
  setCurrentTime(new Date());

  const clockInterval = window.setInterval(() => {
    setCurrentTime(new Date());
  }, 1000);

  return () => window.clearInterval(clockInterval);
}, []);

  const loadDashboard = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      else setRefreshing(true);

      const response = await fetch("/api/managing-director/dashboard", {
        method: "GET",
        cache: "no-store",
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        setError("You are not authorized to access this dashboard.");
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load dashboard.");
      }

      setData(result);
      setError("");
      setLastUpdated(new Date());
    } catch (err) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred.";
      console.error("Dashboard refresh failed:", message);
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDashboard(true);
    const interval = window.setInterval(() => void loadDashboard(false), 30000);
    return () => window.clearInterval(interval);
  }, [loadDashboard]);

  const navItems = [
    { label: "Executive Overview", icon: LayoutDashboard, href: "#overview" },
    { label: "Asset Portfolio", icon: Package, href: "#assets" },
    { label: "Financial Performance", icon: Wallet, href: "#financials" },
    { label: "Disposal Decisions", icon: ClipboardCheck, href: "/disposal/final-approval" },
    { label: "Reports & Downloads", icon: FileText, href: "/managing-director/reports" },
  ];

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <RefreshCw className="mx-auto animate-spin text-blue-700" size={34} />
          <p className="mt-4 text-sm font-medium text-slate-600">Loading executive dashboard...</p>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto text-red-600" size={42} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">Dashboard unavailable</h2>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
          <button
            onClick={() => void loadDashboard(true)}
            className="mt-6 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { stats, financials } = data;

  const totalCategoryAssets = data.categories.reduce(
    (sum, category) => sum + category.totalAssets, 0
  );

  const trends = data.trends || {
    months: [], depreciation: [], disposals: [], maintenance: [], movements: [],
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <div className="flex min-h-screen">


{/* SIDEBAR */}
<aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#D4AF37]/30 bg-[#111827] text-white shadow-2xl shadow-black/20 transition-transform duration-300 lg:static lg:translate-x-0 ${mobileMenu ? "translate-x-0" : "-translate-x-full"}`}>
  <div className="flex h-20 items-center justify-between border-b border-[#D4AF37]/25 bg-[#0B1220] px-6">
    <div className="flex items-center gap-3">
      <Image
        src="/klicl-logo.png"
        alt="KLICL Logo"
        width={60}
        height={60}
        priority
        className="h-14 w-14 shrink-0 object-contain"
      />

      <div>
        <p className="text-sm font-extrabold tracking-wide text-[#F5D77A]">
          KLICL CAMS
        </p>
        <p className="mt-1 text-[10px] font-semibold uppercase tracking-[2px] text-[#D4AF37]">
          Executive Portal
        </p>
      </div>
    </div>

    <button
      className="text-[#D4AF37] lg:hidden"
      onClick={() => setMobileMenu(false)}
      aria-label="Close menu"
    >
      <X size={22} />
    </button>
  </div>

  <div className="border-b border-[#D4AF37]/20 px-6 py-7">
    <p className="text-[10px] font-bold uppercase tracking-[2px] text-[#D4AF37]">
      Executive Office
    </p>

    <div className="mt-4 flex items-center gap-3">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-gradient-to-br from-[#F5D77A] to-[#A77B18] font-bold text-[#111827] shadow-lg">
        {data.user.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
      </div>

      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-white">
          {data.user.fullName}
        </p>
        <p className="mt-1 text-xs font-medium text-[#F5D77A]">
          Managing Director
        </p>
      </div>
    </div>
  </div>

  <div className="px-4 py-6">
    <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[2px] text-[#D4AF37]">
      Management
    </p>

    <nav className="space-y-2">
      {navItems.map((item) => {
        const Icon = item.icon;

        return (
          <a
            key={item.label}
            href={item.href}
            onClick={() => setMobileMenu(false)}
            className={`group flex items-center gap-3 rounded-xl border px-3 py-3 text-sm transition-all ${
              item.label === "Executive Overview"
                ? "border-[#D4AF37]/50 bg-gradient-to-r from-[#80601C]/70 to-[#493817]/60 font-bold text-[#FFE6A0] shadow-md"
                : "border-transparent text-slate-200 hover:border-[#D4AF37]/30 hover:bg-[#D4AF37]/10 hover:text-[#FFE6A0]"
            }`}
          >
            <Icon size={19} className="shrink-0 text-[#D4AF37]" />
            <span className="flex-1">{item.label}</span>

            {item.label === "Disposal Decisions" && stats.pendingDisposals > 0 && (
              <span className="rounded-full border border-[#F5D77A]/60 bg-[#D4AF37] px-2.5 py-1 text-[11px] font-extrabold text-[#111827]">
                {stats.pendingDisposals}
              </span>
            )}
          </a>
        );
      })}
    </nav>
  </div>

  <div className="mt-auto border-t border-[#D4AF37]/25 bg-[#0B1220] p-5">
    <div className="rounded-xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#493817]/50 to-[#1B2432] p-4">
      <div className="flex items-center gap-2 text-[#F5D77A]">
        <ShieldCheck size={18} />
        <span className="text-xs font-bold">Executive Access</span>
      </div>

      <p className="mt-2 text-xs leading-5 text-slate-300">
        Company-wide asset visibility and executive decision access.
      </p>

      <div className="mt-3 h-px bg-gradient-to-r from-[#D4AF37]/60 to-transparent" />

      <p className="mt-3 text-[9px] font-semibold uppercase tracking-[1.5px] text-[#D4AF37]">
        Ngozi Zetu, Bidhaa Zetu.
      </p>
    </div>

    <button
      onClick={() => router.push("/")}
      className="mt-4 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-[#D4AF37]/10 hover:text-[#FFE6A0]"
    >
      <LogOut size={18} className="text-[#D4AF37]" />
      Return to main portal
    </button>
  </div>
</aside>

{mobileMenu && (
  <button
    aria-label="Close navigation overlay"
    onClick={() => setMobileMenu(false)}
    className="fixed inset-0 z-40 bg-black/50 lg:hidden"
  />
)}

        {/* MAIN CONTENT */}
        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileMenu(true)} className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" aria-label="Open navigation"><Menu size={23} /></button>
              <div>
                <p className="text-xs font-medium text-slate-500">KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD</p>
                <h1 className="mt-1 text-lg font-bold text-slate-900">Managing Director Dashboard</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => void loadDashboard(false)} disabled={refreshing} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60">
                <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

<div className="hidden text-right sm:block">
  <p className="text-xs font-semibold text-slate-800">
    Executive Office
  </p>

  <p className="text-sm font-bold tabular-nums text-blue-700">
  {currentTime
    ? currentTime.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--"}
</p>

<p className="text-[10px] text-slate-500">
  {currentTime
    ? currentTime.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Loading date..."}
</p>
</div>
            </div>
          </header>

          <div className="mx-auto max-w-[1600px] space-y-8 p-5 md:p-8">

            {/* OVERVIEW */}
            <section id="overview">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[2px] text-blue-700">Executive Overview</p>
                  <h2 className="mt-2 text-2xl font-bold text-slate-950 md:text-3xl">Company Performance</h2>
                  <p className="mt-2 text-sm text-slate-500">Overview of the company asset portfolio and operational position.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600">
                  <span className="mr-2 inline-block h-2 w-2 rounded-full bg-emerald-500" />
                  Auto-refresh every 30 seconds
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard title="Total Assets" value={stats.totalAssets.toLocaleString()} description="Registered company assets" icon={Package} color="bg-blue-50 text-blue-700" />
                <StatCard title="Available Assets" value={stats.availableAssets.toLocaleString()} description="Currently available" icon={CheckCircle2} color="bg-emerald-50 text-emerald-700" />
                <StatCard title="Assigned Assets" value={stats.assignedAssets.toLocaleString()} description="Currently assigned" icon={Users} color="bg-violet-50 text-violet-700" />
                <StatCard title="Under Maintenance" value={stats.maintenanceAssets.toLocaleString()} description="Assets under maintenance status" icon={Activity} color="bg-amber-50 text-amber-700" />
              </div>
            </section>

            {/* FINANCIALS */}
            <section id="financials">
              <SectionTitle title="Financial Performance" description="Company asset valuation and depreciation overview." />

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl bg-slate-950 p-6 text-white shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-300">Total Purchase Value</p>
                    <Wallet className="text-blue-300" size={21} />
                  </div>
                  <p className="mt-5 text-2xl font-bold">{money(financials.totalPurchaseValue, financials.currency)}</p>
                  <p className="mt-2 text-xs text-slate-400">Purchase cost of non-disposed assets</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">Accumulated Depreciation</p>
                    <TrendingDown className="text-amber-600" size={21} />
                  </div>
                  <p className="mt-5 text-2xl font-bold text-slate-900">{money(financials.accumulatedDepreciation, financials.currency)}</p>
                  <p className="mt-2 text-xs text-slate-500">Depreciation recorded to date</p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-emerald-800">Net Book Value</p>
                    <TrendingUp className="text-emerald-700" size={21} />
                  </div>
                  <p className="mt-5 text-2xl font-bold text-emerald-950">{money(financials.netBookValue, financials.currency)}</p>
                  <p className="mt-2 text-xs text-emerald-700">Current carrying value</p>
                  <NBVTrend currentValue={financials.netBookValue} previousValue={financials.previousMonthNetBookValue} />
                </div>
              </div>

            </section>

            {/* TREND CHARTS */}
            <section id="trends">
              <SectionTitle
                title="Financial & Operational Trends"
                description="Separate financial and operational trends for clearer executive reporting."
              />
              <div className="space-y-6">
                <FinancialTrendChart
                  months={trends.months}
                  values={trends.depreciation}
                  currency={financials.currency}
                />
                <OperationalTrendChart
                  months={trends.months}
                  disposals={trends.disposals}
                  maintenance={trends.maintenance}
                  movements={trends.movements}
                />
              </div>
            </section>

            {/* ASSET PORTFOLIO */}
            <section id="assets">
              <SectionTitle title="Asset Portfolio" description="Distribution of registered assets across company categories." />
              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-6 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">Assets by Category</h3>
                    <Building2 size={20} className="text-slate-400" />
                  </div>
                  {data.categories.length === 0 ? (
                    <p className="text-sm text-slate-500">No asset categories available.</p>
                  ) : (
                    <div className="space-y-5">
                      {data.categories.map((category) => {
                        const percentage = totalCategoryAssets > 0 ? (category.totalAssets / totalCategoryAssets) * 100 : 0;
                        return (
                          <div key={category.id}>
                            <div className="mb-2 flex justify-between gap-3 text-sm">
                              <span className="font-medium text-slate-700">{category.name}</span>
                              <span className="font-bold text-slate-900">{category.totalAssets}</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-blue-600" style={{ width: `${percentage}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 font-bold text-slate-900">Asset Status Summary</h3>
                  {[
                    { label: "Available", value: stats.availableAssets, color: "bg-emerald-500" },
                    { label: "Assigned", value: stats.assignedAssets, color: "bg-blue-500" },
                    { label: "Under Maintenance", value: stats.maintenanceAssets, color: "bg-amber-500" },
                    { label: "Disposed", value: stats.disposedAssets, color: "bg-slate-400" },
                    { label: "Lost", value: stats.lostAssets, color: "bg-red-500" },
                  ].map((item) => (
                    <div key={item.label} className="mb-5 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className={`h-3 w-3 rounded-full ${item.color}`} />
                        <span className="text-sm text-slate-600">{item.label}</span>
                      </div>
                      <span className="text-sm font-bold text-slate-900">{item.value}</span>
                    </div>
                  ))}
                  <div className="mt-7 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
                    <div>
                      <p className="text-xs text-slate-500">Departments</p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">{stats.departmentCount}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Employees</p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">{stats.employeeCount}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* DECISIONS */}
            <section>
              <SectionTitle title="Executive Decisions & Attention" description="Items requiring attention and visibility at executive level." />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <Clock className="text-amber-700" size={22} />
                  <p className="mt-4 text-3xl font-bold text-amber-950">{stats.pendingDisposals}</p>
                  <p className="mt-1 text-sm font-semibold text-amber-900">Final Disposal Approvals</p>
                  <a href="/disposal/final-approval" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline">Review requests <ArrowUpRight size={14} /></a>
                </div>
                <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
                  <Activity className="text-blue-700" size={22} />
                  <p className="mt-4 text-3xl font-bold text-blue-950">{stats.pendingMaintenance}</p>
                  <p className="mt-1 text-sm font-semibold text-blue-900">Maintenance Activities</p>
                  <p className="mt-4 text-xs text-blue-700">Current maintenance workflow count</p>
                </div>
                <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5">
                  <ClipboardCheck className="text-violet-700" size={22} />
                  <p className="mt-4 text-3xl font-bold text-violet-950">{stats.pendingMovements}</p>
                  <p className="mt-1 text-sm font-semibold text-violet-900">Pending Asset Movements</p>
                  <p className="mt-4 text-xs text-violet-700">Movement requests awaiting review</p>
                </div>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
                  <Building2 className="text-emerald-700" size={22} />
                  <p className="mt-4 text-3xl font-bold text-emerald-950">{stats.departmentCount}</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-900">Company Departments</p>
                  <p className="mt-4 text-xs text-emerald-700">Departments in the organization</p>
                </div>
              </div>
            </section>

            {/* DISPOSAL REQUESTS */}
            <section>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Disposal Requests Awaiting MD Decision</h2>
                  <p className="mt-1 text-sm text-slate-500">Requests approved by Head Custodians and awaiting final decision.</p>
                </div>
                <a href="/disposal/final-approval" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800">
                  Open approval centre <ArrowUpRight size={15} />
                </a>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {data.disposalRequests.length === 0 ? (
                  <div className="p-10 text-center">
                    <CheckCircle2 className="mx-auto text-emerald-500" size={34} />
                    <p className="mt-3 font-semibold text-slate-800">No pending final disposal decisions</p>
                    <p className="mt-1 text-sm text-slate-500">There are currently no Head Custodian-approved requests awaiting your decision.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-4">Asset</th>
                          <th className="px-5 py-4">Reason</th>
                          <th className="px-5 py-4">Submitted By</th>
                          <th className="px-5 py-4">Reviewed By</th>
                          <th className="px-5 py-4">Date</th>
                          <th className="px-5 py-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.disposalRequests.map((request) => (
                          <tr key={request.id}>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-900">{request.asset?.name || "Unknown asset"}</p>
                              <p className="mt-1 text-xs text-slate-500">{request.asset?.assetCode || "-"}</p>
                            </td>
                            <td className="max-w-xs px-5 py-4 text-slate-600">{request.reason}</td>
                            <td className="px-5 py-4 text-slate-600">{request.submittedBy?.fullName || "-"}</td>
                            <td className="px-5 py-4 text-slate-600">{request.reviewedBy?.fullName || "-"}</td>
                            <td className="whitespace-nowrap px-5 py-4 text-slate-600">{dateFormat(request.submittedAt)}</td>
                            <td className="px-5 py-4">
                              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Awaiting MD</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* RECENT ASSETS */}
            <section>
              <SectionTitle title="Recently Registered Assets" description="Latest assets added to the company asset register." />
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {data.recentAssets.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No registered assets found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-4">Asset</th>
                          <th className="px-5 py-4">Category</th>
                          <th className="px-5 py-4">Department</th>
                          <th className="px-5 py-4">Purchase Price</th>
                          <th className="px-5 py-4">Status</th>
                          <th className="px-5 py-4">Date Added</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentAssets.map((asset) => (
                          <tr key={asset.id}>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-900">{asset.name}</p>
                              <p className="mt-1 text-xs text-slate-500">{asset.assetCode}</p>
                            </td>
                            <td className="px-5 py-4 text-slate-600">{asset.category?.name || "-"}</td>
                            <td className="px-5 py-4 text-slate-600">{asset.department?.name || "-"}</td>
                            <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-800">
                              {asset.purchasePrice === null ? "Not recorded" : money(asset.purchasePrice, asset.currency)}
                            </td>
                            <td className="px-5 py-4">
                              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{asset.status.replaceAll("_", " ")}</span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-4 text-slate-500">{dateFormat(asset.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* AUDIT */}
            <section id="audit">
              <SectionTitle title="Recent System Activity" description="Recent recorded activities across the asset management system." />
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                {data.recentActivities.length === 0 ? (
                  <p className="text-sm text-slate-500">No recent audit activities found.</p>
                ) : (
                  <div className="space-y-6">
                    {data.recentActivities.map((activity, index) => (
                      <div key={activity.id} className="flex gap-4">
                        <div className="flex flex-col items-center">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700"><FileText size={17} /></div>
                          {index !== data.recentActivities.length - 1 && <div className="mt-2 h-full min-h-5 w-px bg-slate-200" />}
                        </div>
                        <div className="min-w-0 flex-1 pb-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{activity.action.replaceAll("_", " ")}</p>
                            <span className="text-xs text-slate-400">{shortDate(activity.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-sm leading-6 text-slate-600">{activity.description}</p>
                          <p className="mt-2 text-xs text-slate-400">
                            Performed by: {activity.performedByUser?.fullName || activity.performedBy || "System"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
              KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
              <span className="mx-2">|</span>
              KLICL CAMS Executive Portal
              <p className="mt-1">Ngozi Zetu, Bidhaa Zetu.</p>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
