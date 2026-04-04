import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import {
  getOpportunityOpportunitiesOpportunityIdGetOptions,
  createOpportunityOpportunitiesPostMutation,
  updateOpportunityOpportunitiesOpportunityIdPutMutation,
  deleteOpportunityOpportunitiesOpportunityIdDeleteMutation,
} from '@/config/api/@tanstack/react-query.gen';
import type { OpportunityCreate, AdminOpportunityUpdate } from '@/config/api/types.gen';
import { SalesForceOpportunityType } from '@/config/api/types.gen';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type FormValues = {
  name: string;
  description: string;
  stage: string;
  client_name: string;
  close_date: string;
  link: string;
  amount: string;
  probability: string;
  lead_source: string;
  type: string;
};

function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export default function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isNew = id === 'new' || !id;

  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: opportunity, isLoading, error, refetch } = useQuery({
    ...getOpportunityOpportunitiesOpportunityIdGetOptions({
      path: { opportunity_id: id! },
    }),
    enabled: !isNew,
  });

  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<FormValues>({
    values: isNew
      ? {
          name: '',
          description: '',
          stage: '',
          client_name: '',
          close_date: '',
          link: '',
          amount: '',
          probability: '',
          lead_source: '',
          type: '',
        }
      : {
          name: opportunity?.name ?? '',
          description: opportunity?.description ?? '',
          stage: opportunity?.stage ?? '',
          client_name: opportunity?.client_name ?? '',
          close_date: toDateInputValue(opportunity?.close_date),
          link: opportunity?.link ?? '',
          amount: opportunity?.amount ?? '',
          probability: opportunity?.probability?.toString() ?? '',
          lead_source: opportunity?.lead_source ?? '',
          type: opportunity?.type ?? '',
        },
  });

  const typeValue = watch('type');

  const createMutation = useMutation({
    ...createOpportunityOpportunitiesPostMutation(),
    onSuccess: () => {
      toast.success('Opportunity created');
      queryClient.invalidateQueries({ queryKey: ['listOpportunitiesOpportunitiesGet'] });
      navigate('/data/opportunities');
    },
    onError: (err) => {
      toast.error(`Failed to create opportunity: ${err.message}`);
    },
  });

  const updateMutation = useMutation({
    ...updateOpportunityOpportunitiesOpportunityIdPutMutation(),
    onSuccess: () => {
      toast.success('Opportunity updated');
      queryClient.invalidateQueries({ queryKey: ['listOpportunitiesOpportunitiesGet'] });
      navigate('/data/opportunities');
    },
    onError: (err) => {
      toast.error(`Failed to update opportunity: ${err.message}`);
    },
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

  const onSubmit = (values: FormValues) => {
    const prob = values.probability ? parseFloat(values.probability) : undefined;

    if (isNew) {
      const body: OpportunityCreate = {
        name: values.name,
        description: values.description,
        stage: values.stage || undefined,
        client_name: values.client_name || undefined,
        close_date: values.close_date ? new Date(values.close_date) : undefined,
        link: values.link || undefined,
        amount: values.amount || undefined,
        probability: prob,
        lead_source: values.lead_source || undefined,
        type: (values.type as OpportunityCreate['type']) || undefined,
      };
      createMutation.mutate({ body });
    } else {
      const body: AdminOpportunityUpdate = {
        name: values.name || undefined,
        description: values.description || undefined,
        stage: values.stage || undefined,
        client_name: values.client_name || undefined,
        close_date: values.close_date ? new Date(values.close_date) : undefined,
        link: values.link || undefined,
        amount: values.amount || undefined,
        probability: prob,
        lead_source: values.lead_source || undefined,
        type: (values.type as AdminOpportunityUpdate['type']) || undefined,
      };
      updateMutation.mutate({
        path: { opportunity_id: id! },
        body,
      });
    }
  };

  if (!isNew && isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Opportunity" backTo="/data/opportunities" />
        <LoadingState message="Loading opportunity..." />
      </div>
    );
  }

  if (!isNew && error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Opportunity" backTo="/data/opportunities" />
        <ErrorState title="opportunity" error={error} onRetry={() => refetch()} />
      </div>
    );
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader title={isNew ? 'New Opportunity' : `Edit: ${opportunity?.name ?? ''}`} backTo="/data/opportunities">
        {!isNew && (
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4 mr-1" />
            Delete
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  {...register('name', { required: 'Name is required' })}
                  placeholder="Opportunity name"
                />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="client_name">Client Name</Label>
                <Input
                  id="client_name"
                  {...register('client_name')}
                  placeholder="Client name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="stage">Stage</Label>
                <Input
                  id="stage"
                  {...register('stage')}
                  placeholder="e.g. Prospecting, Closed Won"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="close_date">Close Date</Label>
                <Input
                  id="close_date"
                  type="date"
                  {...register('close_date')}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount">Amount</Label>
                <Input
                  id="amount"
                  {...register('amount')}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="probability">Probability (%)</Label>
                <Input
                  id="probability"
                  type="number"
                  min={0}
                  max={100}
                  {...register('probability')}
                  placeholder="0-100"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="lead_source">Lead Source</Label>
                <Input
                  id="lead_source"
                  {...register('lead_source')}
                  placeholder="Lead source"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="type">Type</Label>
                <Select
                  value={typeValue}
                  onValueChange={(val) => setValue('type', val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(SalesForceOpportunityType).map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="link">Link</Label>
                <Input
                  id="link"
                  {...register('link')}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <Textarea
                id="description"
                rows={4}
                {...register('description', { required: 'Description is required' })}
                placeholder="Describe this opportunity..."
              />
              {errors.description && (
                <p className="text-sm text-destructive">{errors.description.message}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/data/opportunities')}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : isNew ? 'Create' : 'Update'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {!isNew && (
        <DeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete Opportunity"
          description={`Are you sure you want to delete "${opportunity?.name}"? This action cannot be undone.`}
          onConfirm={() => deleteMutation.mutate({ path: { opportunity_id: id! } })}
          isPending={deleteMutation.isPending}
        />
      )}
    </div>
  );
}
