import { describe, expect, it } from "vitest"

import { blankSac, sacFigures, type SacValues } from "./sac"

// Core's hand-worked dive: 12 L, 200 → 60 bar, 45 min at 19.8 m, air.
const typed: SacValues = {
  ...blankSac,
  cylinderVolume: "12",
  startPressure: "200",
  endPressure: "60",
  duration: "45",
  averageDepth: "19,8",
}

describe("sacFigures", () => {
  it("works out core's figures from what's typed, a comma for a point", () => {
    expect(sacFigures(typed)).toEqual({
      sac: 11.724,
      gasUsed: 1569.685,
      pressureRate: 1.046,
      errors: {},
    })
    const fresh = sacFigures({ ...typed, waterType: "fresh" })
    expect(fresh.sac).toBe(11.958)
    expect(fresh.pressureRate).toBe(1.067)
  })

  it("shows each figure once its own inputs are in", () => {
    const gasOnly = sacFigures({ ...typed, duration: "", averageDepth: "" })
    expect(gasOnly).toMatchObject({ sac: null, pressureRate: null })
    expect(gasOnly.gasUsed).toBe(1569.685)
    const noCylinder = sacFigures({ ...typed, cylinderVolume: "" })
    expect(noCylinder).toMatchObject({ sac: null, gasUsed: null })
    expect(noCylinder.pressureRate).toBe(1.046)
    expect(sacFigures(blankSac)).toEqual({
      sac: null,
      gasUsed: null,
      pressureRate: null,
      errors: {},
    })
  })

  it("waits for the oxygen with Nitrox on, as the dive form's SAC does", () => {
    const waiting = sacFigures({ ...typed, nitrox: true })
    expect(waiting).toMatchObject({ sac: null, gasUsed: null, errors: {} })
    expect(waiting.pressureRate).toBe(1.046)
    const nitrox = sacFigures({ ...typed, nitrox: true, oxygen: "32" })
    expect(nitrox.gasUsed).toBe(1591.917)
    expect(nitrox.sac).not.toBe(11.724)
  })

  it("takes a twinset's 24 L, past the dive form's single cylinder", () => {
    expect(sacFigures({ ...typed, cylinderVolume: "24" }).sac).toBeCloseTo(
      23.448,
      2
    )
  })

  it("says why a field gives no figure", () => {
    const { errors, sac } = sacFigures({
      ...typed,
      cylinderVolume: "0",
      oxygen: "18",
      nitrox: true,
      endPressure: "210",
      duration: "45.5",
      averageDepth: "deep",
    })
    expect(sac).toBeNull()
    expect(errors).toEqual({
      cylinderVolume: "Must be above 0",
      oxygen: "Between 21 and 100",
      endPressure: "Above the start pressure",
      duration: "Whole numbers only",
      averageDepth: "Not a number",
    })
    expect(sacFigures({ ...typed, endPressure: "200" }).errors).toEqual({
      endPressure: "No gas used",
    })
    expect(sacFigures({ ...typed, startPressure: "-5" }).errors).toEqual({
      startPressure: "Can't be negative",
    })
    expect(sacFigures({ ...typed, cylinderVolume: "0.0001" }).errors).toEqual({
      cylinderVolume: "Too small",
    })
    expect(sacFigures({ ...typed, duration: "-3" }).errors).toEqual({
      duration: "Must be above 0",
    })
    expect(sacFigures({ ...typed, duration: "0" }).errors).toEqual({
      duration: "Must be above 0",
    })
  })
})
