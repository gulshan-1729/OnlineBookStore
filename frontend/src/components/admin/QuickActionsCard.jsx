import { Link } from "react-router-dom";

const ACTIONS = [
  {
    to: "/admin/books",
    label: "Add book",
    description: "Open the catalog to create a new title.",
  },
  {
    to: "/admin/genres",
    label: "Add genre",
    description: "Organize the catalog with a new genre.",
  },
  {
    to: "/admin/orders",
    label: "Manage orders",
    description: "Review payments, statuses and customer orders.",
  },
];

export default function QuickActionsCard() {
  return (
    <section
      aria-labelledby="quick-actions-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 id="quick-actions-heading" className="text-lg font-semibold text-slate-900">
        Quick actions
      </h2>
      <p className="mt-1 text-sm text-slate-600">Jump to common admin tasks.</p>

      <div className="mt-5 space-y-3">
        {ACTIONS.map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="group flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 transition hover:border-brand-300 hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            <span>
              <span className="block text-sm font-semibold text-slate-900">{action.label}</span>
              <span className="mt-1 block text-xs text-slate-500">{action.description}</span>
            </span>
            <span
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition group-hover:bg-brand-600 group-hover:text-white"
              aria-hidden="true"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <path
                  d="M4 10h12M11 5l5 5-5 5"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
