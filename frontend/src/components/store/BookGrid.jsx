import BookCard from "./BookCard";

export default function BookGrid({ books = [], emptyState = null }) {
  if (books.length === 0) {
    return emptyState;
  }

  return (
    <ul role="list" className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {books.map((book) => (
        <li key={book.id} className="h-full">
          <BookCard book={book} />
        </li>
      ))}
    </ul>
  );
}
