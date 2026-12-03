# Confluence edits — SPT Tahunan Badan PRD (Consolidated)

Page: https://jurnal.atlassian.net/wiki/spaces/PD/pages/51335824260

12 line-level edits. Each one replaces a whole line, so you can find the BEFORE line
in the Confluence editor and paste the AFTER line over it. Line numbers are from the
page as of the version read on 8 Oct 2026 — use them as a hint, match on the text.

The acceptance-criteria sections are already correct; these are the field-spec tables,
the type legend, the cross-form rules and the open-items table, which the earlier AC
pass did not reach.

---

## 1. §7.2 Data-type vocabulary
*Line ~138 · PER-11 Lampiran 11B b)(2)*

Drop the `Decimal(IDR-jt)` entry. Nothing uses it once L11B is in whole rupiah.

**BEFORE**
```
`Text` · `Text(NPWP/TIN)` 16-digit/formatted · `Enum(<list>)` DJP code list · `Date` · `Year` 4-digit · `Decimal(IDR)` rupiah, no decimals · `Decimal(IDR-jt)` **in millions of rupiah** · `Decimal(USD)` · `Decimal(%)` · `Boolean` Ya/Tidak · `File(PDF)` · `Computed(<type>)` read-only.
```

**AFTER**
```
`Text` · `Text(NPWP/TIN)` 16-digit/formatted · `Enum(<list>)` DJP code list · `Date` · `Year` 4-digit · `Decimal(IDR)` rupiah, no decimals · `Decimal(USD)` · `Decimal(%)` · `Boolean` Ya/Tidak · `File(PDF)` · `Computed(<type>)` read-only.
```

---

## 2. §9 US-003 Induk field spec, row D
*Line ~287 · PER-11 Bagian D angka 9*

Add the PKP rounding rule. Not stated anywhere today, so every implementation will differ.

**BEFORE**
```
| D | Net income; facility flags; PKP; rate | `.NetIncomeBeforeTax`(D.4) `.IsNetIncomeReduction`(D.5) `.IsGrossIncomeVocational`(D.6) `.IsCarriedForward`(D.8) `.TaxableIncome`(D.9) `.IsGrossIncomeResearch`(D.10) `.TaxRate`(D.11) `.IncomeTaxInAYear`(D.12) | Boolean/Computed(IDR)/Enum | D.4=Σ L1 fiscal; D.9=D.7−D.8; D.12 replaced by L8 when 31E |
```

**AFTER**
```
| D | Net income; facility flags; PKP; rate | `.NetIncomeBeforeTax`(D.4) `.IsNetIncomeReduction`(D.5) `.IsGrossIncomeVocational`(D.6) `.IsCarriedForward`(D.8) `.TaxableIncome`(D.9) `.IsGrossIncomeResearch`(D.10) `.TaxRate`(D.11) `.IncomeTaxInAYear`(D.12) | Boolean/Computed(IDR)/Enum | D.4=Σ L1 fiscal; D.9=D.7−D.8; D.12 replaced by L8 when 31E; **PKP floored to whole thousands before the rate** (PER-11 Bagian D angka 9) |
```

---

## 3. §9 US-009 L6 field spec, line 2
*Line ~559 · PER-11 Lampiran 7*

Name the source column. 'L7 result' is ambiguous now that (8) and (9) go to different places.

**BEFORE**
```
| 2 | Kompensasi kerugian fiskal (dari L7) | `.FiscalLossCompensation` | Decimal(IDR) | = L7 result |
```

**AFTER**
```
| 2 | Kompensasi kerugian fiskal (dari L7) | `.FiscalLossCompensation` | Decimal(IDR) | = L7 kolom (9) |
```

---

## 4. §9 US-010 L7 field spec, kolom (8)
*Line ~607 · PER-11 Lampiran 7*

Kolom (8) feeds Induk D.8, not L6. As written Induk D.8 has no source at all.

**BEFORE**
```
| 8 | Tahun pajak ini\* | `.FiscalLossCompensationYearCurrent` | Computed(IDR) | capped at current income; → L6 line 2 |
```

**AFTER**
```
| 8 | Tahun pajak ini\* | `.FiscalLossCompensationYearCurrent` | Computed(IDR) | capped at current income; **→ Induk D.8** |
```

---

## 5. §9 US-010 L7 field spec, kolom (9)
*Line ~608 · PER-11 Lampiran 7*

Kolom (9) is what feeds L6 angka 2.

**BEFORE**
```
| 9 | Tahun berjalan\*\* | `.FiscalLossCompensationYearNext` | Computed(IDR) | carry-forward remainder |
```

**AFTER**
```
| 9 | Tahun berjalan\*\* | `.FiscalLossCompensationYearNext` | Computed(IDR) | carry-forward remainder; **→ L6 line 2** |
```

---

## 6. §9 US-018 L11B, 'What it's for'
*Line ~868 · PER-11 Lampiran 11B b)(2)*

Whole rupiah, not millions.

**BEFORE**
```
**What it's for:** Average debt & capital balances (monthly, **in millions of rupiah**), DER, and the borrowing-cost deductibility split. Conditional question routes to L11C. Namespace `L11BFormData.*`.
```

**AFTER**
```
**What it's for:** Average debt & capital balances (monthly, **in whole rupiah**), DER, and the borrowing-cost deductibility split. Conditional question routes to L11C. Namespace `L11BFormData.*`.
```

---

## 7. §9 US-018 L11B, Debt balances
*Line ~870 · PER-11 Lampiran 11B b)(2)*

`Decimal(IDR-jt)` -> `Decimal(IDR)` (two places on the line).

**BEFORE**
```
**Field spec — Debt balances (**`.DebtBalanceAverage.*`**):** NPWP/NIK `.IdentityNumber` Text · Nama `.Name` Text · Hubungan `.Relationship` Enum(Affiliated/Independent) · Bulan ke-1..12 `.DebtMonth1`..`.DebtMonth12` **Decimal(IDR-jt)** · Rata-rata `.Average` Computed(IDR-jt).
```

**AFTER**
```
**Field spec — Debt balances (**`.DebtBalanceAverage.*`**):** NPWP/NIK `.IdentityNumber` Text · Nama `.Name` Text · Hubungan `.Relationship` Enum(Affiliated/Independent) · Bulan ke-1..12 `.DebtMonth1`..`.DebtMonth12` **Decimal(IDR)** · Rata-rata `.Average` Computed(IDR).
```

---

## 8. §9 US-018 L11B, Capital balances
*Line ~871 · PER-11 Lampiran 11B b)(2)*

`Decimal(IDR-jt)` -> `Decimal(IDR)` (two places on the line).

**BEFORE**
```
**Field spec — Capital balances (**`.EquityBalanceAverage.*`**):** Jenis Modal `.TypeOfEquity` Enum · Bulan ke-1..12 `.EquityMonth1`..`.EquityMonth12` Decimal(IDR-jt) · Rata-rata `.Average` Computed(IDR-jt).
```

**AFTER**
```
**Field spec — Capital balances (**`.EquityBalanceAverage.*`**):** Jenis Modal `.TypeOfEquity` Enum · Bulan ke-1..12 `.EquityMonth1`..`.EquityMonth12` Decimal(IDR) · Rata-rata `.Average` Computed(IDR).
```

---

## 9. §9 US-018 L11B, Borrowing cost
*Line ~872 · PER-11 Lampiran 11B b)(2)*

`Decimal(IDR-jt)` -> `Decimal(IDR)` (one place).

**BEFORE**
```
**Field spec — Borrowing cost (**`.BorrowingCosts.*`**):** Pemberi Pinjaman `.Name` Text · Saldo rata-rata utang `.AverageDebtBalances` Decimal(IDR-jt) · Biaya pinjaman (bunga) `.BorrowingCostAmount` Decimal(IDR) · Dapat diperhitungkan `.BorrowingCostThatCanBeDeducted` Computed(IDR) · Tidak dapat dikurangkan `.BorrowingCostThatAreNotDeductible` Computed(IDR).
```

**AFTER**
```
**Field spec — Borrowing cost (**`.BorrowingCosts.*`**):** Pemberi Pinjaman `.Name` Text · Saldo rata-rata utang `.AverageDebtBalances` Decimal(IDR) · Biaya pinjaman (bunga) `.BorrowingCostAmount` Decimal(IDR) · Dapat diperhitungkan `.BorrowingCostThatCanBeDeducted` Computed(IDR) · Tidak dapat dikurangkan `.BorrowingCostThatAreNotDeductible` Computed(IDR).
```

---

## 10. §10 Cross-form rules, 'Sign convention'
*Line ~1284 · PER-11 Lampiran 1 & 9*

L1 has no selisih column; the selisih belongs to L9 baris c and f. Stating it under L1 attaches it to the wrong lampiran.

**BEFORE**
```
**Sign convention:** selisih in Coretax = **fiskal − komersial** (the reverse of the conventional model); formulas and UI must reflect this. Rounding, negative-value handling and the exact 31E proration formula must be confirmed against PER-11 (see Open Items).
```

**AFTER**
```
**Sign convention:** L1 has no selisih column — kolom (7) koreksi fiskal positif and (8) negatif are separate. The selisih = **fiskal − komersial** belongs to **L9 baris c (penyusutan) and f (amortisasi)**; formulas and UI must reflect this. Rounding, negative-value handling and the exact 31E proration formula must be confirmed against PER-11 (see Open Items).
```

---

## 11. §11 Attachments, row j
*Line ~1306 · PER-11 Lampiran 14 a)*

Huruf j is also mandatory when L14 applies.

**BEFORE**
```
| j | Other (incl. sharia zakat/benevolent-fund reports) | Sharia-based core business; else optional |
```

**AFTER**
```
| j | Other (incl. sharia zakat/benevolent-fund reports) | Sharia-based core business, **or L14 (sisa lebih) has rows**; else optional |
```

---

## 12. §18 Open Items, OI-L11Bunit
*Line ~1373 · PER-11 Lampiran 11B b)(2)*

Close it. PER-11 resolves it the other way: rupiah, not millions.

**BEFORE**
```
| OI-L11Bunit | Low | L11B monthly debt/capital balances are in millions of rupiah | Eng | Handle unit in display + validation (US-018) |
```

**AFTER**
```
| OI-L11Bunit | ~~Low~~ **Closed** | L11B monthly debt/capital balances are in **whole rupiah** (PER-11 Lampiran 11B b)(2): "dalam mata uang rupiah") | — | Closed: no unit handling needed; field specs now `Decimal(IDR)` |
```

---
