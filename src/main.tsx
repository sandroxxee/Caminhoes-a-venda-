import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { registerSupabaseTestInConsole } from './utils/supabaseTest';
import { initSafeServiceWorkerRegistration } from './utils/swRegistration';
import { initWebFontLoader } from './utils/webFontLoader';

registerSupabaseTestInConsole();
initWebFontLoader();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  void initSafeServiceWorkerRegistration({
    isProd: import.meta.env.PROD,
    pwaDevEnabled: import.meta.env.VITE_PWA_DEV === 'true',
    baseUrl: import.meta.env.BASE_URL,
    serviceWorkerContainer: navigator.serviceWorker,
    register: () => {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('Falha ao registrar Service Worker:', error);
        },
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
