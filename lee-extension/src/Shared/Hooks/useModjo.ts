import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { syncModjoContext, getModjoSummary } from '~Shared/Api';
import type { ModjoSummaryDocument } from '~Shared/Api';

const COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3 hours
const FEEDBACK_MS = 3000;

const getCooldownKey = (id: string) => `modjo_sync_ts_${id}`;

const isOnCooldown = (id: string) => {
  const ts = localStorage.getItem(getCooldownKey(id));
  return ts ? Date.now() - Number(ts) < COOLDOWN_MS : false;
};

export const useModjoSync = (opportunityId: string, hasModjoDeal = false) => {
  const queryClient = useQueryClient();

  const summaryQuery = useQuery<ModjoSummaryDocument[]>({
    queryKey: ['modjo-summary', opportunityId],
    queryFn: () => getModjoSummary(opportunityId),
    enabled: hasModjoDeal,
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

  const sync = () => {
    if (mutation.isPending || mutation.isSuccess) return;
    if (isOnCooldown(opportunityId)) return;
    mutation.mutate();
  };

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
