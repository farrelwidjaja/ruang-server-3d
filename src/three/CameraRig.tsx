import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import * as THREE from 'three'
import gsap from 'gsap'
import { useStore, isReduced } from '../state/store.ts'
import { OVERVIEW } from '../data/devices.ts'
import { walkInput, walkState, moveWithCollision, camRuntime } from './walk.ts'
import { computeFrame, viewOffsetFor, type Rect } from './framing.ts'

/** Seluruh ruangan ditambah generator dan gardu PLN di luar. */
const OVERVIEW_BOX = new THREE.Box3(new THREE.Vector3(-7.2, 0, -5.6), new THREE.Vector3(10.5, 2.6, 5.6))

/** Bagian kanvas yang tidak tertutup panel, kartu tur, atau tombol. */
export function freeRect(W: number, H: number): Rect {
  const st = useStore.getState()
  const stage = document.querySelector('.stage')
  const top = stage ? stage.getBoundingClientRect().top : 0
  const mobile = window.innerWidth < 720
  let x0 = 0
  let y0 = 0
  let x1 = W
  let y1 = mobile ? H : H - 72
  const panelOpen = st.panel !== 'none' && !st.tour.active
  if (panelOpen) {
    if (mobile) y1 = Math.min(y1, window.innerHeight * 0.44 - top - 6)
    else {
      const pw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-w')) || 420
      x1 = Math.min(x1, W - pw)
    }
  }
  const tour = document.querySelector('.tour-card')
  if (tour) y1 = Math.min(y1, tour.getBoundingClientRect().top - top - 8)
  if (mobile) {
    for (const sel of ['.viewctl', '.back-mission', '.map-open']) {
      const el = document.querySelector(sel)
      if (el) y0 = Math.max(y0, el.getBoundingClientRect().bottom - top + 6)
    }
    const mini = document.querySelector('.minimap')
    if (mini) y0 = Math.max(y0, mini.getBoundingClientRect().bottom - top + 6)
    if (st.layer !== 'none' && !panelOpen && !tour) {
      const lb = document.querySelector('.layerbar')
      if (lb) y1 = Math.min(y1, lb.getBoundingClientRect().top - top - 6)
    }
  }
  // jangan sampai terlalu sempit
  if (y1 - y0 < 140) { y0 = Math.max(0, y1 - 140) }
  if (x1 - x0 < 160) x0 = Math.max(0, x1 - 160)
  return { x0, y0, x1, y1 }
}

/**
 * Bagian area bebas yang diisi satu perangkat saat disorot. Dulu 0,62: kamera terlalu dekat, sehingga latar
 * hanya berisi permukaan besar di belakang subjek (dinding, sisi lemari, benda transparan) dan ruangan terasa kosong.
 * Dengan 0,56 kamera mundur sedikit: subjek tetap jelas, perangkat tetangga dan lantai ruangan ikut terlihat.
 */
const CLOSE_FILL = 0.56
const MIN_D = 1.6
const MAX_D = 60
const EYE = 1.6

export function CameraRig() {
  const controls = useRef<OrbitImpl>(null)
  const { camera, gl } = useThree()
  const fly = useStore((s) => s.fly)
  const zoomReq = useStore((s) => s.zoomNonce)
  const camMode = useStore((s) => s.camMode)
  const tween = useRef<gsap.core.Timeline | null>(null)
  const focusReq = useStore((s) => s.focus)
  const panelOpen = useStore((s) => s.panel !== 'none' && !s.tour.active)
  const tourActive = useStore((s) => s.tour.active)
  const tourStep = useStore((s) => s.tour.step)
  const mapOpen = useStore((s) => s.mapOpen)
  const layerOn = useStore((s) => s.layer !== 'none')
  const size = useThree((s) => s.size)
  const scene = useThree((s) => s.scene)
  const offset = useRef({ x: 0, y: 0 })

  const applyOffset = () => {
    const persp = camera as THREE.PerspectiveCamera
    const { width, height } = size
    if (Math.abs(offset.current.x) < 0.5 && Math.abs(offset.current.y) < 0.5) persp.clearViewOffset()
    else persp.setViewOffset(width, height, offset.current.x, offset.current.y, width, height)
    persp.updateProjectionMatrix()
  }
  const offsetTween = useRef<gsap.core.Tween | null>(null)
  const moveOffset = (to: { x: number; y: number }, instant: boolean) => {
    offsetTween.current?.kill()
    if (instant) { offset.current = { ...to }; applyOffset(); return }
    offsetTween.current = gsap.to(offset.current, { x: to.x, y: to.y, duration: 1.1, ease: 'power2.inOut', onUpdate: applyOffset })
  }

  // tata letak berubah (panel, kartu tur, ukuran layar): geser pusat pandang ke area yang masih terbuka
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (walkState.active) return
      moveOffset(viewOffsetFor(size.width, size.height, freeRect(size.width, size.height)), isReduced())
    }, 90)
    return () => clearTimeout(t)
  }, [size.width, size.height, panelOpen, tourActive, tourStep, mapOpen, layerOn]) // eslint-disable-line react-hooks/exhaustive-deps

  // sorot perangkat: hitung sudut yang tidak terhalang, lalu terbang ke sana
  useEffect(() => {
    if (!focusReq) return
    const t = window.setTimeout(() => {
      const c = controls.current
      if (!c) return
      const persp = camera as THREE.PerspectiveCamera
      if (persp.fov !== 50) { persp.fov = 50; persp.updateProjectionMatrix() }
      const { width: W, height: H } = size
      const free = freeRect(W, H)
      const overview = !focusReq.ids
      const res = computeFrame({
        scene, fov: 50, W, H, free,
        ids: focusReq.ids ?? [],
        box: overview ? OVERVIEW_BOX : undefined,
        prefer: overview ? OVERVIEW : focusReq.prefer,
        fill: overview ? 0.94 : focusReq.ids!.length > 1 ? 0.8 : CLOSE_FILL,
        avoid: !overview,
      })
      const pos = res?.pos ?? OVERVIEW.pos
      const target = res?.target ?? OVERVIEW.target
      useStore.getState().setFaded(res?.fade ?? [])
      const instant = !!focusReq.instant || isReduced()
      moveOffset(viewOffsetFor(W, H, free), instant)
      tween.current?.kill()
      if (instant) {
        camera.position.set(...pos)
        c.target.set(...target)
        c.update()
        return
      }
      const tl = gsap.timeline({ onUpdate: () => c.update() })
      tl.to(camera.position, { x: pos[0], y: pos[1], z: pos[2], duration: 1.1, ease: 'power2.inOut' }, 0)
      tl.to(c.target, { x: target[0], y: target[1], z: target[2], duration: 1.1, ease: 'power2.inOut' }, 0)
      tween.current = tl
    }, 90)
    return () => clearTimeout(t)
  }, [focusReq]) // eslint-disable-line react-hooks/exhaustive-deps

  // posisi awal
  useEffect(() => {
    camera.position.set(...OVERVIEW.pos)
    controls.current?.target.set(...OVERVIEW.target)
    controls.current?.update()
    useStore.getState().focusOn(null, { instant: true })
    // ukuran kanvas dan tata letak tombol baru pasti tetap sesudah pemuatan selesai, jadi
    // seluruh ruangan dibingkai ulang sekali, asalkan pengguna belum menggeser atau memilih apa pun
    let moved = false
    const c = controls.current
    const mark = () => { moved = true }
    c?.addEventListener('start', mark)
    const t = window.setTimeout(() => {
      const st = useStore.getState()
      if (!moved && !st.selected && !st.tour.active && !st.activeMission && !st.focus?.ids && st.camMode === 'orbit') {
        st.focusOn(null, { instant: true })
      }
    }, 900)
    return () => { clearTimeout(t); c?.removeEventListener('start', mark) }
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
      useStore.getState().setFaded([])
      offsetTween.current?.kill()
      offset.current = { x: 0, y: 0 }
      applyOffset()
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
        c.target.y = THREE.MathUtils.clamp(c.target.y, 0, 3.4)
        if (camera.position.y < 0.35) camera.position.y = 0.35
      }
      return
    }
    const fwd = THREE.MathUtils.clamp(walkInput.forward + walkInput.padF + -walkInput.joyY, -1, 1)
    const side = THREE.MathUtils.clamp(walkInput.strafe + walkInput.joyX, -1, 1)
    walkState.yaw -= THREE.MathUtils.clamp(walkInput.turn + walkInput.padT, -1, 1) * dt * 1.9
    const speed = 2.6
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
