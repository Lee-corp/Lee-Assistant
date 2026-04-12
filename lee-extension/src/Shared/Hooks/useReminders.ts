import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dismissReminder, getReminders, type Reminder } from "~Shared/Api/reminders.api";

export function useReminders() {
  const queryClient = useQueryClient();
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(new Set());

  const { data: reminders = [], isLoading, error, refetch } = useQuery({
    queryKey: ["reminders"],
    queryFn: getReminders,
    refetchInterval: 60000,
  });

  const { mutate: dismiss } = useMutation({
    mutationFn: dismissReminder,
    onMutate: (id) => {
      setDismissingIds((prev) => new Set(prev).add(id));
    },
    onSuccess: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
    },
    onError: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
  });

  return {
    reminders: reminders as Reminder[],
    isLoading,
    isError: !!error,
    refetch,
    dismiss,
    dismissingIds,
  };
}
