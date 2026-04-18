import { useQuery } from '@tanstack/react-query';
import { Users, Target, MessageSquare, Bot } from 'lucide-react';
import { StatCard } from '@/components/shared/stat-card';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import {
  listUsersUsersGetOptions,
  listOpportunitiesOpportunitiesGetOptions,
  listConversationsConversationsGetOptions,
  listAgentRunsAgentRunsGetOptions,
} from '@/config/api/@tanstack/react-query.gen';

const countQuery = { query: { limit: 1, offset: 0 } };

export default function DashboardPage() {
  const usersQuery = useQuery({
    ...listUsersUsersGetOptions(countQuery),
  });

  const opportunitiesQuery = useQuery({
    ...listOpportunitiesOpportunitiesGetOptions(countQuery),
  });

  const conversationsQuery = useQuery({
    ...listConversationsConversationsGetOptions(countQuery),
  });

  const agentRunsQuery = useQuery({
    ...listAgentRunsAgentRunsGetOptions(countQuery),
  });

  const isLoading =
    usersQuery.isLoading ||
    opportunitiesQuery.isLoading ||
    conversationsQuery.isLoading ||
    agentRunsQuery.isLoading;

  const error =
    usersQuery.error ||
    opportunitiesQuery.error ||
    conversationsQuery.error ||
    agentRunsQuery.error;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <LoadingState message="Loading dashboard..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <ErrorState
          title="dashboard stats"
          error={error}
          onRetry={() => {
            usersQuery.refetch();
            opportunitiesQuery.refetch();
            conversationsQuery.refetch();
            agentRunsQuery.refetch();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Dashboard</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={usersQuery.data?.total ?? 0}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          title="Total Opportunities"
          value={opportunitiesQuery.data?.total ?? 0}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          title="Total Conversations"
          value={conversationsQuery.data?.total ?? 0}
          icon={<MessageSquare className="h-4 w-4" />}
        />
        <StatCard
          title="Total Agent Runs"
          value={agentRunsQuery.data?.total ?? 0}
          icon={<Bot className="h-4 w-4" />}
        />
      </div>
    </div>
  );
}
