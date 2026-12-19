// Materi belajar: tur, kartu konsep, glosarium, dan kuis.
import type { Layer } from '../state/store.ts'

export interface TourStep {
  title: string
  body: string
  analogy?: string
  target: string | null
  /** Semua benda yang disebut narasi dan harus terlihat bersama. */
  subjects?: string[]
  /** Arah pandang yang disukai untuk langkah ini. */
  view?: { pos: [number, number, number]; target: [number, number, number] }
  layer: Layer
}

export const TOUR: TourStep[] = [
  {
    title: 'Selamat datang di ruang server',
    body: 'Ini data center (pusat data) kecil. Di dalamnya ada komputer-komputer khusus yang menjalankan aplikasi dan menyimpan data, menyala 24 jam tanpa henti. Supaya tetap hidup, ruangan ini butuh listrik yang tidak boleh putus dan udara yang selalu dingin.',
    analogy: 'Bayangkan gudang raksasa berisi komputer yang menjaga aplikasi dan data tetap hidup 24 jam.',
    target: null,
    layer: 'none',
  },
  {
    title: 'Pintu dan kartu akses',
    body: 'Tidak semua orang boleh masuk. Pintu ini hanya terbuka dengan kartu petugas, dan setiap orang yang masuk tercatat jam dan namanya. Satu orang yang salah sentuh bisa mematikan ratusan layanan.',
    analogy: 'Seperti gerbang tol: tanpa kartu yang sah, palangnya tidak terbuka.',
    target: 'door',
    layer: 'none',
  },
  {
    title: 'Ini rak server',
    body: 'Lemari tinggi ini disebut rak. Tingginya sekitar 2 meter, lebih tinggi dari manusia di sebelahnya. Isinya diukur dalam satuan U: 1U sekitar 4,45 cm, dan rak ini punya 42U. Setiap "laci" pipih yang kamu lihat adalah satu perangkat.',
    analogy: 'Seperti rak buku tinggi, tapi bukunya adalah komputer pipih yang ditumpuk rapi.',
    target: 'rak-a4',
    subjects: ['rak-a4', 'orang'],
    // rak paling timur tepat di sebelah manusia: dilihat dari ujung lorong dingin, agak rendah,
    // supaya tinggi rak dan tinggi manusia bisa dibandingkan dari depan
    view: { pos: [3.0, 1.7, 2.0], target: [0.35, 1.0, -0.55] },
    layer: 'none',
  },
  {
    title: 'Server, switch, dan storage',
    body: 'Di dalam rak ada tiga jenis perangkat utama. Server adalah komputer yang menjalankan aplikasi. Switch adalah unit pipih penuh lubang kabel yang menghubungkan semua perangkat. Storage adalah unit lebih tebal berisi deretan hard disk untuk menyimpan data.',
    analogy: 'Server itu dapur yang memasak, switch itu jalan penghubung, storage itu gudang bahan makanan.',
    target: 'rak-a1',
    layer: 'none',
  },
  {
    title: 'Lorong dingin dan lorong panas',
    body: 'Dua baris rak saling berhadapan. Bagian depan rak menghadap lorong dingin, tempat udara dingin keluar dari lantai berlubang dan masuk ke server. Server membuang udara panas lewat belakang ke lorong panas. Panah biru dan merah menunjukkan arahnya.',
    analogy: 'Seperti menghirup udara segar dari depan dan mengembuskan napas hangat ke belakang.',
    target: 'lorong-dingin',
    subjects: ['lorong-dingin', 'lorong-panas-a', 'lorong-panas-b'],
    view: { pos: [-1.15, 14, 0.2], target: [-1.15, 0, 0] },
    layer: 'cooling',
  },
  {
    title: 'AC ruangan (CRAC)',
    body: 'Lemari putih besar di dinding ini adalah CRAC, AC khusus ruangan server. AC ini menarik udara panas, mendinginkannya, lalu meniupkannya lagi lewat bawah lantai. Ruangan ini butuh dua AC, dan AC ketiga disiapkan sebagai cadangan.',
    analogy: 'Seperti AC kamar, tapi jauh lebih kuat dan menyala 24 jam tanpa henti.',
    target: 'ac-1',
    subjects: ['ac-1', 'ac-2', 'ac-3'],
    layer: 'cooling',
  },
  {
    title: 'UPS: baterai raksasa penolong',
    body: 'UPS adalah baterai raksasa yang selalu tersambung di antara listrik dan server. Begitu listrik PLN padam, baterainya langsung mengambil alih tanpa jeda sedetik pun. Garis kuning menunjukkan aliran listrik: PLN → UPS → PDU → Rak.',
    analogy: 'Seperti power bank yang selalu tersambung ke ponselmu.',
    target: 'ups',
    layer: 'power',
  },
  {
    title: 'Generator: cadangan terakhir',
    body: 'Baterai UPS hanya bertahan belasan menit. Karena itu di luar gedung ada generator diesel dengan tangki solar. Beberapa detik setelah PLN padam, generator menyala dan saklar otomatis (ATS) memindahkan beban ke generator, sehingga ruangan bisa bertahan berjam-jam.',
    analogy: 'Seperti genset di hajatan saat listrik mati, tapi menyala otomatis.',
    target: 'generator',
    subjects: ['generator', 'ats'],
    layer: 'power',
  },
  {
    title: 'PDU dan jalur kabel',
    body: 'Di belakang setiap rak ada dua PDU, batang stopkontak panjang tempat semua perangkat mencolokkan kabel listriknya. Kabel data berjalan rapi di talang kuning di atas rak, yang disebut jalur kabel, lalu turun ke masing-masing rak.',
    analogy: 'PDU itu stopkontak bercabang versi raksasa. Jalur kabel itu jalan tol khusus kabel.',
    target: 'pdu',
    subjects: ['pdu', 'tray'],
    layer: 'power',
  },
  {
    title: 'CCTV, detektor asap, dan pemadam',
    body: 'Kamera CCTV di sudut ruangan merekam 24 jam. Detektor asap di langit-langit mencium asap sejak dini. Kalau ada api, tabung pemadam gas ini melepaskan gas yang memadamkan api tanpa air, jadi server tidak rusak tersiram.',
    analogy: 'Seperti menutup lilin dengan gelas: api padam karena kehabisan napas.',
    target: 'fire',
    subjects: ['fire', 'cctv-2', 'smoke'],
    layer: 'security',
  },
  {
    title: 'NOC: ruang pantau',
    body: 'Di balik kaca ini ada NOC, ruang pantau tempat petugas mengawasi semuanya: suhu, listrik, jaringan, dan peringatan. Layar-layarnya menampilkan angka yang sama dengan dashboard di situs ini. Kalau ada yang tidak beres, petugas di sinilah yang pertama tahu.',
    analogy: 'Seperti ruang kontrol bandara yang penuh layar.',
    target: 'noc',
    layer: 'none',
  },
  {
    title: 'Sekarang giliranmu',
    body: 'Kamu sudah mengenal isi ruangan server. Coba klik perangkat mana saja untuk melihat penjelasannya, nyalakan lapisan Listrik atau Pendingin, atau jadilah petugas jaga di misi insiden.',
    target: null,
    layer: 'none',
  },
]

export interface Concept {
  id: string
  title: string
  body: string
  analogy: string
  target: string
  layer: Layer
}

export const CONCEPTS: Concept[] = [
  {
    id: 'u', title: 'Satuan U dan rak 42U',
    body: 'Tinggi perangkat di rak diukur dalam U (unit). 1U sekitar 4,45 cm. Rak standar punya 42U, jadi tingginya sekitar 2 meter. Server tipis tingginya 1U, server lebih besar 2U, storage bisa 4U.',
    analogy: 'Seperti lemari laci yang setiap lacinya setinggi 4,45 cm. Barang besar memakai beberapa laci sekaligus.',
    target: 'rak-a2', layer: 'none',
  },
  {
    id: 'ups', title: 'UPS, dan kenapa baterai saja tidak cukup',
    body: 'UPS menjaga server tetap hidup tanpa jeda saat listrik padam. Tapi baterainya hanya bertahan belasan menit. Padam listrik bisa berjam-jam, jadi UPS hanya jembatan sampai generator menyala.',
    analogy: 'Seperti menahan napas: bisa menolong sebentar, tapi bukan untuk berjam-jam.',
    target: 'ups', layer: 'power',
  },
  {
    id: 'pdu', title: 'PDU, stopkontak rak',
    body: 'PDU membagi listrik ke semua perangkat di dalam rak. Setiap rak punya dua PDU dari dua jalur listrik berbeda, dan setiap server punya dua kabel listrik. Kalau satu jalur mati, server tetap hidup dari jalur lainnya.',
    analogy: 'Seperti stopkontak bercabang versi raksasa, dipasang dua supaya ada cadangan.',
    target: 'pdu', layer: 'power',
  },
  {
    id: 'n1', title: 'Redundansi dan N+1',
    body: 'Redundansi artinya menyiapkan cadangan untuk bagian penting. N adalah jumlah yang dibutuhkan. N+1 artinya ada satu tambahan. Ruangan ini butuh 2 AC (N = 2) dan punya 3 AC, jadi kalau satu rusak, ruangan tetap dingin.',
    analogy: 'Seperti ban serep di mobil, atau pemain cadangan di tim sepak bola.',
    target: 'ac-3', layer: 'cooling',
  },
  {
    id: 'aisle', title: 'Lorong dingin dan lorong panas',
    body: 'Rak disusun saling berhadapan. Sisi depan menghadap lorong dingin, sisi belakang menghadap lorong panas. Dengan begitu udara dingin dan udara panas tidak bercampur, dan AC bekerja lebih ringan.',
    analogy: 'Seperti jalur masuk dan jalur keluar yang dipisah di pintu tol supaya tidak macet.',
    target: 'lorong-dingin', layer: 'cooling',
  },
  {
    id: 'pue', title: 'PUE dan hemat energi',
    body: 'PUE membandingkan total listrik gedung dengan listrik untuk server. Semakin dekat ke 1, semakin hemat. Contoh: PUE 1,5 berarti dari 150 kW listrik, 100 kW untuk server dan 50 kW untuk pendingin dan pendukung. Buka dashboard untuk melihat hitungan ruangan ini.',
    analogy: 'Seperti ongkos kirim: makin kecil ongkosnya dibanding harga barang, makin hemat.',
    target: 'ac-2', layer: 'none',
  },
  {
    id: 'tier', title: 'Tier data center (I sampai IV)',
    body: 'Tier adalah tingkat ketahanan data center terhadap gangguan. Tier I punya satu jalur listrik dan pendingin tanpa cadangan. Tier II menambah komponen cadangan. Tier III bisa dirawat tanpa mematikan layanan. Tier IV tahan terhadap satu kerusakan apa pun. Ruangan simulasi ini hanya contoh belajar dan tidak punya penilaian tier resmi.',
    analogy: 'Seperti tingkat keamanan rumah: dari satu kunci pintu sampai satpam, CCTV, dan genset sekaligus.',
    target: 'generator', layer: 'power',
  },
  {
    id: 'ats', title: 'ATS, saklar otomatis',
    body: 'ATS (Automatic Transfer Switch) memindahkan sumber listrik dari PLN ke generator saat PLN padam, lalu kembali ke PLN saat listrik pulih. Semuanya otomatis, tanpa petugas menekan tombol.',
    analogy: 'Seperti petugas wesel kereta yang memindahkan rel ke jalur lain.',
    target: 'ats', layer: 'power',
  },
]

export const GLOSSARY: Array<[string, string]> = [
  ['Data center', 'Gedung atau ruangan khusus berisi banyak komputer yang menjalankan aplikasi dan menyimpan data 24 jam.'],
  ['Rak (rack)', 'Lemari besi setinggi ±2 meter tempat server, switch, dan storage dipasang bertumpuk.'],
  ['U (unit rak)', 'Satuan tinggi perangkat di rak. 1U sekitar 4,45 cm, dan rak standar punya 42U.'],
  ['Server', 'Komputer khusus yang menjalankan aplikasi dan melayani banyak pengguna sekaligus.'],
  ['Switch', 'Perangkat pipih dengan banyak lubang kabel (port) yang menghubungkan perangkat-perangkat agar bisa bertukar data.'],
  ['Switch utama', 'Switch pusat tempat semua switch rak tersambung. Ruangan ini punya dua supaya ada cadangan.'],
  ['Port', 'Lubang tempat mencolokkan kabel data di switch atau server.'],
  ['Storage', 'Perangkat penyimpan data berisi deretan hard disk, lebih tebal dari server biasa.'],
  ['UPS', 'Uninterruptible Power Supply: baterai raksasa yang menjaga server tetap hidup saat listrik padam, tanpa jeda.'],
  ['Lemari baterai', 'Lemari berisi deretan baterai milik UPS. Baterai inilah yang memberi listrik ke server selama PLN padam, sampai generator menyala.'],
  ['PDU', 'Power Distribution Unit: batang stopkontak panjang di rak yang membagi listrik ke semua perangkat.'],
  ['CRAC', 'Computer Room Air Conditioner: AC khusus ruang server yang jauh lebih kuat dari AC kamar.'],
  ['Generator', 'Mesin diesel cadangan yang menghasilkan listrik saat PLN padam dalam waktu lama.'],
  ['ATS', 'Automatic Transfer Switch: saklar otomatis yang memindahkan sumber listrik antara PLN dan generator.'],
  ['PLN', 'Perusahaan listrik negara, sumber listrik utama gedung.'],
  ['NOC', 'Network Operations Center: ruang pantau tempat petugas mengawasi kondisi data center.'],
  ['Redundansi', 'Menyiapkan cadangan untuk bagian penting supaya layanan tetap jalan bila satu bagian rusak.'],
  ['N+1', 'Punya satu unit lebih banyak dari jumlah yang dibutuhkan (N), seperti ban serep.'],
  ['PUE', 'Power Usage Effectiveness: total listrik gedung dibagi listrik untuk server. Makin dekat ke 1, makin hemat.'],
  ['Uptime', 'Lamanya sistem menyala tanpa putus. Makin tinggi, makin andal.'],
  ['Heatmap (peta suhu)', 'Gambar yang mewarnai ruangan menurut suhu, dari biru (dingin) sampai merah (panas).'],
  ['Lorong dingin', 'Lorong di depan rak tempat udara dingin masuk ke server.'],
  ['Lorong panas', 'Lorong di belakang rak tempat server membuang udara panas.'],
  ['kW (kilowatt)', 'Satuan daya listrik. 1 kW = 1.000 watt, kira-kira daya 3 sampai 4 rice cooker yang sedang memasak.'],
  ['Jalur kabel (cable tray)', 'Talang besi di atas rak tempat kabel berjalan rapi.'],
  ['Pemadam gas', 'Sistem pemadam api memakai gas, bukan air, supaya perangkat elektronik tidak rusak.'],
  ['Detektor asap', 'Sensor di langit-langit yang mendeteksi asap dan menyalakan alarm.'],
  ['CCTV', 'Kamera pengawas yang merekam ruangan terus-menerus.'],
  ['Kartu akses', 'Kartu petugas untuk membuka pintu ruangan; setiap pemakaian tercatat.'],
  ['Tier', 'Tingkat ketahanan data center terhadap gangguan, dari Tier I (paling dasar) sampai Tier IV (paling tahan).'],
  ['Kapasitas', 'Batas kemampuan, misalnya jumlah U kosong, daya maksimal rak, atau kemampuan AC membuang panas.'],
]

/** Kata lain dan salah ketik umum untuk tiap istilah glosarium (pencarian). */
export const GLOSSARY_ALIASES: Record<string, string[]> = {
  'UPS': ['baterai', 'batre', 'batere', 'aki', 'power bank'],
  'Lemari baterai': ['batre', 'batere', 'aki', 'ups'],
  'Generator': ['genset', 'diesel', 'solar', 'jenset'],
  'CRAC': ['ac', 'pendingin', 'pendinginan', 'air conditioner'],
  'Lorong dingin': ['pendingin', 'udara dingin'],
  'PDU': ['stopkontak', 'colokan', 'terminal listrik'],
  'ATS': ['saklar', 'sakelar', 'panel listrik'],
  'PLN': ['listrik', 'listrik negara'],
  'Rak (rack)': ['lemari', 'kabinet'],
  'Detektor asap': ['sensor asap', 'asap'],
  'Pemadam gas': ['api', 'kebakaran', 'pemadam'],
  'Jalur kabel (cable tray)': ['kabel', 'talang'],
  'Heatmap (peta suhu)': ['suhu', 'panas'],
}

export interface QuizQ { q: string; options: string[]; answer: number; why: string }

export const QUIZ: QuizQ[] = [
  { q: 'Apa fungsi utama UPS di data center?', options: ['Mendinginkan ruangan supaya server tidak kepanasan', 'Menjaga server tetap hidup saat listrik padam', 'Menyimpan data cadangan', 'Membuka pintu ruangan'], answer: 1, why: 'UPS adalah baterai raksasa yang langsung mengambil alih tanpa jeda saat PLN padam.' },
  { q: 'Rak standar di ruangan ini punya berapa U?', options: ['12U', '24U', '42U', '100U'], answer: 2, why: 'Rak standar punya 42U. Dengan 1U sekitar 4,45 cm, tingginya sekitar 2 meter.' },
  { q: 'Udara dingin masuk ke server dari sisi mana?', options: ['Dari belakang, lewat lorong panas', 'Dari samping rak', 'Dari atap rak', 'Dari depan, lewat lorong dingin'], answer: 3, why: 'Sisi depan rak menghadap lorong dingin. Udara panas dibuang lewat belakang ke lorong panas.' },
  { q: 'Saat PLN padam, urutan cadangan listrik yang benar adalah…', options: ['UPS dulu, lalu generator', 'Generator dulu, baru UPS', 'Hanya UPS sampai PLN kembali', 'Langsung mematikan semua server'], answer: 0, why: 'UPS menahan tanpa jeda, lalu generator menyala dan ATS memindahkan beban ke generator.' },
  { q: 'Apa arti N+1 untuk AC ruangan?', options: ['Ada satu AC lebih banyak dari yang dibutuhkan', 'Hanya ada satu AC', 'AC dinyalakan satu jam sekali secara bergantian supaya awet', 'Satu AC untuk setiap rak'], answer: 0, why: 'N adalah jumlah yang dibutuhkan. Tambahan satu unit menjadi cadangan, seperti ban serep.' },
  { q: 'Perangkat pipih dengan deretan lubang kabel yang menghubungkan perangkat lain disebut…', options: ['Storage', 'UPS', 'Switch', 'PDU'], answer: 2, why: 'Switch menghubungkan perangkat lewat lubang kabel (port) supaya bisa bertukar data.' },
  { q: 'PUE 1,5 artinya…', options: ['Semua listrik dipakai server', 'Server bekerja 1,5 kali lebih cepat dari server biasa karena pendinginnya lebih kuat', 'Ruangan memakai 1,5 kW', 'Dari 150 kW listrik, 100 kW untuk server dan 50 kW untuk pendukung'], answer: 3, why: 'PUE adalah total listrik gedung dibagi listrik untuk server. Makin dekat ke 1, makin hemat.' },
  { q: 'Kenapa ruang server memakai pemadam gas, bukan air?', options: ['Gas lebih murah dan lebih mudah dibeli daripada air', 'Air merusak perangkat elektronik', 'Supaya ruangan wangi', 'Karena tidak ada keran air'], answer: 1, why: 'Gas memadamkan api tanpa membasahi server, jadi perangkat tidak rusak tersiram.' },
  { q: 'Satu AC rusak dan suhu mulai naik. Langkah pertama yang tepat?', options: ['Membuka pintu dan jendela', 'Mematikan semua server', 'Menyalakan AC cadangan', 'Memasang kipas angin'], answer: 2, why: 'AC cadangan (N+1) disiapkan untuk keadaan ini. Membuka pintu justru memasukkan udara panas dan melanggar keamanan.' },
  { q: 'Apa itu PDU?', options: ['Batang stopkontak panjang di rak', 'Kamera pengawas yang merekam pintu masuk', 'Mesin pendingin', 'Ruang pantau'], answer: 0, why: 'PDU membagi listrik ke semua perangkat di rak, seperti stopkontak bercabang versi raksasa.' },
  { q: 'Rak hampir penuh dayanya. Boleh menambah server di sana?', options: ['Boleh, asal masih ada U kosong di rak itu, karena tempat adalah satu-satunya batas', 'Boleh, asal servernya kecil', 'Boleh, batas daya hanya saran', 'Tidak, cek juga daya, UPS, dan pendingin; pilih rak yang lebih longgar'], answer: 3, why: 'Kapasitas bukan hanya U kosong. Daya rak, UPS, dan pendingin juga harus cukup.' },
  { q: 'Di mana petugas mengawasi suhu, listrik, dan peringatan seluruh ruangan?', options: ['Di ruang generator di luar gedung', 'Di NOC (ruang pantau)', 'Di depan pintu masuk', 'Di dalam rak'], answer: 1, why: 'NOC adalah ruang pantau berisi dinding layar tempat petugas mengawasi semuanya.' },
]
