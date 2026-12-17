import { useLabStore } from './src/store/useLabStore'
import { math } from './src/lib/matrix'

let pass = 0
let fail = 0
function check(name: string, cond: boolean, extra = '') {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.log(`  ✗ ${name} ${extra}`)
  }
}

function bm(rows: number[][]): string {
  const body = rows.map((r) => r.join(' & ')).join(' \\\\ ')
  return `\\begin{bmatrix} ${body} \\end{bmatrix}`
}

function isDiagonal(M: number[][]): boolean {
  return M.every((row, i) => row.every((x, j) => (i === j ? true : Math.abs(x) < 1e-6)))
}

// ---- 场景1：可对角化 A，初始 P 为任意非特征基 ----
console.log('\n[可对角化 A + 任意 P]')
{
  const s = useLabStore.getState()
  s.setLatex('a', bm([[2, 0], [0, 3]]))
  s.setLatex('p', bm([[1, 2], [3, 4]]))
  s.setLatex('b', bm([[0, 0], [0, 0]]))
  s.applyAll()

  const ok = useLabStore.getState().diagonalize()
  check('diagonalize 返回 true', ok === true)

  const after = useLabStore.getState()
  check('B 变为对角阵', isDiagonal(after.B as number[][]))
  check('相似关系成立', after.similarityHolds === true)

  // 复核 P⁻¹·A·P 与 B 一致
  const back = math.multiply(
    math.inv(after.P as number[][]),
    after.A as number[][],
    after.P as number[][],
  ) as number[][]
  const err = Math.max(
    ...back.map((row, i) => row.map((x, j) => Math.abs(x - (after.B as number[][])[i][j]))).flat(),
  )
  check('P⁻¹AP 与 B 数值一致', err < 1e-6, `err=${err}`)

  // 对角元是 A 的特征值 {2,3}
  const diag = (after.B as number[][]).map((row, i) => row[i]).sort()
  check('对角元=特征值', diag.every((v, i) => Math.abs(v - [2, 3][i]) < 1e-6))
}

// ---- 场景2：复特征值 A，diagonalize 应返回 false 且状态不变 ----
console.log('\n[复特征值 A]')
{
  const s = useLabStore.getState()
  s.setLatex('a', bm([[0, -1], [1, 0]]))
  s.setLatex('p', bm([[1, 0], [0, 1]]))
  s.setLatex('b', bm([[0, -1], [1, 0]]))
  s.applyAll()
  const beforeP = JSON.stringify(useLabStore.getState().P)
  const ok = useLabStore.getState().diagonalize()
  check('返回 false', ok === false)
  check('P 未被改动', JSON.stringify(useLabStore.getState().P) === beforeP)
}

// ---- 场景3：缺陷 A，diagonalize 应返回 false ----
console.log('\n[缺陷 A]')
{
  const s = useLabStore.getState()
  s.setLatex('a', bm([[1, 1], [0, 1]]))
  s.setLatex('p', bm([[1, 0], [0, 1]]))
  s.setLatex('b', bm([[1, 1], [0, 1]]))
  s.applyAll()
  const ok = useLabStore.getState().diagonalize()
  check('返回 false', ok === false)
  check('B 未被对角化', !isDiagonal(useLabStore.getState().B as number[][]))
}

console.log(`\n===== 结果: ${pass} 通过, ${fail} 失败 =====`)
if (fail > 0) process.exit(1)
