import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChefHat,
  Download,
  Refrigerator,
  Share,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detectMobileBrowser(): "ios" | "firefox" | "android-chromium" | "other" {
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Firefox|FxiOS/i.test(ua)) return "firefox";
  if (/Android/i.test(ua)) return "android-chromium";
  return "other";
}

export const InstallGatePage: React.FC<{
  deferredPrompt: BeforeInstallPromptEvent | null;
  onClearPrompt: () => void;
}> = ({ deferredPrompt, onClearPrompt }) => {
  const [installed, setInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const browserKind = detectMobileBrowser();

  useEffect(() => {
    const onInstalled = () => {
      setInstalled(true);
      onClearPrompt();
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, [onClearPrompt]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      onClearPrompt();
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      return;
    }
    setShowInstructions(true);
  };

  const features = [
    {
      icon: <ChefHat className="w-5 h-5 text-emerald-600" />,
      title: "Recipe Vault & Cook Mode",
      desc: "Scale servings, convert metric/imperial, tap inline timers, and cook distraction-free.",
    },
    {
      icon: <Calendar className="w-5 h-5 text-emerald-600" />,
      title: "Weekly Meal Planner",
      desc: "Plan Breakfast, Lunch, Dinner & Snacks and export to your calendar (.ics).",
    },
    {
      icon: <ShoppingCart className="w-5 h-5 text-emerald-600" />,
      title: "Smart Shopping Lists",
      desc: "Push recipe ingredients straight to aisle-grouped grocery checklists.",
    },
    {
      icon: <Refrigerator className="w-5 h-5 text-emerald-600" />,
      title: "What's in My Fridge?",
      desc: "Find recipes ranked by ingredients you already have on hand.",
    },
    {
      icon: <BookOpen className="w-5 h-5 text-emerald-600" />,
      title: "Offline Cookbook PDFs",
      desc: "Generate printable PDF cookbooks and import Paprika, JSON-LD, or URLs.",
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-emerald-600" />,
      title: "100% On-Device Privacy",
      desc: "Works completely offline. Zero user data is ever sent to or stored on a server.",
    },
  ];

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col items-center justify-between px-5 py-8">
      <div className="w-full max-w-md space-y-6">
        {/* Hero */}
        <div className="text-center space-y-3 pt-2">
          <img
            src="./icon-192.png"
            alt="Edible-ish icon"
            className="w-20 h-20 rounded-3xl mx-auto shadow-lg border border-emerald-500/20"
          />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Edible-ish</h1>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
              Your personal, offline-first kitchen hub
            </p>
          </div>
        </div>

        {/* Install CTA Card */}
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-5 shadow-sm space-y-4">
          {installed ? (
            <div className="text-center space-y-2 py-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h2 className="font-bold text-lg">Edible-ish Installed!</h2>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                Open <strong>Edible-ish</strong> from your phone&apos;s Home Screen or App Drawer to
                start using it offline.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <Smartphone className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm text-stone-600 dark:text-stone-300">
                  Install <strong>Edible-ish</strong> onto your phone to unlock the full app. All
                  your recipes stay private on your device and work offline.
                </div>
              </div>

              <button
                onClick={handleInstallClick}
                className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-base shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Download className="w-5 h-5" />
                Install Edible-ish App
              </button>

              {showInstructions && (
                <div className="rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4 text-xs space-y-2 text-stone-700 dark:text-stone-300">
                  {browserKind === "ios" ? (
                    <>
                      <p className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        Install on iPhone / iPad (Safari):
                      </p>
                      <ol className="list-decimal list-inside space-y-1.5">
                        <li className="flex items-center gap-1.5">
                          <span>1. Tap the</span>
                          <Share className="w-4 h-4 inline text-emerald-600" />
                          <span>
                            <strong>Share</strong> button in Safari&apos;s toolbar.
                          </span>
                        </li>
                        <li>
                          2. Scroll down and tap <strong>Add to Home Screen</strong>.
                        </li>
                        <li>
                          3. Tap <strong>Add</strong>, then launch <strong>Edible-ish</strong> from
                          your Home Screen.
                        </li>
                      </ol>
                    </>
                  ) : browserKind === "firefox" ? (
                    <>
                      <p className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        Install in Firefox Android:
                      </p>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Tap the <strong>⋮ Menu</strong> button in Firefox.
                        </li>
                        <li>
                          Tap <strong>Install</strong> (or <strong>Add app to Home screen</strong>).
                        </li>
                        <li>
                          Open <strong>Edible-ish</strong> from your Home Screen.
                        </li>
                      </ol>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        How to Install:
                      </p>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Open your browser&apos;s menu (<strong>⋮</strong> or <strong>Share</strong>
                          ).
                        </li>
                        <li>
                          Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                        </li>
                        <li>
                          Launch <strong>Edible-ish</strong> from your Home Screen icon.
                        </li>
                      </ol>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Features Grid */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
            What&apos;s Inside
          </h2>
          <div className="grid grid-cols-1 gap-2.5">
            {features.map((f) => (
              <div
                key={f.title}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                  {f.icon}
                </div>
                <div>
                  <h3 className="font-bold text-sm">{f.title}</h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <footer className="text-[11px] text-stone-400 text-center pt-8">
        Edible-ish • Local-First PWA • No account required
      </footer>
    </div>
  );
};
