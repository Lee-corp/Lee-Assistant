import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getWeeklyDigestSettings,
  sendWeeklyDigestNow,
  setWeeklyDigestEnabled,
  type WeeklyDigestSendNowResult,
  type WeeklyDigestSettings,
} from "~Shared/Api";
import { useAuthContext } from "~Shared/Context";

export const useWeeklyDigest = () => {
  const { isAuthenticated } = useAuthContext();
  const queryClient = useQueryClient();
  const [sendFeedback, setSendFeedback] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const settingsQuery = useQuery<WeeklyDigestSettings>({
    queryKey: ["weekly-digest-settings"],
    queryFn: getWeeklyDigestSettings,
    enabled: isAuthenticated,
  });

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => setWeeklyDigestEnabled(enabled),
    onSuccess: (updated) => {
      queryClient.setQueryData(["weekly-digest-settings"], updated);
    },
  });

  const sendNowMutation = useMutation<WeeklyDigestSendNowResult>({
    mutationFn: sendWeeklyDigestNow,
    onMutate: () => {
      setSendFeedback(null);
      setSendError(null);
    },
    onSuccess: (result) => {
      setSendFeedback(
        `Summary sent (${result.completedCount} done, ${result.upcomingCount} upcoming${
          result.overdueCount > 0 ? `, ${result.overdueCount} overdue` : ""
        }).`
      );
      queryClient.invalidateQueries({ queryKey: ["weekly-digest-settings"] });
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail ?? err?.message;
      setSendError(detail || "Could not send weekly summary right now.");
    },
  });

  return {
    settings: settingsQuery.data ?? null,
    isLoading: settingsQuery.isLoading,
    isError: settingsQuery.isError,
    toggle: (enabled: boolean) => toggleMutation.mutate(enabled),
    isToggling: toggleMutation.isPending,
    sendNow: () => sendNowMutation.mutate(),
    isSending: sendNowMutation.isPending,
    sendFeedback,
    sendError,
  };
};
