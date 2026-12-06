/**
 * One shared speaker for the whole app, so only one thing talks at a time and
 * a single Stop silences everything.
 *
 * Uses Gemini's natural Indian-accent voices (via /api/chat/speak), a few
 * sentences at a time so speech starts quickly: the next chunk is fetched
 * while the current one plays. Falls back to the browser's built-in voices if
 * the natural voice is unavailable.
 */
import { useSyncExternalStore } from 'react';
import { fetchSpeech, SpeechUnavailableError } from '../services/api';
import type { Language } from '../types';
import { cleanMarkdownForSpeech, speakChunksWithBrowser, stopSpeaking as stopBrowserSpeech } from './textToSpeech';

export type SpeechStatus = 'idle' | 'loading' | 'speaking';
export interface SpeechState {
  status: SpeechStatus;
  /** Which message is being spoken, so its button can show a Stop state */
  id: string | null;
}
export type VoiceEngine = 'natural' | 'browser';

const ENGINE_KEY = 'voiceEngine';
// After the natural voice fails, use the browser voice straight away for a while
// instead of waiting on a request that will fail again
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000;
const ERROR_COOLDOWN_MS = 60 * 1000;
let naturalVoiceBlockedUntil = 0;
const FIRST_CHUNK_CHARS = 160;
const CHUNK_CHARS = 280;

export function getVoiceEngine(): VoiceEngine {
  return localStorage.getItem(ENGINE_KEY) === 'browser' ? 'browser' : 'natural';
}

export function setVoiceEngine(engine: VoiceEngine): void {
  localStorage.setItem(ENGINE_KEY, engine);
}

/**
 * Split text into speakable chunks at sentence ends (including the Devanagari
 * danda). The first chunk is kept short so the first audio arrives quickly.
 */
export function splitForSpeech(text: string): string[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const limit = chunks.length === 0 ? FIRST_CHUNK_CHARS : CHUNK_CHARS;
    if (current && (current + ' ' + sentence).length > limit) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) chunks.push(current);

  // A single very long sentence: break it at commas or spaces
  return chunks.flatMap((chunk) => {
    if (chunk.length <= CHUNK_CHARS * 1.5) return [chunk];
    const parts: string[] = [];
    let rest = chunk;
    while (rest.length > CHUNK_CHARS) {
      let cut = rest.lastIndexOf(',', CHUNK_CHARS);
      if (cut < CHUNK_CHARS / 2) cut = rest.lastIndexOf(' ', CHUNK_CHARS);
      if (cut <= 0) cut = CHUNK_CHARS;
      parts.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1);
    }
    if (rest.trim()) parts.push(rest.trim());
    return parts;
  });
}

class SpeechPlayer {
  private state: SpeechState = { status: 'idle', id: null };
  private listeners = new Set<() => void>();
  private session = 0;
  private audio: HTMLAudioElement | null = null;
  private controller: AbortController | null = null;
  private resolvePlayback: ((finished: boolean) => void) | null = null;
  private finishSpeech: (() => void) | null = null;
  private objectUrls: string[] = [];

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private setState(next: SpeechState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }

  /**
   * Speak text, stopping anything already playing. Resolves once this speech
   * is over for any reason: finished, stopped, or failed.
   */
  speak(text: string, language: Language, id: string | null = null): Promise<void> {
    this.stop();
    const session = ++this.session;
    const chunks = splitForSpeech(cleanMarkdownForSpeech(text));
    if (chunks.length === 0) return Promise.resolve();

    const over = new Promise<void>((resolve) => {
      this.finishSpeech = resolve;
    });
    this.setState({ status: 'loading', id });
    this.run(chunks, language, id, session).catch(() => {
      if (session === this.session) this.reset();
    });
    return over;
  }

  private async run(chunks: string[], language: Language, id: string | null, session: number): Promise<void> {
    if (getVoiceEngine() === 'browser' || Date.now() < naturalVoiceBlockedUntil) {
      this.speakWithBrowser(chunks, language, id, session);
      return;
    }

    const controller = new AbortController();
    this.controller = controller;
    const load = (i: number) =>
      fetchSpeech(chunks[i], language, controller.signal).then((blob) => {
        const url = URL.createObjectURL(blob);
        this.objectUrls.push(url);
        return url;
      });

    let pending: Promise<string> | null = load(0);
    for (let i = 0; i < chunks.length; i++) {
      let url: string;
      try {
        url = await pending!;
      } catch (error) {
        if (session !== this.session) return; // stopped while loading
        const quota = error instanceof SpeechUnavailableError && error.status === 429;
        naturalVoiceBlockedUntil = Date.now() + (quota ? QUOTA_COOLDOWN_MS : ERROR_COOLDOWN_MS);
        // Natural voice unavailable: say the rest with the browser's voice
        this.speakWithBrowser(chunks.slice(i), language, id, session);
        return;
      }
      if (session !== this.session) return;

      // Fetch the next chunk while this one plays
      pending = i + 1 < chunks.length ? load(i + 1) : null;
      pending?.catch(() => undefined);

      this.setState({ status: 'speaking', id });
      const finished = await this.play(url);
      if (!finished || session !== this.session) return;
    }
    if (session === this.session) this.reset();
  }

  private play(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.audio = audio;
      this.resolvePlayback = resolve;
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    }).then((finished) => {
      this.resolvePlayback = null;
      if (!finished && this.audio) this.reset();
      return finished as boolean;
    });
  }

  private speakWithBrowser(chunks: string[], language: Language, id: string | null, session: number) {
    if (!('speechSynthesis' in window)) {
      this.reset();
      return;
    }
    speakChunksWithBrowser(chunks, language, {
      onStart: () => {
        if (session === this.session) this.setState({ status: 'speaking', id });
      },
      onEnd: () => {
        if (session === this.session) this.reset();
      },
    });
  }

  /** Stop speaking immediately */
  stop(): void {
    this.session++;
    this.controller?.abort();
    this.controller = null;
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
    }
    this.resolvePlayback?.(false);
    if ('speechSynthesis' in window) stopBrowserSpeech();
    this.reset();
  }

  private reset() {
    this.audio = null;
    this.objectUrls.forEach((u) => URL.revokeObjectURL(u));
    this.objectUrls = [];
    if (this.state.status !== 'idle') this.setState({ status: 'idle', id: null });
    const finish = this.finishSpeech;
    this.finishSpeech = null;
    finish?.();
  }
}

export const speechPlayer = new SpeechPlayer();

/** React hook: the current speaking state */
export function useSpeechState(): SpeechState {
  return useSyncExternalStore(speechPlayer.subscribe, speechPlayer.getState);
}
