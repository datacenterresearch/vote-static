# Catatan Update Terakhir

## 5 Desember 2026 — Sidebar Mobile & Tombol Ke Atas di Footer

### Fitur Baru

1. **Sidebar Navigasi Mobile (`MobileSidebar`)**
   - Menambahkan tombol menu hamburger (`md:hidden`) di header untuk layar mobile (`< 768px`).
   - Drawer slide-over dari sisi kanan dirender melalui `createPortal` ke `document.body` agar tidak terpotong oleh header yang memakai `backdrop-blur-md`.
   - Mendukung penutupan via tombol tutup, klik backdrop, tombol `Escape`, maupun saat viewport berubah ke ukuran desktop (`>= 768px`), serta mengunci scroll `body` selama drawer terbuka.
   - Navigasi ke section (`#...`) menutup drawer otomatis lalu melakukan *smooth scroll* ke target, dan drawer menampilkan kartu **Contact Person (WhatsApp)** bila tersedia.

2. **Tombol Auto Scroll-to-Top (`ScrollToTopButton`)**
   - Memantau elemen footer (`#site-footer`) menggunakan `IntersectionObserver` (`rootMargin: "120px 0px 0px 0px"`) beserta fallback listener `scroll` dan `resize` saat mendekati bagian bawah halaman dan posisi scroll melewati `150px`.
   - Menampilkan tombol mengambang **Ke Atas** di sudut kanan bawah (`z-40`, `print:hidden`) untuk menggulir kembali ke paling atas halaman secara halus (`window.scrollTo({ top: 0, behavior: "smooth" })`).

### Perubahan File

- **Ditambahkan**
  - `src/components/MobileSidebar.tsx` — Komponen tombol hamburger dan drawer navigasi mobile.
  - `src/components/ScrollToTopButton.tsx` — Komponen tombol mengambang **Ke Atas** saat mencapai footer.
- **Dimodifikasi**
  - `src/app/page.tsx` — Integrasi `MobileSidebar` (`#event`, `#profil`, `#cara-vote`, `#faq`, dan `#kontak` bila WhatsApp aktif), `id="site-footer"`, dan `ScrollToTopButton`.
  - `src/app/events/[slug]/page.tsx` — Penambahan navigasi desktop (`Klasemen`, `Kandidat`, `Pesan`), integrasi `MobileSidebar` (`Beranda`, `#ringkasan`, `#klasemen`, `#kandidat`, `#pesan-semangat`), `id="site-footer"`, dan `ScrollToTopButton`.
  - `src/components/EventVotingClient.tsx` — Penambahan ID anchor `#ringkasan`, `#klasemen`, `#kandidat`, dan `#pesan-semangat` lengkap dengan `scroll-mt-20`.
  - `src/app/pay/[orderId]/page.tsx` — Pembungkusan layout dengan footer `Copyright © 2026 Votingin` (`#site-footer`) dan `ScrollToTopButton`.

### Catatan Perilaku Utama

- Semua section target anchor menggunakan `scroll-mt-20` agar judul section tidak tertutup oleh sticky header setelah scroll.
- Footer halaman pembayaran kini seragam dengan halaman beranda dan halaman event sehingga tombol **Ke Atas** aktif di seluruh halaman publik.
