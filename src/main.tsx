import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { LoadBar } from './components/LoadBar';
import './index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, refetchInterval: 2000 } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LoadBar />
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

// lets the browser offer "install app" and receive task notifications
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
