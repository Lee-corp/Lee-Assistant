import { useEffect, useRef } from "react"

import { useOpportunitiesContext, useRouting, useSync } from "~Shared/Context"

import { EmptyState } from "./EmptyState"
import { OpportunitiesSkeleton } from "./OpportunitiesSkeleton"
import { OpportunityCard } from "./OpportunityCard"
import type { Opportunity } from "~Shared/Types"

export const OpportunitiesList = () => {
  const { navigate } = useRouting()
  const {
    opportunities,
    isInitialLoading,
    isFetchingNextPage,
    hasMore,
    fetchNextPage,
    scrollPosition,
    setScrollPosition
  } = useOpportunitiesContext()

  const observerTarget = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current && scrollPosition > 0) {
      scrollRef.current.scrollTop = scrollPosition
    }
  }, [])

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollPosition(e.currentTarget.scrollTop)
  }

  useEffect(() => {
    if (
      !observerTarget.current ||
      !hasMore ||
      isFetchingNextPage ||
      isInitialLoading
    ) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          fetchNextPage()
        }
      },
      { threshold: 0.1 }
    )

    const currentTarget = observerTarget.current
    if (currentTarget) {
      observer.observe(currentTarget)
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget)
      }
    }
  }, [fetchNextPage, hasMore, isFetchingNextPage, isInitialLoading])

  const handleNavigateToOpportunityChat = (opportunity: Opportunity) => {
    navigate("/chat", { state: { opportunity } })
  }

  if (isInitialLoading) {
    return (
      <div className="flex-1 p-6 overflow-y-auto">
        <OpportunitiesSkeleton count={10} />
      </div>
    )
  }

  if (!opportunities || opportunities.length === 0) {
    return <EmptyState />
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex-1 p-6 overflow-y-auto"
    >
      <div className="mx-auto flex w-full flex-wrap justify-center gap-6 sm:justify-start">
        {opportunities.map((opportunity) => (
          <OpportunityCard
            key={opportunity.id}
            opportunity={opportunity}
            onNavigate={handleNavigateToOpportunityChat}
          />
        ))}

        <div ref={observerTarget} className="w-full">
          {isFetchingNextPage && <OpportunitiesSkeleton count={4} />}
        </div>
      </div>
    </div>
  )
}
