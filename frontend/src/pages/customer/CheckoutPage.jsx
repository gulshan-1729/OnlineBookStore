import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import BookCover from "../../components/store/BookCover";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { firstFieldError, getFieldErrors } from "../../utils/apiError";
import { PAYMENT_METHODS, placeOrder } from "../../services/checkoutService";
import { formatINR } from "../../utils/format";

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

const CHECKOUT_FIELDS = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "shipping_address",
  "payment_method",
];

function validateForm(form) {
  const errors = {};
  const name = form.customer_name.trim();
  const email = form.customer_email.trim();
  const phone = form.customer_phone.trim();
  const address = form.shipping_address.trim();

  if (!name) {
    errors.customer_name = "Enter the recipient's name.";
  } else if (name.length > 100) {
    errors.customer_name = "Customer name must be 100 characters or fewer.";
  }

  if (!email) {
    errors.customer_email = "Enter an email address.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customer_email = "Enter a valid email address.";
  } else if (email.length > 254) {
    errors.customer_email = "Email must be 254 characters or fewer.";
  }

  if (!phone) {
    errors.customer_phone = "Enter a phone number.";
  } else if (phone.length > 20) {
    errors.customer_phone = "Phone number must be 20 characters or fewer.";
  }

  if (!address) {
    errors.shipping_address = "Enter a shipping address.";
  } else if (address.length > 500) {
    errors.shipping_address = "Shipping address must be 500 characters or fewer.";
  }

  if (!PAYMENT_METHODS.some((method) => method.value === form.payment_method)) {
    errors.payment_method = "Select a payment method.";
  }

  return errors;
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const { items, itemCount, subtotal, loading, error, refresh } = useCart();
  const navigate = useNavigate();

  const [form, setForm] = useState(() => ({
    customer_name: user?.full_name || "",
    customer_email: user?.email || "",
    customer_phone: user?.phone_number || "",
    shipping_address: "",
    payment_method: "COD",
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!(name in current)) {
        return current;
      }
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const applyServerError = (requestError) => {
    const status = requestError?.response?.status;
    const data = requestError?.response?.data || {};
    const detail = typeof data.detail === "string" ? data.detail : "";
    const fields = getFieldErrors(requestError);

    const mapped = {};
    CHECKOUT_FIELDS.forEach((name) => {
      const message = firstFieldError(fields, name);
      if (message) {
        mapped[name] = message;
      }
    });
    setFieldErrors(mapped);

    if (status === 409) {
      const shortages = Array.isArray(fields.items) ? fields.items : [];
      const parts = shortages.map((shortage) => {
        const line = items.find((item) => item.book.id === shortage.book_id);
        const title = line?.book.title || `Book #${shortage.book_id}`;
        return `${title}: requested ${shortage.requested}, only ${shortage.available} available.`;
      });
      setFormError([detail || "Insufficient stock.", ...parts].join(" ").trim());
      refresh();
      return;
    }

    if (status === 404) {
      setFormError(detail || "A book in your cart is no longer available.");
      refresh();
      return;
    }

    if (status === 401) {
      setFormError("Your session has expired. Please sign in again.");
      return;
    }

    setFormError(
      Object.keys(mapped).length > 0
        ? ""
        : detail || "We couldn't place your order. Please try again."
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current || items.length === 0) {
      return;
    }

    const validationErrors = validateForm(form);
    setFieldErrors(validationErrors);
    setFormError("");
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const order = await placeOrder({
        customer_name: form.customer_name.trim(),
        customer_email: form.customer_email.trim(),
        customer_phone: form.customer_phone.trim(),
        shipping_address: form.shipping_address.trim(),
        payment_method: form.payment_method,
      });
      refresh();
      navigate("/checkout/success", { replace: true, state: { order } });
    } catch (requestError) {
      applyServerError(requestError);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading && items.length === 0) {
    return (
      <section aria-busy="true" className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Checkout</h1>
        <p role="status" className="text-sm text-slate-500">
          Loading your cart…
        </p>
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Checkout</h1>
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
        <h1 className="text-2xl font-semibold text-slate-900">Checkout</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Your cart is empty</h2>
          <p className="mt-2 text-sm text-slate-600">
            Add books to your cart before checking out.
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
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Checkout</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your order and enter delivery details.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <form onSubmit={handleSubmit} noValidate>
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Delivery details</h2>

            {formError && (
              <p
                role="alert"
                className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {formError}
              </p>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="checkout-name" className="block text-sm font-medium text-slate-700">
                  Customer name
                </label>
                <input
                  id="checkout-name"
                  name="customer_name"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={form.customer_name}
                  onChange={handleChange}
                  disabled={submitting}
                  className={inputClass}
                />
                {fieldErrors.customer_name && (
                  <p className="mt-1 text-sm text-red-600">{fieldErrors.customer_name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>
                <input
                  id="checkout-email"
                  name="customer_email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={form.customer_email}
                  onChange={handleChange}
                  disabled={submitting}
                  className={inputClass}
                />
                {fieldErrors.customer_email && (
                  <p className="mt-1 text-sm text-red-600">{fieldErrors.customer_email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block text-sm font-medium text-slate-700"
                >
                  Phone number
                </label>
                <input
                  id="checkout-phone"
                  name="customer_phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={20}
                  value={form.customer_phone}
                  onChange={handleChange}
                  disabled={submitting}
                  className={inputClass}
                />
                {fieldErrors.customer_phone && (
                  <p className="mt-1 text-sm text-red-600">{fieldErrors.customer_phone}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-address"
                  className="block text-sm font-medium text-slate-700"
                >
                  Shipping address
                </label>
                <textarea
                  id="checkout-address"
                  name="shipping_address"
                  rows={3}
                  maxLength={500}
                  value={form.shipping_address}
                  onChange={handleChange}
                  disabled={submitting}
                  className={inputClass}
                />
                {fieldErrors.shipping_address && (
                  <p className="mt-1 text-sm text-red-600">{fieldErrors.shipping_address}</p>
                )}
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-slate-700">Payment method</legend>
                <div className="mt-2 space-y-2">
                  {PAYMENT_METHODS.map((method) => (
                    <label
                      key={method.value}
                      className="flex items-center gap-2 text-sm text-slate-700"
                    >
                      <input
                        type="radio"
                        name="payment_method"
                        value={method.value}
                        checked={form.payment_method === method.value}
                        onChange={handleChange}
                        disabled={submitting}
                        className="h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      {method.label}
                    </label>
                  ))}
                </div>
                {fieldErrors.payment_method && (
                  <p className="mt-1 text-sm text-red-600">{fieldErrors.payment_method}</p>
                )}
                <p className="mt-2 text-xs text-slate-500">
                  No online payment gateway is connected; orders are recorded as unpaid until
                  an administrator confirms payment.
                </p>
              </fieldset>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {submitting ? "Placing order…" : "Place order"}
            </button>
          </div>
        </form>

        <aside
          aria-label="Order summary"
          className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {items.map((item) => (
              <li key={item.id} className="flex gap-3">
                <div className="w-10 shrink-0">
                  <BookCover cover_image={item.book.cover_image} title={item.book.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium text-slate-900">
                    {item.book.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.quantity} × {formatINR(item.unit_price)}
                  </p>
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {formatINR(item.line_total)}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">
                Subtotal ({itemCount} {itemCount === 1 ? "unit" : "units"})
              </dt>
              <dd className="font-medium text-slate-900">{formatINR(subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-900">Total</dt>
              <dd className="text-lg font-semibold text-slate-900">{formatINR(subtotal)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">No taxes or shipping charges are added.</p>
          <Link
            to="/cart"
            className="mt-3 block text-center text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Edit cart
          </Link>
        </aside>
      </div>
    </section>
  );
}
