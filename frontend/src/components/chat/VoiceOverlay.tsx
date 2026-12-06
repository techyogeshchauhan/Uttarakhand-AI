/**
 * Full-panel listening view for the voice assistant.
 * While listening it takes over the chat area and draws a live waveform that
 * follows the speaker's voice; while the answer is prepared it shows progress.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, X } from 'lucide-react';
import type { VoiceRecorder } from '../../utils/voiceRecorder';

export type VoiceStage = 'listening' | 'processing';

interface VoiceOverlayProps {
  stage: VoiceStage;
  recorder: VoiceRecorder | null;
  labels: VoiceLabels;
  onDone: () => void;
  onCancel: () => void;
}

export interface VoiceLabels {
  listening: string;
  processing: string;
  done: string;
  cancel: string;
  hint: string;
}

const BARS = 32;

const Waveform: React.FC<{ recorder: VoiceRecorder | null; active: boolean }> = ({ recorder, active }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const levelsRef = useRef<number[]>(new Array(BARS).fill(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let frame = 0;
    let t = 0;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Mirror the bands so the wave is symmetric around the centre
      const half = BARS / 2;
      const bands = active && recorder ? recorder.getBands(half) : new Array(half).fill(0);
      const targets = [...bands.slice().reverse(), ...bands];
      t += 0.05;
      const levels = levelsRef.current;
      for (let i = 0; i < BARS; i++) {
        // Ease towards the target so the bars move smoothly; keep a small idle ripple
        const idle = active ? 0.06 + 0.04 * Math.sin(t * 2 + i * 0.5) : 0.04;
        const target = Math.max(idle, targets[i]);
        levels[i] += (target - levels[i]) * (target > levels[i] ? 0.5 : 0.15);
      }

      const gap = 4;
      const barWidth = (width - gap * (BARS - 1)) / BARS;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#f97316');
      gradient.addColorStop(0.5, '#ef4444');
      gradient.addColorStop(1, '#db2777');
      ctx.fillStyle = gradient;
      for (let i = 0; i < BARS; i++) {
        const barHeight = Math.max(4, levels[i] * height);
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        const r = Math.min(barWidth / 2, 4);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, r);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [recorder, active]);

  return <canvas ref={canvasRef} className="w-full h-28" aria-hidden="true" />;
};

const VoiceOverlay: React.FC<VoiceOverlayProps> = ({ stage, recorder, labels, onDone, onCancel }) => {
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const listening = stage === 'listening';

  useEffect(() => {
    if (!listening || !recorder) return;
    const id = window.setInterval(() => {
      setElapsed(recorder.elapsedMs);
      setLevel(recorder.getLevel());
    }, 100);
    return () => window.clearInterval(id);
  }, [listening, recorder]);

  const seconds = Math.floor(elapsed / 1000);
  const ringScale = 1 + Math.min(level * 6, 0.6);

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 px-6 bg-gradient-to-b from-white/95 via-orange-50/95 to-rose-50/95 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-live="polite"
      aria-label={listening ? labels.listening : labels.processing}
    >
      {/* Mic with a ring that grows with the voice level */}
      <div className="relative flex items-center justify-center">
        {listening && (
          <>
            <span
              className="absolute w-28 h-28 rounded-full bg-orange-400/20 transition-transform duration-100"
              style={{ transform: `scale(${ringScale})` }}
            />
            <span className="absolute w-28 h-28 rounded-full bg-orange-400/20 animate-ping" />
          </>
        )}
        <div className="relative w-20 h-20 rounded-full bg-emerald-800 flex items-center justify-center shadow-xl">
          {listening ? <Mic className="w-9 h-9 text-white" /> : <Loader2 className="w-9 h-9 text-white animate-spin" />}
        </div>
      </div>

      <div className="text-center">
        <p className="text-2xl font-bold text-stone-800">{listening ? labels.listening : labels.processing}</p>
        <p className="text-sm text-stone-500 mt-1">
          {listening ? labels.hint : ' '}
        </p>
      </div>

      <div className="w-full max-w-md">
        <Waveform recorder={recorder} active={listening} />
        <p className="text-center text-xs font-mono text-stone-400 mt-1">
          {listening ? `0:${seconds.toString().padStart(2, '0')}` : ' '}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
        >
          <X className="w-4 h-4" />
          {labels.cancel}
        </button>
        {listening && (
          <button
            onClick={onDone}
            autoFocus
            className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-teal-800 text-white font-semibold shadow-lg hover:from-orange-700 hover:to-rose-700 transition-colors"
          >
            <Check className="w-4 h-4" />
            {labels.done}
          </button>
        )}
      </div>
    </div>
  );
};

export default VoiceOverlay;
