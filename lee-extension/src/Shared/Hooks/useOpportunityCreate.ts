import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createOpportunity } from "~Shared/Api"

interface UseOpportunityCreateProps {
  onSuccess?: () => void
  onError?: () => void
}

/**
 * Custom hook to manage the creation of a new opportunity.
 * It handles the mutation logic, query invalidation, and provides success/error callbacks.
 */
export const useOpportunityCreate = ({
  onSuccess,
  onError
}: UseOpportunityCreateProps = {}) => {
  const queryClient = useQueryClient()

  const handleSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ["opportunities"] })
    onSuccess?.()
  }

  const mutation = useMutation({
    mutationFn: createOpportunity,
    onSuccess: handleSuccess,
    onError: () => {
      onError?.()
    }
  })

  return mutation
}
