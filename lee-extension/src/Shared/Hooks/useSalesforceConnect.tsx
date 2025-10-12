import { fetchEventSource, type EventSourceMessage } from "@microsoft/fetch-event-source";
import { useQuery } from "@tanstack/react-query";
import { BASE_URL } from "~Shared/Api"
import { useAuthContext } from "~Shared/Context";


interface Props {
  onMessage: (message: EventSourceMessage) => void;
}

//TODO : rework error handling from backend
export const useSalesforceConnect = ({ onMessage }: Props) => {
  const {token} = useAuthContext()

  const {refetch, isFetching, isError, error} = useQuery({
    queryKey: ['sf-connection-check'],
    retry: 2,
    queryFn: async () => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      return await fetchEventSource(`${BASE_URL}/users/check-sf-connection`, {
        method: "GET",
        headers,
        onmessage: onMessage ,
        openWhenHidden: true,
      })
    }
  })

  return {refetch, isFetching, isError, error}
}
