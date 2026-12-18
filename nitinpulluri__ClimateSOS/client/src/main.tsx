import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';
import App from './App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      {/* reducedMotion="user" makes every Framer animation respect prefers-reduced-motion */}
      <MotionConfig reducedMotion="user">
        <App />
        <Toaster position="top-center" richColors closeButton />
      </MotionConfig>
    </BrowserRouter>
  </React.StrictMode>,
);
