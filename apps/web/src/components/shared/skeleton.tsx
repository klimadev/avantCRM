"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "text" | "circular" | "rectangular" | "avatar";
  width?: string | number;
  height?: string | number;
  lines?: number;
}

export function Skeleton({
  className,
  variant = "text",
  width,
  height,
  lines = 1,
  ...props
}: SkeletonProps) {
  if (variant === "circular") {
    return (
      <div
        className={cn("animate-pulse rounded-full bg-muted", className)}
        style={{ width: width || 40, height: height || 40, borderRadius: "50%" }}
        {...props}
      />
    );
  }

  if (variant === "avatar") {
    return (
      <div
        className={cn("animate-pulse rounded-full bg-muted", className)}
        style={{ width: width || 40, height: height || 40, borderRadius: "50%" }}
        {...props}
      />
    );
  }

  if (variant === "rectangular") {
    return (
      <div
        className={cn("animate-pulse rounded-md bg-muted", className)}
        style={{ width: width || "100%", height: height || 16, borderRadius: 8 }}
        {...props}
      />
    );
  }

  // text variant - multiple lines
  return (
    <div className={cn("space-y-2", className)} {...props}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse rounded bg-muted"
          style={{
            height: 12,
            width: i === lines - 1 && lines > 1 ? "60%" : "100%",
            borderRadius: 4,
          }}
        />
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-4 p-4">
          {Array.from({ length: columns }).map((_, colIndex) => (
            <Skeleton key={colIndex} variant="rectangular" width={colIndex === 0 ? 200 : 120} height={16} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3 animate-pulse">
      <Skeleton variant="rectangular" width="40%" height={20} />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} variant="text" width={i === lines - 1 ? "60%" : "100%"} />
      ))}
    </div>
  );
}

export function SkeletonList({ items = 5, avatar = true, lines = 2 }: { items?: number; avatar?: boolean; lines?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="flex gap-3 items-start">
          {avatar && <Skeleton variant="avatar" width={40} height={40} />}
          <div className="flex-1 space-y-2">
            <Skeleton variant="text" width="40%" />
            {Array.from({ length: lines - 1 }).map((_, j) => (
              <Skeleton key={j} variant="text" width={`${70 - j * 10}%`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}