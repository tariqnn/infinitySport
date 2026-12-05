import { ReactNode } from "react";
import clsx from "clsx";

type BadgeVariant = "success" | "warning" | "danger" | "neutral" | "info";

export function Badge({
  variant = "neutral",
  children,
  className,
}: {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-bold",
        variant === "success" && "border-ui-success/25 bg-ui-success/10 text-ui-success",
        variant === "warning" && "border-ui-warning/25 bg-ui-warning/10 text-ui-warning",
        variant === "danger" && "border-ui-danger/25 bg-ui-danger/10 text-ui-danger",
        variant === "neutral" && "border-white/10 bg-white/5 text-slate-200",
        variant === "info" && "border-brand-tealAccent/25 bg-brand-tealAccent/10 text-brand-tealAccent",
        className
      )}
    >
      <span
        className={clsx(
          "h-2 w-2 rounded-full",
          variant === "success" && "bg-ui-success",
          variant === "warning" && "bg-ui-warning",
          variant === "danger" && "bg-ui-danger",
          variant === "neutral" && "bg-ui-textMuted",
          variant === "info" && "bg-brand-tealAccent"
        )}
      />
      {children}
    </span>
  );
}
