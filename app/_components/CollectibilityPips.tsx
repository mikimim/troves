import {
  collectibilityAriaLabel,
  type CollectibilityResult,
} from "@/lib/collectibility";
import { SHOW_COLLECTIBILITY } from "@/lib/site";

type Variant = "detail" | "compact";

export function CollectibilityPips({
  result,
  variant = "compact",
}: {
  result: CollectibilityResult;
  variant?: Variant;
}) {
  if (!SHOW_COLLECTIBILITY) return null;

  const ariaLabel = collectibilityAriaLabel(result);
  const tooltip = [result.label, ...result.reasons].join(" · ");

  if (variant === "detail") {
    return (
      <div>
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
          role="img"
          aria-label={ariaLabel}
          title={tooltip}
        >
          <PipRow score={result.score} size="md" />
          <span className="text-xs uppercase tracking-[0.2em] text-[#111]">
            {result.label}
          </span>
        </div>
        {result.reasons.length > 0 && (
          <p className="mt-2 text-xs leading-[1.5] text-[#777]">
            {result.reasons.join(" · ")}
          </p>
        )}
      </div>
    );
  }

  return (
    <span
      className="inline-flex items-center"
      role="img"
      aria-label={ariaLabel}
      title={tooltip}
    >
      <PipRow score={result.score} size="sm" />
    </span>
  );
}

function PipRow({
  score,
  size,
}: {
  score: CollectibilityResult["score"];
  size: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {([1, 2, 3, 4, 5] as const).map((pip) => (
        <span
          key={pip}
          className={
            pip <= score
              ? `${dim} rounded-full bg-[#111]`
              : `${dim} rounded-full border border-[#C8C8C8] bg-transparent`
          }
        />
      ))}
    </span>
  );
}
