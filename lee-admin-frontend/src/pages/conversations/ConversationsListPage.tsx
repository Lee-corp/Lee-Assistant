import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listConversationsConversationsGetOptions } from '@/config/api/@tanstack/react-query.gen';
import { usePagination } from '@/hooks/use-pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { Pagination } from '@/components/shared/pagination';
import { Badge } from '@/components/ui/badge';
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

const MODEL_OPTIONS = ['all', 'gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o4-mini', 'gpt-6-luna'] as const;

export default function ConversationsListPage() {
  const navigate = useNavigate();
  const { offset, limit, setOffset, reset } = usePagination(20);
  const [modelFilter, setModelFilter] = useState('all');

  const { data, isLoading, error, refetch } = useQuery({
    ...listConversationsConversationsGetOptions({
      query: {
        limit,
        offset,
        ...(modelFilter !== 'all' ? { model: modelFilter } : {}),
      },
    }),
    placeholderData: keepPreviousData,
  });

  const handleModelChange = (value: string) => {
    setModelFilter(value);
    reset();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Conversations</h2>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <Select value={modelFilter} onValueChange={handleModelChange}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter by model" />
          </SelectTrigger>
          <SelectContent>
            {MODEL_OPTIONS.map((model) => (
              <SelectItem key={model} value={model}>
                {model === 'all' ? 'All Models' : model}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading && <LoadingState message="Loading conversations..." />}

      {error && (
        <ErrorState title="conversations" error={error} onRetry={() => refetch()} />
      )}

      {data && (
        <>
          {data.data.length === 0 ? (
            <EmptyState message="No conversations found" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead className="text-right">Messages</TableHead>
                  <TableHead>Last Message</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((conversation) => (
                  <TableRow
                    key={conversation.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/ai/conversations/${conversation.id}`)}
                  >
                    <TableCell className="font-mono text-xs">
                      {conversation.id.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{conversation.model}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {conversation.message_count ?? 0}
                    </TableCell>
                    <TableCell>
                      {conversation.last_message_timestamp
                        ? new Date(conversation.last_message_timestamp).toLocaleString()
                        : '-'}
                    </TableCell>
                    <TableCell>
                      {new Date(conversation.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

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
