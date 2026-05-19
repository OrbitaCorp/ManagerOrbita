'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Bot, Send, Sparkles, User, RefreshCw, Zap, Video,
  AlertTriangle, BarChart3, Target, CheckCircle2, Copy, ThumbsUp,
  Cpu, ChevronDown, Paperclip, Mic
} from 'lucide-react';
import { formatRelative, cn } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Message {
  id: string;
  content: string;
  is_ai_response: boolean;
  ai_model?: string;
  ai_provider?: string;
  created_at: string;
}

const QUICK_COMMANDS = [
  { label: '🚀 Crear sprint', command: 'Crea un sprint de 2 semanas con IA' },
  { label: '🔍 Detectar blockers', command: 'Detecta los blockers del sprint actual' },
  { label: '📊 Resumen daily', command: 'Genera el resumen del daily standup de hoy' },
  { label: '📈 Velocidad del equipo', command: 'Calcula la velocidad del equipo' },
  { label: '🎯 Detectar riesgo', command: 'Analiza el riesgo del sprint actual' },
  { label: '😰 Burnout check', command: 'Detecta riesgo de burnout en el equipo' },
  { label: '📝 Retrospectiva', command: 'Genera la retrospectiva Scrum del sprint' },
  { label: '💼 Insights ejecutivos', command: 'Genera insights ejecutivos semanales' },
];

interface AIChatProps {
  workspaceId: string;
  channelId: string;
  userId: string;
  initialMessages?: Message[];
}

export function AIChatInterface({ workspaceId, channelId, userId, initialMessages = [] }: AIChatProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [modelUsed, setModelUsed] = useState('');
  const [showCommands, setShowCommands] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, streamingText, scrollToBottom]);

  const sendMessage = async (text?: string) => {
    const msgText = text || input;
    if (!msgText.trim() || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      content: msgText,
      is_ai_response: false,
      created_at: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setStreamingText('');
    setShowCommands(false);

    const conversationMessages = [...messages, userMsg].slice(-10).map(m => ({
      role: m.is_ai_response ? 'assistant' : 'user',
      content: m.content,
    }));

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversationMessages,
          workspaceId,
          channelId,
        }),
      });

      if (!res.ok || !res.body) throw new Error('Stream error');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let usedModel = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.text) {
                fullText += data.text;
                setStreamingText(fullText);
              }
              if (data.done && data.modelUsed) {
                usedModel = data.modelUsed;
                setModelUsed(data.modelUsed);
              }
            } catch {}
          }
        }
      }

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        content: fullText,
        is_ai_response: true,
        ai_model: usedModel,
        created_at: new Date().toISOString(),
      };
      setMessages(prev => [...prev, aiMsg]);
      setStreamingText('');

    } catch {
      toast.error('Error al conectar con la IA');
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        content: 'Lo siento, hubo un error al procesar tu solicitud. Por favor intenta de nuevo.',
        is_ai_response: true,
        created_at: new Date().toISOString(),
      }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const copyMessage = (content: string) => {
    navigator.clipboard.writeText(content);
    toast.success('Copiado al portapapeles');
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border px-6 py-3 flex items-center gap-3 bg-card flex-shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
          <Bot size={18} className="text-white" />
        </div>
        <div>
          <h1 className="font-semibold text-sm">Orbi — AI Assistant</h1>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <p className="text-xs text-muted-foreground">
              {modelUsed ? `Usando ${modelUsed}` : 'Groq · Gemini · DeepSeek · Ollama activos'}
            </p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="ai-badge">
            <Sparkles size={10} />
            AI-Native
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4 space-y-4">
        {messages.length === 0 && !streamingText && (
          <div className="flex flex-col items-center justify-center h-full text-center px-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mb-4">
              <Bot size={32} className="text-white" />
            </div>
            <h2 className="text-xl font-bold mb-2">Hola, soy Orbi 👋</h2>
            <p className="text-muted-foreground text-sm max-w-md mb-8">
              Tu Scrum Master virtual y asistente IA. Puedo crear sprints, asignar tareas,
              detectar blockers, generar reportes y mucho más.
            </p>
            <div className="grid grid-cols-2 gap-2 w-full max-w-lg">
              {QUICK_COMMANDS.slice(0, 6).map(({ label, command }) => (
                <button
                  key={label}
                  onClick={() => sendMessage(command)}
                  className="p-2.5 text-left rounded-lg border border-border hover:bg-muted/50 hover:border-indigo-500/50 transition-all text-xs text-muted-foreground hover:text-foreground"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          <div key={msg.id} className={cn('flex gap-3 animate-fade-in', msg.is_ai_response ? '' : 'flex-row-reverse')}>
            {/* Avatar */}
            <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5',
              msg.is_ai_response
                ? 'bg-gradient-to-br from-indigo-500 to-purple-600'
                : 'bg-gradient-to-br from-gray-600 to-gray-700'
            )}>
              {msg.is_ai_response
                ? <Bot size={14} className="text-white" />
                : <User size={14} className="text-white" />
              }
            </div>

            {/* Message */}
            <div className={cn('max-w-[80%] group', msg.is_ai_response ? '' : 'items-end flex flex-col')}>
              <div className={cn(
                'rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                msg.is_ai_response
                  ? 'bg-muted text-foreground rounded-tl-sm'
                  : 'bg-indigo-500 text-white rounded-tr-sm'
              )}>
                {msg.is_ai_response ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-li:my-0.5"
                  >
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  <p>{msg.content}</p>
                )}
              </div>

              {/* Message footer */}
              <div className={cn('flex items-center gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity', msg.is_ai_response ? '' : 'flex-row-reverse')}>
                <span className="text-xs text-muted-foreground">{formatRelative(msg.created_at)}</span>
                {msg.ai_model && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Cpu size={10} />
                    {msg.ai_model}
                  </span>
                )}
                {msg.is_ai_response && (
                  <button onClick={() => copyMessage(msg.content)} className="p-0.5 hover:text-foreground text-muted-foreground transition-colors">
                    <Copy size={11} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* Streaming message */}
        {streamingText && (
          <div className="flex gap-3 animate-fade-in">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Bot size={14} className="text-white" />
            </div>
            <div className="max-w-[80%] bg-muted rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm leading-relaxed">
              <ReactMarkdown remarkPlugins={[remarkGfm]} className="prose prose-sm dark:prose-invert max-w-none">
                {streamingText}
              </ReactMarkdown>
              <span className="inline-block w-1 h-4 bg-indigo-500 animate-pulse ml-0.5" />
            </div>
          </div>
        )}

        {loading && !streamingText && (
          <div className="flex gap-3 animate-fade-in">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
              <Bot size={14} className="text-white" />
            </div>
            <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Commands Dropdown */}
      {showCommands && (
        <div className="mx-4 mb-2 bg-card border border-border rounded-xl shadow-lg overflow-hidden animate-fade-in">
          <div className="p-2 border-b border-border">
            <p className="text-xs font-medium text-muted-foreground px-2">Comandos rápidos</p>
          </div>
          <div className="p-2 max-h-48 overflow-y-auto scrollbar-thin">
            {QUICK_COMMANDS.map(({ label, command }) => (
              <button
                key={label}
                onClick={() => { sendMessage(command); setShowCommands(false); }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-muted/50 rounded-lg transition-colors"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-border p-4 bg-card flex-shrink-0">
        <div className="flex items-end gap-2 max-w-4xl mx-auto">
          <button
            onClick={() => setShowCommands(!showCommands)}
            className={cn('p-2.5 rounded-lg border border-border hover:bg-muted/50 transition-colors flex-shrink-0',
              showCommands ? 'bg-indigo-500/10 border-indigo-500/50 text-indigo-500' : 'text-muted-foreground'
            )}
            title="Comandos rápidos"
          >
            <Sparkles size={16} />
          </button>

          <div className="flex-1 relative">
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="@IA crea sprint / detecta blockers / resume reunión..."
              disabled={loading}
              className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all disabled:opacity-50 pr-10"
            />
          </div>

          <button
            onClick={() => sendMessage()}
            disabled={loading || !input.trim()}
            className="p-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity flex-shrink-0"
          >
            {loading ? <RefreshCw size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground text-center mt-2">
          Usa <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">@IA</kbd> o <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">@Orbi</kbd> para comandos directos
        </p>
      </div>
    </div>
  );
}
