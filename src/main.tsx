import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import './styles/index.css';
import { watchPreloader } from '@/lib/preloader';
import { setupInstall } from '@/lib/install';
import { setupStartPage } from '@/lib/startPage';

setupStartPage();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
watchPreloader();
setupInstall();
