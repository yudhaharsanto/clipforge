import * as React from "react";
import { cn } from "@/lib/utils";

const badgeBase =
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "outline" | "accent" | "muted";
}) {
  const variants: Record<string, string> = {
    default: "border-transparent bg-primary/15 text-primary",
    accent: "border-transparent bg-accent/15 text-accent",
    outline: "border-border text-foreground",
    muted: "border-transparent bg-muted text-muted-foreground",
  };
  return <div className={cn(badgeBase, variants[variant], className)} {...props} />;
}
