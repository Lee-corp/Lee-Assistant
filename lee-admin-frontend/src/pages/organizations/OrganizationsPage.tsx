import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { usePagination } from '@/hooks/use-pagination';
import { listOrganizationsOrganizationsGetOptions } from '@/config/api/@tanstack/react-query.gen';
import type { AdminOrganizationUserRead } from '@/config/api/types.gen';

function fullName(user: AdminOrganizationUserRead): string {
  return `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || '—';
}

export default function OrganizationsPage() {
  const { offset, limit, setOffset } = usePagination(20);

  const { data, isLoading, error, refetch } = useQuery(
    listOrganizationsOrganizationsGetOptions({ query: { limit, offset } }),
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Organizations" />

      <p className="max-w-3xl text-sm text-muted-foreground">
        Read-only view of every organization and the users assigned to it.
        Membership is set at registration from the organization's email
        suffixes; users without an organization are not shown here.
      </p>

      {isLoading ? (
        <LoadingState message="Loading organizations..." />
      ) : error ? (
        <ErrorState title="organizations" error={error} onRetry={refetch} />
      ) : !data?.data.length ? (
        <EmptyState message="No organizations found" />
      ) : (
        <>
          <div className="space-y-4">
            {data.data.map((org) => {
              const users = org.users ?? [];
              return (
                <Card key={org.id} className="rounded-3xl overflow-hidden">
                  <CardHeader>
                    <CardTitle>{org.name}</CardTitle>
                    <CardDescription>
                      {users.length} {users.length === 1 ? 'user' : 'users'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="px-0">
                    {users.length === 0 ? (
                      <p className="px-6 pb-2 text-sm text-muted-foreground">
                        No users in this organization.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Username</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Role</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {users.map((user) => (
                            <TableRow key={user.id}>
                              <TableCell className="font-medium">{fullName(user)}</TableCell>
                              <TableCell>{user.username ?? '—'}</TableCell>
                              <TableCell>{user.email ?? '—'}</TableCell>
                              <TableCell className="capitalize">{user.role ?? '—'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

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
