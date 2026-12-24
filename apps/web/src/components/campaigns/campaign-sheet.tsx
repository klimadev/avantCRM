"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/shared/page-layout";
import { X, FileText, Users, Search, Loader2, Clock, MessageSquare, Mail, Smartphone, Plus, Trash2, Eye, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export interface CampaignFormData {
  name: string;
  channel: "whatsapp" | "email" | "sms";
  templateId: string | undefined;
  templateName: string | undefined;
  templateContent: string | undefined;
  variables: Record<string, string>;
  scheduledAt: string | undefined;
  recipients: Recipient[];
  tags: string[];
  dailyLimit?: number | undefined;
  messageVariants?: string[];
  replyAiAgentId?: string | null | undefined;
}

export interface Recipient {
  id: string;
  name: string;
  phone: string | undefined;
  email: string | undefined;
  avatar?: string;
  variables: Record<string, string>;
  status: "pending" | "valid" | "invalid";
}

interface CampaignSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit" | "view";
  initialData: Partial<CampaignFormData> | undefined;
  onSubmit: (data: CampaignFormData) => Promise<void>;
  onCancel: () => void;
  loading: boolean | undefined;
  templates: Template[] | undefined;
  contacts: Contact[] | undefined;
  className: string | undefined;
}

export interface Template {
  id: string;
  name: string;
  channel: "whatsapp" | "email" | "sms";
  content: string;
  variables: string[];
}

export interface Contact {
  id: string;
  name: string;
  phone: string | undefined;
  email: string | undefined;
  avatar: string | undefined;
}

function StepIndicator({ current, total, labels }: { current: number; total: number; labels: string[] }) {
  return (
    <div className="flex items-center justify-between mb-6">
      {labels.map((label, index) => (
        <React.Fragment key={index}>
          <div className="flex flex-col items-center">
            <div
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-medium transition-all",
                index < current
                  ? "bg-primary border-primary text-primary-foreground"
                  : index === current
                  ? "bg-background border-primary text-primary"
                  : "bg-muted border-muted-foreground/50 text-muted-foreground"
              )}
            >
              {index < current ? <Check className="h-4 w-4" /> : index + 1}
            </div>
            <p className={cn("mt-1.5 text-xs text-center max-w-[80px]", index <= current ? "font-medium" : "text-muted-foreground")}>
              {label}
            </p>
          </div>
          {index < total - 1 && (
            <div
              className={cn(
                "flex-1 h-0.5 mx-2 transition-colors",
                index < current ? "bg-primary" : "bg-muted"
              )}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

function TemplateSelector({ templates, selectedId, onChange, loading }: {
  templates: Template[];
  selectedId: string | undefined;
  onChange: (id: string) => void;
  loading: boolean | undefined;
}) {
  return (
    <Select value={selectedId ?? ""} onValueChange={onChange} disabled={loading}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder={loading ? "Carregando templates..." : "Selecione um template"} />
      </SelectTrigger>
      <SelectContent>
        {templates.map((template) => (
          <SelectItem key={template.id} value={template.id}>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-4 px-1.5 text-xs">
                  {template.channel === "whatsapp" && <MessageSquare className="h-2.5 w-2.5" />}
                  {template.channel === "email" && <Mail className="h-2.5 w-2.5" />}
                  {template.channel === "sms" && <Smartphone className="h-2.5 w-2.5" />}
                  {template.channel}
                </Badge>
                <span className="font-medium">{template.name}</span>
              </div>
              <p className="text-xs text-muted-foreground truncate max-w-[300px]">
                {template.variables.length > 0
                  ? `Variáveis: ${template.variables.join(", ")}`
                  : "Sem variáveis"}
              </p>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RecipientManager({ recipients, contacts, onChange, loading }: {
  recipients: Recipient[];
  contacts: Contact[];
  onChange: (recipients: Recipient[]) => void;
  loading: boolean | undefined;
}) {
  const [search, setSearch] = React.useState("");
  const [selectedContactIds, setSelectedContactIds] = React.useState<Set<string>>(new Set());

  const filteredContacts = contacts.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search) ||
    c.email?.toLowerCase().includes(search.toLowerCase())
  );

  const addContacts = (contactIds: string[]) => {
    const newRecipients = contactIds
      .filter((id) => !recipients.some((r) => r.id === id))
      .map((id) => {
        const contact = contacts.find((c) => c.id === id)!;
        return {
          id: contact.id,
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          variables: {},
          status: "pending" as const,
        };
      });
    onChange([...recipients, ...newRecipients]);
    setSelectedContactIds(new Set());
  };

  const removeRecipient = (id: string) => {
    onChange(recipients.filter((r) => r.id !== id));
  };

  const updateVariable = (recipientId: string, key: string, value: string) => {
    onChange(
      recipients.map((r) =>
        r.id === recipientId ? { ...r, variables: { ...r.variables, [key]: value } } : r
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium">Destinatários ({recipients.length})</h4>
        <Button variant="outline" size="sm" onClick={() => addContacts(Array.from(selectedContactIds))} disabled={selectedContactIds.size === 0 || loading}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Adicionar selecionados
        </Button>
      </div>

      <div className="border rounded-lg overflow-hidden">
        <div className="p-3 border-b bg-muted/30">
          <div className="relative max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              placeholder="Buscar contatos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-input bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        <ScrollArea className="max-h-[200px]">
          <div className="divide-y">
            {filteredContacts.map((contact) => (
              <label key={contact.id} className="flex items-center gap-3 p-3 hover:bg-muted/50 cursor-pointer">
                <Checkbox
                  checked={selectedContactIds.has(contact.id)}
                  onCheckedChange={(checked) => {
                    setSelectedContactIds((prev) => {
                      const next = new Set(prev);
                      checked ? next.add(contact.id) : next.delete(contact.id);
                      return next;
                    });
                  }}
                />
                <Avatar className="h-8 w-8">
                  {contact.avatar ? (
                    <AvatarImage src={contact.avatar} alt={contact.name} />
                  ) : (
                    <AvatarFallback className="text-xs">{contact.name.charAt(0).toUpperCase()}</AvatarFallback>
                  )}
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{contact.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {contact.phone ?? contact.email ?? "Sem contato"}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </ScrollArea>
      </div>

      {recipients.length > 0 && (
        <Separator />
      )}

      <div className="space-y-3 max-h-[300px] overflow-auto">
        {recipients.map((recipient, _index) => (
          <div key={recipient.id} className="p-3 border rounded-lg bg-card">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar className="h-8 w-8">
                  {recipient.avatar ? (
                    <AvatarImage src={recipient.avatar} alt={recipient.name} />
                  ) : (
                    <AvatarFallback className="text-xs">{recipient.name.charAt(0).toUpperCase()}</AvatarFallback>
                  )}
                </Avatar>
                <div className="min-w-0">
                  <p className="font-medium truncate">{recipient.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {recipient.phone ?? recipient.email ?? "Sem contato"}
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => removeRecipient(recipient.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            {Object.keys(recipient.variables).length > 0 && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {Object.entries(recipient.variables).map(([key, value]: [string, string]) => (
                  <div key={key} className="space-y-1">
                    <Label className="text-xs text-muted-foreground">{ "{" + key + "}" }</Label>
                    <Input
                      value={String(value)}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateVariable(recipient.id, key, e.target.value)}
                      placeholder={key}
                      className="h-8 text-sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {recipients.length === 0 && contacts.length > 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <Users className="mx-auto h-10 w-10 mb-2 opacity-50" />
          <p className="text-sm">Nenhum destinatário adicionado</p>
          <p className="text-xs">Selecione contatos acima e clique em "Adicionar selecionados"</p>
        </div>
      )}
    </div>
  );
}

function VariableEditor({ variables, templateVariables, onChange }: {
  variables: Record<string, string>;
  templateVariables: string[];
  onChange: (variables: Record<string, string>) => void;
}) {
  const allKeys = new Set([...Object.keys(variables), ...templateVariables]);

  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Variáveis da campanha</Label>
      <p className="text-xs text-muted-foreground">
        Defina valores padrão para as variáveis. Cada destinatário pode sobrescrever individualmente.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from(allKeys).map((key) => (
          <div key={key} className="space-y-1">
            <Label className="text-xs font-medium">{ "{" + key + "}" }</Label>
            <Input
              value={variables[key] ?? ""}
              onChange={(e) => onChange({ ...variables, [key]: e.target.value })}
              placeholder={templateVariables.includes(key) ? "Do template" : "Valor padrão"}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function SchedulePicker({ scheduledAt, onChange }: { scheduledAt: string | undefined; onChange: (date: string | undefined) => void }) {
  const [date, setDate] = React.useState(scheduledAt ? scheduledAt.split("T")[0] : "");
  const [time, setTime] = React.useState(scheduledAt ? scheduledAt.split("T")[1]?.slice(0, 5) : "09:00");

  React.useEffect(() => {
    if (date && time) {
      onChange(`${date}T${time}:00`);
    } else {
      onChange(undefined);
    }
  }, [date, time, onChange]);

  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Agendar envio</Label>
      <div className="flex gap-3">
        <div className="flex-1">
          <Label className="text-xs text-muted-foreground">Data</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={format(new Date(), "yyyy-MM-dd")}
          />
        </div>
        <div className="flex-1">
          <Label className="text-xs text-muted-foreground">Hora</Label>
          <Input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Deixe vazio para enviar imediatamente.
      </p>
    </div>
  );
}

function PreviewPanel({ data, template }: { data: CampaignFormData; template: Template | undefined }) {
  const previewContent = template?.content
    ? template.content.replace(/\{\{(\w+)\}\}/g, (match, key) => data.variables[key] ?? match)
    : "Selecione um template para ver a prévia";

  return (
    <Card className="h-full">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-medium">Prévia da mensagem</h4>
        <Badge variant="outline" className="text-xs">
          {template?.channel === "whatsapp" && <MessageSquare className="h-2.5 w-2.5 mr-1" />}
          {template?.channel === "email" && <Mail className="h-2.5 w-2.5 mr-1" />}
          {template?.channel === "sms" && <Smartphone className="h-2.5 w-2.5 mr-1" />}
          {template?.channel ?? "—"}
        </Badge>
      </div>
      <div className="bg-muted/30 rounded-lg p-4 min-h-[150px] max-h-[300px] overflow-auto whitespace-pre-wrap text-sm font-mono border">
        {previewContent}
      </div>
    </Card>
  );
}

export function CampaignSheet({
  open,
  onOpenChange,
  mode = "create",
  initialData = {} as any,
  onSubmit,
  onCancel,
  loading = false,
  templates = [] as Template[],
  contacts = [] as Contact[],
  className,
}: CampaignSheetProps) {
  const [step, setStep] = React.useState(1);
  const [formData, setFormData] = React.useState<CampaignFormData>({
    name: initialData?.name ?? "",
    channel: initialData?.channel ?? "whatsapp",
    templateId: initialData?.templateId,
    templateName: initialData?.templateName,
    templateContent: initialData?.templateContent,
    variables: initialData?.variables ?? {},
    scheduledAt: initialData?.scheduledAt,
    recipients: initialData?.recipients ?? [],
    tags: initialData?.tags ?? [],
    dailyLimit: initialData?.dailyLimit ?? 50,
    messageVariants: initialData?.messageVariants ?? [],
    replyAiAgentId: initialData?.replyAiAgentId ?? null,
  });
  const steps = [
    { label: "Básico", icon: <FileText className="h-4 w-4" /> },
    { label: "Template", icon: <MessageSquare className="h-4 w-4" /> },
    { label: "Destinatários", icon: <Users className="h-4 w-4" /> },
    { label: "Agendamento", icon: <Clock className="h-4 w-4" /> },
    { label: "Revisão", icon: <Eye className="h-4 w-4" /> },
  ];

  const handleSubmit = async () => {
    await onSubmit(formData);
    onOpenChange(false);
  };

  const canProceed = (currentStep: number) => {
    switch (currentStep) {
      case 1:
        return formData.name.trim().length > 0;
      case 2:
        return !!formData.templateId;
      case 3:
        return formData.recipients.length > 0;
      case 4:
        return true;
      default:
        return true;
    }
  };

  const currentTemplate = templates.find((t) => t.id === formData.templateId);

  if (mode === "view") {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" size="xl" className={cn("max-h-[90vh]", className)}>
          <SheetHeader>
            <SheetTitle>{initialData.name ?? "Visualizar campanha"}</SheetTitle>
            <SheetDescription>Modo de visualização - apenas leitura</SheetDescription>
          </SheetHeader>
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-4">
              <PreviewPanel data={formData} template={currentTemplate} />
            </div>
          </ScrollArea>
          <SheetFooter>
            <Button variant="outline" onClick={onCancel}>Fechar</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" size="xl" className={cn("max-h-[90vh] flex flex-col", className)}>
        <SheetHeader>
          <div className="flex items-center justify-between">
            <div>
              <SheetTitle>{mode === "create" ? "Nova campanha" : "Editar campanha"}</SheetTitle>
              <SheetDescription>Preencha as informações para criar sua campanha</SheetDescription>
            </div>
            <Badge variant="outline" className="text-xs">
              Passo {step} de {steps.length}
            </Badge>
          </div>
        </SheetHeader>

        <Separator />

        <StepIndicator current={step} total={steps.length} labels={steps.map((s) => s.label)} />

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-6">
            {step === 1 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="campanha-nome" className="text-sm font-medium">Nome da campanha</Label>
                  <Input
                    id="campanha-nome"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Ex: Promoção Black Friday 2024"
                    maxLength={100}
                  />
                </div>
                {mode === "edit" && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="campanha-limite-diario" className="text-sm font-medium">Limite diário</Label>
                      <Input
                        id="campanha-limite-diario"
                        type="number"
                        value={formData.dailyLimit ?? ""}
                        onChange={(e) => setFormData({ ...formData, dailyLimit: e.target.value ? Number(e.target.value) : undefined })}
                        placeholder="Ex: 50"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="campanha-mensagem" className="text-sm font-medium">Mensagem</Label>
                      <textarea
                        id="campanha-mensagem"
                        value={formData.messageVariants?.[0] ?? ""}
                        onChange={(e) => setFormData({ ...formData, messageVariants: [e.target.value] })}
                        rows={3}
                        className="w-full"
                        placeholder="Olá {{nome}}, sua promoção está aqui!"
                      />
                    </div>
                  </>
                )}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Canal *</Label>
                  <Select value={formData.channel} onValueChange={(v) => setFormData({ ...formData, channel: v as any })} onOpenChange={() => {}}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="whatsapp">
                        <div className="flex items-center gap-2">
                          <MessageSquare className="h-4 w-4 text-green-500" />
                          <span>WhatsApp</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="email">
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-blue-500" />
                          <span>E-mail</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="sms">
                        <div className="flex items-center gap-2">
                          <Smartphone className="h-4 w-4 text-purple-500" />
                          <span>SMS</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Tags</Label>
                  <div className="flex flex-wrap gap-2">
                    {formData.tags.map((tag, i) => (
                      <Badge key={i} variant="secondary" className="gap-1">
                        {tag}
                        <Button variant="ghost" size="icon" className="h-4 w-4 p-0" onClick={() => setFormData({ ...formData, tags: formData.tags.filter((_, j) => j !== i) })}>
                          <X className="h-2.5 w-2.5" />
                        </Button>
                      </Badge>
                    ))}
                    <Input
                      placeholder="Adicionar tag (Enter para confirmar)"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.currentTarget.value.trim()) {
                          setFormData({ ...formData, tags: [...formData.tags, e.currentTarget.value.trim()] });
                          e.currentTarget.value = "";
                        }
                      }}
                      className="w-auto min-w-[200px]"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Template *</Label>
                  <TemplateSelector
                    templates={templates.filter((t) => t.channel === formData.channel)}
                    selectedId={formData.templateId}
                    onChange={(id) => {
                      const template = templates.find((t) => t.id === id);
                      setFormData({ ...formData, templateId: id, templateName: template?.name, templateContent: template?.content });
                    }}
                    loading={loading}
                  />
                </div>

                {currentTemplate && (
                  <VariableEditor
                    variables={formData.variables}
                    templateVariables={currentTemplate.variables}
                    onChange={(vars) => setFormData({ ...formData, variables: vars })}
                  />
                )}

                {currentTemplate && (
                  <PreviewPanel data={formData} template={currentTemplate} />
                )}
              </div>
            )}

            {step === 3 && (
              <RecipientManager
                recipients={formData.recipients}
                contacts={contacts}
                onChange={(recipients) => setFormData({ ...formData, recipients })}
                loading={loading}
              />
            )}

            {step === 4 && (
              <SchedulePicker scheduledAt={formData.scheduledAt} onChange={(date) => setFormData({ ...formData, scheduledAt: date })} />
            )}

            {step === 5 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Card>
                    <h5 className="font-medium mb-2">Informações básicas</h5>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between"><dt className="text-muted-foreground">Nome</dt><dd className="font-medium">{formData.name}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted-foreground">Canal</dt><dd>{formData.channel}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted-foreground">Template</dt><dd>{formData.templateName ?? "—"}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted-foreground">Destinatários</dt><dd className="font-medium">{formData.recipients.length}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted-foreground">Agendamento</dt><dd>{formData.scheduledAt ? format(new Date(formData.scheduledAt), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "Imediato"}</dd></div>
                    </dl>
                  </Card>
                  <Card>
                    <h5 className="font-medium mb-2">Variáveis</h5>
                    <div className="space-y-1 text-sm">
                      {Object.entries(formData.variables).length > 0 ? (
                        Object.entries(formData.variables).map(([k, v]) => (
                          <div key={k} className="flex justify-between"><span className="text-muted-foreground">{ "{" + k + "}" }</span><span className="font-medium">{v}</span></div>
                        ))
                      ) : (
                        <p className="text-muted-foreground">Nenhuma variável definida</p>
                      )}
                    </div>
                  </Card>
                </div>
                <PreviewPanel data={formData} template={currentTemplate} />
              </div>
            )}
          </div>
        </ScrollArea>

        <SheetFooter className="flex flex-col sm:flex-row gap-3 w-full">
          <Button
            variant="outline"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="sm:flex-1"
          >
            <ChevronLeft className="mr-2 h-4 w-4" />
            Voltar
          </Button>
          {step < steps.length && mode !== "edit" ? (
            <Button
              onClick={() => setStep((s) => Math.min(steps.length, s + 1))}
              disabled={!canProceed(step) || loading}
              className="sm:flex-1"
            >
              Próximo
              <ChevronRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={loading} className="sm:flex-1">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {loading ? "Salvando..." : mode === "create" ? "Criar campanha" : "Salvar alterações"}
            </Button>
          )}
          <Button variant="outline" onClick={onCancel} className="sm:flex-1">
            Cancelar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}