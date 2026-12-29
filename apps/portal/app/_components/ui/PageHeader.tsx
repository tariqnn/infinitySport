import { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-start lg:justify-between">
      <div className="min-w-0 max-w-full lg:min-w-[18rem] lg:flex-1">
        <h1 className="text-3xl font-extrabold leading-tight text-ui-textPrimary sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-2 text-base text-ui-textMuted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}
