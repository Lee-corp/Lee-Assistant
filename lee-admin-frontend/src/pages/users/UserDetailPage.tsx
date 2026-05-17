import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Coins, DollarSign, MessageSquare, Trash2, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { StatCard } from '@/components/shared/stat-card';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import {
  getAccountAccountsAccountIdGetOptions,
  createAccountAccountsPostMutation,
  updateAccountAccountsAccountIdPutMutation,
  updateUserUsersUserIdPutMutation,
  deleteAccountAccountsAccountIdDeleteMutation,
  getUserStatsUsersUserIdStatsGetOptions,
} from '@/config/api/@tanstack/react-query.gen';

const formatCost = (cost: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 4,
  }).format(cost);

const formatTokens = (tokens: number) => tokens.toLocaleString();

type UserRole = 'user' | 'admin';

interface CreateFormValues {
  username: string;
  password: string;
  first_name: string;
  last_name: string;
  organization_website: string;
  role: UserRole;
}

interface EditFormValues {
  username: string;
  first_name: string;
  last_name: string;
  organization_website: string;
  role: UserRole;
}

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isCreateMode = id === 'new';

  const accountQuery = useQuery({
    ...getAccountAccountsAccountIdGetOptions({ path: { account_id: id! } }),
    enabled: !isCreateMode && !!id,
  });

  const userId = accountQuery.data?.user_id ?? undefined;

  const statsQuery = useQuery({
    ...getUserStatsUsersUserIdStatsGetOptions({ path: { user_id: userId! } }),
    enabled: !!userId,
  });

  const createForm = useForm<CreateFormValues>({
    defaultValues: {
      username: '',
      password: '',
      first_name: '',
      last_name: '',
      organization_website: '',
      role: 'user',
    },
  });

  const editForm = useForm<EditFormValues>({
    values: accountQuery.data
      ? {
          username: accountQuery.data.username,
          first_name: accountQuery.data.user?.first_name ?? '',
          last_name: accountQuery.data.user?.last_name ?? '',
          organization_website: accountQuery.data.user?.organization_website ?? '',
          role: (accountQuery.data.role ?? 'user') as UserRole,
        }
      : undefined,
  });

  const createMutation = useMutation({
    ...createAccountAccountsPostMutation(),
    onSuccess: () => {
      toast.success('User created successfully');
      queryClient.invalidateQueries({ queryKey: ['listAccountsAccountsGet'] });
      navigate('/data/users');
    },
    onError: (error) => {
      toast.error(`Failed to create user: ${error.message}`);
    },
  });

  const updateAccountMutation = useMutation({
    ...updateAccountAccountsAccountIdPutMutation(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['getAccountAccountsAccountIdGet'] });
      queryClient.invalidateQueries({ queryKey: ['listAccountsAccountsGet'] });
    },
    onError: (error) => {
      toast.error(`Failed to update account: ${error.message}`);
    },
  });

  const updateUserMutation = useMutation({
    ...updateUserUsersUserIdPutMutation(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['getUserUsersUserIdGet'] });
      queryClient.invalidateQueries({ queryKey: ['listAccountsAccountsGet'] });
    },
    onError: (error) => {
      toast.error(`Failed to update user: ${error.message}`);
    },
  });

  const deleteMutation = useMutation({
    ...deleteAccountAccountsAccountIdDeleteMutation(),
    onSuccess: () => {
      toast.success('User deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['listAccountsAccountsGet'] });
      navigate('/data/users');
    },
    onError: (error) => {
      toast.error(`Failed to delete user: ${error.message}`);
    },
  });

  const handleCreate = (values: CreateFormValues) => {
    createMutation.mutate({
      body: {
        username: values.username,
        password: values.password,
        first_name: values.first_name,
        last_name: values.last_name,
        organization_website: values.organization_website || undefined,
        role: values.role,
      },
    });
  };

  const handleEdit = async (values: EditFormValues) => {
    if (!id || !accountQuery.data) return;

    const account = accountQuery.data;
    const promises: Promise<unknown>[] = [];

    const accountPatch: { username?: string; role?: UserRole } = {};
    if (values.username !== account.username) accountPatch.username = values.username;
    if (values.role !== account.role) accountPatch.role = values.role;
    if (Object.keys(accountPatch).length > 0) {
      promises.push(
        updateAccountMutation.mutateAsync({
          body: accountPatch,
          path: { account_id: id },
        })
      );
    }

    // Update user fields if any changed
    if (account.user_id) {
      const userChanged =
        values.first_name !== (account.user?.first_name ?? '') ||
        values.last_name !== (account.user?.last_name ?? '') ||
        values.organization_website !== (account.user?.organization_website ?? '');

      if (userChanged) {
        promises.push(
          updateUserMutation.mutateAsync({
            body: {
              first_name: values.first_name || undefined,
              last_name: values.last_name || undefined,
              organization_website: values.organization_website || undefined,
            },
            path: { user_id: account.user_id },
          })
        );
      }
    }

    if (promises.length === 0) {
      toast.info('No changes to save');
      return;
    }

    try {
      await Promise.all(promises);
      toast.success('User updated successfully');
      navigate('/data/users');
    } catch {
      // Individual mutation error handlers already show toasts
    }
  };

  const handleDelete = () => {
    if (!id) return;
    deleteMutation.mutate({ path: { account_id: id } });
  };

  const isSaving =
    createMutation.isPending ||
    updateAccountMutation.isPending ||
    updateUserMutation.isPending;

  if (!isCreateMode && accountQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="User" backTo="/data/users" />
        <LoadingState message="Loading user..." />
      </div>
    );
  }

  if (!isCreateMode && accountQuery.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="User" backTo="/data/users" />
        <ErrorState title="user" error={accountQuery.error} onRetry={accountQuery.refetch} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={isCreateMode ? 'New User' : 'Edit User'} backTo="/data/users">
        {!isCreateMode && (
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        )}
      </PageHeader>

      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle>{isCreateMode ? 'Create Account' : 'Account Details'}</CardTitle>
        </CardHeader>
        <CardContent>
          {isCreateMode ? (
            <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    {...createForm.register('username', { required: true })}
                    placeholder="Enter username"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    {...createForm.register('password', { required: true })}
                    placeholder="Enter password"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="first_name">First Name</Label>
                  <Input
                    id="first_name"
                    {...createForm.register('first_name', { required: true })}
                    placeholder="Enter first name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Last Name</Label>
                  <Input
                    id="last_name"
                    {...createForm.register('last_name', { required: true })}
                    placeholder="Enter last name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization_website">Organization Website</Label>
                  <Input
                    id="organization_website"
                    {...createForm.register('organization_website')}
                    placeholder="https://example.com (optional)"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="create_role">Role</Label>
                  <Select
                    value={createForm.watch('role')}
                    onValueChange={(value) => createForm.setValue('role', value as UserRole)}
                  >
                    <SelectTrigger id="create_role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">User</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate('/data/users')}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Creating...' : 'Create User'}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    {...editForm.register('username', { required: true })}
                    placeholder="Enter username"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="first_name">First Name</Label>
                  <Input
                    id="first_name"
                    {...editForm.register('first_name')}
                    placeholder="Enter first name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Last Name</Label>
                  <Input
                    id="last_name"
                    {...editForm.register('last_name')}
                    placeholder="Enter last name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization_website">Organization Website</Label>
                  <Input
                    id="organization_website"
                    {...editForm.register('organization_website')}
                    placeholder="https://example.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit_role">Role</Label>
                  <Select
                    value={editForm.watch('role')}
                    onValueChange={(value) => editForm.setValue('role', value as UserRole)}
                  >
                    <SelectTrigger id="edit_role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">User</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate('/data/users')}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {!isCreateMode && statsQuery.data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Cost"
              value={formatCost(statsQuery.data.summary.total_cost)}
              icon={<DollarSign className="h-4 w-4" />}
            />
            <StatCard
              title="Conversations"
              value={statsQuery.data.summary.conversation_count}
              subtitle={`${statsQuery.data.summary.message_count} messages`}
              icon={<MessageSquare className="h-4 w-4" />}
            />
            <StatCard
              title="Total Tokens"
              value={formatTokens(statsQuery.data.summary.total_tokens)}
              subtitle={`${statsQuery.data.summary.total_agent_runs} agent runs`}
              icon={<Coins className="h-4 w-4" />}
            />
            <StatCard
              title="Avg Cost / Conversation"
              value={formatCost(statsQuery.data.summary.avg_cost_per_conversation)}
              icon={<TrendingUp className="h-4 w-4" />}
            />
          </div>

          <Card className="rounded-3xl">
            <CardHeader>
              <CardTitle>Daily Usage</CardTitle>
            </CardHeader>
            <CardContent>
              {statsQuery.data.by_day.length === 0 ? (
                <EmptyState message="No usage yet" />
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
                    {statsQuery.data.by_day.map((row) => (
                      <TableRow key={row.date.toString()}>
                        <TableCell>{new Date(row.date).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCost(row.total_cost)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatTokens(row.total_tokens)}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.conversation_count}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.agent_run_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {!isCreateMode && (
        <DeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete User"
          description="Are you sure you want to delete this user account? This action cannot be undone."
          onConfirm={handleDelete}
          isPending={deleteMutation.isPending}
        />
      )}
    </div>
  );
}
