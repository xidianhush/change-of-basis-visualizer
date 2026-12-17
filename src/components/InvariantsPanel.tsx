import { useMemo } from 'react'
import { InlineMath } from 'react-katex'
import { Equal, Fingerprint } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { det, trace } from '../lib/matrix'
import { analyzeEigen, round, type EigenSystem } from '../lib/eigen'

const TOL = 1e-6

/** 把特征系统压缩成简短的集合 LaTeX（含复根 α±iβ） */
function eigenSetLatex(sys: EigenSystem): string {
  const parts: string[] = []
  for (const p of sys.complexPairs) {
    // 一对共轭复根用 α ± βi 表示，避免被误读为单个特征值
    parts.push(`${round(p.alpha)} \\pm ${round(p.beta)}i`)
  }
  for (const p of sys.realPairs) parts.push(`${round(p.value)}`)
  return `\\{ ${parts.join(' , ')} \\}`
}

/** 单个不变量对照卡片：并列 A、B 的值并标注是否相等 */
function InvariantCard({
  label,
  latex,
  equal,
}: {
  label: string
  latex: string
  equal: boolean
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
      <span className="mb-1 text-[10px] text-slate-400">{label}</span>
      <div className="flex items-center gap-1.5 text-xs">
        <InlineMath math={latex} />
        <span
          className={`ml-auto flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] ${
            equal ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
          }`}
        >
          <Equal className="h-2.5 w-2.5" />
          {equal ? '相同' : '不同'}
        </span>
      </div>
    </div>
  )
}

/**
 * 相似不变量对照面板：相似变换只改变矩阵外观，
 * 迹、行列式与特征值集合在 A、B 之间保持一致。
 */
export default function InvariantsPanel() {
  const A = useLabStore((s) => s.A)
  const B = useLabStore((s) => s.B)

  const sysA = useMemo(() => (A ? analyzeEigen(A) : null), [A])
  const sysB = useMemo(() => (B ? analyzeEigen(B) : null), [B])

  if (!A || !B || !sysA || !sysB) return null

  const trA = trace(A)
  const trB = trace(B)
  const dA = det(A)
  const dB = det(B)

  // 特征值集合相等：分类一致且复根/实根逐项相同
  const eigenEqual =
    sysA.kind === sysB.kind &&
    eigenSetLatex(sysA) === eigenSetLatex(sysB)

  return (
    <section className="flex shrink-0 items-center gap-2.5 border-b border-slate-800/80 bg-slate-900/30 px-4 py-2.5">
      <div className="flex items-center gap-1.5">
        <Fingerprint className="h-4 w-4 text-orange-400" />
        <span className="text-xs font-semibold text-slate-200">相似不变量</span>
      </div>

      <InvariantCard
        label="迹 tr"
        latex={`\\operatorname{tr}(A)=${round(trA)} \\; , \\; \\operatorname{tr}(B)=${round(trB)}`}
        equal={Math.abs(trA - trB) < TOL}
      />
      <InvariantCard
        label="行列式 det"
        latex={`\\det(A)=${round(dA)} \\; , \\; \\det(B)=${round(dB)}`}
        equal={Math.abs(dA - dB) < TOL}
      />
      <InvariantCard
        label="特征值集合"
        latex={`\\lambda_A=${eigenSetLatex(sysA)} \\; , \\; \\lambda_B=${eigenSetLatex(sysB)}`}
        equal={eigenEqual}
      />
    </section>
  )
}
