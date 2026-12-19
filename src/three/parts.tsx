import { Outlines } from '@react-three/drei'
import { useStore } from '../state/store.ts'

/** Kotak tak terlihat yang membungkus perangkat: tempat garis tepi oranye saat dipilih. */
export function HitBox({ id, size, position = [0, 0, 0] }: { id: string; size: [number, number, number]; position?: [number, number, number] }) {
  const on = useStore((s) => s.selected === id || s.highlight === id)
  return (
    <mesh position={position} userData={{ noDim: true, hitFor: id }}>
      <boxGeometry args={size} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} />
      {on && <Outlines thickness={4} screenspace color="#ff7a1a" />}
    </mesh>
  )
}

export function Box({ size, position, color, rotation, metalness = 0.15, roughness = 0.6, emissive, emissiveIntensity, cast = true }: {
  size: [number, number, number]; position?: [number, number, number]; rotation?: [number, number, number]; color: string
  metalness?: number; roughness?: number; emissive?: string; emissiveIntensity?: number; cast?: boolean
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
    </mesh>
  )
}

export function Cyl({ r, h, position, color, rotation, seg = 24, rTop }: {
  r: number; h: number; position?: [number, number, number]; color: string; rotation?: [number, number, number]; seg?: number; rTop?: number
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[rTop ?? r, r, h, seg]} />
      <meshStandardMaterial color={color} metalness={0.2} roughness={0.5} />
    </mesh>
  )
}
