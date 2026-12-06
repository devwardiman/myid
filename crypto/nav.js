(function () {
  const CRYPTO_ERAS = [
    {
      id: 'analog',
      label: '1. Kertas & Mesin Tik',
      tag: 'Era Analog',
      modules: [
        {
          id: '00',
          title: 'Steganografi',
          subtitle: 'Pesan Tersembunyi (499 SM & LSB)',
          href: 'steganography-simulator.html',
        },
        {
          id: '01',
          title: 'Caesar Cipher',
          subtitle: 'Pergeseran Tunggal mod 26',
          href: 'caesar-cipher-simulator.html',
        },
        {
          id: '02',
          title: 'Vigenère Cipher',
          subtitle: 'Kata Kunci & Tabula Recta',
          href: 'vigenere-cipher-simulator.html',
        },
        {
          id: '03',
          title: 'Mesin Enigma',
          subtitle: '3 Rotor, Reflector & Plugboard',
          href: 'enigma-machine-simulator.html',
        },
      ],
    },
    {
      id: 'digital',
      label: '2. Komputer',
      tag: 'Era Digital',
      modules: [
        {
          id: '04',
          title: 'XOR & One-Time Pad',
          subtitle: 'Enkripsi Level Bit (⊕)',
          href: 'xor-otp-simulator.html',
        },
        {
          id: '05',
          title: 'Hashing (SHA-256)',
          subtitle: 'Fungsi Satu Arah & Avalanche',
          href: 'sha256-hash-simulator.html',
        },
        {
          id: '06',
          title: 'AES-256-GCM (AEAD)',
          subtitle: 'Enkripsi Simetris & Hybrid PQC',
          href: 'aes-gcm-simulator.html',
        },
        {
          id: '07',
          title: 'Diffie-Hellman',
          subtitle: 'Pertukaran Kunci Publik (g^x mod p)',
          href: 'diffie-hellman-simulator.html',
        },
        {
          id: '08',
          title: 'RSA & Tanda Tangan Digital',
          subtitle: 'Sign (Private) & Verify (Public)',
          href: 'rsa-signature-simulator.html',
        },
      ],
    },
    {
      id: 'quantum',
      label: '3. Kuantum',
      tag: 'Era Superposisi · PQC',
      modules: [
        {
          id: '09',
          title: 'ML-KEM (Lattice / LWE)',
          subtitle: 'NIST FIPS 203 · Tahan Shor',
          href: 'ml-kem-simulator.html',
        },
        {
          id: '10',
          title: 'PQ/T Hybrid Key Exchange',
          subtitle: 'X25519 + ML-KEM + AES-256-GCM',
          href: 'hybrid-pqc-simulator.html',
        },
      ],
    },
  ];

  const ALL_MODULES = CRYPTO_ERAS.flatMap((era) =>
    era.modules.map((m) => ({ ...m, eraId: era.id, eraLabel: era.label }))
  );

  const currentFile = window.location.pathname.split('/').pop() || '';
  const currentIndex = ALL_MODULES.findIndex((m) => m.href === currentFile);
  const current = currentIndex !== -1 ? ALL_MODULES[currentIndex] : null;
  const prev = currentIndex > 0 ? ALL_MODULES[currentIndex - 1] : null;
  const next = currentIndex !== -1 && currentIndex < ALL_MODULES.length - 1 ? ALL_MODULES[currentIndex + 1] : null;

  // 1. Top Bar: Beranda + 3 Era Dropdowns + Quick Prev/Next
  const topEl = document.getElementById('crypto-top-nav');
  if (topEl) {
    const eraDropdowns = CRYPTO_ERAS.map((era) => {
      const isCurrentEra = current && current.eraId === era.id;
      const btnCls = isCurrentEra
        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
        : 'border-white/10 bg-brand-panel hover:border-white/25 text-brand-tx';

      const itemsHtml = era.modules.length > 0
        ? era.modules.map((m) => {
            const active = current && m.href === current.href;
            return `<a href="${m.href}" class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition-colors ${
              active
                ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                : 'hover:bg-white/5 text-brand-tx border border-transparent'
            }">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="font-mono text-xs px-1.5 py-0.5 rounded ${active ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-white/10 text-brand-mut'}">${m.id}</span>
                <div class="min-w-0">
                  <div class="text-xs font-semibold truncate">${m.title}</div>
                  <div class="text-[11px] text-brand-mut truncate">${m.subtitle}</div>
                </div>
              </div>
              ${active ? '<span class="text-[10px] font-mono text-emerald-300 shrink-0">Aktif</span>' : ''}
            </a>`;
          }).join('')
        : (era.upcoming || []).map((u) => `
            <div class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-brand-mut">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-brand-mut">${u.id}</span>
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-brand-tx/80 truncate">${u.title}</div>
                  <div class="text-[11px] text-brand-mut truncate">${u.subtitle}</div>
                </div>
              </div>
              <span class="text-[10px] font-mono shrink-0">⏳</span>
            </div>
          `).join('');

      return `
        <div class="relative" data-era-wrap>
          <button
            type="button"
            data-era-btn="${era.id}"
            class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${btnCls}"
          >
            <span>${era.label}</span>
            <svg class="w-3.5 h-3.5 opacity-70" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
          </button>

          <div
            data-era-menu="${era.id}"
            class="hidden absolute left-0 mt-2 w-72 rounded-2xl bg-brand-panel border border-white/15 shadow-2xl p-2 space-y-1 z-40"
          >
            <div class="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-brand-mut">
              ${era.tag}
            </div>
            ${itemsHtml}
          </div>
        </div>
      `;
    }).join('');

    const prevBtn = prev
      ? `<a href="${prev.href}" title="Sebelumnya: ${prev.id} · ${prev.title}" class="w-8 h-8 rounded-lg border border-white/10 bg-brand-panel hover:border-emerald-400/50 text-brand-mut hover:text-emerald-300 flex items-center justify-center font-mono text-xs transition-colors">←</a>`
      : `<span class="w-8 h-8 rounded-lg border border-white/5 bg-brand-panel/40 text-brand-mut/30 flex items-center justify-center font-mono text-xs cursor-not-allowed">←</span>`;

    const nextBtn = next
      ? `<a href="${next.href}" title="Berikutnya: ${next.id} · ${next.title}" class="w-8 h-8 rounded-lg border border-emerald-500/30 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 flex items-center justify-center font-mono text-xs transition-colors">→</a>`
      : `<span class="w-8 h-8 rounded-lg border border-white/5 bg-brand-panel/40 text-brand-mut/30 flex items-center justify-center font-mono text-xs cursor-not-allowed">→</span>`;

    topEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <a href="../index.html" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-brand-panel2 text-brand-mut hover:text-brand-acc text-xs font-mono whitespace-nowrap transition-colors">
            <span>←</span>
            <span>Beranda</span>
          </a>
          <span class="text-white/15 select-none hidden sm:inline">|</span>
          ${eraDropdowns}
        </div>

        <div class="flex items-center gap-1.5">
          ${prevBtn}
          ${nextBtn}
        </div>
      </div>
    `;

    document.addEventListener('click', (e) => {
      const liveTopEl = document.getElementById('crypto-top-nav');
      if (!liveTopEl) return;
      const btn = e.target.closest('[data-era-btn]');
      const menus = liveTopEl.querySelectorAll('[data-era-menu]');
      if (btn && liveTopEl.contains(btn)) {
        e.stopPropagation();
        const targetId = btn.getAttribute('data-era-btn');
        menus.forEach((menu) => {
          if (menu.getAttribute('data-era-menu') === targetId) {
            menu.classList.toggle('hidden');
          } else {
            menu.classList.add('hidden');
          }
        });
        return;
      }
      if (!e.target.closest('[data-era-menu]')) {
        menus.forEach((menu) => menu.classList.add('hidden'));
      }
    });
  }

  // 2. Bottom Prev / Next Navigation
  const bottomEl = document.getElementById('crypto-bottom-nav');
  if (bottomEl && currentIndex !== -1) {
    const prevHtml = prev
      ? `<a href="${prev.href}" class="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-brand-panel border border-white/10 hover:border-emerald-400/50 transition-colors">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-brand-panel2 border border-white/10 flex items-center justify-center font-mono text-brand-mut group-hover:text-emerald-300 shrink-0">←</span>
            <div class="min-w-0">
              <div class="text-[11px] font-mono uppercase tracking-wider text-brand-mut">Sebelumnya</div>
              <div class="text-sm font-semibold text-brand-tx group-hover:text-emerald-300 truncate">${prev.id} · ${prev.title}</div>
              <div class="text-xs text-brand-mut truncate">${prev.subtitle}</div>
            </div>
          </div>
        </a>`
      : `<a href="../index.html" class="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-brand-panel border border-white/10 hover:border-white/25 transition-colors">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-brand-panel2 border border-white/10 flex items-center justify-center font-mono text-brand-mut group-hover:text-brand-acc shrink-0">←</span>
            <div class="min-w-0">
              <div class="text-[11px] font-mono uppercase tracking-wider text-brand-mut">Kembali</div>
              <div class="text-sm font-semibold text-brand-tx group-hover:text-brand-acc truncate">Halaman Utama</div>
              <div class="text-xs text-brand-mut truncate">devwardiman.my.id</div>
            </div>
          </div>
        </a>`;

    const nextHtml = next
      ? `<a href="${next.href}" class="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/25 hover:border-emerald-400/60 transition-colors text-right">
          <div class="min-w-0 flex-1">
            <div class="text-[11px] font-mono uppercase tracking-wider text-emerald-300">Materi Berikutnya</div>
            <div class="text-sm font-semibold text-brand-tx group-hover:text-emerald-300 truncate">${next.id} · ${next.title}</div>
            <div class="text-xs text-brand-mut truncate">${next.subtitle}</div>
          </div>
          <span class="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center font-mono text-emerald-300 shrink-0">→</span>
        </a>`
      : `<a href="../index.html" class="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/25 hover:border-emerald-400/60 transition-colors text-right">
          <div class="min-w-0 flex-1">
            <div class="text-[11px] font-mono uppercase tracking-wider text-emerald-300">Kurikulum Selesai ✓</div>
            <div class="text-sm font-semibold text-brand-tx group-hover:text-emerald-300 truncate">Kembali ke Halaman Utama</div>
            <div class="text-xs text-brand-mut truncate">Semua 10 modul (Analog → Digital → Kuantum) selesai</div>
          </div>
          <span class="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center font-mono text-emerald-300 shrink-0">✓</span>
        </a>`;

    bottomEl.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/10">
        ${prevHtml}
        ${nextHtml}
      </div>
    `;
  }
})();
