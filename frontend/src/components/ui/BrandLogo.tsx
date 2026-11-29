import React from "react";

interface BrandLogoProps {
  storeName?: string;
  subtitle?: string;
  size?: "sm" | "md";
}

/** Brand emblem and RivoMall wordmark matching the dark/white/orange logo. */
export function BrandLogo({
  storeName = "RivoMall",
  subtitle,
  size = "md",
}: BrandLogoProps) {
  const iconBox = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const textSize = size === "sm" ? "text-base" : "text-lg";

  const isDefaultName = storeName.toLowerCase() === "rivomall";

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden bg-zinc-950 ring-1 ring-zinc-800/80 shadow-sm ${iconBox}`}
      >
        <img
          src="/images/rivomall-icon.png"
          alt={storeName}
          className="h-full w-full object-cover"
        />
      </div>
      <div className="leading-tight">
        <span
          className={`font-bold tracking-tight text-zinc-900 dark:text-white ${textSize}`}
        >
          {isDefaultName ? (
            <>
              Rivo
              <span className="bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                Mall
              </span>
            </>
          ) : (
            storeName
          )}
        </span>
        {subtitle && (
          <span className="block text-[11px] font-medium text-orange-500 dark:text-orange-400">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
