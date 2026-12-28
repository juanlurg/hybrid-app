import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** The type scale from globals.css, or the merge reads its names as colours. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["title", "head", "figure", "lead", "name", "note", "small"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
