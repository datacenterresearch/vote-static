import { prisma } from "@/lib/prisma";
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from "@/lib/whatsapp";

export const DEFAULT_CONTACT_NAME = "Admin Votingin";
export const DEFAULT_CONTACT_MESSAGE =
  "Halo admin Votingin, saya membutuhkan bantuan terkait voting.";

export interface ContactPersonSetting {
  contactName: string | null;
  contactWhatsapp: string | null;
  contactDefaultMessage: string | null;
  displayPhone: string | null;
  whatsappUrl: string | null;
}

export function formatContactSetting(
  row: {
    contactName: string | null;
    contactWhatsapp: string | null;
    contactDefaultMessage: string | null;
  } | null
): ContactPersonSetting {
  const contactName = row?.contactName?.trim() || null;
  const contactDefaultMessage = row?.contactDefaultMessage?.trim() || null;
  const normalized = row?.contactWhatsapp
    ? normalizeWhatsappNumber(row.contactWhatsapp)
    : null;

  return {
    contactName,
    contactWhatsapp: normalized,
    contactDefaultMessage,
    displayPhone: normalized ? formatWhatsappDisplay(normalized) : null,
    whatsappUrl: normalized
      ? buildWhatsappUrl(
          normalized,
          contactDefaultMessage || DEFAULT_CONTACT_MESSAGE
        )
      : null,
  };
}

export async function getSiteSettings(): Promise<ContactPersonSetting> {
  try {
    const row = await prisma.siteSetting.findUnique({
      where: { id: "default" },
    });
    return formatContactSetting(row);
  } catch {
    return formatContactSetting(null);
  }
}
