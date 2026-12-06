const { reactive, ref, computed, watch, nextTick } = window.Vue;
import {
  loadAppState,
  saveAppState,
  clearAppState,
  subscribeAppState
} from '../shared/idbStore.js?v=20261202';

const APP_ID = 'deposito-sim';

export const TAX_THRESHOLD = 7500000; // Rp 7.500.000 Indonesian PPh Final threshold
export const TAX_RATE = 0.20;         // 20% PPh Final on interest when total balance > Rp 7.5M
export const LPS_MAX_COVERAGE = 2000000000; // Rp 2 Miliar per nasabah per bank
export const LPS_TBP_BANK_UMUM = 3.75;      // % p.a. (Okt 2026 - Jan 2027)
export const LPS_TBP_BPR = 6.25;            // % p.a. (Okt 2026 - Jan 2027)
export const LPS_TBP_VALAS = 2.00;          // % p.a. (Okt 2026 - Jan 2027)

export const DEFAULTS = {
  principal: 4000000,
  existingBalance: 0,
  annualRate: 5.0,
  tenor: 12,
  isAro: false, // false = Monthly Payout (Simple), true = ARO (Compound Monthly)
  enableTopUp: false,
  topUpAmount: 1000000,
  topUpFreq: 'monthly', // 'weekly' | 'biweekly' | 'monthly' | 'custom'
  customInterval: 10,
  customUnit: 'days'    // 'days' | 'weeks' | 'months'
};

export const PRINCIPAL_PRESETS = [
  { value: 4000000, label: '4 Jt' },
  { value: 7500000, label: '7.5 Jt' },
  { value: 10000000, label: '10 Jt' },
  { value: 50000000, label: '50 Jt' },
  { value: 100000000, label: '100 Jt' }
];

export const EXISTING_PRESETS = [
  { value: 0, label: 'Rp 0' },
  { value: 3500000, label: '3,5 Jt (Batas)' },
  { value: 4000000, label: '4 Jt (Kena Pajak)' },
  { value: 10000000, label: '10 Jt' }
];

export const TENOR_PRESETS = [
  { value: 1, label: '1 Bln' },
  { value: 3, label: '3 Bln' },
  { value: 6, label: '6 Bln' },
  { value: 12, label: '12 Bln' },
  { value: 24, label: '24 Bln' },
  { value: 60, label: '60 Bln' }
];

export const TOPUP_PRESETS = [
  { value: 500000, label: '500 Rb' },
  { value: 1000000, label: '1 Jt' },
  { value: 2000000, label: '2 Jt' },
  { value: 5000000, label: '5 Jt' }
];

export function formatIDR(amount) {
  const rounded = Math.round(amount || 0);
  return 'Rp ' + rounded.toLocaleString('id-ID');
}

export function formatCompactIDR(amount) {
  const abs = Math.abs(amount || 0);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1e9) return sign + 'Rp ' + (abs / 1e9).toFixed(1).replace(/\.0$/, '') + ' M';
  if (abs >= 1e6) return sign + 'Rp ' + (abs / 1e6).toFixed(1).replace(/\.0$/, '') + ' Jt';
  if (abs >= 1e3) return sign + 'Rp ' + (abs / 1e3).toFixed(0) + ' Rb';
  return sign + 'Rp ' + Math.round(abs);
}

export function formatNumberInput(num) {
  return Math.max(0, Math.round(num || 0)).toLocaleString('id-ID');
}

export function parseIDRInput(str) {
  const digits = String(str || '').replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function getTopUpIntervalDays(params) {
  if (!params.enableTopUp || params.topUpAmount <= 0) return null;
  if (params.topUpFreq === 'weekly') return 7;
  if (params.topUpFreq === 'biweekly') return 14;
  if (params.topUpFreq === 'monthly') return 30;
  const n = Math.max(1, parseInt(params.customInterval, 10) || 1);
  if (params.customUnit === 'weeks') return n * 7;
  if (params.customUnit === 'months') return n * 30;
  return n;
}

function runSimulation(params) {
  const { principal, existingBalance, annualRate, tenor, isAro, topUpAmount } = params;
  const intervalDays = getTopUpIntervalDays(params);
  const dailyRate = (annualRate / 100) / 360;
  const totalDays = tenor * 30;

  const rows = [];
  let currentPrincipal = principal;
  let totalTopUps = 0;
  let cumulativeGross = 0;
  let cumulativeTax = 0;
  let cumulativeNet = 0;
  let taxCrossedMonth = null;

  const initialTotalBankBalance = principal + existingBalance;
  const startsTaxable = initialTotalBankBalance > TAX_THRESHOLD;

  let monthStartPrincipal = currentPrincipal;
  let monthTopUp = 0;
  let monthGross = 0;
  let monthTax = 0;
  let monthNet = 0;
  let monthTaxableDays = 0;

  for (let day = 1; day <= totalDays; day++) {
    const currentMonth = Math.ceil(day / 30);

    const totalAtBank = currentPrincipal + existingBalance;
    const isTaxable = totalAtBank > TAX_THRESHOLD;

    if (isTaxable) {
      monthTaxableDays++;
      if (!startsTaxable && taxCrossedMonth === null) {
        taxCrossedMonth = currentMonth;
      }
    }

    const dailyGross = currentPrincipal * dailyRate;
    const dailyTax = isTaxable ? dailyGross * TAX_RATE : 0;
    const dailyNet = dailyGross - dailyTax;

    monthGross += dailyGross;
    monthTax += dailyTax;
    monthNet += dailyNet;

    if (intervalDays !== null && day % intervalDays === 0) {
      currentPrincipal += topUpAmount;
      monthTopUp += topUpAmount;
      totalTopUps += topUpAmount;
    }

    if (day % 30 === 0) {
      cumulativeGross += monthGross;
      cumulativeTax += monthTax;
      cumulativeNet += monthNet;

      if (isAro) {
        currentPrincipal += monthNet;
      }

      const totalContributedSoFar = principal + totalTopUps;
      const endingBalance = isAro
        ? currentPrincipal
        : totalContributedSoFar + cumulativeNet;

      let taxStatus = 'tax-free';
      if (monthTaxableDays === 30) {
        taxStatus = 'taxable';
      } else if (monthTaxableDays > 0) {
        taxStatus = 'mixed';
      }

      rows.push({
        month: currentMonth,
        startingPrincipal: monthStartPrincipal,
        topUpAdded: monthTopUp,
        endingPrincipal: currentPrincipal,
        totalContributedSoFar,
        grossInterest: monthGross,
        taxAmount: monthTax,
        netInterest: monthNet,
        cumulativeGross,
        cumulativeTax,
        cumulativeNet,
        endingBalance,
        taxStatus,
        endingTotalAtBank: currentPrincipal + existingBalance
      });

      monthStartPrincipal = currentPrincipal;
      monthTopUp = 0;
      monthGross = 0;
      monthTax = 0;
      monthNet = 0;
      monthTaxableDays = 0;
    }
  }

  const totalContributed = principal + totalTopUps;
  const finalMaturityValue = totalContributed + cumulativeNet;
  const finalTotalAtBank = currentPrincipal + existingBalance;
  const avgMonthlyNet = tenor > 0 ? cumulativeNet / tenor : 0;

  let effectiveNetRate = 0;
  if (tenor > 0) {
    const avgCapital = rows.length > 0
      ? rows.reduce((sum, r) => sum + (r.startingPrincipal + r.endingPrincipal) / 2, 0) / rows.length
      : principal;
    if (avgCapital > 0) {
      effectiveNetRate = (cumulativeNet / avgCapital) * (12 / tenor) * 100;
    }
  }

  return {
    params: { ...params },
    rows,
    initialTotalBankBalance,
    finalTotalAtBank,
    startsTaxable,
    taxCrossedMonth,
    totalTopUps,
    totalContributed,
    totalGross: cumulativeGross,
    totalTax: cumulativeTax,
    totalNet: cumulativeNet,
    finalMaturityValue,
    avgMonthlyNet,
    effectiveNetRate
  };
}

export function useDepositoCalc() {
  const state = reactive({ ...DEFAULTS });
  const toastVisible = ref(false);
  const toastMessage = ref('Copied to clipboard!');
  const storageStatus = ref('default'); // 'default' | 'saving' | 'saved' | 'synced'
  let toastTimer = null;
  let saveTimer = null;
  let isHydrating = false;

  const isModified = computed(() =>
    Object.keys(DEFAULTS).some((key) => state[key] !== DEFAULTS[key])
  );

  function applyStateSilently(nextState) {
    isHydrating = true;
    Object.assign(state, DEFAULTS, nextState || {});
    nextTick(() => {
      isHydrating = false;
    });
  }

  loadAppState(APP_ID).then((saved) => {
    if (saved && saved.state) {
      applyStateSilently(saved.state);
      storageStatus.value = 'saved';
    }
  });

  const unsubscribeStorage = subscribeAppState(APP_ID, (event) => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (event.type === 'updated' && event.state) {
      applyStateSilently(event.state);
      storageStatus.value = 'synced';
    } else if (event.type === 'cleared') {
      applyStateSilently(DEFAULTS);
      storageStatus.value = 'default';
    }
  });

  watch(
    state,
    () => {
      if (isHydrating) return;
      storageStatus.value = 'saving';
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        saveTimer = null;
        await saveAppState(APP_ID, state);
        storageStatus.value = isModified.value ? 'saved' : 'default';
      }, 300);
    },
    { deep: true }
  );

  function cleanupStorage() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    unsubscribeStorage();
  }

  function showToast(msg) {
    toastMessage.value = msg;
    toastVisible.value = true;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastVisible.value = false;
    }, 2600);
  }

  const simulation = computed(() => runSimulation(state));

  const taxBanner = computed(() => {
    const sim = simulation.value;
    const displayTotal = sim.finalTotalAtBank;
    const pct = Math.min(100, (displayTotal / TAX_THRESHOLD) * 100);

    if (sim.startsTaxable) {
      const exceededBy = sim.initialTotalBankBalance - TAX_THRESHOLD;
      return {
        variant: 'amber',
        title: 'Pajak PPh Final 20% Berlaku Sejak Bulan 1',
        badge: 'Kena Pajak (20%)',
        descHtml: `Total saldo awal gabungan Anda di bank ini (deposito + saldo eksisting) melebihi Rp 7.500.000 sebesar <strong>${formatIDR(exceededBy)}</strong>. Seluruh bunga yang diperoleh dikenakan pajak PPh Final 20%.`,
        totalFormatted: formatIDR(displayTotal),
        progressWidth: '100%'
      };
    }

    if (sim.taxCrossedMonth !== null) {
      const reason = sim.params.enableTopUp && sim.params.topUpAmount > 0
        ? (sim.params.isAro ? 'setoran rutin & bunga berbunga (ARO)' : 'setoran rutin')
        : 'bunga berbunga (ARO)';
      return {
        variant: 'indigo',
        title: `Melewati Batas Pajak Rp 7,5 Jt di Bulan ${sim.taxCrossedMonth}`,
        badge: `0% → 20% di Bln ${sim.taxCrossedMonth}`,
        descHtml: `Dimulai bebas pajak, lalu ${reason} mendorong saldo bank melewati Rp 7.500.000 pada <strong>Bulan ${sim.taxCrossedMonth}</strong> — PPh Final 20% berlaku setelahnya.`,
        totalFormatted: formatIDR(displayTotal),
        progressWidth: '100%'
      };
    }

    const headroom = TAX_THRESHOLD - displayTotal;
    return {
      variant: 'emerald',
      title: 'Bebas Pajak 0% Sepanjang Tenor',
      badge: 'Bebas Pajak (0%)',
      descHtml: headroom <= 0
        ? `Saldo Anda tepat di batas bebas pajak <strong>Rp 7.500.000</strong>. Menambah dana lagi di bank ini akan memicu pajak PPh Final 20%.`
        : `Hingga jatuh tempo, Anda masih memiliki ruang bebas pajak sebesar <strong>${formatIDR(headroom)}</strong> di bawah batas Rp 7.500.000.`,
      totalFormatted: formatIDR(displayTotal),
      progressWidth: pct.toFixed(1) + '%'
    };
  });

  const lpsStatus = computed(() => {
    const sim = simulation.value;
    const rate = sim.params.annualRate;
    const totalAtBank = sim.finalTotalAtBank;
    const overLimit = totalAtBank > LPS_MAX_COVERAGE;
    const overBankUmumTbp = rate > LPS_TBP_BANK_UMUM;
    const overBprTbp = rate > LPS_TBP_BPR;

    if (overBprTbp) {
      return {
        variant: 'rose',
        badge: 'Tidak Dijamin (Bunga > TBP)',
        title: `Bunga ${rate.toFixed(2)}% melebihi seluruh batas TBP LPS`,
        descHtml: `Melebihi TBP Bank Umum (<strong>${LPS_TBP_BANK_UMUM}%</strong>) maupun BPR (<strong>${LPS_TBP_BPR}%</strong>). Sesuai syarat 3T LPS, <strong>seluruh simpanan (pokok + bunga) tidak dijamin</strong>—bukan hanya kelebihannya.`,
        summaryLabel: `Tidak Dijamin (Bunga ${rate.toFixed(2)}% > TBP BPR ${LPS_TBP_BPR}%)`
      };
    }

    if (overBankUmumTbp && overLimit) {
      return {
        variant: 'amber',
        badge: 'Khusus BPR & > Rp 2M',
        title: `Bunga > TBP Bank Umum (${LPS_TBP_BANK_UMUM}%) & saldo > Rp 2M`,
        descHtml: `Pada bunga <strong>${rate.toFixed(2)}% p.a.</strong>, simpanan ini <strong>tidak dijamin di Bank Umum</strong> (TBP ${LPS_TBP_BANK_UMUM}%), hanya di BPR (TBP ${LPS_TBP_BPR}%). Total saldo (${formatIDR(totalAtBank)}) juga melebihi batas <strong>Rp 2 Miliar</strong> per nasabah per bank.`,
        summaryLabel: `Khusus BPR (≤ ${LPS_TBP_BPR}%), Melebihi Batas Rp 2M`
      };
    }

    if (overBankUmumTbp) {
      return {
        variant: 'amber',
        badge: `Khusus BPR (≤ ${LPS_TBP_BPR}%)`,
        title: `Melebihi TBP Bank Umum (${LPS_TBP_BANK_UMUM}%), masih masuk TBP BPR (${LPS_TBP_BPR}%)`,
        descHtml: `Pada bunga <strong>${rate.toFixed(2)}% p.a.</strong>, deposito di <strong>Bank Umum / Bank Digital tidak dijamin LPS</strong> (seluruh pokok + bunga). Hanya memenuhi syarat penjaminan di <strong>BPR / BPRS</strong> (TBP ${LPS_TBP_BPR}%) jika syarat 3T terpenuhi.`,
        summaryLabel: `Tidak Dijamin di Bank Umum (> ${LPS_TBP_BANK_UMUM}%); Masuk TBP BPR (≤ ${LPS_TBP_BPR}%)`
      };
    }

    if (overLimit) {
      return {
        variant: 'amber',
        badge: 'Sebagian (Maks Rp 2M)',
        title: 'Proyeksi saldo di bank melebihi batas Rp 2 Miliar LPS',
        descHtml: `Bunga (${rate.toFixed(2)}%) masuk TBP Bank Umum (${LPS_TBP_BANK_UMUM}%), namun total saldo di bank ini (<strong>${formatIDR(totalAtBank)}</strong>) melebihi batas <strong>Rp 2 Miliar</strong> per nasabah per bank (pokok + bunga digabung).`,
        summaryLabel: `Dijamin Maks Rp 2 Miliar (Kelebihan ${formatIDR(totalAtBank - LPS_MAX_COVERAGE)} tidak dijamin)`
      };
    }

    return {
      variant: 'emerald',
      badge: 'Dijamin LPS',
      title: 'Memenuhi Syarat Penjaminan LPS (Bank Umum & BPR)',
      descHtml: `Bunga (<strong>${rate.toFixed(2)}%</strong> ≤ TBP ${LPS_TBP_BANK_UMUM}%) dan total saldo di bank (<strong>${formatIDR(totalAtBank)}</strong> ≤ Rp 2 Miliar) memenuhi batas LPS, selama syarat 3T terpenuhi (tercatat di pembukuan bank & tidak merugikan bank).`,
      summaryLabel: `Dijamin LPS (≤ TBP ${LPS_TBP_BANK_UMUM}% & ≤ Rp 2M)`
    };
  });

  const metrics = computed(() => {
    const sim = simulation.value;
    const { isAro, tenor, annualRate, principal, enableTopUp } = sim.params;
    const effectiveTaxPct = sim.totalGross > 0 ? (sim.totalTax / sim.totalGross) * 100 : 0;
    const netPct = sim.totalGross > 0 ? (sim.totalNet / sim.totalGross) * 100 : 100;
    const taxPct = sim.totalGross > 0 ? (sim.totalTax / sim.totalGross) * 100 : 0;

    return {
      maturity: formatIDR(sim.finalMaturityValue),
      maturitySub: isAro ? 'Pokok berbunga (ARO) + top-up' : 'Total setoran + akumulasi bunga cair',
      totalContributed: formatIDR(sim.totalContributed),
      contributedSub: sim.totalTopUps > 0
        ? `Awal ${formatCompactIDR(principal)} + ${formatCompactIDR(sim.totalTopUps)} top-up`
        : 'Hanya modal awal (Tanpa top-up)',
      totalNet: formatIDR(sim.totalNet),
      netMonthlySub: `Rata-rata ${formatIDR(sim.avgMonthlyNet)} / bulan (${tenor} bln)`,
      totalTax: formatIDR(sim.totalTax),
      hasTax: sim.totalTax > 0,
      taxRateBadge: sim.totalTax > 0
        ? (Math.abs(effectiveTaxPct - 20) < 0.05 ? '20%' : effectiveTaxPct.toFixed(1) + '%')
        : '0%',
      taxSub: sim.totalTax > 0
        ? (sim.taxCrossedMonth ? `Mulai kena di Bulan ${sim.taxCrossedMonth} (PPh 20%)` : 'PPh Final 20% dipotong otomatis')
        : 'Bebas pajak (≤ batas Rp 7,5 Jt)',
      modeTag: isAro ? 'ARO (Bunga Berbunga)' : 'Bunga Cair Bulanan',
      effectiveRate: sim.effectiveNetRate.toFixed(2) + '% p.a.',
      effectiveNote: sim.totalTax > 0
        ? `Bunga nominal ${annualRate.toFixed(2)}% p.a. setelah pajak PPh Final`
        : `Bunga nominal ${annualRate.toFixed(2)}% p.a. (0% potongan pajak)`,
      grossTotal: `Kotor: ${formatIDR(sim.totalGross)}`,
      netPctWidth: netPct.toFixed(2) + '%',
      taxPctWidth: taxPct.toFixed(2) + '%',
      legendNetVal: `${formatIDR(sim.totalNet)} (${netPct.toFixed(1)}%)`,
      legendTaxVal: `${formatIDR(sim.totalTax)} (${taxPct.toFixed(1)}%)`,
      tableRowCount: `${tenor} Bulan`,
      tableSubtitle: enableTopUp
        ? `Termasuk setoran rutin dengan bunga pro-rata harian (${isAro ? 'ARO berbunga' : 'Non-ARO cair bulanan'})`
        : (isAro
          ? 'Bunga bersih digulung ke pokok setiap bulan (compounding)'
          : 'Pokok tetap; bunga bersih dicairkan setiap bulan')
    };
  });

  function resetDefaults() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    applyStateSilently(DEFAULTS);
    clearAppState(APP_ID);
    storageStatus.value = 'default';
    showToast('Direset ke Rp 4.000.000 pada 5,0% p.a.');
  }

  function copySummary() {
    const s = simulation.value;
    const freqMap = { weekly: 'Mingguan', biweekly: '2 Mingguan', monthly: 'Bulanan' };
    const unitMap = { days: 'Hari', weeks: 'Minggu', months: 'Bulan' };
    const topUpLabel = s.params.enableTopUp && s.params.topUpAmount > 0
      ? `${formatIDR(s.params.topUpAmount)} (${s.params.topUpFreq === 'custom' ? `Setiap ${s.params.customInterval} ${unitMap[s.params.customUnit] || s.params.customUnit}` : (freqMap[s.params.topUpFreq] || s.params.topUpFreq)})`
      : 'Tidak aktif';

    const summary = [
      'Ringkasan Simulasi Deposito (Indonesia)',
      '--------------------------------------',
      `Modal Awal        : ${formatIDR(s.params.principal)}`,
      `Saldo Eksisting   : ${formatIDR(s.params.existingBalance)}`,
      `Setoran Rutin     : ${topUpLabel}`,
      `Suku Bunga        : ${s.params.annualRate.toFixed(2)}% p.a.`,
      `Tenor             : ${s.params.tenor} bulan`,
      `Skema Bunga       : ${s.params.isAro ? 'Auto Roll-Over (ARO Berbunga)' : 'Cair Bulanan (Non-ARO)'}`,
      `Status Pajak      : ${s.taxCrossedMonth ? `Melewati Rp 7,5 Jt di Bulan ${s.taxCrossedMonth} (PPh 20%)` : (s.totalTax > 0 ? 'Kena PPh Final 20%' : 'Bebas Pajak 0% (≤ Rp 7,5 Jt)')}`,
      `Penjaminan LPS    : ${lpsStatus.value.summaryLabel}`,
      '--------------------------------------',
      `Total Setoran     : ${formatIDR(s.totalContributed)}`,
      `Total Bunga Bersih: ${formatIDR(s.totalNet)}`,
      `Total Pajak PPh   : ${formatIDR(s.totalTax)}`,
      `Saldo Akhir       : ${formatIDR(s.finalMaturityValue)}`,
      `Imbal Hasil Efektif: ${s.effectiveNetRate.toFixed(2)}% p.a.`
    ].join('\n');

    const textarea = document.createElement('textarea');
    textarea.value = summary;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      showToast('Ringkasan simulasi disalin!');
    } catch {
      showToast('Gagal menyalin ringkasan');
    }
    document.body.removeChild(textarea);
  }

  return {
    state,
    simulation,
    taxBanner,
    lpsStatus,
    metrics,
    toastVisible,
    toastMessage,
    storageStatus,
    isModified,
    cleanupStorage,
    resetDefaults,
    copySummary,
    formatIDR,
    formatCompactIDR,
    formatNumberInput,
    parseIDRInput
  };
}
