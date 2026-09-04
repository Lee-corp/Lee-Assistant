import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useAuthContext } from "~Shared/Context";
import { useNavigate } from "react-router-dom";
import { storage } from "~Shared/Config"
import { WideButton, Icons } from "~Shared/UI";
import { BASE_URL } from "~Shared/Api";
import { REFRESH_TOKEN_KEY, TOKEN_KEY } from "~Shared/Constants";


export function GoogleOAuthButton() {
  const queryClient = useQueryClient();
  const { setIsAuthenticated } = useAuthContext();
  const navigate = useNavigate();
  const [oauthError, setOauthError] = useState<string | null>(null)
  const [isOauthLoading, setIsOauthLoading] = useState(false)

  const handleGoogleLogin = async () => {
    setOauthError(null)
    setIsOauthLoading(true)
    try {
      const redirectUrl = await chrome.identity.launchWebAuthFlow({
        url: `${BASE_URL}/v2/auth/google/${chrome.runtime.id}`,
        interactive: true,
      })
      if (!redirectUrl) throw new Error("OAuth flow was cancelled")
      const url = new URL(redirectUrl)
      const accessToken = url.searchParams.get("access_token")
      const refreshToken = url.searchParams.get("refresh_token")
      if (!accessToken || !refreshToken) throw new Error("No tokens received")
      await storage.set(TOKEN_KEY, accessToken)
      await storage.set(REFRESH_TOKEN_KEY, refreshToken)
      setIsAuthenticated(true)
      await queryClient.invalidateQueries()
      chrome.runtime.sendMessage({ type: "SYNC_REMINDERS" }).catch(() => {})
      navigate("/")
    } catch (err: any) {
      setOauthError(err?.message ?? "Google sign-in failed")
    } finally {
      setIsOauthLoading(false)
    }
  }

  return (
    <>
      {oauthError && (
        <div className="p-4 bg-brand-rose/5 border border-brand-rose/20 rounded-2xl flex items-start space-x-2 mt-4">
          <div className="w-1.5 h-1.5 rounded-full bg-brand-rose mt-1 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-brand-rose text-xs font-bold uppercase tracking-tight">{oauthError}</p>
          </div>
        </div>
      )}
      <WideButton
        onClick={handleGoogleLogin}
        size="lg"
        variant="secondary"
        loading={isOauthLoading}
        className="mt-4"
        label="Continue with Google"
        icon={<Icons.Google className="w-5 h-5" />}
        iconPosition="float"
      />
    </>
  )
}
