import type { ReactNode } from 'react'
import type { DemoKey } from '../domain/types'
import { add, backward, ease, forward, FARM, ik, lerp, lerp2, liftFirst, lower, lowerFirst, P, phase, SHIN, THIGH, TORSO, UARM, upper, type Pt } from './geometry'
import { C, dot, floor, line, person, rect, shadeBlob, shadeLimb, shadow, taper, type Frame, type Joints } from './render'

const faceOf = (torsoAngle: number): Pt => {
  const r = ((torsoAngle - 90) * Math.PI) / 180
  return [Math.cos(r), -Math.sin(r)]
}

/** Standing legs from fixed feet with IK knees. */
function legsTo(hip: Pt, ankle: Pt, toe: Pt) {
  return { knee: ik(hip, ankle, THIGH, SHIN, forward), ankle, toe }
}

/** Arms hanging straight down holding dumbbells. */
function hangingArms(sh: Pt): Pick<Joints, 'elbow' | 'hand'> {
  const hand = P(sh, -88, UARM + FARM - 2)
  return { elbow: lerp2(sh, hand, UARM / (UARM + FARM)), hand }
}

function flatBench(x0: number, x1: number, top: number, fl: number): ReactNode[] {
  return [
    line([x0 + 20, top + 6], [x0 + 20, fl], 8, C.steel), line([x1 - 20, top + 6], [x1 - 20, fl], 8, C.steel),
    line([x0, fl], [x0 + 40, fl], 6, C.steel), line([x1 - 40, fl], [x1, fl], 6, C.steel),
    rect([(x0 + x1) / 2, top], x1 - x0, 15, C.eq, C.eqHi, 6),
  ]
}

function tower(fl: number): ReactNode[] {
  return [line([140, 26], [140, fl], 9, C.steel), line([140, 30], [262, 30], 8, C.steel), line([262, 30], [262, 40], 6, C.steel), line([110, fl], [190, fl], 7, C.steel)]
}

export const POSES: Record<DemoKey, (u: number) => Frame> = {
  'bench-flat': (u) => {
    const t = lowerFirst(u)
    const sh: Pt = [220, 184], hip: Pt = [290, 184]
    const top: Pt = [sh[0] + 4, sh[1] - 74], bot: Pt = [sh[0] + 14, sh[1] - 20]
    const hand = lerp2(top, bot, t)
    let elbow = lerp2(lerp2(sh, top, UARM / (UARM + FARM)), [bot[0], bot[1] + 34], t)
    elbow = [lerp(elbow[0], hand[0], Math.min(1, t * 1.6)), elbow[1]]
    const ankle: Pt = [344, 258], toe: Pt = [362, 264]
    return {
      j: { sh, hip, elbow, hand, knee: ik(hip, ankle, THIGH, SHIN, upper), ankle, toe },
      face: [0, -1], farOffset: [5, -4], prop: 'block',
      back: [floor(268), shadow(230, 269, 250), ...flatBench(110, 330, 203, 268)],
    }
  },
  'bench-incline': (u) => {
    const t = lowerFirst(u)
    const hip: Pt = [262, 196], ang = 145
    const sh = P(hip, ang, TORSO)
    const top: Pt = [sh[0] + 8, sh[1] - 72], bot: Pt = [sh[0] + 16, sh[1] - 18]
    const hand = lerp2(top, bot, t)
    let elbow = lerp2(lerp2(sh, top, UARM / (UARM + FARM)), [bot[0], bot[1] + 34], t)
    elbow = [lerp(elbow[0], hand[0], Math.min(1, t * 1.6)), elbow[1]]
    const ankle: Pt = [342, 262], toe: Pt = [360, 268]
    const backTop = P([hip[0] + 4, hip[1] + 14], ang, 96)
    return {
      j: { sh, hip, elbow, hand, knee: ik(hip, ankle, THIGH, SHIN, upper), ankle, toe },
      face: faceOf(ang), farOffset: [5, -4], prop: 'block',
      back: [floor(270), shadow(250, 271, 200), line([250, 214], [250, 270], 8, C.steel), line([300, 214], [300, 270], 8, C.steel),
        line([220, 270], [330, 270], 6, C.steel), rect([290, 211], 70, 14, C.eq, C.eqHi, 6), line([hip[0] + 4, hip[1] + 14], backTop, 15, C.eqHi), line([hip[0] + 4, hip[1] + 14], backTop, 12, C.eq)],
    }
  },
  pushup: (u) => {
    // rigid plank pivoting at the feet; hands fixed on the push-up handles
    const t = lowerFirst(u)
    const ankle: Pt = [158, 262], toe: Pt = [146, 270]
    const hand: Pt = [298, 244]
    const L = SHIN + THIGH + TORSO
    const shY = lerp(168, 228, t)
    const sh: Pt = [ankle[0] + Math.sqrt(L * L - (ankle[1] - shY) ** 2), shY]
    const ux = (sh[0] - ankle[0]) / L, uy = (sh[1] - ankle[1]) / L
    const knee: Pt = [ankle[0] + ux * SHIN, ankle[1] + uy * SHIN]
    const hip: Pt = [ankle[0] + ux * (SHIN + THIGH), ankle[1] + uy * (SHIN + THIGH)]
    // elbows travel back toward the hips (about 45° from the body), never forward
    const elbow = ik(sh, hand, UARM, FARM, backward)
    const down: Pt = [-uy, ux]
    return {
      j: { sh, hip, elbow, hand, knee, ankle, toe }, face: [down[0] * 0.7 + ux * 0.3, down[1] * 0.7 + uy * 0.3], chest: down, farOffset: [3, -3],
      back: [floor(268), shadow(228, 269, 190), line([298, 250], [298, 268], 6, C.steel), line([278, 268], [318, 268], 6, C.steel)],
      front: [dot(hand, 6, C.eq, C.eqHi), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin)],
    }
  },
  pullup: (u) => pullFrame(liftFirst(u), false),
  chinup: (u) => pullFrame(liftFirst(u), true),
  'ohp-seated': (u) => {
    const t = 1 - lowerFirst(u)
    const hip: Pt = [226, 196], ang = 92
    const sh = P(hip, ang, TORSO)
    const bot: Pt = [sh[0] + 10, sh[1] - 6], top: Pt = [sh[0] + 3, sh[1] - 74]
    const hand = lerp2(bot, top, t)
    const elbow = lerp2([bot[0] + 2, bot[1] + 32], lerp2(sh, top, UARM / (UARM + FARM)), ease(t))
    const knee: Pt = [hip[0] + 46, hip[1] + 4], ankle: Pt = [hip[0] + 50, 262]
    return {
      j: { sh, hip, elbow, hand, knee, ankle, toe: [ankle[0] + 18, 268] }, face: faceOf(ang), farOffset: [4, -3], prop: 'block-v',
      back: [floor(268), shadow(240, 269, 160), line([214, 214], [214, 268], 8, C.steel), line([262, 214], [262, 268], 8, C.steel),
        line([196, 268], [280, 268], 6, C.steel), rect([236, 211], 76, 14, C.eq, C.eqHi, 6), line([206, 206], [206, 104], 15, C.eqHi), line([206, 206], [206, 104], 12, C.eq)],
    }
  },
  'row-one-arm': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [212, 178], ang = 12
    const sh = P(hip, ang, TORSO)
    const bot: Pt = [sh[0] + 2, sh[1] + 72], topHand: Pt = [sh[0] - 22, sh[1] + 30]
    const hand = lerp2(bot, topHand, t)
    const elbow = ik(sh, hand, UARM, FARM, (a, b) => (t < 0.05 ? lower(a, b) : upper(a, b)))
    const ankle: Pt = [200, 266]
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, ankle, [220, 272]),
        fKnee: [238, 200], fAnkle: [200, 200], fToe: [186, 206], fElbow: lerp2(sh, [sh[0] + 6, 205], 0.5), fHand: [sh[0] + 6, 205] },
      face: faceOf(ang), farOffset: [2, -2], prop: 'block-v', propAt: [0, 4], farProp: false,
      back: [floor(268), shadow(250, 269, 220), ...flatBench(170, 340, 213, 268)],
    }
  },
  'row-chest-supported': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [206, 196], ang = 40
    const sh = P(hip, ang, TORSO)
    const bot: Pt = [sh[0] + 6, sh[1] + 72], topHand: Pt = [sh[0] - 10, sh[1] + 30]
    const hand = lerp2(bot, topHand, t)
    const elbow = ik(sh, hand, UARM, FARM, (a, b) => (t < 0.05 ? lower(a, b) : backward(a, b)))
    const ankle: Pt = [168, 266]
    const padA = P([hip[0] + 6, hip[1] + 14], ang, -10), padB = P([hip[0] + 6, hip[1] + 14], ang, 82)
    return {
      j: { sh, hip, elbow, hand, knee: ik(hip, ankle, THIGH, SHIN, forward), ankle, toe: [188, 272] },
      face: [0.64, 0.77], chest: [0.64, 0.77], farOffset: [3, -3], prop: 'block-v', propAt: [0, 4],
      back: [floor(268), shadow(230, 269, 200), line([220, 214], [220, 268], 8, C.steel), line([270, 186], [270, 268], 8, C.steel), line([190, 268], [300, 268], 6, C.steel)],
      front: [line(padA, padB, 15, C.eqHi), line(padA, padB, 12, C.eq)],
    }
  },
  'curl-ez': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [240, 174], ang = 90
    const sh = P(hip, ang, TORSO)
    const elbow: Pt = [sh[0] + 4, sh[1] + UARM]
    const hand = P(elbow, lerp(-84, 78, t), FARM - 2)
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, [244, 266], [266, 272]), fKnee: undefined },
      face: faceOf(ang), prop: 'plate', propAt: [3, 0],
      back: [floor(278), shadow(240, 279, 110)],
    }
  },
  'curl-incline': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [232, 194], ang = 115
    const sh = P(hip, ang, TORSO)
    const elbow: Pt = [sh[0] - 2, sh[1] + UARM]
    const hand = P(elbow, lerp(-92, 72, t), FARM - 2)
    const backTop = P([hip[0] - 4, hip[1] + 12], ang, 100)
    return {
      j: { sh, hip, elbow, hand, knee: [hip[0] + 46, hip[1] + 4], ankle: [hip[0] + 52, 262], toe: [hip[0] + 70, 268] },
      face: faceOf(ang), prop: 'block-v',
      back: [floor(268), shadow(250, 269, 160), line([222, 212], [222, 268], 8, C.steel), line([272, 212], [272, 268], 8, C.steel),
        line([200, 268], [290, 268], 6, C.steel), rect([244, 209], 80, 14, C.eq, C.eqHi, 6), line([hip[0] - 4, hip[1] + 12], backTop, 15, C.eqHi), line([hip[0] - 4, hip[1] + 12], backTop, 12, C.eq)],
    }
  },
  dip: (u) => {
    const t = lowerFirst(u)
    const hand: Pt = [250, 152]
    const sh = lerp2([246, 76], [238, 116], t)
    const lean = lerp(-96, -112, t)
    const hip = P(sh, lean, TORSO)
    const knee = P(hip, -84, THIGH)
    const ankle = P(knee, 205, SHIN)
    const elbow = t < 0.03 ? lerp2(sh, hand, UARM / (UARM + FARM)) : ik(sh, hand, UARM, FARM, backward)
    return {
      j: { sh, hip, elbow, hand, knee, ankle, toe: P(ankle, 250, 14), fKnee: P(hip, -90, THIGH), fAnkle: P(P(hip, -90, THIGH), 200, SHIN), fToe: P(P(P(hip, -90, THIGH), 200, SHIN), 245, 14) },
      face: faceOf(lean + 180), farOffset: [-3, -2],
      back: [floor(304), shadow(236, 305, 90), line([300, 140], [300, 304], 9, C.steel), line([300, 152], [256, 152], 8, C.steel), line([270, 304], [330, 304], 7, C.steel)],
      front: [dot(hand, 6, C.eq, C.eqHi), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin)],
    }
  },
  'skull-crusher': (u) => {
    const t = lowerFirst(u)
    const sh: Pt = [220, 184], hip: Pt = [290, 184]
    const elbow = P(sh, 102, UARM)
    const hand = P(elbow, lerp(98, 196, t), FARM - 2)
    const ankle: Pt = [344, 258], toe: Pt = [362, 264]
    return {
      j: { sh, hip, elbow, hand, knee: ik(hip, ankle, THIGH, SHIN, upper), ankle, toe },
      face: [0, -1], farOffset: [5, -4], prop: 'plate',
      back: [floor(268), shadow(230, 269, 250), ...flatBench(110, 330, 203, 268)],
    }
  },
  'lateral-raise': () => ({ j: null as unknown as Joints, face: [1, 0] }),
  'goblet-squat': (u) => {
    const t = lowerFirst(u)
    const ankle: Pt = [246, 266], toe: Pt = [268, 272]
    const hip = lerp2([241, 176], [196, 232], t)
    const ang = lerp(91, 58, t)
    const sh = P(hip, ang, TORSO)
    const hand = P(P(sh, ang + 180, 20), ang - 90, 21)
    const elbow = ik(sh, hand, UARM, FARM, lower)
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, ankle, toe), fAnkle: [ankle[0] - 4, ankle[1]], fToe: [toe[0] - 4, toe[1]] },
      face: faceOf(ang), farOffset: [-4, -2], prop: 'block-v', propAt: [4, -4],
      back: [floor(278), shadow(236, 279, 110)],
    }
  },
  'split-squat': (u) => {
    const t = lowerFirst(u)
    const front: Pt = [278, 266], frontToe: Pt = [300, 272]
    const hip = lerp2([222, 172], [218, 214], t)
    const ang = lerp(88, 80, t)
    const sh = P(hip, ang, TORSO)
    const rearAnkle: Pt = [156, 200]
    return {
      j: { sh, hip, ...hangingArms(sh), knee: ik(hip, front, THIGH, SHIN, forward), ankle: front, toe: frontToe,
        fKnee: ik(hip, rearAnkle, THIGH, SHIN, lower), fAnkle: rearAnkle, fToe: [140, 204] },
      face: faceOf(ang), farOffset: [0, 0], prop: 'block-v',
      back: [floor(278), shadow(230, 279, 160), line([140, 214], [140, 278], 8, C.steel), line([118, 278], [162, 278], 6, C.steel), rect([150, 208], 60, 14, C.eq, C.eqHi, 6)],
    }
  },
  'split-stance': (u) => {
    const t = lowerFirst(u)
    const front: Pt = [270, 266], frontToe: Pt = [292, 272], rearAnkle: Pt = [176, 258]
    const hip = lerp2([225, 182], [222, 214], t)
    const ang = lerp(89, 84, t)
    const sh = P(hip, ang, TORSO)
    return {
      j: { sh, hip, ...hangingArms(sh), knee: ik(hip, front, THIGH, SHIN, forward), ankle: front, toe: frontToe,
        fKnee: ik(hip, rearAnkle, THIGH, SHIN, lower), fAnkle: rearAnkle, fToe: add(rearAnkle, [16, 12]) },
      face: faceOf(ang), farOffset: [0, 0], prop: 'block-v',
      back: [floor(278), shadow(228, 279, 160)],
    }
  },
  rdl: (u) => {
    const t = lowerFirst(u)
    const ankle: Pt = [246, 266], toe: Pt = [268, 272]
    const hip = lerp2([240, 176], [210, 182], t)
    const ang = lerp(88, 18, t)
    const sh = P(hip, ang, TORSO)
    return {
      j: { sh, hip, ...hangingArms(sh), ...legsTo(hip, ankle, toe), fAnkle: [ankle[0] - 4, ankle[1]], fToe: [toe[0] - 4, toe[1]] },
      face: faceOf(ang), farOffset: [-3, -2], prop: 'block-v',
      back: [floor(278), shadow(236, 279, 120)],
    }
  },
  'rdl-single': (u) => {
    const t = lowerFirst(u)
    const ankle: Pt = [250, 266], toe: Pt = [272, 272]
    const hip = lerp2([244, 176], [222, 180], t)
    const ang = lerp(88, 10, t)
    const sh = P(hip, ang, TORSO)
    // back leg swings up behind in line with the torso (angles kept in 180–360 so it never wraps over the top)
    const fKnee = P(hip, lerp(260, ang + 180, t), THIGH)
    const fAnkle = P(fKnee, lerp(250, ang + 180, t), SHIN)
    return {
      j: { sh, hip, ...hangingArms(sh), ...legsTo(hip, ankle, toe), fKnee, fAnkle, fToe: P(fAnkle, lerp(330, ang + 270, t), 16) },
      face: faceOf(ang), farOffset: [-3, -2], prop: 'block-v',
      back: [floor(278), shadow(244, 279, 100)],
    }
  },
  'step-up': (u) => {
    const t = liftFirst(u)
    const frontAnkle: Pt = [276, 200], frontToe: Pt = [296, 206]
    const hip = lerp2([226, 178], [266, 120], t)
    const ang = lerp(82, 90, t)
    const sh = P(hip, ang, TORSO)
    const rearAnkle = lerp2([212, 266], [262, 196], ease(Math.max(0, (t - 0.45) / 0.55)))
    return {
      j: { sh, hip, ...hangingArms(sh), knee: ik(hip, frontAnkle, THIGH, SHIN, forward), ankle: frontAnkle, toe: frontToe,
        fKnee: ik(hip, rearAnkle, THIGH, SHIN, forward), fAnkle: rearAnkle, fToe: add(rearAnkle, [18, 6 - 8 * t]) },
      face: faceOf(ang), farOffset: [0, 0], prop: 'block-v',
      back: [floor(278), shadow(270, 279, 160), rect([290, 245], 110, 64, C.eq, C.eqHi, 6)],
    }
  },
  'reverse-lunge': (u) => {
    // same beats as lowerFirst: step back and drop until 0.62, pause, rise 0.74–0.94 while the foot comes back in
    const step = phase(u, [[0.06, 0, 0], [0.14, 0, 1], [0.62, 1, 1], [0.12, 1, 0], [0.06, 0, 0]])
    const drop = phase(u, [[0.14, 0, 0], [0.48, 0, 1], [0.12, 1, 1], [0.2, 1, 0], [0.06, 0, 0]])
    const front: Pt = [266, 266], frontToe: Pt = [288, 272]
    const rearAnkle = lerp2([256, 266], [176, 258], step)
    const hip = [lerp(250, 224, step) + 0, lerp(176, 214, drop)] as Pt
    const ang = lerp(90, 84, drop)
    const sh = P(hip, ang, TORSO)
    return {
      j: { sh, hip, ...hangingArms(sh), knee: ik(hip, front, THIGH, SHIN, forward), ankle: front, toe: frontToe,
        fKnee: ik(hip, rearAnkle, THIGH, SHIN, step > 0.5 ? lower : forward), fAnkle: rearAnkle, fToe: add(rearAnkle, [lerp(20, 16, step), lerp(6, 12, step)]) },
      face: faceOf(ang), farOffset: [0, 0], prop: 'block-v',
      back: [floor(278), shadow(236, 279, 150)],
    }
  },
  'leg-curl': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [240, 192], sh: Pt = [172, 194]
    const knee: Pt = [288, 196]
    const ankle = P(knee, lerp(4, 100, t), SHIN)
    const pivot: Pt = [306, 214]
    return {
      j: { sh, hip, elbow: [160, 226], hand: [180, 212], knee, ankle, toe: P(ankle, lerp(-60, 30, t), 15) },
      face: [0, 1], chest: [0, 1], farOffset: [3, -3], prop: 'block',
      propAt: [0, 0],
      back: [floor(268), shadow(220, 269, 230), ...flatBench(120, 300, 210, 268), line(pivot, P(pivot, lerp(4, 100, t), 50), 6, C.steel)],
      front: [dot(P(knee, lerp(4, 100, t), SHIN + 2), 7, C.eq, C.eqHi), dot(P(pivot, lerp(4, 100, t) + 180, 22), 13, C.plate, C.eqHi, 2)],
    }
  },
  'leg-extension': (u) => {
    const t = liftFirst(u)
    const hip: Pt = [232, 194], ang = 92
    const sh = P(hip, ang, TORSO)
    const knee: Pt = [278, 196]
    const a = lerp(-88, -4, t)
    const ankle = P(knee, a, SHIN)
    return {
      j: { sh, hip, elbow: [sh[0] - 8, sh[1] + 36], hand: [hip[0] - 18, hip[1] + 14], knee, ankle, toe: P(ankle, a + 75, 16) },
      face: faceOf(ang), farOffset: [3, -3], prop: null,
      back: [floor(268), shadow(240, 269, 200), ...flatBench(160, 290, 210, 268)],
      front: [line([290, 212], P([290, 212], a, 52), 6, C.steel), dot(P(knee, a, SHIN - 4), 7, C.eq, C.eqHi), dot(P([290, 212], a + 180, 18), 13, C.plate, C.eqHi, 2)],
    }
  },
  'calf-raise': (u) => {
    const t = liftFirst(u)
    const toe: Pt = [268, 266]
    const ankle = lerp2([246, 262], [252, 248], t)
    const rise = 262 - ankle[1]
    const hip: Pt = [242, 172 - rise]
    const sh = P(hip, 90, TORSO)
    return {
      j: { sh, hip, ...hangingArms(sh), ...legsTo(hip, ankle, toe), fAnkle: [ankle[0] - 4, ankle[1]], fToe: [toe[0] - 4, toe[1]] },
      face: faceOf(90), farOffset: [-3, -2], prop: 'block-v',
      back: [floor(278), shadow(244, 279, 100), rect([270, 273], 40, 10, C.eq, C.eqHi, 3)],
    }
  },
  'knee-raise': (u) => {
    const t = liftFirst(u)
    const sh: Pt = [236, 120], hip: Pt = [232, 190]
    const thighA = lerp(-92, 14, t)
    const knee = P(hip, thighA, THIGH)
    const ankle = P(knee, lerp(-96, -80, t), SHIN)
    return {
      j: { sh, hip, elbow: [sh[0] + 4, sh[1] + 34], hand: [sh[0] + 40, sh[1] + 30], knee, ankle, toe: P(ankle, -20, 15) },
      face: [1, 0], farOffset: [-3, -2],
      back: [floor(304), line([200, 60], [200, 304], 9, C.steel), line([170, 304], [230, 304], 7, C.steel), rect([214, 160], 12, 90, C.eq, C.eqHi, 5),
        line([200, 158], [282, 158], 8, C.steel), rect([252, 150], 60, 10, C.eq, C.eqHi, 4)],
    }
  },
  'tri-iso': (u) => {
    // standing beside the tower, heel of the hand pressing down on the dip handle; a steady hold with a slight press pulse
    const press = 0.5 - 0.5 * Math.cos(2 * Math.PI * u)
    const hip: Pt = [234, 176], ang = 80
    const sh = P([hip[0], hip[1] + press * 2], ang, TORSO)
    const hand: Pt = [276, 166]
    const elbow = ik(sh, hand, UARM, FARM, backward)
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, [240, 266], [262, 272]), fAnkle: [236, 266], fToe: [258, 272], fElbow: lerp2(sh, P(sh, -92, 76), 0.5), fHand: P(sh, -92, 76) },
      face: faceOf(ang), farOffset: [-3, -2],
      back: [floor(278), shadow(240, 279, 100), line([330, 120], [330, 278], 9, C.steel), line([330, 166], [270, 166], 8, C.steel), line([300, 278], [360, 278], 7, C.steel)],
      front: [dot(hand, 6, C.eq, C.eqHi), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin),
        ...(press > 0.5 ? [line([hand[0] - 4, hand[1] + 12], [hand[0] + 4, hand[1] + 12], 2, C.accent)] : [])],
    }
  },
  kickback: (u) => {
    // braced like a one-arm row: far knee and hand on the bench, upper arm along the torso, forearm swings back to straight
    const t = liftFirst(u)
    const hip: Pt = [212, 178], ang = 12
    const sh = P(hip, ang, TORSO)
    const upperA = ang + 180 + 20
    const elbow = P(sh, upperA, UARM)
    const hand = P(elbow, lerp(-90, upperA - 360, t), FARM - 2)
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, [200, 266], [220, 272]),
        fKnee: [238, 200], fAnkle: [200, 200], fToe: [186, 206], fElbow: lerp2(sh, [sh[0] + 6, 205], 0.5), fHand: [sh[0] + 6, 205] },
      face: faceOf(ang), farOffset: [2, -2], prop: 'block-v', farProp: false,
      back: [floor(268), shadow(250, 269, 220), ...flatBench(170, 340, 213, 268)],
    }
  },
  'oh-extension': (u) => {
    const t = lowerFirst(u)
    const hip: Pt = [226, 196], ang = 92
    const sh = P(hip, ang, TORSO)
    const elbow = P(sh, 102, UARM)
    const hand = P(elbow, lerp(102, 250, t), FARM - 2)
    const knee: Pt = [hip[0] + 46, hip[1] + 4], ankle: Pt = [hip[0] + 50, 262]
    return {
      j: { sh, hip, elbow, hand, knee, ankle, toe: [ankle[0] + 18, 268] },
      face: faceOf(ang), farOffset: [3, -2], prop: 'block-v',
      back: [floor(268), shadow(240, 269, 160), line([214, 214], [214, 268], 8, C.steel), line([262, 214], [262, 268], 8, C.steel),
        line([196, 268], [280, 268], 6, C.steel), rect([236, 211], 76, 14, C.eq, C.eqHi, 6)],
    }
  },
  'forearm-rotation': (u) => {
    // elbow at the side bent 90°, forearm forward; the one-end-loaded handle rotates palm-down to palm-up
    const phi = 78 * Math.sin(2 * Math.PI * u)
    const hip: Pt = [238, 176], ang = 90
    const sh = P(hip, ang, TORSO)
    const elbow: Pt = [sh[0] + 3, sh[1] + UARM]
    const hand = P(elbow, 2, FARM - 4)
    const c = Math.cos((phi * Math.PI) / 180)
    const tip: Pt = [hand[0], hand[1] - 34 * c]
    const plateW = 8 + 16 * Math.abs(c)
    return {
      j: { sh, hip, elbow, hand, ...legsTo(hip, [244, 266], [266, 272]), fAnkle: [240, 266], fToe: [262, 272], fElbow: lerp2(sh, P(sh, -90, 76), 0.5), fHand: P(sh, -90, 76) },
      face: faceOf(ang), farOffset: [-3, -2],
      back: [floor(278), shadow(240, 279, 100)],
      front: [line([hand[0], hand[1] + 6 * Math.sign(c || 1)], tip, 5, C.steel), rect(tip, plateW, 7, C.plate, C.eqHi, 2), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin)],
    }
  },
  'floor-leg-raise': (u) => {
    const t = liftFirst(u)
    const sh: Pt = [172, 262], hip = P(sh, 0, TORSO)
    const a = lerp(6, 86, t)
    const knee = P(hip, a, THIGH), ankle = P(knee, a, SHIN)
    return {
      j: { sh, hip, elbow: P(sh, -8, UARM), hand: P(P(sh, -8, UARM), 2, FARM), knee, ankle, toe: P(ankle, a + 70, 14) },
      face: [0, 1], chest: [0, 1], farOffset: [3, -3],
      back: [floor(276), shadow(240, 277, 230)],
    }
  },
  'sit-stand': (u) => {
    const t = lowerFirst(u)
    const ankle: Pt = [262, 266], toe: Pt = [284, 272]
    const hip = lerp2([252, 174], [216, 208], t)
    const ang = lerp(88, 62, t)
    const sh = P(hip, ang, TORSO)
    const hand: Pt = [sh[0] + 34, sh[1] + 30]
    return {
      j: { sh, hip, elbow: ik(sh, hand, UARM, FARM, lower), hand, ...legsTo(hip, ankle, toe), fAnkle: [ankle[0] - 4, ankle[1]], fToe: [toe[0] - 4, toe[1]] },
      face: faceOf(ang), farOffset: [-3, -2],
      back: [floor(268), shadow(236, 269, 170), ...flatBench(120, 224, 226, 268)],
    }
  },
  'glute-bridge': (u) => {
    const t = liftFirst(u)
    const sh: Pt = [168, 262]
    const hip = P(sh, lerp(0, 24, t), TORSO)
    const ankle: Pt = [282, 266]
    return {
      j: { sh, hip, elbow: P(sh, -6, UARM), hand: P(P(sh, -6, UARM), 2, FARM), knee: ik(hip, ankle, THIGH, SHIN, upper), ankle, toe: [302, 270] },
      face: [0, -1], farOffset: [3, -3],
      back: [floor(276), shadow(236, 277, 210)],
    }
  },
  'dead-bug': (u) => {
    // the near leg and far arm go down together while the others stay up
    const t = lowerFirst(u)
    const sh: Pt = [172, 262], hip = P(sh, 0, TORSO)
    const thigh = lerp(90, 14, t), shin = lerp(0, 10, t)
    const knee = P(hip, thigh, THIGH), ankle = P(knee, shin, SHIN)
    const fKnee = P(hip, 90, THIGH), fAnkle = P(fKnee, 0, SHIN)
    const fa = lerp(90, 172, t)
    return {
      j: { sh, hip, elbow: P(sh, 90, UARM), hand: P(sh, 90, UARM + FARM - 2), knee, ankle, toe: P(ankle, shin + 70, 14),
        fKnee, fAnkle, fToe: P(fAnkle, 70, 14), fElbow: P(sh, fa, UARM), fHand: P(sh, fa, UARM + FARM - 2) },
      face: [0, -1], farOffset: [3, -3],
      back: [floor(276), shadow(240, 277, 250)],
    }
  },
  'leg-raise': (u) => {
    const t = liftFirst(u)
    const hand: Pt = [259, 47]
    const sh: Pt = [252 - 8 * t, 121 + 4 * t]
    const lean = lerp(-95, -82, t)
    const hip = P(sh, lean, TORSO)
    const legA = lerp(-92, 6, t)
    const knee = P(hip, legA, THIGH)
    const ankle = P(knee, legA, SHIN)
    return {
      j: { sh, hip, elbow: lerp2(sh, hand, UARM / (UARM + FARM)), hand, knee, ankle, toe: P(ankle, legA + 70, 14) },
      face: faceOf(lean + 180), farOffset: [-3, -2],
      back: [floor(304), shadow(232, 305, 90), ...tower(304)], front: [dot([262, 44], 6, C.eq, C.eqHi), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin)],
    }
  },
}

function pullFrame(t: number, chin: boolean): Frame {
  const bar: Pt = [262, 44]
  const hand: Pt = [bar[0] - 3, bar[1] + 3]
  const sh: Pt = [lerp(252, chin ? 242 : 239, t) - 4 * Math.sin(Math.PI * t), lerp(121, 53, t)]
  const lean = lerp(-95, chin ? -98 : -104, t)
  const hip = P(sh, lean, TORSO)
  const knee = P(hip, lean + 18, THIGH)
  const ankle = P(knee, lean - 22, SHIN)
  const straight = lerp2(sh, hand, UARM / (UARM + FARM))
  const vert: Pt = [hand[0] + 2, hand[1] + 35]
  const elbow = lerp2(straight, vert, ease(Math.min(1, t * 2.2)))
  const fKnee = P(hip, lean + 8, THIGH)
  const fAnkle = P(fKnee, lean - 30, SHIN)
  return {
    j: { sh, hip, elbow, hand, knee, ankle, toe: P(ankle, -55, 14), fKnee, fAnkle, fToe: P(fAnkle, -60, 14) },
    face: [1, 0], farOffset: [-3, -2],
    back: [floor(304), shadow(230, 305, 90), ...tower(304)],
    front: [dot(bar, 6, C.eq, C.eqHi), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin)],
  }
}

/** Front-view body below the arms: legs, shorts, torso. */
function frontBody(cx: number, hipY: number, shY: number, fl: number): ReactNode[] {
  const out: ReactNode[] = [floor(fl), shadow(cx, fl + 1, 90)]
  for (const side of [-1, 1]) {
    const hip: Pt = [cx + side * 9, hipY + 6]
    const ankle: Pt = [cx + side * 14, 266]
    const knee = lerp2(hip, ankle, 0.5)
    out.push(...taper(hip, knee, 10, 7, C.skin, C.skinLine), ...taper(knee, ankle, 7, 4.5, C.skin, C.skinLine))
    out.push(...taper(ankle, [ankle[0] + side * 4, 272], 6, 5, C.shoe, C.sole, 1.4))
    out.push(...taper(hip, lerp2(hip, knee, 0.6), 12, 10.5, C.shorts, C.shortsLine))
  }
  out.push(rect([cx, hipY + 2], 40, 22, C.shorts, C.shortsLine, 8))
  out.push(<polygon key="torso-o" points={`${cx - 24},${shY - 4} ${cx + 24},${shY - 4} ${cx + 19},${hipY} ${cx - 19},${hipY}`} fill={C.shirtLine} />)
  out.push(<polygon key="torso" points={`${cx - 22},${shY - 2} ${cx + 22},${shY - 2} ${cx + 17},${hipY - 2} ${cx - 17},${hipY - 2}`} fill={C.shirt} />)
  return out
}

function frontHead(cx: number, shY: number): ReactNode[] {
  const hc: Pt = [cx, shY - 26]
  return [
    ...taper([cx, shY - 2], [cx, shY - 12], 6, 5.5, C.skin, C.skinLine),
    dot(hc, 13.6, C.skinLine), dot(hc, 12.2, C.skin),
    <path key="hair" d={`M ${cx - 12.5} ${hc[1] - 1} A 12.5 12.5 0 0 1 ${cx + 12.5} ${hc[1] - 1} Q ${cx} ${hc[1] - 8} ${cx - 12.5} ${hc[1] - 1} Z`} fill={C.hair} />,
    dot([cx - 4.5, hc[1] + 1], 1.5, C.hair), dot([cx + 4.5, hc[1] + 1], 1.5, C.hair),
  ]
}

/**
 * Front view for lateral raises: arms rise out to the sides with a soft, fixed bend at the elbow, so the
 * shoulders do the work and the elbows aren't strained. The elbows lead and stop at shoulder height,
 * with the hands just below them.
 */
function lateralRaise(u: number): ReactNode[] {
  const t = liftFirst(u)
  const cx = 240, hipY = 176, shY = 108
  const out = frontBody(cx, hipY, shY, 278)
  const BEND = 22
  for (const side of [-1, 1]) {
    const sh: Pt = [cx + side * 22, shY + 2]
    const up = lerp(-80, 0, t)
    const a = side > 0 ? up : 180 - up
    const elbow = P(sh, a, UARM)
    const hand = P(elbow, a - side * BEND, FARM - 2)
    out.push(...taper(sh, elbow, 7.5, 5.8, C.skin, C.skinLine), ...taper(elbow, hand, 5.8, 4.3, C.skin, C.skinLine))
    out.push(...shadeBlob('shoulders', sh, 9), ...shadeLimb('forearms', elbow, hand, 5))
    out.push(rect(add(hand, [side * 4, 0]), 20, 18, C.eq, C.eqHi, 3), dot(hand, 5.6, C.skinLine), dot(hand, 4.4, C.skin))
  }
  out.push(...frontHead(cx, shY))
  return out
}

/**
 * Front view for forearm rotation: elbows at the sides bent 90°, forearms pointing at the viewer,
 * each one-end-loaded handle swings like a windshield wiper as the palm turns down and up.
 */
function forearmRotation(u: number): ReactNode[] {
  const cx = 240, hipY = 176, shY = 108
  // slow, even sweep: palms down (thumbs and handles tip inward), back through upright, palms up (tip outward)
  const sw = Math.sin(2 * Math.PI * u)
  const phi = sw > 0 ? 45 * sw : 62 * sw
  const out = frontBody(cx, hipY, shY, 278)
  const R = 40
  for (const side of [-1, 1]) {
    const sh: Pt = [cx + side * 22, shY + 2]
    const elbow: Pt = [cx + side * 31, shY + 40]
    const hand: Pt = [cx + side * 48, shY + 50]
    const base = 90 + side * phi
    const tip = P(hand, base, R)
    // range guide
    const a0 = (90 - (side > 0 ? 62 : 45)) * Math.PI / 180, a1 = (90 + (side > 0 ? 45 : 62)) * Math.PI / 180
    out.push(<path key={`arc${side}`} d={`M ${hand[0] + R * Math.cos(a0)} ${hand[1] - R * Math.sin(a0)} A ${R} ${R} 0 0 0 ${hand[0] + R * Math.cos(a1)} ${hand[1] - R * Math.sin(a1)}`} fill="none" stroke={C.floor} strokeWidth={2} strokeDasharray="4 5" />)
    out.push(...taper(sh, elbow, 7.5, 6.2, C.skin, C.skinLine))
    // forearm pointing toward the viewer: a short, wide segment ending in the fist
    out.push(...taper(elbow, hand, 6.4, 6.8, C.skin, C.skinLine))
    out.push(...shadeBlob('forearms', lerp2(elbow, hand, 0.45), 6.5), ...shadeBlob('shoulders', sh, 8))
    out.push(line(hand, tip, 6, C.eqHi), line(hand, tip, 4, C.steel))
    const n: Pt = [Math.cos((base - 90) * Math.PI / 180), -Math.sin((base - 90) * Math.PI / 180)]
    out.push(<polygon key={`plate${side}`} points={[[tip[0] + n[0] * 14, tip[1] + n[1] * 14], [tip[0] - n[0] * 14, tip[1] - n[1] * 14]].map(([x, y]) => `${x},${y}`).join(' ')} stroke={C.eqHi} strokeWidth={9} strokeLinecap="round" fill="none" />)
    out.push(<polygon key={`plateIn${side}`} points={[[tip[0] + n[0] * 14, tip[1] + n[1] * 14], [tip[0] - n[0] * 14, tip[1] - n[1] * 14]].map(([x, y]) => `${x},${y}`).join(' ')} stroke={C.plate} strokeWidth={6} strokeLinecap="round" fill="none" />)
    out.push(dot(hand, 7.4, C.skinLine), dot(hand, 6.2, C.skin))
  }
  out.push(...frontHead(cx, shY))
  const label = phi > 25 ? 'palms down' : phi < -25 ? 'palms up' : ''
  if (label) out.push(<text key="lbl" x={cx} y={302} textAnchor="middle" fontSize={16} fontWeight={600} fill={C.accent} fontFamily="Figtree, system-ui, sans-serif">{label}</text>)
  return out
}

export function demoFrame(key: DemoKey, u: number): ReactNode[] {
  if (key === 'lateral-raise') return lateralRaise(u)
  if (key === 'forearm-rotation') return forearmRotation(u)
  return person(POSES[key](u))
}
