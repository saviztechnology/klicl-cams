
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type FinancialAsset = {
  id: string;
  assetCode: string;
  name: string;
  currency: string;
  purchasePrice: number | null;
  category: {
    id: string;
    name: string;
    code: string;
  } | null;
  financial: {
    accumulatedDepreciation: number;
    bookValue: number | null;
    depreciationStatus:
      | "DISPOSED"
      | "MISSING_SETTINGS"
      | "NOT_STARTED"
      | "IN_PROGRESS"
      | "FULLY_DEPRECIATED";
  };
};

type CategorySummary = {
  id: string;
  name: string;
  code: string;
  totalAssets: number;
  missingSettings: number;
  notStarted: number;
  inProgress: number;
  fullyDepreciated: number;
  disposed: number;
  currencies: Record<
    string,
    {
      purchaseValue: number;
      accumulatedDepreciation: number;
      bookValue: number;
    }
  >;
};

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export default function CategoryAnalysisPage() {
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategorySummary | null>(null);

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/finance/assets", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load financial assets.");
      }

      setAssets(data.assets ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load assets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const categories = useMemo(() => {
    const map = new Map<string, CategorySummary>();

    for (const asset of assets) {
      const id = asset.category?.id ?? "UNCATEGORIZED";
      const name = asset.category?.name ?? "Uncategorized";
      const code = asset.category?.code ?? "N/A";

      if (!map.has(id)) {
        map.set(id, {
          id,
          name,
          code,
          totalAssets: 0,
          missingSettings: 0,
          notStarted: 0,
          inProgress: 0,
          fullyDepreciated: 0,
          disposed: 0,
          currencies: {},
        });
      }

      const category = map.get(id)!;
      category.totalAssets += 1;

      switch (asset.financial.depreciationStatus) {
        case "MISSING_SETTINGS":
          category.missingSettings += 1;
          break;
        case "NOT_STARTED":
          category.notStarted += 1;
          break;
        case "IN_PROGRESS":
          category.inProgress += 1;
          break;
        case "FULLY_DEPRECIATED":
          category.fullyDepreciated += 1;
          break;
        case "DISPOSED":
          category.disposed += 1;
          break;
      }

      const currency = asset.currency || "TZS";

      if (!category.currencies[currency]) {
        category.currencies[currency] = {
          purchaseValue: 0,
          accumulatedDepreciation: 0,
          bookValue: 0,
        };
      }

      const financial = category.currencies[currency];

      financial.purchaseValue += Number(asset.purchasePrice ?? 0);
      financial.accumulatedDepreciation += Number(
        asset.financial.accumulatedDepreciation ?? 0
      );
      financial.bookValue += Number(
        asset.financial.bookValue ?? asset.purchasePrice ?? 0
      );
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [assets]);

  const filteredCategories = categories.filter((category) => {
    const term = search.toLowerCase().trim();

    return (
      !term ||
      category.name.toLowerCase().includes(term) ||
      category.code.toLowerCase().includes(term)
    );
  });

  const totalAssets = assets.length;
  const totalCategories = categories.length;

  const currencyTotals = useMemo(() => {
    const totals: Record<
      string,
      {
        purchaseValue: number;
        accumulatedDepreciation: number;
        bookValue: number;
      }
    > = {};

    for (const category of categories) {
      for (const [currency, values] of Object.entries(
        category.currencies
      )) {
        if (!totals[currency]) {
          totals[currency] = {
            purchaseValue: 0,
            accumulatedDepreciation: 0,
            bookValue: 0,
          };
        }

        totals[currency].purchaseValue += values.purchaseValue;
        totals[currency].accumulatedDepreciation +=
          values.accumulatedDepreciation;
        totals[currency].bookValue += values.bookValue;
      }
    }

    return totals;
  }, [categories]);

  return (
    <main className="min-h-screen bg-[#f5f1eb] p-4 text-[#241812] md:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8a5a35]">
              Finance Management
            </p>

            <h1 className="mt-2 text-2xl font-bold md:text-3xl">
              Category Analysis
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Financial performance and depreciation analysis by asset
              category.
            </p>
          </div>

          <button
            onClick={loadAssets}
            disabled={loading}
            className="border border-[#8a5a35] px-5 py-3 text-sm font-semibold text-[#8a5a35] hover:bg-[#8a5a35] hover:text-white disabled:opacity-50"
          >
            Refresh Data
          </button>
        </header>

        {error && (
          <div className="border border-red-300 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Total Categories</p>
            <p className="mt-2 text-3xl font-bold">{totalCategories}</p>
          </div>

          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Total Assets</p>
            <p className="mt-2 text-3xl font-bold">{totalAssets}</p>
          </div>

          <div className="border border-[#e3d8cb] bg-white p-5">
            <p className="text-sm text-gray-500">Uncategorized Assets</p>
            <p className="mt-2 text-3xl font-bold">
              {assets.filter((asset) => !asset.category).length}
            </p>
          </div>
        </section>

        <section className="border border-[#e3d8cb] bg-white p-5">
          <h2 className="text-lg font-bold">Financial Values by Currency</h2>

          <p className="mt-1 text-sm text-gray-500">
            Different currencies are displayed separately and are not
            combined.
          </p>

          {Object.keys(currencyTotals).length === 0 ? (
            <p className="mt-5 text-sm text-gray-500">
              No financial values available.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Object.entries(currencyTotals).map(([currency, values]) => (
                <div
                  key={currency}
                  className="border border-gray-200 p-4"
                >
                  <p className="font-bold text-[#8a5a35]">{currency}</p>

                  <div className="mt-4 space-y-3">
                    <div>
                      <p className="text-xs text-gray-500">Purchase Value</p>
                      <p className="font-semibold">
                        {money(values.purchaseValue, currency)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Accumulated Depreciation
                      </p>
                      <p className="font-semibold">
                        {money(values.accumulatedDepreciation, currency)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Net Book Value</p>
                      <p className="text-lg font-bold">
                        {money(values.bookValue, currency)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="border border-[#e3d8cb] bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 md:flex-row md:items-center">
            <div>
              <h2 className="text-lg font-bold">Category Breakdown</h2>
              <p className="mt-1 text-sm text-gray-500">
                Select a category to inspect its financial details.
              </p>
            </div>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search category..."
              className="border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#8a5a35]"
            />
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Loading category analysis...
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">
              No categories or assets found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8f5f1] text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Assets</th>
                    <th className="px-5 py-4">Missing Settings</th>
                    <th className="px-5 py-4">Not Started</th>
                    <th className="px-5 py-4">In Progress</th>
                    <th className="px-5 py-4">Fully Depreciated</th>
                    <th className="px-5 py-4">Disposed</th>
                    <th className="px-5 py-4">Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredCategories.map((category) => (
                    <tr
                      key={category.id}
                      className="border-t border-gray-100 hover:bg-[#fcfaf8]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold">{category.name}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          {category.code}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-bold">
                        {category.totalAssets}
                      </td>

                      <td className="px-5 py-4">
                        {category.missingSettings}
                      </td>

                      <td className="px-5 py-4">
                        {category.notStarted}
                      </td>

                      <td className="px-5 py-4">
                        {category.inProgress}
                      </td>

                      <td className="px-5 py-4">
                        {category.fullyDepreciated}
                      </td>

                      <td className="px-5 py-4">{category.disposed}</td>

                      <td className="px-5 py-4">
                        <button
                          onClick={() => setSelectedCategory(category)}
                          className="font-semibold text-[#8a5a35] hover:underline"
                        >
                          View Analysis
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedCategory && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setSelectedCategory(null)}
          >
            <div
              className="max-h-[85vh] w-full max-w-3xl overflow-y-auto bg-white p-6"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8a5a35]">
                    Category Analysis
                  </p>
                  <h2 className="mt-2 text-xl font-bold">
                    {selectedCategory.name}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Code: {selectedCategory.code}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedCategory(null)}
                  className="text-2xl text-gray-500 hover:text-black"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Total Assets", selectedCategory.totalAssets],
                  ["Missing Settings", selectedCategory.missingSettings],
                  ["Not Started", selectedCategory.notStarted],
                  ["In Progress", selectedCategory.inProgress],
                  ["Fully Depreciated", selectedCategory.fullyDepreciated],
                  ["Disposed", selectedCategory.disposed],
                ].map(([label, value]) => (
                  <div key={label} className="bg-gray-50 p-4">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className="mt-2 text-2xl font-bold">{value}</p>
                  </div>
                ))}
              </div>

              <h3 className="mt-7 font-bold">
                Financial Position by Currency
              </h3>

              <div className="mt-3 space-y-4">
                {Object.entries(selectedCategory.currencies).map(
                  ([currency, values]) => (
                    <div
                      key={currency}
                      className="border border-gray-200 p-4"
                    >
                      <p className="font-bold text-[#8a5a35]">{currency}</p>

                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-gray-500">
                            Purchase Value
                          </p>
                          <p className="mt-1 font-semibold">
                            {money(values.purchaseValue, currency)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">
                            Accumulated Depreciation
                          </p>
                          <p className="mt-1 font-semibold">
                            {money(
                              values.accumulatedDepreciation,
                              currency
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">NBV</p>
                          <p className="mt-1 font-bold">
                            {money(values.bookValue, currency)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>

              <button
                onClick={() => setSelectedCategory(null)}
                className="mt-6 bg-[#8a5a35] px-6 py-3 text-sm font-bold text-white hover:bg-[#704629]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
