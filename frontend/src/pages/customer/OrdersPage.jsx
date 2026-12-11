import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import Pagination from "../../components/store/Pagination";
import { paymentMethodLabel } from "../../services/checkoutService";
import { fetchOrders } from "../../services/orderService";
import { getApiErrorMessage } from "../../utils/apiError";
import { formatDate, formatINR } from "../../utils/format";

const PAGE_SIZE = 12;
const panelClass = "rounded-xl border border-slate-200 bg-white p-6 shadow-sm";
const retryButtonClass =
  "mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700";

function parsePage(rawPage) {
  const page = Number.parseInt(rawPage ?? "", 10);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export default function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get("page"));

  const [result, setResult] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${page}:${reloadToken}`;
  const loading = !result || result.key !== requestKey;

  const inFlightRef = useRef(new Map());
  const requestOnce = useCallback((key, request) => {
    const inFlight = inFlightRef.current;
    if (inFlight.has(key)) {
      return inFlight.get(key);
    }
    const promise = request();
    inFlight.set(key, promise);
    const clear = () => inFlight.delete(key);
    promise.then(clear, clear);
    return promise;
  }, []);

  useEffect(() => {
    let cancelled = false;
    requestOnce(`orders:${requestKey}`, () => fetchOrders({ page, page_size: PAGE_SIZE }))
      .then((data) => {
        if (cancelled) {
          return;
        }
        setResult({
          key: requestKey,
          orders: Array.isArray(data?.results) ? data.results : [],
          count: Number(data?.count) || 0,
          error: "",
        });
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        // The API returns 404 for page numbers past the final page.
        if (requestError?.response?.status === 404 && page > 1) {
          setSearchParams({}, { replace: true });
          return;
        }
        setResult({
          key: requestKey,
          orders: [],
          count: 0,
          error: getApiErrorMessage(
            requestError,
            "Unable to load your orders. Please try again."
          ),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [page, requestKey, requestOnce, setSearchParams]);

  const retry = () => {
    setReloadToken((token) => token + 1);
  };

  const handlePageChange = (nextPage) => {
    setSearchParams(nextPage <= 1 ? {} : { page: String(nextPage) });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">My Orders</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your orders are listed newest first.
          </p>
        </div>
        <Link
          to="/catalog"
          className="text-sm font-medium text-brand-700 hover:text-brand-800"
        >
          Continue Shopping
        </Link>
      </div>

      {loading && (
        <div className={panelClass} aria-busy="true">
          <p role="status" className="text-sm text-slate-500">
            Loading your orders…
          </p>
        </div>
      )}

      {!loading && result.error && (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{result.error}</p>
          <button type="button" onClick={retry} className={retryButtonClass}>
            Retry
          </button>
        </div>
      )}

      {!loading && !result.error && result.count === 0 && (
        <div className={`${panelClass} text-center`}>
          <h2 className="text-lg font-semibold text-slate-900">
            You haven't placed any orders yet
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Your completed checkouts will appear here.
          </p>
          <Link
            to="/catalog"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Continue Shopping
          </Link>
        </div>
      )}

      {!loading && !result.error && result.orders.length > 0 && (
        <div className="space-y-4">
          <h2 className="sr-only">Order history</h2>
          <ul className="space-y-3">
            {result.orders.map((order) => {
              const units = Number(order.total_quantity ?? order.item_count ?? 0);
              return (
                <li key={order.id} className={panelClass}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/orders/${order.id}`}
                        className="font-mono text-base font-semibold text-brand-700 hover:text-brand-800"
                      >
                        {order.order_number}
                      </Link>
                      <p className="mt-1 text-sm text-slate-500">
                        Placed {formatDate(order.created_at)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {order.status?.name || "Unknown"}
                    </span>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-slate-500">Payment</dt>
                      <dd className="font-medium text-slate-900">
                        {paymentMethodLabel(order.payment_method)} ·{" "}
                        {order.is_paid ? "Paid" : "Unpaid"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Units</dt>
                      <dd className="font-medium text-slate-900">
                        {units} {units === 1 ? "unit" : "units"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Total</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatINR(order.subtotal)}
                      </dd>
                    </div>
                  </dl>
                  <Link
                    to={`/orders/${order.id}`}
                    className="mt-4 inline-block rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    View Details
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination
            currentPage={page}
            totalCount={result.count}
            pageSize={PAGE_SIZE}
            onPageChange={handlePageChange}
          />
        </div>
      )}
    </section>
  );
}
