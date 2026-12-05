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
 * Only voices whose language matches the text are considered (a Hindi voice
 * reading English, or an English voice reading Devanagari, sounds wrong), with
 * Indian voices preferred. Returns null if nothing suitable is installed, in
 * which case the browser picks a voice from `utterance.lang`.
 */
export function getIndianVoice(language: Language): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();

  // Garhwali and Kumaoni are written in Devanagari; Hindi voices read them best
  const wantsHindi = language !== 'english';
  const primaryLang = wantsHindi ? 'hi' : 'en';
  const regionLang = wantsHindi ? 'hi-IN' : 'en-IN';

  const preferredNames = wantsHindi
    ? ['Google हिन्दी', 'Microsoft Swara - Hindi (India)', 'Microsoft Hemant - Hindi (India)', 'Microsoft Kalpana - Hindi (India)']
    : ['Microsoft Heera - English (India)', 'Microsoft Ravi - English (India)', 'Microsoft Neerja', 'Google UK English Female', 'Google UK English Male'];

  const normalize = (lang: string) => lang.replace('_', '-').toLowerCase();
  const matchesLanguage = (v: SpeechSynthesisVoice) =>
    normalize(v.lang).split('-')[0] === primaryLang;

  // 1. A preferred voice that actually speaks this language
  for (const name of preferredNames) {
    const voice = voices.find(v => v.name.includes(name) && matchesLanguage(v));
    if (voice) return voice;
  }

  // 2. Any voice for the Indian variant of the language (hi-IN / en-IN)
  const regional = voices.find(v => normalize(v.lang) === regionLang.toLowerCase());
  if (regional) return regional;

  // 3. Any voice for the language at all
  const anyForLanguage = voices.find(matchesLanguage);
  if (anyForLanguage) return anyForLanguage;

  // 4. Nothing suitable: let the browser choose from utterance.lang
  return null;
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
