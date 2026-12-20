// Lima misi insiden. Angka di soal diambil dari model, jadi selalu sama dengan dashboard dan panel rak.
import type { Building, Scenario } from '../sim/model.ts'
import { fmt1, fmt2 } from '../sim/model.ts'
import { RACK_POWER_LIMIT, UNIT_TYPES, RACK_U } from './racks.ts'
import type { Layer } from '../state/store.ts'


export interface Option { text: string; correct?: boolean; feedback: string }

export interface Step {
  kind: 'prediksi' | 'tindakan'
  question: (b: Building) => string
  options: (b: Building) => Option[]
  hints: string[]
  explain: (b: Building) => string
  /** Perubahan di ruangan setelah jawaban benar. */
  after?: Partial<Scenario>
  focus?: string
  /** Benda lain yang ikut disorot kamera bersama focus. */
  subjects?: string[]
  layer?: Layer
}

export interface Mission {
  id: string
  title: string
  summary: string
  setup: Partial<Scenario>
  focus: string
  layer: Layer
  intro: (b: Building) => string
  steps: Step[]
}

const NEW_SERVER = UNIT_TYPES.srv2

export const MISSIONS: Mission[] = [
  {
    id: 'pln-padam',
    title: 'Listrik PLN mati',
    summary: 'Jaga server tetap hidup saat listrik dari luar padam.',
    setup: { power: 'pln-padam' },
    focus: 'ups',
    layer: 'power',
    intro: () => `Tiba-tiba lampu indikator PLN padam. Lihat lapisan Listrik: aliran dari PLN berhenti (tanda silang merah), dan aliran ke rak sekarang berwarna hijau dari baterai UPS. Isi baterai UPS terus berkurang selama PLN padam. Angka persennya selalu terbaru di label UPS dan di rantai listrik di bawah ini.`,
    steps: [
      {
        kind: 'prediksi',
        question: () => 'Listrik PLN baru saja padam. Menurutmu apa yang terjadi pada server di detik pertama?',
        options: () => [
          { text: 'Semua server langsung mati karena tidak ada lagi listrik yang masuk ke ruangan.', feedback: 'Kurang tepat. Server memang butuh listrik terus, tapi ruangan ini punya UPS. Baterainya mengambil alih tanpa jeda sedetik pun, jadi server tetap menyala.' },
          { text: 'Baterai UPS langsung mengambil alih tanpa jeda, server tetap menyala.', correct: true, feedback: '' },
          { text: 'Generator langsung menanggung beban di detik pertama.', feedback: 'Hampir. Generator memang cadangan, tapi mesinnya butuh beberapa detik untuk menyala dan stabil. Selama jeda itu, UPS yang menjaga server.' },
          { text: 'Server tetap jalan seperti biasa tanpa bantuan perangkat apa pun.', feedback: 'Kurang tepat. Tanpa sumber cadangan, server ikut mati. Yang menjaga server di detik pertama adalah baterai UPS.' },
        ],
        hints: [
          'Lihat lapisan Listrik: dari mana aliran ke rak sekarang berasal?',
          'Ada perangkat yang tugasnya menjaga server tetap hidup tanpa jeda saat listrik padam.',
          'Perangkat itu adalah UPS, baterai raksasa di sudut utara ruangan.',
        ],
        explain: (b) => `Benar. UPS selalu tersambung di antara listrik dan server, jadi saat PLN padam baterainya langsung mengambil alih. Tapi dengan beban ${fmt1(b.upsLoadKw)} kW, baterai penuh hanya bertahan sekitar ${b.fullBatteryMinutes} menit. Waktu di simulasi ini dipercepat, jadi angka baterai di label UPS turun jauh lebih cepat dari itu.`,
      },
      {
        kind: 'prediksi',
        question: () => 'Baterai UPS terus berkurang. Apa yang seharusnya terjadi berikutnya?',
        options: () => [
          { text: 'Petugas menunggu PLN kembali sambil berharap baterai UPS cukup sampai listrik normal lagi.', feedback: 'Kurang tepat. Padam PLN bisa berjam-jam, sedangkan baterai hanya belasan menit. Karena itu generator harus mengambil alih.' },
          { text: 'UPS mengisi ulang baterainya sendiri tanpa sumber listrik.', feedback: 'Kurang tepat. Baterai hanya bisa diisi kalau ada sumber listrik. Saat PLN padam, sumber itu adalah generator.' },
          { text: 'Generator menyala, lalu saklar otomatis (ATS) memindahkan beban ke generator.', correct: true, feedback: '' },
          { text: 'Semua server dipindahkan ke rak lain.', feedback: 'Kurang tepat. Semua rak memakai sumber listrik yang sama, jadi memindahkan server tidak membantu.' },
        ],
        hints: [
          'UPS hanya jembatan sementara. Siapa yang bisa memberi listrik berjam-jam?',
          'Mesinnya ada di luar gedung dan memakai solar.',
          'Generator menyala, lalu ATS memindahkan sumber listrik ke generator.',
        ],
        explain: () => 'Benar. Lihat ruangan: generator sudah menyala dan aliran listrik kembali kuning dari generator. Urutannya: PLN padam → baterai UPS menahan → generator menyala → ATS memindahkan beban ke generator → UPS mulai mengisi baterainya lagi. Jalur listriknya sekarang: Generator → ATS → UPS → PDU → Rak. Begitu angka baterai mulai naik, rantai listrik di atas menulis "diisi ulang".',
        after: { power: 'generator' },
        focus: 'generator',
        subjects: ['generator', 'ats'],
      },
      {
        kind: 'tindakan',
        question: () => 'Generator sudah menyala. Apa langkah petugas jaga yang benar sekarang?',
        options: (b) => [
          { text: 'Matikan semua server supaya listrik generator hemat dan bahan bakarnya bertahan lebih lama.', feedback: 'Kurang tepat. Mematikan semua server memang menghemat listrik, tapi layanan ikut mati. Yang benar: biarkan UPS dan generator mengambil alih sambil memeriksa penyebabnya.' },
          { text: 'Cabut UPS supaya listrik generator langsung ke server.', feedback: 'Kurang tepat. UPS tetap penting sebagai penyangga. Kalau generator tersendat, UPS yang menjaga server tetap hidup.' },
          { text: 'Buka pintu ruangan supaya udara segar masuk.', feedback: 'Kurang tepat. AC tetap menyala lewat generator. Membuka pintu justru memasukkan udara panas dan debu, dan melemahkan keamanan.' },
          { text: `Biarkan cadangan bekerja, pantau bahan bakar (cukup ±${b.fuelHours} jam) dan suhu.`, correct: true, feedback: '' },
        ],
        hints: [
          'Tujuan petugas jaga adalah layanan tetap hidup.',
          'Cadangan sudah bekerja. Yang perlu dijaga adalah agar cadangan itu cukup.',
          'Pantau bahan bakar dan suhu, lalu laporkan dan cari penyebabnya.',
        ],
        explain: () => 'Benar. Petugas memastikan cadangan bekerja: bahan bakar cukup, suhu aman, lalu mencatat dan melaporkan kejadian. Setelah PLN kembali, ATS memindahkan beban ke PLN lagi.',
      },
    ],
  },
  {
    id: 'ac-rusak',
    title: 'Satu AC rusak',
    summary: 'Suhu mulai naik. Selamatkan server sebelum kepanasan.',
    setup: { failedCrac: 'ac-1' },
    focus: 'ac-1',
    layer: 'heat',
    intro: (b) => `AC Ruangan 1 berhenti: kipasnya diam dan layarnya bertuliskan RUSAK. Panas dari ruangan ${fmt1(b.heatKw)} kW, sedangkan AC yang masih menyala hanya sanggup ${fmt1(b.coolingCapacityKw)} kW. Lihat peta suhu: lorong panas mulai memerah.`,
    steps: [
      {
        kind: 'prediksi',
        question: () => 'AC Ruangan 1 mati. Menurutmu apa yang terjadi kalau dibiarkan?',
        options: (b) => [
          { text: 'Tidak ada apa-apa, AC Ruangan 2 cukup sendirian untuk mendinginkan seluruh ruangan.', feedback: `Kurang tepat. Panas dari server sekitar ${fmt1(b.heatKw)} kW, sedangkan satu AC hanya sanggup ${fmt1(b.coolingCapacityKw)} kW. Suhu akan terus naik.` },
          { text: 'Suhu udara yang masuk ke server naik terus sampai server melambat atau mati.', correct: true, feedback: '' },
          { text: 'Semua server langsung mati detik itu juga.', feedback: 'Kurang tepat. Suhu naik perlahan, jadi masih ada beberapa menit untuk bertindak. Karena itulah peringatan dini penting.' },
          { text: 'Listrik gedung ikut padam.', feedback: 'Kurang tepat. AC dan listrik adalah sistem berbeda. Yang terganggu adalah pendinginan, bukan listrik.' },
        ],
        hints: [
          'Bandingkan panas dari server dengan kemampuan AC yang masih menyala.',
          'Lihat peta suhu dan angka suhu di dashboard yang terus bergerak.',
          'Panas yang tidak terbuang akan menumpuk di ruangan.',
        ],
        explain: () => 'Benar. Panas yang tidak terbuang menumpuk. Server menghirup udara yang makin hangat, lalu melambat untuk melindungi diri, dan akhirnya mati sendiri.',
      },
      {
        kind: 'tindakan',
        question: () => 'Apa tindakan pertama yang paling tepat?',
        options: () => [
          { text: 'Buka pintu dan jendela supaya udara luar masuk.', feedback: 'Kurang tepat. Udara luar panas, lembap, dan berdebu. Pintu terbuka juga melanggar keamanan ruangan.' },
          { text: 'Nyalakan AC cadangan (N+1) yang memang disiapkan untuk keadaan ini.', correct: true, feedback: '' },
          { text: 'Matikan semua server supaya ruangan tidak panas lagi sampai AC selesai diperbaiki.', feedback: 'Kurang tepat. Server memang jadi dingin, tapi semua layanan ikut mati. Pakai AC cadangan dulu.' },
          { text: 'Pasang kipas angin di lorong.', feedback: 'Kurang tepat. Kipas angin hanya mengaduk udara panas dan tidak membuang panasnya keluar ruangan.' },
        ],
        hints: [
          'Ruangan ini dirancang N+1. Apa artinya?',
          'Ada satu AC yang sejak tadi diam dalam keadaan siaga.',
          'Nyalakan AC Cadangan di sebelah AC Ruangan 2.',
        ],
        explain: () => 'Benar. AC Cadangan menyala, kipasnya berputar, dan peta suhu perlahan kembali biru-hijau. Inilah gunanya N+1: satu unit tambahan yang siap menggantikan.',
        after: { standbyOn: true },
        focus: 'ac-3',
      },
      {
        kind: 'tindakan',
        question: () => 'AC cadangan sudah menyala dan suhu mulai turun. Apa langkah berikutnya?',
        options: () => [
          { text: 'Selesai. Suhu sudah normal kembali, jadi tidak ada lagi yang perlu dilakukan.', feedback: 'Kurang tepat. Ruangan aman sekarang, tapi tanpa cadangan. Kalau satu AC lagi rusak, suhu naik lagi.' },
          { text: 'Matikan AC cadangan supaya hemat listrik.', feedback: 'Kurang tepat. Tanpa AC cadangan, panas kembali menumpuk karena satu AC tidak cukup.' },
          { text: 'Panggil teknisi untuk memperbaiki AC Ruangan 1 supaya cadangan siap lagi.', correct: true, feedback: '' },
          { text: 'Pindahkan semua server ke ruang NOC.', feedback: 'Kurang tepat. Ruang NOC bukan tempat server dan tidak punya pendingin khusus.' },
        ],
        hints: [
          'Setelah cadangan dipakai, apa yang tersisa sebagai cadangan?',
          'Kondisi N+1 harus dipulihkan.',
          'AC yang rusak harus segera diperbaiki.',
        ],
        explain: () => 'Benar. Setelah cadangan dipakai, ruangan berjalan tanpa cadangan. Memperbaiki AC yang rusak mengembalikan kondisi N+1.',
      },
    ],
  },
  {
    id: 'server-down',
    title: 'Satu server mati',
    summary: 'Kenali server yang bermasalah dan dampaknya.',
    setup: { serverDown: true },
    focus: 'rak-b2',
    layer: 'none',
    intro: () => 'Pengguna melapor aplikasi terasa lambat. Dashboard menampilkan peringatan untuk Rak B2. Klik Rak B2 di ruangan atau di daftar untuk melihat unit-unitnya.',
    steps: [
      {
        kind: 'prediksi',
        question: () => 'Bagaimana cara mengenali server yang bermasalah?',
        options: () => [
          { text: 'Sentuh semua server satu per satu untuk merasakan mana yang dingin.', feedback: 'Kurang tepat. Itu lambat dan berbahaya. Data center menyediakan lampu status dan dashboard untuk keperluan ini.' },
          { text: 'Matikan rak satu per satu sampai aplikasinya kembali normal, lalu nyalakan lagi.', feedback: 'Kurang tepat. Mematikan rak justru mematikan layanan lain yang sehat.' },
          { text: 'Lihat lampu status merah di depan unit dan peringatan di dashboard.', correct: true, feedback: '' },
          { text: 'Tunggu sampai pengguna menelepon lagi.', feedback: 'Kurang tepat. Petugas jaga harus bertindak dari data, bukan menunggu keluhan berikutnya.' },
        ],
        hints: [
          'Setiap unit server punya lampu kecil di bagian depan.',
          'Dashboard juga menuliskan rak mana yang punya peringatan.',
          'Cari lampu merah di Rak B2.',
        ],
        explain: () => 'Benar. Server Aplikasi B2 03 di Rak B2 lampunya merah, dan dashboard menulis peringatannya. Lampu dan dashboard adalah "mata" pertama petugas.',
        focus: 'rak-b2',
      },
      {
        kind: 'prediksi',
        question: () => 'Server Aplikasi B2 03 punya kembaran, Server Aplikasi A2 03 di Rak A2. Apa dampaknya bagi pengguna?',
        options: () => [
          { text: 'Seluruh data center ikut mati.', feedback: 'Kurang tepat. Hanya satu server yang mati. Rak dan server lain tetap menyala normal.' },
          { text: 'Semua data hilang selamanya.', feedback: 'Kurang tepat. Data disimpan di storage dan disalin ke tempat lain, bukan hanya di satu server.' },
          { text: 'Tidak berdampak apa-apa bagi pengguna, jadi server itu biarkan saja dalam keadaan mati.', feedback: 'Kurang tepat. Pengguna mungkin tidak merasakannya, tapi kalau server kembaran ikut mati, aplikasi berhenti. Server ini tetap harus diperbaiki.' },
          { text: 'Aplikasi tetap jalan lewat server kembaran, tapi kini tanpa cadangan.', correct: true, feedback: '' },
        ],
        hints: [
          'Aplikasi ini dijalankan di dua server sekaligus.',
          'Kalau satu mati, satu lagi masih bisa melayani.',
          'Tapi berapa cadangan yang tersisa sekarang?',
        ],
        explain: () => 'Benar. Inilah redundansi untuk server: aplikasi berjalan di dua tempat, jadi satu kerusakan tidak menghentikan layanan. Tapi selama satu server mati, tidak ada lagi cadangan.',
      },
      {
        kind: 'tindakan',
        question: () => 'Apa langkah pemeriksaan pertama yang benar?',
        options: () => [
          { text: 'Periksa kabel dan lampu server itu, lalu baca catatan kesalahannya (log).', correct: true, feedback: '' },
          { text: 'Cabut semua kabel di Rak B2 lalu pasang lagi.', feedback: 'Kurang tepat. Mencabut semua kabel ikut mematikan server lain yang sehat di rak yang sama.' },
          { text: 'Matikan seluruh Rak B2.', feedback: 'Kurang tepat. Itu mematikan belasan server sehat hanya karena satu yang bermasalah.' },
          { text: 'Ganti semua server di ruangan dengan yang baru supaya masalah yang sama tidak terulang.', feedback: 'Kurang tepat. Mahal dan tidak perlu. Cari dulu penyebab di server yang bermasalah.' },
        ],
        hints: [
          'Fokus hanya pada satu server yang lampunya merah.',
          'Mulai dari hal paling sederhana: listrik dan kabel.',
          'Setelah itu baca catatan kesalahan (log) server tersebut.',
        ],
        explain: () => 'Benar. Mulai dari yang sederhana dan hanya pada server yang bermasalah: listrik, kabel, lalu catatan kesalahannya. Server lain tetap melayani pengguna selama pemeriksaan.',
      },
    ],
  },
  {
    id: 'kabel-putus',
    title: 'Kabel ke switch utama putus',
    summary: 'Sebagian rak kehilangan koneksi. Pahami jalur cadangan.',
    setup: { netCut: true },
    focus: 'switch-1',
    layer: 'network',
    intro: () => 'Kabel dari Switch Utama 1 ke baris B tergencet dan putus (tanda silang merah di lapisan Jaringan). Kabel kuning menuju Switch Utama 1, kabel biru muda menuju Switch Utama 2.',
    steps: [
      {
        kind: 'prediksi',
        question: () => 'Menurutmu rak mana yang kehilangan koneksi sepenuhnya?',
        options: () => [
          { text: 'Semua rak di baris B, karena kabel yang putus menuju ke baris B.', feedback: 'Kurang tepat. Lihat lapisan Jaringan: Rak B1 sampai B3 punya kabel kedua (biru muda) ke Switch Utama 2, jadi mereka tetap tersambung.' },
          { text: 'Hanya Rak B4, karena hanya punya satu kabel ke Switch Utama 1.', correct: true, feedback: '' },
          { text: 'Semua rak di ruangan.', feedback: 'Kurang tepat. Baris A tidak memakai kabel yang putus, jadi tetap tersambung.' },
          { text: 'Tidak ada rak yang terganggu.', feedback: 'Kurang tepat. Rak B4 hanya punya satu kabel, dan kabel itulah yang putus.' },
        ],
        hints: [
          'Hitung berapa kabel yang keluar dari atas setiap rak di baris B.',
          'Rak yang punya dua kabel masih punya jalan lain.',
          'Rak B4 hanya punya satu kabel kuning.',
        ],
        explain: () => 'Benar. Rak B4 berstatus Gangguan karena satu-satunya kabelnya putus. Rak B1 sampai B3 berstatus Peringatan: masih tersambung, tapi lewat jalur cadangan.',
        focus: 'rak-b4',
      },
      {
        kind: 'prediksi',
        question: () => 'Kenapa Rak B1 sampai B3 tetap tersambung?',
        options: () => [
          { text: 'Karena memakai internet nirkabel.', feedback: 'Kurang tepat. Rak di data center tersambung dengan kabel, bukan nirkabel.' },
          { text: 'Karena letaknya lebih dekat ke pintu dan ke Switch Utama 1 di ujung baris.', feedback: 'Kurang tepat. Jarak tidak berpengaruh. Yang menentukan adalah jumlah jalur kabel.' },
          { text: 'Karena mereka punya jalur cadangan: kabel kedua ke Switch Utama 2.', correct: true, feedback: '' },
          { text: 'Karena kabelnya lebih mahal.', feedback: 'Kurang tepat. Yang menyelamatkan adalah adanya jalur kedua, bukan harga kabel.' },
        ],
        hints: ['Lihat warna kabel yang masih menyala.', 'Ada dua switch utama di ruangan ini.', 'Kabel biru muda menuju Switch Utama 2.'],
        explain: () => 'Benar. Dua kabel ke dua switch berbeda adalah redundansi jaringan. Kalau satu jalur putus, data lewat jalur lain.',
      },
      {
        kind: 'tindakan',
        question: () => 'Apa perbaikan yang paling tepat?',
        options: () => [
          { text: 'Matikan Switch Utama 2 supaya semua rak sama-sama terputus dan mudah diperiksa bersama.', feedback: 'Kurang tepat. Itu justru memutus Rak B1 sampai B3 yang masih bekerja.' },
          { text: 'Pindahkan semua server Rak B4 ke lantai.', feedback: 'Kurang tepat. Server harus tetap di rak supaya aman, dingin, dan rapi.' },
          { text: 'Tunggu kabelnya tersambung sendiri.', feedback: 'Kurang tepat. Kabel putus harus diganti oleh petugas.' },
          { text: 'Ganti kabel yang putus, lalu beri Rak B4 kabel kedua sebagai cadangan.', correct: true, feedback: '' },
        ],
        hints: ['Perbaiki penyebabnya dulu.', 'Lalu cegah agar kejadian yang sama tidak memutus Rak B4 lagi.', 'Rak B4 butuh jalur cadangan seperti rak lain.'],
        explain: () => 'Benar. Ganti kabel yang rusak, lalu beri Rak B4 jalur cadangan. Sekarang semua rak tahan terhadap satu kabel putus.',
        after: { netCut: false },
      },
    ],
  },
  {
    id: 'rak-penuh',
    title: 'Rak hampir penuh',
    summary: 'Putuskan apakah server baru masih boleh ditambah.',
    setup: {},
    focus: 'rak-a3',
    layer: 'none',
    intro: (b) => {
      const r = b.racks['rak-a3']
      return `Tim aplikasi ingin menambah satu ${NEW_SERVER.label} (${fmt2(NEW_SERVER.kw)} kW) di Rak A3. Panel Rak A3 menunjukkan ${r.usedU} dari ${RACK_U}U terisi dan daya ${fmt2(r.kw)} dari batas aman ${fmt1(RACK_POWER_LIMIT)} kW.`
    },
    steps: [
      {
        kind: 'prediksi',
        question: () => `Masih bolehkah ${NEW_SERVER.label} itu dipasang di Rak A3?`,
        options: (b) => {
          const r = b.racks['rak-a3']
          return [
            { text: `Boleh, karena masih ada ${r.freeU}U kosong.`, feedback: `Kurang tepat. Unitnya memang muat (${r.usedU + NEW_SERVER.size} dari ${RACK_U}U), tapi daya rak akan menjadi ${fmt2(r.kw + NEW_SERVER.kw)} kW, melewati batas aman ${fmt1(RACK_POWER_LIMIT)} kW. Rak juga jadi lebih panas.` },
            { text: 'Boleh, asal servernya diletakkan di atas rak.', feedback: 'Kurang tepat. Perangkat di atas rak tidak terpasang aman, tidak mendapat udara dingin, dan menghalangi kabel.' },
            { text: 'Jangan di Rak A3: unitnya muat, tapi dayanya melewati batas aman.', correct: true, feedback: '' },
            { text: 'Boleh, karena batas daya rak hanya saran dan biasanya masih ada sisa sedikit.', feedback: 'Kurang tepat. Batas daya melindungi PDU dan pendingin. Melewatinya bisa memutus listrik satu rak.' },
          ]
        },
        hints: [
          'Kapasitas rak bukan hanya soal U kosong.',
          `Hitung daya rak setelah ditambah ${fmt2(NEW_SERVER.kw)} kW.`,
          `Bandingkan dengan batas aman ${fmt1(RACK_POWER_LIMIT)} kW.`,
        ],
        explain: (b) => `Benar. ${fmt2(b.racks['rak-a3'].kw)} + ${fmt2(NEW_SERVER.kw)} = ${fmt2(b.racks['rak-a3'].kw + NEW_SERVER.kw)} kW, lebih dari batas ${fmt1(RACK_POWER_LIMIT)} kW. Rak yang terlalu berat bisa membuat PDU putus dan udara keluarnya terlalu panas.`,
      },
      {
        kind: 'tindakan',
        question: () => 'Lalu sebaiknya server baru dipasang di mana?',
        options: (b) => {
          const r = b.racks['rak-b4']
          return [
            { text: 'Di lantai dekat AC supaya dingin.', feedback: 'Kurang tepat. Server harus terpasang di rak supaya aman, rapi, dan menerima udara dari lorong dingin.' },
            { text: `Rak B4, yang masih longgar: ${r.usedU} dari ${RACK_U}U terisi dan ${fmt2(r.kw)} kW.`, correct: true, feedback: '' },
            { text: 'Di ruang NOC, di bawah meja operator, supaya mudah dipantau petugas.', feedback: 'Kurang tepat. Ruang NOC tidak punya pendingin, listrik cadangan, dan keamanan khusus server.' },
            { text: 'Rak A3, ditumpuk di atas server lain.', feedback: 'Kurang tepat. Menumpuk server tanpa rel merusak aliran udara dan tetap menambah beban daya Rak A3.' },
          ]
        },
        hints: ['Cari rak dengan U kosong paling banyak.', 'Cari juga rak dengan daya paling rendah.', 'Buka daftar perangkat dan bandingkan angka setiap rak.'],
        explain: () => 'Benar. Rak B4 masih punya banyak U kosong dan daya yang jauh di bawah batas. Kamu bisa mencobanya sendiri di mode Sandbox.',
        focus: 'rak-b4',
      },
      {
        kind: 'tindakan',
        question: () => 'Selain unit U, apa lagi yang harus dicek sebelum menambah server?',
        options: () => [
          { text: 'Hanya jumlah U kosong, karena itu yang menentukan muat atau tidaknya.', feedback: 'Kurang tepat. Ini jebakan yang sering terjadi: rak masih punya tempat, tapi listrik atau pendinginnya sudah habis.' },
          { text: 'Warna dan merek casing server.', feedback: 'Kurang tepat. Warna tidak berpengaruh pada kapasitas.' },
          { text: 'Daya rak dan PDU, kemampuan UPS, dan kemampuan pendingin.', correct: true, feedback: '' },
          { text: 'Jarak rak dari pintu masuk.', feedback: 'Kurang tepat. Jarak ke pintu tidak memengaruhi kapasitas rak.' },
        ],
        hints: ['Ada tiga jenis kapasitas: tempat, listrik, dan pendingin.', 'Lihat dashboard: beban UPS dan kemampuan AC juga punya batas.', 'Daya, UPS, dan pendingin.'],
        explain: () => 'Benar. Kapasitas data center punya tiga sisi: tempat (U), listrik (rak, PDU, UPS), dan pendingin (AC). Server baru hanya boleh masuk kalau ketiganya cukup.',
      },
    ],
  },
]

export const STEP_SCORE = { base: 100, wrong: 30, hint: 10, min: 10 }

/** Skor misi: mulai dari 100, dikurangi untuk tiap jawaban kurang tepat dan tiap petunjuk, paling rendah 10. */
export function scoreOf(log: Array<{ wrong: number; hints: number }>) {
  const wrong = log.reduce((a, l) => a + l.wrong, 0)
  const hints = log.reduce((a, l) => a + l.hints, 0)
  return { wrong, hints, total: Math.max(STEP_SCORE.min, STEP_SCORE.base - wrong * STEP_SCORE.wrong - hints * STEP_SCORE.hint) }
}

