"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/shared/page-layout";
import { Send, CheckCircle, MessageSquare, AlertTriangle, TrendingUp, TrendingDown, Clock, DollarSign, X, Reply } from "lucide-react";

export interface KpiData {
  label: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  iconColor?: string;
  bgColor?: string;
  trend?: "up" | "down" | "neutral";
  format?: "number" | "currency" | "percentage" | "raw";
}

interface KpiStripProps {
  kpis: KpiData[];
  className: string | undefined;
  columns: 2 | 3 | 4 | 5 | undefined;
  compact: boolean | undefined;
}

export function KpiStrip({ kpis, className, columns = 4, compact = false }: KpiStripProps) {
  return (
    <div className={cn("grid gap-3", `grid-cols-${columns}`, className)}>
      {kpis.map((kpi, index) => (
        <Card key={index} padding={compact ? "sm" : "md"} className="relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <p className={cn("text-xs font-medium uppercase tracking-wider text-muted-foreground", compact && "mb-1")}>
                {kpi.label}
              </p>
              <div className="flex items-baseline gap-2">
                <p className={cn("font-bold tabular-nums", compact ? "text-xl" : "text-2xl")}>
                  {formatValue(kpi.value, kpi.format)}
                </p>
                {kpi.change !== undefined && (
                  <span className={cn(
                    "flex items-center gap-1 text-sm font-medium",
                    kpi.change > 0 ? "text-green-600" : kpi.change < 0 ? "text-red-600" : "text-muted-foreground"
                  )}>
                    {kpi.change > 0 ? <TrendingUp className="h-4 w-4" /> : kpi.change < 0 ? <TrendingDown className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                    {Math.abs(kpi.change).toFixed(1)}%
                  </span>
                )}
              </div>
              {kpi.changeLabel && (
                <p className="text-xs text-muted-foreground mt-1">{kpi.changeLabel}</p>
              )}
            </div>
            <div className={cn(
              "flex h-12 w-12 items-center justify-center rounded-lg flex-shrink-0",
              kpi.bgColor ? `bg-${kpi.bgColor}/10` : "bg-muted/50",
              compact && "h-10 w-10"
            )}>
              <span className={cn("text-xl", kpi.iconColor ? `text-${kpi.iconColor}` : "text-foreground")}>
                {kpi.icon}
              </span>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function formatValue(value: string | number, format?: KpiData["format"]) {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(num)) return value;

  switch (format) {
    case "currency":
      return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(num);
    case "percentage":
      return `${num.toFixed(1)}%`;
    case "number":
      return num.toLocaleString("pt-BR");
    default:
      return typeof value === "string" ? value : num.toLocaleString("pt-BR");
  }
}

export function CampaignKpiStrip({
  sent,
  delivered,
  read,
  replied,
  failed,
  optedOut,
  revenue,
  cost,
  className,
}: {
  sent: number;
  delivered: number;
  read: number;
  replied: number;
  failed: number;
  optedOut: number;
  revenue?: number;
  cost?: number;
  className?: string;
}) {
  const deliveryRate = sent > 0 ? (delivered / sent) * 100 : 0;
  const readRate = delivered > 0 ? (read / delivered) * 100 : 0;
  const replyRate = delivered > 0 ? (replied / delivered) * 100 : 0;
  const failureRate = sent > 0 ? (failed / sent) * 100 : 0;
  const roi = cost && cost > 0 ? ((revenue ?? 0) - cost) / cost * 100 : 0;

  const kpis: KpiData[] = [
    {
      label: "Enviadas",
      value: sent,
      icon: <Send className="h-5 w-5" />,
      iconColor: "blue-600",
      bgColor: "blue-500",
      format: "number" as const,
    },
    {
      label: "Entregues",
      value: delivered,
      change: deliveryRate - 100,
      changeLabel: `Taxa: ${deliveryRate.toFixed(1)}%`,
      icon: <CheckCircle className="h-5 w-5" />,
      iconColor: "green-600",
      bgColor: "green-500",
      format: "number" as const,
    },
    {
      label: "Lidas",
      value: read,
      change: readRate - 100,
      changeLabel: `Taxa: ${readRate.toFixed(1)}%`,
      icon: <MessageSquare className="h-5 w-5" />,
      iconColor: "blue-600",
      bgColor: "blue-500",
      format: "number" as const,
    },
    {
      label: "Respostas",
      value: replied,
      change: replyRate - 100,
      changeLabel: `Taxa: ${replyRate.toFixed(1)}%`,
      icon: <Reply className="h-5 w-5" />,
      iconColor: "purple-600",
      bgColor: "purple-500",
      format: "number" as const,
    },
    {
      label: "Falhas",
      value: failed,
      change: failureRate,
      changeLabel: `Taxa: ${failureRate.toFixed(1)}%`,
      icon: <AlertTriangle className="h-5 w-5" />,
      iconColor: "red-600",
      bgColor: "red-500",
      trend: failureRate > 5 ? "down" : "up",
      format: "number" as const,
    },
    {
      label: "Descadastros",
      value: optedOut,
      icon: <X className="h-5 w-5" />,
      iconColor: "gray-600",
      bgColor: "gray-500",
      format: "number" as const,
    },
    ...(revenue !== undefined ? [{
      label: "Receita",
      value: revenue,
      icon: <DollarSign className="h-5 w-5" />,
      iconColor: "green-600",
      bgColor: "green-500",
      format: "currency" as const,
    }] : []),
    ...(cost !== undefined ? [{
      label: "Custo",
      value: cost,
      icon: <DollarSign className="h-5 w-5" />,
      iconColor: "orange-600",
      bgColor: "orange-500",
      format: "currency" as const,
    }] : []),
    ...(revenue !== undefined && cost !== undefined ? [{
      label: "ROI",
      value: roi,
      change: roi,
      changeLabel: roi > 0 ? "Positivo" : "Negativo",
      icon: <TrendingUp className="h-5 w-5" />,
      iconColor: roi > 0 ? "green-600" : "red-600",
      bgColor: roi > 0 ? "green-500" : "red-500",
      format: "percentage" as const,
    }] : []),
  ];

  return <KpiStrip kpis={kpis} className={className ?? ""} columns={5} compact={false} />;
}