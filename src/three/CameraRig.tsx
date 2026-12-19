import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import * as THREE from 'three'
import gsap from 'gsap'
import { useStore, isReduced } from '../state/store.ts'
import { OVERVIEW } from '../data/devices.ts'
import { walkInput, walkState, moveWithCollision, camRuntime } from './walk.ts'

const MIN_D = 2.2
const MAX_D = 26
const EYE = 1.6

export function CameraRig() {
  const controls = useRef<OrbitImpl>(null)
  const { camera, gl } = useThree()
  const fly = useStore((s) => s.fly)
  const zoomReq = useStore((s) => s.zoomNonce)
  const camMode = useStore((s) => s.camMode)
  const tween = useRef<gsap.core.Timeline | null>(null)

  // posisi awal
  useEffect(() => {
    camera.position.set(...OVERVIEW.pos)
    controls.current?.target.set(...OVERVIEW.target)
    controls.current?.update()
  }, [camera])

  // terbang mulus ke perangkat
  useEffect(() => {
    const c = controls.current
    if (!fly || !c) return
    tween.current?.kill()
    const persp = camera as THREE.PerspectiveCamera
    if (persp.fov !== 50) { persp.fov = 50; persp.updateProjectionMatrix() }
    if (fly.instant || isReduced()) {
      camera.position.set(...fly.pos)
      c.target.set(...fly.target)
      c.update()
      return
    }
    const tl = gsap.timeline({ onUpdate: () => c.update() })
    tl.to(camera.position, { x: fly.pos[0], y: fly.pos[1], z: fly.pos[2], duration: 1.1, ease: 'power2.inOut' }, 0)
    tl.to(c.target, { x: fly.target[0], y: fly.target[1], z: fly.target[2], duration: 1.1, ease: 'power2.inOut' }, 0)
    tween.current = tl
    return () => { tl.kill() }
  }, [fly, camera])

  // hentikan animasi kamera kalau pengguna menyeret sendiri
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const stop = () => tween.current?.kill()
    c.addEventListener('start', stop)
    return () => c.removeEventListener('start', stop)
  }, [])

  // tombol zoom + dan -
  useEffect(() => {
    if (!zoomReq) return
    const persp = camera as THREE.PerspectiveCamera
    if (useStore.getState().camMode === 'walk') {
      persp.fov = THREE.MathUtils.clamp(persp.fov + (zoomReq.dir > 0 ? -8 : 8), 30, 80)
      persp.updateProjectionMatrix()
      return
    }
    const c = controls.current
    if (!c) return
    const dir = new THREE.Vector3().subVectors(camera.position, c.target)
    const len = THREE.MathUtils.clamp(dir.length() * (zoomReq.dir > 0 ? 0.75 : 1.33), MIN_D, MAX_D)
    dir.setLength(len)
    const to = c.target.clone().add(dir)
    if (to.y < 0.4) to.y = 0.4
    tween.current?.kill()
    if (isReduced()) { camera.position.copy(to); c.update(); return }
    tween.current = gsap.timeline({ onUpdate: () => c.update() }).to(camera.position, { x: to.x, y: to.y, z: to.z, duration: 0.35, ease: 'power2.out' })
  }, [zoomReq, camera])

  // masuk dan keluar mode jalan
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera
    if (camMode === 'walk') {
      tween.current?.kill()
      walkState.active = true
      persp.fov = 62
      persp.updateProjectionMatrix()
    } else {
      walkState.active = false
      if (persp.fov !== 50) { persp.fov = 50; persp.updateProjectionMatrix() }
    }
  }, [camMode, camera])

  // menoleh dengan menyeret (mouse atau jari)
  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    let lx = 0
    let ly = 0
    let id = -1
    const down = (e: PointerEvent) => {
      if (!walkState.active) return
      dragging = true
      id = e.pointerId
      lx = e.clientX
      ly = e.clientY
    }
    const move = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== id) return
      walkState.yaw -= (e.clientX - lx) * 0.005
      walkState.pitch = THREE.MathUtils.clamp(walkState.pitch - (e.clientY - ly) * 0.004, -0.9, 0.9)
      lx = e.clientX
      ly = e.clientY
    }
    const up = () => { dragging = false }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  const look = useRef(new THREE.Vector3())
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    camera.getWorldDirection(look.current)
    camRuntime.x = camera.position.x
    camRuntime.z = camera.position.z
    camRuntime.yaw = Math.atan2(look.current.x, look.current.z)
    if (!walkState.active) {
      // jaga agar kamera tidak menembus lantai
      const c = controls.current
      if (c) {
        c.target.x = THREE.MathUtils.clamp(c.target.x, -8, 11)
        c.target.z = THREE.MathUtils.clamp(c.target.z, -6.5, 6.5)
        c.target.y = THREE.MathUtils.clamp(c.target.y, 0, 3)
        if (camera.position.y < 0.35) camera.position.y = 0.35
      }
      return
    }
    const fwd = walkInput.forward + -walkInput.joyY
    const side = walkInput.strafe + walkInput.joyX
    walkState.yaw -= walkInput.turn * dt * 1.8
    const speed = 2.0
    const sin = Math.sin(walkState.yaw)
    const cos = Math.cos(walkState.yaw)
    // arah depan = -z yang diputar sebesar yaw
    const dx = (-sin * fwd + cos * side) * speed * dt
    const dz = (-cos * fwd - sin * side) * speed * dt
    if (dx || dz) moveWithCollision(dx, dz)
    camera.position.set(walkState.x, EYE, walkState.z)
    look.current.set(
      walkState.x - sin * Math.cos(walkState.pitch),
      EYE + Math.sin(walkState.pitch),
      walkState.z - cos * Math.cos(walkState.pitch),
    )
    camera.lookAt(look.current)
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={camMode === 'orbit'}
      enableDamping
      dampingFactor={0.12}
      minDistance={MIN_D}
      maxDistance={MAX_D}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI / 2 - 0.08}
      zoomSpeed={0.8}
      rotateSpeed={0.7}
      panSpeed={0.8}
      screenSpacePanning
    />
  )
}
