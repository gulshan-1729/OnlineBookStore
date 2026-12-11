import { formatINR } from "../../utils/format";

const WIDTH = 720;
const HEIGHT = 260;
const PADDING = { top: 28, right: 28, bottom: 44, left: 68 };
const PLOT_WIDTH = WIDTH - PADDING.left - PADDING.right;
const PLOT_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;

function formatChartDate(value) {
  if (!value) {
    return "";
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatAxisValue(value) {
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }
  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(1)}k`;
  }
  return `₹${Math.round(value)}`;
}

export default function SalesOverviewCard({ points = [], startDate, endDate }) {
  const chartPoints = points.map((point) => ({
    ...point,
    revenueValue: Number(point.revenue) || 0,
    orderCount: Number(point.order_count) || 0,
  }));
  const totalRevenue = chartPoints.reduce((total, point) => total + point.revenueValue, 0);
  const totalOrders = chartPoints.reduce((total, point) => total + point.orderCount, 0);
  const maxRevenue = Math.max(...chartPoints.map((point) => point.revenueValue), 0);
  const hasRevenue = maxRevenue > 0;
  const scaleMax = hasRevenue ? maxRevenue : 1;
  const baseline = PADDING.top + PLOT_HEIGHT;

  const xAt = (index) => {
    if (chartPoints.length <= 1) {
      return PADDING.left + PLOT_WIDTH / 2;
    }
    return PADDING.left + (index / (chartPoints.length - 1)) * PLOT_WIDTH;
  };
  const yAt = (value) =>
    PADDING.top + PLOT_HEIGHT - (value / scaleMax) * PLOT_HEIGHT;

  const coordinates = chartPoints.map((point, index) => ({
    ...point,
    x: xAt(index),
    y: yAt(point.revenueValue),
  }));
  const linePath = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  const areaPath = coordinates.length
    ? `${linePath} L ${coordinates[coordinates.length - 1].x} ${baseline} L ${
        coordinates[0].x
      } ${baseline} Z`
    : "";

  const chartDescription = `Paid revenue from ${startDate} to ${endDate} UTC. Total ${formatINR(
    totalRevenue
  )} across ${totalOrders} paid ${totalOrders === 1 ? "order" : "orders"}.`;

  return (
    <section
      aria-labelledby="sales-overview-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="sales-overview-heading" className="text-lg font-semibold text-slate-900">
            Paid revenue
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {startDate} to {endDate} (UTC)
          </p>
        </div>
        <div className="flex gap-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Period revenue
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {formatINR(totalRevenue)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Paid orders
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{totalOrders}</p>
          </div>
        </div>
      </div>

      {chartPoints.length === 0 ? (
        <p className="mt-6 rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No sales data is available for this period.
        </p>
      ) : (
        <>
          <figure className="mt-5">
            <figcaption className="sr-only">
              Daily paid revenue and order counts from {startDate} to {endDate} UTC.
            </figcaption>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="h-auto w-full"
              role="img"
              aria-labelledby="sales-chart-title"
              aria-describedby="sales-chart-description"
            >
              <title id="sales-chart-title">Paid revenue by day</title>
              <desc id="sales-chart-description">{chartDescription}</desc>

              {hasRevenue
                ? [0, 0.5, 1].map((step) => {
                    const y = PADDING.top + PLOT_HEIGHT - step * PLOT_HEIGHT;
                    return (
                      <g key={step}>
                        <line
                          x1={PADDING.left}
                          y1={y}
                          x2={WIDTH - PADDING.right}
                          y2={y}
                          className="stroke-slate-200"
                          strokeDasharray={step === 0 ? undefined : "4 4"}
                        />
                        <text
                          x={PADDING.left - 10}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="11"
                          fill="#64748b"
                        >
                          {formatAxisValue(scaleMax * step)}
                        </text>
                      </g>
                    );
                  })
                : (
                  <line
                    x1={PADDING.left}
                    y1={baseline}
                    x2={WIDTH - PADDING.right}
                    y2={baseline}
                    className="stroke-slate-300"
                  />
                )}

              <path d={areaPath} className="fill-brand-100" opacity="0.85" />
              <path
                d={linePath}
                fill="none"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-brand-600"
              />

              {coordinates.map((point) => (
                <g key={point.date}>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="4"
                    strokeWidth="2"
                    className="fill-white stroke-brand-600"
                  >
                    <title>
                      {point.date}: {formatINR(point.revenueValue)}, {point.orderCount}{" "}
                      {point.orderCount === 1 ? "order" : "orders"}
                    </title>
                  </circle>
                  <text
                    x={point.x}
                    y={HEIGHT - 14}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#64748b"
                  >
                    {formatChartDate(point.date)}
                  </text>
                </g>
              ))}
            </svg>
          </figure>

          {!hasRevenue && (
            <p role="status" className="mt-2 text-sm text-slate-500">
              No paid sales in this period.
            </p>
          )}

          <table className="sr-only">
            <caption>Daily paid revenue</caption>
            <thead>
              <tr>
                <th scope="col">Date (UTC)</th>
                <th scope="col">Revenue</th>
                <th scope="col">Paid orders</th>
              </tr>
            </thead>
            <tbody>
              {chartPoints.map((point) => (
                <tr key={point.date}>
                  <td>{point.date}</td>
                  <td>{formatINR(point.revenueValue)}</td>
                  <td>{point.orderCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
