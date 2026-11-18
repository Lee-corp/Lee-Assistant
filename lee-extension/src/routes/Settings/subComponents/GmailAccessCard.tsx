import { useUserContext } from "~Shared/Context"
import { useGmailConnect } from "~Shared/Hooks"
import { Button, Icons, Tag } from "~Shared/UI"

interface GmailAccessCardProps {
  /** Whether the "email" integration is active for the current user. */
  isActive: boolean
}

/**
 * Lets users who signed in with Google grant (or revoke) read-only Gmail
 * access so Lee can fall back to Gmail when Salesforce has no email history.
 *
 * Never rendered for accounts that are not linked to Google OAuth.
 */
export const GmailAccessCard = ({ isActive }: GmailAccessCardProps) => {
  const {
    hasGoogleAccount,
    hasGmailAccess,
    gmailReauthRequired,
    gmailAccount
  } = useUserContext()
  const { connect, disconnect, isConnecting, isDisconnecting, error } =
    useGmailConnect()

  if (!isActive || !hasGoogleAccount) {
    return null
  }

  const busy = isConnecting || isDisconnecting

  return (
    <div className="mt-4 p-4 rounded-2xl border border-gray-200/60 bg-white/60 backdrop-blur-md shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border bg-gray-50 border-gray-200/60">
            <Icons.Google className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-800">
                Gmail fallback
              </h3>
              {hasGmailAccess && (
                <Tag variant="success">Connected</Tag>
              )}
              {gmailReauthRequired && !hasGmailAccess && (
                <Tag variant="warning">Reconnect needed</Tag>
              )}
            </div>

            <p className="text-xs text-brand-gray font-medium leading-relaxed mt-1">
              {hasGmailAccess
                ? `Using read-only Gmail access (${gmailAccount ?? "Google"}) when Salesforce has no emails for an opportunity contact.`
                : gmailReauthRequired
                  ? "Your Gmail permission expired or was revoked. Reconnect so Lee can keep using Gmail as a fallback."
                  : "Grant read-only Gmail access so Lee can load recent emails with your opportunity contacts when Salesforce does not have them."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {hasGmailAccess ? (
            <Button
              variant="outlined-secondary"
              size="sm"
              onClick={disconnect}
              disabled={busy}>
              {isDisconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          ) : (
            <>
              {gmailReauthRequired && (
                <Button
                  variant="outlined-secondary"
                  size="sm"
                  onClick={disconnect}
                  disabled={busy}>
                  Remove
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={connect}
                disabled={busy}>
                {isConnecting
                  ? "Connecting…"
                  : gmailReauthRequired
                    ? "Reconnect Gmail"
                    : "Connect Gmail"}
              </Button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p className="text-xs text-brand-rose font-medium mt-3">{error}</p>
      )}
    </div>
  )
}

