<script setup lang="ts">
import {
  MpBadge,
  MpButton,
  MpSelect,
  MpTable,
  MpTableBody,
  MpTableCell,
  MpTableContainer,
  MpTableHead,
  MpTableRow,
  MpText,
} from '@mekari/pixel3'
import {
  type ConnectionStatus,
  STATUS_BADGE,
  STATUS_LABEL,
  type EntityRow,
  needsKey,
} from '~/data/djpApiKey'
import blankSlateImage from '~/assets/images/blankslate-spt.png'
import { downloadCsv, toCsv } from '~/utils/csv'

/**
 * Group view (PRD P1-1): every entity with its status, so a group admin can see what is
 * left instead of discovering it one filing at a time. The guided sequence (P1-2) is the
 * button above it — it opens the next unconnected entity rather than making the admin
 * pick one out of the list.
 */
const props = defineProps<{
  rows: EntityRow[]
  /** Which row is the company the viewer is currently in. */
  activeId: number
  /** A viewer who cannot connect a key is only ever looking. */
  canManage: boolean
  next: { row: EntityRow, done: number, total: number } | null
}>()
const emit = defineEmits<{ open: [row: EntityRow], next: [] }>()

const filter = ref<'all' | ConnectionStatus>('all')

const FILTERS: { value: 'all' | ConnectionStatus, label: string }[] = [
  { value: 'all', label: 'Semua status' },
  { value: 'connected', label: STATUS_LABEL.connected },
  { value: 'not_connected', label: STATUS_LABEL.not_connected },
  { value: 'invalid', label: STATUS_LABEL.invalid },
]

const filtered = computed(() => (filter.value === 'all'
  ? props.rows
  : props.rows.filter(r => r.status === filter.value)))

// A group can run to dozens of entities (the PRD's own example is 30), so the table
// paginates like every other list in the product.
const page = ref(1)
const perPage = ref(10)
const paged = computed(() => filtered.value.slice((page.value - 1) * perPage.value, page.value * perPage.value))
watch(filter, () => { page.value = 1 })

/** Exports what is on screen, filter included — otherwise the file contradicts the view. */
function exportCsv() {
  const header = ['Perusahaan', 'NPWP', 'Status API Key PJAP', 'Terakhir diperiksa']
  const body = filtered.value.map(r => [r.name, r.npwp, STATUS_LABEL[r.status], r.lastCheckedAt ?? '—'])
  downloadCsv('status-api-key-pjap.csv', toCsv([header, ...body]))
}
</script>

<template>
  <section class="djp-entities">
    <div class="djp-entities__head">
      <div>
        <MpText as="h2" size="h2" weight="semiBold">Status seluruh entitas</MpText>
        <MpText size="body-small" color="text.secondary">
          Kunci berlaku per NPWP, jadi setiap entitas menghubungkannya sendiri.
        </MpText>
      </div>

      <div class="djp-entities__actions">
        <MpSelect id="djp-entities-filter" v-model="filter" aria-label="Saring menurut status">
          <option v-for="f in FILTERS" :key="f.value" :value="f.value">{{ f.label }}</option>
        </MpSelect>
        <MpButton id="djp-entities-export" variant="secondary" left-icon="download" @click="exportCsv">
          Ekspor CSV
        </MpButton>
        <MpButton v-if="next" id="djp-entities-next" @click="emit('next')">
          Hubungkan entitas berikutnya ({{ next.done }} dari {{ next.total }})
        </MpButton>
      </div>
    </div>

    <MpTableContainer v-if="filtered.length">
      <MpTable>
        <MpTableHead>
          <MpTableRow>
            <MpTableCell scope="col">Perusahaan</MpTableCell>
            <MpTableCell scope="col">NPWP</MpTableCell>
            <MpTableCell scope="col">Status</MpTableCell>
            <MpTableCell scope="col">Terakhir diperiksa</MpTableCell>
            <MpTableCell scope="col" class="djp-entities__right">Aksi</MpTableCell>
          </MpTableRow>
        </MpTableHead>
        <MpTableBody>
          <MpTableRow v-for="row in paged" :key="row.companyId">
            <MpTableCell as="td" scope="row">
              {{ row.name }}
              <MpText v-if="row.companyId === activeId" as="span" size="label-small" color="text.secondary">
                · perusahaan aktif
              </MpText>
            </MpTableCell>
            <MpTableCell as="td">{{ row.npwp }}</MpTableCell>
            <MpTableCell as="td">
              <MpBadge for="tableStatus" :type="STATUS_BADGE[row.status]">{{ STATUS_LABEL[row.status] }}</MpBadge>
            </MpTableCell>
            <MpTableCell as="td">{{ row.lastCheckedAt ?? '—' }}</MpTableCell>
            <MpTableCell as="td" class="djp-entities__right">
              <MpButton
                :id="`djp-entities-open-${row.companyId}`"
                variant="textLink"
                @click="emit('open', row)"
              >
                {{ canManage && needsKey(row.status) ? 'Hubungkan' : 'Lihat' }}
              </MpButton>
            </MpTableCell>
          </MpTableRow>
        </MpTableBody>
      </MpTable>
    </MpTableContainer>
    <KpPagination
      v-if="filtered.length"
      id="djp-entities-pagination"
      v-model:page="page"
      v-model:per-page="perPage"
      :total="filtered.length"
    />

    <KpBlankSlate
      v-else
      :image="blankSlateImage"
      title="Tidak ada entitas dengan status ini"
      description="Ubah saringan untuk melihat entitas lain."
    />
  </section>
</template>

<style scoped>
.djp-entities {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-4);
}

.djp-entities__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mp-spacing-4);
  align-items: flex-end;
  justify-content: space-between;
}

.djp-entities__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mp-spacing-2);
  align-items: center;
}

.djp-entities__right {
  text-align: right;
}
</style>
