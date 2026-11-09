import { useCallback, useEffect, useState } from 'react';

export type AppPage = 'review' | 'activity';

function pageFromHash(hash: string): AppPage {
  const normalized = hash.replace(/^#\/?/, '').split('?')[0];
  if (normalized === 'activity') return 'activity';
  return 'review';
}

export function useAppPage(): [AppPage, (page: AppPage) => void] {
  const [page, setPageState] = useState<AppPage>(() =>
    typeof window === 'undefined' ? 'review' : pageFromHash(window.location.hash),
  );

  useEffect(() => {
    const onHashChange = () => setPageState(pageFromHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setPage = useCallback((next: AppPage) => {
    const nextHash = next === 'activity' ? '#/activity' : '#/review';
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setPageState(next);
  }, []);

  return [page, setPage];
}
