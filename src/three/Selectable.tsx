import { useEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Outlines } from '@react-three/drei'
import { useStore } from '../state/store.ts'

const GRAY = new THREE.Color('#8a9099')

/** Membungkus satu perangkat: bisa diklik, dan meredup sedikit saat perangkat lain sedang dipilih. */
export function Selectable({ id, children, position, rotation }: { id: string; children: ReactNode; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null)
  const focus = useStore((s) => s.selected ?? s.highlight)
  const dim = focus !== null && focus !== id

  useEffect(() => {
    const g = ref.current
    if (!g) return
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (!m || !(o as THREE.Mesh).isMesh || !m.color || o.userData.noDim) return
      if (!m.userData.orig) m.userData.orig = m.color.clone()
      m.color.copy(m.userData.orig as THREE.Color)
      if (dim) m.color.lerp(GRAY, 0.38).multiplyScalar(0.8)
    })
  }, [dim])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6) return // itu seretan kamera, bukan klik
    if (useStore.getState().tour.active) return
    const st = useStore.getState()
    st.select(id, { fly: st.camMode !== 'walk' })
  }
  return (
    <group
      ref={ref}
      position={position}
      rotation={rotation}
      name={id}
      onClick={onClick}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}
    >
      {children}
    </group>
  )
}

/** Garis tepi oranye pada badan perangkat yang sedang dipilih atau disorot tur. */
export function Highlight({ id, thickness = 3 }: { id: string; thickness?: number }) {
  const on = useStore((s) => s.selected === id || s.highlight === id)
  if (!on) return null
  return <Outlines thickness={thickness} screenspace color="#ff7a1a" />
}
