import { useTheme } from './useTheme.js?v=20261202';
import {
  useDepositoCalc,
  PRINCIPAL_PRESETS,
  EXISTING_PRESETS,
  TENOR_PRESETS,
  TOPUP_PRESETS
} from './useDepositoCalc.js?v=20261202l';

const { createApp, ref, computed, onMounted, onBeforeUnmount } = window.Vue;

createApp({
  setup() {
    const { isDark, toggleTheme } = useTheme();
    const calc = useDepositoCalc();
    const {
      state,
      simulation,
      formatIDR,
      formatCompactIDR,
      formatNumberInput,
      parseIDRInput
    } = calc;

    const lpsDrawerOpen = ref(false);
    function openLpsDrawer() {
      lpsDrawerOpen.value = true;
    }
    function closeLpsDrawer() {
      lpsDrawerOpen.value = false;
    }
    const taxDrawerOpen = ref(false);
    function openTaxDrawer() {
      taxDrawerOpen.value = true;
    }
    function closeTaxDrawer() {
      taxDrawerOpen.value = false;
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        if (lpsDrawerOpen.value) closeLpsDrawer();
        if (taxDrawerOpen.value) closeTaxDrawer();
      }
    }

    // Formatted input handlers
    function onPrincipalInput(e) {
      state.principal = parseIDRInput(e.target.value);
    }
    function onPrincipalBlur() {
      if (state.principal < 100000) state.principal = 100000;
    }
    function onExistingInput(e) {
      state.existingBalance = parseIDRInput(e.target.value);
    }
    function onRateInput(e) {
      let val = parseFloat(e.target.value);
      if (isNaN(val)) return;
      if (val > 12) val = 12;
      if (val < 0.1) val = 0.1;
      state.annualRate = val;
    }
    function onRateBlur() {
      if (isNaN(state.annualRate) || state.annualRate < 0.5) state.annualRate = 0.5;
      if (state.annualRate > 12) state.annualRate = 12;
      state.annualRate = Math.round(state.annualRate * 100) / 100;
    }
    function onTenorInput(e) {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val) || val < 1) return;
      if (val > 60) val = 60;
      state.tenor = val;
    }
    function onTenorBlur() {
      if (!state.tenor || state.tenor < 1) state.tenor = 1;
      if (state.tenor > 60) state.tenor = 60;
    }
    function onTopUpInput(e) {
      state.topUpAmount = parseIDRInput(e.target.value);
    }
    function onCustomIntervalInput(e) {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val) || val < 1) return;
      if (val > 365) val = 365;
      state.customInterval = val;
    }
    function onCustomIntervalBlur() {
      if (!state.customInterval || state.customInterval < 1) state.customInterval = 1;
    }

    // Responsive SVG Chart Geometry & Tooltip
    const chartWrapperRef = ref(null);
    const chartWidth = ref(600);
    const chartHeight = ref(250);
    const hoveredBar = ref(null);

    const chartData = computed(() => {
      const sim = simulation.value;
      const width = chartWidth.value || 600;
      const height = chartHeight.value || 250;
      const pad = { top: 24, right: 14, bottom: 28, left: 62 };
      const chartW = Math.max(100, width - pad.left - pad.right);
      const chartH = Math.max(80, height - pad.top - pad.bottom);

      const rows = sim.rows;
      const maxBalance = Math.max(1, ...rows.map(r => r.endingBalance));
      const maxVal = maxBalance * 1.12;

      const gridColor = isDark.value ? 'rgba(242, 242, 236, 0.08)' : '#f1f5f9';
      const axisTextColor = isDark.value ? '#8E93A1' : '#64748b';

      const ticks = [];
      for (let i = 0; i <= 4; i++) {
        const val = (maxVal / 4) * i;
        const y = pad.top + chartH - (val / maxVal) * chartH;
        ticks.push({ y, label: formatCompactIDR(val) });
      }

      const count = rows.length || 1;
      const slotW = chartW / count;
      const barW = Math.max(4, Math.min(34, slotW * 0.66));
      const maxLabels = Math.max(4, Math.floor(chartW / 44));
      const labelStep = Math.max(1, Math.ceil(count / maxLabels));

      let taxMarker = null;
      const bars = rows.map((row, idx) => {
        const centerX = pad.left + idx * slotW + slotW / 2;
        const x = centerX - barW / 2;
        const principalH = Math.max(0, (row.totalContributedSoFar / maxVal) * chartH);
        const netIntH = Math.max(1.5, (row.cumulativeNet / maxVal) * chartH);
        const yPrincipal = pad.top + chartH - principalH;
        const yNetInt = yPrincipal - netIntH;

        if (sim.taxCrossedMonth === row.month) {
          taxMarker = {
            x: centerX,
            y1: pad.top - 4,
            y2: pad.top + chartH,
            labelX: Math.min(width - 54, Math.max(pad.left + 44, centerX)),
            labelY: pad.top - 9,
            text: `▲ Pajak 20% (Bln ${row.month})`
          };
        }

        const showXLabel = idx === 0 || idx === count - 1 || (idx + 1) % labelStep === 0;

        return {
          row,
          slotX: pad.left + idx * slotW,
          slotW,
          x,
          barW,
          centerX,
          yPrincipal,
          principalH,
          principalRx: netIntH > 1 ? 2 : 4,
          yNetInt,
          netIntH,
          showXLabel,
          xLabelY: pad.top + chartH + 18
        };
      });

      return {
        width,
        height,
        pad,
        chartW,
        chartH,
        gridColor,
        axisTextColor,
        ticks,
        bars,
        taxMarker
      };
    });

    const tooltipStyle = computed(() => {
      if (!hoveredBar.value) return {};
      const tipW = 260;
      const width = chartData.value.width;
      let leftPos = hoveredBar.value.centerX - tipW / 2;
      if (leftPos < 8) leftPos = 8;
      if (leftPos + tipW > width - 8) leftPos = width - tipW - 8;
      const topPos = Math.max(4, hoveredBar.value.yNetInt - 115);
      return {
        left: leftPos + 'px',
        top: topPos + 'px'
      };
    });

    function showBarTip(bar) {
      hoveredBar.value = bar;
    }
    function hideBarTip() {
      hoveredBar.value = null;
    }

    let resizeObserver = null;
    function updateChartSize() {
      if (!chartWrapperRef.value) return;
      chartWidth.value = chartWrapperRef.value.clientWidth || 600;
      chartHeight.value = chartWrapperRef.value.clientHeight || 250;
    }
    function onDocTouchStart(e) {
      if (chartWrapperRef.value && !chartWrapperRef.value.contains(e.target)) {
        hoveredBar.value = null;
      }
    }

    let revealObserver = null;
    onMounted(() => {
      updateChartSize();
      if (typeof ResizeObserver !== 'undefined' && chartWrapperRef.value) {
        resizeObserver = new ResizeObserver(updateChartSize);
        resizeObserver.observe(chartWrapperRef.value);
      } else {
        window.addEventListener('resize', updateChartSize);
      }
      document.addEventListener('touchstart', onDocTouchStart);
      document.addEventListener('keydown', onKeyDown);

      // Card reveal-on-scroll animation (matching index.html)
      const reveals = document.querySelectorAll('.reveal');
      reveals.forEach((el, i) => {
        el.style.transitionDelay = (i % 8) * 45 + 'ms';
      });
      const revealVisible = () => {
        const vh = window.innerHeight || document.documentElement.clientHeight;
        reveals.forEach((el) => {
          if (el.getAttribute('data-revealed') === 'true') return;
          const rect = el.getBoundingClientRect();
          if (rect.top < vh * 0.98 && rect.bottom > 0) {
            el.setAttribute('data-revealed', 'true');
            if (revealObserver) revealObserver.unobserve(el);
          }
        });
      };
      if (typeof IntersectionObserver !== 'undefined') {
        revealObserver = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.setAttribute('data-revealed', 'true');
              revealObserver.unobserve(entry.target);
            }
          });
        }, { threshold: 0.05 });
        reveals.forEach((el) => revealObserver.observe(el));
        revealVisible();
        setTimeout(revealVisible, 50);
      } else {
        reveals.forEach((el) => el.setAttribute('data-revealed', 'true'));
      }
    });

    onBeforeUnmount(() => {
      if (resizeObserver) resizeObserver.disconnect();
      if (revealObserver) revealObserver.disconnect();
      window.removeEventListener('resize', updateChartSize);
      document.removeEventListener('touchstart', onDocTouchStart);
      document.removeEventListener('keydown', onKeyDown);
      calc.cleanupStorage();
    });

    return {
      isDark,
      toggleTheme,
      lpsDrawerOpen,
      openLpsDrawer,
      closeLpsDrawer,
      taxDrawerOpen,
      openTaxDrawer,
      closeTaxDrawer,
      ...calc,
      PRINCIPAL_PRESETS,
      EXISTING_PRESETS,
      TENOR_PRESETS,
      TOPUP_PRESETS,
      onPrincipalInput,
      onPrincipalBlur,
      onExistingInput,
      onRateInput,
      onRateBlur,
      onTenorInput,
      onTenorBlur,
      onTopUpInput,
      onCustomIntervalInput,
      onCustomIntervalBlur,
      chartWrapperRef,
      chartData,
      hoveredBar,
      tooltipStyle,
      showBarTip,
      hideBarTip,
      formatIDR,
      formatNumberInput
    };
  }
}).mount('#app');
