import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Brain, DollarSign, Activity, TrendingUp, CheckCircle2, XCircle, Mic, Play, Loader2, RefreshCw, Clock3 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDistanceToNow } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { DEFAULT_VOICE, TTS_VOICES } from "@/components/admin/editor-fields";

interface AiUsageStats {
  totalRequests: number;
  totalEstimatedCost: number;
  requestsByOperation: Record<string, number>;
  dailyUsage: Record<string, number>;
  recentLogs: Array<{
    id: string;
    userId: string;
    modelName: string;
    operation: string;
    estimatedCost: number;
    createdAt: string;
  }>;
}

interface ProvidersData {
  providers: { id: string; displayName: string; isAvailable: boolean; models: { id: string; displayName: string }[] }[];
  active: { providerId: string; modelId: string };
}

const COLORS = ['#810FFB', '#E60CB3', '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4'];

const operationLabels: Record<string, string> = {
  'recommendation': 'Recommendations',
  'generate-interpretation': 'Interpretations',
  'generate-resources': 'Resources',
  'generate-improvement': 'Improvements',
};

interface TtsConfig {
  keyConfigured: boolean;
  region: string;
  voice: string;
  endpoint: string;
  azureConfigured: boolean;
  requiredProvider: 'azure';
  openAiFallbackSupported: false;
}

interface StarterLatencyGroup {
  cache: 'hit' | 'miss' | 'unchecked';
  outcome: 'ready' | 'blocked' | 'failed';
  count: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
  preparationMs: number;
  foundryMs: number;
  validationMs: number;
  persistenceMs: number;
  retryWaitMs: number;
  meanAttempts: number;
  meanProviderAttempts: number;
  postCount: number;
  meanPostMs: number | null;
  p95PostMs: number | null;
}

interface StarterLatencyData {
  windowDays: number;
  sampleLimit: number;
  sampledRuns: number;
  groups: StarterLatencyGroup[];
  latestAt: string | null;
}

class StarterLatencyAccessDenied extends Error {}

function StarterLatencySummary() {
  const latencyQuery = useQuery<StarterLatencyData | null>({
    queryKey: ['/api/admin/interactives/automation-router/starter-latency'],
    queryFn: async () => {
      const response = await fetch('/api/admin/interactives/automation-router/starter-latency', {
        credentials: 'same-origin',
      });
      if (response.status === 401 || response.status === 403) throw new StarterLatencyAccessDenied();
      if (!response.ok) throw new Error('Could not load starter latency data.');
      return response.json();
    },
    retry: (failureCount, error) => !(error instanceof StarterLatencyAccessDenied) && failureCount < 2,
    staleTime: 30_000,
  });

  if (latencyQuery.error instanceof StarterLatencyAccessDenied) return null;

  const formatMs = (value: number) => `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 })} ms`;
  const cacheLabel = (cache: StarterLatencyGroup['cache']) => ({
    hit: 'Cached',
    miss: 'New',
    unchecked: 'Cache unchecked',
  }[cache]);
  const outcomeVariant = (outcome: StarterLatencyGroup['outcome']) => (
    outcome === 'ready' ? 'secondary' : outcome === 'blocked' ? 'outline' : 'destructive'
  );

  return (
    <Card className="p-5 sm:p-6" data-testid="starter-latency-summary">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <Clock3 className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold">Automation Router · Starter latency</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Observed service timings over the last {latencyQuery.data?.windowDays ?? 30} days. Timings are milliseconds.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => latencyQuery.refetch()}
          disabled={latencyQuery.isFetching}
          aria-label="Refresh starter latency"
          data-testid="button-refresh-starter-latency"
        >
          <RefreshCw className={`mr-1.5 h-4 w-4 ${latencyQuery.isFetching ? 'animate-spin' : ''}`} />
          {latencyQuery.isFetching ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      {latencyQuery.isLoading ? (
        <div className="mt-5 space-y-3" aria-label="Loading starter latency summary">
          <div className="h-5 w-48 animate-pulse rounded bg-muted" />
          <div className="h-24 animate-pulse rounded-md bg-muted/70" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-muted/60" />
        </div>
      ) : latencyQuery.isError ? (
        <div className="mt-5 rounded-md border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-medium">Starter latency could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">Try again to fetch the latest observed runs.</p>
          <Button className="mt-3" size="sm" variant="outline" onClick={() => latencyQuery.refetch()}>
            Try again
          </Button>
        </div>
      ) : !latencyQuery.data || latencyQuery.data.sampledRuns === 0 || latencyQuery.data.groups.length === 0 ? (
        <div className="mt-5 rounded-md border border-dashed p-5 text-sm text-muted-foreground">
          No starter runs were sampled in this window.
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span><strong className="font-semibold text-foreground">{latencyQuery.data.sampledRuns.toLocaleString()}</strong> sampled runs</span>
            <span>Sample limit: {latencyQuery.data.sampleLimit.toLocaleString()}</span>
            <span>
              Latest run:{' '}
              {latencyQuery.data.latestAt
                ? new Date(latencyQuery.data.latestAt).toLocaleString()
                : 'Not available'}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto rounded-md border">
            <Table className="min-w-[1180px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Cache</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead className="text-right">Runs</TableHead>
                  <TableHead className="text-right">Mean total</TableHead>
                  <TableHead className="text-right">p50 / p95 total</TableHead>
                  <TableHead className="text-right">Cached POST mean / p95</TableHead>
                  <TableHead className="text-right">Preparation</TableHead>
                  <TableHead className="text-right">Foundry</TableHead>
                  <TableHead className="text-right">Validation</TableHead>
                  <TableHead className="text-right">Persistence</TableHead>
                  <TableHead className="text-right">Retry wait</TableHead>
                  <TableHead className="text-right">Mean attempts</TableHead>
                  <TableHead className="text-right">Mean HTTP attempts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {latencyQuery.data.groups.map((group) => (
                  <TableRow key={`${group.cache}-${group.outcome}`}>
                    <TableCell className="font-medium">{cacheLabel(group.cache)}</TableCell>
                    <TableCell>
                      <Badge variant={outcomeVariant(group.outcome)} className="capitalize">
                        {group.outcome}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{group.count.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.meanMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.p50Ms)} / {formatMs(group.p95Ms)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {group.meanPostMs === null ? (group.cache === 'miss' ? 'Background job' : 'Not measured') : `${formatMs(group.meanPostMs)} / ${formatMs(group.p95PostMs!)}`}
                      <span className="block text-xs text-muted-foreground">{group.postCount} HTTP samples</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.preparationMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.foundryMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.validationMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.persistenceMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMs(group.retryWaitMs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{group.meanAttempts.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{group.meanProviderAttempts.toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Phase timings are arithmetic means; p50 and p95 are total-latency percentiles. Foundry time includes HTTP retries and backoff.
            Mean attempts counts model-output generation attempts; mean HTTP attempts counts Foundry requests.
            Total is service latency and excludes usage-log write and network time.
            Cached POST timing includes owned-item lookup and response completion after authentication, excluding client network delivery.
            New plans run as resumable background jobs; their service timing measures generation, not the initial 202 acceptance response.
            Usage logging starts only after the response finishes and does not delay it.
          </p>
        </>
      )}
    </Card>
  );
}

export function AiUsageDashboard() {
  const { toast } = useToast();
  const [aiProviderId, setAiProviderId] = useState<string>('');
  const [aiModelId, setAiModelId] = useState<string>('');
  const [speechKey, setSpeechKey] = useState('');
  const [speechRegion, setSpeechRegion] = useState('');
  const [speechVoice, setSpeechVoice] = useState('');
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);

  const { data: stats, isLoading } = useQuery<AiUsageStats>({
    queryKey: ['/api/admin/ai/usage'],
  });

  const { data: aiProvidersData } = useQuery<ProvidersData>({
    queryKey: ['/api/ai/providers'],
    queryFn: async () => {
      const response = await fetch('/api/ai/providers');
      if (!response.ok) throw new Error('Failed to fetch AI providers');
      return response.json();
    },
    staleTime: 30000,
  });

  const { data: ttsConfig } = useQuery<TtsConfig>({
    queryKey: ['/api/admin/tts/config'],
  });

  useEffect(() => {
    if (aiProvidersData) {
      setAiProviderId(aiProvidersData.active.providerId);
      setAiModelId(aiProvidersData.active.modelId);
    }
  }, [aiProvidersData]);

  useEffect(() => {
    if (ttsConfig) {
      setSpeechRegion(ttsConfig.region || '');
      setSpeechVoice(ttsConfig.voice || '');
    }
  }, [ttsConfig]);

  useEffect(() => {
    return () => {
      if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
    };
  }, [previewAudioUrl]);

  const saveTtsConfig = useMutation({
    mutationFn: async () => {
      if (speechKey) {
        await apiRequest('/api/settings/azureSpeechKey', 'POST', { value: speechKey });
      }
      if (speechRegion) {
        await apiRequest('/api/settings/azureSpeechRegion', 'POST', { value: speechRegion });
      }
      await apiRequest('/api/settings/azureSpeechVoice', 'POST', { value: speechVoice || DEFAULT_VOICE });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/tts/config'] });
      queryClient.invalidateQueries({ queryKey: ['/api/courses/tts/status'] });
      setSpeechKey('');
      toast({ title: "Speech settings saved", description: "Azure Speech is now configured for narration generation." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save speech settings.", variant: "destructive" });
    },
  });

  const previewVoice = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/admin/tts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice: speechVoice || DEFAULT_VOICE }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || 'Failed to preview narration voice.');
      }
      return URL.createObjectURL(await response.blob());
    },
    onSuccess: (url) => {
      setPreviewAudioUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return url;
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Voice preview unavailable",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const saveAiConfig = useMutation({
    mutationFn: async ({ providerId, modelId }: { providerId: string; modelId: string }) => {
      await apiRequest('/api/settings/aiProvider', 'POST', { value: providerId });
      await apiRequest('/api/settings/aiModel', 'POST', { value: modelId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/ai/providers'] });
      toast({
        title: "AI provider saved",
        description: `Now using ${aiProvidersData?.providers.find(p => p.id === aiProviderId)?.displayName ?? aiProviderId} / ${aiModelId}.`,
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save AI provider settings.", variant: "destructive" });
    },
  });

  const dailyData = Object.entries(stats?.dailyUsage || {}).map(([date, count]) => ({
    date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    usage: count,
  })).slice(-14);

  const operationData = Object.entries(stats?.requestsByOperation || {}).map(([operation, count]) => ({
    name: operationLabels[operation] || operation,
    value: count,
  }));

  return (
    <div className="space-y-6">
      <StarterLatencySummary />
      {/* AI Provider Configuration */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-1">
          <Brain className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">AI Provider</h3>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Select which provider and model powers all AI-generated summaries, roadmaps, and insights.
        </p>

        <div className="flex items-end gap-3 flex-wrap">
          <div className="space-y-1.5 min-w-[180px]">
            <Label htmlFor="aiProvider" className="text-xs">Provider</Label>
            <Select
              value={aiProviderId}
              onValueChange={(val) => {
                setAiProviderId(val);
                const provider = aiProvidersData?.providers.find(p => p.id === val);
                setAiModelId(provider?.models[0]?.id ?? '');
              }}
            >
              <SelectTrigger id="aiProvider" data-testid="select-ai-provider">
                <SelectValue placeholder="Select provider…" />
              </SelectTrigger>
              <SelectContent>
                {aiProvidersData?.providers.map(p => (
                  <SelectItem key={p.id} value={p.id}>
                    <div className="flex items-center gap-2">
                      {p.isAvailable
                        ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
                        : <XCircle className="h-3.5 w-3.5 text-destructive shrink-0" />
                      }
                      {p.displayName}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 min-w-[180px]">
            <Label htmlFor="aiModel" className="text-xs">Model</Label>
            <Select
              value={aiModelId}
              onValueChange={setAiModelId}
              disabled={!aiProviderId}
            >
              <SelectTrigger id="aiModel" data-testid="select-ai-model">
                <SelectValue placeholder="Select model…" />
              </SelectTrigger>
              <SelectContent>
                {aiProvidersData?.providers
                  .find(p => p.id === aiProviderId)
                  ?.models.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.displayName}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            size="sm"
            onClick={() => saveAiConfig.mutate({ providerId: aiProviderId, modelId: aiModelId })}
            disabled={saveAiConfig.isPending || !aiProviderId || !aiModelId}
            data-testid="button-save-ai-config"
          >
            {saveAiConfig.isPending ? 'Saving…' : 'Apply'}
          </Button>
        </div>
      </Card>

      {/* Azure Speech / TTS Configuration */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-1">
          <Mic className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">Narration (Azure Speech)</h3>
          {ttsConfig?.azureConfigured ? (
            <Badge variant="outline" className="text-green-500 border-green-500 ml-1">
              <CheckCircle2 className="h-3 w-3 mr-1" /> Configured
            </Badge>
          ) : ttsConfig !== undefined ? (
            <Badge variant="outline" className="text-destructive border-destructive ml-1">
              <XCircle className="h-3 w-3 mr-1" /> Not configured
            </Badge>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Azure Cognitive Services Speech is required to generate narration audio for course slides and lessons.
          OpenAI credentials are not used as a narration fallback.
          {ttsConfig?.keyConfigured && !speechKey && (
            <span className="text-green-500 ml-1">A key is already saved — leave the field blank to keep it.</span>
          )}
        </p>

        <div className="flex items-end gap-3 flex-wrap">
          <div className="space-y-1.5 min-w-[220px]">
            <Label htmlFor="speechKey" className="text-xs">
              Speech Key{ttsConfig?.keyConfigured ? ' (saved — enter to replace)' : ''}
            </Label>
            <Input
              id="speechKey"
              type="password"
              placeholder={ttsConfig?.keyConfigured ? '••••••••••••••••' : 'Azure Speech subscription key'}
              value={speechKey}
              onChange={e => setSpeechKey(e.target.value)}
              data-testid="input-speech-key"
              autoComplete="new-password"
            />
          </div>

          <div className="space-y-1.5 min-w-[140px]">
            <Label htmlFor="speechRegion" className="text-xs">Region</Label>
            <Input
              id="speechRegion"
              placeholder="e.g. eastus"
              value={speechRegion}
              onChange={e => setSpeechRegion(e.target.value)}
              data-testid="input-speech-region"
            />
          </div>

          <div className="space-y-1.5 min-w-[200px]">
            <Label htmlFor="speechVoice" className="text-xs">Default Voice</Label>
            <Select
              value={speechVoice || DEFAULT_VOICE}
              onValueChange={(voice) => {
                setSpeechVoice(voice);
                setPreviewAudioUrl((current) => {
                  if (current) URL.revokeObjectURL(current);
                  return null;
                });
              }}
            >
              <SelectTrigger id="speechVoice" data-testid="select-speech-voice">
                <SelectValue placeholder="Select a voice…" />
              </SelectTrigger>
              <SelectContent>
                {speechVoice && !TTS_VOICES.some((voice) => voice.id === speechVoice) && (
                  <SelectItem value={speechVoice}>{speechVoice} (saved custom voice)</SelectItem>
                )}
                {TTS_VOICES.map((voice) => (
                  <SelectItem key={voice.id} value={voice.id}>{voice.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Dragon HD availability varies by Azure Speech region.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => previewVoice.mutate()}
            disabled={previewVoice.isPending || !ttsConfig?.keyConfigured}
            data-testid="button-preview-tts-voice"
          >
            {previewVoice.isPending
              ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Previewing…</>
              : <><Play className="h-4 w-4 mr-1.5" /> Preview voice</>}
          </Button>

          <Button
            size="sm"
            onClick={() => saveTtsConfig.mutate()}
            disabled={saveTtsConfig.isPending || (!speechKey && !speechRegion && !speechVoice)}
            data-testid="button-save-tts-config"
          >
            {saveTtsConfig.isPending ? 'Saving…' : 'Apply'}
          </Button>
        </div>
        {previewAudioUrl && (
          <audio
            className="mt-4 w-full max-w-md"
            src={previewAudioUrl}
            controls
            autoPlay
            aria-label="Narration voice preview"
            data-testid="audio-tts-voice-preview"
          />
        )}
      </Card>

      {/* Statistics Cards */}
      {isLoading ? (
        <Card className="p-6">
          <div className="text-center text-muted-foreground">Loading AI usage statistics...</div>
        </Card>
      ) : !stats ? (
        <Card className="p-6">
          <div className="text-center text-muted-foreground">No AI usage data available</div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <Card className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <Brain className="h-5 w-5 text-primary" />
                <span className="text-sm text-muted-foreground">Total Requests</span>
              </div>
              <div className="text-3xl font-bold" data-testid="text-total-requests">{stats.totalRequests.toLocaleString()}</div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <DollarSign className="h-5 w-5 text-chart-2" />
                <span className="text-sm text-muted-foreground">Estimated Cost</span>
              </div>
              <div className="text-3xl font-bold" data-testid="text-estimated-cost">${stats.totalEstimatedCost.toFixed(2)}</div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <Activity className="h-5 w-5 text-chart-3" />
                <span className="text-sm text-muted-foreground">Avg Daily Usage</span>
              </div>
              <div className="text-3xl font-bold" data-testid="text-avg-daily">
                {dailyData.length > 0 
                  ? Math.round(dailyData.reduce((sum, d) => sum + d.usage, 0) / dailyData.length)
                  : 0}
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <TrendingUp className="h-5 w-5 text-chart-4" />
                <span className="text-sm text-muted-foreground">Most Used</span>
              </div>
              <div className="text-xl font-bold" data-testid="text-most-used">
                {operationData.length > 0 
                  ? operationData.sort((a, b) => b.value - a.value)[0]?.name
                  : 'N/A'}
              </div>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Daily AI Usage (Last 14 Days)</h3>
              <div role="img" aria-label="Bar chart: Daily AI usage over the last 14 days">
                <span className="sr-only">Bar chart showing AI request counts per day over the last 14 days. See the summary cards above for totals and trends.</span>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted-foreground) / 0.2)" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground) / 0.5)" />
                  <YAxis stroke="hsl(var(--muted-foreground) / 0.5)" />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Bar dataKey="usage" fill="#810FFB" />
                </BarChart>
              </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Usage by Operation Type</h3>
              <div role="img" aria-label="Pie chart: AI usage breakdown by operation type">
                <span className="sr-only">Pie chart showing the proportion of AI requests by operation type such as assessment summaries and roadmaps. See the legend below for category breakdown.</span>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={operationData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {operationData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {operationData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded" 
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-sm">{entry.name}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Recent Activity Table */}
          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Recent AI Generations</h3>
            <Table className="sticky-first-col">
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Operation</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Est. Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.recentLogs?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      No recent AI activity
                    </TableCell>
                  </TableRow>
                ) : (
                  stats.recentLogs?.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {operationLabels[log.operation] || log.operation}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm" data-testid={`text-model-${log.id}`}>
                        {log.modelName}
                      </TableCell>
                      <TableCell className="text-sm">
                        ${(log.estimatedCost / 100).toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
