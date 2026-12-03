import {
  type ConnectionStatus,
  type DjpResponse,
  type EntityRow,
  type EntryPoint,
  type EventName,
  EVENTS,
  type KeyConnection,
  type KeyRole,
  type TrackedEvent,
  type ValidationReason,
  SEED_CONNECTIONS,
  canManageKey,
  emptyConnection,
  entityRows,
  maskKey,
  needsKey,
  nextToConnect,
  statusAfter,
  summarise,
  validateKey,
} from '~/data/djpApiKey'
import { dmyFromToday } from '~/utils/date'

/**
 * API Key PJAP state for the active company, plus the group view across every entity.
 * PRD: Confluence PD/51418988545.
 *
 * Nothing here decides a rule — status transitions, masking and routing all come from
 * `data/djpApiKey.ts`, so the business logic can be read against the PRD without opening
 * a component.
 *
 * The key itself never reaches this store. `connect()` hands the pasted value to the
 * (mock) DJP check and keeps only the mask, which is what P0-1 promises: the plaintext
 * exists for the length of one validation and nowhere else.
 */

export type ConnectPhase = 'idle' | 'checking' | 'success' | 'error'

interface DjpKeyState {
  connections: Record<number, KeyConnection>
  /** Who the viewer is. Open question in the PRD; a dev control until roles land. */
  role: KeyRole
  /** How the mocked DJP answers the next check. */
  djp: DjpResponse
  /** Seeing the group view at all is a group-admin privilege (P1-1). */
  isGroupAdmin: boolean
  events: TrackedEvent[]
  /** Companies whose admins were told the key stopped working (P0-5, one per change). */
  notifiedInvalid: number[]
}

function createState(): DjpKeyState {
  return {
    connections: structuredClone(SEED_CONNECTIONS),
    role: 'admin',
    djp: 'accept',
    isGroupAdmin: true,
    events: [],
    notifiedInvalid: [],
  }
}

/** How long the mocked DJP round-trip takes — long enough to see the checking state. */
const CHECK_MS = 900

export function useDjpApiKey() {
  const { company, companyId, switchCompany } = useSession()
  const state = useState<DjpKeyState>('kp-djp-api-key', createState)

  const connection = computed<KeyConnection>(() => state.value.connections[companyId.value] ?? emptyConnection())
  const status = computed<ConnectionStatus>(() => connection.value.status)
  const isConnected = computed(() => status.value === 'connected')
  const role = computed(() => state.value.role)
  const canManage = computed(() => canManageKey(state.value.role))

  // ── Tracking (P0-6) ────────────────────────────────────────────────────────
  // Mixpanel is not wired into the prototype, so events are kept in memory and logged in
  // dev. The call sites are the ones the funnel needs, which is the part worth reviewing.
  function track(name: EventName, props: Record<string, string | number | null> = {}) {
    const event: TrackedEvent = {
      name,
      at: Date.now(),
      props: { companyId: companyId.value, role: state.value.role, ...props },
    }
    state.value.events = [...state.value.events, event]
    if (import.meta.dev) console.info('[mixpanel]', name, event.props)
  }

  // ── Connect ────────────────────────────────────────────────────────────────
  const phase = ref<ConnectPhase>('idle')
  const reason = ref<ValidationReason | null>(null)

  function resetConnect() {
    phase.value = 'idle'
    reason.value = null
  }

  /**
   * Paste → format check → DJP check, with no separate "Test" button (P0-2). A rejection
   * that DJP actually made also writes the stored status, so a key that was Connected and
   * is now refused does not keep claiming it works.
   */
  async function connect(raw: string, entry: EntryPoint): Promise<boolean> {
    track(EVENTS.pasted, { entry })
    phase.value = 'checking'
    reason.value = null

    const result = validateKey(raw, state.value.djp)
    // A value that never left the browser costs no round trip.
    if (result.reason !== 'format') await new Promise(r => setTimeout(r, CHECK_MS))

    const today = dmyFromToday(0)
    const current = state.value.connections[companyId.value] ?? emptyConnection()

    // What is stored only moves when DJP answered. A format error is a typo in a field —
    // the connection is exactly as it was, and recording a check that never happened
    // would backdate "Terakhir diperiksa ke DJP" to a call DJP never received.
    if (result.reason !== 'format') {
      const status = statusAfter(current.status, result)
      const next: KeyConnection = result.ok
        ? { status: 'connected', maskedKey: maskKey(raw), connectedAt: today, lastCheckedAt: today, lastError: null }
        : {
            ...current,
            status,
            // A refused key is not a key we hold any more: drop the mask with it, so the
            // settings page cannot show "•••• 9f21" next to "Tidak valid" and read as if
            // some other key were still in place.
            maskedKey: status === 'invalid' ? null : current.maskedKey,
            // An unreachable DJP judged nothing, so the last successful check still stands.
            lastCheckedAt: result.reason === 'djp_unavailable' ? current.lastCheckedAt : today,
            lastError: result.reason,
          }
      state.value.connections = { ...state.value.connections, [companyId.value]: next }
    }

    if (result.ok) {
      phase.value = 'success'
      track(EVENTS.validationSucceeded, { entry })
      return true
    }
    phase.value = 'error'
    reason.value = result.reason
    track(EVENTS.validationFailed, { entry, reason: result.reason })
    return false
  }

  /** Replacing is connecting again: the same two steps, so there is no separate path. */
  function removeKey(entry: EntryPoint = 'settings') {
    state.value.connections = { ...state.value.connections, [companyId.value]: emptyConnection() }
    state.value.notifiedInvalid = state.value.notifiedInvalid.filter(id => id !== companyId.value)
    resetConnect()
    track(EVENTS.removed, { entry })
  }

  function openCoretax(entry: EntryPoint) {
    track(EVENTS.openCoretaxClicked, { entry })
  }

  function promptViewed(entry: EntryPoint, feature: string) {
    track(EVENTS.promptViewed, { entry, feature })
  }

  /**
   * DJP refusing a key we already hold, discovered on a later call rather than at paste
   * time (P0-5). One notification per change to Invalid — re-running the same failing
   * action must not notify again.
   */
  function markInvalid(id: number = companyId.value) {
    const current = state.value.connections[id] ?? emptyConnection()
    if (current.status !== 'connected') return false
    state.value.connections = {
      ...state.value.connections,
      [id]: { ...current, status: 'invalid', maskedKey: null, lastCheckedAt: dmyFromToday(0), lastError: 'rejected' },
    }
    const isFirst = !state.value.notifiedInvalid.includes(id)
    if (isFirst) state.value.notifiedInvalid = [...state.value.notifiedInvalid, id]
    track(EVENTS.invalidDetected, { companyId: id, notified: isFirst ? 1 : 0 })
    return isFirst
  }

  /**
   * What a key-dependent feature gets when it asks for the key (P0-3, P0-5).
   *
   * A connected key is still checked at the moment it is used: revocation happens in
   * Coretax, in one click, with no notice to us, so the first sign of it is the call DJP
   * refuses. That is also why a feature must route through here instead of reading
   * `isConnected` — a stored "Terhubung" is a memory of the last check, not a promise.
   */
  function useKeyFor(feature: string): 'ok' | 'needs_key' | 'revoked' | 'djp_down' {
    if (needsKey(status.value)) {
      promptViewed('just_in_time', feature)
      return 'needs_key'
    }
    if (state.value.djp === 'accept') return 'ok'
    if (state.value.djp === 'unavailable') return 'djp_down'
    markInvalid()
    promptViewed('just_in_time', feature)
    return 'revoked'
  }

  // ── Group view (P1-1, P1-2) ────────────────────────────────────────────────
  const entities = computed<EntityRow[]>(() => entityRows(state.value.connections))
  const summary = computed(() => summarise(entities.value))
  const isGroupAdmin = computed(() => state.value.isGroupAdmin)

  /** Opening the next entity means becoming it — the key is per company (P0-1). */
  function goToNextEntity(afterId?: number) {
    const next = nextToConnect(entities.value, afterId)
    if (!next) return null
    switchCompany(next.row.companyId)
    resetConnect()
    return next
  }

  const nextEntity = computed(() => nextToConnect(entities.value, companyId.value))

  // ── Dev scenario controls ──────────────────────────────────────────────────
  const setRole = (r: KeyRole) => { state.value.role = r }
  const setDjp = (d: DjpResponse) => { state.value.djp = d }
  const setGroupAdmin = (v: boolean) => { state.value.isGroupAdmin = v }
  const setStatus = (s: ConnectionStatus) => {
    const today = dmyFromToday(0)
    state.value.connections = {
      ...state.value.connections,
      [companyId.value]: s === 'connected'
        ? { status: 'connected', maskedKey: '•••• •••• 3e5d', connectedAt: today, lastCheckedAt: today, lastError: null }
        : s === 'invalid'
          ? { status: 'invalid', maskedKey: null, connectedAt: connection.value.connectedAt, lastCheckedAt: today, lastError: 'rejected' }
          : emptyConnection(),
    }
    resetConnect()
  }
  const resetScenario = () => { state.value = createState() }

  return {
    company,
    companyId,
    connection,
    status,
    isConnected,
    role,
    canManage,
    djp: computed(() => state.value.djp),
    events: computed(() => state.value.events),
    // connect flow
    phase,
    reason,
    connect,
    resetConnect,
    removeKey,
    openCoretax,
    promptViewed,
    markInvalid,
    useKeyFor,
    // group
    entities,
    summary,
    isGroupAdmin,
    nextEntity,
    goToNextEntity,
    // dev
    setRole,
    setDjp,
    setGroupAdmin,
    setStatus,
    resetScenario,
  }
}
