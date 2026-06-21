import { useForm } from "react-hook-form"
import { useAuthContext } from "~Shared/Context"
import type { AuthenticationPayload } from "~Shared/Types"
import { useRouting } from "~Shared/Context/RoutingContext"
import { Icons, WideButton, Input } from "~Shared/UI"
import { GoogleOAuthButton } from "./Auth"

export const SignIn = () => {
  const { navigate } = useRouting();
  const { authenticate, isLoading, authError } = useAuthContext();
  const { register, handleSubmit, formState: { errors } } = useForm({
    mode: "onSubmit",
    defaultValues: {
      username: "",
      password: ""
    },
  })

  const handleSignIn = async (data: AuthenticationPayload) => {
    try {
      const result = await authenticate(data);
      navigate(result.requires_verification ? "/verify-email" : "/");
    } catch {
      // error handled reactively via authError
    }
  }

  const handleRegistration = () => {
    navigate("/register")
  }

  const handleForgotPassword = () => {
    navigate("/forgot-password")
  }

  const authErrorMessage = authError?.message ?? "Generic Error";

  return (
    <div className="flex flex-col p-6 h-full bg-gray-50/50">
      <div className="w-full mb-8 flex flex-col items-center justify-center space-y-3 mt-4">
        <Icons.Lee className="w-14 h-14 shadow-lg ring-4 ring-white" />
        <div className="text-center">
          <span className="text-2xl font-extrabold text-slate-900 tracking-tight block">Lee Assistant</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-sm bg-white/70 backdrop-blur-md border border-gray-100 rounded-2xl shadow-xl p-8 mb-auto pb-10">
          <div className="mb-8 text-center">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Welcome Back</h2>
            <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-1">Sign in to your account</p>
          </div>

          <form onSubmit={handleSubmit(handleSignIn)} className="space-y-5">
            <Input
              id="username"
              type="text"
              {...register("username", { required: "Username or email is required" })}
              disabled={isLoading}
              placeholder="Username or email"
              error={errors.username?.message}
            />

            <Input
              id="password"
              type="password"
              {...register("password", { required: "Password is required" })}
              disabled={isLoading}
              placeholder="Password"
              error={errors.password?.message}
            />

            <div className="flex justify-end -mt-2">
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-micro font-bold uppercase tracking-tight text-brand-gray hover:text-brand-indigo transition-colors"
              >
                Forgot Password?
              </button>
            </div>

            {authError && (
              <div className="p-4 bg-brand-rose/5 border border-brand-rose/20 rounded-2xl flex items-start space-x-2">
                <div className="w-1.5 h-1.5 rounded-full bg-brand-rose mt-1 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-brand-rose text-xs font-bold uppercase tracking-tight">{authErrorMessage}</p>
                </div>
              </div>
            )}

            <WideButton
              type="submit"
              size="lg"
              variant="primary"
              loading={isLoading}
              className="mt-2"
              label="Sign In"
            />
          </form>

          <GoogleOAuthButton />

          <div className="my-6 flex items-center">
            <div className="flex-1 border-t border-gray-100"></div>
            <span className="px-4 text-micro font-bold uppercase tracking-widest text-brand-gray">or</span>
            <div className="flex-1 border-t border-gray-100"></div>
          </div>

          <WideButton
            onClick={handleRegistration}
            size="lg"
            variant="secondary"
            label="Create New Account"
          />
        </div>
      </div>
    </div>
  )
}

export default SignIn
