/* ==========================================================================
   CC NAILZ PWA — KOHALIK INDEXEDDB ANDMEKIHT (100% SERVERIVABA)
   Hoiab: kulud, tulud, files (pildid/PDF), recurring, settings
   ========================================================================== */

window.CCDB = (function () {
  const DB_NAME = 'cc_nailz_finants_db';
  const DB_VERSION = 1;
  let dbInstance = null;

  const DEFAULT_SETTINGS = {
    companyName: 'CC Nailz',
    defaultVatRate: 24,
    expenseCategories: [
      'Küünte tarvikud ja materjalid',
      'Üür ja kommunaalid',
      'Mööbel ja sisustus',
      'Seadmed ja tööriistad',
      'Hügieen ja desinfitseerimine',
      'Reklaam ja turundus',
      'Tarkvara ja side',
      'Transport ja logistika',
      'Koolitused ja areng',
      'Muu ärikulu'
    ],
    incomeGroups: [
      'Geellakk',
      'Geelküüned',
      'Maniküür ja pediküür',
      'Eemaldus ja parandus',
      'Tootemüük',
      'Muu teenus'
    ],
    serviceCatalog: [
      { id: 'srv-1', name: 'Modelleeritud geellakkimine', group: 'Geellakk', price: 20, vatRate: 0 },
      { id: 'srv-2', name: 'Geelküünte paigaldus / hooldus', group: 'Geelküüned', price: 30, vatRate: 0 },
      { id: 'srv-3', name: 'Klassikaline maniküür', group: 'Maniküür ja pediküür', price: 10, vatRate: 0 },
      { id: 'srv-4', name: 'Materjali eemaldus koos maniküüriga', group: 'Eemaldus ja parandus', price: 15, vatRate: 0 }
    ]
  };

  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('kulud')) {
          db.createObjectStore('kulud', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('tulud')) {
          db.createObjectStore('tulud', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('recurring')) {
          db.createObjectStore('recurring', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        dbInstance = req.result;
        resolve(dbInstance);
      };
      req.onerror = () => reject(req.error);
    });
  }

  function tx(storeName, mode = 'readonly') {
    return open().then((db) => db.transaction(storeName, mode).objectStore(storeName));
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAll(storeName) {
    const store = await tx(storeName, 'readonly');
    return reqToPromise(store.getAll());
  }

  async function putItem(storeName, item) {
    const store = await tx(storeName, 'readwrite');
    return reqToPromise(store.put(item));
  }

  async function deleteItem(storeName, id) {
    const store = await tx(storeName, 'readwrite');
    return reqToPromise(store.delete(id));
  }

  async function getSettings() {
    const store = await tx('settings', 'readonly');
    const row = await reqToPromise(store.get('app'));
    return row ? { ...DEFAULT_SETTINGS, ...row.value } : { ...DEFAULT_SETTINGS };
  }

  async function saveSettings(val) {
    return putItem('settings', { key: 'app', value: val });
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function genId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function normalizeExpense(raw) {
    const vatRate = raw.vatRate !== undefined ? Number(raw.vatRate) : 24;
    const total = round2(raw.total ?? (Number(raw.net || 0) + Number(raw.vat || 0)));
    let net = raw.net !== undefined && raw.net !== '' ? round2(raw.net) : null;
    let vat = raw.vat !== undefined && raw.vat !== '' ? round2(raw.vat) : null;

    if (net === null && total > 0) {
      net = round2(total / (1 + vatRate / 100));
      vat = round2(total - net);
    } else if (vat === null && net !== null) {
      vat = round2(net * (vatRate / 100));
    }

    return {
      id: raw.id || genId('kulu'),
      date: raw.date || new Date().toISOString().slice(0, 10),
      supplier: String(raw.supplier || '').trim(),
      category: String(raw.category || 'Muu ärikulu').trim(),
      description: String(raw.description || '').trim(),
      invoiceNo: String(raw.invoiceNo || '').trim(),
      vatRate,
      net: net || 0,
      vat: vat || 0,
      total: total || round2((net || 0) + (vat || 0)),
      paymentMethod: raw.paymentMethod || 'Kaart',
      status: raw.status || 'Makstud',
      businessUsePct: raw.businessUsePct !== undefined ? Number(raw.businessUsePct) : 100,
      notes: String(raw.notes || '').trim(),
      fileId: raw.fileId || null,
      fileUrl: raw.fileUrl || '',
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function normalizeIncome(raw) {
    const vatRate = raw.vatRate !== undefined ? Number(raw.vatRate) : 0;
    const gross = round2(raw.gross ?? raw.amount ?? 0);
    let net = raw.net !== undefined && raw.net !== '' ? round2(raw.net) : null;
    let vat = raw.vat !== undefined && raw.vat !== '' ? round2(raw.vat) : null;

    if (net === null) {
      net = round2(gross / (1 + vatRate / 100));
      vat = round2(gross - net);
    }

    return {
      id: raw.id || genId('tulu'),
      date: raw.date || new Date().toISOString().slice(0, 10),
      service: String(raw.service || '').trim(),
      client: String(raw.client || '').trim(),
      category: String(raw.category || 'Geellakk').trim(),
      method: raw.method || 'Ettevõtluskonto / ülekanne',
      status: raw.status || 'Laekunud',
      invoiceNo: String(raw.invoiceNo || '').trim(),
      vatRate,
      net: net || 0,
      vat: vat || 0,
      gross,
      amount: gross,
      notes: String(raw.notes || '').trim(),
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  async function findDuplicateExpense(candidate, excludeId = null) {
    const all = await getAll('kulud');
    const sup = (candidate.supplier || '').toLowerCase().trim();
    const inv = (candidate.invoiceNo || '').toLowerCase().trim();
    const date = candidate.date || '';
    const total = round2(candidate.total);

    return all.find((x) => {
      if (excludeId && x.id === excludeId) return false;
      const xSup = (x.supplier || '').toLowerCase().trim();
      const xInv = (x.invoiceNo || '').toLowerCase().trim();
      if (inv && xInv && inv === xInv && sup === xSup) return true;
      if (date && x.date === date && sup === xSup && Math.abs(round2(x.total) - total) < 0.02) return true;
      return false;
    }) || null;
  }

  // Pildi mõistlik kokkusurumine enne IndexedDB-sse salvestamist (max 1400px, JPEG 0.78)
  function compressImage(file) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => resolve(blob || file),
          'image/jpeg',
          0.78
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  }

  async function saveFile(file) {
    if (!file) return null;
    const isImage = file.type.startsWith('image/');
    const storedBlob = isImage ? await compressImage(file) : file;
    const id = genId('file');
    const record = {
      id,
      name: file.name || `arve_${Date.now()}.${isImage ? 'jpg' : 'pdf'}`,
      type: isImage ? 'image/jpeg' : (file.type || 'application/pdf'),
      size: storedBlob.size,
      blob: storedBlob,
      createdAt: new Date().toISOString()
    };
    await putItem('files', record);
    return record;
  }

  async function getFile(id) {
    if (!id) return null;
    const store = await tx('files', 'readonly');
    return reqToPromise(store.get(id));
  }

  async function exportBackupJSON() {
    const [kulud, tulud, recurring, settings] = await Promise.all([
      getAll('kulud'),
      getAll('tulud'),
      getAll('recurring'),
      getSettings()
    ]);
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      source: 'cc-nailz-pwa',
      kulud,
      tulud,
      recurring,
      settings
    };
  }

  function validateBackupJSON(data) {
    if (!data || typeof data !== 'object') {
      return { valid: false, error: 'Vigane JSON-fail.' };
    }
    const kulud = Array.isArray(data.kulud) ? data.kulud : [];
    const tulud = Array.isArray(data.tulud) ? data.tulud : [];
    const recurring = Array.isArray(data.recurring) ? data.recurring : [];
    return {
      valid: true,
      counts: { kulud: kulud.length, tulud: tulud.length, recurring: recurring.length }
    };
  }

  async function importBackupJSON(data, mode = 'replace') {
    const check = validateBackupJSON(data);
    if (!check.valid) throw new Error(check.error);

    if (mode === 'replace') {
      const db = await open();
      for (const s of ['kulud', 'tulud', 'recurring']) {
        await reqToPromise(db.transaction(s, 'readwrite').objectStore(s).clear());
      }
    }

    for (const k of (data.kulud || [])) {
      await putItem('kulud', normalizeExpense(k));
    }
    for (const t of (data.tulud || [])) {
      await putItem('tulud', normalizeIncome(t));
    }
    for (const r of (data.recurring || [])) {
      await putItem('recurring', r);
    }
    if (data.settings) {
      await saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    }
    return check.counts;
  }

  function csvEscape(val) {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function buildCSV(headers, rows) {
    const lines = [
      headers.map(csvEscape).join(';'),
      ...rows.map((r) => r.map(csvEscape).join(';'))
    ];
    return '\uFEFF' + lines.join('\r\n');
  }

  return {
    open,
    getAll,
    putItem,
    deleteItem,
    getSettings,
    saveSettings,
    normalizeExpense,
    normalizeIncome,
    findDuplicateExpense,
    saveFile,
    getFile,
    exportBackupJSON,
    validateBackupJSON,
    importBackupJSON,
    buildCSV,
    round2
  };
})();
