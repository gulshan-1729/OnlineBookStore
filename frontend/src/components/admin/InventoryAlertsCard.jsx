import { Link } from "react-router-dom";

const GROUP_STYLES = {
  low: {
    dot: "bg-amber-500",
    count: "bg-amber-100 text-amber-800",
    quantity: "bg-amber-50 text-amber-800",
  },
  out: {
    dot: "bg-red-500",
    count: "bg-red-100 text-red-800",
    quantity: "bg-red-50 text-red-800",
  },
};

function StockGroup({ title, description, items, tone }) {
  const styles = GROUP_STYLES[tone];

  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className={`h-2.5 w-2.5 rounded-full ${styles.dot}`} aria-hidden="true" />
            {title}
          </h3>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${styles.count}`}
        >
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">None right now.</p>
      ) : (
        <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
          {items.map((book) => (
            <li
              key={book.book_id}
              className="flex items-start justify-between gap-3 rounded-md bg-slate-50 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{book.title}</p>
                <p className="truncate text-xs text-slate-500">{book.author}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${styles.quantity}`}
              >
                {book.quantity === 0 ? "0 in stock" : `${book.quantity} left`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function InventoryAlertsCard({ alerts }) {
  const lowStock = alerts?.low_stock ?? [];
  const outOfStock = alerts?.out_of_stock ?? [];
  const threshold = alerts?.threshold ?? 5;
  const totalAlerts = lowStock.length + outOfStock.length;

  return (
    <section
      aria-labelledby="inventory-alerts-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="inventory-alerts-heading" className="text-lg font-semibold text-slate-900">
            Inventory alerts
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Active books at or below {threshold} units, including titles with no stock.
          </p>
        </div>
        <Link
          to="/admin/inventory"
          className="rounded-md text-sm font-medium text-brand-700 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
        >
          Manage inventory
        </Link>
      </div>

      {totalAlerts === 0 ? (
        <p className="mt-5 rounded-lg bg-emerald-50 px-4 py-8 text-center text-sm text-emerald-800">
          All active books currently have stock above the low-stock threshold.
        </p>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <StockGroup
            title="Low stock"
            description="Between 1 and the alert threshold."
            items={lowStock}
            tone="low"
          />
          <StockGroup
            title="Out of stock"
            description="No copies available."
            items={outOfStock}
            tone="out"
          />
        </div>
      )}
    </section>
  );
}
