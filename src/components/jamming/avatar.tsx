"use client";

import { useEffect, useState } from "react";

/** The small round photo, cross-fading through the About slides. */
export function Avatar({ slides }: { slides: string[] }) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => setCurrent((i) => (i + 1) % slides.length), 4000);
    return () => clearInterval(timer);
  }, [slides.length]);

  return (
    <div className="relative size-20 overflow-hidden rounded-full border-[3px] border-white bg-[#fdf0dc] shadow-lg ring-2 ring-[#b86a16]">
      {slides.map((src, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${index === current ? "opacity-100" : "opacity-0"}`}
        />
      ))}
    </div>
  );
}
