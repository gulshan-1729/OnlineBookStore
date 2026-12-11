import { useEffect, useRef, useState } from "react";

import BookCover from "../../components/store/BookCover";
import Pagination from "../../components/store/Pagination";
import { useToast } from "../../context/ToastContext";
import {
  archiveAdminBook,
  fetchAdminBook,
  fetchAdminBooks,
} from "../../services/adminBookService";
import { fetchGenres } from "../../services/genreService";
import { getApiErrorMessage } from "../../utils/apiError";
import { formatINR } from "../../utils/format";
import BookForm from "./BookForm";

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;

const primaryButtonClass =
  "rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50";
const secondaryButtonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50";

function statusBadgeClass(isActive) {
  return isActive
    ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
    : "inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800";
}

export default function BooksPage() {
  const { showToast } = useToast();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("");
  const [page, setPage] = useState(1);
  const [books, setBooks] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [actionError, setActionError] = useState("");
  const [archiveId, setArchiveId] = useState(null);
  const [archivingId, setArchivingId] = useState(null);

  const [genres, setGenres] = useState([]);
  const [genresError, setGenresError] = useState("");
  const [genresReloadToken, setGenresReloadToken] = useState(0);

  const [formMode, setFormMode] = useState(null);
  const [formBook, setFormBook] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formLoadError, setFormLoadError] = useState("");

  const searchRef = useRef("");
  const formRequestRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      if (next === searchRef.current) {
        return;
      }
      searchRef.current = next;
      setLoading(true);
      setError("");
      setArchiveId(null);
      setSearch(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminBooks({ search, genre, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (cancelled) {
          return;
        }
        setBooks(data.results);
        setCount(data.count);
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setBooks([]);
        setCount(0);
        setError(getApiErrorMessage(requestError, "Unable to load books."));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [search, genre, page, reloadToken]);

  useEffect(() => {
    let cancelled = false;
    fetchGenres()
      .then((data) => {
        if (!cancelled) {
          setGenres(data);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setGenres([]);
          setGenresError(getApiErrorMessage(requestError, "Unable to load genres."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [genresReloadToken]);

  const goToPage = (nextPage) => {
    setLoading(true);
    setError("");
    setActionError("");
    setArchiveId(null);
    setPage(nextPage);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const changeGenre = (event) => {
    setLoading(true);
    setError("");
    setActionError("");
    setArchiveId(null);
    setGenre(event.target.value);
    setPage(1);
  };

  const closeForm = () => {
    formRequestRef.current += 1;
    setFormMode(null);
    setFormBook(null);
    setFormLoading(false);
    setFormLoadError("");
  };

  const openCreate = () => {
    if (formMode === "create") {
      return;
    }
    formRequestRef.current += 1;
    setFormMode("create");
    setFormBook(null);
    setFormLoading(false);
    setFormLoadError("");
    setArchiveId(null);
  };

  const openEdit = async (book) => {
    formRequestRef.current += 1;
    const requestId = formRequestRef.current;
    setFormMode({ id: book.id, title: book.title });
    setFormBook(null);
    setFormLoadError("");
    setFormLoading(true);
    setArchiveId(null);
    try {
      const detail = await fetchAdminBook(book.id);
      if (requestId !== formRequestRef.current) {
        return;
      }
      setFormBook(detail);
    } catch (requestError) {
      if (requestId !== formRequestRef.current) {
        return;
      }
      setFormLoadError(getApiErrorMessage(requestError, "Unable to load this book."));
    } finally {
      if (requestId === formRequestRef.current) {
        setFormLoading(false);
      }
    }
  };

  const handleSaved = (message) => {
    const created = formMode === "create";
    closeForm();
    showToast(message, "success");
    setLoading(true);
    setError("");
    if (created) {
      setPage(1);
    }
    setReloadToken((token) => token + 1);
  };

  const confirmArchive = async (book) => {
    if (archivingId !== null) {
      return;
    }
    setArchivingId(book.id);
    setActionError("");
    try {
      await archiveAdminBook(book.id);
      setArchiveId(null);
      showToast("Book archived.", "success");
      setLoading(true);
      if (page > 1 && books.length === 1) {
        setPage(page - 1);
      } else {
        setReloadToken((token) => token + 1);
      }
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, "Unable to archive this book."));
    } finally {
      setArchivingId(null);
    }
  };

  const hasFilters = Boolean(search || genre);
  const formTitle = formMode === "create" ? "New book" : formMode?.title;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Books</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Active and archived books are listed. Archiving hides a book from the storefront but
            keeps its record and cover.
          </p>
        </div>
        <button type="button" onClick={openCreate} className={primaryButtonClass}>
          Add book
        </button>
      </div>

      {formMode && (
        <div>
          {formLoading ? (
            <p role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
              Loading {formTitle}…
            </p>
          ) : formLoadError ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p>{formLoadError}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(formMode)}
                  className={secondaryButtonClass}
                >
                  Retry
                </button>
                <button type="button" onClick={closeForm} className={secondaryButtonClass}>
                  Close
                </button>
              </div>
            </div>
          ) : (
            <BookForm
              key={formMode === "create" ? "create" : `edit-${formMode.id}`}
              book={formBook}
              genres={genres}
              onSaved={handleSaved}
              onCancel={closeForm}
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full max-w-xs">
          <label htmlFor="books-search" className="block text-sm font-medium text-slate-700">
            Search books
          </label>
          <input
            id="books-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Title or author"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div className="w-44">
          <label htmlFor="books-genre" className="block text-sm font-medium text-slate-700">
            Genre
          </label>
          <select
            id="books-genre"
            value={genre}
            onChange={changeGenre}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">All genres</option>
            {genres.map((genreOption) => (
              <option key={genreOption.id} value={genreOption.id}>
                {genreOption.name}
              </option>
            ))}
          </select>
          {genresError && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {genresError}{" "}
              <button
                type="button"
                onClick={() => {
                  setGenresError("");
                  setGenresReloadToken((token) => token + 1);
                }}
                className="font-medium underline"
              >
                Retry
              </button>
            </p>
          )}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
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
        <p role="status" className="text-sm text-slate-500">Loading books…</p>
      ) : (
        !error && (
          <>
            {books.length === 0 ? (
              <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
                {hasFilters ? "No books match your search or filters." : "No books yet."}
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
                      <th scope="col" className="px-4 py-3">
                        Genre
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Price
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Stock
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {books.map((book) => {
                      const isArchived = !book.is_active;
                      const isConfirming = archiveId === book.id;
                      const isArchiving = archivingId === book.id;
                      return (
                        <tr key={book.id} className={isArchived ? "bg-amber-50/60" : undefined}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 shrink-0">
                                <BookCover cover_image={book.cover_image} title={book.title} />
                              </div>
                              <span className="font-medium text-slate-900">{book.title}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{book.author}</td>
                          <td className="px-4 py-3 text-slate-600">{book.genre?.name}</td>
                          <td className="px-4 py-3 text-right text-slate-900">
                            {formatINR(book.price)}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-900">
                            {book.stock_quantity}
                          </td>
                          <td className="px-4 py-3">
                            <span className={statusBadgeClass(book.is_active)}>
                              {book.is_active ? "Active" : "Archived"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {isConfirming ? (
                              <div className="space-y-1">
                                <p className="text-xs text-slate-600">
                                  Archive “{book.title}”? It will be hidden from the store.
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => confirmArchive(book)}
                                    disabled={isArchiving}
                                    aria-label={`Confirm archive ${book.title}`}
                                    className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                                  >
                                    {isArchiving ? "Archiving…" : "Confirm archive"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setArchiveId(null)}
                                    disabled={isArchiving}
                                    aria-label={`Cancel archive ${book.title}`}
                                    className={secondaryButtonClass}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEdit(book)}
                                  aria-label={`Edit ${book.title}`}
                                  className={secondaryButtonClass}
                                >
                                  Edit
                                </button>
                                {!isArchived && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionError("");
                                      setArchiveId(book.id);
                                    }}
                                    aria-label={`Archive ${book.title}`}
                                    className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50"
                                  >
                                    Archive
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <Pagination
              currentPage={page}
              totalCount={count}
              pageSize={PAGE_SIZE}
              onPageChange={goToPage}
            />
          </>
        )
      )}
    </section>
  );
}
