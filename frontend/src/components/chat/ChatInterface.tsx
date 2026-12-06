import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Send, Square, Volume2, VolumeX, X } from 'lucide-react';
import MessageBubble from './MessageBubble';
import VoiceConversationBar, { type VoiceBarLabels } from './VoiceConversationBar';
import { sendChatMessage, sendVoiceMessage, getChatSuggestions, saveMessage, submitFeedback } from '../../services/api';
import { useVoiceConversation, type ConversationEndReason, type VoiceTurnReply } from '../../hooks/useVoiceConversation';
import type { Language } from '../../types';
import type { ChatMessage, ConversationHistory } from '../../types/chat';
import { generateId } from '../../utils/helpers';
import { speechPlayer, useSpeechState } from '../../utils/speechPlayer';
import { VoiceListener } from '../../utils/voiceListener';

interface ChatInterfaceProps {
  language: Language;
}

interface ChatLabels extends VoiceBarLabels {
  subtitle: string;
  stop: string;
  askByVoice: string;
  micBlocked: string;
  micUnavailable: string;
  micNeedsHttps: string;
  idleEnded: string;
  placeholder: string;
  readAloudOn: string;
  readAloudOff: string;
  thinking: string;
  welcomeTitle: string;
  welcomeText: string;
  welcomeHint: string;
  tryThese: string;
  suggestions: string;
  send: string;
  error: string;
}

const LANGUAGE_HINT = 'English · हिंदी · गढ़वळि · कुमाऊँनी';

const ENGLISH_LABELS: ChatLabels = {
  starting: 'Starting the microphone…',
  waiting: 'Listening… speak any time',
  hearing: 'Listening…',
  speaking: 'Speaking…',
  skip: 'Skip',
  stop: 'Stop',
  interruptHint: 'Talk over the guide to interrupt. Headphones work best.',
  endConversation: 'End',
  subtitle: `Ask by voice or text in ${LANGUAGE_HINT}`,
  preparing: 'Preparing voice…',
  askByVoice: 'Start a voice conversation',
  micBlocked: 'Microphone access is blocked. Allow it from the icon in the address bar to ask by voice.',
  micUnavailable: 'Voice input is not supported in this browser.',
  micNeedsHttps: 'Voice input needs a secure (https://) address. Open this site with https:// to ask by voice.',
  idleEnded: 'Nobody spoke for a while, so I stopped listening. Tap the mic to talk again.',
  placeholder: 'Type a question, or tap the mic to talk…',
  readAloudOn: 'Reading replies aloud',
  readAloudOff: 'Replies are not read aloud',
  thinking: 'Thinking…',
  welcomeTitle: 'Namaste! Ask me anything about Uttarakhand',
  welcomeText: 'Places, temples, treks, food, weather and travel tips.',
  welcomeHint:
    'Tap the mic once and just talk, in English, Hindi, Garhwali or Kumaoni. I answer in your language when you pause, then listen again.',
  tryThese: 'Try one of these:',
  suggestions: 'Suggestions:',
  send: 'Send',
  error: 'Something went wrong',
};

const HINDI_LABELS: ChatLabels = {
  starting: 'माइक चालू हो रहा है…',
  waiting: 'सुन रहा हूँ… कभी भी बोलें',
  hearing: 'सुन रहा हूँ…',
  speaking: 'बोल रहा हूँ…',
  skip: 'आगे बढ़ें',
  stop: 'रोकें',
  interruptHint: 'बीच में बोलकर गाइड को रोक सकते हैं। हेडफ़ोन सबसे अच्छे रहते हैं।',
  endConversation: 'बातचीत बंद करें',
  subtitle: `${LANGUAGE_HINT} में बोलकर या लिखकर पूछें`,
  preparing: 'आवाज़ तैयार हो रही है…',
  askByVoice: 'बोलकर बातचीत शुरू करें',
  micBlocked: 'माइक्रोफ़ोन की अनुमति बंद है। बोलकर पूछने के लिए एड्रेस बार के आइकन से अनुमति दें।',
  micUnavailable: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।',
  micNeedsHttps: 'बोलकर पूछने के लिए सुरक्षित (https://) पता चाहिए। यह साइट https:// से खोलें।',
  idleEnded: 'कुछ देर कोई आवाज़ नहीं आई, इसलिए सुनना बंद कर दिया। फिर बात करने के लिए माइक दबाएँ।',
  placeholder: 'सवाल लिखें, या माइक दबाकर बात करें…',
  readAloudOn: 'जवाब बोलकर सुनाए जा रहे हैं',
  readAloudOff: 'जवाब बोलकर नहीं सुनाए जा रहे',
  thinking: 'सोच रहा हूँ…',
  welcomeTitle: 'नमस्ते! उत्तराखंड के बारे में कुछ भी पूछें',
  welcomeText: 'जगहें, मंदिर, ट्रेक, खाना, मौसम और यात्रा सुझाव।',
  welcomeHint:
    'माइक एक बार दबाएँ और बस बोलें, अंग्रेज़ी, हिंदी, गढ़वाली या कुमाऊँनी में। आप रुकेंगे तो मैं आपकी भाषा में जवाब दूँगा, फिर से सुनूँगा।',
  tryThese: 'इनमें से कोई पूछें:',
  suggestions: 'सुझाव:',
  send: 'भेजें',
  error: 'कुछ गड़बड़ हो गई',
};

const labelsFor = (language: Language): ChatLabels => (language === 'english' ? ENGLISH_LABELS : HINDI_LABELS);

const ChatInterface: React.FC<ChatInterfaceProps> = ({ language }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [autoSpeak, setAutoSpeak] = useState(() => localStorage.getItem('chatAutoSpeak') === 'true');
  const [notice, setNotice] = useState<string | null>(null);
  const [sessionId] = useState(() => `session-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`);

  const speech = useSpeechState();
  const labels = labelsFor(language);
  const voiceSupported = VoiceListener.isSupported();
  // Browsers remove the microphone API on plain http:// pages opened by IP
  // (e.g. from another computer on the network); explain that instead of
  // hiding the mic button.
  const voiceNeedsHttps = !voiceSupported && !window.isSecureContext;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const conversationHistoryRef = useRef<ConversationHistory[]>([]);
  const messageIdsRef = useRef<Map<string, string>>(new Map()); // local ID -> server ID
  // Language of the last answer: the fallback for short, unclear speech ("haan", "ok")
  const lastReplyLanguageRef = useRef<Language | null>(null);

  useEffect(() => {
    let cancelled = false;
    getChatSuggestions(language)
      .then((res) => {
        if (!cancelled && res.success && res.suggestions) setSuggestions(res.suggestions);
      })
      .catch((error: unknown) => console.error('Failed to load suggestions:', error));
    return () => {
      cancelled = true;
    };
  }, [language]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  useEffect(() => {
    localStorage.setItem('chatAutoSpeak', String(autoSpeak));
    if (!autoSpeak) speechPlayer.stop();
  }, [autoSpeak]);

  // Leaving the page stops any speech (the conversation hook releases the microphone)
  useEffect(() => () => speechPlayer.stop(), []);

  // ---------------------------------------------------------------- history

  const persist = useCallback(
    async (localId: string, role: 'user' | 'assistant', content: string, metadata: Record<string, unknown>) => {
      if (!localStorage.getItem('authToken')) return;
      try {
        const result = await saveMessage({ session_id: sessionId, role, content, metadata });
        if (result.success && result.data?.message?._id) {
          messageIdsRef.current.set(localId, result.data.message._id);
        }
      } catch (error) {
        console.error(`Failed to save ${role} message:`, error);
      }
    },
    [sessionId]
  );

  const addExchange = (
    question: string,
    answer: string,
    replyLanguage: Language,
    userMessageId: string,
    responseTime: number
  ): ChatMessage => {
    const assistantMessage: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: answer,
      timestamp: new Date(),
      language: replyLanguage,
    };
    setMessages((prev) => [
      ...prev.map((m) => (m.id === userMessageId ? { ...m, language: replyLanguage } : m)),
      assistantMessage,
    ]);
    lastReplyLanguageRef.current = replyLanguage;
    // Only a completed exchange becomes history, so a failed request does
    // not leave a dangling user turn behind.
    conversationHistoryRef.current.push(
      { role: 'user', content: question },
      { role: 'assistant', content: answer }
    );
    persist(assistantMessage.id, 'assistant', answer, { language: replyLanguage, response_time: responseTime });
    return assistantMessage;
  };

  const showError = (error: unknown) => {
    const text = error instanceof Error ? error.message : labels.error;
    setMessages((prev) => [
      ...prev,
      { id: generateId(), role: 'assistant', content: `⚠️ ${text}`, timestamp: new Date(), language, isError: true },
    ]);
  };

  // ---------------------------------------------------------------- typed messages

  const handleSend = async (messageText?: string) => {
    const text = (messageText ?? input).trim();
    if (!text || isLoading || conversation.active) return;

    speechPlayer.stop();
    setNotice(null);
    const userMessage: ChatMessage = { id: generateId(), role: 'user', content: text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // The backend appends the new message itself, so send the history before it
    const history = [...conversationHistoryRef.current];
    persist(userMessage.id, 'user', text, { language });

    try {
      const started = Date.now();
      const response = await sendChatMessage(text, language, history, 'text');
      if (!response.success || !response.response) {
        throw new Error(response.message || labels.error);
      }
      const replyLanguage = (response.language as Language) || language;
      const reply = addExchange(text, response.response, replyLanguage, userMessage.id, (Date.now() - started) / 1000);
      if (autoSpeak) speechPlayer.speak(reply.content, replyLanguage, reply.id);
    } catch (error) {
      showError(error);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  // ---------------------------------------------------------------- voice conversation

  /** One spoken question: transcribe and answer it, and add both to the chat */
  const sendVoiceTurn = async (audio: Blob, signal: AbortSignal): Promise<VoiceTurnReply> => {
    const started = Date.now();
    const preferred = lastReplyLanguageRef.current ?? language;
    const response = await sendVoiceMessage(audio, preferred, [...conversationHistoryRef.current], signal);
    if (signal.aborted) throw new DOMException('The conversation ended', 'AbortError');
    const replyLanguage = response.language || preferred;
    const userMessage: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: response.transcript,
      timestamp: new Date(),
      language: replyLanguage,
      viaVoice: true,
    };
    setMessages((prev) => [...prev, userMessage]);
    persist(userMessage.id, 'user', response.transcript, { language: replyLanguage, input: 'voice' });
    const reply = addExchange(response.transcript, response.response, replyLanguage, userMessage.id, (Date.now() - started) / 1000);
    return { text: reply.content, language: replyLanguage, id: reply.id };
  };

  const endNotice = (reason: ConversationEndReason, error?: unknown): string | null => {
    switch (reason) {
      case 'idle':
        return labels.idleEnded;
      case 'mic-blocked':
        return labels.micBlocked;
      case 'mic-error':
        return labels.micUnavailable;
      case 'quota':
      case 'errors':
        return error instanceof Error ? error.message : labels.error;
      default:
        return null;
    }
  };

  const conversation = useVoiceConversation({
    sendTurn: sendVoiceTurn,
    onEnd: (reason, error) => setNotice(endNotice(reason, error)),
    onTurnError: (error) => setNotice(error instanceof Error ? error.message : labels.error),
  });

  const startConversation = () => {
    if (conversation.active || isLoading) return;
    if (!voiceSupported) {
      setNotice(voiceNeedsHttps ? labels.micNeedsHttps : labels.micUnavailable);
      return;
    }
    setNotice(null);
    conversation.start();
  };

  // Esc ends the conversation, or stops speech
  const { active: conversationActive, end: endConversation } = conversation;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (conversationActive) endConversation();
      else if (speech.status !== 'idle') speechPlayer.stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [conversationActive, endConversation, speech.status]);

  const handleFeedback = async (localMessageId: string, rating: number) => {
    const serverId = messageIdsRef.current.get(localMessageId);
    if (!serverId) return;
    try {
      await submitFeedback(serverId, rating);
      setMessages((prev) => prev.map((msg) => (msg.id === localMessageId ? { ...msg, feedback: { rating } } : msg)));
    } catch (error) {
      console.error('Failed to submit feedback:', error);
    }
  };

  const busy = isLoading || conversationActive;

  return (
    <div className="flex flex-col h-[72vh] min-h-[520px] max-h-[780px] bg-[#f7f6ef] overflow-hidden">
      {/* Header */}
      <div className="bg-emerald-950 text-white px-4 py-3 shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 bg-white/20 rounded-full flex items-center justify-center border border-white/30 shrink-0">
              <span className="text-2xl" aria-hidden="true">🏔️</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-lg leading-tight">Uttarakhand AI Guide</h3>
              <p className="text-xs sm:text-sm text-emerald-100 truncate">{labels.subtitle}</p>
            </div>
          </div>
          <button
            onClick={() => setAutoSpeak((v) => !v)}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors border border-white/30 shrink-0 ${
              autoSpeak ? 'bg-white text-emerald-700' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
            aria-pressed={autoSpeak}
            title={autoSpeak ? labels.readAloudOn : labels.readAloudOff}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline">{autoSpeak ? 'Voice ON' : 'Voice OFF'}</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="relative flex-1 min-h-0">
        <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-4 chat-scrollbar" aria-live="polite">
          {messages.length === 0 ? (
            <div className="text-center mt-4 px-2">
              <button
                onClick={startConversation}
                disabled={busy}
                className="group inline-flex items-center justify-center w-24 h-24 rounded-full bg-emerald-800 shadow-xl mb-5 hover:scale-105 transition-transform disabled:opacity-60"
                aria-label={labels.askByVoice}
              >
                <Mic className="w-10 h-10 text-white" />
              </button>
              <h3 className="font-serif text-3xl sm:text-4xl text-emerald-950 mb-2">{labels.welcomeTitle}</h3>
              <p className="text-stone-600 mb-1">{labels.welcomeText}</p>
              <p className="text-sm text-stone-500 mb-6 max-w-lg mx-auto">{labels.welcomeHint}</p>
              {suggestions.length > 0 && (
                <div className="max-w-2xl mx-auto">
                  <p className="text-sm font-semibold text-stone-700 mb-3">{labels.tryThese}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {suggestions.slice(0, 4).map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => handleSend(suggestion)}
                        disabled={busy}
                        className="px-4 py-3 bg-white text-left rounded-xl shadow-sm hover:shadow-md transition-all border border-emerald-200 hover:border-emerald-400 text-sm text-stone-700 hover:text-orange-700 font-medium disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} onFeedback={handleFeedback} />
              ))}
              {isLoading && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-800 flex items-center justify-center shrink-0 shadow-md">
                    <Loader2 className="w-4 h-4 text-white animate-spin" />
                  </div>
                  <div className="bg-white rounded-2xl px-4 py-3 shadow-sm border border-emerald-200 flex items-center gap-3 text-stone-600">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 bg-rose-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                    <span className="text-sm font-medium">{labels.thinking}</span>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Bottom bar */}
      <div className="bg-white/90 border-t border-emerald-200 p-3 sm:p-4">
        {/* During a conversation the conversation bar shows the speaking state */}
        {speech.status !== 'idle' && !conversationActive && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-orange-50 to-rose-50 border border-emerald-200 px-4 py-2">
            <div className="flex items-center gap-3 text-sm font-medium text-stone-700">
              {speech.status === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
              ) : (
                <span className="flex items-end gap-0.5 h-4" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} className="eq-bar w-1 bg-rose-500 rounded-full" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </span>
              )}
              {speech.status === 'loading' ? labels.preparing : labels.speaking}
            </div>
            <button
              onClick={() => speechPlayer.stop()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              {labels.stop}
            </button>
          </div>
        )}

        {notice && (
          <div className="mb-3 flex items-start justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-sm text-amber-900" role="alert">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-amber-700 hover:text-amber-900">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {suggestions.length > 0 && messages.length > 0 && !conversationActive && (
          <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-hide">
            <span className="text-xs text-stone-500 font-medium flex items-center shrink-0">{labels.suggestions}</span>
            {suggestions.slice(0, 4).map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => handleSend(suggestion)}
                disabled={busy}
                className="px-3 py-1 text-xs bg-orange-50 text-stone-700 rounded-full hover:bg-orange-100 transition-colors disabled:opacity-50 border border-emerald-200 shrink-0"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {conversationActive ? (
          <VoiceConversationBar
            stage={conversation.stage}
            listener={conversation.listener}
            labels={labels}
            speechLoading={speech.status === 'loading'}
            onSkip={conversation.skipAnswer}
            onEnd={() => conversation.end()}
          />
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            {(voiceSupported || voiceNeedsHttps) && (
              <button
                type="button"
                onClick={startConversation}
                disabled={busy}
                className="relative w-12 h-12 shrink-0 rounded-full bg-emerald-800 text-white shadow-md hover:shadow-lg hover:scale-105 transition-all disabled:opacity-50 disabled:hover:scale-100 flex items-center justify-center"
                title={labels.askByVoice}
                aria-label={labels.askByVoice}
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={labels.placeholder}
              className="flex-1 min-w-0 px-4 py-3 border-2 border-emerald-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition-all bg-white"
              disabled={busy}
              aria-label={labels.placeholder}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="px-4 sm:px-5 py-3 bg-gradient-to-r from-orange-600 to-teal-800 text-white rounded-xl hover:from-orange-700 hover:to-rose-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all shadow-md"
              aria-label={labels.send}
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              <span className="hidden sm:inline font-medium">{labels.send}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ChatInterface;
