import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

const sideLinkClass = ({ isActive }) =>
  `block rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? "bg-slate-900 text-white" : "text-slate-300 hover:bg-slate-800"
  }`;

const actionClass =
  "block w-full rounded-md px-3 py-2 text-left text-sm font-medium text-slate-300 hover:bg-slate-800";

export default function AdminLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900 focus:shadow-lg"
      >
        Skip to content
      </a>
      <aside className="bg-slate-950 p-4 md:w-56 md:shrink-0">
        <p className="mb-4 text-lg font-semibold text-white md:mb-6">Admin</p>
        <nav
          className="flex flex-wrap gap-1 md:block md:space-y-1"
          aria-label="Admin navigation"
        >
          <NavLink to="/admin" end className={sideLinkClass}>
            Dashboard
          </NavLink>
          <NavLink to="/admin/books" className={sideLinkClass}>
            Books
          </NavLink>
          <NavLink to="/admin/genres" className={sideLinkClass}>
            Genres
          </NavLink>
          <NavLink to="/admin/orders" className={sideLinkClass}>
            Orders
          </NavLink>
          <NavLink to="/admin/inventory" className={sideLinkClass}>
            Inventory
          </NavLink>
          <NavLink to="/admin/reports" className={sideLinkClass}>
            Reports
          </NavLink>
        </nav>
        <div className="mt-4 space-y-1 border-t border-slate-800 pt-4">
          <Link to="/" className={actionClass}>
            View Store
          </Link>
          <button type="button" onClick={handleLogout} className={actionClass}>
            Sign out
          </button>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="flex-1 p-4 sm:p-8">
        <Outlet />
      </main>
    </div>
  );
}
