// Mode jalan: masukan tombol/joystick dan tabrakan sederhana dengan rak, perangkat, dan dinding.
import { ROOM, RACKS, rackPosition, RACK_W, RACK_D } from '../data/racks.ts'

export const walkInput = { forward: 0, strafe: 0, turn: 0, joyX: 0, joyY: 0, padF: 0, padT: 0 }
export const walkState = { x: 2.0, z: 4.3, yaw: 0, pitch: -0.05, active: false }

type Rect = [number, number, number, number] // minX, minZ, maxX, maxZ

const xs = RACKS.map((r) => rackPosition(r)[0])
const rowMinX = Math.min(...xs) - RACK_W / 2
const rowMaxX = Math.max(...xs) + RACK_W / 2

export const COLLIDERS: Rect[] = [
  [rowMinX, -1.15 - RACK_D / 2, rowMaxX, -1.15 + RACK_D / 2], // baris A
  [rowMinX, 1.15 - RACK_D / 2, rowMaxX, 1.15 + RACK_D / 2], // baris B
  [-6.95, -4.5, -6.05, 2.1], // tiga AC
  [3.75, -5.5, 6.7, -4.5], // UPS dan baterai
  [6.7, -2.7, 7.0, -1.7], // panel listrik
  [-7, 3.1, -4.25, 3.2], // sekat kaca NOC
  [-3.45, 3.1, -3.35, 5.5],
  [-6.75, 4.35, -3.75, 5.15], // meja NOC
  [5.1, 4.85, 6.4, 5.5], // tabung pemadam
  [0.65, -0.2, 1.05, 0.2], // sosok manusia
]

const R = 0.28

/** Rak tambahan dari sandbox ikut menghalangi langkah; diisi ulang saat jumlah rak berubah. */
export const extraColliders: Rect[] = []
export function setExtraRackColliders(list: Array<[number, number, number]>) {
  extraColliders.length = 0
  for (const [x, , z] of list) extraColliders.push([x - RACK_W / 2, z - RACK_D / 2, x + RACK_W / 2, z + RACK_D / 2])
}

function hits(x: number, z: number) {
  if (x < ROOM.minX + R || x > ROOM.maxX - R || z < ROOM.minZ + R || z > ROOM.maxZ - R) return true
  const hit = ([a, b, c, d]: Rect) => x > a - R && x < c + R && z > b - R && z < d + R
  return COLLIDERS.some(hit) || extraColliders.some(hit)
}

/** Geser posisi, tapi tidak bisa menembus rak dan dinding (dicek per sumbu supaya bisa "menyusur"). */
export function moveWithCollision(dx: number, dz: number) {
  const nx = walkState.x + dx
  if (!hits(nx, walkState.z)) walkState.x = nx
  const nz = walkState.z + dz
  if (!hits(walkState.x, nz)) walkState.z = nz
}

/** Posisi dan arah kamera terkini, dibaca denah 2D. */
export const camRuntime = { x: 8.5, z: 12.5, yaw: 0, tx: 0, tz: 0 }
