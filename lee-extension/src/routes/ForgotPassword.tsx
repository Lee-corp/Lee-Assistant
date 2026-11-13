import { useState, useEffect, useRef } from "react"
import { useAuthContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { Button, Icons, WideButton, Input } from "~Shared/UI"
import { BASE_URL } from "~Shared/Api"

export const ForgotPassword = () => {
  const { goBack } = useRouting()
  const { forgotPassword } = useAuthContext()
  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [resetComplete, setResetComplete] = useState(false)
  const eventSourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    if (!sent || !email || resetComplete) return
    const baseUrl = BASE_URL?.replace(/\/+$/, "")
    if (!baseUrl) return

    const es = new EventSource(`${baseUrl}/v2/auth/reset-password/stream?email=${encodeURIComponent(email)}`)
    eventSourceRef.current = es

    es.addEventListener("password_reset", () => {
      setResetComplete(true)
      es.close()
      eventSourceRef.current = null
    })

    return () => {
      es.close()
      eventSourceRef.current = null
    }
  }, [sent, email, resetComplete])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return
    setIsLoading(true)
    setError(null)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch (err: any) {
      setError(err?.response?.data?.detail ?? err?.message ?? "Failed to send reset link")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col p-6 h-full bg-gray-50/50">
      <div className="w-full mb-6 flex items-center justify-between">
        <Button
          variant="secondary"
          onClick={goBack}
          expandOnHover
          icon={<Icons.Back className="w-4 h-4" />}
          label="Back"
          title="Go Back"
        />
        <div className="flex flex-col items-center flex-1 mr-10">
          <Icons.Lee className="w-10 h-10 shadow-md ring-2 ring-white" />
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-sm bg-white/70 backdrop-blur-md border border-gray-100 rounded-2xl shadow-xl p-8 mb-auto">
          {resetComplete ? (
            <div className="text-center">
              <div className="mb-4 flex justify-center">
                <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
                  <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mb-3">Password Changed</h2>
              <p className="text-xs font-medium text-gray-600">
                Your password has been reset successfully. You can now sign in with your new password.
              </p>
            </div>
          ) : sent ? (
            <div className="text-center">
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mb-3">Check Your Email</h2>
              <p className="text-xs font-medium text-gray-600">
                If an account with <span className="font-bold text-slate-900">{email}</span> exists, we've sent a password reset link.
              </p>
              <p className="text-xs font-medium text-gray-500 mt-2">
                The link expires in 1 hour. Check your spam folder if you don't see it.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-8 text-center">
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Reset Password</h2>
                <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-1">
                  Enter your email to receive a reset link
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  placeholder="Email address"
                  error={error ?? undefined}
                  autoFocus
                />

                <WideButton
                  type="submit"
                  size="lg"
                  variant="primary"
                  loading={isLoading}
                  disabled={!email || isLoading}
                  className="mt-2"
                  label="Send Reset Link"
                />
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default ForgotPassword
