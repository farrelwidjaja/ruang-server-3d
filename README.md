# Ruang Server 3D — Jelajahi Data Center

Aplikasi web 3D interaktif untuk mengenal isi data center: rak server, UPS, generator, AC ruangan (CRAC), PDU, keamanan, dan ruang pantau (NOC). Ada tur terpandu, lapisan listrik/pendingin/jaringan/keamanan, peta suhu, dashboard simulasi, lima misi insiden, kartu konsep, glosarium, kuis, dan sandbox kapasitas.

Coba langsung: https://ruang-server-3d.vercel.app/

Semua data di situs adalah **data simulasi untuk belajar**.

## Teknologi

- Vite, React 19, TypeScript
- three.js lewat React Three Fiber dan drei
- GSAP untuk kamera terbang
- zustand untuk keadaan aplikasi

Tanpa login, database, kunci API, atau layanan berbayar. Progres misi disimpan di `localStorage` browser.

## Menjalankan

```bash
npm ci
npm run dev      # pengembangan
npm test         # uji data dan angka
npm run build    # hasil produksi di dist/
```

Deploy: Vercel Hobby, otomatis dari cabang `main`.
