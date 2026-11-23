import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CommandSearchDto, SearchResultDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import type { IconName } from '../Icon';

const kindIcons: Record<SearchResultDto['kind'], IconName> = {
  DEAL: 'deal',
  CONTACT: 'contacts',
  TASK: 'task',
  MEMBER: 'user',
  FUNNEL: 'funnel',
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
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultDto[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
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

  function openResult(result: SearchResultDto) {
    const suffix = result.kind === 'DEAL'
      ? `?deal=${encodeURIComponent(result.id)}`
      : result.kind === 'FUNNEL'
        ? `?funnel=${encodeURIComponent(result.id)}`
        : result.kind === 'TASK'
          ? `?task=${encodeURIComponent(result.id)}`
          : '';
    void navigate(`${result.route}${suffix}`);
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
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
      <section className="shell-command" role="dialog" aria-modal="true" aria-label="Busca global">
        <div className="shell-command-input"><Icon name="search" size={18} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={handleKeyDown} placeholder="Buscar negócios, contatos, tarefas, membros ou funis…" aria-label="Buscar no workspace" /><kbd>ESC</kbd></div>
        <div className="shell-command-results" role="listbox" aria-label="Resultados da busca">
          {loading && <p className="shell-command-message">Buscando no seu escopo…</p>}
          {!loading && error && <p className="shell-command-message shell-error" role="alert">{error}</p>}
          {!loading && !error && !results.length && <p className="shell-command-message">Nenhum resultado encontrado.</p>}
          {!loading && !error && results.map((result, index) => <button
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`shell-command-result${index === activeIndex ? ' is-active' : ''}`}
            key={`${result.kind}-${result.id}`}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => openResult(result)}
          >
            <span className="shell-command-result-icon"><Icon name={kindIcons[result.kind]} size={16} /></span>
            <span><strong>{result.title}</strong><small>{kindLabels[result.kind]} · {result.subtitle}</small></span>
            <Icon name="arrow-right" size={14} />
          </button>)}
        </div>
        <footer className="shell-command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span></footer>
      </section>
    </div>
  );
}
