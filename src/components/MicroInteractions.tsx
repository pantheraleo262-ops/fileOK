"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { ArrowRight, Heart, Plus, Search, X } from "lucide-react";

/** Reel 1 #1: Arrow Relay */
export const ArrowRelay: React.FC<{ className?: string }> = ({
  className = "w-4 h-4",
}) => (
  <span className="arrow-relay-wrap" aria-hidden="true">
    <ArrowRight className={`arrow-relay-primary ${className}`} />
    <ArrowRight className={`arrow-relay-secondary ${className}`} />
  </span>
);

/** Reel 1 #2: Letter Roll */
export const LetterRoll: React.FC<{ text: string; className?: string }> = ({
  text,
  className = "",
}) => (
  <span className={`letter-roll ${className}`} aria-label={text}>
    {text.split("").map((ch, idx) => (
      <span
        key={`${idx}-${ch}`}
        data-char={ch === " " ? "\u00A0" : ch}
        style={{ "--char-idx": idx } as React.CSSProperties}
        className="letter-roll-char"
      >
        {ch === " " ? "\u00A0" : ch}
      </span>
    ))}
  </span>
);

/** Reel 1 #9: Plus to Cross morph */
export const PlusCrossIcon: React.FC<{
  active: boolean;
  className?: string;
}> = ({ active, className = "w-4 h-4" }) => (
  <Plus
    aria-hidden="true"
    className={`${className} transition-transform duration-200 ease-out ${
      active ? "rotate-45" : "rotate-0"
    }`}
  />
);

/** Reel 3 #1: Pulse & SVG Stroke Draw Checkmark */
export const DrawCheckIcon: React.FC<{ className?: string }> = ({
  className = "w-4 h-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 13l4 4L19 7" className="animate-check-draw" />
  </svg>
);

/** Reel 3 #3: Crossfade Icons with Blur */
export const BlurIconSwap: React.FC<{
  swapped: boolean;
  iconA: React.ReactNode;
  iconB: React.ReactNode;
}> = ({ swapped, iconA, iconB }) => (
  <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
    <span
      className={`absolute inset-0 inline-flex items-center justify-center transition-all duration-200 ${
        swapped
          ? "opacity-0 scale-75 blur-[3px]"
          : "opacity-100 scale-100 blur-0"
      }`}
    >
      {iconA}
    </span>
    <span
      className={`absolute inset-0 inline-flex items-center justify-center transition-all duration-200 ${
        swapped
          ? "opacity-100 scale-100 blur-0"
          : "opacity-0 scale-75 blur-[3px]"
      }`}
    >
      {iconB}
    </span>
  </span>
);

/** Reel 2 #3: Magnetic Button (button leans slightly, inner label leans further) */
export const MagneticButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    strength?: number;
  }
> = ({ children, className = "", strength = 6, onPointerMove, onPointerLeave, ...props }) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (e.pointerType !== "mouse" || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    btnRef.current.style.transform = `translate3d(${(relX * strength).toFixed(2)}px, ${(relY * strength).toFixed(2)}px, 0)`;
    if (labelRef.current) {
      labelRef.current.style.transform = `translate3d(${(relX * strength * 0.55).toFixed(2)}px, ${(relY * strength * 0.55).toFixed(2)}px, 0)`;
    }
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    if (btnRef.current) {
      btnRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    if (labelRef.current) {
      labelRef.current.style.transform = "translate3d(0, 0, 0)";
    }
  };

  return (
    <button
      ref={btnRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`transition-transform duration-200 ease-out active:scale-95 ${className}`}
      {...props}
    >
      <span
        ref={labelRef}
        className="inline-flex items-center justify-center gap-1.5 transition-transform duration-200 ease-out"
      >
        {children}
      </span>
    </button>
  );
};

/** Reel 1 #5: Lift and Tilt Card */
export const LiftTiltCard: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = "",
  onPointerMove,
  onPointerLeave,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(e);
    if (e.pointerType !== "mouse" || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = px * 5;
    const rotateX = -py * 5;
    cardRef.current.style.transform = `perspective(900px) translateY(-3px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  };

  const handleLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(e);
    if (cardRef.current) {
      cardRef.current.style.transform =
        "perspective(900px) translateY(0px) rotateX(0deg) rotateY(0deg)";
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`transition-transform duration-200 ease-out will-change-transform ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

/** Reel 2 #1: Toggle Squash */
export const SquashToggle: React.FC<{
  checked: boolean;
  onChange: () => void;
  label?: string;
  activeColorClass?: string;
  inactiveColorClass?: string;
  ariaLabel?: string;
}> = ({
  checked,
  onChange,
  label,
  activeColorClass = "bg-indigo-600",
  inactiveColorClass = "bg-slate-300",
  ariaLabel,
}) => {
  const [stretching, setStretching] = useState(false);

  const handleClick = () => {
    setStretching(true);
    onChange();
    window.setTimeout(() => setStretching(false), 180);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || "Toggle switch"}
      onClick={handleClick}
      className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none group"
    >
      <span
        className={`relative inline-flex items-center w-12 h-7 rounded-full p-1 transition-colors duration-200 ${
          checked ? activeColorClass : inactiveColorClass
        }`}
      >
        <span
          className={`h-5 rounded-full bg-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            stretching ? "w-7" : "w-5"
          } ${checked ? (stretching ? "translate-x-3" : "translate-x-5") : "translate-x-0"}`}
        />
      </span>
      {label && (
        <span className="text-xs font-semibold text-[#0F172A]">{label}</span>
      )}
    </button>
  );
};

/** Reel 2 #2: Hold to Confirm (drains back if released early) */
export const HoldToConfirmButton: React.FC<{
  onConfirm: () => void;
  disabled?: boolean;
  holdMs?: number;
  idleLabel: string;
  holdingLabel?: string;
  busyLabel?: string;
  isBusy?: boolean;
  icon?: React.ReactNode;
  className?: string;
}> = ({
  onConfirm,
  disabled = false,
  holdMs = 950,
  idleLabel,
  holdingLabel = "Keep holding to confirm...",
  busyLabel = "Processing...",
  isBusy = false,
  icon,
  className = "",
}) => {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const confirmedRef = useRef(false);

  const stopHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsHolding(false);
    if (!confirmedRef.current) {
      setProgress(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const startHold = () => {
    if (disabled || isBusy) return;
    confirmedRef.current = false;
    setIsHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / holdMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        confirmedRef.current = true;
        setIsHolding(false);
        setProgress(0);
        rafRef.current = null;
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      startHold();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      stopHold();
    }
  };

  return (
    <button
      type="button"
      disabled={disabled || isBusy}
      onPointerDown={startHold}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={`relative overflow-hidden select-none min-h-[44px] flex items-center justify-center gap-1.5 px-5 py-2 rounded-full font-semibold text-xs transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ width: `${progress}%` }}
        className={`absolute inset-y-0 left-0 bg-black/25 pointer-events-none ${
          isHolding ? "transition-none" : "transition-all duration-300 ease-out"
        }`}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {icon}
        <span>
          {isBusy ? busyLabel : isHolding ? holdingLabel : idleLabel}
        </span>
      </span>
    </button>
  );
};

/** Reel 2 #4: Tab Pill Glide (front edge moves ahead, back edge catches up) */
export interface SlidingTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: number;
}

export const SlidingTabBar: React.FC<{
  tabs: SlidingTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({ tabs, activeTab, onChange, className = "" }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const syncPill = useCallback(
    (movingRight?: boolean) => {
      const target = buttonRefs.current[activeTab];
      const pill = pillRef.current;
      if (!target || !pill) return;

      // Differential timing gives leading edge sprint + trailing edge catch-up
      if (movingRight === true) {
        pill.style.transition =
          "width 180ms cubic-bezier(0.22, 1.28, 0.36, 1), left 260ms cubic-bezier(0.16, 1, 0.3, 1)";
      } else if (movingRight === false) {
        pill.style.transition =
          "left 180ms cubic-bezier(0.22, 1.28, 0.36, 1), width 260ms cubic-bezier(0.16, 1, 0.3, 1)";
      } else {
        pill.style.transition =
          "left 220ms cubic-bezier(0.16, 1, 0.3, 1), width 220ms cubic-bezier(0.16, 1, 0.3, 1)";
      }

      pill.style.left = `${target.offsetLeft}px`;
      pill.style.width = `${target.offsetWidth}px`;
      pill.style.opacity = "1";
    },
    [activeTab]
  );

  useEffect(() => {
    syncPill();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => syncPill());
    ro.observe(container);
    return () => ro.disconnect();
  }, [syncPill]);

  const handleSelect = (id: string) => {
    const prevIdx = tabs.findIndex((t) => t.id === activeTab);
    const nextIdx = tabs.findIndex((t) => t.id === id);
    onChange(id);
    requestAnimationFrame(() => syncPill(nextIdx >= prevIdx));
  };

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex max-w-full overflow-x-auto scrollbar-none p-1 rounded-full bg-[#F2F2F2] border border-[#E5E5E5] gap-1 shadow-2xs ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        style={{ opacity: 0, left: 4, width: 0 }}
        className="absolute top-1 bottom-1 rounded-full bg-[#0F0F0F] shadow-xs pointer-events-none"
      />
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => handleSelect(tab.id)}
            className={`relative z-10 flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
              isActive ? "text-white" : "text-[#0F0F0F] hover:text-[#065FD4]"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.badge === "number" && tab.badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-transform duration-200 ${
                  isActive
                    ? "bg-white/20 text-white scale-105"
                    : "bg-indigo-100 text-indigo-700"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

/** Reel 2 #6 & Reel 1 #7: Button to Progress -> Sent / Done Morph */
export const ProgressMorphButton: React.FC<{
  state: "idle" | "loading" | "sent";
  idleLabel: string;
  loadingLabel: string;
  sentLabel?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  icon?: React.ReactNode;
  className?: string;
}> = ({
  state,
  idleLabel,
  loadingLabel,
  sentLabel = "Sent",
  onClick,
  type = "button",
  disabled = false,
  icon,
  className = "",
}) => (
  <button
    type={type}
    disabled={disabled || state === "loading"}
    onClick={onClick}
    className={`relative overflow-hidden min-h-[44px] flex items-center justify-center gap-2 rounded-full font-semibold text-xs sm:text-sm transition-all duration-300 active:scale-95 disabled:opacity-75 cursor-pointer ${
      state === "loading"
        ? "px-7 bg-[#065FD4] text-white"
        : state === "sent"
          ? "px-6 bg-[#137333] text-white animate-badge-pop"
          : `px-5 ${className}`
    }`}
  >
    {state === "loading" && (
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent skeleton-handoff pointer-events-none"
      />
    )}
    <span className="relative z-10 inline-flex items-center gap-2">
      {state === "sent" ? (
        <>
          <DrawCheckIcon className="w-4 h-4" />
          <span>{sentLabel}</span>
        </>
      ) : state === "loading" ? (
        <span>{loadingLabel}</span>
      ) : (
        <>
          {icon}
          <span>{idleLabel}</span>
        </>
      )}
    </span>
  </button>
);

/** Reel 2 #8: Search Expand */
export const ExpandableSearch: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = "Search..." }) => {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const openSearch = () => {
    setExpanded(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const isOpen = expanded || value.length > 0;

  return (
    <div
      className={`flex items-center rounded-full border bg-[#F8F9FA] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden min-h-[44px] ${
        isOpen
          ? "w-full max-w-md border-[#065FD4] bg-white px-3.5 shadow-2xs"
          : "w-11 border-[#CCCCCC] hover:border-[#0F0F0F] justify-center cursor-pointer"
      }`}
    >
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search credentials"
        className="shrink-0 flex items-center justify-center text-[#606060] hover:text-[#0F0F0F] cursor-pointer"
      >
        <Search
          className={`w-4 h-4 transition-transform duration-300 ${
            isOpen ? "rotate-90 text-[#065FD4]" : "rotate-0"
          }`}
        />
      </button>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onFocus={() => setExpanded(true)}
        onBlur={() => {
          if (!value) setExpanded(false);
        }}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`bg-transparent text-base md:text-sm text-[#0F0F0F] placeholder-[#606060] outline-none transition-all duration-300 ${
          isOpen ? "w-full ml-2.5 opacity-100" : "w-0 ml-0 opacity-0 pointer-events-none"
        }`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="ml-1.5 p-1 rounded-full text-[#606060] hover:bg-[#F1F5F9] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

/** Reel 2 #10: Liquid Heart Endorse Button */
export const LiquidHeartButton: React.FC<{
  label?: string;
  activeLabel?: string;
  onToggle?: (active: boolean) => void;
}> = ({ label = "Endorse", activeLabel = "Endorsed", onToggle }) => {
  const [liked, setLiked] = useState(false);

  const toggle = () => {
    const next = !liked;
    setLiked(next);
    onToggle?.(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
        liked
          ? "bg-rose-50 border-rose-200 text-rose-700"
          : "bg-white border-[#E5E5E5] text-[#475569] hover:border-rose-200 hover:text-rose-600"
      }`}
    >
      <Heart
        className={`w-4 h-4 transition-colors ${
          liked ? "fill-rose-500 text-rose-500 animate-liquid-slosh" : ""
        }`}
      />
      <span>{liked ? activeLabel : label}</span>
    </button>
  );
};

/** Reel 1 #11: Cursor Ring Surface */
export const CursorRingSurface: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => {
  const ringRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ringRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ringRef.current.style.opacity = "1";
    ringRef.current.style.transform = `translate3d(${x - 16}px, ${y - 16}px, 0)`;
  };

  const handleLeave = () => {
    if (ringRef.current) {
      ringRef.current.style.opacity = "0";
    }
  };

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        ref={ringRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-0 left-0 w-8 h-8 rounded-full border-2 border-indigo-500/60 bg-indigo-400/10 transition-opacity duration-150 z-20"
      />
      {children}
    </div>
  );
};

/** Reel 2 #9: Velocity Tilt Draggable Chip */
export const VelocityTiltBadge: React.FC<{ label: string }> = ({ label }) => {
  const badgeRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const offsetRef = useRef(0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    lastXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !badgeRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    offsetRef.current = Math.max(-70, Math.min(70, offsetRef.current + dx));
    const tilt = Math.max(-18, Math.min(18, dx * 1.4));
    badgeRef.current.style.transition = "none";
    badgeRef.current.style.transform = `translate3d(${offsetRef.current}px, 0, 0) rotate(${tilt}deg)`;
  };

  const onPointerUp = () => {
    draggingRef.current = false;
    offsetRef.current = 0;
    if (badgeRef.current) {
      badgeRef.current.style.transition =
        "transform 380ms cubic-bezier(0.22, 1.35, 0.36, 1)";
      badgeRef.current.style.transform = "translate3d(0px, 0, 0) rotate(0deg)";
    }
  };

  return (
    <div
      ref={badgeRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="select-none cursor-grab active:cursor-grabbing inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-600 text-white text-xs font-semibold shadow-sm"
    >
      <span>{label}</span>
    </div>
  );
};
