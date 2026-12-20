// Daftar perangkat yang bisa diklik, dicari, dan dijelaskan.
import { RACKS, EXTRA_RACKS, rackPosition, RACK_H, RACK_D, type RackDef } from './racks.ts'

export type DeviceKind =
  | 'rack' | 'crac' | 'ups' | 'battery' | 'ats' | 'generator' | 'noc' | 'door' | 'fire' | 'smoke' | 'cctv'
  | 'tray' | 'aisle-cold' | 'aisle-hot' | 'pdu' | 'core' | 'person'

export type V3 = [number, number, number]

export interface Device {
  id: string
  name: string
  /** Label pendek untuk layar sempit. */
  short: string
  kind: DeviceKind
  /** Titik tempat label menempel. */
  anchor: V3
  /** Posisi kotak di denah 2D (x, z, lebar, dalam). */
  plan: [number, number, number, number]
  /** Prioritas label: 3 = utama, 2 = penting, 1 = pendukung. */
  priority: 1 | 2 | 3
  /** Kamera saat perangkat ini dipilih. */
  view: { pos: V3; target: V3 }
  keywords: string[]
  what: string
  analogy: string
  ifBroken: string
  /** Label hanya tampil saat lapisan tertentu aktif atau saat dipilih. */
  layerOnly?: 'power' | 'network' | 'security'
}

function rackDevice(r: RackDef): Device {
  const [x, , z] = rackPosition(r)
  const front = r.row === 'A' ? 1 : -1
  return {
    id: r.id,
    name: r.name,
    short: r.name,
    kind: 'rack',
    anchor: [x, RACK_H + 0.05, z],
    plan: [x, z, 0.6, RACK_D],
    priority: 3,
    // rak ujung dilihat dari sisi luar supaya sisinya tidak tertutup rak tetangga
    view: { pos: [x + (r.index === 0 ? -0.9 : 0.9), 2.9, z + front * 2.75], target: [x, 1.05, z + front * 0.4] },
    keywords: [r.name, `rak ${r.row}${r.index + 1}`, `${r.row}${r.index + 1}`, 'rak', 'rack', 'kabinet', r.role],
    what: `${r.role}. Lemari besi setinggi ±2 meter yang menampung server, switch, dan storage bertumpuk seperti laci.`,
    analogy: 'Seperti rak buku tinggi, tapi isinya komputer pipih yang ditumpuk rapi per "laci" (unit U).',
    ifBroken: 'Kalau listrik atau pendingin rak ini bermasalah, semua perangkat di dalamnya bisa ikut mati bersamaan.',
  }
}
const rackDevices: Device[] = RACKS.map(rackDevice)
/** Perangkat untuk rak tambahan sandbox; hanya tampil bila rak itu sudah dipasang. */
export const EXTRA_RACK_DEVICES: Device[] = EXTRA_RACKS.map(rackDevice)

export const DEVICES: Device[] = [
  ...rackDevices,
  {
    id: 'ac-1', name: 'AC Ruangan 1 (CRAC)', short: 'AC 1', kind: 'crac',
    anchor: [-6.5, 2.2, -3.6], plan: [-6.5, -3.6, 0.9, 1.8], priority: 3,
    view: { pos: [-3.2, 2.6, -2.2], target: [-6.4, 1.1, -3.6] },
    keywords: ['ac', 'crac', 'pendingin', 'ac ruangan', 'ac 1', 'air conditioner'],
    what: 'Mengambil udara panas dari ruangan, mendinginkannya, lalu meniupkannya kembali ke lorong dingin lewat lantai berlubang.',
    analogy: 'Seperti AC kamar, tapi jauh lebih kuat dan menyala 24 jam tanpa henti.',
    ifBroken: 'Suhu ruangan naik. Kalau tidak ada AC cadangan, server bisa kepanasan dan mati sendiri untuk melindungi diri.',
  },
  {
    id: 'ac-2', name: 'AC Ruangan 2 (CRAC)', short: 'AC 2', kind: 'crac',
    anchor: [-6.5, 2.2, -1.2], plan: [-6.5, -1.2, 0.9, 1.8], priority: 3,
    view: { pos: [-3.2, 2.6, 0.2], target: [-6.4, 1.1, -1.2] },
    keywords: ['ac', 'crac', 'pendingin', 'ac ruangan', 'ac 2'],
    what: 'AC kedua yang bekerja bersama AC Ruangan 1. Berdua mereka membuang semua panas dari server.',
    analogy: 'Dua kipas angin raksasa yang saling membantu menyejukkan satu ruangan.',
    ifBroken: 'Satu AC saja tidak cukup untuk ruangan ini, jadi AC cadangan harus segera dinyalakan.',
  },
  {
    id: 'ac-3', name: 'AC Cadangan (CRAC N+1)', short: 'AC Cadangan', kind: 'crac',
    anchor: [-6.5, 2.2, 1.2], plan: [-6.5, 1.2, 0.9, 1.8], priority: 3,
    view: { pos: [-3.2, 2.6, 2.6], target: [-6.4, 1.1, 1.2] },
    keywords: ['ac', 'crac', 'cadangan', 'n+1', 'ac cadangan', 'ac 3', 'pendingin'],
    what: 'AC tambahan yang siaga. Ruangan butuh 2 AC (N), jadi AC ketiga ini adalah "+1" yang siap menggantikan bila ada yang rusak.',
    analogy: 'Seperti ban serep di mobil: biasanya diam, tapi menyelamatkan perjalanan saat ban lain bocor.',
    ifBroken: 'Ruangan tetap dingin selama AC 1 dan 2 sehat, tapi tidak ada lagi cadangan bila salah satunya rusak.',
  },
  {
    id: 'ups', name: 'UPS', short: 'UPS', kind: 'ups',
    anchor: [4.3, 2.1, -4.9], plan: [4.3, -4.9, 1.1, 0.8], priority: 3,
    view: { pos: [3.2, 2.4, -2.2], target: [4.3, 1.0, -4.9] },
    keywords: ['ups', 'uninterruptible power supply', 'cadangan listrik', 'power bank'],
    what: 'UPS (Uninterruptible Power Supply) adalah lemari pengatur listrik yang selalu tersambung di antara listrik dan server. Bersama lemari baterainya di sebelah kanan, UPS menjaga server tetap hidup saat listrik padam, tanpa jeda sedetik pun.',
    analogy: 'Seperti power bank raksasa yang selalu tersambung: begitu listrik rumah mati, power bank langsung mengambil alih.',
    ifBroken: 'Saat PLN padam, server langsung mati sebelum generator sempat menyala.',
  },
  {
    id: 'baterai', name: 'Lemari Baterai UPS', short: 'Baterai', kind: 'battery',
    anchor: [5.85, 2.1, -4.9], plan: [5.85, -4.9, 1.75, 0.8], priority: 2,
    view: { pos: [5.0, 2.3, -2.3], target: [5.85, 1.0, -4.9] },
    keywords: ['baterai', 'batre', 'batere', 'aki', 'battery', 'lemari baterai', 'baterai ups'],
    what: 'Dua lemari berisi deretan baterai milik UPS. Baterai ini bagian dari UPS: saat PLN padam, listrik untuk server diambil dari sini sampai generator menyala.',
    analogy: 'Seperti isi power bank: UPS adalah pengaturnya, lemari ini adalah tempat energinya disimpan.',
    ifBroken: 'UPS tidak punya cadangan energi, jadi server langsung mati begitu PLN padam.',
  },
  {
    id: 'ats', name: 'Panel Listrik dan ATS', short: 'Panel Listrik', kind: 'ats',
    anchor: [6.8, 2.2, -2.2], plan: [6.8, -2.2, 0.3, 1.0], priority: 2,
    view: { pos: [3.9, 2.0, -1.0], target: [6.8, 1.3, -2.2] },
    keywords: ['panel listrik', 'ats', 'saklar otomatis', 'pln', 'listrik', 'automatic transfer switch', 'mcb'],
    what: 'Tempat listrik PLN masuk ke gedung. Di dalamnya ada ATS (Automatic Transfer Switch), saklar otomatis yang memindahkan sumber listrik dari PLN ke generator.',
    analogy: 'Seperti petugas wesel kereta yang memindahkan rel: kereta listrik dialihkan ke jalur lain saat jalur utama terputus.',
    ifBroken: 'Listrik generator tidak bisa masuk ke gedung, jadi UPS hanya bertahan sampai baterainya habis.',
  },
  {
    id: 'generator', name: 'Generator Diesel', short: 'Generator', kind: 'generator',
    anchor: [9.6, 2.25, -2.4], plan: [9.6, -2.4, 1.4, 3.0], priority: 3,
    view: { pos: [13.6, 3.8, 2.4], target: [9.6, 1.0, -2.4] },
    keywords: ['generator', 'genset', 'diesel', 'mesin', 'cadangan terakhir', 'solar'],
    what: 'Mesin berbahan bakar solar di luar gedung. Menyala otomatis beberapa detik setelah PLN padam dan bisa menghidupi seluruh ruangan berjam-jam.',
    analogy: 'Seperti genset di hajatan saat listrik mati, tapi jauh lebih besar dan menyala otomatis.',
    ifBroken: 'Saat PLN padam lama, baterai UPS hanya bertahan belasan menit, lalu semuanya mati.',
  },
  {
    id: 'noc', name: 'Ruang Pantau (NOC)', short: 'NOC', kind: 'noc',
    anchor: [-5.2, 2.75, 5.2], plan: [-5.2, 4.3, 3.6, 2.4], priority: 3,
    view: { pos: [-4.4, 2.2, 1.6], target: [-5.2, 1.6, 5.3] },
    keywords: ['noc', 'network operations center', 'ruang pantau', 'monitor', 'operator', 'layar', 'pantau'],
    what: 'NOC (Network Operations Center) adalah ruang pantau berisi dinding layar. Petugas mengawasi suhu, listrik, dan peringatan seluruh ruangan dari sini.',
    analogy: 'Seperti ruang kontrol bandara: banyak layar, petugas berjaga, dan setiap masalah langsung terlihat.',
    ifBroken: 'Masalah tetap terjadi, tapi tidak ada yang melihatnya sampai terlambat.',
  },
  {
    id: 'door', name: 'Pintu Kartu Akses', short: 'Pintu', kind: 'door',
    anchor: [2.0, 2.5, 5.45], plan: [2.0, 5.35, 1.4, 0.3], priority: 2,
    view: { pos: [1.4, 1.9, 2.6], target: [2.2, 1.3, 5.45] },
    keywords: ['pintu', 'kartu akses', 'akses', 'masuk', 'card reader', 'pembaca kartu', 'keamanan'],
    what: 'Pintu masuk yang hanya terbuka dengan kartu petugas. Setiap orang yang masuk tercatat jam dan namanya.',
    analogy: 'Seperti gerbang tol: tanpa kartu yang sah, palangnya tidak terbuka.',
    ifBroken: 'Orang yang tidak berhak bisa masuk dan merusak atau mencuri perangkat.',
  },
  {
    id: 'fire', name: 'Pemadam Gas', short: 'Pemadam', kind: 'fire',
    anchor: [5.8, 1.9, 4.9], plan: [5.8, 4.9, 1.6, 0.5], priority: 2,
    view: { pos: [3.8, 2.0, 2.4], target: [5.8, 0.9, 4.9] },
    keywords: ['pemadam', 'pemadam kebakaran', 'apar', 'gas', 'fire', 'kebakaran', 'tabung'],
    what: 'Tabung gas pemadam khusus ruang server. Gasnya memadamkan api tanpa air, jadi server tidak rusak tersiram.',
    analogy: 'Seperti menutup lilin dengan gelas: api padam karena kehabisan napas, bukan karena disiram.',
    ifBroken: 'Kebakaran kecil bisa membesar, atau terpaksa disiram air yang merusak semua server.',
  },
  {
    id: 'smoke', name: 'Detektor Asap', short: 'Detektor Asap', kind: 'smoke',
    anchor: [-1.15, 3.1, 0], plan: [-1.15, 0, 0.3, 0.3], priority: 1,
    view: { pos: [0.6, 1.7, 1.2], target: [-1.15, 3.0, 0] },
    keywords: ['detektor asap', 'smoke detector', 'asap', 'alarm', 'sensor asap'],
    what: 'Sensor kecil di langit-langit yang mencium asap sejak sangat dini, lalu menyalakan alarm dan sistem pemadam.',
    analogy: 'Seperti hidung yang terus mengendus: begitu ada bau gosong, langsung berteriak.',
    ifBroken: 'Kebakaran baru ketahuan saat api sudah besar.',
    layerOnly: 'security',
  },
  {
    id: 'cctv-1', name: 'Kamera CCTV 1', short: 'CCTV 1', kind: 'cctv',
    anchor: [-6.7, 3.0, -5.2], plan: [-6.7, -5.2, 0.3, 0.3], priority: 1,
    view: { pos: [-3.0, 2.6, -2.6], target: [-6.6, 2.7, -5.2] },
    keywords: ['cctv', 'kamera', 'kamera pengawas', 'cctv 1', 'rekaman'],
    what: 'Kamera pengawas yang merekam seluruh sisi utara ruangan selama 24 jam.',
    analogy: 'Seperti satpam yang tidak pernah berkedip dan selalu mencatat.',
    ifBroken: 'Kejadian di ruangan tidak terekam, jadi sulit menelusuri siapa berbuat apa.',
  },
  {
    id: 'cctv-2', name: 'Kamera CCTV 2', short: 'CCTV 2', kind: 'cctv',
    anchor: [6.7, 3.0, 5.2], plan: [6.7, 5.2, 0.3, 0.3], priority: 1,
    view: { pos: [3.2, 2.6, 2.4], target: [6.6, 2.7, 5.2] },
    keywords: ['cctv', 'kamera', 'kamera pengawas', 'cctv 2'],
    what: 'Kamera pengawas yang menghadap pintu masuk dan sisi selatan ruangan.',
    analogy: 'Seperti kamera di pintu minimarket yang merekam setiap orang yang masuk.',
    ifBroken: 'Orang yang masuk lewat pintu tidak terekam.',
  },
  {
    id: 'tray', name: 'Jalur Kabel (Cable Tray)', short: 'Jalur Kabel', kind: 'tray',
    anchor: [-1.15, 2.6, -1.15], plan: [-1.15, -1.15, 3.0, 0.3], priority: 1,
    view: { pos: [1.2, 2.3, 1.0], target: [-1.15, 2.4, -1.15] },
    keywords: ['jalur kabel', 'cable tray', 'kabel', 'tray', 'rak kabel'],
    what: 'Talang besi di atas rak tempat kabel listrik dan kabel data berjalan rapi, lalu turun ke masing-masing rak.',
    analogy: 'Seperti talang air atau jalan tol khusus kabel, supaya kabel tidak berserakan di lantai.',
    ifBroken: 'Kabel kusut dan tertekuk, sulit dirawat, dan bisa menghalangi aliran udara.',
  },
  {
    id: 'pdu', name: 'PDU (Terminal Listrik Rak)', short: 'PDU', kind: 'pdu',
    anchor: [-1.5, 1.3, -1.72], plan: [-1.5, -1.72, 0.2, 0.08], priority: 2,
    view: { pos: [-0.7, 1.7, -3.6], target: [-1.5, 1.0, -1.75] },
    keywords: ['pdu', 'power distribution unit', 'stopkontak', 'terminal listrik', 'colokan'],
    what: 'PDU (Power Distribution Unit) adalah batang stopkontak panjang di sisi belakang rak. Setiap rak punya dua PDU dari dua jalur listrik berbeda.',
    analogy: 'Seperti stopkontak bercabang versi raksasa, tempat semua server di rak mencolokkan kabel listriknya.',
    ifBroken: 'Server tetap hidup lewat PDU kedua. Kalau keduanya mati, seluruh rak padam.',
    layerOnly: 'power',
  },
  {
    id: 'switch-1', name: 'Switch Utama 1', short: 'Switch Utama 1', kind: 'core',
    anchor: [-2.2, 1.9, -0.55], plan: [-2.2, -0.7, 0.5, 0.15], priority: 2,
    view: { pos: [-1.0, 2.5, 1.4], target: [-2.2, 1.8, -0.6] },
    keywords: ['switch', 'switch utama', 'switch inti', 'core switch', 'jaringan', 'switch 1'],
    what: 'Switch pusat di Rak A1. Semua switch rak tersambung ke sini supaya perangkat di rak berbeda bisa saling bertukar data.',
    analogy: 'Seperti bundaran besar di tengah kota tempat semua jalan bertemu.',
    ifBroken: 'Rak yang hanya tersambung ke switch ini kehilangan koneksi. Rak yang punya kabel kedua pindah ke Switch Utama 2.',
    layerOnly: 'network',
  },
  {
    id: 'switch-2', name: 'Switch Utama 2', short: 'Switch Utama 2', kind: 'core',
    anchor: [-2.2, 1.9, 0.55], plan: [-2.2, 0.7, 0.5, 0.15], priority: 2,
    view: { pos: [-1.0, 2.5, -1.4], target: [-2.2, 1.8, 0.6] },
    keywords: ['switch', 'switch utama', 'switch inti', 'core switch', 'switch 2', 'switch cadangan'],
    what: 'Switch pusat kedua di Rak B1, kembaran Switch Utama 1. Rak yang punya dua kabel tetap tersambung walau salah satu switch putus.',
    analogy: 'Seperti jembatan kedua di sungai: kalau jembatan pertama ditutup, kendaraan lewat jembatan kedua.',
    ifBroken: 'Jaringan masih jalan lewat Switch Utama 1, tapi tanpa cadangan.',
    layerOnly: 'network',
  },
  {
    id: 'lorong-dingin', name: 'Lorong Dingin', short: 'Lorong Dingin', kind: 'aisle-cold',
    anchor: [-1.15, 0.15, 0.42], plan: [-1.15, 0, 2.8, 1.2], priority: 2,
    view: { pos: [2.6, 3.4, 0.4], target: [-1.4, 0.6, 0] },
    keywords: ['lorong dingin', 'cold aisle', 'udara dingin', 'lorong'],
    what: 'Lorong di antara dua baris rak. Bagian depan rak menghadap ke sini, dan udara dingin dari lantai berlubang masuk ke server dari sisi ini.',
    analogy: 'Seperti sisi rumah yang menghadap kipas angin: udara segar masuk dari depan.',
    ifBroken: 'Kalau udara panas bocor ke lorong ini, server menghirup udara hangat dan cepat kepanasan.',
  },
  {
    id: 'lorong-panas-a', name: 'Lorong Panas Utara', short: 'Lorong Panas', kind: 'aisle-hot',
    anchor: [-1.15, 0.15, -2.92], plan: [-1.15, -2.35, 2.8, 1.2], priority: 2,
    view: { pos: [1.4, 1.8, -2.35], target: [-1.6, 0.9, -2.0] },
    keywords: ['lorong panas', 'hot aisle', 'udara panas', 'lorong'],
    what: 'Lorong di belakang Baris A. Server membuang udara panas ke sini, lalu udara panas naik dan ditarik kembali oleh AC.',
    analogy: 'Seperti knalpot motor: panasnya dibuang ke belakang, jauh dari tempat udara segar masuk.',
    ifBroken: 'Kalau udara panas tidak segera ditarik AC, panasnya berbalik ke depan rak.',
  },
  {
    id: 'lorong-panas-b', name: 'Lorong Panas Selatan', short: 'Lorong Panas', kind: 'aisle-hot',
    anchor: [-1.15, 0.15, 2.92], plan: [-1.15, 2.35, 2.8, 1.2], priority: 2,
    view: { pos: [1.4, 1.8, 2.35], target: [-1.6, 0.9, 2.0] },
    keywords: ['lorong panas', 'hot aisle', 'udara panas', 'lorong'],
    what: 'Lorong di belakang Baris B. Sama seperti lorong panas utara, udara panas keluar dari belakang rak ke sini.',
    analogy: 'Seperti sisi belakang kulkas yang terasa hangat: panas dibuang lewat belakang.',
    ifBroken: 'Panas menumpuk dan suhu ruangan ikut naik.',
  },
  {
    id: 'orang', name: 'Pembanding Ukuran', short: 'Manusia', kind: 'person',
    anchor: [0.85, 1.8, 0.0], plan: [0.85, 0, 0.4, 0.4], priority: 2,
    view: { pos: [2.6, 1.6, 1.4], target: [0.2, 1.0, -0.4] },
    keywords: ['manusia', 'orang', 'ukuran', 'tinggi', 'petugas'],
    what: 'Sosok setinggi ±170 cm untuk membandingkan ukuran. Rak 42U tingginya sekitar 2 meter, lebih tinggi dari kebanyakan orang.',
    analogy: 'Seperti berdiri di samping lemari pakaian yang tinggi.',
    ifBroken: 'Ini hanya pembanding ukuran, bukan perangkat.',
  },
]

export const DEVICE_MAP: Record<string, Device> = Object.fromEntries([...DEVICES, ...EXTRA_RACK_DEVICES].map((d) => [d.id, d]))

/** Perangkat yang sedang ada di ruangan: semua perangkat tetap ditambah rak sandbox yang sudah dipasang. */
export function activeDevices(sc: { extraRacks?: number }): Device[] {
  const n = Math.max(0, Math.min(EXTRA_RACK_DEVICES.length, sc.extraRacks ?? 0))
  if (!n) return DEVICES
  const extra = EXTRA_RACK_DEVICES.slice(0, n)
  return [...DEVICES.filter((d) => d.kind === 'rack'), ...extra, ...DEVICES.filter((d) => d.kind !== 'rack')]
}

export const OVERVIEW = { pos: [8.5, 11.5, 12.5] as V3, target: [0, 0.6, 0.3] as V3 }

export const KIND_ICON: Record<DeviceKind, string> = {
  rack: 'rack', crac: 'snow', ups: 'ups', battery: 'battery', ats: 'bolt', generator: 'engine', noc: 'screen', door: 'key',
  fire: 'fire', smoke: 'smoke', cctv: 'camera', tray: 'cable', 'aisle-cold': 'snow', 'aisle-hot': 'heat',
  pdu: 'plug', core: 'network', person: 'person',
}
