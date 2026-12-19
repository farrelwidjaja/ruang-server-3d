// Mode uji: ?uji3d memakai perender perangkat lunak supaya ruangan 3D bisa diperiksa di browser tanpa WebGL.
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
export const TEST_3D = q.has('uji3d')
/** Nama rangkaian uji otomatis yang dijalankan, mis. ?uji3d&jalankan=kamera */
export const TEST_RUN = q.get('jalankan')
