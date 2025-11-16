import { fetchEventSource, type EventSourceMessage } from "@microsoft/fetch-event-source";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BASE_URL } from "~Shared/Api"
import { useAuthContext } from "~Shared/Context";


interface Props {
  onMessage?: (message: EventSourceMessage) => void;
  onError?: (error: Error) => void;
}

export interface SalesforceConnectLogic {
  connect: () => void;
  isPending: boolean;
  isError: boolean;
  error: unknown;
}

export const useSalesforceConnect = ({ onMessage, onError }: Props) => {
  const {token} = useAuthContext()

  const { mutate: connect, isPending, isError, error } = useMutation({
    mutationFn: async () => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      await fetchEventSource(`${BASE_URL}/users/check-sf-connection`, {
        method: "GET",
        headers,
        onmessage: onMessage,
        onerror: onError,
        openWhenHidden: true,
      });
    },
  });

  return {connect, isPending, isError, error}
}
