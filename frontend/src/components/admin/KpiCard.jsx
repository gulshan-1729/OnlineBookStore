const ACCENT_CLASSES = {
  brand: "bg-brand-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  violet: "bg-violet-500",
};

export default function KpiCard({ label, value, hint, accent = "brand" }) {
  return (
    <article className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div
        className={`absolute inset-x-0 top-0 h-1 ${ACCENT_CLASSES[accent] ?? ACCENT_CLASSES.brand}`}
        aria-hidden="true"
      />
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</h2>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
    </article>
  );
}
