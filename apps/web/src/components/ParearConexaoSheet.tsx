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
  }, []);

  const stopRetry = useCallback(() => {
    if (retryTimerRef.current !== undefined) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = undefined;
  }, []);

  const stopQrRefresh = useCallback(() => {
    if (qrRefreshTimerRef.current !== undefined) window.clearTimeout(qrRefreshTimerRef.current);
    qrRefreshTimerRef.current = undefined;
  }, []);

  const markConnected = useCallback((phoneValue: string | null) => {
    const conn = connectionIdRef.current;
    if (!conn || connectedFiredRef.current) return;
    connectedFiredRef.current = true;
    stopPolling();
    stopRetry();
    stopQrRefresh();
    setPhase('connected');
    setPhone(phoneValue);
    if (onConnected && connection) {
      onConnected({ ...connection, status: 'connected', phone: phoneValue ?? connection.phone ?? null });
    }
    // Celebração curta e fecha sozinho — exceto com foco dentro do Sheet
    // (quem está digitando nunca perde a tela; "Começar a usar" continua).
    if (autoCloseTimerRef.current !== undefined) window.clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = window.setTimeout(() => {
      autoCloseTimerRef.current = undefined;
      const panel = sheetRef.current;
      const active = typeof document !== 'undefined' ? document.activeElement : null;
      const focusInside = focusInsideRef.current || (panel !== null && active !== null && panel.contains(active));
      if (!focusInside) onClose();
    }, AUTO_CLOSE_MS);
  }, [connection, onConnected, onClose, stopPolling, stopRetry, stopQrRefresh]);

  const applyQrResult = useCallback((result: PairingQrDto) => {
    const version = result.version ?? null;
    const rotated = result.rotatedAt ? Date.parse(result.rotatedAt) : NaN;
    const exp = result.expiresAt ? Date.parse(result.expiresAt) : NaN;
    const now = Date.now();
    const anchor = Number.isFinite(rotated) ? rotated : (Number.isFinite(exp) ? exp - QR_FRESH_FALLBACK_MS : now);
    const isNewVersion = version !== null && qrVersionRef.current !== null && version !== qrVersionRef.current;
    const neverShown = qrVersionRef.current === null && version !== null;
    if (isNewVersion || neverShown || qrVersionRef.current === null) {
      qrVersionRef.current = version;
      rotatedAtRef.current = anchor;
      setQrVersion(version);
      setRotatedAtMs(anchor);
    }
    const freshUntil = Number.isFinite(exp) ? exp : anchor + QR_FRESH_FALLBACK_MS;
    expiresAtMsRef.current = freshUntil;
    setExpiresAtMs(freshUntil);
    if (result.qrSvg) {
      // Troca só quando a versão muda (ou na 1ª exibição): mesmo SVG repetido
      // não pisca; versão nova substitui na hora, sem clique nem erro.
      if (isNewVersion || neverShown || qrSvg === null) setQrSvg(result.qrSvg);
      else setQrSvg((prev) => prev ?? result.qrSvg!);
    }
    setPhase('ready');
    setErrorMessageText(null);
    setRetryAttempt(0);
    retryCountRef.current = 0;
  }, [qrSvg]);

  // Falha transitória: agenda a próxima tentativa (1s→2s→4s, teto ~40s).
  // Retorna true se agendou (a UI mostra "Tentando novamente… n/3").
  // Chama `loadQrRef.current` (atualizado a cada render): sem recursão de
  // TDZ entre scheduleRetry/loadQr nas deps do useCallback.
  const loadQrRef = useRef<(id: string, fresh?: boolean) => Promise<void>>(async () => undefined);

  const scheduleRetry = useCallback((id: string, message: string): boolean => {
    const attempt = retryCountRef.current + 1;
    if (attempt > RETRY_DELAYS_MS.length || Date.now() > retryDeadlineRef.current) return false;
    retryCountRef.current = attempt;
    setRetryAttempt(attempt);
    setPhase('loading');
    setErrorMessageText(message);
    const delay = RETRY_DELAYS_MS[attempt - 1] ?? 4_000;
    const attemptLoad = () => {
      retryTimerRef.current = undefined;
      if (document.visibilityState !== 'visible' || !navigator.onLine) {
        // Pausado oculta/offline: reagenda a MESMA tentativa (não martela nem consome).
        retryTimerRef.current = window.setTimeout(attemptLoad, delay);
        return;
      }
      void loadQrRef.current(id, false);
    };
    retryTimerRef.current = window.setTimeout(attemptLoad, delay);
    return true;
  }, []);

  const loadQr = useCallback(async (id: string, fresh = false): Promise<void> => {
    const seq = ++qrReqSeqRef.current;
    stopRetry();
    if (fresh) {
      retryCountRef.current = 0;
      retryDeadlineRef.current = Date.now() + RETRY_TOTAL_BUDGET_MS;
      setRetryAttempt(0);
    }
    setBusyQr(true);
    try {
      const result = await apiRequest<PairingQrDto>(`/api/conexoes/${encodeURIComponent(id)}/qr`, { method: 'POST' });
      if (connectionIdRef.current !== id || seq !== qrReqSeqRef.current) return;
      if (result.status === 'connected') {
        markConnected(result.phone ?? null);
        return;
      }
      if (result.status === 'error') {
        const message = result.message ?? 'Não foi possível gerar o QR agora. Tente de novo.';
        if (result.retryable && scheduleRetry(id, message)) return;
        setPhase('error');
        setErrorMessageText(message);
        return;
      }
      if (result.qrSvg) {
        applyQrResult(result);
        return;
      }
      if (result.status === 'pairing') {
        setPhase('ready');
        setTab('codigo');
        setErrorMessageText(result.message ?? null);
        return;
      }
      // disconnected sem SVG: transitório enquanto o gate aquece — tenta de novo.
      const message = result.message ?? 'O QR ainda não ficou pronto. Preparando de novo…';
      if (result.retryable !== false && scheduleRetry(id, message)) return;
      setPhase('error');
      setErrorMessageText(message);
    } catch (error) {
      if (connectionIdRef.current !== id || seq !== qrReqSeqRef.current) return;
      const message = errorMessage(error);
      if (scheduleRetry(id, message)) return;
      setPhase('error');
      setErrorMessageText(message);
    } finally {
      if (seq === qrReqSeqRef.current) setBusyQr(false);
    }
  }, [markConnected, applyQrResult, scheduleRetry, stopRetry]);

  useEffect(() => { loadQrRef.current = loadQr; }, [loadQr]);

  // Refresh silencioso do QR quando o teto de frescor zera: pede o próximo
  // (o backend devolve a versão atual, possivelmente já rotacionada) sem
  // overlay de erro nem clique. Pausa oculta/offline como o polling.
  const scheduleQrRefresh = useCallback(() => {
    stopQrRefresh();
    // Agenda para o teto de frescor desta versão (expiresAt - agora), não um
    // ciclo fixo cego: versão com teto curto (rotação observada) refresca cedo.
    const now = Date.now();
    const anchor = rotatedAtRef.current;
    const exp = expiresAtMsRef.current;
    const due = exp !== null ? exp : (anchor !== null ? anchor + QR_FRESH_FALLBACK_MS : now + QR_FRESH_FALLBACK_MS);
    const delay = Math.max(1_000, Math.min(QR_FRESH_FALLBACK_MS, due - now));
    qrRefreshTimerRef.current = window.setTimeout(() => {
      qrRefreshTimerRef.current = undefined;
      if (connectionIdRef.current && document.visibilityState === 'visible' && navigator.onLine && phaseRef.current !== 'connected') {
        void loadQrRef.current(connectionIdRef.current, false);
      }
    }, delay);
  }, [stopQrRefresh]);

  // Abertura: reseta e busca o QR. Fechamento: para o polling (a linha mantém "Parear").
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reset síncrono de abertura (mesmo padrão dos demais Sheets) */
    if (!open || !connection) return;
    connectionIdRef.current = connection.id;
    connectedFiredRef.current = false;
    pollBackoffRef.current = POLL_MS;
    retryCountRef.current = 0;
    retryDeadlineRef.current = Date.now() + RETRY_TOTAL_BUDGET_MS;
    qrVersionRef.current = null;
    rotatedAtRef.current = null;
    stopRetry();
    stopQrRefresh();
    if (autoCloseTimerRef.current !== undefined) window.clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = undefined;
    setTab('qr');
    setPhase('loading');
    setQrSvg(null);
    setExpiresAtMs(null);
    setQrVersion(null);
    setRotatedAtMs(null);
    setRetryAttempt(0);
    setPollSummary('');
    setErrorMessageText(null);
    setPhone(connection.phone ?? null);
    const known = knownPairingPhone(connection);
    setCodePhone(known ? maskBrPhone(known) : '');
    setCodeError(null);
    setPairingCode(null);
    setCopied(false);
    // Com telefone conhecido, o código pode ser gerado sem digitar nada: a aba
    // Código já abre com o código quando ele existir (ver efeito abaixo).
    void loadQr(connection.id, true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connection?.id]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connection?.id, pairingCode]);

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
    void navigate(successPath ?? (canAccessDevRoute('/inbox', user?.email) ? '/inbox' : '/campanhas'));
  };

  if (!connection) return null;

  // Countdown honesto: sem número fixo. Com rotação observada, mostramos o
  // teto de frescor da versão atual (rotatedAt + ciclo); sem ela, só
  // "atualiza sozinho" — proibido mostrar número que mente (PAIR-009).
  const msLeft = expiresAtMs === null ? QR_FRESH_FALLBACK_MS : Math.max(0, expiresAtMs - nowMs);
  const showCountdown = phase === 'ready' && qrSvg !== null && rotatedAtMs !== null && qrVersion !== null;
  const expired = false; // refresh silencioso substitui o overlay: versão velha nunca fica como se valesse
  const retrying = retryAttempt > 0 && phase === 'loading';
  const liveText = phase === 'connected'
    ? 'Conectado'
    : retrying
      ? `Tentando novamente… ${retryAttempt}/${RETRY_DELAYS_MS.length}`
      : pollSummary || (phase === 'ready' ? statusText(tab === 'codigo' && pairingCode ? 'pairing' : 'qr') : statusText('disconnected'));
  // focusInside vem do estado sincronizado nos handlers (sem ler ref no render).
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
      {/* Foco dentro do Sheet adia o fechamento automático do sucesso:
          quem está digitando o código nunca perde a tela (PAIR-012). */}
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
            {focusInside && <p className="parear-hint">Toque em “Começar a usar” quando terminar.</p>}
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
                <button type="button" className="button button-secondary button-compact" onClick={handleRetryQr} disabled={busyQr}>
                  {busyQr ? 'Tentando…' : 'Tentar de novo'}
                </button>
              </div>
            )}

            {retrying && (
              <p className="parear-retry" role="status">
                <span className="button-spinner" aria-hidden="true" />
                Tentando novamente… {retryAttempt}/{RETRY_DELAYS_MS.length}
              </p>
            )}

            {tab === 'qr' ? (
              <div className="parear-qr-zone">
                <div className={`parear-qr-frame ${expired ? 'parear-qr-frame-expired' : ''}`}>
                  <span className="parear-corner parear-corner-tl" aria-hidden="true" />
                  <span className="parear-corner parear-corner-tr" aria-hidden="true" />
                  <span className="parear-corner parear-corner-bl" aria-hidden="true" />
                  <span className="parear-corner parear-corner-br" aria-hidden="true" />
                  {phase === 'loading' && !qrSvg ? (
                    <div className="parear-qr-loading parear-qr-skeleton" role="status">
                      <span className="parear-qr-skeleton-box" aria-hidden="true" />
                      <span>{retryAttempt > 0 ? `Tentando novamente… ${retryAttempt}/${RETRY_DELAYS_MS.length}` : 'Preparando seu QR…'}</span>
                    </div>
                  ) : qrSvg ? (
                    // SVG do servidor via elemento img: fundo branco forçado pela moldura (--qr-bg).
                    // key por versão: rotação troca o nó sem flash de QR velho.
                    // impeccable-disable-next-line broken-image -- src é data-URI SVG dinâmico do servidor; detector não resolve template literal
                    <img key={qrVersion ?? 'qr'} className="parear-qr-img" src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`} alt="QR code do WhatsApp para parear" width={320} height={320} />

                  ) : (
                    <div className="parear-qr-empty">
                      <span>Nenhum QR pronto ainda.</span>
                    </div>
                  )}
                </div>
                {phase === 'ready' && qrSvg && (
                  <p className="parear-countdown" aria-live="off">
                    {showCountdown ? (
                      <>Atualiza sozinho em <strong className="tabular-nums">{formatCountdown(msLeft)}</strong></>
                    ) : (
                      'Atualiza sozinho a cada poucos segundos'
                    )}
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
                      onChange={(e) => { setCodePhone(maskBrPhone(e.target.value)); setCodeError(null); }}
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
      </div>
    </Sheet>
  );
}
