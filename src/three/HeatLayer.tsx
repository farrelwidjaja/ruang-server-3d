import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store.ts'
import { heatGrid, paintHeat, GRID_W, GRID_H } from '../sim/heat.ts'
import { ROOM } from '../data/racks.ts'

export function HeatLayer() {
  const b = useStore((s) => s.b)
  const sc = useStore((s) => s.scenario)
  const { canvas, ctx, texture } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = GRID_W
    canvas.height = GRID_H
    const ctx = canvas.getContext('2d')!
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.magFilter = THREE.LinearFilter
    return { canvas, ctx, texture }
  }, [])
  useEffect(() => {
    paintHeat(ctx, heatGrid(b, sc), 215)
    texture.needsUpdate = true
  }, [b, sc, ctx, texture])
  useEffect(() => () => texture.dispose(), [texture, canvas])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(ROOM.minX + ROOM.maxX) / 2, 0.015, (ROOM.minZ + ROOM.maxZ) / 2]} userData={{ noDim: true }}>
      <planeGeometry args={[ROOM.maxX - ROOM.minX, ROOM.maxZ - ROOM.minZ]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  )
}
