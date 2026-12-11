export default function GenreFilter({ genres = [], value = "", onChange }) {
  return (
    <div>
      <label htmlFor="genre-filter" className="block text-sm font-medium text-slate-700">
        Genre
      </label>
      <select
        id="genre-filter"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      >
        <option value="">All genres</option>
        {genres.map((genre) => (
          <option key={genre.id} value={String(genre.id)}>
            {genre.name}
          </option>
        ))}
      </select>
    </div>
  );
}
