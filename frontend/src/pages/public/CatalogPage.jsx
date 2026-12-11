import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import BookGrid from "../../components/store/BookGrid";
import GenreFilter from "../../components/store/GenreFilter";
import Pagination from "../../components/store/Pagination";
import SearchBar from "../../components/store/SearchBar";
import { fetchBooks } from "../../services/bookService";
import { fetchGenres } from "../../services/genreService";
import { getApiErrorMessage } from "../../utils/apiError";

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_ORDERING = "title";

const SORT_OPTIONS = [
  { value: "title", label: "Title A–Z" },
  { value: "-title", label: "Title Z–A" },
  { value: "price", label: "Price: Low to High" },
  { value: "-price", label: "Price: High to Low" },
];
const SORT_VALUES = new Set(SORT_OPTIONS.map((option) => option.value));

const sortSelectClass =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";
const retryButtonClass =
  "mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700";
const emptyStateClass =
  "rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm";

function parsePage(rawPage) {
  const page = Number.parseInt(rawPage ?? "", 10);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get("q") ?? "";
  const requestedSearch = urlSearch.trim();
  const genre = searchParams.get("genre") ?? "";
  const rawOrdering = searchParams.get("ordering") ?? "";
  const ordering = SORT_VALUES.has(rawOrdering) ? rawOrdering : DEFAULT_ORDERING;
  const page = parsePage(searchParams.get("page"));

  const [effectiveSearch, setEffectiveSearch] = useState(requestedSearch);
  const [books, setBooks] = useState([]);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [settledKey, setSettledKey] = useState(null);

  const [genres, setGenres] = useState([]);
  const [genresError, setGenresError] = useState("");
  const [genresReloadToken, setGenresReloadToken] = useState(0);
  const [genresSettled, setGenresSettled] = useState(false);

  const genreInList = genre === "" || genres.some((item) => String(item.id) === genre);
  const genreOptions = genreInList
    ? genres
    : [...genres, { id: genre, name: `Selected genre (ID: ${genre})` }];

  const requestKey = JSON.stringify([page, effectiveSearch, genre, ordering, reloadToken]);
  const loading = settledKey !== requestKey;
  const genresLoading = !genresSettled;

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

  const updateParams = useCallback(
    (updates, options) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        Object.entries(updates).forEach(([key, value]) => {
          if (value === "" || value == null) {
            next.delete(key);
          } else {
            next.set(key, String(value));
          }
        });
        return next;
      }, options);
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (effectiveSearch === requestedSearch) {
      return undefined;
    }
    const timer = setTimeout(() => setEffectiveSearch(requestedSearch), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [effectiveSearch, requestedSearch]);

  useEffect(() => {
    const rawPage = searchParams.get("page");
    const pageIsCanonical = rawPage === null || (page > 1 && rawPage === String(page));
    const orderingIsSupported = rawOrdering === "" || SORT_VALUES.has(rawOrdering);
    if (pageIsCanonical && orderingIsSupported) {
      return;
    }
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (!pageIsCanonical) {
        if (page <= 1) {
          next.delete("page");
        } else {
          next.set("page", String(page));
        }
      }
      if (!orderingIsSupported) {
        next.delete("ordering");
      }
      return next;
    }, { replace: true });
  }, [searchParams, page, rawOrdering, setSearchParams]);

  useEffect(() => {
    let active = true;
    requestOnce("genres", fetchGenres)
      .then((data) => {
        if (active) {
          setGenres(Array.isArray(data) ? data : []);
        }
      })
      .catch((genresRequestError) => {
        if (active) {
          setGenres([]);
          setGenresError(getApiErrorMessage(genresRequestError, "Unable to load genres."));
        }
      })
      .finally(() => {
        if (active) {
          setGenresSettled(true);
        }
      });
    return () => {
      active = false;
    };
  }, [genresReloadToken, requestOnce]);

  useEffect(() => {
    if (effectiveSearch !== requestedSearch) {
      return undefined;
    }
    let cancelled = false;
    const params = { page, page_size: PAGE_SIZE, ordering };
    if (effectiveSearch) {
      params.search = effectiveSearch;
    }
    if (genre) {
      params.genre = genre;
    }
    requestOnce(`books:${JSON.stringify(params)}`, () => fetchBooks(params))
      .then((data) => {
        if (cancelled) {
          return;
        }
        const total = Number(data.count) || 0;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (page > totalPages) {
          updateParams({ page: totalPages <= 1 ? "" : String(totalPages) }, { replace: true });
          return;
        }
        setError("");
        setBooks(data.results);
        setCount(total);
        setSettledKey(requestKey);
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setBooks([]);
        setCount(0);
        setError(getApiErrorMessage(requestError, "Unable to load books."));
        setSettledKey(requestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [
    effectiveSearch,
    requestedSearch,
    genre,
    ordering,
    page,
    reloadToken,
    requestKey,
    requestOnce,
    updateParams,
  ]);

  const retryBooks = () => {
    setError("");
    setReloadToken((token) => token + 1);
  };

  const retryGenres = () => {
    setGenresError("");
    setGenresSettled(false);
    setGenresReloadToken((token) => token + 1);
  };

  const handleSearchChange = (value) => {
    updateParams({ q: value.trim() ? value : "", page: "" }, { replace: true });
  };

  const handleGenreChange = (value) => {
    updateParams({ genre: value, page: "" });
  };

  const handleSortChange = (event) => {
    const value = event.target.value;
    updateParams({ ordering: value === DEFAULT_ORDERING ? "" : value, page: "" });
  };

  const handlePageChange = (nextPage) => {
    updateParams({ page: nextPage <= 1 ? "" : String(nextPage) });
  };

  return (
    <section className="space-y-6" aria-labelledby="catalog-heading">
      <div>
        <h1 id="catalog-heading" className="text-2xl font-semibold text-slate-900">
          Catalog
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Browse the collection. Search by title or author, filter by genre, and sort to find
          your next read.
        </p>
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <SearchBar value={urlSearch} onChange={handleSearchChange} />
        </div>
        <div>
          <GenreFilter genres={genreOptions} value={genre} onChange={handleGenreChange} />
          {genresLoading && (
            <p role="status" className="mt-2 text-xs text-slate-500">
              Loading genres…
            </p>
          )}
          {genresError && (
            <p role="alert" className="mt-2 text-xs text-red-600">
              {genresError}{" "}
              <button type="button" onClick={retryGenres} className="font-medium underline">
                Retry
              </button>
            </p>
          )}
        </div>
        <div>
          <label htmlFor="catalog-sort" className="block text-sm font-medium text-slate-700">
            Sort by
          </label>
          <select
            id="catalog-sort"
            value={ordering}
            onChange={handleSortChange}
            className={sortSelectClass}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && !loading && (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button type="button" onClick={retryBooks} className={retryButtonClass}>
            Retry
          </button>
        </div>
      )}

      <div aria-busy={loading} className="space-y-4">
        <h2 className="sr-only">Book results</h2>
        {loading && (
          <p role="status" className="text-sm text-slate-500">
            {books.length > 0 ? "Updating results…" : "Loading books…"}
          </p>
        )}
        {!error && (
          <BookGrid
            books={books}
            emptyState={
              loading ? null : (
                <p className={emptyStateClass}>
                  {effectiveSearch || genre
                    ? "No books match your search or filters."
                    : "The catalog is empty right now."}
                </p>
              )
            }
          />
        )}
        {!error && (
          <Pagination
            currentPage={page}
            totalCount={count}
            pageSize={PAGE_SIZE}
            onPageChange={handlePageChange}
          />
        )}
      </div>
    </section>
  );
}
