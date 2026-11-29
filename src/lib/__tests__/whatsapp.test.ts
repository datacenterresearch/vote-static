import { describe, expect, it } from "vitest";
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from "@/lib/whatsapp";

describe("WhatsApp Contact Helpers", () => {
  describe("normalizeWhatsappNumber", () => {
    it("normalizes Indonesian 08 numbers to 628", () => {
      expect(normalizeWhatsappNumber("0812-3456-7890")).toBe("6281234567890");
      expect(normalizeWhatsappNumber("0812 3456 789")).toBe("628123456789");
    });

    it("normalizes +62 and 62 numbers", () => {
      expect(normalizeWhatsappNumber("+62 812 3456 7890")).toBe(
        "6281234567890"
      );
      expect(normalizeWhatsappNumber("6281234567890")).toBe("6281234567890");
    });

    it("normalizes bare 8... and 0062... numbers", () => {
      expect(normalizeWhatsappNumber("81234567890")).toBe("6281234567890");
      expect(normalizeWhatsappNumber("006281234567890")).toBe("6281234567890");
    });

    it("preserves international numbers with leading plus", () => {
      expect(normalizeWhatsappNumber("+1 555 234 5678")).toBe("15552345678");
    });

    it("returns null for empty or invalid numbers", () => {
      expect(normalizeWhatsappNumber("")).toBeNull();
      expect(normalizeWhatsappNumber("   ")).toBeNull();
      expect(normalizeWhatsappNumber("abc")).toBeNull();
      expect(normalizeWhatsappNumber("1234567")).toBeNull();
      expect(normalizeWhatsappNumber("1234567890123456")).toBeNull();
    });
  });

  describe("formatWhatsappDisplay", () => {
    it("formats Indonesian 62 numbers cleanly", () => {
      expect(formatWhatsappDisplay("6281234567890")).toBe(
        "+62 812-3456-7890"
      );
      expect(formatWhatsappDisplay("62812345678")).toBe("+62 812-3456-78");
    });

    it("prefixes non-Indonesian numbers with +", () => {
      expect(formatWhatsappDisplay("15552345678")).toBe("+15552345678");
    });
  });

  describe("buildWhatsappUrl", () => {
    it("builds plain wa.me URL when message is empty", () => {
      expect(buildWhatsappUrl("6281234567890")).toBe(
        "https://wa.me/6281234567890"
      );
      expect(buildWhatsappUrl("6281234567890", "   ")).toBe(
        "https://wa.me/6281234567890"
      );
    });

    it("appends encoded message query parameter", () => {
      expect(buildWhatsappUrl("6281234567890", "Halo Admin")).toBe(
        "https://wa.me/6281234567890?text=Halo%20Admin"
      );
    });
  });
});
