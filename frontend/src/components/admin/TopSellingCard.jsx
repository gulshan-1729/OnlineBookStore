import BookCover from "../store/BookCover";

export default function TopSellingCard({ report, loading, error, onRetry }) {
  const results = report?.results ?? [];

  return (
    <section
      aria-labelledby="top-selling-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 id="top-selling-heading" className="text-lg font-semibold text-slate-900">
        Top-selling books
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {report
          ? `Paid sales from ${report.start_date} to ${report.end_date}.`
          : "Ranked by units sold in the selected period."}
      </p>

      {loading ? (
        <div role="status" className="mt-5 space-y-3">
          <span className="sr-only">Loading top-selling books…</span>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex animate-pulse items-center gap-3" aria-hidden="true">
              <div className="h-12 w-8 rounded bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="mt-5 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={onRetry}
            aria-label="Retry top-selling books"
            className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
          >
            Retry
          </button>
        </div>
      ) : results.length === 0 ? (
        <p className="mt-5 rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No paid sales in this period.
        </p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-3">
                  Book
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Units
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((row) => (
                <tr key={row.book_id}>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 shrink-0">
                        <BookCover cover_image={row.cover_image} title={row.book_title} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{row.book_title}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{row.author}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-slate-900">
                    {row.units_sold}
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
