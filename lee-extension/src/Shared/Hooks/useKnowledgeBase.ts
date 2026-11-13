import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  connectKnowledgeBaseOAuth,
  getKnowledgeBaseContext,
  getKnowledgeBaseIntegrations,
  type KnowledgeBaseIntegration,
} from '~Shared/Api';
import type { Opportunity } from '~Shared/Types';

/**
 * Read the knowledge base context that the agent has retrieved for an
 * opportunity, plus the organization's configured integrations (used for the
 * section title and OAuth connect state).
 *
 * Context is retrieved on the fly while the conversation happens, so this hook
 * only reads what has already been recorded; it does not fetch anything up
 * front.
 */
export const useKnowledgeBase = (opportunity: Opportunity, enabled = true) => {
  const opportunityId = opportunity.id;
  const isEnabled = enabled && !!opportunityId;
  const queryClient = useQueryClient();

  const contextQuery = useQuery({
    queryKey: ['knowledge-base', opportunityId],
    queryFn: () => getKnowledgeBaseContext(opportunityId),
    enabled: isEnabled,
  });

  const integrationsQuery = useQuery({
    queryKey: ['knowledge-base-integrations', opportunityId],
    queryFn: () => getKnowledgeBaseIntegrations(opportunityId),
    enabled: isEnabled,
  });

  const connectMutation = useMutation({
    mutationFn: async (integration: KnowledgeBaseIntegration) => {
      const authorizationUrl = await connectKnowledgeBaseOAuth(integration.id);
      const result = await chrome.identity.launchWebAuthFlow({
        url: authorizationUrl,
        interactive: true,
      });
      if (!result) throw new Error('OAuth flow was cancelled');
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['knowledge-base-integrations', opportunityId],
      });
      queryClient.invalidateQueries({ queryKey: ['knowledge-base', opportunityId] });
    },
  });

  return {
    documents: contextQuery.data ?? [],
    isLoading: contextQuery.isLoading,
    integrations: integrationsQuery.data ?? [],
    connectIntegration: connectMutation.mutateAsync,
    isConnecting: connectMutation.isPending,
    connectError: connectMutation.error as Error | null,
  };
};
