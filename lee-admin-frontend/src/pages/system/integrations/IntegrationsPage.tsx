import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PowerOff } from 'lucide-react';

import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Switch } from '@/components/ui/switch';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  listIntegrationsIntegrationsGetOptions,
  listIntegrationsIntegrationsGetQueryKey,
  setIntegrationFlagIntegrationsIntegrationKeyPutMutation,
} from '@/config/api/@tanstack/react-query.gen';
import type { AdminIntegrationStatus } from '@/config/api/types.gen';

function statusLabel(integration: AdminIntegrationStatus): string {
  if (integration.coming_soon) return 'coming soon';
  return integration.is_enabled ? 'active' : 'disabled';
}

function formatDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return date.toLocaleString();
}

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const integrationsQueryKey = listIntegrationsIntegrationsGetQueryKey();
  const [pendingDisable, setPendingDisable] = useState<AdminIntegrationStatus | null>(null);

  const { data, isLoading, error, refetch } = useQuery(
    listIntegrationsIntegrationsGetOptions(),
  );

  const mutation = useMutation({
    ...setIntegrationFlagIntegrationsIntegrationKeyPutMutation(),
    onMutate: async ({ path, body }) => {
      await queryClient.cancelQueries({ queryKey: integrationsQueryKey });
      const previous = queryClient.getQueryData<AdminIntegrationStatus[]>(integrationsQueryKey);
      queryClient.setQueryData<AdminIntegrationStatus[]>(integrationsQueryKey, (old) =>
        (old ?? []).map((integration) =>
          integration.key === path?.integration_key
            ? { ...integration, is_enabled: body.enabled }
            : integration,
        ),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(integrationsQueryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: integrationsQueryKey });
    },
  });

  const handleToggle = (integration: AdminIntegrationStatus, enabled: boolean) => {
    if (!enabled) {
      // Disabling affects every user — ask for confirmation first.
      setPendingDisable(integration);
      return;
    }
    mutation.mutate({
      path: { integration_key: integration.key },
      body: { enabled: true },
    });
  };

  const confirmDisable = () => {
    if (!pendingDisable) return;
    mutation.mutate({
      path: { integration_key: pendingDisable.key },
      body: { enabled: false },
    });
    setPendingDisable(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Integrations" />

      <p className="max-w-3xl text-sm text-muted-foreground">
        Global switches for every integration. Turning one off hides it for{' '}
        <span className="font-semibold text-foreground">all users</span>{' '}
        immediately — no redeploy needed. Synced data is kept and re-enabling
        restores access instantly.
      </p>

      {isLoading && <LoadingState message="Loading integrations..." />}

      {error && !isLoading && (
        <ErrorState title="integrations" error={error as Error} onRetry={() => refetch()} />
      )}

      {!isLoading && !error && (
        <div className="grid gap-4 lg:grid-cols-2">
          {(data ?? []).map((integration) => (
            <Card key={integration.key}>
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2">
                      {integration.label}
                      <StatusBadge status={statusLabel(integration)} />
                    </CardTitle>
                    <CardDescription>{integration.description}</CardDescription>
                  </div>
                  <Switch
                    checked={integration.is_enabled && !integration.coming_soon}
                    disabled={integration.coming_soon || mutation.isPending}
                    onCheckedChange={(checked) => handleToggle(integration, checked)}
                    aria-label={`Toggle ${integration.label}`}
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Last updated: {formatDate(integration.updated_at)}
                  </span>
                  {integration.updated_by && (
                    <span>by {integration.updated_by}</span>
                  )}
                  {integration.coming_soon && (
                    <span className="inline-flex items-center gap-1">
                      <PowerOff className="h-3 w-3" />
                      Not yet available
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <DeleteDialog
        open={pendingDisable !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDisable(null);
        }}
        title={`Disable ${pendingDisable?.label ?? 'integration'} for all users?`}
        description="This immediately hides the integration and stops it from enriching Lee's answers for every user. You can turn it back on at any time; no data is deleted."
        onConfirm={confirmDisable}
        isPending={mutation.isPending}
        confirmLabel="Disable for all users"
        pendingLabel="Disabling..."
      />
    </div>
  );
}
