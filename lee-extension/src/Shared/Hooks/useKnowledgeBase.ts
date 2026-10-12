import { useQuery } from '@tanstack/react-query';
import {
  getKnowledgeBaseContext,
  getKnowledgeBaseIntegrations,
} from '~Shared/Api';
import type { Opportunity } from '~Shared/Types';

/**
 * Read the knowledge base context that the agent has retrieved for an
 * opportunity, plus the organization's configured integrations (used for the
 * section title).
 *
 * Context is retrieved on the fly while the conversation happens, so this hook
 * only reads what has already been recorded; it does not fetch anything up
 * front.
 */
export const useKnowledgeBase = (opportunity: Opportunity) => {
  const opportunityId = opportunity.id;

  const contextQuery = useQuery({
    queryKey: ['knowledge-base', opportunityId],
    queryFn: () => getKnowledgeBaseContext(opportunityId),
  });

  const integrationsQuery = useQuery({
    queryKey: ['knowledge-base-integrations', opportunityId],
    queryFn: () => getKnowledgeBaseIntegrations(opportunityId),
  });

  return {
    documents: contextQuery.data ?? [],
    isLoading: contextQuery.isLoading,
    integrations: integrationsQuery.data ?? [],
  };
};
