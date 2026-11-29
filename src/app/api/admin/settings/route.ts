import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { formatContactSetting, getSiteSettings } from "@/lib/site-settings";
import { normalizeWhatsappNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ settings: await getSiteSettings() });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const rawName =
    typeof body.contactName === "string"
      ? body.contactName.trim().slice(0, 100)
      : "";
  const contactName = rawName || null;

  const rawWhatsapp =
    typeof body.contactWhatsapp === "string" ? body.contactWhatsapp.trim() : "";
  let contactWhatsapp: string | null = null;
  if (rawWhatsapp) {
    const normalized = normalizeWhatsappNumber(rawWhatsapp);
    if (!normalized) {
      return NextResponse.json(
        {
          error:
            "Nomor WhatsApp tidak valid. Contoh format: 081234567890 atau 6281234567890.",
        },
        { status: 400 }
      );
    }
    contactWhatsapp = normalized;
  }

  const rawMessage =
    typeof body.contactDefaultMessage === "string"
      ? body.contactDefaultMessage.trim().slice(0, 300)
      : "";
  const contactDefaultMessage = rawMessage || null;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.siteSetting.upsert({
        where: { id: "default" },
        update: {
          contactName,
          contactWhatsapp,
          contactDefaultMessage,
        },
        create: {
          id: "default",
          contactName,
          contactWhatsapp,
          contactDefaultMessage,
        },
      });

      await tx.auditLog.create({
        data: {
          actor: "admin",
          action: "UPDATE_SITE_SETTINGS",
          targetId: "default",
          metadata: {
            contactName,
            hasWhatsapp: Boolean(contactWhatsapp),
          },
        },
      });

      return row;
    });

    return NextResponse.json({ settings: formatContactSetting(updated) });
  } catch (err) {
    console.error("PATCH /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan Contact Person." },
      { status: 500 }
    );
  }
}
