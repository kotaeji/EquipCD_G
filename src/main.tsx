import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { LangProvider } from './ui/i18n';
import { AuthGate } from './ui/server/AuthGate';
import './ui/fonts.css';
import './ui/styles.css';
import './ui/motion.css';
import './ui/run3d.css';

createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><AuthGate><App /></AuthGate></LangProvider></StrictMode>);
