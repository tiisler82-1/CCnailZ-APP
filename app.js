/* ==========================================================================
   CC NAILZ PWA — 100% SERVERIVABA KLIENDIPOOLNE LOOGIKA
   ========================================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  let state = {
    kulud: [],
    tulud: [],
    settings: null,
    period: 'all',
    view: 'dashboard'
  };

  function fmtEur(n) {
    return (Number(n) || 0).toFixed(2).replace('.', ',') + ' €';
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, type = 'ok') {
    const box = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function updateOnlineStatus() {
    const pill = $('offline-pill');
    const txt = $('net-status-text');
    if (navigator.onLine) {
      pill.textContent = 'Offline-valmis';
      pill.classList.remove('is-offline');
      txt.textContent = '100% kohalik • IndexedDB';
    } else {
      pill.textContent = 'Lennukirežiim';
      pill.classList.add('is-offline');
      txt.textContent = 'Töötab ilma internetita';
    }
  }

  function filterByPeriod(items) {
    const now = new Date();
    const ym = now.toISOString().slice(0, 7);
    const y = String(now.getFullYear());
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYm = prevDate.toISOString().slice(0, 7);

    return items.filter((x) => {
      const d = x.date || '';
      if (state.period === 'this-month') return d.startsWith(ym);
      if (state.period === 'prev-month') return d.startsWith(prevYm);
      if (state.period === 'this-year') return d.startsWith(y);
      return true;
    });
  }

  async function loadAll() {
    const [kulud, tulud, settings] = await Promise.all([
      CCDB.getAll('kulud'),
      CCDB.getAll('tulud'),
      CCDB.getSettings()
    ]);
    state.kulud = kulud.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    state.tulud = tulud.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    state.settings = settings;

    const catSel = $('exp-category');
    catSel.innerHTML = settings.expenseCategories
      .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
      .join('');

    renderAll();
  }

  function renderAll() {
    const kList = filterByPeriod(state.kulud);
    const tList = filterByPeriod(state.tulud);

    const incGross = tList.reduce((s, x) => s + (Number(x.gross ?? x.amount) || 0), 0);
    const incVat = tList.reduce((s, x) => s + (Number(x.vat) || 0), 0);
    const expTotal = kList.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const expVat = kList.reduce((s, x) => {
      const pct = (x.businessUsePct ?? 100) / 100;
      return s + (Number(x.vat) || 0) * pct;
    }, 0);
    const profit = incGross - expTotal;
    const vatSaldo = incVat - expVat;

    $('kpi-grid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Kogutulu</div>
        <div class="kpi-value text-green">${fmtEur(incGross)}</div>
        <div class="kpi-sub">${tList.length} kannet</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Kogukulu</div>
        <div class="kpi-value text-red">${fmtEur(expTotal)}</div>
        <div class="kpi-sub">${kList.length} arvet/tšekki</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Puhastulem</div>
        <div class="kpi-value ${profit >= 0 ? 'text-green' : 'text-red'}">${fmtEur(profit)}</div>
        <div class="kpi-sub">Tulud miinus kulud</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">24% KM-saldo</div>
        <div class="kpi-value text-amber">${fmtEur(vatSaldo)}</div>
        <div class="kpi-sub">Sisend-KM: ${fmtEur(expVat)}</div>
      </div>
    `;

    renderMonthlyBars(kList, tList);
    renderKulud(kList);
    renderTulud(tList);
    renderPrintSummary(kList, tList, incGross, expTotal, vatSaldo);
  }

  function renderMonthlyBars(kList, tList) {
    const map = {};
    for (const t of tList) {
      const m = (t.date || '').slice(0, 7) || 'Määramata';
      map[m] = map[m] || { inc: 0, exp: 0 };
      map[m].inc += Number(t.gross ?? t.amount) || 0;
    }
    for (const k of kList) {
      const m = (k.date || '').slice(0, 7) || 'Määramata';
      map[m] = map[m] || { inc: 0, exp: 0 };
      map[m].exp += Number(k.total) || 0;
    }
    const months = Object.keys(map).sort().slice(-6);
    if (!months.length) {
      $('monthly-bars').innerHTML = '<div class="muted small">Andmed puuduvad valitud perioodis.</div>';
      return;
    }
    const maxV = Math.max(10, ...months.map((m) => Math.max(map[m].inc, map[m].exp)));
    $('monthly-bars').innerHTML = months.map((m) => {
      const incW = Math.round((map[m].inc / maxV) * 100);
      const expW = Math.round((map[m].exp / maxV) * 100);
      return `
        <div style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <strong>${esc(m)}</strong>
            <span class="muted">Tulu: ${fmtEur(map[m].inc)} • Kulu: ${fmtEur(map[m].exp)}</span>
          </div>
          <div style="height:7px;background:var(--card-2);border-radius:99px;overflow:hidden;margin-bottom:3px;">
            <div style="width:${incW}%;height:100%;background:var(--green);"></div>
          </div>
          <div style="height:7px;background:var(--card-2);border-radius:99px;overflow:hidden;">
            <div style="width:${expW}%;height:100%;background:var(--red);"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderKulud(list) {
    const q = ($('filter-kulu-q').value || '').toLowerCase().trim();
    const filtered = list.filter((x) =>
      !q ||
      (x.supplier || '').toLowerCase().includes(q) ||
      (x.invoiceNo || '').toLowerCase().includes(q) ||
      (x.description || '').toLowerCase().includes(q)
    );
    if (!filtered.length) {
      $('kulud-list').innerHTML = '<div class="card muted small">Kulusid ei leitud. Lisa uus kulu ülaloleva "+ Kulu" nupuga.</div>';
      return;
    }
    $('kulud-list').innerHTML = filtered.map((k) => `
      <div class="entry-item">
        <div class="entry-main">
          <div class="entry-title">${esc(k.supplier || 'Tarnija määramata')}</div>
          <div class="entry-meta">${esc(k.date)} • ${esc(k.category)} ${k.invoiceNo ? '• #' + esc(k.invoiceNo) : ''}</div>
          <div class="entry-meta">${esc(k.paymentMethod)} • ${esc(k.status)} ${k.fileId ? '• 📎 Fail' : ''}</div>
        </div>
        <div class="entry-right">
          <div class="entry-amount text-red">-${fmtEur(k.total)}</div>
          <div class="entry-actions">
            ${k.fileId ? `<button class="btn btn-outline btn-sm" type="button" onclick="viewFile('${k.fileId}')">👁️</button>` : ''}
            <button class="btn btn-outline btn-sm" type="button" onclick="editExpense('${k.id}')">✏️</button>
            <button class="btn btn-danger btn-sm" type="button" onclick="removeExpense('${k.id}')">🗑️</button>
          </div>
        </div>
      </div>
    `).join('');
  }

  function renderTulud(list) {
    const q = ($('filter-tulu-q').value || '').toLowerCase().trim();
    const filtered = list.filter((x) =>
      !q ||
      (x.service || '').toLowerCase().includes(q) ||
      (x.client || '').toLowerCase().includes(q)
    );
    if (!filtered.length) {
      $('tulud-list').innerHTML = '<div class="card muted small">Tulusid ei leitud. Lisa uus tulu "+ Tulu" nupuga.</div>';
      return;
    }
    $('tulud-list').innerHTML = filtered.map((t) => `
      <div class="entry-item">
        <div class="entry-main">
          <div class="entry-title">${esc(t.service || 'Teenus')}</div>
          <div class="entry-meta">${esc(t.date)} ${t.client ? '• ' + esc(t.client) : ''}</div>
          <div class="entry-meta">${esc(t.method)} • ${esc(t.status)}</div>
        </div>
        <div class="entry-right">
          <div class="entry-amount text-green">+${fmtEur(t.gross ?? t.amount)}</div>
          <div class="entry-actions">
            <button class="btn btn-outline btn-sm" type="button" onclick="editIncome('${t.id}')">✏️</button>
            <button class="btn btn-danger btn-sm" type="button" onclick="removeIncome('${t.id}')">🗑️</button>
          </div>
        </div>
      </div>
    `).join('');
  }

  function renderPrintSummary(kList, tList, incGross, expTotal, vatSaldo) {
    $('print-summary-body').innerHTML = `
      <p><strong>Periood:</strong> ${esc(state.period)} | <strong>Tulud:</strong> ${fmtEur(incGross)} (${tList.length} tk) | <strong>Kulud:</strong> ${fmtEur(expTotal)} (${kList.length} tk)</p>
      <p><strong>Puhastulem:</strong> ${fmtEur(incGross - expTotal)} | <strong>24% KM-saldo:</strong> ${fmtEur(vatSaldo)}</p>
    `;
  }

  // Globaalsed toimingud
  window.openExpenseModal = (preset = null) => {
    $('exp-modal-title').textContent = preset && preset.id ? 'Muuda kulu' : 'Lisa kulu';
    $('exp-id').value = preset?.id || '';
    $('exp-fileId').value = preset?.fileId || '';
    $('exp-date').value = preset?.date || new Date().toISOString().slice(0, 10);
    $('exp-invoiceNo').value = preset?.invoiceNo || '';
    $('exp-supplier').value = preset?.supplier || '';
    $('exp-category').value = preset?.category || state.settings.expenseCategories[0];
    $('exp-vatRate').value = String(preset?.vatRate ?? 24);
    $('exp-total').value = preset?.total || '';
    $('exp-bizPct').value = preset?.businessUsePct ?? 100;
    $('exp-method').value = preset?.paymentMethod || 'Kaart';
    $('exp-status').value = preset?.status || 'Makstud';
    $('exp-desc').value = preset?.description || '';
    $('exp-file-info').textContent = preset?.fileId ? '📎 Arve/tšekk on lisatud' : '';
    $('expense-modal').classList.remove('hidden');
  };

  window.openIncomeModal = (preset = null) => {
    $('inc-modal-title').textContent = preset && preset.id ? 'Muuda tulu' : 'Lisa tulu';
    $('inc-id').value = preset?.id || '';
    $('inc-date').value = preset?.date || new Date().toISOString().slice(0, 10);
    $('inc-gross').value = preset?.gross ?? preset?.amount ?? '';
    $('inc-service').value = preset?.service || '';
    $('inc-client').value = preset?.client || '';
    $('inc-vatRate').value = String(preset?.vatRate ?? 0);
    $('inc-method').value = preset?.method || 'Ettevõtluskonto / ülekanne';
    $('inc-status').value = preset?.status || 'Laekunud';
    $('income-modal').classList.remove('hidden');
  };

  window.closeModal = (id) => $(id).classList.add('hidden');

  window.triggerReceiptPick = () => $('quick-file-input').click();

  window.editExpense = (id) => {
    const item = state.kulud.find((x) => x.id === id);
    if (item) openExpenseModal(item);
  };

  window.removeExpense = async (id) => {
    if (!confirm('Kustuta see kulu?')) return;
    await CCDB.deleteItem('kulud', id);
    toast('Kulu kustutatud');
    await loadAll();
  };

  window.editIncome = (id) => {
    const item = state.tulud.find((x) => x.id === id);
    if (item) openIncomeModal(item);
  };

  window.removeIncome = async (id) => {
    if (!confirm('Kustuta see tulu?')) return;
    await CCDB.deleteItem('tulud', id);
    toast('Tulu kustutatud');
    await loadAll();
  };

  window.viewFile = async (fileId) => {
    const f = await CCDB.getFile(fileId);
    if (!f || !f.blob) {
      toast('Faili ei leitud', 'err');
      return;
    }
    const url = URL.createObjectURL(f.blob);
    window.open(url, '_blank');
  };

  window.exportBackup = async () => {
    const data = await CCDB.exportBackupJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cc-nailz-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('JSON varukoopia alla laaditud');
  };

  window.exportCSV = (kind) => {
    let csv = '';
    if (kind === 'kulud') {
      csv = CCDB.buildCSV(
        ['Kuupäev', 'Tarnija', 'Arve nr', 'Kategooria', 'Neto (€)', 'KM (€)', 'Kokku (€)', 'Makseviis', 'Staatus'],
        state.kulud.map((k) => [k.date, k.supplier, k.invoiceNo, k.category, k.net, k.vat, k.total, k.paymentMethod, k.status])
      );
    } else {
      csv = CCDB.buildCSV(
        ['Kuupäev', 'Teenus', 'Klient', 'Makseviis', 'Staatus', 'Summa (€)'],
        state.tulud.map((t) => [t.date, t.service, t.client, t.method, t.status, t.gross ?? t.amount])
      );
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cc-nailz-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    toast(`${kind} CSV eksporditud`);
  };

  function initEvents() {
    // Teema lüliti
    const savedTheme = localStorage.getItem('cc_pwa_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    $('theme-toggle').textContent = savedTheme === 'dark' ? '☀️' : '🌙';
    $('theme-toggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('cc_pwa_theme', next);
      $('theme-toggle').textContent = next === 'dark' ? '☀️' : '🌙';
    });

    // Alumine dock
    document.querySelectorAll('.dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.view;
        state.view = v;
        document.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('active', b === btn));
        ['dashboard', 'kulud', 'tulud', 'aruanne'].forEach((name) => {
          $(`view-${name}`).classList.toggle('hidden', name !== v);
        });
      });
    });

    // Perioodid
    document.querySelectorAll('#period-pills .pill').forEach((p) => {
      p.addEventListener('click', () => {
        state.period = p.dataset.period;
        document.querySelectorAll('#period-pills .pill').forEach((x) => x.classList.toggle('active', x === p));
        renderAll();
      });
    });

    // Otsingud
    $('filter-kulu-q').addEventListener('input', () => renderAll());
    $('filter-tulu-q').addEventListener('input', () => renderAll());

    // Kulu salvestamine
    $('expense-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('exp-id').value || undefined;
      const item = CCDB.normalizeExpense({
        id,
        date: $('exp-date').value,
        invoiceNo: $('exp-invoiceNo').value,
        supplier: $('exp-supplier').value,
        category: $('exp-category').value,
        vatRate: Number($('exp-vatRate').value),
        total: Number($('exp-total').value),
        businessUsePct: Number($('exp-bizPct').value),
        paymentMethod: $('exp-method').value,
        status: $('exp-status').value,
        description: $('exp-desc').value,
        fileId: $('exp-fileId').value || null
      });

      if (!id) {
        const dup = await CCDB.findDuplicateExpense(item);
        if (dup && !confirm(`Sarnane kulu (${dup.supplier}, ${dup.date}, ${fmtEur(dup.total)}) on juba olemas. Kas lisad siiski?`)) {
          return;
        }
      }

      await CCDB.putItem('kulud', item);
      closeModal('expense-modal');
      toast('Kulu salvestatud');
      await loadAll();
    });

    // Tulu salvestamine
    $('income-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('inc-id').value || undefined;
      const item = CCDB.normalizeIncome({
        id,
        date: $('inc-date').value,
        gross: Number($('inc-gross').value),
        service: $('inc-service').value,
        client: $('inc-client').value,
        vatRate: Number($('inc-vatRate').value),
        method: $('inc-method').value,
        status: $('inc-status').value
      });
      await CCDB.putItem('tulud', item);
      closeModal('income-modal');
      toast('Tulu salvestatud');
      await loadAll();
    });

    // Kaamera / PDF faili lisamine
    $('quick-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const saved = await CCDB.saveFile(file);
      e.target.value = '';
      openExpenseModal({
        fileId: saved.id,
        description: file.name.replace(/\.[^.]+$/, '')
      });
      toast('Fail salvestatud seadmesse');
    });

    // JSON import eelkontrolliga
    $('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const check = CCDB.validateBackupJSON(data);
        if (!check.valid) throw new Error(check.error);
        const ok = confirm(
          `Imporditakse: ${check.counts.kulud} kulu, ${check.counts.tulud} tulu. Kas asendada olemasolevad andmed?`
        );
        if (!ok) return;
        await CCDB.importBackupJSON(data, 'replace');
        toast('Varukoopia imporditud');
        await loadAll();
      } catch (err) {
        toast(err.message || 'Import ebaõnnestus', 'err');
      } finally {
        e.target.value = '';
      }
    });

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
  }

  // Service Worker registreerimine
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  updateOnlineStatus();
  initEvents();
  loadAll();
})();
