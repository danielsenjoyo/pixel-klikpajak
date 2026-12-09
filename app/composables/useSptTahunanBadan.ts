import { sptTahunanBadanSeed, type SptTahunanBadan } from '~/data/sptTahunanBadan'

// Session-scoped store for the SPT Tahunan Badan list (mock backend).
export function useSptTahunanBadan() {
  const list = useState<SptTahunanBadan[]>('kp-spt-tahunan-badan', () => sptTahunanBadanSeed.map(s => ({ ...s })))

  /** Newest tax year first, then latest pembetulan. */
  const sorted = computed(() => [...list.value].sort((a, b) => b.year - a.year || b.revision - a.revision))

  /** An unfinished SPT for the year blocks creating another one. */
  function hasOpenSpt(year: number) {
    return list.value.some(s => s.year === year && s.status !== 'SUBMITTED')
  }

  /** New SPT for a book year: pembetulan = one past the latest existing revision. */
  function create(year: number, startMonth: number): SptTahunanBadan {
    const revisions = list.value.filter(s => s.year === year).map(s => s.revision)
    const revision = revisions.length ? Math.max(...revisions) + 1 : 0
    // A pembetulan opened now has nothing settled yet, so TAM reads 0 until a payment or
    // an SKPPKP refund is recorded against it; a normal return has no angka 18 at all.
    const spt: SptTahunanBadan = {
      id: `sptb-${year}-${revision}-${Date.now()}`,
      year,
      startMonth,
      revision,
      status: 'READY',
      ntte: null,
      createdAt: new Date().toISOString(),
      note: null,
      postedAt: null,
      tamPembetulanSebelumnya: revision === 0 ? null : 0,
    }
    list.value = [spt, ...list.value]
    return spt
  }

  function remove(id: string) {
    list.value = list.value.filter(s => s.id !== id)
  }

  function get(id: string) {
    return list.value.find(s => s.id === id)
  }

  /**
   * Posting SPT — commit the working figures so the SPT reflects the source data, and stamp
   * the time the section menu reports. Separate from Lapor: posting can be repeated, and it
   * sends nothing to DJP.
   */
  function post(id: string) {
    const at = new Date().toISOString()
    list.value = list.value.map(s => (s.id === id ? { ...s, postedAt: at } : s))
    return at
  }

  /** Lapor SPT → handed to DJP; the list shows "Diproses ke DJP". */
  function submit(id: string) {
    list.value = list.value.map(s => (s.id === id ? { ...s, status: 'IN_PROGRESS' as const } : s))
  }

  /**
   * Bayar & Lapor SPT (PRD US-001 AC-08, US-003 AC-03): DJP accepted the return, so the status
   * goes straight to submitted and the NTTE makes the BPE downloadable. A rejection never
   * reaches here — the SPT stays as it was and the caller shows DJP's message.
   */
  function file(id: string, ntte: string) {
    list.value = list.value.map(s => (s.id === id ? { ...s, status: 'SUBMITTED' as const, ntte, note: null } : s))
  }

  return { list, sorted, hasOpenSpt, create, remove, get, post, submit, file }
}
