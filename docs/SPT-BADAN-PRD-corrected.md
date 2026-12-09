**Consolidated PRD (single source of truth).** Merges the strategy/scope PRD (formerly this page) with the UAT-grounded requirements spec (*"SPT Badan Rupiah — Filing & Reporting, US-001–026"*, previously PD/`51354533889`, now merged here). The F1–F17 requirement scheme is retired; **the US-001–026 stories are the requirement backbone.**

|  |  |
| --- | --- |
| **Product** | Klikpajak (Mekari) |
| **Squad** | KVAL |
| **Owner** | Ummu Salamah (PM) |
| **Status** | Draft — consolidated v1.0, for review |
| **Design reference** | Clickable prototype (Induk + Lampiran 1–14): [mekari-klikpajak.vercel.app](https://mekari-klikpajak.vercel.app/main/efiling/report-v2/spt-tahunan-badan) |
| **Requirement source of truth** | DJP UAT packs — *Uji Mandiri SPT PPh Tahunan Badan Rupiah* (TC-SPT-01→05) + *Pengembalian Pendahuluan (Pendul)* (TC-SPT-Tahunan-Badan-Pendul-01→06) |
| **Field/column authority** | DJP *"Form SPT Badan Rupiah buat PJAP"* workbook (35 tabs). API field names quoted **verbatim**. |
| **Regulatory basis** | PER-11/PJ/2025; UU PPh (UU 7/2021 HPP) Pasal 17/31E/6/9/11; PP-55/2022; PMK 66/2023 |
| **Compliance rule** | Requirements are fixed externally. Hierarchy on any disagreement: **DJP spec \> validated UAT \> PRD prose.** A UAT expected value that contradicts the DJP spec is a defect, not law. |

---

## 1. TL;DR

Coretax replaces the old e-SPT/e-Filing flow for SPT Tahunan PPh Badan from Tax Year 2025 (filed Jan–Apr 2026). The form is **question-driven**: the Induk asks conditional questions (Sections A–J) that determine which of the 14 lampiran (with sub-parts L1A–L1L, L10A–D, L11A–C, L12A–B, L13A–C) the taxpayer must complete. Financial input uses **12 sector-specific L1 schemas**; fiscal corrections are entered **per account line** in the P&L. DJP prefill supplies identity, bukti potong/eBupot, PPh 25 instalments and prior-year figures.

As PJAP, Klikpajak must create/obtain, fill, submit, validate and verify the return end-to-end via the DJP/PJAP interfaces (IF\_TXR\_037/038/039, submit/validate/status, folder-100 over SFTP), passing DJP Uji Mandiri + Uji Teknis. **MVP loads heavy financial data by manual entry / template import; Jurnal auto-pull, XBRL/XML and AI koreksi are explicitly deferred** (see §5).

---

## 2. Problem & business impact

**For the taxpayer**

- Coretax SPT Tahunan Badan is materially harder than the old form: fiscal reconciliation now happens line-by-line inside a DJP chart of accounts, not on a separate worksheet.
- The taxpayer must answer \~25 conditional Induk questions correctly; a wrong answer hides a required lampiran and produces an incomplete or rejected SPT.
- Data sits in three places — accounting system (P&L, balance sheet, asset register), withholding evidence (bupot), DJP prefill. Manual reconciliation causes most delays and errors.
- One annual window, hard deadline. Missing it incurs sanctions and is unrecoverable for that period.

**For Klikpajak**

- SPT Tahunan Badan is the last major compliance product not offered in-platform. Customers file everything else with us, then leave yearly to file the annual return in Coretax.
- That break weakens the "single compliance platform" position for enterprise accounts and shifts the highest-stakes filing to a competitor or consultant.
- Enterprise groups with multiple entities lack a consolidated way to track annual filing status.

**Business impact:** retention/expansion on enterprise accounts (annual filing is a renewal conversation); monetisation tied to entity count; protect the ERP↔tax integration story.

---

## 3. Goals & non-goals

### Goals

1. A taxpayer completes and files SPT Tahunan PPh Badan (Rupiah) end-to-end in Klikpajak without opening Coretax.
2. Financial, asset and credit data are entered manually **or via template import** in MVP; the product is built so that **Jurnal/Mekari ERP auto-pull can slot in as PRD B** (see §5) without re-architecting the fill layer.
3. The product prevents rejection by checking every DJP validation and cross-form rule before submit.
4. Multi-entity groups can view annual filing status per entity in one place — **phase 2 / not part of the UAT MVP** (see §5, §12).

> **Change from prior parent PRD (C2):** Goal 2 previously framed Jurnal/ERP auto-pull as core MVP. Grounded scope now: MVP = manual/import; **auto-pull + COA-mapping layer = PRD B.**

### Non-goals (this MVP)

- SPT Tahunan PPh **Orang Pribadi**.
- **USD** SPT Tahunan Badan; **Hulu Migas / K3S** variants (Rupiah and USD).
- Tax planning, fiscal advisory, deferred-tax computation.
- Automated posting of the filing result back into the ERP ledger.
- CbCR **generation** — MVP supports attaching the CbCR receipt only.
- **AI-assisted koreksi fiskal suggestion → PRD A.**
- **Jurnal TB sync + XBRL/XML import → PRD B.**

---

## 4. Personas

| ID | Persona | Job to be done |
| --- | --- | --- |
| P1 | **Tax preparer** | Assemble numbers, fill Induk + lampiran, resolve validation errors. Primary actor. |
| P2 | **Authorized signer** (director / authorised) | E-sign, submit (Bayar & Lapor), confirm payment. |
| P3 | **Tax/Legal config owner** | Own versioned config: activation matrix, koreksi codes, enums, thresholds. |
| P4 | **Tax manager / controller (reviewer)** | Review fiscal reconciliation and tax computation before sign-off. |
| P5 | **Consultant / kuasa** | Prepare and file for multiple client entities. |
| P6 | **Group tax lead (enterprise)** | Monitor filing status and deadline exposure across entities (phase 2). |
| S1 | **PJAP application (system)** | Execute DJP interfaces; folded into ACs. |

---

## 5. Scope & phasing

**In scope (MVP):** Rupiah variant, TY 2025+; **status Normal & Pembetulan**; Induk (Header + Sections A–J) + all 14 lampiran including sector variants L1A–L1L and sub-parts L10A–D, L11A–C, L12A–B, L13A–C; create/obtain → open/render → fill → submit (**Kurang Bayar / Nihil / Lebih Bayar / Pembetulan**, incl. **Pengembalian Pendahuluan / FAST\_REFUND**) → validate → verify; DJP integration + folder-100; e-signing; attachment upload a.1–j; accrual & cash methods; non-calendar tahun buku.

**Sectors:** all 12 L1 schemas (A Umum … L Pembiayaan). Recommended build order inside the same release: engine + sector-independent lampiran + **L1-A/B/C/D first** (design-partner beta), remaining 8 sector schemas behind toggles — content-only work on the same engine, not a scope cut.

**Deferred — PRD A (differentiator):** AI-assisted koreksi fiskal suggestion with cited legal basis. No competitor does this; kept out of the compliance MVP deliberately.

**Deferred — PRD B (data plumbing):** Jurnal trial-balance sync; XBRL/XML import; ERP fixed-asset auto-pull; the persistent **ERP→DJP COA mapping layer**. MVP stand-in = Excel/template import + manual entry (provenance tag `Import (MVP)`).

**Scope decisions to confirm with leadership**

- **Multi-entity / group dashboard (C3):** the prior parent PRD listed this as in-scope (F17). It has **no UAT coverage and no stories here.** Decision needed: phase 2 / its own PRD, or add stories. Treated as **phase 2** until decided (see §12).
- **PJAP licence** covers SPT Tahunan Badan create/fill/submit, and prefill latency — hard dependency (§15).

---

## 6. End-to-end flow (readable overview)

1. **Select entity + tax year** → create/obtain the SPT draft (Coretax "Buat Konsep SPT").
2. **Choose accounting method** (Accrual default; Cash only with DJP permission LA.04-02).
3. **Trigger prefill / posting** → pull DJP data (bukti potong, PPh Final, PPh 25 instalments, ownership, prior-year). Wait for completion before editing.
4. **Enter / import financials** → P&L, balance sheet, asset register via template import or manual (Jurnal auto-pull = PRD B).
5. **Answer the Induk questions** (A–H) → lampiran set activates dynamically.
6. **Complete activated lampiran** → L1 + L2–L14 as activated.
7. **Upload attachments** (Section I) — mandatory ones enforced by answers.
8. **Run validation** → blocking errors + warnings, deep-linked to field.
9. **Review consolidated tax computation** → Induk C–G cross-checked against lampiran totals.
10. **Sign** (KO DJP passphrase / supported provider).
11. **Pay & file** → tax-deposit transfer or billing code; refund route if Lebih Bayar; extension offered at submit.
12. **Receive & store BPE** → filing history (and group dashboard, phase 2).

---

## 7. Standard rules applied to every story

Defaults that apply to **every** story in §9. Each story restates the relevant ones in plain words (after *"Standard behavior also applies —"*) then lists only what's specific to it. This section is the master list.

**Every fill story (Induk + all lampiran):** render all Coretax-template fields in order, read-only fields locked · prefill from DJP where a real source exists (registration identity, eBupot/bukti potong, PPh 25 payments, prior-year SPT), each with a `detected` badge — never badge a field the MVP can't actually prefill · recompute computed fields live per the mapping; computed fields aren't hand-editable · Save Draft persists against `idSPT` and reopens intact · validate on save (block or warn per the story) before any DJP submission.

**Every lifecycle story (create / open / submit / verify):** call the correct DJP interface (IF\_TXR\_037 obtain / 038 create / 039 retrieve / submit / validate / status) with a valid payload · ingest the async result DJP writes to folder 100 over SFTP · on failure, list the specific failing field(s) + DJP message and preserve all entered data.

**Validation defaults:** Tax Year ≥ 2025 · IDR = dot-thousands, no decimals, empty numeric = 0 (not null) · read-only/computed fields reject edits.

**Error-handling defaults:** DJP timeout/5xx → retry, data preserved · folder-100 unavailable → "awaiting DJP result", never a false success · save failure → no partial write, data retained on screen.

**Dependencies (all stories):** versioned regulatory config (activation matrix, koreksi codes FPO-01..12 / FNE-01..04, enums, thresholds) owned & signed off by Tax/Legal (P3) · DJP interfaces + folder-100 access · DJP form-spec workbook + mapping sheet.

**Performance:** render/save \<3s, recalc \<500ms. **Localization:** UI Bahasa; messages Bahasa + English.

**Observability (all stories):** log every DJP call; submission success rate ≥98%, p95 latency \<8s; per-lampiran completion time + error rate; audit every SPT-data write.

### 7.1 Provenance tags

**Prefilled (DJP)** from registration/eBupot/PPh 25 payments/prior-year SPT (editable unless read-only; shows `detected` badge) · **Manual** preparer entry · **Import (MVP)** Excel/template stand-in for ERP pull (**Jurnal auto-pull = PRD B**) · **Computed** engine-derived, read-only.

### 7.2 Data-type vocabulary (Field-spec "Type" column)

`Text` · `Text(NPWP/TIN)` 16-digit/formatted · `Enum(<list>)` DJP code list · `Date` · `Year` 4-digit · `Decimal(IDR)` rupiah, no decimals · `Decimal(USD)` · `Decimal(%)` · `Boolean` Ya/Tidak · `File(PDF)` · `Computed(<type>)` read-only.

> Where the workbook has a column header but no API field name, the Field-spec row shows `— (not in form-spec sheet)` and is flagged (OI-fields). Nothing is invented.

---

## 8. Activation matrix (single canonical table)

Merges the parent PRD's fuller question text with the UAT doc's Induk API field names. Governed by versioned config signed off by Tax/Legal. Induk fields quoted from tab INDUK-1/2 (`MainFormData.*`).

| Lampiran | Precondition (Induk) | Induk API field | Activation type |
| --- | --- | --- | --- |
| L1A–L1L | **B.1** sector selector | `BusinessClassification` | Selector → exactly one L1 sector; financial statements always required |
| L2 Part A | *(none)* | — | **Always active** (ownership) |
| L2 Part B | **H.21c** or **H.21d** = Yes | `IsCapitalInvestmentAffilated` / `IsDebtFromShareholders` | Yes/No |
| L3 | **E.13** = Yes (foreign / withheld credit) | `TotalIncomeTaxOverseas` (confirm answer flag) | Yes/No |
| L4 Part A | **C.2** = Yes | `IsIncomeSubject` | Yes/No |
| L4 Part B | **C.3** = Yes | `IsIncomeExcluded` | Yes/No |
| L5 | **C.1a** = Yes (PP-55/2022) | `IsIncomeUnder` / `IsIncomeSolely` (confirm) | Yes/No |
| L6 | **G.20** — either answer requires L6 | `IsCriteriaObligatedSubmit` | Always required |
| L7 | **D.8** = Yes (compensable loss) | `IsCarriedForward` | Yes/No |
| L8 | **D.11** = Art. 31E(1) | `TaxRate` | Enum (rate) |
| L9 | **H.21e** = Yes | `IsDeclareFiscalDepreciation` | Yes/No |
| L10A/B/C | **H.21a** = Yes | `IsTransactionWithRelated` | Yes/No |
| L10D | **H.21b** = Yes | `IsObligationTransferPricing` | Yes/No |
| L11A | **H.21f** = Yes | `IsDeclareEntertainmentExpense` | Yes/No |
| L11B | *(none)* | — | **Always active** (DER) |
| L11C | conditional **inside L11B** ("utang swasta luar negeri" = Ya) | see US-019 | Yes/No |
| L12A/B | **Entity is a BUT** | (registration / company settings) | Entity-type |
| L13A | **D.5** or **H.21g** = Yes | `IsNetIncomeReduction` / `IsInvestmentOtherIncome` | Yes/No |
| L13B | **D.6** (vocational) or **D.10** (R&D) = Yes | `IsGrossIncomeVocational` / `IsGrossIncomeResearch` | Yes/No |
| L13C | **E.16** = Yes | `IsIncomeTaxDeduction` | Yes/No |
| L14 | **H.21h** = Yes | `IsRemainingExcess` | Yes/No |

> **Resolved conflicts baked in:** **L7** trigger = **D.8=Yes** (`IsCarriedForward`); G.20 drives L6, not L7. **L11C** = **Foreign Private Debt Report**, triggered from within L11B ("utang swasta luar negeri" = Ya) — *not* the parent PRD's earlier "piutang tak tertagih / H.21f" guess (C1, closed by workbook).

---

## 9. Requirements — user stories (backbone)

Lifecycle: US-001 Create/obtain · US-002 Open & render · US-025 Submit & report · US-026 Verify status. Induk: US-003. Lampiran (one each): US-004…US-024b. **28 stories.** Each declares `Satisfies (UAT)`; full map in §17. Story format = shift-left; system-integration folded into ACs.

---

### US-001 — Create or obtain the annual CIT SPT draft

**Satisfies (UAT):** TC-SPT-01 sc 1–4; **Pendul-01 sc 1** · **Type:** Core (Lifecycle)

> As a **tax preparer**, I want to create a new SPT or obtain the DJP-generated one, so that I have a valid `idSPT` without re-keying identity.

**Acceptance Criteria** *Standard lifecycle behavior also applies (correct DJP interface, folder-100 result, failure surfacing — §7).*

```gherkin
Scenario: AC-01 SPT selector shown [Happy]
  Given the tax preparer opens the create screen
  When the screen loads
  Then it offers Konsep SPT, Jenis Pajak, Jenis SPT, Jenis Periode SPT, Periode & Tahun Pajak, and Normal/Pembetulan

Scenario: AC-02 Obtain a DJP-generated SPT [Happy]
  Given DJP has already system-generated an SPT for the entity
  When the preparer requests it (IF_TXR_037, alt IF_TXR_038)
  Then DJP returns an idSPT with status "Created"

Scenario: AC-03 Create a new / Pembetulan SPT [Happy]
  Given no system-generated SPT exists (or this is a Pembetulan)
  When the preparer creates it (IF_TXR_038)
  Then a Konsep SPT summary shows Jenis Pajak, Jenis SPT, Masa, NOP, Nama, Model, Jatuh Tempo, Dibuat, Status, Kanal, Status Pelaporan
  And DJP returns an idSPT with status "CREATED"

Scenario: AC-04 Re-create an existing unreported SPT [Edge]
  Given an SPT already exists and is not yet reported (with or without new data)
  When the preparer tries to create it again
  Then DJP responds "SPT Sudah ada {idSPT}" and the app routes to the existing draft without duplicating

Scenario: AC-05 Reject Tax Year before 2025 [Negative]
  Given the preparer selects a Tax Year before 2025
  When they attempt to create
  Then the app blocks with "SPT hanya dapat dibuat untuk Tahun Pajak 2025 dan seterusnya"

Scenario: AC-06 Create status messages [Edge]
  Given the preparer creates the SPT via IF_TXR_038
  When DJP responds
  Then a "Processing" message points to IF_TXR_039, or "SPT sudah ada. id:{idSpt}" when a prior Posting has completed (which re-triggers Posting at DJP)
```

**Validation** *Tax Year ≥ 2025; IDR format; empty numeric = 0; read-only/computed fields reject edits* · VR-01 Rupiah corporate-return type only.
**Error & Failure** *DJP timeout/5xx → retry, data preserved; folder-100 unavailable → "awaiting DJP result"; save failure → no partial write* · **Deps** *versioned config; DJP interfaces + folder-100; workbook + mapping sheet* IF\_TXR\_037/038 live · **Obs** duplicate-create rate.

---

### US-002 — Open & render an SPT for editing

**Satisfies (UAT):** TC-SPT-01 sc 5,6; **Pendul-01 sc 2–3, Pendul-02 sc 1** · **Type:** Core (Lifecycle)

> As a **tax preparer**, I want to open a created SPT and see full Induk + Lampiran, so that I can review and continue.

**What's new (Pendul):** IF\_TXR\_039 also returns the interface-tracking status (Processing/Completed) and the taxpayer's `FacilityRegisters` (SK list) used downstream for preliminary-refund eligibility (US-025).

**Acceptance Criteria** *Standard lifecycle behavior also applies (§7).*

```gherkin
Scenario: AC-01 Retrieve SPT data [Happy]
  Given a created idSPT
  When the preparer clicks View/Tampilkan isi SPT
  Then the app requests data (IF_TXR_039) and DJP returns idSPT, status, jenis SPT, and file path

Scenario: AC-02 Render full SPT [Happy]
  Given the SPT data is retrieved
  When it renders
  Then Induk + all lampiran show with Simpan Konsep and Bayar & Lapor, read-only fields locked, and inter-column calculations wired

Scenario: AC-03 Reported SPT is read-only [Edge]
  Given the SPT is already reported
  When the preparer opens it
  Then all fields are read-only and Bayar & Lapor is disabled with "SPT sudah dilaporkan"

Scenario: AC-04 Interface tracking status [Happy]
  Given the app retrieves the SPT via IF_TXR_039
  When Posting is still running
  Then it returns ReturnSheet Status "DRAFT" with Interface History Tracking "Processing"
  And when Posting completes it returns Tracking "Completed" with filePath (SFTP URL)

Scenario: AC-05 FacilityRegisters retrieved [Happy]
  Given the retrieved SPT data JSON
  When it loads
  Then it exposes FacilityRegisters (e.g. [AS.09-01] = SK Pasal 17C WP Patuh, or [] = none)
  And the app may surface it as the taxpayer's SK status and uses it to gate the preliminary-refund option (US-025)
```

**Validation** *read-only/computed reject edits* · **EH** *timeout/5xx → retry; folder-100 unavailable → "awaiting DJP result"* no file path → "Data SPT belum tersedia, coba lagi" · **Deps** US-001 · **Obs** per-lampiran completion time + error rate.

---

### US-003 — Fill Induk SPT with conditional lampiran routing

**Satisfies (UAT):** TC-SPT-02 sc 1 · **Type:** Core (Induk) · **Activation source** (Induk answers open every lampiran, §8)

> As a **tax preparer**, I want to complete the Induk and have my answers open exactly the right lampiran, so that the return is complete and correctly scoped.

**What it's for:** The Induk is the master return (tab INDUK-1/2, namespace `MainFormData.*`, \~74 numbered fields): identity, financial-statement info, the tax computation (Sections C–F), the conditional questions (H.21a–i) that activate lampiran, the attachment set (I), and signing (J).

**Field spec (key groups — full list in workbook INDUK-1/2):**

| # | Group / field | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| A | Identity: NPWP, Name, Email, Phone | `MainFormData.Tin` `.Name` `.EmailAddress` `.PhoneNumber` | Text(NPWP/TIN)/Text | **Prefilled (DJP)**, read-only; user confirms |
| Hdr | Tax year; accounting period start/end; status; method | `.TaxYear` `.AccountingPeriodStart` `.AccountingPeriodEnd` `.Status` `.AccountingMethod` | Year/Date/Enum | TY≥2025; supports non-calendar book year; Cash needs DJP permission |
| B | Business classification (sector, drives L1); audited?; auditor opinion; accountant NPWP/name | `.BusinessClassification` `.AuditedFinancialStatements` `.AuditorOpinion` `.TinAccountant` `.NameAccountant` | Enum/Boolean/Text | audited=Yes → attachments a.1,b mandatory |
| C | Final-income & non-object flags + totals | `.IsIncomeSubject`(C.2) `.TotalIncomeSubject` `.IsIncomeExcluded`(C.3) `.TotalIncomeExcluded` | Boolean/Computed(IDR) | totals = L4-A / L4-B (cross-form) |
| D | Net income; facility flags; PKP; rate | `.NetIncomeBeforeTax`(D.4) `.IsNetIncomeReduction`(D.5) `.IsGrossIncomeVocational`(D.6) `.IsCarriedForward`(D.8) `.TaxableIncome`(D.9) `.IsGrossIncomeResearch`(D.10) `.TaxRate`(D.11) `.IncomeTaxInAYear`(D.12) | Boolean/Computed(IDR)/Enum | D.4=Σ L1 fiscal; D.9=D.7−D.8; D.12 replaced by L8 when 31E; **PKP floored to whole thousands before the rate** (PER-11 Bagian D angka 9) |
| E/F | Credits; PPh 25; KB/LB; refund route; bank | `.TotalIncomeTaxOverseas`(E.13) `.InstallmentOfIncome`(E.14) `.IsIncomeTaxDeduction`(E.16) `.OverpaymentIncomeTax` `.AccountNumber` `.BankName` `.AccountHolderName` | Computed(IDR)/Boolean/Text | E.13=L3; refund route required if LB; bank must be registered |
| G/H | G.20 report flag; H.21a–i questions | `.IsCriteriaObligatedSubmit`(G.20) `.IsTransactionWithRelated`(H.21a) `.IsObligationTransferPricing`(H.21b) `.IsCapitalInvestmentAffilated`(H.21c) `.IsDebtFromShareholders`(H.21d) `.IsDeclareFiscalDepreciation`(H.21e) `.IsDeclareEntertainmentExpense`(H.21f) `.IsInvestmentOtherIncome`(H.21g) `.IsRemainingExcess`(H.21h) `.IsReceiveDividendIncome`(H.21i) | Boolean | each drives lampiran activation (§8) |
| I | Attachments a.1–j (PDF/XLS) | `.FinancialStatementPdf` `.AuditOpinionPdf` `.WithholdingSlipPdf` … `.OrderDocumentsPdf` | File(PDF/XLS) | mandatory-if per answer (§11) |
| J | Signer: SignBy, SignerTin, SignerName, SignerPosition, DateOfSubmit | `.SignBy` `.SignerTin` `.SignerName` `.SignerPosition` `.DateOfSubmit` | Text/Date | required before submit |

**Acceptance Criteria** *Standard fill behavior also applies (render, prefill, live recalc, save draft, validate on save — §7).*

```gherkin
Scenario: AC-01 Induk sections render [Happy]
  Given a valid idSPT in editable state
  When the Induk opens
  Then it shows Header + Sections A-J per template
  And identity fields are prefilled from DJP and read-only

Scenario: AC-02 Input types & computed aggregates [Happy]
  Given editable Induk fields
  When the preparer fills them
  Then free input, Ya/Tidak and dropdowns work
  And computed aggregates (D.4, D.7, D.9, D.12, F.17a/c, F.18b) are read-only

Scenario: AC-03 Conditional lampiran routing [Happy]
  Given an Induk answer that activates a lampiran (per section 8)
  When the answer is set
  Then the mapped lampiran opens and only activated lampiran are navigable
  And routing comes from the versioned matrix (incl. always-active L2A/L11B, entity-type L12A/B, selector B.1->one L1)

Scenario: AC-04 Deactivating a filled lampiran preserves data [Edge]
  Given a lampiran was activated and filled
  When the preparer changes the Induk answer so it no longer applies
  Then the app warns "Data pada [lampiran] akan diabaikan dari perhitungan" and preserves the data (retain-and-hide)
```

**Validation** *TY≥2025; IDR format; empty=0; read-only/computed reject edits* VR-01 mandatory fields before submit · **EH** *timeout/5xx → retry; save failure → no partial write* · **Deps** activation matrix signed off (P3) · **Obs** per-lampiran completion time + error rate; audit every write.

---

### US-004 — L1A–L1L Fiscal reconciliation (12 sector variants)

**Satisfies (UAT):** TC-SPT-02 sc 2 · **Precondition: B.1 sector selector** (financial statements always required) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to reconcile commercial financials to fiscal figures in my sector's L1 variant, so that koreksi fiskal computes into fiscal net income.

**What it's for:** L1 is the fiscal reconciliation. **Part A (Laba Rugi)** splits each P&L account's commercial value into non-object / final / non-final buckets, applies positive & negative fiscal corrections with a code, and computes the fiscal value. **Part B (Laporan Posisi Keuangan)** is the balance sheet per DJP account. 12 sector schemas (A Umum … L Pembiayaan); API namespace is sector-specific (`L1a…/L1l…`). Columns below use **L1C (Dagang)** as the pattern.

**Field spec — Part A (P&L, per account line, **`L1cFormData.L1cTreeData.Data.*`**):**

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 1 | Kode Akun | *(DJP account code, fixed)* | Enum(DJP CoA) | from sector schema; not free-text |
| 2 | Nama Akun | *(account label, fixed)* | Text | read-only from schema |
| 3 | Nilai (Komersial) | `.Amount` | Decimal(IDR) | Import(MVP)/Manual; empty=0 |
| 4 | Non Objek Pajak | `.NonTaxableObject` | Decimal(IDR) | ≤ Amount; empty=0 |
| 5 | Dikenakan PPh Final | `.SubjectToFinalTax` | Decimal(IDR) | ≤ Amount; empty=0 |
| 6 | Objek Pajak Tidak Final | *(col 6 — confirm field)* | Decimal(IDR) | empty=0 |
| 7 | Penyesuaian Fiskal Positif | `.PositiveFiscalCorrection` | Decimal(IDR) | ≥0; requires code if \>0 |
| 8 | Penyesuaian Fiskal Negatif | `.NegativeFiscalCorrection` | Decimal(IDR) | ≥0; requires code if \>0 |
| 9 | Kode Penyesuaian Fiskal | `.CorrectionCode` | Enum(FPO-01..12 / FNE-01..04) | required when col 7/8 ≠ 0; **\>1 code per account allowed** |
| 10 | Nilai Fiskal (sblm fasilitas) | `.FinalAmount` | Computed(IDR) | = komersial − nonobjek − final + pos − neg |

**Field spec — Part B (Balance sheet, **`L1cFormData.L1cAssets.*`** / **`L1cLiabilitiesAndEquity*`**):** Kode Akun `Enum(DJP CoA)`, Nama Akun `Text`, Nilai e.g. `AC1101` (asset) / `AC2102` (liab/equity) `Decimal(IDR)`. **Validation:** Total Assets = Total Liabilities + Equity (hard block).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Correct sector variant [Happy]
  Given the sector chosen in Induk B.1
  When L1 opens
  Then the matching variant (A Umum ... L Pembiayaan) renders

Scenario: AC-02 Fiscal value & sign convention [Happy]
  Given a P&L account row with commercial value and adjustments
  When the row is computed
  Then nilai fiskal = komersial - non-objek - final + positif - negatif
  And the sign convention selisih = fiskal - komersial is shown in-context

Scenario: AC-03 Correction code required, multiple allowed [Edge]
  Given a non-zero positive or negative fiscal adjustment on a row
  When the preparer saves
  Then a code (FPO-01..12 / FNE-01..04) is required and more than one code per account is allowed
  And a missing code blocks with "Kode penyesuaian fiskal wajib diisi"

Scenario: AC-04 Balance sheet must balance [Edge]
  Given L1 Part B (balance sheet)
  When the preparer marks it complete
  Then Total Assets = Total Liabilities + Equity is enforced (hard block)

Scenario: AC-05 Guided mapping for unmapped account [Edge]
  Given a commercial account with no matching DJP account
  When the preparer maps it
  Then the app offers guided mapping to the nearest/"other" account and never auto-assigns silently
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-sign (fiskal−komersial) is DJP-defined · **EH** *timeout/5xx → retry; save failure → no partial write* · **Deps** koreksi codes (P3); **shares depreciation with US-012 (L9)** — KF-P-12/KF-N-03; MVP no CoA auto-map (PRD B) · **Obs** rows w/ adjustment missing code → 0.

---

### US-005 — L2 Ownership, dividends & affiliated capital/receivables

**Satisfies (UAT):** TC-SPT-02 sc 3 · **Precondition:** Part A **always active**; Part B **H.21c=Yes or H.21d=Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to declare shareholders/dividends and affiliated capital/debt/receivables, so that ownership disclosures are complete.

**What it's for:** **Part A** shareholders/capital owners (with dividends) + directors/commissioners. **Part B** capital participations, debts, receivables with affiliates. Namespace `ListOfOwnership.*`.

**Field spec — Part A (**`ListOfOwnership.ListOfShareholders.*`**):**

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Nama | `.Name` | Text | **Prefilled (DJP)**, read-only |
| 3 | Alamat | `.Address` | Text | Prefilled, read-only |
| 4 | Kode Negara | `.CountryCode` | Enum(ISO country) | editable; valid code |
| 5 | NPWP/TIN | `.TIN` | Text(NPWP/TIN) | Prefilled, read-only |
| 6 | Jabatan | `.Position` | Enum/Text | editable |
| 7 | Modal Disetor — Nilai (Rp) | `.PaidInCapital` | Decimal(IDR) | editable; ≥0 |
| 8 | % | `.PaidInCapitalPercentage` | Decimal(%) | Σ = 100% (hard block; Yayasan/KIK exception, OI-14) |
| 9 | Dividen/Pembagian Laba (Rp) | `.Dividend` | Decimal(IDR) | editable; ≥0 |

**Field spec — Part B (**`ListOfOwnership.InvestmentList.*`**):** Nama `.Name` Text · Kode Negara `.CountryCode` Enum · NPWP/TIN `.TIN` Text(NPWP/TIN) · Penyertaan Modal Nilai `.Investment` Decimal(IDR) · % `.InvestmentPercentage` Decimal(%) · Utang Nilai `.Debt` Decimal(IDR) · Tahun `.DebtYear` Year · Bunga/Tahun `.DebtInterest` Decimal(IDR) · Piutang Nilai `.Receivable` Decimal(IDR) · Tahun `.ReceivableYear` Year · Bunga/Tahun `.ReceivableInterest` Decimal(IDR). **All Manual; direct+indirect related parties only.**

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Part A always renders [Happy]
  Given any entity
  When L2 opens
  Then Part A renders with name/address/NPWP prefilled and read-only
  And country, position, paid-in capital and dividend are editable

Scenario: AC-02 Part B on affiliate answer [Happy]
  Given Induk H.21c or H.21d = Yes
  When L2 loads
  Then Part B (penyertaan modal, utang, piutang afiliasi) opens as manual entry

Scenario: AC-03 Paid-in capital must total 100% [Negative]
  Given the shareholders in Part A
  When total Modal Disetor % is not 100%
  Then the app blocks with "Total modal disetor harus 100%", except Yayasan/KIK where the remedy path allows proceeding (OI-14)

Scenario: AC-04 No double entry vs L10 [Edge]
  Given affiliate data
  When entered in L2 Part B
  Then only positions/balances are captured here; transactions + TP method belong in L10
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* Kode Negara ISO; % Σ=100 · **EH** standard · **Deps** country-code list; prior-year prefill · **Obs** standard.

---

### US-006 — L3 Tax withheld/collected by others & foreign income

**Satisfies (UAT):** TC-SPT-02 sc 4 · **Precondition: E.13 = Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to list PPh withheld by third parties and foreign income, so that tax credits flow to Induk E.13.

**What it's for:** **Part A** foreign income + foreign tax paid (creditable). **Part B** domestic PPh withheld/collected by others. Namespace `ListIncomeTaxWithheldByOtherParties.*`.

**Field spec — Part A (**`…IncomeOverseas.*`**):**

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Nama pemotong | `.Name` | Text | **Manual** (foreign — not prefilled) |
| 3 | Kode Negara | `.CountryCode` | Enum(ISO) | valid code |
| 4 | Tgl transaksi/pembayaran | `.DateOfTransaction` | Date | within tax year |
| 5 | Kode Penghasilan | `.IncomeCode` | Enum(DJP income code) | in list |
| 6 | Penghasilan Netto (Rp) | `.NetIncome` | Decimal(IDR) | ≥0 |
| 7 | Pajak dibayar LN — Nilai (Rp) | `.PayableRupiah` | Decimal(IDR) | ≥0 |
| 8 | Valas | `.PayableCurrency` | Enum(currency) | ISO currency |
| 9 | Nilai (dalam valas) | `.AmountForeignCurrency` | Decimal | ≥0 |
| 10 | Kredit pajak diperhitungkan (Rp) | `.CreditCalculated` | Decimal(IDR) | ≤ PayableRupiah |
| — | Totals & carry | `.OverseasTotalNetIncome` `.OverseasTotalTaxPayable` `.OverseasTotalTaxCredit` `.OverseasRefundPreviousYear` `.OverseasTotalCalculatedCurrentYear` | Computed(IDR) | current = total − refund prev year |

**Field spec — Part B (**`…OtherParties*`**; per-row API field not in sheet — confirm):** No, Nama pemotong/pemungut `Text` **Prefilled from bukti potong**, NPWP `Text(NPWP/TIN)`, Jenis Pajak `Enum`, DPP (Rp) `Decimal(IDR)`, PPh dipotong (Rp) `Decimal(IDR)`, Nomor Bukti Potong `Text`, Tanggal `Date`. Totals: `.OtherPartiesTotalTaxBase`, `.OtherPartiesIncomeTaxWithheld` (a), `.OtherPartiesIncomeTaxWithheldUsd` (b, foreign credit from A.c), `.OtherPartiesOverseasIncomeTax` (c) → Induk E.13.

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Part A foreign income is manual [Happy]
  Given L3 Part A (Penghasilan dari Luar Negeri)
  When the preparer fills it
  Then it is manual entry (not prefilled) and the creditable total flows to Induk E.13

Scenario: AC-02 Part B prefilled from bukti potong [Happy]
  Given L3 Part B
  When it loads
  Then rows are prefilled from bukti potong with detected badges, with add/edit/delete and a footer total

Scenario: AC-03 Edited prefill flagged [Edge]
  Given a prefilled bukti potong row
  When the preparer edits it
  Then the edit is kept and flagged "Berbeda dari data eBupot" (warn, logged)
```

**Validation** *IDR format; empty=0; read-only/computed reject edits*

- **VR-01 (OI-1, confirmed from workbook):** Part B footer **JUMLAH KREDIT PAJAK** `c = a − b` (`.OtherPartiesOverseasIncomeTax`), which the form moves to **Induk E.13** — but Induk F formula treats E.13 additively. Surface both; block submit on disagreement until Tax/Legal sign-off.

**EH** standard · **Deps** eBupot prefill · **Obs** standard.

---

### US-007 — L4 Final income & non-taxable objects

**Satisfies (UAT):** TC-SPT-02 sc 5 · **Precondition:** Part A **C.2=Yes**; Part B **C.3=Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to record final-taxed and non-taxable income, so that they're excluded from the general PPh base and match Induk C.2/C.3.

**What it's for:** **Part A** income subject to Final PPh (DPP × rate). **Part B** non-taxable income. Namespace `ListOfIncomeSubjectToFinalTaxAndNonTaxableObject.*`.

**Field spec — Part A (headers from workbook; per-row API field not in sheet — confirm):** No, Kode Objek Pajak `Enum(DJP)`, Objek Pajak `Text/Enum`, DPP (Rp) `Decimal(IDR)`, Tarif (%) `Decimal(%)` (derived from object), PPh Terutang (Rp) `Computed(IDR)` = DPP×tarif. **Prefilled from eBupot + self-payment.** Totals: `.TotalTaxBase`, `.TotalFinalIncomeTaxPayable`.

**Field spec — Part B (**`…ListOfIncomeExcludedFromIncomeTax.*`**):** Kode Jenis Penghasilan `.TaxObjectCode` Enum · Jenis Penghasilan `.TypeOfIncome` Enum · Sumber Penghasilan `.IncomeSource` Text · Penghasilan Bruto (Rp) `.GrossIncome` Decimal(IDR). Total `.TotalGrossIncome`. **Manual.**

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Parts by Induk answer [Happy]
  Given Induk C.2 = Yes and/or C.3 = Yes
  When L4 opens
  Then Part A (final income, prefilled from eBupot) and/or Part B (non-taxable, manual) render

Scenario: AC-02 Cross-form totals must match [Edge]
  Given values in L4
  When the preparer saves
  Then Part A total must equal Induk C.2 and Part B total must equal Induk C.3, else it blocks
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 blocking: L4-A≠C.2 or L4-B≠C.3 · **EH** standard · **Deps** US-003(C.2/C.3), US-004(L1 columns) · **Obs** standard.

---

### US-008 — L5 Gross-turnover recap & Final PPh paid (peredaran bruto tertentu)

**Satisfies (UAT):** TC-SPT-02 sc 6 · **Precondition: C.1a = Yes** (PP-55/2022) · **Type:** Core (Lampiran)

> As a **tax preparer** on the PP-55 path, I want business-location addresses and the monthly turnover / final-PPh recap, so that the UMKM-final position feeds Induk H.10.

**What it's for:** **Part A** business locations (TKU). **Part B** monthly gross turnover per location with annual total. Namespace `ListOfGrossTurnover.*`.

**Field spec — Part A (**`…ListOfBusinessAddress.*`**):** ID TKU `.IdPlaceOfBusiness` Text · Nama TKU `.ActivityName` Text · Alamat `.Address` Text · Kelurahan `.SubDistrict` Text/Enum · Kecamatan `.District` Text/Enum · Kota/Kabupaten `.CityRegency` Enum · Provinsi `.Province` Enum. **Manual.**

**Field spec — Part B (**`…ListOfGrossTurnoverDetail.*`**):** ID TKU `.IdPlaceOfBusiness` Enum(from Part A) · Jan…Des `.January`…`.December` Decimal(IDR) (each ≥0) · Jumlah `.Total` Computed(IDR) = Σ months. **Manual; Final-PPh-paid Prefilled where available.**

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Parts render on PP-55 path [Happy]
  Given Induk C.1a = Yes
  When L5 opens
  Then Part A (business locations) and Part B (monthly turnover) render as manual entry

Scenario: AC-02 Annual turnover computed [Happy]
  Given monthly turnover values
  When they are entered
  Then annual peredaran bruto = sum of months and enables Induk H.10
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* · **EH** standard · **Deps** US-003(C.1a/H.10) · **Obs** standard.

---

### US-009 — L6 Current-year PPh 25 installment

**Satisfies (UAT):** TC-SPT-02 sc 7 · **Precondition: G.20 — either answer requires L6** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want the current-year PPh 25 instalment computed, so that next year's instalment base is correct.

**What it's for:** A 7-line computation. Namespace `FiscalYearIncomeTax.*` (single-record form).

| # | Line | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 1 | Penghasilan dasar penghitungan angsuran | `.IncomeAsTheBasisOfInstallment` | Decimal(IDR) | ≥0 |
| 2 | Kompensasi kerugian fiskal (dari L7) | `.FiscalLossCompensation` | Decimal(IDR) | = L7 kolom (9) |
| 3 | Penghasilan Kena Pajak | `.TaxableIncome` | Computed(IDR) | = 1 − 2 |
| 4 | PPh terutang | `.IncomeTaxPayable` | Computed(IDR) | = 3 × rate |
| 5 | Kredit pajak tahun lalu (dipotong pihak lain) | `.TaxCreditWitheld` | Decimal(IDR) | ≥0 |
| 6 | PPh dibayar sendiri | `.IncomeTaxSelfpaid` | Computed(IDR) | = 4 − 5 |
| 7 | Angsuran tahun berjalan | `.FollowingFiscalYear` | Computed(IDR) | flows to Induk G |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Always required [Happy]
  Given Induk G.20 answered Ya or Tidak
  When the return is prepared
  Then L6 is required and renders

Scenario: AC-02 Instalments prefilled [Happy]
  Given PPh 25 payment data held by Klikpajak (Induk E.14)
  When L6 loads
  Then instalments are prefilled from DJP and editable

Scenario: AC-03 Missing month warned [Edge]
  Given a missing instalment month
  When the preparer saves
  Then the app warns "Angsuran bulan [x] belum terisi" and allows proceeding
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 blocking L6≠Induk G · **EH** standard · **Deps** US-010(L7 line 2) · **Obs** standard.

---

### US-010 — L7 Fiscal loss compensation

**Satisfies (UAT):** TC-SPT-02 sc 8 · **Precondition: D.8 = Yes** (`IsCarriedForward`) · **Type:** Core (Lampiran)

> **Trigger D.8=Yes** confirmed by INDUK tab (`MainFormData.IsCarriedForward`) + activation matrix §8 (an earlier "G.20=Tidak" note was wrong; closed).

> As a **tax preparer**, I want fiscal loss carry-forward computed, so that prior losses reduce this year's fiscal income within the window.

**What it's for:** Per-year table of compensable fiscal losses. Namespace `CalculationOfFiscalLossCompensation.FiscalNetProfitAndLossCompensation.*`.

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Tahun | `.TaxYear` | Year | 4-digit |
| 3 | Penghasilan neto fiskal | `.FiscalNetProfitIncome` | Decimal(IDR) | signed |
| 4 | Kompensasi thn-4 | `.FiscalLossCompensationYearMinus4` | Decimal(IDR) | **Prefilled from prior SPT** |
| 5 | thn-3 | `.FiscalLossCompensationYearMinus3` | Decimal(IDR) | Prefilled |
| 6 | thn-2 | `.FiscalLossCompensationYearMinus2` | Decimal(IDR) | Prefilled |
| 7 | thn-1 | `.FiscalLossCompensationYearMinus1` | Decimal(IDR) | Prefilled |
| 8 | Tahun pajak ini\* | `.FiscalLossCompensationYearCurrent` | Computed(IDR) | capped at current income; **→ Induk D.8** |
| 9 | Tahun berjalan\*\* | `.FiscalLossCompensationYearNext` | Computed(IDR) | carry-forward remainder; **→ L6 line 2** |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Activates on D.8 [Happy]
  Given Induk D.8 = Yes
  When it is set
  Then L7 activates and prior-year losses are prefilled from prior-year SPT

Scenario: AC-02 Window + cap computed [Happy]
  Given prior-year fiscal losses
  When computed
  Then only losses within the carry-forward window compensate, capped at current fiscal income, remainder carried forward
  And kolom (8) feeds Induk D.8 while kolom (9) feeds L6 line 2
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 carry-forward window per UU PPh (config) · **EH** standard · **Deps** US-003(D.8); feeds US-009 · **Obs** standard.

---

### US-011 — L8 Article 31E rate-reduction facility

**Satisfies (UAT):** TC-SPT-02 sc 9 · **Precondition: D.11 = Art. 31E(1)** (`TaxRate`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want the 31E(1) 50% reduction computed, so that eligible small corporates pay the correct reduced tax.

**What it's for:** Splits PKP into facilitated vs non-facilitated portions and computes total PPh terutang; **result overwrites Induk D.12**. Namespace `CalculationFacilitiesIncomeTaxRateReduction.*`.

| # | Line | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 1 | Jumlah peredaran bruto | `.GrossTurnOver` | Decimal(IDR) | Manual; ≥0 |
| 2 | PKP bagian dpt fasilitas | `.TaxableIncomeShareOfGrossCirculationGrantedFacility` | Computed(IDR) | proration ≤ 4.8bn share |
| 3 | PKP bagian tanpa fasilitas | `.TaxableIncomeShareOfGrossCirculationNotGrantedFacility` | Computed(IDR) | remainder |
| 4 | PPh atas (2) | `.IncomeTaxPayableFromTaxableIncomeShareOfGrossCirculationGrantedFacility` | Computed(IDR) | 50%×rate×(2) |
| 5 | PPh atas (3) | `.IncomeTaxPayableFromTaxableIncomeShareOfGrossCirculationNotGrantedFacility` | Computed(IDR) | rate×(3) |
| 6 | Jumlah PPh terutang | `.TotalIncomeTax` | Computed(IDR) | = 4 + 5 → overwrites D.12 |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Facility on 31E, overwrites D.12 [Happy]
  Given Induk D.11 = Art. 31E(1)
  When gross turnover is entered
  Then the facility is computed and the result overwrites Induk D.12

Scenario: AC-02 Turnover eligibility gate [Edge]
  Given gross turnover
  When it exceeds Rp 50bn
  Then Art. 31E(1) cannot be selected at Induk D.11, and the reason is shown
  And exactly Rp 50bn is still eligible (PER-11: "paling banyak Rp50.000.000.000")
  And when between Rp 4.8bn and 50bn the facilitated vs non-facilitated PKP split is proportional
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 thresholds (4.8bn/50bn) config; proration + negative-PKP confirm vs PER-11 · **EH** standard · **Deps** US-008(turnover); overwrites US-003(D.12) · **Obs** standard.

---

### US-012 — L9 Fiscal depreciation & amortization

**Satisfies (UAT):** TC-SPT-02 sc 10 · **Precondition: H.21e = Yes** (`IsDeclareFiscalDepreciation`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want the fiscal depreciation/amortisation schedule, so that fiscal depreciation flows into koreksi fiskal.

**What it's for:** Per-asset register by group (Berwujud K1–4, Bangunan Permanen/Non-Permanen, Tidak Berwujud) plus a **recapitulation** comparing fiscal vs commercial depreciation/amortisation. Per-asset namespace not in workbook template (confirm); recapitulation `RecapitulationFiscalDepreciationAmortization.*`.

**Field spec — per-asset table (headers from workbook; API field not in sheet — confirm):** Kode Aset `Enum`, Kelompok/Jenis Aset `Enum`, Bulan/Tahun Perolehan `Date`, Biaya Perolehan (Rp) `Decimal(IDR)`, Nilai Sisa Buku Fiskal Awal Tahun (Rp) `Decimal(IDR)`, Metode Penyusutan Komersial `Enum`, Metode Fiskal `Enum`, Penyusutan/Amortisasi Fiskal Tahun Ini (Rp) `Computed(IDR)`, Keterangan `Text`. **Manual / Import (MVP)** — ERP asset pull = PRD B.

**Field spec — recapitulation (**`RecapitulationFiscalDepreciationAmortization.*`**):** per-group totals `.TotalTable1..12`; tangible totals `.TotalFiscalDepreciationTangible` / `.TotalCommercialDepreciationTangible` / `.DiferencesDepreciationTangible`; amortisation totals `.TotalFiscalAmortization` / `.TotalCommercialAmortization` / `.DiferencesAmortization`. All `Computed(IDR)`.

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Asset tables & operations [Happy]
  Given Induk H.21e = Yes
  When L9 opens
  Then per-group asset tables render with add / edit / delete / delete-all / bulk-import

Scenario: AC-02 Reconcile to L1 [Edge]
  Given fiscal vs commercial depreciation totals
  When computed
  Then the difference feeds L1 (FPO-09/FNE-02)
  And a mismatch with the L1 depreciation line warns (not blocks)
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 classes/rates/lives per UU PPh Pasal 11/11A + PMK (config) · **EH** standard · **Deps** **shared depreciation with US-004 (L1)** — single source, resolve KF-P-12/KF-N-03 · **Obs** standard.

---

### US-013 — L10A Related-party transaction list

**Satisfies (UAT):** TC-SPT-02 sc 11 · **Precondition: H.21a = Yes** (`IsTransactionWithRelated`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to list related-party transactions with pricing method, so that TP disclosures are complete.

**What it's for:** One row per related party: identity, relationship, business activity, transaction type & value, TP method + reason.

**Field spec (headers from workbook; per-row API field not in sheet — confirm):**

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Nama | — (confirm) | Text | Manual |
| 3 | NPWP/TIN | — | Text(NPWP/TIN) | valid/format |
| 4 | Kode Negara | — | Enum(ISO) | valid |
| 5 | Kode Bentuk Hubungan | — | Enum(relationship code) | in list |
| 6 | Kegiatan Usaha | — | Text/Enum |  |
| 7 | Kode Jenis Transaksi | — | Enum(transaction type) | in list |
| 8 | Nilai Transaksi (Rp) | — | Decimal(IDR) | ≥0 |
| 9 | Kode Penetapan Harga | — | Enum(TP method) | in list |
| 10 | Alasan Penggunaan Metode | — | Text | required if method chosen |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Transaction rows [Happy]
  Given Induk H.21a = Yes
  When L10A opens
  Then rows (counterparty, relationship, transaction type, value, pricing method + reason) are manual with an import template

Scenario: AC-02 No double entry vs L2-B [Edge]
  Given related-party data
  When entered
  Then L10A holds transactions + method only; positions belong in L2 Part B

Scenario: AC-03 Flagged but empty [Negative]
  Given H.21a = Yes but no rows
  When the preparer saves
  Then the app warns "Transaksi hubungan istimewa belum diisi"
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* · **EH** standard · **Deps** relationship/method code lists · **Obs** standard.

---

### US-014 — L10B Related-party transaction declaration

**Satisfies (UAT):** TC-SPT-02 sc 12 · **Precondition: H.21a = Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to answer the TP declaration questions, so that mandatory statements are recorded.

**What it's for:** A fixed set of Yes/No TP declarations across four topic groups. Namespace `L10bFormData.*`.

**Field spec** (`L10bFormData.Question*`) — all `Boolean` Ya/Tidak, all required: `Question1a`–`1d` (struktur kepemilikan/organisasi/lingkungan usaha), `Question2a`–`2c` (transaksi afiliasi & non-afiliasi, rincian biaya pabrikasi), `Question3a`–`3e` (karakteristik produk, asumsi risiko, kondisi ekonomi, afiliasi luar negeri, strategi bisnis), `Question4a`–`4c` (metode & alasan, data pembanding, aplikasi metodologi).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Declarations are Ya/Tidak [Happy]
  Given L10B
  When the preparer answers
  Then each declaration is a Ya/Tidak selection

Scenario: AC-02 Mandatory answer enforced [Negative]
  Given a mandatory Ya/Tidak left blank
  When the preparer saves
  Then it blocks and lists the unanswered item
```

**Validation** *read-only/computed reject edits* all `Question*` required · **EH** standard · **Deps** US-003(H.21a) · **Obs** standard.

---

### US-015 — L10C Tax-haven counterparty declaration

**Satisfies (UAT):** TC-SPT-02 sc 13 · **Precondition: H.21a = Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to declare transactions with tax-haven-resident counterparties, so that those disclosures meet DJP rules.

**What it's for:** One row per tax-haven counterparty transaction. Namespace `L10cFormData.ListTaxHavenCountry.*`.

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Nama Mitra Transaksi | `.NameOfTransactionPartner` | Text | Manual |
| 3 | Jenis Transaksi | `.TypeOfTransaction` | Enum/Text |  |
| 4 | Kode Negara | `.CountryCode` | Enum(tax-haven list) | in configured list |
| 5 | Nilai Transaksi (Rp) | `.TransactionValue` | Decimal(IDR) | ≥0 |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Inputs supported [Happy]
  Given L10C
  When the preparer fills it
  Then input, country dropdown and Ya/Tidak answers are supported

Scenario: AC-02 Tax-haven list drives requirement [Edge]
  Given a counterparty country on the configured tax-haven list
  When it is selected
  Then the related rows/questions become required
```

**Validation** *read-only/computed reject edits* VR-01 tax-haven list is config (P3) · **EH** standard · **Deps** US-003(H.21a) · **Obs** standard.

---

### US-016 — L10D Master/local TP-doc summary

**Satisfies (UAT):** TC-SPT-02 sc 14 · **Precondition: H.21b = Yes** (`IsObligationTransferPricing`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to summarize the master & local files, so that TP-documentation compliance is evidenced.

**What it's for:** Checklist of master-file and local-file content items plus availability dates. Namespace `L10dFormData.*`.

**Field spec:** `MasterDocumentary1`–`5` and `LocalDocumentary1`–`5` `Boolean/Text`; `MasterDocumentAvailableDate`, `LocalDocumentAvailableDate` `Date`. Links to attachment i (CbCR receipt, `MainFormData.ElectronicReceiptPdf`) — **MVP attach-only**.

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Checklist renders [Happy]
  Given Induk H.21b = Yes
  When L10D opens
  Then the master/local documentary checklist and availability dates render

Scenario: AC-02 Required when triggered [Negative]
  Given H.21b = Yes and L10D empty
  When the preparer submits
  Then it blocks with "Ikhtisar dokumen induk/lokal wajib diisi"
```

**Validation** *read-only/computed reject edits* dates valid · **EH** standard · **Deps** US-003(H.21b) · **Obs** standard.

---

### US-017 — L11A Certain-cost details (nominatif)

**Satisfies (UAT):** TC-SPT-02 sc 15 · **Precondition: H.21f = Yes** (`IsDeclareEntertainmentExpense`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want the nominatif lists for certain costs, so that these costs are substantiated and deductibility is defensible.

**What it's for:** Five sections — I. promotion/sales + natura recipients; II. entertainment; III. bad-debt written off; IV. natura/kenikmatan provider details; V. NPL debtors. Only sections IV.A/IV.B carry API field names in the workbook; others header-only (confirm).

**Field spec — IV.A Sarana & Fasilitas (**`L11AFormData.Facilities.*`**):** Jenis Harta Berwujud `.TypeOfTangibleAssets` Enum · Tahun Perolehan `.YearOfAcquisition` Year · Nilai Perolehan (Rp) `.AcquisitionValue` Decimal(IDR) · Penyusutan s.d. tahun lalu `.UpToPreviousYear` Decimal(IDR) · tahun ini `.CurrentYear` Decimal(IDR) · s.d. tahun ini `.UpToCurrentYear` Computed(IDR).
**Field spec — IV.B Rekapitulasi (**`L11AFormData.Recapitulation.*`**):** Lokasi `.LocationAddress` Text · SK penetapan daerah tertentu Nomor/Tanggal `.NumberOfDecreeOfSpecificAreasDetermination`/`.DateOf…` Text/Date · SK ekstensifikasi `.…ExtensificationOf…` · biaya per kategori `.ResidencyCost` `.HealthServiceCost` `.EducationCost` `.WorshipCost` `.TransportationCost` `.SportsCost` Decimal(IDR).
**Field spec — I/II/III/V (headers from workbook; API field not in sheet — confirm):** I. Data penerima (NPWP/NIK, Nama, Alamat, Tanggal, Bentuk & Jenis Biaya, Nilai Rp, Keterangan, PPh Rp, Nomor Bukti Potong). II. Entertainment (Tanggal, Tempat, Alamat, Jenis, Nilai Rp, Relasi Nama/Jabatan/Perusahaan/Jenis Usaha, Keterangan). III. Piutang tak tertagih (NPWP/NIK, Nama, Alamat, Plafon Rp, Nilai tak tertagih Rp). V. Debitur NPL (NPWP/NIK, Nama, Alamat, Nilai awal/akhir tahun buku Rp, Bunga akrual Rp, Kategori).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Five sections render [Happy]
  Given Induk H.21f = Yes
  When L11A opens
  Then all five sections render (manual entry)

Scenario: AC-02 Natura deductibility blocked pending sign-off [Edge]
  Given natura/kenikmatan rows
  When the preparer classifies them
  Then auto-classification is blocked (KF-P-06)
  And the treatment choice is surfaced with its PMK 66/2023 citation until Tax/Legal sign-off
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 nominatif completeness is a deductibility precondition (missing → cost non-deductible, warn + link to L1) · **EH** standard · **Deps** US-004(L1 koreksi) · **Obs** standard.

---

### US-018 — L11B Borrowing cost / EBITDA / DER

**Satisfies (UAT):** TC-SPT-02 sc 16 · **Precondition:** **always active** (DER) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want deductible borrowing cost via EBITDA/DER, so that interest deductibility is correctly limited.

**What it's for:** Average debt & capital balances (monthly, **in whole rupiah**), DER, and the borrowing-cost deductibility split. Conditional question routes to L11C. Namespace `L11BFormData.*`.

**Field spec — Debt balances (**`.DebtBalanceAverage.*`**):** NPWP/NIK `.IdentityNumber` Text · Nama `.Name` Text · Hubungan `.Relationship` Enum(Affiliated/Independent) · Bulan ke-1..12 `.DebtMonth1`..`.DebtMonth12` **Decimal(IDR)** · Rata-rata `.Average` Computed(IDR).
**Field spec — Capital balances (**`.EquityBalanceAverage.*`**):** Jenis Modal `.TypeOfEquity` Enum · Bulan ke-1..12 `.EquityMonth1`..`.EquityMonth12` Decimal(IDR) · Rata-rata `.Average` Computed(IDR).
**Field spec — Borrowing cost (**`.BorrowingCosts.*`**):** Pemberi Pinjaman `.Name` Text · Saldo rata-rata utang `.AverageDebtBalances` Decimal(IDR) · Biaya pinjaman (bunga) `.BorrowingCostAmount` Decimal(IDR) · Dapat diperhitungkan `.BorrowingCostThatCanBeDeducted` Computed(IDR) · Tidak dapat dikurangkan `.BorrowingCostThatAreNotDeductible` Computed(IDR).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Three sub-tables, values in whole rupiah [Happy]
  Given L11B
  When the preparer fills the debt, capital and borrowing-cost tables
  Then DER is computed from the averages and monthly balances are handled as whole rupiah

Scenario: AC-02 Conditional to L11C [Happy]
  Given the question "utang swasta luar negeri?" = Ya
  When it is answered
  Then L11C activates

Scenario: AC-03 DER add-gate [Edge]
  Given the DER section
  When every EBITDA value in the preceding section is 0
  Then the "Add" control appears (EBITDA remains editable), replicating Coretax

Scenario: AC-04 DER cap [Edge]
  Given DER above the cap (config; PMK 169/2015 = 4:1)
  When computed
  Then borrowing cost above the cap is non-deductible and feeds L1 as a positive correction
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 DER cap + EBITDA method config; VR-02 monthly values interpreted as whole rupiah · **EH** standard · **Deps** feeds US-004(L1) · **Obs** standard.

---

### US-019 — L11C Foreign private-debt report

**Satisfies (UAT):** TC-SPT-02 sc 17 · **Precondition:** conditional in L11B ("utang swasta luar negeri" = Ya) · **Type:** Core (Lampiran)

> **Resolved (C1):** L11C **is** the Foreign Private Debt Report (`L11CFormData.ForeignPrivateDebtReports.*`). The parent PRD's earlier "written-off receivables / H.21f" guess is superseded by the form-spec workbook. (UAT body text duplicating L11B is a source typo, not a scope question.)

> As a **tax preparer**, I want to report foreign private debt, so that the offshore-borrowing disclosure is met.

**What it's for:** One row per foreign creditor: identity, currency, year-end rate, principal movement (USD), loan term, interest, other borrowing cost.

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | Nama Pemberi Pinjaman | `.NameOfCreditor` | Text | Manual |
| 3 | Alamat | `.AddressOfCreditor` | Text |  |
| 4 | Negara/Yurisdiksi | `.CountryOfCreditor` | Enum(ISO) | valid |
| 5 | Mata Uang / Kode | `.Currency` | Enum(currency) | ISO currency |
| 6 | Kurs Akhir Tahun | `.EndOfYearRate` | Decimal | \>0 |
| 7 | Pokok Utang awal tahun (USD) | `.DebtPrincipalBeginningOfYear` | Decimal(USD) | ≥0 |
| 8 | Mutasi penambahan | `.AdditionOfDebtPrincipal` | Decimal(USD) | ≥0 |
| 9 | Mutasi pengurangan | `.SubstractionOfDebtPrincipal` | Decimal(USD) | ≥0 |
| 10 | Pokok Utang akhir tahun (USD) | `.DebtPrincipalEndOfYear` | Computed(USD) | = 7 + 8 − 9 |
| 11 | Tanggal mulai | `.LoanStartDate` | Date |  |
| 12 | Tanggal jatuh tempo | `.LoanDueDate` | Date | ≥ start |
| 13 | Bunga — tingkat (%) | `.InterestRate` | Decimal(%) | ≥0 |
| 14 | Bunga — jumlah (USD) | `.AmountOfInterest` | Decimal(USD) | ≥0 |
| 15 | Biaya perolehan pinjaman selain bunga (USD) | `.BorrowingCostOtherThanInterest` | Decimal(USD) | ≥0 |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Report renders, principal computed [Happy]
  Given L11B foreign-debt = Ya
  When L11C opens
  Then the foreign private-debt report renders
  And end-of-year principal = beginning + additions - subtractions

Scenario: AC-02 Date order [Edge]
  Given a loan due date earlier than its start date
  When the preparer saves
  Then it blocks
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* USD amounts ≥0; dates ordered · **EH** standard · **Deps** US-018(L11B) · **Obs** standard.

---

### US-020 — L12A Article 26(4) branch profit tax

**Satisfies (UAT):** TC-SPT-02 sc 18 · **Precondition: Entity is a BUT** · **Type:** Core (Lampiran)

> As a **tax preparer** of a BUT, I want PPh Pasal 26(4) computed, so that after-tax BUT profit is taxed correctly.

**What it's for:** BPT computation for a Permanent Establishment plus reinvestment-exemption flags. Namespace `L12AFormData.*`.

| # | Field | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 1 | Kode Negara Kantor Pusat | `.CountryCode` | Enum(ISO) | valid |
| 2 | Penghasilan Neto Fiskal | `.FiscalNetIncome` | Decimal(IDR) |  |
| 3 | PPh Badan Terutang | `.CorporateIncomeTax` | Decimal(IDR) |  |
| 4 | DPP PPh 26(4) | `.TaxBaseForIncomeTax` | Computed(IDR) | = neto − PPh badan |
| 5 | PPh 26(4) | `.TaxPayableTotal` | Computed(IDR) | = DPP × rate |
| 6 | Terutang? / Tarif | `.IsTaxPayable` / `.TaxPayableRate` | Boolean / Decimal(%) | 20% or treaty rate |
| 7 | Dikecualikan menurut / Mitra P3B | `.ExemptedAccordingTo` / `.TreatyPartner` | Enum/Text | if treaty |
| 8 | Reinvest flags + NPWP | `.IsReinvestedNewCompany` `.NewCompanyTIN` `.IsReinvestedExistingCompany` `.ExistingCompanyTIN` `.IsReinvestedFormOfAcquirement` `.IsReinvestedFormOfInvestment` | Boolean/Text(NPWP) | if reinvestment claimed |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 BPT computed [Happy]
  Given the entity is a BUT
  When L12A is filled
  Then PPh 26(4) = rate x base, with a treaty rate (dropdown) overriding 20%

Scenario: AC-02 BUT detection [Edge]
  Given a non-BUT entity
  When the return is prepared
  Then L12A/L12B never activate; BUT status comes from registration/company settings (OI-BUTdetect)
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* · **EH** standard · **Deps** BUT entity flag · **Obs** standard.

---

### US-021 — L12B BUT reinvestment declaration

**Satisfies (UAT):** TC-SPT-02 sc 19 · **Precondition: Entity is a BUT** · **Type:** Core (Lampiran)

> As a **tax preparer** of a BUT, I want to declare reinvestment of after-tax profit, so that BPT exemption applies where conditions are met.

**What it's for:** Multi-section reinvestment notification. Namespace `L12BNotificationReinvestmentNetIncome.*`.

**Field spec — Realisasi (**`.RealizationOfReinvestment.*`**):** Bentuk Penanaman Kembali `.TypeOfReinvestment` Enum · Nilai Realisasi `.AmountOfRealization` Decimal(IDR) · Tahun Realisasi `.YearOfRealization` Year.
**Field spec — Penyertaan modal perusahaan baru (**`.ReinvestmentOfNewlyEstablishedCompany.*`**):** Name, TIN, Address, TypeOfBusiness, NumberOfDeed…, DateOfDeed…, NameOfNotary…, AmountOfInvestment…, PeriodOf…StartedOperating (`Text`/`Text(NPWP)`/`Date`/`Decimal(IDR)`/`Year`).
**Field spec — Penyertaan modal perusahaan berdiri (**`.ReinvestmentOfEstablishedCompany.*`**):** same shape + `.IsListedInStockExchange` Boolean, `.NameOfStockExchange` Text.
**Field spec — Aset tetap:** JenisAsetTetap, LocationOfFixedAsset, QuantityOfFixedAsset `Integer`, ValueOfFixedAsset `Decimal(IDR)`, proof/deed numbers & dates.
**Field spec — Aset tak berwujud:** `.TypeOfIntangibleAsset`, `.AmountOfInvestmentOfIntangibleAsset` Decimal(IDR), `.DescriptionOfIntangibleAsset` Text.

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Reinvestment sections [Happy]
  Given the entity is a BUT
  When L12B opens
  Then all reinvestment sections render (manual) and link attachment e

Scenario: AC-02 Full-reinvestment exemption [Happy]
  Given L12A 4(b) claims "ditanamkan kembali seluruhnya di Indonesia"
  When L12B realisasi is totalled
  Then it must cover the whole of L12B III.d, else the exemption cannot be claimed
  And the exemption is binary — there is no partial reduction of the BPT base

Scenario: AC-03 Sections follow the chosen bentuk [Edge]
  Given bentuk penanaman ticked in IV.a
  When L12B renders
  Then only the matching sections V-VIII appear
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 holding-period & qualifying-form conditions config · **EH** standard · **Deps** US-020(L12A) · **Obs** standard.

---

### US-022 — L13A Investment facilities

**Satisfies (UAT):** TC-SPT-02 sc 20 · **Precondition: D.5 or H.21g = Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want to record investment facilities (tax allowance), so that granted facilities feed the PPh calculation.

**What it's for:** Facility approval references + approved investment amounts + facility types + realisation. Namespace `L13AListOfTaxFacilityInInvestment.*` (single-record form).

**Field spec (key fields):** BKPM approval no./date `.ApprovalOfHeadOfBKPMNumber`/`.…Date` · MoF decree no./date `.DecreeOfMinistryOfFinanceNumber`/`.…Date` · Approved investment (valas/equivalent/rupiah/total) `.AmountOfApprovedInvestmentInForeignCurrency` `.…Equivalent` `.…InRupiah` `.TotalAmountOfApprovedInvestmentInRupiah` · Type of investment `.TypeOfInvestment` Enum · Field/region `.FieldAndOrRegion` Text · Facility types `.TypeOfTaxFacilityNetIncomeDeduction` `.…AcceleratedDepreciationAmortization` `.…CompensationOfLosses` `.…ReductionOfIncomeTaxRate` Boolean · `.PercentageOf` Decimal(%) · `.YearOfCompensationOfLosses` Year · Realisation in-year/up-to-year `.RealizationOfInvestmentInCurrentYear` `.…UpToCurrentYear` Decimal(IDR) · Commercial production start `.CommercialProductionStartingDate` Date · Net-income-deduction year/amount `.YearOfTaxFacilityOfNetIncomeDeduction` Year / `.AmountOfNetIncomeDeduction` Decimal(IDR).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Facility form [Happy]
  Given Induk D.5 or H.21g = Yes
  When L13A opens
  Then the facility form renders (manual)

Scenario: AC-02 Feeds PPh calc [Happy]
  Given a net-income-deduction amount
  When entered
  Then it flows to Induk D.5 / the relevant PPh line
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* · **EH** standard · **Deps** US-003(D.5/H.21g) · **Obs** standard.

---

### US-023 — L13B Additional gross-income deduction (vocational + R&D)

**Satisfies (UAT):** TC-SPT-02 sc 21 · **Precondition: D.6 (vocational) or D.10 (R&D) = Yes** · **Type:** Core (Lampiran)

> As a **tax preparer**, I want vocational & R&D super-deductions computed, so that eligible additional deductions reduce taxable income.

**What it's for:** Two sub-sections. Vocational: cooperation-agreement details. R&D: proposal, recognition period, cost, IP year, facility %. Namespace `L13BListOfAdditionalGrossIncomeDeduction.*`.

**Field spec — Vocational (**`.TaxFacilityGrossIncomeDeductionForVocationals.*`**):** No. Perjanjian `.ReferenceNumberOfCooperationAgreement` Text · Tanggal `.DateOfCooperationAgreement` Date · Mitra Kegiatan `.BusinessPartner` Text · Keterangan `.Notes` Text.
**Field spec — R&D (**`.TaxFacilityResearchAndDevelopments.*`**):** No. Proposal `.ProposalReferenceNumber` Text · Dari/Sampai tahun `.RecognitionPeriodStartingYear`/`.…EndingYear` Year · Total Biaya `.TotalCost` Decimal(IDR) · Tahun HAKI/komersialisasi `.YearofobtainingIPROrCommercialization` Year · Persentase Fasilitas `.PercentageOfTaxFacility` Decimal(%) · Tambahan pengurangan bruto R&D `.AdditionalRAndDGrossIncomeDeduction` Computed(IDR).

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Matching sub-section [Happy]
  Given Induk D.6 (vocational) or D.10 (R&D) = Yes
  When L13B opens
  Then the matching sub-section renders (manual)

Scenario: AC-02 Super-deduction caps [Happy]
  Given eligible costs
  When computed
  Then statutory caps on the tambahan apply (config; vocational <=100%, R&D <=200%, IKN praktik kerja <=150%)
  And note the 200%/300%/250% figures are totals that already include the ordinary 100% deduction

Scenario: AC-03 Ineligible excluded [Edge]
  Given a cost failing eligibility
  When entered
  Then it is excluded from the super-deduction base (warn)
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 multiplier caps + eligibility config · **EH** standard · **Deps** US-003(D.6/D.10) · **Obs** standard.

---

### US-024 — L13C CIT-reduction facility

**Satisfies (UAT):** TC-SPT-02 sc 22 · **Precondition: E.16 = Yes** (`IsIncomeTaxDeduction`) · **Type:** Core (Lampiran)

> As a **tax preparer**, I want the CIT-reduction facility (tax holiday) applied, so that PPh terutang reduces correctly.

**What it's for:** Facility decree references, period, utilisation year, reduction %, and the resulting PPh computation. Namespace `L13CListOfTaxFacilityOfCorporateIncomeTaxReduction.TaxFacilityOfIncomeTaxReductions.*`.

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 2 | SK MenKeu pemberian — Nomor | `.ReferenceNumberOfDecreeOfMinisterOfFinance` | Text | Manual |
| 3 | — Tanggal | `.DateOfDecreeOfMinisterOfFinance` | Date |  |
| 4 | SK pemanfaatan — Nomor | `.ReferenceNumberOfDecreeOfDGOfTax` | Text |  |
| 5 | — Tanggal | `.DateOfDecreeOfDGOfTax` | Date |  |
| 6 | Jangka waktu fasilitas (tahun) | `.TaxFacilityPeriod` | Integer(year) | \>0 |
| 7 | Pemanfaatan tahun ke- | `.YearOfTaxFacilityUtilization` | Integer | ≤ period |
| 8 | % Pengurangan PPh | `.PercentageOfIncomeTaxReduction` | Decimal(%) | 0–100 |
| 9 | PKP | `.TaxableIncome` | Decimal(IDR) |  |
| 10 | PPh Terutang | `.IncomeTaxDue` | Decimal(IDR) |  |
| 11 | Besaran fasilitas pengurangan | `.AmountOfIncomeTaxReduction` | Computed(IDR) | = PPh × % |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Facility rows [Happy]
  Given Induk E.16 = Yes
  When L13C opens
  Then facility rows render (manual)

Scenario: AC-02 Reduces PPh terutang [Happy]
  Given a granted reduction %
  When computed
  Then PPh terutang reduces accordingly (feeds Induk E.16)
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* · **EH** standard · **Deps** US-003(E.16) · **Obs** standard.

---

### US-024b — L14 Use of surplus for facilities/infrastructure

**Satisfies (UAT):** TC-SPT-02 sc 23 · **Precondition: H.21h = Yes** (`IsRemainingExcess`) · **Type:** Core (Lampiran)

> As a **tax preparer** (typically nirlaba/yayasan), I want surplus utilisation recorded over the 4-year window, so that the sisa lebih is treated correctly.

**What it's for:** Per-tax-year table of surplus set aside for reinvestment and its utilisation across 4 years. Namespace `L14UtilizationOfRemainingExcess.RemainingExcess.*`.

| # | Column | API field | Type | Validation |
| --- | --- | --- | --- | --- |
| 1 | Tahun Pajak | `.TaxYear` | Year | 4-digit |
| 2 | Penyediaan sisa lebih (Rp) | `.ProvisionOfRemainingExcessToBeReinvested` | Decimal(IDR) | ≥0 |
| 3 | Bentuk penanaman kembali | `.FormOfReinvestmentRemainingExcess` | Enum/Text |  |
| 4 | Penggunaan thn ke-1 (Rp) | `.RemainingExcessUtilized1stYear` | Decimal(IDR) | ≥0 |
| 5 | thn ke-2 | `.RemainingExcessUtilized2ndYear` | Decimal(IDR) | ≥0 |
| 6 | thn ke-3 | `.RemainingExcessUtilized3rdYear` | Decimal(IDR) | ≥0 |
| 7 | thn ke-4 | `.RemainingExcessUtilized4thYear` | Decimal(IDR) | ≥0 |
| 8 | Jumlah penggunaan (Rp) | `.UtilizationRemainingExcess` | Computed(IDR) | = Σ yr1–4 |
| 9 | Belum ditanamkan kembali (Rp) | `.RemainingExcessNotReinvested` | Computed(IDR) | = provision − used |
| 10 | Melewati jangka waktu (Rp) | `.RemainingExcessPastDue4Years` | Computed(IDR) | taxable after window |

**Acceptance Criteria** *Standard fill behavior also applies (§7).*

```gherkin
Scenario: AC-01 Utilisation table [Happy]
  Given Induk H.21h = Yes
  When L14 opens
  Then the surplus utilisation table renders (manual)

Scenario: AC-02 Past-due surplus flagged [Edge]
  Given surplus not reinvested within the 4-year window
  When computed
  Then the past-due amount is flagged taxable
```

**Validation** *IDR format; empty=0; read-only/computed reject edits* VR-01 4-year utilisation window (config) · **EH** standard · **Deps** US-003(H.21h) · **Obs** standard.

---

### US-025 — Submit & report the SPT (KB / Nihil / LB / Pembetulan)

**Satisfies (UAT):** TC-SPT-03 sc 1–4; **TC-SPT-04 sc 1** (validation folded in); **Pendul-03, Pendul-04, Pendul-05** · **Type:** Core (Lifecycle)

> As an **authorized signer**, I want to sign and submit for any status type and see DJP's validation result, so that the return is legally reported and I know immediately if it failed.

**Pendul (preliminary refund):** For a Lebih Bayar return, whether *Pengembalian Pendahuluan* (FAST\_REFUND) is selectable is driven by the taxpayer's `FacilityRegisters` (from IF\_TXR\_039, US-002) plus two thresholds — peredaran bruto and Induk LB value. Rule (in order): **(a)** if `FacilityRegisters` contains `AS.09-01` (SK Pasal 17C WP Patuh) → FAST\_REFUND **active regardless** of thresholds; **(b)** otherwise → active **only if** peredaran bruto \> 0 and \< Rp 50 bn **and** Induk LB ≤ Rp 1 bn (Pasal 17D); if either fails → inactive (only *Pengembalian dengan Pemeriksaan* remains).

**Acceptance Criteria** *Standard lifecycle behavior also applies (§7).*

```gherkin
Scenario: AC-01 Buttons & signing [Happy]
  Given a complete SPT
  When the signer proceeds
  Then Simpan Konsep and Bayar & Lapor are available and submission requires e-signing

Scenario: AC-02 KB billing [Happy]
  Given a Kurang Bayar status
  When submitting
  Then a Deposit billing-code notification appears (or tax-deposit transfer if balance suffices)

Scenario: AC-03 Nihil [Happy]
  Given a Nihil status
  When submitting
  Then no billing step is shown; sign then submit

Scenario: AC-04 LB refund choice offered [Happy]
  Given a Lebih Bayar status
  When submitting
  Then the refund choice (Pengembalian Pendahuluan / dengan Pemeriksaan) is shown and a registered bank account is selected

Scenario: AC-04a FAST_REFUND active for WP Patuh 17C [Happy]
  Given FacilityRegisters contains AS.09-01 (SK Pasal 17C)
  When the LB refund choice renders
  Then Pengembalian Pendahuluan (FAST_REFUND) is active regardless of turnover or LB value

Scenario: AC-04b FAST_REFUND active for non-17C within thresholds [Happy]
  Given FacilityRegisters is empty
  And peredaran bruto is > 0 and < Rp 50 bn
  And the Induk LB value is <= Rp 1 bn
  When the LB refund choice renders
  Then Pengembalian Pendahuluan (FAST_REFUND) is active

Scenario: AC-04c FAST_REFUND inactive for non-17C outside thresholds [Negative]
  Given FacilityRegisters is empty
  And peredaran bruto is >= Rp 50 bn, or the Induk LB value is > Rp 1 bn
  When the LB refund choice renders
  Then Pengembalian Pendahuluan (FAST_REFUND) is inactive and only Pengembalian dengan Pemeriksaan is available

Scenario: AC-05 Pembetulan [Happy]
  Given a Pembetulan of a prior LB-restitusi-with-pemeriksaan SPT
  When submitting
  Then "Ganti SPT Sebelumnya" is offered and the corrected status is read from the Bagian III computation only

Scenario: AC-06 DJP result [Happy]
  Given a submission
  When DJP responds
  Then status is Sukses or Gagal (incl. "SPT sebelumnya masih diproses") and the marked JSON is retrievable from folder 100

Scenario: AC-07 Validation failures surfaced [Negative]
  Given DJP validation returns failures via folder 100
  When received
  Then the app lists the failing fields + DJP messages and preserves all data
```

**Validation** *TY≥2025; IDR format; empty=0; read-only/computed reject edits* VR-01 pre-submit blocking: balance sheet balanced; required lampiran complete; attachments present; cross-form totals (L4-A=C.2, L4-B=C.3, L1 fiscal=D.4, L8=D.12, L3=E.13, L6=G); no null numerics; correction has code. VR-02 e-signature present.
**EH** *timeout/5xx → retry; folder-100 unavailable → "awaiting DJP result", never a false success; save failure → no partial write* EH-01 "SPT sebelumnya masih diproses" → wait, no auto-resubmit (idempotent key).
**Deps** US-003 + all activated lampiran; billing/deposit service (KB). **Obs** outcome breakdown by status type; alert on Gagal spike.

> **OI-TC03label:** UAT TC-SPT-03 sc 1 labeled "LB" but describes **KB** — treated as KB (AC-02); sc 3 is the true LB path.

---

### US-026 — Verify SPT reporting status

**Satisfies (UAT):** TC-SPT-05 sc 1; **Pendul-06 sc 1–2** · **Type:** Core (Lifecycle)

> As an **authorized signer / tax preparer**, I want to verify a reported SPT's status, so that I know if it was accepted, is processing, or failed.

**Acceptance Criteria** *Standard lifecycle behavior also applies (§7).*

```gherkin
Scenario: AC-01 Verify status [Happy]
  Given a previously reported SPT
  When verification is requested
  Then DJP returns berhasil Submit / masih proses Submit / gagal Submit

Scenario: AC-02 Gagal detail [Edge]
  Given status gagal
  When it is shown
  Then the failing fields/messages (folder 100) are surfaced

Scenario: AC-03 Polling [Edge]
  Given status masih proses
  When re-checked
  Then the status updates without duplicating a submission
```

**Validation** *read-only/computed reject edits* · **EH** *timeout/5xx → retry; folder-100 unavailable → "awaiting DJP result"* · **Deps** US-025 · **Obs** time-to-final-status.

---

## 10. Calculation rules (must match DJP exactly)

| Field | Rule |
| --- | --- |
| Fiscal value per P&L account | Commercial − non-taxable − Final-PPh portion + positive adjustment − negative adjustment |
| Induk D.4 | Σ fiscal net income from L1 (selected sector) |
| Induk D.7 | D.4 − D.5 − D.6 |
| Induk D.9 (PKP) | D.7 − D.8 |
| Induk D.12 | D.11 rate × (D.9 − D.10); replaced by L8 result when 31E applies |
| Induk F.17a | D.12 − E.13 − E.14 − E.15 − E.16 |
| Induk F.17c | F.17a − F.17b |
| Induk F.18b | F.17a − F.18a |
| L4-A Final PPh payable | DPP × rate of selected Final-PPh object |
| L6 line 3 / 4 / 6 | (1−2) / (3×rate) / (4−5) |
| L8 line 6 | line 4 + line 5 → overwrites D.12 |
| L11-B DER | Derived from Part A and Part B averages |
| Balance sheet | Total assets = total liabilities + equity (hard constraint) |

**Sign convention:** L1 has no selisih column — kolom (7) koreksi fiskal positif and (8) negatif are separate. The selisih = **fiskal − komersial** belongs to **L9 baris c (penyusutan) and f (amortisasi)**; formulas and UI must reflect this. Rounding, negative-value handling and the exact 31E proration formula must be confirmed against PER-11 (see Open Items).

---

## 11. Attachments (Induk Section I)

PDF upload, one or more files per category. Field spec is in US-003 (Section I); mandatory-when matrix is canonical here.

| Ref | Document | Mandatory when |
| --- | --- | --- |
| a.1 | Financial statements (audited version if audited) | Always |
| a.2 | Consolidated FS for groups | Has subsidiaries in/outside Indonesia, or foreign branch |
| b | Audit opinion | B.2 = Yes |
| c | Consolidated FS for a Permanent Establishment | Taxpayer is a PE |
| d | Foreign tax credit payment/withholding evidence | Foreign tax credit claimed |
| e | Reinvestment realisation evidence (PE) | PE claiming reinvestment exemption (L12B) |
| f | Tax-credit computation for BULN dividends | Applicable |
| f.1 | FS of the directly-controlled non-listed BULN | With f |
| g | Zakat / mandatory religious donation payment evidence | Zakat deducted from gross income |
| h.1 | Monthly report (public company rate) | D.11 = Art. 17(2b) |
| h.2 | Shareholdings with related-party relationships | D.11 = Art. 17(2b) |
| i | CbCR submission receipt | CbCR obligation applies (L10D) |
| j | Other (incl. sharia zakat/benevolent-fund reports) | Sharia-based core business, **or L14 (sisa lebih) has rows**; else optional |

---

## 12. Enterprise / multi-entity (phase 2 — no UAT coverage)

> **C3 flag:** the prior parent PRD listed this as in-scope (F17). It has **no UAT scenario and no story** in §9. Until leadership decides, it is **phase 2**, not part of this MVP; if pulled forward it needs its own US-stories + UAT.

Intended scope when built: group dashboard (per-entity annual filing status, days to deadline, blocking-validation count, filed/paid state); preparer & reviewer roles with reviewer sign-off before signing; reusable per-entity config across tax years (sector, COA mapping, KAP, signer); CID feature toggle for staged rollout.

---

## 13. Cross-form validation (consolidated)

Three tiers, each deep-linked to the field (per-story VRs restate the relevant ones).

**Blocking (cannot submit):** balance sheet not balanced; required lampiran incomplete; mandatory attachment missing; cross-form total mismatch (L4-A ≠ C.2, L4-B ≠ C.3, L1 fiscal net ≠ D.4, L8 ≠ D.12, L3 ≠ E.13, L6 ≠ G); null in a numeric column; correction amount without code; DJP API schema rejection; **OI-1 disagreement (L3 footer c=a−b vs Induk-F additive) until Tax/Legal sign-off**.
**Warning (submit with acknowledgement):** L9 depreciation total ≠ L1 depreciation line; DER above regulatory threshold; edited prefill differs from eBupot; large unexplained "other" balances; prior-year anomalies.
**Info:** prefill fields edited away from the DJP value — logged and shown in a review summary.

---

## 14. Success metrics & observability

**Product funnel (per tax year, per entity):** Draft created → Lampiran complete → Validation passed → Signed → Submitted → BPE received. Filing completion rate = BPE / drafts created; drop-off by step (which lampiran kills the flow).
**Quality:** DJP rejection rate on submit; blocking validation errors per successful filing; share of L1 populated from import vs manual (and, post-PRD B, from ERP).
**Business:** entities filing SPT Tahunan Badan in Klikpajak; attach rate among existing eFaktur/eBupot customers; enterprise renewal/expansion attributable to annual filing.
**Ops observability (from §7):** submission success ≥98%, p95 \<8s; per-lampiran completion time + error rate; audit every SPT-data write; alert on Gagal spike.
*Targets to be set with leadership — no baseline yet.*

---

## 15. Dependencies & risks

| # | Item | Type | Note |
| --- | --- | --- | --- |
| 1 | PJAP API for SPT Tahunan Badan (create/fill/submit) | Hard dependency | Confirm DJP exposes it via PJAP; partial coverage changes scope materially. |
| 2 | Prefill data access via API | Hard dependency | If PJAP can't retrieve bukti potong/PPh 25/ownership prefill, everything is manual/import — weaker product. |
| 3 | Signing mechanism via PJAP | Hard dependency | Confirm the signing flow for PJAP-channel submission. |
| 4 | Tax deposit support | Dependency | Confirm deposit balance/transfer via PJAP, or MVP = billing code only. |
| 5 | Complete DJP account schemas, 12 sectors | Content dependency | Source from PER-11; a schema error is a compliance error. |
| 6 | Full enum sets | Content dependency | Final-PPh objects, non-taxable types, asset types/codes, depreciation methods, income codes, opinions, positions, relationship/TP-method codes, tax-haven list, SK codes. |
| 7 | Regulatory change mid-build | Risk | Version the config; avoid hardcoding. |
| 8 | Annual, deadline-concentrated usage | Risk | One shot per year; April defects can't be fixed for that cycle — beta on a prior tax year with design partners. |
| 9 | Import/COA mapping quality (MVP) + ERP mapping (PRD B) | Risk | Poor mapping yields wrong fiscal reconciliation with our name on it; needs review-and-confirm UX. |
| 10 | folder-100 / SFTP async reliability | Risk | Never show false success; always surface "awaiting DJP result". |

---

## 16. Open items (Owner · Recommendation)

Merged field-level OIs (from the UAT spec) + product open questions (from the strategy PRD).

| OI | Severity | Item | Owner | Recommendation |
| --- | --- | --- | --- | --- |
| OI-1 | High | L3 Part B footer `c = a − b` (`OtherPartiesOverseasIncomeTax`) → Induk E.13, vs Induk F additive treatment — confirmed in workbook | Tax/Legal | Block submit on disagreement until sign-off (US-006 VR-01) |
| KF-P-06 | High | Natura deductibility post-HPP (PMK 66/2023) on L11A rows | Tax/Legal | Resolve before auto-classification (US-017 AC-02) |
| KF-P-12 / KF-N-03 | High | Depreciation shared L1 ↔ L9 | Tax/Legal + Eng | Single source of truth before US-004/US-012 |
| OI-14 | Med | Modal Disetor % ≠ 100% hard block; Yayasan/KIK exception | Tax/Legal + Design | Validate remedy path (US-005 AC-03) |
| OI-BUTdetect | Med | BUT entity detection (drives L12A/B) | PM + Eng | Define via registration/company settings (US-020 AC-02) |
| OI-fields | Med | Per-row API field names absent in workbook for L3-B, L4-A, L9 assets, L10A, L11A I/II/III/V | PM + Eng | Confirm vs Coretax JSON schema before build; map by column number meanwhile |
| OI-Pendul-src | Med | Pendul-04 steps 1 & 2 have identical stated preconditions but opposite results — source typo | PM → DJP | Treated per Pasal 17D (US-025 AC-04b/c) |
| OI-multientity (C3) | Med | Multi-entity / group dashboard has no UAT/stories | PM + leadership | Decide phase 2 vs own PRD; treated phase 2 (§12) |
| OI-ERPscope (C2) | Med | Jurnal auto-pull + COA-mapping layer moved to PRD B | PM + Eng | Confirm MVP = import/manual; build fill layer PRD-B-ready |
| OI-FacReg | Low | FacilityRegisters SK code set beyond `AS.09-01` not enumerated | PM + DJP | Confirm full SK list for display + validation |
| OI-TC03label | Low | UAT TC-SPT-03 sc1 labeled LB but describes KB | PM → DJP | Treated as KB |
| OI-TC04scope | Low | UAT TC-SPT-04 references "SPT Masa PPh 21/26" (wrong module text) | PM → DJP | Confirm intent = PPh Badan validation |
| OI-L11Bunit | ~~Low~~ **Closed** | L11B monthly debt/capital balances are in **whole rupiah** (PER-11 Lampiran 11B b)(2): "dalam mata uang rupiah") | — | Closed: no unit handling needed; field specs now `Decimal(IDR)` |
| OI-lampiran-count (C4) | Low | "22 lampiran" (parent) vs "14 lampiran" (UAT) | PM | Use "14 lampiran incl. sub-parts" convention |
| OI-license | Med | Is SPT Tahunan Badan in Klikpajak's PJAP licence, or needs extension? | PM + Legal | Chase before build (blocks §15 #1) |
| OI-packaging | Med | Include annual filing in existing tiers, meter by entity, or add-on? | PM + leadership | Decide before GTM |
| OI-locking | Low | Draft locking / single-editor vs last-write-wins + activity log | PM + Eng | Decide; UAT assumes single draft per idSPT |
| OI-L11C | Resolved | L11C = Foreign Private Debt Report, trigger L11B foreign-debt=Ya | — | Closed by workbook (C1) |
| OI-L7trigger | Resolved | L7 trigger = D.8=Yes; G.20 → L6 | — | Closed by INDUK tab + §8 |

---

## 17. Traceability — UAT coverage matrix

| UAT | Scenario | Story | Precondition (Induk) |
| --- | --- | --- | --- |
| 01 | sc1 obtain DJP-gen | US-001 | — |
| 01 | sc2 create/Pembetulan | US-001 | — |
| 01 | sc3 recreate existing | US-001 | — |
| 01 | sc4 recreate no new data | US-001 | — |
| 01 | sc5 retrieve data | US-002 | — |
| 01 | sc6 render Induk+Lampiran | US-002 | — |
| 02 | sc1 Induk | US-003 | activation source |
| 02 | sc2 L1A–L1L | US-004 | B.1 |
| 02 | sc3 L2 | US-005 | A always; B H.21c/d |
| 02 | sc4 L3 | US-006 | E.13 |
| 02 | sc5 L4 | US-007 | A C.2; B C.3 |
| 02 | sc6 L5 | US-008 | C.1a |
| 02 | sc7 L6 | US-009 | G.20 (either) |
| 02 | sc8 L7 | US-010 | D.8 |
| 02 | sc9 L8 | US-011 | D.11=31E |
| 02 | sc10 L9 | US-012 | H.21e |
| 02 | sc11 L10A | US-013 | H.21a |
| 02 | sc12 L10B | US-014 | H.21a |
| 02 | sc13 L10C | US-015 | H.21a |
| 02 | sc14 L10D | US-016 | H.21b |
| 02 | sc15 L11A | US-017 | H.21f |
| 02 | sc16 L11B | US-018 | always active |
| 02 | sc17 L11C | US-019 | L11B foreign-debt=Ya |
| 02 | sc18 L12A | US-020 | Entity=BUT |
| 02 | sc19 L12B | US-021 | Entity=BUT |
| 02 | sc20 L13A | US-022 | D.5 / H.21g |
| 02 | sc21 L13B | US-023 | D.6 / D.10 |
| 02 | sc22 L13C | US-024 | E.16 |
| 02 | sc23 L14 | US-024b | H.21h |
| 03 | sc1 KB (labeled LB) | US-025 | — |
| 03 | sc2 Nihil | US-025 | — |
| 03 | sc3 LB + refund | US-025 | — |
| 03 | sc4 Pembetulan | US-025 | — |
| 04 | sc1 validation | US-025 (AC-07) | — |
| 05 | sc1 verify status | US-026 | — |
| Pendul-01 | sc1 create + status msgs | US-001 | — |
| Pendul-01 | sc2 get URL (tracking status) | US-002 | — |
| Pendul-01 | sc3 get data (FacilityRegisters) | US-002 | — |
| Pendul-02 | sc1 display SK status | US-002 | — |
| Pendul-03 | sc1–3 WP Patuh 17C → FAST\_REFUND active | US-025 | LB + AS.09-01 |
| Pendul-04 | sc1–3 non-17C threshold gating | US-025 | LB + thresholds |
| Pendul-05 | sc1–2 submit Pendul | US-025 | — |
| Pendul-06 | sc1–2 verify status | US-026 | — |

All 35 core UAT scenarios + Pendul scenarios mapped.

---

## 18. Build sequence & sprint readiness

**Sequence:** 1) US-001 → US-002 → US-003 (activation matrix config signed off). 2) Sector fill: US-008(L5)→US-011(L8); US-012(L9) with US-004(L1) \[shared depreciation\]; US-006(L3), US-009(L6)←US-010(L7), US-007(L4), US-005(L2). 3) TP: US-013/014/015(L10A/B/C), US-016(L10D). 4) Cost/finance: US-017(L11A); US-018(L11B)→US-019(L11C). 5) BUT: US-020(L12A)→US-021(L12B) \[needs BUT detection\]. 6) Facilities: US-022/023/024/024b (L13A/B/C, L14). 7) US-025 Submit+validation → US-026 Verify.

**INVEST notes:** Coupled pairs L1↔L9 (depreciation), L6↔L7 (loss comp), L11B↔L11C (foreign debt), L12A↔L12B (BUT). Largest: US-004 (L1, 12 sectors — split engine + L1-A/B/C/D, then the 8 regulated sectors) and US-025 (submit). Each field-spec table lets QA derive field-level cases directly.

---

## 19. Sources

- DJP UAT — *Dokumen Test Case Uji Mandiri: SPT PPh Tahunan Badan Rupiah pada Coretax* (TC-SPT-01→05) and *SPT Badan — Pengembalian Pendahuluan (Pendul)* (TC-SPT-Tahunan-Badan-Pendul-01→06). **Requirement source of truth.**
- DJP *Form SPT Badan Rupiah buat PJAP* workbook (35 tabs). **Field/column authority.**
- DJP *Materi Edukasi Coretax — SPT Tahunan PPh Badan (Perdagangan)*, Direktorat P2Humas, v20250910.
- PER-11/PJ/2025 and its Lampiran; UU PPh (UU 7/2021 HPP) Pasal 6/9/11/17/31E; PP-55/2022; PMK 66/2023; PMK 169/2015 (DER).
- Consolidates and supersedes the former separate UAT-based child page (previously PD/`51354533889`).

---

*Consolidated v1.0 — merges the strategy PRD (business case, scope, metrics, risks, enterprise) with the UAT-grounded requirements spec (US-001–026, field specs, Gherkin, coverage). F1–F17 retired; US stories are the backbone. Conflicts C1 (L11C), C2 (ERP→PRD B), C3 (multi-entity→phase 2), C4 (lampiran count), C5 (version ref) resolved inline. Compliance hierarchy: DJP spec \> validated UAT \> PRD prose.*
