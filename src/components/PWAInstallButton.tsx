import React, { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full min-h-[44px] px-3.5 inline-flex items-center justify-center gap-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors"
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>Install on Tablet</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Install LedgerSlip on Tablet
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-700 space-y-2 list-decimal pl-5 leading-relaxed">
                <li>
                  Open this app URL directly in <strong>Safari</strong>.
                </li>
                <li>
                  Tap the <strong>Share</strong> icon in the toolbar.
                </li>
                <li>
                  Tap <strong>Add to Home Screen</strong> to install it like a native app.
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-slate-700 space-y-2 list-decimal pl-5 leading-relaxed">
                <li>
                  Open the app link directly in <strong>Chrome</strong> on your Android tablet (outside the preview frame).
                </li>
                <li>
                  Tap the <strong>⋮ Menu</strong> button in the top-right corner of Chrome.
                </li>
                <li>
                  Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) to launch it full-screen from your home screen.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-amber-600 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-amber-700">
      Offline — saved slips & PDF export work locally; scanning needs internet.
    </div>
  );
};
