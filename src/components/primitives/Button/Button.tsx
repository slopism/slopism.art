import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variantStyles: Record<ButtonVariant, string> = {
  // Gold text, gold border — manifesto-style
  primary: [
    "font-body font-medium text-app-accent",
    "border border-[rgba(212,168,42,0.2)]",
    "hover:border-[rgba(212,168,42,0.4)] hover:bg-[rgba(212,168,42,0.05)]",
    "transition-colors",
  ].join(" "),

  // Mono, muted — declare-style
  secondary: [
    "font-display text-app-muted",
    "border border-app-border",
    "hover:text-app-accent hover:border-[rgba(212,168,42,0.3)]",
    "transition-colors",
  ].join(" "),

  // Transparent — icon actions, nav items
  ghost: [
    "font-body text-app-ink",
    "bg-transparent hover:bg-app-elevated",
    "transition-colors",
  ].join(" "),
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-[0.6875rem] tracking-[0.06em]",
  md: "px-4 py-2 text-[0.8125rem] tracking-[0.02em]",
  lg: "px-6 py-3 text-sm tracking-[0.02em]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", className, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center rounded-full",
        "cursor-pointer select-none",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...props}
    />
  ),
);

Button.displayName = "Button";
