/**
 * Prototype versions — a release train the viewer can switch between, so a stakeholder can
 * compare what ships now with what is proposed next. Each version is named after what it
 * adds, not a quarter, and includes every version listed before it: order in VERSIONS is the
 * order of the train. Features check `atLeast()` against the version that introduced them;
 * everything else is shared by every version.
 */
export interface PrototypeVersion {
  id: string
  label: string
  description: string
}

export const VERSIONS: PrototypeVersion[] = [
  { id: 'rilis-berjalan', label: 'Rilis berjalan', description: 'Yang sedang berjalan — Lampiran 1 diisi manual atau impor template DJP' },
  { id: 'rekonsiliasi-fiskal', label: 'Rekonsiliasi fiskal', description: 'Tarik data dari Jurnal, pemetaan CoA → akun DJP, koreksi per akun' },
  { id: 'api-key-djp', label: 'API Key DJP', description: 'API Key PJAP Coretax: hubungkan kunci DJP per perusahaan, prompt saat dibutuhkan, status per entitas' },
  { id: 'self-serve-subscription', label: 'Self-serve subscription', description: 'Perpanjang langganan sendiri saat kuota habis menjelang perpanjangan' },
  { id: 'bayar-lapor-spt', label: 'Bayar & Lapor SPT', description: 'SPT Kurang Bayar: cek deposit Coretax, bayar dengan deposit atau ID Billing, lalu lapor' },
]

/** What opens when nothing was chosen. */
export const DEFAULT_VERSION = 'rilis-berjalan'

/** Quarter ids used before versions were named; old shared links (?v=27Q1) still resolve. */
const LEGACY_IDS: Record<string, string> = {
  '26Q4': 'rilis-berjalan',
  '27Q1': 'rekonsiliasi-fiskal',
  '27Q2': 'api-key-djp',
}

export const isVersion = (v: unknown): v is string => VERSIONS.some(x => x.id === v)

/** A known version id, mapping legacy quarter ids; null when it is neither. */
export function resolveVersion(v: unknown): string | null {
  if (isVersion(v)) return v
  return typeof v === 'string' && LEGACY_IDS[v] ? LEGACY_IDS[v] : null
}

const rank = (id: string) => VERSIONS.findIndex(v => v.id === id)

/** True when `current` sits at or after `target` on the train. */
export const atLeast = (current: string, target: string) => rank(current) >= rank(target) && rank(target) >= 0
