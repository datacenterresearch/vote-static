"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export interface ScrollToTopButtonProps {
  footerId?: string;
  minScrollY?: number;
}

/**
 * Floating scroll-to-top button that appears once the user scrolls down
 * and reaches the page footer area.
 */
export default function ScrollToTopButton({
  footerId = "site-footer",
  minScrollY = 150,
}: ScrollToTopButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const footer =
      document.getElementById(footerId) ?? document.querySelector("footer");
    let footerIntersecting = false;

    function evaluateVisibility() {
      const scrolledDown = window.scrollY > minScrollY;
      const footerHeight = footer ? footer.getBoundingClientRect().height : 80;
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - Math.max(footerHeight, 80) - 80;

      setVisible(scrolledDown && (footerIntersecting || nearBottom));
    }

    let observer: IntersectionObserver | null = null;
    if (footer && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          footerIntersecting = entries[0]?.isIntersecting ?? false;
          evaluateVisibility();
        },
        {
          root: null,
          rootMargin: "120px 0px 0px 0px",
          threshold: 0.01,
        }
      );
      observer.observe(footer);
    }

    evaluateVisibility();
    window.addEventListener("scroll", evaluateVisibility, { passive: true });
    window.addEventListener("resize", evaluateVisibility, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", evaluateVisibility);
      window.removeEventListener("resize", evaluateVisibility);
    };
  }, [footerId, minScrollY]);

  function handleScrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Kembali ke atas"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`fixed bottom-16 right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1C3458] to-[#0E7490] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/20 ring-1 ring-white/20 transition-all duration-300 hover:from-[#152845] hover:to-[#0891B2] active:scale-95 sm:bottom-6 sm:right-6 print:hidden ${
        visible
          ? "translate-y-0 scale-100 opacity-100"
          : "pointer-events-none translate-y-4 scale-95 opacity-0"
      }`}
    >
      <ArrowUp className="h-4 w-4" />
      <span>Ke Atas</span>
    </button>
  );
}
