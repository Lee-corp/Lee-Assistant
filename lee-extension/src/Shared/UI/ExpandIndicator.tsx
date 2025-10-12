export const ExpandIndicator = () => (
  <div
    className="pointer-events absolute top-1/2 z-10 flex h-full bg-gray-100 -translate-y-1/2 items-center gap-[1px] px-0.5"
    aria-hidden="true"
  >
      <div className="h-4 w-[1px] rounded-full bg-neutral-300"></div>
      <div className="h-4 w-[1px] rounded-full bg-neutral-300"></div>
  </div>
)