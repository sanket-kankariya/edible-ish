import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  FileText,
  Globe,
  Link2,
  PenLine,
  Sparkles,
  X,
} from "lucide-react";
import type { ClippedRecipeDraft, Recipe } from "@shared/types";
import { api } from "../api";
import {
  DEFAULT_AI_SETTINGS,
  RECIPE_FORMAT_PROMPT,
  type AiFormatterSettings,
} from "../local/aiFormatter";
import { isStandardizedFormatText } from "../local/importers";

type Mode = "menu" | "url" | "text";

export const NewRecipeMenuModal: React.FC<{
  onClose: () => void;
  onWriteRecipe: () => void;
  onClippedDraft: (draft: ClippedRecipeDraft) => void;
  onImportedRecipes: (recipes: Recipe[], usedAi: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ onClose, onWriteRecipe, onClippedDraft, onImportedRecipes, onNotify }) => {
  const [mode, setMode] = useState<Mode>("menu");

  // URL / YouTube import state
  const [clipUrl, setClipUrl] = useState("");
  const [clipping, setClipping] = useState(false);
  const [clipError, setClipError] = useState("");
  const [showHtmlPaste, setShowHtmlPaste] = useState(false);
  const [pastedHtml, setPastedHtml] = useState("");

  // Text import state
  const [textImport, setTextImport] = useState("");
  const [importing, setImporting] = useState(false);
  const [textError, setTextError] = useState("");
  const [aiSettings, setAiSettings] = useState<AiFormatterSettings>(DEFAULT_AI_SETTINGS);

  useEffect(() => {
    api.getAiSettings().then((s) => setAiSettings(s)).catch(() => {});
  }, []);

  const handleClipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipUrl.trim()) return;
    setClipping(true);
    setClipError("");
    try {
      const draft = await api.clipUrl(clipUrl.trim());
      onClippedDraft(draft);
    } catch (err: any) {
      setClipError(err?.message || "Could not import from this URL.");
      setShowHtmlPaste(true);
    } finally {
      setClipping(false);
    }
  };

  const handleClipHtml = () => {
    if (!pastedHtml.trim()) return;
    const draft = api.clipHtml(pastedHtml, clipUrl.trim());
    onClippedDraft(draft);
  };

  const runTextImport = async (useAi: boolean) => {
    if (!textImport.trim()) return;
    setImporting(true);
    setTextError("");
    try {
      const res = await api.importText(textImport, { useAi });
      if (res.recipes.length === 0) {
        setTextError("Could not find a recipe in the pasted text.");
        return;
      }
      await onImportedRecipes(res.recipes, useAi);
    } catch (err: any) {
      setTextError(err?.message || "Failed to import recipe text.");
    } finally {
      setImporting(false);
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const shouldUseAi =
      Boolean(aiSettings.apiKey.trim()) &&
      aiSettings.autoFormatOnImport &&
      !isStandardizedFormatText(textImport);
    await runTextImport(shouldUseAi);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(RECIPE_FORMAT_PROMPT);
      onNotify("Recipe formatting prompt copied!");
    } catch {
      onNotify("Could not access clipboard");
    }
  };

  const titleByMode: Record<Mode, string> = {
    menu: "Add New Recipe",
    url: "Import from YouTube or URL",
    text: "Import from Text",
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-full sm:max-w-lg max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2 min-w-0">
            {mode !== "menu" && (
              <button
                type="button"
                onClick={() => {
                  setMode("menu");
                  setClipError("");
                  setTextError("");
                }}
                aria-label="Back to options"
                className="p-1.5 -ml-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-base sm:text-lg font-bold truncate">{titleByMode[mode]}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {mode === "menu" && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onWriteRecipe}
                className="w-full min-w-0 flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition text-left cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <PenLine className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                    Write the recipe
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                    Start from a blank recipe editor
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-600 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setMode("url")}
                className="w-full min-w-0 flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition text-left cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                    Import from YouTube or URL
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                    Paste a YouTube video or recipe webpage link
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-600 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setMode("text")}
                className="w-full min-w-0 flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition text-left cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                    Import from text
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                    Paste any recipe notes or formatted text
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-600 shrink-0" />
              </button>
            </div>
          )}

          {mode === "url" && (
            <div className="space-y-3 min-w-0">
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Paste a YouTube or recipe website URL to extract ingredients and steps for review.
              </p>

              {clipError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 break-words">
                  {clipError}
                </div>
              )}

              <form onSubmit={handleClipSubmit} className="space-y-3">
                <div className="relative">
                  <Link2 className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    required
                    autoFocus
                    value={clipUrl}
                    onChange={(e) => setClipUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=... or recipe URL"
                    className="w-full min-w-0 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 pl-9 pr-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={clipping}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {clipping ? "Importing..." : "Import Recipe"}
                </button>
              </form>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowHtmlPaste((prev) => !prev)}
                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {showHtmlPaste ? "Hide HTML paste" : "Blocked by CORS? Paste page HTML"}
                </button>
              </div>

              {showHtmlPaste && (
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <textarea
                    rows={4}
                    value={pastedHtml}
                    onChange={(e) => setPastedHtml(e.target.value)}
                    placeholder="Paste page HTML source here..."
                    className="w-full min-w-0 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-base sm:text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleClipHtml}
                    disabled={!pastedHtml.trim()}
                    className="px-3.5 py-2 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Extract from HTML
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === "text" && (
            <form onSubmit={handleTextSubmit} className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Paste any recipe text (separate multiple with <code className="font-mono">---</code>).
                </p>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy AI Prompt
                </button>
              </div>

              {textError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 break-words">
                  {textError}
                </div>
              )}

              <textarea
                rows={6}
                autoFocus
                value={textImport}
                onChange={(e) => setTextImport(e.target.value)}
                placeholder={
                  "Paste any messy recipe, or standardized format:\n[Recipe Details]\nName: Paneer Butter Masala\nPrep Time: 20 mins\nCooking Time: 25 mins\nServes: 4\n\n[Must Have]\n250 g paneer\n..."
                }
                className="w-full min-w-0 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-base sm:text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />

              <div className="flex flex-wrap items-center gap-2">
                {aiSettings.apiKey.trim() && !isStandardizedFormatText(textImport) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => runTextImport(true)}
                      disabled={importing || !textImport.trim()}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      {importing ? "Formatting..." : "Format with AI & Import"}
                    </button>
                    <button
                      type="button"
                      onClick={() => runTextImport(false)}
                      disabled={importing || !textImport.trim()}
                      className="px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
                    >
                      Offline Rules
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    disabled={importing || !textImport.trim()}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {importing ? "Importing..." : "Import Recipe"}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
