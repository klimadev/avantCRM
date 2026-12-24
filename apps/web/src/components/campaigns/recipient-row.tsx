"use client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Check, X, AlertTriangle, MessageSquare, Mail, Smartphone, RotateCcw, Copy, Eye, Clock, Send, Reply } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export interface RecipientRowData {
  id: string;
  name: string;
  phone: string | undefined;
  email: string | undefined;
  avatar: string | undefined;
  status: "pending" | "sent" | "delivered" | "read" | "replied" | "failed" | "bounced" | "opted_out";
  channel: "whatsapp" | "email" | "sms";
  sentAt: string | undefined;
  deliveredAt: string | undefined;
  readAt: string | undefined;
  repliedAt: string | undefined;
  errorMessage: string | undefined;
  variables: Record<string, string>;
  campaignId: string;
}

const statusConfig = {
  pending: { label: "Pendente", variant: "outline" as const, icon: <Clock className="h-3 w-3" /> },
  sent: { label: "Enviado", variant: "secondary" as const, icon: <Send className="h-3 w-3" /> },
  delivered: { label: "Entregue", variant: "success" as const, icon: <Check className="h-3 w-3" /> },
  read: { label: "Lido", variant: "default" as const, icon: <MessageSquare className="h-3 w-3" /> },
  replied: { label: "Respondeu", variant: "default" as const, icon: <Reply className="h-3 w-3" /> },
  failed: { label: "Falhou", variant: "destructive" as const, icon: <AlertTriangle className="h-3 w-3" /> },
  bounced: { label: "Devolvido", variant: "destructive" as const, icon: <RotateCcw className="h-3 w-3" /> },
  opted_out: { label: "Descadastrou", variant: "outline" as const, icon: <X className="h-3 w-3" /> },
} as const;

function formatDate(date: string | undefined) {
  if (!date) return "—";
  return format(new Date(date), "dd/MM/yyyy HH:mm", { locale: ptBR });
}

function ChannelBadge({ channel }: { channel: RecipientRowData["channel"] }) {
  const icons = {
    whatsapp: <MessageSquare className="h-3 w-3 text-green-500" />,
    email: <Mail className="h-3 w-3 text-blue-500" />,
    sms: <Smartphone className="h-3 w-3 text-purple-500" />,
  };
  return (
    <Badge variant="outline" className="gap-1">
      {icons[channel]}
      {channel}
    </Badge>
  );
}

function StatusBadge({ status }: { status: RecipientRowData["status"] }) {
  const config = statusConfig[status];
  return (
    <Badge variant={config.variant} className="gap-1.5">
      {config.icon}
      {config.label}
    </Badge>
  );
}

export interface RecipientRowProps {
  recipient: RecipientRowData;
  onAction: ((action: string, recipient: RecipientRowData) => void) | undefined;
  showVariables: boolean | undefined;
  className: string | undefined;
}

export function RecipientRow({ recipient, onAction, showVariables = false, className }: RecipientRowProps) {
  return (
    <tr className={cn("hover:bg-muted/50", className)}>
      <td className="flex items-center gap-3">
        <Avatar className="h-8 w-8">
          {recipient.avatar ? (
            <AvatarImage src={recipient.avatar} alt={recipient.name} />
          ) : (
            <AvatarFallback className="text-xs font-medium">{recipient.name.charAt(0).toUpperCase()}</AvatarFallback>
          )}
        </Avatar>
        <div className="min-w-0">
          <p className="font-medium truncate max-w-[200px]">{recipient.name}</p>
          <p className="text-xs text-muted-foreground truncate max-w-[200px]">
            {recipient.phone ?? recipient.email ?? "Sem contato"}
          </p>
        </div>
      </td>
      <td className="text-center">
        <ChannelBadge channel={recipient.channel} />
      </td>
      <td className="text-center">
        <StatusBadge status={recipient.status} />
      </td>
      <td className="text-center text-sm whitespace-nowrap">
        {formatDate(recipient.sentAt)}
      </td>
      <td className="text-center text-sm whitespace-nowrap">
        {formatDate(recipient.deliveredAt)}
      </td>
      <td className="text-center text-sm whitespace-nowrap">
        {formatDate(recipient.readAt)}
      </td>
      {showVariables && (
        <td className="max-w-[200px]">
          <div className="flex flex-wrap gap-1">
            {Object.entries(recipient.variables).slice(0, 3).map(([key, value]) => (
              <Badge key={key} variant="outline" className="text-[10px] h-4 px-1.5">
                {key}: {value}
              </Badge>
            ))}
            {Object.keys(recipient.variables).length > 3 && (
              <Badge variant="outline" className="text-[10px] h-4 px-1.5 text-muted-foreground">
                +{Object.keys(recipient.variables).length - 3} mais
              </Badge>
            )}
          </div>
        </td>
      )}
      <td className="text-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 p-0">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Mais opções</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[160px]">
            <DropdownMenuItem onClick={() => onAction?.("view", recipient)}>
              <Eye className="mr-2 h-4 w-4" />
              Ver detalhes
            </DropdownMenuItem>
            {recipient.status === "failed" && (
              <DropdownMenuItem onClick={() => onAction?.("retry", recipient)}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Reenviar
              </DropdownMenuItem>
            )}
            {recipient.status === "pending" && (
              <DropdownMenuItem onClick={() => onAction?.("cancel", recipient)} className="text-destructive">
                <X className="mr-2 h-4 w-4" />
                Cancelar envio
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onAction?.("copy", recipient)}>
              <Copy className="mr-2 h-4 w-4" />
              Copiar ID
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}