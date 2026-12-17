import { useEffect } from 'react'
import { Box, Boxes, Layers, MoveRight } from 'lucide-react'
import InputPanel from './components/InputPanel'
import DataPanel from './components/DataPanel'
import InvariantsPanel from './components/InvariantsPanel'
import ViewCell from './components/ViewCell'
import AnimationControls from './components/AnimationControls'
import LabViewport, { type Variant } from './three/LabViewport'
import { useLabStore } from './store/useLabStore'
import { PRESETS } from './lib/presets'

const ANIM_SPEED = 0.16 // 每秒 progress 增量（约 6 秒一轮，四段各约 1.5 秒）

const VIEWS: {
  title: string
  subtitle: string
  icon: typeof Layers
  accent: string
  ring: string
  variant: Variant
}[] = [
  {
    title: '坐标系 1 · 变换前',
    subtitle: '标准基 · 参考点',
    icon: Layers,
    accent: 'text-cyan-400',
    ring: 'border-slate-800',
    variant: 'c1-before',
  },
  {
    title: '坐标系 1 · 变换后',
    subtitle: '应用 A',
    icon: MoveRight,
    accent: 'text-cyan-300',
    ring: 'border-cyan-900/50',
    variant: 'c1-after',
  },
  {
    title: '坐标系 2 · 变换前',
    subtitle: '基 P · 参考点',
    icon: Box,
    accent: 'text-violet-400',
    ring: 'border-violet-900/40',
    variant: 'c2-before',
  },
  {
    title: '坐标系 2 · 变换后',
    subtitle: 'P·B 映射回标准基',
    icon: Boxes,
    accent: 'text-violet-300',
    ring: 'border-violet-900/50',
    variant: 'c2-after',
  },
]

export default function App() {
  const dim = useLabStore((s) => s.dim)
  const isPlaying = useLabStore((s) => s.isPlaying)

  // URL 深链：?preset=<id> 载入指定预设，?t=<0~1> 定位动画进度，便于分享/截图
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('preset')
    const target = id ? PRESETS.find((p) => p.id === id) : null
    if (target) useLabStore.getState().loadPreset(target)
    // 深链 ?diag=1：挂载后自动执行一次相似对角化（用于验证/演示）
    if (params.get('diag') === '1') useLabStore.getState().diagonalize()
    const t = params.get('t')
    if (t !== null) {
      const parsed = Number.parseFloat(t)
      if (Number.isFinite(parsed)) {
        useLabStore.getState().setProgress(Math.min(Math.max(parsed, 0), 1))
      }
    }
  }, [])

  // 播放：requestAnimationFrame 推进 progress，到达 1 后循环回 0
  useEffect(() => {
    if (!isPlaying) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const { progress, setProgress } = useLabStore.getState()
      let np = progress + ((now - last) / 1000) * ANIM_SPEED
      last = now
      if (np >= 1) np -= 1
      setProgress(np)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [isPlaying])

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* 顶部标题栏 */}
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-800/80 bg-slate-900/50 px-4 py-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-cyan-500 to-violet-600 text-sm font-bold text-white">
          Σ
        </div>
        <div>
          <h1 className="text-sm font-semibold leading-tight text-slate-100">
            基变换与相似矩阵可视化实验室
          </h1>
          <p className="font-mono text-[10px] leading-tight text-slate-500">
            Change of Basis & Similar Matrices · B = P⁻¹AP
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="rounded-md border border-slate-700 bg-slate-800/50 px-2 py-1 font-mono text-[10px] text-slate-300">
            维度：{dim}D
          </span>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <InputPanel />

        <main className="flex min-w-0 flex-1 flex-col">
          <DataPanel />
          <InvariantsPanel />
          <AnimationControls />

          {/* 四宫格 2×2，每个视口独立 Canvas、共享 zustand 状态 */}
          <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-3 p-3">
            {VIEWS.map(({ variant, ...cellProps }) => (
              <ViewCell key={cellProps.title} {...cellProps} dim={dim}>
                <LabViewport variant={variant} />
              </ViewCell>
            ))}
          </div>
        </main>
      </div>
    </div>
  )
}
