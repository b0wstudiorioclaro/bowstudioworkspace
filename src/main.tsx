import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import './styles/index.css';
import { watchPreloader } from '@/lib/preloader';
import { setupInstall } from '@/lib/install';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
watchPreloader();
setupInstall();
