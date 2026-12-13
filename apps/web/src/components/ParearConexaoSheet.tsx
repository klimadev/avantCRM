import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import '../styles/conexoes.css';
import { apiRequest, errorMessage } from '../lib/api';
import { canAccessDevRoute } from '../lib/dev-routes';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import type {
  ChannelConnectionDto,
  PairingCodeDto,
  PairingQrDto,
  PairingStatusDto,
} from '@avantcrm/contracts';

/* Intenção (Sheet Parear WhatsApp — passo 2 da jornada Criar -> Parear):
   - Um único formulário vivo: QR grande OU código, nunca os dois brigando pela
     atenção. Segmented control troca o meio; o polling de status é o mesmo.
   - QR sempre sobre fundo branco forçado (#fff via --qr-bg): a câmera precisa
     ler o código mesmo se o SO estiver em modo escuro — contraste é o produto.
   - Moldura de cantos do trilho-rail (3px laranja) sem glow: borda nítida.
   - Countdown é teto de frescor estimado no servidor (60s); ao zerar, overlay
     "Expirou" + "Gerar novo QR" — que repete SÓ o pedido do QR, nunca recria
     a instância nem volta ao passo 1.
   - Polling 2,5s com backoff em erro, pausa com aba oculta/offline (padrão do
     Inbox). Sem áudio. Sucesso: check desenhado + "Começar a usar" para o
     destino útil (/inbox se dev-route, senão /campanhas).
   - Copy sentence case, sem jargão: nada de nome do fornecedor nesta tela. */

const QR_FRESH_FALLBACK_MS = 60_000;
const POLL_MS = 2_500;
const POLL_MAX_MS = 30_000;

type Tab = 'qr' | 'codigo';
type Phase = 'loading' | 'ready' | 'expired' | 'error' | 'connected';

function statusText(status: string): string {
  switch (status) {
    case 'connected': return 'Conectado';
    case 'pairing': return 'Quase lá, confirmando…';
    case 'qr': return 'Aguardando você escanear…';
    case 'disconnected': return 'Gerando seu código…';
    default: return 'Aguardando…';
  }
}

function formatCountdown(msLeft: number): string {
  const total = Math.max(0, Math.ceil(msLeft / 1000));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

interface ParearConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  connection: ChannelConnectionDto | null;
  /** Chamado ao conectar (telefone já atualizado) para a lista refletir na hora. */
  onConnected?: (connection: ChannelConnectionDto) => void;
  /** De onde veio: 'criar' mostra o stepper 1 Criar -> 2 Parear; 'lista' dispensa o passo 1. */
  origin?: 'criar' | 'lista';
  /** Destino do botão "Começar a usar"; sem ele, /inbox (dev-route) ou /campanhas. */
  successPath?: string;
  onBackToCreate?: () => void;
}

export function ParearConexaoSheet({ open, onClose, connection, onConnected, origin = 'lista', successPath, onBackToCreate }: ParearConexaoSheetProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('qr');
  const [phase, setPhase] = useState<Phase>('loading');
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMessageText, setErrorMessageText] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [codePhone, setCodePhone] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyQr, setBusyQr] = useState(false);
  const [busyCode, setBusyCode] = useState(false);
  const [pollSummary, setPollSummary] = useState('');
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );

  const connectionIdRef = useRef<string | null>(null);
  const phaseRef = useRef<Phase>('loading');
  const pollTimerRef = useRef<number | undefined>(undefined);
  const pollBackoffRef = useRef(POLL_MS);
  const tickRef = useRef<number | undefined>(undefined);
  const connectedFiredRef = useRef(false);

  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== undefined) window.clearTimeout(pollTimerRef.current);
    pollTimerRef.current = undefined;
  }, []);

  const markConnected = useCallback((phoneValue: string | null) => {
    const conn = connectionIdRef.current;
    if (!conn || connectedFiredRef.current) return;
    connectedFiredRef.current = true;
    stopPolling();
    setPhase('connected');
    setPhone(phoneValue);
    if (onConnected && connection) {
      onConnected({ ...connection, status: 'connected', phone: phoneValue ?? connection.phone ?? null });
    }
  }, [connection, onConnected, stopPolling]);

  const loadQr = useCallback(async (id: string) => {
    setBusyQr(true);
    try {
      const result = await apiRequest<PairingQrDto>(`/api/conexoes/${encodeURIComponent(id)}/qr`, { method: 'POST' });
      if (connectionIdRef.current !== id) return;
      if (result.status === 'connected') {
        markConnected(result.phone ?? null);
        return;
      }
      if (result.status === 'error') {
        setPhase('error');
        setErrorMessageText(result.message ?? 'Não foi possível gerar o QR agora. Tente de novo.');
        return;
      }
      if (result.qrSvg) {
        setQrSvg(result.qrSvg);
        const exp = result.expiresAt ? Date.parse(result.expiresAt) : NaN;
        setExpiresAtMs(Number.isFinite(exp) ? exp : Date.now() + QR_FRESH_FALLBACK_MS);
        setPhase('ready');
        setErrorMessageText(null);
        return;
      }
      // disconnected/pairing sem SVG: mantém a aba de código útil ou mostra o aviso
      if (result.status === 'pairing') {
        setPhase('ready');
        setTab('codigo');
        setErrorMessageText(result.message ?? null);
        return;
      }
      setPhase('error');
      setErrorMessageText(result.message ?? 'O QR ainda não ficou pronto. Toque em "Gerar novo QR" para tentar de novo.');
    } catch (error) {
      if (connectionIdRef.current !== id) return;
      setPhase('error');
      setErrorMessageText(errorMessage(error));
    } finally {
      setBusyQr(false);
    }
  }, [markConnected]);

  // Abertura: reseta e busca o QR. Fechamento: para o polling (a linha mantém "Parear").
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reset síncrono de abertura (mesmo padrão dos demais Sheets) */
    if (!open || !connection) return;
    connectionIdRef.current = connection.id;
    connectedFiredRef.current = false;
    pollBackoffRef.current = POLL_MS;
    setTab('qr');
    setPhase('loading');
    setQrSvg(null);
    setExpiresAtMs(null);
    setErrorMessageText(null);
    setPhone(connection.phone ?? null);
    setCodePhone('');
    setCodeError(null);
    setPairingCode(null);
    setCopied(false);
    void loadQr(connection.id);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connection?.id]);

  useEffect(() => () => {
    stopPolling();
    if (tickRef.current !== undefined) window.clearInterval(tickRef.current);
  }, [stopPolling]);

  // Tick de 1s só para o countdown (não é polling de rede).
  useEffect(() => {
    if (!open) return;
    tickRef.current = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => { if (tickRef.current !== undefined) window.clearInterval(tickRef.current); };
  }, [open]);

  // Expiração vira overlay (não apaga o QR: esmaece) — derivada no render.

  // Polling de status: pausa oculta/offline, backoff em erro (padrão do Inbox).
  useEffect(() => {
    if (!open || !connection) return;
    let cancelled = false;
    const id = connection.id;
    const schedule = () => {
      if (cancelled) return;
      pollTimerRef.current = window.setTimeout(() => {
        void (async () => {
          if (!cancelled && document.visibilityState === 'visible' && navigator.onLine && phaseRef.current !== 'connected') {
            try {
              const result = await apiRequest<PairingStatusDto>(`/api/conexoes/${encodeURIComponent(id)}/status`);
              if (cancelled || connectionIdRef.current !== id) return;
              pollBackoffRef.current = POLL_MS;
              if (result.status === 'connected') {
                markConnected(result.phone ?? null);
                return;
              }
              if (result.status === 'pairing') setPollSummary('Quase lá, confirmando…');
              else if (result.status === 'qr') setPollSummary('Aguardando você escanear…');
              else if (result.status === 'error' && result.message) setPollSummary(result.message);
            } catch {
              pollBackoffRef.current = Math.min(POLL_MAX_MS, pollBackoffRef.current * 2);
            }
          }
          schedule();
        })();
      }, pollBackoffRef.current);
    };
    schedule();
    const onOnline = () => { pollBackoffRef.current = POLL_MS; };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      stopPolling();
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- id do efeito é connection?.id; o objeto só muda junto
  }, [open, connection?.id, markConnected, stopPolling]);

  const handleGenerateQr = () => {
    if (!connection || busyQr) return;
    setPhase('loading');
    setErrorMessageText(null);
    void loadQr(connection.id);
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connection || busyCode) return;
    const phoneTrimmed = codePhone.trim();
    if (phoneTrimmed.replace(/\D/g, '').length < 10) {
      setCodeError('Informe o número com DDD, ex.: 11 99999-9999.');
      return;
    }
    setBusyCode(true);
    setCodeError(null);
    try {
      const result = await apiRequest<PairingCodeDto>(`/api/conexoes/${encodeURIComponent(connection.id)}/pairing-code`, {
        method: 'POST',
        body: { phone: phoneTrimmed },
      });
      if (connectionIdRef.current !== connection.id) return;
      if (result.status === 'connected') {
        markConnected(result.phone ?? null);
        return;
      }
      if (result.code) {
        setPairingCode(result.code);
        setPhone(result.phone ?? null);
        setPhase('ready');
        setPollSummary('Quase lá, confirmando…');
        return;
      }
      setCodeError(result.message ?? 'Não foi possível gerar o código agora. Confira o número e tente de novo.');
    } catch (error) {
      setCodeError(errorMessage(error));
    } finally {
      setBusyCode(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleStartUsing = () => {
    onClose();
    void navigate(successPath ?? (canAccessDevRoute('/inbox', user?.email) ? '/inbox' : '/campanhas'));
  };

  if (!connection) return null;

  const msLeft = expiresAtMs === null ? QR_FRESH_FALLBACK_MS : Math.max(0, expiresAtMs - nowMs);
  const expired = phase === 'ready' && expiresAtMs !== null && nowMs >= expiresAtMs;
  const liveText = phase === 'connected'
    ? 'Conectado'
    : pollSummary || (phase === 'ready' ? statusText(tab === 'codigo' && pairingCode ? 'pairing' : 'qr') : statusText('disconnected'));
  const stepperVisible = origin === 'criar';
  const title = phase === 'connected' ? 'WhatsApp conectado' : 'Parear WhatsApp';

  /* Rodapé no contrato: secundário à esquerda, ação primária à direita
     (a mesma memória muscular dos demais Sheets). "Gerar novo QR" é a ação
     desta tela — primário; em conectado, "Começar a usar" segue primário. */
  const footer = phase === 'connected' ? (
    <>
      <button type="button" className="button button-secondary" onClick={onClose}>
        Fechar
      </button>
      <button type="button" className="button button-primary" onClick={handleStartUsing} autoFocus>
        Começar a usar
      </button>
    </>
  ) : (
    <>
      <button type="button" className="button button-secondary" onClick={onClose}>
        Parear depois
      </button>
      <button type="button" className="button button-primary" onClick={handleGenerateQr} disabled={busyQr}>
        <Icon name="refresh" size={14} aria-hidden="true" />
        {busyQr ? 'Gerando…' : 'Gerar novo QR'}
      </button>
    </>
  );

  return (
    <Sheet open={open} onClose={onClose} title={title} width="md" testId="parear-conexao-sheet" footer={footer} initialSnap="full">
      {/* Variante B: key só por aba re-anima QR↔código sem remontar no
          polling (phase no key zerava o input do código — regressão). */}
      <div key={tab} className={`parear sheet-step-enter${tab === 'codigo' ? ' sheet-step-enter--back' : ''}`}>
        {stepperVisible && (
          <ol className="parear-stepper" aria-label="Etapas da conexão">
            <li className="parear-step parear-step-done">
              <span className="parear-step-rail parear-step-rail-done" aria-hidden="true" />
              <span className="parear-step-num" aria-hidden="true"><Icon name="check" size={13} /></span>
              <span>Criar</span>
            </li>
            <li className="parear-step parear-step-active" aria-current="step">
              <span className="parear-step-rail" aria-hidden="true" />
              <span className="parear-step-num" aria-hidden="true">2</span>
              <span>Parear</span>
            </li>
          </ol>
        )}

        <p className="parear-instruction">
          {phase === 'connected'
            ? phone ? `Número conectado: ${formatPhone(phone)}.` : 'O número já pode atender.'
            : 'Escaneie com o WhatsApp do número que vai atender.'}
        </p>

        <div className="parear-live" role="status" aria-live="polite">
          <span className={`parear-live-dot ${phase === 'connected' ? 'parear-live-dot-on' : ''}`} aria-hidden="true" />
          <span>{liveText}</span>
        </div>

        {phase === 'connected' ? (
          <div className="parear-success" role="status">
            <svg className="parear-success-check" viewBox="0 0 52 52" width="72" height="72" aria-hidden="true">
              <circle className="parear-success-circle" cx="26" cy="26" r="24" />
              <path className="parear-success-mark" d="M14 27l8 8 16-17" />
            </svg>
            <strong>WhatsApp conectado</strong>
            {phone && <span className="parear-success-phone">{formatPhone(phone)}</span>}
          </div>
        ) : (
          <>
            <div className="parear-tabs" role="tablist" aria-label="Forma de parear">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'qr'}
                className={`parear-tab ${tab === 'qr' ? 'parear-tab-active' : ''}`}
                onClick={() => setTab('qr')}
              >
                QR code
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'codigo'}
                className={`parear-tab ${tab === 'codigo' ? 'parear-tab-active' : ''}`}
                onClick={() => setTab('codigo')}
              >
                Código de pareamento
              </button>
            </div>

            {phase === 'error' && errorMessageText && (
              <div className="conexoes-banner conexoes-banner-warning parear-error" role="alert">
                <Icon name="warning" size={14} aria-hidden="true" />
                <span>{errorMessageText}</span>
                <button type="button" className="button button-secondary button-compact" onClick={handleGenerateQr} disabled={busyQr}>
                  {busyQr ? 'Tentando…' : 'Tentar de novo'}
                </button>
              </div>
            )}

            {tab === 'qr' ? (
              <div className="parear-qr-zone">
                <div className={`parear-qr-frame ${expired ? 'parear-qr-frame-expired' : ''}`}>
                  <span className="parear-corner parear-corner-tl" aria-hidden="true" />
                  <span className="parear-corner parear-corner-tr" aria-hidden="true" />
                  <span className="parear-corner parear-corner-bl" aria-hidden="true" />
                  <span className="parear-corner parear-corner-br" aria-hidden="true" />
                  {phase === 'loading' || busyQr ? (
                    <div className="parear-qr-loading" role="status">
                      <span className="button-spinner" aria-hidden="true" />
                      <span>Gerando seu código…</span>
                    </div>
                  ) : qrSvg ? (
                    // SVG do servidor via <img>: fundo branco forçado pela moldura (--qr-bg)
                    <img className="parear-qr-img" src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`} alt="QR code do WhatsApp para parear" width={320} height={320} />
                  ) : (
                    <div className="parear-qr-empty">
                      <span>Nenhum QR pronto ainda.</span>
                    </div>
                  )}
                  {expired && (
                    <div className="parear-qr-overlay" role="alert">
                      <strong>Expirou</strong>
                      <span>Gere um novo QR para continuar.</span>
                      <button type="button" className="button button-primary" onClick={handleGenerateQr} disabled={busyQr} autoFocus>
                        Gerar novo QR
                      </button>
                    </div>
                  )}
                </div>
                {!expired && phase !== 'loading' && qrSvg && (
                  <p className="parear-countdown" aria-live="off">
                    Expira em <strong className="tabular-nums">{formatCountdown(msLeft)}</strong>
                  </p>
                )}
                <p className="parear-hint">WhatsApp → Aparelhos conectados → Conectar um aparelho.</p>
              </div>
            ) : (
              <form className="parear-code-zone" onSubmit={(e) => { void handleRequestCode(e); }} noValidate>
                <p className="parear-code-instruction">
                  {pairingCode && phone
                    ? <>No aparelho <strong>{formatPhone(phone)}</strong>, toque em “Conectar com número de telefone” e digite:</>
                    : 'Informe o número que vai atender. O código aparece para digitar nesse aparelho.'}
                </p>
                {!pairingCode ? (
                  <div className="field">
                    <label htmlFor="parear-phone" className="field-label">Número do WhatsApp</label>
                    <input
                      id="parear-phone"
                      className="text-input font-data tabular-nums"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="11 99999-9999"
                      value={codePhone}
                      onChange={(e) => { setCodePhone(e.target.value); setCodeError(null); }}
                      disabled={busyCode}
                      aria-invalid={codeError ? 'true' : 'false'}
                      aria-describedby={codeError ? 'parear-phone-error' : undefined}
                    />
                    {codeError && <p id="parear-phone-error" className="field-error" role="alert">{codeError}</p>}
                    <button type="submit" className="button button-primary parear-code-submit" disabled={busyCode}>
                      {busyCode && <span className="button-spinner" aria-hidden="true" />}
                      {busyCode ? 'Gerando…' : 'Gerar código'}
                    </button>
                  </div>
                ) : (
                  <div className="parear-code-box">
                    <code className="parear-code-value" aria-label={`Código de pareamento ${pairingCode}`}>{pairingCode}</code>
                    <button type="button" className="button button-secondary" onClick={() => { void handleCopyCode(); }}>
                      {copied ? <><Icon name="check" size={14} aria-hidden="true" /> Copiado</> : <><Icon name="copy" size={14} aria-hidden="true" /> Copiar</>}
                    </button>
                    <button type="button" className="button button-quiet" onClick={() => { setPairingCode(null); }}>
                      Usar outro número
                    </button>
                  </div>
                )}
              </form>
            )}
          </>
        )}

        {stepperVisible && onBackToCreate && phase !== 'connected' && (
          <button type="button" className="button-quiet parear-back" onClick={onBackToCreate}>
            ← Voltar à criação
          </button>
        )}
        <span className="sr-only" data-reduced-motion={reducedMotion ? 'true' : undefined} aria-hidden="true" />
      </div>
    </Sheet>
  );
}
