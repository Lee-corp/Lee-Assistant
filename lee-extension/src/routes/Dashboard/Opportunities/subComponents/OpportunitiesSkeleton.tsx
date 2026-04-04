interface Props {
  count?: number
}

export const OpportunitiesSkeleton = ({ count = 10 }: Props) => {
  return (
    <div className="mx-auto flex w-full flex-wrap justify-center gap-6 sm:justify-start">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="group relative flex flex-1 min-w-[300px] flex-col justify-between overflow-hidden rounded-3xl border border-gray-100 bg-white/70 backdrop-blur-sm p-6 shadow-sm animate-pulse">
          <div className="flex flex-1 flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-xl bg-gray-200"></div>
                  <div className="h-5 w-32 rounded-full bg-gray-200"></div>
                </div>
                <div className="h-6 w-6 rounded-full bg-gray-100"></div>
              </div>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="h-6 w-20 rounded-full bg-gray-200"></div>
                  <div className="h-6 w-24 rounded-full bg-gray-100"></div>
                </div>
                <div className="space-y-1.5 mt-2">
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-12 rounded-full bg-gray-200"></div>
                    <div className="h-4 w-32 rounded-full bg-gray-100"></div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-12 rounded-full bg-gray-200"></div>
                    <div className="h-4 w-20 rounded-full bg-gray-100"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="absolute bottom-4 right-4 h-6 w-10 bg-purple-100/50 rounded-full"></div>
        </div>
      ))}
    </div>
  )
}
