import { airOxygen } from "@shylog/core"

// A mix in per cent as the tools work with it: 21 and below are air,
// 20.9 % in every calculation.
export const oxygenOf = (percent: number) =>
  percent <= 21 ? airOxygen : Math.round(percent * 10)

// To the tenth, from what was typed, with a comma for a point. Under 21 is
// taken as still being typed (the 3 of 32), so the figures wait.
export function parsePercent(text: string) {
  const value = Number.parseFloat(text.replace(",", "."))
  if (Number.isNaN(value) || value < 21) return null
  return Math.min(100, Math.round(value * 10) / 10)
}

export const percentText = (percent: number) =>
  percent.toFixed(1).replace(/\.0$/, "")

export const mixName = (percent: number) =>
  percent <= 21
    ? "Air"
    : percent >= 100
      ? "Pure O₂"
      : `EAN${percentText(percent)}`
