import { useEffect, useRef, useState } from "react";

import { fetchTopSelling } from "../../services/reportService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export default function ReportsPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [query, setQuery] = useState({ startDate: "", endDate: "" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const seededRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchTopSelling(query)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        setData(payload);
        if (!seededRef.current) {
          seededRef.current = true;
          setStartDate(payload.start_date);
          setEndDate(payload.end_date);
        }
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setData(null);
        const fields = getFieldErrors(requestError);
        setError(
          firstFieldError(fields, "end_date") ||
            firstFieldError(fields, "start_date") ||
            getApiErrorMessage(requestError, "Unable to load the report.")
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, reloadToken]);

  const applyRange = (event) => {
    event.preventDefault();
    const nextStart = startDate.trim();
    const nextEnd = endDate.trim();
    if (nextStart && nextEnd && nextEnd < nextStart) {
      setValidationError("End date must be on or after the start date.");
      return;
    }
    setValidationError("");
    setLoading(true);
    setError("");
    setQuery({ startDate: nextStart, endDate: nextEnd });
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const results = data?.results ?? [];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Top-selling books</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Paid orders only; Cancelled, Returned and Refund orders are excluded. The top five books
          are shown for the selected range.
        </p>
      </div>

      <form
        onSubmit={applyRange}
        className="flex max-w-2xl flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="w-44">
          <label htmlFor="report-start" className="block text-sm font-medium text-slate-700">
            Start date
          </label>
          <input
            id="report-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <div className="w-44">
          <label htmlFor="report-end" className="block text-sm font-medium text-slate-700">
            End date
          </label>
          <input
            id="report-end"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Apply
        </button>
      </form>

      {validationError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {validationError}
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-slate-500">Loading report…</p>
      ) : (
        !error &&
        data && (
          <>
            <p className="text-sm text-slate-600">
              Paid sales from {data.start_date} to {data.end_date} (UTC).
            </p>

            {results.length === 0 ? (
              <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
                No paid sales in this range.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Book
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Author
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Units sold
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {results.map((row) => (
                      <tr key={row.book_id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {row.cover_image && (
                              <img
                                src={row.cover_image}
                                alt={`${row.book_title} cover`}
                                className="h-12 w-9 rounded object-cover"
                              />
                            )}
                            <span className="font-medium text-slate-900">{row.book_title}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.author}</td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {row.units_sold}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
