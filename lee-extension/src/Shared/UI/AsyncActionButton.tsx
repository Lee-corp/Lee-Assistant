import React from 'react';
import { Icons } from './Icons';

interface AsyncActionButtonProps {
  /** The default icon shown in idle state */
  icon: React.ReactNode;
  /** Callback to trigger the async action */
  onTrigger: () => void;
  /** Whether the action is currently in progress */
  isPending: boolean;
  /** Whether the action completed successfully (auto-resets) */
  isSuccess: boolean;
  /** Whether the action failed (auto-resets) */
  isError: boolean;
  /** Tooltip text for each state */
  title?: string;
  /** Additional CSS classes for the button */
  className?: string;
  /** Whether the button is disabled beyond loading/success states */
  disabled?: boolean;
  /** If true, the HTML button is disabled during success/pending/cooldown states */
  disableOnSuccess?: boolean;
}

/**
 * A small icon button that cycles through loading → success/error → idle states.
 *
 * Design follows DESIGN.md rules:
 * - Utility action sizing (`w-3 h-3` icons, `text-micro`)
 * - `transition-colors` on hover
 * - `brand-indigo` for loading, `brand-emerald` for success, `brand-rose` for error
 */
export const AsyncActionButton = ({
  icon,
  onTrigger,
  isPending,
  isSuccess,
  isError,
  title,
  className = '',
  disabled = false,
  disableOnSuccess = false,
}: AsyncActionButtonProps) => {
  const isLocked = isPending || isSuccess;

  return (
    <button
      onClick={onTrigger}
      disabled={disableOnSuccess ? (isLocked || disabled) : false}
      className={`
        relative flex items-center justify-center
        w-5 h-5 rounded
        transition-colors duration-200
        hover:bg-gray-100 active:scale-95
        disabled:cursor-not-allowed disabled:opacity-70
        focus:outline-none focus:ring-1 focus:ring-brand-indigo/20
        ${className}
      `}
      title={title}
    >
      {isPending ? (
        <Icons.Spinner className="w-3 h-3 animate-spin text-brand-indigo" />
      ) : isSuccess ? (
        <Icons.Check className="w-3 h-3 text-brand-emerald animate-in zoom-in duration-300" />
      ) : isError ? (
        <Icons.Close className="w-3 h-3 text-brand-rose animate-in zoom-in duration-300" />
      ) : disabled ? (
        <span className="relative opacity-50">
          {icon}
          <Icons.Check className="absolute -bottom-0.5 -right-0.5 w-2 h-2 text-brand-emerald" />
        </span>
      ) : (
        icon
      )}
    </button>
  );
};
