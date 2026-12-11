const availableClass =
  "inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-600/20";
const unavailableClass =
  "inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-400/30";

export default function StockBadge({ in_stock, stock_quantity }) {
  const available = in_stock === true;
  const showQuantity =
    available && Number.isInteger(stock_quantity) && stock_quantity > 0;

  return (
    <span className={available ? availableClass : unavailableClass}>
      {available ? (showQuantity ? `In stock (${stock_quantity})` : "In stock") : "Out of stock"}
    </span>
  );
}
