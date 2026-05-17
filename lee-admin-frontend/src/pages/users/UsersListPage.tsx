import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { usePagination } from '@/hooks/use-pagination';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { listAccountsAccountsGetOptions } from '@/config/api/@tanstack/react-query.gen';
import type { AdminAccountRead } from '@/config/api/types.gen';

export default function UsersListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const { offset, limit, setOffset, reset } = usePagination(20);

  const { data, isLoading, error, refetch } = useQuery({
    ...listAccountsAccountsGetOptions({
      query: {
        limit,
        offset,
        search: debouncedSearch || undefined,
      },
    }),
    placeholderData: (prev) => prev,
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    reset();
  };

  const handleRowClick = (account: AdminAccountRead) => {
    navigate(`/data/users/${account.id}`);
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatCost = (cost: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 4,
    }).format(cost);

  return (
    <div className="space-y-6">
      <PageHeader title="Users">
        <Button asChild>
          <Link to="/data/users/new">
            <Plus className="h-4 w-4 mr-2" />
            New User
          </Link>
        </Button>
      </PageHeader>

      <div className="flex items-center gap-4">
        <SearchInput
          value={search}
          onChange={handleSearchChange}
          placeholder="Search by username..."
        />
      </div>

      {isLoading ? (
        <LoadingState message="Loading users..." />
      ) : error ? (
        <ErrorState title="users" error={error} onRetry={refetch} />
      ) : !data?.data.length ? (
        <EmptyState message={search ? 'No users match your search' : 'No users found'} />
      ) : (
        <>
          <Card className="rounded-3xl overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Organization Website</TableHead>
                  <TableHead className="text-right">Conversations</TableHead>
                  <TableHead className="text-right">Total Cost</TableHead>
                  <TableHead>Created At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((account) => (
                  <TableRow
                    key={account.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => handleRowClick(account)}
                  >
                    <TableCell className="font-medium">{account.username}</TableCell>
                    <TableCell className="capitalize">{account.role}</TableCell>
                    <TableCell>
                      {account.user
                        ? `${account.user.first_name ?? ''} ${account.user.last_name ?? ''}`.trim() || '-'
                        : '-'}
                    </TableCell>
                    <TableCell>
                      {account.user?.organization_website ?? '-'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {account.user?.conversation_count ?? 0}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCost(account.user?.total_cost ?? 0)}
                    </TableCell>
                    <TableCell>{formatDate(account.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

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
