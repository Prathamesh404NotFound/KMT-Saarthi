import React, {useEffect} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {CheckCircle2, Info, X, AlertCircle} from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 bg-[#202124]/45 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.18, ease: 'easeOut'}}
            className={`relative z-10 w-full ${maxWidthClass} rounded-[20px] bg-white border border-[#E9E9EC] p-5 sm:p-6 shadow-xl`}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E9E9EC]">
              <h2 className="text-base sm:text-lg font-bold text-[#202124]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7280] hover:text-[#202124] hover:bg-[#FAFAFA] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({open, onClose, title, children}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Bottom sheet'}
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 bg-[#202124]/40 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <motion.div
            initial={{y: '100%', opacity: 0.6}}
            animate={{y: 0, opacity: 1}}
            exit={{y: '100%', opacity: 0.6}}
            transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
            className="relative z-10 w-full md:max-w-md rounded-t-[24px] md:rounded-[20px] bg-white border-t md:border border-[#E9E9EC] shadow-2xl max-h-[82vh] flex flex-col pb-safe"
          >
            <div className="pt-2.5 pb-2 px-5 flex flex-col items-center border-b border-[#E9E9EC]">
              <span className="w-10 h-1 rounded-full bg-[#D4D4D8] mb-2 md:hidden" aria-hidden="true" />
              <div className="w-full flex items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#202124] truncate">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7280] hover:text-[#202124] hover:bg-[#FAFAFA] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

interface ToastNotificationProps {
  open: boolean;
  message: string;
  variant?: 'success' | 'info' | 'error';
  onClose?: () => void;
}

export const ToastNotification: React.FC<ToastNotificationProps> = ({
  open,
  message,
  variant = 'info',
  onClose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{opacity: 0, y: 16}}
          animate={{opacity: 1, y: 0}}
          exit={{opacity: 0, y: 16}}
          transition={{duration: 0.18}}
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-xl bg-[#202124] text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {variant === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
            ) : variant === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-[#60A5FA] shrink-0" aria-hidden="true" />
            )}
            <span className="truncate font-medium">{message}</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-white/70 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
