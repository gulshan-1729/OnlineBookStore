import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

import AdminRoute from "./AdminRoute";
import ProtectedRoute from "./ProtectedRoute";
import AdminLayout from "../layouts/AdminLayout";
import AuthLayout from "../layouts/AuthLayout";
import StoreLayout from "../layouts/StoreLayout";
import AdminOrderDetailPage from "../pages/admin/AdminOrderDetailPage";
import AdminOrdersPage from "../pages/admin/AdminOrdersPage";
import BooksPage from "../pages/admin/BooksPage";
import DashboardPage from "../pages/admin/DashboardPage";
import GenresPage from "../pages/admin/GenresPage";
import InventoryPage from "../pages/admin/InventoryPage";
import ReportsPage from "../pages/admin/ReportsPage";
import CartPage from "../pages/customer/CartPage";
import CheckoutPage from "../pages/customer/CheckoutPage";
import OrderConfirmationPage from "../pages/customer/OrderConfirmationPage";
import OrderDetailPage from "../pages/customer/OrderDetailPage";
import OrdersPage from "../pages/customer/OrdersPage";
import ProfilePage from "../pages/customer/ProfilePage";
import BookDetailPage from "../pages/public/BookDetailPage";
import CatalogPage from "../pages/public/CatalogPage";
import HomePage from "../pages/public/HomePage";
import LoginPage from "../pages/public/LoginPage";
import NotFoundPage from "../pages/public/NotFoundPage";
import RegisterPage from "../pages/public/RegisterPage";

const STATIC_TITLES = {
  "/": "Home",
  "/catalog": "Catalog",
  "/login": "Sign In",
  "/register": "Create Account",
  "/account": "Account",
  "/cart": "Cart",
  "/checkout": "Checkout",
  "/checkout/success": "Order Confirmed",
  "/orders": "My Orders",
};

function titleForPath(pathname) {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (STATIC_TITLES[normalized]) {
    return STATIC_TITLES[normalized];
  }
  if (/^\/books\/[^/]+$/.test(normalized)) {
    return "Book Details";
  }
  if (/^\/orders\/[^/]+$/.test(normalized)) {
    return "Order Details";
  }
  if (normalized === "/admin" || normalized.startsWith("/admin/")) {
    return "Admin";
  }
  return "Not Found";
}

function DocumentTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = `${titleForPath(pathname)} — Online Book Store`;
  }, [pathname]);

  return null;
}

export default function AppRoutes() {
  return (
    <>
      <DocumentTitle />
      <Routes>
        <Route element={<StoreLayout />}>
          <Route index element={<HomePage />} />
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="books/:id" element={<BookDetailPage />} />
          <Route
            path="cart"
            element={
              <ProtectedRoute>
                <CartPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="checkout"
            element={
              <ProtectedRoute>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="checkout/success"
            element={
              <ProtectedRoute>
                <OrderConfirmationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="account"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="orders"
            element={
              <ProtectedRoute>
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="orders/:id"
            element={
              <ProtectedRoute>
                <OrderDetailPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>

        <Route
          path="admin"
          element={
            <AdminRoute>
              <AdminLayout />
            </AdminRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="books" element={<BooksPage />} />
          <Route path="genres" element={<GenresPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="orders/:id" element={<AdminOrderDetailPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
