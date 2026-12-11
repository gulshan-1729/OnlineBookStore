import { useState } from "react";

const PLACEHOLDER_SRC = "/placeholder-cover.svg";

export default function BookCover({ cover_image, title }) {
  const [failedSrc, setFailedSrc] = useState(null);

  const label = typeof title === "string" && title.trim() ? title.trim() : "book";
  const usePlaceholder = !cover_image || failedSrc === cover_image;
  const src = usePlaceholder ? PLACEHOLDER_SRC : cover_image;

  return (
    <div className="aspect-[2/3] w-full overflow-hidden rounded-md bg-slate-100">
      <img
        src={src}
        alt={usePlaceholder ? `Placeholder cover for ${label}` : `Cover of ${label}`}
        width={160}
        height={240}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (cover_image) {
            setFailedSrc(cover_image);
          }
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
