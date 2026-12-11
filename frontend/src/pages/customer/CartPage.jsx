import { Link, useNavigate } from "react-router-dom";

import BookCover from "../../components/store/BookCover";
import { useCart } from "../../context/CartContext";
import { useToast } from "../../context/ToastContext";
import { MAX_LINE_QUANTITY } from "../../services/cartService";
import { getCartErrorMessage } from "../../utils/cartError";
import { formatINR } from "../../utils/format";

const stepButtonClass =
  "px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

export default function CartPage() {
  const {
    items,
    itemCount,
    subtotal,
    loading,
    error,
    refresh,
    updateQuantity,
    removeItem,
    isPending,
  } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const runAction = async (action, successMessage) => {
    try {
      await action();
      if (successMessage) {
        showToast(successMessage, "success");
      }
    } catch (actionError) {
      showToast(getCartErrorMessage(actionError), "error");
    }
  };

  const handleCheckout = () => {
    if (itemCount === 0) {
      return;
    }
    navigate("/checkout");
  };

  if (loading && items.length === 0) {
    return (
      <section aria-busy="true" className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Shopping cart</h1>
        <p role="status" className="text-sm text-slate-500">
          Loading your cart…
        </p>
        <div aria-hidden="true" className="space-y-4">
          {[0, 1].map((index) => (
            <div
              key={index}
              className="h-28 rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          ))}
        </div>
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Shopping cart</h1>
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Shopping cart</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Your cart is empty</h2>
          <p className="mt-2 text-sm text-slate-600">
            Browse the catalog and add a few books to get started.
          </p>
          <Link
            to="/catalog"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Browse Books
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold text-slate-900">Shopping cart</h1>
        <p className="text-sm text-slate-600">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ul className="space-y-4">
          {items.map((item) => {
            const pending = isPending(item.book.id);
            return (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex gap-4">
                  <Link to={`/books/${item.book.id}`} className="w-16 shrink-0 sm:w-20">
                    <BookCover cover_image={item.book.cover_image} title={item.book.title} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="break-words font-semibold text-slate-900">
                          <Link to={`/books/${item.book.id}`} className="hover:text-brand-700">
                            {item.book.title}
                          </Link>
                        </h2>
                        <p className="text-sm text-slate-600">{item.book.author}</p>
                        {item.book.genre_name && (
                          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                            {item.book.genre_name}
                          </p>
                        )}
                        <p className="mt-1 text-sm text-slate-600">
                          {formatINR(item.unit_price)} each
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatINR(item.line_total)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center rounded-md border border-slate-300">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() => updateQuantity(item.book.id, item.quantity - 1))
                          }
                          disabled={pending || item.quantity <= 1}
                          aria-label={`Decrease quantity of ${item.book.title}`}
                          className={stepButtonClass}
                        >
                          −
                        </button>
                        <span
                          aria-live="polite"
                          aria-label={`Quantity of ${item.book.title}`}
                          className="w-10 border-x border-slate-300 py-1.5 text-center text-sm"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() => updateQuantity(item.book.id, item.quantity + 1))
                          }
                          disabled={pending || !item.can_increment}
                          aria-label={`Increase quantity of ${item.book.title}`}
                          className={stepButtonClass}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () => removeItem(item.book.id),
                            "Item removed from your cart."
                          )
                        }
                        disabled={pending}
                        className="text-sm font-medium text-red-600 transition hover:text-red-700 disabled:opacity-60"
                      >
                        Remove
                      </button>
                    </div>

                    {!item.can_increment && (
                      <p className="mt-2 text-xs text-amber-700">
                        Maximum quantity reached —{" "}
                        {Math.min(item.stock_quantity, MAX_LINE_QUANTITY)} available.
                      </p>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside
          aria-label="Order summary"
          className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">
                Items ({itemCount} {itemCount === 1 ? "unit" : "units"})
              </dt>
              <dd className="font-medium text-slate-900">{formatINR(subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-900">Total</dt>
              <dd className="text-lg font-semibold text-slate-900">{formatINR(subtotal)}</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={handleCheckout}
            disabled={itemCount === 0}
            className="mt-5 w-full rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            Proceed to Checkout
          </button>
          <Link
            to="/catalog"
            className="mt-3 block text-center text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Continue Shopping
          </Link>
        </aside>
      </div>
    </section>
  );
}
