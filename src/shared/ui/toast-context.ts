import { createContext, useContext } from 'react';

export type ToastVariant = 'success' | 'info' | 'notice' | 'error';

export interface ToastInput {
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

export interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

/**
 * Accesses the non-intrusive toast notification context.
 */
export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
