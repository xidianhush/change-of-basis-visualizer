import { math, type Matrix } from './matrix'

/** 数值容差：特征值虚部 / 主元小于该值视为零 */
const EPS = 1e-8

/** 特征系统在实数域上的分类 */
export type EigenKind = 'real' | 'complex' | 'defective'

export interface EigenPair {
  /** 实特征值 */
  value: number
  /** 单位实特征向量 */
  vector: number[]
}

export interface ComplexConjugatePair {
  /** 共轭复特征值 α ± iβ，约定 β > 0 */
  alpha: number
  beta: number
}

export interface EigenSystem {
  kind: EigenKind
  dim: number
  /** 实特征值-特征向量对，按特征值升序排列 */
  realPairs: EigenPair[]
  /** 共轭复特征值对（仅 kind=complex 时非空） */
  complexPairs: ComplexConjugatePair[]
  /** 全部实特征值（升序）；complex 类型只含实根，可能短于 dim */
  eigenvalues: number[]
  /** 人类可读的状态说明 */
  message: string
}

/** 判断 mathjs 返回值是否为复数类型 */
function isComplex(x: unknown): boolean {
  return math.typeOf(x) === 'Complex'
}

/** 取一个标量（number 或 Complex）的实部与虚部 */
function reIm(x: unknown): { re: number; im: number } {
  if (isComplex(x)) {
    const c = x as { re: number; im: number }
    return { re: c.re, im: c.im }
  }
  return { re: x as number, im: 0 }
}

/**
 * 把若干向量当作列，用带部分主元的高斯消元在数值容差下求线性无关数（秩）。
 * 用于判断 mathjs 给出的特征向量是否张满整个空间。
 */
function rankOfColumns(vectors: number[][], tol: number): number {
  if (vectors.length === 0) return 0
  const rows = vectors[0].length
  const cols = vectors.length
  // A[i][j] = 第 j 个向量的第 i 个分量
  const A = Array.from({ length: rows }, (_, i) =>
    vectors.map((v) => v[i]),
  )

  let r = 0
  for (let c = 0; c < cols && r < rows; c++) {
    let piv = r
    for (let i = r + 1; i < rows; i++) {
      if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i
    }
    if (Math.abs(A[piv][c]) <= tol) continue
    ;[A[r], A[piv]] = [A[piv], A[r]]
    for (let i = r + 1; i < rows; i++) {
      const factor = A[i][c] / A[r][c]
      for (let j = c; j < cols; j++) A[i][j] -= factor * A[r][j]
    }
    r++
  }
  return r
}

/** 向量欧氏归一化 */
function normalize(v: number[]): number[] {
  const norm = Math.hypot(...v)
  if (norm < EPS) return v
  return v.map((x) => x / norm)
}

/**
 * 确定性符号约定：让绝对值最大的分量为正（并列时取靠前分量），
 * 消除特征向量整体正负号不唯一带来的渲染/构造抖动。
 */
function canonicalSign(v: number[]): number[] {
  let k = 0
  for (let i = 1; i < v.length; i++) {
    if (Math.abs(v[i]) > Math.abs(v[k])) k = i
  }
  return v[k] < 0 ? v.map((x) => -x) : v
}

/** 从 mathjs 的一条特征向量记录提取实向量并做归一化与符号约定 */
function extractRealVector(raw: unknown[], dim: number): number[] {
  const v = Array.from({ length: dim }, (_, i) => {
    const { re } = reIm(raw[i])
    return re
  })
  return canonicalSign(normalize(v))
}

/** 分析矩阵 A 的特征系统，并完成实数域可对角化分类 */
export function analyzeEigen(A: Matrix): EigenSystem {
  const dim = A.length
  const result = math.eigs(A, { eigenvectors: true }) as {
    values: unknown[]
    eigenvectors: { value: unknown; vector: unknown[] }[]
  }

  const hasComplexEigenvalue = result.values.some(
    (x) => Math.abs(reIm(x).im) > EPS,
  )

  // ---- 含非实特征值：实数域不可对角化 ----
  if (hasComplexEigenvalue) {
    const complexPairs: ComplexConjugatePair[] = []
    const seen = new Set<string>()
    const realPairs: EigenPair[] = []

    result.values.forEach((raw, idx) => {
      const { re, im } = reIm(raw)
      if (Math.abs(im) > EPS) {
        // 每个共轭对只保留 β>0 的一条，用量化键去重
        const key = `${re.toFixed(6)}`
        if (im > 0 && !seen.has(key)) {
          seen.add(key)
          complexPairs.push({ alpha: re, beta: Math.abs(im) })
        }
      } else {
        const rec = result.eigenvectors[idx]
        realPairs.push({
          value: re,
          vector: rec ? extractRealVector(rec.vector, dim) : Array(dim).fill(0),
        })
      }
    })

    realPairs.sort((a, b) => a.value - b.value)
    const terms = complexPairs
      .map((p) => `${round(p.alpha)} ± ${round(p.beta)}i`)
      .join('，')
    return {
      kind: 'complex',
      dim,
      realPairs,
      complexPairs,
      eigenvalues: realPairs.map((p) => p.value),
      message: `存在共轭复特征值 ${terms}，实数域内没有对应的实特征方向，无法在实数域对角化（在复数域仍可对角化）。`,
    }
  }

  // ---- 特征值全为实数 ----
  const realPairs: EigenPair[] = result.eigenvectors.map((rec) => {
    const { re } = reIm(rec.value)
    return {
      value: re,
      vector: extractRealVector(rec.vector, dim),
    }
  })
  realPairs.sort((a, b) => a.value - b.value)

  const independent = rankOfColumns(
    realPairs.map((p) => p.vector),
    EPS,
  )

  const eigenvalues = realPairs.map((p) => p.value)

  // 独立特征向量数 < 维数：缺陷矩阵，不可对角化
  if (independent < dim) {
    return {
      kind: 'defective',
      dim,
      realPairs,
      complexPairs: [],
      eigenvalues,
      message: `特征值全为实数，但只有 ${independent} 个线性无关的特征向量（少于维数 ${dim}），属于缺陷矩阵，无法对角化。`,
    }
  }

  const terms = eigenvalues.map((v) => round(v)).join('，')
  return {
    kind: 'real',
    dim,
    realPairs,
    complexPairs: [],
    eigenvalues,
    message: `可在实数域对角化：${dim} 个实特征值为 ${terms}，取特征向量为基即可得到对角矩阵。`,
  }
}

export interface EigenBasis {
  /** 列向量为特征向量的过渡矩阵 */
  P: Matrix
  /** 对角矩阵，对角元为按序排列的特征值 */
  diagB: Matrix
}

/**
 * 当且仅当可在实数域对角化时，构造特征基 P 与对角矩阵 diagB；
 * 其余情况返回 null，由调用方禁用对角化操作。
 */
export function buildEigenBasis(sys: EigenSystem): EigenBasis | null {
  if (sys.kind !== 'real') return null

  const { dim } = sys
  const P: Matrix = Array.from({ length: dim }, (_, i) =>
    sys.realPairs.map((p) => p.vector[i]),
  )
  const diagB: Matrix = Array.from({ length: dim }, (_, i) =>
    Array.from({ length: dim }, (_, j) => (i === j ? sys.eigenvalues[i] : 0)),
  )
  return { P, diagB }
}

/** 紧凑数字格式化：接近整数的浮点噪声收敛为整数显示 */
export function round(x: number, digits = 4): number {
  const factor = 10 ** digits
  const r = Math.round(x * factor) / factor
  if (Math.abs(r - Math.round(r)) < EPS) return Math.round(r)
  return r
}
