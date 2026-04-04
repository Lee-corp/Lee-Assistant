import { useOpportunitiesContext } from "~Shared/Context"
import { Input, Icons } from "~Shared/UI"

export const SearchSection = () => {
  const { searchQuery, setSearchQuery, resetSearchQuery } =
    useOpportunitiesContext()

  return (
    <div className="flex-1">
      <Input
        type="text"
        placeholder="Search opportunities..."
        value={searchQuery ?? ""}
        onChange={(e) => setSearchQuery(e.target.value)}
        leftIcon={
          <svg
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        }
        rightElement={
          searchQuery ? (
            <button
              onClick={resetSearchQuery}
              className="text-brand-gray hover:text-gray-600 transition-colors duration-200">
              <Icons.Clear className="h-4 w-4" />
            </button>
          ) : undefined
        }
      />
    </div>
  )
}
