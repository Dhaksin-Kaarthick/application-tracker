import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Backdrop } from './Backdrop.tsx';
import { trackPointer } from './pointer.ts';
import './styles.css';

trackPointer();
createRoot(document.getElementById('root')!).render(
  <>
    <Backdrop />
    <App />
  </>,
);
