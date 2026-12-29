import type { ReactNode } from "react";

/** Fades up with CSS alone, so the text shows before any script has loaded. */
export function AnimatedText({ children, delay = 0, className = "", as: Tag = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "h1" }) {
  return <Tag className={`hero-text ${className}`} style={{ animationDelay: `${delay}ms` }}>{children}</Tag>;
}
