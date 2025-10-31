import { useForm } from "react-hook-form"
import { useAuthContext } from "~Shared/Context"
import type { AuthenticationPayload } from "~Shared/Types"
import { useEffect } from "react"
import { useRouting } from "~Shared/Context/RoutingContext"

export const SignIn = () => {
  const {navigate} = useRouting();
  const { authenticate, isLoading, isAuthenticated, authError } = useAuthContext();
  const { register, handleSubmit, formState: { errors } } = useForm({
    mode: "onSubmit",
    defaultValues: {
      username: "",
      password: ""
    },
  })

  const handleSignIn = async (data: AuthenticationPayload) => {
    authenticate(data);
  }

  const handleRegistration = () => {
    navigate("/register")
  } 

  useEffect(() => {
    if(isAuthenticated && !isLoading) {
      navigate("/");
    }
  }, [isAuthenticated, isLoading, navigate]);

  useEffect(() => {
    if(authError) {
      alert("Authentication Error: " + authError.toString());
    }
  }, [authError]);

  const authErrorMessage = authError?.toString() ?? "Generic Error" ;

  return (
    <div className="flex flex-col p-6 h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full mb-8 flex items-center justify-center">
        <img src={require('/assets/icon.png')} alt="icon" className="w-10 h-10 rounded-full shadow-md" />
        <span className="ml-3 text-2xl font-semibold text-gray-800">Lee</span>
      </div>
      
      <div className="flex-1 flex items-center justify-center ">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 mb-auto mt-28">
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-8">Welcome !</h2>
          
          <form onSubmit={handleSubmit(handleSignIn)} className="space-y-6">
            <div className="relative">
              <input
                id="username"
                type="text"
                {...register("username", { required: "This field is required" })}
                disabled={isLoading}
                placeholder="Enter your username"
                className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
              />
              {errors.username?.type === "required" && (
                <p className="mt-2 text-sm text-red-500 ml-4">{errors.username.message}</p>
              )}
            </div>

            <div className="relative">
              <input
                id="password"
                type="password"
                {...register("password", { required: "This field is required" })}
                disabled={isLoading}
                placeholder="Enter your password"
                className="w-full px-6 py-4 bg-gray-100 rounded-full border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
              />
              {errors.password?.type === "required" && (
                <p className="mt-2 text-sm text-red-500 ml-4">{errors.password.message}</p>
              )}
            </div>

            {authError && (
              <div className="p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl">
                <p className="text-red-700 text-sm">{authErrorMessage}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 disabled:opacity-50 disabled:cursor-not-allowed transform transition-all duration-200 hover:scale-105 shadow-lg"
            >
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                  Signing In...
                </div>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <div className="my-8 flex items-center">
            <div className="flex-1 border-t border-gray-200"></div>
            <span className="px-4 text-sm text-gray-500">or</span>
            <div className="flex-1 border-t border-gray-200"></div>
          </div>

          <button
            onClick={handleRegistration}
            className="w-full py-4 bg-gray-100 text-gray-700 font-semibold rounded-full hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 hover:scale-105"
          >
            Create New Account
          </button>
        </div>
      </div>
    </div>
  )
}

export default SignIn
