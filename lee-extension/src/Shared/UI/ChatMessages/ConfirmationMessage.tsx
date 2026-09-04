import React, { useState } from 'react';
import type { ConfirmationOption } from '~Shared/Api/chat.api';
import { WideButton, Icons } from '~Shared/UI';

interface ConfirmationMessageProps {
  options: ConfirmationOption[];
  onResolve: (decisions: Record<string, boolean>) => void;
  isLoading: boolean;
  resolved?: Record<string, boolean>;
  error?: string | null;
}

/** Render simple **bold** markdown in a description string, formatting dates on a new line. */
const RichDescription: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;
  // Ensure date phrase (e.g. "on **...") breaks onto a separate line
  const formattedText = text.replace(/(\s+on\s+\*\*)/gi, '\non **');
  const lines = formattedText.split('\n');

  return (
    <div className="space-y-1">
      {lines.map((line, lineIdx) => {
        const parts = line.split(/\*\*(.+?)\*\*/g);
        return (
          <div key={lineIdx} className={lineIdx > 0 ? "text-slate-500 font-medium text-xs pt-0.5" : ""}>
            {parts.map((part, i) =>
              i % 2 === 1 ? <strong key={i} className="font-bold text-gray-900">{part}</strong> : part
            )}
          </div>
        );
      })}
    </div>
  );
};

export const ConfirmationMessage = ({
  options,
  onResolve,
  isLoading,
  resolved,
  error,
}: ConfirmationMessageProps) => {
  const isSingle = options.length === 1;
  const isResolved = !!resolved;

  // Multi-action state: track decisions before submitting
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});
  const allDecided = options.every((opt) => opt.tool_call_id in decisions);

  const formatTitle = (title: string) => {
    if (!title) return "Create a Todo";
    if (title === "Set Todo" || title === "Set Reminder") return "Create a Todo";
    return title;
  };

  const handleSingleAction = (approved: boolean) => {
    if (isResolved || isLoading) return;
    onResolve({ [options[0].tool_call_id]: approved });
  };

  const handleMultiDecision = (toolCallId: string, approved: boolean) => {
    setDecisions((prev) => ({ ...prev, [toolCallId]: approved }));
  };

  return (
    <div className="flex w-full mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md border border-white/50">
        <Icons.Lee className="w-full h-full" />
      </div>

      <div className="w-full max-w-[85%] min-w-0">
        <div className="pt-1.5 animate-reveal-top">
          {/* Header */}
          {isResolved && (
            <div className="flex items-center justify-end mb-2 px-1">
              <div className="flex items-center gap-1.5">
                <Icons.Check className="w-3 h-3 text-brand-emerald" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-emerald">Resolved</span>
              </div>
            </div>
          )}

          {isSingle ? (
            // ─── Single action: 2-button immediate flow ───────────────
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-gray-100/80 p-4 space-y-4">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-brand-indigo mb-1.5">
                  {formatTitle(options[0].title)}
                </p>
                <div className="text-sm font-medium text-slate-600 leading-relaxed">
                  <RichDescription text={options[0].description} />
                </div>
              </div>

              {!isResolved && (
                <div className="flex gap-2">
                  <WideButton
                    size="sm"
                    variant="success"
                    label="Create"
                    icon={<Icons.Check className="w-3.5 h-3.5" />}
                    onClick={() => handleSingleAction(true)}
                    loading={isLoading}
                    disabled={isLoading}
                    className="flex-1"
                  />
                  <WideButton
                    size="sm"
                    variant="danger-outline"
                    label="Cancel"
                    icon={<Icons.Close className="w-3.5 h-3.5" />}
                    onClick={() => handleSingleAction(false)}
                    disabled={isLoading}
                    className="flex-1"
                  />
                </div>
              )}

              {/* Error feedback */}
              {error && !isResolved && (
                <div className="flex items-start gap-2 px-1 animate-in fade-in slide-in-from-top-1 duration-200">
                  <svg className="w-3.5 h-3.5 text-brand-rose mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                  <p className="text-xs text-brand-rose font-medium leading-relaxed">{error}</p>
                </div>
              )}

              {isResolved && (
                <div className="flex items-center gap-2 pt-1">
                  {resolved![options[0].tool_call_id] ? (
                    <>
                      <Icons.Check className="w-3.5 h-3.5 text-brand-emerald" />
                      <span className="text-xs font-bold text-brand-emerald">Created</span>
                    </>
                  ) : (
                    <>
                      <Icons.Close className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-xs font-bold text-slate-400">Cancelled</span>
                    </>
                  )}
                </div>
              )}

            </div>
          ) : (
            // ─── Multiple actions: accordion + confirm flow ────────────
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-800 mb-3 leading-relaxed px-1">
                Lee needs your approval for {options.length} actions.
              </p>
              {options.map((option) => {
                const decision = isResolved ? resolved![option.tool_call_id] : decisions[option.tool_call_id];
                const hasDecision = isResolved ? option.tool_call_id in resolved! : option.tool_call_id in decisions;

                return (
                  <div key={option.tool_call_id} className="bg-white/60 backdrop-blur-sm rounded-2xl border border-gray-100/80 p-4 space-y-3
                    animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div>
                      <p className="text-xs font-black uppercase tracking-widest text-brand-indigo mb-1">
                        {formatTitle(option.title)}
                      </p>
                      <div className="text-xs font-medium text-slate-600 leading-relaxed">
                        <RichDescription text={option.description} />
                      </div>
                    </div>
                    {!isResolved && (
                      <div className="flex gap-2">
                        <WideButton
                          size="xs"
                          variant={decisions[option.tool_call_id] === true ? 'success' : 'success-outline'}
                          label="Create"
                          icon={<Icons.Check className="w-3 h-3" />}
                          onClick={() => handleMultiDecision(option.tool_call_id, true)}
                          className="flex-1 min-w-[80px]"
                        />
                        <WideButton
                          size="xs"
                          variant={decisions[option.tool_call_id] === false ? 'danger' : 'danger-outline'}
                          label="Cancel"
                          icon={<Icons.Close className="w-3 h-3" />}
                          onClick={() => handleMultiDecision(option.tool_call_id, false)}
                          className="flex-1 min-w-[80px]"
                        />
                      </div>
                    )}
                    {hasDecision && isResolved && (
                      <div className="flex items-center gap-1.5">
                        {decision ? (
                          <><Icons.Check className="w-3 h-3 text-brand-emerald" /><span className="text-xs font-bold text-brand-emerald">Created</span></>
                        ) : (
                          <><Icons.Close className="w-3 h-3 text-slate-400" /><span className="text-xs font-bold text-slate-400">Cancelled</span></>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {!isResolved && (
                <div className="pt-2">
                  <WideButton
                    onClick={() => onResolve(decisions)}
                    disabled={!allDecided || isLoading}
                    loading={isLoading}
                    variant="primary"
                    size="md"
                    label="Confirm and Execute"
                    icon={!isLoading && <Icons.Send className="w-3.5 h-3.5" />}
                    className="w-full shadow-indigo-200/50"
                  />
                  {!allDecided && (
                    <p className="text-[10px] text-center font-bold text-brand-gray/30 uppercase tracking-[0.15em] pt-2">
                      Select actions above to proceed
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
