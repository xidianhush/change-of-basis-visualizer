import { analyzeEigen, buildEigenBasis, round } from './src/lib/eigen'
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

const cases: { name: string; A: number[][]; kind: string }[] = [
  { name: '2D 对称', A: [[2, 1], [1, 2]], kind: 'real' },
  { name: '2D 旋转(复根)', A: [[0, -1], [1, 0]], kind: 'complex' },
  { name: '2D 剪切(缺陷)', A: [[1, 1], [0, 1]], kind: 'defective' },
  { name: '2D 单位阵', A: [[1, 0], [0, 1]], kind: 'real' },
  { name: '3D 对称', A: [[2, 0, 0], [0, 1, 0], [0, 0, 3]], kind: 'real' },
  { name: '3D 含复根', A: [[0, -1, 0], [1, 0, 0], [0, 0, 2]], kind: 'complex' },
  { name: '3D Jordan(缺陷)', A: [[2, 1, 0], [0, 2, 1], [0, 0, 2]], kind: 'defective' },
]

for (const c of cases) {
  console.log(`\n[${c.name}]`)
  const sys = analyzeEigen(c.A)
  check('分类正确', sys.kind === c.kind, `got ${sys.kind} expect ${c.kind}`)

  // 每条实特征对验证 A·v = λ·v
  for (const p of sys.realPairs) {
    const Av = math.multiply(c.A, p.vector) as number[]
    const lv = p.vector.map((x) => x * p.value)
    const err = Math.max(...Av.map((x, i) => Math.abs(x - lv[i])))
    check(`特征性质 Av=λv (λ=${round(p.value)})`, err < 1e-6, `err=${err}`)
    const norm = Math.hypot(...p.vector)
    check('特征向量单位化', Math.abs(norm - 1) < 1e-6, `norm=${norm}`)
  }

  if (sys.kind === 'real') {
    const basis = buildEigenBasis(sys)
    check('可构造特征基', basis !== null)
    if (basis) {
      // 验证 P⁻¹·A·P ≈ diagB
      const back = math.multiply(
        math.inv(basis.P),
        c.A,
        basis.P,
      ) as number[][]
      const err = Math.max(
        ...back.map((row, i) =>
          row.map((x, j) => Math.abs(x - basis.diagB[i][j])),
        ).flat(),
      )
      check('P⁻¹AP 等于对角阵', err < 1e-6, `err=${err}`)
      // 对角元等于特征值
      const diag = back.map((row, i) => row[i])
      check(
        '对角元=特征值',
        diag.every((d, i) => Math.abs(d - sys.eigenvalues[i]) < 1e-6),
      )
    }
  } else {
    check('非可对角化时不构造基', buildEigenBasis(sys) === null)
  }

  if (sys.kind === 'complex') {
    check('报告了共轭对', sys.complexPairs.length > 0)
    check('β>0', sys.complexPairs.every((p) => p.beta > 0))
  }
}

console.log(`\n===== 结果: ${pass} 通过, ${fail} 失败 =====`)
if (fail > 0) process.exit(1)
