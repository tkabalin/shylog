import { describe, expect, it } from "vitest"

import { fixtureDive } from "../../test/fixture.ts"
import { underwater } from "./average-depth.ts"
import {
  diveSacRate,
  gasUsed,
  pressureSacRate,
  sacDurationAndDepth,
  sacRate,
  storedSampleFigures,
  type SacInputs,
} from "./sac.ts"
import type { Sample } from "./samples.ts"

const salt = { waterType: "salt" } as const
const fresh = { waterType: "fresh" } as const

// 12 L steel, 200 → 60 bar, 45 min, average 19.8 m, air. Subsurface's
// calculate_sac, run in C on the same inputs, gives 11 724 ml/min: gas
// volumes of 2 287 171 and 717 486 ml, and 3014 mbar at 19.8 m.
const handWorked: SacInputs = {
  startPressure: 200,
  endPressure: 60,
  cylinderVolume: 12000,
  oxygen: 209,
  duration: 45 * 60,
  averageDepth: 19.8,
}

describe("sacRate", () => {
  it("agrees with Subsurface to the millilitre", () => {
    expect(sacRate(handWorked, salt)).toBe(11.724)
    expect(sacRate(handWorked, fresh)).toBe(11.958)
    expect(
      sacRate(
        {
          startPressure: 232,
          endPressure: 50,
          cylinderVolume: 11100,
          oxygen: 320,
          duration: 3000,
          averageDepth: 15,
        },
        salt
      )
    ).toBe(15.061)
  })

  it("rounds in calculate_sac's order, litres first", () => {
    // Exactly 22 435.5 ml/min on paper; Subsurface's C, which divides by 1000
    // before rounding, lands just below the half and gives 22 435.
    const inputs = { ...handWorked, cylinderVolume: 10000, duration: 1200 }
    expect(
      sacRate(
        { ...inputs, startPressure: 50, endPressure: 5, averageDepth: 0.001 },
        salt
      )
    ).toBe(22.435)
  })

  it("reads a few per cent below the ideal-gas figure", () => {
    // The same arithmetic in C with Z = 1 gives 12 387 ml/min.
    const ideal = 12.387
    const real = sacRate(handWorked, salt)!
    expect(1 - real / ideal).toBeGreaterThan(0.03)
    expect(1 - real / ideal).toBeLessThan(0.07)
  })

  it("is affected by nitrox only through Z", () => {
    const nitrox = sacRate({ ...handWorked, oxygen: 320 }, salt)!
    expect(nitrox).not.toBe(11.724)
    expect(Math.abs(nitrox - 11.724)).toBeLessThan(0.3)
  })

  it("needs the start pressure above the end pressure", () => {
    expect(sacRate({ ...handWorked, endPressure: 200 }, salt)).toBeNull()
    expect(sacRate({ ...handWorked, endPressure: 210 }, salt)).toBeNull()
    expect(sacRate({ ...handWorked, endPressure: 199 }, salt)).toBe(0.076)
  })

  it("is null when the drop leaves the whole-ml volumes unchanged", () => {
    // 1 ml at 200 and 199.999 bar both hold 191 ml.
    expect(
      sacRate(
        {
          ...handWorked,
          cylinderVolume: 1,
          startPressure: 200,
          endPressure: 199.999,
        },
        salt
      )
    ).toBeNull()
  })

  it("needs every input", () => {
    for (const key of Object.keys(handWorked) as (keyof SacInputs)[]) {
      expect(sacRate({ ...handWorked, [key]: null }, salt), key).toBeNull()
    }
  })

  it("needs a duration and an average depth above zero", () => {
    expect(sacRate({ ...handWorked, duration: 0 }, salt)).toBeNull()
    expect(sacRate({ ...handWorked, averageDepth: 0 }, salt)).toBeNull()
  })

  it("accepts an empty cylinder at the end", () => {
    expect(sacRate({ ...handWorked, endPressure: 0 }, salt)).toBeGreaterThan(
      11.724
    )
  })

  it("is lower for the same gas used deeper or for longer", () => {
    const deeper = sacRate({ ...handWorked, averageDepth: 30 }, salt)!
    const longer = sacRate({ ...handWorked, duration: 3600 }, salt)!
    expect(deeper).toBeLessThan(11.724)
    expect(longer).toBeLessThan(11.724)
  })
})

describe("gasUsed", () => {
  it("is the litres sacRate divides, to the millilitre", () => {
    // The two gas volumes above: 2 287 171 − 717 486 ml.
    expect(gasUsed(handWorked)).toBe(1569.685)
    // EAN32 compresses less than air, so the same drop holds more gas.
    expect(gasUsed({ ...handWorked, oxygen: 320 })).toBe(1591.917)
  })

  it("needs the start pressure above the end pressure", () => {
    expect(gasUsed({ ...handWorked, endPressure: 200 })).toBeNull()
    expect(gasUsed({ ...handWorked, endPressure: 210 })).toBeNull()
  })

  it("needs the cylinder, both pressures and the gas", () => {
    for (const key of [
      "startPressure",
      "endPressure",
      "cylinderVolume",
      "oxygen",
    ] as const) {
      expect(gasUsed({ ...handWorked, [key]: null }), key).toBeNull()
    }
  })
})

describe("pressureSacRate", () => {
  it("scales the gauge's drop to the surface, to the mbar", () => {
    // 140 000 mbar over 3014 / 1013 atm and 45 min is 1045.6 mbar/min.
    expect(pressureSacRate(handWorked, salt)).toBe(1.046)
    // 2955 mbar at 19.8 m in fresh water.
    expect(pressureSacRate(handWorked, fresh)).toBe(1.067)
  })

  it("takes the drop as read, with no compressibility", () => {
    // sacRate over the 12 L cylinder is 0.977 bar/min, as a full cylinder
    // holds less gas than its pressure suggests.
    expect(sacRate(handWorked, salt)! / 12).toBeLessThan(0.98)
  })

  it("needs neither the cylinder nor the gas", () => {
    const gauge = {
      startPressure: 200,
      endPressure: 60,
      duration: 45 * 60,
      averageDepth: 19.8,
    }
    expect(pressureSacRate(gauge, salt)).toBe(1.046)
  })

  it("needs a drop, a duration and an average depth", () => {
    expect(
      pressureSacRate({ ...handWorked, endPressure: 200 }, salt)
    ).toBeNull()
    expect(
      pressureSacRate({ ...handWorked, startPressure: null }, salt)
    ).toBeNull()
    expect(
      pressureSacRate({ ...handWorked, endPressure: null }, salt)
    ).toBeNull()
    expect(pressureSacRate({ ...handWorked, duration: 0 }, salt)).toBeNull()
    expect(pressureSacRate({ ...handWorked, averageDepth: 0 }, salt)).toBeNull()
  })
})

describe("sacDurationAndDepth", () => {
  const samples: Sample[] = [
    { time: 0, depth: 0, temperature: 20, pressure: null },
    { time: 60, depth: 10, temperature: null, pressure: null },
    { time: 600, depth: 10, temperature: null, pressure: null },
    { time: 660, depth: 0, temperature: null, pressure: null },
    { time: 900, depth: 0, temperature: null, pressure: null },
  ]
  const stored = { duration: 700, averageDepth: 8 }

  it("takes both from the samples when neither was typed", () => {
    expect(
      sacDurationAndDepth(
        stored,
        { duration: false, averageDepth: false },
        underwater(samples)
      )
    ).toEqual({ duration: 660, averageDepth: 9.091 })
  })

  it("lets a hand duration beat the sample duration", () => {
    expect(
      sacDurationAndDepth(
        stored,
        { duration: true, averageDepth: false },
        underwater(samples)
      )
    ).toEqual({ duration: 700, averageDepth: 9.091 })
  })

  it("lets a hand average depth beat the samples'", () => {
    expect(
      sacDurationAndDepth(
        stored,
        { duration: false, averageDepth: true },
        underwater(samples)
      )
    ).toEqual({ duration: 660, averageDepth: 8 })
  })

  it("uses the stored values for a dive without samples", () => {
    expect(
      sacDurationAndDepth(
        stored,
        { duration: false, averageDepth: false },
        underwater([])
      )
    ).toEqual(stored)
    expect(
      sacDurationAndDepth(
        { duration: 700, averageDepth: null },
        { duration: false, averageDepth: false },
        null
      )
    ).toEqual({ duration: 700, averageDepth: null })
  })

  it("uses the samples over the computer's averagedepth on fixture dive 63", () => {
    const dive = fixtureDive(63)
    const values = sacDurationAndDepth(
      dive,
      { duration: false, averageDepth: false },
      underwater(dive.samples)
    )
    expect(values).toEqual({ duration: 2502, averageDepth: 20.989 })
    expect(dive.averageDepth).toBe(21.005)
  })
})

describe("storedSampleFigures", () => {
  it("gives the stored figures only when the dive has both", () => {
    expect(
      storedSampleFigures({ sampleDuration: 660, sampleAverageDepth: 9.091 })
    ).toEqual({ duration: 660, averageDepth: 9.091 })
    expect(
      storedSampleFigures({ sampleDuration: null, sampleAverageDepth: 9 })
    ).toBeNull()
    expect(
      storedSampleFigures({ sampleDuration: 660, sampleAverageDepth: null })
    ).toBeNull()
    expect(storedSampleFigures({})).toBeNull()
  })
})

describe("diveSacRate", () => {
  const dive = {
    ...handWorked,
    duration: 45 * 60,
    nitrox: false,
    oxygen: null,
    sampleDuration: null,
    sampleAverageDepth: null,
  }
  const typed = { duration: false, averageDepth: false }

  it("breathes air on a dive with Nitrox off", () => {
    expect(diveSacRate(dive, typed, salt)).toBe(11.724)
  })

  it("takes the samples' figures unless a value was typed", () => {
    const sampled = { ...dive, sampleDuration: 3600, sampleAverageDepth: 30 }
    expect(diveSacRate(sampled, typed, salt)).toBe(
      sacRate({ ...handWorked, duration: 3600, averageDepth: 30 }, salt)
    )
    expect(
      diveSacRate(sampled, { duration: true, averageDepth: true }, salt)
    ).toBe(11.724)
  })

  it("uses the dive's nitrox mix", () => {
    expect(
      diveSacRate({ ...dive, nitrox: true, oxygen: 320 }, typed, salt)
    ).toBe(sacRate({ ...handWorked, oxygen: 320 }, salt))
  })
})
