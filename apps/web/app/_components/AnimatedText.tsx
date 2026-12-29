import type { ReactNode } from "react";

/** Fades up with CSS alone, so the text shows before any script has loaded. */
export function AnimatedText({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return <div className={`hero-text ${className}`} style={{ animationDelay: `${delay}ms` }}>{children}</div>;
}
