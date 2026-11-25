import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSupabaseTestInConsole } from './utils/supabaseTest';

registerSupabaseTestInConsole();

createRoot(document.getElementById('root')!).render(<App />);
