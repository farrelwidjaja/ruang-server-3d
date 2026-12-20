import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM } from '../data/racks.ts'
import { floorTileTexture, floorTextTexture } from './textures.ts'
import { Box } from './parts.tsx'

const W = ROOM.maxX - ROOM.minX
const D = ROOM.maxZ - ROOM.minZ
const H = ROOM.height
const WALL = '#e2e6ea'
const TRIM = '#7c8794'

/** Dinding: padat bila dilihat dari dalam ruangan, tembus pandang tipis bila kamera berada di luarnya. */
function WallPlane({ w, h, position, rotation }: { w: number; h: number; position: [number, number, number]; rotation: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null)
  const normal = useMemo(() => new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...rotation)), [rotation])
  const p = useMemo(() => new THREE.Vector3(...position), [position])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const ghost = useRef(false)
  useFrame(({ camera }) => {
    const m = ref.current?.material as THREE.MeshStandardMaterial | undefined
    if (!m) return
    const outside = tmp.copy(camera.position).sub(p).dot(normal) < 0
    if (outside === ghost.current) return
    ghost.current = outside
    m.transparent = outside
    m.opacity = outside ? 0.2 : 1
    m.depthWrite = !outside
    m.side = outside ? THREE.DoubleSide : THREE.FrontSide
    m.needsUpdate = true
  })
  return (
    <mesh ref={ref} position={position} rotation={rotation} receiveShadow userData={{ wall: true }}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={WALL} roughness={0.9} side={THREE.FrontSide} />
    </mesh>
  )
}

function FloorText({ tex, z }: { tex: THREE.Texture; z: number }) {
  const ref = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    const g = ref.current
    if (!g) return
    // tampak hampir lurus dari atas: tulisan lantai digambar paling atas supaya panah lapisan pendingin
    // dan detektor asap di langit-langit tidak menutupinya
    const top = camera.matrixWorld.elements[9] > 0.94
    const m = mesh.current
    if (m && (m.renderOrder === 5) !== top) {
      m.renderOrder = top ? 5 : 0
      const mat = m.material as THREE.MeshBasicMaterial
      mat.depthTest = !top
      mat.needsUpdate = true
    }
    // tulisan lantai selalu tegak di layar: arah "atas" layar diproyeksikan ke lantai, lalu tulisan
    // diputar 180° bila atasnya berlawanan. Berlaku untuk sudut miring maupun tampak atas.
    const e = camera.matrixWorld.elements
    let upZ = e[6] // sumbu atas kamera, komponen z
    if (Math.abs(upZ) < 0.05) upZ = -e[10] // kamera hampir mendatar: pakai arah pandang
    const want = upZ > 0 ? Math.PI : 0
    if (g.rotation.y !== want) g.rotation.y = want
  })
  return (
    <group ref={ref} position={[-1.15, 0.008, z]}>
      <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} userData={{ noRay: true }}>
        <planeGeometry args={[2.5, 0.39]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function Room() {
  const floor = useMemo(() => floorTileTexture([W / 0.6, D / 0.6]), [])
  const coldText = useMemo(() => floorTextTexture('LORONG DINGIN', 'udara dingin masuk ke depan rak', 'cold'), [])
  const hotText = useMemo(() => floorTextTexture('LORONG PANAS', 'udara panas keluar dari belakang rak', 'hot'), [])

  // dinding timur punya jendela kaca supaya generator di luar terlihat
  const winZ0 = -4.4
  const winZ1 = -0.4
  const winY0 = 0.8
  const winY1 = 2.5
  return (
    <group>
      {/* lantai luar gedung */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3, -0.02, 0]} receiveShadow userData={{ noRay: true }}>
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color="#b9c3b4" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.4, -0.01, -0.4]} receiveShadow userData={{ noRay: true }}>
        <planeGeometry args={[4.4, 8.4]} />
        <meshStandardMaterial color="#cfd2d6" roughness={0.95} />
      </mesh>
      {/* lantai ruangan: ubin terang 60 cm */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(ROOM.minX + ROOM.maxX) / 2, 0, 0]} receiveShadow userData={{ noRay: true }}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={floor} roughness={0.85} />
      </mesh>
      {/* tulisan besar di lantai lorong: berputar menghadap kamera supaya selalu terbaca, tidak terbalik */}
      <FloorText tex={coldText} z={0} />
      {[-2.7, 2.7].map((z) => <FloorText key={z} tex={hotText} z={z} />)}
      {/* panah arah di lantai menuju lorong */}
      {[0.6, 1.3].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[x + 0.6, 0.006, 0]}>
          <circleGeometry args={[0.16, 3]} />
          <meshBasicMaterial color="#1d5fae" toneMapped={false} />
        </mesh>
      ))}

      {/* dinding: satu sisi saja, jadi dinding yang membelakangi kamera otomatis tidak menghalangi */}
      <WallPlane w={W} h={H} position={[(ROOM.minX + ROOM.maxX) / 2, H / 2, ROOM.minZ]} rotation={[0, 0, 0]} />
      <WallPlane w={W} h={H} position={[(ROOM.minX + ROOM.maxX) / 2, H / 2, ROOM.maxZ]} rotation={[0, Math.PI, 0]} />
      <WallPlane w={D} h={H} position={[ROOM.minX, H / 2, 0]} rotation={[0, Math.PI / 2, 0]} />
      {/* dinding timur berjendela */}
      <WallPlane w={winZ0 - ROOM.minZ} h={H} position={[ROOM.maxX, H / 2, (ROOM.minZ + winZ0) / 2]} rotation={[0, -Math.PI / 2, 0]} />
      <WallPlane w={ROOM.maxZ - winZ1} h={H} position={[ROOM.maxX, H / 2, (ROOM.maxZ + winZ1) / 2]} rotation={[0, -Math.PI / 2, 0]} />
      <WallPlane w={winZ1 - winZ0} h={winY0} position={[ROOM.maxX, winY0 / 2, (winZ0 + winZ1) / 2]} rotation={[0, -Math.PI / 2, 0]} />
      <WallPlane w={winZ1 - winZ0} h={H - winY1} position={[ROOM.maxX, (H + winY1) / 2, (winZ0 + winZ1) / 2]} rotation={[0, -Math.PI / 2, 0]} />
      <mesh position={[ROOM.maxX, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2]} rotation={[0, -Math.PI / 2, 0]} userData={{ noDim: true }}>
        <planeGeometry args={[winZ1 - winZ0, winY1 - winY0]} />
        <meshStandardMaterial color="#cfe3f5" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Box size={[0.08, 0.06, winZ1 - winZ0]} position={[ROOM.maxX, winY0, (winZ0 + winZ1) / 2]} color="#9aa3ad" cast={false} />
      <Box size={[0.08, 0.06, winZ1 - winZ0]} position={[ROOM.maxX, winY1, (winZ0 + winZ1) / 2]} color="#9aa3ad" cast={false} />
      {/* plin di kaki dinding dan bingkai di puncak dinding: garis tepi ruangan tetap terlihat dari sudut mana pun */}
      {[ROOM.minZ, ROOM.maxZ].map((z) => (
        <group key={z}>
          <Box size={[W, 0.12, 0.05]} position={[0, 0.06, z]} color="#6b7280" cast={false} />
          <Box size={[W + 0.06, 0.07, 0.07]} position={[0, H, z]} color={TRIM} cast={false} />
        </group>
      ))}
      {[ROOM.minX, ROOM.maxX].map((x) => (
        <group key={x}>
          <Box size={[0.05, 0.12, D]} position={[x, 0.06, 0]} color="#6b7280" cast={false} />
          <Box size={[0.07, 0.07, D + 0.06]} position={[x, H, 0]} color={TRIM} cast={false} />
        </group>
      ))}
      {[[ROOM.minX, ROOM.minZ], [ROOM.minX, ROOM.maxZ], [ROOM.maxX, ROOM.minZ], [ROOM.maxX, ROOM.maxZ]].map(([x, z]) => (
        <Box key={`${x}${z}`} size={[0.07, H, 0.07]} position={[x, H / 2, z]} color={TRIM} cast={false} />
      ))}

      {/* langit-langit: hanya terlihat dari bawah (mode jalan) */}
      <mesh position={[0, H, 0]} rotation={[Math.PI / 2, 0, 0]} userData={{ wall: true }}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#f4f5f7" roughness={1} />
      </mesh>
      {/* lampu panel langit-langit menyala */}
      {[-4.5, -1.5, 1.5, 4.5].flatMap((x) => [-3.6, 0, 3.6].map((z) => (
        <mesh key={`${x}${z}`} position={[x, H - 0.02, z]} rotation={[Math.PI / 2, 0, 0]} userData={{ noRay: true }}>
          <planeGeometry args={[1.2, 0.3]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} side={THREE.FrontSide} />
        </mesh>
      )))}
    </group>
  )
}

export function Lights({ shadows }: { shadows: boolean }) {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#d8dce2', 1.35]} />
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[6, 14, 8]}
        intensity={1.5}
        castShadow={shadows}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-12}
        shadow-camera-right={14}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0005}
        shadow-radius={4}
      />
      <directionalLight position={[-8, 9, -6]} intensity={0.7} />
      <directionalLight position={[-4, 6, 10]} intensity={0.55} />
      <directionalLight position={[10, 5, -8]} intensity={0.45} />
    </>
  )
}
