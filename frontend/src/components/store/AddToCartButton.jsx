import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useToast } from "../../context/ToastContext";
import { MAX_LINE_QUANTITY } from "../../services/cartService";
import { getCartErrorMessage } from "../../utils/cartError";

export default function AddToCartButton({ book, quantity = 1, fullWidth = false }) {
  const { user } = useAuth();
  const { addItem, isPending } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const pending = isPending(book.id);
  const stock = Number.isFinite(book.stock_quantity) ? book.stock_quantity : 0;
  const soldOut = !book.in_stock || stock < 1;
  const requested = Math.min(Math.max(1, quantity), Math.max(1, Math.min(stock, MAX_LINE_QUANTITY)));

  const handleAdd = async () => {
    if (!user) {
      showToast("Please sign in to add books to your cart.", "info");
      navigate("/login", { state: { from: location.pathname } });
      return;
    }
    try {
      await addItem(book.id, requested);
      showToast(`Added “${book.title}” to your cart.`, "success");
    } catch (error) {
      showToast(getCartErrorMessage(error), "error");
    }
  };

  return (
    <button
      type="button"
      onClick={handleAdd}
      disabled={soldOut || pending}
      className={`relative z-10 inline-flex items-center justify-center rounded-md bg-brand-600 font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 ${
        fullWidth ? "w-full px-4 py-2 text-sm" : "px-3 py-1.5 text-sm"
      }`}
    >
      {soldOut ? "Out of stock" : pending ? "Adding…" : "Add to cart"}
    </button>
  );
}
