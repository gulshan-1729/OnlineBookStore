import { useState } from "react";

import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";
import { formatDate } from "../../utils/format";
import ChangePasswordForm from "./ChangePasswordForm";

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    full_name: user?.full_name || "",
    phone_number: user?.phone_number || "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    setErrors({});
    setSubmitting(true);
    try {
      await updateProfile({
        full_name: form.full_name.trim(),
        phone_number: form.phone_number.trim(),
      });
      showToast("Profile updated.", "success");
    } catch (error) {
      const fields = getFieldErrors(error);
      setErrors({
        full_name: firstFieldError(fields, "full_name"),
        phone_number: firstFieldError(fields, "phone_number"),
      });
      setFormError(getApiErrorMessage(error, "Unable to update the profile."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">My account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Signed in as <span className="font-medium">{user?.email}</span>
          <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
            {user?.role}
          </span>
        </p>
        <p className="mt-1 text-sm text-slate-500">Member since {formatDate(user?.date_joined)}</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Profile details</h2>
        <p className="mt-1 text-sm text-slate-500">
          Your email address cannot be changed in the MVP.
        </p>
        {formError && (
          <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </p>
        )}
        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700">
              Full name
            </label>
            <input
              id="profile-name"
              name="full_name"
              type="text"
              autoComplete="name"
              value={form.full_name}
              onChange={handleChange}
              className={inputClass}
            />
            {errors.full_name && <p className="mt-1 text-sm text-red-600">{errors.full_name}</p>}
          </div>
          <div>
            <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700">
              Phone number
            </label>
            <input
              id="profile-phone"
              name="phone_number"
              type="tel"
              autoComplete="tel"
              value={form.phone_number}
              onChange={handleChange}
              className={inputClass}
            />
            {errors.phone_number && (
              <p className="mt-1 text-sm text-red-600">{errors.phone_number}</p>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
          >
            {submitting ? "Saving…" : "Save changes"}
          </button>
        </form>
      </div>

      <ChangePasswordForm />
    </section>
  );
}