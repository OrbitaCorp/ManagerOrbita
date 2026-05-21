// ============================================================
// AI ROUTER - Multi-provider with automatic fallback chain
// ============================================================
// Uses Vercel AI SDK for unified interface
// Falls back to next provider on rate limit, error, or timeout

import { createOpenAI } from '@ai-sdk/openai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createMistral } from '@ai-sdk/mistral';
import { generateText, streamText, LanguageModel, CoreMessage } from 'ai';
import { AI_MODELS, PROVIDER_CHAINS, AITaskType, AIProvider, AIModel } from './providers';

// ============================================================
// PROVIDER FACTORY
// Creates Vercel AI SDK model instances per provider
// ============================================================

function createModel(modelKey: string): LanguageModel {
  const model = AI_MODELS[modelKey];
  if (!model) throw new Error(`Unknown model: ${modelKey}`);

  switch (model.provider) {
    case 'groq': {
      const groq = createOpenAI({
        apiKey: process.env.GROQ_API_KEY || '',
        baseURL: 'https://api.groq.com/openai/v1',
      });
      return groq(model.modelId);
    }

    case 'gemini': {
      const google = createGoogleGenerativeAI({
        apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || '',
      });
      return google(model.modelId);
    }

    case 'deepseek': {
      const deepseek = createOpenAI({
        apiKey: process.env.DEEPSEEK_API_KEY || '',
        baseURL: 'https://api.deepseek.com/v1',
      });
      return deepseek(model.modelId);
    }

    case 'openrouter': {
      const openrouter = createOpenAI({
        apiKey: process.env.OPENROUTER_API_KEY || '',
        baseURL: 'https://openrouter.ai/api/v1',
        headers: {
          'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
          'X-Title': 'Orbita Manager',
        },
      });
      return openrouter(model.modelId);
    }

    case 'ollama': {
      const ollama = createOpenAI({
        apiKey: 'ollama',
        baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
      });
      return ollama(model.modelId);
    }

    case 'mistral': {
      const mistral = createMistral({
        apiKey: process.env.MISTRAL_API_KEY || '',
      });
      return mistral(model.modelId as Parameters<typeof mistral>[0]);
    }

    case 'together': {
      const together = createOpenAI({
        apiKey: process.env.TOGETHER_API_KEY || '',
        baseURL: 'https://api.together.xyz/v1',
      });
      return together(model.modelId);
    }

    default:
      throw new Error(`Unsupported provider: ${model.provider}`);
  }
}

// ============================================================
// AI ROUTER CONFIG
// ============================================================

export interface AIRouterOptions {
  taskType: AITaskType;
  messages: CoreMessage[];
  system?: string;
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
  workspaceId?: string;
  userId?: string;
  onProviderSwitch?: (from: string, to: string, reason: string) => void;
  preferredProviders?: string[]; // Override default chain
  excludeProviders?: AIProvider[]; // Skip these providers
  maxRetries?: number;
  timeoutMs?: number;
}

export interface AIRouterResult {
  text: string;
  providerUsed: string;
  modelUsed: string;
  providersTried: string[];
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  costUsd: number;
  success: boolean;
  error?: string;
}

// ============================================================
// MAIN ROUTER FUNCTION
// ============================================================

export async function routeAI(options: AIRouterOptions): Promise<AIRouterResult> {
  const {
    taskType,
    messages,
    system,
    maxTokens = 2048,
    temperature = 0.7,
    workspaceId,
    preferredProviders,
    excludeProviders = [],
    maxRetries = 3,
    timeoutMs = 30000,
    onProviderSwitch,
  } = options;

  const chain = preferredProviders || PROVIDER_CHAINS[taskType] || PROVIDER_CHAINS.chat;
  const filteredChain = chain.filter(key => {
    const model = AI_MODELS[key];
    return model && !excludeProviders.includes(model.provider);
  });

  const providersTried: string[] = [];
  const startTime = Date.now();
  let lastError = '';

  for (const modelKey of filteredChain.slice(0, Math.max(maxRetries, filteredChain.length))) {
    const model = AI_MODELS[modelKey];
    if (!model) continue;

    // Skip if API key is not configured
    if (!isProviderConfigured(model.provider)) {
      continue;
    }

    providersTried.push(modelKey);

    if (providersTried.length > 1 && onProviderSwitch) {
      onProviderSwitch(
        providersTried[providersTried.length - 2],
        modelKey,
        lastError
      );
    }

    try {
      const languageModel = createModel(modelKey);

      const result = await Promise.race([
        generateText({
          model: languageModel,
          messages,
          system,
          maxTokens,
          temperature,
          maxRetries: 0,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('AI request timeout')), timeoutMs)
        ),
      ]);

      const latencyMs = Date.now() - startTime;
      const inputTokens = result.usage?.promptTokens || 0;
      const outputTokens = result.usage?.completionTokens || 0;
      const totalTokens = inputTokens + outputTokens;
      const costUsd = calculateCost(model, inputTokens, outputTokens);

      // Log usage asynchronously (don't block response)
      if (workspaceId) {
        logAIUsage({
          workspaceId,
          taskType,
          modelKey,
          providersTried,
          inputTokens,
          outputTokens,
          totalTokens,
          costUsd,
          latencyMs,
          success: true,
        }).catch(() => {}); // Silently ignore log errors
      }

      return {
        text: result.text,
        providerUsed: model.provider,
        modelUsed: modelKey,
        providersTried,
        inputTokens,
        outputTokens,
        totalTokens,
        latencyMs,
        costUsd,
        success: true,
      };

    } catch (error: unknown) {
      lastError = error instanceof Error ? error.message : 'Unknown error';
      console.warn(`[AI Router] Provider ${modelKey} failed: ${lastError}`);
      continue;
    }
  }

  // All providers failed
  const latencyMs = Date.now() - startTime;
  return {
    text: '',
    providerUsed: 'none',
    modelUsed: 'none',
    providersTried,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    latencyMs,
    costUsd: 0,
    success: false,
    error: `All AI providers failed. Last error: ${lastError}`,
  };
}

// ============================================================
// STREAMING ROUTER
// ============================================================

export async function routeAIStream(
  options: AIRouterOptions & { onChunk?: (text: string) => void }
) {
  const {
    taskType,
    messages,
    system,
    maxTokens = 2048,
    temperature = 0.7,
    preferredProviders,
    excludeProviders = [],
    onChunk,
    onProviderSwitch,
  } = options;

  const chain = preferredProviders || PROVIDER_CHAINS[taskType] || PROVIDER_CHAINS.chat;
  const filteredChain = chain.filter(key => {
    const model = AI_MODELS[key];
    return model && !excludeProviders.includes(model.provider);
  });

  let lastError = '';
  const providersTried: string[] = [];

  for (const modelKey of filteredChain) {
    const model = AI_MODELS[modelKey];
    if (!model || !isProviderConfigured(model.provider)) continue;

    providersTried.push(modelKey);

    if (providersTried.length > 1 && onProviderSwitch) {
      onProviderSwitch(providersTried[providersTried.length - 2], modelKey, lastError);
    }

    try {
      const languageModel = createModel(modelKey);
      const result = await streamText({
        model: languageModel,
        messages,
        system,
        maxTokens,
        temperature,
      });

      return {
        stream: result.textStream,
        modelKey,
        providersTried,
      };

    } catch (error: unknown) {
      lastError = error instanceof Error ? error.message : 'Unknown error';
      continue;
    }
  }

  throw new Error(`All AI streaming providers failed: ${lastError}`);
}

// ============================================================
// HELPERS
// ============================================================

function isRealKey(key: string | undefined, minLen = 30): boolean {
  return !!key && key.length >= minLen && !key.includes('_key_aqui') && !key.includes('tu_');
}

function isProviderConfigured(provider: AIProvider): boolean {
  switch (provider) {
    case 'groq':       return isRealKey(process.env.GROQ_API_KEY, 40);
    case 'gemini':     return isRealKey(process.env.GOOGLE_GENERATIVE_AI_API_KEY, 30);
    case 'deepseek':   return isRealKey(process.env.DEEPSEEK_API_KEY, 30);
    case 'openrouter': return isRealKey(process.env.OPENROUTER_API_KEY, 40);
    case 'mistral':    return isRealKey(process.env.MISTRAL_API_KEY, 28);
    case 'together':   return isRealKey(process.env.TOGETHER_API_KEY, 28);
    case 'ollama':     return true; // Local — fails gracefully if not running
    default: return false;
  }
}

function calculateCost(model: AIModel, inputTokens: number, outputTokens: number): number {
  const inputCost = (inputTokens / 1_000_000) * model.inputCostPer1M;
  const outputCost = (outputTokens / 1_000_000) * model.outputCostPer1M;
  return inputCost + outputCost;
}

async function logAIUsage(data: {
  workspaceId: string;
  taskType: AITaskType;
  modelKey: string;
  providersTried: string[];
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
  success: boolean;
}) {
  // Log to Supabase asynchronously
  try {
    const { createServerSupabase } = await import('@/lib/supabase/server');
    const supabase = await createServerSupabase();
    const model = AI_MODELS[data.modelKey];

    await supabase.from('ai_actions').insert({
      workspace_id: data.workspaceId,
      task_type: data.taskType,
      prompt: '', // Not logging full prompts for privacy
      provider_used: model?.provider || 'unknown',
      model_used: data.modelKey,
      providers_tried: data.providersTried.map(k => AI_MODELS[k]?.provider).filter(Boolean),
      input_tokens: data.inputTokens,
      output_tokens: data.outputTokens,
      total_tokens: data.totalTokens,
      cost_usd: data.costUsd,
      latency_ms: data.latencyMs,
      success: data.success,
    });
  } catch {
    // Silent fail - logging should not break the main flow
  }
}

// ============================================================
// GET FIRST AVAILABLE MODEL for a task type
// ============================================================

export function getFirstAvailableModel(taskType: AITaskType = 'chat'): LanguageModel {
  const chain = PROVIDER_CHAINS[taskType] || PROVIDER_CHAINS.chat;
  for (const modelKey of chain) {
    const model = AI_MODELS[modelKey];
    if (model && isProviderConfigured(model.provider)) {
      try { return createModel(modelKey); } catch { continue; }
    }
  }
  for (const modelKey of Object.keys(AI_MODELS)) {
    const model = AI_MODELS[modelKey];
    if (model && isProviderConfigured(model.provider)) {
      try { return createModel(modelKey); } catch { continue; }
    }
  }
  throw new Error('No AI providers configured. Add at least one API key to .env.local');
}

// ============================================================
// GET ORDERED MODEL CHAIN for fallback loops
// Returns only configured+buildable models in priority order
// ============================================================

export function getModelChain(taskType: AITaskType = 'chat'): Array<{ key: string; model: LanguageModel }> {
  const chain = PROVIDER_CHAINS[taskType] || PROVIDER_CHAINS.chat;
  const result: Array<{ key: string; model: LanguageModel }> = [];
  for (const modelKey of chain) {
    const cfg = AI_MODELS[modelKey];
    if (!cfg || !isProviderConfigured(cfg.provider)) continue;
    try {
      result.push({ key: modelKey, model: createModel(modelKey) });
    } catch { /* skip uncreatable */ }
  }
  return result;
}

// ============================================================
// STREAM TEXT WITH PROVIDER FALLBACK
// Tries each model in the chain; on 429/error moves to next
// ============================================================

export async function streamTextWithFallback(
  taskType: AITaskType,
  params: Omit<Parameters<typeof streamText>[0], 'model'>
): Promise<ReturnType<typeof streamText>> {
  const chain = getModelChain(taskType);
  if (chain.length === 0) throw new Error('No AI providers configured');

  let lastError: Error = new Error('No providers tried');
  for (const { key, model } of chain) {
    try {
      const result = await streamText({ model, maxRetries: 0, ...params } as Parameters<typeof streamText>[0]);
      return result;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message;
      const isQuotaError = msg.includes('429') || msg.includes('rate limit') || msg.includes('quota') || msg.includes('Rate limit') || msg.includes('RESOURCE_EXHAUSTED');
      console.warn(`[AI Fallback] ${key} failed${isQuotaError ? ' (quota/rate)' : ''}: ${msg.slice(0, 120)}`);
      if (!isQuotaError) throw lastError; // Non-quota errors: fail fast, don't try next
      continue; // Rate/quota: try next provider
    }
  }
  throw lastError;
}

// ============================================================
// QUICK HELPERS for common tasks
// ============================================================

export async function quickGenerate(
  taskType: AITaskType,
  prompt: string,
  systemPrompt?: string,
  workspaceId?: string
): Promise<string> {
  const result = await routeAI({
    taskType,
    messages: [{ role: 'user', content: prompt }],
    system: systemPrompt,
    workspaceId,
  });

  if (!result.success) {
    throw new Error(result.error || 'AI generation failed');
  }

  return result.text;
}
