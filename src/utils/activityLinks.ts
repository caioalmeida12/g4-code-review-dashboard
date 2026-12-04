export interface ActivityLinkSource {
  taskId?: string;
  clickupUrl?: string;
  mrIid?: number;
  mrUrl?: string;
  projectPath?: string;
}

export interface ActivityLinks {
  clickupHref?: string;
  mrHref?: string;
}

export interface BuildActivityLinksOptions {
  gitlabBaseUrl?: string;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/$/, '');
}

function buildMrFallbackHref(
  source: ActivityLinkSource,
  gitlabBaseUrl?: string,
): string | undefined {
  if (typeof source.mrIid !== 'number') return undefined;
  const projectPath = (source.projectPath || '').replace(/^\/+|\/+$/g, '');
  if (!projectPath) return undefined;
  const base = normalizeBaseUrl(
    (gitlabBaseUrl || (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GITLAB_BASE_URL : '') || '').trim() ||
      'https://gitlab.com',
  );
  return `${base}/${projectPath}/-/merge_requests/${source.mrIid}`;
}

/** Monta hrefs ClickUp/MR a partir da entry, com fallbacks defensivos. */
export function buildActivityLinks(
  source: ActivityLinkSource,
  options: BuildActivityLinksOptions = {},
): ActivityLinks {
  const clickupHref =
    (source.clickupUrl || '').trim() ||
    (source.taskId ? `https://app.clickup.com/t/${source.taskId}` : undefined);

  const mrHref = (source.mrUrl || '').trim() || buildMrFallbackHref(source, options.gitlabBaseUrl);

  return {
    ...(clickupHref ? { clickupHref } : {}),
    ...(mrHref ? { mrHref } : {}),
  };
}
