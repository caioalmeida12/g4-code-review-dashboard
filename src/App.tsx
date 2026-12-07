import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { CodeReviewDashboard } from './views/CodeReviewDashboard';
import { ActivityDashboard } from './views/ActivityDashboard';
import { useAppPage } from './hooks/useAppPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutos de cache
      refetchOnWindowFocus: false,
    },
  },
});

function AppRoutes() {
  const [page, setPage] = useAppPage();

  if (page === 'activity') {
    return <ActivityDashboard page={page} onChangePage={setPage} />;
  }

  return <CodeReviewDashboard page={page} onChangePage={setPage} />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <AppRoutes />
      </NuqsAdapter>
      {import.meta.env.VITE_RQ_DEVTOOLS === 'true' ? (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
      ) : null}
    </QueryClientProvider>
  );
}

export default App;
