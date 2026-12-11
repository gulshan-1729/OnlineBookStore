import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";

const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export default function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const validate = () => {
    const next = {};
    if (!form.current_password) {
      next.current_password = "Current password is required.";
    }
    if (!form.new_password) {
      next.new_password = "New password is required.";
    } else if (form.new_password.length < 12) {
      next.new_password = "Password must be at least 12 characters.";
    }
    if (form.confirm !== form.new_password) {
      next.confirm = "Passwords do not match.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      await changePassword({
        current_password: form.current_password,
        new_password: form.new_password,
      });
      showToast("Password updated. Please sign in again.", "success");
      navigate("/login", { replace: true });
    } catch (error) {
      const fields = getFieldErrors(error);
      setErrors({
        current_password: firstFieldError(fields, "current_password"),
        new_password: firstFieldError(fields, "new_password"),
      });
      setFormError(getApiErrorMessage(error, "Unable to change the password."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">Change password</h2>
      <p className="mt-1 text-sm text-slate-500">
        Changing your password signs out all sessions, including this one.
      </p>
      {formError && (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </p>
      )}
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <div>
          <label htmlFor="current-password" className="block text-sm font-medium text-slate-700">
            Current password
          </label>
          <input
            id="current-password"
            name="current_password"
            type="password"
            autoComplete="current-password"
            value={form.current_password}
            onChange={handleChange}
            className={inputClass}
          />
          {errors.current_password && (
            <p className="mt-1 text-sm text-red-600">{errors.current_password}</p>
          )}
        </div>
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">
            New password
          </label>
          <input
            id="new-password"
            name="new_password"
            type="password"
            autoComplete="new-password"
            value={form.new_password}
            onChange={handleChange}
            className={inputClass}
          />
          {errors.new_password && <p className="mt-1 text-sm text-red-600">{errors.new_password}</p>}
        </div>
        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            name="confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={handleChange}
            className={inputClass}
          />
          {errors.confirm && <p className="mt-1 text-sm text-red-600">{errors.confirm}</p>}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {submitting ? "Updating…" : "Change password"}
        </button>
      </form>
    </div>
  );
}