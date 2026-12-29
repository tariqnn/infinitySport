import { ReactNode } from "react";
import clsx from "clsx";
import { Card } from "./Card";

export function KPIStatCard({
  label,
  value,
  caption,
  icon,
  trend,
  badge,
  badgeTone = "neutral",
  iconTone = "blue",
}: {
  label: string;
  value: string;
  caption?: string;
  icon?: ReactNode;
  trend?: "up" | "down" | "neutral";
  badge?: string;
  badgeTone?: "neutral" | "green" | "amber" | "red" | "blue";
  iconTone?: "blue" | "green" | "amber" | "red" | "slate";
}) {
  return (
    <Card className="h-full">
      <div className="p-2">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 break-words">
            <p className="text-xs font-bold uppercase tracking-[0.05em] text-ui-textMuted">{label}</p>
            <p className="mt-2 text-4xl font-extrabold leading-none text-ui-textPrimary">{value}</p>
          </div>
          {icon ? (
            <div
              className={clsx(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2",
                iconTone === "green" && "border-ui-success/30 bg-ui-success/10 text-ui-success",
                iconTone === "amber" && "border-ui-warning/30 bg-ui-warning/10 text-ui-warning",
                iconTone === "red" && "border-ui-danger/30 bg-ui-danger/10 text-ui-danger",
                iconTone === "slate" && "border-ui-border bg-ui-subtle text-ui-textMuted",
                iconTone === "blue" && "border-brand-tealAccent/30 bg-brand-tealAccent/10 text-brand-tealAccent"
              )}
            >
              {icon}
            </div>
          ) : null}
        </div>

        {caption ? (
          <p
            className={clsx(
              "mt-3 text-sm font-medium",
              trend === "up" && "text-ui-success",
              trend === "down" && "text-ui-danger",
              (!trend || trend === "neutral") && "text-ui-textMuted"
            )}
          >
            {caption}
          </p>
        ) : null}

        {badge ? (
          <span
            className={clsx(
              "mt-3 inline-flex items-center rounded-full border-2 px-3 py-1 text-sm font-bold",
              badgeTone === "green" && "border-ui-success/30 bg-ui-success/10 text-ui-success",
              badgeTone === "amber" && "border-ui-warning/30 bg-ui-warning/10 text-ui-warning",
              badgeTone === "red" && "border-ui-danger/30 bg-ui-danger/10 text-ui-danger",
              badgeTone === "blue" && "border-brand-tealAccent/30 bg-brand-tealAccent/10 text-brand-tealAccent",
              badgeTone === "neutral" && "border-ui-border bg-ui-softBg text-ui-textMuted"
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>
    </Card>
  );
}
