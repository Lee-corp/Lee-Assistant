import { useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { syncModjoContext, getModjoSummary } from '~Shared/Api';
import type { ModjoSummaryDocument } from '~Shared/Api';
import type { Opportunity } from '~Shared/Types';
import { useIntegrations } from './useIntegrations';

const COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3 hours
const FEEDBACK_MS = 3000;

const getCooldownKey = (id: string) => `modjo_sync_ts_${id}`;

const isOnCooldown = (id: string) => {
  const ts = localStorage.getItem(getCooldownKey(id));
  return ts ? Date.now() - Number(ts) < COOLDOWN_MS : false;
};

export const useModjoSync = (opportunity: Opportunity, autoTrigger = false) => {
  const queryClient = useQueryClient();
  const { isIntegrationActive } = useIntegrations();
  const isModjoActive = isIntegrationActive('modjo');
  const opportunityId = opportunity.id;
  const hasModjoDeal = !!opportunity.modjo_deal_id;
  const hasModjoCalls = opportunity.has_modjo_calls;

  const summaryQuery = useQuery<ModjoSummaryDocument[]>({
    queryKey: ['modjo-summary', opportunityId],
    queryFn: () => getModjoSummary(opportunityId),
    enabled: hasModjoDeal && isModjoActive,
  });

  const mutation = useMutation({
    mutationKey: ['modjo-sync', opportunityId],
    mutationFn: () => syncModjoContext(opportunityId),
    onSuccess: () => {
      localStorage.setItem(getCooldownKey(opportunityId), String(Date.now()));
      queryClient.invalidateQueries({ queryKey: ['modjo-summary', opportunityId] });
      setTimeout(() => mutation.reset(), FEEDBACK_MS);
    },
    onError: () => {
      setTimeout(() => mutation.reset(), FEEDBACK_MS);
    },
  });

  const sync = useCallback(() => {
    if (!isModjoActive) return;
    if (mutation.isPending || mutation.isSuccess) return;
    if (isOnCooldown(opportunityId)) return;
    mutation.mutate();
  }, [isModjoActive, mutation, opportunityId]);

  useEffect(() => {
    if (
      autoTrigger &&
      isModjoActive &&
      hasModjoDeal &&
      !hasModjoCalls &&
      !mutation.isPending &&
      !mutation.isSuccess &&
      !isOnCooldown(opportunityId)
    ) {
      sync();
    }
  }, [autoTrigger, isModjoActive, hasModjoDeal, hasModjoCalls, opportunityId, sync, mutation.isPending, mutation.isSuccess]);

  return {
    sync,
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    isError: mutation.isError,
    isOnCooldown: isOnCooldown(opportunityId),
    summary: summaryQuery.data ?? [],
    isSummaryLoading: summaryQuery.isLoading,
  };
};
