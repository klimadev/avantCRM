import { createContext, useContext, useEffect, type ReactNode } from 'react';

/** Customização do topbar da tela atual (subtítulo e ação primária).
 *  O título padrão vem do mapa de rotas do Layout; a página pode
 *  sobrescrever título/subtítulo e registrar a ação primária no topbar
 *  (ex.: "Nova campanha" em /campanhas). */
export interface PageHeaderOverride {
  title?: string | undefined;
  subtitle?: string | undefined;
  action?: ReactNode | undefined;
}

export type SetPageHeaderOverride = (override: PageHeaderOverride | null) => void;

export const PageHeaderContext = createContext<SetPageHeaderOverride | null>(null);

export function usePageHeader(override: PageHeaderOverride): void {
  const setOverride = useContext(PageHeaderContext);
  const { title, subtitle, action } = override;
  useEffect(() => {
    if (!setOverride) return;
    setOverride({ title, subtitle, action });
    return () => setOverride(null);
  }, [setOverride, title, subtitle, action]);
}
