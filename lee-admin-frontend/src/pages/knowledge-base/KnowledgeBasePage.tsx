import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';

import { client } from '@/config/api/client.gen';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

type ProviderType = 'mcp' | 'http_prompt';

interface KnowledgeBaseConfig {
  id: string;
  org_id: string;
  name: string;
  provider_type: ProviderType;
  enabled: boolean;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

interface OrganizationOption {
  id: string;
  name: string;
}

interface AdminList<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

interface TestResult {
  ok: boolean;
  provider_type: string;
  tools: { name: string; description: string | null }[];
  sample: { title: string; content: string }[];
  message: string | null;
  error: string | null;
}

type AuthType = 'none' | 'oauth';

const CONFIG_TEMPLATES: Record<ProviderType, string> = {
  mcp: JSON.stringify(
    { url: 'https://mcp.example.com/mcp', transport: 'streamable_http', headers: {} },
    null,
    2,
  ),
  http_prompt: JSON.stringify(
    {
      url: 'https://kb.example.com/query',
      method: 'POST',
      headers: {},
      prompt_template: 'Answer the following using the internal knowledge base: {query}',
      response_path: 'data',
    },
    null,
    2,
  ),
};

const EMPTY_FORM = {
  id: '',
  org_id: '',
  name: '',
  provider_type: 'mcp' as ProviderType,
  authType: 'none' as AuthType,
  enabled: true,
  configText: CONFIG_TEMPLATES.mcp,
};

export default function KnowledgeBasePage() {
  const queryClient = useQueryClient();
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeBaseConfig | null>(null);

  const configsQuery = useQuery({
    queryKey: ['knowledge-base', orgFilter],
    queryFn: async () => {
      const response = await client.get<AdminList<KnowledgeBaseConfig>, unknown, true>({
        url: '/knowledge-base',
        query: { limit: 100, org_id: orgFilter === 'all' ? undefined : orgFilter },
        throwOnError: true,
      });
      return response.data;
    },
  });

  const organizationsQuery = useQuery({
    queryKey: ['organizations'],
    queryFn: async () => {
      const response = await client.get<AdminList<OrganizationOption>, unknown, true>({
        url: '/organizations',
        throwOnError: true,
      });
      return response.data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (config: Record<string, unknown>) => {
      const body = {
        org_id: form.org_id,
        name: form.name,
        provider_type: form.provider_type,
        enabled: form.enabled,
        config,
      };
      if (form.id) {
        const response = await client.put<KnowledgeBaseConfig, unknown, true>({
          url: `/knowledge-base/${form.id}`,
          body,
          throwOnError: true,
        });
        return response.data;
      }
      const response = await client.post<KnowledgeBaseConfig, unknown, true>({
        url: '/knowledge-base',
        body,
        throwOnError: true,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success(form.id ? 'Integration updated' : 'Integration created');
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    },
    onError: (error: Error) => {
      setFormError(error.message);
      toast.error(`Failed to save: ${error.message}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await client.delete<unknown, unknown, true>({ url: `/knowledge-base/${id}`, throwOnError: true });
    },
    onSuccess: () => {
      toast.success('Integration deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    },
    onError: (error: Error) => toast.error(`Failed to delete: ${error.message}`),
  });

  const testMutation = useMutation({
    mutationFn: async (id: string) => {
      setTestingId(id);
      const response = await client.post<TestResult, unknown, true>({
        url: `/knowledge-base/${id}/test`,
        throwOnError: true,
      });
      return response.data;
    },
    onSuccess: (result) => {
      setTestResult(result);
      if (result.ok) {
        toast.success('Knowledge base connection succeeded');
      } else {
        toast.error(`Test failed: ${result.error}`);
      }
    },
    onError: (error: Error) => toast.error(`Test failed: ${error.message}`),
    onSettled: () => setTestingId(null),
  });

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      org_id: organizationsQuery.data?.data[0]?.id ?? '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (config: KnowledgeBaseConfig) => {
    const auth = (config.config as { auth?: { type?: string } } | undefined)?.auth;
    setForm({
      id: config.id,
      org_id: config.org_id,
      name: config.name,
      provider_type: config.provider_type,
      authType: auth?.type === 'oauth' ? 'oauth' : 'none',
      enabled: config.enabled,
      configText: JSON.stringify(config.config ?? {}, null, 2),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleProviderChange = (provider: ProviderType) => {
    setForm((current) => ({
      ...current,
      provider_type: provider,
      authType: 'none',
      configText: CONFIG_TEMPLATES[provider],
    }));
  };

  const handleAuthChange = (mode: AuthType) => {
    setForm((current) => {
      let config: Record<string, unknown> = {};
      try {
        config = JSON.parse(current.configText || '{}') as Record<string, unknown>;
      } catch {
        config = { url: 'https://mcp.example.com/mcp', transport: 'streamable_http' };
      }
      if (mode === 'oauth') {
        config.auth = { type: 'oauth' };
      } else {
        delete config.auth;
      }
      return {
        ...current,
        authType: mode,
        configText: JSON.stringify(config, null, 2),
      };
    });
  };

  const handleSubmit = () => {
    setFormError(null);
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(form.configText || '{}') as Record<string, unknown>;
    } catch {
      setFormError('Config must be valid JSON');
      return;
    }
    if (!form.org_id || !form.name) {
      setFormError('Organization and name are required');
      return;
    }
    if (form.provider_type === 'mcp') {
      if (form.authType === 'oauth') {
        const existing = (config.auth as Record<string, unknown> | undefined) ?? {};
        config.auth = { ...existing, type: 'oauth' };
      } else {
        delete config.auth;
      }
      setForm((current) => ({
        ...current,
        configText: JSON.stringify(config, null, 2),
      }));
    }
    saveMutation.mutate(config);
  };

  const orgName = (id: string) =>
    organizationsQuery.data?.data.find((org) => org.id === id)?.name ?? id;

  return (
    <div className="space-y-6">
      <PageHeader title="Knowledge Base">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" />
          New Integration
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={orgFilter} onValueChange={setOrgFilter}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder="Filter by organization" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All organizations</SelectItem>
            {organizationsQuery.data?.data.map((org) => (
              <SelectItem key={org.id} value={org.id}>
                {org.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {configsQuery.isLoading && <LoadingState message="Loading integrations..." />}
      {configsQuery.error && (
        <ErrorState
          title="knowledge base integrations"
          error={configsQuery.error as Error}
          onRetry={() => configsQuery.refetch()}
        />
      )}
      {configsQuery.data && configsQuery.data.data.length === 0 && (
        <EmptyState message="No knowledge base integrations configured yet" />
      )}

      {configsQuery.data && configsQuery.data.data.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Organization</TableHead>
              <TableHead>Provider</TableHead>
              <TableHead>Enabled</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {configsQuery.data.data.map((config) => (
              <TableRow key={config.id}>
                <TableCell className="font-medium">{config.name}</TableCell>
                <TableCell>{orgName(config.org_id)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="secondary">{config.provider_type}</Badge>
                    {(config.config as { auth?: { type?: string } } | undefined)?.auth
                      ?.type === 'oauth' && <Badge variant="outline">OAuth</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={config.enabled ? 'default' : 'outline'}>
                    {config.enabled ? 'Enabled' : 'Disabled'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => testMutation.mutate(config.id)}
                    disabled={testingId === config.id}
                  >
                    <FlaskConical className="h-4 w-4 mr-1" />
                    {testingId === config.id ? 'Testing...' : 'Test'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEdit(config)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteTarget(config)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit integration' : 'New integration'}</DialogTitle>
            <DialogDescription>
              Configure a knowledge base for an organization. MCP servers expose their own tools
              to the agent; HTTP prompt integrations expose a single query tool.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Organization</Label>
              <Select
                value={form.org_id}
                onValueChange={(value) => setForm({ ...form, org_id: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select an organization" />
                </SelectTrigger>
                <SelectContent>
                  {organizationsQuery.data?.data.map((org) => (
                    <SelectItem key={org.id} value={org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="kb-name">Display name</Label>
              <Input
                id="kb-name"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. Internal Wiki"
              />
            </div>

            <div className="space-y-2">
              <Label>Provider type</Label>
              <Select
                value={form.provider_type}
                onValueChange={(value) => handleProviderChange(value as ProviderType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mcp">MCP server</SelectItem>
                  <SelectItem value="http_prompt">HTTP prompt</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.provider_type === 'mcp' && (
              <div className="space-y-2">
                <Label>Authentication</Label>
                <Select
                  value={form.authType}
                  onValueChange={(value) => handleAuthChange(value as AuthType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None / static headers</SelectItem>
                    <SelectItem value="oauth">OAuth 2.0 (per user)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  OAuth uses discovery and dynamic client registration when the server
                  supports them. Add a static client_id/client_secret in the JSON for
                  providers that require a pre-registered client.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="kb-config">Config (JSON)</Label>
              <Textarea
                id="kb-config"
                rows={10}
                className="font-mono text-xs"
                value={form.configText}
                onChange={(event) => setForm({ ...form, configText: event.target.value })}
              />
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="kb-enabled"
                checked={form.enabled}
                onCheckedChange={(checked) => setForm({ ...form, enabled: checked })}
              />
              <Label htmlFor="kb-enabled">Enabled</Label>
            </div>

            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={testResult !== null} onOpenChange={() => setTestResult(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Connection test</DialogTitle>
            <DialogDescription>
              {testResult?.ok ? 'The integration responded.' : 'The integration failed.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {testResult?.message && <p>{testResult.message}</p>}
            {testResult?.error && <p className="text-destructive">{testResult.error}</p>}
            {testResult?.tools && testResult.tools.length > 0 && (
              <div>
                <p className="font-medium mb-1">Discovered tools</p>
                <ul className="list-disc pl-5 space-y-1">
                  {testResult.tools.map((tool) => (
                    <li key={tool.name}>
                      <span className="font-mono">{tool.name}</span>
                      {tool.description ? ` — ${tool.description}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {testResult?.sample && testResult.sample.length > 0 && (
              <div>
                <p className="font-medium mb-1">Sample results</p>
                <ul className="list-disc pl-5 space-y-1">
                  {testResult.sample.map((doc, index) => (
                    <li key={index}>
                      <span className="font-medium">{doc.title}</span>: {doc.content}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestResult(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete integration"
        description={`This will permanently delete "${deleteTarget?.name ?? ''}". This action cannot be undone.`}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
