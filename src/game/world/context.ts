import { createContext, useContext } from 'react';
import type { ToyTownSim } from '../sim';

export const SimContext = createContext<ToyTownSim | null>(null);
export function useSim(): ToyTownSim {
  const s = useContext(SimContext);
  if (!s) throw new Error('SimContext is missing');
  return s;
}
export const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
