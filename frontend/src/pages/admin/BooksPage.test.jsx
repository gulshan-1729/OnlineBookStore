import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "../../context/ToastContext";
import * as adminBookService from "../../services/adminBookService";
import * as genreService from "../../services/genreService";
import { formatINR } from "../../utils/format";
import BooksPage from "./BooksPage";

vi.mock("../../services/adminBookService", () => ({
  fetchAdminBooks: vi.fn(),
  fetchAdminBook: vi.fn(),
  createAdminBook: vi.fn(),
  updateAdminBook: vi.fn(),
  archiveAdminBook: vi.fn(),
}));

vi.mock("../../services/genreService", () => ({
  fetchGenres: vi.fn(),
}));

const GENRES = [
  { id: 1, name: "Fiction", book_count: 5 },
  { id: 2, name: "Classic", book_count: 2 },
];

const DUNE = {
  id: 1,
  title: "Dune",
  author: "Frank Herbert",
  price: "499.00",
  cover_image: "http://localhost/media/books/dune.jpg",
  genre: { id: 1, name: "Fiction" },
  stock_quantity: 10,
  in_stock: true,
  is_active: true,
};

const EMMA_ARCHIVED = {
  id: 2,
  title: "Emma",
  author: "Jane Austen",
  price: "250.50",
  cover_image: null,
  genre: { id: 2, name: "Classic" },
  stock_quantity: 0,
  in_stock: false,
  is_active: false,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <BooksPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

function makeBook(index) {
  return {
    ...DUNE,
    id: index,
    title: `Book ${index}`,
    author: "Author",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  adminBookService.fetchAdminBooks.mockResolvedValue({
    count: 2,
    results: [DUNE, EMMA_ARCHIVED],
  });
  genreService.fetchGenres.mockResolvedValue(GENRES);
});

describe("BooksPage", () => {
  it("shows a loading state before rendering books", async () => {
    let resolveFetch;
    adminBookService.fetchAdminBooks.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading books/i)).toBeInTheDocument();

    resolveFetch({ count: 1, results: [DUNE] });

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByText(/loading books/i)).not.toBeInTheDocument();
  });

  it("renders active and archived books with server values", async () => {
    renderPage();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getAllByText("Fiction").length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatINR("499.00")).length).toBeGreaterThan(0);
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();

    expect(screen.getByText("Emma")).toBeInTheDocument();
    expect(screen.getAllByText("Classic").length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatINR("250.50")).length).toBeGreaterThan(0);
    expect(screen.getByText("Archived")).toBeInTheDocument();

    expect(screen.getByAltText("Cover of Dune")).toBeInTheDocument();
    expect(screen.getByAltText("Placeholder cover for Emma")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Edit Dune" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Emma" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Dune" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Archive Emma" })
    ).not.toBeInTheDocument();
  });

  it("debounces title and author search and resets to page one", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.type(screen.getByLabelText(/search books/i), "herbert");

    await waitFor(
      () =>
        expect(adminBookService.fetchAdminBooks).toHaveBeenLastCalledWith({
          search: "herbert",
          genre: "",
          page: 1,
          pageSize: 12,
        }),
      { timeout: 2000 }
    );
  });

  it("filters by genre", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.selectOptions(screen.getByLabelText("Genre"), "2");

    await waitFor(() =>
      expect(adminBookService.fetchAdminBooks).toHaveBeenLastCalledWith({
        search: "",
        genre: "2",
        page: 1,
        pageSize: 12,
      })
    );
  });

  it("paginates with backend pages", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 12 }, (_, index) => makeBook(index + 1));
    adminBookService.fetchAdminBooks.mockImplementation(({ page: requested }) =>
      Promise.resolve(
        requested === 1
          ? { count: 13, results: firstPage }
          : { count: 13, results: [makeBook(13)] }
      )
    );
    renderPage();

    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText("Book 13")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(adminBookService.fetchAdminBooks).toHaveBeenLastCalledWith({
      search: "",
      genre: "",
      page: 2,
      pageSize: 12,
    });
  });

  it("shows an empty state for unmatched filters", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    adminBookService.fetchAdminBooks.mockResolvedValue({ count: 0, results: [] });
    await user.type(screen.getByLabelText(/search books/i), "zzz");

    expect(
      await screen.findByText(
        "No books match your search or filters.",
        undefined,
        { timeout: 2000 }
      )
    ).toBeInTheDocument();
  });

  it("shows a retryable error", async () => {
    const user = userEvent.setup();
    adminBookService.fetchAdminBooks
      .mockRejectedValueOnce({ response: { data: { detail: "Boom" } } })
      .mockResolvedValue({ count: 1, results: [DUNE] });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("creates a book with a cover and prevents duplicate submissions", async () => {
    const user = userEvent.setup();
    let resolveCreate;
    adminBookService.createAdminBook.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: /add book/i }));
    await user.type(screen.getByLabelText("Title"), "Hyperion");
    await user.type(screen.getByLabelText("Author"), "Dan Simmons");
    await user.type(screen.getByLabelText(/price \(inr\)/i), "599.50");
    await user.selectOptions(screen.getByLabelText("Genre", { selector: "#book-genre" }), "1");
    const cover = new File(["cover"], "hyperion.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Cover image"), cover);

    const submit = screen.getByRole("button", { name: /create book/i });
    const form = submit.closest("form");
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() =>
      expect(adminBookService.createAdminBook).toHaveBeenCalledTimes(1)
    );
    expect(adminBookService.createAdminBook).toHaveBeenCalledWith({
      title: "Hyperion",
      author: "Dan Simmons",
      price: "599.50",
      genre: 1,
      coverImage: cover,
    });

    resolveCreate({ id: 9 });

    expect(await screen.findByText("Book created.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: /add a book/i })).not.toBeInTheDocument()
    );
  });

  it("rejects invalid form values before calling the API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: /add book/i }));
    await user.click(screen.getByRole("button", { name: /create book/i }));

    expect(screen.getByText("Title is required.")).toBeInTheDocument();
    expect(screen.getByText("Author is required.")).toBeInTheDocument();
    expect(screen.getByText("Price is required.")).toBeInTheDocument();
    expect(screen.getByText("Choose a genre.")).toBeInTheDocument();
    expect(adminBookService.createAdminBook).not.toHaveBeenCalled();
  });

  it("edits an archived book with a full payload and keeps its cover untouched", async () => {
    const user = userEvent.setup();
    adminBookService.fetchAdminBook.mockResolvedValue(EMMA_ARCHIVED);
    adminBookService.updateAdminBook.mockResolvedValue({ id: 2 });
    renderPage();
    await screen.findByText("Emma");

    await user.click(screen.getByRole("button", { name: "Edit Emma" }));

    expect(await screen.findByRole("heading", { name: /edit book/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Emma");
    expect(screen.getByLabelText("Author")).toHaveValue("Jane Austen");
    expect(screen.getByLabelText(/price \(inr\)/i)).toHaveValue("250.50");
    expect(screen.getByLabelText("Genre", { selector: "#book-genre" })).toHaveValue("2");

    await user.clear(screen.getByLabelText(/price \(inr\)/i));
    await user.type(screen.getByLabelText(/price \(inr\)/i), "260.00");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(adminBookService.updateAdminBook).toHaveBeenCalledWith(2, {
        title: "Emma",
        author: "Jane Austen",
        price: "260.00",
        genre: 2,
        coverImage: null,
      })
    );
    expect(await screen.findByText("Book updated.")).toBeInTheDocument();
  });

  it("sends a replacement cover when one is selected", async () => {
    const user = userEvent.setup();
    adminBookService.fetchAdminBook.mockResolvedValue(DUNE);
    adminBookService.updateAdminBook.mockResolvedValue({ id: 1 });
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: "Edit Dune" }));
    await screen.findByRole("heading", { name: /edit book/i });

    const cover = new File(["cover"], "dune-new.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText("Cover image"), cover);
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(adminBookService.updateAdminBook).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ coverImage: cover, price: "499.00" })
      )
    );
  });

  it("requires confirmation before archiving and supports cancelling", async () => {
    const user = userEvent.setup();
    adminBookService.archiveAdminBook.mockResolvedValue({ detail: "Book archived." });
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: "Archive Dune" }));
    expect(screen.getByText(/archive “dune”\?/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel archive Dune" }));
    expect(adminBookService.archiveAdminBook).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Archive Dune" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archive Dune" }));
    await user.click(screen.getByRole("button", { name: "Confirm archive Dune" }));

    await waitFor(() =>
      expect(adminBookService.archiveAdminBook).toHaveBeenCalledWith(1)
    );
    expect(await screen.findByText("Book archived.")).toBeInTheDocument();
    await waitFor(() =>
      expect(adminBookService.fetchAdminBooks).toHaveBeenCalledTimes(2)
    );
  });

  it("shows server field errors from the save request", async () => {
    const user = userEvent.setup();
    adminBookService.createAdminBook.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: {
            title: ["A book with this title already exists."],
            cover_image: ["Unsupported image type."],
          },
        },
      },
    });
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getByRole("button", { name: /add book/i }));
    await user.type(screen.getByLabelText("Title"), "Dune");
    await user.type(screen.getByLabelText("Author"), "Frank Herbert");
    await user.type(screen.getByLabelText(/price \(inr\)/i), "499.00");
    await user.selectOptions(screen.getByLabelText("Genre", { selector: "#book-genre" }), "1");
    await user.click(screen.getByRole("button", { name: /create book/i }));

    expect(
      await screen.findByText("A book with this title already exists.")
    ).toBeInTheDocument();
    expect(screen.getByText("Unsupported image type.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /add a book/i })).toBeInTheDocument();
  });
});
