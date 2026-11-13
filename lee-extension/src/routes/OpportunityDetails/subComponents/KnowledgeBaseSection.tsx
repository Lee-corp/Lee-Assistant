import { useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { type Opportunity } from '~Shared/Types';
import { Icons } from '~Shared/UI';
import { useIntegrations, useKnowledgeBase } from '~Shared/Hooks';

interface KnowledgeBaseSectionProps {
  opportunity: Opportunity;
}

/**
 * Shows the internal knowledge base context that the agent retrieved while
 * chatting about this opportunity. The section is hidden when the organization
 * has no knowledge base integration configured.
 */
export const KnowledgeBaseSection = ({
  opportunity,
}: KnowledgeBaseSectionProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { isIntegrationActive } = useIntegrations();
  const isKnowledgeBaseActive = isIntegrationActive('knowledge_base');
  const {
    documents,
    isLoading,
    integrations,
    connectIntegration,
    isConnecting,
    connectError,
  } = useKnowledgeBase(opportunity, isKnowledgeBaseActive);

  if (!isKnowledgeBaseActive) return null;
  if (integrations.length === 0) return null;

  const unconnected = integrations.filter(
    (integration) => integration.auth_type === 'oauth' && !integration.connected
  );

  const title =
    integrations.length === 1 ? integrations[0].name : 'Knowledge Base';
  const hasContext = documents.length > 0;
  const combinedContent = documents
    .map((doc) => `**${doc.title}**\n\n${doc.content}`)
    .join('\n\n---\n\n');

  return (
    <div className="space-y-3 mb-6 animate-in fade-in slide-in-from-top-1 duration-400 delay-100">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-gray-900/5 flex items-center justify-center border border-gray-900/10">
            <Icons.KnowledgeBase className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
            {title}
          </h3>
          {hasContext && (
            <p className="flex items-center justify-center text-[9px] font-bold text-brand-emerald min-w-[1rem]">
              <Icons.Check className="w-3 h-3" />
            </p>
          )}
        </div>
      </div>

      {unconnected.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200/60 rounded-2xl px-4 py-3 space-y-2">
          <p className="text-xs font-medium text-amber-900">
            Connect your account to let Lee use this knowledge base.
          </p>
          {unconnected.map((integration) => (
            <button
              key={integration.id}
              onClick={() => connectIntegration(integration)}
              disabled={isConnecting}
              className="w-full text-left text-xs font-bold text-brand-indigo hover:text-brand-indigo/80 disabled:opacity-60"
            >
              {isConnecting ? 'Connecting...' : `Connect ${integration.name}`}
            </button>
          ))}
          {connectError && (
            <p className="text-[11px] text-brand-rose">{connectError.message}</p>
          )}
        </div>
      )}

      <div className="bg-white/60 backdrop-blur-md rounded-2xl border border-white/40 shadow-sm border-gray-200/40 relative overflow-hidden transition-all duration-300 flex flex-col items-center justify-center">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-10 px-6">
            <Icons.Spinner className="w-8 h-8 animate-spin text-brand-gray mb-3" />
            <p className="text-sm text-brand-gray animate-pulse font-medium">
              Loading knowledge base context...
            </p>
          </div>
        )}

        {!isLoading && !hasContext && (
          <div className="flex flex-col items-center justify-center py-8 px-6 text-center">
            <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
              <Icons.KnowledgeBase className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-sm text-gray-500 font-medium">
              The assistant will consult the internal knowledge base as you chat.
              Retrieved context will appear here.
            </p>
          </div>
        )}

        {!isLoading && hasContext && (
          <div
            className={`w-full relative ${!isExpanded ? 'max-h-48' : ''} overflow-hidden`}>
            <div className="p-5 font-sans text-sm text-gray-800 break-words prose prose-sm max-w-none prose-p:leading-relaxed prose-p:mt-0 prose-pre:bg-gray-50 prose-pre:text-gray-800 prose-pre:border prose-pre:border-gray-200 prose-pre:rounded-xl">
              <Markdown>{combinedContent}</Markdown>
            </div>

            {!isExpanded && (
              <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-white/95 to-transparent flex items-end justify-center pb-2" />
            )}
          </div>
        )}
      </div>

      {!isLoading && hasContext && (
        <div className="pt-1 flex justify-end items-center px-1">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-[9px] font-bold uppercase tracking-[0.1em] text-gray-400 hover:text-gray-600 transition-all flex items-center gap-1 py-1 px-3 rounded-full hover:bg-gray-100/50">
            {isExpanded ? (
              <>
                Collapse <Icons.ChevronLeft className="w-2 h-2 rotate-90" />
              </>
            ) : (
              <>
                Expand <Icons.ChevronLeft className="w-2 h-2 -rotate-90" />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
