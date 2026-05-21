// ============================================================
// AI PROVIDERS - Unified configuration for all free/cheap models
// ============================================================

export type AIProvider =
  | 'groq'
  | 'gemini'
  | 'deepseek'
  | 'openrouter'
  | 'ollama'
  | 'mistral'
  | 'together'
  | 'openai'
  | 'claude';

export type AITaskType =
  | 'scrum'
  | 'meeting'
  | 'mail'
  | 'notification'
  | 'analytics'
  | 'chat'
  | 'code'
  | 'summary'
  | 'risk'
  | 'embedding';

export interface AIModel {
  provider: AIProvider;
  modelId: string;
  displayName: string;
  contextWindow: number;
  inputCostPer1M: number;  // USD per 1M input tokens (0 = free)
  outputCostPer1M: number;
  maxOutputTokens: number;
  isFree: boolean;
  isLocal: boolean;
  capabilities: string[];
  speedRating: number; // 1-5 (5 = fastest)
  qualityRating: number; // 1-5 (5 = best quality)
}

// ============================================================
// ALL AVAILABLE MODELS (Free & Cheap First)
// ============================================================

export const AI_MODELS: Record<string, AIModel> = {
  // ── GROQ (Free tier, ultra-fast) ──────────────────────────
  'groq:llama-3.3-70b-versatile': {
    provider: 'groq', modelId: 'llama-3.3-70b-versatile',
    displayName: 'Llama 3.3 70B (Groq)',
    contextWindow: 128000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 32768, isFree: true, isLocal: false,
    capabilities: ['chat', 'analysis', 'code', 'reasoning'],
    speedRating: 5, qualityRating: 4,
  },
  'groq:mixtral-8x7b-32768': {
    provider: 'groq', modelId: 'mixtral-8x7b-32768',
    displayName: 'Mixtral 8x7B (Groq)',
    contextWindow: 32768, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 32768, isFree: true, isLocal: false,
    capabilities: ['chat', 'multilingual', 'instructions'],
    speedRating: 5, qualityRating: 4,
  },
  'groq:gemma2-9b-it': {
    provider: 'groq', modelId: 'gemma2-9b-it',
    displayName: 'Gemma 2 9B (Groq)',
    contextWindow: 8192, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['chat', 'simple-tasks', 'fast'],
    speedRating: 5, qualityRating: 3,
  },
  'groq:llama-3.1-8b-instant': {
    provider: 'groq', modelId: 'llama-3.1-8b-instant',
    displayName: 'Llama 3.1 8B Instant (Groq)',
    contextWindow: 128000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8000, isFree: true, isLocal: false,
    capabilities: ['chat', 'notifications', 'simple-tasks'],
    speedRating: 5, qualityRating: 3,
  },

  // ── GOOGLE GEMINI (Free tier, very generous) ──────────────
  'gemini:gemini-2.0-flash': {
    provider: 'gemini', modelId: 'gemini-2.0-flash',
    displayName: 'Gemini 2.0 Flash',
    contextWindow: 1000000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['chat', 'analysis', 'multimodal', 'long-context', 'code'],
    speedRating: 5, qualityRating: 5,
  },
  'gemini:gemini-1.5-flash': {
    provider: 'gemini', modelId: 'gemini-1.5-flash',
    displayName: 'Gemini 1.5 Flash',
    contextWindow: 1000000, inputCostPer1M: 0.075, outputCostPer1M: 0.30,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['chat', 'analysis', 'multimodal', 'long-context'],
    speedRating: 4, qualityRating: 4,
  },
  'gemini:gemini-1.5-pro': {
    provider: 'gemini', modelId: 'gemini-1.5-pro',
    displayName: 'Gemini 1.5 Pro',
    contextWindow: 2000000, inputCostPer1M: 3.50, outputCostPer1M: 10.50,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['chat', 'complex-analysis', 'multimodal', 'long-context'],
    speedRating: 3, qualityRating: 5,
  },

  // ── DEEPSEEK (Ultra cheap, excellent reasoning) ───────────
  'deepseek:deepseek-chat': {
    provider: 'deepseek', modelId: 'deepseek-chat',
    displayName: 'DeepSeek V3',
    contextWindow: 64000, inputCostPer1M: 0.27, outputCostPer1M: 1.10,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['chat', 'code', 'reasoning', 'analysis'],
    speedRating: 3, qualityRating: 5,
  },
  'deepseek:deepseek-reasoner': {
    provider: 'deepseek', modelId: 'deepseek-reasoner',
    displayName: 'DeepSeek R1',
    contextWindow: 64000, inputCostPer1M: 0.55, outputCostPer1M: 2.19,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['complex-reasoning', 'analysis', 'code', 'math'],
    speedRating: 2, qualityRating: 5,
  },

  // ── OPENROUTER (Free models via aggregator) ───────────────
  'openrouter:deepseek/deepseek-r1:free': {
    provider: 'openrouter', modelId: 'deepseek/deepseek-r1:free',
    displayName: 'DeepSeek R1 (Free via OpenRouter)',
    contextWindow: 64000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['reasoning', 'analysis', 'code'],
    speedRating: 2, qualityRating: 5,
  },
  'openrouter:meta-llama/llama-3.3-70b-instruct:free': {
    provider: 'openrouter', modelId: 'meta-llama/llama-3.3-70b-instruct:free',
    displayName: 'Llama 3.3 70B (Free via OpenRouter)',
    contextWindow: 128000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['chat', 'analysis', 'code'],
    speedRating: 3, qualityRating: 4,
  },
  'openrouter:google/gemma-2-9b-it:free': {
    provider: 'openrouter', modelId: 'google/gemma-2-9b-it:free',
    displayName: 'Gemma 2 9B (Free via OpenRouter)',
    contextWindow: 8192, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['chat', 'simple-tasks'],
    speedRating: 4, qualityRating: 3,
  },
  'openrouter:mistralai/mistral-7b-instruct:free': {
    provider: 'openrouter', modelId: 'mistralai/mistral-7b-instruct:free',
    displayName: 'Mistral 7B (Free via OpenRouter)',
    contextWindow: 32768, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: false,
    capabilities: ['chat', 'instructions', 'summarization'],
    speedRating: 4, qualityRating: 3,
  },
  'openrouter:openchat/openchat-7b:free': {
    provider: 'openrouter', modelId: 'openchat/openchat-7b:free',
    displayName: 'OpenChat 7B (Free)',
    contextWindow: 8192, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 4096, isFree: true, isLocal: false,
    capabilities: ['chat', 'simple-tasks'],
    speedRating: 4, qualityRating: 3,
  },

  // ── MISTRAL (Free tier) ───────────────────────────────────
  'mistral:open-mistral-7b': {
    provider: 'mistral', modelId: 'open-mistral-7b',
    displayName: 'Mistral 7B',
    contextWindow: 32768, inputCostPer1M: 0.25, outputCostPer1M: 0.25,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['chat', 'summarization', 'meeting'],
    speedRating: 4, qualityRating: 3,
  },
  'mistral:mistral-small-latest': {
    provider: 'mistral', modelId: 'mistral-small-latest',
    displayName: 'Mistral Small',
    contextWindow: 32768, inputCostPer1M: 1.0, outputCostPer1M: 3.0,
    maxOutputTokens: 8192, isFree: false, isLocal: false,
    capabilities: ['chat', 'analysis', 'multilingual'],
    speedRating: 4, qualityRating: 4,
  },

  // ── OLLAMA (Local, 100% free) ─────────────────────────────
  'ollama:llama3.2': {
    provider: 'ollama', modelId: 'llama3.2',
    displayName: 'Llama 3.2 (Local)',
    contextWindow: 128000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: true,
    capabilities: ['chat', 'analysis', 'code'],
    speedRating: 3, qualityRating: 4,
  },
  'ollama:qwen2.5': {
    provider: 'ollama', modelId: 'qwen2.5',
    displayName: 'Qwen 2.5 (Local)',
    contextWindow: 32768, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: true,
    capabilities: ['chat', 'multilingual', 'code', 'reasoning'],
    speedRating: 3, qualityRating: 4,
  },
  'ollama:mistral': {
    provider: 'ollama', modelId: 'mistral',
    displayName: 'Mistral (Local)',
    contextWindow: 32768, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: true,
    capabilities: ['chat', 'summarization', 'meeting'],
    speedRating: 3, qualityRating: 3,
  },
  'ollama:gemma2': {
    provider: 'ollama', modelId: 'gemma2',
    displayName: 'Gemma 2 (Local)',
    contextWindow: 8192, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 4096, isFree: true, isLocal: true,
    capabilities: ['chat', 'simple-tasks', 'notifications'],
    speedRating: 4, qualityRating: 3,
  },
  'ollama:deepseek-r1': {
    provider: 'ollama', modelId: 'deepseek-r1',
    displayName: 'DeepSeek R1 (Local)',
    contextWindow: 32768, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: true,
    capabilities: ['reasoning', 'analysis', 'complex-tasks'],
    speedRating: 2, qualityRating: 5,
  },
  'ollama:phi3.5': {
    provider: 'ollama', modelId: 'phi3.5',
    displayName: 'Phi 3.5 (Local)',
    contextWindow: 128000, inputCostPer1M: 0, outputCostPer1M: 0,
    maxOutputTokens: 8192, isFree: true, isLocal: true,
    capabilities: ['chat', 'code', 'analysis'],
    speedRating: 4, qualityRating: 3,
  },
};

// ============================================================
// PROVIDER CHAINS PER TASK TYPE
// Priority: Free first, then cheap, then expensive
// Fallback: If provider fails, try next in chain
// ============================================================

export const PROVIDER_CHAINS: Record<AITaskType, string[]> = {
  scrum: [
    'gemini:gemini-2.0-flash',
    'deepseek:deepseek-chat',
    'openrouter:deepseek/deepseek-r1:free',
    'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    'groq:llama-3.3-70b-versatile',
    'ollama:qwen2.5',
    'ollama:llama3.2',
  ],
  meeting: [
    'gemini:gemini-2.0-flash',
    'deepseek:deepseek-chat',
    'openrouter:mistralai/mistral-7b-instruct:free',
    'mistral:open-mistral-7b',
    'groq:mixtral-8x7b-32768',
    'ollama:mistral',
    'ollama:llama3.2',
  ],
  mail: [
    'gemini:gemini-2.0-flash',
    'openrouter:google/gemma-2-9b-it:free',
    'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    'groq:gemma2-9b-it',
    'ollama:gemma2',
    'ollama:llama3.2',
  ],
  notification: [
    'gemini:gemini-2.0-flash',
    'openrouter:google/gemma-2-9b-it:free',
    'groq:llama-3.1-8b-instant',
    'ollama:gemma2',
    'ollama:phi3.5',
  ],
  analytics: [
    'gemini:gemini-2.0-flash',
    'openrouter:deepseek/deepseek-r1:free',
    'deepseek:deepseek-reasoner',
    'gemini:gemini-1.5-pro',
    'groq:llama-3.3-70b-versatile',
    'ollama:deepseek-r1',
    'ollama:llama3.2',
  ],
  chat: [
    'gemini:gemini-2.0-flash',
    'groq:llama-3.3-70b-versatile',
    'groq:llama-3.1-8b-instant',
    'groq:gemma2-9b-it',
    'deepseek:deepseek-chat',
    'openrouter:deepseek/deepseek-r1:free',
    'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    'mistral:open-mistral-7b',
    'ollama:llama3.2',
    'ollama:qwen2.5',
  ],
  code: [
    'deepseek:deepseek-chat',
    'gemini:gemini-2.0-flash',
    'openrouter:deepseek/deepseek-r1:free',
    'groq:llama-3.3-70b-versatile',
    'ollama:deepseek-r1',
    'ollama:qwen2.5',
  ],
  summary: [
    'gemini:gemini-2.0-flash',
    'deepseek:deepseek-chat',
    'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    'mistral:open-mistral-7b',
    'groq:mixtral-8x7b-32768',
    'ollama:mistral',
  ],
  risk: [
    'gemini:gemini-2.0-flash',
    'openrouter:deepseek/deepseek-r1:free',
    'deepseek:deepseek-reasoner',
    'groq:llama-3.3-70b-versatile',
    'ollama:deepseek-r1',
  ],
  embedding: [
    'ollama:nomic-embed-text',
  ],
};
