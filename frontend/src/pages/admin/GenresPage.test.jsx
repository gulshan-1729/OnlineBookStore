import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "../../context/ToastContext";
import * as adminGenreService from "../../services/adminGenreService";
import GenresPage from "./GenresPage";

vi.mock("../../services/adminGenreService", () => ({
  fetchGenres: vi.fn(),
  createGenre: vi.fn(),
  updateGenre: vi.fn(),
  deleteGenre: vi.fn(),
}));

const GENRES = [
  { id: 1, name: "Fiction", book_count: 3 },
  { id: 2, name: "Poetry", book_count: 0 },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <GenresPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  adminGenreService.fetchGenres.mockResolvedValue(GENRES);
});

describe("GenresPage", () => {
  it("shows a loading state before rendering genres", async () => {
    let resolveFetch;
    adminGenreService.fetchGenres.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading genres/i)).toBeInTheDocument();

    resolveFetch(GENRES);

    expect(await screen.findByText("Fiction")).toBeInTheDocument();
    expect(screen.queryByText(/loading genres/i)).not.toBeInTheDocument();
  });

  it("lists genres with their book counts", async () => {
    renderPage();

    expect(await screen.findByText("Fiction")).toBeInTheDocument();
    expect(screen.getByText("Poetry")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Fiction" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete Poetry" })).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    adminGenreService.fetchGenres.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("No genres yet.")).toBeInTheDocument();
  });

  it("shows a retryable error", async () => {
    const user = userEvent.setup();
    adminGenreService.fetchGenres
      .mockRejectedValueOnce({ response: { data: { detail: "Boom" } } })
      .mockResolvedValue(GENRES);
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Fiction")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("creates a genre once and shows a success toast", async () => {
    const user = userEvent.setup();
    let resolveCreate;
    adminGenreService.createGenre.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    renderPage();
    await screen.findByText("Fiction");

    await user.click(screen.getByRole("button", { name: /add genre/i }));
    await user.type(screen.getByLabelText("Name"), "History");

    const form = screen.getByRole("button", { name: /create genre/i }).closest("form");
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(adminGenreService.createGenre).toHaveBeenCalledTimes(1);
    expect(adminGenreService.createGenre).toHaveBeenCalledWith("History");

    resolveCreate({ id: 3, name: "History" });

    expect(await screen.findByText("Genre created.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: /add a genre/i })).not.toBeInTheDocument()
    );
    expect(adminGenreService.fetchGenres).toHaveBeenCalledTimes(2);
  });

  it("rejects an empty name before calling the API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Fiction");

    await user.click(screen.getByRole("button", { name: /add genre/i }));
    await user.click(screen.getByRole("button", { name: /create genre/i }));

    expect(screen.getByText("Genre name is required.")).toBeInTheDocument();
    expect(adminGenreService.createGenre).not.toHaveBeenCalled();
  });

  it("edits a genre", async () => {
    const user = userEvent.setup();
    adminGenreService.updateGenre.mockResolvedValue({ id: 2, name: "Verse" });
    renderPage();
    await screen.findByText("Poetry");

    await user.click(screen.getByRole("button", { name: "Edit Poetry" }));

    const nameInput = screen.getByLabelText("Name");
    expect(nameInput).toHaveValue("Poetry");
    await user.clear(nameInput);
    await user.type(nameInput, "Verse");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(adminGenreService.updateGenre).toHaveBeenCalledWith(2, "Verse")
    );
    expect(await screen.findByText("Genre updated.")).toBeInTheDocument();
  });

  it("requires confirmation before deleting and supports cancelling", async () => {
    const user = userEvent.setup();
    adminGenreService.deleteGenre.mockResolvedValue(null);
    renderPage();
    await screen.findByText("Poetry");

    await user.click(screen.getByRole("button", { name: "Delete Poetry" }));
    expect(screen.getByText(/delete “poetry”\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel delete Poetry" }));
    expect(adminGenreService.deleteGenre).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete Poetry" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete Poetry" }));

    await waitFor(() =>
      expect(adminGenreService.deleteGenre).toHaveBeenCalledWith(2)
    );
    expect(await screen.findByText("Genre deleted.")).toBeInTheDocument();
    expect(adminGenreService.fetchGenres).toHaveBeenCalledTimes(2);
  });

  it("explains that a genre in use cannot be deleted", async () => {
    const user = userEvent.setup();
    adminGenreService.deleteGenre.mockRejectedValue({
      response: {
        status: 409,
        data: { detail: "Genre has books.", code: "genre_in_use" },
      },
    });
    renderPage();
    await screen.findByText("Fiction");

    await user.click(screen.getByRole("button", { name: "Delete Fiction" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete Fiction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /books still reference it/i
    );
    expect(screen.getByText("Fiction")).toBeInTheDocument();
    expect(screen.queryByText("Genre deleted.")).not.toBeInTheDocument();
  });

  it("shows the server's duplicate-name error on the field", async () => {
    const user = userEvent.setup();
    adminGenreService.createGenre.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: { name: ["A genre with this name already exists."] },
        },
      },
    });
    renderPage();
    await screen.findByText("Fiction");

    await user.click(screen.getByRole("button", { name: /add genre/i }));
    await user.type(screen.getByLabelText("Name"), "Fiction");
    await user.click(screen.getByRole("button", { name: /create genre/i }));

    expect(
      await screen.findByText("A genre with this name already exists.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /add a genre/i })).toBeInTheDocument();
  });
});
