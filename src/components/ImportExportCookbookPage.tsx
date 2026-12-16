import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Copy,
  Download,
  FileText,
  Globe,
  Link2,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
} from "lucide-react";
import type { ClippedRecipeDraft, Label, Recipe } from "@shared/types";
import { api } from "../api";
import {
  DEFAULT_AI_SETTINGS,
  RECIPE_FORMAT_PROMPT,
  type AiFormatterSettings,
} from "../local/aiFormatter";
import { isStandardizedFormatText } from "../local/importers";

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ImportExportCookbookPage: React.FC<{
  recipes: Recipe[];
  labels: Label[];
  onRecipesImported: () => Promise<void>;
  onEditClippedDraft: (draft: ClippedRecipeDraft) => void;
  onOpenLabelsModal: () => void;
  onNotify: (msg: string) => void;
}> = ({ recipes, labels, onRecipesImported, onEditClippedDraft, onOpenLabelsModal, onNotify }) => {
  // URL Clipper
  const [clipUrl, setClipUrl] = useState("");
  const [clipping, setClipping] = useState(false);
  const [showHtmlPaste, setShowHtmlPaste] = useState(false);
  const [pastedHtml, setPastedHtml] = useState("");
  const [relayUrl, setRelayUrl] = useState("");

  // Text / JSON import
  const [textImport, setTextImport] = useState("");
  const [importing, setImporting] = useState(false);

  // Optional AI Formatter Settings
  const [aiSettings, setAiSettings] = useState<AiFormatterSettings>(DEFAULT_AI_SETTINGS);
  const [savingAi, setSavingAi] = useState(false);

  // Cookbook Generator
  const [bookTitle, setBookTitle] = useState("My Personal Cookbook");
  const [bookSubtitle, setBookSubtitle] = useState("Curated Home Recipes");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [includeImages, setIncludeImages] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  useEffect(() => {
    api.getClipperRelayUrl().then((val) => {
      if (val) setRelayUrl(val);
    });
    api.getAiSettings().then((s) => setAiSettings(s));
  }, []);

  const handleClip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipUrl.trim()) return;
    setClipping(true);
    try {
      const draft = await api.clipUrl(clipUrl.trim());
      setClipUrl("");
      onEditClippedDraft(draft);
    } catch (err: any) {
      onNotify(err.message);
      setShowHtmlPaste(true);
    } finally {
      setClipping(false);
    }
  };

  const handleClipHtml = () => {
    if (!pastedHtml.trim()) return;
    const draft = api.clipHtml(pastedHtml, clipUrl.trim());
    setPastedHtml("");
    setShowHtmlPaste(false);
    onEditClippedDraft(draft);
  };

  const handleJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const content = await file.text();
      const res = await api.importJson(content);
      await onRecipesImported();
      onNotify(`Imported ${res.imported} recipe(s)`);
    } catch (err: any) {
      onNotify(`JSON import failed: ${err.message}`);
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const handlePaprikaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const res = await api.importPaprika(file);
      await onRecipesImported();
      onNotify(`Imported ${res.imported} Paprika recipe(s)`);
    } catch (err: any) {
      onNotify(`Paprika import failed: ${err.message}`);
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const runTextImport = async (useAi: boolean) => {
    if (!textImport.trim()) return;
    setImporting(true);
    try {
      const res = await api.importText(textImport, { useAi });
      setTextImport("");
      await onRecipesImported();
      onNotify(
        useAi
          ? `Formatted with AI & imported ${res.imported} recipe(s)`
          : `Imported ${res.imported} recipe(s) from text`
      );
    } catch (err: any) {
      onNotify(`Text import failed: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const handleTextImport = async (e: React.FormEvent) => {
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

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      await api.setAiSettings(aiSettings);
      onNotify(
        aiSettings.apiKey.trim()
          ? "AI formatter settings saved locally"
          : "AI key cleared (using offline rules)"
      );
    } finally {
      setSavingAi(false);
    }
  };

  const handleGenerateCookbook = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingPdf(true);
    try {
      const blob = await api.downloadPdf({
        title: bookTitle,
        subtitle: bookSubtitle,
        labelIds: selectedLabelIds.length > 0 ? selectedLabelIds : undefined,
        includeImages,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(bookTitle || "cookbook").replace(/[^a-z0-9-_]+/gi, "_")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify("Cookbook PDF generated offline!");
    } catch (err: any) {
      onNotify(`PDF failed: ${err.message}`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const toggleLabel = (id: string) => {
    setSelectedLabelIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Privacy banner */}
      <div className="lg:col-span-2 flex items-start gap-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-2xl p-4 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <strong>100% Local-First Privacy:</strong> All recipes, photos, meal plans, and shopping
          lists live only in this device&apos;s browser storage (IndexedDB). Nothing is ever stored on
          a server. Use <strong>Full Backup (.json)</strong> below to transfer or back up your data.
        </div>
      </div>

      {/* URL Clipper */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-base">
          <Globe className="w-5 h-5 text-emerald-600" />
          <h2>Clip Recipe from URL</h2>
        </div>
        <p className="text-xs text-stone-500">
          Extracts Schema.org JSON-LD or microdata in your browser. If a site blocks direct browser
          access (CORS), paste the page HTML or add an optional stateless relay URL.
        </p>
        <form onSubmit={handleClip} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Link2 className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="url"
              required
              value={clipUrl}
              onChange={(e) => setClipUrl(e.target.value)}
              placeholder="https://example.com/chocolate-chip-cookies"
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button
            disabled={clipping}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {clipping ? "Clipping..." : "Clip"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs pt-1">
          <button
            type="button"
            onClick={() => setShowHtmlPaste(!showHtmlPaste)}
            className="text-emerald-600 hover:underline cursor-pointer"
          >
            {showHtmlPaste ? "Hide HTML / Relay options" : "CORS blocked? Paste page HTML or set relay"}
          </button>
        </div>

        {showHtmlPaste && (
          <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                Optional Stateless CORS Relay URL
              </label>
              <div className="flex gap-2">
                <input
                  value={relayUrl}
                  onChange={(e) => setRelayUrl(e.target.value)}
                  placeholder="https://your-worker.workers.dev/"
                  className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await api.setClipperRelayUrl(relayUrl.trim());
                    onNotify("Clipper relay URL saved locally");
                  }}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                Or Paste Page HTML Source
              </label>
              <textarea
                rows={4}
                value={pastedHtml}
                onChange={(e) => setPastedHtml(e.target.value)}
                placeholder="Paste HTML here (Ctrl+U -> Ctrl+A -> Ctrl+C on any recipe page)..."
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleClipHtml}
                disabled={!pastedHtml.trim()}
                className="mt-2 px-3 py-1.5 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Extract Recipe from HTML
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Cookbook Generator */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3 lg:row-span-2">
        <div className="flex items-center gap-2 font-bold text-base">
          <BookOpen className="w-5 h-5 text-emerald-600" />
          <h2>Cookbook Generator (PDF)</h2>
        </div>
        <p className="text-xs text-stone-500">
          Generated 100% offline in your browser with a cover page and table of contents. Filter
          by labels or include all {recipes.length} recipes.
        </p>
        <form onSubmit={handleGenerateCookbook} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              Cookbook Title
            </label>
            <input
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              Subtitle
            </label>
            <input
              value={bookSubtitle}
              onChange={(e) => setBookSubtitle(e.target.value)}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            />
          </div>

          {labels.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1.5">
                Filter by Labels (leave empty to include all)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {labels.map((l) => {
                  const active = selectedLabelIds.includes(l.id);
                  return (
                    <button
                      type="button"
                      key={l.id}
                      onClick={() => toggleLabel(l.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                        active
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                      }`}
                    >
                      {l.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={includeImages}
              onChange={(e) => setIncludeImages(e.target.checked)}
              className="rounded text-emerald-600"
            />
            Include recipe photos (JPG / PNG)
          </label>

          <button
            disabled={generatingPdf}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {generatingPdf ? "Generating PDF..." : "Generate Cookbook PDF"}
          </button>
        </form>
      </section>

      {/* File & Text Importers */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold text-base">
          <Upload className="w-5 h-5 text-emerald-600" />
          <h2>Import Recipes / Restore Backup</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 hover:border-emerald-500 text-sm font-medium cursor-pointer text-center">
            <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
            Import JSON / JSON-LD
            <input
              type="file"
              accept=".json,.jsonld,application/json,application/ld+json"
              onChange={handleJsonFile}
              disabled={importing}
              className="hidden"
            />
          </label>

          <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 hover:border-emerald-500 text-sm font-medium cursor-pointer text-center">
            <FileText className="w-4 h-4 text-amber-600 shrink-0" />
            Import Paprika
            <input
              type="file"
              accept=".paprikarecipes,.zip"
              onChange={handlePaprikaFile}
              disabled={importing}
              className="hidden"
            />
          </label>
        </div>

        <form onSubmit={handleTextImport} className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-stone-500">
              Paste Any Recipe or Standardized Text (separate multiple with ---)
            </label>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy AI Prompt
            </button>
          </div>
          <textarea
            rows={6}
            value={textImport}
            onChange={(e) => setTextImport(e.target.value)}
            placeholder={
              "Paste any messy recipe, or standardized format:\n[Recipe Details]\nName: Paneer Butter Masala\nPrep Time: 20 mins\nCooking Time: 25 mins\nServes: 4\n\n[Must Have]\n250 g paneer\n..."
            }
            className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs font-mono"
          />
          <div className="flex flex-wrap items-center gap-2">
            {aiSettings.apiKey.trim() && !isStandardizedFormatText(textImport) ? (
              <>
                <button
                  type="button"
                  onClick={() => runTextImport(true)}
                  disabled={importing || !textImport.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {importing ? "Formatting..." : "Format with AI & Import"}
                </button>
                <button
                  type="button"
                  onClick={() => runTextImport(false)}
                  disabled={importing || !textImport.trim()}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
                >
                  Import (Offline Rules)
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={importing || !textImport.trim()}
                className="px-4 py-2 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {importing ? "Importing..." : "Import Pasted Text"}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Export Backups */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3 lg:col-span-2">
        <div className="flex items-center gap-2 font-bold text-base">
          <Download className="w-5 h-5 text-emerald-600" />
          <h2>Export & Backup Collection</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={async () => {
              const data = await api.exportFullBackupString();
              downloadTextFile("edible-ish-backup.json", data, "application/json;charset=utf-8");
              onNotify("Full backup downloaded!");
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Full Backup (.json)
          </button>
          <button
            onClick={async () => {
              const data = await api.exportJsonLdString();
              downloadTextFile("edible-ish-export.json", data, "application/json;charset=utf-8");
            }}
            className="px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" /> Export Recipes (JSON-LD)
          </button>
          <button
            onClick={async () => {
              const data = await api.exportTextString();
              downloadTextFile("edible-ish-export.txt", data);
            }}
            className="px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" /> Export Recipes (.txt)
          </button>
        </div>
      </section>

      {/* Optional AI Recipe Formatter */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base">
            <Sparkles className="w-5 h-5 text-emerald-600" />
            <h2>AI Recipe Formatter (Optional)</h2>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-medium">
            {aiSettings.apiKey.trim() ? "Configured" : "Using offline rules"}
          </span>
        </div>
        <p className="text-xs text-stone-500">
          Add your own free Google Gemini (from Google AI Studio) or OpenAI-compatible API key to automatically rewrite messy recipes and clipped URLs into the structured format (Must Have / Common / Optional, Pre Prep / Cooking / Garnishing, Notes & Nutrition). Your key stays saved only inside your browser.
        </p>

        <form onSubmit={handleSaveAiSettings} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">Provider</label>
            <select
              value={aiSettings.provider}
              onChange={(e) => {
                const provider = e.target.value as "gemini" | "openai";
                setAiSettings((prev) => ({
                  ...prev,
                  provider,
                  model:
                    provider === "gemini"
                      ? prev.model === "gpt-4o-mini" || !prev.model
                        ? "gemini-2.5-flash"
                        : prev.model
                      : prev.model === "gemini-2.5-flash" || !prev.model
                      ? "gpt-4o-mini"
                      : prev.model,
                }));
              }}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI-Compatible</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">API Key</label>
            <input
              type="password"
              value={aiSettings.apiKey}
              onChange={(e) => setAiSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
              placeholder={aiSettings.provider === "gemini" ? "AIza..." : "sk-..."}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">Model</label>
            <input
              value={aiSettings.model}
              onChange={(e) => setAiSettings((prev) => ({ ...prev, model: e.target.value }))}
              placeholder={aiSettings.provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini"}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            />
          </div>

          {aiSettings.provider === "openai" && (
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">Base URL</label>
              <input
                value={aiSettings.baseUrl}
                onChange={(e) => setAiSettings((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder="https://api.openai.com/v1"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={aiSettings.autoFormatOnImport}
                onChange={(e) =>
                  setAiSettings((prev) => ({ ...prev, autoFormatOnImport: e.target.checked }))
                }
                className="rounded text-emerald-600"
              />
              Auto-format clipped URLs & pasted text when API key is set
            </label>

            <div className="flex items-center gap-2">
              {aiSettings.apiKey.trim() && (
                <button
                  type="button"
                  onClick={async () => {
                    const cleared = { ...aiSettings, apiKey: "" };
                    setAiSettings(cleared);
                    await api.setAiSettings(cleared);
                    onNotify("Cleared AI API key");
                  }}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  Clear Key
                </button>
              )}
              <button
                type="submit"
                disabled={savingAi}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingAi ? "Saving..." : "Save AI Settings"}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Labels & Menu Categories */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-base">
              <Tag className="w-5 h-5 text-emerald-600" />
              <h2>Labels & Menu Groups</h2>
            </div>
            <p className="text-xs text-stone-500">
              Organize labels and label groups ({labels.length} label{labels.length === 1 ? "" : "s"}) used to categorize dishes on your home menu.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLabelsModal}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Tag className="w-4 h-4" /> Manage Labels & Groups
          </button>
        </div>
      </section>
    </div>
  );
};
