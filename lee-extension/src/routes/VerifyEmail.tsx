import { useState, useRef, type KeyboardEvent, type ClipboardEvent } from "react"
import { useAuthContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { Button, Icons, WideButton } from "~Shared/UI"
import { useEffect } from "react"

const DIGIT_COUNT = 6

export const VerifyEmail = () => {
  const { navigate, goBack } = useRouting()
  const { verifyEmail, resendVerification } = useAuthContext()
  const [digits, setDigits] = useState<string[]>(Array(DIGIT_COUNT).fill(""))
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendDisabled, setResendDisabled] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    inputRefs.current[0]?.focus()
  }, [])

  useEffect(() => {
    if (resendTimer <= 0) return
    const id = setInterval(() => setResendTimer((t) => t - 1), 1000)
    return () => clearInterval(id)
  }, [resendTimer])

  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d?$/.test(value)) return
    const newDigits = [...digits]
    newDigits[index] = value
    setDigits(newDigits)
    setError(null)

    if (value && index < DIGIT_COUNT - 1) {
      inputRefs.current[index + 1]?.focus()
    }

    if (value && index === DIGIT_COUNT - 1) {
      const code = [...newDigits.slice(0, index), value].join("")
      submitCode(code)
    }
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, DIGIT_COUNT)
    if (!pasted) return
    e.preventDefault()
    const newDigits = [...digits]
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i]
    }
    setDigits(newDigits)
    setError(null)

    if (pasted.length === DIGIT_COUNT) {
      submitCode(pasted)
    } else {
      const nextIndex = Math.min(pasted.length, DIGIT_COUNT - 1)
      inputRefs.current[nextIndex]?.focus()
    }
  }

  const submitCode = async (code: string) => {
    setIsLoading(true)
    setError(null)
    try {
      await verifyEmail(code)
      navigate("/")
    } catch (err: any) {
      setError(err?.response?.data?.detail ?? err?.message ?? "Verification failed")
      setDigits(Array(DIGIT_COUNT).fill(""))
      inputRefs.current[0]?.focus()
    } finally {
      setIsLoading(false)
    }
  }

  const handleResend = async () => {
    setResendDisabled(true)
    setResendTimer(30)
    try {
      await resendVerification()
    } catch {
      setError("Failed to resend code")
    } finally {
      setResendDisabled(false)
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
          <div className="mb-8 text-center">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Verify Your Email</h2>
            <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-1">
              Enter the 6-digit code sent to your email
            </p>
          </div>

          <div className="flex justify-center gap-2 mb-8">
            {digits.map((digit, i) => (
              <input
                key={i}
                ref={(el) => { inputRefs.current[i] = el }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={i === 0 ? handlePaste : undefined}
                disabled={isLoading}
                className={`
                  w-11 h-12 text-center text-lg font-bold rounded-xl border
                  transition-all duration-200
                  ${error ? "border-brand-rose/50 bg-brand-rose/5" : "border-gray-100 bg-brand-gray-light"}
                  focus:bg-white focus:ring-4 focus:ring-brand-indigo/10 focus:outline-none
                  disabled:opacity-50
                  text-slate-900
                `}
                autoFocus={i === 0}
              />
            ))}
          </div>

          {error && (
            <div className="mb-6 p-4 bg-brand-rose/5 border border-brand-rose/20 rounded-2xl flex items-start space-x-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-rose mt-1 flex-shrink-0" />
              <p className="text-brand-rose text-xs font-bold uppercase tracking-tight">{error}</p>
            </div>
          )}

          <div className="text-center">
            <button
              onClick={handleResend}
              disabled={resendTimer > 0}
              className="text-micro font-bold uppercase tracking-tight text-brand-gray hover:text-brand-indigo transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resendTimer > 0 ? `Resend code in ${resendTimer}s` : "Resend code"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default VerifyEmail
