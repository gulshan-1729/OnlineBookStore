import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { paymentMethodLabel } from "../../services/checkoutService";
import { fetchOrderById } from "../../services/orderService";
import { getApiErrorMessage } from "../../utils/apiError";
import { formatDate, formatINR } from "../../utils/format";

const backLinkClass =
  "inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800";

export default function OrderDetailPage() {
  const { id } = useParams();
  const isValidId = typeof id === "string" && /^\d+$/.test(id) && Number(id) > 0;

  const [result, setResult] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${id}:${reloadToken}`;
  const loading = isValidId && (!result || result.key !== requestKey);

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
    if (!isValidId) {
      return undefined;
    }
    let cancelled = false;
    requestOnce(`order:${id}`, () => fetchOrderById(id))
      .then((data) => {
        if (!cancelled) {
          setResult({ key: requestKey, order: data, error: null });
        }
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        const status = requestError?.response?.status;
        setResult({
          key: requestKey,
          order: null,
          error:
            status === 404
              ? { type: "notFound" }
              : {
                  type: "error",
                  message:
                    status === 401
                      ? "Your session has expired. Please sign in again."
                      : getApiErrorMessage(
                          requestError,
                          "Unable to load this order. Please try again."
                        ),
                },
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isValidId, id, requestKey, requestOnce]);

  const retry = () => {
    setReloadToken((token) => token + 1);
  };

  const backLink = (
    <Link to="/orders" className={backLinkClass}>
      <span aria-hidden="true">←</span> Back to Orders
    </Link>
  );

  if (!isValidId || (!loading && result?.error?.type === "notFound")) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Order not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This order may belong to another account, or the link is incorrect.
          </p>
          <Link
            to="/orders"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Back to Orders
          </Link>
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="space-y-6">
        {backLink}
        <div
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          aria-busy="true"
        >
          <h1 className="sr-only">Order details</h1>
          <p role="status" className="text-sm text-slate-500">
            Loading order…
          </p>
        </div>
      </section>
    );
  }

  if (result.error) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Unable to load this order</h1>
          <div role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            <p>{result.error.message}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </section>
    );
  }

  const order = result.order;
  const items = Array.isArray(order.items) ? order.items : [];
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <section className="space-y-6">
      {backLink}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
          Order details
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-mono text-2xl font-semibold text-slate-900">
            {order.order_number}
          </h1>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {order.status?.name || "Unknown"}
          </span>
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Order date</dt>
            <dd className="font-medium text-slate-900">{formatDate(order.created_at)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Payment method</dt>
            <dd className="font-medium text-slate-900">
              {paymentMethodLabel(order.payment_method)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Payment status</dt>
            <dd className="font-medium text-slate-900">
              {order.is_paid ? "Paid" : "Unpaid"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Items</h2>
            <ul className="mt-4 space-y-3">
              {items.map((item) => (
                <li
                  key={`${item.book_id}-${item.book_title}`}
                  className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium text-slate-900">
                      {item.book_title}
                    </p>
                    <p className="text-sm text-slate-600">{item.book_author}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {item.quantity} × {formatINR(item.unit_price)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {formatINR(item.line_total)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Delivery details</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="text-slate-500">Recipient</dt>
                <dd className="font-medium text-slate-900">{order.customer_name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="font-medium text-slate-900">{order.customer_email}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-medium text-slate-900">{order.customer_phone}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Shipping address</dt>
                <dd className="whitespace-pre-line font-medium text-slate-900">
                  {order.shipping_address}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <aside
          aria-label="Order totals"
          className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">Total</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">
                Subtotal ({totalQuantity} {totalQuantity === 1 ? "unit" : "units"})
              </dt>
              <dd className="font-medium text-slate-900">{formatINR(order.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-900">Order total</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatINR(order.subtotal)}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            Prices and titles reflect the values at the time this order was placed.
          </p>
        </aside>
      </div>
    </section>
  );
}
