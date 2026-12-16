type Size = "sm" | "md" | "lg";

const SIZES: Record<Size, { wordmark: string; caption: string; gap: string }> = {
  sm: { wordmark: "text-[10px] tracking-[0.3em]", caption: "text-[8px] tracking-[0.2em] mt-2", gap: "px-3" },
  md: { wordmark: "text-xs tracking-[0.3em]", caption: "text-[9px] tracking-[0.2em] mt-3", gap: "px-4" },
  lg: { wordmark: "text-sm tracking-[0.35em]", caption: "text-[10px] tracking-[0.25em] mt-4", gap: "px-6" },
};

export function BookCoverPlaceholder({ size = "md" }: { size?: Size }) {
  const s = SIZES[size];
  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-center text-center text-[#9A9A9A] ${s.gap}`}
    >
      <span className={`uppercase font-medium text-[#555] ${s.wordmark}`}>
        Troves
      </span>
      <span className={`uppercase ${s.caption}`}>Image not available</span>
    </div>
  );
}
