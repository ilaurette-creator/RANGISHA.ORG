import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/poppins/latin-700.css';
import '@fontsource/poppins/latin-800.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/layout.css';
import '@/styles/components.css';
import '@/styles/motion.css';
import '@/styles/home.css';
import '@/styles/pages.css';
import { App } from '@/app/App';

// Scroll animations only hide content once we know JavaScript is running.
document.documentElement.classList.add('js');

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
