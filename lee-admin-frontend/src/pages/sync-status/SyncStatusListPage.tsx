import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listSyncStatusesSyncStatusGetOptions } from '@/config/api/@tanstack/react-query.gen';
import { usePagination } from '@/hooks/use-pagination';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { PageHeader } from '@/components/shared/page-header';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleString();
}

function truncateId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) + '...' : id;
}

export default function SyncStatusListPage() {
  const navigate = useNavigate();
  const { offset, limit, setOffset, reset } = usePagination();

  const [userId, setUserId] = useState('');
  const [status, setStatus] = useState('all');

  const debouncedUserId = useDebouncedValue(userId);

  const { data, isLoading, error, refetch } = useQuery({
    ...listSyncStatusesSyncStatusGetOptions({
      query: {
        limit,
        offset,
        user_id: debouncedUserId || undefined,
        status: status === 'all' ? undefined : status,
      },
    }),
  });

  const handleUserIdChange = (value: string) => {
    setUserId(value);
    reset();
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    reset();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Sync Status" />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={userId}
          onChange={handleUserIdChange}
          placeholder="Filter by user ID..."
        />
        <Select value={status} onValueChange={handleStatusChange}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="syncing">Syncing</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && <LoadingState message="Loading sync statuses..." />}

      {error && (
        <ErrorState title="sync statuses" error={error} onRetry={() => refetch()} />
      )}

      {data && data.data.length === 0 && (
        <EmptyState message="No sync statuses found" />
      )}

      {data && data.data.length > 0 && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>User ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Batches</TableHead>
                <TableHead>Started At</TableHead>
                <TableHead>Completed At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((sync) => (
                <TableRow
                  key={sync.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/system/sync-status/${sync.id}`)}
                >
                  <TableCell className="font-mono text-xs">
                    {truncateId(sync.id)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {truncateId(sync.user_id)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={sync.status} />
                  </TableCell>
                  <TableCell>
                    {sync.saved_records} / {sync.total_records}
                  </TableCell>
                  <TableCell>
                    {sync.current_batch} / {sync.total_batches}
                  </TableCell>
                  <TableCell>{formatDate(sync.started_at)}</TableCell>
                  <TableCell>{formatDate(sync.completed_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Pagination
            offset={offset}
            limit={limit}
            total={data.total}
            onOffsetChange={setOffset}
          />
        </>
      )}
    </div>
  );
}
