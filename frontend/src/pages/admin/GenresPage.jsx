import { useEffect, useRef, useState } from "react";

import { useToast } from "../../context/ToastContext";
import {
  createGenre,
  deleteGenre,
  fetchGenres,
  updateGenre,
} from "../../services/adminGenreService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";
const primaryButtonClass =
  "rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50";
const secondaryButtonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50";

function GenreForm({ genre, onSaved, onCancel }) {
  const isEdit = Boolean(genre);
  const [name, setName] = useState(genre?.name ?? "");
  const [fieldError, setFieldError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const trimmed = name.trim();
    if (!trimmed) {
      setFieldError("Genre name is required.");
      setFormError("");
      return;
    }
    if (trimmed.length > 40) {
      setFieldError("Genre name must be 40 characters or fewer.");
      setFormError("");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFieldError("");
    setFormError("");
    try {
      if (isEdit) {
        await updateGenre(genre.id, trimmed);
        onSaved("Genre updated.");
      } else {
        await createGenre(trimmed);
        onSaved("Genre created.");
      }
    } catch (requestError) {
      const serverError = firstFieldError(getFieldErrors(requestError), "name");
      setFieldError(serverError || "");
      setFormError(
        serverError
          ? ""
          : getApiErrorMessage(requestError, "Unable to save the genre.")
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-lg font-semibold text-slate-900">
          {isEdit ? "Edit genre" : "Add a genre"}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="text-sm font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
        >
          Close
        </button>
      </div>

      {formError && (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 max-w-sm space-y-3" noValidate>
        <div>
          <label htmlFor="genre-name" className="block text-sm font-medium text-slate-700">
            Name
          </label>
          <input
            id="genre-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? "genre-name-error" : undefined}
            className={inputClass}
          />
          {fieldError && (
            <p id="genre-name-error" className="mt-1 text-xs text-red-600">
              {fieldError}
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <button type="submit" disabled={submitting} className={primaryButtonClass}>
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Create genre"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

export default function GenresPage() {
  const { showToast } = useToast();
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [formMode, setFormMode] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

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
          setError(getApiErrorMessage(requestError, "Unable to load genres."));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const retry = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const handleSaved = (message) => {
    setFormMode(null);
    showToast(message, "success");
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const closeForm = () => {
    setFormMode(null);
  };

  const openCreate = () => {
    setDeleteId(null);
    setDeleteError(null);
    setFormMode({ mode: "create" });
  };

  const openEdit = (genre) => {
    setDeleteId(null);
    setDeleteError(null);
    setFormMode({ mode: "edit", id: genre.id, name: genre.name });
  };

  const confirmDelete = async (genre) => {
    if (deletingId !== null) {
      return;
    }
    setDeletingId(genre.id);
    setDeleteError(null);
    try {
      await deleteGenre(genre.id);
      setDeleteId(null);
      showToast("Genre deleted.", "success");
      setLoading(true);
      setReloadToken((token) => token + 1);
    } catch (requestError) {
      const inUse = requestError?.response?.status === 409;
      setDeleteError({
        id: genre.id,
        message: inUse
          ? "This genre can’t be deleted because books still reference it (including archived books). Move every book to another genre first."
          : getApiErrorMessage(requestError, "Unable to delete this genre."),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const formGenre =
    formMode?.mode === "edit" ? { id: formMode.id, name: formMode.name } : null;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Genres</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Book counts include active books only. A genre cannot be deleted while any book,
            including an archived book, still uses it.
          </p>
        </div>
        <button type="button" onClick={openCreate} className={primaryButtonClass}>
          Add genre
        </button>
      </div>

      {formMode && (
        <GenreForm
          key={formMode.mode === "edit" ? `edit-${formMode.id}` : "create"}
          genre={formGenre}
          onSaved={handleSaved}
          onCancel={closeForm}
        />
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
        <p role="status" className="text-sm text-slate-500">Loading genres…</p>
      ) : (
        !error && (
          genres.length === 0 ? (
            <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
              No genres yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Name
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Books
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {genres.map((genre) => {
                    const isConfirming = deleteId === genre.id;
                    const isDeleting = deletingId === genre.id;
                    const rowError = deleteError?.id === genre.id ? deleteError.message : "";
                    return (
                      <tr key={genre.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">{genre.name}</td>
                        <td className="px-4 py-3 text-right text-slate-700">{genre.book_count}</td>
                        <td className="px-4 py-3">
                          {isConfirming ? (
                            <div className="space-y-1">
                              <p className="text-xs text-slate-600">
                                Delete “{genre.name}”? This cannot be undone.
                              </p>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => confirmDelete(genre)}
                                  disabled={isDeleting}
                                  aria-label={`Confirm delete ${genre.name}`}
                                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                                >
                                  {isDeleting ? "Deleting…" : "Confirm delete"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteId(null);
                                    setDeleteError(null);
                                  }}
                                  disabled={isDeleting}
                                  aria-label={`Cancel delete ${genre.name}`}
                                  className={secondaryButtonClass}
                                >
                                  Cancel
                                </button>
                              </div>
                              {rowError && (
                                <p role="alert" className="text-xs text-red-600">
                                  {rowError}
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => openEdit(genre)}
                                aria-label={`Edit ${genre.name}`}
                                className={secondaryButtonClass}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteId(genre.id);
                                }}
                                aria-label={`Delete ${genre.name}`}
                                className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )
      )}
    </section>
  );
}
