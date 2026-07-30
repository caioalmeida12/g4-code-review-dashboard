import type { GitLabMR } from '../types/mr';

/**
 * Retorna o nome do repositório/projeto ao qual o MR pertence.
 */
export function getMRProjectName(mr: Partial<GitLabMR>): string {
  if (mr.project_path) {
    const parts = mr.project_path.split('/');
    const repo = parts[parts.length - 1];
    if (repo) return repo;
  }

  if (mr.web_url) {
    // Procura por padrão gitlab URL: .../namespace/project/-/merge_requests/...
    const match = mr.web_url.match(/(?:git|gitlab)[^/]*\/(?:.+\/)?([^/]+)\/-\/merge_requests/i);
    if (match && match[1]) {
      return match[1];
    }

    // Fallback: tenta pegar a parte antes de /-/merge_requests
    const parts = mr.web_url.split('/-/merge_requests')[0]?.split('/') || [];
    if (parts.length > 0 && parts[parts.length - 1]) {
      return parts[parts.length - 1];
    }
  }

  return 'Projeto G4';
}

/**
 * Retorna se o MR pertence a um repositório front-end ou não.
 */
export function isFrontendMR(mr: Partial<GitLabMR>): boolean {
  const projectName = getMRProjectName(mr);

  if (projectName && projectName !== 'Projeto G4') {
    const lower = projectName.toLowerCase();
    if (
      lower.endsWith('-front-end') ||
      lower.endsWith('-frontend') ||
      lower.includes('front-end') ||
      lower.includes('frontend') ||
      lower.includes('cr-web')
    ) {
      return true;
    }
    // Se o nome do projeto existe e não contém front-end/frontend/cr-web, é um projeto não-front-end
    return false;
  }

  // Fallback caso o projeto seja genérico: verifica web_url e title
  const urlOrTitle = ((mr.web_url || '') + ' ' + (mr.title || '')).toLowerCase();
  if (urlOrTitle.includes('front-end') || urlOrTitle.includes('frontend') || urlOrTitle.includes('cr-web')) {
    return true;
  }

  // Se não foi identificado como front-end, consideramos não-front-end (ex: flex-case genérico ou backend)
  return false;
}
