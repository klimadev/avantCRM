"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, Column } from "@/components/shared/data-table";
import { Play, Pause, Trash2, Send, Clock, CheckCircle, AlertTriangle, Loader2, FileText, Mail, Smartphone, MessageSquare } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export interface Campaign {
  id: string;
  name: string;
  status: "draft" | "scheduled" | "sending" | "sent" | "paused" | "completed" | "failed";
  channel: "whatsapp" | "email" | "sms";
  recipientsCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  repliedCount: number;
  failedCount: number;
  createdAt: string;
  scheduledAt?: string;
  sentAt?: string;
  completedAt?: string;
  templateName?: string;
  tags?: string[];
  connectionName?: string;
  blockedUntil?: string;
  todaySent?: number;
  dailyLimit?: number;
}

const statusConfig = {
  draft: { label: "Rascunho", variant: "outline" as const, icon: <FileText className="h-3 w-3" /> },
  scheduled: { label: "Agendada", variant: "secondary" as const, icon: <Clock className="h-3 w-3" /> },
  sending: { label: "Em execução", variant: "default" as const, icon: <Loader2 className="h-3 w-3 animate-spin" /> },
  sent: { label: "Enviada", variant: "success" as const, icon: <Send className="h-3 w-3" /> },
  paused: { label: "Pausada", variant: "warning" as const, icon: <Pause className="h-3 w-3" /> },
  completed: { label: "Concluída", variant: "success" as const, icon: <CheckCircle className="h-3 w-3" /> },
  failed: { label: "Falhou", variant: "destructive" as const, icon: <AlertTriangle className="h-3 w-3" /> },
} as const;

function formatDate(date: string | undefined) {
  if (!date) return "—";
  return format(new Date(date), "dd/MM/yyyy HH:mm", { locale: ptBR });
}

function StatusBadge({ status }: { status: Campaign["status"] }) {
  const config = statusConfig[status];
  return (
    <Badge variant={config.variant} className={cn("badge gap-1.5", `is-${status === 'sending' ? 'running' : status}`)}>
      {config.icon}
      {config.label}
    </Badge>
  );
}

function ProgressBar({ sent, total }: { sent: number; total: number }) {
  const percentage = total > 0 ? (sent / total) * 100 : 0;
  return (
    <div className="w-full max-w-[120px]">
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span>{sent} / {total}</span>
        <span>{percentage.toFixed(0)}%</span>
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export function CampaignTable({
  campaigns,
  loading = false,
  sortBy,
  sortOrder,
  onSort,
  onAction,
  canManage,
  selectedKeys = new Set(),
  onSelectionChange,
  pagination,
  emptyMessage = "Nenhuma campanha encontrada",
}: {
  campaigns: Campaign[];
  loading: boolean | undefined;
  sortBy: string | undefined;
  sortOrder: "asc" | "desc" | undefined;
  onSort: ((key: string, order: "asc" | "desc") => void) | undefined;
  onAction: ((action: string, campaign: Campaign) => void) | undefined;
  canManage: boolean;
  selectedKeys: Set<string> | undefined;
  onSelectionChange: ((keys: Set<string>) => void) | undefined;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
    pageSizeOptions?: number[];
  } | undefined;
  emptyMessage: string | undefined;
}) {
  const columns: Column<Campaign>[] = React.useMemo(() => [
    {
      key: "name",
      header: "Campanha",
      width: "300px",
      sortable: true,
      render: (campaign) => (
        <div>
          <p className="font-medium truncate max-w-[250px]">{campaign.name}</p>
          {campaign.templateName && (
            <p className="text-xs text-muted-foreground truncate max-w-[250px]">
              Template: {campaign.templateName}
            </p>
          )}
          {campaign.tags && campaign.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {campaign.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="outline" className="text-[10px] h-4 px-1.5">{tag}</Badge>
              ))}
              {campaign.tags.length > 3 && (
                <Badge variant="outline" className="text-[10px] h-4 px-1.5 text-muted-foreground">
                  +{campaign.tags.length - 3}
                </Badge>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "channel",
      header: "Canal",
      width: "100px",
      align: "center",
      sortable: true,
      render: (campaign) => (
        <Badge variant="outline" className="gap-1">
          {campaign.channel === "whatsapp" && <MessageSquare className="h-3 w-3 text-green-500" />}
          {campaign.channel === "email" && <Mail className="h-3 w-3 text-blue-500" />}
          {campaign.channel === "sms" && <Smartphone className="h-3 w-3 text-purple-500" />}
          {campaign.channel}
        </Badge>
      ),
    },
    {
      key: "connection",
      header: "Conexão",
      width: "130px",
      sortable: true,
      render: (campaign) => (
        <span className="text-sm whitespace-nowrap truncate max-w-[160px]" title={campaign.connectionName ?? ""}>
          {campaign.connectionName ?? "—"}
        </span>
      ),
    },
    {
      key: "today",
      header: "Hoje",
      width: "110px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <div className="text-right text-sm">
          <span className="tabular-nums">{campaign.todaySent ?? 0} / {campaign.dailyLimit ?? 0}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "140px",
      align: "center",
      sortable: true,
      render: (campaign) => (
        <div>
          <StatusBadge status={campaign.status} />
          {campaign.blockedUntil && (
            <span className="text-xs font-medium text-destructive mt-1">
              Bloqueada até {format(new Date(campaign.blockedUntil), "dd/MM/yyyy HH:mm", { locale: ptBR })}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "recipients",
      header: "Destinatários",
      width: "130px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <div className="text-right">
          <p className="font-medium tabular-nums">{campaign.recipientsCount.toLocaleString()}</p>
          <ProgressBar sent={campaign.sentCount} total={campaign.recipientsCount} />
        </div>
      ),
    },
    {
      key: "delivered",
      header: "Entregues",
      width: "100px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <span className="text-green-600 font-medium tabular-nums">
          {campaign.deliveredCount.toLocaleString()}
        </span>
      ),
    },
    {
      key: "read",
      header: "Lidas",
      width: "80px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <span className="text-blue-600 font-medium tabular-nums">
          {campaign.readCount.toLocaleString()}
        </span>
      ),
    },
    {
      key: "replied",
      header: "Respostas",
      width: "80px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <span className="text-purple-600 font-medium tabular-nums">
          {campaign.repliedCount.toLocaleString()}
        </span>
      ),
    },
    {
      key: "failed",
      header: "Falhas",
      width: "80px",
      align: "right",
      sortable: true,
      render: (campaign) => (
        <span className={cn("font-medium tabular-nums", campaign.failedCount > 0 ? "text-destructive" : "text-muted-foreground")}>
          {campaign.failedCount.toLocaleString()}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Criada em",
      width: "160px",
      align: "center",
      sortable: true,
      render: (campaign) => <span className="text-sm whitespace-nowrap">{formatDate(campaign.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "",
      width: "60px",
      align: "center",
      render: (campaign) => (
        <div className="flex gap-1">
          {canManage && campaign.status === "sending" && (
            <Button size="sm" aria-label={`Pausar ${campaign.name}`} onClick={(e) => { e.stopPropagation(); onAction?.("pause", campaign); }}>
              <Pause className="mr-1 h-3 w-3" /> Pausar
            </Button>
          )}
          {canManage && campaign.status === "paused" && (
            <Button size="sm" aria-label={`Retomar ${campaign.name}`} onClick={(e) => { e.stopPropagation(); onAction?.("resume", campaign); }}>
              <Play className="mr-1 h-3 w-3" /> Retomar
            </Button>
          )}
          {canManage && (
            <Button size="sm" variant="destructive" aria-label={`Excluir ${campaign.name}`} onClick={(e) => { e.stopPropagation(); onAction?.("delete", campaign); }}>
              <Trash2 className="mr-1 h-3 w-3" /> Excluir
            </Button>
          )}
        </div>
      ),
    },
  ], []);

  return (
    <DataTable
      columns={columns}
      data={campaigns}
      keyExtractor={(c) => c.id}
      {...(sortBy !== undefined && { sortBy })}
      {...(sortOrder !== undefined && { sortOrder })}
      {...(onSort !== undefined && { onSort })}
      selectable={true}
      {...(selectedKeys !== undefined && { selectedKeys })}
      {...(onSelectionChange !== undefined && { onSelectionChange })}
      {...(pagination !== undefined && { pagination })}
      loading={loading}
      emptyMessage={emptyMessage}
      stickyHeader
      rowAriaLabel={(c) => `Abrir campanha ${c.name}`}
      onRowClick={(c) => onAction?.("view", c)}
    />
  );
}