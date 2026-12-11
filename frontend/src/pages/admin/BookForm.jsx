import { useRef, useState } from "react";

import BookCover from "../../components/store/BookCover";
import { createAdminBook, updateAdminBook } from "../../services/adminBookService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";
import { validateCoverFile } from "../../utils/coverValidation";

const PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";
const buttonClass =
  "rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

function errorId(name) {
  return `book-form-${name}-error`;
}

export default function BookForm({ book, genres, onSaved, onCancel }) {
  const isEdit = Boolean(book);
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [price, setPrice] = useState(book?.price ?? "");
  const [genre, setGenre] = useState(book?.genre?.id ? String(book.genre.id) : "");
  const [coverFile, setCoverFile] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [coverError, setCoverError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fileInputRef = useRef(null);

  const validate = () => {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedAuthor = author.trim();
    const trimmedPrice = price.trim();

    if (!trimmedTitle) {
      errors.title = "Title is required.";
    } else if (trimmedTitle.length > 200) {
      errors.title = "Title must be 200 characters or fewer.";
    }

    if (!trimmedAuthor) {
      errors.author = "Author is required.";
    } else if (trimmedAuthor.length > 150) {
      errors.author = "Author must be 150 characters or fewer.";
    }

    if (!trimmedPrice) {
      errors.price = "Price is required.";
    } else if (!PRICE_PATTERN.test(trimmedPrice)) {
      errors.price = "Enter a price with up to 2 decimal places.";
    }

    if (!genre) {
      errors.genre = "Choose a genre.";
    }

    return { errors, trimmedTitle, trimmedAuthor, trimmedPrice };
  };

  const clearCover = () => {
    setCoverFile(null);
    setCoverError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const { errors, trimmedTitle, trimmedAuthor, trimmedPrice } = validate();
    setFieldErrors(errors);
    setFormError("");
    setCoverError("");
    if (Object.keys(errors).length > 0) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (coverFile) {
        const coverMessage = await validateCoverFile(coverFile);
        if (coverMessage) {
          setCoverError(coverMessage);
          return;
        }
      }

      const payload = {
        title: trimmedTitle,
        author: trimmedAuthor,
        price: trimmedPrice,
        genre: Number(genre),
        coverImage: coverFile,
      };

      if (isEdit) {
        await updateAdminBook(book.id, payload);
        onSaved("Book updated.");
      } else {
        await createAdminBook(payload);
        onSaved("Book created.");
      }
    } catch (requestError) {
      const fields = getFieldErrors(requestError);
      const serverErrors = {
        title: firstFieldError(fields, "title"),
        author: firstFieldError(fields, "author"),
        price: firstFieldError(fields, "price"),
        genre: firstFieldError(fields, "genre"),
      };
      setFieldErrors(serverErrors);
      const coverMessage = firstFieldError(fields, "cover_image");
      setCoverError(coverMessage || "");
      const hasFieldError = Object.values(serverErrors).some(Boolean) || Boolean(coverMessage);
      setFormError(
        hasFieldError ? "" : getApiErrorMessage(requestError, "Unable to save the book.")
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
          {isEdit ? "Edit book" : "Add a book"}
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

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="book-title" className="block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              id="book-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? errorId("title") : undefined}
              className={inputClass}
            />
            {fieldErrors.title && (
              <p id={errorId("title")} className="mt-1 text-xs text-red-600">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="book-author" className="block text-sm font-medium text-slate-700">
              Author
            </label>
            <input
              id="book-author"
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              aria-invalid={Boolean(fieldErrors.author)}
              aria-describedby={fieldErrors.author ? errorId("author") : undefined}
              className={inputClass}
            />
            {fieldErrors.author && (
              <p id={errorId("author")} className="mt-1 text-xs text-red-600">
                {fieldErrors.author}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="book-price" className="block text-sm font-medium text-slate-700">
              Price (INR)
            </label>
            <input
              id="book-price"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              aria-invalid={Boolean(fieldErrors.price)}
              aria-describedby={fieldErrors.price ? errorId("price") : undefined}
              className={inputClass}
            />
            {fieldErrors.price && (
              <p id={errorId("price")} className="mt-1 text-xs text-red-600">
                {fieldErrors.price}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="book-genre" className="block text-sm font-medium text-slate-700">
              Genre
            </label>
            <select
              id="book-genre"
              value={genre}
              onChange={(event) => setGenre(event.target.value)}
              aria-invalid={Boolean(fieldErrors.genre)}
              aria-describedby={fieldErrors.genre ? errorId("genre") : undefined}
              className={inputClass}
            >
              <option value="">Select a genre</option>
              {genres.map((genreOption) => (
                <option key={genreOption.id} value={genreOption.id}>
                  {genreOption.name}
                </option>
              ))}
            </select>
            {fieldErrors.genre && (
              <p id={errorId("genre")} className="mt-1 text-xs text-red-600">
                {fieldErrors.genre}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="w-16 shrink-0">
            <BookCover cover_image={book?.cover_image} title={book?.title ?? title} />
          </div>
          <div className="flex-1">
            <label htmlFor="book-cover" className="block text-sm font-medium text-slate-700">
              Cover image
            </label>
            <input
              id="book-cover"
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(event) => {
                setCoverFile(event.target.files?.[0] ?? null);
                setCoverError("");
              }}
              disabled={submitting}
              aria-invalid={Boolean(coverError)}
              aria-describedby={coverError ? errorId("cover") : "book-cover-help"}
              className="mt-1 block w-full text-sm text-slate-700"
            />
            <p id="book-cover-help" className="mt-1 text-xs text-slate-500">
              JPEG, PNG or WebP, up to 1 MB and 6000 x 6000 pixels.
              {isEdit ? " Leave empty to keep the current cover." : " Optional."}
            </p>
            {coverFile && (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                <span className="break-all">{coverFile.name}</span>
                <button
                  type="button"
                  onClick={clearCover}
                  disabled={submitting}
                  className="font-medium text-slate-700 underline disabled:opacity-50"
                >
                  Clear selection
                </button>
              </div>
            )}
            {coverError && (
              <p id={errorId("cover")} className="mt-1 text-xs text-red-600">
                {coverError}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting}
            className={`${buttonClass} bg-brand-600 hover:bg-brand-700`}
          >
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Create book"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className={`${buttonClass} bg-slate-500 hover:bg-slate-600`}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
