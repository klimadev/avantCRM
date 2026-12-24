"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: string;
  message: string;
  action?: React.ReactNode;
  className: string;
  variant?: "default" | "flat" | "card";
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  className,
  variant = "default",
}: EmptyStateProps) {
  const baseStyles = "flex flex-col items-center justify-center text-center py-12 px-4";
  const variants = {
    default: "bg-card border border-border rounded-lg",
    flat: "bg-transparent border-0",
    card: "bg-card border border-border rounded-lg shadow-sm",
  };

  return (
    <div className={cn(baseStyles, variants[variant], className)}>
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {icon}
        </div>
      )}
      {title && <h3 className="mb-2 text-lg font-semibold text-foreground">{title}</h3>}
      <p className="text-muted-foreground max-w-[320px]">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function EmptyStateCard({
  icon,
  title,
  message,
  action,
  className,
}: EmptyStateProps) {
  const emptyStateProps = {
    icon,
    message,
    action,
    variant: "flat" as const,
    className,
    ...(title !== undefined && { title }),
  };
  return (
    <div className={cn("bg-card border border-border rounded-lg p-6", className)}>
      <EmptyState {...emptyStateProps} />
    </div>
  );
}