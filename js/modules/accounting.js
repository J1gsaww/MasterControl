/* ============================================================
   ACCOUNTING MODULE  —  personal income / expense ledger

   Phase 1: module shell + sub-navigation + Category Setting + the ledger
   table. No charts (phase 3), no subscriptions (phase 2) yet.

   Data lives in four Store keys, separate so each maps cleanly to Firestore
   later — entries become a subcollection that grows; the rest stay small:
     mod_accounting_entries        the ledger (grows without bound)
     mod_accounting_categories     { income:[...], expense:[...] }  (small)
     mod_accounting_subscriptions  phase 2 (declared now, unused)
     mod_accounting_meta           phase 2 (unread notice state)

   An entry:
     { id, date:"YYYY-MM-DD", type:"income"|"expense",
       category, amount:Number, detail,
       source:"manual"|"subscription", subId:null }
   source/subId let phase 2 find and remove auto-posted rows if a sub is
   cancelled — kept in the shape from day one so the schema never changes.
   ============================================================ */
(function(){
  const ID = 'accounting';
  const K_ENTRIES = 'mod_accounting_entries';
  const K_CATS    = 'mod_accounting_categories';
  const K_SUBS    = 'mod_accounting_subscriptions';
  const K_META    = 'mod_accounting_meta';

  const DEFAULT_CATS = {
    income:  ['เงินเดือน', 'เงินปันผล', 'ธุรกิจเสริม', 'รายได้เสริม', 'อื่น ๆ'],
    expense: ['ค่าเช่า', 'ค่าอาหาร', 'ค่าของใช้', 'ค่าสาธารณูปโภค', 'ค่าบันเทิง', 'ครอบครัว', 'Subscription', 'อื่น ๆ']
  };
  // A spread of pleasant defaults; new categories cycle through these.
  const PALETTE = ['#4A90A4','#E8A87C','#6B8F71','#C38D9E','#E27D60','#85929E','#F6B93B','#78A5A3','#D98880','#82B1CE'];

  let entries = [];
  let cats = { income: [], expense: [] };
  let subs = [];          // subscriptions
  let subNotices = [];    // {id, subId, topic, period, amount, at} — auto-post notices for the inbox
  let subPage = 'accounting';   // accounting | subscription | summary | category

  // Summary view controls: month picker (4 monthly charts) and year picker
  // (the whole-year line+bar), independent of each other.
  let sumMonth = '';   // "YYYY-MM"; set on first Summary render
  let sumYear = '';    // "YYYY"

  // Draft state for the ledger add/edit modal.
  let editingId = null;

  // Ledger filters. All active filters combine with AND. amountOp drives how
  // amountA / amountB are read: gt/lt/eq use A only, between uses both.
  const emptyFilter = ()=> ({ dateFrom:'', dateTo:'', type:'', category:'', amountOp:'', amountA:'', amountB:'' });
  let filter = emptyFilter();

  /* ---------------- helpers ---------------- */
  function uid(){ return 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
  function esc(s){ return window.escapeHtml(String(s == null ? '' : s)); }
  function T(k){ return window.moduleI18n(ID)(k); }
  function fmtAmount(n){
    return (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function catColor(type, name){
    const c = (cats[type] || []).find(x=> x.name === name);
    return c ? c.color : '#85929E';
  }
  function catNames(type){ return (cats[type] || []).map(c=> c.name); }

  /* ---------------- persistence ---------------- */
  async function loadAll(){
    entries = await window.Store.list(K_ENTRIES);
    subs = await window.Store.list(K_SUBS);
    const meta = await window.Store.get(K_META);
    subNotices = (meta && Array.isArray(meta.subNotices)) ? meta.subNotices : [];
    const saved = await window.Store.get(K_CATS);
    if(saved && saved.income && saved.expense){
      cats = saved;
    }else{
      // First run: seed the defaults, each with a colour.
      cats = {
        income:  DEFAULT_CATS.income.map((name,i)=> ({ name, color: PALETTE[i % PALETTE.length] })),
        expense: DEFAULT_CATS.expense.map((name,i)=> ({ name, color: PALETTE[(i+3) % PALETTE.length] }))
      };
      await window.Store.set(K_CATS, cats);
    }
  }
  async function saveEntries(){ await window.Store.set(K_ENTRIES, entries); }
  async function saveCats(){ await window.Store.set(K_CATS, cats); }
  async function saveSubs(){ await window.Store.set(K_SUBS, subs); }
  async function saveMeta(){ await window.Store.set(K_META, { subNotices }); }

  /* ---------------- period helpers ----------------
     A "period" is a month, "YYYY-MM". Subscriptions post once per period; the
     open-date varies but a given month happens once, so dedup is by period, not
     by calendar date. */
  function periodOf(iso){ return iso.slice(0, 7); }          // "2026-07-08" -> "2026-07"
  function currentPeriod(){ return window.localIso().slice(0, 7); }
  function nextPeriod(p){
    let [y,m] = p.split('-').map(Number);
    m += 1; if(m > 12){ m = 1; y += 1; }
    return y + '-' + String(m).padStart(2,'0');
  }
  function periodLE(a, b){ return a <= b; }                  // string compare works for YYYY-MM
  // The billing date within a period, clamped to the last day of short months
  // (a "31st" sub bills on Feb 28/29).
  function billingDate(period, day){
    const [y,m] = period.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();             // day 0 of next month = last of this
    const d = Math.min(day, lastDay);
    return period + '-' + String(d).padStart(2,'0');
  }
  function monthLabelOf(period){
    const [y,m] = period.split('-').map(Number);
    return window.monthName(m) + ' ' + y;
  }

  /* Post every missed period for every subscription, from the period after its
     lastPostedPeriod up to and including the current period — but never before
     its Effective period or after its End period. Each posting adds one expense
     entry (source:"subscription") and one notice for the inbox. Returns the
     number of new postings so the caller can refresh the badge. */
  async function runSubscriptionPosting(){
    const now = currentPeriod();
    let posted = 0;

    subs.forEach(sub=>{
      const startP = periodOf(sub.effective);
      const endP = sub.end ? periodOf(sub.end) : null;
      // Where to resume: the period after the last one posted, or the effective
      // period if nothing has posted yet.
      let p = sub.lastPostedPeriod ? nextPeriod(sub.lastPostedPeriod) : startP;
      // Don't post before the sub even starts.
      if(p < startP) p = startP;

      while(periodLE(p, now)){
        if(endP && p > endP) break;             // past the installment's end
        const date = billingDate(p, sub.billingDay);
        entries.push({
          id: uid(), date, type: 'expense',
          category: sub.category, amount: sub.amount,
          detail: sub.topic, source: 'subscription', subId: sub.id
        });
        subNotices.push({
          id: uid(), subId: sub.id, topic: sub.topic,
          period: p, amount: sub.amount, at: Date.now()
        });
        sub.lastPostedPeriod = p;
        posted++;
        p = nextPeriod(p);
      }
    });

    if(posted){
      await saveEntries();
      await saveSubs();
      await saveMeta();
    }
    return posted;
  }

  // Called at boot and after any subscription change: post what's due, then
  // refresh the sidebar badge (notices feed the notification provider).
  async function syncSubscriptions(){
    const posted = await runSubscriptionPosting();
    if(posted && typeof window.renderSidebar === 'function') window.renderSidebar();
    return posted;
  }

  /* ---------------- module registration ---------------- */
  window.registerModule({
    id: ID,
    navLabel: { th: 'บัญชีรายรับรายจ่าย', en: 'Accounting' },
    pageId: 'page-accounting',

    async onInit(){
      await loadAll();
      await syncSubscriptions();     // post any periods due since last open
      registerAccountingNotifications();
    },

    mount(container){
      container.innerHTML = `
        <div class="topbar">
          <h1 data-acc="title">Accounting</h1>
          <div class="crumb" data-acc="crumb"></div>
        </div>
        <div class="content">
          <div class="acc-subnav" id="accSubnav"></div>
          <div id="accBody"></div>
        </div>`;
      // Sub-navigation clicks
      container.querySelector('#accSubnav').addEventListener('click', (e)=>{
        const btn = e.target.closest('[data-subpage]');
        if(!btn) return;
        subPage = btn.dataset.subpage;
        this.render();
      });
    },

    render(){
      const head = document.querySelector('[data-acc="title"]');
      const crumb = document.querySelector('[data-acc="crumb"]');
      if(head) head.textContent = T('title');
      if(crumb) crumb.textContent = T('crumb');

      const nav = document.getElementById('accSubnav');
      if(nav){
        const tabs = [
          ['summary', T('tab.summary')],
          ['accounting', T('tab.accounting')],
          ['subscription', T('tab.subscription')],
          ['category', T('tab.category')]
        ];
        nav.innerHTML = tabs.map(([id,label])=>
          `<button type="button" class="acc-subnav-btn ${id===subPage?'active':''}" data-subpage="${id}">${esc(label)}</button>`
        ).join('');
      }
      const body = document.getElementById('accBody');
      if(!body) return;
      if(subPage === 'category') renderCategoryPage(body);
      else if(subPage === 'accounting') renderLedgerPage(body);
      else if(subPage === 'subscription') renderSubscriptionPage(body);
      else if(subPage === 'summary') renderSummaryPage(body);
      else renderPlaceholder(body, subPage);
    },

    backup: {
      export(){ return { entries, cats, subs, subNotices }; },
      import(data){
        entries = (data && Array.isArray(data.entries)) ? data.entries : [];
        cats = (data && data.cats && data.cats.income) ? data.cats : { income:[], expense:[] };
        subs = (data && Array.isArray(data.subs)) ? data.subs : [];
        subNotices = (data && Array.isArray(data.subNotices)) ? data.subNotices : [];
        window.Store.set(K_ENTRIES, entries);
        window.Store.set(K_CATS, cats);
        window.Store.set(K_SUBS, subs);
        window.Store.set(K_META, { subNotices });
      }
    },

    // The Account box on the Interface page. Base App renders whatever a module
    // puts here; remove this module and the box is simply gone.
    dataTools: {
      render(){
        return `
          <div class="settings-section">
            <div class="settings-section-head">
              <h3 class="setting-title">${esc(T('io.exportTitle'))}</h3>
              <p class="setting-desc">${esc(T('io.desc'))}</p>
            </div>
            <div class="if-row">
              <button class="btn btn-primary" id="accExportCsv">${esc(T('io.csv'))}</button>
              <button class="btn btn-ghost" id="accExportJson">${esc(T('io.json'))}</button>
            </div>
          </div>

          <div class="settings-section">
            <div class="settings-section-head">
              <h3 class="setting-title">${esc(T('io.importTitle'))}</h3>
              <p class="setting-desc">${esc(T('io.importDesc'))}</p>
            </div>
            <div class="if-row">
              <label class="file-picker">
                <input type="file" id="accImportFile" accept=".csv,.json,text/csv,application/json">
                <span class="file-picker-btn">${esc(T('io.chooseFile'))}</span>
                <span class="file-picker-name" id="accImportName">${esc(T('io.noFile'))}</span>
              </label>
              <button class="btn btn-primary" id="accImportBtn" disabled>${esc(T('io.importBtn'))}</button>
              <span class="if-note" id="accImportNote"></span>
            </div>
          </div>`;
      },
      bind(section){
        section.querySelector('#accExportCsv').addEventListener('click', exportEntriesCsv);
        section.querySelector('#accExportJson').addEventListener('click', exportAccountingJson);
        const file = section.querySelector('#accImportFile');
        const btn = section.querySelector('#accImportBtn');
        const nameEl = section.querySelector('#accImportName');
        let pending = null;
        file.addEventListener('change', ()=>{
          const f = file.files && file.files[0];
          if(!f){ btn.disabled = true; pending = null; nameEl.textContent = T('io.noFile'); return; }
          nameEl.textContent = f.name;
          const reader = new FileReader();
          reader.onload = ()=>{ pending = { name: f.name, text: String(reader.result) }; btn.disabled = false; };
          reader.readAsText(f);
        });
        btn.addEventListener('click', async ()=>{
          if(!pending) return;
          const note = section.querySelector('#accImportNote');
          try{
            await importAccounting(pending);
            note.textContent = T('io.importDone');
            btn.disabled = true; file.value = ''; nameEl.textContent = T('io.noFile');
            window.getModuleRender(ID)();
          }catch(e){ note.textContent = T('io.importFail'); }
        });
      }
    }
  });

  /* ---------------- CSV / JSON export-import ---------------- */
  function csvEscape(v){
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportEntriesCsv(){
    const header = ['date','type','category','amount','detail','source'];
    const lines = [header.join(',')];
    [...entries].sort((a,b)=> a.date < b.date ? 1 : -1).forEach(e=>{
      lines.push([e.date, e.type, e.category, e.amount, e.detail || '', e.source || 'manual'].map(csvEscape).join(','));
    });
    // BOM so Excel reads UTF-8 Thai correctly.
    window.downloadFile('accounting-' + window.localIso() + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8;');
  }
  function exportAccountingJson(){
    const blob = { app:'accounting', schema:1, entries, cats, subs, subNotices };
    window.downloadFile('accounting-backup-' + window.localIso() + '.json', JSON.stringify(blob, null, 2), 'application/json;charset=utf-8;');
  }

  // Parse a CSV row respecting quotes.
  function parseCsvLine(line){
    const out = []; let cur = ''; let q = false;
    for(let i=0;i<line.length;i++){
      const c = line[i];
      if(q){
        if(c === '"'){ if(line[i+1] === '"'){ cur += '"'; i++; } else q = false; }
        else cur += c;
      }else{
        if(c === '"') q = true;
        else if(c === ',') { out.push(cur); cur = ''; }
        else cur += c;
      }
    }
    out.push(cur);
    return out;
  }

  // Import replaces the ledger from a file. JSON (full accounting backup) or
  // CSV (entries only — cats/subs untouched, new categories auto-added).
  async function importAccounting(file){
    const text = file.text.replace(/^\ufeff/, '').trim();
    if(file.name.toLowerCase().endsWith('.json') || text[0] === '{'){
      const doc = JSON.parse(text);
      if(Array.isArray(doc.entries)) entries = doc.entries;
      if(doc.cats && doc.cats.income) cats = doc.cats;
      if(Array.isArray(doc.subs)) subs = doc.subs;
      if(Array.isArray(doc.subNotices)) subNotices = doc.subNotices;
      await saveEntries(); await saveCats(); await saveSubs(); await saveMeta();
      return;
    }
    // CSV: date,type,category,amount,detail[,source]
    const rows = text.split(/\r?\n/).filter(r=> r.trim());
    const header = parseCsvLine(rows[0]).map(h=> h.trim().toLowerCase());
    const col = name => header.indexOf(name);
    const iDate=col('date'), iType=col('type'), iCat=col('category'), iAmt=col('amount'), iDet=col('detail'), iSrc=col('source');
    if(iDate<0 || iType<0 || iCat<0 || iAmt<0) throw new Error('missing columns');
    const fresh = [];
    for(let r=1; r<rows.length; r++){
      const c = parseCsvLine(rows[r]);
      const date = (c[iDate]||'').trim();
      const type = (c[iType]||'').trim() === 'income' ? 'income' : 'expense';
      const category = (c[iCat]||'').trim();
      const amount = parseFloat(c[iAmt]);
      if(!date || !category || !Number.isFinite(amount) || amount <= 0) continue;
      // Auto-add unknown categories so imported rows keep their colour slot.
      if(!catNames(type).includes(category)){
        cats[type].push({ name: category, color: PALETTE[cats[type].length % PALETTE.length] });
      }
      fresh.push({
        id: uid(), date, type, category, amount,
        detail: iDet>=0 ? (c[iDet]||'').trim() : '',
        source: iSrc>=0 && (c[iSrc]||'').trim()==='subscription' ? 'subscription' : 'manual',
        subId: null
      });
    }
    entries = fresh;
    await saveEntries(); await saveCats();
  }

  /* ---------------- Placeholder (phase 2/3) ---------------- */
  function renderPlaceholder(body, which){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-placeholder">
          <p>${esc(T('soon.' + which))}</p>
        </div>
      </div>`;
  }

  /* ---------------- Summary ----------------
     Year picker governs everything; month picker narrows the four monthly
     charts within that year. The whole-year line+bar uses the year only. */

  // Distinct years present in the data, plus the current year, newest first.
  function availableYears(){
    const set = new Set(entries.map(e=> e.date.slice(0,4)));
    set.add(window.localIso().slice(0,4));
    return [...set].sort((a,b)=> b.localeCompare(a));
  }
  function sumEntries(list){
    const inc = list.filter(e=> e.type==='income').reduce((s,e)=> s+e.amount, 0);
    const exp = list.filter(e=> e.type==='expense').reduce((s,e)=> s+e.amount, 0);
    return { inc, exp, net: inc - exp };
  }
  // Entries within a year ("YYYY") or a month ("YYYY-MM").
  function entriesIn(prefix){ return entries.filter(e=> e.date.startsWith(prefix)); }

  function renderSummaryPage(body){
    // First open: default year = current, month = current.
    if(!sumYear) sumYear = window.localIso().slice(0,4);
    const years = availableYears();
    if(!years.includes(sumYear)) sumYear = years[0];
    // Keep the month within the chosen year; default to current month if the
    // current year is selected, else month 01.
    const curMonth = window.localIso().slice(5,7);
    if(!sumMonth || sumMonth.slice(0,4) !== sumYear){
      sumMonth = sumYear + '-' + (sumYear === window.localIso().slice(0,4) ? curMonth : '01');
    }

    const monthList = Array.from({length:12}, (_,i)=> sumYear + '-' + String(i+1).padStart(2,'0'));
    const monthTot = sumEntries(entriesIn(sumMonth));
    const yearTot = sumEntries(entriesIn(sumYear));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('sum.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker">
              <span>${esc(T('sum.year'))}</span>
              <select id="sumYearSel">
                ${years.map(y=> `<option value="${y}" ${y===sumYear?'selected':''}>${y}</option>`).join('')}
              </select>
            </label>
            <label class="acc-sum-picker">
              <span>${esc(T('sum.month'))}</span>
              <select id="sumMonthSel">
                ${monthList.map(m=> `<option value="${m}" ${m===sumMonth?'selected':''}>${esc(window.monthName(parseInt(m.slice(5,7),10)))}</option>`).join('')}
              </select>
            </label>
            <button class="btn btn-ghost acc-sum-pdf" id="sumPdfBtn">${esc(T('sum.pdf'))}</button>
          </div>
        </div>

        <!-- Month summary numbers -->
        <div class="acc-sum-figures">
          <div class="acc-sum-fig"><span>${esc(T('sum.monthIncome'))}</span><b class="acc-income">+${esc(fmtAmount(monthTot.inc))}</b></div>
          <div class="acc-sum-fig"><span>${esc(T('sum.monthExpense'))}</span><b class="acc-expense">-${esc(fmtAmount(monthTot.exp))}</b></div>
          <div class="acc-sum-fig"><span>${esc(T('sum.monthNet'))}</span><b class="${monthTot.net>=0?'acc-income':'acc-expense'}">${monthTot.net>=0?'+':'-'}${esc(fmtAmount(Math.abs(monthTot.net)))}</b></div>
          <div class="acc-sum-fig acc-sum-fig-year"><span>${esc(T('sum.yearNet'))}</span><b class="${yearTot.net>=0?'acc-income':'acc-expense'}">${yearTot.net>=0?'+':'-'}${esc(fmtAmount(Math.abs(yearTot.net)))}</b></div>
        </div>

        <!-- Chart slots (filled in later pieces) -->
        <div class="acc-charts" id="accCharts"></div>
      </div>`;

    body.querySelector('#sumYearSel').addEventListener('change', (e)=>{ sumYear = e.target.value; renderSummaryPage(body); });
    body.querySelector('#sumMonthSel').addEventListener('change', (e)=>{ sumMonth = e.target.value; renderSummaryPage(body); });
    body.querySelector('#sumPdfBtn').addEventListener('click', ()=> exportSummaryPdf(body));

    renderCharts(body.querySelector('#accCharts'));
  }

  // "Export PDF" via the browser's print dialog (Save as PDF). We tag <body>
  // so print CSS shows only the Summary panel, set a document title that
  // becomes the default filename, print, then restore.
  function exportSummaryPdf(body){
    const panel = body.querySelector('.panel');
    if(!panel) return;
    const prevTitle = document.title;
    const monthLbl = window.monthName(parseInt(sumMonth.slice(5,7),10)) + ' ' + sumYear;
    document.title = T('sum.pdfTitle').replace('{month}', monthLbl);
    panel.classList.add('acc-print-target');
    document.body.classList.add('acc-printing');
    const cleanup = ()=>{
      document.body.classList.remove('acc-printing');
      panel.classList.remove('acc-print-target');
      document.title = prevTitle;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback in case afterprint doesn't fire (some browsers).
    setTimeout(cleanup, 1000);
  }

  // Charts are added piece by piece; empty for now.
  function renderCharts(host){
    if(!host) return;
    host.innerHTML = '';
    host.appendChild(chartCard(T('sum.pieIncome'), pieByCategory('income', sumMonth)));
    host.appendChild(chartCard(T('sum.pieExpense'), pieByCategory('expense', sumMonth)));
    host.appendChild(chartCard(T('sum.barMonth'), barMonth(sumMonth)));
    host.appendChild(chartCard(T('sum.lineYear'), yearLineBar(sumYear), true));
    host.appendChild(chartCard(T('sum.pieSub'), pieSubscriptions(sumMonth)));
  }

  // A titled chart box. `content` is an element (svg + legend) or null → empty.
  function chartCard(title, content, full){
    const card = document.createElement('div');
    card.className = 'acc-chart' + (full ? ' acc-chart-full' : '');
    const h = document.createElement('div');
    h.className = 'acc-chart-title';
    h.textContent = title;
    card.appendChild(h);
    if(content) card.appendChild(content);
    else{
      const empty = document.createElement('div');
      empty.className = 'acc-chart-empty';
      empty.textContent = T('sum.noData');
      card.appendChild(empty);
    }
    return card;
  }

  // SVG namespace helper.
  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(name, attrs){
    const el = document.createElementNS(SVG_NS, name);
    for(const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  // A point on a circle for pie/donut math.
  function polar(cx, cy, r, frac){
    const a = frac * 2 * Math.PI - Math.PI/2;   // start at 12 o'clock
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }

  // Donut chart of one type's entries grouped by category, for a period
  // (month "YYYY-MM" or year "YYYY"). Returns an element, or null if empty.
  function pieByCategory(type, prefix){
    const rows = entries.filter(e=> e.type === type && e.date.startsWith(prefix));
    if(!rows.length) return null;
    const byCat = {};
    rows.forEach(e=>{ byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
    const items = Object.keys(byCat).map(name=> ({ name, value: byCat[name], color: catColor(type, name) }))
                        .sort((a,b)=> b.value - a.value);
    const total = items.reduce((s,it)=> s+it.value, 0);
    return donut(items, total);
  }

  // Draw a donut from [{name,value,color}] summing to total.
  function donut(items, total){
    const wrap = document.createElement('div');
    const size = 160, cx = size/2, cy = size/2, rOut = 68, rIn = 40;
    const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}` });

    if(items.length === 1){
      // A single slice can't be drawn as an arc path; use two rings.
      svg.appendChild(svgEl('circle', { cx, cy, r:(rOut+rIn)/2, fill:'none', stroke:items[0].color, 'stroke-width':rOut-rIn }));
    }else{
      let acc = 0;
      items.forEach(it=>{
        const frac = it.value / total;
        const [x1,y1] = polar(cx, cy, rOut, acc);
        const [x2,y2] = polar(cx, cy, rOut, acc + frac);
        const [x3,y3] = polar(cx, cy, rIn, acc + frac);
        const [x4,y4] = polar(cx, cy, rIn, acc);
        const large = frac > 0.5 ? 1 : 0;
        const d = `M ${x1} ${y1} A ${rOut} ${rOut} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${rIn} ${rIn} 0 ${large} 0 ${x4} ${y4} Z`;
        svg.appendChild(svgEl('path', { d, fill: it.color }));
        acc += frac;
      });
    }
    // Center total.
    const label = svgEl('text', { x:cx, y:cy, 'text-anchor':'middle', 'dominant-baseline':'central', 'font-size':'13', 'font-weight':'700', fill:'var(--c-text)' });
    label.textContent = fmtAmount(total);
    svg.appendChild(label);
    wrap.appendChild(svg);

    // Legend with values.
    const legend = document.createElement('div');
    legend.className = 'acc-legend';
    items.forEach(it=>{
      const row = document.createElement('div');
      row.className = 'acc-legend-item';
      row.innerHTML = `<span class="acc-legend-dot" style="background:${it.color}"></span>` +
        `<span class="acc-legend-name">${esc(it.name)}</span>` +
        `<span class="acc-legend-val">${esc(fmtAmount(it.value))}</span>`;
      legend.appendChild(row);
    });
    wrap.appendChild(legend);
    return wrap;
  }

  // Two vertical bars — income vs expense for a month — with the difference
  // called out below. Returns null when the month has no entries at all.
  function barMonth(prefix){
    const rows = entriesIn(prefix);
    if(!rows.length) return null;
    const { inc, exp, net } = sumEntries(rows);

    const wrap = document.createElement('div');
    const W = 220, H = 175, padB = 30, padT = 12, padL = 8, padR = 8;
    const plotH = H - padB - padT;
    const max = Math.max(inc, exp, 1);
    const bw = 58, gap = 38;
    const groupW = bw*2 + gap;
    const x0 = (W - groupW) / 2;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });

    // Baseline.
    svg.appendChild(svgEl('line', { x1:padL, y1:padT+plotH, x2:W-padR, y2:padT+plotH, stroke:'var(--c-border)', 'stroke-width':1 }));

    const bar = (x, val, color, label)=>{
      const h = (val / max) * plotH;
      const y = padT + plotH - h;
      svg.appendChild(svgEl('rect', { x, y, width:bw, height:h, rx:6, fill:color }));
      // Value on top.
      const vt = svgEl('text', { x:x+bw/2, y:y-5, 'text-anchor':'middle', 'font-size':'11', 'font-weight':'700', fill:'var(--c-text)' });
      vt.textContent = fmtAmount(val);
      svg.appendChild(vt);
      // Label under baseline.
      const lt = svgEl('text', { x:x+bw/2, y:padT+plotH+18, 'text-anchor':'middle', 'font-size':'11', fill:'var(--c-muted)' });
      lt.textContent = label;
      svg.appendChild(lt);
    };
    bar(x0, inc, '#6B8F71', T('total.income'));
    bar(x0+bw+gap, exp, '#C25B56', T('total.expense'));
    wrap.appendChild(svg);

    // Difference line.
    const diff = document.createElement('div');
    diff.className = 'acc-bar-diff';
    diff.innerHTML = `<span>${esc(T('sum.diff'))}</span>` +
      `<b class="${net>=0?'acc-income':'acc-expense'}">${net>=0?'+':'-'}${esc(fmtAmount(Math.abs(net)))}</b>`;
    wrap.appendChild(diff);
    return wrap;
  }

  // Whole-year view: 12 months, expense as bars and income as a line over them,
  // so you can read the monthly shape and where income covered spending. Uses
  // the year only. Null when the year has no entries.
  function yearLineBar(year){
    const rows = entriesIn(year);
    if(!rows.length) return null;

    // Aggregate per month (1..12).
    const inc = Array(12).fill(0), exp = Array(12).fill(0);
    rows.forEach(e=>{
      const m = parseInt(e.date.slice(5,7), 10) - 1;
      if(e.type === 'income') inc[m] += e.amount; else exp[m] += e.amount;
    });
    const max = Math.max(...inc, ...exp, 1);

    const wrap = document.createElement('div');
    const W = 620, H = 240, padB = 30, padT = 16, padL = 40, padR = 12;
    const plotW = W - padL - padR, plotH = H - padB - padT;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });

    // Horizontal gridlines + y labels (0, half, max).
    [0, 0.5, 1].forEach(f=>{
      const y = padT + plotH - f*plotH;
      svg.appendChild(svgEl('line', { x1:padL, y1:y, x2:W-padR, y2:y, stroke:'var(--c-border)', 'stroke-width':1, 'stroke-dasharray': f===0?'':'3 4' }));
      const t = svgEl('text', { x:padL-6, y:y+3, 'text-anchor':'end', 'font-size':'9', fill:'var(--c-muted)' });
      t.textContent = fmtShort(max*f);
      svg.appendChild(t);
    });

    const slot = plotW / 12;
    const bw = slot * 0.5;

    // Expense bars.
    for(let m=0;m<12;m++){
      const h = (exp[m]/max)*plotH;
      const x = padL + slot*m + (slot-bw)/2;
      const y = padT + plotH - h;
      if(exp[m] > 0) svg.appendChild(svgEl('rect', { x, y, width:bw, height:h, rx:3, fill:'#C25B56', opacity:'0.85' }));
      // Month label.
      const t = svgEl('text', { x:padL + slot*m + slot/2, y:padT+plotH+16, 'text-anchor':'middle', 'font-size':'9', fill:'var(--c-muted)' });
      t.textContent = window.monthName(m+1).slice(0,3);
      svg.appendChild(t);
    }

    // Income line over the bars.
    const pts = inc.map((v,m)=>{
      const x = padL + slot*m + slot/2;
      const y = padT + plotH - (v/max)*plotH;
      return [x,y];
    });
    const path = pts.map((p,i)=> (i===0?'M':'L') + p[0] + ' ' + p[1]).join(' ');
    svg.appendChild(svgEl('path', { d:path, fill:'none', stroke:'#6B8F71', 'stroke-width':2.5, 'stroke-linejoin':'round', 'stroke-linecap':'round' }));
    // Income dots.
    pts.forEach((p,m)=>{ if(inc[m] > 0) svg.appendChild(svgEl('circle', { cx:p[0], cy:p[1], r:3, fill:'#6B8F71' })); });
    wrap.appendChild(svg);

    // Legend: income line vs expense bar.
    const legend = document.createElement('div');
    legend.className = 'acc-legend acc-legend-row';
    legend.innerHTML =
      `<div class="acc-legend-item"><span class="acc-legend-dot" style="background:#6B8F71"></span><span class="acc-legend-name">${esc(T('total.income'))}</span></div>` +
      `<div class="acc-legend-item"><span class="acc-legend-dot" style="background:#C25B56"></span><span class="acc-legend-name">${esc(T('total.expense'))}</span></div>`;
    wrap.appendChild(legend);
    return wrap;
  }

  // Compact number for axis labels: 12000 → "12k", 1500000 → "1.5M".
  function fmtShort(n){
    if(n >= 1e6) return (n/1e6).toFixed(n%1e6?1:0) + 'M';
    if(n >= 1e3) return (n/1e3).toFixed(n%1e3?1:0) + 'k';
    return String(Math.round(n));
  }

  // Donut of subscriptions active in a given month, by topic. "Active" = the
  // month falls within the sub's effective..end range. Each slice uses the
  // sub's category colour. Null when nothing is active.
  function pieSubscriptions(prefix){
    const period = prefix.length === 7 ? prefix : prefix + '-01';   // guard
    const active = subs.filter(sub=>{
      const startP = periodOf(sub.effective);
      const endP = sub.end ? periodOf(sub.end) : null;
      return periodLE(startP, period) && (!endP || periodLE(period, endP));
    });
    if(!active.length) return null;
    const items = active.map(sub=> ({ name: sub.topic, value: sub.amount, color: catColor('expense', sub.category) }))
                        .sort((a,b)=> b.value - a.value);
    const total = items.reduce((s,it)=> s+it.value, 0);
    return donut(items, total);
  }

  /* ---------------- Ledger table ---------------- */
  function filterActive(){
    return filter.dateFrom || filter.dateTo || filter.type || filter.category ||
           (filter.amountOp && (filter.amountA !== '' || filter.amountB !== ''));
  }

  function applyFilter(list){
    return list.filter(e=>{
      if(filter.dateFrom && e.date < filter.dateFrom) return false;
      if(filter.dateTo && e.date > filter.dateTo) return false;
      if(filter.type && e.type !== filter.type) return false;
      if(filter.category && e.category !== filter.category) return false;
      if(filter.amountOp){
        const a = parseFloat(filter.amountA);
        const b = parseFloat(filter.amountB);
        if(filter.amountOp === 'gt' && Number.isFinite(a) && !(e.amount > a)) return false;
        if(filter.amountOp === 'lt' && Number.isFinite(a) && !(e.amount < a)) return false;
        if(filter.amountOp === 'eq' && Number.isFinite(a) && e.amount !== a) return false;
        if(filter.amountOp === 'between'){
          if(Number.isFinite(a) && e.amount < a) return false;
          if(Number.isFinite(b) && e.amount > b) return false;
        }
      }
      return true;
    });
  }

  // Just the table + totals — the part that changes as filters change. Split
  // out so typing in a number field can refresh results WITHOUT re-rendering
  // the filter panel, which would destroy the input and drop keyboard focus.
  function resultsHtml(shown, all, active){
    return `
      <div class="acc-table-wrap">
        <table class="acc-table">
          <thead>
            <tr>
              <th>${esc(T('col.date'))}</th>
              <th>${esc(T('col.type'))}</th>
              <th>${esc(T('col.category'))}</th>
              <th class="acc-num">${esc(T('col.amount'))}</th>
              <th>${esc(T('col.detail'))}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${shown.length
              ? shown.map(rowHtml).join('')
              : `<tr><td colspan="6" class="acc-empty">${esc(active ? T('filter.none') : T('ledger.empty'))}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${all.length ? totalsHtml(shown, all, active) : ''}`;
  }

  // Recompute and repaint only the results block, leaving the filter inputs
  // (and their focus/caret) untouched. Also toggles the clear button and the
  // row action handlers, which live inside the refreshed markup.
  function refreshResults(body){
    const all = [...entries].sort((a,b)=> (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const shown = applyFilter(all);
    const active = filterActive();
    const box = body.querySelector('#accResults');
    if(box){
      box.innerHTML = resultsHtml(shown, all, active);
      box.querySelectorAll('[data-edit]').forEach(el=>
        el.addEventListener('click', ()=> openEntryModal(el.dataset.edit)));
      box.querySelectorAll('[data-del]').forEach(el=>
        el.addEventListener('click', ()=> deleteEntry(el.dataset.del)));
    }
    const clr = body.querySelector('#accFilterClear');
    if(clr) clr.classList.toggle('acc-hide', !active);
  }

  function renderLedgerPage(body){
    const all = [...entries].sort((a,b)=> (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const shown = applyFilter(all);
    const active = filterActive();

    // Every category name across both types, for the filter dropdown.
    const allCatNames = [...new Set([...catNames('income'), ...catNames('expense')])];

    body.innerHTML = `
      <div class="acc-ledger-layout">
        <div class="panel settings-panel acc-ledger-main">
          <div class="acc-ledger-head">
            <h3 class="setting-title">${esc(T('ledger.title'))}</h3>
            <button class="btn btn-primary" id="accAddBtn">${esc(T('ledger.add'))}</button>
          </div>
          <div id="accResults">${resultsHtml(shown, all, active)}</div>
        </div>

        <div class="panel settings-panel acc-filter-panel">
          <div class="acc-filter-panel-head">
            <h3 class="setting-title">${esc(T('filter.title'))}</h3>
            <button class="btn btn-ghost acc-filter-clear ${active?'':'acc-hide'}" id="accFilterClear">${esc(T('filter.clear'))}</button>
          </div>
          <div class="acc-filter" id="accFilter">
            <div class="acc-filter-field">
              <label>${esc(T('filter.dateFrom'))}</label>
              <input type="date" data-f="dateFrom" value="${esc(filter.dateFrom)}">
            </div>
            <div class="acc-filter-field">
              <label>${esc(T('filter.dateTo'))}</label>
              <input type="date" data-f="dateTo" value="${esc(filter.dateTo)}">
            </div>
            <div class="acc-filter-field">
              <label>${esc(T('col.type'))}</label>
              <select data-f="type">
                <option value="">${esc(T('filter.all'))}</option>
                <option value="income" ${filter.type==='income'?'selected':''}>${esc(T('type.income'))}</option>
                <option value="expense" ${filter.type==='expense'?'selected':''}>${esc(T('type.expense'))}</option>
              </select>
            </div>
            <div class="acc-filter-field">
              <label>${esc(T('col.category'))}</label>
              <select data-f="category">
                <option value="">${esc(T('filter.all'))}</option>
                ${allCatNames.map(n=> `<option value="${esc(n)}" ${filter.category===n?'selected':''}>${esc(n)}</option>`).join('')}
              </select>
            </div>
            <div class="acc-filter-field">
              <label>${esc(T('col.amount'))}</label>
              <select data-f="amountOp">
                <option value="">${esc(T('filter.all'))}</option>
                <option value="gt" ${filter.amountOp==='gt'?'selected':''}>${esc(T('filter.gt'))}</option>
                <option value="lt" ${filter.amountOp==='lt'?'selected':''}>${esc(T('filter.lt'))}</option>
                <option value="eq" ${filter.amountOp==='eq'?'selected':''}>${esc(T('filter.eq'))}</option>
                <option value="between" ${filter.amountOp==='between'?'selected':''}>${esc(T('filter.between'))}</option>
              </select>
            </div>
            <div class="acc-filter-field ${filter.amountOp?'':'acc-hide'}">
              <label>${filter.amountOp==='between' ? esc(T('filter.min')) : esc(T('filter.value'))}</label>
              <input type="number" data-f="amountA" min="0" step="0.01" value="${esc(filter.amountA)}" placeholder="0.00">
            </div>
            <div class="acc-filter-field ${filter.amountOp==='between'?'':'acc-hide'}">
              <label>${esc(T('filter.max'))}</label>
              <input type="number" data-f="amountB" min="0" step="0.01" value="${esc(filter.amountB)}" placeholder="0.00">
            </div>
          </div>
        </div>
      </div>`;

    body.querySelector('#accAddBtn').addEventListener('click', ()=> openEntryModal(null));
    body.querySelectorAll('[data-edit]').forEach(el=>
      el.addEventListener('click', ()=> openEntryModal(el.dataset.edit)));
    body.querySelectorAll('[data-del]').forEach(el=>
      el.addEventListener('click', ()=> deleteEntry(el.dataset.del)));

    // Number fields (amountA/amountB) refresh only the results, keeping focus so
    // you can type "500" without the caret jumping out after each digit. The
    // amount OPERATOR dropdown re-renders (it shows/hides the value fields), as
    // do the date and select filters (their change doesn't disturb typing).
    body.querySelectorAll('#accFilter [data-f]').forEach(el=>{
      const isNumberValue = (el.tagName === 'INPUT' && el.type === 'number');
      if(isNumberValue){
        el.addEventListener('input', ()=>{
          filter[el.dataset.f] = el.value;
          refreshResults(body);
        });
      }else{
        el.addEventListener('change', ()=>{
          filter[el.dataset.f] = el.value;
          renderLedgerPage(body);   // layout may change (value/max fields appear)
        });
      }
    });
    const clearBtn = body.querySelector('#accFilterClear');
    if(clearBtn) clearBtn.addEventListener('click', ()=>{ filter = emptyFilter(); renderLedgerPage(body); });
  }

  function rowHtml(e){
    const color = catColor(e.type, e.category);
    const typeLabel = e.type === 'income' ? T('type.income') : T('type.expense');
    const sign = e.type === 'income' ? '+' : '-';
    const autoTag = e.source === 'subscription'
      ? ` <span class="acc-auto" title="${esc(T('auto.hint'))}">🔄 ${esc(T('auto'))}</span>` : '';
    return `<tr>
      <td class="acc-date">${esc(e.date)}</td>
      <td><span class="acc-type acc-type-${e.type}">${esc(typeLabel)}</span></td>
      <td><span class="acc-cat" style="background:${color}">${esc(e.category)}</span></td>
      <td class="acc-num acc-${e.type}">${sign}${esc(fmtAmount(e.amount))}</td>
      <td class="acc-detail">${esc(e.detail || '')}${autoTag}</td>
      <td class="acc-actions">
        <button class="acc-icon" data-edit="${e.id}" title="${esc(T('edit'))}">✎</button>
        <button class="acc-icon" data-del="${e.id}" title="${esc(T('delete'))}">✕</button>
      </td>
    </tr>`;
  }

  function sumRow(rows, labelKey, cls){
    const inc = rows.filter(e=> e.type==='income').reduce((s,e)=> s+e.amount, 0);
    const exp = rows.filter(e=> e.type==='expense').reduce((s,e)=> s+e.amount, 0);
    const net = inc - exp;
    return `<div class="acc-totals ${cls||''}">
      ${labelKey ? `<div class="acc-totals-label">${esc(T(labelKey))} <span class="acc-totals-count">(${rows.length})</span></div>` : ''}
      <div class="acc-total"><span>${esc(T('total.income'))}</span><b class="acc-income">+${esc(fmtAmount(inc))}</b></div>
      <div class="acc-total"><span>${esc(T('total.expense'))}</span><b class="acc-expense">-${esc(fmtAmount(exp))}</b></div>
      <div class="acc-total acc-total-net"><span>${esc(T('total.net'))}</span><b class="${net>=0?'acc-income':'acc-expense'}">${net>=0?'+':'-'}${esc(fmtAmount(Math.abs(net)))}</b></div>
    </div>`;
  }

  // When a filter is active, show the filtered total on top (labelled) and the
  // grand total below, so the two can be compared at a glance. With no filter,
  // just the one grand total.
  function totalsHtml(shown, all, active){
    if(!active) return sumRow(all, null, '');
    return sumRow(shown, 'total.filtered', 'acc-totals-filtered') + sumRow(all, 'total.grand', 'acc-totals-grand');
  }

  async function deleteEntry(id){
    if(!window.confirm(T('confirm.delete'))) return;
    entries = entries.filter(e=> e.id !== id);
    await saveEntries();
    window.getModuleRender(ID)();
  }

  /* ---------------- Entry modal (add / edit) ---------------- */
  function openEntryModal(id){
    editingId = id;
    const e = id ? entries.find(x=> x.id === id) : null;
    const type = e ? e.type : 'expense';
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.id = 'accModalOverlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(id ? T('modal.edit') : T('modal.add'))}</h3>
          <button class="acc-modal-close" id="accModalClose">&times;</button>
        </div>
        <div class="acc-modal-body">
          <div class="acc-field">
            <label>${esc(T('col.type'))}</label>
            <div class="acc-type-toggle" id="accTypeToggle">
              <button type="button" class="acc-type-btn ${type==='income'?'active':''}" data-type="income">${esc(T('type.income'))}</button>
              <button type="button" class="acc-type-btn ${type==='expense'?'active':''}" data-type="expense">${esc(T('type.expense'))}</button>
            </div>
          </div>
          <div class="acc-field">
            <label>${esc(T('col.date'))}</label>
            <input type="date" id="accDate" value="${esc(e ? e.date : window.localIso())}">
          </div>
          <div class="acc-field">
            <label>${esc(T('col.category'))}</label>
            <select id="accCategory"></select>
          </div>
          <div class="acc-field">
            <label>${esc(T('col.amount'))}</label>
            <input type="number" id="accAmount" min="0" step="0.01" value="${e ? e.amount : ''}" placeholder="0.00">
          </div>
          <div class="acc-field">
            <label>${esc(T('col.detail'))}</label>
            <input type="text" id="accDetail" value="${e ? esc(e.detail || '') : ''}" placeholder="${esc(T('detail.hint'))}">
          </div>
          <div class="acc-modal-err" id="accModalErr"></div>
        </div>
        <div class="acc-modal-foot">
          <button class="btn btn-ghost" id="accModalCancel">${esc(T('cancel'))}</button>
          <button class="btn btn-primary" id="accModalSave">${esc(T('save'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    let curType = type;
    const fillCats = ()=>{
      const sel = overlay.querySelector('#accCategory');
      const names = catNames(curType);
      sel.innerHTML = names.map(n=> `<option value="${esc(n)}" ${e && e.category===n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    };
    fillCats();

    overlay.querySelector('#accTypeToggle').addEventListener('click', (ev)=>{
      const btn = ev.target.closest('[data-type]');
      if(!btn) return;
      curType = btn.dataset.type;
      overlay.querySelectorAll('.acc-type-btn').forEach(b=> b.classList.toggle('active', b.dataset.type===curType));
      fillCats();
    });

    const close = ()=> overlay.remove();
    overlay.querySelector('#accModalClose').addEventListener('click', close);
    overlay.querySelector('#accModalCancel').addEventListener('click', close);
    overlay.addEventListener('click', (ev)=>{ if(ev.target === overlay) close(); });

    overlay.querySelector('#accModalSave').addEventListener('click', async ()=>{
      const date = overlay.querySelector('#accDate').value;
      const category = overlay.querySelector('#accCategory').value;
      const amount = parseFloat(overlay.querySelector('#accAmount').value);
      const detail = overlay.querySelector('#accDetail').value.trim();
      const errEl = overlay.querySelector('#accModalErr');

      if(!date){ errEl.textContent = T('err.date'); return; }
      if(!category){ errEl.textContent = T('err.category'); return; }
      if(!Number.isFinite(amount) || amount <= 0){ errEl.textContent = T('err.amount'); return; }

      if(editingId){
        const idx = entries.findIndex(x=> x.id === editingId);
        if(idx >= 0) entries[idx] = { ...entries[idx], date, type: curType, category, amount, detail };
      }else{
        entries.push({ id: uid(), date, type: curType, category, amount, detail, source:'manual', subId:null });
      }
      await saveEntries();
      close();
      window.getModuleRender(ID)();
    });
  }

  /* ---------------- Category Setting ---------------- */
  function renderCategoryPage(body){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="settings-section-head">
          <h3 class="setting-title">${esc(T('cat.title'))}</h3>
          <p class="setting-desc">${esc(T('cat.desc'))}</p>
        </div>
        ${catBlock('income')}
        ${catBlock('expense')}
      </div>`;

    body.querySelectorAll('[data-add-cat]').forEach(btn=>
      btn.addEventListener('click', ()=> addCategory(btn.dataset.addCat)));
    body.querySelectorAll('[data-del-cat]').forEach(btn=>
      btn.addEventListener('click', ()=> deleteCategory(btn.dataset.type, btn.dataset.delCat)));
    body.querySelectorAll('[data-rename]').forEach(inp=>
      inp.addEventListener('change', ()=> renameCategory(inp.dataset.type, inp.dataset.rename, inp.value)));
    body.querySelectorAll('[data-recolor]').forEach(inp=>
      inp.addEventListener('input', ()=> recolorCategory(inp.dataset.type, inp.dataset.recolor, inp.value)));
  }

  function catBlock(type){
    const list = cats[type] || [];
    const label = type === 'income' ? T('type.income') : T('type.expense');
    return `<div class="acc-cat-block">
      <div class="acc-cat-block-head">
        <span class="acc-type acc-type-${type}">${esc(label)}</span>
        <button class="btn btn-ghost acc-cat-add" data-add-cat="${type}">${esc(T('cat.add'))}</button>
      </div>
      <div class="acc-cat-list">
        ${list.length ? list.map(c=> catRow(type, c)).join('') : `<div class="acc-empty">${esc(T('cat.none'))}</div>`}
      </div>
    </div>`;
  }

  function catRow(type, c){
    return `<div class="acc-cat-row">
      <input type="color" class="acc-cat-color" value="${esc(c.color)}" data-type="${type}" data-recolor="${esc(c.name)}">
      <input type="text" class="acc-cat-name" value="${esc(c.name)}" data-type="${type}" data-rename="${esc(c.name)}">
      <button class="acc-icon" data-type="${type}" data-del-cat="${esc(c.name)}" title="${esc(T('delete'))}">✕</button>
    </div>`;
  }

  async function addCategory(type){
    const base = T('cat.new');
    let name = base, n = 2;
    while(catNames(type).includes(name)){ name = base + ' ' + n; n++; }
    const color = PALETTE[cats[type].length % PALETTE.length];
    cats[type].push({ name, color });
    await saveCats();
    window.getModuleRender(ID)();
  }

  async function deleteCategory(type, name){
    // Subscriptions are always expenses and keep posting into the future, so a
    // category still referenced by one can't be deleted — the user must remove
    // the subscription first. (Past entries are history and don't block: they
    // never post again, so a delete just leaves them naming a gone category.)
    if(type === 'expense'){
      const usedBySub = subs.some(sub=> sub.category === name);
      if(usedBySub){
        window.alert(T('cat.delSubBlocked').replace('{name}', name));
        return;
      }
    }
    const used = entries.some(e=> e.type === type && e.category === name);
    const msg = used ? T('cat.delUsed') : T('cat.delConfirm');
    if(!window.confirm(msg.replace('{name}', name))) return;
    cats[type] = cats[type].filter(c=> c.name !== name);
    await saveCats();
    window.getModuleRender(ID)();
  }

  async function renameCategory(type, oldName, newName){
    newName = (newName || '').trim();
    if(!newName || newName === oldName){ window.getModuleRender(ID)(); return; }
    if(catNames(type).includes(newName)){ window.alert(T('cat.dup')); window.getModuleRender(ID)(); return; }
    const c = cats[type].find(x=> x.name === oldName);
    if(c) c.name = newName;
    // Cascade the rename so nothing is left pointing at the old name — both past
    // entries and (for expenses) any subscription that bills under it.
    entries.forEach(e=>{ if(e.type === type && e.category === oldName) e.category = newName; });
    if(type === 'expense'){
      subs.forEach(sub=>{ if(sub.category === oldName) sub.category = newName; });
    }
    await saveCats();
    await saveEntries();
    if(type === 'expense') await saveSubs();
    window.getModuleRender(ID)();
  }

  async function recolorCategory(type, name, color){
    const c = cats[type].find(x=> x.name === name);
    if(c) c.color = color;
    await saveCats();
    // Recolour live without a full re-render (which would drop focus).
    document.querySelectorAll('.acc-cat').forEach(el=>{
      if(el.textContent === name) el.style.background = color;
    });
  }

  /* ---------------- notification provider ----------------
     Each auto-post notice becomes a notification item. They don't expire on a
     deadline like cards; they sit in the inbox until the user clears them by
     opening the Subscription page (which marks notices seen). msLeft is set
     from the notice time so newer notices sort first. */
  function registerAccountingNotifications(){
    if(typeof window.registerNotifyProvider !== 'function') return;
    window.registerNotifyProvider(()=>{
      return subNotices.map(n=>({
        id: 'accsub:' + n.id,
        kind: 'subscription',
        bucket: 'day',
        title: T('notify.subPosted').replace('{topic}', n.topic).replace('{period}', monthLabelOf(n.period)),
        subtitle: T('notify.subHint'),
        tag: T('tab.subscription'),
        roomName: '',
        msLeft: -(Date.now() - n.at),        // recent = closer to 0, sorts first
        color: '#C38D9E',
        ink: '#FFFFFF',
        onClick: ()=>{
          subPage = 'subscription';
          window.getModuleRender(ID)();
          if(typeof window.navigateToView === 'function') window.navigateToView({ type:'module', moduleId: ID });
        }
      }));
    });
  }

  // Opening the Subscription page acknowledges the notices.
  async function clearSubNotices(){
    if(!subNotices.length) return;
    subNotices = [];
    await saveMeta();
    if(typeof window.renderSidebar === 'function') window.renderSidebar();
  }

  /* ---------------- Subscription page ---------------- */
  function renderSubscriptionPage(body){
    clearSubNotices();   // seeing the page counts as reading the notices
    const rows = [...subs].sort((a,b)=> a.topic.localeCompare(b.topic));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-ledger-head">
          <h3 class="setting-title">${esc(T('sub.title'))}</h3>
          <button class="btn btn-primary" id="accSubAdd">${esc(T('sub.add'))}</button>
        </div>
        <p class="setting-desc acc-sub-note">${esc(T('sub.note'))}</p>
        <div class="acc-table-wrap">
          <table class="acc-table">
            <thead>
              <tr>
                <th>${esc(T('sub.topic'))}</th>
                <th>${esc(T('col.category'))}</th>
                <th class="acc-num">${esc(T('col.amount'))}</th>
                <th>${esc(T('sub.billingDay'))}</th>
                <th>${esc(T('sub.period'))}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map(subRowHtml).join('') : `<tr><td colspan="6" class="acc-empty">${esc(T('sub.empty'))}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;

    body.querySelector('#accSubAdd').addEventListener('click', ()=> openSubModal(null));
    body.querySelectorAll('[data-sub-edit]').forEach(el=>
      el.addEventListener('click', ()=> openSubModal(el.dataset.subEdit)));
    body.querySelectorAll('[data-sub-del]').forEach(el=>
      el.addEventListener('click', ()=> deleteSub(el.dataset.subDel)));
  }

  function subRowHtml(sub){
    const color = catColor('expense', sub.category);
    const rangeLabel = monthLabelOf(periodOf(sub.effective)) +
      (sub.end ? ' – ' + monthLabelOf(periodOf(sub.end)) : ' – ' + T('sub.ongoing'));
    return `<tr>
      <td class="acc-sub-topic">${esc(sub.topic)}</td>
      <td><span class="acc-cat" style="background:${color}">${esc(sub.category)}</span></td>
      <td class="acc-num acc-expense">-${esc(fmtAmount(sub.amount))}</td>
      <td class="acc-sub-day">${esc(T('sub.dayOf').replace('{d}', sub.billingDay))}</td>
      <td class="acc-sub-range">${esc(rangeLabel)}</td>
      <td class="acc-actions">
        <button class="acc-icon" data-sub-edit="${sub.id}" title="${esc(T('edit'))}">✎</button>
        <button class="acc-icon" data-sub-del="${sub.id}" title="${esc(T('delete'))}">✕</button>
      </td>
    </tr>`;
  }

  async function deleteSub(id){
    const sub = subs.find(s=> s.id === id);
    if(!sub) return;
    // Entries already posted are real history and stay; only the subscription
    // (future postings) is removed.
    if(!window.confirm(T('sub.delConfirm').replace('{topic}', sub.topic))) return;
    subs = subs.filter(s=> s.id !== id);
    await saveSubs();
    window.getModuleRender(ID)();
  }

  /* ---------------- Subscription modal ---------------- */
  function openSubModal(id){
    const sub = id ? subs.find(s=> s.id === id) : null;
    const thisMonth = currentPeriod() + '-01';
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.id = 'accSubModalOverlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(id ? T('sub.editTitle') : T('sub.addTitle'))}</h3>
          <button class="acc-modal-close" id="accSubClose">&times;</button>
        </div>
        <div class="acc-modal-body">
          <div class="acc-field">
            <label>${esc(T('sub.topic'))}</label>
            <input type="text" id="subTopic" value="${sub ? esc(sub.topic) : ''}" placeholder="${esc(T('sub.topicHint'))}">
          </div>
          <div class="acc-field">
            <label>${esc(T('col.category'))}</label>
            <select id="subCategory"></select>
          </div>
          <div class="acc-field">
            <label>${esc(T('col.amount'))}</label>
            <input type="number" id="subAmount" min="0" step="0.01" value="${sub ? sub.amount : ''}" placeholder="0.00">
          </div>
          <div class="acc-field">
            <label>${esc(T('sub.billingDay'))}</label>
            <input type="number" id="subDay" min="1" max="31" value="${sub ? sub.billingDay : 1}">
            <span class="acc-field-hint">${esc(T('sub.dayHint'))}</span>
          </div>
          <div class="acc-field">
            <label>${esc(T('sub.effective'))}</label>
            <input type="month" id="subEffective" value="${sub ? periodOf(sub.effective) : currentPeriod()}">
          </div>
          <div class="acc-field">
            <label>${esc(T('sub.end'))} <span class="acc-field-optional">${esc(T('sub.optional'))}</span></label>
            <input type="month" id="subEnd" value="${sub && sub.end ? periodOf(sub.end) : ''}">
            <span class="acc-field-hint">${esc(T('sub.endHint'))}</span>
          </div>
          <div class="acc-modal-err" id="accSubErr"></div>
        </div>
        <div class="acc-modal-foot">
          <button class="btn btn-ghost" id="accSubCancel">${esc(T('cancel'))}</button>
          <button class="btn btn-primary" id="accSubSave">${esc(T('save'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const catSel = overlay.querySelector('#subCategory');
    catSel.innerHTML = catNames('expense').map(n=>
      `<option value="${esc(n)}" ${sub && sub.category===n ? 'selected' : ''}>${esc(n)}</option>`).join('');

    const close = ()=> overlay.remove();
    overlay.querySelector('#accSubClose').addEventListener('click', close);
    overlay.querySelector('#accSubCancel').addEventListener('click', close);
    overlay.addEventListener('click', (ev)=>{ if(ev.target === overlay) close(); });

    overlay.querySelector('#accSubSave').addEventListener('click', async ()=>{
      const topic = overlay.querySelector('#subTopic').value.trim();
      const category = catSel.value;
      const amount = parseFloat(overlay.querySelector('#subAmount').value);
      const billingDay = parseInt(overlay.querySelector('#subDay').value, 10);
      const effMonth = overlay.querySelector('#subEffective').value;   // "YYYY-MM"
      const endMonth = overlay.querySelector('#subEnd').value;         // "" or "YYYY-MM"
      const errEl = overlay.querySelector('#accSubErr');

      if(!topic){ errEl.textContent = T('sub.err.topic'); return; }
      if(!category){ errEl.textContent = T('err.category'); return; }
      if(!Number.isFinite(amount) || amount <= 0){ errEl.textContent = T('err.amount'); return; }
      if(!Number.isInteger(billingDay) || billingDay < 1 || billingDay > 31){ errEl.textContent = T('sub.err.day'); return; }
      if(!effMonth){ errEl.textContent = T('sub.err.effective'); return; }
      if(endMonth && endMonth < effMonth){ errEl.textContent = T('sub.err.endBefore'); return; }

      const effective = effMonth + '-01';
      const end = endMonth ? endMonth + '-01' : null;

      if(id){
        const idx = subs.findIndex(s=> s.id === id);
        if(idx >= 0){
          // Editing effective backwards could re-open already-posted periods;
          // keep lastPostedPeriod so we never double-post history.
          subs[idx] = { ...subs[idx], topic, category, amount, billingDay, effective, end };
        }
      }else{
        subs.push({
          id: uid(), topic, category, amount, billingDay,
          effective, end, lastPostedPeriod: null
        });
      }
      await saveSubs();
      close();
      // Post immediately if the effective period is now or past — this is what
      // makes "set it to this month" post right away for testing.
      await syncSubscriptions();
      window.getModuleRender(ID)();
    });
  }

  /* ---------------- module i18n ---------------- */
  window.registerModuleI18n(ID, {
    th: {
      title: 'บัญชีรายรับรายจ่าย',
      crumb: 'บันทึกรายรับรายจ่ายส่วนตัว',
      'tab.summary': 'สรุป', 'tab.accounting': 'บัญชี', 'tab.subscription': 'รายจ่ายประจำ', 'tab.category': 'ตั้งค่าหมวดหมู่',
      'ledger.title': 'รายการทั้งหมด', 'ledger.add': 'เพิ่มรายการ', 'ledger.empty': 'ยังไม่มีรายการ กด "เพิ่มรายการ" เพื่อเริ่ม',
      'col.date': 'วันที่', 'col.type': 'ประเภท', 'col.category': 'หมวดหมู่', 'col.amount': 'จำนวนเงิน', 'col.detail': 'รายละเอียด',
      'type.income': 'รายรับ', 'type.expense': 'รายจ่าย',
      'total.income': 'รวมรายรับ', 'total.expense': 'รวมรายจ่าย', 'total.net': 'คงเหลือสุทธิ',
      'total.filtered': 'ตามตัวกรอง', 'total.grand': 'ทั้งหมด',
      'filter.dateFrom': 'ตั้งแต่วันที่', 'filter.dateTo': 'ถึงวันที่', 'filter.all': 'ทั้งหมด',
      'filter.gt': 'มากกว่า', 'filter.lt': 'น้อยกว่า', 'filter.eq': 'เท่ากับ', 'filter.between': 'อยู่ระหว่าง',
      'filter.value': 'จำนวนเงิน', 'filter.min': 'ต่ำสุด', 'filter.max': 'สูงสุด',
      'filter.title': 'ตัวกรอง', 'filter.clear': 'ล้างตัวกรอง', 'filter.none': 'ไม่มีรายการตรงกับตัวกรอง',
      'modal.add': 'เพิ่มรายการ', 'modal.edit': 'แก้ไขรายการ',
      'detail.hint': 'บันทึกเพิ่มเติม (ไม่บังคับ)',
      'err.date': 'กรุณาเลือกวันที่', 'err.category': 'กรุณาเลือกหมวดหมู่', 'err.amount': 'จำนวนเงินต้องมากกว่า 0',
      save: 'บันทึก', cancel: 'ยกเลิก', edit: 'แก้ไข', delete: 'ลบ', auto: 'อัตโนมัติ',
      'confirm.delete': 'ลบรายการนี้?',
      'cat.title': 'ตั้งค่าหมวดหมู่', 'cat.desc': 'เพิ่ม ลบ แก้ชื่อ และเลือกสีของแต่ละหมวดหมู่ · แยกฝั่งรายรับกับรายจ่าย',
      'cat.add': 'เพิ่มหมวดหมู่', 'cat.new': 'หมวดหมู่ใหม่', 'cat.none': 'ยังไม่มีหมวดหมู่',
      'cat.delConfirm': 'ลบหมวดหมู่ "{name}"?', 'cat.delUsed': 'หมวดหมู่ "{name}" มีรายการใช้อยู่ · ลบแล้วรายการเดิมจะยังอ้างชื่อนี้ ยืนยันลบ?',
      'cat.dup': 'มีหมวดหมู่ชื่อนี้อยู่แล้ว',
      'cat.delSubBlocked': 'ลบไม่ได้ — มีรายจ่ายประจำใช้หมวด "{name}" อยู่ · ลบรายจ่ายประจำนั้นก่อน แล้วค่อยลบหมวดหมู่',
      'auto': 'อัตโนมัติ', 'auto.hint': 'รายการนี้ถูกเพิ่มอัตโนมัติจากรายจ่ายประจำ',
      'io.exportTitle': 'ส่งออกบัญชี', 'io.importTitle': 'นำเข้าบัญชี',
      'io.desc': 'ส่งออกรายการบัญชีเป็น CSV (เปิดด้วย Excel ได้) หรือ JSON (สำรองครบทั้งหมวดหมู่และรายจ่ายประจำ)',
      'io.csv': 'ดาวน์โหลด CSV', 'io.json': 'ดาวน์โหลด JSON (สำรองบัญชี)',
      'io.importDesc': 'อัปโหลดไฟล์ CSV หรือ JSON เพื่อแทนที่รายการบัญชีทั้งหมด · CSV ต้องมีคอลัมน์ date, type, category, amount (detail และ source ไม่บังคับ)',
      'io.importBtn': 'ยืนยันนำเข้า', 'io.chooseFile': 'เลือกไฟล์', 'io.noFile': 'ยังไม่ได้เลือกไฟล์',
      'io.importDone': 'นำเข้าสำเร็จ', 'io.importFail': 'ไฟล์ไม่ถูกต้อง',
      'sub.title': 'รายจ่ายประจำ', 'sub.add': 'เพิ่มรายจ่ายประจำ', 'sub.empty': 'ยังไม่มีรายจ่ายประจำ',
      'sub.note': 'รายการที่ตั้งไว้จะถูกเพิ่มเข้าบัญชีอัตโนมัติเมื่อถึงงวด (คิดเป็นรายเดือน) · ถ้าเปิดแอปหลังจากผ่านไปหลายเดือน ระบบจะเพิ่มย้อนหลังให้ครบทุกงวด · ถ้ายกเลิกบริการแล้ว อย่าลืมมาลบที่นี่ รายการที่เพิ่มไปแล้วจะยังอยู่เป็นประวัติ',
      'sub.topic': 'หัวข้อ', 'sub.topicHint': 'เช่น Netflix, ค่าโทรศัพท์',
      'sub.billingDay': 'วันตัดบัตร', 'sub.dayOf': 'ทุกวันที่ {d}', 'sub.dayHint': 'ถ้าเดือนไหนไม่มีวันนี้ จะใช้วันสุดท้ายของเดือนแทน',
      'sub.period': 'ช่วงเวลา', 'sub.effective': 'เริ่มงวดแรก', 'sub.end': 'งวดสุดท้าย', 'sub.ongoing': 'ต่อเนื่อง',
      'sub.optional': '(ไม่บังคับ)', 'sub.endHint': 'ใส่เมื่อเป็นการผ่อนที่มีกำหนดจบ · เว้นว่างถ้าจ่ายต่อเนื่อง',
      'sub.addTitle': 'เพิ่มรายจ่ายประจำ', 'sub.editTitle': 'แก้ไขรายจ่ายประจำ',
      'sub.delConfirm': 'ลบรายจ่ายประจำ "{topic}"? รายการที่เพิ่มไปแล้วจะยังอยู่',
      'sub.err.topic': 'กรุณาใส่หัวข้อ', 'sub.err.day': 'วันตัดบัตรต้องอยู่ระหว่าง 1-31',
      'sub.err.effective': 'กรุณาเลือกเดือนที่เริ่ม', 'sub.err.endBefore': 'งวดสุดท้ายต้องไม่มาก่อนงวดแรก',
      'notify.subPosted': 'เพิ่ม "{topic}" งวด {period} เข้าบัญชีแล้ว',
      'notify.subHint': 'ถ้ายกเลิกบริการนี้แล้ว ลองเช็คและลบรายการ',
      'sum.title': 'สรุปภาพรวม', 'sum.year': 'ปี', 'sum.month': 'เดือน',
      'sum.monthIncome': 'รายรับเดือนนี้', 'sum.monthExpense': 'รายจ่ายเดือนนี้', 'sum.monthNet': 'คงเหลือเดือนนี้', 'sum.yearNet': 'คงเหลือทั้งปี',
      'sum.noData': 'ไม่มีข้อมูล',
      'sum.pieIncome': 'รายรับแยกตามหมวด', 'sum.pieExpense': 'รายจ่ายแยกตามหมวด',
      'sum.barMonth': 'รายรับ–รายจ่าย เดือนนี้', 'sum.lineYear': 'รายรับ–รายจ่าย ทั้งปี', 'sum.pieSub': 'รายจ่ายประจำ',
      'sum.diff': 'ส่วนต่าง', 'sum.pdf': 'ส่งออก PDF', 'sum.pdfTitle': 'สรุปบัญชี {month}', 'soon.summary': 'หน้าสรุปและกราฟจะมาในเฟสถัดไป',
    },
    en: {
      title: 'Accounting',
      crumb: 'Personal income and expense ledger',
      'tab.summary': 'Summary', 'tab.accounting': 'Ledger', 'tab.subscription': 'Subscriptions', 'tab.category': 'Categories',
      'ledger.title': 'All entries', 'ledger.add': 'Add entry', 'ledger.empty': 'No entries yet — tap "Add entry" to start',
      'col.date': 'Date', 'col.type': 'Type', 'col.category': 'Category', 'col.amount': 'Amount', 'col.detail': 'Detail',
      'type.income': 'Income', 'type.expense': 'Expense',
      'total.income': 'Total income', 'total.expense': 'Total expense', 'total.net': 'Net',
      'total.filtered': 'Filtered', 'total.grand': 'All entries',
      'filter.dateFrom': 'From', 'filter.dateTo': 'To', 'filter.all': 'All',
      'filter.gt': 'Greater than', 'filter.lt': 'Less than', 'filter.eq': 'Equal to', 'filter.between': 'Between',
      'filter.value': 'Amount', 'filter.min': 'Min', 'filter.max': 'Max',
      'filter.title': 'Filters', 'filter.clear': 'Clear filters', 'filter.none': 'No entries match the filters',
      'modal.add': 'Add entry', 'modal.edit': 'Edit entry',
      'detail.hint': 'Optional note',
      'err.date': 'Pick a date', 'err.category': 'Pick a category', 'err.amount': 'Amount must be above 0',
      save: 'Save', cancel: 'Cancel', edit: 'Edit', delete: 'Delete', auto: 'auto',
      'confirm.delete': 'Delete this entry?',
      'cat.title': 'Categories', 'cat.desc': 'Add, remove, rename and colour each category · income and expense kept apart',
      'cat.add': 'Add category', 'cat.new': 'New category', 'cat.none': 'No categories yet',
      'cat.delConfirm': 'Delete category "{name}"?', 'cat.delUsed': 'Category "{name}" is in use · existing entries will keep this name. Delete anyway?',
      'cat.dup': 'A category with this name already exists',
      'cat.delSubBlocked': 'Can\u2019t delete — a subscription still uses "{name}" · remove that subscription first',
      'auto': 'auto', 'auto.hint': 'This entry was added automatically from a subscription',
      'io.exportTitle': 'Export account', 'io.importTitle': 'Import account',
      'io.desc': 'Export the ledger as CSV (opens in Excel) or JSON (a full backup including categories and subscriptions)',
      'io.csv': 'Download CSV', 'io.json': 'Download JSON (account backup)',
      'io.importDesc': 'Upload a CSV or JSON file to replace all ledger entries · CSV needs columns date, type, category, amount (detail and source optional)',
      'io.importBtn': 'Apply import', 'io.chooseFile': 'Choose file', 'io.noFile': 'No file chosen',
      'io.importDone': 'Import complete', 'io.importFail': 'Invalid file',
      'sub.title': 'Subscriptions', 'sub.add': 'Add subscription', 'sub.empty': 'No subscriptions yet',
      'sub.note': 'Subscriptions post to the ledger automatically each period (monthly) · if you open the app months later, every missed period is posted retroactively · if you cancel a service, remember to remove it here — entries already posted stay as history',
      'sub.topic': 'Topic', 'sub.topicHint': 'e.g. Netflix, phone bill',
      'sub.billingDay': 'Billing day', 'sub.dayOf': 'Day {d}', 'sub.dayHint': 'Months without this day bill on their last day instead',
      'sub.period': 'Period', 'sub.effective': 'First period', 'sub.end': 'Last period', 'sub.ongoing': 'ongoing',
      'sub.optional': '(optional)', 'sub.endHint': 'Set for a fixed-term installment · leave blank for ongoing',
      'sub.addTitle': 'Add subscription', 'sub.editTitle': 'Edit subscription',
      'sub.delConfirm': 'Delete subscription "{topic}"? Entries already posted will remain',
      'sub.err.topic': 'Enter a topic', 'sub.err.day': 'Billing day must be 1-31',
      'sub.err.effective': 'Pick a start month', 'sub.err.endBefore': 'Last period must not precede the first',
      'notify.subPosted': 'Posted "{topic}" for {period} to the ledger',
      'notify.subHint': 'If you cancelled this service, check and remove the entry',
      'sum.title': 'Summary', 'sum.year': 'Year', 'sum.month': 'Month',
      'sum.monthIncome': 'Income this month', 'sum.monthExpense': 'Expense this month', 'sum.monthNet': 'Net this month', 'sum.yearNet': 'Net this year',
      'sum.noData': 'No data',
      'sum.pieIncome': 'Income by category', 'sum.pieExpense': 'Expense by category',
      'sum.barMonth': 'Income vs Expense (month)', 'sum.lineYear': 'Income vs Expense (year)', 'sum.pieSub': 'Subscriptions',
      'sum.diff': 'Difference', 'sum.pdf': 'Export PDF', 'sum.pdfTitle': 'Account Summary {month}', 'soon.summary': 'Summary and charts arrive in the next phase',
    }
  });
})();
