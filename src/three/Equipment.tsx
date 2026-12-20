import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore, isReduced } from '../state/store.ts'
import { STANDBY_CRAC } from '../sim/model.ts'
import { RACKS, rackPosition } from '../data/racks.ts'
import { SMOKE_POINTS, CCTV_DEF } from '../data/layout.ts'
export { SMOKE_POINTS, CCTV_DEF }
import { Selectable } from './Selectable.tsx'
import { Box, Cyl, HitBox } from './parts.tsx'
import { grilleTexture, upsScreenTexture, nocScreenTexture, signTexture, perforatedTileTexture, switchFaceTexture, type ScreenData } from './textures.ts'

// ---------------- AC ruangan (CRAC) ----------------
export function Crac({ id, z, label }: { id: string; z: number; label: string }) {
  const grille = useMemo(() => grilleTexture('crac'), [])
  const sign = useMemo(() => signTexture([label], { bg: '#1b1e23', fg: '#ffffff', w: 640, h: 112 }), [label])
  const scenario = useStore((s) => s.scenario)
  const failed = scenario.failedCrac === id
  const running = id === STANDBY_CRAC ? scenario.standbyOn : !failed
  const fans = useRef<THREE.Group[]>([])
  useFrame((_, dt) => {
    if (!running || isReduced()) return
    fans.current.forEach((f) => f && (f.rotation.y += dt * 9))
  })
  const state = failed ? 'RUSAK' : running ? 'MENYALA' : 'SIAGA'
  const stateTex = useMemo(() => signTexture([state], { bg: failed ? '#b91c1c' : running ? '#14532d' : '#3f3f46', fg: '#ffffff', w: 256, h: 80 }), [state, failed, running])
  useEffect(() => () => { grille.dispose(); sign.dispose() }, [grille, sign])
  return (
    <Selectable id={id} position={[-6.5, 0, z]}>
      <HitBox id={id} size={[0.95, 2.2, 1.85]} position={[0, 1.08, 0]} />
      <Box size={[0.9, 2.1, 1.8]} position={[0, 1.05, 0]} color="#e3e7eb" roughness={0.55} />
      <mesh position={[0.451, 1.05, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.7, 2.0]} />
        <meshStandardMaterial map={grille} roughness={0.6} />
      </mesh>
      {/* papan nama di atas, stiker status terpisah di bawahnya: tidak saling menutupi */}
      <mesh position={[0.456, 1.9, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.4, 0.245]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      <mesh position={[0.456, 1.52, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 0.19]} />
        <meshBasicMaterial map={stateTex} toneMapped={false} />
      </mesh>
      {/* dua kipas besar di atap */}
      {[-0.42, 0.42].map((fz, i) => (
        <group key={fz} position={[0, 2.11, fz]}>
          <Cyl r={0.33} h={0.04} color="#5b636e" />
          <group ref={(g) => { if (g) fans.current[i] = g }} position={[0, 0.03, 0]}>
            {[0, 1, 2, 3].map((k) => (
              <mesh key={k} rotation={[0, (k * Math.PI) / 2, 0]} position={[0, 0, 0]}>
                <boxGeometry args={[0.56, 0.015, 0.09]} />
                <meshStandardMaterial color={failed ? '#7f1d1d' : '#20242a'} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      {/* tanda silang merah besar saat rusak */}
      {failed && (
        <group position={[0.47, 1.1, 0]}>
          <Box size={[0.02, 0.9, 0.12]} rotation={[0.785, 0, 0]} color="#dc2626" emissive="#dc2626" emissiveIntensity={0.6} />
          <Box size={[0.02, 0.9, 0.12]} rotation={[-0.785, 0, 0]} color="#dc2626" emissive="#dc2626" emissiveIntensity={0.6} />
        </group>
      )}
    </Selectable>
  )
}

// ---------------- UPS dan lemari baterai ----------------
// UPS: lemari biru-abu dengan layar dan pita oranye. Baterai: dua lemari hijau tua berkaca dengan deretan blok baterai.
export function Ups() {
  const screen = useMemo(() => upsScreenTexture(), [])
  const grille = useMemo(() => grilleTexture('ups'), [])
  const sign = useMemo(() => signTexture(['UPS'], { bg: '#ff7a1a', fg: '#111111', w: 256, h: 96 }), [])
  const pct = useStore((s) => s.b.batteryPct)
  const onBattery = useStore((s) => s.scenario.power === 'pln-padam')
  const gl = useThree((s) => s.gl) as unknown as { invalidate?: () => void }
  useEffect(() => {
    screen.draw(pct, onBattery)
    gl.invalidate?.() // perender uji (tanpa GPU) menggambar ulang segera supaya layar UPS sama dengan label
  }, [pct, onBattery, screen, gl])
  return (
    <Selectable id="ups" position={[4.3, 0, -4.9]}>
      <HitBox id="ups" size={[1.15, 2.15, 0.9]} position={[0, 1.05, 0]} />
      <Box size={[1.1, 2.0, 0.8]} position={[0, 1.0, 0]} color="#44546a" />
      <Box size={[1.12, 0.12, 0.82]} position={[0, 2.0, 0]} color="#ff7a1a" />
      <mesh position={[0, 0.85, 0.401]}>
        <planeGeometry args={[0.9, 1.4]} />
        <meshStandardMaterial map={grille} />
      </mesh>
      <mesh position={[0, 1.68, 0.405]}>
        <planeGeometry args={[0.46, 0.29]} />
        <meshBasicMaterial map={screen.texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.92, 0.415]}>
        <planeGeometry args={[0.5, 0.17]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </Selectable>
  )
}

export function Batteries() {
  const sign = useMemo(() => signTexture(['BATERAI UPS'], { bg: '#15803d', fg: '#ffffff', w: 512, h: 96 }), [])
  return (
    <Selectable id="baterai" position={[0, 0, -4.9]}>
      <HitBox id="baterai" size={[1.8, 2.15, 0.9]} position={[5.825, 1.05, 0]} />
      {[5.4, 6.25].map((bx) => (
        <group key={bx} position={[bx, 0, 0]}>
          <Box size={[0.8, 2.0, 0.8]} position={[0, 1.0, 0]} color="#1f3d33" />
          <Box size={[0.82, 0.12, 0.82]} position={[0, 2.0, 0]} color="#22c55e" />
          {[0, 1, 2, 3, 4, 5].map((r) => (
            <group key={r} position={[0, 0.25 + r * 0.26, 0.39]}>
              {[-0.22, 0, 0.22].map((cx) => (
                <group key={cx}>
                  <Box size={[0.18, 0.19, 0.04]} position={[cx, 0, 0]} color="#0f1512" cast={false} />
                  <Box size={[0.04, 0.03, 0.045]} position={[cx - 0.05, 0.105, 0]} color="#dc2626" cast={false} />
                  <Box size={[0.04, 0.03, 0.045]} position={[cx + 0.05, 0.105, 0]} color="#e5e7eb" cast={false} />
                </group>
              ))}
            </group>
          ))}
        </group>
      ))}
      <mesh position={[5.825, 1.84, 0.42]}>
        <planeGeometry args={[1.5, 0.24]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </Selectable>
  )
}

// ---------------- Panel listrik / ATS ----------------
export function Ats() {
  const sign = useMemo(() => signTexture(['PANEL LISTRIK', 'ATS: saklar otomatis'], { bg: '#facc15', fg: '#111111', w: 448, h: 160 }), [])
  return (
    <Selectable id="ats" position={[6.85, 0, -2.2]}>
      <HitBox id="ats" size={[0.32, 2.7, 1.08]} position={[0, 1.4, 0.05]} />
      <Box size={[0.25, 1.6, 1.0]} position={[0, 1.3, 0]} color="#d7dbe0" metalness={0.3} />
      {/* pita bahaya kuning-hitam: tanda panel bertegangan */}
      {[-0.4, -0.2, 0, 0.2, 0.4].map((z, i) => <Box key={z} size={[0.02, 0.1, 0.2]} position={[-0.13, 0.58, z]} color={i % 2 ? '#111111' : '#facc15'} cast={false} />)}
      <Box size={[0.02, 1.5, 0.01]} position={[-0.13, 1.3, 0]} color="#5b636e" />
      <Box size={[0.04, 0.18, 0.04]} position={[-0.14, 1.3, 0.35]} color="#20242a" />
      <mesh position={[-0.131, 1.85, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 0.25]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* pipa kabel masuk dari luar */}
      <Cyl r={0.05} h={1.2} position={[0, 2.5, 0.3]} color="#4b5563" />
    </Selectable>
  )
}

// ---------------- Gardu PLN di luar ----------------
export function Gardu() {
  const sign = useMemo(() => signTexture(['PLN', 'listrik dari luar'], { bg: '#1d4ed8', fg: '#ffffff', w: 256, h: 128 }), [])
  return (
    <group position={[8.6, 0, 2.6]} name="gardu">
      <Box size={[0.8, 1.4, 1.0]} position={[0, 0.7, 0]} color="#cbd5e1" metalness={0.3} />
      <mesh position={[-0.405, 1.05, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 0.3]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      <Cyl r={0.08} h={4.2} position={[0.6, 2.1, 0.6]} color="#6b7280" seg={10} />
    </group>
  )
}

// ---------------- Generator diesel di luar gedung ----------------
export function Generator() {
  const louvre = useMemo(() => grilleTexture('generator'), [])
  const sign = useMemo(() => signTexture(['GENERATOR'], { bg: '#111111', fg: '#facc15', w: 384, h: 96 }), [])
  const on = useStore((s) => s.scenario.power === 'generator')
  const smoke = useRef<THREE.Group>(null)
  useFrame((st) => {
    const g = smoke.current
    if (!g) return
    g.visible = on && !isReduced()
    if (!g.visible) return
    g.children.forEach((c, i) => {
      const t = (st.clock.elapsedTime * 0.5 + i / 4) % 1
      c.position.y = t * 1.2
      c.scale.setScalar(0.15 + t * 0.35)
      ;((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.5 * (1 - t)
    })
  })
  return (
    <Selectable id="generator" position={[9.6, 0, -2.4]}>
      <HitBox id="generator" size={[1.5, 2.4, 3.3]} position={[0, 1.15, 0]} />
      {/* tangki bahan bakar di bawah */}
      <Box size={[1.45, 0.42, 3.25]} position={[0, 0.21, 0]} color="#3f444b" />
      <mesh position={[-0.73, 0.21, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.6, 0.2]} />
        <meshBasicMaterial map={useMemo(() => signTexture(['TANGKI SOLAR'], { bg: '#3f444b', fg: '#ffffff', w: 512, h: 64 }), [])} toneMapped={false} />
      </mesh>
      {/* badan mesin */}
      <Box size={[1.3, 1.45, 3.0]} position={[0, 1.15, 0]} color="#e0a422" roughness={0.45} />
      <mesh position={[-0.651, 1.15, 0.2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[2.2, 1.2]} />
        <meshStandardMaterial map={louvre} />
      </mesh>
      <mesh position={[-0.655, 1.72, -1.15]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 0.15]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* panel kendali */}
      <Box size={[0.08, 0.4, 0.5]} position={[-0.69, 1.25, -1.15]} color="#1f2328" />
      <mesh position={[-0.735, 1.3, -1.15]} userData={{ noDim: true }}>
        <sphereGeometry args={[0.035, 10, 8]} />
        <meshStandardMaterial color={on ? '#22c55e' : '#6b7280'} emissive={on ? '#22c55e' : '#000000'} emissiveIntensity={1.2} />
      </mesh>
      {/* cerobong asap kecil */}
      <Cyl r={0.08} h={0.9} position={[0.2, 2.3, 1.0]} color="#6b7280" />
      <Cyl r={0.11} h={0.06} position={[0.2, 2.77, 1.0]} color="#4b5563" />
      <group ref={smoke} position={[0.2, 2.85, 1.0]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} userData={{ noDim: true }}>
            <sphereGeometry args={[0.5, 10, 8]} />
            <meshStandardMaterial color="#9ca3af" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </Selectable>
  )
}

// ---------------- Ruang pantau NOC ----------------
const SCREEN_KINDS = ['suhu', 'daya', 'peringatan', 'denah', 'listrik', 'jaringan'] as const

export function Noc() {
  const screens = useMemo(() => SCREEN_KINDS.map((k) => nocScreenTexture(k)), [])
  const acc = useRef(0)
  const frame = useRef(0)
  const draw = () => {
    const s = useStore.getState()
    const b = s.b
    const status = RACKS.map((r) => (b.racks[r.id].status === 'gangguan' ? 'g' : b.racks[r.id].status === 'peringatan' ? 'p' : 'n')).join('')
    const sc = s.scenario
    const d: ScreenData = {
      temp: s.history.map((h) => h.temp),
      power: s.history.map((h) => h.power),
      alerts: b.alerts.map((a) => a.text),
      status,
      powerLines: sc.power === 'normal'
        ? ['Sumber: PLN', 'PLN → UPS → PDU → Rak', 'Generator: siaga']
        : sc.power === 'pln-padam'
          ? ['PLN: PADAM', 'Baterai UPS menanggung beban', `Baterai ${b.batteryPct}%`]
          : ['PLN: PADAM', 'Generator menyala', 'Generator → ATS → UPS → PDU → Rak'],
      netLines: sc.netCut
        ? ['Switch Utama 1: kabel ke baris B putus', 'B1 sampai B3: lewat cadangan', 'B4: TERPUTUS']
        : ['Switch Utama 1: aktif', 'Switch Utama 2: aktif', '8 rak tersambung'],
    }
    screens.forEach((sc2) => sc2.draw(d, frame.current))
  }
  useEffect(() => { draw() }) // gambar ulang saat React merender ulang
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current > (isReduced() ? 4 : 1.5)) { acc.current = 0; frame.current++; draw() }
  })
  return (
    <Selectable id="noc" position={[0, 0, 0]}>
      <HitBox id="noc" size={[3.4, 2.4, 2.2]} position={[-5.2, 1.2, 4.35]} />
      {/* dinding layar */}
      {screens.map((s, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)
        return (
          <group key={i} position={[-6.25 + col * 0.98, 2.2 - row * 0.62, 5.42]}>
            <Box size={[0.94, 0.58, 0.05]} color="#0b0c0e" cast={false} />
            <mesh position={[0, 0, -0.027]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.88, 0.5]} />
              <meshBasicMaterial map={s.texture} toneMapped={false} />
            </mesh>
          </group>
        )
      })}
      {/* meja operator */}
      <Box size={[3.0, 0.05, 0.75]} position={[-5.25, 0.75, 4.75]} color="#d6d3ce" />
      <Box size={[3.0, 0.7, 0.04]} position={[-5.25, 0.38, 5.08]} color="#3b3f46" />
      {[-6.6, -3.9].map((lx) => <Box key={lx} size={[0.05, 0.73, 0.7]} position={[lx, 0.37, 4.75]} color="#3b3f46" />)}
      {/* layar kecil dan papan ketik */}
      {[-6.1, -5.25, -4.4].map((mx) => (
        <group key={mx}>
          <Box size={[0.5, 0.3, 0.03]} position={[mx, 1.0, 4.95]} color="#0b0c0e" />
          <mesh position={[mx, 1.0, 4.933]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.46, 0.26]} />
            <meshBasicMaterial color="#1e3a5f" toneMapped={false} />
          </mesh>
          <Box size={[0.36, 0.02, 0.12]} position={[mx, 0.785, 4.6]} color="#2a2e35" />
        </group>
      ))}
      {/* kursi operator */}
      {[-5.8, -4.7].map((cx) => (
        <group key={cx} position={[cx, 0, 4.1]}>
          <Box size={[0.48, 0.08, 0.46]} position={[0, 0.48, 0]} color="#ff7a1a" />
          <Box size={[0.46, 0.55, 0.06]} position={[0, 0.8, -0.22]} color="#1f2328" />
          <Cyl r={0.03} h={0.42} position={[0, 0.24, 0]} color="#4b5563" />
          <Cyl r={0.25} h={0.04} position={[0, 0.03, 0]} color="#2a2e35" />
        </group>
      ))}
      {/* sekat kaca ruang pantau */}
      <GlassWall from={[-7, 3.15]} to={[-4.25, 3.15]} />
      <GlassWall from={[-3.4, 3.15]} to={[-3.4, 5.5]} />
    </Selectable>
  )
}

function GlassWall({ from, to }: { from: [number, number]; to: [number, number] }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const len = Math.hypot(dx, dz)
  const cx = (from[0] + to[0]) / 2
  const cz = (from[1] + to[1]) / 2
  const rot = Math.atan2(dz, dx)
  return (
    <group position={[cx, 0, cz]} rotation={[0, -rot, 0]}>
      <mesh position={[0, 1.2, 0]} userData={{ noDim: true }}>
        <planeGeometry args={[len, 2.3]} />
        <meshStandardMaterial color="#bcd6ee" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* hanya kusen bawah dan tiang ujung, tanpa balok atas yang memotong layar NOC */}
      <Box size={[len, 0.1, 0.06]} position={[0, 0.05, 0]} color="#9aa3ad" />
      {[-len / 2, len / 2].map((x) => <Box key={x} size={[0.05, 2.35, 0.05]} position={[x, 1.18, 0]} color="#9aa3ad" />)}
    </group>
  )
}

// ---------------- Pintu kartu akses ----------------
export function Door() {
  const sign = useMemo(() => signTexture(['HANYA PETUGAS', 'wajib kartu akses'], { bg: '#b91c1c', fg: '#ffffff', w: 512, h: 160 }), [])
  return (
    <Selectable id="door" position={[2.0, 0, 5.47]}>
      <HitBox id="door" size={[1.9, 2.5, 0.2]} position={[0.3, 1.2, 0]} />
      <Box size={[1.25, 0.08, 0.1]} position={[0, 2.2, 0]} color="#4b5563" />
      <Box size={[0.08, 2.2, 0.1]} position={[-0.62, 1.1, 0]} color="#4b5563" />
      <Box size={[0.08, 2.2, 0.1]} position={[0.62, 1.1, 0]} color="#4b5563" />
      <Box size={[1.12, 2.12, 0.05]} position={[0, 1.08, -0.01]} color="#6b7280" metalness={0.35} />
      <Box size={[0.25, 0.9, 0.02]} position={[-0.25, 1.45, -0.04]} color="#bcd6ee" />
      <Box size={[0.2, 0.04, 0.05]} position={[0.38, 1.05, -0.06]} color="#d1d5db" metalness={0.8} />
      {/* pembaca kartu akses */}
      <group position={[0.85, 1.25, -0.03]}>
        <Box size={[0.12, 0.18, 0.04]} color="#111317" />
        <mesh position={[0, 0.05, -0.022]}>
          <circleGeometry args={[0.02, 12]} />
          <meshBasicMaterial color="#22c55e" toneMapped={false} />
        </mesh>
        <mesh position={[0, -0.03, -0.021]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.08, 0.06]} />
          <meshBasicMaterial color="#ff8a2a" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[0, 2.5, -0.06]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.9, 0.28]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </Selectable>
  )
}

// ---------------- Pemadam gas ----------------
export function FireSuppression() {
  const sign = useMemo(() => signTexture(['PEMADAM GAS', 'aman untuk server'], { bg: '#b91c1c', fg: '#ffffff', w: 384, h: 128 }), [])
  return (
    <Selectable id="fire" position={[0, 0, 0]}>
      <HitBox id="fire" size={[1.6, 3.2, 0.5]} position={[5.75, 1.6, 5.1]} />
      {[5.3, 5.75, 6.2].map((x) => (
        <group key={x} position={[x, 0, 5.1]}>
          <Cyl r={0.17} h={1.4} position={[0, 0.7, 0]} color="#d32f2f" />
          <mesh position={[0, 1.4, 0]} castShadow>
            <sphereGeometry args={[0.17, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#d32f2f" />
          </mesh>
          <Cyl r={0.05} h={0.14} position={[0, 1.6, 0]} color="#c0c4ca" />
          <Cyl r={0.025} h={1.5} position={[0, 2.4, 0]} color="#9aa3ad" seg={8} />
        </group>
      ))}
      <Box size={[1.4, 0.05, 0.05]} position={[5.75, 3.12, 5.1]} color="#9aa3ad" />
      <mesh position={[5.75, 1.75, 5.44]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.8, 0.27]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </Selectable>
  )
}

// ---------------- Detektor asap dan nozel pemadam di langit-langit ----------------

function Detector({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 3.15, z]}>
      <Cyl r={0.09} h={0.05} color="#f8fafc" />
      <mesh position={[0, -0.03, 0]}>
        <sphereGeometry args={[0.018, 8, 6]} />
        <meshBasicMaterial color="#ef4444" toneMapped={false} />
      </mesh>
    </group>
  )
}

export function SmokeDetectors() {
  const [main, ...rest] = SMOKE_POINTS
  return (
    <>
      <Selectable id="smoke" position={[0, 0, 0]}>
        <HitBox id="smoke" size={[0.3, 0.12, 0.3]} position={[main[0], 3.12, main[1]]} />
        <Detector x={main[0]} z={main[1]} />
      </Selectable>
      {/* detektor lain yang sama di seluruh ruangan */}
      {rest.map(([x, z]) => <Detector key={`${x}${z}`} x={x} z={z} />)}
    </>
  )
}

// ---------------- Kamera CCTV ----------------

/** Arah pandang CCTV yang sedang berlaku (dipakai juga oleh lapisan Keamanan). */
export const cctvYaw: Record<string, number> = {}

export function Cctv({ id, pos, yaw }: { id: string; pos: [number, number, number]; yaw: number }) {
  const head = useRef<THREE.Group>(null)
  useFrame((st) => {
    const a = isReduced() ? 0 : Math.sin(st.clock.elapsedTime * 0.35) * 0.45
    cctvYaw[id] = yaw + a
    if (head.current) head.current.rotation.y = yaw + a
  })
  return (
    <Selectable id={id} position={pos}>
      <HitBox id={id} size={[0.7, 0.45, 0.7]} position={[0, -0.05, 0]} />
      <Box size={[0.06, 0.25, 0.06]} position={[0, 0.12, 0]} color="#d1d5db" />
      <group ref={head} rotation={[0, yaw, 0]}>
        <group rotation={[0, 0, 0]}>
          {/* badan kamera lebih besar dengan pelindung atas dan lensa gelap, supaya mudah dikenali */}
          <Box size={[0.2, 0.17, 0.42]} position={[0, -0.03, 0.14]} color="#f1f5f9" rotation={[0.42, 0, 0]} />
          <Box size={[0.26, 0.03, 0.48]} position={[0, 0.07, 0.17]} color="#cbd5e1" rotation={[0.42, 0, 0]} />
          <mesh position={[0, -0.12, 0.34]} rotation={[0.42 + Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 0.04, 16]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>
      </group>
    </Selectable>
  )
}

// ---------------- Jalur kabel di langit-langit ----------------
export const TRAY_Y = 2.45

export function CableTrays() {
  const rungs = useMemo(() => Array.from({ length: 11 }, (_, i) => -2.65 + i * 0.3), [])
  return (
    <Selectable id="tray" position={[0, 0, 0]}>
      <HitBox id="tray" size={[3.7, 0.14, 0.34]} position={[-1.3, TRAY_Y, -1.15]} />
      <HitBox id="tray" size={[3.7, 0.14, 0.34]} position={[-1.3, TRAY_Y, 1.15]} />
      {[-1.15, 1.15].map((z) => (
        <group key={z} position={[0, TRAY_Y, z]}>
          <Box size={[3.3, 0.06, 0.02]} position={[-1.15, 0, -0.15]} color="#facc15" metalness={0.3} cast={false} />
          <Box size={[3.3, 0.06, 0.02]} position={[-1.15, 0, 0.15]} color="#facc15" metalness={0.3} cast={false} />
          {rungs.map((x) => <Box key={x} size={[0.03, 0.02, 0.3]} position={[x, -0.025, 0]} color="#b38f10" cast={false} />)}
          {/* berkas kabel di atas talang */}
          <Box size={[3.2, 0.04, 0.08]} position={[-1.15, 0.0, -0.06]} color="#2f7de1" cast={false} />
          <Box size={[3.2, 0.04, 0.06]} position={[-1.15, 0.0, 0.07]} color="#f2c230" cast={false} />
          {/* gantungan ke langit-langit */}
          {[-2.6, -1.15, 0.3].map((x) => <Box key={x} size={[0.02, 0.75, 0.02]} position={[x, 0.38, 0]} color="#9aa3ad" cast={false} />)}
        </group>
      ))}
      {/* talang penghubung antarbaris di ujung barat */}
      <Box size={[0.3, 0.05, 2.6]} position={[-2.95, TRAY_Y, 0]} color="#facc15" cast={false} />
      {/* kabel turun ke setiap rak */}
      {RACKS.map((r) => {
        const [x, , z] = rackPosition(r)
        return (
          <group key={r.id}>
            <Box size={[0.03, TRAY_Y - 2.05, 0.03]} position={[x - 0.06, (TRAY_Y + 2.05) / 2, z]} color="#2f7de1" cast={false} />
            <Box size={[0.025, TRAY_Y - 2.05, 0.025]} position={[x + 0.06, (TRAY_Y + 2.05) / 2, z]} color="#f2c230" cast={false} />
          </group>
        )
      })}
    </Selectable>
  )
}

// ---------------- Pembanding ukuran manusia ----------------
// Sosok petugas berseragam biru dengan helm putih: dua kaki, dua lengan, kepala, dan papan tinggi 170 cm.
export function Person() {
  const badge = useMemo(() => signTexture(['PEMBANDING', 'UKURAN 170 cm'], { bg: '#ffffff', fg: '#111111', w: 384, h: 160 }), [])
  const limb = (pos: [number, number, number], len: number, r: number, color: string, rot: [number, number, number] = [0, 0, 0]) => (
    <mesh position={pos} rotation={rot} castShadow>
      <capsuleGeometry args={[r, len, 4, 10]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
  return (
    <Selectable id="orang" position={[0.85, 0, 0.0]} rotation={[0, Math.PI / 2, 0]}>
      <HitBox id="orang" size={[0.6, 1.76, 0.4]} position={[0, 0.88, 0]} />
      {/* kaki dan sepatu */}
      {limb([-0.09, 0.44, 0], 0.62, 0.075, '#1f2937')}
      {limb([0.09, 0.44, 0], 0.62, 0.075, '#1f2937')}
      <Box size={[0.13, 0.06, 0.24]} position={[-0.09, 0.03, 0.04]} color="#111111" cast={false} />
      <Box size={[0.13, 0.06, 0.24]} position={[0.09, 0.03, 0.04]} color="#111111" cast={false} />
      {/* badan berseragam */}
      <Box size={[0.38, 0.56, 0.22]} position={[0, 1.1, 0]} color="#1d4ed8" />
      <mesh position={[0, 1.13, 0.112]}>
        <planeGeometry args={[0.3, 0.125]} />
        <meshBasicMaterial map={badge} toneMapped={false} />
      </mesh>
      {/* lengan */}
      {limb([-0.25, 1.06, 0], 0.46, 0.06, '#1d4ed8', [0, 0, 0.08])}
      {limb([0.25, 1.06, 0], 0.46, 0.06, '#1d4ed8', [0, 0, -0.08])}
      {/* kepala dan helm */}
      <mesh position={[0, 1.5, 0]} castShadow>
        <sphereGeometry args={[0.11, 16, 12]} />
        <meshStandardMaterial color="#c68a5e" />
      </mesh>
      <mesh position={[0, 1.57, 0]}>
        <sphereGeometry args={[0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {/* penggaris tinggi 170 cm */}
      <Box size={[0.02, 1.7, 0.02]} position={[0.42, 0.85, 0]} color="#111827" cast={false} />
      <Box size={[0.12, 0.02, 0.02]} position={[0.42, 1.7, 0]} color="#111827" cast={false} />
      <Box size={[0.12, 0.02, 0.02]} position={[0.42, 0.01, 0]} color="#111827" cast={false} />
    </Selectable>
  )
}

/** Titik pilih tambahan: PDU, dua switch utama, dan lorong. */
export function ExtraTargets() {
  return (
    <>
      <Selectable id="pdu"><HitBox id="pdu" size={[0.08, 1.75, 0.08]} position={[-1.5 - 0.24, 1.0, -1.15 - 0.49]} /></Selectable>
      <CoreSwitch id="switch-1" z={-0.565} label="SWITCH UTAMA 1" />
      <CoreSwitch id="switch-2" z={0.565} label="SWITCH UTAMA 2" flip />
      <Selectable id="lorong-dingin">
        <HitBox id="lorong-dingin" size={[2.8, 0.02, 1.15]} position={[-1.15, 0.01, 0]} />
        <AisleFloor z={0} w={1.2} cold />
      </Selectable>
      <Selectable id="lorong-panas-a">
        <HitBox id="lorong-panas-a" size={[2.8, 0.02, 1.2]} position={[-1.15, 0.01, -2.35]} />
        <AisleFloor z={-2.35} w={1.2} />
      </Selectable>
      <Selectable id="lorong-panas-b">
        <HitBox id="lorong-panas-b" size={[2.8, 0.02, 1.2]} position={[-1.15, 0.01, 2.35]} />
        <AisleFloor z={2.35} w={1.2} />
      </Selectable>
    </>
  )
}

/** Lantai lorong: ubin berlubang biru di lorong dingin, ubin polos hangat di lorong panas. */
function AisleFloor({ z, w, cold }: { z: number; w: number; cold?: boolean }) {
  const perf = useMemo(() => (cold ? perforatedTileTexture([2.8 / 0.6, w / 0.6]) : null), [cold, w])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.15, 0.004, z]} receiveShadow userData={{ noRay: true }}>
      <planeGeometry args={[2.8, w]} />
      {perf ? <meshStandardMaterial map={perf} roughness={0.8} /> : <meshStandardMaterial color="#e8dcd2" roughness={0.9} />}
    </mesh>
  )
}

/** Switch utama: kotak biru menonjol di depan rak supaya mudah dikenali. */
function CoreSwitch({ id, z, label, flip }: { id: string; z: number; label: string; flip?: boolean }) {
  const face = useMemo(() => switchFaceTexture(label), [label])
  useEffect(() => () => face.dispose(), [face])
  return (
    <Selectable id={id} position={[-2.2, 1.86, z]} rotation={[0, flip ? Math.PI : 0, 0]}>
      <HitBox id={id} size={[0.58, 0.12, 0.08]} position={[0, 0, 0]} />
      <Box size={[0.54, 0.088, 0.05]} color="#1d4ed8" cast={false} />
      <mesh position={[0, 0, 0.026]}>
        <planeGeometry args={[0.52, 0.08]} />
        <meshBasicMaterial map={face} toneMapped={false} />
      </mesh>
    </Selectable>
  )
}
