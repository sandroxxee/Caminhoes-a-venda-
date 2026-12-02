import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { registerSupabaseTestInConsole } from './utils/supabaseTest';
import { initWebFontLoader } from './utils/webFontLoader';

registerSupabaseTestInConsole();
initWebFontLoader();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisterError(error) {
      console.warn('Falha ao registrar Service Worker:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
