import { useMemo } from "react"

import { useStorage } from "@plasmohq/storage/hook"

export interface UserPreferences {
  showFilters: boolean
}

const DEFAULT_PREFERENCES: UserPreferences = {
  showFilters: false
}

export interface UserPreferencesLogic {
  preferences: UserPreferences
  isFiltersDisplayed: boolean
  updatePreferences: (newPrefs: Partial<UserPreferences>) => void
  showFilters: () => void
  hideFilters: () => void
}

export const useUserPreferences = (): UserPreferencesLogic => {
  const [preferences, setPreferences] = useStorage<UserPreferences>(
    "user-preferences",
    DEFAULT_PREFERENCES
  )

  const updatePreferences = (newPrefs: Partial<UserPreferences>) => {
    setPreferences((prev) => ({
      ...(prev ?? DEFAULT_PREFERENCES),
      ...newPrefs
    }))
  }

  const isFiltersDisplayed = useMemo(() => {
    return preferences.showFilters
  }, [preferences])

  const showFilters = () => {
    updatePreferences({ showFilters: true })
  }

  const hideFilters = () => {
    updatePreferences({ showFilters: false })
  }

  return {
    preferences: preferences ?? DEFAULT_PREFERENCES,
    updatePreferences,
    isFiltersDisplayed,
    showFilters,
    hideFilters
  }
}
