import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Pagination from "../../components/store/Pagination";
import {
  fetchAdminOrder,
  fetchAdminOrders,
  fetchAdminOrderStatuses,
} from "../../services/adminOrderService";
import { paymentMethodLabel } from "../../services/checkoutService";
import { firstFieldError, getApiErrorMessage, getFieldErrors } from "../../utils/apiError";
import { formatDate, formatINR } from "../../utils/format";

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;

const selectClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

function paymentBadgeClass(isPaid) {
  return isPaid
    ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
    : "inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800";
}

function unitsLabel(order) {
  const items = Number(order.item_count) || 0;
  const units = Number(order.total_quantity) || 0;
  return `${items} ${items === 1 ? "item" : "items"} · ${units} ${
    units === 1 ? "unit" : "units"
  }`;
}

export default function AdminOrdersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [isPaid, setIsPaid] = useState("");
  const [dateFromInput, setDateFromInput] = useState("");
  const [dateToInput, setDateToInput] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [statuses, setStatuses] = useState([]);
  const [statusesError, setStatusesError] = useState("");
  const [statusesReloadToken, setStatusesReloadToken] = useState(0);
  const [customerNames, setCustomerNames] = useState({});

  const searchRef = useRef("");

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      if (next === searchRef.current) {
        return;
      }
      searchRef.current = next;
      setLoading(true);
      setError("");
      setFilterError("");
      setSearch(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminOrders({
      search,
      status,
      isPaid,
      dateFrom,
      dateTo,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((data) => {
        if (cancelled) {
          return;
        }
        setOrders(Array.isArray(data?.results) ? data.results : []);
        setCount(Number(data?.count) || 0);
      })
      .catch((requestError) => {
        if (cancelled) {
          return;
        }
        setOrders([]);
        setCount(0);
        const fields = getFieldErrors(requestError);
        const dateMessage =
          firstFieldError(fields, "date_from") || firstFieldError(fields, "date_to");
        setError(
          dateMessage || getApiErrorMessage(requestError, "Unable to load orders.")
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [search, status, isPaid, dateFrom, dateTo, page, reloadToken]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminOrderStatuses()
      .then((data) => {
        if (!cancelled) {
          setStatuses(Array.isArray(data) ? data : []);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setStatuses([]);
          setStatusesError(
            getApiErrorMessage(requestError, "Unable to load order statuses.")
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [statusesReloadToken]);

  useEffect(() => {
    if (orders.length === 0) {
      return undefined;
    }
    let cancelled = false;
    Promise.allSettled(orders.map((order) => fetchAdminOrder(order.id))).then(
      (results) => {
        if (cancelled) {
          return;
        }
        const names = {};
        results.forEach((result, index) => {
          const name = result.status === "fulfilled" ? result.value?.customer_name : "";
          if (typeof name === "string" && name.trim()) {
            names[orders[index].id] = name;
          }
        });
        setCustomerNames((current) => ({ ...current, ...names }));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [orders]);

  const beginFilterChange = () => {
    setLoading(true);
    setError("");
    setFilterError("");
    setPage(1);
  };

  const changeStatus = (event) => {
    const value = event.target.value;
    if (value === status) {
      return;
    }
    beginFilterChange();
    setStatus(value);
  };

  const changePaid = (event) => {
    const value = event.target.value;
    if (value === isPaid) {
      return;
    }
    beginFilterChange();
    setIsPaid(value);
  };

  const changeDateFrom = (value) => {
    setDateFromInput(value);
    if (value && dateToInput && value > dateToInput) {
      setFilterError("The start date must be on or before the end date.");
      return;
    }
    setFilterError("");
    if (value === dateFrom) {
      return;
    }
    setLoading(true);
    setError("");
    setPage(1);
    setDateFrom(value);
  };

  const changeDateTo = (value) => {
    setDateToInput(value);
    if (value && dateFromInput && value < dateFromInput) {
      setFilterError("The end date must be on or after the start date.");
      return;
    }
    setFilterError("");
    if (value === dateTo) {
      return;
    }
    setLoading(true);
    setError("");
    setPage(1);
    setDateTo(value);
  };

  const goToPage = (nextPage) => {
    if (nextPage === page) {
      return;
    }
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setReloadToken((token) => token + 1);
  };

  const retryStatuses = () => {
    setStatusesError("");
    setStatusesReloadToken((token) => token + 1);
  };

  const hasFilters = Boolean(search || status || isPaid || dateFrom || dateTo);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Orders</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          All customer orders, newest first. Status changes and restocking are handled by the
          server.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="xl:col-span-2">
          <label htmlFor="orders-search" className="block text-sm font-medium text-slate-700">
            Search orders
          </label>
          <input
            id="orders-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Order number, customer name, email or phone"
            className={selectClass}
          />
        </div>
        <div>
          <label htmlFor="orders-status" className="block text-sm font-medium text-slate-700">
            Status
          </label>
          <select
            id="orders-status"
            value={status}
            onChange={changeStatus}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {statuses.map((statusOption) => (
              <option key={statusOption.id} value={statusOption.code}>
                {statusOption.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="orders-paid" className="block text-sm font-medium text-slate-700">
            Payment status
          </label>
          <select
            id="orders-paid"
            value={isPaid}
            onChange={changePaid}
            className={selectClass}
          >
            <option value="">All payments</option>
            <option value="true">Paid</option>
            <option value="false">Unpaid</option>
          </select>
        </div>
        <div>
          <label htmlFor="orders-date-from" className="block text-sm font-medium text-slate-700">
            From date
          </label>
          <input
            id="orders-date-from"
            type="date"
            value={dateFromInput}
            onChange={(event) => changeDateFrom(event.target.value)}
            className={selectClass}
          />
        </div>
        <div>
          <label htmlFor="orders-date-to" className="block text-sm font-medium text-slate-700">
            To date
          </label>
          <input
            id="orders-date-to"
            type="date"
            value={dateToInput}
            onChange={(event) => changeDateTo(event.target.value)}
            className={selectClass}
          />
        </div>
      </div>

      {statusesError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {statusesError}{" "}
          <button type="button" onClick={retryStatuses} className="font-medium underline">
            Retry
          </button>
        </p>
      )}

      {filterError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {filterError}
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 rounded-md border border-red-300 px-3 py-1 text-sm font-medium text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-slate-500">Loading orders…</p>
      ) : (
        !error && (
          <>
            {orders.length === 0 ? (
              <p className="rounded-md bg-white px-4 py-6 text-center text-sm text-slate-500 shadow-sm">
                {hasFilters ? "No orders match the current filters." : "No orders yet."}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Order
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Placed
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Payment
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Items
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Total
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td className="px-4 py-3 font-mono font-medium text-slate-900">
                          {order.order_number}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {customerNames[order.id] || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDate(order.created_at)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {order.status?.name || "Unknown"}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-700">
                            {paymentMethodLabel(order.payment_method)}
                          </p>
                          <span className={paymentBadgeClass(order.is_paid)}>
                            {order.is_paid ? "Paid" : "Unpaid"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{unitsLabel(order)}</td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {formatINR(order.subtotal)}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/admin/orders/${order.id}`}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View Details
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <Pagination
              currentPage={page}
              totalCount={count}
              pageSize={PAGE_SIZE}
              onPageChange={goToPage}
            />
          </>
        )
      )}
    </section>
  );
}
