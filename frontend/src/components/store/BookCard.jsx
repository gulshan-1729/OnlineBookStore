import { Link } from "react-router-dom";

import { formatINR } from "../../utils/format";
import AddToCartButton from "./AddToCartButton";
import BookCover from "./BookCover";
import StockBadge from "./StockBadge";

export default function BookCard({ book }) {
  const { id, title, author, price, cover_image, genre, in_stock, stock_quantity } = book;

  return (
    <article className="relative flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
      <BookCover cover_image={cover_image} title={title} />
      <div className="mt-3 flex flex-1 flex-col">
        {genre?.name && (
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
            {genre.name}
          </p>
        )}
        <h3 className="mt-1 text-base font-semibold text-slate-900">
          <Link
            to={`/books/${id}`}
            className="break-words after:absolute after:inset-0 after:rounded-xl after:content-[''] hover:text-brand-700"
          >
            <span className="line-clamp-2">{title}</span>
          </Link>
        </h3>
        <p className="mt-1 line-clamp-1 text-sm text-slate-600">{author}</p>
        <div className="mt-auto space-y-3 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-semibold text-slate-900">{formatINR(price)}</p>
            <StockBadge in_stock={in_stock} stock_quantity={stock_quantity} />
          </div>
          <AddToCartButton book={book} fullWidth />
        </div>
      </div>
    </article>
  );
}
