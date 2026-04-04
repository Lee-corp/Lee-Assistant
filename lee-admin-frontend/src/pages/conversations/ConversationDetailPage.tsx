import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import {
  getConversationConversationsConversationIdGetOptions,
  deleteConversationConversationsConversationIdDeleteMutation,
  getAgentRunMessagesConversationsConversationIdAgentRunsRunIdMessagesGetOptions,
} from '@/config/api/@tanstack/react-query.gen';
import type { AdminMessageWithRuns, AdminAgentRunRead } from '@/config/api/types.gen';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { DeleteDialog } from '@/components/shared/delete-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

const formatCost = (cost: number) => `$${cost.toFixed(4)}`;

// --- AssistantMessageContent ---

function AssistantMessageContent({ content }: { content: string }) {
  const [showMarkdown, setShowMarkdown] = useState(true);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Switch
          id="markdown-toggle"
          checked={showMarkdown}
          onCheckedChange={setShowMarkdown}
          size="sm"
        />
        <Label htmlFor="markdown-toggle" className="text-xs text-muted-foreground">
          Markdown
        </Label>
      </div>
      {showMarkdown ? (
        <div className="prose prose-sm dark:prose-invert max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      ) : (
        <pre className="text-sm whitespace-pre-wrap bg-muted p-3 rounded-md overflow-auto">
          {content}
        </pre>
      )}
    </div>
  );
}

// --- AgentRunLogs ---

function AgentRunLogs({
  conversationId,
  runId,
}: {
  conversationId: string;
  runId: string;
}) {
  const { data, isLoading, error } = useQuery({
    ...getAgentRunMessagesConversationsConversationIdAgentRunsRunIdMessagesGetOptions({
      path: { conversation_id: conversationId, run_id: runId },
    }),
  });

  if (isLoading) return <LoadingState message="Loading logs..." />;
  if (error) return <ErrorState title="agent run logs" error={error} />;
  if (!data || data.length === 0) {
    return <p className="text-sm text-muted-foreground">No logs available.</p>;
  }

  return (
    <div className="space-y-3">
      {data.map((msg) => (
        <div key={msg.id} className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant={msg.kind === 'request' ? 'default' : 'secondary'}>
              {msg.kind}
            </Badge>
            <span className="text-xs text-muted-foreground">seq #{msg.seq}</span>
          </div>
          <pre className="text-xs bg-muted p-2 rounded overflow-auto max-h-80">
            {msg.message_json
              ? (() => {
                  try {
                    return JSON.stringify(JSON.parse(msg.message_json), null, 2);
                  } catch {
                    return msg.message_json;
                  }
                })()
              : 'null'}
          </pre>
        </div>
      ))}
    </div>
  );
}

// --- AgentRunCard ---

function AgentRunCard({
  run,
  conversationId,
}: {
  run: AdminAgentRunRead;
  conversationId: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  return (
    <Card className="ml-6 border-dashed">
      <CardHeader
        className="py-3 px-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          {expanded ? (
            <ChevronDown className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0" />
          )}
          <Badge>{run.agent_name}</Badge>
          <span className="text-sm text-muted-foreground">{run.model_name}</span>
          <span className="text-sm text-muted-foreground">
            {run.total_tokens.toLocaleString()} tokens
          </span>
          <span className="text-sm text-muted-foreground">
            {formatCost(run.cost ?? 0)}
          </span>
          <span className="text-sm text-muted-foreground">
            {(run.duration_ms / 1000).toFixed(1)}s
          </span>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent className="pt-0 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-muted-foreground">Input tokens: </span>
              <span className="font-medium">{run.input_tokens.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Output tokens: </span>
              <span className="font-medium">{run.output_tokens.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Total tokens: </span>
              <span className="font-medium">{run.total_tokens.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Cost: </span>
              <span className="font-medium">{formatCost(run.cost ?? 0)}</span>
            </div>
          </div>

          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowLogs(!showLogs)}
            >
              {showLogs ? 'Hide logs' : 'Show logs'}
            </Button>
          </div>

          {showLogs && (
            <AgentRunLogs conversationId={conversationId} runId={run.id} />
          )}
        </CardContent>
      )}
    </Card>
  );
}

// --- MessageCard ---

function MessageCard({
  message,
  conversationId,
}: {
  message: AdminMessageWithRuns;
  conversationId: string;
}) {
  const isAssistant = message.role === 'assistant';

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Badge variant={isAssistant ? 'secondary' : 'default'}>{message.role}</Badge>
        <span className="text-xs text-muted-foreground">
          {new Date(message.created_at).toLocaleString()}
        </span>
      </div>

      <div className="pl-2">
        {message.content ? (
          isAssistant ? (
            <AssistantMessageContent content={message.content} />
          ) : (
            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          )
        ) : (
          <p className="text-sm text-muted-foreground italic">No content</p>
        )}
      </div>

      {message.agent_runs && message.agent_runs.length > 0 && (
        <div className="space-y-2">
          {message.agent_runs.map((run) => (
            <AgentRunCard
              key={run.id}
              run={run}
              conversationId={conversationId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// --- ConversationDetailPage ---

export default function ConversationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    ...getConversationConversationsConversationIdGetOptions({
      path: { conversation_id: id! },
    }),
    enabled: !!id,
  });

  const deleteMutation = useMutation({
    ...deleteConversationConversationsConversationIdDeleteMutation(),
    onSuccess: () => {
      toast.success('Conversation deleted');
      queryClient.invalidateQueries({ queryKey: ['listConversationsConversationsGet'] });
      navigate('/ai/conversations');
    },
    onError: (err: Error) => {
      toast.error(`Failed to delete: ${err.message}`);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Conversation" backTo="/ai/conversations" />
        <LoadingState message="Loading conversation..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Conversation" backTo="/ai/conversations" />
        <ErrorState title="conversation" error={error} onRetry={() => refetch()} />
      </div>
    );
  }

  if (!data) return null;

  const messageCount = data.messages?.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Conversation" backTo="/ai/conversations">
        <Badge variant="secondary">{data.model}</Badge>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4 mr-1" />
          Delete
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Messages" value={messageCount} />
        <StatCard
          title="Created"
          value={new Date(data.created_at).toLocaleDateString()}
          subtitle={new Date(data.created_at).toLocaleTimeString()}
        />
        <StatCard
          title="Last Message"
          value={
            data.last_message_timestamp
              ? new Date(data.last_message_timestamp).toLocaleDateString()
              : '-'
          }
          subtitle={
            data.last_message_timestamp
              ? new Date(data.last_message_timestamp).toLocaleTimeString()
              : undefined
          }
        />
      </div>

      {/* Message thread */}
      <div className="space-y-6">
        {data.messages && data.messages.length > 0 ? (
          data.messages.map((message) => (
            <MessageCard
              key={message.id}
              message={message}
              conversationId={data.id}
            />
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No messages in this conversation.</p>
        )}
      </div>

      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Conversation"
        description="This will permanently delete this conversation and all its messages. This action cannot be undone."
        onConfirm={() =>
          deleteMutation.mutate({ path: { conversation_id: id! } })
        }
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
