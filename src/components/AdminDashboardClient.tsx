"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FlaskConical,
  Image as ImageIcon,
  LogOut,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from "@/lib/whatsapp";

interface CandidateItem {
  id: string;
  eventId: string;
  number: number;
  name: string;
  description: string | null;
  photoUrl: string | null;
  totalVotes: number;
}

interface EventItem {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  pricePerVote: number;
  qrisImageUrl: string | null;
  qrisRawPayload: string | null;
  startsAt: string;
  endsAt: string;
  orderCutoffMinutes: number;
  isBlindMode: boolean;
  isActive: boolean;
  candidates: CandidateItem[];
}

interface OrderProofItem {
  id: string;
  orderId: string;
  imageUrl: string;
  imageHash: string;
  rrnInput: string | null;
  status: string;
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
}

interface OrderItem {
  id: string;
  eventId: string;
  voterName: string;
  isAnonymous: boolean;
  supportMessage: string | null;
  voteQty: number;
  baseAmount: number;
  totalAmount: number;
  status: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  event: { title: string; slug: string };
  candidate: { number: number; name: string };
  proofs: OrderProofItem[];
}

interface MutationItem {
  id: string;
  eventId: string | null;
  amount: number;
  rrn: string;
  rawMessage: string | null;
  source: string;
  status: string;
  matchedOrderId: string | null;
  transactionAt: string;
  receivedAt: string;
}

interface ProofItem {
  id: string;
  orderId: string;
  imageUrl: string;
  imageHash: string;
  rrnInput: string | null;
  status: string;
  reviewedBy?: string | null;
  reviewNote: string | null;
  createdAt: string;
  order: {
    id: string;
    voterName: string;
    isAnonymous?: boolean;
    voteQty?: number;
    baseAmount?: number;
    totalAmount: number;
    status: string;
    createdAt?: string;
    event: { title: string; slug: string };
    candidate: { number: number; name: string };
  };
}

interface ProofInspectContext {
  orderId: string;
  voterName: string;
  isAnonymous: boolean;
  eventTitle: string;
  candidateLabel: string;
  voteQty: number | null;
  baseAmount: number | null;
  totalAmount: number;
  orderStatus: string;
  orderCreatedAt: string | null;
  proofs: OrderProofItem[];
}

type OrderFilter = "all" | "with_proof" | "pending" | "paid" | "inactive";

interface HeartbeatItem {
  id: string;
  deviceName: string;
  lastPingAt: string;
  status: string;
}

interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  targetId: string | null;
  metadata: unknown;
  createdAt: string;
}

interface SiteSettingsItem {
  contactName: string | null;
  contactWhatsapp: string | null;
  contactDefaultMessage: string | null;
  displayPhone: string | null;
  whatsappUrl: string | null;
}

interface OverviewPayload {
  summary: {
    totalPaidAmount: number;
    totalBaseRevenue: number;
    totalMatchedMutationsAmount: number;
    totalMatchedMutationsCount: number;
    totalVotesRecorded: number;
    totalLedgerEntries: number;
  };
  events: EventItem[];
  orders: OrderItem[];
  mutations: MutationItem[];
  proofs: ProofItem[];
  heartbeats: HeartbeatItem[];
  auditLogs: AuditLogItem[];
  siteSettings?: SiteSettingsItem;
}

type AdminTab = "overview" | "events" | "reconcile" | "simulator" | "audit";

function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Create Event form state
  const [evTitle, setEvTitle] = useState("");
  const [evSlug, setEvSlug] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evPrice, setEvPrice] = useState(2000);
  const [evCutoff, setEvCutoff] = useState(15);
  const [evStarts, setEvStarts] = useState(() =>
    toDateTimeLocalValue(new Date(Date.now() - 3600_000).toISOString())
  );
  const [evEnds, setEvEnds] = useState(() =>
    toDateTimeLocalValue(new Date(Date.now() + 7 * 86400_000).toISOString())
  );
  const [evQrisRaw, setEvQrisRaw] = useState("");
  const [evQrisFile, setEvQrisFile] = useState<File | null>(null);
  const [evBlind, setEvBlind] = useState(false);

  // Edit Event Settings modal state
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editPrice, setEditPrice] = useState(2000);
  const [editCutoff, setEditCutoff] = useState(15);
  const [editStarts, setEditStarts] = useState("");
  const [editEnds, setEditEnds] = useState("");
  const [editQrisRaw, setEditQrisRaw] = useState("");
  const [editQrisFile, setEditQrisFile] = useState<File | null>(null);
  const [editBlind, setEditBlind] = useState(false);
  const [editActive, setEditActive] = useState(true);
  const [editQrisImgError, setEditQrisImgError] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Event modal state
  const [deletingEvent, setDeletingEvent] = useState<EventItem | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Print Document selector modal state
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printEventId, setPrintEventId] = useState("");

  // Contact Person (WhatsApp) settings modal state
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactNameInput, setContactNameInput] = useState("");
  const [contactWhatsappInput, setContactWhatsappInput] = useState("");
  const [contactMessageInput, setContactMessageInput] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // Create Candidate form state
  const [candEventId, setCandEventId] = useState("");
  const [candNumber, setCandNumber] = useState(1);
  const [candName, setCandName] = useState("");
  const [candDesc, setCandDesc] = useState("");
  const [candPhoto, setCandPhoto] = useState<File | null>(null);

  // Edit Candidate Profile modal state
  const [editingCandidate, setEditingCandidate] = useState<{
    candidate: CandidateItem;
    eventTitle: string;
  } | null>(null);
  const [editCandNumber, setEditCandNumber] = useState(1);
  const [editCandName, setEditCandName] = useState("");
  const [editCandDesc, setEditCandDesc] = useState("");
  const [editCandPhotoFile, setEditCandPhotoFile] = useState<File | null>(null);
  const [editCandPhotoPreviewUrl, setEditCandPhotoPreviewUrl] = useState<
    string | null
  >(null);
  const [editCandRemovePhoto, setEditCandRemovePhoto] = useState(false);
  const [editCandPhotoImgError, setEditCandPhotoImgError] = useState(false);
  const [savingCandidate, setSavingCandidate] = useState(false);
  const [editCandError, setEditCandError] = useState<string | null>(null);
  const editCandPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Simulator form state
  const [simAmount, setSimAmount] = useState("");
  const [simRrn, setSimRrn] = useState("");
  const [simMsg, setSimMsg] = useState("");
  const [simEventId, setSimEventId] = useState("");

  // Link mutation state
  const [linkMutationId, setLinkMutationId] = useState("");
  const [linkOrderId, setLinkOrderId] = useState("");

  // Order filter & cross-check/action modals state
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [inspectingProofCtx, setInspectingProofCtx] =
    useState<ProofInspectContext | null>(null);
  const [selectedProofIdx, setSelectedProofIdx] = useState(0);
  const [proofReviewNote, setProofReviewNote] = useState("");
  const [proofActionBusy, setProofActionBusy] = useState(false);
  const [proofActionError, setProofActionError] = useState<string | null>(null);
  const [proofImageError, setProofImageError] = useState(false);
  const [proofRetryNonce, setProofRetryNonce] = useState(0);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>(
    {}
  );

  const [confirmOrderAction, setConfirmOrderAction] = useState<{
    type: "COMPLETE" | "CANCEL" | "DELETE";
    order: OrderItem;
  } | null>(null);
  const [orderActionNote, setOrderActionNote] = useState("");
  const [orderActionBusy, setOrderActionBusy] = useState(false);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as OverviewPayload;
        setData(json);
        if (!candEventId && json.events[0]) {
          setCandEventId(json.events[0].id);
        }
        setPrintEventId((prev) =>
          prev && json.events.some((ev) => ev.id === prev)
            ? prev
            : json.events[0]?.id ?? ""
        );
      }
    } finally {
      setLoading(false);
    }
  }, [candEventId, router]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!editCandPhotoFile) {
      setEditCandPhotoPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(editCandPhotoFile);
    setEditCandPhotoPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [editCandPhotoFile]);

  function openDeleteEventModal(ev: EventItem) {
    setDeletingEvent(ev);
    setDeleteConfirmSlug("");
    setDeleteError(null);
  }

  async function handleDeleteEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!deletingEvent) return;

    const deletedId = deletingEvent.id;
    const deletedTitle = deletingEvent.title;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/admin/events/${deletedId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(json.error ?? "Gagal menghapus event.");
        return;
      }

      setDeletingEvent(null);
      if (editingEvent?.id === deletedId) setEditingEvent(null);
      if (editingCandidate?.candidate.eventId === deletedId) {
        closeCandidateSettings();
      }
      if (candEventId === deletedId) setCandEventId("");
      if (simEventId === deletedId) setSimEventId("");
      if (printEventId === deletedId) setPrintEventId("");

      notify("ok", `Event "${deletedTitle}" berhasil dihapus.`);
      await loadOverview();
    } catch {
      setDeleteError("Gangguan jaringan saat menghapus event.");
    } finally {
      setDeletingBusy(false);
    }
  }

  function openPrintModal() {
    if (!data) return;
    const stillValid = data.events.some((ev) => ev.id === printEventId);
    if (!stillValid) {
      setPrintEventId(data.events[0]?.id ?? "");
    }
    setShowPrintModal(true);
  }

  function openContactModal() {
    const s = data?.siteSettings;
    setContactNameInput(s?.contactName ?? "");
    setContactWhatsappInput(s?.contactWhatsapp ?? "");
    setContactMessageInput(s?.contactDefaultMessage ?? "");
    setContactError(null);
    setShowContactModal(true);
  }

  async function handleSaveContactSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    setContactError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: contactNameInput,
          contactWhatsapp: contactWhatsappInput,
          contactDefaultMessage: contactMessageInput,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setContactError(json.error ?? "Gagal menyimpan pengaturan kontak.");
        return;
      }

      setShowContactModal(false);
      notify("ok", "Pengaturan Contact Person berhasil disimpan.");
      await loadOverview();
    } catch {
      setContactError("Gangguan jaringan saat menyimpan pengaturan kontak.");
    } finally {
      setSavingContact(false);
    }
  }

  function handleOpenPrintDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!printEventId) return;
    window.open(
      `/admin/events/${printEventId}/print`,
      "_blank",
      "noopener,noreferrer"
    );
    setShowPrintModal(false);
  }

  function openEventSettings(ev: EventItem) {
    setEditingEvent(ev);
    setEditTitle(ev.title);
    setEditSlug(ev.slug);
    setEditDesc(ev.description ?? "");
    setEditPrice(ev.pricePerVote);
    setEditCutoff(ev.orderCutoffMinutes);
    setEditStarts(toDateTimeLocalValue(ev.startsAt));
    setEditEnds(toDateTimeLocalValue(ev.endsAt));
    setEditQrisRaw(ev.qrisRawPayload ?? "");
    setEditQrisFile(null);
    setEditQrisImgError(false);
    setEditBlind(ev.isBlindMode);
    setEditActive(ev.isActive);
    setEditError(null);
  }

  async function handleSaveEventSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEvent) return;

    setSavingSettings(true);
    setEditError(null);
    try {
      const formData = new FormData();
      formData.append("title", editTitle);
      formData.append("slug", editSlug);
      formData.append("description", editDesc);
      formData.append("pricePerVote", String(editPrice));
      formData.append("orderCutoffMinutes", String(editCutoff));
      formData.append("startsAt", new Date(editStarts).toISOString());
      formData.append("endsAt", new Date(editEnds).toISOString());
      formData.append("qrisRawPayload", editQrisRaw);
      formData.append("isBlindMode", String(editBlind));
      formData.append("isActive", String(editActive));
      if (editQrisFile) {
        formData.append("qrisImage", editQrisFile);
      }

      const res = await fetch(`/api/admin/events/${editingEvent.id}`, {
        method: "PATCH",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEditError(json.error ?? "Gagal menyimpan pengaturan event.");
        return;
      }

      setEditingEvent(null);
      notify("ok", "Pengaturan event berhasil disimpan.");
      await loadOverview();
    } catch {
      setEditError("Gangguan jaringan saat menyimpan pengaturan.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    router.push("/admin/login");
    router.refresh();
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    const formData = new FormData();
    formData.append("title", evTitle);
    formData.append("slug", evSlug);
    formData.append("description", evDesc);
    formData.append("pricePerVote", String(evPrice));
    formData.append("orderCutoffMinutes", String(evCutoff));
    formData.append("startsAt", new Date(evStarts).toISOString());
    formData.append("endsAt", new Date(evEnds).toISOString());
    formData.append("qrisRawPayload", evQrisRaw);
    formData.append("isBlindMode", String(evBlind));
    formData.append("isActive", "true");
    if (evQrisFile) {
      formData.append("qrisImage", evQrisFile);
    }

    const res = await fetch("/api/admin/events", {
      method: "POST",
      body: formData,
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify("err", json.error ?? "Gagal membuat event.");
      return;
    }

    notify("ok", "Event berhasil dibuat.");
    setEvTitle("");
    setEvSlug("");
    setEvDesc("");
    setEvQrisRaw("");
    setEvQrisFile(null);
    await loadOverview();
  }

  async function handleToggleEventFlag(
    event: EventItem,
    field: "isBlindMode" | "isActive"
  ) {
    const res = await fetch(`/api/admin/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !event[field] }),
    });
    if (res.ok) {
      notify("ok", "Status event diperbarui.");
      await loadOverview();
    }
  }

  async function handleCreateCandidate(e: React.FormEvent) {
    e.preventDefault();
    const formData = new FormData();
    formData.append("eventId", candEventId);
    formData.append("number", String(candNumber));
    formData.append("name", candName);
    formData.append("description", candDesc);
    if (candPhoto) {
      formData.append("photo", candPhoto);
    }

    const res = await fetch("/api/admin/candidates", {
      method: "POST",
      body: formData,
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify("err", json.error ?? "Gagal menambah kandidat.");
      return;
    }

    notify("ok", "Kandidat berhasil ditambahkan.");
    setCandName("");
    setCandDesc("");
    setCandNumber((n) => n + 1);
    setCandPhoto(null);
    await loadOverview();
  }

  function clearSelectedCandidatePhoto() {
    setEditCandPhotoFile(null);
    if (editCandPhotoInputRef.current) {
      editCandPhotoInputRef.current.value = "";
    }
  }

  function openCandidateSettings(ev: EventItem, candidate: CandidateItem) {
    setEditingCandidate({ candidate, eventTitle: ev.title });
    setEditCandNumber(candidate.number);
    setEditCandName(candidate.name);
    setEditCandDesc(candidate.description ?? "");
    clearSelectedCandidatePhoto();
    setEditCandRemovePhoto(false);
    setEditCandPhotoImgError(false);
    setEditCandError(null);
  }

  function closeCandidateSettings() {
    setEditingCandidate(null);
    clearSelectedCandidatePhoto();
    setEditCandRemovePhoto(false);
    setEditCandError(null);
  }

  async function handleSaveCandidateSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCandidate) return;

    setSavingCandidate(true);
    setEditCandError(null);
    try {
      const formData = new FormData();
      formData.append("number", String(editCandNumber));
      formData.append("name", editCandName);
      formData.append("description", editCandDesc);
      if (editCandPhotoFile) {
        formData.append("photo", editCandPhotoFile);
      } else if (editCandRemovePhoto) {
        formData.append("removePhoto", "true");
      }

      const res = await fetch(
        `/api/admin/candidates/${editingCandidate.candidate.id}`,
        {
          method: "PATCH",
          body: formData,
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEditCandError(json.error ?? "Gagal memperbarui profil kandidat.");
        return;
      }

      closeCandidateSettings();
      notify("ok", "Profil kandidat berhasil diperbarui.");
      await loadOverview();
    } catch {
      setEditCandError("Gangguan jaringan saat menyimpan profil kandidat.");
    } finally {
      setSavingCandidate(false);
    }
  }

  async function handleDeleteCandidate(id: string) {
    const res = await fetch(`/api/admin/candidates/${id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify("err", json.error ?? "Gagal menghapus kandidat.");
      return;
    }
    if (editingCandidate?.candidate.id === id) {
      closeCandidateSettings();
    }
    notify("ok", "Kandidat dihapus.");
    await loadOverview();
  }

  async function handleSimulateMutation(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/simulate-mutation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Number.parseInt(simAmount, 10),
        rrn: simRrn.trim() || undefined,
        rawMessage: simMsg.trim() || undefined,
        eventId: simEventId || undefined,
      }),
    });
    const json = (await res.json()) as {
      status?: string;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      notify("err", json.error ?? json.message ?? "Simulasi gagal.");
      return;
    }
    notify("ok", `[${json.status}] ${json.message ?? "Mutasi diproses."}`);
    setSimRrn("");
    await loadOverview();
  }

  async function handleReviewProof(
    proofId: string,
    mode: "APPROVE_PROOF" | "REJECT_PROOF",
    note?: string
  ): Promise<boolean> {
    setProofActionBusy(true);
    setProofActionError(null);
    try {
      const res = await fetch("/api/admin/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          proofId,
          ...(note?.trim() ? { note: note.trim() } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        const errMsg = json.error ?? "Gagal memproses bukti.";
        setProofActionError(errMsg);
        notify("err", errMsg);
        return false;
      }
      notify(
        "ok",
        mode === "APPROVE_PROOF"
          ? "Bukti disetujui dan suara dicatat."
          : "Bukti ditolak."
      );
      setInspectingProofCtx(null);
      setProofReviewNote("");
      await loadOverview();
      return true;
    } catch {
      const errMsg = "Gangguan jaringan saat memproses bukti.";
      setProofActionError(errMsg);
      notify("err", errMsg);
      return false;
    } finally {
      setProofActionBusy(false);
    }
  }

  function openProofInspectFromOrder(o: OrderItem) {
    if (o.proofs.length === 0) return;
    setInspectingProofCtx({
      orderId: o.id,
      voterName: o.voterName,
      isAnonymous: o.isAnonymous,
      eventTitle: o.event.title,
      candidateLabel: `No. ${o.candidate.number} ${o.candidate.name}`,
      voteQty: o.voteQty,
      baseAmount: o.baseAmount,
      totalAmount: o.totalAmount,
      orderStatus: o.status,
      orderCreatedAt: o.createdAt,
      proofs: o.proofs,
    });
    setSelectedProofIdx(0);
    setProofImageError(false);
    setProofRetryNonce(0);
    setProofReviewNote("");
    setProofActionError(null);
  }

  function openProofInspectFromProofItem(p: ProofItem) {
    const matchedOrder = data?.orders.find((o) => o.id === p.orderId);
    if (matchedOrder && matchedOrder.proofs.length > 0) {
      const idx = matchedOrder.proofs.findIndex((pr) => pr.id === p.id);
      setInspectingProofCtx({
        orderId: matchedOrder.id,
        voterName: matchedOrder.voterName,
        isAnonymous: matchedOrder.isAnonymous,
        eventTitle: matchedOrder.event.title,
        candidateLabel: `No. ${matchedOrder.candidate.number} ${matchedOrder.candidate.name}`,
        voteQty: matchedOrder.voteQty,
        baseAmount: matchedOrder.baseAmount,
        totalAmount: matchedOrder.totalAmount,
        orderStatus: matchedOrder.status,
        orderCreatedAt: matchedOrder.createdAt,
        proofs: matchedOrder.proofs,
      });
      setSelectedProofIdx(idx >= 0 ? idx : 0);
    } else {
      setInspectingProofCtx({
        orderId: p.orderId,
        voterName: p.order.voterName,
        isAnonymous: Boolean(p.order.isAnonymous),
        eventTitle: p.order.event.title,
        candidateLabel: `No. ${p.order.candidate.number} ${p.order.candidate.name}`,
        voteQty: p.order.voteQty ?? null,
        baseAmount: p.order.baseAmount ?? null,
        totalAmount: p.order.totalAmount,
        orderStatus: p.order.status,
        orderCreatedAt: p.order.createdAt ?? null,
        proofs: [
          {
            id: p.id,
            orderId: p.orderId,
            imageUrl: p.imageUrl,
            imageHash: p.imageHash,
            rrnInput: p.rrnInput,
            status: p.status,
            reviewedBy: p.reviewedBy ?? null,
            reviewNote: p.reviewNote,
            createdAt: p.createdAt,
          },
        ],
      });
      setSelectedProofIdx(0);
    }
    setProofImageError(false);
    setProofRetryNonce(0);
    setProofReviewNote("");
    setProofActionError(null);
  }

  function openOrderActionModal(
    type: "COMPLETE" | "CANCEL" | "DELETE",
    order: OrderItem
  ) {
    setConfirmOrderAction({ type, order });
    setOrderActionNote("");
    setOrderActionError(null);
  }

  async function handleConfirmOrderAction(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmOrderAction) return;

    const { type, order } = confirmOrderAction;
    setOrderActionBusy(true);
    setOrderActionError(null);
    try {
      const res =
        type === "DELETE"
          ? await fetch(`/api/admin/orders/${order.id}`, {
              method: "DELETE",
            })
          : await fetch(`/api/admin/orders/${order.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: type,
                note: orderActionNote.trim() || undefined,
              }),
            });

      const json = (await res.json()) as {
        error?: string;
        revertedVotes?: number;
      };
      if (!res.ok) {
        setOrderActionError(json.error ?? "Gagal memproses aksi order.");
        return;
      }

      if (inspectingProofCtx?.orderId === order.id) {
        setInspectingProofCtx(null);
      }
      setConfirmOrderAction(null);

      if (type === "COMPLETE") {
        notify(
          "ok",
          `Order #${order.id.slice(0, 8)} selesai dan ${order.voteQty} suara tercatat.`
        );
      } else if (type === "CANCEL") {
        notify(
          "ok",
          json.revertedVotes && json.revertedVotes > 0
            ? `Order #${order.id.slice(0, 8)} dibatalkan dan ${json.revertedVotes} suara dikembalikan.`
            : `Order #${order.id.slice(0, 8)} berhasil dibatalkan.`
        );
      } else {
        notify(
          "ok",
          json.revertedVotes && json.revertedVotes > 0
            ? `Order #${order.id.slice(0, 8)} dihapus permanen dan ${json.revertedVotes} suara dikembalikan.`
            : `Order #${order.id.slice(0, 8)} berhasil dihapus permanen.`
        );
      }

      await loadOverview();
    } catch {
      setOrderActionError("Gangguan jaringan saat memproses aksi order.");
    } finally {
      setOrderActionBusy(false);
    }
  }

  async function handleLinkMutation(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "LINK_MUTATION",
        mutationId: linkMutationId,
        orderId: linkOrderId,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify("err", json.error ?? "Gagal menautkan mutasi.");
      return;
    }
    notify("ok", "Mutasi ditautkan dan order selesai diproses.");
    setLinkMutationId("");
    setLinkOrderId("");
    await loadOverview();
  }

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Memuat dashboard admin...
      </div>
    );
  }

  const pendingOrders = data.orders.filter((o) => o.status === "PENDING");
  const ordersWithProof = data.orders.filter((o) => o.proofs.length > 0);
  const pendingProofOrdersCount = data.orders.filter((o) =>
    o.proofs.some((p) => p.status === "PENDING_REVIEW")
  ).length;
  const filteredOrders = data.orders.filter((o) => {
    if (orderFilter === "with_proof") return o.proofs.length > 0;
    if (orderFilter === "pending") return o.status === "PENDING";
    if (orderFilter === "paid") return o.status === "PAID";
    if (orderFilter === "inactive") {
      return ["EXPIRED", "LATE_PAYMENT", "CANCELLED"].includes(o.status);
    }
    return true;
  });
  const reconcilableOrders = data.orders.filter((o) =>
    ["PENDING", "EXPIRED", "LATE_PAYMENT"].includes(o.status)
  );
  const unmatchedMutations = data.mutations.filter(
    (m) => m.status === "UNMATCHED"
  );
  const pendingProofs = data.proofs.filter(
    (p) => p.status === "PENDING_REVIEW"
  );
  const processedProofs = data.proofs.filter(
    (p) => p.status !== "PENDING_REVIEW"
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-[#1C3458] shadow-xs">
              <img
                src="/images/logo-icon.png"
                alt="Logo Votingin"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Dashboard Admin
              </h1>
              <p className="text-xs text-slate-500">
                Kelola Event, Order, dan Rekonsiliasi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openContactModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Contact Person</span>
            </button>
            <button
              type="button"
              onClick={openPrintModal}
              disabled={data.events.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak Dokumen</span>
            </button>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Halaman Publik
            </Link>
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C3458] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#152845]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6 lg:px-8">
          {(
            [
              ["overview", "Ringkasan & Order"],
              ["events", `Event & Kandidat (${data.events.length})`],
              [
                "reconcile",
                `Rekonsiliasi (${
                  unmatchedMutations.length + pendingProofs.length
                })`,
              ],
              ["simulator", "Simulator Mutasi"],
              ["audit", "Audit Log"],
            ] as Array<[AdminTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === key
                  ? "bg-gradient-to-r from-[#1C3458] to-[#0E7490] text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {toast && (
          <div
            className={`mb-5 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xs ${
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">
              Total Dana Masuk
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {formatRupiah(data.summary.totalPaidAmount)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Total nilai vote: {formatRupiah(data.summary.totalBaseRevenue)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">
              Total Suara Sah
            </div>
            <div className="mt-1 text-2xl font-bold text-[#1C3458]">
              {new Intl.NumberFormat("id-ID").format(
                data.summary.totalVotesRecorded
              )}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {data.summary.totalLedgerEntries} transaksi tercatat
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">
              Mutasi Terverifikasi
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {formatRupiah(data.summary.totalMatchedMutationsAmount)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {data.summary.totalMatchedMutationsCount} cocok •{" "}
              {unmatchedMutations.length} belum cocok
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Status Listener</span>
              <Activity className="h-4 w-4 text-slate-400" />
            </div>
            {data.heartbeats.length === 0 ? (
              <div className="mt-2 text-xs font-medium text-amber-700">
                Belum ada perangkat listener terhubung
              </div>
            ) : (
              <div className="mt-2 space-y-1">
                {data.heartbeats.map((hb) => {
                  const ageMin = Math.round(
                    (Date.now() - new Date(hb.lastPingAt).getTime()) / 60000
                  );
                  return (
                    <div key={hb.id} className="text-xs">
                      <span className="font-semibold text-slate-900">
                        {hb.deviceName}
                      </span>{" "}
                      <span
                        className={
                          ageMin <= 5 ? "text-emerald-600" : "text-rose-600"
                        }
                      >
                        ({hb.status}, {ageMin}m lalu)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Tab: Overview */}
        {tab === "overview" && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar Order Terbaru ({filteredOrders.length}
                  {orderFilter !== "all" ? ` dari ${data.orders.length}` : ""})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Menunggu bayar: {pendingOrders.length} • Sudah upload bukti:{" "}
                  {ordersWithProof.length}
                  {pendingProofOrdersCount > 0 && (
                    <span className="ml-1 font-semibold text-amber-700">
                      ({pendingProofOrdersCount} menunggu cek)
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["all", "Semua", data.orders.length],
                    ["with_proof", "Ada Bukti", ordersWithProof.length],
                    ["pending", "Menunggu Bayar", pendingOrders.length],
                    [
                      "paid",
                      "Lunas",
                      data.orders.filter((o) => o.status === "PAID").length,
                    ],
                    [
                      "inactive",
                      "Batal / Kedaluwarsa",
                      data.orders.filter((o) =>
                        ["EXPIRED", "LATE_PAYMENT", "CANCELLED"].includes(
                          o.status
                        )
                      ).length,
                    ],
                  ] as Array<[OrderFilter, string, number]>
                ).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOrderFilter(key)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      orderFilter === key
                        ? "bg-[#1C3458] text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        orderFilter === key
                          ? "bg-white/20 text-white"
                          : key === "with_proof" && pendingProofOrdersCount > 0
                          ? "bg-amber-200 text-amber-900"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3">Waktu</th>
                    <th className="py-2.5 pr-3">Pemilih</th>
                    <th className="py-2.5 pr-3">Event & Kandidat</th>
                    <th className="py-2.5 pr-3">Qty</th>
                    <th className="py-2.5 pr-3">Nominal</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Bukti Bayar</th>
                    <th className="py-2.5">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((o) => {
                    const latestProof = o.proofs[0] ?? null;
                    const canComplete = [
                      "PENDING",
                      "EXPIRED",
                      "LATE_PAYMENT",
                    ].includes(o.status);
                    const canCancel = o.status !== "CANCELLED";

                    return (
                      <tr key={o.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-3 pr-3 whitespace-nowrap text-slate-500">
                          <div>{formatDateTimeId(o.createdAt)}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                            #{o.id.slice(0, 8)}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">
                              {o.isAnonymous ? "Anonim" : o.voterName}
                            </span>
                            {o.isAnonymous && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                Anonim
                              </span>
                            )}
                          </div>
                          {o.supportMessage && (
                            <div className="mt-0.5 max-w-xs truncate text-[11px] italic text-slate-500">
                              &ldquo;{o.supportMessage}&rdquo;
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800">
                            {o.event.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            No. {o.candidate.number} {o.candidate.name}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-semibold">{o.voteQty}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">
                            {formatRupiah(o.totalAmount)}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              o.status === "PAID"
                                ? "bg-emerald-100 text-emerald-700"
                                : o.status === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : o.status === "LATE_PAYMENT"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          {latestProof ? (
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  latestProof.status === "APPROVED"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : latestProof.status === "REJECTED"
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {latestProof.status === "APPROVED"
                                  ? "Disetujui"
                                  : latestProof.status === "REJECTED"
                                  ? "Ditolak"
                                  : "Menunggu Cek"}
                              </span>
                              <button
                                type="button"
                                onClick={() => openProofInspectFromOrder(o)}
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-1 text-[11px] font-semibold text-cyan-800 transition hover:bg-cyan-100"
                              >
                                <ImageIcon className="h-3 w-3" />
                                <span>
                                  Lihat Bukti
                                  {o.proofs.length > 1
                                    ? ` (${o.proofs.length})`
                                    : ""}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              Belum upload
                            </span>
                          )}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canComplete && (
                              <button
                                type="button"
                                onClick={() =>
                                  openOrderActionModal("COMPLETE", o)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Selesaikan</span>
                              </button>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => openOrderActionModal("CANCEL", o)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                              >
                                <Ban className="h-3 w-3" />
                                <span>Batalkan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openOrderActionModal("DELETE", o)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Hapus</span>
                            </button>
                            {o.status === "PENDING" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSimAmount(String(o.totalAmount));
                                  setSimEventId(o.eventId);
                                  setTab("simulator");
                                }}
                                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-cyan-700 transition hover:bg-cyan-50 hover:underline"
                              >
                                Simulasi
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-slate-500"
                      >
                        {data.orders.length === 0
                          ? "Belum ada pesanan vote."
                          : "Tidak ada pesanan yang cocok dengan filter ini."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab: Events & Candidates */}
        {tab === "events" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateEvent}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Plus className="h-4 w-4 text-cyan-700" />
                <span>Buat Event Baru</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Event
                  </label>
                  <input
                    type="text"
                    required
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Pemilihan Duta Kampus"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Slug URL
                  </label>
                  <input
                    type="text"
                    required
                    value={evSlug}
                    onChange={(e) => setEvSlug(e.target.value)}
                    placeholder="duta-kampus-2026"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Harga per Vote (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={evPrice}
                    onChange={(e) => setEvPrice(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Batas Order (Menit sblm tutup)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={evCutoff}
                    onChange={(e) => setEvCutoff(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Waktu Mulai
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={evStarts}
                    onChange={(e) => setEvStarts(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Waktu Berakhir
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={evEnds}
                    onChange={(e) => setEvEnds(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Gambar QRIS (Opsional, PNG/JPG/WEBP)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setEvQrisFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Data String QRIS (Opsional, untuk QR nominal otomatis)
                </label>
                <textarea
                  rows={2}
                  value={evQrisRaw}
                  onChange={(e) => setEvQrisRaw(e.target.value)}
                  placeholder="000201010211..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px] focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={evBlind}
                  onChange={(e) => setEvBlind(e.target.checked)}
                />
                <span>
                  Aktifkan Blind Mode (sembunyikan perolehan suara publik)
                </span>
              </label>

              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2]"
              >
                Simpan Event
              </button>
            </form>

            {/* Add Candidate Form */}
            <form
              onSubmit={handleCreateCandidate}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Plus className="h-4 w-4 text-cyan-700" />
                <span>Tambah Kandidat</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Event
                </label>
                <select
                  required
                  value={candEventId}
                  onChange={(e) => setCandEventId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                >
                  <option value="">-- Pilih Event --</option>
                  {data.events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    No. Urut
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={candNumber}
                    onChange={(e) => setCandNumber(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Kandidat
                  </label>
                  <input
                    type="text"
                    required
                    value={candName}
                    onChange={(e) => setCandName(e.target.value)}
                    placeholder="Nama Lengkap Kandidat"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Visi / Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={candDesc}
                  onChange={(e) => setCandDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Foto Kandidat (Opsional)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setCandPhoto(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>

              <button
                type="submit"
                disabled={!candEventId}
                className="w-full rounded-xl bg-[#1C3458] py-2.5 text-xs font-semibold text-white transition hover:bg-[#152845] disabled:bg-slate-300"
              >
                Tambah Kandidat
              </button>
            </form>

            {/* Existing Events List */}
            <div className="space-y-4 lg:col-span-2">
              {data.events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {ev.title}
                        </h3>
                        <Link
                          href={`/events/${ev.slug}`}
                          className="text-xs font-semibold text-cyan-700 hover:underline"
                        >
                          /events/{ev.slug}
                        </Link>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Harga: {formatRupiah(ev.pricePerVote)} • Selesai:{" "}
                        {formatDateTimeId(ev.endsAt)} • QRIS:{" "}
                        {ev.qrisRawPayload ? "Otomatis" : "Statis"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/events/${ev.id}/print`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Cetak</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEventSettings(ev)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        <span>Pengaturan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleEventFlag(ev, "isBlindMode")}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        {ev.isBlindMode ? (
                          <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                        ) : (
                          <Eye className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        <span>
                          {ev.isBlindMode ? "Blind ON" : "Blind OFF"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleEventFlag(ev, "isActive")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          ev.isActive
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {ev.isActive ? "Aktif" : "Nonaktif"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteEventModal(ev)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {ev.candidates.map((c) => {
                      const thumbKey = c.photoUrl
                        ? `cand:${c.photoUrl}`
                        : null;
                      const showThumb =
                        Boolean(c.photoUrl) &&
                        (!thumbKey || !failedThumbIds[thumbKey]);
                      return (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-400">
                              {showThumb && c.photoUrl ? (
                                <img
                                  src={c.photoUrl}
                                  alt={c.name}
                                  onError={() => {
                                    if (thumbKey) {
                                      setFailedThumbIds((prev) => ({
                                        ...prev,
                                        [thumbKey]: true,
                                      }));
                                    }
                                  }}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span>#{c.number}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-900">
                                No. {c.number} — {c.name}
                              </div>
                              <div className="text-slate-500">
                                {c.totalVotes} suara sah
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openCandidateSettings(ev, c)}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-cyan-50 hover:text-cyan-700"
                              title="Edit profil & foto kandidat"
                              aria-label={`Edit profil kandidat ${c.name}`}
                            >
                              <Settings className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCandidate(c.id)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              title="Hapus kandidat"
                              aria-label={`Hapus kandidat ${c.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab: Reconcile */}
        {tab === "reconcile" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Pending Manual Proofs */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <FileCheck2 className="h-4 w-4 text-cyan-700" />
                <span>
                  Antrean Bukti Pembayaran Manual ({pendingProofs.length})
                </span>
              </div>
              <div className="mt-4 space-y-4">
                {pendingProofs.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => openProofInspectFromProofItem(p)}
                          className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition hover:opacity-90"
                          title="Periksa bukti pembayaran"
                        >
                          {failedThumbIds[p.id] ? (
                            <ImageIcon className="h-6 w-6 text-slate-400" />
                          ) : (
                            <img
                              src={p.imageUrl}
                              alt={`Bukti ${p.orderId}`}
                              onError={() =>
                                setFailedThumbIds((prev) => ({
                                  ...prev,
                                  [p.id]: true,
                                }))
                              }
                              className="h-full w-full object-cover"
                            />
                          )}
                        </button>
                        <div>
                          <div className="font-bold text-slate-900">
                            {p.order.isAnonymous ? "Anonim" : p.order.voterName}{" "}
                            — {formatRupiah(p.order.totalAmount)}
                          </div>
                          <div className="text-slate-500">
                            {p.order.event.title} • No. {p.order.candidate.number}{" "}
                            {p.order.candidate.name}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-slate-500">
                            Order: {p.orderId} ({p.order.status}) • RRN:{" "}
                            {p.rrnInput ?? "-"}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openProofInspectFromProofItem(p)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 font-semibold text-cyan-800 transition hover:bg-cyan-100"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Lihat Bukti</span>
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={proofActionBusy}
                        onClick={() =>
                          handleReviewProof(p.id, "APPROVE_PROOF")
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Setujui & Catat Vote</span>
                      </button>
                      <button
                        type="button"
                        disabled={proofActionBusy}
                        onClick={() => handleReviewProof(p.id, "REJECT_PROOF")}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                ))}
                {pendingProofs.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Tidak ada bukti manual yang menunggu peninjauan.
                  </p>
                )}
              </div>

              {processedProofs.length > 0 && (
                <div className="mt-6 border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-bold text-slate-700">
                    Riwayat Bukti Diproses ({processedProofs.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {processedProofs.slice(0, 15).map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                p.status === "APPROVED"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {p.status === "APPROVED"
                                ? "Disetujui"
                                : "Ditolak"}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {p.order.isAnonymous
                                ? "Anonim"
                                : p.order.voterName}
                            </span>
                            <span className="font-mono text-slate-600">
                              {formatRupiah(p.order.totalAmount)}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {p.order.event.title} •{" "}
                            {formatDateTimeId(p.createdAt)}
                            {p.reviewNote ? ` • ${p.reviewNote}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openProofInspectFromProofItem(p)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          <ImageIcon className="h-3 w-3" />
                          <span>Lihat Bukti</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Unmatched Mutations Linker */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Tautkan Mutasi Belum Cocok ({unmatchedMutations.length})
              </h2>
              <form onSubmit={handleLinkMutation} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pilih Mutasi
                  </label>
                  <select
                    required
                    value={linkMutationId}
                    onChange={(e) => setLinkMutationId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">-- Pilih Mutasi --</option>
                    {unmatchedMutations.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatRupiah(m.amount)} — RRN {m.rrn} ({m.source})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pilih Order Target
                  </label>
                  <select
                    required
                    value={linkOrderId}
                    onChange={(e) => setLinkOrderId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">-- Pilih Order --</option>
                    {reconcilableOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {formatRupiah(o.totalAmount)} —{" "}
                        {o.isAnonymous ? "Anonim" : o.voterName} ({o.status})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-4 py-2 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2]"
                >
                  Tautkan & Selesaikan Order
                </button>
              </form>
            </section>
          </div>
        )}

        {/* Tab: Mutation Simulator */}
        {tab === "simulator" && (
          <section className="mt-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FlaskConical className="h-4 w-4 text-cyan-700" />
              <span>Simulator Mutasi Masuk</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Simulasikan mutasi masuk untuk menguji pencocokan nominal
              pembayaran.
            </p>

            <form onSubmit={handleSimulateMutation} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nominal Masuk (Rp)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  placeholder="Contoh: 2000"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  RRN / ID Referensi (Opsional)
                </label>
                <input
                  type="text"
                  value={simRrn}
                  onChange={(e) => setSimRrn(e.target.value)}
                  placeholder="Contoh: RRN-TEST-001"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Event (Opsional)
                </label>
                <select
                  value={simEventId}
                  onChange={(e) => setSimEventId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Semua Event</option>
                  {data.events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Catatan Mutasi (Opsional)
                </label>
                <input
                  type="text"
                  value={simMsg}
                  onChange={(e) => setSimMsg(e.target.value)}
                  placeholder="QRIS Payment Received..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2]"
              >
                Kirim Simulasi Mutasi
              </button>
            </form>
          </section>
        )}

        {/* Tab: Audit Log */}
        {tab === "audit" && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Riwayat Audit Log (50 Terbaru)
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Aktor</th>
                    <th className="py-2 pr-3">Aksi</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                        {formatDateTimeId(log.createdAt)}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {log.actor}
                      </td>
                      <td className="py-2 pr-3 font-mono text-cyan-800">
                        {log.action}
                      </td>
                      <td className="py-2 pr-3 font-mono text-slate-500">
                        {log.targetId ?? "-"}
                      </td>
                      <td className="py-2 font-mono text-[11px] text-slate-600">
                        {log.metadata ? JSON.stringify(log.metadata) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Event Settings Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-700">
                  Pengaturan Event
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                  {editingEvent.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup pengaturan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEventSettings} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Event
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Slug URL
                  </label>
                  <input
                    type="text"
                    required
                    value={editSlug}
                    onChange={(e) => setEditSlug(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Harga per Vote (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Batas Order (Menit sblm tutup)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editCutoff}
                    onChange={(e) => setEditCutoff(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Waktu Mulai
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editStarts}
                    onChange={(e) => setEditStarts(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Waktu Berakhir
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editEnds}
                    onChange={(e) => setEditEnds(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Ganti Gambar QRIS (Opsional)
                </label>
                {editingEvent.qrisImageUrl && (
                  <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
                    {editQrisImgError ? (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600">
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                    ) : (
                      <img
                        src={editingEvent.qrisImageUrl}
                        alt="QRIS saat ini"
                        onError={() => setEditQrisImgError(true)}
                        className="h-12 w-12 rounded-lg bg-white object-contain"
                      />
                    )}
                    <span
                      className={`text-[11px] ${
                        editQrisImgError ? "font-medium text-amber-700" : "text-slate-600"
                      }`}
                    >
                      {editQrisImgError
                        ? "Gambar QRIS lama tidak ditemukan di server. Silakan unggah ulang file QRIS di bawah agar tersimpan permanen."
                        : "Gambar QRIS saat ini aktif. Unggah file baru jika ingin mengganti."}
                    </span>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setEditQrisFile(e.target.files?.[0] ?? null)}
                  className="mt-2 block w-full text-xs text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Data String QRIS (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={editQrisRaw}
                  onChange={(e) => setEditQrisRaw(e.target.value)}
                  placeholder="Kosongkan jika tidak menggunakan QR otomatis"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px] focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-4 rounded-2xl bg-slate-50 p-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                  />
                  <span>Event Aktif</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editBlind}
                    onChange={(e) => setEditBlind(e.target.checked)}
                  />
                  <span>Blind Mode (Sembunyikan Suara)</span>
                </label>
              </div>

              {editError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-5 py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2] disabled:opacity-60"
                >
                  {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Candidate Profile Settings Modal */}
      {editingCandidate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-700">
                  Pengaturan Profil Kandidat
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                  No. {editingCandidate.candidate.number} —{" "}
                  {editingCandidate.candidate.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingCandidate.eventTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCandidateSettings}
                className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup profil kandidat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCandidateSettings}
              className="mt-5 space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nomor Urut
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editCandNumber}
                    onChange={(e) => setEditCandNumber(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Kandidat
                  </label>
                  <input
                    type="text"
                    required
                    value={editCandName}
                    onChange={(e) => setEditCandName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Visi / Deskripsi Singkat
                </label>
                <textarea
                  rows={3}
                  value={editCandDesc}
                  onChange={(e) => setEditCandDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Foto Kandidat
                </label>

                <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {editCandPhotoPreviewUrl ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={editCandPhotoPreviewUrl}
                          alt="Preview foto kandidat baru"
                          className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                        />
                        <div className="min-w-0 text-[11px] text-slate-700">
                          <div className="font-semibold text-emerald-700">
                            Foto baru siap disimpan
                          </div>
                          {editCandPhotoFile && (
                            <div className="truncate text-slate-500">
                              {editCandPhotoFile.name}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearSelectedCandidatePhoto}
                        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        Batalkan
                      </button>
                    </div>
                  ) : editingCandidate.candidate.photoUrl &&
                    !editCandRemovePhoto ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {editCandPhotoImgError ? (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
                            <AlertTriangle className="h-5 w-5" />
                          </div>
                        ) : (
                          <img
                            src={editingCandidate.candidate.photoUrl}
                            alt={editingCandidate.candidate.name}
                            onError={() => setEditCandPhotoImgError(true)}
                            className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                          />
                        )}
                        <span
                          className={`text-[11px] ${
                            editCandPhotoImgError
                              ? "font-medium text-amber-700"
                              : "text-slate-600"
                          }`}
                        >
                          {editCandPhotoImgError
                            ? "Foto lama tidak ditemukan di server. Unggah foto baru di bawah atau hapus foto."
                            : "Foto profil aktif. Pilih file baru di bawah jika ingin mengganti."}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditCandRemovePhoto(true)}
                        className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        Hapus Foto
                      </button>
                    </div>
                  ) : editCandRemovePhoto ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-medium text-amber-700">
                        Foto kandidat akan dihapus saat profil disimpan.
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditCandRemovePhoto(false)}
                        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        Batalkan Hapus
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-slate-400">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Belum ada foto kandidat. Pilih file untuk menambahkan.
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={editCandPhotoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setEditCandPhotoFile(file);
                    if (file) {
                      setEditCandRemovePhoto(false);
                    }
                  }}
                  className="mt-2 block w-full text-xs text-slate-600"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Format PNG, JPG, atau WEBP (maks. 5 MB).
                </p>
              </div>

              {editCandError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {editCandError}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeCandidateSettings}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCandidate}
                  className="rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-5 py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2] disabled:opacity-60"
                >
                  {savingCandidate ? "Menyimpan..." : "Simpan Profil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Event Confirmation Modal */}
      {deletingEvent && (() => {
        const totalVotes = deletingEvent.candidates.reduce(
          (sum, c) => sum + c.totalVotes,
          0
        );
        const requiresSlugConfirm = totalVotes > 0;
        const canSubmitDelete =
          !deletingBusy &&
          (!requiresSlugConfirm ||
            deleteConfirmSlug.trim() === deletingEvent.slug);

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                      Hapus Event Permanen
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      {deletingEvent.title}
                    </h2>
                    <p className="font-mono text-xs text-slate-500">
                      /events/{deletingEvent.slug}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingEvent(null)}
                  disabled={deletingBusy}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup konfirmasi hapus"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleDeleteEvent} className="mt-5 space-y-4">
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-900">
                  <p className="font-semibold">
                    Tindakan ini tidak dapat dibatalkan.
                  </p>
                  <p className="mt-1 leading-relaxed text-rose-800">
                    Seluruh data kandidat ({deletingEvent.candidates.length}{" "}
                    kandidat), pesanan vote, catatan suara sah ({totalVotes}{" "}
                    suara), dan bukti pembayaran manual milik event ini akan
                    dihapus permanen.
                  </p>
                </div>

                {requiresSlugConfirm && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Event ini sudah memiliki{" "}
                      <span className="font-bold text-rose-700">
                        {totalVotes} suara sah
                      </span>
                      . Ketik slug{" "}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900">
                        {deletingEvent.slug}
                      </span>{" "}
                      untuk konfirmasi:
                    </label>
                    <input
                      type="text"
                      required
                      value={deleteConfirmSlug}
                      onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                      placeholder={deletingEvent.slug}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                )}

                {deleteError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {deleteError}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={deletingBusy}
                    onClick={() => setDeletingEvent(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmitDelete}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {deletingBusy ? "Menghapus..." : "Hapus Permanen"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Print Document Event Selector Modal */}
      {showPrintModal && (() => {
        const selectedPrintEvent =
          data.events.find((ev) => ev.id === printEventId) ?? null;
        const selectedTotalVotes = selectedPrintEvent
          ? selectedPrintEvent.candidates.reduce(
              (sum, c) => sum + c.totalVotes,
              0
            )
          : 0;

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-cyan-700">
                    Cetak Dokumen Event
                  </span>
                  <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                    Pilih Event untuk Dicetak
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup pilihan cetak"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleOpenPrintDocument} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Event
                  </label>
                  <select
                    required
                    value={printEventId}
                    onChange={(e) => setPrintEventId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-cyan-600 focus:outline-none"
                  >
                    {data.events.map((ev) => {
                      const votes = ev.candidates.reduce(
                        (s, c) => s + c.totalVotes,
                        0
                      );
                      return (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({ev.slug}) —{" "}
                          {ev.isActive ? "Aktif" : "Nonaktif"} • {votes} suara
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedPrintEvent && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                    <div className="font-bold text-slate-900">
                      {selectedPrintEvent.title}
                    </div>
                    <div className="mt-1 space-y-1 text-slate-600">
                      <div>
                        Periode: {formatDateTimeId(selectedPrintEvent.startsAt)}{" "}
                        – {formatDateTimeId(selectedPrintEvent.endsAt)}
                      </div>
                      <div>
                        Kandidat: {selectedPrintEvent.candidates.length} • Total
                        Suara Sah:{" "}
                        <span className="font-semibold text-slate-900">
                          {selectedTotalVotes}
                        </span>
                      </div>
                      <div>
                        Harga per Vote:{" "}
                        {formatRupiah(selectedPrintEvent.pricePerVote)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPrintModal(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={!printEventId}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-5 py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2] disabled:opacity-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Buka &amp; Cetak Dokumen</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Cross-Check Payment Proof Modal */}
      {inspectingProofCtx && (() => {
        const proofs = inspectingProofCtx.proofs;
        const safeIdx =
          selectedProofIdx >= 0 && selectedProofIdx < proofs.length
            ? selectedProofIdx
            : 0;
        const activeProof = proofs[safeIdx];
        const orderCanComplete = ["PENDING", "EXPIRED", "LATE_PAYMENT"].includes(
          inspectingProofCtx.orderStatus
        );
        const matchingOrder =
          data.orders.find((o) => o.id === inspectingProofCtx.orderId) ?? null;

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-3xl sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-cyan-700">
                    Cross-Check Bukti Pembayaran
                  </span>
                  <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                    {inspectingProofCtx.isAnonymous
                      ? "Anonim"
                      : inspectingProofCtx.voterName}{" "}
                    — {formatRupiah(inspectingProofCtx.totalAmount)}
                  </h2>
                  <p className="font-mono text-xs text-slate-500">
                    Order #{inspectingProofCtx.orderId} • Status:{" "}
                    <span className="font-semibold text-slate-800">
                      {inspectingProofCtx.orderStatus}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={proofActionBusy}
                  onClick={() => setInspectingProofCtx(null)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup cross-check bukti"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 grid gap-5 md:grid-cols-2">
                {/* Left: Proof Image Preview */}
                <div className="space-y-3">
                  {proofs.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {proofs.map((pr, idx) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            setSelectedProofIdx(idx);
                            setProofImageError(false);
                            setProofRetryNonce(0);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            idx === safeIdx
                              ? "bg-[#1C3458] text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          Bukti #{idx + 1} (
                          {pr.status === "APPROVED"
                            ? "OK"
                            : pr.status === "REJECTED"
                            ? "Ditolak"
                            : "Cek"}
                          )
                        </button>
                      ))}
                    </div>
                  )}

                  {activeProof && (() => {
                    const activeProofImgSrc =
                      proofRetryNonce > 0
                        ? `${activeProof.imageUrl}?r=${proofRetryNonce}`
                        : activeProof.imageUrl;
                    return proofImageError ? (
                      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-amber-300 bg-amber-50/80 p-6 text-center text-xs text-amber-900">
                        <AlertTriangle className="mb-2 h-8 w-8 text-amber-600" />
                        <p className="font-semibold">
                          Gambar bukti pembayaran gagal dimuat atau file lama
                          tidak ditemukan di server.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setProofImageError(false);
                            setProofRetryNonce((n) => n + 1);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1C3458] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#152845]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Muat Ulang Gambar</span>
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/5 p-2">
                        <img
                          src={activeProofImgSrc}
                          alt={`Bukti pembayaran ${inspectingProofCtx.orderId}`}
                          onError={() => setProofImageError(true)}
                          className="mx-auto max-h-[420px] w-full rounded-xl object-contain"
                        />
                      </div>
                    );
                  })()}

                  {activeProof && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">
                        Diunggah: {formatDateTimeId(activeProof.createdAt)}
                      </span>
                      <a
                        href={activeProof.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-cyan-700 hover:underline"
                      >
                        <span>Buka Ukuran Penuh</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>

                {/* Right: Order & Proof Details + Review Actions */}
                <div className="flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-800">
                        Nominal Tagihan Order
                      </div>
                      <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
                        {formatRupiah(inspectingProofCtx.totalAmount)}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Event</span>
                        <span className="text-right font-semibold text-slate-900">
                          {inspectingProofCtx.eventTitle}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Kandidat</span>
                        <span className="text-right font-semibold text-slate-900">
                          {inspectingProofCtx.candidateLabel}
                        </span>
                      </div>
                      {inspectingProofCtx.voteQty !== null && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Jumlah Vote</span>
                          <span className="font-semibold text-slate-900">
                            {inspectingProofCtx.voteQty} suara
                          </span>
                        </div>
                      )}
                      {inspectingProofCtx.orderCreatedAt && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Waktu Order</span>
                          <span className="text-slate-700">
                            {formatDateTimeId(
                              inspectingProofCtx.orderCreatedAt
                            )}
                          </span>
                        </div>
                      )}
                      {activeProof && (
                        <>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500">Input RRN</span>
                            <span className="font-mono font-semibold text-slate-900">
                              {activeProof.rrnInput ?? "-"}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500">Status Bukti</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                activeProof.status === "APPROVED"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : activeProof.status === "REJECTED"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {activeProof.status}
                            </span>
                          </div>
                          {activeProof.reviewNote && (
                            <div className="pt-1 text-[11px] text-slate-600">
                              Catatan review: {activeProof.reviewNote}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {activeProof &&
                      activeProof.status === "PENDING_REVIEW" &&
                      orderCanComplete && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Catatan Peninjauan (Opsional)
                          </label>
                          <input
                            type="text"
                            value={proofReviewNote}
                            onChange={(e) => setProofReviewNote(e.target.value)}
                            placeholder="Contoh: Nominal dan waktu transfer sesuai"
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                          />
                        </div>
                      )}

                    {proofActionError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {proofActionError}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={proofActionBusy}
                      onClick={() => setInspectingProofCtx(null)}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Tutup
                    </button>

                    {activeProof &&
                    activeProof.status === "PENDING_REVIEW" &&
                    orderCanComplete ? (
                      <>
                        <button
                          type="button"
                          disabled={proofActionBusy}
                          onClick={() =>
                            handleReviewProof(
                              activeProof.id,
                              "REJECT_PROOF",
                              proofReviewNote
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak Bukti</span>
                        </button>
                        <button
                          type="button"
                          disabled={proofActionBusy}
                          onClick={() =>
                            handleReviewProof(
                              activeProof.id,
                              "APPROVE_PROOF",
                              proofReviewNote
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {proofActionBusy
                              ? "Memproses..."
                              : "Setujui & Selesaikan Pembayaran"}
                          </span>
                        </button>
                      </>
                    ) : (
                      orderCanComplete &&
                      matchingOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingProofCtx(null);
                            openOrderActionModal("COMPLETE", matchingOrder);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Selesaikan Pembayaran</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Order Action Confirmation Modal (COMPLETE / CANCEL / DELETE) */}
      {confirmOrderAction && (() => {
        const { type, order } = confirmOrderAction;
        const latestProof = order.proofs[0] ?? null;

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      type === "COMPLETE"
                        ? "bg-emerald-100 text-emerald-700"
                        : type === "CANCEL"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {type === "COMPLETE" ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : type === "CANCEL" ? (
                      <Ban className="h-5 w-5" />
                    ) : (
                      <Trash2 className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        type === "COMPLETE"
                          ? "text-emerald-700"
                          : type === "CANCEL"
                          ? "text-amber-700"
                          : "text-rose-700"
                      }`}
                    >
                      {type === "COMPLETE"
                        ? "Selesaikan Pembayaran Order"
                        : type === "CANCEL"
                        ? "Batalkan Transaksi Order"
                        : "Hapus Transaksi Permanen"}
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      {order.isAnonymous ? "Anonim" : order.voterName} —{" "}
                      {formatRupiah(order.totalAmount)}
                    </h2>
                    <p className="font-mono text-xs text-slate-500">
                      Order #{order.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={orderActionBusy}
                  onClick={() => setConfirmOrderAction(null)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup konfirmasi order"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={handleConfirmOrderAction}
                className="mt-5 space-y-4"
              >
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Event</span>
                    <span className="text-right font-semibold text-slate-900">
                      {order.event.title}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Kandidat</span>
                    <span className="text-right font-semibold text-slate-900">
                      No. {order.candidate.number} {order.candidate.name}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Jumlah Vote</span>
                    <span className="font-semibold text-slate-900">
                      {order.voteQty} suara
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Status Saat Ini</span>
                    <span className="font-semibold text-slate-900">
                      {order.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Bukti Pembayaran</span>
                    {latestProof ? (
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-emerald-700">
                          Sudah upload ({order.proofs.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmOrderAction(null);
                            openProofInspectFromOrder(order);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
                        >
                          <ImageIcon className="h-3 w-3" />
                          <span>Lihat Bukti</span>
                        </button>
                      </div>
                    ) : (
                      <span className="font-medium text-amber-700">
                        Belum upload bukti
                      </span>
                    )}
                  </div>
                </div>

                {type === "COMPLETE" && !latestProof && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    Pemilih belum mengunggah bukti transfer. Pastikan dana{" "}
                    <span className="font-mono font-bold">
                      {formatRupiah(order.totalAmount)}
                    </span>{" "}
                    benar-benar sudah masuk sebelum menyelesaikan order ini.
                  </div>
                )}

                {type === "CANCEL" && order.status === "PAID" && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                    <p className="font-semibold">
                      Order ini berstatus PAID (sudah lunas).
                    </p>
                    <p className="mt-1">
                      Membatalkan order ini akan menghapus catatan ledger suara,
                      mengurangi <strong>{order.voteQty} suara</strong> dari{" "}
                      {order.candidate.name}, dan melepas tautan mutasi terkait.
                    </p>
                  </div>
                )}

                {type === "DELETE" && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                    <p className="font-semibold">
                      Tindakan ini tidak dapat dibatalkan.
                    </p>
                    <p className="mt-1">
                      Data pesanan dan seluruh file bukti pembayaran terkait
                      akan dihapus permanen.
                      {order.status === "PAID" && (
                        <>
                          {" "}
                          Karena order sudah <strong>PAID</strong>,{" "}
                          <strong>{order.voteQty} suara sah</strong> pada
                          kandidat akan otomatis dikurangi dan mutasi terkait
                          dilepas.
                        </>
                      )}
                    </p>
                  </div>
                )}

                {type !== "DELETE" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Catatan Admin (Opsional)
                    </label>
                    <input
                      type="text"
                      value={orderActionNote}
                      onChange={(e) => setOrderActionNote(e.target.value)}
                      placeholder={
                        type === "COMPLETE"
                          ? "Contoh: Dana masuk terkonfirmasi di mutasi bank"
                          : "Contoh: Pembeli membatalkan / transaksi tidak valid"
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                    />
                  </div>
                )}

                {orderActionError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {orderActionError}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={orderActionBusy}
                    onClick={() => setConfirmOrderAction(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={orderActionBusy}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white transition disabled:opacity-60 ${
                      type === "COMPLETE"
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : type === "CANCEL"
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-rose-600 hover:bg-rose-700"
                    }`}
                  >
                    {type === "COMPLETE" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : type === "CANCEL" ? (
                      <Ban className="h-3.5 w-3.5" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {orderActionBusy
                        ? "Memproses..."
                        : type === "COMPLETE"
                        ? "Konfirmasi Selesaikan"
                        : type === "CANCEL"
                        ? "Konfirmasi Batalkan"
                        : "Hapus Permanen"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Contact Person (WhatsApp) Settings Modal */}
      {showContactModal && (() => {
        const trimmedWa = contactWhatsappInput.trim();
        const previewNormalized = trimmedWa
          ? normalizeWhatsappNumber(trimmedWa)
          : null;
        const previewDisplay = previewNormalized
          ? formatWhatsappDisplay(previewNormalized)
          : null;
        const previewUrl = previewNormalized
          ? buildWhatsappUrl(
              previewNormalized,
              contactMessageInput.trim() ||
                "Halo admin Votingin, saya membutuhkan bantuan terkait voting."
            )
          : null;

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Pengaturan Situs
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      Contact Person (WhatsApp)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Atur nomor WhatsApp bantuan yang tampil di halaman publik.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup pengaturan Contact Person"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={handleSaveContactSettings}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama / Label Contact Person (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={contactNameInput}
                    onChange={(e) => setContactNameInput(e.target.value)}
                    placeholder="Contoh: Admin Votingin"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nomor WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={contactWhatsappInput}
                    onChange={(e) => setContactWhatsappInput(e.target.value)}
                    placeholder="Contoh: 081234567890 atau 6281234567890"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-cyan-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Nomor awalan <code className="font-mono">08...</code>{" "}
                    otomatis diubah ke format internasional{" "}
                    <code className="font-mono">628...</code>. Kosongkan jika
                    ingin menonaktifkan tombol kontak.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pesan Otomatis WhatsApp (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={contactMessageInput}
                    onChange={(e) => setContactMessageInput(e.target.value)}
                    placeholder="Halo admin Votingin, saya membutuhkan bantuan terkait voting."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
                  />
                </div>

                {trimmedWa && (
                  <div
                    className={`rounded-2xl border p-3.5 text-xs ${
                      previewUrl
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {previewUrl ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-medium text-emerald-700">
                            Preview Nomor Terformat
                          </div>
                          <div className="font-mono font-bold text-slate-900">
                            {previewDisplay}
                          </div>
                        </div>
                        <a
                          href={previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Test Chat WA</span>
                        </a>
                      </div>
                    ) : (
                      <span>
                        Format nomor belum valid. Masukkan minimal 8–15 digit
                        angka (misalnya 081234567890 atau 6281234567890).
                      </span>
                    )}
                  </div>
                )}

                {contactError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {contactError}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={savingContact}
                    onClick={() => setShowContactModal(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingContact}
                    className="rounded-xl bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-5 py-2.5 text-xs font-semibold text-white transition hover:from-[#152845] hover:to-[#0891B2] disabled:opacity-60"
                  >
                    {savingContact ? "Menyimpan..." : "Simpan Pengaturan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
