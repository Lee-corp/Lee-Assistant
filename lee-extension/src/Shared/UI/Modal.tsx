import React, { type ReactNode, useEffect } from 'react';
import { Button } from './Button';

export type ModalType = 'default' | 'danger' | 'edit';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  type?: ModalType;
  confirmButtonText?: string;
  dismissButtonText?: string;
  onConfirm?: () => void;
  isLoading?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  type = 'default',
  confirmButtonText,
  dismissButtonText,
  onConfirm,
  isLoading = false,
  maxWidth = 'md',
}) => {

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
  };

  const getConfirmVariant = () => {
    switch (type) {
      case 'danger': return 'danger';
      case 'edit': return 'primary';
      default: return 'primary';
    }
  };

  const hasTwoButtons = confirmButtonText && dismissButtonText;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      aria-labelledby="modal-title"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/70 transition-opacity animate-in fade-in duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className={`
        relative bg-white backdrop-blur-xl rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.3)] overflow-hidden
        w-full ${maxWidthClasses[maxWidth]}
        animate-in zoom-in-95 duration-300 ease-out
        flex flex-col max-h-[90vh]
      `}>

        <div className={`p-6 sm:p-10 ${type === 'danger' ? 'pb-2 text-center' : 'border-b border-gray-100/50 flex items-center justify-between sticky top-0 backdrop-blur-md bg-white/10 z-10'}`}>
          {type === 'danger' ? (
            <div className="flex flex-col items-center gap-6">
              <div className="flex items-center justify-center w-20 h-20 bg-brand-rose/10 rounded-full ring-[12px] ring-brand-rose/5 animate-pulse">
                <svg className="w-10 h-10 text-brand-rose" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <h3 id="modal-title" className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">
                {title}
              </h3>
            </div>
          ) : (
            <>
              <h3 id="modal-title" className="text-lg font-bold text-gray-900 px-2 tracking-tight">
                {title}
              </h3>
              <button
                onClick={onClose}
                className="p-2.5 hover:bg-gray-100 rounded-full transition-all text-gray-400 hover:text-gray-600 active:scale-95"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </>
          )}
        </div>

        <div className={`overflow-y-auto px-6 sm:px-10 pb-8 flex-1 ${type === 'danger' ? 'text-center' : 'pt-8'}`}>
          {description && (
            <p className={`text-gray-500 text-sm sm:text-base leading-relaxed ${type === 'danger' ? 'max-w-xs mx-auto font-medium' : ''}`}>
              {description}
            </p>
          )}
          {children && (
            <div className={type === 'danger' ? 'mt-6' : ''}>
              {children}
            </div>
          )}
        </div>

        {(confirmButtonText || dismissButtonText) && (
          <div className={`p-6 sm:px-10 sm:pb-10 flex ${hasTwoButtons ? 'flex-row gap-4' : 'flex-col'} ${type === 'danger' ? 'border-t-0' : 'border-t border-gray-100/30'} bg-transparent`}>
            {dismissButtonText && (
              <Button
                onClick={onClose}
                disabled={isLoading}
                variant="secondary"
                label={dismissButtonText}
                className={hasTwoButtons ? 'flex-1' : 'w-full'}
              />
            )}
            {confirmButtonText && (
              <Button
                onClick={onConfirm}
                loading={isLoading}
                variant={getConfirmVariant()}
                label={confirmButtonText}
                className={`${hasTwoButtons ? 'flex-1' : 'w-full'} shadow-md`}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
