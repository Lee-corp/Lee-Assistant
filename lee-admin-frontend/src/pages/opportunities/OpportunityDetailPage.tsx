import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import {
  getOpportunityOpportunitiesOpportunityIdGetOptions,
  deleteOpportunityOpportunitiesOpportunityIdDeleteMutation,
} from '@/config/api/@tanstack/react-query.gen';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/status-badge';

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString();
}

function formatCurrency(amount: string | null | undefined): string {
  if (!amount) return '—';
  const num = parseFloat(amount);
  if (isNaN(num)) return amount;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

export default function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: opportunity, isLoading, error, refetch } = useQuery({
    ...getOpportunityOpportunitiesOpportunityIdGetOptions({
      path: { opportunity_id: id! },
    }),
  });

  const deleteMutation = useMutation({
    ...deleteOpportunityOpportunitiesOpportunityIdDeleteMutation(),
    onSuccess: () => {
      toast.success('Opportunity deleted');
      queryClient.invalidateQueries({ queryKey: ['listOpportunitiesOpportunitiesGet'] });
      navigate('/data/opportunities');
    },
    onError: (err) => {
      toast.error(`Failed to delete opportunity: ${err.message}`);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Opportunity" backTo="/data/opportunities" />
        <LoadingState message="Loading opportunity..." />
      </div>
    );
  }

  if (error || !opportunity) {
    return (
      <div className="space-y-6">
        <PageHeader title="Opportunity" backTo="/data/opportunities" />
        <ErrorState
          title="opportunity"
          error={error ?? new Error('Opportunity not found')}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={opportunity.name} backTo="/data/opportunities">
        <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
          <Trash2 className="h-4 w-4 mr-1" />
          Delete
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Name">{opportunity.name}</Field>
          <Field label="Client Name">{opportunity.client_name ?? '—'}</Field>
          <Field label="Stage">
            {opportunity.stage ? <StatusBadge status={opportunity.stage} /> : '—'}
          </Field>
          <Field label="Source">
            <Badge variant={opportunity.source_id ? 'default' : 'secondary'}>
              {opportunity.source_id ? 'Salesforce' : 'Standalone'}
            </Badge>
          </Field>
          <Field label="Amount">{formatCurrency(opportunity.amount)}</Field>
          <Field label="Probability">
            {opportunity.probability != null ? `${opportunity.probability}%` : '—'}
          </Field>
          <Field label="Type">{opportunity.type ?? '—'}</Field>
          <Field label="Lead Source">{opportunity.lead_source ?? '—'}</Field>
          <Field label="Close Date">{formatDate(opportunity.close_date)}</Field>
          <Field label="Creation Date">{formatDate(opportunity.creation_date)}</Field>
          <Field label="Created At">{formatDate(opportunity.created_at)}</Field>
          <Field label="Updated At">{formatDate(opportunity.updated_at)}</Field>
          {opportunity.link && (
            <Field label="Link">
              <a
                href={opportunity.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline break-all"
              >
                {opportunity.link}
              </a>
            </Field>
          )}
          <div className="md:col-span-2">
            <Field label="Description">
              <p className="whitespace-pre-wrap">{opportunity.description || '—'}</p>
            </Field>
          </div>
        </CardContent>
      </Card>

      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Opportunity"
        description={`Are you sure you want to delete "${opportunity.name}"? This action cannot be undone.`}
        onConfirm={() => deleteMutation.mutate({ path: { opportunity_id: id! } })}
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
