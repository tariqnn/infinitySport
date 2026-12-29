"use client";

import { ReactNode } from "react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { PortalSearch } from "./PortalSearch";
import {
  Bars3Icon,
  ArrowRightOnRectangleIcon,
} from "@heroicons/react/24/outline";

export function PortalTopbar({
  onOpenSidebar,
  rightSlot,
}: {
  onOpenSidebar?: () => void;
  rightSlot?: ReactNode;
}) {
  const router = useRouter();
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST", cache: "no-store" }).catch(() => undefined);
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="portal-topbar sticky top-0 z-30">
      <div className="flex h-[80px] items-center gap-4 px-5 md:px-7">
        <button
          type="button"
          onClick={onOpenSidebar}
          className={clsx(
            "portal-icon-button inline-flex items-center justify-center rounded-xl p-2.5 text-ui-textPrimary md:hidden",
            "transition hover:bg-ui-softBg focus:outline-none focus:ring-3 focus:ring-brand-primaryBlue/30"
          )}
          aria-label="Open navigation"
        >
          <Bars3Icon className="h-6 w-6" />
        </button>

        <PortalSearch />

        <div className="ml-auto flex items-center gap-3">
          {rightSlot}
          <p className="hidden text-sm font-bold text-ui-textMuted sm:block">
            Workspace:
            <span className="ml-1.5 font-extrabold text-ui-textPrimary">InfinitySports</span>
          </p>
          <button
            type="button"
            onClick={signOut}
            className="portal-icon-button inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-ui-textPrimary"
            aria-label="Sign out"
            title="Sign out"
          >
            <ArrowRightOnRectangleIcon className="h-5 w-5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
