import { ButtonHTMLAttributes, ReactNode } from "react";
import clsx from "clsx";

type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
type ButtonSize = "sm" | "md" | "lg";

export function Button({
  variant = "primary",
  size = "md",
  children,
  className,
  isLoading,
  loadingLabel,
  leadingIcon,
  trailingIcon,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingLabel?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      className={clsx(
        "portal-button inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl font-bold transition",
        "focus:outline-none focus:ring-2 focus:ring-brand-tealAccent/40",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" &&
          "portal-button-primary border border-brand-tealAccent/60 bg-brand-tealAccent text-[#071314] shadow-[0_8px_24px_rgba(37,200,192,0.18)] hover:brightness-110",
        variant === "secondary" &&
          "portal-button-secondary border border-ui-border bg-ui-surface text-ui-textPrimary shadow-sm hover:bg-ui-subtle",
        variant === "ghost" && "bg-transparent text-ui-textPrimary hover:bg-ui-softBg",
        variant === "destructive" && "border border-ui-danger/60 bg-ui-danger text-[#21090b] hover:brightness-110",
        size === "sm" && "px-4 py-2 text-sm",
        size === "md" && "px-5 py-3 text-base",
        size === "lg" && "px-7 py-3.5 text-lg",
        className
      )}
      disabled={isLoading || props.disabled}
      {...props}
    >
      {isLoading ? (
        <>
          <svg className="h-5 w-5 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span>{loadingLabel || "Loading..."}</span>
        </>
      ) : (
        <>
          {leadingIcon}
          {children}
          {trailingIcon}
        </>
      )}
    </button>
  );
}
