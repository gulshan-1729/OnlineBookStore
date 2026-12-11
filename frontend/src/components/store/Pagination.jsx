const buttonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1 font-medium disabled:opacity-50";

export default function Pagination({ currentPage = 1, totalCount = 0, pageSize = 12, onPageChange }) {
  const count = Number(totalCount);
  const size = Number(pageSize);
  const hasItems = Number.isFinite(count) && count > 0;
  const validSize = Number.isInteger(size) && size > 0;

  if (!hasItems || !validSize) {
    return null;
  }

  const totalPages = Math.ceil(count / size);
  const requested = Number(currentPage);
  const page = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 1), totalPages)
    : 1;

  const goTo = (target) => {
    if (typeof onPageChange !== "function") {
      return;
    }
    if (!Number.isInteger(target) || target < 1 || target > totalPages || target === page) {
      return;
    }
    onPageChange(target);
  };

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between text-sm text-slate-600">
      <span>
        Page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => goTo(page - 1)}
          disabled={page <= 1}
          className={buttonClass}
        >
          Previous
        </button>
        <button
          type="button"
          onClick={() => goTo(page + 1)}
          disabled={page >= totalPages}
          className={buttonClass}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
