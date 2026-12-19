import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RACK_D, RACK_H, RACK_W, rackPosition, MISSION_SERVER_DOWN, type RackDef } from '../data/racks.ts'
import { rackUnits, rackNetwork } from '../sim/model.ts'
import { useStore, isReduced } from '../state/store.ts'
import { rackFrontFace, rackRearFace, pduTexture, signTexture } from './textures.ts'
import { Selectable } from './Selectable.tsx'
import { Box, HitBox } from './parts.tsx'

const FRAME = '#1e2228'
const SIDE = '#2a2f36'

export function Rack({ rack }: { rack: RackDef }) {
  const [x, , z] = rackPosition(rack)
  const rotY = rack.row === 'A' ? 0 : Math.PI
  const getUnits = () => rackUnits(rack, useStore.getState().scenario)
  const front = useMemo(() => rackFrontFace(rack, getUnits), [rack.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const rear = useMemo(() => rackRearFace(rack, getUnits), [rack.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const pdu = useMemo(() => pduTexture(), [])
  const plate = useMemo(() => signTexture([rack.name.replace('Rak ', '')], { bg: '#111317', fg: '#ff8a2a', w: 256, h: 96 }), [rack.name])
  const scenario = useStore((s) => s.scenario)
  const status = useStore((s) => s.b.racks[rack.id]?.status ?? 'normal')
  const frame = useRef(0)
  const acc = useRef(0)

  const redraw = () => {
    const sc = useStore.getState().scenario
    const down = new Set<string>()
    for (const u of rackUnits(rack, sc)) if (sc.serverDown && rack.id === MISSION_SERVER_DOWN.rack && u.name === MISSION_SERVER_DOWN.unitName) down.add(u.id)
    front.draw(frame.current, down, rackNetwork(rack, sc) === 'putus')
  }
  useEffect(() => { redraw(); rear.draw(0, new Set(), false) }, [scenario]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { front.texture.dispose(); rear.texture.dispose(); pdu.dispose(); plate.dispose() }, [front, rear, pdu, plate])

  useFrame((_, dt) => {
    if (isReduced()) return
    acc.current += dt
    if (acc.current > 0.8) {
      acc.current = 0
      frame.current++
      redraw()
    }
  })

  const beacon = status === 'gangguan' ? '#ff3b3b' : status === 'peringatan' ? '#ffb020' : '#2fd36b'
  const fz = RACK_D / 2
  return (
    <Selectable id={rack.id} position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <HitBox id={rack.id} size={[RACK_W + 0.02, RACK_H + 0.1, RACK_D + 0.02]} position={[0, RACK_H / 2 + 0.03, 0]} />
      {/* alas dan atap */}
      <Box size={[RACK_W, 0.06, RACK_D]} position={[0, 0.03, 0]} color="#15181c" />
      <Box size={[RACK_W, 0.05, RACK_D]} position={[0, RACK_H + 0.035, 0]} color={FRAME} />
      {/* dinding samping */}
      <Box size={[0.025, RACK_H, RACK_D]} position={[-RACK_W / 2 + 0.0125, RACK_H / 2 + 0.03, 0]} color={SIDE} />
      <Box size={[0.025, RACK_H, RACK_D]} position={[RACK_W / 2 - 0.0125, RACK_H / 2 + 0.03, 0]} color={SIDE} />
      {/* bingkai pintu depan dengan aksen oranye tipis di atas */}
      <Box size={[RACK_W, 0.05, 0.03]} position={[0, RACK_H - 0.0, fz]} color="#ff7a1a" emissive="#ff7a1a" emissiveIntensity={0.25} />
      <Box size={[0.035, RACK_H, 0.03]} position={[-RACK_W / 2 + 0.017, RACK_H / 2 + 0.03, fz]} color={FRAME} />
      <Box size={[0.035, RACK_H, 0.03]} position={[RACK_W / 2 - 0.017, RACK_H / 2 + 0.03, fz]} color={FRAME} />
      {/* wajah depan: unit-unit bertumpuk */}
      <mesh position={[0, 0.06 + 1.87 / 2, fz - 0.03]}>
        <planeGeometry args={[RACK_W - 0.05, 1.87]} />
        <meshStandardMaterial map={front.texture} emissiveMap={front.texture} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.7} />
      </mesh>
      {/* pintu kaca berlubang halus */}
      <mesh position={[0, RACK_H / 2 + 0.03, fz + 0.005]} userData={{ noDim: true }}>
        <planeGeometry args={[RACK_W - 0.06, RACK_H - 0.08]} />
        <meshStandardMaterial color="#9fb3c8" transparent opacity={0.1} roughness={0.1} metalness={0.4} depthWrite={false} />
      </mesh>
      {/* papan nama rak di atas pintu */}
      <mesh position={[0, RACK_H - 0.09, fz + 0.012]}>
        <planeGeometry args={[0.3, 0.11]} />
        <meshBasicMaterial map={plate} toneMapped={false} />
      </mesh>
      {/* lampu status di atap */}
      <mesh position={[RACK_W / 2 - 0.08, RACK_H + 0.08, fz - 0.08]} userData={{ noDim: true }}>
        <sphereGeometry args={[0.035, 12, 8]} />
        <meshStandardMaterial color={beacon} emissive={beacon} emissiveIntensity={1.4} />
      </mesh>
      {/* wajah belakang */}
      <mesh position={[0, 0.06 + 1.87 / 2, -fz + 0.03]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[RACK_W - 0.05, 1.87]} />
        <meshStandardMaterial map={rear.texture} emissiveMap={rear.texture} emissive="#ffffff" emissiveIntensity={0.35} roughness={0.8} />
      </mesh>
      {/* dua PDU vertikal di belakang (PDU rak A2 menjadi contoh yang bisa dipilih) */}
      <group name={rack.id === 'rak-a2' ? 'pdu' : undefined}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (RACK_W / 2 - 0.07), 1.0, -fz - 0.012]} rotation={[0, Math.PI, 0]}>
          <boxGeometry args={[0.05, 1.7, 0.04]} />
          <meshStandardMaterial attach="material-0" color="#1f2328" />
          <meshStandardMaterial attach="material-1" color="#1f2328" />
          <meshStandardMaterial attach="material-2" color="#1f2328" />
          <meshStandardMaterial attach="material-3" color="#1f2328" />
          <meshStandardMaterial attach="material-4" map={pdu} />
          <meshStandardMaterial attach="material-5" map={pdu} />
        </mesh>
      ))}
      </group>
    </Selectable>
  )
}

