import { useEffect, useRef, useState } from "react";

import { useToast } from "../../context/ToastContext";
import { fetchStock, updateStock } from "../../services/inventoryService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";
import { formatDate } from "../../utils/format";

const PAGE_SIZE = 12;
const MAX_QUANTITY = 1_000_000;
const SEARCH_DEBOUNCE_MS = 300;
const QUANTITY_PATTERN = /^\d+$/;

const actionButtonClass =
  "rounded-md px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50";
const saveButtonClass = `${actionButtonClass} bg-brand-600 hover:bg-brand-700`;
const cancelButtonClass = `${actionButtonClass} bg-slate-500 hover:bg-slate-600`;
const editButtonClass = `${actionButtonClass} bg-slate-900 hover:bg-slate-800`;

export default function InventoryPage() {
  const { showToast } = useToast();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [editError, setEditError] = useState("");
  const searchRef = useRef("");

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      if (next === searchRef.current) {
        return;
      }
      searchRef.current = next;
      setLoading(true);
      setError("");
      setEditingId(null);
      setEditError("");
      setSearch(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchStock({ search, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (cancelled) {
          return;
        }
        setRows(data.results);
        setCount(data.count);
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setRows([]);
        setCount(0);
        setError(getApiErrorMessage(requestError, "Unable to load inventory."));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [search, page, reloadToken]);

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const goToPage = (nextPage) => {
    setLoading(true);
    setError("");
    setEditingId(null);
    setEditError("");
    setPage(nextPage);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const startEdit = (row) => {
    setEditingId(row.book_id);
    setDraft(String(row.quantity));
    setEditError("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
    setEditError("");
  };

  const saveEdit = async (bookId) => {
    const value = draft.trim();
    if (!QUANTITY_PATTERN.test(value) || Number(value) > MAX_QUANTITY) {
      setEditError(`Quantity must be a whole number between 0 and ${MAX_QUANTITY}.`);
      return;
    }
    setSavingId(bookId);
    setEditError("");
    try {
      const updated = await updateStock(bookId, Number(value));
      setRows((current) =>
        current.map((row) => (row.book_id === updated.book_id ? updated : row))
      );
      setEditingId(null);
      setDraft("");
      showToast("Stock updated.", "success");
    } catch (requestError) {
      const fields = getFieldErrors(requestError);
      setEditError(
        firstFieldError(fields, "quantity") || getApiErrorMessage(requestError, "Unable to update stock.")
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Inventory</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Stock is set to an absolute quantity; a value of zero makes the book unpurchasable.
        </p>
      </div>

      <div className="max-w-sm">
        <label htmlFor="stock-search" className="block text-sm font-medium text-slate-700">
          Search by title
        </label>
        <input
          id="stock-search"
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Book title"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>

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
        <p role="status" className="text-sm text-slate-500">Loading inventory…</p>
      ) : (
        !error && (
          <>
            {rows.length === 0 ? (
              <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
                No books match your search.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Title
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Author
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Quantity
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Last updated
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const isEditing = row.book_id === editingId;
                      const isSaving = row.book_id === savingId;
                      return (
                        <tr key={row.book_id}>
                          <td className="px-4 py-3 font-medium text-slate-900">{row.title}</td>
                          <td className="px-4 py-3 text-slate-600">{row.author}</td>
                          <td className="px-4 py-3 text-slate-900">
                            {isEditing ? (
                              <div>
                                <label
                                  htmlFor={`stock-quantity-${row.book_id}`}
                                  className="sr-only"
                                >
                                  Quantity for {row.title}
                                </label>
                                <input
                                  id={`stock-quantity-${row.book_id}`}
                                  type="number"
                                  min="0"
                                  max={MAX_QUANTITY}
                                  step="1"
                                  value={draft}
                                  onChange={(event) => setDraft(event.target.value)}
                                  className="w-28 rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                                />
                                {editError && (
                                  <p className="mt-1 text-xs text-red-600">{editError}</p>
                                )}
                              </div>
                            ) : (
                              row.quantity
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {row.updated_at ? formatDate(row.updated_at) : "—"}
                          </td>
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveEdit(row.book_id)}
                                  disabled={isSaving}
                                  className={saveButtonClass}
                                >
                                  {isSaving ? "Saving…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEdit}
                                  disabled={isSaving}
                                  className={cancelButtonClass}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                disabled={savingId !== null}
                                className={editButtonClass}
                              >
                                Edit
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {count > 0 && (
              <div className="flex items-center justify-between text-sm text-slate-600">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => goToPage(Math.max(1, page - 1))}
                    disabled={page <= 1 || loading}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => goToPage(Math.min(totalPages, page + 1))}
                    disabled={page >= totalPages || loading}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
