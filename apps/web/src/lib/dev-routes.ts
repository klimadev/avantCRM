// Rotas "dev" e restritas a emails específicos (remover a entrada daqui quando estabilizar).
// Usado pela navbar (Layout) e pela rota (App) para bloquear acesso por URL direta.
export const devOnlyRoutes: Record<string, string[]> = {
  '/campanhas': ['limawebvision@gmail.com'],
  '/inbox': ['limawebvision@gmail.com'],
};

export function canAccessDevRoute(path: string, email: string | undefined): boolean {
  const allowed = devOnlyRoutes[path];
  if (!allowed) return true;
  return !!email && allowed.includes(email);
}
