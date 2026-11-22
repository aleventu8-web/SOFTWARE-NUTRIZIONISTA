// Avviso temporaneo in basso: `toast('testo')` lo mostra per qualche secondo.
import { useState, useRef } from '../react-shim.js';

export function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  const toast = (m) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 3800);
  };
  return [msg, toast];
}
