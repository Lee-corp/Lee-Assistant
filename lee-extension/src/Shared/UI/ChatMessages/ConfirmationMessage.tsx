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

/** Render simple **bold** markdown in a description string. */
const RichDescription: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? <strong key={i} className="font-bold text-gray-900">{part}</strong> : part
      )}
    </span>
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
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-indigo">Action Required</span>
              <div className="h-1.5 w-1.5 rounded-full bg-brand-rose/80 shadow-[0_0_8px_rgba(244,63,94,0.4)]" />
            </div>
            {isResolved && (
              <div className="flex items-center gap-1.5">
                <Icons.Check className="w-3 h-3 text-brand-emerald" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-emerald">Resolved</span>
              </div>
            )}
          </div>

          {isSingle ? (
            // ─── Single action: 2-button immediate flow ───────────────
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-gray-100/80 p-4 space-y-4">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-brand-indigo mb-1.5">
                  {options[0].title}
                </p>
                <p className="text-sm font-medium text-slate-600 leading-relaxed">
                  <RichDescription text={options[0].description} />
                </p>
              </div>

              {!isResolved && (
                <div className="flex gap-2">
                  <WideButton
                    size="sm"
                    variant="success"
                    label="Approve"
                    icon={<Icons.Check className="w-3.5 h-3.5" />}
                    onClick={() => handleSingleAction(true)}
                    loading={isLoading}
                    disabled={isLoading}
                    className="flex-1"
                  />
                  <WideButton
                    size="sm"
                    variant="danger-outline"
                    label="Reject"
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
                      <span className="text-xs font-bold text-brand-emerald">Approved</span>
                    </>
                  ) : (
                    <>
                      <Icons.Close className="w-3.5 h-3.5 text-brand-rose" />
                      <span className="text-xs font-bold text-brand-rose">Rejected</span>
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
                        {option.title}
                      </p>
                      <p className="text-xs font-medium text-slate-600 leading-relaxed">
                        <RichDescription text={option.description} />
                      </p>
                    </div>
                    {!isResolved && (
                      <div className="flex gap-2">
                        <WideButton
                          size="xs"
                          variant={decisions[option.tool_call_id] === true ? 'success' : 'success-outline'}
                          label="Approve"
                          icon={<Icons.Check className="w-3 h-3" />}
                          onClick={() => handleMultiDecision(option.tool_call_id, true)}
                          className="flex-1 min-w-[80px]"
                        />
                        <WideButton
                          size="xs"
                          variant={decisions[option.tool_call_id] === false ? 'danger' : 'danger-outline'}
                          label="Reject"
                          icon={<Icons.Close className="w-3 h-3" />}
                          onClick={() => handleMultiDecision(option.tool_call_id, false)}
                          className="flex-1 min-w-[80px]"
                        />
                      </div>
                    )}
                    {hasDecision && isResolved && (
                      <div className="flex items-center gap-1.5">
                        {decision ? (
                          <><Icons.Check className="w-3 h-3 text-brand-emerald" /><span className="text-xs font-bold text-brand-emerald">Approved</span></>
                        ) : (
                          <><Icons.Close className="w-3 h-3 text-brand-rose" /><span className="text-xs font-bold text-brand-rose">Rejected</span></>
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





import React, { useState } from 'react';
import type { ConfirmationOption } from '~Shared/Api/chat.api';
import { DropButton, WideButton, Icons, DropButtonStatus } from '~Shared/UI';

interface ConfirmationMessageProps {
  options: ConfirmationOption[];
  onResolve: (decisions: Record<string, boolean>) => void;
  isLoading: boolean;
  resolved?: Record<string, boolean>;
}

export const ConfirmationMessage = ({
  options,
  onResolve,
  isLoading,
  resolved,
}: ConfirmationMessageProps) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});

  const allDecided = options.every((opt) => opt.tool_call_id in decisions);
  const isResolved = !!resolved;

  const handleDecision = (toolCallId: string, approved: boolean) => {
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
          <div className="flex items-center justify-between mb-4 px-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-indigo">Action Required</span>
              <div className="h-1.5 w-1.5 rounded-full bg-brand-rose/80 shadow-[0_0_8px_rgba(244,63,94,0.4)]" />
            </div>
            {isResolved && (
              <div className="flex items-center gap-1.5">
                <Icons.Check className="w-3 h-3 text-brand-emerald" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-emerald">Resolved</span>
              </div>
            )}
          </div>

          <p className="text-sm font-semibold text-slate-800 mb-5 leading-relaxed px-1">
            Lee needs your approval to continue with {options.length} {options.length === 1 ? 'action' : 'actions'}.
          </p>

          <div className="space-y-3 px-0.5">
            <div className="space-y-3">
              {options.map((option, index) => {
                const isExpanded = expandedIndex === index;
                const decision = isResolved ? resolved[option.tool_call_id] : decisions[option.tool_call_id];
                const hasDecision = isResolved ? option.tool_call_id in resolved : option.tool_call_id in decisions;

                let status: DropButtonStatus = 'pending';
                if (hasDecision) {
                  status = decision ? 'approved' : 'rejected';
                }

                return (
                  <div key={option.tool_call_id} className="animate-in fade-in slide-in-from-bottom-2 duration-300" style={{ animationDelay: `${index * 80}ms` }}>
                    <DropButton
                      label={option.title}
                      status={status}
                      isOpen={isExpanded}
                      onClick={() => setExpandedIndex(isExpanded ? null : index)}
                      className="bg-white/50"
                    />

                    {isExpanded && (
                      <div className="mt-2 px-4 py-3 bg-gray-50/70 rounded-xl border border-gray-100/80 animate-in zoom-in-95 duration-200">
                        <p className="text-xs font-medium text-slate-600 leading-relaxed mb-4">
                          {option.description}
                        </p>

                        {!isResolved && (
                          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                            <WideButton
                              size="xs"
                              variant={decisions[option.tool_call_id] === true ? "success" : "success-outline"}
                              label="Approve"
                              icon={<Icons.Check className="w-3 h-3" />}
                              onClick={() => handleDecision(option.tool_call_id, true)}
                              className="flex-1 min-w-[80px]"
                            />
                            <WideButton
                              size="xs"
                              variant={decisions[option.tool_call_id] === false ? "danger" : "danger-outline"}
                              label="Reject"
                              icon={<Icons.Close className="w-3 h-3" />}
                              onClick={() => handleDecision(option.tool_call_id, false)}
                              className="flex-1 min-w-[80px]"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isResolved && (
              <div className="mt-8 pt-2 flex flex-col gap-2.5">
                <WideButton
                  onClick={() => onResolve(decisions)}
                  disabled={!allDecided || isLoading}
                  loading={isLoading}
                  variant="primary"
                  size="md"
                  label="Confirm and Execute"
                  icon={!isLoading && <Icons.Send className="w-3.5 h-3.5" />}
                  className="shadow-indigo-200/50"
                />
                {!allDecided && (
                  <p className="text-[10px] text-center font-bold text-brand-gray/30 uppercase tracking-[0.15em] py-1">
                    Select actions to proceed
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
