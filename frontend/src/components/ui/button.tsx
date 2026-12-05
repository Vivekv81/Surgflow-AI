import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-white text-black shadow-[0_0_24px_rgba(165,180,252,0.25)] hover:bg-zinc-100",
  accent: "bg-gradient-to-r from-indigo-500 to-blue-500 text-white hover:from-indigo-400 hover:to-blue-400",
  outline: "border border-[#26262c] bg-[#141417] text-[#e6e6e9] hover:border-[#33333b] hover:bg-[#191920]",
  ghost: "text-[#a1a1a9] hover:bg-[#17171a] hover:text-white",
  danger: "border border-[#4a2027] bg-[#2a1216] text-[#ff9aa7] hover:bg-[#351318]",
} as const;

const SIZES = {
  xs: "h-6 px-2 text-[12px]",
  sm: "h-7 px-2.5 text-[13px]",
  md: "h-8 px-3.5 text-[14px]",
  lg: "h-9 px-4 text-[14px]",
} as const;

export function Button({
  children,
  variant = "outline",
  size = "sm",
  pill = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  pill?: boolean;
}) {
  return (
    <button
      className={cn(
        "inline-flex select-none active:scale-[0.97] items-center justify-center gap-1.5 font-medium transition-all duration-150",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3a3a44] disabled:cursor-not-allowed disabled:opacity-45",
        pill ? "rounded-full" : "rounded-lg",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function IconButton({
  children,
  className,
  active = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; active?: boolean }) {
  return (
    <button
      className={cn(
        "inline-flex h-6 w-6 items-center justify-center rounded-md text-[#7c7c85] transition-all duration-150",
        "hover:bg-[#1b1b21] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3a3a44]",
        active && "bg-[#1b1b21] text-white",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
