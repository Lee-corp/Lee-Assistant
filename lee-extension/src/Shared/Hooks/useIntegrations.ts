import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  completeOnboarding as completeOnboardingRequest,
  getIntegrations,
  setIntegrationEnabled
} from "~Shared/Api"
import { useAuthContext } from "~Shared/Context"
import type { IntegrationInfo } from "~Shared/Types"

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
  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useQuery({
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
    }
  })

  const onboardingMutation = useMutation({
    mutationFn: completeOnboardingRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userInfo"] })
    }
  })

  const integrations = data ?? []

  const find = (key: string) => integrations.find((item) => item.key === key)

  // Fail-open defaults: unknown integrations are treated as enabled/available
  // so the UI never hides something because settings failed to load.
  const isIntegrationEnabled = (key: string) => find(key)?.isEnabled ?? true
  const isIntegrationAvailable = (key: string) => find(key)?.isAvailable ?? true
  const isIntegrationActive = (key: string) =>
    isIntegrationEnabled(key) && isIntegrationAvailable(key)

  return {
    integrations,
    isLoading,
    isError,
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
