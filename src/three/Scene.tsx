import { useEffect } from 'react'
import { Canvas, type GLProps } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../state/store.ts'
import { activeRacks, rackPosition } from '../data/racks.ts'
import { setExtraRackColliders } from './walk.ts'
import { Room, Lights } from './Room.tsx'
import { Rack } from './Rack.tsx'
import { Crac, Ups, Batteries, Ats, Gardu, Generator, Noc, Door, FireSuppression, SmokeDetectors, Cctv, CCTV_DEF, CableTrays, Person, ExtraTargets } from './Equipment.tsx'
import { PowerLayer, CoolingLayer, NetworkLayer, SecurityLayer } from './Flows.tsx'
import { HeatLayer } from './HeatLayer.tsx'
import { CameraRig } from './CameraRig.tsx'
import { LabelTracker } from './LabelTracker.tsx'
import { TEST_3D } from '../lib/testMode.ts'
import { SoftRenderer, setOwnerResolver } from './softRenderer.ts'
import { DEVICE_MAP } from '../data/devices.ts'

if (TEST_3D) {
  setOwnerResolver((o) => {
    let p: THREE.Object3D | null = o
    while (p) { if (p.name && DEVICE_MAP[p.name]) return p.name; p = p.parent }
    return null
  })
}
const softGl = (d: { canvas?: unknown }) => {
  const r = new SoftRenderer(d.canvas as HTMLCanvasElement)
  ;(window as unknown as { __soft: SoftRenderer }).__soft = r
  return r as unknown as THREE.WebGLRenderer
}
const glProps: GLProps = TEST_3D ? (softGl as unknown as GLProps) : { antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }

export function Scene() {
  const quality = useStore((s) => s.quality)
  const autoLevel = useStore((s) => s.autoLevel)
  const layer = useStore((s) => s.layer)
  const level = quality === 'auto' ? autoLevel : quality
  const dpr: [number, number] = level === 'rendah' ? [0.75, 1] : level === 'sedang' ? [1, 1.5] : [1, 2]
  const shadows = level === 'tinggi'
  return (
    <Canvas
      className="scene-canvas"
      dpr={dpr}
      shadows={shadows ? 'percentage' : false}
      gl={glProps}
      camera={{ fov: 50, near: 0.1, far: 120, position: [8.5, 11.5, 12.5] }}
      onPointerMissed={(e) => { if (e.type === 'click' && !useStore.getState().tour.active && useStore.getState().camMode === 'orbit') useStore.getState().select(null, { fly: false }) }}
      aria-hidden="true"
    >
      <color attach="background" args={['#cfd6dd']} />
      <fog attach="fog" args={['#cfd6dd', 40, 90]} />
      {quality === 'auto' && (
        <PerformanceMonitor
          onDecline={() => useStore.getState().setAutoLevel('rendah')}
          onIncline={() => useStore.getState().setAutoLevel('sedang')}
          flipflops={3}
          onFallback={() => useStore.getState().setAutoLevel('rendah')}
        />
      )}
      <Lights shadows={shadows} />
      <Room />
      <Racks />
      <Crac id="ac-1" z={-3.6} label="AC RUANGAN 1" />
      <Crac id="ac-2" z={-1.2} label="AC RUANGAN 2" />
      <Crac id="ac-3" z={1.2} label="AC CADANGAN" />
      <Ups />
      <Batteries />
      <Ats />
      <Gardu />
      <Generator />
      <Noc />
      <Door />
      <FireSuppression />
      <SmokeDetectors />
      {CCTV_DEF.map((c) => <Cctv key={c.id} {...c} />)}
      <CableTrays />
      <Person />
      <ExtraTargets />
      <group name="__layers">
      {layer === 'power' && <PowerLayer />}
      {layer === 'cooling' && <CoolingLayer />}
      {layer === 'network' && <NetworkLayer />}
      {layer === 'security' && <SecurityLayer />}
      {layer === 'heat' && <HeatLayer />}
      </group>
      <CameraRig />
      <LabelTracker />
    </Canvas>
  )
}

/** Rak awal ditambah rak yang dipasang lewat sandbox. */
function Racks() {
  const extra = useStore((s) => s.scenario.extraRacks)
  const racks = activeRacks({ extraRacks: extra })
  useEffect(() => { setExtraRackColliders(racks.slice(8).map((r) => rackPosition(r))) }, [extra]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{racks.map((r) => <Rack key={r.id} rack={r} />)}</>
}
