import { useQuery } from "@tanstack/react-query"
import { getOpportunityById } from "~Shared/Api"
import type { Opportunity } from "~Shared/Types"

export const useOpportunity = (id?: string) => {
  const {
    data: opportunity,
    isLoading,
    isError,
    error,
    refetch
  } = useQuery<Opportunity>({
    queryKey: ["opportunity", id],
    queryFn: () => getOpportunityById(id!),
    enabled: !!id,
    staleTime: 1000 * 60 * 5, // 5 minutes
  })

  return {
    opportunity,
    isLoading,
    isError,
    error,
    refetch
  }
}
