export interface ModelInfo {
  id: string;
  displayName: string;
}

export interface AICallOptions {
  systemPrompt: string;
  maxTokens?: number;
  temperature?: number;
  enforceShortResponse?: boolean;
  modelOverride?: string;
  /** Content-free transport timing; callers must not throw from this observer. */
  onTransportTiming?: (event: { kind: "attempt" | "retry_wait"; durationMs: number; modelId: string }) => void;
  /** Suppress provider error bodies that may contain submitted content. */
  contentSafeLogging?: boolean;
}

export interface AIProvider {
  readonly id: string;
  readonly displayName: string;
  readonly knownModels: ModelInfo[];
  call(prompt: string, options: AICallOptions): Promise<string>;
  isAvailable(): boolean;
}

export interface ProviderConfig {
  providerId: string;
  modelId: string;
}
