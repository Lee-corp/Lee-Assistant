import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  completeOnboarding as completeOnboardingRequest,
  getIntegrations,
  setIntegrationEnabled
} from "~Shared/Api"
import { INTEGRATION_DISPLAY } from "~Shared/Constants"
import { useAuthContext, useUserContext } from "~Shared/Context"
import type { IntegrationInfo } from "~Shared/Types"

// Integrations the UI knows about. For these we fail closed while the server
// state is still unknown, so a disabled integration can never briefly render.
const KNOWN_INTEGRATION_KEYS = new Set(Object.keys(INTEGRATION_DISPLAY))

export interface IntegrationsLogic {
  integrations: IntegrationInfo[]
  isLoading: boolean
  isError: boolean
  /** The user's own preference for an integration. */
  isIntegrationEnabled: (key: string) => boolean
  /** Whether the integration can be used right now (admin switch + org entitlements). */
  isIntegrationAvailable: (key: string) => boolean
  /** enabled AND available — the single check UI gating should use. */
  isIntegrationActive: (key: string) => boolean
  toggleIntegration: (key: string, enabled: boolean) => void
  isToggling: boolean
  completeOnboarding: () => Promise<void>
  isCompletingOnboarding: boolean
}

export const useIntegrations = (): IntegrationsLogic => {
  const { isAuthenticated } = useAuthContext()
  const { integrations: contextIntegrations } = useUserContext()
  const queryClient = useQueryClient()

  const {
    data,
    isLoading: isQueryLoading,
    isError: isQueryError
  } = useQuery({
    queryKey: ["integrations"],
    queryFn: getIntegrations,
    enabled: isAuthenticated
  })

  const toggleMutation = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) =>
      setIntegrationEnabled(key, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["integrations"] })
      queryClient.invalidateQueries({ queryKey: ["userInfo"] })
      queryClient.invalidateQueries({ queryKey: ["modjo-summary"] })
      queryClient.invalidateQueries({ queryKey: ["email-context"] })
    }
  })

  const onboardingMutation = useMutation({
    mutationFn: completeOnboardingRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userInfo"] })
    }
  })

  // The dedicated query is authoritative; the integrations already fetched by
  // /users/info (needed for auth anyway) are a fallback so gating stays correct
  // without waiting on a second request.
  const integrations = data && data.length > 0 ? data : contextIntegrations
  const hasServerState = integrations.length > 0

  const find = (key: string) => integrations.find((item) => item.key === key)

  // Unknown keys stay enabled (fail-open for future integrations); known keys
  // fail closed until we have server state.
  const isUnknownActive = (key: string) =>
    !(KNOWN_INTEGRATION_KEYS.has(key) && !hasServerState)

  const isIntegrationEnabled = (key: string) =>
    find(key)?.isEnabled ?? isUnknownActive(key)
  const isIntegrationAvailable = (key: string) =>
    find(key)?.isAvailable ?? isUnknownActive(key)
  const isIntegrationActive = (key: string) =>
    isIntegrationEnabled(key) && isIntegrationAvailable(key)

  return {
    integrations,
    isLoading: isQueryLoading && !hasServerState,
    isError: isQueryError && !hasServerState,
    isIntegrationEnabled,
    isIntegrationAvailable,
    isIntegrationActive,
    toggleIntegration: (key: string, enabled: boolean) =>
      toggleMutation.mutate({ key, enabled }),
    isToggling: toggleMutation.isPending,
    completeOnboarding: async () => {
      await onboardingMutation.mutateAsync()
    },
    isCompletingOnboarding: onboardingMutation.isPending
  }
}
