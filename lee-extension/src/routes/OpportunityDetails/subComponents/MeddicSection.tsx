import { useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { type Opportunity } from '~Shared/Types';
import { Icons, Button } from '~Shared/UI';
import { generateMeddicAnalysis } from '~Shared/Api/opportunities.api';
import { useQueryClient } from '@tanstack/react-query';
import { useOpportunity } from '~Shared/Hooks';

interface MeddicSectionProps {
  opportunity: Opportunity;
}

export const MeddicSection = ({
  opportunity,
}: MeddicSectionProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const queryClient = useQueryClient();

  const { opportunity: freshOpp } = useOpportunity(opportunity.id);

  const currentAnalysis = freshOpp?.meddic_analysis || opportunity.meddic_analysis;
  const hasAnalysis = Boolean(currentAnalysis?.trim());


  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      await generateMeddicAnalysis(opportunity.id);
      await queryClient.invalidateQueries({ queryKey: ['opportunity', opportunity.id] });
      setIsExpanded(true);
    } catch (e) {
      console.error('Failed to generate MEDDIC analysis', e);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-3 mb-6 animate-in fade-in slide-in-from-top-1 duration-400 delay-100">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-brand-mango/10 flex items-center justify-center border border-brand-mango/20">
            <Icons.Sparkles className="w-3 h-3 text-brand-mango" />
          </div>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
            Meddic Analysis
          </h3>
          {hasAnalysis && (
            <p className="flex items-center justify-center text-[9px] font-bold text-brand-mango min-w-[1rem]">
              <Icons.Check className="w-3 h-3" />
            </p>
          )}
        </div>
      </div>

      <div className="bg-white/60 backdrop-blur-md rounded-2xl border border-white/40 shadow-sm border-brand-mango/10 relative overflow-hidden transition-all duration-300 flex flex-col items-center justify-center">
        {!hasAnalysis && !isGenerating && (
          <div className="flex flex-col items-center justify-center py-8 px-6 text-center">
            <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
              <Icons.Sparkles className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-sm text-gray-500 font-medium mb-4">
              Unlock strategic insights with a comprehensive MEDDIC evaluation.
            </p>
            <Button
              variant="ai-assistant"
              size="sm"
              onClick={handleGenerate}
            >
              Generate MEDDIC Analysis
            </Button>
          </div>
        )}

        {isGenerating && (
          <div className="flex flex-col items-center justify-center py-10 px-6">
            <div className="w-8 h-8 border-2 border-brand-mango border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-sm text-brand-mango animate-pulse font-medium">Evaluating opportunity...</p>
          </div>
        )}

        {hasAnalysis && !isGenerating && (
          <div className={`w-full relative ${!isExpanded ? 'max-h-48' : ''} overflow-hidden`}>
            <div className="p-5 font-sans text-sm text-gray-800 break-words prose prose-sm max-w-none prose-p:leading-relaxed prose-p:mt-0 prose-pre:bg-gray-50 prose-pre:text-gray-800 prose-pre:border prose-pre:border-gray-200 prose-pre:rounded-xl">
              <Markdown>
                {currentAnalysis!}
              </Markdown>
            </div>

            {!isExpanded && (
              <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-white/95 to-transparent flex items-end justify-center pb-2">
              </div>
            )}
          </div>
        )}
      </div>

      {hasAnalysis && !isGenerating && (
        <div className="pt-1 flex justify-between items-center px-1">
          <button
            onClick={handleGenerate}
            className="text-[9px] font-bold uppercase tracking-[0.1em] text-brand-mango/60 hover:text-brand-mango transition-all flex items-center gap-1 py-1 px-3 rounded-full hover:bg-brand-mango/5"
          >
            Regenerate <Icons.Refresh className="w-2.5 h-2.5" />
          </button>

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
