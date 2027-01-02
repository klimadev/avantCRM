import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CommandSearchDto, SearchResultDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import type { IconName } from '../Icon';
import { IconTile, type TileTone } from '../Ui';

const kindIcons: Record<SearchResultDto['kind'], IconName> = {
  DEAL: 'deal',
  CONTACT: 'contacts',
  TASK: 'task',
  MEMBER: 'user',
  FUNNEL: 'funnel',
};
const kindTones: Record<SearchResultDto['kind'], TileTone> = {
  DEAL: 'orange',
  CONTACT: 'amber',
  TASK: 'sand',
  MEMBER: 'blue',
  FUNNEL: 'coral',
};
const kindLabels: Record<SearchResultDto['kind'], string> = {
  DEAL: 'Negócio',
  CONTACT: 'Contato',
  TASK: 'Tarefa',
  MEMBER: 'Membro',
  FUNNEL: 'Funil',
};

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const listboxId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultDto[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    inputRef.current?.focus();
    function handleDialogKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      apiRequest<CommandSearchDto>(`/api/search?query=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        .then((data) => { setResults(data.results); setActiveIndex(0); })
        .catch((reason: unknown) => {
          if (reason instanceof DOMException && reason.name === 'AbortError') return;
          setError(errorMessage(reason));
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, query ? 180 : 0);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [query]);

  const activeResult = !loading && !error ? results[activeIndex] : undefined;
  const activeOptionId = activeResult ? `${listboxId}-option-${activeResult.kind}-${activeResult.id}` : undefined;
  useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  function openResult(result: SearchResultDto) {
    const suffix = result.kind === 'DEAL'
      ? `?deal=${encodeURIComponent(result.id)}`
      : result.kind === 'FUNNEL'
        ? `?funnel=${encodeURIComponent(result.id)}`
        : result.kind === 'CONTACT'
          ? `?contato=${encodeURIComponent(result.id)}`
          : result.kind === 'MEMBER'
            ? `?member=${encodeURIComponent(result.id)}`
            : `?task=${encodeURIComponent(result.id)}&date=${encodeURIComponent(result.subtitle)}`;
    void navigate(`${result.route}${suffix}`);
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && (loading || error)) { event.preventDefault(); return; }
    if (!results.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const result = results[Math.min(activeIndex, results.length - 1)];
      if (result) openResult(result);
    }
  }

  return (
    <div className="shell-command-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panelRef} className="shell-command" role="dialog" aria-modal="true" aria-label="Buscar">
        <div className="shell-command-input"><Icon name="search" size={18} /><input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setResults([]);
            setActiveIndex(0);
            setLoading(true);
            setError(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Buscar negócios, contatos, tarefas, membros ou funis…"
          aria-label="Buscar"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
        /><kbd>ESC</kbd></div>
        <div id={listboxId} className="shell-command-results" role="listbox" aria-label="Resultados da busca">
          {loading && <p className="shell-command-message">Buscando no seu escopo…</p>}
          {!loading && error && <p className="shell-command-message shell-error" role="alert">{error}</p>}
          {!loading && !error && !results.length && <p className="shell-command-message">Nenhum resultado encontrado.</p>}
          {!loading && !error && results.map((result, index) => <button
            id={`${listboxId}-option-${result.kind}-${result.id}`}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`shell-command-result${index === activeIndex ? ' is-active' : ''}`}
            key={`${result.kind}-${result.id}`}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => openResult(result)}
          >
            <IconTile icon={kindIcons[result.kind]} tone={kindTones[result.kind]} size={30} />
            <span><strong>{result.title}</strong><small>{kindLabels[result.kind]} · {result.subtitle}</small></span>
            <Icon name="arrow-right" size={14} />
          </button>)}
        </div>
        <footer className="shell-command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span></footer>
      </section>
    </div>
  );
}
