"use client";

import { cn } from "@/lib/utils";

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[9px] border border-[#1e1e23] bg-[#111114] p-0.5",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-150",
              active ? "bg-[#1d1d23] text-[#f2f2f4]" : "text-[#84848c] hover:text-[#c9c9cf]",
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className="text-[11px] text-[#6b6b73]">{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function UnderlineTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="tablist" className="flex items-center gap-4 border-b border-[#1b1b20]">
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "-mb-px border-b px-0.5 pb-2 text-[13px] font-medium transition-colors duration-150",
              active
                ? "border-[#f4f4f5] text-[#f4f4f5]"
                : "border-transparent text-[#7c7c85] hover:text-[#b8b8c0]",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
