import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import {
  getSyncStatusSyncStatusSyncStatusIdGetOptions,
  deleteSyncStatusSyncStatusSyncStatusIdDeleteMutation,
} from '@/config/api/@tanstack/react-query.gen';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleString();
}

export default function SyncStatusDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: sync, isLoading, error, refetch } = useQuery({
    ...getSyncStatusSyncStatusSyncStatusIdGetOptions({
      path: { sync_status_id: id! },
    }),
  });

  const deleteMutation = useMutation({
    ...deleteSyncStatusSyncStatusSyncStatusIdDeleteMutation(),
    onSuccess: () => {
      toast.success('Sync status deleted');
      queryClient.invalidateQueries({ queryKey: ['listSyncStatusesSyncStatusGet'] });
      navigate('/system/sync-status');
    },
    onError: (err) => {
      toast.error(`Failed to delete sync status: ${err.message}`);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sync Status" backTo="/system/sync-status" />
        <LoadingState message="Loading sync status..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sync Status" backTo="/system/sync-status" />
        <ErrorState title="sync status" error={error} onRetry={() => refetch()} />
      </div>
    );
  }

  if (!sync) return null;

  const progressPercent =
    sync.total_records > 0
      ? Math.round((sync.saved_records / sync.total_records) * 100)
      : 0;

  const batchPercent =
    sync.total_batches > 0
      ? Math.round((sync.current_batch / sync.total_batches) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Sync Status Detail" backTo="/system/sync-status">
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4 mr-1" />
          Delete
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">ID</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-sm font-mono break-all">{sync.id}</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">User ID</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-sm font-mono break-all">{sync.user_id}</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Status</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBadge status={sync.status} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Timestamps</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-sm">
              <span className="text-muted-foreground">Started: </span>
              {formatDate(sync.started_at)}
            </div>
            <div className="text-sm">
              <span className="text-muted-foreground">Completed: </span>
              {formatDate(sync.completed_at)}
            </div>
            <div className="text-sm">
              <span className="text-muted-foreground">Updated: </span>
              {formatDate(sync.updated_at)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Records Progress */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Records Progress
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>
              {sync.saved_records} / {sync.total_records} records
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Batches Progress */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Batches Progress
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>
              {sync.current_batch} / {sync.total_batches} batches
            </span>
            <span>{batchPercent}%</span>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
              style={{ width: `${batchPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Error Section */}
      {sync.error && (
        <Card className="border-red-300">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-red-700">Error</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="text-sm text-red-800 bg-red-50 p-3 rounded-md whitespace-pre-wrap overflow-auto max-h-60">
              {sync.error}
            </pre>
          </CardContent>
        </Card>
      )}

      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Sync Status"
        description="Are you sure you want to delete this sync status record? This action cannot be undone."
        onConfirm={() =>
          deleteMutation.mutate({ path: { sync_status_id: id! } })
        }
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
