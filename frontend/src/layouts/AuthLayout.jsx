import { Link, Outlet } from "react-router-dom";

export default function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4 py-10">
      <Link to="/" className="mb-6 text-2xl font-semibold text-slate-900">
        Book<span className="text-brand-600">Store</span>
      </Link>
      <main
        id="main"
        tabIndex={-1}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <Outlet />
      </main>
    </div>
  );
}
