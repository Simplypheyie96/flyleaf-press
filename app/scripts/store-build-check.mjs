// Store builds must never reuse an iOS build number at or below 20: App Store Connect build 20
// (2026-12-07) was made before the App Review 5.6 fix and still carries web-only code. Raise the
// build number (ios/App/App.xcodeproj/project.pbxproj, CURRENT_PROJECT_VERSION) before archiving.
import { readFileSync } from 'node:fs'
const LAST_BAD = 20
const pbx = readFileSync(new URL('../ios/App/App.xcodeproj/project.pbxproj', import.meta.url), 'utf8')
const builds = [...pbx.matchAll(/CURRENT_PROJECT_VERSION = (\d+);/g)].map(m => +m[1])
if (!builds.length || Math.min(...builds) <= LAST_BAD) {
  console.error(`iOS build number ${builds.join('/')} is not allowed: use ${LAST_BAD + 1} or higher (build ${LAST_BAD} lacks the App Review 5.6 fix).`)
  process.exit(1)
}
