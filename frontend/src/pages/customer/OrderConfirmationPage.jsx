import { Link, useLocation } from "react-router-dom";

import { paymentMethodLabel } from "../../services/checkoutService";
import { formatDate, formatINR } from "../../utils/format";

export default function OrderConfirmationPage() {
  const { state } = useLocation();
  const order = state?.order;

  if (!order) {
    return (
      <section className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Order confirmation</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">No order to display</h2>
          <p className="mt-2 text-sm text-slate-600">
            We couldn't find the details of a recent order for this page.
          </p>
          <Link
            to="/catalog"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Continue Shopping
          </Link>
        </div>
      </section>
    );
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
          Order confirmed
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Thank you — your order has been placed.
        </h1>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Order number</dt>
            <dd className="font-mono font-semibold text-slate-900">{order.order_number}</dd>
          </div>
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
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium text-slate-900">
              {order.status?.name || "Pending"} ·{" "}
              {order.is_paid ? "Paid" : "Payment pending"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Items</h2>
          <ul className="mt-4 space-y-3">
            {items.map((item) => (
              <li
                key={`${item.book_id}-${item.book_title}`}
                className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="break-words font-medium text-slate-900">{item.book_title}</p>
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
          <Link
            to={`/orders/${order.id}`}
            className="mt-5 block rounded-md bg-brand-600 px-4 py-2 text-center text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            View Order Details
          </Link>
          <Link
            to="/catalog"
            className="mt-2 block rounded-md border border-slate-300 px-4 py-2 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Continue Shopping
          </Link>
        </aside>
      </div>
    </section>
  );
}
