/** The rune of njord's logo, a shape for each of its strokes, all turning the same way so they join. */
const RUNE = [
  "M495 16 529 47 529 984 495 1016z",
  "M208 183 262 183 793 656 793 704z",
  "M231 324 815 843 761 843 231 371z",
  "M231 324 266 355 266 673 231 704z",
  "M231 704 231 656 762 183 816 183z",
  "M793 371 263 843 209 843 793 324z",
  "M793 704 758 673 758 355 793 324z",
  "M443 139 603 280 579 307 420 164z",
  "M592 727 616 752 529 835 529 787z",
  "M608 800 632 825 529 923 529 876z",
].join("")

/** njord's rune and name, which head its sidebar. A screen reader reads the name alone. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-section-title">
      <svg
        viewBox="0 0 1024 1024"
        fill="currentColor"
        aria-hidden="true"
        data-slot="rune"
        className="size-6"
      >
        <path d={RUNE} />
      </svg>
      njord
    </span>
  )
}
