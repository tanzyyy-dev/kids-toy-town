import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { keepPageScale } from './app/viewport';
import './styles/ui.css';

keepPageScale();
createRoot(document.getElementById('root')!).render(<App />);
