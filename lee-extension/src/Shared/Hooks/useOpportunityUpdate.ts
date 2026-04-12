import { useMutation, useQueryClient } from "@tanstack/react-query"

import { deleteOpportunity, updateOpportunity } from "~Shared/Api"
import { type Opportunity, type UpdateOpportunityDto } from "~Shared/Types"

interface UseOpportunityUpdateOptions {
  onUpdateSuccess?: (updatedOpp: Opportunity) => void
  onDeleteSuccess?: () => void
  onSuccess?: (data?: any) => void
  onError?: (error: any) => void
}

export const useOpportunityUpdate = (
  opportunityId: string,
  {
    onUpdateSuccess,
    onDeleteSuccess,
    onSuccess,
    onError
  }: UseOpportunityUpdateOptions = {}
) => {
  const queryClient = useQueryClient()

  const updateMutation = useMutation({
    mutationFn: (data: UpdateOpportunityDto) =>
      updateOpportunity(opportunityId, data),
    onSuccess: (updatedOpp) => {
      queryClient.invalidateQueries({ queryKey: ["opportunities"] })
      queryClient.invalidateQueries({
        queryKey: ["opportunity", opportunityId]
      })

      onUpdateSuccess?.(updatedOpp)
      onSuccess?.(updatedOpp)
    },
    onError: (error) => {
      onError?.(error)
    }
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteOpportunity(opportunityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["opportunities"] })

      onDeleteSuccess?.()
      onSuccess?.()
    },
    onError: (error) => {
      onError?.(error)
    }
  })

  return {
    update: updateMutation.mutate,
    updateAsync: updateMutation.mutateAsync,
    delete: deleteMutation.mutate,
    deleteAsync: deleteMutation.mutateAsync,

    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,

    updateError: updateMutation.error,
    deleteError: deleteMutation.error,
    error: updateMutation.error || deleteMutation.error
  }
}
