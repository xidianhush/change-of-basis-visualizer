import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { analyzeEigen, type EigenSystem } from '../lib/eigen'
import {
  cellEndpoints,
  cellMatrixAt,
  matVecMul,
  type CellId,
} from '../lib/motion'
import { useLabStore } from '../store/useLabStore'

/** 特征向量专属色：橙色，区别于基向量(红绿蓝)与追踪向量(金/粉) */
const EIGEN_COLOR = '#f97316'
const HEAD_LENGTH = 0.18
const HEAD_RADIUS = 0.085
/** 特征方向虚线轴的半长 */
const AXIS_HALF = 2.6

const UP = new THREE.Vector3(0, 1, 0)
const TMP_Q = new THREE.Quaternion()
const TMP_V = new THREE.Vector3()

type ArrowRefs = {
  group: THREE.Group | null
  shaft: THREE.Mesh | null
  cone: THREE.Mesh | null
  tip: THREE.Mesh | null
}

/** 将沿 +Y 建模的箭头缩放并朝向目标向量 (x,y,z) */
function placeArrow(refs: ArrowRefs, x: number, y: number, z: number) {
  const length = Math.hypot(x, y, z)
  if (!refs.group || !refs.shaft || !refs.cone || !refs.tip) return
  if (length < 1e-6) {
    refs.group.visible = false
    return
  }
  refs.group.visible = true
  TMP_V.set(x / length, y / length, z / length)
  TMP_Q.setFromUnitVectors(UP, TMP_V)
  refs.group.quaternion.copy(TMP_Q)
  const shaftLength = Math.max(length - HEAD_LENGTH, 0)
  refs.shaft.scale.y = shaftLength
  refs.shaft.position.y = shaftLength / 2
  refs.cone.position.y = shaftLength + HEAD_LENGTH / 2
  refs.tip.position.set(x, y, z)
}

/**
 * 特征系统叠加层：在每个视口内渲染 A 的实特征向量。
 * 箭头与方向轴在渲染循环中用该格子的当前屏幕矩阵统一变换，
 * 因此在「应用 A」的格子里可看到方向不变、仅按 λ 伸缩的 Av=λv 现象。
 */
export default function EigenOverlay({
  dim,
  cell,
}: {
  dim: 2 | 3
  cell: CellId
}) {
  const basis1 = useLabStore((s) => s.basis1)
  const A = useLabStore((s) => s.A)
  const P = useLabStore((s) => s.P)
  const B = useLabStore((s) => s.B)

  // 特征系统仅随 A 重算
  const sys: EigenSystem | null = useMemo(
    () => (A ? analyzeEigen(A) : null),
    [A],
  )
  const pairCount = sys?.realPairs.length ?? 0

  // 与 AnimatedScene 同源的该格屏幕矩阵端点，保证变换一致
  const endpoints = useMemo(
    () => cellEndpoints(cell, dim, { basis1, A, P, B }),
    [cell, dim, basis1, A, P, B],
  )

  // 特征方向虚线轴缓冲（每对一条双向线段）
  const dashPositions = useMemo(
    () => new Float32Array(pairCount * 6),
    [pairCount],
  )
  const dashRef = useRef<THREE.LineSegments>(null)

  const arrowRefs = useRef<ArrowRefs[]>(
    Array.from({ length: pairCount }, () => ({
      group: null,
      shaft: null,
      cone: null,
      tip: null,
    })),
  )

  useFrame(() => {
    const state = useLabStore.getState()
    const M = cellMatrixAt(endpoints, state.progress)

    sys?.realPairs.forEach((p, k) => {
      const cur = matVecMul(M, p.vector)
      const x = cur[0]
      const y = cur[1]
      const z = dim === 3 ? cur[2] : 0
      placeArrow(arrowRefs.current[k], x, y, z)

      // 方向轴：沿当前向量方向两端延伸，与箭头始终重合
      const len = Math.hypot(x, y, z)
      if (len > 1e-6) {
        const dx = (x / len) * AXIS_HALF
        const dy = (y / len) * AXIS_HALF
        const dz = (z / len) * AXIS_HALF
        const attr = dashRef.current?.geometry.getAttribute(
          'position',
        ) as THREE.BufferAttribute | undefined
        if (attr) {
          attr.setXYZ(2 * k, dx, dy, dz)
          attr.setXYZ(2 * k + 1, -dx, -dy, -dz)
          attr.needsUpdate = true
        }
      }
    })
  })

  if (pairCount === 0) return null

  return (
    <group>
      {/* 特征方向虚线轴 */}
      <lineSegments ref={dashRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dashPositions, 3]} />
        </bufferGeometry>
        <lineDashedMaterial
          color={EIGEN_COLOR}
          dashSize={0.12}
          gapSize={0.09}
          transparent
          opacity={0.4}
          depthWrite={false}
        />
      </lineSegments>

      {/* 每个特征向量一个发光箭头 + 尖端小球 */}
      {sys?.realPairs.map((p, k) => (
        <group
          key={`${p.value}-${k}`}
          ref={(el) => {
            arrowRefs.current[k].group = el
          }}
        >
          <mesh
            position={[0, 0.5, 0]}
            ref={(el) => {
              arrowRefs.current[k].shaft = el
            }}
          >
            <cylinderGeometry args={[0.028, 0.028, 1, 12]} />
            <meshStandardMaterial
              color={EIGEN_COLOR}
              emissive={EIGEN_COLOR}
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh
            position={[0, HEAD_LENGTH / 2, 0]}
            ref={(el) => {
              arrowRefs.current[k].cone = el
            }}
          >
            <coneGeometry args={[HEAD_RADIUS, HEAD_LENGTH, 16]} />
            <meshStandardMaterial
              color={EIGEN_COLOR}
              emissive={EIGEN_COLOR}
              emissiveIntensity={0.4}
            />
          </mesh>
          <mesh
            ref={(el) => {
              arrowRefs.current[k].tip = el
            }}
          >
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshStandardMaterial
              color={EIGEN_COLOR}
              emissive={EIGEN_COLOR}
              emissiveIntensity={0.5}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}
