"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const SCREENSHOTS = [
  { tab: "Bridgemate", src: "/arbiter/bridgemate/settings-bridgemate.png" },
  { tab: "Bridgemate II", src: "/arbiter/bridgemate/settings-bridgemate-ii.png" },
] as const;

/** Info button + popup with the required Bridgemate Control settings. */
export function BridgemateSettingsButton() {
  const t = useTranslations("arbiter.honorButler");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActive(0);
          setOpen(true);
        }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-sm font-medium text-zinc-700 shadow-sm hover:border-emerald-600 hover:text-emerald-900"
      >
        <span
          className="flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px] font-bold leading-none"
          aria-hidden
        >
          i
        </span>
        {t("bridgemateSettingsButton")}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bridgemate-settings-title"
            className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4">
              <div>
                <h3
                  id="bridgemate-settings-title"
                  className="text-base font-semibold text-zinc-900"
                >
                  {t("bridgemateSettingsTitle")}
                </h3>
                <p className="mt-1 text-sm text-zinc-600">
                  {t("bridgemateSettingsDescription")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                aria-label={t("close")}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex gap-1 border-b border-zinc-200 px-5 pt-3" role="tablist">
              {SCREENSHOTS.map((shot, i) => (
                <button
                  key={shot.src}
                  type="button"
                  role="tab"
                  aria-selected={active === i}
                  onClick={() => setActive(i)}
                  className={`-mb-px rounded-t-md border px-3 py-1.5 text-sm font-medium ${
                    active === i
                      ? "border-zinc-200 border-b-white bg-white text-zinc-900"
                      : "border-transparent text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {shot.tab}
                </button>
              ))}
            </div>

            <div className="overflow-auto bg-zinc-50 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={SCREENSHOTS[active].src}
                alt={t("bridgemateSettingsAlt", { tab: SCREENSHOTS[active].tab })}
                className="mx-auto h-auto w-full max-w-[700px] rounded border border-zinc-200 bg-white"
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
