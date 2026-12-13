import type { Chapter, Difficulty } from '@/data/types'
import type { QSeed } from './types'

/**
 * Template question generator (spec: question-generation algorithm, parameterised numerical
 * templates). Each template turns a list of cases into questions; the answer and every
 * distractor are computed from the formula, so they are always consistent.
 * Conceptual MCQs (FACTS) are hand-written and checked against the NCERT text.
 */

type Out = Omit<QSeed, 'chapterId' | 'topicId' | 'type' | 'difficulty'>

export interface Template<C = any> {
  id: string
  name: string
  chapterId: string
  topic: string
  type: 'mcq' | 'numerical'
  difficulty: Difficulty
  /** The formula the template is built on, shown in the AI studio templates tab. */
  formula: string
  /**
   * Which case value the AI studio may scale to make a new question (index into the case,
   * or 'all' to scale every number). Left out when scaling would break the question.
   */
  vary?: number | 'all'
  cases: C[]
  make: (c: C, i: number) => Out
}

const n = (x: number, dp = 3) => String(Number(x.toFixed(dp)))
const u = (x: number | string, unit: string) => `$${x}\\,\\text{${unit}}$`

/** Four options with the correct one moved to a stable position; reasons keyed by final index. */
function mcq(correct: string, wrong: [string, string][], seed: number) {
  const seen = new Set([correct])
  const uniq = wrong.filter(([t]) => (seen.has(t) ? false : (seen.add(t), true))).slice(0, 3)
  while (uniq.length < 3) uniq.push([`None of these (${uniq.length + 1})`, 'Not a result of the formula.'])
  const pos = seed % 4
  const options: string[] = []
  const distractors: Record<number, string> = {}
  let w = 0
  for (let k = 0; k < 4; k++) {
    if (k === pos) options.push(correct)
    else {
      options.push(uniq[w][0])
      distractors[k] = uniq[w][1]
      w++
    }
  }
  return { options, answer: pos, distractors }
}

/* ================================================================== PHYSICS */

const PHYSICS: Template[] = [
  {
    id: 'phy-v-u-at',
    name: 'Final velocity',
    chapterId: 'phy-11-motion-in-a-straight-line',
    topic: 'Equations of motion',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'v = u + at',
    vary: 1,
    cases: [
      [0, 2, 5],
      [5, 3, 4],
      [10, 2, 6],
      [4, 4, 8],
    ],
    make: ([u0, a, t]) => ({
      stem: `A car moving at $${u0}\\,\\text{m/s}$ accelerates uniformly at $${a}\\,\\text{m/s}^2$ for $${t}\\,\\text{s}$. Find its final speed in m/s.`,
      answer: u0 + a * t,
      unit: 'm/s',
      tolerance: 0.01,
      solution: ['Use $v = u + at$.', `$v = ${u0} + ${a} \\times ${t} = ${u0 + a * t}\\,\\text{m/s}$.`],
      hint: 'Acceleration adds $a$ to the speed every second.',
    }),
  },
  {
    id: 'phy-s-ut-half-at2',
    name: 'Distance under uniform acceleration',
    chapterId: 'phy-11-motion-in-a-straight-line',
    topic: 'Equations of motion',
    type: 'mcq',
    difficulty: 'medium',
    formula: 's = ut + \\tfrac12 at^2',
    vary: 1,
    cases: [
      [2, 2, 4],
      [0, 4, 5],
      [5, 2, 6],
      [3, 4, 3],
    ],
    make: ([u0, a, t], i) => {
      const s = u0 * t + 0.5 * a * t * t
      return {
        stem: `A body starts with speed $${u0}\\,\\text{m/s}$ and accelerates uniformly at $${a}\\,\\text{m/s}^2$. How far does it travel in the first $${t}\\,\\text{s}$?`,
        ...mcq(
          u(n(s), 'm'),
          [
            [u(n(u0 * t + a * t * t), 'm'), 'Forgets the factor $\\tfrac12$ in $\\tfrac12 at^2$.'],
            [u(n(0.5 * a * t * t + (u0 === 0 ? 4 : 0)), 'm'), 'Leaves out the $ut$ term from the starting speed.'],
            [u(n((u0 + a * t) * t), 'm'), 'Uses the final speed for the whole time, as if the speed never changed.'],
          ],
          i + 1,
        ),
        solution: ['Use $s = ut + \\tfrac12 at^2$.', `$s = ${u0}\\times${t} + \\tfrac12\\times${a}\\times${t}^2 = ${n(s)}\\,\\text{m}$.`],
      }
    },
  },
  {
    id: 'phy-projectile-range',
    name: 'Range of a projectile',
    chapterId: 'phy-11-motion-in-a-plane',
    topic: 'Projectile motion',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'R = \\dfrac{u^2 \\sin 2\\theta}{g}',
    vary: 0,
    cases: [
      [20, 45, 1],
      [30, 45, 1],
      [20, 15, 0.5],
      [40, 75, 0.5],
    ],
    make: ([v, th, s2]) => ({
      stem: `A ball is thrown at $${v}\\,\\text{m/s}$ at $${th}^\\circ$ to the horizontal from level ground. Taking $g = 10\\,\\text{m/s}^2$, find its horizontal range in metres.`,
      answer: (v * v * s2) / 10,
      unit: 'm',
      tolerance: 0.1,
      solution: ['$R = \\dfrac{u^2\\sin 2\\theta}{g}$.', `$\\sin ${2 * th}^\\circ = ${s2}$, so $R = \\dfrac{${v}^2 \\times ${s2}}{10} = ${n((v * v * s2) / 10)}\\,\\text{m}$.`],
      hint: 'Range depends on $\\sin 2\\theta$, not $\\sin\\theta$.',
    }),
  },
  {
    id: 'phy-friction-acc',
    name: 'Acceleration with friction',
    chapterId: 'phy-11-laws-of-motion',
    topic: 'Friction',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'a = \\dfrac{F - \\mu m g}{m}',
    vary: 1,
    cases: [
      [2, 20, 0.5],
      [5, 40, 0.2],
      [4, 30, 0.25],
      [10, 80, 0.3],
    ],
    make: ([m, F, mu]) => {
      const a = (F - mu * m * 10) / m
      return {
        stem: `A $${m}\\,\\text{kg}$ block on a rough floor is pulled with a horizontal force of $${F}\\,\\text{N}$. The coefficient of kinetic friction is $${mu}$. Taking $g = 10\\,\\text{m/s}^2$, find the acceleration in m/s².`,
        answer: Number(a.toFixed(2)),
        unit: 'm/s²',
        tolerance: 0.05,
        solution: [`Friction $f = \\mu m g = ${mu}\\times${m}\\times10 = ${n(mu * m * 10)}\\,\\text{N}$.`, `Net force $= ${F} - ${n(mu * m * 10)} = ${n(F - mu * m * 10)}\\,\\text{N}$.`, `$a = ${n(F - mu * m * 10)}/${m} = ${n(a)}\\,\\text{m/s}^2$.`],
        hint: 'Subtract friction from the pull before dividing by mass.',
      }
    },
  },
  {
    id: 'phy-ke-ratio',
    name: 'Kinetic energy when speed changes',
    chapterId: 'phy-11-work-energy-and-power',
    topic: 'Work-energy theorem',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'K = \\tfrac12 m v^2',
    cases: [2, 3, 4],
    make: (k, i) => ({
      stem: `The speed of a moving body becomes ${k === 2 ? 'twice' : k === 3 ? 'three times' : 'four times'} its earlier value. Its kinetic energy becomes`,
      ...mcq(
        `${k * k} times`,
        [
          [`${k} times`, 'Treats kinetic energy as proportional to $v$ instead of $v^2$.'],
          [`${2 * k} times`, 'Multiplies by 2 for the $\\tfrac12$ instead of squaring.'],
          [`${k * k * k} times`, 'Cubes the speed ratio.'],
        ],
        i,
      ),
      solution: ['$K = \\tfrac12 mv^2$, so $K \\propto v^2$.', `New $K = ${k}^2 = ${k * k}$ times the old value.`],
    }),
  },
  {
    id: 'phy-power-lift',
    name: 'Power to lift a load',
    chapterId: 'phy-11-work-energy-and-power',
    topic: 'Potential energy',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'P = \\dfrac{mgh}{t}',
    vary: 0,
    cases: [
      [50, 10, 20],
      [20, 15, 10],
      [100, 6, 30],
      [40, 5, 4],
    ],
    make: ([m, h, t]) => ({
      stem: `A motor lifts a $${m}\\,\\text{kg}$ load through $${h}\\,\\text{m}$ at a steady speed in $${t}\\,\\text{s}$. Taking $g = 10\\,\\text{m/s}^2$, find the power in watts.`,
      answer: (m * 10 * h) / t,
      unit: 'W',
      tolerance: 0.5,
      solution: [`Work done $= mgh = ${m}\\times10\\times${h} = ${m * 10 * h}\\,\\text{J}$.`, `$P = W/t = ${m * 10 * h}/${t} = ${n((m * 10 * h) / t)}\\,\\text{W}$.`],
    }),
  },
  {
    id: 'phy-escape-ratio',
    name: 'Escape velocity of another planet',
    chapterId: 'phy-11-gravitation',
    topic: 'Escape velocity',
    type: 'mcq',
    difficulty: 'medium',
    formula: 'v_e = \\sqrt{2GM/R}',
    cases: [
      [4, 1],
      [9, 1],
      [8, 2],
      [16, 4],
    ],
    make: ([mk, rk], i) => {
      const r = Math.sqrt(mk / rk)
      return {
        stem: `A planet has ${mk} times the mass of the Earth and ${rk === 1 ? 'the same radius' : `${rk} times its radius`}. Its escape velocity is how many times that of the Earth?`,
        ...mcq(
          `${n(r)}`,
          [
            [`${n(mk / rk)}`, 'Forgets the square root in $v_e = \\sqrt{2GM/R}$.'],
            [`${n(Math.sqrt(mk * rk))}`, 'Multiplies by the radius ratio instead of dividing.'],
            [`${n(mk)}`, 'Uses only the mass ratio.'],
          ],
          i + 2,
        ),
        solution: ['$v_e = \\sqrt{2GM/R}$, so $v_e \\propto \\sqrt{M/R}$.', `Ratio $= \\sqrt{${mk}/${rk}} = ${n(r)}$.`],
      }
    },
  },
  {
    id: 'phy-heat-water',
    name: 'Heat to warm water',
    chapterId: 'phy-11-thermal-properties-of-matter',
    topic: 'Calorimetry',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'Q = mc\\Delta T',
    vary: 1,
    cases: [
      [2, 10],
      [0.5, 40],
      [1, 25],
      [3, 20],
    ],
    make: ([m, dT]) => ({
      stem: `How much heat, in kJ, is needed to raise the temperature of $${m}\\,\\text{kg}$ of water by $${dT}\\,^\\circ\\text{C}$? (Specific heat of water $= 4200\\,\\text{J kg}^{-1}\\text{K}^{-1}$.)`,
      answer: (m * 4200 * dT) / 1000,
      unit: 'kJ',
      tolerance: 0.1,
      solution: ['$Q = mc\\Delta T$.', `$Q = ${m}\\times4200\\times${dT} = ${m * 4200 * dT}\\,\\text{J} = ${n((m * 4200 * dT) / 1000)}\\,\\text{kJ}$.`],
    }),
  },
  {
    id: 'phy-pendulum-period',
    name: 'Pendulum period when length changes',
    chapterId: 'phy-11-oscillations',
    topic: 'Simple pendulum',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'T = 2\\pi\\sqrt{l/g}',
    cases: [4, 9, 16, 0.25],
    make: (k, i) => ({
      stem: `The length of a simple pendulum is made ${k === 0.25 ? 'one quarter of' : `${k} times`} its original value. Its time period becomes`,
      ...mcq(
        k === 0.25 ? 'half' : `${Math.sqrt(k)} times`,
        [
          [k === 0.25 ? 'one quarter' : `${k} times`, 'Treats the period as proportional to $l$ instead of $\\sqrt{l}$.'],
          [k === 0.25 ? 'twice' : `${n(1 / Math.sqrt(k))} times`, 'Inverts the ratio.'],
          ['unchanged', 'Confuses length with mass, which does not affect the period.'],
        ],
        i,
      ),
      solution: ['$T = 2\\pi\\sqrt{l/g}$, so $T \\propto \\sqrt{l}$.', `New period $= \\sqrt{${k}} = ${n(Math.sqrt(k))}$ times the old one.`],
    }),
  },
  {
    id: 'phy-spring-period',
    name: 'Period of a spring-mass system',
    chapterId: 'phy-11-oscillations',
    topic: 'Spring-mass system',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'T = 2\\pi\\sqrt{m/k}',
    vary: 0,
    cases: [
      [0.5, 50],
      [1, 100],
      [2, 50],
      [0.4, 10],
    ],
    make: ([m, k]) => {
      const T = 2 * Math.PI * Math.sqrt(m / k)
      return {
        stem: `A $${m}\\,\\text{kg}$ mass hangs from a spring of spring constant $${k}\\,\\text{N/m}$. Find the period of its oscillation in seconds (to two decimal places).`,
        answer: Number(T.toFixed(2)),
        unit: 's',
        tolerance: 0.02,
        solution: ['$T = 2\\pi\\sqrt{m/k}$.', `$T = 2\\pi\\sqrt{${m}/${k}} = 2\\pi\\times${n(Math.sqrt(m / k))} = ${T.toFixed(2)}\\,\\text{s}$.`],
      }
    },
  },
  {
    id: 'phy-wave-lambda',
    name: 'Wavelength from frequency',
    chapterId: 'phy-11-waves',
    topic: 'Speed of waves',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'v = f\\lambda',
    vary: 0,
    cases: [170, 340, 680, 85],
    make: (f) => ({
      stem: `Sound travels at $340\\,\\text{m/s}$ in air. Find the wavelength, in metres, of a note of frequency $${f}\\,\\text{Hz}$.`,
      answer: 340 / f,
      unit: 'm',
      tolerance: 0.01,
      solution: ['$v = f\\lambda \\Rightarrow \\lambda = v/f$.', `$\\lambda = 340/${f} = ${n(340 / f)}\\,\\text{m}$.`],
    }),
  },
  {
    id: 'phy-dimensions',
    name: 'Dimensional formula',
    chapterId: 'phy-11-units-and-measurements',
    topic: 'Dimensional analysis',
    type: 'mcq',
    difficulty: 'easy',
    formula: '[M^a L^b T^c]',
    cases: [
      ['force', '[MLT^{-2}]'],
      ['work', '[ML^2T^{-2}]'],
      ['power', '[ML^2T^{-3}]'],
      ['pressure', '[ML^{-1}T^{-2}]'],
      ['momentum', '[MLT^{-1}]'],
    ],
    make: ([q, d], i) => {
      const all = ['[MLT^{-2}]', '[ML^2T^{-2}]', '[ML^2T^{-3}]', '[ML^{-1}T^{-2}]', '[MLT^{-1}]']
      const wrong = all.filter((x) => x !== d).slice(0, 3)
      return {
        stem: `The dimensional formula of ${q} is`,
        ...mcq(`$${d}$`, wrong.map((w) => [`$${w}$`, 'Belongs to a different quantity; build it from the defining formula.'] as [string, string]), i),
        solution: [`Write ${q} in terms of mass, length and time from its definition.`, `This gives $${d}$.`],
      }
    },
  },
  {
    id: 'phy-coulomb',
    name: "Coulomb's force",
    chapterId: 'phy-12-electric-charges-and-fields',
    topic: "Coulomb's law",
    type: 'numerical',
    difficulty: 'medium',
    formula: 'F = \\dfrac{k q_1 q_2}{r^2}',
    vary: 0,
    cases: [
      [1, 1, 0.1],
      [2, 3, 0.3],
      [2, 2, 0.2],
      [3, 3, 0.3],
    ],
    make: ([q1, q2, r]) => {
      const F = (9e9 * q1 * q2 * 1e-12) / (r * r)
      return {
        stem: `Two point charges of $${q1}\\,\\mu\\text{C}$ and $${q2}\\,\\mu\\text{C}$ are $${r * 100}\\,\\text{cm}$ apart in air. Find the force between them in newtons. ($k = 9\\times10^9\\,\\text{N m}^2\\text{C}^{-2}$)`,
        answer: Number(F.toFixed(3)),
        unit: 'N',
        tolerance: 0.01,
        solution: ['$F = \\dfrac{k q_1 q_2}{r^2}$.', `$F = \\dfrac{9\\times10^9 \\times ${q1}\\times10^{-6}\\times${q2}\\times10^{-6}}{(${r})^2} = ${n(F)}\\,\\text{N}$.`],
        hint: 'Convert µC to C and cm to m first.',
      }
    },
  },
  {
    id: 'phy-coulomb-ratio',
    name: 'Force when distance changes',
    chapterId: 'phy-12-electric-charges-and-fields',
    topic: "Coulomb's law",
    type: 'mcq',
    difficulty: 'easy',
    formula: 'F \\propto 1/r^2',
    cases: [2, 3, 0.5],
    make: (k, i) => ({
      stem: `The distance between two point charges is made ${k === 0.5 ? 'half' : `${k} times`} the original. The force between them becomes`,
      ...mcq(
        k === 0.5 ? '4 times' : `1/${k * k} times`,
        [
          [k === 0.5 ? '2 times' : `1/${k} times`, 'Uses $F \\propto 1/r$ instead of $1/r^2$.'],
          [k === 0.5 ? '1/4 times' : `${k * k} times`, 'Inverts the inverse-square relation.'],
          ['unchanged', 'Forgets that the force depends on distance.'],
        ],
        i + 1,
      ),
      solution: ['$F \\propto 1/r^2$.', `New force $= 1/(${k})^2 = ${n(1 / (k * k))}$ times the old force.`],
    }),
  },
  {
    id: 'phy-capacitor-energy',
    name: 'Energy stored in a capacitor',
    chapterId: 'phy-12-electrostatic-potential-and-capacitance',
    topic: 'Capacitors',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'U = \\tfrac12 CV^2',
    vary: 1,
    cases: [
      [10, 100],
      [20, 50],
      [5, 200],
      [40, 30],
    ],
    make: ([C, V]) => ({
      stem: `A $${C}\\,\\mu\\text{F}$ capacitor is charged to $${V}\\,\\text{V}$. Find the energy stored in millijoules.`,
      answer: (0.5 * C * V * V) / 1000,
      unit: 'mJ',
      tolerance: 0.05,
      solution: ['$U = \\tfrac12 CV^2$.', `$U = \\tfrac12\\times${C}\\times10^{-6}\\times${V}^2 = ${n((0.5 * C * V * V) / 1e6)}\\,\\text{J} = ${n((0.5 * C * V * V) / 1000)}\\,\\text{mJ}$.`],
    }),
  },
  {
    id: 'phy-cap-series',
    name: 'Capacitors in series',
    chapterId: 'phy-12-electrostatic-potential-and-capacitance',
    topic: 'Capacitors',
    type: 'mcq',
    difficulty: 'medium',
    formula: '\\dfrac1{C} = \\dfrac1{C_1} + \\dfrac1{C_2}',
    vary: 0,
    cases: [
      [3, 6],
      [4, 12],
      [6, 12],
      [10, 15],
    ],
    make: ([a, b], i) => ({
      stem: `Capacitors of $${a}\\,\\mu\\text{F}$ and $${b}\\,\\mu\\text{F}$ are connected in series. The equivalent capacitance is`,
      ...mcq(
        u(n((a * b) / (a + b)), '\\mu F').replace('\\text{\\mu F}', '\\mu\\text{F}'),
        [
          [`$${a + b}\\,\\mu\\text{F}$`, 'Adds them, which is the rule for capacitors in parallel.'],
          [`$${n((a + b) / 2)}\\,\\mu\\text{F}$`, 'Takes the average.'],
          [`$${n((a * b) / (a + b) / 2)}\\,\\mu\\text{F}$`, 'Halves the correct value by mistake.'],
        ],
        i + 3,
      ),
      solution: ['In series, $\\dfrac1C = \\dfrac1{C_1} + \\dfrac1{C_2}$, so $C = \\dfrac{C_1C_2}{C_1 + C_2}$.', `$C = \\dfrac{${a}\\times${b}}{${a + b}} = ${n((a * b) / (a + b))}\\,\\mu\\text{F}$.`],
    }),
  },
  {
    id: 'phy-resistors-parallel',
    name: 'Resistors in parallel',
    chapterId: 'phy-12-current-electricity',
    topic: "Ohm's law and resistivity",
    type: 'numerical',
    difficulty: 'easy',
    formula: 'R = \\dfrac{R_1R_2}{R_1 + R_2}',
    vary: 0,
    cases: [
      [3, 6],
      [4, 12],
      [20, 30],
      [10, 15],
    ],
    make: ([a, b]) => ({
      stem: `Resistors of $${a}\\,\\Omega$ and $${b}\\,\\Omega$ are connected in parallel. Find the equivalent resistance in ohms.`,
      answer: (a * b) / (a + b),
      unit: 'Ω',
      tolerance: 0.01,
      solution: ['For two resistors in parallel, $R = \\dfrac{R_1R_2}{R_1+R_2}$.', `$R = \\dfrac{${a}\\times${b}}{${a + b}} = ${n((a * b) / (a + b))}\\,\\Omega$.`],
      hint: 'The parallel value is always smaller than the smallest resistor.',
    }),
  },
  {
    id: 'phy-terminal-voltage',
    name: 'Terminal voltage of a cell',
    chapterId: 'phy-12-current-electricity',
    topic: 'Cells, EMF and internal resistance',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'V = E - Ir,\\ I = \\dfrac{E}{R + r}',
    vary: 0,
    cases: [
      [12, 0.5, 5.5],
      [6, 1, 5],
      [9, 0.5, 4],
      [24, 2, 10],
    ],
    make: ([E, r, R]) => {
      const I = E / (R + r)
      return {
        stem: `A cell of EMF $${E}\\,\\text{V}$ and internal resistance $${r}\\,\\Omega$ is connected to a $${R}\\,\\Omega$ resistor. Find the terminal voltage in volts.`,
        answer: Number((E - I * r).toFixed(2)),
        unit: 'V',
        tolerance: 0.02,
        solution: [`$I = \\dfrac{E}{R + r} = \\dfrac{${E}}{${R + r}} = ${n(I)}\\,\\text{A}$.`, `$V = E - Ir = ${E} - ${n(I)}\\times${r} = ${n(E - I * r)}\\,\\text{V}$.`],
      }
    },
  },
  {
    id: 'phy-force-wire',
    name: 'Force on a current-carrying wire',
    chapterId: 'phy-12-moving-charges-and-magnetism',
    topic: 'Force on a moving charge',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'F = BIL\\sin\\theta',
    vary: 1,
    cases: [
      [0.5, 2, 0.5],
      [0.2, 5, 1],
      [1.5, 4, 0.2],
      [0.4, 3, 0.5],
    ],
    make: ([B, I, L]) => ({
      stem: `A straight wire $${L}\\,\\text{m}$ long carries $${I}\\,\\text{A}$ at right angles to a uniform magnetic field of $${B}\\,\\text{T}$. Find the force on it in newtons.`,
      answer: B * I * L,
      unit: 'N',
      tolerance: 0.01,
      solution: ['$F = BIL\\sin\\theta$ with $\\theta = 90^\\circ$.', `$F = ${B}\\times${I}\\times${L} = ${n(B * I * L)}\\,\\text{N}$.`],
    }),
  },
  {
    id: 'phy-faraday-emf',
    name: "Induced EMF (Faraday's law)",
    chapterId: 'phy-12-electromagnetic-induction',
    topic: "Faraday's law",
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\varepsilon = N\\dfrac{\\Delta\\Phi}{\\Delta t}',
    vary: 0,
    cases: [
      [100, 0.02, 0.1],
      [200, 0.05, 0.5],
      [50, 0.1, 0.2],
      [500, 0.004, 0.1],
    ],
    make: ([N, dPhi, dt]) => ({
      stem: `The magnetic flux through each turn of a $${N}$-turn coil changes by $${dPhi}\\,\\text{Wb}$ in $${dt}\\,\\text{s}$. Find the average induced EMF in volts.`,
      answer: (N * dPhi) / dt,
      unit: 'V',
      tolerance: 0.05,
      solution: ['$\\varepsilon = N\\dfrac{\\Delta\\Phi}{\\Delta t}$.', `$\\varepsilon = ${N}\\times\\dfrac{${dPhi}}{${dt}} = ${n((N * dPhi) / dt)}\\,\\text{V}$.`],
    }),
  },
  {
    id: 'phy-motional-emf',
    name: 'Motional EMF',
    chapterId: 'phy-12-electromagnetic-induction',
    topic: 'Motional EMF',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\varepsilon = Blv',
    vary: 2,
    cases: [
      [0.5, 1, 4],
      [0.2, 0.5, 10],
      [1, 0.4, 5],
      [0.8, 1.5, 2],
    ],
    make: ([B, l, v]) => ({
      stem: `A $${l}\\,\\text{m}$ rod moves at $${v}\\,\\text{m/s}$ perpendicular to a magnetic field of $${B}\\,\\text{T}$. Find the EMF across its ends in volts.`,
      answer: B * l * v,
      unit: 'V',
      tolerance: 0.01,
      solution: ['$\\varepsilon = Blv$.', `$\\varepsilon = ${B}\\times${l}\\times${v} = ${n(B * l * v)}\\,\\text{V}$.`],
    }),
  },
  {
    id: 'phy-transformer',
    name: 'Transformer output voltage',
    chapterId: 'phy-12-alternating-current',
    topic: 'Transformers',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\dfrac{V_s}{V_p} = \\dfrac{N_s}{N_p}',
    vary: 0,
    cases: [
      [220, 500, 100],
      [220, 200, 2000],
      [110, 400, 1200],
      [240, 1200, 60],
    ],
    make: ([Vp, Np, Ns]) => ({
      stem: `A transformer has $${Np}$ turns in its primary and $${Ns}$ in its secondary. If $${Vp}\\,\\text{V}$ AC is applied to the primary, find the secondary voltage in volts.`,
      answer: (Vp * Ns) / Np,
      unit: 'V',
      tolerance: 0.1,
      solution: ['$\\dfrac{V_s}{V_p} = \\dfrac{N_s}{N_p}$.', `$V_s = ${Vp}\\times\\dfrac{${Ns}}{${Np}} = ${n((Vp * Ns) / Np)}\\,\\text{V}$.`],
    }),
  },
  {
    id: 'phy-lens-formula',
    name: 'Image distance for a convex lens',
    chapterId: 'phy-12-ray-optics-and-optical-instruments',
    topic: 'Refraction and lenses',
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\dfrac1v - \\dfrac1u = \\dfrac1f',
    vary: 0,
    cases: [
      [30, 20],
      [60, 20],
      [15, 10],
      [12, 8],
    ],
    make: ([d, f]) => {
      const v = 1 / (1 / f - 1 / d)
      return {
        stem: `An object is placed $${d}\\,\\text{cm}$ in front of a convex lens of focal length $${f}\\,\\text{cm}$. How far behind the lens, in cm, is the image formed?`,
        answer: Number(v.toFixed(2)),
        unit: 'cm',
        tolerance: 0.1,
        solution: [`With signs, $u = -${d}\\,\\text{cm}$ and $f = +${f}\\,\\text{cm}$.`, `$\\dfrac1v = \\dfrac1f + \\dfrac1u = \\dfrac1{${f}} - \\dfrac1{${d}}$.`, `$v = ${n(v)}\\,\\text{cm}$, a real image behind the lens.`],
        hint: 'Keep the sign convention: distances against the light are negative.',
      }
    },
  },
  {
    id: 'phy-lens-power',
    name: 'Power of a lens',
    chapterId: 'phy-12-ray-optics-and-optical-instruments',
    topic: 'Refraction and lenses',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'P = 1/f\\ (\\text{f in metres})',
    cases: [25, 50, -20, 40],
    make: (f, i) => ({
      stem: `A ${f > 0 ? 'convex' : 'concave'} lens has a focal length of $${f}\\,\\text{cm}$. Its power is`,
      ...mcq(
        `$${n(100 / f)}\\,\\text{D}$`,
        [
          [`$${n(1 / f)}\\,\\text{D}$`, 'Uses the focal length in centimetres instead of metres.'],
          [`$${n(-100 / f)}\\,\\text{D}$`, 'Gets the sign wrong: convex lenses have positive power.'],
          [`$${n(f / 100)}\\,\\text{D}$`, 'Inverts the formula.'],
        ],
        i + 1,
      ),
      solution: ['$P = 1/f$ with $f$ in metres.', `$P = 1/(${n(f / 100)}) = ${n(100 / f)}\\,\\text{D}$.`],
    }),
  },
  {
    id: 'phy-ydse-fringe',
    name: 'Fringe width in YDSE',
    chapterId: 'phy-12-wave-optics',
    topic: "Young's double slit experiment",
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\beta = \\dfrac{\\lambda D}{d}',
    vary: 1,
    cases: [
      [600, 1, 0.3],
      [500, 1, 0.25],
      [600, 2, 0.4],
      [450, 1.5, 0.5],
    ],
    make: ([lam, D, d]) => {
      const b = (lam * D) / (d * 1000)
      return {
        stem: `In Young's double slit experiment, light of wavelength $${lam}\\,\\text{nm}$ falls on slits $${d}\\,\\text{mm}$ apart, and the screen is $${D}\\,\\text{m}$ away. Find the fringe width in millimetres.`,
        answer: Number(b.toFixed(3)),
        unit: 'mm',
        tolerance: 0.02,
        solution: ['$\\beta = \\dfrac{\\lambda D}{d}$.', `$\\beta = \\dfrac{${lam}\\times10^{-9}\\times${D}}{${d}\\times10^{-3}} = ${n(b / 1000, 6)}\\,\\text{m} = ${n(b)}\\,\\text{mm}$.`],
      }
    },
  },
  {
    id: 'phy-photoelectric',
    name: 'Maximum kinetic energy of photoelectrons',
    chapterId: 'phy-12-dual-nature-of-radiation-and-matter',
    topic: "Einstein's equation",
    type: 'numerical',
    difficulty: 'medium',
    formula: 'K_{max} = \\dfrac{hc}{\\lambda} - \\phi',
    cases: [
      [310, 2],
      [248, 3],
      [310, 2.5],
      [248, 2.3],
    ],
    make: ([lam, phi]) => {
      const E = 1240 / lam
      return {
        stem: `Light of wavelength $${lam}\\,\\text{nm}$ falls on a metal with work function $${phi}\\,\\text{eV}$. Find the maximum kinetic energy of the emitted electrons in eV. (Use $hc = 1240\\,\\text{eV nm}$.)`,
        answer: Number((E - phi).toFixed(2)),
        unit: 'eV',
        tolerance: 0.02,
        solution: [`Photon energy $= 1240/${lam} = ${n(E, 2)}\\,\\text{eV}$.`, `$K_{max} = ${n(E, 2)} - ${phi} = ${n(E - phi, 2)}\\,\\text{eV}$.`],
      }
    },
  },
  {
    id: 'phy-de-broglie',
    name: 'de Broglie wavelength ratio',
    chapterId: 'phy-12-dual-nature-of-radiation-and-matter',
    topic: 'de Broglie wavelength',
    type: 'mcq',
    difficulty: 'easy',
    formula: '\\lambda = h/p',
    cases: [2, 3, 4],
    make: (k, i) => ({
      stem: `If the momentum of a particle becomes ${k} times, its de Broglie wavelength becomes`,
      ...mcq(
        `1/${k} times`,
        [
          [`${k} times`, 'Treats wavelength as proportional to momentum.'],
          [`1/${k * k} times`, 'Squares the ratio; that happens with kinetic energy, not momentum.'],
          ['unchanged', 'Forgets that $\\lambda$ depends on momentum.'],
        ],
        i,
      ),
      solution: ['$\\lambda = h/p$, so $\\lambda \\propto 1/p$.', `New wavelength $= 1/${k}$ of the old one.`],
    }),
  },
  {
    id: 'phy-bohr-energy',
    name: 'Energy of the hydrogen atom',
    chapterId: 'phy-12-atoms',
    topic: "Bohr's model",
    type: 'mcq',
    difficulty: 'easy',
    formula: 'E_n = -\\dfrac{13.6}{n^2}\\,\\text{eV}',
    cases: [2, 3, 4],
    make: (k, i) => ({
      stem: `The energy of the electron in the $n = ${k}$ orbit of a hydrogen atom is`,
      ...mcq(
        `$${n(-13.6 / (k * k), 2)}\\,\\text{eV}$`,
        [
          [`$${n(-13.6 / k, 2)}\\,\\text{eV}$`, 'Divides by $n$ instead of $n^2$.'],
          [`$${n(13.6 / (k * k), 2)}\\,\\text{eV}$`, 'Drops the minus sign: bound states have negative energy.'],
          [`$${n(-13.6 * k * k, 1)}\\,\\text{eV}$`, 'Multiplies by $n^2$.'],
        ],
        i + 2,
      ),
      solution: ['$E_n = -13.6/n^2\\,\\text{eV}$.', `$E_${k} = -13.6/${k * k} = ${n(-13.6 / (k * k), 2)}\\,\\text{eV}$.`],
    }),
  },
  {
    id: 'phy-half-life',
    name: 'Fraction left after radioactive decay',
    chapterId: 'phy-12-nuclei',
    topic: 'Radioactivity',
    type: 'mcq',
    difficulty: 'medium',
    formula: 'N = N_0 (1/2)^{t/T_{1/2}}',
    cases: [
      [5, 15],
      [2, 8],
      [10, 20],
      [3, 12],
    ],
    make: ([T, t], i) => {
      const k = t / T
      const pct = 100 / 2 ** k
      return {
        stem: `A radioactive sample has a half-life of ${T} days. What percentage of it is left after ${t} days?`,
        ...mcq(
          `$${n(pct, 2)}\\%$`,
          [
            [`$${n(100 - (100 / k), 2)}\\%$`, 'Treats decay as a straight line instead of halving.'],
            [`$${n(100 / (2 * k), 2)}\\%$`, 'Halves once per half-life count instead of raising to a power.'],
            [`$${n(100 - pct, 2)}\\%$`, 'Gives the part that has decayed, not the part left.'],
          ],
          i,
        ),
        solution: [`$t/T_{1/2} = ${t}/${T} = ${k}$ half-lives.`, `Fraction left $= (1/2)^{${k}} = ${n(1 / 2 ** k, 4)}$, that is $${n(pct, 2)}\\%$.`],
      }
    },
  },
  {
    id: 'phy-logic-gates',
    name: 'Logic gate truth table',
    chapterId: 'phy-12-semiconductor-electronics',
    topic: 'Logic gates',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'Truth tables of AND, OR, NAND, NOR',
    cases: [
      ['NOR', 1, 0],
      ['NAND', 0, 3],
      ['AND', 1, 3],
      ['OR', 0, 0],
    ],
    make: ([g, out, idx]) => {
      const inputs = ['$A=0,\\ B=0$', '$A=0,\\ B=1$', '$A=1,\\ B=0$', '$A=1,\\ B=1$']
      return {
        stem: `For which input does a two-input ${g} gate give an output of ${out}?`,
        options: inputs,
        answer: idx,
        distractors: Object.fromEntries(inputs.map((_, k) => [k, `For this input the ${g} gate gives ${out ? 0 : 1}.`]).filter(([k]) => k !== idx)),
        solution: [`Write the ${g} truth table.`, `Only ${inputs[idx]} gives output ${out}.`],
      }
    },
  },
]

/* ================================================================== CHEMISTRY */

const CHEMISTRY: Template[] = [
  {
    id: 'che-moles-mass',
    name: 'Moles from mass',
    chapterId: 'che-11-some-basic-concepts-of-chemistry',
    topic: 'Mole concept',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'n = \\dfrac{m}{M}',
    vary: 1,
    cases: [
      ['water (H$_2$O)', 36, 18],
      ['carbon dioxide (CO$_2$)', 11, 44],
      ['sodium hydroxide (NaOH)', 4, 40],
      ['oxygen gas (O$_2$)', 64, 32],
    ],
    make: ([name, m, M]) => ({
      stem: `How many moles are there in $${m}\\,\\text{g}$ of ${name}? (Molar mass $= ${M}\\,\\text{g/mol}$.)`,
      answer: m / M,
      unit: 'mol',
      tolerance: 0.01,
      solution: ['$n = m/M$.', `$n = ${m}/${M} = ${n(m / M)}\\,\\text{mol}$.`],
    }),
  },
  {
    id: 'che-molarity',
    name: 'Molarity of a solution',
    chapterId: 'che-11-some-basic-concepts-of-chemistry',
    topic: 'Concentration terms',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'M = \\dfrac{n}{V\\,(\\text{L})}',
    vary: 0,
    cases: [
      [4, 250],
      [8, 500],
      [2, 250],
      [20, 1000],
    ],
    make: ([m, V]) => {
      const mol = m / 40
      return {
        stem: `$${m}\\,\\text{g}$ of NaOH (molar mass $40\\,\\text{g/mol}$) is dissolved to make $${V}\\,\\text{mL}$ of solution. Find the molarity.`,
        answer: Number((mol / (V / 1000)).toFixed(3)),
        unit: 'M',
        tolerance: 0.01,
        solution: [`Moles $= ${m}/40 = ${n(mol)}\\,\\text{mol}$.`, `Volume $= ${V / 1000}\\,\\text{L}$.`, `$M = ${n(mol)}/${V / 1000} = ${n(mol / (V / 1000))}\\,\\text{M}$.`],
        hint: 'Change millilitres to litres.',
      }
    },
  },
  {
    id: 'che-orbitals-shell',
    name: 'Orbitals in a shell',
    chapterId: 'che-11-structure-of-atom',
    topic: 'Quantum numbers',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'Orbitals = n^2,\\ electrons = 2n^2',
    cases: [2, 3, 4],
    make: (k, i) => ({
      stem: `The maximum number of electrons that the shell with principal quantum number $n = ${k}$ can hold is`,
      ...mcq(
        `${2 * k * k}`,
        [
          [`${k * k}`, 'Gives the number of orbitals, not electrons.'],
          [`${2 * k}`, 'Uses $2n$ instead of $2n^2$.'],
          [`${2 * (2 * (k - 1) + 1)}`, 'Counts only the highest subshell.'],
        ],
        i + 1,
      ),
      solution: ['A shell has $n^2$ orbitals, each holding two electrons.', `Maximum electrons $= 2n^2 = ${2 * k * k}$.`],
    }),
  },
  {
    id: 'che-hybridisation',
    name: 'Hybridisation of the central atom',
    chapterId: 'che-11-chemical-bonding-and-molecular-structure',
    topic: 'Hybridisation',
    type: 'mcq',
    difficulty: 'medium',
    formula: 'Steric number → sp, sp², sp³, sp³d, sp³d²',
    cases: [
      ['CH$_4$', 'sp^3'],
      ['BF$_3$', 'sp^2'],
      ['BeCl$_2$', 'sp'],
      ['PCl$_5$', 'sp^3d'],
      ['SF$_6$', 'sp^3d^2'],
    ],
    make: ([mol, h], i) => {
      const all = ['sp', 'sp^2', 'sp^3', 'sp^3d', 'sp^3d^2']
      return {
        stem: `The hybridisation of the central atom in ${mol} is`,
        ...mcq(`$${h}$`, all.filter((x) => x !== h).slice(0, 3).map((x) => [`$${x}$`, 'Count the bond pairs and lone pairs on the central atom again.'] as [string, string]), i),
        solution: ['Steric number = bonded atoms + lone pairs on the central atom.', `For ${mol} this gives $${h}$ hybridisation.`],
      }
    },
  },
  {
    id: 'che-bond-order',
    name: 'Bond order from MO theory',
    chapterId: 'che-11-chemical-bonding-and-molecular-structure',
    topic: 'Molecular orbital theory',
    type: 'mcq',
    difficulty: 'medium',
    formula: '\\text{Bond order} = \\tfrac12(N_b - N_a)',
    cases: [
      ['N$_2$', 3],
      ['O$_2$', 2],
      ['O$_2^{+}$', 2.5],
      ['O$_2^{-}$', 1.5],
    ],
    make: ([mol, bo], i) => ({
      stem: `According to molecular orbital theory, the bond order of ${mol} is`,
      ...mcq(
        `${bo}`,
        [
          [`${bo + 0.5}`, 'Miscounts one electron in the antibonding orbitals.'],
          [`${bo - 1}`, 'Subtracts a whole bond for a single electron.'],
          [`${bo * 2}`, 'Forgets the factor $\\tfrac12$.'],
        ],
        i + 2,
      ),
      solution: ['Bond order $= \\tfrac12(N_b - N_a)$.', `Filling the molecular orbitals for ${mol} gives a bond order of ${bo}.`],
    }),
  },
  {
    id: 'che-gibbs',
    name: 'Gibbs energy change',
    chapterId: 'che-11-thermodynamics',
    topic: 'Gibbs energy',
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\Delta G = \\Delta H - T\\Delta S',
    cases: [
      [-100, -0.2, 300],
      [50, 0.25, 400],
      [-40, 0.1, 298],
      [30, 0.05, 300],
    ],
    make: ([H, S, T]) => {
      const G = H - T * S
      return {
        stem: `For a reaction, $\\Delta H = ${H}\\,\\text{kJ mol}^{-1}$ and $\\Delta S = ${S}\\,\\text{kJ K}^{-1}\\text{mol}^{-1}$. Find $\\Delta G$ at $${T}\\,\\text{K}$ in kJ/mol.`,
        answer: Number(G.toFixed(2)),
        unit: 'kJ/mol',
        tolerance: 0.1,
        solution: ['$\\Delta G = \\Delta H - T\\Delta S$.', `$\\Delta G = ${H} - ${T}\\times(${S}) = ${n(G, 2)}\\,\\text{kJ mol}^{-1}$.`, G < 0 ? 'Negative, so the reaction is spontaneous at this temperature.' : 'Positive, so the reaction is not spontaneous at this temperature.'],
      }
    },
  },
  {
    id: 'che-ph-strong',
    name: 'pH of a strong acid or base',
    chapterId: 'che-11-equilibrium',
    topic: 'Ionic equilibrium and pH',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\text{pH} = -\\log[\\text{H}^+],\\ \\text{pH} + \\text{pOH} = 14',
    cases: [
      ['HCl', 0.01],
      ['HCl', 0.001],
      ['NaOH', 0.01],
      ['NaOH', 0.001],
    ],
    make: ([s, c]) => {
      const p = -Math.log10(c)
      const ph = s === 'HCl' ? p : 14 - p
      return {
        stem: `Find the pH of a $${c}\\,\\text{M}$ solution of ${s} at $25\\,^\\circ\\text{C}$.`,
        answer: Math.round(ph),
        tolerance: 0.05,
        solution: s === 'HCl' ? ['HCl ionises completely: $[\\text{H}^+] = ' + c + '\\,\\text{M}$.', `$\\text{pH} = -\\log(${c}) = ${Math.round(ph)}$.`] : ['NaOH ionises completely: $[\\text{OH}^-] = ' + c + '\\,\\text{M}$.', `$\\text{pOH} = ${Math.round(p)}$, so $\\text{pH} = 14 - ${Math.round(p)} = ${Math.round(ph)}$.`],
      }
    },
  },
  {
    id: 'che-kc',
    name: 'Equilibrium constant',
    chapterId: 'che-11-equilibrium',
    topic: 'Chemical Equilibrium',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'K_c = \\dfrac{[C]}{[A][B]}',
    vary: 0,
    cases: [
      [0.6, 0.2, 0.3],
      [0.4, 0.1, 0.2],
      [0.9, 0.3, 0.5],
      [0.12, 0.2, 0.3],
    ],
    make: ([C, A, B]) => ({
      stem: `For $\\text{A} + \\text{B} \\rightleftharpoons \\text{C}$, the equilibrium concentrations are $[\\text{A}] = ${A}$, $[\\text{B}] = ${B}$ and $[\\text{C}] = ${C}\\,\\text{mol L}^{-1}$. Find $K_c$.`,
      answer: Number((C / (A * B)).toFixed(3)),
      tolerance: 0.02,
      solution: ['$K_c = \\dfrac{[\\text{C}]}{[\\text{A}][\\text{B}]}$.', `$K_c = \\dfrac{${C}}{${A}\\times${B}} = ${n(C / (A * B))}$.`],
    }),
  },
  {
    id: 'che-oxidation-number',
    name: 'Oxidation number',
    chapterId: 'che-11-redox-reactions',
    topic: 'Oxidation number',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'Sum of oxidation numbers = charge',
    cases: [
      ['Mn in KMnO$_4$', 7],
      ['Cr in K$_2$Cr$_2$O$_7$', 6],
      ['S in H$_2$SO$_4$', 6],
      ['N in HNO$_3$', 5],
    ],
    make: ([what, ox], i) => ({
      stem: `The oxidation number of ${what} is`,
      ...mcq(
        `$+${ox}$`,
        [
          [`$+${ox - 1}$`, 'One oxygen or hydrogen was left out of the sum.'],
          [`$+${ox + 1}$`, 'One oxygen too many in the sum.'],
          [`$-${ox}$`, 'Sign error: the metal or central atom is positive here.'],
        ],
        i + 1,
      ),
      solution: ['Oxygen is $-2$, hydrogen $+1$, K $+1$; the total equals the charge of the species (zero here).', `Solving gives $+${ox}$.`],
    }),
  },
  {
    id: 'che-freezing-point',
    name: 'Depression in freezing point',
    chapterId: 'che-12-solutions',
    topic: 'Colligative properties',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\Delta T_f = K_f\\, m',
    vary: 0,
    cases: [0.1, 0.2, 0.5, 1],
    make: (m) => ({
      stem: `A non-electrolyte is dissolved in water to give a $${m}\\,\\text{molal}$ solution. Find the depression in freezing point in kelvin. ($K_f$ for water $= 1.86\\,\\text{K kg mol}^{-1}$.)`,
      answer: Number((1.86 * m).toFixed(3)),
      unit: 'K',
      tolerance: 0.01,
      solution: ['$\\Delta T_f = K_f\\, m$ (van \'t Hoff factor 1 for a non-electrolyte).', `$\\Delta T_f = 1.86\\times${m} = ${n(1.86 * m)}\\,\\text{K}$.`],
    }),
  },
  {
    id: 'che-cell-emf',
    name: 'Standard cell potential',
    chapterId: 'che-12-electrochemistry',
    topic: 'Electrochemical cells',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'E^\\circ_{cell} = E^\\circ_{cathode} - E^\\circ_{anode}',
    cases: [
      ['Cu', 0.34, 'Zn', -0.76],
      ['Ag', 0.8, 'Cu', 0.34],
      ['Cu', 0.34, 'Fe', -0.44],
      ['Ag', 0.8, 'Zn', -0.76],
    ],
    make: ([c, ec, a, ea]) => ({
      stem: `Find $E^\\circ_{\\text{cell}}$ in volts for a cell made from ${a} and ${c} electrodes. ($E^\\circ_{\\text{${c}}^{n+}/\\text{${c}}} = ${ec}\\,\\text{V}$, $E^\\circ_{\\text{${a}}^{n+}/\\text{${a}}} = ${ea}\\,\\text{V}$.)`,
      answer: Number((ec - ea).toFixed(2)),
      unit: 'V',
      tolerance: 0.01,
      solution: [`The electrode with the higher reduction potential (${c}) is the cathode.`, `$E^\\circ_{\\text{cell}} = ${ec} - (${ea}) = ${n(ec - ea, 2)}\\,\\text{V}$.`],
    }),
  },
  {
    id: 'che-first-order-half-life',
    name: 'Half-life of a first-order reaction',
    chapterId: 'che-12-chemical-kinetics',
    topic: 'Half-life',
    type: 'numerical',
    difficulty: 'easy',
    formula: 't_{1/2} = \\dfrac{0.693}{k}',
    vary: 0,
    cases: [0.0693, 0.01386, 0.00693, 0.1386],
    make: (k) => ({
      stem: `The rate constant of a first-order reaction is $${k}\\,\\text{min}^{-1}$. Find its half-life in minutes.`,
      answer: Number((0.693 / k).toFixed(2)),
      unit: 'min',
      tolerance: 0.1,
      solution: ['For first order, $t_{1/2} = 0.693/k$.', `$t_{1/2} = 0.693/${k} = ${n(0.693 / k, 2)}\\,\\text{min}$.`],
      hint: 'The half-life of a first-order reaction does not depend on concentration.',
    }),
  },
  {
    id: 'che-order-from-rate',
    name: 'Order from the change in rate',
    chapterId: 'che-12-chemical-kinetics',
    topic: 'Rate law and order',
    type: 'mcq',
    difficulty: 'medium',
    formula: '\\text{rate} = k[A]^x',
    cases: [
      [2, 4, 2],
      [3, 9, 2],
      [2, 2, 1],
      [2, 1, 0],
    ],
    make: ([cf, rf, x], i) => ({
      stem: `When the concentration of the only reactant is made ${cf} times, the rate becomes ${rf === 1 ? 'unchanged' : `${rf} times`}. The order of the reaction is`,
      ...mcq(
        ['zero', 'first', 'second', 'third'][x],
        [0, 1, 2, 3].filter((k) => k !== x).map((k) => [['zero', 'first', 'second', 'third'][k], `That order would make the rate ${cf ** k} times.`] as [string, string]),
        i,
      ),
      solution: [`$\\dfrac{\\text{new rate}}{\\text{old rate}} = ${cf}^x = ${rf}$.`, `So $x = ${x}$.`],
    }),
  },
  {
    id: 'che-complex-ox',
    name: 'Oxidation state in a complex',
    chapterId: 'che-12-coordination-compounds',
    topic: 'Werner theory and nomenclature',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'metal + Σ ligand charges = complex charge',
    cases: [
      ['$[\\text{Fe(CN)}_6]^{4-}$', 2],
      ['$[\\text{Co(NH}_3)_6]^{3+}$', 3],
      ['$[\\text{Ni(CO)}_4]$', 0],
      ['$[\\text{Cu(NH}_3)_4]^{2+}$', 2],
    ],
    make: ([cx, ox], i) => ({
      stem: `The oxidation state of the central metal in ${cx} is`,
      ...mcq(
        ox === 0 ? '$0$' : `$+${ox}$`,
        [0, 1, 2, 3, 4].filter((k) => k !== ox).slice(0, 3).map((k) => [k === 0 ? '$0$' : `$+${k}$`, 'Check the charge of each ligand: CN⁻ is −1, NH₃ and CO are neutral.'] as [string, string]),
        i + 3,
      ),
      solution: ['Metal oxidation state + total ligand charge = charge on the complex.', `This gives ${ox === 0 ? '0' : `+${ox}`}.`],
    }),
  },
]

/* ================================================================== MATHS */

const nCr = (a: number, b: number) => {
  let r = 1
  for (let k = 1; k <= b; k++) r = (r * (a - b + k)) / k
  return Math.round(r)
}

const MATHS: Template[] = [
  {
    id: 'mat-sets-union',
    name: 'Size of a union',
    chapterId: 'mat-11-sets',
    topic: 'Operations on sets',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'n(A\\cup B) = n(A) + n(B) - n(A\\cap B)',
    vary: 0,
    cases: [
      [40, 25, 10],
      [60, 45, 20],
      [35, 30, 15],
      [50, 22, 7],
    ],
    make: ([a, b, c]) => ({
      stem: `In a class, ${a} students like cricket, ${b} like football and ${c} like both. How many like at least one of the two?`,
      answer: a + b - c,
      tolerance: 0,
      solution: ['$n(A\\cup B) = n(A) + n(B) - n(A\\cap B)$.', `$= ${a} + ${b} - ${c} = ${a + b - c}$.`],
    }),
  },
  {
    id: 'mat-ncr',
    name: 'Choosing a committee',
    chapterId: 'mat-11-permutations-and-combinations',
    topic: 'Combinations',
    type: 'numerical',
    difficulty: 'easy',
    formula: '{}^nC_r = \\dfrac{n!}{r!(n-r)!}',
    vary: 0,
    cases: [
      [6, 2],
      [8, 3],
      [10, 3],
      [7, 4],
    ],
    make: ([a, b]) => ({
      stem: `In how many ways can a committee of ${b} be chosen from ${a} people?`,
      answer: nCr(a, b),
      tolerance: 0,
      solution: ['Order does not matter, so use combinations.', `${'$'}{}^{${a}}C_{${b}} = ${nCr(a, b)}$.`],
    }),
  },
  {
    id: 'mat-npr',
    name: 'Arrangements',
    chapterId: 'mat-11-permutations-and-combinations',
    topic: 'Permutations',
    type: 'mcq',
    difficulty: 'easy',
    formula: '{}^nP_r = \\dfrac{n!}{(n-r)!}',
    cases: [
      [5, 3],
      [6, 2],
      [7, 3],
    ],
    make: ([a, b], i) => {
      let p = 1
      for (let k = 0; k < b; k++) p *= a - k
      return {
        stem: `How many different ${b}-letter arrangements can be made from ${a} different letters, without repetition?`,
        ...mcq(
          `${p}`,
          [
            [`${nCr(a, b)}`, 'Uses combinations, which ignore order.'],
            [`${a ** b}`, 'Allows letters to repeat.'],
            [`${p / b}`, 'Divides by $r$ for no reason.'],
          ],
          i + 1,
        ),
        solution: ['Order matters, so use permutations.', `${'$'}{}^{${a}}P_{${b}} = ${p}$.`],
      }
    },
  },
  {
    id: 'mat-binomial-coeff',
    name: 'Coefficient in a binomial expansion',
    chapterId: 'mat-11-binomial-theorem',
    topic: 'General and middle terms',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'T_{r+1} = {}^nC_r\\, x^r',
    vary: 0,
    cases: [
      [6, 2],
      [8, 3],
      [10, 2],
      [7, 5],
    ],
    make: ([a, b]) => ({
      stem: `Find the coefficient of $x^{${b}}$ in the expansion of $(1 + x)^{${a}}$.`,
      answer: nCr(a, b),
      tolerance: 0,
      solution: [`The term in $x^${b}$ is ${'$'}{}^{${a}}C_{${b}}x^{${b}}$.`, `Coefficient $= ${nCr(a, b)}$.`],
    }),
  },
  {
    id: 'mat-ap-sum',
    name: 'Sum of an AP',
    chapterId: 'mat-11-sequences-and-series',
    topic: 'Arithmetic progression',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'S_n = \\tfrac n2\\,[2a + (n-1)d]',
    vary: 2,
    cases: [
      [3, 4, 10],
      [5, 2, 20],
      [1, 3, 15],
      [10, -2, 8],
    ],
    make: ([a, d, k]) => ({
      stem: `Find the sum of the first ${k} terms of the arithmetic progression $${a}, ${a + d}, ${a + 2 * d}, \\dots$`,
      answer: (k / 2) * (2 * a + (k - 1) * d),
      tolerance: 0,
      solution: [`$a = ${a}$, $d = ${d}$, $n = ${k}$.`, `$S_n = \\tfrac{${k}}{2}[2(${a}) + ${k - 1}(${d})] = ${(k / 2) * (2 * a + (k - 1) * d)}$.`],
    }),
  },
  {
    id: 'mat-gp-sum',
    name: 'Sum of a GP',
    chapterId: 'mat-11-sequences-and-series',
    topic: 'Geometric progression',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'S_n = a\\dfrac{r^n - 1}{r - 1}',
    vary: 0,
    cases: [
      [2, 3, 4],
      [1, 2, 8],
      [3, 2, 5],
      [5, 3, 3],
    ],
    make: ([a, r, k]) => ({
      stem: `Find the sum of the first ${k} terms of the geometric progression $${a}, ${a * r}, ${a * r * r}, \\dots$`,
      answer: (a * (r ** k - 1)) / (r - 1),
      tolerance: 0,
      solution: [`$a = ${a}$, $r = ${r}$, $n = ${k}$.`, `$S_n = ${a}\\cdot\\dfrac{${r}^{${k}} - 1}{${r} - 1} = ${(a * (r ** k - 1)) / (r - 1)}$.`],
    }),
  },
  {
    id: 'mat-point-line-distance',
    name: 'Distance of a point from a line',
    chapterId: 'mat-11-straight-lines',
    topic: 'Distance of a point from a line',
    type: 'numerical',
    difficulty: 'medium',
    formula: 'd = \\dfrac{|ax_0 + by_0 + c|}{\\sqrt{a^2 + b^2}}',
    cases: [
      [3, 4, -5, 2, 1],
      [3, 4, 10, 1, 1],
      [6, 8, -20, 0, 0],
      [5, 12, 0, 1, 2],
    ],
    make: ([a, b, c, x, y]) => {
      const d = Math.abs(a * x + b * y + c) / Math.sqrt(a * a + b * b)
      return {
        stem: `Find the distance of the point $(${x}, ${y})$ from the line $${a}x + ${b}y ${c < 0 ? '-' : '+'} ${Math.abs(c)} = 0$.`,
        answer: Number(d.toFixed(3)),
        tolerance: 0.01,
        solution: ['$d = \\dfrac{|ax_0 + by_0 + c|}{\\sqrt{a^2+b^2}}$.', `$d = \\dfrac{|${a}(${x}) + ${b}(${y}) ${c < 0 ? '-' : '+'} ${Math.abs(c)}|}{${Math.sqrt(a * a + b * b)}} = ${n(d)}$.`],
      }
    },
  },
  {
    id: 'mat-complex-modulus',
    name: 'Modulus of a complex number',
    chapterId: 'mat-11-complex-numbers-and-quadratic-equations',
    topic: 'Modulus and argument',
    type: 'numerical',
    difficulty: 'easy',
    formula: '|a + ib| = \\sqrt{a^2 + b^2}',
    vary: 'all',
    cases: [
      [3, 4],
      [5, -12],
      [-6, 8],
      [8, 15],
    ],
    make: ([a, b]) => ({
      stem: `Find $|z|$ for $z = ${a} ${b < 0 ? '-' : '+'} ${Math.abs(b)}i$.`,
      answer: Math.sqrt(a * a + b * b),
      tolerance: 0,
      solution: ['$|a+ib| = \\sqrt{a^2+b^2}$.', `$|z| = \\sqrt{${a * a} + ${b * b}} = ${Math.sqrt(a * a + b * b)}$.`],
    }),
  },
  {
    id: 'mat-roots-squares',
    name: 'Sum of squares of roots',
    chapterId: 'mat-11-complex-numbers-and-quadratic-equations',
    topic: 'Quadratic equations',
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\alpha^2 + \\beta^2 = (\\alpha+\\beta)^2 - 2\\alpha\\beta',
    vary: 'all',
    cases: [
      [2, 5],
      [1, 6],
      [3, 4],
      [-2, 7],
    ],
    make: ([p, q]) => {
      const s = p + q
      const pr = p * q
      return {
        stem: `If $\\alpha$ and $\\beta$ are the roots of $x^2 ${s < 0 ? '+' : '-'} ${Math.abs(s)}x ${pr < 0 ? '-' : '+'} ${Math.abs(pr)} = 0$, find $\\alpha^2 + \\beta^2$.`,
        answer: s * s - 2 * pr,
        tolerance: 0,
        solution: [`$\\alpha + \\beta = ${s}$, $\\alpha\\beta = ${pr}$.`, `$\\alpha^2 + \\beta^2 = (${s})^2 - 2(${pr}) = ${s * s - 2 * pr}$.`],
        hint: 'You do not need the roots themselves.',
      }
    },
  },
  {
    id: 'mat-limit-power',
    name: 'Standard limit',
    chapterId: 'mat-11-limits-and-derivatives',
    topic: 'Standard limits',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\lim_{x\\to a}\\dfrac{x^n - a^n}{x - a} = na^{n-1}',
    vary: 1,
    cases: [
      [3, 2],
      [4, 1],
      [2, 5],
      [5, 2],
    ],
    make: ([k, a]) => ({
      stem: `Evaluate $\\displaystyle\\lim_{x\\to ${a}} \\dfrac{x^{${k}} - ${a ** k}}{x - ${a}}$.`,
      answer: k * a ** (k - 1),
      tolerance: 0,
      solution: ['Use $\\lim_{x\\to a}\\dfrac{x^n - a^n}{x - a} = na^{n-1}$.', `$= ${k}\\times${a}^{${k - 1}} = ${k * a ** (k - 1)}$.`],
    }),
  },
  {
    id: 'mat-limit-sin',
    name: 'Limit of sin(kx)/x',
    chapterId: 'mat-11-limits-and-derivatives',
    topic: 'Standard limits',
    type: 'mcq',
    difficulty: 'easy',
    formula: '\\lim_{x\\to0}\\dfrac{\\sin x}{x} = 1',
    cases: [3, 5, 7],
    make: (k, i) => ({
      stem: `$\\displaystyle\\lim_{x\\to0} \\dfrac{\\sin ${k}x}{x}$ equals`,
      ...mcq(
        `$${k}$`,
        [
          ['$1$', 'Applies $\\sin x/x \\to 1$ without adjusting for $kx$.'],
          [`$1/${k}$`, 'Divides by $k$ instead of multiplying.'],
          ['$0$', 'Substitutes $x = 0$ in the numerator only.'],
        ],
        i + 2,
      ),
      solution: [`Write $\\dfrac{\\sin ${k}x}{x} = ${k}\\cdot\\dfrac{\\sin ${k}x}{${k}x}$.`, `As $x \\to 0$, this tends to $${k}\\times1 = ${k}$.`],
    }),
  },
  {
    id: 'mat-derivative-at-point',
    name: 'Derivative of a polynomial at a point',
    chapterId: 'mat-12-continuity-and-differentiability',
    topic: 'Chain rule',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\dfrac{d}{dx}x^n = nx^{n-1}',
    cases: [
      [2, 3, -4, 1],
      [1, -2, 5, 2],
      [3, 0, -1, -1],
      [1, 1, 1, 3],
    ],
    make: ([a, b, c, x]) => {
      const d = 3 * a * x * x + 2 * b * x + c
      return {
        stem: `If $f(x) = ${a}x^3 ${b < 0 ? '-' : '+'} ${Math.abs(b)}x^2 ${c < 0 ? '-' : '+'} ${Math.abs(c)}x$, find $f'(${x})$.`,
        answer: d,
        tolerance: 0,
        solution: [`$f'(x) = ${3 * a}x^2 ${2 * b < 0 ? '-' : '+'} ${Math.abs(2 * b)}x ${c < 0 ? '-' : '+'} ${Math.abs(c)}$.`, `$f'(${x}) = ${d}$.`],
      }
    },
  },
  {
    id: 'mat-maximum-quadratic',
    name: 'Maximum of a quadratic',
    chapterId: 'mat-12-application-of-derivatives',
    topic: 'Maxima and minima',
    type: 'numerical',
    difficulty: 'medium',
    formula: "f'(x) = 0,\\ f''(x) < 0",
    vary: 0,
    cases: [
      [4, 1],
      [6, -2],
      [10, 5],
      [8, 0],
    ],
    make: ([b, c]) => ({
      stem: `Find the maximum value of $f(x) = -x^2 + ${b}x ${c < 0 ? '-' : '+'} ${Math.abs(c)}$.`,
      answer: c + (b * b) / 4,
      tolerance: 0,
      solution: [`$f'(x) = -2x + ${b} = 0 \\Rightarrow x = ${b / 2}$, and $f''(x) = -2 < 0$, so it is a maximum.`, `$f(${b / 2}) = ${c + (b * b) / 4}$.`],
    }),
  },
  {
    id: 'mat-rate-area',
    name: 'Rate of change of area',
    chapterId: 'mat-12-application-of-derivatives',
    topic: 'Rate of change',
    type: 'mcq',
    difficulty: 'medium',
    formula: '\\dfrac{dA}{dt} = 2\\pi r\\dfrac{dr}{dt}',
    cases: [
      [5, 2],
      [4, 3],
      [10, 0.5],
    ],
    make: ([r, k], i) => ({
      stem: `The radius of a circle grows at $${k}\\,\\text{cm/s}$. How fast is its area growing when the radius is $${r}\\,\\text{cm}$?`,
      ...mcq(
        `$${n(2 * r * k)}\\pi\\,\\text{cm}^2/\\text{s}$`,
        [
          [`$${n(r * k)}\\pi\\,\\text{cm}^2/\\text{s}$`, 'Forgets the 2 from differentiating $r^2$.'],
          [`$${n(r * r * k)}\\pi\\,\\text{cm}^2/\\text{s}$`, 'Multiplies the area by the rate instead of differentiating.'],
          [`$${n(2 * r)}\\pi\\,\\text{cm}^2/\\text{s}$`, 'Leaves out $dr/dt$.'],
        ],
        i + 1,
      ),
      solution: ['$A = \\pi r^2 \\Rightarrow \\dfrac{dA}{dt} = 2\\pi r\\dfrac{dr}{dt}$.', `$= 2\\pi(${r})(${k}) = ${n(2 * r * k)}\\pi\\,\\text{cm}^2/\\text{s}$.`],
    }),
  },
  {
    id: 'mat-definite-power',
    name: 'Definite integral of a power',
    chapterId: 'mat-12-integrals',
    topic: 'Definite Integrals',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\int_0^a x^n\\,dx = \\dfrac{a^{n+1}}{n+1}',
    vary: 1,
    cases: [
      [1, 4],
      [2, 3],
      [3, 2],
      [2, 6],
    ],
    make: ([k, a]) => ({
      stem: `Evaluate $\\displaystyle\\int_0^{${a}} x^{${k}}\\,dx$.`,
      answer: a ** (k + 1) / (k + 1),
      tolerance: 0.01,
      solution: [`$\\int x^{${k}}dx = \\dfrac{x^{${k + 1}}}{${k + 1}}$.`, `Value $= \\dfrac{${a}^{${k + 1}}}{${k + 1}} - 0 = ${n(a ** (k + 1) / (k + 1))}$.`],
    }),
  },
  {
    id: 'mat-area-line-parabola',
    name: 'Area between a line and a parabola',
    chapterId: 'mat-12-application-of-integrals',
    topic: 'Area between two curves',
    type: 'mcq',
    difficulty: 'hard',
    formula: '\\int_0^k (kx - x^2)\\,dx = \\dfrac{k^3}{6}',
    cases: [1, 2, 3],
    make: (k, i) => {
      const frac = k === 1 ? '\\dfrac16' : k === 2 ? '\\dfrac43' : '\\dfrac92'
      return {
        stem: `The area enclosed between $y = ${k === 1 ? '' : k}x$ and $y = x^2$ is`,
        ...mcq(
          `$${frac}$`,
          [
            [`$${k === 1 ? '\\dfrac13' : k === 2 ? '\\dfrac83' : '9'}$`, 'Finds only the area under the parabola.'],
            [`$${k === 1 ? '\\dfrac12' : k === 2 ? '2' : '\\dfrac92\\cdot\\dfrac{1}{3}'}$`, 'Finds only the area under the line, or subtracts in the wrong order.'],
            [`$${k === 1 ? '\\dfrac56' : k === 2 ? '4' : '27'}$`, 'Adds the two areas instead of subtracting.'],
          ],
          i,
        ),
        solution: [`The curves meet at $x = 0$ and $x = ${k}$.`, `Area $= \\int_0^{${k}} (${k === 1 ? '' : k}x - x^2)\\,dx = \\dfrac{${k}^3}{2} - \\dfrac{${k}^3}{3} = ${frac}$.`],
      }
    },
  },
  {
    id: 'mat-det-2x2',
    name: '2×2 determinant',
    chapterId: 'mat-12-determinants',
    topic: 'Properties of determinants',
    type: 'numerical',
    difficulty: 'easy',
    formula: '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc',
    vary: 0,
    cases: [
      [3, 2, 5, 4],
      [2, -1, 3, 5],
      [7, 3, 4, 2],
      [-2, 6, 1, 4],
    ],
    make: ([a, b, c, d]) => ({
      stem: `Evaluate $\\begin{vmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{vmatrix}$.`,
      answer: a * d - b * c,
      tolerance: 0,
      solution: ['$\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc$.', `$= (${a})(${d}) - (${b})(${c}) = ${a * d - b * c}$.`],
    }),
  },
  {
    id: 'mat-det-scalar',
    name: 'Determinant of kA',
    chapterId: 'mat-12-determinants',
    topic: 'Properties of determinants',
    type: 'mcq',
    difficulty: 'medium',
    formula: '|kA| = k^n|A|',
    cases: [
      [3, 2, 5],
      [3, 3, 2],
      [2, 3, 4],
    ],
    make: ([ord, k, det], i) => ({
      stem: `$A$ is a ${ord}×${ord} matrix with $|A| = ${det}$. Then $|${k}A|$ equals`,
      ...mcq(
        `${k ** ord * det}`,
        [
          [`${k * det}`, 'Multiplies by $k$ once, but every row gets multiplied.'],
          [`${k * k * det}`, `Uses $k^2$, which is only right for a 2×2 matrix.`],
          [`${k ** ord + det}`, 'Adds instead of multiplying.'],
        ],
        i + 1,
      ),
      solution: [`For an ${ord}×${ord} matrix, $|kA| = k^${ord}|A|$.`, `$= ${k}^${ord}\\times${det} = ${k ** ord * det}$.`],
    }),
  },
  {
    id: 'mat-dice-sum',
    name: 'Probability with two dice',
    chapterId: 'mat-11-probability',
    topic: 'Axiomatic probability',
    type: 'mcq',
    difficulty: 'easy',
    formula: 'P(E) = \\dfrac{n(E)}{n(S)}',
    cases: [
      [7, 6, '\\dfrac16'],
      [8, 5, '\\dfrac{5}{36}'],
      [5, 4, '\\dfrac19'],
      [10, 3, '\\dfrac{1}{12}'],
    ],
    make: ([s, c, f], i) => ({
      stem: `Two fair dice are thrown. The probability that the sum is ${s} is`,
      ...mcq(
        `$${f}$`,
        [
          ['$\\dfrac{1}{11}$', 'Treats the 11 possible sums as equally likely.'],
          [`$\\dfrac{${c}}{12}$`, 'Uses 12 outcomes instead of 36.'],
          [`$\\dfrac{${c + 1}}{36}$`, 'Counts one pair twice.'],
        ],
        i,
      ),
      solution: ['There are $6\\times6 = 36$ equally likely outcomes.', `${c} of them give a sum of ${s}, so $P = ${c}/36 = ${f}$.`],
    }),
  },
  {
    id: 'mat-conditional',
    name: 'Conditional probability',
    chapterId: 'mat-12-probability',
    topic: 'Conditional probability',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'P(A|B) = \\dfrac{P(A\\cap B)}{P(B)}',
    cases: [
      [0.2, 0.5],
      [0.12, 0.4],
      [0.3, 0.6],
      [0.15, 0.25],
    ],
    make: ([ab, b]) => ({
      stem: `If $P(A\\cap B) = ${ab}$ and $P(B) = ${b}$, find $P(A\\mid B)$.`,
      answer: Number((ab / b).toFixed(3)),
      tolerance: 0.005,
      solution: ['$P(A\\mid B) = \\dfrac{P(A\\cap B)}{P(B)}$.', `$= ${ab}/${b} = ${n(ab / b)}$.`],
    }),
  },
  {
    id: 'mat-perpendicular-vectors',
    name: 'Perpendicular vectors',
    chapterId: 'mat-12-vector-algebra',
    topic: 'Dot product',
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\vec a\\cdot\\vec b = 0',
    cases: [
      [1, 2, 3, 1, -1],
      [2, 3, -1, 4, 2],
      [3, 1, 2, -2, 1],
      [1, 4, 1, 2, -2],
    ],
    make: ([a1, a3, b1, b2, b3]) => {
      // (a1, λ, a3) · (b1, b2, b3) = 0  →  λ = −(a1 b1 + a3 b3) / b2
      const lam = -(a1 * b1 + a3 * b3) / b2
      return {
        stem: `Find $\\lambda$ if $\\vec a = ${a1}\\hat i + \\lambda\\hat j + ${a3}\\hat k$ is perpendicular to $\\vec b = ${b1}\\hat i ${b2 < 0 ? '-' : '+'} ${Math.abs(b2)}\\hat j ${b3 < 0 ? '-' : '+'} ${Math.abs(b3)}\\hat k$.`,
        answer: Number(lam.toFixed(3)),
        tolerance: 0.01,
        solution: ['Perpendicular means $\\vec a\\cdot\\vec b = 0$.', `$${a1}(${b1}) + \\lambda(${b2}) + ${a3}(${b3}) = 0 \\Rightarrow \\lambda = ${n(lam)}$.`],
      }
    },
  },
  {
    id: 'mat-distance-3d',
    name: 'Distance between two points in space',
    chapterId: 'mat-11-introduction-to-three-dimensional-geometry',
    topic: 'Distance and section formula',
    type: 'numerical',
    difficulty: 'easy',
    formula: 'd = \\sqrt{\\Delta x^2 + \\Delta y^2 + \\Delta z^2}',
    vary: 'all',
    cases: [
      [1, 2, 2],
      [2, 3, 6],
      [1, 4, 8],
      [2, 6, 9],
    ],
    make: ([dx, dy, dz]) => ({
      stem: `Find the distance between $(1, 1, 1)$ and $(${1 + dx}, ${1 + dy}, ${1 + dz})$.`,
      answer: Math.sqrt(dx * dx + dy * dy + dz * dz),
      tolerance: 0,
      solution: ['$d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2 + (z_2-z_1)^2}$.', `$d = \\sqrt{${dx * dx} + ${dy * dy} + ${dz * dz}} = ${Math.sqrt(dx * dx + dy * dy + dz * dz)}$.`],
    }),
  },
  {
    id: 'mat-variance-naturals',
    name: 'Variance of the first n natural numbers',
    chapterId: 'mat-11-statistics',
    topic: 'Variance and standard deviation',
    type: 'numerical',
    difficulty: 'medium',
    formula: '\\sigma^2 = \\dfrac{n^2 - 1}{12}',
    vary: 0,
    cases: [5, 7, 11, 9],
    make: (k) => ({
      stem: `Find the variance of the first ${k} natural numbers.`,
      answer: Number(((k * k - 1) / 12).toFixed(3)),
      tolerance: 0.01,
      solution: ['For $1, 2, \\dots, n$: $\\sigma^2 = \\dfrac{n^2-1}{12}$.', `$\\sigma^2 = \\dfrac{${k}^2 - 1}{12} = ${n((k * k - 1) / 12)}$.`],
    }),
  },
  {
    id: 'mat-radian',
    name: 'Degrees to radians',
    chapterId: 'mat-11-trigonometric-functions',
    topic: 'Radian measure',
    type: 'mcq',
    difficulty: 'easy',
    formula: '\\theta_{rad} = \\theta^\\circ \\times \\dfrac{\\pi}{180}',
    cases: [
      [120, '\\dfrac{2\\pi}{3}'],
      [135, '\\dfrac{3\\pi}{4}'],
      [210, '\\dfrac{7\\pi}{6}'],
      [300, '\\dfrac{5\\pi}{3}'],
    ],
    make: ([deg, rad], i) => {
      const all = ['\\dfrac{2\\pi}{3}', '\\dfrac{3\\pi}{4}', '\\dfrac{7\\pi}{6}', '\\dfrac{5\\pi}{3}', '\\dfrac{5\\pi}{6}']
      return {
        stem: `$${deg}^\\circ$ in radians is`,
        ...mcq(`$${rad}$`, all.filter((x) => x !== rad).slice(0, 3).map((x) => [`$${x}$`, 'Multiply degrees by $\\pi/180$ and simplify again.'] as [string, string]), i + 1),
        solution: ['Radians $=$ degrees $\\times \\dfrac{\\pi}{180}$.', `$${deg}\\times\\dfrac{\\pi}{180} = ${rad}$.`],
      }
    },
  },
]

/* ================================================================== CONCEPTUAL MCQS */

/** [chapterId, topic name, difficulty, stem, options, answer index, solution line] */
type Fact = [string, string, Difficulty, string, [string, string, string, string], number, string]

const FACTS: Fact[] = [
  // Biology 11
  ['bio-11-the-living-world', 'Taxonomic categories', 'easy', 'The system of binomial nomenclature was introduced by', ['Carolus Linnaeus', 'R. H. Whittaker', 'Charles Darwin', 'Gregor Mendel'], 0, 'Linnaeus gave every species a two-part name: genus and species.'],
  ['bio-11-biological-classification', 'Five kingdom classification', 'easy', 'The five kingdom classification was proposed by', ['Carolus Linnaeus', 'R. H. Whittaker', 'Ernst Haeckel', 'Aristotle'], 1, 'R. H. Whittaker proposed it in 1969: Monera, Protista, Fungi, Plantae and Animalia.'],
  ['bio-11-cell-the-unit-of-life', 'Cell organelles', 'easy', 'The site of aerobic respiration in a eukaryotic cell is the', ['Golgi apparatus', 'ribosome', 'mitochondrion', 'lysosome'], 2, 'Mitochondria carry out the Krebs cycle and oxidative phosphorylation.'],
  ['bio-11-cell-the-unit-of-life', 'Prokaryotic and eukaryotic cells', 'easy', 'Ribosomes of prokaryotic cells are of the type', ['80S', '70S', '60S', '90S'], 1, 'Prokaryotes have 70S ribosomes (50S + 30S); eukaryotes have 80S in the cytoplasm.'],
  ['bio-11-cell-the-unit-of-life', 'Cell organelles', 'easy', 'Which organelle packages proteins and sends them out of the cell?', ['Golgi apparatus', 'Smooth endoplasmic reticulum', 'Centrosome', 'Nucleolus'], 0, 'The Golgi apparatus modifies, packages and secretes proteins.'],
  ['bio-11-cell-cycle-and-cell-division', 'Mitosis', 'easy', 'Chromosomes line up at the equator of the cell during', ['prophase', 'metaphase', 'anaphase', 'telophase'], 1, 'At metaphase the chromosomes align on the metaphase plate.'],
  ['bio-11-cell-cycle-and-cell-division', 'Meiosis', 'medium', 'Crossing over takes place during', ['leptotene', 'zygotene', 'pachytene', 'diplotene'], 2, 'Crossing over between non-sister chromatids happens at pachytene of prophase I.'],
  ['bio-11-photosynthesis-in-higher-plants', 'Calvin cycle', 'easy', 'The first stable product of the Calvin cycle is', ['oxaloacetic acid', '3-phosphoglyceric acid', 'glucose', 'pyruvic acid'], 1, 'RuBP fixes CO₂ to form two molecules of 3-PGA, a 3-carbon compound.'],
  ['bio-11-photosynthesis-in-higher-plants', 'C4 pathway and photorespiration', 'medium', 'In C4 plants, the first stable product of CO₂ fixation is', ['3-phosphoglyceric acid', 'oxaloacetic acid', 'ribulose bisphosphate', 'malic acid'], 1, 'PEP carboxylase fixes CO₂ in mesophyll cells to form oxaloacetic acid, a 4-carbon acid.'],
  ['bio-11-photosynthesis-in-higher-plants', 'Light reaction', 'medium', 'Splitting of water during photosynthesis is linked to', ['Photosystem I', 'Photosystem II', 'the Calvin cycle', 'the stroma'], 1, 'The water-splitting complex is associated with Photosystem II.'],
  ['bio-11-respiration-in-plants', 'Glycolysis', 'easy', 'The net gain of ATP from glycolysis of one glucose molecule is', ['2', '4', '8', '36'], 0, 'Glycolysis makes 4 ATP but uses 2, a net gain of 2 ATP.'],
  ['bio-11-respiration-in-plants', 'Electron transport chain', 'easy', 'The final electron acceptor in the electron transport chain is', ['NAD⁺', 'FAD', 'oxygen', 'cytochrome c'], 2, 'Oxygen accepts electrons and protons at complex IV to form water.'],
  ['bio-11-body-fluids-and-circulation', 'Human heart', 'easy', 'The pacemaker of the human heart is the', ['AV node', 'SA node', 'bundle of His', 'Purkinje fibres'], 1, 'The sino-atrial node starts each heartbeat.'],
  ['bio-11-excretory-products-and-their-elimination', 'Human excretory system', 'easy', 'The structural and functional unit of the kidney is the', ['neuron', 'nephron', 'alveolus', 'glomerulus'], 1, 'Each kidney has about a million nephrons.'],
  ['bio-11-chemical-coordination-and-integration', 'Hormones and their action', 'easy', 'Which hormone lowers blood glucose?', ['Glucagon', 'Insulin', 'Adrenaline', 'Cortisol'], 1, 'Insulin from β-cells of the pancreas helps cells take up glucose.'],
  ['bio-11-neural-control-and-coordination', 'Neuron and nerve impulse', 'medium', 'The resting membrane potential of a neuron is about', ['+70 mV', '−70 mV', '0 mV', '−30 mV'], 1, 'At rest the inside of the axon is about −70 mV relative to the outside.'],
  ['bio-11-breathing-and-exchange-of-gases', 'Transport of gases', 'medium', 'Most of the carbon dioxide in blood is carried as', ['carbaminohaemoglobin', 'dissolved CO₂', 'bicarbonate ions', 'carbonic acid'], 2, 'About 70% of CO₂ is carried as bicarbonate; about 20–25% as carbaminohaemoglobin.'],
  // Biology 12
  ['bio-12-sexual-reproduction-in-flowering-plants', 'Double fertilisation', 'easy', 'The endosperm of angiosperms is usually', ['haploid', 'diploid', 'triploid', 'tetraploid'], 2, 'A male gamete fuses with the two polar nuclei to give the triploid primary endosperm nucleus.'],
  ['bio-12-human-reproduction', 'Fertilisation and implantation', 'medium', 'In humans, fertilisation normally takes place in the', ['uterus', 'cervix', 'ampullary region of the fallopian tube', 'ovary'], 2, 'The ovum meets the sperm in the ampulla of the fallopian tube.'],
  ['bio-12-human-reproduction', 'Menstrual cycle', 'easy', 'In a 28-day menstrual cycle, ovulation usually happens on about day', ['5', '14', '21', '28'], 1, 'The LH surge around the middle of the cycle (day 14) causes ovulation.'],
  ['bio-12-principles-of-inheritance-and-variation', "Mendel's laws", 'easy', 'The F2 phenotypic ratio of a dihybrid cross is', ['3 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1', '1 : 1 : 1 : 1'], 2, 'Two independently assorting genes give 9 : 3 : 3 : 1 in F2.'],
  ['bio-12-principles-of-inheritance-and-variation', "Mendel's laws", 'easy', 'The F2 genotypic ratio of a monohybrid cross is', ['3 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1', '1 : 1'], 1, 'TT : Tt : tt = 1 : 2 : 1.'],
  ['bio-12-principles-of-inheritance-and-variation', 'Sex determination', 'medium', 'In birds, the female is', ['XX', 'XY', 'ZZ', 'ZW'], 3, 'Birds have ZW females and ZZ males.'],
  ['bio-12-molecular-basis-of-inheritance', 'DNA structure and replication', 'easy', 'DNA replication is', ['conservative', 'semiconservative', 'dispersive', 'non-conservative'], 1, 'Meselson and Stahl showed each new DNA keeps one old strand.'],
  ['bio-12-molecular-basis-of-inheritance', 'Translation and genetic code', 'easy', 'The start codon AUG codes for', ['methionine', 'valine', 'glycine', 'leucine'], 0, 'AUG codes for methionine and starts translation.'],
  ['bio-12-molecular-basis-of-inheritance', 'Translation and genetic code', 'easy', 'How many stop codons are there in the genetic code?', ['1', '2', '3', '4'], 2, 'UAA, UAG and UGA are the three stop codons.'],
  ['bio-12-molecular-basis-of-inheritance', 'Lac operon', 'medium', 'The lac operon is switched on by', ['glucose', 'lactose', 'the repressor protein', 'tryptophan'], 1, 'Lactose (as allolactose) binds the repressor and frees the operator.'],
  ['bio-12-evolution', 'Natural selection', 'easy', 'Natural selection as the mechanism of evolution was proposed by', ['Lamarck', 'Darwin', 'de Vries', 'Mendel'], 1, 'Darwin (and Wallace) proposed evolution by natural selection.'],
  ['bio-12-human-health-and-disease', 'Common diseases', 'easy', 'Malaria is caused by', ['Plasmodium', 'Entamoeba', 'Salmonella', 'Ascaris'], 0, 'Plasmodium is spread by the female Anopheles mosquito.'],
  ['bio-12-human-health-and-disease', 'AIDS and cancer', 'medium', 'HIV mainly destroys', ['B lymphocytes', 'helper T lymphocytes', 'red blood cells', 'platelets'], 1, 'HIV infects helper T cells, weakening the immune response.'],
  ['bio-12-biotechnology-principles-and-processes', 'Restriction enzymes', 'medium', 'The restriction enzyme EcoRI recognises the sequence', ['GAATTC', 'GGATCC', 'AAGCTT', 'CTGCAG'], 0, 'EcoRI cuts at 5′-GAATTC-3′.'],
  ['bio-12-biotechnology-principles-and-processes', 'PCR and gel electrophoresis', 'easy', 'The heat-stable DNA polymerase used in PCR is', ['DNA ligase', 'Taq polymerase', 'reverse transcriptase', 'helicase'], 1, 'Taq polymerase from Thermus aquaticus survives the high denaturing temperature.'],
  ['bio-12-biotechnology-and-its-applications', 'Applications in agriculture', 'easy', 'The Bt toxin gene comes from', ['Bacillus thuringiensis', 'Agrobacterium tumefaciens', 'Escherichia coli', 'Thermus aquaticus'], 0, 'Bt cotton carries cry genes from Bacillus thuringiensis.'],
  ['bio-12-organisms-and-populations', 'Population interactions', 'easy', 'An interaction where one species benefits and the other is unaffected is', ['mutualism', 'commensalism', 'parasitism', 'competition'], 1, 'In commensalism one gains and the other is neither helped nor harmed.'],
  ['bio-12-ecosystem', 'Energy flow', 'easy', 'About what fraction of energy passes from one trophic level to the next?', ['1%', '10%', '50%', '90%'], 1, "Lindeman's 10 percent law."],
  ['bio-12-ecosystem', 'Ecological pyramids', 'medium', 'Which ecological pyramid is always upright?', ['Pyramid of numbers', 'Pyramid of biomass', 'Pyramid of energy', 'All of them'], 2, 'Energy is lost at every level, so the energy pyramid can never be inverted.'],
  // Chemistry concepts
  ['che-11-classification-of-elements-and-periodicity-in-properties', 'Electronegativity', 'easy', 'The most electronegative element is', ['oxygen', 'chlorine', 'fluorine', 'nitrogen'], 2, 'Fluorine has the highest electronegativity (4.0 on the Pauling scale).'],
  ['che-11-classification-of-elements-and-periodicity-in-properties', 'Atomic and ionic radii', 'medium', 'Which has the largest radius?', ['Na⁺', 'Mg²⁺', 'F⁻', 'O²⁻'], 3, 'These are isoelectronic; O²⁻ has the fewest protons, so the largest radius.'],
  ['che-11-organic-chemistry-some-basic-principles-and-techniques', 'Isomerism', 'easy', 'How many structural isomers does pentane (C₅H₁₂) have?', ['2', '3', '4', '5'], 1, 'n-pentane, isopentane and neopentane.'],
  ['che-11-hydrocarbons', 'Aromatic hydrocarbons', 'medium', 'Benzene mostly undergoes', ['electrophilic substitution', 'nucleophilic substitution', 'electrophilic addition', 'free radical addition'], 0, 'Substitution keeps the stable aromatic ring intact.'],
  ['che-12-haloalkanes-and-haloarenes', 'SN1 and SN2 reactions', 'medium', 'An SN2 reaction at a chiral carbon gives', ['retention of configuration', 'inversion of configuration', 'a racemic mixture', 'no change'], 1, 'The nucleophile attacks from the back side, causing Walden inversion.'],
  ['che-12-amines', 'Basicity of amines', 'medium', 'In water, which is the strongest base?', ['NH₃', 'CH₃NH₂', '(CH₃)₂NH', 'C₆H₅NH₂'], 2, 'In aqueous solution, the secondary amine is the most basic of these (inductive effect plus solvation).'],
  ['che-12-biomolecules', 'Carbohydrates', 'easy', 'Sucrose on hydrolysis gives', ['glucose only', 'glucose and fructose', 'glucose and galactose', 'fructose only'], 1, 'Sucrose is a disaccharide of glucose and fructose.'],
  // Physics concepts
  ['phy-12-electromagnetic-waves', 'Electromagnetic spectrum', 'easy', 'Which electromagnetic waves have the shortest wavelength?', ['Radio waves', 'Microwaves', 'X-rays', 'Gamma rays'], 3, 'Gamma rays have the highest frequency and shortest wavelength.'],
  ['phy-12-electromagnetic-induction', "Lenz's law", 'easy', "Lenz's law is a consequence of the conservation of", ['charge', 'energy', 'momentum', 'mass'], 1, 'The induced current opposes the change, so work must be done; energy is conserved.'],
  ['phy-11-thermodynamics', 'First law of thermodynamics', 'easy', 'In an isothermal process for an ideal gas, the change in internal energy is', ['positive', 'negative', 'zero', 'equal to the work done'], 2, 'Internal energy of an ideal gas depends only on temperature.'],
]

/* ================================================================== build */

/** A new case for a template: scale the value(s) named by `vary` by `factor`. Null if the template cannot vary. */
export function varyCase<C>(t: Template<C>, c: C, factor: number): C | null {
  if (t.vary == null) return null
  const scale = (x: unknown) => (typeof x === 'number' ? Number((x * factor).toFixed(4)) : x)
  if (typeof c === 'number') return scale(c) as C
  if (!Array.isArray(c)) return null
  return c.map((x, i) => (t.vary === 'all' || t.vary === i ? scale(x) : x)) as C
}

export const TEMPLATES: Template[] = [...PHYSICS, ...CHEMISTRY, ...MATHS]

const EXAMS_NCERT: Record<string, ('JEE' | 'NEET')[]> = { phy: ['JEE', 'NEET'], che: ['JEE', 'NEET'], mat: ['JEE'], bio: ['NEET'] }

export interface GeneratedQuestion extends QSeed {
  id: string
  source: 'template' | 'llm' | 'manual'
  exams: ('JEE' | 'NEET' | 'CET')[]
  templateId?: string
}

function topicIdOf(chapters: Chapter[], chapterId: string, topicName: string) {
  return chapters.find((c) => c.id === chapterId)?.topics.find((t) => t.name === topicName)?.id
}

/** Every generated question, for the NCERT chapters and a Maharashtra Board copy for CET. */
export function generateQuestions(chapters: Chapter[]): GeneratedQuestion[] {
  const out: GeneratedQuestion[] = []
  const push = (q: GeneratedQuestion) => {
    out.push(q)
    const msb = `msb-${q.chapterId}`
    if (chapters.some((c) => c.id === msb)) out.push({ ...q, id: `m${q.id}`, chapterId: msb, topicId: `msb-${q.topicId}`, exams: ['CET'] })
  }
  for (const t of TEMPLATES) {
    const topicId = topicIdOf(chapters, t.chapterId, t.topic)
    if (!topicId) continue
    t.cases.forEach((c, i) => {
      const body = t.make(c, i)
      push({ ...body, id: `g-${t.id}-${i + 1}`, chapterId: t.chapterId, topicId, type: t.type, difficulty: t.difficulty, source: 'template', exams: EXAMS_NCERT[t.chapterId.slice(0, 3)], templateId: t.id })
    })
  }
  FACTS.forEach(([chapterId, topic, difficulty, stem, options, answer, line], i) => {
    const topicId = topicIdOf(chapters, chapterId, topic)
    if (!topicId) return
    push({ id: `f-${i + 1}`, chapterId, topicId, type: 'mcq', difficulty, stem, options, answer, solution: [line, `Answer: ${options[answer]}.`], source: i % 3 === 0 ? 'manual' : 'llm', exams: EXAMS_NCERT[chapterId.slice(0, 3)] })
  })
  return out
}
