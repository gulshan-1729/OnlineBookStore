import { StrictMode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../../context/AuthContext";
import { CartProvider } from "../../context/CartContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import { fetchBooks } from "../../services/bookService";
import * as cartService from "../../services/cartService";
import { fetchGenres } from "../../services/genreService";
import CatalogPage from "./CatalogPage";

vi.mock("../../services/bookService", () => ({
  fetchBooks: vi.fn(),
  fetchBookById: vi.fn(),
}));

vi.mock("../../services/genreService", () => ({
  fetchGenres: vi.fn(),
}));

vi.mock("../../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../../services/cartService", () => ({
  MAX_LINE_QUANTITY: 99,
  fetchCart: vi.fn(),
  addCartItem: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  clearCart: vi.fn(),
}));

const GENRES = [
  { id: 1, name: "Fiction", book_count: 4 },
  { id: 2, name: "Science", book_count: 2 },
];

function makeBook(overrides = {}) {
  return {
    id: 1,
    title: "Dune",
    author: "Frank Herbert",
    price: "499.00",
    cover_image: null,
    genre: { id: 1, name: "Fiction" },
    stock_quantity: 3,
    in_stock: true,
    ...overrides,
  };
}

function booksResponse(results, count = results.length) {
  return { count, next: null, previous: null, results };
}

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function NavButtons() {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Go forward
      </button>
    </div>
  );
}

function renderCatalog(initialEntries = ["/catalog"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialEntries.length - 1}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/catalog" element={<CatalogPage />} />
            </Routes>
            <LocationDisplay />
            <NavButtons />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

afterEach(async () => {
  await act(async () => {});
});

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockRejectedValue(new Error("no session"));
  cartService.fetchCart.mockResolvedValue({
    id: null,
    items: [],
    item_count: 0,
    total_quantity: 0,
    subtotal: "0.00",
  });
  fetchGenres.mockResolvedValue(GENRES);
  fetchBooks.mockResolvedValue(booksResponse([makeBook()]));
});

describe("CatalogPage", () => {
  it("shows an initial loading state", async () => {
    fetchBooks.mockReturnValue(new Promise(() => {}));
    fetchGenres.mockReturnValue(new Promise(() => {}));

    renderCatalog();
    await act(async () => {});

    expect(screen.getByText("Loading books…")).toBeInTheDocument();
    expect(screen.getByText("Loading genres…")).toBeInTheDocument();
  });

  it("renders books from the API with the default request parameters", async () => {
    renderCatalog();

    expect(await screen.findByRole("link", { name: "Dune" })).toHaveAttribute(
      "href",
      "/books/1"
    );
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText(/₹499/)).toBeInTheDocument();
    expect(screen.getByText("In stock (3)")).toBeInTheDocument();
    expect(fetchBooks).toHaveBeenCalledWith({ page: 1, page_size: 12, ordering: "title" });
    expect(fetchGenres).toHaveBeenCalledTimes(1);
  });

  it("populates the genre filter and resets the page when changed", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog(["/catalog?page=3"]);
    await screen.findByRole("link", { name: "Dune" });
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Fiction" })).toBeInTheDocument()
    );

    expect(screen.getByRole("option", { name: "All genres" })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: /genre/i }), "2");

    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 12,
        ordering: "title",
        genre: "2",
      })
    );
    expect(screen.getByTestId("location")).toHaveTextContent("genre=2");
    expect(screen.getByTestId("location")).not.toHaveTextContent("page=");
  });

  it("debounces search, updates the URL, and resets the page", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog(["/catalog?page=2"]);
    await screen.findByRole("link", { name: "Dune" });

    await user.type(screen.getByRole("searchbox", { name: /search books/i }), "dune");

    expect(fetchBooks).not.toHaveBeenCalledWith(
      expect.objectContaining({ search: "dune" })
    );
    expect(screen.getByTestId("location")).toHaveTextContent("q=dune");

    await waitFor(
      () =>
        expect(fetchBooks).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: "dune", page: 1 })
        ),
      { timeout: 2000 }
    );
    expect(fetchBooks).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("location")).not.toHaveTextContent("page=");
  });

  it("supports the four allow-listed sort orders and resets the page", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog(["/catalog?page=2"]);
    await screen.findByRole("link", { name: "Dune" });

    const sort = screen.getByRole("combobox", { name: /sort by/i });
    const cases = [
      ["-title", "Title Z–A"],
      ["price", "Price: Low to High"],
      ["-price", "Price: High to Low"],
      ["title", "Title A–Z"],
    ];

    for (const [value, label] of cases) {
      await user.selectOptions(sort, value);
      await waitFor(() =>
        expect(fetchBooks).toHaveBeenLastCalledWith(
          expect.objectContaining({ ordering: value, page: 1 })
        )
      );
      expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
    }

    expect(screen.getByTestId("location")).not.toHaveTextContent("page=");
    expect(screen.getByTestId("location")).not.toHaveTextContent("ordering=");
  });

  it("paginates using the server count", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog();
    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );
    expect(screen.getByTestId("location")).toHaveTextContent("page=2");

    await user.click(screen.getByRole("button", { name: /previous/i }));
    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
    );
    expect(screen.getByTestId("location")).not.toHaveTextContent("page=");
  });

  it("initializes filters and pagination from the URL", async () => {
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog(["/catalog?q=dune&genre=2&ordering=-price&page=2"]);
    await screen.findByRole("link", { name: "Dune" });

    expect(fetchBooks).toHaveBeenCalledWith({
      page: 2,
      page_size: 12,
      ordering: "-price",
      search: "dune",
      genre: "2",
    });
    expect(screen.getByRole("searchbox", { name: /search books/i })).toHaveValue("dune");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Science" })).toBeInTheDocument()
    );
    expect(screen.getByRole("combobox", { name: /genre/i })).toHaveValue("2");
    expect(screen.getByRole("combobox", { name: /sort by/i })).toHaveValue("-price");
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("restores state on browser back and forward", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([makeBook()], 30));

    renderCatalog(["/catalog", "/catalog?page=2"]);
    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );

    await user.click(screen.getByRole("button", { name: /go back/i }));
    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
    );
    expect(screen.getByTestId("location")).not.toHaveTextContent("page=");

    await user.click(screen.getByRole("button", { name: /go forward/i }));
    await waitFor(() =>
      expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );
  });

  it("shows an empty catalog message", async () => {
    fetchBooks.mockResolvedValue(booksResponse([], 0));

    renderCatalog();

    expect(await screen.findByText("The catalog is empty right now.")).toBeInTheDocument();
  });

  it("shows a no-match message when filters return nothing", async () => {
    fetchBooks.mockResolvedValue(booksResponse([], 0));

    renderCatalog(["/catalog?q=zzz"]);

    expect(
      await screen.findByText("No books match your search or filters.")
    ).toBeInTheDocument();
  });

  it("shows a book error and retries the request", async () => {
    const user = userEvent.setup();
    fetchBooks
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue(booksResponse([makeBook()]));

    renderCatalog();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to load books.");

    await user.click(within(alert).getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("link", { name: "Dune" })).toBeInTheDocument();
    expect(fetchBooks).toHaveBeenCalledTimes(2);
  });

  it("keeps books usable when genres fail to load", async () => {
    fetchGenres.mockRejectedValue(new Error("down"));

    renderCatalog();

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load genres.");
    expect(await screen.findByRole("link", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "All genres" })).toBeInTheDocument();
  });

  it("keeps the URL genre visible when the genre list fails to load", async () => {
    fetchGenres.mockRejectedValue(new Error("down"));

    renderCatalog(["/catalog?genre=2"]);
    await screen.findByRole("link", { name: "Dune" });

    expect(
      await screen.findByRole("option", { name: "Selected genre (ID: 2)" })
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /genre/i })).toHaveValue("2");
    expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ genre: "2" }));
    expect(screen.queryByRole("option", { name: "Fiction" })).not.toBeInTheDocument();
  });

  it("shows the real genre name after retrying a failed genre list", async () => {
    const user = userEvent.setup();
    fetchGenres.mockRejectedValueOnce(new Error("down")).mockResolvedValue(GENRES);

    renderCatalog(["/catalog?genre=2"]);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to load genres.");
    expect(screen.getByRole("option", { name: "Selected genre (ID: 2)" })).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("option", { name: "Fiction" })).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Selected genre (ID: 2)" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /genre/i })).toHaveValue("2");
    expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ genre: "2" }));
  });

  it("corrects an out-of-range page to the last valid page", async () => {
    fetchBooks.mockImplementation((params) =>
      Promise.resolve(
        params.page === 5 ? booksResponse([], 30) : booksResponse([makeBook()], 30)
      )
    );

    renderCatalog(["/catalog?page=5"]);

    expect(await screen.findByRole("link", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("page=3");
    expect(fetchBooks).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));
    expect(fetchBooks).toHaveBeenCalledTimes(2);
  });

  it("ignores unsupported ordering values and strips them from the URL", async () => {
    renderCatalog(["/catalog?ordering=bogus"]);

    await screen.findByRole("link", { name: "Dune" });

    expect(fetchBooks).toHaveBeenCalledWith({ page: 1, page_size: 12, ordering: "title" });
    await waitFor(() =>
      expect(screen.getByTestId("location")).not.toHaveTextContent("ordering=")
    );
  });

  it("makes a single request per key under StrictMode", async () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/catalog"]}>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <Routes>
                  <Route path="/catalog" element={<CatalogPage />} />
                </Routes>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </StrictMode>
    );

    await screen.findByRole("link", { name: "Dune" });

    expect(fetchBooks).toHaveBeenCalledTimes(1);
    expect(fetchGenres).toHaveBeenCalledTimes(1);
  });
});
