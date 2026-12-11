import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import AddToCartButton from "../../components/store/AddToCartButton";
import BookCover from "../../components/store/BookCover";
import StockBadge from "../../components/store/StockBadge";
import { fetchBookById } from "../../services/bookService";
import { MAX_LINE_QUANTITY } from "../../services/cartService";
import { getApiErrorMessage } from "../../utils/apiError";
import { formatINR } from "../../utils/format";

const backLinkClass =
  "inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800";

function PurchasePanel({ book }) {
  const maxQuantity = Math.max(1, Math.min(book.stock_quantity ?? 0, MAX_LINE_QUANTITY));
  const soldOut = !book.in_stock || book.stock_quantity < 1;
  const [quantity, setQuantity] = useState("1");
  const parsedQuantity = Math.min(
    Math.max(1, Number.parseInt(quantity, 10) || 1),
    maxQuantity
  );

  const step = (delta) => {
    setQuantity(String(Math.min(Math.max(1, parsedQuantity + delta), maxQuantity)));
  };

  return (
    <div className="mt-8 border-t border-slate-200 pt-6">
      <p className="text-sm font-medium text-slate-700">Quantity</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-slate-300">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={soldOut || parsedQuantity <= 1}
            aria-label="Decrease quantity"
            className="px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={maxQuantity}
            value={quantity}
            disabled={soldOut}
            aria-label="Quantity"
            onChange={(event) => setQuantity(event.target.value)}
            onBlur={() => setQuantity(String(parsedQuantity))}
            className="w-14 border-x border-slate-300 py-2 text-center text-sm focus:outline-none"
          />
          <button
            type="button"
            onClick={() => step(1)}
            disabled={soldOut || parsedQuantity >= maxQuantity}
            aria-label="Increase quantity"
            className="px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
          >
            +
          </button>
        </div>
        <div className="min-w-[12rem] flex-1">
          <AddToCartButton book={book} quantity={parsedQuantity} fullWidth />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {soldOut
          ? "This book is currently out of stock."
          : `${book.stock_quantity} in stock — maximum ${Math.min(
              book.stock_quantity,
              MAX_LINE_QUANTITY
            )} per order.`}
      </p>
    </div>
  );
}

export default function BookDetailPage() {
  const { id } = useParams();
  const isValidId = typeof id === "string" && /^\d+$/.test(id) && Number(id) > 0;

  const [result, setResult] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${id}:${reloadToken}`;
  const loading = isValidId && (!result || result.key !== requestKey);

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
    if (!isValidId) {
      return undefined;
    }
    let cancelled = false;
    requestOnce(`book:${id}`, () => fetchBookById(id))
      .then((data) => {
        if (!cancelled) {
          setResult({ key: requestKey, book: data, error: null });
        }
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        const notFound = requestError?.response?.status === 404;
        setResult({
          key: requestKey,
          book: null,
          error: notFound
            ? { type: "notFound" }
            : {
                type: "error",
                message: getApiErrorMessage(
                  requestError,
                  "Something went wrong while loading this book. Please try again."
                ),
              },
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isValidId, id, requestKey, requestOnce]);

  const retry = () => {
    setReloadToken((token) => token + 1);
  };

  const backLink = (
    <Link to="/catalog" className={backLinkClass}>
      <span aria-hidden="true">←</span> Back to Catalog
    </Link>
  );

  if (!isValidId || (!loading && result?.error?.type === "notFound")) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Book not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This book may have been removed, or the link is incorrect.
          </p>
          <Link
            to="/catalog"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Back to Catalog
          </Link>
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="space-y-6">
        {backLink}
        <div
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          aria-busy="true"
        >
          <h1 className="sr-only">Book details</h1>
          <p role="status" className="text-sm text-slate-500">
            Loading book…
          </p>
          <div
            aria-hidden="true"
            className="mt-4 grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)]"
          >
            <div className="mx-auto aspect-[2/3] w-full max-w-[16rem] rounded-md bg-slate-100 md:mx-0 md:max-w-none" />
            <div className="space-y-3">
              <div className="h-4 w-24 rounded bg-slate-100" />
              <div className="h-8 w-2/3 rounded bg-slate-100" />
              <div className="h-4 w-1/3 rounded bg-slate-100" />
              <div className="h-6 w-28 rounded bg-slate-100" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (result?.error) {
    return (
      <section className="space-y-6">
        {backLink}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Unable to load this book</h1>
          <div role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            <p>{result.error.message}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </section>
    );
  }

  const book = result.book;

  return (
    <section className="space-y-6">
      {backLink}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[16rem] md:mx-0 md:max-w-none">
            <BookCover cover_image={book.cover_image} title={book.title} />
          </div>
          <div className="min-w-0">
            {book.genre?.name && (
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                {book.genre.name}
              </p>
            )}
            <h1 className="mt-1 break-words text-3xl font-bold text-slate-900">{book.title}</h1>
            <p className="mt-2 break-words text-base text-slate-600">by {book.author}</p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <p className="text-2xl font-semibold text-slate-900">{formatINR(book.price)}</p>
              <StockBadge in_stock={book.in_stock} stock_quantity={book.stock_quantity} />
            </div>
            <PurchasePanel key={book.id} book={book} />
          </div>
        </div>
      </div>
    </section>
  );
}
