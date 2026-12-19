import { useMemo } from 'react'
import * as THREE from 'three'
import { ROOM } from '../data/racks.ts'
import { floorTileTexture, perforatedTileTexture, floorTextTexture } from './textures.ts'
import { Box } from './parts.tsx'

const W = ROOM.maxX - ROOM.minX
const D = ROOM.maxZ - ROOM.minZ
const H = ROOM.height
const WALL = '#eceef1'

function WallPlane({ w, h, position, rotation }: { w: number; h: number; position: [number, number, number]; rotation: [number, number, number] }) {
  return (
    <mesh position={position} rotation={rotation} receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={WALL} roughness={0.9} side={THREE.FrontSide} />
    </mesh>
  )
}

export function Room() {
  const floor = useMemo(() => floorTileTexture([W / 0.6, D / 0.6]), [])
  const perf = useMemo(() => perforatedTileTexture([2.8 / 0.6, 1.2 / 0.6]), [])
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3, -0.02, 0]} receiveShadow>
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color="#b9c3b4" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.4, -0.01, -0.4]} receiveShadow>
        <planeGeometry args={[4.4, 8.4]} />
        <meshStandardMaterial color="#cfd2d6" roughness={0.95} />
      </mesh>
      {/* lantai ruangan: ubin terang 60 cm */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(ROOM.minX + ROOM.maxX) / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={floor} roughness={0.85} />
      </mesh>
      {/* ubin berlubang di lorong dingin */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.15, 0.004, 0]} receiveShadow>
        <planeGeometry args={[2.8, 1.2]} />
        <meshStandardMaterial map={perf} roughness={0.8} />
      </mesh>
      {/* tulisan besar di lantai lorong */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.15, 0.008, 0]}>
        <planeGeometry args={[2.5, 0.39]} />
        <meshBasicMaterial map={coldText} transparent toneMapped={false} />
      </mesh>
      {[-2.4, 2.4].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[-1.15, 0.008, z]}>
          <planeGeometry args={[2.5, 0.39]} />
          <meshBasicMaterial map={hotText} transparent toneMapped={false} />
        </mesh>
      ))}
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
      {/* plin gelap di kaki dinding */}
      <Box size={[W, 0.1, 0.02]} position={[0, 0.05, ROOM.minZ + 0.01]} color="#6b7280" cast={false} />
      <Box size={[0.02, 0.1, D]} position={[ROOM.minX + 0.01, 0.05, 0]} color="#6b7280" cast={false} />

      {/* langit-langit: hanya terlihat dari bawah (mode jalan) */}
      <mesh position={[0, H, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#f4f5f7" roughness={1} />
      </mesh>
      {/* lampu panel langit-langit menyala */}
      {[-4.5, -1.5, 1.5, 4.5].flatMap((x) => [-3.6, 0, 3.6].map((z) => (
        <mesh key={`${x}${z}`} position={[x, H - 0.02, z]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.2, 0.3]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} side={THREE.DoubleSide} />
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
