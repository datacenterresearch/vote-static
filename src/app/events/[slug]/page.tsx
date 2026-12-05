import Link from "next/link";
import { OrderStatus } from "@prisma/client";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_CONTACT_MESSAGE,
  DEFAULT_CONTACT_NAME,
  getSiteSettings,
} from "@/lib/site-settings";
import { getTurnstileConfig } from "@/lib/turnstile";
import { expireStaleOrders } from "@/lib/unique-code";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import EventVotingClient, {
  PublicEventData,
} from "@/components/EventVotingClient";
import MobileSidebar, { type MobileNavItem } from "@/components/MobileSidebar";
import ScrollToTopButton from "@/components/ScrollToTopButton";

export const dynamic = "force-dynamic";

export default async function EventSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      candidates: { orderBy: { number: "asc" } },
      orders: {
        where: {
          status: OrderStatus.PAID,
          supportMessage: { not: null },
        },
        orderBy: { paidAt: "desc" },
        take: 20,
        include: {
          candidate: {
            select: { number: true, name: true },
          },
        },
      },
    },
  });

  if (!event) {
    notFound();
  }

  const [, contact] = await Promise.all([
    expireStaleOrders(prisma, event.id),
    getSiteSettings(),
  ]);

  const contactWhatsappUrl = contact.contactWhatsapp
    ? buildWhatsappUrl(
        contact.contactWhatsapp,
        `${contact.contactDefaultMessage || DEFAULT_CONTACT_MESSAGE} (Event: ${event.title})`
      )
    : contact.whatsappUrl;
  const contactLabel = contact.contactName || DEFAULT_CONTACT_NAME;

  const publicEvent: PublicEventData = {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description,
    pricePerVote: event.pricePerVote,
    qrisImageUrl: event.qrisImagePath
      ? `/api/files/${event.qrisImagePath}`
      : null,
    hasDynamicQris: Boolean(event.qrisRawPayload),
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    orderCutoffMinutes: event.orderCutoffMinutes,
    isBlindMode: event.isBlindMode,
    isActive: event.isActive,
    totalVotes: event.isBlindMode
      ? null
      : event.candidates.reduce((sum, c) => sum + c.totalVotes, 0),
    candidates: event.candidates.map((c) => ({
      id: c.id,
      number: c.number,
      name: c.name,
      description: c.description,
      photoUrl: c.photoPath ? `/api/files/${c.photoPath}` : null,
      totalVotes: event.isBlindMode ? null : c.totalVotes,
    })),
    recentMessages: event.orders
      .filter((o) => Boolean(o.supportMessage?.trim()))
      .map((o) => ({
        id: o.id,
        voterName: o.isAnonymous ? "Anonim" : o.voterName,
        isAnonymous: o.isAnonymous,
        candidateNumber: o.candidate.number,
        candidateName: o.candidate.name,
        voteQty: o.voteQty,
        supportMessage: o.supportMessage as string,
        paidAt: o.paidAt ? o.paidAt.toISOString() : null,
      })),
  };

  const turnstileConfig = getTurnstileConfig();
  const turnstileSiteKey =
    turnstileConfig.status === "enabled" ? turnstileConfig.siteKey : null;

  const mobileNavItems: MobileNavItem[] = [
    { href: "/", label: "Beranda", icon: "home" },
    { href: "#ringkasan", label: "Ringkasan Event", icon: "info" },
    {
      href: "#klasemen",
      label: event.isBlindMode ? "Status Suara" : "Klasemen",
      icon: "trophy",
    },
    { href: "#kandidat", label: "Daftar Kandidat", icon: "users" },
    ...(publicEvent.recentMessages.length > 0
      ? [
          {
            href: "#pesan-semangat",
            label: "Pesan Semangat",
            icon: "heart" as const,
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              href="/"
              aria-label="Kembali ke Beranda"
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Beranda</span>
            </Link>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 overflow-hidden rounded-xl border border-slate-200/80 bg-[#1C3458] shadow-xs">
                <img
                  src="/images/logo-icon.png"
                  alt="Logo Votingin"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-sm font-bold tracking-tight text-slate-900">
                Votingin
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <nav
              aria-label="Navigasi event"
              className="hidden items-center gap-5 text-xs font-semibold text-slate-600 md:flex"
            >
              <a href="#klasemen" className="transition hover:text-cyan-700">
                Klasemen
              </a>
              <a href="#kandidat" className="transition hover:text-cyan-700">
                Kandidat
              </a>
              {publicEvent.recentMessages.length > 0 && (
                <a
                  href="#pesan-semangat"
                  className="transition hover:text-cyan-700"
                >
                  Pesan
                </a>
              )}
            </nav>

            {contactWhatsappUrl && (
              <a
                href={contactWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Hubungi ${contactLabel} (${contact.displayPhone ?? "WhatsApp"})`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Contact Person</span>
                <span className="sm:hidden">Bantuan</span>
              </a>
            )}

            <MobileSidebar
              items={mobileNavItems}
              subtitle={event.title}
              contact={
                contactWhatsappUrl
                  ? {
                      name: contactLabel,
                      displayPhone: contact.displayPhone,
                      whatsappUrl: contactWhatsappUrl,
                    }
                  : null
              }
            />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <EventVotingClient
          initialEvent={publicEvent}
          turnstileSiteKey={turnstileSiteKey}
        />
      </main>

      <footer id="site-footer" className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
          Copyright © 2026 Votingin
        </div>
      </footer>

      <ScrollToTopButton footerId="site-footer" />
    </div>
  );
}
