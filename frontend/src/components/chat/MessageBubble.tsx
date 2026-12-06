import React, { useState } from 'react';
import { User, Bot, Volume2, Square, Loader2, ThumbsUp, ThumbsDown, Mic } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import type { ChatMessage } from '../../types/chat';
import { speechPlayer, useSpeechState } from '../../utils/speechPlayer';
import type { Language } from '../../types';

const LANGUAGE_NAMES: Record<string, string> = {
  english: 'English',
  hindi: 'हिंदी',
  garhwali: 'गढ़वळि',
  kumaoni: 'कुमाऊँनी',
};

interface MessageBubbleProps {
  message: ChatMessage;
  onFeedback?: (messageId: string, rating: number) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, onFeedback }) => {
  const isUser = message.role === 'user';
  const speech = useSpeechState();
  const isThisMessage = speech.id === message.id && speech.status !== 'idle';
  const [feedback, setFeedback] = useState<number | null>(message.feedback?.rating || null);

  const handleSpeak = () => {
    if (isThisMessage) {
      speechPlayer.stop();
      return;
    }
    speechPlayer.speak(message.content, (message.language as Language) || 'english', message.id);
  };

  const handleFeedback = async (rating: number) => {
    if (!message.id) return;
    
    setFeedback(rating);
    if (onFeedback) {
      onFeedback(message.id, rating);
    }
  };

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-md">
          <Bot className="w-5 h-5 text-white" />
        </div>
      )}
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-md transition-all ${
          isUser
            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
            : 'bg-white text-gray-800 border border-gray-200'
        }`}
      >
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap leading-relaxed">
            {message.viaVoice && <Mic className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 opacity-80" aria-label="Asked by voice" />}
            {message.content}
          </p>
        ) : (
          <div className="prose prose-sm max-w-none prose-headings:mt-2 prose-headings:mb-1 prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0">
            <ReactMarkdown
              components={{
                p: ({ children }) => <p className="text-sm mb-2 last:mb-0 leading-relaxed">{children}</p>,
                h1: ({ children }) => <h1 className="text-lg font-bold mb-2 text-gray-800">{children}</h1>,
                h2: ({ children }) => <h2 className="text-base font-bold mb-1 text-gray-800">{children}</h2>,
                h3: ({ children }) => <h3 className="text-sm font-bold mb-1 text-gray-700">{children}</h3>,
                ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-1">{children}</ul>,
                ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-1">{children}</ol>,
                li: ({ children }) => <li className="text-sm">{children}</li>,
                strong: ({ children }) => <strong className="font-semibold text-gray-900">{children}</strong>,
                em: ({ children }) => <em className="italic text-gray-700">{children}</em>,
                code: ({ children }) => (
                  <code className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs font-mono">{children}</code>
                ),
                pre: ({ children }) => (
                  <pre className="bg-gray-50 p-3 rounded-lg text-xs overflow-x-auto border border-gray-200 my-2">{children}</pre>
                ),
                a: ({ children, href }) => (
                  <a href={href} className="text-blue-600 hover:text-blue-700 underline" target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}
        <div className="flex items-center justify-between mt-2 gap-3">
          <p
            className={`text-xs ${
              isUser ? 'text-white/70' : 'text-gray-500'
            }`}
          >
            {message.timestamp.toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
          {!isUser && message.language && LANGUAGE_NAMES[message.language] && !message.isError && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-emerald-200">
              {LANGUAGE_NAMES[message.language]}
            </span>
          )}
          {!isUser && !message.isError && (
            <div className="flex items-center gap-1 ml-auto">
              <button
                onClick={handleSpeak}
                className={`p-1.5 rounded-lg transition-all ${
                  isThisMessage ? 'bg-rose-50 hover:bg-rose-100' : 'hover:bg-gray-100'
                }`}
                title={isThisMessage ? 'Stop speaking' : 'Read aloud'}
                aria-label={isThisMessage ? 'Stop speaking' : 'Read aloud'}
              >
                {isThisMessage && speech.status === 'loading' ? (
                  <Loader2 className="w-4 h-4 text-rose-500 animate-spin" />
                ) : isThisMessage ? (
                  <Square className="w-4 h-4 text-emerald-700 fill-current" />
                ) : (
                  <Volume2 className="w-4 h-4 text-gray-600" />
                )}
              </button>
              <button
                onClick={() => handleFeedback(1)}
                className={`p-1.5 rounded-lg transition-all ${
                  feedback === 1
                    ? 'bg-emerald-100 text-emerald-600'
                    : 'hover:bg-gray-100 text-gray-600'
                }`}
                title="Like this response"
                aria-label="Like this response"
              >
                <ThumbsUp className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleFeedback(-1)}
                className={`p-1.5 rounded-lg transition-all ${
                  feedback === -1
                    ? 'bg-red-100 text-red-600'
                    : 'hover:bg-gray-100 text-gray-600'
                }`}
                title="Dislike this response"
                aria-label="Dislike this response"
              >
                <ThumbsDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      {isUser && (
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gray-400 to-gray-600 flex items-center justify-center flex-shrink-0 shadow-md">
          <User className="w-5 h-5 text-white" />
        </div>
      )}
    </div>
  );
};

export default MessageBubble;

