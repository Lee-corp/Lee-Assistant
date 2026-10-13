import { useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { type Opportunity } from '~Shared/Types';
import { Icons, Button, AsyncActionButton } from '~Shared/UI';
import { useIntegrations, useModjoSync } from '~Shared/Hooks';

interface ModjoSectionProps {
  opportunity: Opportunity;
}

export const ModjoSection = ({
  opportunity,
}: ModjoSectionProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { isIntegrationActive } = useIntegrations();
  const hasModjoDeal = !!opportunity.modjo_deal_id;

  const {
    sync,
    isPending,
    isSuccess,
    isError,
    isOnCooldown,
    summary,
    isSummaryLoading,
  } = useModjoSync(opportunity);

  if (!hasModjoDeal || !isIntegrationActive('modjo')) return null;

  const hasSummary = summary.length > 0;
  const combinedContent = summary.map((doc) => doc.content).join('\n\n---\n\n');

  return (
    <div className="space-y-3 mb-6 animate-in fade-in slide-in-from-top-1 duration-400 delay-100">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-gray-900/5 flex items-center justify-center border border-gray-900/10">
            <Icons.Modjo className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
            Modjo Summary
          </h3>
          {hasSummary && (
            <p className="flex items-center justify-center text-[9px] font-bold text-brand-emerald min-w-[1rem]">
              <Icons.Check className="w-3 h-3" />
            </p>
          )}
        </div>
      </div>

      <div className="bg-white/60 backdrop-blur-md rounded-2xl border border-white/40 shadow-sm border-gray-200/40 relative overflow-hidden transition-all duration-300 flex flex-col items-center justify-center">
        {/* Loading state */}
        {isSummaryLoading && (
          <div className="flex flex-col items-center justify-center py-10 px-6">
            <Icons.Spinner className="w-8 h-8 animate-spin text-brand-gray mb-3" />
            <p className="text-sm text-brand-gray animate-pulse font-medium">Loading Modjo data...</p>
          </div>
        )}

        {/* No summary — show sync button */}
        {!isSummaryLoading && !hasSummary && (
          <div className="flex flex-col items-center justify-center py-8 px-6 text-center">
            <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
              <Icons.Modjo className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-sm text-gray-500 font-medium mb-4">
              Sync call summaries from Modjo to enrich this opportunity.
            </p>
            <Button
              variant="outlined-secondary"
              size="sm"
              onClick={sync}
              disabled={isPending || isOnCooldown}
            >
              {isPending ? 'Syncing…' : isOnCooldown ? 'Already synced' : 'Sync Modjo Data'}
            </Button>
          </div>
        )}

        {/* Summary content */}
        {!isSummaryLoading && hasSummary && (
          <div className={`w-full relative ${!isExpanded ? 'max-h-48' : ''} overflow-hidden`}>
            <div className="p-5 font-sans text-sm text-gray-800 break-words prose prose-sm max-w-none prose-p:leading-relaxed prose-p:mt-0 prose-pre:bg-gray-50 prose-pre:text-gray-800 prose-pre:border prose-pre:border-gray-200 prose-pre:rounded-xl">
              <Markdown>
                {combinedContent}
              </Markdown>
            </div>

            {!isExpanded && (
              <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-white/95 to-transparent flex items-end justify-center pb-2" />
            )}
          </div>
        )}
      </div>

      {/* Footer actions — show when summary is available */}
      {!isSummaryLoading && hasSummary && (
        <div className="pt-1 flex justify-between items-center px-1">
          <div className="flex items-center gap-2">
            <AsyncActionButton
              icon={<Icons.Refresh className="w-2.5 h-2.5 text-brand-gray/60" />}
              onTrigger={sync}
              isPending={isPending}
              isSuccess={isSuccess}
              isError={isError}
              disabled={isOnCooldown}
              disableOnSuccess={true}
              title={isPending ? 'Syncing…' : isOnCooldown ? 'Already synced' : 'Re-sync Modjo data'}
            />
            <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-brand-gray/60">
              Refresh
            </span>
          </div>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-[9px] font-bold uppercase tracking-[0.1em] text-gray-400 hover:text-gray-600 transition-all flex items-center gap-1 py-1 px-3 rounded-full hover:bg-gray-100/50"
          >
            {isExpanded ? (
              <>Collapse <Icons.ChevronLeft className="w-2 h-2 rotate-90" /></>
            ) : (
              <>Expand <Icons.ChevronLeft className="w-2 h-2 -rotate-90" /></>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
