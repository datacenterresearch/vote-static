"use client";

import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  ChevronRight,
  Heart,
  HelpCircle,
  Home,
  Info,
  ListOrdered,
  Menu,
  MessageCircle,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

export type MobileNavIcon =
  | "calendar"
  | "info"
  | "list"
  | "help"
  | "message"
  | "home"
  | "trophy"
  | "users"
  | "heart";

export interface MobileNavItem {
  href: string;
  label: string;
  icon?: MobileNavIcon;
  external?: boolean;
}

export interface MobileSidebarContact {
  name: string;
  displayPhone: string | null;
  whatsappUrl: string;
}

export interface MobileSidebarProps {
  items: MobileNavItem[];
  contact?: MobileSidebarContact | null;
  subtitle?: string;
}

const ICON_MAP: Record<MobileNavIcon, LucideIcon> = {
  calendar: Calendar,
  info: Info,
  list: ListOrdered,
  help: HelpCircle,
  message: MessageCircle,
  home: Home,
  trophy: Trophy,
  users: Users,
  heart: Heart,
};

/**
 * Responsive right-side mobile navigation drawer rendered via portal
 * so backdrop-filtered headers never clip the fixed overlay.
 */
export default function MobileSidebar({
  items,
  contact = null,
  subtitle,
}: MobileSidebarProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    function handleResize() {
      if (window.innerWidth >= 768) {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  function handleAnchorClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
    e.preventDefault();
    document.body.style.overflow = "";
    setOpen(false);

    const targetId = href.slice(1);
    const targetEl = targetId ? document.getElementById(targetId) : null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth" });
    }
    window.history.replaceState(null, "", href);
  }

  const itemClassName =
    "flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-cyan-50/70 hover:text-cyan-800";

  const drawer = mounted
    ? createPortal(
        <div
          className={`fixed inset-0 z-50 md:hidden ${
            open ? "pointer-events-auto" : "pointer-events-none"
          }`}
          aria-hidden={!open}
        >
          {/* Backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className={`fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity duration-300 ${
              open ? "opacity-100" : "opacity-0"
            }`}
          />

          {/* Slide-over Sidebar */}
          <aside
            id="mobile-sidebar-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className={`fixed right-0 top-0 flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
              open ? "translate-x-0" : "translate-x-full"
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-[#1C3458] shadow-xs">
                  <img
                    src="/images/logo-icon.png"
                    alt="Logo Votingin"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-tight text-slate-900">
                    Votingin
                  </div>
                  <div className="truncate text-[11px] font-medium text-slate-500">
                    {subtitle || "Navigasi"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                aria-label="Tutup menu navigasi"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Navigation Items */}
            <nav
              aria-label="Navigasi mobile"
              className="flex-1 overflow-y-auto px-3 py-4"
            >
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon ? ICON_MAP[item.icon] : null;
                  const content = (
                    <>
                      <span className="flex min-w-0 items-center gap-3">
                        {Icon && (
                          <Icon className="h-4 w-4 shrink-0 text-cyan-700" />
                        )}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </>
                  );

                  if (item.href.startsWith("#")) {
                    return (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          tabIndex={open ? 0 : -1}
                          onClick={(e) => handleAnchorClick(e, item.href)}
                          className={itemClassName}
                        >
                          {content}
                        </a>
                      </li>
                    );
                  }

                  if (item.external) {
                    return (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          tabIndex={open ? 0 : -1}
                          onClick={() => setOpen(false)}
                          className={itemClassName}
                        >
                          {content}
                        </a>
                      </li>
                    );
                  }

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        tabIndex={open ? 0 : -1}
                        onClick={() => setOpen(false)}
                        className={itemClassName}
                      >
                        {content}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* Drawer Footer */}
            <div className="border-t border-slate-200/80 p-4">
              {contact?.whatsappUrl && (
                <div className="mb-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Contact Person</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900">
                    {contact.name}
                  </div>
                  {contact.displayPhone && (
                    <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                      {contact.displayPhone}
                    </div>
                  )}
                  <a
                    href={contact.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={open ? 0 : -1}
                    onClick={() => setOpen(false)}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Chat via WhatsApp</span>
                  </a>
                </div>
              )}
              <p className="text-center text-[11px] text-slate-400">
                Copyright © 2026 Votingin
              </p>
            </div>
          </aside>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka menu navigasi"
        aria-expanded={open}
        aria-controls="mobile-sidebar-drawer"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      {drawer}
    </>
  );
}
