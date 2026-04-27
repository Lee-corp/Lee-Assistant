import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Trash2, Zap } from 'lucide-react';
import {
  getPromptPromptsPromptIdGetOptions,
  createPromptPromptsPostMutation,
  setPromptActivePromptsNameActivePutMutation,
  deletePromptPromptsPromptIdDeleteMutation,
  listPromptNamesPromptsNamesGetOptions,
  listPromptsPromptsGetOptions,
} from '@/config/api/@tanstack/react-query.gen';
import type { SystemPromptCreate } from '@/config/api/types.gen';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type CreateFormValues = {
  name: string;
  content: string;
  bump: 'patch' | 'minor' | 'major';
  change_notes: string;
  is_active: boolean;
};

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleString();
}

export default function PromptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isNew = id === 'new' || !id;

  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: prompt, isLoading, error, refetch } = useQuery({
    ...getPromptPromptsPromptIdGetOptions({
      path: { prompt_id: id! },
    }),
    enabled: !isNew,
  });

  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<CreateFormValues>({
    defaultValues: {
      name: '',
      content: '',
      bump: 'patch',
      change_notes: '',
      is_active: false,
    },
  });

  const bumpValue = watch('bump');
  const isActiveValue = watch('is_active');
  const nameValue = watch('name');

  const NEW_NAME_SENTINEL = '__new__';
  const [nameMode, setNameMode] = useState<'existing' | 'new'>('existing');
  const [baseVersion, setBaseVersion] = useState<string>('');

  const namesQuery = useQuery({
    ...listPromptNamesPromptsNamesGetOptions(),
    enabled: isNew,
  });

  const versionsQuery = useQuery({
    ...listPromptsPromptsGetOptions({
      query: { name: nameValue, limit: 100 },
    }),
    enabled: isNew && nameMode === 'existing' && !!nameValue,
  });

  const handleNameSelect = (value: string) => {
    if (value === NEW_NAME_SENTINEL) {
      setNameMode('new');
      setValue('name', '');
      setBaseVersion('');
      return;
    }
    setNameMode('existing');
    setValue('name', value);
    setBaseVersion('');
  };

  const handleBaseVersionSelect = (versionId: string) => {
    setBaseVersion(versionId);
    const base = versionsQuery.data?.data.find((p) => p.id === versionId);
    if (base) {
      setValue('content', base.content);
    }
  };

  const createMutation = useMutation({
    ...createPromptPromptsPostMutation(),
    onSuccess: () => {
      toast.success('Prompt created');
      queryClient.invalidateQueries({ queryKey: ['listPromptsPromptsGet'] });
      queryClient.invalidateQueries({ queryKey: ['listPromptNamesPromptsNamesGet'] });
      navigate('/system/prompts');
    },
    onError: (err) => {
      toast.error(`Failed to create prompt: ${err.message}`);
    },
  });

  const setActiveMutation = useMutation({
    ...setPromptActivePromptsNameActivePutMutation(),
    onSuccess: () => {
      toast.success('Prompt set as active');
      queryClient.invalidateQueries({ queryKey: ['listPromptsPromptsGet'] });
      queryClient.invalidateQueries({ queryKey: ['getPromptPromptsPromptIdGet'] });
      refetch();
    },
    onError: (err) => {
      toast.error(`Failed to set prompt active: ${err.message}`);
    },
  });

  const deleteMutation = useMutation({
    ...deletePromptPromptsPromptIdDeleteMutation(),
    onSuccess: () => {
      toast.success('Prompt deleted');
      queryClient.invalidateQueries({ queryKey: ['listPromptsPromptsGet'] });
      navigate('/system/prompts');
    },
    onError: (err) => {
      toast.error(`Failed to delete prompt: ${err.message}`);
    },
  });

  const onSubmit = (values: CreateFormValues) => {
    const body: SystemPromptCreate = {
      name: values.name,
      content: values.content,
      bump: values.bump,
      change_notes: values.change_notes || undefined,
      is_active: values.is_active,
    };
    createMutation.mutate({ body });
  };

  if (!isNew && isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Prompt" backTo="/system/prompts" />
        <LoadingState message="Loading prompt..." />
      </div>
    );
  }

  if (!isNew && error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Prompt" backTo="/system/prompts" />
        <ErrorState title="prompt" error={error} onRetry={() => refetch()} />
      </div>
    );
  }

  // Existing prompt: read-only view
  if (!isNew && prompt) {
    const authorName = prompt.author
      ? `${prompt.author.first_name ?? ''} ${prompt.author.last_name ?? ''}`.trim() || 'Unknown'
      : 'Unknown';

    return (
      <div className="space-y-6">
        <PageHeader title={prompt.name} backTo="/system/prompts">
          {!prompt.is_active && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setActiveMutation.mutate({
                  path: { name: prompt.name },
                  query: { version: prompt.version },
                })
              }
              disabled={setActiveMutation.isPending}
            >
              <Zap className="h-4 w-4 mr-1" />
              {setActiveMutation.isPending ? 'Setting...' : 'Set Active'}
            </Button>
          )}
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Delete
          </Button>
        </PageHeader>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Version</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-lg font-semibold">{prompt.version}</span>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Status</CardTitle>
            </CardHeader>
            <CardContent>
              <Badge
                variant="outline"
                className={
                  prompt.is_active
                    ? 'bg-emerald-100 text-emerald-800 border-0 rounded-full'
                    : 'bg-gray-100 text-gray-800 border-0 rounded-full'
                }
              >
                {prompt.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Author</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-sm">{authorName}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDate(prompt.created_at)}
              </span>
            </CardContent>
          </Card>
        </div>

        {prompt.change_notes && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Change Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{prompt.change_notes}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Content</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-96">
              <pre className="text-sm whitespace-pre-wrap font-mono bg-muted p-4 rounded-md">
                {prompt.content}
              </pre>
            </ScrollArea>
          </CardContent>
        </Card>

        <DeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete Prompt"
          description={`Are you sure you want to delete "${prompt.name}" v${prompt.version}? This action cannot be undone.`}
          onConfirm={() => deleteMutation.mutate({ path: { prompt_id: id! } })}
          isPending={deleteMutation.isPending}
        />
      </div>
    );
  }

  // New prompt: creation form
  return (
    <div className="space-y-6">
      <PageHeader title="New Prompt" backTo="/system/prompts" />

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Select
                  value={nameMode === 'new' ? NEW_NAME_SENTINEL : nameValue || ''}
                  onValueChange={handleNameSelect}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select an existing name or create new" />
                  </SelectTrigger>
                  <SelectContent>
                    {namesQuery.data?.map((n) => (
                      <SelectItem key={n.name} value={n.name}>
                        {n.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW_NAME_SENTINEL}>+ Create new name</SelectItem>
                  </SelectContent>
                </Select>
                {nameMode === 'new' && (
                  <Input
                    id="name"
                    {...register('name', { required: 'Name is required' })}
                    placeholder="New prompt name"
                    autoFocus
                  />
                )}
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="bump">Bump *</Label>
                <Select value={bumpValue} onValueChange={(val: 'patch' | 'minor' | 'major') => setValue('bump', val)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select bump type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="patch">Patch</SelectItem>
                    <SelectItem value="minor">Minor</SelectItem>
                    <SelectItem value="major">Major</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {nameMode === 'existing' && nameValue && (
              <div className="space-y-2">
                <Label htmlFor="base_version">Base on previous version</Label>
                <Select value={baseVersion} onValueChange={handleBaseVersionSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional — copy content from a prior version" />
                  </SelectTrigger>
                  <SelectContent>
                    {versionsQuery.data?.data.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        v{p.version}
                        {p.is_active ? ' (active)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="content">Content *</Label>
              <Textarea
                id="content"
                rows={12}
                className="font-mono"
                {...register('content', { required: 'Content is required' })}
                placeholder="Enter prompt content..."
              />
              {errors.content && (
                <p className="text-sm text-destructive">{errors.content.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="change_notes">Change Notes</Label>
              <Textarea
                id="change_notes"
                rows={3}
                {...register('change_notes')}
                placeholder="Describe the changes..."
              />
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="is_active"
                checked={isActiveValue}
                onCheckedChange={(checked) => setValue('is_active', checked)}
              />
              <Label htmlFor="is_active" className="cursor-pointer">
                Set as active
              </Label>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/system/prompts')}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
