import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import BookGrid from "../../components/store/BookGrid";
import { fetchBooks } from "../../services/bookService";
import { getApiErrorMessage } from "../../utils/apiError";

const HOME_BOOK_COUNT = 8;

const primaryLinkClass =
  "inline-flex items-center rounded-md bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700";
const sectionLinkClass = "text-sm font-medium text-brand-700 hover:text-brand-600";
const cardShellClass = "rounded-xl border border-slate-200 bg-white p-4 shadow-sm";

function SkeletonGrid() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
    >
      {[0, 1, 2, 3].map((slot) => (
        <div key={slot} className={cardShellClass}>
          <div className="aspect-[2/3] w-full rounded-md bg-slate-100" />
          <div className="mt-3 h-4 w-2/3 rounded bg-slate-100" />
          <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
          <div className="mt-4 h-5 w-24 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function HomePage() {
  const [result, setResult] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `home:${reloadToken}`;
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
    requestOnce("home:books", () => fetchBooks({ page_size: HOME_BOOK_COUNT }))
      .then((data) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            books: Array.isArray(data.results) ? data.results : [],
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            books: [],
            error: getApiErrorMessage(
              requestError,
              "Unable to load books right now. Please try again."
            ),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey, requestOnce]);

  const retry = () => {
    setReloadToken((token) => token + 1);
  };

  return (
    <section className="space-y-10">
      <div className="rounded-2xl bg-gradient-to-br from-brand-50 via-white to-white p-8 shadow-sm ring-1 ring-brand-100">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">
          Online Book Store
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">Find your next read</h1>
        <p className="mt-3 max-w-2xl text-slate-600">
          Explore books across genres and discover your next favourite.
        </p>
        <Link to="/catalog" className={`mt-6 ${primaryLinkClass}`}>
          Browse Books
        </Link>
      </div>

      <section aria-labelledby="explore-books-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="explore-books-heading" className="text-xl font-semibold text-slate-900">
            Explore Books
          </h2>
          <Link to="/catalog" className={sectionLinkClass}>
            Browse all books
          </Link>
        </div>

        {loading ? (
          <div aria-busy="true" className="space-y-4">
            <p role="status" className="text-sm text-slate-500">
              Loading books…
            </p>
            <SkeletonGrid />
          </div>
        ) : result.error ? (
          <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            <p>{result.error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
            >
              Retry
            </button>
          </div>
        ) : result.books.length === 0 ? (
          <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
            No books are available right now. Please check back soon.
          </p>
        ) : (
          <BookGrid books={result.books} />
        )}
      </section>
    </section>
  );
}
