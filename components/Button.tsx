import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "buy" | "sell" | "hold";

const variantClass: Record<ButtonVariant, string> = {
  primary: "bg-primary text-white",
  secondary: "bg-surface-sub text-fg",
  ghost: "bg-transparent text-fg-sub",
  buy: "bg-buy text-buy-fg",
  sell: "bg-sell text-sell-fg",
  hold: "bg-hold text-hold-fg",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  block?: boolean;
}

/** 공통 버튼. 일반 CTA만 primary(블루)를 쓰고, 매매 버튼은 buy·sell·hold를 쓴다 (SPEC 3장) */
export function Button({ variant = "primary", size = "lg", block = false, className = "", type = "button", ...rest }: ButtonProps) {
  const sizeClass = size === "lg" ? "min-h-14 px-5 text-[17px]" : "min-h-touch px-4 text-[15px]";
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-card font-semibold transition-opacity active:opacity-80 disabled:cursor-not-allowed disabled:opacity-40 ${sizeClass} ${variantClass[variant]} ${block ? "w-full" : ""} ${className}`}
      {...rest}
    />
  );
}
