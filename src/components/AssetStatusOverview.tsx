
"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  Boxes,
  CheckCircle2,
  UserCheck,
  Wrench,
  Trash2,
  AlertTriangle,
} from "lucide-react";

type AssetStats = {
  totalAssets: number;
  availableAssets: number;
  assignedAssets: number;
  maintenanceAssets: number;
  disposedAssets: number;
  lostAssets: number;
};

const statusItems = [
  {
    key: "availableAssets",
    label: "Available",
    color: "#2563eb",
    icon: CheckCircle2,
  },
  {
    key: "assignedAssets",
    label: "Assigned",
    color: "#0d9488",
    icon: UserCheck,
  },
  {
    key: "maintenanceAssets",
    label: "Maintenance",
    color: "#d97706",
    icon: Wrench,
  },
  {
    key: "disposedAssets",
    label: "Disposed",
    color: "#7c3aed",
    icon: Trash2,
  },
  {
    key: "lostAssets",
    label: "Lost",
    color: "#dc2626",
    icon: AlertTriangle,
  },
] as const;

export default function AssetStatusOverview() {
  const [stats, setStats] = useState<AssetStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadStatistics() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/dashboard", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load asset statistics.");
      }

      const result = await response.json();

      setStats({
        totalAssets: Number(result.stats?.totalAssets ?? 0),
        availableAssets: Number(result.stats?.availableAssets ?? 0),
        assignedAssets: Number(result.stats?.assignedAssets ?? 0),
        maintenanceAssets: Number(result.stats?.maintenanceAssets ?? 0),
        disposedAssets: Number(result.stats?.disposedAssets ?? 0),
        lostAssets: Number(result.stats?.lostAssets ?? 0),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load statistics."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStatistics();
  }, []);

  const chartData = statusItems.map((item) => ({
    status: item.label,
    assets: stats?.[item.key] ?? 0,
    color: item.color,
  }));

  const cards = [
    {
      title: "Total Assets",
      value: stats?.totalAssets ?? 0,
      color: "#2563eb",
      background: "#eff6ff",
      icon: Boxes,
    },
    {
      title: "Available",
      value: stats?.availableAssets ?? 0,
      color: "#2563eb",
      background: "#eff6ff",
      icon: CheckCircle2,
    },
    {
      title: "Assigned",
      value: stats?.assignedAssets ?? 0,
      color: "#0d9488",
      background: "#f0fdfa",
      icon: UserCheck,
    },
    {
      title: "Under Maintenance",
      value: stats?.maintenanceAssets ?? 0,
      color: "#d97706",
      background: "#fffbeb",
      icon: Wrench,
    },
    {
      title: "Disposed",
      value: stats?.disposedAssets ?? 0,
      color: "#7c3aed",
      background: "#f5f3ff",
      icon: Trash2,
    },
    {
      title: "Lost",
      value: stats?.lostAssets ?? 0,
      color: "#dc2626",
      background: "#fef2f2",
      icon: AlertTriangle,
    },
  ];

  return (
    <section className="mb-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#241812]">
            Asset Status Overview
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Current status of assets under your management
          </p>
        </div>

        <button
          onClick={loadStatistics}
          disabled={loading}
          className="border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Statistics"}
        </button>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h3 className="font-semibold text-gray-800">
            Assets by Status
          </h3>
          <p className="text-xs text-gray-500">
            Distribution of registered assets
          </p>
        </div>

        <div className="h-[300px] w-full">
          {loading && !stats ? (
            <div className="flex h-full items-center justify-center text-sm text-gray-500">
              Loading asset statistics...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 15, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e5e7eb"
                />
                <XAxis
                  dataKey="status"
                  tick={{ fontSize: 12, fill: "#6b7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: "#6b7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#f9fafb" }}
                  formatter={(value) => [
                    `${value ?? 0} assets`,
                    "Total",
                  ]}
                />
                <Bar
                  dataKey="assets"
                  name="Assets"
                  radius={[5, 5, 0, 0]}
                  barSize={48}
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`bar-${index}`}
                      fill={entry.color}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="border-l-4 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              style={{
                backgroundColor: card.background,
                borderLeftColor: card.color,
                borderTop: `1px solid ${card.color}30`,
                borderRight: `1px solid ${card.color}30`,
                borderBottom: `1px solid ${card.color}30`,
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">
                    {card.title}
                  </p>
                  <p className="mt-2 text-3xl font-bold text-gray-900">
                    {loading && !stats ? "..." : card.value.toLocaleString()}
                  </p>
                </div>

                <div
                  className="flex h-11 w-11 items-center justify-center"
                  style={{
                    backgroundColor: `${card.color}18`,
                    color: card.color,
                  }}
                >
                  <Icon size={22} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
