import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/prompt/thai-400.css';
import '@fontsource/prompt/thai-700.css';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
