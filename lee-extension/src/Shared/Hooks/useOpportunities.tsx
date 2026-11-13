import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"

import { getOpportunities, type OpportunityQuery } from "~Shared/Api"
import { DEFAULT_FILTER } from "~Shared/Constants"
import { useAuthContext } from "~Shared/Context"
import type { Opportunity } from "~Shared/Types"

interface OpportunitiesLogic {
  opportunities?: Opportunity[]
  loadingOpportunities: boolean
  hasMore: boolean
  fetchNextPage: () => void
  isFetchingNextPage: boolean
  total: number
}

interface Props {
  enabled: boolean
  filters?: OpportunityQuery
  onError?: (error: Error) => void
}

export const useOpportunities = ({
  enabled = true,
  filters = DEFAULT_FILTER,
  onError
}: Props): OpportunitiesLogic => {
  const { isAuthenticated } = useAuthContext()

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isError,
    error,
    isPending
  } = useInfiniteQuery({
    queryKey: ["opportunities", filters],
    queryFn: async ({ pageParam }) =>
      await getOpportunities({ ...filters, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    enabled: isAuthenticated && enabled
  })

  const opportunities = useMemo(
    () => data?.pages.flatMap((page) => page.data),
    [data]
  )
  const hasMore = hasNextPage ?? false
  const total = data?.pages[0]?.total ?? 0

  useEffect(() => {
    if (isError && error) {
      onError?.(error)
    }
  }, [isError, error, onError])

  return {
    opportunities,
    loadingOpportunities: isPending && isAuthenticated && enabled,
    hasMore,
    fetchNextPage,
    isFetchingNextPage,
    total
  }
}
