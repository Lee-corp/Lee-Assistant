import { useForm } from "react-hook-form"
import { useAuthContext } from "~Shared/Context";
import { useEffect, useState } from "react";
import { useRouting } from "~Shared/Context/RoutingContext";
import { STATIC_BASE_URL } from "~Shared/Api";

export const SignUp = () => {
  const {navigate, goBack} = useRouting()
  const { register: signUp, isLoading, isAuthenticated, authError } = useAuthContext();
  const { register, handleSubmit, formState: { errors }, watch, setError, clearErrors, trigger } = useForm({
    mode: "onChange",
    defaultValues: {
      firstName: "",
      lastName: "",
      username: "",
      organizationWebsite: "",
      password: "",
      confirmPassword: "",
      acceptPrivacy: false
    },
  })
  const [currentStep, setCurrentStep] = useState(1)
  const [passwordFocus, setPasswordFocus] = useState(false)
  const password = watch("password")
  const username = watch("username")

  const handleSignUp = (data: {firstName: string, lastName: string, username: string, organizationWebsite?: string, password: string, confirmPassword: string}) => {
    if (data.password !== data.confirmPassword) {
      setError("confirmPassword", {
        type: "manual",
        message: "Passwords do not match"
      })
      return
    }

    const { confirmPassword, ...signUpData } = data
    signUp(signUpData)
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
    
    if (passed === 4) return { text: "Strong", color: "text-green-500" }
    if (passed === 3) return { text: "Good", color: "text-yellow-500" }
    if (passed === 2) return { text: "Fair", color: "text-orange-500" }
    return { text: "Weak", color: "text-red-500" }
  }

  const handleGoBack = () => {
    if (currentStep === 2) {
      setCurrentStep(1)
    } else {
      goBack()
    }
  }

  const handleNextStep = async () => {
    // Validate step 1 fields before proceeding
    const isValid = await trigger(["firstName", "lastName", "username", "organizationWebsite"])
    if (isValid) {
      setCurrentStep(2)
    }
  }

  useEffect(() => {
    if(isAuthenticated) {
      navigate("/");
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (authError?.message?.toLowerCase().includes('username already exists')) {
      setError("username", {
        type: "manual",
        message: "Username already taken. Please choose another."
      })
      setCurrentStep(1) // Go back to step 1 to show the error
    }
  }, [authError, setError])

  // Clear username error when user types
  useEffect(() => {
    if (errors.username?.type === "manual") {
      clearErrors("username")
    }
  }, [username, clearErrors])

  return (
    <div className="flex flex-col p-6 h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full mb-6 flex items-center justify-between">
        <button
          onClick={handleGoBack}
          className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors duration-200"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="w-full mb-8 flex items-center justify-center">
        <img src={require('/assets/icon.png')} alt="icon" className="w-10 h-10 rounded-full shadow-md" />
        <span className="ml-3 text-2xl font-semibold text-gray-800">Lee</span>
      </div>
      </div>
      
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 mb-auto">
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-8">Create an account</h2>

          {/* Step indicator */}
          <div className="flex items-center justify-center mb-8">
            <div className="flex items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 1 ? 'bg-indigo-600 text-white' : 'bg-gray-300 text-gray-600'}`}>
                1
              </div>
              <div className={`w-16 h-1 ${currentStep >= 2 ? 'bg-indigo-600' : 'bg-gray-300'}`}></div>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 2 ? 'bg-indigo-600 text-white' : 'bg-gray-300 text-gray-600'}`}>
                2
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit(handleSignUp)} className="space-y-6">
            {currentStep === 1 && (
              /* Section 1: User Information */
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Personal Information</h3>

                <div className="relative">
                  <input
                    id="firstName"
                    type="text"
                    {...register("firstName", {
                      required: "First name is required",
                      minLength: {
                        value: 2,
                        message: "First name must be at least 2 characters"
                      }
                    })}
                    disabled={isLoading}
                    placeholder="First name"
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {errors.firstName && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.firstName.message}</p>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="lastName"
                    type="text"
                    {...register("lastName", {
                      required: "Last name is required",
                      minLength: {
                        value: 2,
                        message: "Last name must be at least 2 characters"
                      }
                    })}
                    disabled={isLoading}
                    placeholder="Last name"
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {errors.lastName && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.lastName.message}</p>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="username"
                    type="text"
                    {...register("username", {
                      required: "Username is required",
                      minLength: {
                        value: 3,
                        message: "Username must be at least 3 characters"
                      },
                      pattern: {
                        value: /^[a-zA-Z0-9_-]+$/,
                        message: "Username can only contain letters, numbers, hyphens and underscores"
                      }
                    })}
                    disabled={isLoading}
                    placeholder="Choose a username"
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {errors.username && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.username.message}</p>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="organizationWebsite"
                    type="url"
                    {...register("organizationWebsite")}
                    disabled={isLoading}
                    placeholder="Organization website (optional)"
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {errors.organizationWebsite && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.organizationWebsite.message}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextStep}
                  className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transform transition-all duration-200 hover:scale-105 shadow-lg"
                >
                  Next
                </button>
              </div>
            )}

            {currentStep === 2 && (
              /* Section 2: Password */
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Security</h3>

                <div className="relative">
                  <input
                    id="password"
                    type="password"
                    {...register("password", passwordValidation)}
                    disabled={isLoading}
                    placeholder="Create a password"
                    onFocus={() => setPasswordFocus(true)}
                    onBlur={() => setPasswordFocus(false)}
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {password && (
                    <div className="mt-2 ml-4 text-sm font-medium">
                      <span className={getPasswordStrength().color}>
                        {getPasswordStrength().text}
                      </span>
                    </div>
                  )}
                  {(passwordFocus || errors.password) && (
                    <div className="mt-2 ml-4 space-y-1">
                      <p className={`text-xs ${password && password.length >= 8 ? 'text-green-500' : 'text-gray-400'}`}>
                        ✓ At least 8 characters
                      </p>
                      <p className={`text-xs ${password && /[A-Z]/.test(password) ? 'text-green-500' : 'text-gray-400'}`}>
                        ✓ One uppercase letter
                      </p>
                      <p className={`text-xs ${password && /[a-z]/.test(password) ? 'text-green-500' : 'text-gray-400'}`}>
                        ✓ One lowercase letter
                      </p>
                      <p className={`text-xs ${password && /[0-9]/.test(password) ? 'text-green-500' : 'text-gray-400'}`}>
                        ✓ One number
                      </p>
                    </div>
                  )}
                  {errors.password && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.password.message}</p>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="confirmPassword"
                    type="password"
                    {...register("confirmPassword", {
                      required: "Please confirm your password",
                      validate: (value) => value === password || "Passwords do not match"
                    })}
                    disabled={isLoading}
                    placeholder="Confirm your password"
                    className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
                  />
                  {errors.confirmPassword && (
                    <p className="mt-2 text-sm text-red-500 ml-4">{errors.confirmPassword.message}</p>
                  )}
                </div>

                <div className="flex items-start space-x-2 px-2">
                  <input
                    type="checkbox"
                    id="acceptPrivacy"
                    {...register("acceptPrivacy", {
                      required: "You must accept the privacy policy to continue"
                    })}
                    disabled={isLoading}
                    className="mt-1 w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
                  />
                  <label htmlFor="acceptPrivacy" className="text-sm text-gray-600">
                    By creating an account, you accept our{" "}
                    <a
                      href={`${STATIC_BASE_URL}/privacy-policy/privacy-policy.pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 hover:text-indigo-800 underline"
                    >
                      Privacy Policy
                    </a>
                  </label>
                </div>
                {errors.acceptPrivacy && (
                  <p className="text-sm text-red-500 ml-4">{errors.acceptPrivacy.message}</p>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 disabled:opacity-50 disabled:cursor-not-allowed transform transition-all duration-200 hover:scale-105 shadow-lg"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                      Creating Account...
                    </div>
                  ) : (
                    "Create Account"
                  )}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}

export default SignUp
