import { useContext } from 'react';
import { ToastContext, ToastContextType } from '@/components/ui/ToastProvider';

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
