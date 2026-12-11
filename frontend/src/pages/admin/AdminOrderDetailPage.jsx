import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useToast } from "../../context/ToastContext";
import {
  fetchAdminOrder,
  fetchAdminOrderStatuses,
  updateAdminOrderPayment,
  updateAdminOrderStatus,
} from "../../services/adminOrderService";
import { paymentMethodLabel } from "../../services/checkoutService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";
import { formatDate, formatINR } from "../../utils/format";
import { nextOrderStatusCodes } from "../../utils/orderTransitions";

const backLinkClass =
  "inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800";
const panelClass = "rounded-xl border border-slate-200 bg-white p-6 shadow-sm";
const secondaryButtonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

function paymentBadgeClass(isPaid) {
  return isPaid
    ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
    : "inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800";
}

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const isValidId = typeof id === "string" && /^\d+$/.test(id) && Number(id) > 0;

  const [result, setResult] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${id}:${reloadToken}`;
  const loading = isValidId && (!result || result.key !== requestKey);

  const [statuses, setStatuses] = useState([]);
  const [statusesError, setStatusesError] = useState("");
  const [statusesReloadToken, setStatusesReloadToken] = useState(0);

  const [pendingStatus, setPendingStatus] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const statusSubmittingRef = useRef(false);

  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [updatingPayment, setUpdatingPayment] = useState(false);
  const paymentSubmittingRef = useRef(false);

  useEffect(() => {
    if (!isValidId) {
      return undefined;
    }
    let cancelled = false;
    fetchAdminOrder(id)
      .then((data) => {
        if (!cancelled) {
          setResult({ key: requestKey, order: data, error: null });
        }
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        const responseStatus = requestError?.response?.status;
        setResult({
          key: requestKey,
          order: null,
          error:
            responseStatus === 404
              ? { type: "notFound" }
              : {
                  type: "error",
                  message:
                    responseStatus === 401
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
  }, [id, isValidId, requestKey]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminOrderStatuses()
      .then((data) => {
        if (!cancelled) {
          setStatuses(Array.isArray(data) ? data : []);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setStatusesError(
            getApiErrorMessage(requestError, "Unable to load order statuses.")
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [statusesReloadToken]);

  const retry = () => {
    setReloadToken((token) => token + 1);
  };

  const retryStatuses = () => {
    setStatusesError("");
    setStatusesReloadToken((token) => token + 1);
  };

  const statusName = (code) => statuses.find((entry) => entry.code === code)?.name || code;

  const applyUpdatedOrder = (updated) => {
    setResult((current) => (current ? { ...current, order: updated } : current));
  };

  const confirmStatus = async () => {
    if (!pendingStatus || statusSubmittingRef.current) {
      return;
    }
    statusSubmittingRef.current = true;
    setUpdatingStatus(true);
    setStatusError("");
    try {
      const updated = await updateAdminOrderStatus(
        result.order.id,
        pendingStatus.code
      );
      applyUpdatedOrder(updated);
      setPendingStatus(null);
      showToast("Order status updated.", "success");
    } catch (requestError) {
      if (requestError?.response?.status === 409) {
        const allowed = requestError.response?.data?.fields?.allowed;
        const labels =
          Array.isArray(allowed) && allowed.length
            ? allowed.map((code) => statusName(code)).join(", ")
            : "";
        setStatusError(
          labels
            ? `The server rejected this transition because it is no longer valid. Allowed next statuses: ${labels}.`
            : "The server rejected this transition because it is no longer valid. No further status changes are allowed from the current status."
        );
        setPendingStatus(null);
        retry();
      } else {
        const fieldMessage = firstFieldError(getFieldErrors(requestError), "status");
        setStatusError(
          fieldMessage ||
            getApiErrorMessage(requestError, "Unable to update the order status.")
        );
      }
    } finally {
      statusSubmittingRef.current = false;
      setUpdatingStatus(false);
    }
  };

  const confirmPayment = async () => {
    if (paymentSubmittingRef.current) {
      return;
    }
    paymentSubmittingRef.current = true;
    setUpdatingPayment(true);
    setPaymentError("");
    try {
      const updated = await updateAdminOrderPayment(result.order.id, true);
      applyUpdatedOrder(updated);
      setShowPaymentConfirm(false);
      showToast("Payment status updated.", "success");
    } catch (requestError) {
      const fieldMessage = firstFieldError(getFieldErrors(requestError), "is_paid");
      setPaymentError(
        fieldMessage ||
          getApiErrorMessage(requestError, "Unable to update the payment status.")
      );
    } finally {
      paymentSubmittingRef.current = false;
      setUpdatingPayment(false);
    }
  };

  const backLink = (
    <Link to="/admin/orders" className={backLinkClass}>
      <span aria-hidden="true">←</span> Back to Orders
    </Link>
  );

  if (!isValidId || (!loading && result?.error?.type === "notFound")) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className={`${panelClass} text-center`}>
          <h1 className="text-2xl font-semibold text-slate-900">Order not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This order does not exist, or the link is incorrect.
          </p>
          <Link
            to="/admin/orders"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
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
        <div className={panelClass} aria-busy="true">
          <h1 className="sr-only">Order details</h1>
          <p role="status" className="text-sm text-slate-500">Loading order…</p>
        </div>
      </section>
    );
  }

  if (result.error) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className={panelClass}>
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
  const allowedCodes = nextOrderStatusCodes(order.status?.code);
  const totalQuantity = items.reduce(
    (total, item) => total + (Number(item.quantity) || 0),
    0
  );
  const statusIsPaid = Boolean(order.is_paid);

  return (
    <section className="space-y-6">
      {backLink}

      <div className={panelClass}>
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
          Admin order detail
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
            <dd className="mt-0.5">
              <span className={paymentBadgeClass(statusIsPaid)}>
                {statusIsPaid ? "Paid" : "Unpaid"}
              </span>
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <div className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Items</h2>
            {items.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No line items.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-3 py-2">
                        Book
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        Qty
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        Unit price
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        Line total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item.book_id}>
                        <td className="px-3 py-3">
                          <p className="font-medium text-slate-900">{item.book_title}</p>
                          <p className="text-slate-600">{item.book_author}</p>
                        </td>
                        <td className="px-3 py-3 text-right text-slate-700">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-700">
                          {formatINR(item.unit_price)}
                        </td>
                        <td className="px-3 py-3 text-right font-medium text-slate-900">
                          {formatINR(item.line_total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Customer details</h2>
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

        <div className="space-y-6">
          <aside aria-label="Order totals" className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Order total</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">
                  Subtotal ({totalQuantity} {totalQuantity === 1 ? "unit" : "units"})
                </dt>
                <dd className="font-medium text-slate-900">{formatINR(order.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <dt className="font-semibold text-slate-900">Total</dt>
                <dd className="text-lg font-semibold text-slate-900">
                  {formatINR(order.subtotal)}
                </dd>
              </div>
            </dl>
          </aside>

          <div className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Order status</h2>
            <p className="mt-1 text-sm text-slate-600">
              Current status:{" "}
              <span className="font-medium text-slate-900">
                {order.status?.name || "Unknown"}
              </span>
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Stock restocking for eligible statuses is applied automatically by the server.
            </p>

            {statusesError && (
              <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                {statusesError}{" "}
                <button type="button" onClick={retryStatuses} className="font-medium underline">
                  Retry
                </button>
              </p>
            )}

            {allowedCodes.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">
                No further status changes are allowed from this status.
              </p>
            ) : (
              <div className="mt-3">
                <p className="text-sm font-medium text-slate-700">Allowed next statuses</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {allowedCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setStatusError("");
                        setPendingStatus({ code, name: statusName(code) });
                      }}
                      disabled={updatingStatus}
                      className={secondaryButtonClass}
                    >
                      {statusName(code)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pendingStatus && (
              <div className="mt-3 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>
                  Change the status from {order.status?.name || "Unknown"} to{" "}
                  {pendingStatus.name}? Stock restocking, where required, is handled
                  automatically by the server.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={confirmStatus}
                    disabled={updatingStatus}
                    className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {updatingStatus ? "Updating…" : "Confirm status change"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingStatus(null)}
                    disabled={updatingStatus}
                    className={secondaryButtonClass}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {statusError && (
              <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {statusError}
              </p>
            )}
          </div>

          <div className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Payment</h2>
            <p className="mt-1 text-sm text-slate-600">
              Current status:{" "}
              <span className={paymentBadgeClass(statusIsPaid)}>
                {statusIsPaid ? "Paid" : "Unpaid"}
              </span>
            </p>
            {order.paid_at && (
              <p className="mt-1 text-xs text-slate-500">
                Marked paid on {formatDate(order.paid_at)}.
              </p>
            )}

            {!statusIsPaid && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentError("");
                    setShowPaymentConfirm(true);
                  }}
                  disabled={updatingPayment}
                  className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  Mark as paid
                </button>
              </div>
            )}

            {showPaymentConfirm && (
              <div className="mt-3 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>
                  Mark this order as paid? This records the payment flag; no payment
                  gateway is contacted.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={confirmPayment}
                    disabled={updatingPayment}
                    className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {updatingPayment ? "Updating…" : "Confirm payment"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPaymentConfirm(false)}
                    disabled={updatingPayment}
                    className={secondaryButtonClass}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {paymentError && (
              <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {paymentError}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
