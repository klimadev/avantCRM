"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { apiRequest, errorMessage } from '../lib/api';
import { formatPhone } from '../lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
   - QR fresco sem clique: o backend expõe `version`/`rotatedAt` do QR do gate;
     quando a versão muda entre pedidos, o QR exibido troca sozinho. Sem número
     mentiroso: o texto é "atualiza sozinho" ancorado na rotação observada
     (ver PAIR-004/009 no design-spec) — nada de countdown fixo de 60s.
   - Erro transitório (retryable do backend / falha de rede) entra em
     "Tentando novamente… n/3" com backoff 1s→2s→4s até ~40s no total; só
     depois vira banner com "Tentar de novo" (repete SÓ o pedido do QR).
   - Polling de status 2,5s com backoff em erro, pausa com aba oculta/offline
     (padrão do Inbox). Sem áudio. Sucesso: check desenhado e, após ~1,2s, o
     Sheet fecha sozinho — EXCETO com foco dentro dele (quem está digitando
     nunca perde a tela); "Começar a usar" segue como ação manual equivalente.
   - Copy sentence case, sem jargão: nada de nome do fornecedor nesta tela. */

const QR_FRESH_FALLBACK_MS = 25_000;
const POLL_MS = 2_500;
const POLL_MAX_MS = 30_000;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000] as const;
const RETRY_TOTAL_BUDGET_MS = 40_000;
const AUTO_CLOSE_MS = 1_200;

function maskBrPhone(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function digitsOfBrPhone(masked: string): string {
  const d = masked.replace(/\D/g, '');
  return d.length === 12 || d.length === 13 ? d.slice(2) : d;
}

function knownPairingPhone(connection: ChannelConnectionDto | null): string | null {
  const fromConn = connection?.phone ? digitsOfBrPhone(connection.phone) : '';
  if (fromConn.length === 10 || fromConn.length === 11) return fromConn;
  try {
    const stored = connection ? window.localStorage.getItem(`parear-phone:${connection.id}`) : null;
    if (stored) {
      const d = digitsOfBrPhone(stored);
      if (d.length === 10 || d.length === 11) return d;
    }
  } catch { /* armazenamento indisponível: sem pré-preenchimento */ }
  return null;
}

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
  onConnected?: (connection: ChannelConnectionDto) => void;
  origin?: 'criar' | 'lista';
  successPath?: string;
  onBackToCreate?: () => void;
}

export function ParearConexaoSheet({
  open,
  onClose,
  connection,
  onConnected,
  origin = 'lista',
  successPath,
  onBackToCreate,
}: ParearConexaoSheetProps) {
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
  const [qrVersion, setQrVersion] = useState<string | null>(null);
  const [rotatedAtMs, setRotatedAtMs] = useState<number | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [focusInside, setFocusInside] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const connectionIdRef = useRef<string | null>(null);
  const phaseRef = useRef<Phase>('loading');
  const pollTimerRef = useRef<number | undefined>(undefined);
  const pollBackoffRef = useRef(POLL_MS);
  const tickRef = useRef<number | undefined>(undefined);
  const connectedFiredRef = useRef(false);
  const qrVersionRef = useRef<string | null>(null);
  const rotatedAtRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);
  const retryDeadlineRef = useRef(0);
  const retryTimerRef = useRef<number | undefined>(undefined);
  const autoCloseTimerRef = useRef<number | undefined>(undefined);
  const qrReqSeqRef = useRef(0);
  const qrRefreshTimerRef = useRef<number | undefined>(undefined);
  const focusInsideRef = useRef(false);
  const expiresAtMsRef = useRef<number | null>(null);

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
    pollBackoffRef.current = POLL_MS;
  }, []);

  const stopRetry = useCallback(() => {
    if (retryTimerRef.current !== undefined) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = undefined;
    retryCountRef.current = 0;
    retryDeadlineRef.current = 0;
    setRetryAttempt(0);
  }, []);

  const stopQrRefresh = useCallback(() => {
    if (qrRefreshTimerRef.current !== undefined) window.clearTimeout(qrRefreshTimerRef.current);
    qrRefreshTimerRef.current = undefined;
  }, []);

  const scheduleQrRefresh = useCallback(() => {
    stopQrRefresh();
    const freshMs = expiresAtMsRef.current !== null
      ? Math.max(0, expiresAtMsRef.current - Date.now())
      : Math.max(0, (rotatedAtRef.current ?? 0) + QR_FRESH_FALLBACK_MS - Date.now());
    if (freshMs > 0) {
      qrRefreshTimerRef.current = window.setTimeout(() => {
        const connId = connectionIdRef.current;
        if (connId && phaseRef.current === 'ready' && qrSvg !== null) {
          qrReqSeqRef.current += 1;
          const seq = qrReqSeqRef.current;
          apiRequest<PairingQrDto>(`/api/conexoes/${encodeURIComponent(connId)}/qr`, { method: 'POST' })
            .then((result) => {
              if (seq !== qrReqSeqRef.current) return;
              if (connectionIdRef.current !== connId) return;
              if (phaseRef.current !== 'ready') return;
              if (result.qrSvg !== qrSvg) {
                setQrSvg(result.qrSvg ?? null);
                if (result.version !== undefined) setQrVersion(String(result.version));
                if (result.rotatedAt) {
                  const rot = new Date(result.rotatedAt).getTime();
                  setRotatedAtMs(rot);
                  rotatedAtRef.current = rot;
                }
              }
            })
            .catch(() => { /* silencioso: o polling de status cobre a recuperação */ });
        }
      }, freshMs);
    }
  }, [qrSvg, stopQrRefresh]);

  const loadQr = useCallback(async (connId: string, _forceNew = false) => {
    setBusyQr(true);
    setErrorMessageText(null);
    try {
      qrReqSeqRef.current += 1;
      const seq = qrReqSeqRef.current;
      const result = await apiRequest<PairingQrDto>(`/api/conexoes/${encodeURIComponent(connId)}/qr`, {
        method: 'POST',
      });
      if (seq !== qrReqSeqRef.current) return;
      if (connectionIdRef.current !== connId) return;
      if (result.status !== 'qr') {
        if (result.retryable === false) {
          setErrorMessageText(result.message ?? 'Erro ao carregar QR');
          setPhase('error');
          return;
        }
        throw new Error(result.message ?? 'Erro ao carregar QR');
      }
      setQrSvg(result.qrSvg ?? null);
      setQrVersion(result.version ?? null);
      if (result.version !== undefined) qrVersionRef.current = String(result.version);
      if (result.expiresAt) {
        const exp = new Date(result.expiresAt).getTime();
        setExpiresAtMs(exp);
        expiresAtMsRef.current = exp;
      }
      if (result.rotatedAt) {
        const rot = new Date(result.rotatedAt).getTime();
        setRotatedAtMs(rot);
        rotatedAtRef.current = rot;
      }
      setPhase('ready');
      setPollSummary('Aguardando você escanear…');
      stopRetry();
    } catch (error) {
      if (connectionIdRef.current !== connId) return;
      if (retryCountRef.current < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[retryCountRef.current];
        retryCountRef.current += 1;
        setRetryAttempt(retryCountRef.current);
        retryDeadlineRef.current = Date.now() + RETRY_TOTAL_BUDGET_MS;
        setPhase('loading');
        retryTimerRef.current = window.setTimeout(() => {
          void loadQr(connId, false);
        }, delay);
      } else {
        setErrorMessageText(errorMessage(error));
        setPhase('error');
      }
    } finally {
      setBusyQr(false);
    }
  }, [stopRetry]);

  const markConnected = useCallback((connectedPhone: string | null) => {
    if (connectedFiredRef.current) return;
    connectedFiredRef.current = true;
    stopPolling();
    stopRetry();
    stopQrRefresh();
    if (autoCloseTimerRef.current !== undefined) window.clearTimeout(autoCloseTimerRef.current);
    if (tickRef.current !== undefined) window.clearInterval(tickRef.current);
    setPhone(connectedPhone);
    setPhase('connected');
    setPollSummary('Conectado');
    if (connection) {
      onConnected?.({ ...connection, phone: connectedPhone ?? connection.phone, status: 'connected' });
    }
  }, [connection, onConnected, stopPolling, stopRetry, stopQrRefresh]);

  useEffect(() => {
    if (!open || !connection) return;
    connectionIdRef.current = connection.id;
    connectedFiredRef.current = false;
    qrVersionRef.current = null;
    rotatedAtRef.current = null;
    expiresAtMsRef.current = null;
    setQrSvg(null);
    setExpiresAtMs(null);
    setRotatedAtMs(null);
    setQrVersion(null);
    setPairingCode(null);
    setPhone(null);
    setCodePhone('');
    setCodeError(null);
    setErrorMessageText(null);
    setPollSummary('');
    setPhase('loading');
    setRetryAttempt(0);
    stopPolling();
    stopRetry();
    stopQrRefresh();
    if (autoCloseTimerRef.current !== undefined) window.clearTimeout(autoCloseTimerRef.current);
    if (tickRef.current !== undefined) window.clearInterval(tickRef.current);
    // Com telefone conhecido, o código pode ser gerado sem digitar nada: a aba
    // Código já abre com o código quando ele existir (ver efeito abaixo).
    void loadQr(connection.id, true);
  }, [open, connection?.id, loadQr, stopPolling, stopRetry, stopQrRefresh]);

  // Telefone conhecido (sync ou último usado nesta conexão): gera o código
  // automaticamente uma vez, para a aba Código já abrir pronta ao conferir.
  const autoCodeTriedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !connection) return;
    if (autoCodeTriedRef.current === connection.id) return;
    if (pairingCode || busyCode) return;
    const known = knownPairingPhone(connection);
    if (!known) return;
    autoCodeTriedRef.current = connection.id;
    void (async () => {
      try {
        const result = await apiRequest<PairingCodeDto>(`/api/conexoes/${encodeURIComponent(connection.id)}/pairing-code`, {
          method: 'POST',
          body: { phone: maskBrPhone(known) },
        });
        if (connectionIdRef.current !== connection.id) return;
        if (result.status === 'connected') { markConnected(result.phone ?? null); return; }
        if (result.code) {
          setPairingCode(result.code);
          setPhone(result.phone ?? null);
          setPhase((prev) => (prev === 'connected' ? prev : 'ready'));
          setPollSummary('Quase lá, confirmando…');
        }
      } catch { /* código automático é conveniência: falha silenciosa, campo segue editável */ }
    })();
  }, [open, connection?.id, pairingCode, markConnected]);

  useEffect(() => () => {
    stopPolling();
    stopRetry();
    stopQrRefresh();
    if (autoCloseTimerRef.current !== undefined) window.clearTimeout(autoCloseTimerRef.current);
    if (tickRef.current !== undefined) window.clearInterval(tickRef.current);
  }, [stopPolling, stopRetry, stopQrRefresh]);

  // Refresh silencioso a cada teto de frescor: se a versão rotacionou, o QR
  // exibido troca sozinho no applyQrResult; se o gate respondeu transitório,
  // o retry em camadas cobre. Sem overlay de "Expirou" prematuro.
  useEffect(() => {
    if (!open || phase !== 'ready' || !qrSvg) return;
    scheduleQrRefresh();
    return () => stopQrRefresh();
  }, [open, phase, qrSvg, qrVersion, scheduleQrRefresh, stopQrRefresh]);

  // Tick de 1s só para o countdown (não é polling de rede).
  useEffect(() => {
    if (!open) return;
    tickRef.current = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => { if (tickRef.current !== undefined) window.clearInterval(tickRef.current); };
  }, [open]);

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
  }, [open, connection?.id, markConnected, stopPolling]);

  const handleGenerateQr = () => {
    if (!connection || busyQr) return;
    setPhase('loading');
    setErrorMessageText(null);
    void loadQr(connection.id, true);
  };

  const handleRetryQr = () => {
    if (!connection || busyQr) return;
    retryCountRef.current = 0;
    retryDeadlineRef.current = Date.now() + RETRY_TOTAL_BUDGET_MS;
    setRetryAttempt(0);
    setPhase('loading');
    setErrorMessageText(null);
    void loadQr(connection.id, true);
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
        try {
          window.localStorage.setItem(`parear-phone:${connection.id}`, digitsOfBrPhone(result.phone ?? phoneTrimmed));
        } catch { /* sem persistência: o sync da conexão segue cobrindo */ }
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
    void navigate(successPath ?? '/inbox');
  };

  if (!connection) return null;

  // Countdown honesto: sem número fixo. Com rotação observada, mostramos o
  // teto de frescor da versão atual (rotatedAt + ciclo); sem ela, só
  // "atualiza sozinho" — proibido mostrar número que mente (PAIR-009).
  const msLeft = expiresAtMs === null ? QR_FRESH_FALLBACK_MS : Math.max(0, expiresAtMs - nowMs);
  const showCountdown = phase === 'ready' && qrSvg !== null && rotatedAtMs !== null && qrVersion !== null;
  const retrying = retryAttempt > 0 && phase === 'loading';
  const liveText = phase === 'connected'
    ? 'Conectado'
    : retrying
      ? `Tentando novamente… ${retryAttempt}/${RETRY_DELAYS_MS.length}`
      : pollSummary || (phase === 'ready' ? statusText(tab === 'codigo' && pairingCode ? 'pairing' : 'qr') : statusText('disconnected'));
  const stepperVisible = origin === 'criar';
  const title = phase === 'connected' ? 'WhatsApp conectado' : 'Parear WhatsApp';

  const footer = phase === 'connected' ? (
    <>
      <Button variant="secondary" onClick={onClose}>
        Fechar
      </Button>
      <Button variant="default" onClick={handleStartUsing} autoFocus>
        Começar a usar
      </Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose}>
        Parear depois
      </Button>
      <Button variant="default" onClick={handleGenerateQr} disabled={busyQr}>
        <Icon name="refresh" size={14} aria-hidden="true" />
        {busyQr ? 'Gerando…' : 'Gerar novo QR'}
      </Button>
    </>
  );

  return (
    <Sheet open={open} onClose={onClose} title={title} width="md" testId="parear-conexao-sheet" footer={footer} initialSnap="full">
      <div
        ref={sheetRef}
        onFocus={() => { focusInsideRef.current = true; setFocusInside(true); }}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          const panel = sheetRef.current;
          if (!next || !panel?.contains(next)) {
            focusInsideRef.current = false;
            setFocusInside(false);
            if (phaseRef.current === 'connected' && autoCloseTimerRef.current === undefined) {
              autoCloseTimerRef.current = window.setTimeout(() => {
                autoCloseTimerRef.current = undefined;
                if (!focusInsideRef.current) onClose();
              }, AUTO_CLOSE_MS);
            }
          }
        }}
        aria-busy={phase === 'loading' || busyQr || busyCode ? 'true' : undefined}
        data-version={qrVersion ?? undefined}
        data-focus-inside={focusInside ? 'true' : undefined}
      >
        <div key={tab} className={cn('parear sheet-step-enter', tab === 'codigo' && 'sheet-step-enter--back')}>
          {stepperVisible && (
            <ol className="flex items-center gap-4 text-sm" aria-label="Etapas da conexão">
              <li className="flex items-center gap-2 text-muted-foreground" aria-current="step">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-100 text-green-700 text-xs font-medium" aria-hidden="true">
                  <Icon name="check" size={13} />
                </span>
                <span>Criar</span>
              </li>
              <li className="flex items-center gap-2 text-foreground">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium" aria-hidden="true">2</span>
                <span>Parear</span>
              </li>
            </ol>
          )}
          {stepperVisible && connection && (
            <p className="text-sm font-medium text-foreground">{connection.name}</p>
          )}

          <p className="text-sm text-muted-foreground">
            {phase === 'connected'
              ? phone ? `Número conectado: ${formatPhone(phone)}.` : 'O número já pode atender.'
              : 'Escaneie com o WhatsApp do número que vai atender.'}
          </p>

          <div className="flex items-center gap-2 text-sm" role="status" aria-live="polite">
            <span className={cn('h-2 w-2 rounded-full', phase === 'connected' && 'bg-green-500', phase !== 'connected' && 'bg-primary animate-pulse')} aria-hidden="true" />
            <span>{liveText}</span>
          </div>

          {phase === 'connected' ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center" role="status">
              <svg className="h-18 w-18 text-green-500" viewBox="0 0 52 52" width="72" height="72" aria-hidden="true">
                <circle className="stroke-green-500 stroke-[3]" cx="26" cy="26" r="24" fill="none" strokeDasharray="150" strokeDashoffset="0" strokeLinecap="round" />
                <path className="stroke-green-500 stroke-[3.5]" d="M14 27l8 8 16-17" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="50" strokeDashoffset="0" />
              </svg>
              <strong className="text-lg">WhatsApp conectado</strong>
              {phone && <span className="font-mono tabular-nums text-muted-foreground">{formatPhone(phone)}</span>}
              {focusInside && <p className="text-xs text-muted-foreground">Toque em "Começar a usar" quando terminar.</p>}
            </div>
          ) : (
            <>
              <div className="flex gap-1 bg-muted p-1 rounded-lg" role="tablist" aria-label="Forma de parear">
                <Button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'qr'}
                  variant={tab === 'qr' ? 'default' : 'ghost'}
                  size="sm"
                  className="flex-1"
                  onClick={() => setTab('qr')}
                >
                  QR code
                </Button>
                <Button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'codigo'}
                  variant={tab === 'codigo' ? 'default' : 'ghost'}
                  size="sm"
                  className="flex-1"
                  onClick={() => setTab('codigo')}
                >
                  Código de pareamento
                </Button>
              </div>

              {phase === 'error' && errorMessageText && (
                <div className="flex items-center gap-2 p-3 rounded-lg border border-destructive/20 bg-destructive/5" role="alert">
                  <Icon name="warning" size={14} aria-hidden="true" className="text-destructive" />
                  <span className="text-sm text-destructive flex-1">{errorMessageText}</span>
                  <Button variant="secondary" size="sm" onClick={handleRetryQr} disabled={busyQr}>
                    {busyQr ? 'Tentando…' : 'Tentar de novo'}
                  </Button>
                </div>
              )}

              {retrying && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
                  <span>{`Tentando nuevamente… ${retryAttempt}/${RETRY_DELAYS_MS.length}`}</span>
                </p>
              )}

              {tab === 'qr' ? (
                <div className="relative">
                  <div className="relative rounded-xl border-4 border-primary/50 bg-white p-1">
                    <span className="absolute -top-[3px] -left-[3px] h-[9px] w-[9px] rounded-tl-lg border-t-3 border-l-3 border-primary" aria-hidden="true" />
                    <span className="absolute -top-[3px] -right-[3px] h-[9px] w-[9px] rounded-tr-lg border-t-3 border-r-3 border-primary" aria-hidden="true" />
                    <span className="absolute -bottom-[3px] -left-[3px] h-[9px] w-[9px] rounded-bl-lg border-b-3 border-l-3 border-primary" aria-hidden="true" />
                    <span className="absolute -bottom-[3px] -right-[3px] h-[9px] w-[9px] rounded-br-lg border-b-3 border-r-3 border-primary" aria-hidden="true" />
                    {phase === 'loading' && !qrSvg ? (
                      <div className="flex flex-col items-center justify-center h-80 w-full" role="status">
                        <div className="h-20 w-20 animate-pulse rounded-lg bg-muted mb-4" />
                        <span>{retryAttempt > 0 ? `Tentando novamente… ${retryAttempt}/${RETRY_DELAYS_MS.length}` : 'Preparando seu QR…'}</span>
                      </div>
                    ) : qrSvg ? (
                      <img
                        key={qrVersion ?? 'qr'}
                        src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`}
                        alt="QR code do WhatsApp para parear"
                        width={320}
                        height={320}
                        className="rounded-lg"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-80 w-full text-muted-foreground">
                        <span>Nenhum QR pronto ainda.</span>
                      </div>
                    )}
                  </div>
                  {phase === 'ready' && qrSvg && (
                    <p className="mt-3 text-center text-sm text-muted-foreground" aria-live="off">
                      {showCountdown ? (
                        <>Atualiza sozinho em <strong className="tabular-nums">{formatCountdown(msLeft)}</strong></>
                      ) : (
                        'Atualiza sozinho a cada poucos segundos'
                      )}
                    </p>
                  )}
                  <p className="mt-4 text-center text-xs text-muted-foreground">WhatsApp → Aparelhos conectados → Conectar um aparelho.</p>
                </div>
              ) : (
                <form onSubmit={(e) => { void handleRequestCode(e); }} noValidate className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    {pairingCode && phone
                      ? <>No aparelho <strong>{formatPhone(phone)}</strong>, toque em "Conectar com número de telefone" e digite:</>
                      : 'Informe o número que vai atender. O código aparece para digitar nesse aparelho.'}
                  </p>
                  {!pairingCode ? (
                    <div className="space-y-2">
                      <Label htmlFor="parear-phone" className="text-sm font-medium">Número do WhatsApp</Label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          id="parear-phone"
                          className="font-mono tabular-nums flex-1"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="11 99999-9999"
                          value={codePhone}
                          onChange={(e) => { setCodePhone(maskBrPhone(e.target.value)); setCodeError(null); }}
                          disabled={busyCode}
                          aria-invalid={codeError ? 'true' : 'false'}
                          aria-describedby={codeError ? 'parear-phone-error' : undefined}
                        />
                        <Button type="submit" disabled={busyCode} className="whitespace-nowrap">
                          {busyCode && <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
                          {busyCode ? 'Gerando…' : 'Gerar código'}
                        </Button>
                      </div>
                      {codeError && <p id="parear-phone-error" className="text-sm text-destructive" role="alert">{codeError}</p>}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="font-mono text-lg tabular-nums bg-muted px-3 py-2 rounded-lg flex-1 min-w-0 break-all" aria-label={`Código de pareamento ${pairingCode}`}>
                        {pairingCode}
                      </code>
                      <Button variant="secondary" size="sm" onClick={() => { void handleCopyCode(); }}>
                        {copied ? (
                          <>
                            <Icon name="check" size={14} aria-hidden="true" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Icon name="copy" size={14} aria-hidden="true" />
                            Copiar
                          </>
                        )}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => { setPairingCode(null); }}>
                        Usar outro número
                      </Button>
                    </div>
                  )}
                </form>
              )}
            </>
          )}

          {stepperVisible && onBackToCreate && phase !== 'connected' && (
            <Button variant="ghost" size="sm" className="mt-4" onClick={onBackToCreate}>
              <Icon name="chevron-left" size={14} className="mr-1" />
              Voltar à criação
            </Button>
          )}
          <span className="sr-only" data-reduced-motion={reducedMotion ? 'true' : undefined} aria-hidden="true" />
        </div>
      </div>
    </Sheet>
  );
}