import { diveOxygen, gasVolume } from "./gas.ts"
import {
  depthToMbar,
  standardPressure,
  toMillimetres,
  type Water,
} from "./pressure.ts"
import { lrint } from "./round.ts"

// Database units: bar, ml, tenths of a per cent, seconds and metres.
export interface SacInputs {
  startPressure: number | null
  endPressure: number | null
  cylinderVolume: number | null
  oxygen: number | null
  duration: number | null
  averageDepth: number | null
}

// Litres of gas at 1 atm the cylinder gave, to the ml, as calculate_sac
// counts them with real-gas volumes; null when an input is missing or no
// gas was used.
export function gasUsed(
  inputs: Pick<
    SacInputs,
    "startPressure" | "endPressure" | "cylinderVolume" | "oxygen"
  >
): number | null {
  const { startPressure, endPressure, cylinderVolume, oxygen } = inputs
  if (
    startPressure == null ||
    endPressure == null ||
    cylinderVolume == null ||
    oxygen == null
  )
    return null
  const start = lrint(startPressure * 1000)
  const end = lrint(endPressure * 1000)
  if (start <= end) return null
  const used =
    (gasVolume(cylinderVolume, start, oxygen) -
      gasVolume(cylinderVolume, end, oxygen)) /
    1000
  // A drop too small to change the whole-ml volumes, as calculate_airuse.
  return used || null
}

// Litres per minute at the surface, to the ml, following Subsurface's
// calculate_sac (core/divelist.cpp) with real-gas volumes; null when an
// input is missing or no gas was used.
export function sacRate(inputs: SacInputs, water: Water): number | null {
  const { duration, averageDepth } = inputs
  if (!duration || !averageDepth) return null
  const used = gasUsed(inputs)
  if (used == null) return null
  const atm = depthToMbar(toMillimetres(averageDepth), water) / standardPressure
  return lrint((((used / atm) * 60) / duration) * 1000) / 1000
}

// Bar per minute at the surface, to the mbar: the gauge's drop scaled as
// sacRate scales litres. Shylog's own, for planning by the gauge on the same
// cylinder, so it takes the drop as read, with no compressibility.
export function pressureSacRate(
  inputs: Pick<
    SacInputs,
    "startPressure" | "endPressure" | "duration" | "averageDepth"
  >,
  water: Water
): number | null {
  const { startPressure, endPressure, duration, averageDepth } = inputs
  if (startPressure == null || endPressure == null) return null
  if (!duration || !averageDepth) return null
  const start = lrint(startPressure * 1000)
  const end = lrint(endPressure * 1000)
  if (start <= end) return null
  const atm = depthToMbar(toMillimetres(averageDepth), water) / standardPressure
  return lrint((((start - end) / atm) * 60) / duration) / 1000
}

// A hand-entered duration or average depth wins. Otherwise Subsurface's
// figures from the samples (`underwater`, which the server stores on the
// dive) are used, which can differ from the computer's own, and only a dive
// without samples falls back to the stored value.
export function sacDurationAndDepth(
  dive: { duration: number; averageDepth: number | null },
  hand: { duration: boolean; averageDepth: boolean },
  fromSamples: { duration: number; averageDepth: number } | null
) {
  return {
    duration:
      hand.duration || !fromSamples ? dive.duration : fromSamples.duration,
    averageDepth:
      hand.averageDepth || !fromSamples
        ? dive.averageDepth
        : fromSamples.averageDepth,
  }
}

// The samples' time under water and mean depth as the server stores them on
// the dive, or null for a dive without samples.
export const storedSampleFigures = (dive: {
  sampleDuration?: number | null
  sampleAverageDepth?: number | null
}) =>
  dive.sampleDuration && dive.sampleAverageDepth != null
    ? { duration: dive.sampleDuration, averageDepth: dive.sampleAverageDepth }
    : null

// A saved dive's SAC rate, as its detail and the CSV export show it.
export function diveSacRate(
  dive: Omit<SacInputs, "oxygen" | "duration"> & {
    duration: number
    nitrox: boolean
    oxygen?: number | null
    sampleDuration?: number | null
    sampleAverageDepth?: number | null
  },
  hand: { duration: boolean; averageDepth: boolean },
  water: Water
) {
  return sacRate(
    {
      ...dive,
      ...sacDurationAndDepth(dive, hand, storedSampleFigures(dive)),
      oxygen: diveOxygen(dive),
    },
    water
  )
}
