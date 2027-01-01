import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { apiRequest, errorMessage } from '../lib/api';
import { AiGovernanceTab } from '../components/platform/AiGovernanceTab';
import { AuditTab } from '../components/platform/AuditTab';
import { FinanceTab } from '../components/platform/FinanceTab';
import { InvitesTab } from '../components/platform/InvitesTab';
import { TenantsTab } from '../components/platform/TenantsTab';
import '../styles/platform.css';

const tabs = [
  { id: 'finance', label: 'Financeiro SaaS', icon: 'analytics' },
  { id: 'tenants', label: 'Empresas Clientes', icon: 'building' },
  { id: 'invites', label: 'Convites & Planos', icon: 'mail' },
  { id: 'ai', label: 'Governança de IA', icon: 'spark' },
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
      retry();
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
      await apiRequest('/api/platform/impersonate', { method: 'DELETE' });
      retry();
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
      <section className="platform-restricted" role="alert">
        <span className="state-icon"><Icon name="lock" size={23} /></span>
        <h2>Acesso restrito ao super admin</h2>
        <p>O console SaaS reúne dados financeiros e administrativos de todas as empresas clientes. Sua conta não tem permissão para acessá-lo.</p>
      </section>
    );
  }

  return (
    <div className="platform-console">
      {user.impersonatedTenantId && (
        <section className="impersonation-banner" aria-label="Impersonação ativa">
          <span className="impersonation-icon"><Icon name="eye" size={18} /></span>
          <div><strong>Impersonação ativa</strong><p>Você está acessando o workspace de uma empresa cliente. As ações ficam registradas na auditoria.</p></div>
          <button className="button button-secondary button-compact" type="button" onClick={() => { void stopImpersonation(); }} disabled={leavingImpersonation}>
            {leavingImpersonation ? <span className="button-spinner dark" /> : <Icon name="logout" size={14} />}
            {leavingImpersonation ? 'Saindo…' : 'Sair da impersonação'}
          </button>
        </section>
      )}
      {actionError && <div className="inline-error" role="alert"><span>{actionError}</span><button type="button" onClick={() => setActionError(null)}>Dispensar</button></div>}

      <nav className="platform-tabs" aria-label="Seções do console SaaS" role="tablist">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`platform-tab-${tab.id}`}
            className={activeTab === tab.id ? 'is-active' : ''}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`platform-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            <Icon name={tab.icon} size={16} /><span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <section
        id={`platform-panel-${activeTab}`}
        className="platform-tab-panel"
        role="tabpanel"
        aria-labelledby={`platform-tab-${activeTab}`}
      >
        {activeTab === 'finance' && <FinanceTab />}
        {activeTab === 'tenants' && <TenantsTab onImpersonate={startImpersonation} impersonationTarget={impersonationTarget} activeTenantId={user.impersonatedTenantId} onOpenInvites={() => setActiveTab('invites')} />}
        {activeTab === 'invites' && <InvitesTab />}
        {activeTab === 'ai' && <AiGovernanceTab />}
        {activeTab === 'audit' && <AuditTab />}
      </section>
    </div>
  );
}
