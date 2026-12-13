import {
  airOxygen,
  gasUsed,
  litresToMillilitres,
  minutesToSeconds,
  parseDecimal,
  parseWhole,
  percentToTenths,
  pressureSacRate,
  sacRate,
  type WaterType,
} from "@shylog/core"

// The SAC calculator's fields as typed, in the dive form's units.
export interface SacValues {
  cylinderVolume: string
  nitrox: boolean
  oxygen: string
  startPressure: string
  endPressure: string
  duration: string
  averageDepth: string
  waterType: WaterType
}

export type SacField = Exclude<keyof SacValues, "nitrox" | "waterType">

export const blankSac: SacValues = {
  cylinderVolume: "",
  nitrox: false,
  oxygen: "",
  startPressure: "",
  endPressure: "",
  duration: "",
  averageDepth: "",
  waterType: "salt",
}

// The figures for what's typed so far, each once its own inputs parse, with
// the dive form's message for a field that doesn't. Nothing is stored, so
// the form's limits (20 L, 300 bar) don't apply and a twinset's 24 L works.
export function sacFigures(values: SacValues) {
  const errors: Partial<Record<SacField, string>> = {}
  const decimal = (name: SacField, positive: boolean) => {
    const text = values[name]
    if (!text.trim()) return null
    const value = parseDecimal(text)
    if (value == null) errors[name] = "Not a number"
    else if (positive && value <= 0) errors[name] = "Must be above 0"
    else if (value < 0) errors[name] = "Can't be negative"
    else return value
    return null
  }

  const litres = decimal("cylinderVolume", true)
  let cylinderVolume = litres == null ? null : litresToMillilitres(litres)
  if (cylinderVolume === 0) {
    errors.cylinderVolume = "Too small"
    cylinderVolume = null
  }

  // Air is 20.9 % in every calculation, as on a dive.
  let oxygen: number | null = airOxygen
  if (values.nitrox) {
    const percent = decimal("oxygen", true)
    oxygen = percent == null ? null : percentToTenths(percent)
    if (oxygen != null && (oxygen < 210 || oxygen > 1000)) {
      errors.oxygen = "Between 21 and 100"
      oxygen = null
    }
  }

  const startPressure = decimal("startPressure", false)
  let endPressure = decimal("endPressure", false)
  if (startPressure != null && endPressure != null) {
    if (endPressure > startPressure)
      errors.endPressure = "Above the start pressure"
    else if (endPressure === startPressure) errors.endPressure = "No gas used"
    if (errors.endPressure) endPressure = null
  }

  let duration: number | null = null
  if (values.duration.trim()) {
    // "-3" is a whole number, so it says what the depth's "-2" says.
    const number = parseDecimal(values.duration)
    const typed = parseWhole(values.duration)
    if (number != null && number <= 0) errors.duration = "Must be above 0"
    else if (typed == null) errors.duration = "Whole numbers only"
    else duration = minutesToSeconds(typed)
  }
  const averageDepth = decimal("averageDepth", true)

  const water = { waterType: values.waterType }
  const gas = { startPressure, endPressure, cylinderVolume, oxygen }
  const dive = { startPressure, endPressure, duration, averageDepth }
  return {
    sac: sacRate({ ...gas, duration, averageDepth }, water),
    gasUsed: gasUsed(gas),
    pressureRate: pressureSacRate(dive, water),
    errors,
  }
}
