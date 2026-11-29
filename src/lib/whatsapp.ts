/**
 * Normalizes a WhatsApp phone number to international digits-only format (no '+').
 * Converts Indonesian local prefixes like "08..." or "8..." to "628...".
 */
export function normalizeWhatsappNumber(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const hasLeadingPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (!hasLeadingPlus) {
    if (digits.startsWith("00")) {
      digits = digits.slice(2);
    } else if (digits.startsWith("0")) {
      digits = `62${digits.slice(1)}`;
    } else if (
      digits.startsWith("8") &&
      digits.length >= 9 &&
      digits.length <= 13
    ) {
      digits = `62${digits}`;
    }
  }

  if (digits.length < 8 || digits.length > 15) {
    return null;
  }

  return digits;
}

/**
 * Formats normalized digits for readable display (e.g. +62 812-3456-7890).
 */
export function formatWhatsappDisplay(normalizedDigits: string): string {
  if (normalizedDigits.startsWith("62") && normalizedDigits.length >= 10) {
    const local = normalizedDigits.slice(2);
    const tail = local.length > 7 ? `-${local.slice(7)}` : "";
    return `+62 ${local.slice(0, 3)}-${local.slice(3, 7)}${tail}`;
  }
  return `+${normalizedDigits}`;
}

/**
 * Builds a wa.me link with an optional prefilled message.
 */
export function buildWhatsappUrl(
  normalizedDigits: string,
  message?: string | null
): string {
  const base = `https://wa.me/${normalizedDigits}`;
  const trimmedMsg = message?.trim();
  return trimmedMsg ? `${base}?text=${encodeURIComponent(trimmedMsg)}` : base;
}
