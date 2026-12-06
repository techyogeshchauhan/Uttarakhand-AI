/**
 * Text-to-Speech utilities
 * Handles cleaning markdown and speaking with Indian accent
 */

import type { Language } from '../types';

/**
 * Clean markdown formatting from text for speech
 * Removes markdown symbols like **, *, _, etc.
 */
export function cleanMarkdownForSpeech(text: string): string {
  let cleaned = text;
  
  // Remove code blocks
  cleaned = cleaned.replace(/```[\s\S]*?```/g, '');
  cleaned = cleaned.replace(/`[^`]+`/g, '');
  
  // Remove bold/italic markers
  cleaned = cleaned.replace(/\*\*\*(.+?)\*\*\*/g, '$1'); // Bold + Italic
  cleaned = cleaned.replace(/\*\*(.+?)\*\*/g, '$1'); // Bold
  cleaned = cleaned.replace(/\*(.+?)\*/g, '$1'); // Italic
  cleaned = cleaned.replace(/__(.+?)__/g, '$1'); // Bold (underscore)
  cleaned = cleaned.replace(/_(.+?)_/g, '$1'); // Italic (underscore)
  
  // Remove strikethrough
  cleaned = cleaned.replace(/~~(.+?)~~/g, '$1');
  
  // Remove headers (keep text only)
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
  
  // Remove links but keep text
  cleaned = cleaned.replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1');
  
  // Remove images
  cleaned = cleaned.replace(/!\[([^\]]*)\]\([^\)]+\)/g, '');
  
  // Remove blockquotes
  cleaned = cleaned.replace(/^>\s+/gm, '');
  
  // Remove horizontal rules
  cleaned = cleaned.replace(/^[-*_]{3,}$/gm, '');
  
  // Remove list markers but keep text
  cleaned = cleaned.replace(/^\s*[-*+]\s+/gm, ''); // Unordered lists
  cleaned = cleaned.replace(/^\s*\d+\.\s+/gm, ''); // Ordered lists
  
  // Remove HTML tags
  cleaned = cleaned.replace(/<[^>]+>/g, '');
  
  // Clean up extra whitespace
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n'); // Max 2 newlines
  cleaned = cleaned.replace(/\s+/g, ' '); // Multiple spaces to single
  cleaned = cleaned.trim();
  
  return cleaned;
}

/**
 * Get the best voice for the given language.
 *
 * Devanagari text (Hindi, Garhwali, Kumaoni) gets a Hindi voice. English gets
 * an Indian-English voice if one is installed, else a Hindi voice (which reads
 * English with an Indian accent) rather than a US/UK one. Returns null if
 * nothing suitable is installed; the browser then picks from `utterance.lang`.
 */
export function getIndianVoice(language: Language): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const normalize = (lang: string) => lang.replace('_', '-').toLowerCase();
  const isLang = (v: SpeechSynthesisVoice, primary: string) => normalize(v.lang).split('-')[0] === primary;
  const byName = (names: string[], primary: string) => {
    for (const name of names) {
      const voice = voices.find((v) => v.name.includes(name) && isLang(v, primary));
      if (voice) return voice;
    }
    return null;
  };

  // Natural (neural) voices first: Edge exposes Microsoft "Online (Natural)" voices
  const hindiNames = ['Microsoft Swara', 'Microsoft Madhur', 'Google हिन्दी', 'Microsoft Hemant', 'Microsoft Kalpana'];
  const indianEnglishNames = ['Microsoft Neerja', 'Microsoft Prabhat', 'Microsoft Heera', 'Microsoft Ravi'];
  const hindiVoice = () =>
    byName(hindiNames, 'hi') ||
    voices.find((v) => normalize(v.lang) === 'hi-in') ||
    voices.find((v) => isLang(v, 'hi')) ||
    null;

  // Garhwali and Kumaoni are written in Devanagari; Hindi voices read them best
  if (language !== 'english') return hindiVoice();

  // English with an Indian accent: an en-IN voice if installed...
  const indianEnglish =
    byName(indianEnglishNames, 'en') || voices.find((v) => normalize(v.lang) === 'en-in');
  if (indianEnglish) return indianEnglish;
  // ...otherwise a Hindi voice, which reads English text with an Indian accent
  // (Chrome on desktop has no en-IN voice, only US/UK ones).
  return hindiVoice() || voices.find((v) => isLang(v, 'en')) || null;
}

/** Speak pre-split chunks with the browser's built-in voices (queued, so long text is not cut off) */
export function speakChunksWithBrowser(
  chunks: string[],
  language: Language,
  callbacks: { onStart?: () => void; onEnd?: () => void } = {}
): void {
  window.speechSynthesis.cancel();
  const voice = getIndianVoice(language);
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = voice?.lang || (language === 'english' ? 'en-IN' : 'hi-IN');
    if (voice) utterance.voice = voice;
    utterance.rate = 0.95;
    if (index === 0 && callbacks.onStart) utterance.onstart = callbacks.onStart;
    if (index === chunks.length - 1 && callbacks.onEnd) utterance.onend = callbacks.onEnd;
    utterance.onerror = (e) => {
      // 'interrupted'/'canceled' happen on stop; anything else ends the queue
      if (e.error !== 'interrupted' && e.error !== 'canceled') callbacks.onEnd?.();
    };
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Speak text with Indian accent and cleaned markdown
 */
export function speakText(
  text: string,
  language: Language = 'english',
  options: {
    rate?: number;
    pitch?: number;
    volume?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): void {
  // Cancel any ongoing speech
  window.speechSynthesis.cancel();
  
  // Clean markdown from text
  const cleanedText = cleanMarkdownForSpeech(text);
  
  if (!cleanedText.trim()) {
    console.warn('No text to speak after cleaning');
    return;
  }
  
  // Create utterance
  const utterance = new SpeechSynthesisUtterance(cleanedText);
  
  // Set language
  const langMap: Record<Language, string> = {
    english: 'en-IN',
    hindi: 'hi-IN',
    garhwali: 'hi-IN', // Fallback to Hindi
    kumaoni: 'hi-IN'   // Fallback to Hindi
  };
  utterance.lang = langMap[language] || 'en-IN';
  
  // Try to set Indian voice
  const indianVoice = getIndianVoice(language);
  if (indianVoice) {
    utterance.voice = indianVoice;
    utterance.lang = indianVoice.lang;
  }
  
  // Set speech parameters
  utterance.rate = options.rate ?? 0.9;  // Slightly slower for clarity
  utterance.pitch = options.pitch ?? 1.0;
  utterance.volume = options.volume ?? 1.0;
  
  // Set callbacks
  if (options.onStart) utterance.onstart = options.onStart;
  if (options.onEnd) utterance.onend = options.onEnd;
  if (options.onError) utterance.onerror = options.onError;
  
  // Speak
  window.speechSynthesis.speak(utterance);
}

/**
 * Stop any ongoing speech
 */
export function stopSpeaking(): void {
  window.speechSynthesis.cancel();
}

/**
 * Check if speech synthesis is supported
 */
export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Load voices (needed for some browsers)
 * Call this on app initialization
 */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      resolve(voices);
      return;
    }
    
    // Wait for voices to load
    window.speechSynthesis.onvoiceschanged = () => {
      resolve(window.speechSynthesis.getVoices());
    };
  });
}
