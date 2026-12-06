/**
 * Hands-free voice conversation: tap once, then just talk.
 *
 * Listen → (user pauses) → send what they said → speak the answer → listen
 * again, until the user ends it or stops talking. Talking while the guide
 * speaks interrupts it and starts the next question.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/api';
import type { Language } from '../types';
import { speechPlayer } from '../utils/speechPlayer';
import { VoiceListener } from '../utils/voiceListener';

export type ConversationStage =
  | 'off'
  | 'starting' // opening the microphone
  | 'waiting' // listening, nobody talking yet
  | 'hearing' // the user is talking
  | 'thinking' // waiting for the answer
  | 'speaking'; // the guide is answering

export type ConversationEndReason = 'user' | 'idle' | 'quota' | 'errors' | 'mic-blocked' | 'mic-error';

export interface VoiceTurnReply {
  text: string;
  language: Language;
  /** Message id, so its bubble shows the speaking state */
  id: string;
}

interface Options {
  /** Send one spoken question and return the answer to speak */
  sendTurn: (audio: Blob, signal: AbortSignal) => Promise<VoiceTurnReply>;
  /** The conversation ended on its own or because of a problem (not called for 'user') */
  onEnd?: (reason: ConversationEndReason, error?: unknown) => void;
  /** One question failed but the conversation goes on */
  onTurnError?: (error: unknown) => void;
}

// End the conversation after this many failed questions in a row
const MAX_FAILURES = 2;

export function useVoiceConversation(options: Options) {
  const [stage, setStageState] = useState<ConversationStage>('off');
  const [listener, setListener] = useState<VoiceListener | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const stageRef = useRef<ConversationStage>('off');
  const listenerRef = useRef<VoiceListener | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const failuresRef = useRef(0);
  // Bumped whenever the current turn is superseded (barge-in, end), so async
  // work from the old turn knows to stop
  const turnRef = useRef(0);

  const setStage = (next: ConversationStage) => {
    stageRef.current = next;
    setStageState(next);
  };

  const teardown = useCallback(() => {
    turnRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    listenerRef.current?.close();
    listenerRef.current = null;
    setListener(null);
    if (stageRef.current === 'speaking') speechPlayer.stop();
    setStage('off');
  }, []);

  const end = useCallback(
    (reason: ConversationEndReason = 'user', error?: unknown) => {
      if (stageRef.current === 'off') return;
      teardown();
      if (reason !== 'user') optionsRef.current.onEnd?.(reason, error);
    },
    [teardown]
  );

  const listenAgain = () => {
    listenerRef.current?.setMode('listen');
    setStage('waiting');
  };

  const handleSpeechStart = () => {
    if (stageRef.current === 'speaking') {
      // The user talked over the guide: stop it and take the new question
      turnRef.current++;
      speechPlayer.stop();
      listenerRef.current?.setMode('listen');
    }
    setStage('hearing');
  };

  const handleUtterance = async (audio: Blob) => {
    const active = listenerRef.current;
    if (!active) return;
    const turn = ++turnRef.current;
    active.setMode('paused');
    setStage('thinking');

    const controller = new AbortController();
    abortRef.current = controller;
    let reply: VoiceTurnReply;
    try {
      reply = await optionsRef.current.sendTurn(audio, controller.signal);
    } catch (error) {
      if (turn !== turnRef.current) return;
      if (error instanceof ApiError && error.code === 'no_speech') {
        // Background noise mistaken for speech: just keep listening
        listenAgain();
        return;
      }
      if (error instanceof ApiError && error.status === 429) {
        end('quota', error);
        return;
      }
      failuresRef.current++;
      if (failuresRef.current >= MAX_FAILURES) {
        end('errors', error);
        return;
      }
      optionsRef.current.onTurnError?.(error);
      listenAgain();
      return;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
    if (turn !== turnRef.current) return;
    failuresRef.current = 0;

    setStage('speaking');
    active.setMode('bargeIn');
    await speechPlayer.speak(reply.text, reply.language, reply.id);
    // Interrupted (a new turn started) or ended: nothing more to do
    if (turn !== turnRef.current) return;
    listenAgain();
  };

  // The listener's callbacks outlive renders; route them to the latest handlers
  const handlersRef = useRef({ handleSpeechStart, handleUtterance, listenAgain, end });
  handlersRef.current = { handleSpeechStart, handleUtterance, listenAgain, end };

  const start = useCallback(async () => {
    if (stageRef.current !== 'off') return;
    speechPlayer.stop();
    failuresRef.current = 0;
    setStage('starting');

    const next = new VoiceListener({
      onSpeechStart: () => handlersRef.current.handleSpeechStart(),
      onUtterance: (wav) => void handlersRef.current.handleUtterance(wav),
      onDiscard: () => {
        if (stageRef.current === 'hearing') handlersRef.current.listenAgain();
      },
      onIdle: () => handlersRef.current.end('idle'),
    });
    listenerRef.current = next;
    try {
      await next.open();
    } catch (error) {
      next.close();
      if (listenerRef.current !== next) return; // ended while the microphone was opening
      listenerRef.current = null;
      const blocked = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      setStage('off');
      optionsRef.current.onEnd?.(blocked ? 'mic-blocked' : 'mic-error', error);
      return;
    }
    if (listenerRef.current !== next) return; // ended while the microphone was opening
    setListener(next);
    listenAgain();
  }, []);

  // Leaving the page releases the microphone
  useEffect(() => teardown, [teardown]);

  return {
    stage,
    active: stage !== 'off',
    /** For drawing the waveform */
    listener,
    start,
    end,
    /** Skip the rest of the current answer and listen again */
    skipAnswer: () => {
      if (stageRef.current === 'speaking') speechPlayer.stop();
    },
  };
}
