"use client";

import React from "react";
import Link from "next/link";
import { Home, Building2, GraduationCap, Info } from "lucide-react";

export type MobileNavTab = "verify" | "institution" | "student" | "info";

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  onSelectTab?: (tab: MobileNavTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const tabs: {
    key: MobileNavTab;
    label: string;
    href: string;
    icon: typeof Home;
    activeText: string;
    activePill: string;
    fillClass: string;
  }[] = [
    {
      key: "verify",
      label: "Home",
      href: "/?action=verify",
      icon: Home,
      activeText: "text-emerald-700",
      activePill: "bg-emerald-100/90",
      fillClass: "fill-emerald-600/20 stroke-[2.4]",
    },
    {
      key: "institution",
      label: "University",
      href: "/?action=institution",
      icon: Building2,
      activeText: "text-indigo-700",
      activePill: "bg-indigo-100/90",
      fillClass: "fill-indigo-600/20 stroke-[2.4]",
    },
    {
      key: "student",
      label: "Student",
      href: "/?action=student",
      icon: GraduationCap,
      activeText: "text-blue-700",
      activePill: "bg-blue-100/90",
      fillClass: "fill-blue-600/20 stroke-[2.4]",
    },
    {
      key: "info",
      label: "Info",
      href: "/how-it-works",
      icon: Info,
      activeText: "text-teal-700",
      activePill: "bg-teal-100/90",
      fillClass: "fill-teal-600/20 stroke-[2.4]",
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 backdrop-blur-md bg-white/90 border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 h-16 px-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          const content = (
            <div className="flex flex-col items-center justify-center gap-0.5 w-full min-h-[44px] active:scale-95 transition-transform duration-150">
              <div
                className={`px-3.5 py-1 rounded-full transition-all duration-150 ${
                  isActive ? tab.activePill : "bg-transparent"
                }`}
              >
                <Icon
                  className={`w-5 h-5 transition-all duration-150 ${
                    isActive
                      ? `${tab.activeText} ${tab.fillClass}`
                      : "text-slate-500 stroke-[1.8]"
                  }`}
                />
              </div>
              <span
                className={`text-[11px] leading-tight transition-colors ${
                  isActive
                    ? `font-semibold ${tab.activeText}`
                    : "font-medium text-slate-500"
                }`}
              >
                {tab.label}
              </span>
            </div>
          );

          if (onSelectTab) {
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectTab(tab.key)}
                className="flex items-center justify-center cursor-pointer"
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={tab.key}
              href={tab.href}
              className="flex items-center justify-center"
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
