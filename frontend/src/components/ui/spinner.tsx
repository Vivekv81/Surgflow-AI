import { cn } from "@/lib/utils";

/** Circular rotating loader. */
export function Spinner({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <span className="absolute inset-0 rounded-full bg-indigo-500/20 blur-md animate-pulse-glow" />
      <span className="absolute inset-0 rounded-full border-2 border-white/10" />
      <span
        className="animate-spin-ring absolute inset-0 rounded-full border-2 border-transparent border-t-indigo-400 border-r-cyan-300"
      />
    </span>
  );
}

/** Spinner centred in its (relative) parent, with an optional label and progress. */
export function CenterLoader({
  label,
  progress,
  overlay = false,
  className,
}: {
  label?: string;
  progress?: number;
  overlay?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 text-center",
        overlay ? "absolute inset-0 z-20 bg-black/55 backdrop-blur-[2px]" : "min-h-[260px] w-full",
        className,
      )}
    >
      <Spinner size={52} />
      {label ? <p className="max-w-[80%] text-[13px] text-zinc-300">{label}</p> : null}
      {progress !== undefined ? (
        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300 transition-[width] duration-500"
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
