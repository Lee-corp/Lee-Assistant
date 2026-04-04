import {
  FilterBar,
  OpportunitiesHeader,
  OpportunitiesList,
  SearchSection,
  SyncErrorBanner
} from "./subComponents"

export const Opportunities = () => {
  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4 relative z-30">
        <OpportunitiesHeader />
        <div className="flex items-center gap-2">
          <SearchSection />
          <FilterBar />
        </div>
      </div>
      <SyncErrorBanner />
      <OpportunitiesList />
    </div>
  )
}