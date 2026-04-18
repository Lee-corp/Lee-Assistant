import { Icons } from '~Shared/UI';

interface SendButtonProps {
  disabled?: boolean;
  isLoading?: boolean;
}

export const SendButton = ({ disabled, isLoading }: SendButtonProps) => {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-9 h-9 bg-brand-indigo text-white rounded-xl hover:bg-indigo-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-sm flex items-center justify-center"
      title="Send message"
    >
      {isLoading ? (
        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
      ) : (
        <svg className="w-4 h-4 translate-x-[0.5px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
        </svg>
      )}
    </button>
  );
};
