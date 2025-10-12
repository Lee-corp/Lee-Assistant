type NewTabButtonProps = {
  path: string
}

export const NewTabButton = ({ path }: NewTabButtonProps) => {
  const handleOpenInNewTab = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL(path) })
    window.close()
  }

  return (
    <button
      type="button"
      onClick={handleOpenInNewTab}
      className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-tl-lg border border-gray-200 bg-white/90 text-gray-600 shadow-lg transition-colors hover:bg-white hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      aria-label="Open in new tab"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={1.5}
        stroke="currentColor"
        className="h-4 w-4"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
        />
      </svg>
    </button>
  )
}