import { Link } from "react-router-dom";

import { paymentMethodLabel } from "../../services/checkoutService";
import { formatDate, formatINR } from "../../utils/format";

const STATUS_CLASSES = {
  PENDING: "bg-amber-100 text-amber-800",
  SHIPPED: "bg-blue-100 text-blue-800",
  DELIVERED: "bg-green-100 text-green-800",
  CANCELLED: "bg-slate-200 text-slate-700",
  RETURNED: "bg-orange-100 text-orange-800",
  REFUND: "bg-red-100 text-red-800",
};

function statusBadgeClass(code) {
  return STATUS_CLASSES[code] ?? "bg-slate-100 text-slate-700";
}

export default function RecentOrdersCard({ orders = [] }) {
  return (
    <section
      aria-labelledby="recent-orders-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="recent-orders-heading" className="text-lg font-semibold text-slate-900">
            Recent orders
          </h2>
          <p className="mt-1 text-sm text-slate-600">The five most recently placed orders.</p>
        </div>
        <Link
          to="/admin/orders"
          className="rounded-md text-sm font-medium text-brand-700 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
        >
          View all orders
        </Link>
      </div>

      {orders.length === 0 ? (
        <p className="mt-5 rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No orders yet.
        </p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Customer
                </th>
                <th scope="col" className="px-4 py-3">
                  Order
                </th>
                <th scope="col" className="px-4 py-3">
                  Placed
                </th>
                <th scope="col" className="px-4 py-3">
                  Payment
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{order.customer_name || "—"}</p>
                    {order.customer_email && (
                      <p className="mt-0.5 text-xs text-slate-500">{order.customer_email}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="font-mono font-medium text-brand-700 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                    >
                      {order.order_number}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatDate(order.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="whitespace-nowrap text-slate-700">
                      {paymentMethodLabel(order.payment_method) || "—"}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        order.is_paid
                          ? "bg-green-100 text-green-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {order.is_paid ? "Paid" : "Unpaid"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                        order.status?.code
                      )}`}
                    >
                      {order.status?.name || "Unknown"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">
                    {formatINR(order.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
