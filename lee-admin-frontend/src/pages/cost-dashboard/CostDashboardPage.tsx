import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, Coins, MessageSquare, TrendingUp } from 'lucide-react';
import { getCostDashboardDashboardCostsGetOptions } from '@/config/api/@tanstack/react-query.gen';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const formatCost = (cost: number) => `$${cost.toFixed(4)}`;
const formatTokens = (tokens: number) => tokens.toLocaleString();

export default function CostDashboardPage() {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    ...getCostDashboardDashboardCostsGetOptions({
      query: {
        ...(dateFrom ? { date_from: new Date(dateFrom) } : {}),
        ...(dateTo ? { date_to: new Date(dateTo) } : {}),
      },
    }),
  });

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Cost Dashboard</h2>

      {/* Date filters */}
      <div className="flex items-end gap-4">
        <div className="space-y-1">
          <Label htmlFor="date-from">From</Label>
          <Input
            id="date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-44"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="date-to">To</Label>
          <Input
            id="date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-44"
          />
        </div>
      </div>

      {isLoading && <LoadingState message="Loading cost data..." />}

      {error && (
        <ErrorState title="cost dashboard" error={error} onRetry={() => refetch()} />
      )}

      {data && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Cost"
              value={formatCost(data.summary.total_cost)}
              icon={<DollarSign className="h-4 w-4" />}
            />
            <StatCard
              title="Total Tokens"
              value={formatTokens(data.summary.total_tokens)}
              subtitle={`In: ${formatTokens(data.summary.total_input_tokens)} / Out: ${formatTokens(data.summary.total_output_tokens)}`}
              icon={<Coins className="h-4 w-4" />}
            />
            <StatCard
              title="Conversations"
              value={data.summary.total_conversations}
              subtitle={`${data.summary.total_agent_runs} agent runs`}
              icon={<MessageSquare className="h-4 w-4" />}
            />
            <StatCard
              title="Avg Cost / Conversation"
              value={formatCost(data.summary.avg_cost_per_conversation)}
              icon={<TrendingUp className="h-4 w-4" />}
            />
          </div>

          {/* Cost by Model */}
          <Card>
            <CardHeader>
              <CardTitle>Cost by Model</CardTitle>
            </CardHeader>
            <CardContent>
              {data.by_model.length === 0 ? (
                <EmptyState message="No model data available" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Model</TableHead>
                      <TableHead className="text-right">Cost</TableHead>
                      <TableHead className="text-right">Tokens</TableHead>
                      <TableHead className="text-right">Runs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.by_model.map((row) => (
                      <TableRow key={row.model_name}>
                        <TableCell className="font-medium">{row.model_name}</TableCell>
                        <TableCell className="text-right">{formatCost(row.total_cost)}</TableCell>
                        <TableCell className="text-right">{formatTokens(row.total_tokens)}</TableCell>
                        <TableCell className="text-right">{row.agent_run_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Top Users */}
          <Card>
            <CardHeader>
              <CardTitle>Top Users</CardTitle>
            </CardHeader>
            <CardContent>
              {data.top_users.length === 0 ? (
                <EmptyState message="No user data available" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead className="text-right">Cost</TableHead>
                      <TableHead className="text-right">Tokens</TableHead>
                      <TableHead className="text-right">Conversations</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.top_users.map((row) => (
                      <TableRow key={row.user_id}>
                        <TableCell className="font-medium">{row.user_name}</TableCell>
                        <TableCell className="text-right">{formatCost(row.total_cost)}</TableCell>
                        <TableCell className="text-right">{formatTokens(row.total_tokens)}</TableCell>
                        <TableCell className="text-right">{row.conversation_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Daily Usage */}
          <Card>
            <CardHeader>
              <CardTitle>Daily Usage</CardTitle>
            </CardHeader>
            <CardContent>
              {data.by_day.length === 0 ? (
                <EmptyState message="No daily data available" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Cost</TableHead>
                      <TableHead className="text-right">Tokens</TableHead>
                      <TableHead className="text-right">Conversations</TableHead>
                      <TableHead className="text-right">Agent Runs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.by_day.map((row) => (
                      <TableRow key={String(row.date)}>
                        <TableCell className="font-medium">
                          {new Date(row.date).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">{formatCost(row.total_cost)}</TableCell>
                        <TableCell className="text-right">{formatTokens(row.total_tokens)}</TableCell>
                        <TableCell className="text-right">{row.conversation_count}</TableCell>
                        <TableCell className="text-right">{row.agent_run_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
