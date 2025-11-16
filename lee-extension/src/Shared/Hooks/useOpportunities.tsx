import { useMutation, useQuery, type UseMutateFunction } from "@tanstack/react-query";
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
  loadingOpportunities: boolean,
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

  const {data: opportunities, refetch, isError, error, isPending} = useQuery({
    queryKey: ['opportunities', filters],
    queryFn: async () => await getOpportunities(filters),
    enabled: isAuthenticated && enabled,
  })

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

  return { opportunities, loadingOpportunities: isPending, sync, isSyncLoading, isSyncError };

}
