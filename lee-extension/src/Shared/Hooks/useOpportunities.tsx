import { useInfiniteQuery, useMutation, useQuery, type UseMutateFunction } from "@tanstack/react-query";
import { useEffect } from "react";
import { deleteSFConnection, getOpportunities, syncWithSF, type OpportunityQuery } from "~Shared/Api";
import { DEFAULT_FILTER } from "~Shared/Constants";
import { useAuthContext } from "~Shared/Context";
import type { Opportunity } from "~Shared/Types";

interface OpportunitiesLogic {
  sync: UseMutateFunction<void, Error, void, unknown>;
  isSyncLoading: boolean;
  isSyncError: boolean;
  opportunities?: Opportunity[];
  loadingOpportunities: boolean;
  hasMore: boolean;
  fetchNextPage: () => void;
  isFetchingNextPage: boolean;
  total: number;
}

interface Props {
  enabled: boolean;
  filters?: OpportunityQuery;
  onError?: (error: Error) => void;
  onSyncError?: (error: any) => void;
  onSyncSuccess?: () => void;
}

export const useOpportunities = ( {enabled = true, filters = DEFAULT_FILTER, onError, onSyncError, onSyncSuccess }:Props ): OpportunitiesLogic => {
  const { isAuthenticated } = useAuthContext();

  const { 
    data, 
    fetchNextPage, 
    hasNextPage, 
    isFetchingNextPage,
    isError, 
    error, 
    isPending, 
    refetch 
  } = useInfiniteQuery({
    queryKey: ['opportunities', filters],
    queryFn: async({ pageParam }) => await getOpportunities({ ...filters, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    enabled: isAuthenticated && enabled,
  });

  // Flatten all pages into a single array of opportunities
  const opportunities = data?.pages.flatMap(page => page.data);
  const hasMore = hasNextPage ?? false;
  // Get total from the first page (all pages have the same total)
  const total = data?.pages[0]?.total ?? 0;

  useEffect(() => {
    if(isError && error){
      onError?.(error)
    }
  }, [isError, error, onError]);

  const handleSyncError = async (error: any) => {
    if (error.response.message.includes("Bad_OAuth_Token")) {
      await deleteSFConnection();
      onSyncError?.("Bad_OAuth_Token");
    }
  };

  const {mutate: sync, isPending: isSyncLoading, isError: isSyncError} = useMutation({
    mutationKey: ['opportunities-sync'],
    mutationFn: async () => {
      await syncWithSF()
      await refetch()
    },
    onError:  handleSyncError,
    onSuccess: onSyncSuccess,
  })

  return { 
    opportunities, 
    loadingOpportunities: isPending, 
    sync, 
    isSyncLoading, 
    isSyncError, 
    hasMore, 
    fetchNextPage,
    isFetchingNextPage,
    total,
  };

}
