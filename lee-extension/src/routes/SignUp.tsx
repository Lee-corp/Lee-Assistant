import { useForm } from "react-hook-form"
import { useAuthContext } from "~Shared/Context";
import { useEffect, useState } from "react";
import { useRouting } from "~Shared/Context/RoutingContext";
import { STATIC_BASE_URL } from "~Shared/Api";
import { Button, Icons, WideButton, Input, Checkbox } from "~Shared/UI"

export const SignUp = () => {
  const { navigate, goBack } = useRouting()
  const { register: signUp, isLoading, authError } = useAuthContext();
  const { register, handleSubmit, formState: { errors }, watch, setError, clearErrors, trigger } = useForm({
    mode: "onChange",
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      organizationWebsite: "",
      password: "",
      confirmPassword: "",
      acceptPrivacy: false
    },
  })
  const [currentStep, setCurrentStep] = useState(1)
  const [passwordFocus, setPasswordFocus] = useState(false)
  const password = watch("password")
  const email = watch("email")

  const handleSignUp = async (data: { firstName: string, lastName: string, email: string, organizationWebsite?: string, password: string, confirmPassword: string }) => {
    if (data.password !== data.confirmPassword) {
      setError("confirmPassword", {
        type: "manual",
        message: "Passwords do not match"
      })
      return
    }

    const { confirmPassword, ...signUpData } = data
    try {
      const result = await signUp({...signUpData});
      navigate(result.requires_verification ? "/verify-email" : "/");
    } catch {
      // error handled reactively via authError
    }
  }

  const passwordValidation = {
    required: "Password is required",
    minLength: {
      value: 8,
      message: "Password must be at least 8 characters"
    },
    validate: {
      hasUpperCase: (value: string) =>
        /[A-Z]/.test(value) || "Password must contain at least one uppercase letter",
      hasLowerCase: (value: string) =>
        /[a-z]/.test(value) || "Password must contain at least one lowercase letter",
      hasNumber: (value: string) =>
        /[0-9]/.test(value) || "Password must contain at least one number"
    }
  }

  const getPasswordStrength = () => {
    if (!password) return { text: "", color: "" }
    const checks = [
      password.length >= 8,
      /[A-Z]/.test(password),
      /[a-z]/.test(password),
      /[0-9]/.test(password)
    ]
    const passed = checks.filter(Boolean).length

    if (passed === 4) return { text: "Strong", color: "text-brand-emerald" }
    if (passed === 3) return { text: "Good", color: "text-amber-500" }
    if (passed === 2) return { text: "Fair", color: "text-orange-500" }
    return { text: "Weak", color: "text-brand-rose" }
  }

  const handleGoBack = () => {
    if (currentStep === 2) {
      setCurrentStep(1)
    } else {
      goBack()
    }
  }

  const handleNextStep = async () => {
    const isValid = await trigger(["firstName", "lastName", "email", "organizationWebsite"])
    if (isValid) {
      setCurrentStep(2)
    }
  }

  useEffect(() => {
    if (authError?.message?.toLowerCase().includes('email already in use')) {
      setError("email", {
        type: "manual",
        message: "Email already taken. Please choose another."
      })
      setCurrentStep(1)
    }
  }, [authError, setError])

  useEffect(() => {
    // TODO: good question
    if (errors.email?.type === "manual") {
      clearErrors("email")
    }
  }, [email, clearErrors])

  return (
    <div className="flex flex-col p-6 h-full bg-gray-50/50">
      <div className="w-full mb-6 flex items-center justify-between">
        <Button
          variant="secondary"
          onClick={handleGoBack}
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
          <div className="mb-6 text-center">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Create Account</h2>
            <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-1">Join Lee Assistant</p>
          </div>

          {/* Step indicator */}
          <div className="flex items-center justify-center mb-10">
            <div className="flex items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${currentStep >= 1 ? 'bg-brand-indigo text-white shadow-lg shadow-indigo-100' : 'bg-brand-gray-light text-brand-gray border border-gray-100'}`}>
                1
              </div>
              <div className={`w-12 h-1 mx-2 rounded-full transition-all duration-500 ${currentStep >= 2 ? 'bg-brand-indigo' : 'bg-gray-100'}`}></div>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${currentStep >= 2 ? 'bg-brand-indigo text-white shadow-lg shadow-indigo-100' : 'bg-brand-gray-light text-brand-gray border border-gray-100'}`}>
                2
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit(handleSignUp)} className="space-y-6">
            {currentStep === 1 && (
              <div className="space-y-4">
                <Input
                  label="Personal Information"
                  id="firstName"
                  type="text"
                  {...register("firstName", {
                    required: "First name is required",
                    minLength: { value: 2, message: "Min 2 characters" }
                  })}
                  disabled={isLoading}
                  placeholder="First name"
                  error={errors.firstName?.message}
                />

                <Input
                  id="lastName"
                  type="text"
                  {...register("lastName", {
                    required: "Last name is required",
                    minLength: { value: 2, message: "Min 2 characters" }
                  })}
                  disabled={isLoading}
                  placeholder="Last name"
                  error={errors.lastName?.message}
                />

                {/* <Input
                  id="username"
                  type="text"
                  {...register("username", {
                    required: "Username is required",
                    minLength: { value: 3, message: "Min 3 characters" },
                    pattern: {
                      value: /^[a-zA-Z0-9_-]+$/,
                      message: "Letters, numbers, _, - only"
                    }
                  })}
                  disabled={isLoading}
                  placeholder="Username"
                  error={errors.username?.message}
                /> */}

                <Input
                  id="email"
                  type="email"
                  {...register("email", {
                    required: "Email is required",
                    pattern: {
                      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                      message: "Invalid email address"
                    }
                  })}
                  disabled={isLoading}
                  placeholder="Email"
                  error={errors.email?.message}
                />

                <Input
                  id="organizationWebsite"
                  type="url"
                  {...register("organizationWebsite")}
                  disabled={isLoading}
                  placeholder="Website (optional)"
                  error={errors.organizationWebsite?.message}
                />

                <WideButton
                  type="button"
                  size="lg"
                  onClick={handleNextStep}
                  variant="primary"
                  label="Next Step"
                />
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-4">
                <Input
                  label="Security"
                  id="password"
                  type="password"
                  {...register("password", passwordValidation)}
                  disabled={isLoading}
                  placeholder="Create a password"
                  onFocus={() => setPasswordFocus(true)}
                  onBlur={() => setPasswordFocus(false)}
                  error={errors.password?.message}
                />

                {password && (
                  <div className="mt-2 ml-4 flex items-center space-x-2">
                    <div className="h-1 flex-1 bg-gray-100 rounded-full overflow-hidden">
                      <div className={`h-full transition-all duration-500 ${getPasswordStrength().text === 'Strong' ? 'w-full bg-brand-emerald' : getPasswordStrength().text === 'Good' ? 'w-2/3 bg-amber-500' : getPasswordStrength().text === 'Fair' ? 'w-1/3 bg-orange-500' : 'w-1/4 bg-brand-rose'}`} />
                    </div>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${getPasswordStrength().color}`}>
                      {getPasswordStrength().text}
                    </span>
                  </div>
                )}
                {(passwordFocus || errors.password) && (
                  <div className="mt-3 ml-4 space-y-1.5 py-2 px-3 bg-brand-gray-light/50 rounded-2xl border border-gray-50">
                    <p className={`text-[10px] font-bold uppercase tracking-tight flex items-center ${password && password.length >= 8 ? 'text-brand-emerald' : 'text-brand-gray'}`}>
                      <span className={`w-1 h-1 rounded-full mr-2 ${password && password.length >= 8 ? 'bg-brand-emerald' : 'bg-brand-gray'}`} />
                      8+ characters
                    </p>
                    <p className={`text-[10px] font-bold uppercase tracking-tight flex items-center ${password && /[A-Z]/.test(password) ? 'text-brand-emerald' : 'text-brand-gray'}`}>
                      <span className={`w-1 h-1 rounded-full mr-2 ${password && /[A-Z]/.test(password) ? 'bg-brand-emerald' : 'bg-brand-gray'}`} />
                      Uppercase letter
                    </p>
                    <p className={`text-[10px] font-bold uppercase tracking-tight flex items-center ${password && /[0-9]/.test(password) ? 'text-brand-emerald' : 'text-brand-gray'}`}>
                      <span className={`w-1 h-1 rounded-full mr-2 ${password && /[0-9]/.test(password) ? 'bg-brand-emerald' : 'bg-brand-gray'}`} />
                      One number
                    </p>
                  </div>
                )}

                <Input
                  id="confirmPassword"
                  type="password"
                  {...register("confirmPassword", {
                    required: "Please confirm your password",
                    validate: (value) => value === password || "Passwords do not match"
                  })}
                  disabled={isLoading}
                  placeholder="Confirm password"
                  error={errors.confirmPassword?.message}
                />

                <Checkbox
                  id="acceptPrivacy"
                  {...register("acceptPrivacy", {
                    required: "Please accept the Privacy Policy"
                  })}
                  disabled={isLoading}
                  error={errors.acceptPrivacy?.message}
                  className="px-3"
                  size="sm"
                  label={
                    <>
                      By creating an account, you accept our{" "}
                      <a
                        href={`${STATIC_BASE_URL}/privacy-policy/privacy-policy.pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-indigo hover:underline font-bold"
                      >
                        Privacy Policy
                      </a>
                    </>
                  }
                />

                <WideButton
                  type="submit"
                  disabled={isLoading}
                  loading={isLoading}
                  variant="primary"
                  className="mt-2"
                  label="Create Account"
                />
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}

export default SignUp
