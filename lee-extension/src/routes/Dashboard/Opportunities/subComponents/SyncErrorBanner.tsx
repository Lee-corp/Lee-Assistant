import { useSync } from "~Shared/Context"

export const SyncErrorBanner = () => {
  const { error: syncError } = useSync()

  if (!syncError) return null

  return (
    <div className="mx-6 mt-4 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl shadow-sm">
      <div className="flex items-center">
        <svg
          className="w-5 h-5 mr-3 text-red-500"
          fill="currentColor"
          viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
            clipRule="evenodd"
          />
        </svg>
        <div>
          <p className="font-semibold text-red-700">Sync Error</p>
          <p className="text-red-600 text-sm">
            Unable to sync with Salesforce. Please reconnect.
          </p>
        </div>
      </div>
    </div>
  )
}
