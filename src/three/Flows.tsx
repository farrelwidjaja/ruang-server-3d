import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { useStore, isReduced } from '../state/store.ts'
import { RACKS, rackPosition } from '../data/racks.ts'
import { DUAL_UPLINK, rackNetwork } from '../sim/model.ts'
import { CCTV_DEF, cctvYaw, SMOKE_POINTS, TRAY_Y } from './Equipment.tsx'

type P = [number, number, number]

const up = new THREE.Vector3(0, 1, 0)

/** Satu jalur aliran: garis tebal dan panah kecil yang bergerak dari sumber ke tujuan. */
export function FlowPath({ points, color, active = true, arrows = 4, speed = 0.6, width = 5, size = 0.09 }: {
  points: P[]; color: string; active?: boolean; arrows?: number; speed?: number; width?: number; size?: number
}) {
  const inst = useRef<THREE.InstancedMesh>(null)
  const { pts, lengths, total } = useMemo(() => {
    const pts = points.map((p) => new THREE.Vector3(...p))
    const lengths: number[] = []
    let total = 0
    for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); lengths.push(l); total += l }
    return { pts, lengths, total }
  }, [points])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), d: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }), [])
  const count = active ? Math.max(1, Math.round(arrows * Math.max(1, total / 3))) : 0
  useFrame((st) => {
    const m = inst.current
    if (!m || !count) return
    const t0 = isReduced() ? 0 : st.clock.elapsedTime * speed
    for (let k = 0; k < count; k++) {
      let dist = (((t0 + k / count) % 1) + 1) % 1 * total
      let i = 0
      while (i < lengths.length - 1 && dist > lengths[i]) { dist -= lengths[i]; i++ }
      const a = pts[i]
      const b = pts[i + 1]
      tmp.d.subVectors(b, a).normalize()
      tmp.p.copy(a).addScaledVector(tmp.d, Math.min(dist, lengths[i]))
      tmp.q.setFromUnitVectors(up, tmp.d)
      tmp.m.compose(tmp.p, tmp.q, tmp.s)
      m.setMatrixAt(k, tmp.m)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <group>
      <Line points={points} color={active ? color : '#8b939e'} lineWidth={active ? width : 3} dashed={!active} dashSize={0.18} gapSize={0.14} transparent opacity={active ? 0.9 : 0.7} />
      {count > 0 && (
        <instancedMesh ref={inst} args={[undefined, undefined, count]} frustumCulled={false}>
          <coneGeometry args={[size, size * 2.4, 10]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  )
}

// ---------------- Lapisan listrik ----------------
const ATS: P = [6.7, 1.3, -2.2]
export const POWER_NODES = {
  pln: [8.2, 1.2, 2.6] as P,
  gen: [8.9, 1.2, -2.4] as P,
  ats: ATS,
  ups: [4.3, 1.0, -4.45] as P,
}

export function PowerLayer() {
  const phase = useStore((s) => s.scenario.power)
  const plnOn = phase === 'normal'
  const genOn = phase === 'generator'
  const feedUps = phase !== 'pln-padam'
  const yellow = '#f5b400'
  const battery = '#22c55e'
  const racks = RACKS.map((r) => {
    const [x] = rackPosition(r)
    const sgn = r.row === 'A' ? -1 : 1
    return [[x, 0.06, sgn * 3.0], [x, 0.06, sgn * 1.85], [x, 0.9, sgn * 1.72]] as P[]
  })
  const downstream = phase === 'pln-padam' ? battery : yellow
  return (
    <group>
      <FlowPath points={[POWER_NODES.pln, [7.6, 1.2, 2.6], [7.6, 1.2, -2.2], ATS]} color={yellow} active={plnOn} />
      <FlowPath points={[POWER_NODES.gen, [7.6, 1.0, -2.4], [7.6, 1.0, -2.25], ATS]} color={yellow} active={genOn} />
      <FlowPath points={[ATS, [6.3, 0.06, -2.2], [6.3, 0.06, -3.9], [4.3, 0.06, -3.9], POWER_NODES.ups]} color={yellow} active={feedUps} />
      <FlowPath points={[[4.3, 0.06, -4.4], [1.0, 0.06, -3.0], [-2.9, 0.06, -3.0]]} color={downstream} arrows={3} />
      <FlowPath points={[[1.0, 0.06, -3.0], [1.0, 0.06, 3.0], [-2.9, 0.06, 3.0]]} color={downstream} arrows={3} />
      {racks.map((pts, i) => <FlowPath key={i} points={pts} color={downstream} arrows={1} width={4} size={0.07} />)}
      {/* tanda silang di jalur PLN saat padam */}
      {!plnOn && <Cross position={[7.6, 1.2, 0.6]} />}
    </group>
  )
}

function Cross({ position }: { position: P }) {
  return (
    <group position={position}>
      {[0.785, -0.785].map((r) => (
        <mesh key={r} rotation={[0, 0, r]}>
          <boxGeometry args={[0.08, 0.7, 0.08]} />
          <meshBasicMaterial color="#dc2626" toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------- Lapisan pendingin ----------------
// Jalur dibuat lurus bersiku dan tidak saling silang: biru = udara dingin masuk, merah = udara panas keluar.
export function CoolingLayer() {
  const sc = useStore((s) => s.scenario)
  const blue = '#1f7ae0'
  const hot = '#e0421b'
  const cracZ: Record<string, number> = { 'ac-1': -3.6, 'ac-2': -1.2, 'ac-3': 1.2 }
  const active = (id: string) => (id === 'ac-3' ? sc.standbyOn : id !== sc.failedCrac)
  const anyOn = Object.keys(cracZ).some(active)
  return (
    <group>
      {/* dari tiap AC lewat bawah lantai ke satu saluran utama menuju lorong dingin */}
      {Object.entries(cracZ).map(([id, z]) => (
        <FlowPath key={id} points={[[-6.0, 0.18, z], [-4.8, 0.18, z], [-4.8, 0.18, 0]]} color={blue} active={active(id)} arrows={2} speed={0.35} width={7} size={0.13} />
      ))}
      <FlowPath points={[[-4.8, 0.18, 0], [0.4, 0.18, 0]]} color={blue} active={anyOn} arrows={4} speed={0.35} width={9} size={0.16} />
      {RACKS.map((r) => {
        const [x, , z] = rackPosition(r)
        const s = Math.sign(z)
        return (
          <group key={r.id}>
            {/* naik dari lantai berlubang lalu masuk ke depan rak */}
            <FlowPath points={[[x, 0.2, s * 0.12], [x, 1.0, s * 0.12], [x, 1.0, s * 0.56]]} color={blue} arrows={1} speed={0.5} width={6} size={0.11} />
            {/* keluar dari belakang rak lalu naik ke atas lorong panas */}
            <FlowPath points={[[x, 1.0, s * 1.72], [x, 1.0, s * 2.25], [x, 2.6, s * 2.25]]} color={hot} arrows={1} speed={0.5} width={6} size={0.11} />
          </group>
        )
      })}
      {/* udara panas kembali di bawah langit-langit ke atas AC */}
      <FlowPath points={[[0.3, 2.85, -2.3], [-5.6, 2.85, -2.3], [-5.6, 2.85, -3.6], [-6.1, 2.35, -3.6]]} color={hot} arrows={3} speed={0.3} width={8} size={0.14} />
      <FlowPath points={[[0.3, 2.85, 2.3], [-5.6, 2.85, 2.3], [-5.6, 2.85, 0.2], [-6.1, 2.35, 0.2]]} color={hot} arrows={3} speed={0.3} width={8} size={0.14} />
      {sc.failedCrac && <Cross position={[-5.6, 1.2, cracZ[sc.failedCrac]]} />}
    </group>
  )
}

// ---------------- Lapisan jaringan ----------------
const CORE = { 1: [-2.2, -1.15], 2: [-2.2, 1.15] } as const

function uplink(rx: number, rz: number, core: 1 | 2, lift: number): P[] {
  const [cx, cz] = CORE[core]
  const y = TRAY_Y + lift
  const pts: P[] = [[rx, 2.06, rz], [rx, y, rz]]
  if (Math.sign(rz) === Math.sign(cz)) {
    pts.push([cx, y, cz])
  } else {
    pts.push([-2.95, y, rz], [-2.95, y, cz], [cx, y, cz])
  }
  pts.push([cx, 2.06, cz])
  return pts
}

export function NetworkLayer() {
  const sc = useStore((s) => s.scenario)
  return (
    <group>
      {RACKS.filter((r) => r.id !== 'rak-a1').map((r) => {
        const [x, , z] = rackPosition(r)
        const net = rackNetwork(r, sc)
        const cut1 = sc.netCut && r.row === 'B'
        return (
          <group key={r.id}>
            <FlowPath points={uplink(x, z + 0.06, 1, 0.22)} color={cut1 ? '#dc2626' : '#eab308'} active={!cut1} arrows={2} speed={0.4} width={7} size={0.1} />
            {DUAL_UPLINK[r.id] && r.id !== 'rak-b1' && (
              <FlowPath points={uplink(x, z - 0.06, 2, 0.4)} color="#0891b2" arrows={2} speed={0.4} width={7} size={0.1} />
            )}
            {net === 'putus' && <Cross position={[x, 2.4, z]} />}
          </group>
        )
      })}
      {/* sambungan antar-switch utama */}
      <FlowPath points={[[-2.2, 2.06, -1.15], [-2.2, TRAY_Y + 0.55, -1.15], [-2.95, TRAY_Y + 0.55, -1.15], [-2.95, TRAY_Y + 0.55, 1.15], [-2.2, TRAY_Y + 0.55, 1.15], [-2.2, 2.06, 1.15]]} color="#7c3aed" arrows={2} speed={0.4} width={7} size={0.1} />
      {sc.netCut && <Cross position={[-2.95, TRAY_Y + 0.3, 0.0]} />}
    </group>
  )
}

// ---------------- Lapisan keamanan ----------------
export function SecurityLayer() {
  const cones = useRef<Array<THREE.Group | null>>([])
  useFrame(() => {
    CCTV_DEF.forEach((c, i) => {
      const g = cones.current[i]
      if (g) g.rotation.y = cctvYaw[c.id] ?? c.yaw
    })
  })
  return (
    <group>
      {CCTV_DEF.map((c, i) => (
        <group key={c.id} position={c.pos} ref={(g) => { cones.current[i] = g }}>
          {/* kerucut pandangan dimulai tepat di lensa kamera */}
          <group rotation={[0.42, 0, 0]}>
            <mesh position={[0, 0, 1.8]} rotation={[-Math.PI / 2, 0, 0]} userData={{ noDim: true }}>
              <coneGeometry args={[1.2, 3.6, 32, 1, true]} />
              <meshBasicMaterial color="#ff8a2a" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        </group>
      ))}
      {SMOKE_POINTS.map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 3.1, z]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.24, 24]} />
          <meshBasicMaterial color="#ff8a2a" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[2.85, 1.25, 5.38]}>
        <ringGeometry args={[0.16, 0.22, 24]} />
        <meshBasicMaterial color="#ff8a2a" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[5.75, 0.02, 5.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.95, 1.05, 40]} />
        <meshBasicMaterial color="#ff8a2a" toneMapped={false} />
      </mesh>
    </group>
  )
}
