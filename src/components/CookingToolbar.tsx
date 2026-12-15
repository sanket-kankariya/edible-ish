import React, { useEffect } from "react";
import { Pin, Timer, X, Play, Pause, RotateCcw } from "lucide-react";
import type { Recipe } from "@shared/types";

export interface ActiveTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
}

function playBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // AudioContext blocked or unsupported
  }
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export const CookingToolbar: React.FC<{
  pinnedRecipes: Recipe[];
  onOpenRecipe: (r: Recipe) => void;
  onUnpinRecipe: (r: Recipe) => void;
  timers: ActiveTimer[];
  setTimers: React.Dispatch<React.SetStateAction<ActiveTimer[]>>;
}> = ({ pinnedRecipes, onOpenRecipe, onUnpinRecipe, timers, setTimers }) => {
  useEffect(() => {
    const hasRunning = timers.some((t) => t.running && t.remainingSeconds > 0);
    if (!hasRunning) return;
    const interval = setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running || t.remainingSeconds <= 0) return t;
          const next = t.remainingSeconds - 1;
          if (next === 0) playBeep();
          return { ...t, remainingSeconds: next, running: next > 0 };
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [timers, setTimers]);

  if (pinnedRecipes.length === 0 && timers.length === 0) return null;

  return (
    <div className="no-print fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-[55] max-w-4xl w-[94vw] bg-white/95 dark:bg-stone-900/95 backdrop-blur border border-stone-200 dark:border-stone-700 rounded-2xl shadow-xl px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
      {pinnedRecipes.map((r) => (
        <div
          key={r.id}
          className="flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-full pl-3 pr-1.5 py-1 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          <Pin className="w-3.5 h-3.5 text-emerald-600" />
          <button
            onClick={() => onOpenRecipe(r)}
            className="hover:underline max-w-40 truncate cursor-pointer"
          >
            {r.title}
          </button>
          <button
            onClick={() => onUnpinRecipe(r)}
            title="Unpin"
            className="p-0.5 rounded-full hover:bg-emerald-200/70 dark:hover:bg-emerald-800/70 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}

      {timers.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium border ${
            t.remainingSeconds === 0
              ? "bg-amber-100 dark:bg-amber-950 border-amber-400 text-amber-900 dark:text-amber-200 animate-pulse"
              : "bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200"
          }`}
        >
          <Timer className="w-3.5 h-3.5 text-amber-600" />
          <span className="max-w-28 truncate">{t.label}</span>
          <span className="font-mono font-bold">
            {t.remainingSeconds === 0 ? "DONE!" : formatSeconds(t.remainingSeconds)}
          </span>
          <button
            onClick={() =>
              setTimers((prev) =>
                prev.map((x) => (x.id === t.id ? { ...x, running: !x.running } : x))
              )
            }
            className="p-0.5 hover:text-emerald-600 cursor-pointer"
            title={t.running ? "Pause" : "Resume"}
          >
            {t.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() =>
              setTimers((prev) =>
                prev.map((x) =>
                  x.id === t.id ? { ...x, remainingSeconds: x.totalSeconds, running: false } : x
                )
              )
            }
            className="p-0.5 hover:text-emerald-600 cursor-pointer"
            title="Reset"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setTimers((prev) => prev.filter((x) => x.id !== t.id))}
            className="p-0.5 hover:text-red-500 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
