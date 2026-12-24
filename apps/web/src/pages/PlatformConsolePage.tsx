"use client";
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { apiRequest, errorMessage } from '../lib/api';
import { AuditTab } from '../components/platform/AuditTab';
import { FinanceTab } from '../components/platform/FinanceTab';
import { InvitesTab } from '../components/platform/InvitesTab';
import { TenantsTab } from '../components/platform/TenantsTab';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

const tabs = [
  { id: 'finance', label: 'Financeiro SaaS', icon: 'analytics' },
  { id: 'tenants', label: 'Empresas Clientes', icon: 'building' },
  { id: 'invites', label: 'Convites & Planos', icon: 'mail' },
  { id: 'audit', label: 'Auditoria', icon: 'shield' },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: IconName }>;

type ConsoleTab = (typeof tabs)[number]['id'];

export function PlatformConsolePage() {
  const { user, retry } = useAuth();
  const [activeTab, setActiveTab] = useState<ConsoleTab>('finance');
  const [impersonationTarget, setImpersonationTarget] = useState<string | null>(null);
  const [leavingImpersonation, setLeavingImpersonation] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function startImpersonation(tenantId: string) {
    setImpersonationTarget(tenantId);
    setActionError(null);
    try {
      await apiRequest('/api/platform/impersonate', { method: 'POST', body: { tenantId } });
      void retry();
    } catch (reason) {
      setActionError(errorMessage(reason));
    } finally {
      setImpersonationTarget(null);
    }
  }

  async function stopImpersonation() {
    setLeavingImpersonation(true);
    setActionError(null);
    try {
      await apiRequest('/api/platform/impersonate/stop', { method: 'POST' });
      void retry();
    } catch (reason) {
      setActionError(errorMessage(reason));
    } finally {
      setLeavingImpersonation(false);
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    document.getElementById(`platform-tab-${nextTab.id}`)?.focus();
  }

  if (!user) return null;
  if (!user.isSuperAdmin) {
    return (
      <Card className="min-h-[320px] flex items-center justify-center p-8">
        <CardContent className="flex flex-col items-center gap-4 text-center max-w-md">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted">
            <Icon name="lock" size={23} className="text-muted-foreground" />
          </div>
          <div>
            <CardTitle className="text-lg">Acesso restrito ao super admin</CardTitle>
            <CardDescription className="text-base">
              O console SaaS reúne dados financeiros e administrativos de todas as empresas clientes. Sua conta não tem permissão para acessá-lo.
            </CardDescription>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {user.impersonatedTenantId && (
        <Card className="bg-orange-50 border-orange-200">
          <CardContent className="flex items-center gap-3 p-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-orange-600">
              <Icon name="eye" size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm text-orange-700">Impersonação ativa</p>
              <p className="text-xs text-orange-600">Você está acessando o workspace de uma empresa cliente. As ações ficam registradas na auditoria.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => { void stopImpersonation(); }} disabled={leavingImpersonation}>
              {leavingImpersonation ? <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="logout" size={14} className="mr-1" />}
              {leavingImpersonation ? 'Saindo…' : 'Sair da impersonação'}
            </Button>
          </CardContent>
        </Card>
      )}

      {actionError && (
        <Card className="bg-red-50 border-red-200">
          <CardContent className="flex items-center justify-between p-3">
            <span className="text-sm text-red-700">{actionError}</span>
            <Button variant="ghost" size="sm" onClick={() => setActionError(null)}>
              Dispensar
            </Button>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ConsoleTab)} className="w-full">
        <TabsList className="grid w-full grid-cols-4 bg-muted p-1 rounded-lg" role="tablist" aria-label="Seções do console SaaS">
          {tabs.map((tab, index) => (
            <TabsTrigger
              key={tab.id}
              id={`platform-tab-${tab.id}`}
              value={tab.id}
              className="flex items-center justify-center gap-2 min-h-[34px] px-3 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm"
              onKeyDown={(event) => handleTabKeyDown(event as KeyboardEvent<HTMLButtonElement>, index)}
            >
              <Icon name={tab.icon} size={16} />
              <span>{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="finance" className="mt-4" id="platform-panel-finance" role="tabpanel" aria-labelledby="platform-tab-finance">
          <FinanceTab />
        </TabsContent>
        <TabsContent value="tenants" className="mt-4" id="platform-panel-tenants" role="tabpanel" aria-labelledby="platform-tab-tenants">
          <TenantsTab onImpersonate={startImpersonation} impersonationTarget={impersonationTarget} activeTenantId={user.impersonatedTenantId} onOpenInvites={() => setActiveTab('invites')} />
        </TabsContent>
        <TabsContent value="invites" className="mt-4" id="platform-panel-invites" role="tabpanel" aria-labelledby="platform-tab-invites">
          <InvitesTab />
        </TabsContent>
        <TabsContent value="audit" className="mt-4" id="platform-panel-audit" role="tabpanel" aria-labelledby="platform-tab-audit">
          <AuditTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}