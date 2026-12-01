import { textSummary } from 'https://jslib.k6.io/k6-summary/0.1.0/index.js'

// Writes the full k6 summary as JSON under loadtests/results/ (one file per
// script + profile) and keeps the usual console summary.
export function summaryWriter(scriptName, profileName) {
  return (data) => ({
    [`results/${scriptName}-${profileName}.json`]: JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
  })
}
