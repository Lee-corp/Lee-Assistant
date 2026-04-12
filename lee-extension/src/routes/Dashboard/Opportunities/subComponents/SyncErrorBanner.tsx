import { useSync, useRouting } from "~Shared/Context"
import { Icons, Button, PopupAlert } from "~Shared/UI"

export const SyncErrorBanner = () => {
  const { error: syncError, resetSync } = useSync()
  const { navigate } = useRouting()

  if (!syncError) return null

  const handleFixConnection = () => {
    resetSync()
    navigate("/connect")
  }

  return (
    <PopupAlert
      type="danger"
      size="md"
      className="mx-6 mt-4 animate-in slide-in-from-top-2 duration-500"
    >
      <div className="flex flex-col">
        <p className="text-micro font-bold uppercase tracking-wider text-danger/80 mb-0.5">
          Error Syncing
        </p>
        <p className="mb-4 leading-tight">
          {syncError}
        </p>

        <div className="flex">
          <Button
            onClick={handleFixConnection}
            variant="danger-outline"
            size="sm"
            label="Try Again"
          />
        </div>
      </div>
    </PopupAlert>
  )
}
