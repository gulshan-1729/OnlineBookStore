import { useEffect, useState } from "react";

import DashboardSkeleton from "../../components/admin/DashboardSkeleton";
import InventoryAlertsCard from "../../components/admin/InventoryAlertsCard";
import KpiCard from "../../components/admin/KpiCard";
import QuickActionsCard from "../../components/admin/QuickActionsCard";
import RecentOrdersCard from "../../components/admin/RecentOrdersCard";
import SalesOverviewCard from "../../components/admin/SalesOverviewCard";
import TopSellingCard from "../../components/admin/TopSellingCard";
import { fetchDashboard } from "../../services/dashboardService";
import { fetchTopSelling } from "../../services/reportService";
import { getApiErrorMessage } from "../../utils/apiError";
import { formatINR } from "../../utils/format";

const retryButtonClass =
  "mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2";

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [topSelling, setTopSelling] = useState(null);
  const [topSellingLoading, setTopSellingLoading] = useState(false);
  const [topSellingError, setTopSellingError] = useState("");
  const [topSellingReloadToken, setTopSellingReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetchDashboard()
      .then((payload) => {
        if (!cancelled) {
          setData(payload);
          setTopSelling(null);
          setTopSellingError("");
          setTopSellingLoading(true);
        }
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setData(null);
        setTopSelling(null);
        setTopSellingLoading(false);
        setTopSellingError("");
        setError(getApiErrorMessage(requestError, "Unable to load the dashboard."));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  useEffect(() => {
    if (!data) {
      return undefined;
    }

    let cancelled = false;

    fetchTopSelling({
      startDate: data.start_date,
      endDate: data.end_date,
    })
      .then((report) => {
        if (!cancelled) {
          setTopSelling(report);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setTopSelling(null);
          setTopSellingError(
            getApiErrorMessage(requestError, "Unable to load top-selling books.")
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTopSellingLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [data, topSellingReloadToken]);

  const retryDashboard = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const retryTopSelling = () => {
    setTopSellingLoading(true);
    setTopSellingError("");
    setTopSellingReloadToken((token) => token + 1);
  };

  const topSellingBusy =
    Boolean(data) && (topSellingLoading || (!topSelling && !topSellingError));

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Admin dashboard</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Catalog health, paid sales and recent customer activity at a glance.
        </p>
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{error}</p>
          <button type="button" onClick={retryDashboard} className={retryButtonClass}>
            Retry
          </button>
        </div>
      ) : (
        data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label="Active books"
                value={data.stats.total_books}
                hint="Active in the storefront catalog"
                accent="brand"
              />
              <KpiCard
                label="Genres"
                value={data.stats.total_genres}
                hint="All catalog genres"
                accent="sky"
              />
              <KpiCard
                label="Total orders"
                value={data.stats.total_orders}
                hint="All orders, including unpaid"
                accent="violet"
              />
              <KpiCard
                label="Lifetime paid revenue"
                value={formatINR(data.stats.paid_revenue)}
                hint="Paid orders excluding cancelled, returned and refunded"
                accent="emerald"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <SalesOverviewCard
                  points={data.sales_overview}
                  startDate={data.start_date}
                  endDate={data.end_date}
                />
              </div>
              <QuickActionsCard />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <RecentOrdersCard orders={data.recent_orders} />
              </div>
              <TopSellingCard
                report={topSelling}
                loading={topSellingBusy}
                error={topSellingError}
                onRetry={retryTopSelling}
              />
            </div>

            <InventoryAlertsCard alerts={data.inventory_alerts} />
          </>
        )
      )}
    </section>
  );
}
