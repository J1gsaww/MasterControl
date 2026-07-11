/* ============================================================================
   My Diary — a personal planner module.

   One module, many sub-pages (built incrementally):
     Habit · Mood · Daily/Weekly/Monthly Reflection · Goal Planner ·
     My Diary · Setting

   Storage is split by month so each month loads on its own and, later, maps to
   one small Firebase document instead of one ever-growing blob:
     mod_diary_habits            habit definitions (stable across months)
     mod_diary_ticks_<YYYY-MM>   which days each habit was checked that month
     ...more keys per page, added as those pages are built

   Habit definitions are separate from the ticks: a habit is defined once, but
   checked independently every month. The monthly Goal is derived live — a
   percent habit recomputes against the real length of the open month, so a
   short month (Feb) naturally asks for fewer days.
   ========================================================================== */
(function(){
  const ID = 'diary';
  const K_HABITS = 'mod_diary_habits';
  const K_TICKS  = (period)=> 'mod_diary_ticks_' + period;   // period = "YYYY-MM"
  const K_WATER  = (period)=> 'mod_diary_water_' + period;    // { day: glasses(0-9) }
  const K_MOOD   = (period)=> 'mod_diary_mood_' + period;     // { day: {sleep,energy,stress,morning,evening,felt} }
  const K_MOODCFG = 'mod_diary_moodcfg';   // { feltColors: {key:color} } — user colour overrides for Today I Felt
  const K_REFLECT= (period)=> 'mod_diary_reflect_' + period;  // { day: {day1..6, grat[3], ratings{}, words} }
  const K_WEEKREFLECT = (period)=> 'mod_diary_weekreflect_' + period;  // { weekIndex: {highlight, leavingBehind, ...} }
  const K_MONTHREFLECT = (period)=> 'mod_diary_monthreflect_' + period;  // { milestones, notPlanned, obstacle, improve, thankYou, futureSelf }
  const K_BIGGOALS = 'mod_diary_biggoals';  // [ {id, goal, steps, challenges, motivation, targetDate, status} ] — not month-scoped
  const K_VISIONBOARDS = 'mod_diary_visionboards';  // [ {id, name, orient:'portrait'|'landscape', elements:[], createdAt} ] — max 5
  const K_GOALPLANS = 'mod_diary_goalplans';  // [ {id, name, ...form fields} ] — printable goal planner sheets, max 10
  const K_MONTHGOAL = (period)=> 'mod_diary_monthgoal_' + period;  // { goal, intentions:[3], focus:{personal,health,career,relation} } per month
  const K_DIARYBOOKS = 'mod_diary_books';  // [ {id, name, bg, pages:[htmlString], createdAt} ] — diary books, max 3

  const WATER_GOAL = 8;    // glasses that fill a day's circle
  const WATER_MAX = 9;     // 9th glass = over-goal highlight

  // ---- state ----
  let habits = [];        // [{id,name,kind,goalMode,goalPercent,goalDays,system,hidden}]
  let ticks = {};         // { habitId: [dayNumber,...] } for the open month
  let water = {};         // { day: glasses } for the open month
  let waterDay = 0;       // which day the 9-glass control edits (0 = init to today)
  let mood = {};          // { day: {sleep,energy,stress,morning,evening,felt} }
  let feltCfg = {};       // { feltKey: colorOverride } for Today I Felt
  let moodDay = 0;        // which day the Mood page edits (0 = init to today)
  let reflect = {};       // { day: {...text fields, grat:[], ratings:{}, words} }
  let reflectDay = 0;     // which day the Daily Reflection page edits
  let weekReflect = {};   // { weekIndex: {highlight, ...} }
  let weekReflectIdx = 0; // which week the Weekly Reflection page edits
  let monthReflect = {};  // { milestones, notPlanned, obstacle, improve, thankYou, futureSelf } for the open month
  let bigGoals = [];      // long-term goals, not month-scoped (max 10)
  let visionBoards = [];  // vision board canvases (max 5)
  let openBoardId = null; // when set, the Goal Planner shows that board's canvas editor
  let vbZoom = 1;         // canvas zoom (0.25–2)
  let vbSelId = null;     // selected element id in the open board
  let vbUndo = [];        // snapshots of elements JSON for undo (max 5)
  let vbKeyHandler = null; // active keydown listener for the editor
  let goalPlans = [];      // goal planner sheets (max 10)
  let openPlanId = null;   // when set, show that planner's form
  let monthGoal = {};      // the open month's goal record
  let monthGoalPeriod = null; // which month the Monthly Goal section is showing (defaults to current)
  let diaryBooks = [];     // diary books (max 3)
  let openBookId = null;   // when set, show that book's doc editor
  let openPageIdx = 0;     // which page of the open book is showing
  let docZoom = 1;         // doc editor zoom (0.5–2)
  let docSelId = null;     // selected floating element id in the doc
  let subPage = 'habit';  // which sub-page is showing
  let period = '';        // "YYYY-MM" currently open; defaults to current month

  const esc = (s)=> window.escapeHtml(String(s == null ? '' : s));
  const T = (k)=> window.moduleI18n(ID)(k);

  // ---- period helpers ----
  function currentPeriod(){ return window.localIso().slice(0, 7); }
  function yearOf(p){ return p.slice(0, 4); }
  function monthOf(p){ return parseInt(p.slice(5, 7), 10); }
  function daysInMonth(p){ return new Date(parseInt(yearOf(p),10), monthOf(p), 0).getDate(); }
  function monthLabel(p){ return window.monthName(monthOf(p)) + ' ' + yearOf(p); }

  // Calendar weeks (Mon–Sun) that the open month touches. Each returned week
  // gives its 1-based index and the day range that actually falls inside the
  // month, e.g. July 2026 (1st = Wed) → weeks [1-5],[6-12],[13-19],[20-26],[27-31].
  // Weeks at the edges may span another month; we count the whole week but label
  // only the in-month days.
  function weeksOfMonth(p){
    const year = parseInt(yearOf(p), 10);
    const month = monthOf(p);              // 1-based
    const last = daysInMonth(p);
    // JS getDay(): 0=Sun..6=Sat. Convert to Mon=0..Sun=6.
    const monIndex = (d)=> (new Date(year, month-1, d).getDay() + 6) % 7;

    const weeks = [];
    let dStart = 1;
    let widx = 1;
    while(dStart <= last){
      // The Monday-anchored week containing dStart ends on the coming Sunday.
      const offsetToSun = 6 - monIndex(dStart);
      const dEnd = Math.min(dStart + offsetToSun, last);
      weeks.push({ index: widx, from: dStart, to: dEnd });
      dStart = dEnd + 1;
      widx++;
    }
    return weeks;
  }
  // Is a given day of the open month still in the future? (can't tick ahead)
  function isFutureDay(day){
    const todayIso = window.localIso();
    const dayIso = period + '-' + String(day).padStart(2, '0');
    return dayIso > todayIso;
  }
  // Highest day the user may select/edit in the open month: today if it's the
  // current month, otherwise the whole month (past months fully editable),
  // and for future months nothing (0). Circles still render for all days.
  function maxSelectableDay(){
    const cur = currentPeriod();
    if(period < cur) return daysInMonth(period);   // past month: all days
    if(period > cur) return 0;                       // future month: none
    return parseInt(window.localIso().slice(8,10), 10);   // this month: up to today
  }
  // Highest month (1-12) selectable in the chosen year: past year → 12;
  // future year → 0; current year → the current month. Circles show all 12.
  function maxSelectableMonth(){
    const cur = currentPeriod();
    const curYear = cur.slice(0,4);
    const selYear = yearOf(period);
    if(selYear < curYear) return 12;
    if(selYear > curYear) return 0;
    return parseInt(cur.slice(5,7), 10);
  }

  // Highest week index the user may select: past month → all weeks; future
  // month → 0; current month → the week containing today.
  function maxSelectableWeek(){
    const weeks = weeksOfMonth(period);
    const cur = currentPeriod();
    if(period < cur) return weeks.length;
    if(period > cur) return 0;
    const today = parseInt(window.localIso().slice(8,10), 10);
    const w = weeks.find(wk=> today >= wk.from && today <= wk.to);
    return w ? w.index : weeks.length;
  }

  // ---- goal maths ----
  // A percent habit's goal is derived from the real month length; .5 rounds up.
  function goalDaysFor(habit){
    if(habit.goalMode === 'days') return habit.goalDays || 0;
    const pct = (habit.goalPercent || 0) / 100;
    return Math.round(daysInMonth(period) * pct);   // Math.round: >=.5 up, <.5 down
  }

  // ---- storage ----
  async function loadHabits(){
    const saved = await window.Store.get(K_HABITS);
    // Upgrade path: the very first seed shipped with only Mood Tracker. If we
    // find exactly that untouched state, replace it with the full default set —
    // the user hasn't added anything, so nothing of theirs is lost. Any richer
    // state means the user has their own habits; leave it alone.
    const isOldSeed = Array.isArray(saved) && saved.length === 1
      && saved[0] && saved[0].name === 'Mood Tracker' && saved[0].system;
    if(saved && Array.isArray(saved) && !isOldSeed){
      habits = saved;
    }else{
      // First run (or old single-Mood seed): seed the default habit set. Mood
      // Tracker is a system habit (can't be deleted, links to the Mood page
      // later). Goals match the user's paper sheet.
      habits = [
        makeHabit({ name: 'Mood Tracker',          kind: 'daily', goalMode: 'days', goalDays: 31, system: true }),
        makeHabit({ name: 'Wake up early',         kind: 'daily', goalMode: 'days', goalDays: 25 }),
        makeHabit({ name: 'Make a bed',            kind: 'daily', goalMode: 'days', goalDays: 20 }),
        makeHabit({ name: 'Take a 20 minute Walk', kind: 'daily', goalMode: 'days', goalDays: 20 }),
        makeHabit({ name: 'Workout',               kind: 'daily', goalMode: 'days', goalDays: 15 }),
        makeHabit({ name: 'Eat fruit/vegetable',   kind: 'daily', goalMode: 'days', goalDays: 25 }),
        makeHabit({ name: 'Read 15 minutes',       kind: 'daily', goalMode: 'days', goalDays: 31 }),
        makeHabit({ name: 'Meditation',            kind: 'daily', goalMode: 'days', goalDays: 31 }),
        makeHabit({ name: 'Walking a Dog',         kind: 'weekly', goalMode: 'percent', goalPercent: 100 }),
        makeHabit({ name: 'Self Reflection',       kind: 'weekly', goalMode: 'percent', goalPercent: 100 }),
        makeHabit({ name: 'Spend Time with Family',kind: 'weekly', goalMode: 'percent', goalPercent: 100 })
      ];
      await saveHabits();
    }
  }
  async function loadTicks(){
    const saved = await window.Store.get(K_TICKS(period));
    ticks = (saved && typeof saved === 'object') ? saved : {};
  }
  async function loadWater(){
    const saved = await window.Store.get(K_WATER(period));
    water = (saved && typeof saved === 'object') ? saved : {};
  }
  async function loadMood(){
    const saved = await window.Store.get(K_MOOD(period));
    mood = (saved && typeof saved === 'object') ? saved : {};
  }
  async function loadReflect(){
    const saved = await window.Store.get(K_REFLECT(period));
    reflect = (saved && typeof saved === 'object') ? saved : {};
  }
  async function saveReflect(){ await window.Store.set(K_REFLECT(period), reflect); }
  async function loadWeekReflect(){
    const saved = await window.Store.get(K_WEEKREFLECT(period));
    weekReflect = (saved && typeof saved === 'object') ? saved : {};
  }
  async function saveWeekReflect(){ await window.Store.set(K_WEEKREFLECT(period), weekReflect); }
  async function loadMonthReflect(){
    const saved = await window.Store.get(K_MONTHREFLECT(period));
    monthReflect = (saved && typeof saved === 'object') ? saved : {};
  }
  async function saveMonthReflect(){ await window.Store.set(K_MONTHREFLECT(period), monthReflect); }
  async function loadBigGoals(){
    const saved = await window.Store.get(K_BIGGOALS);
    bigGoals = Array.isArray(saved) ? saved : [];
  }
  async function saveBigGoals(){ await window.Store.set(K_BIGGOALS, bigGoals); }
  async function loadVisionBoards(){
    const saved = await window.Store.get(K_VISIONBOARDS);
    visionBoards = Array.isArray(saved) ? saved : [];
  }
  async function saveVisionBoards(){ await window.Store.set(K_VISIONBOARDS, visionBoards); }
  async function loadGoalPlans(){
    const saved = await window.Store.get(K_GOALPLANS);
    goalPlans = Array.isArray(saved) ? saved : [];
  }
  async function saveGoalPlans(){ await window.Store.set(K_GOALPLANS, goalPlans); }
  async function loadMonthGoal(){
    const saved = await window.Store.get(K_MONTHGOAL(monthGoalPeriod));
    monthGoal = (saved && typeof saved === 'object') ? saved : {};
  }
  async function saveMonthGoal(){ await window.Store.set(K_MONTHGOAL(monthGoalPeriod), monthGoal); }
  async function loadDiaryBooks(){
    const saved = await window.Store.get(K_DIARYBOOKS);
    diaryBooks = Array.isArray(saved) ? saved : [];
  }
  async function saveDiaryBooks(){ await window.Store.set(K_DIARYBOOKS, diaryBooks); }
  async function saveHabits(){ await window.Store.set(K_HABITS, habits); }
  async function saveTicks(){ await window.Store.set(K_TICKS(period), ticks); }
  async function saveWater(){ await window.Store.set(K_WATER(period), water); }
  async function saveMood(){ await window.Store.set(K_MOOD(period), mood); }
  async function loadFeltCfg(){
    const saved = await window.Store.get(K_MOODCFG);
    feltCfg = (saved && typeof saved === 'object' && saved.feltColors) ? saved.feltColors : {};
  }
  async function saveFeltCfg(){ await window.Store.set(K_MOODCFG, { feltColors: feltCfg }); }

  // The Mood Tracker tick mirrors reality: a day is ticked exactly when it has
  // at least one mood value. Logging adds the tick; clearing the last value
  // removes it. (The user can't tick this habit by hand — it's system-locked —
  // so auto-removing is safe.)
  function dayHasMood(day){
    const m = mood[day];
    return !!(m && Object.keys(m).length);
  }
  async function ensureMoodTick(day){
    const sys = habits.find(h=> h.system);
    if(!sys) return;
    const list = ticks[sys.id] || (ticks[sys.id] = []);
    if(!list.includes(day)){ list.push(day); await saveTicks(); }
  }
  async function removeMoodTick(day){
    const sys = habits.find(h=> h.system);
    if(!sys) return;
    const list = ticks[sys.id];
    if(!list) return;
    const idx = list.indexOf(day);
    if(idx >= 0){ list.splice(idx, 1); await saveTicks(); }
  }
  // Called after any mood change: sync the tick to whether the day still has mood.
  async function syncMoodTick(day){
    if(dayHasMood(day)) await ensureMoodTick(day);
    else await removeMoodTick(day);
  }

  function makeHabit(over){
    return Object.assign({
      id: 'h_' + Math.random().toString(36).slice(2, 9),
      name: '', kind: 'daily',
      goalMode: 'percent', goalPercent: 100, goalDays: 0,
      system: false, hidden: false
    }, over || {});
  }

  /* ================= module registration ================= */
  window.registerModule({
    id: ID,
    navLabel: { th: 'ไดอารี่ของฉัน', en: 'My Diary' },
    pageId: 'page-diary',

    async onInit(){
      period = currentPeriod();
      await loadHabits();
      await loadTicks();
      await loadWater();
      await loadMood();
      await loadFeltCfg();
    },

    mount(container){
      container.innerHTML = `
        <div class="topbar">
          <h1 data-diary="title">My Diary</h1>
          <div class="crumb" data-diary="crumb"></div>
        </div>
        <div class="content">
          <div class="acc-subnav diary-subnav" id="diarySubnav"></div>
          <div id="diaryBody"></div>
        </div>`;
      container.querySelector('#diarySubnav').addEventListener('click', (e)=>{
        const btn = e.target.closest('[data-subpage]');
        if(!btn) return;
        subPage = btn.dataset.subpage;
        this.render();
      });
    },

    render(){
      const head = document.querySelector('[data-diary="title"]');
      const crumb = document.querySelector('[data-diary="crumb"]');
      if(head) head.textContent = T('title');
      if(crumb) crumb.textContent = T('crumb');

      const nav = document.getElementById('diarySubnav');
      if(nav){
        const tabs = [
          ['habit', T('tab.habit')],
          ['mood', T('tab.mood')],
          ['dailyReflect', T('tab.dailyReflect')],
          ['weeklyReflect', T('tab.weeklyReflect')],
          ['monthlyReflect', T('tab.monthlyReflect')],
          ['goalPlanner', T('tab.goalPlanner')],
          ['diary', T('tab.diary')],
          ['summary', T('tab.summary')],
          ['setting', T('tab.setting')]
        ];
        nav.innerHTML = tabs.map(([id,label])=>
          `<button type="button" class="acc-subnav-btn ${id===subPage?'active':''}" data-subpage="${id}">${esc(label)}</button>`
        ).join('');
      }

      const body = document.getElementById('diaryBody');
      if(!body) return;
      if(subPage === 'habit') renderHabitPage(body);
      else if(subPage === 'mood') renderMoodPage(body);
      else if(subPage === 'dailyReflect') renderDailyReflectPage(body);
      else if(subPage === 'weeklyReflect') renderWeeklyReflectPage(body);
      else if(subPage === 'monthlyReflect') renderMonthlyReflectPage(body);
      else if(subPage === 'goalPlanner') renderGoalPlannerPage(body);
      else if(subPage === 'diary') renderDiaryBookPage(body);
      else if(subPage === 'summary') renderSummaryPage(body);
      else if(subPage === 'setting') renderSettingPage(body);
      else renderComingSoon(body, subPage);
    }
  });

  registerAccountingIndependentI18n();

  /* ================= Habit page (built piece by piece) ================= */
  async function renderHabitPage(body){
    // Ensure the open month's ticks + water are loaded before drawing.
    await loadTicks();
    await loadWater();
    // Default the water day to today if in the current month, else day 1.
    if(!waterDay || String(waterDay).length > 2){
      waterDay = (period === currentPeriod()) ? parseInt(window.localIso().slice(8,10),10) : 1;
    }
    if(waterDay > daysInMonth(period)) waterDay = daysInMonth(period);

    const years = availableYears();
    const months = Array.from({length:12}, (_,i)=> String(i+1).padStart(2,'0'));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('habit.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker">
              <span>${esc(T('sum.year'))}</span>
              <select id="diaryYearSel">
                ${years.map(y=> `<option value="${y}" ${y===yearOf(period)?'selected':''}>${y}</option>`).join('')}
              </select>
            </label>
            <label class="acc-sum-picker">
              <span>${esc(T('sum.month'))}</span>
              <select id="diaryMonthSel">
                ${months.map(m=> `<option value="${m}" ${m===period.slice(5,7)?'selected':''}>${esc(window.monthName(parseInt(m,10)))}</option>`).join('')}
              </select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="habitExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>

        <div id="diaryHabitBody"></div>
      </div>`;

    body.querySelector('#diaryYearSel').addEventListener('change', async (e)=>{
      period = e.target.value + '-' + period.slice(5,7);
      await renderHabitPage(body);
    });
    body.querySelector('#diaryMonthSel').addEventListener('change', async (e)=>{
      period = yearOf(period) + '-' + e.target.value;
      await renderHabitPage(body);
    });
    body.querySelector('#habitExport').addEventListener('click', ()=>{
      const panel = body.querySelector('.panel');
      printDiaryPanel(panel, T('habit.title') + ' — ' + monthLabel(period));
    });

    // The tables/charts get filled in the next pieces.
    const inner = body.querySelector('#diaryHabitBody');
    inner.innerHTML = `<div id="diaryDaily"></div><div id="diaryWeekly"></div>`;
    renderDailyTable(inner.querySelector('#diaryDaily'));
    renderWeeklyTable(inner.querySelector('#diaryWeekly'));
  }

  // Goal-vs-Done bar chart for a set of habits. For each habit: a full "goal"
  // bar behind a "done" bar, so you read progress at a glance. done/goal are
  // computed by the caller (daily counts days, weekly counts weeks).
  function goalVsDoneChart(items){
    if(!items.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'diary-chart';
    const per = 54;                       // horizontal slot per habit
    const W = Math.max(items.length * per, 120);
    const H = 150, padB = 44, padT = 16, padL = 6, padR = 6;
    const plotH = H - padB - padT;
    const maxVal = Math.max(...items.map(it=> Math.max(it.goal, it.done)), 1);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diary-chart-svg' });

    // Baseline.
    svg.appendChild(svgEl('line', { x1:padL, y1:padT+plotH, x2:W-padR, y2:padT+plotH, stroke:'var(--c-border)', 'stroke-width':1 }));

    items.forEach((it, i)=>{
      const cx = padL + i*per + per/2;
      const gw = 20, dw = 20, gap = 2;
      const goalH = (it.goal / maxVal) * plotH;
      const doneH = (it.done / maxVal) * plotH;
      // Goal bar (left, hollow-ish) + Done bar (right, filled).
      const gx = cx - gw - gap/2, dx = cx + gap/2;
      svg.appendChild(svgEl('rect', { x:gx, y:padT+plotH-goalH, width:gw, height:goalH, rx:3, fill:'#C97B54', opacity:'0.9' }));
      svg.appendChild(svgEl('rect', { x:dx, y:padT+plotH-doneH, width:dw, height:doneH, rx:3, fill:'#EFE0C9' }));
      // done value atop its bar.
      const vt = svgEl('text', { x:dx+dw/2, y:padT+plotH-doneH-4, 'text-anchor':'middle', 'font-size':'9', 'font-weight':'700', fill:'var(--c-muted)' });
      vt.textContent = it.done;
      svg.appendChild(vt);
      // habit label (wraps by truncation).
      const lt = svgEl('text', { x:cx, y:padT+plotH+16, 'text-anchor':'middle', 'font-size':'9', fill:'var(--c-muted)' });
      lt.textContent = it.name.length > 9 ? it.name.slice(0,8)+'…' : it.name;
      svg.appendChild(lt);
    });
    wrap.appendChild(svg);

    // Legend.
    const legend = document.createElement('div');
    legend.className = 'acc-legend acc-legend-row diary-chart-legend';
    legend.innerHTML =
      `<div class="acc-legend-item"><span class="acc-legend-dot" style="background:#C97B54"></span><span class="acc-legend-name">${esc(T('habit.goal'))}</span></div>` +
      `<div class="acc-legend-item"><span class="acc-legend-dot" style="background:#EFE0C9"></span><span class="acc-legend-name">${esc(T('habit.done'))}</span></div>`;
    wrap.appendChild(legend);
    return wrap;
  }

  const SVG_NS2 = 'http://www.w3.org/2000/svg';
  function svgEl(name, attrs){
    const el = document.createElementNS(SVG_NS2, name);
    for(const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  // Daily habits as a grid: name + one checkbox per real day of the month.
  // Future days are disabled (you can't tick ahead — that's the discipline).
  function renderDailyTable(host){
    const days = daysInMonth(period);
    const daily = habits.filter(h=> h.kind === 'daily' && !h.hidden);
    const todayIso = window.localIso();

    const dayHeaders = Array.from({length:days}, (_,i)=>
      `<th class="diary-day-col">${i+1}</th>`).join('');

    const rows = daily.map(h=>{
      const done = ticks[h.id] || [];
      const goal = goalDaysFor(h);
      const pct = goal > 0 ? Math.min(100, Math.round(done.length / goal * 100)) : 0;
      const cells = Array.from({length:days}, (_,i)=>{
        const day = i+1;
        const dayIso = period + '-' + String(day).padStart(2,'0');
        const future = dayIso > todayIso;
        const checked = done.includes(day);
        // A system habit (Mood Tracker) is never ticked here — it auto-ticks
        // when the user logs something on the Mood page. So its cells are always
        // read-only, marked as 'auto' rather than the future-day style.
        if(h.system){
          return `<td class="diary-check-cell">
            <button type="button" class="diary-check diary-check-auto ${checked?'checked':''}" disabled
              data-habit="${h.id}" data-day="${day}" aria-label="${day}"></button>
          </td>`;
        }
        return `<td class="diary-check-cell">
          <button type="button" class="diary-check ${checked?'checked':''}" ${future?'disabled':''}
            data-habit="${h.id}" data-day="${day}" aria-label="${day}"></button>
        </td>`;
      }).join('');
      return `<tr>
        <td class="diary-habit-name">${esc(h.name)}${h.system?` <span class="diary-sys-tag" title="${esc(T('habit.autoHint'))}">${esc(T('habit.auto'))}</span>`:''}</td>
        <td class="diary-progress-cell">
          <div class="diary-progress" title="${done.length}/${goal}">
            <div class="diary-progress-fill" data-fill="${h.id}" style="width:${pct}%"></div>
            <span class="diary-progress-txt" data-ptxt="${h.id}">${done.length}/${goal}</span>
          </div>
        </td>
        <td class="diary-goal-cell" data-goal="${h.id}">${goal}</td>
        ${cells}
      </tr>`;
    }).join('');

    host.innerHTML = `
      <div class="diary-section-head">
        <h4 class="diary-section-title">${esc(T('habit.daily'))}</h4>
      </div>
      <div class="diary-top-row">
        <div id="diaryDailyChart" class="diary-top-chart"></div>
        <div id="diaryWater" class="diary-top-water"></div>
      </div>
      ${daily.length ? `
        <div class="diary-table-scroll">
          <table class="diary-table">
            <thead>
              <tr>
                <th class="diary-habit-col">${esc(T('habit.name'))}</th>
                <th class="diary-progress-col">${esc(T('habit.progress'))}</th>
                <th class="diary-goal-col">${esc(T('habit.goal'))}</th>
                ${dayHeaders}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : `<p class="setting-desc">${esc(T('habit.noneDaily'))}</p>`}`;

    // Chart above the table: done = days ticked, goal = derived goal.
    const chartItems = daily.map(h=> ({ name: h.name, goal: goalDaysFor(h), done: (ticks[h.id]||[]).length }));
    const chart = goalVsDoneChart(chartItems);
    const chartHost = host.querySelector('#diaryDailyChart');
    if(chart) chartHost.appendChild(chart);

    // Water tracker sits to the right of the daily chart (above it on narrow).
    renderWater(host.querySelector('#diaryWater'));

    host.querySelectorAll('.diary-check:not([disabled])').forEach(btn=>{
      btn.addEventListener('click', ()=> toggleTick(btn.dataset.habit, parseInt(btn.dataset.day,10), btn));
    });
  }

  /* ---- Water tracker ---- */
  // Month-long row of day circles (fill = glasses/8, 9th glass highlights) plus
  // a 9-glass control for the selected day and a day picker. Clicking a circle
  // selects that day.
  function renderWater(host){
    if(!host) return;
    const days = daysInMonth(period);
    const maxDay = maxSelectableDay();
    if(!waterDay || waterDay > maxDay){ waterDay = maxDay > 0 ? maxDay : 1; }
    const sel = waterDay;
    const selGlasses = water[sel] || 0;

    // Month row of circles. Future days render (to show the month) but can't be
    // selected — you can only log up to today.
    const circles = Array.from({length:days}, (_,i)=>{
      const day = i+1;
      const g = water[day] || 0;
      const pct = Math.min(100, Math.round(g / WATER_GOAL * 100));
      const over = g >= WATER_MAX;
      const isSel = day === sel;
      const future = day > maxDay;
      return `<button type="button" class="water-day ${over?'is-over':''} ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''}
        data-water-day="${day}" title="${day}: ${g}/${WATER_GOAL}"
        style="--fill:${pct}%">
        <span class="water-day-num">${day}</span>
      </button>`;
    }).join('');

    // 9-glass control for the selected day.
    // Glasses 1–8 fill the goal; the 9th is a bonus, set apart with a divider
    // and a star so it reads as "extra" even before it's filled. A small number
    // under each glass helps count at a glance.
    const baseGlasses = Array.from({length:WATER_GOAL}, (_,i)=>{
      const n = i+1;
      const on = n <= selGlasses;
      return `<button type="button" class="water-glass ${on?'on':''}" data-glass="${n}" aria-label="${n}">
        <span class="water-glass-icon">💧</span><span class="water-glass-num">${n}</span>
      </button>`;
    }).join('');
    const ninthOn = selGlasses >= WATER_MAX;
    const bonusGlass = `<span class="water-bonus-sep" aria-hidden="true"></span>` +
      `<button type="button" class="water-glass water-glass-9 ${ninthOn?'water-glass-9-on':''}" data-glass="${WATER_MAX}" aria-label="${WATER_MAX}" title="${esc(T('water.bonusHint'))}">
        <span class="water-glass-icon">${ninthOn?'💧':'⭐'}</span><span class="water-glass-num water-glass-num-9">${WATER_MAX}</span>
      </button>`;

    host.innerHTML = `
      <div class="water-card">
        <div class="water-head">
          <h4 class="diary-section-title">${esc(T('water.title'))}</h4>
          <div class="water-head-right">
            ${selGlasses > 0 ? `<button type="button" class="mood-clear-btn" id="waterClear" title="${esc(T('mood.clear'))}">${esc(T('mood.clear'))}</button>` : ''}
            <label class="water-daysel">
              <span>${esc(T('water.day'))}</span>
              <select id="waterDaySel">
                ${Array.from({length:maxDay}, (_,i)=> `<option value="${i+1}" ${i+1===sel?'selected':''}>${i+1}</option>`).join('')}
              </select>
            </label>
          </div>
        </div>
        <div class="water-circles">${circles}</div>
        <div class="water-glasses" title="${esc(T('water.tapHint'))}">${baseGlasses}${bonusGlass}</div>
        <div class="water-bonus-note">${esc(T('water.bonusNote'))}</div>
        <div class="water-count">${selGlasses}/${WATER_GOAL} ${esc(T('water.glasses'))}${selGlasses>=WATER_MAX?` · ${esc(T('water.over'))}`:''}</div>
      </div>`;

    host.querySelector('#waterDaySel').addEventListener('change', (e)=>{
      waterDay = parseInt(e.target.value, 10);
      renderWater(host);
    });
    const clearBtn = host.querySelector('#waterClear');
    if(clearBtn) clearBtn.addEventListener('click', ()=> clearWater(host));
    host.querySelectorAll('[data-water-day]:not([disabled])').forEach(btn=>
      btn.addEventListener('click', ()=>{ waterDay = parseInt(btn.dataset.waterDay,10); renderWater(host); }));
    host.querySelectorAll('[data-glass]').forEach(btn=>
      btn.addEventListener('click', ()=> setWater(parseInt(btn.dataset.glass,10), host)));
  }

  async function clearWater(host){
    delete water[waterDay];
    await saveWater();
    renderWater(host);
  }

  // Tapping glass N sets the day's count to N; tapping the current count clears
  // down to N-1 (so tapping the last filled glass decrements).
  async function setWater(n, host){
    const cur = water[waterDay] || 0;
    const next = (n === cur) ? n - 1 : n;
    if(next <= 0) delete water[waterDay];
    else water[waterDay] = next;
    await saveWater();
    renderWater(host);
  }

  async function toggleTick(habitId, day, btn){
    const list = ticks[habitId] || (ticks[habitId] = []);
    const idx = list.indexOf(day);
    if(idx >= 0){ list.splice(idx, 1); btn.classList.remove('checked'); }
    else{ list.push(day); btn.classList.add('checked'); }
    await saveTicks();
    updateProgress(habitId);
    refreshDailyChart();
  }

  // Redraw only the daily chart (keeps ticking snappy, no table rebuild).
  function refreshDailyChart(){
    const host = document.getElementById('diaryDailyChart');
    if(!host) return;
    const daily = habits.filter(h=> h.kind === 'daily' && !h.hidden);
    const items = daily.map(h=> ({ name: h.name, goal: goalDaysFor(h), done: (ticks[h.id]||[]).length }));
    host.innerHTML = '';
    const chart = goalVsDoneChart(items);
    if(chart) host.appendChild(chart);
  }

  // Refresh the progress bar + goal cell for one habit without redrawing the
  // whole table (keeps ticking snappy).
  function updateProgress(habitId){
    const habit = habits.find(h=> h.id === habitId);
    if(!habit) return;
    const done = (ticks[habitId] || []).length;
    const goal = goalDaysFor(habit);
    const pct = goal > 0 ? Math.min(100, Math.round(done / goal * 100)) : 0;
    const fill = document.querySelector(`[data-fill="${habitId}"]`);
    const txt = document.querySelector(`[data-ptxt="${habitId}"]`);
    if(fill) fill.style.width = pct + '%';
    if(txt) txt.textContent = done + '/' + goal;
  }

  // Weekly habits: one checkbox per calendar week (Mon–Sun) the month touches.
  // Goal in "days" mode means "target number of weeks"; percent is of the week
  // count. Ticks store week indexes (1-based) in the same monthly tick store.
  function renderWeeklyTable(host){
    const weeks = weeksOfMonth(period);
    const weekly = habits.filter(h=> h.kind === 'weekly' && !h.hidden);

    const weekHeaders = weeks.map(w=>
      `<th class="diary-week-col" title="${T('habit.week')} ${w.index}">
        <div class="diary-week-idx">${w.index}</div>
        <div class="diary-week-range">${w.from}-${w.to}</div>
      </th>`).join('');

    const rows = weekly.map(h=>{
      const done = ticks[h.id] || [];
      const goal = weeklyGoalFor(h, weeks.length);
      const pct = goal > 0 ? Math.min(100, Math.round(done.length / goal * 100)) : 0;
      const cells = weeks.map(w=>{
        const checked = done.includes(w.index);
        // A week is tickable once its Monday-start (from-day) has arrived.
        const startIso = period + '-' + String(w.from).padStart(2,'0');
        const future = startIso > window.localIso();
        return `<td class="diary-check-cell">
          <button type="button" class="diary-check ${checked?'checked':''}" ${future?'disabled':''}
            data-habit="${h.id}" data-week="${w.index}" aria-label="${w.index}"></button>
        </td>`;
      }).join('');
      return `<tr>
        <td class="diary-habit-name">${esc(h.name)}</td>
        <td class="diary-progress-cell">
          <div class="diary-progress" title="${done.length}/${goal}">
            <div class="diary-progress-fill" data-fill="${h.id}" style="width:${pct}%"></div>
            <span class="diary-progress-txt" data-ptxt="${h.id}">${done.length}/${goal}</span>
          </div>
        </td>
        <td class="diary-goal-cell" data-goal="${h.id}">${goal}</td>
        ${cells}
      </tr>`;
    }).join('');

    host.innerHTML = `
      <div class="diary-section-head diary-section-head-weekly">
        <h4 class="diary-section-title">${esc(T('habit.weekly'))}</h4>
        <p class="diary-week-note">${esc(T('habit.weekNote'))}</p>
      </div>
      <div id="diaryWeeklyChart"></div>
      ${weekly.length ? `
        <div class="diary-table-scroll">
          <table class="diary-table diary-table-weekly">
            <thead>
              <tr>
                <th class="diary-habit-col">${esc(T('habit.name'))}</th>
                <th class="diary-progress-col">${esc(T('habit.progress'))}</th>
                <th class="diary-goal-col">${esc(T('habit.goal'))}</th>
                ${weekHeaders}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : `<p class="setting-desc">${esc(T('habit.noneWeekly'))}</p>`}`;

    const chartItems = weekly.map(h=> ({ name: h.name, goal: weeklyGoalFor(h, weeks.length), done: (ticks[h.id]||[]).length }));
    const chart = goalVsDoneChart(chartItems);
    const chartHost = host.querySelector('#diaryWeeklyChart');
    if(chart) chartHost.appendChild(chart);

    host.querySelectorAll('.diary-check:not([disabled])').forEach(btn=>{
      btn.addEventListener('click', ()=> toggleWeekTick(btn.dataset.habit, parseInt(btn.dataset.week,10), btn));
    });
  }

  // Weekly goal: days-mode value is a week target; percent is of week count.
  function weeklyGoalFor(habit, weekCount){
    if(habit.goalMode === 'days') return habit.goalDays || 0;
    return Math.round(weekCount * (habit.goalPercent || 0) / 100);
  }

  async function toggleWeekTick(habitId, weekIdx, btn){
    const list = ticks[habitId] || (ticks[habitId] = []);
    const idx = list.indexOf(weekIdx);
    if(idx >= 0){ list.splice(idx, 1); btn.classList.remove('checked'); }
    else{ list.push(weekIdx); btn.classList.add('checked'); }
    await saveTicks();
    // Weekly progress uses week count, recompute inline.
    const habit = habits.find(h=> h.id === habitId);
    const goal = weeklyGoalFor(habit, weeksOfMonth(period).length);
    const done = (ticks[habitId] || []).length;
    const pct = goal > 0 ? Math.min(100, Math.round(done / goal * 100)) : 0;
    const fill = document.querySelector(`[data-fill="${habitId}"]`);
    const txt = document.querySelector(`[data-ptxt="${habitId}"]`);
    if(fill) fill.style.width = pct + '%';
    if(txt) txt.textContent = done + '/' + goal;
    refreshWeeklyChart();
  }

  function refreshWeeklyChart(){
    const host = document.getElementById('diaryWeeklyChart');
    if(!host) return;
    const weekly = habits.filter(h=> h.kind === 'weekly' && !h.hidden);
    const wCount = weeksOfMonth(period).length;
    const items = weekly.map(h=> ({ name: h.name, goal: weeklyGoalFor(h, wCount), done: (ticks[h.id]||[]).length }));
    host.innerHTML = '';
    const chart = goalVsDoneChart(items);
    if(chart) host.appendChild(chart);
  }

  // Distinct years present in tick data plus the current year, newest first.
  // (For now just the current year until multi-month data exists.)
  function availableYears(){
    const set = new Set([ currentPeriod().slice(0,4), yearOf(period) ]);
    return [...set].sort((a,b)=> b.localeCompare(a));
  }

  function renderComingSoon(body, which){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-placeholder"><p>${esc(T('soon'))}</p></div>
      </div>`;
  }

  /* ================= Daily Reflection page ================= */
  const REFLECT_FIELDS = ['howDay','discovered','learned','goodThing','adversity'];  // grateful handled separately
  const REFLECT_RATINGS = ['personal','social','family'];

  function reflectOf(day){ return reflect[day] || {}; }

  async function renderDailyReflectPage(body){
    await loadReflect();
    const maxDay = maxSelectableDay();
    if(!reflectDay || reflectDay > maxDay){ reflectDay = maxDay > 0 ? maxDay : 1; }
    const days = daysInMonth(period);
    const years = availableYears();
    const months = Array.from({length:12}, (_,i)=> String(i+1).padStart(2,'0'));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('reflect.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="reflYearSel">${years.map(y=> `<option value="${y}" ${y===yearOf(period)?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('sum.month'))}</span>
              <select id="reflMonthSel">${months.map(m=> `<option value="${m}" ${m===period.slice(5,7)?'selected':''}>${esc(window.monthName(parseInt(m,10)))}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('water.day'))}</span>
              <select id="reflDaySel">${Array.from({length:maxDay}, (_,i)=> `<option value="${i+1}" ${i+1===reflectDay?'selected':''}>${i+1}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="reflExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>
        <div id="reflCircles"></div>
        <div id="reflBody"></div>
      </div>`;

    body.querySelector('#reflYearSel').addEventListener('change', async (e)=>{ period = e.target.value + '-' + period.slice(5,7); await renderDailyReflectPage(body); });
    body.querySelector('#reflMonthSel').addEventListener('change', async (e)=>{ period = yearOf(period) + '-' + e.target.value; await renderDailyReflectPage(body); });
    body.querySelector('#reflDaySel').addEventListener('change', (e)=>{ reflectDay = parseInt(e.target.value,10); renderReflectBody(body); });
    body.querySelector('#reflExport').addEventListener('click', ()=>{ printDiaryPanel(body.querySelector('.panel'), T('reflect.title') + ' — ' + monthLabel(period)); });

    renderReflectBody(body);
  }

  // A day "has reflection" if any text field, gratitude entry, rating or words
  // is filled — used to paint the yellow circle.
  function reflectHasData(day){
    const r = reflect[day];
    if(!r) return false;
    if(REFLECT_FIELDS.some(f=> r[f] && r[f].trim())) return true;
    if(r.grat && r.grat.some(g=> g && g.trim())) return true;
    if(r.ratings && Object.keys(r.ratings).length) return true;
    if(r.words && r.words.trim()) return true;
    return false;
  }

  function renderReflectCircles(body){
    const host = body.querySelector('#reflCircles');
    if(!host) return;
    const days = daysInMonth(period);
    const maxDay = maxSelectableDay();
    const circles = Array.from({length:days}, (_,i)=>{
      const day = i+1;
      const has = reflectHasData(day);
      const isSel = day === reflectDay;
      const future = day > maxDay;
      return `<button type="button" class="water-day refl-circle ${has?'has-data':''} ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''} data-refl-day="${day}" title="${day}"><span class="water-day-num">${day}</span></button>`;
    }).join('');
    host.innerHTML = `<div class="water-circles refl-circles">${circles}</div>`;
    host.querySelectorAll('[data-refl-day]:not([disabled])').forEach(c=> c.addEventListener('click', ()=>{
      reflectDay = parseInt(c.dataset.reflDay,10);
      const sel = body.querySelector('#reflDaySel'); if(sel) sel.value = reflectDay;
      renderReflectBody(body);
    }));
  }

  function renderReflectBody(body){
    renderReflectCircles(body);
    const host = body.querySelector('#reflBody');
    if(!host) return;
    const r = reflectOf(reflectDay);
    const grat = r.grat || ['','',''];

    const textField = (key, rows=2)=> `
      <div class="refl-field">
        <label class="refl-label">${esc(T('reflect.'+key))}</label>
        <textarea class="refl-input" data-refl="${key}" rows="${rows}" placeholder="${esc(T('reflect.ph'))}">${esc(r[key] || '')}</textarea>
      </div>`;

    host.innerHTML = `
      ${textField('howDay')}
      ${textField('discovered')}
      ${textField('learned')}
      <div class="refl-field">
        <label class="refl-label">${esc(T('reflect.grateful'))}</label>
        <div class="refl-grat">
          ${grat.map((g,i)=> `<input type="text" class="refl-grat-input" data-grat="${i}" placeholder="${i+1}." value="${esc(g)}">`).join('')}
        </div>
      </div>
      <div class="refl-pair">
        ${textField('goodThing')}
        ${textField('adversity')}
      </div>
      <div class="refl-pair refl-pair-bottom">
        <div class="refl-field">
          <div class="refl-label-row">
            <label class="refl-label">${esc(T('reflect.ratingsTitle'))}</label>
            ${(r.ratings && Object.keys(r.ratings).length) ? `<button type="button" class="mood-clear-btn" id="reflRatingClear" title="${esc(T('mood.clear'))}">${esc(T('mood.clear'))}</button>` : ''}
          </div>
          <div class="refl-ratings">
            ${REFLECT_RATINGS.map(rk=> ratingRow(rk, (r.ratings||{})[rk] || 0)).join('')}
          </div>
        </div>
        <div class="refl-field refl-words">
          <label class="refl-label">${esc(T('reflect.words'))}</label>
          <textarea class="refl-input" data-refl="words" rows="6" placeholder="${esc(T('reflect.ph'))}">${esc(r.words || '')}</textarea>
        </div>
      </div>`;

    wireReflectInputs(host, body);
  }

  // A 5-star row where each star has a left (half) and right (full) hit zone.
  function ratingRow(key, value){
    const stars = Array.from({length:5}, (_,i)=>{
      const pos = i+1;                       // 1..5
      const full = value >= pos;
      const half = !full && value >= pos - 0.5;
      const cls = full ? 'full' : (half ? 'half' : '');
      return `<span class="refl-star ${cls}" data-star="${pos}" data-key="${key}">
        <span class="refl-star-hit refl-star-half" data-val="${pos-0.5}"></span>
        <span class="refl-star-hit refl-star-full" data-val="${pos}"></span>
      </span>`;
    }).join('');
    return `<div class="refl-rating-row">
      <span class="refl-rating-name">${esc(T('reflect.rating.'+key))}</span>
      <span class="refl-stars" data-rating="${key}">${stars}</span>
      <span class="refl-rating-val">${value ? value : ''}</span>
    </div>`;
  }

  function wireReflectInputs(host, body){
    // Text fields (debounced, no re-render → keep focus).
    host.querySelectorAll('[data-refl]').forEach(ta=>{
      let timer = null;
      ta.addEventListener('input', ()=>{ clearTimeout(timer); timer = setTimeout(()=> saveReflectField(ta.dataset.refl, ta.value), 500); });
      ta.addEventListener('blur', ()=>{ clearTimeout(timer); saveReflectField(ta.dataset.refl, ta.value); });
    });
    // Gratitude 3 inputs.
    host.querySelectorAll('[data-grat]').forEach(inp=>{
      let timer = null;
      const commit = ()=> saveReflectGrat(parseInt(inp.dataset.grat,10), inp.value);
      inp.addEventListener('input', ()=>{ clearTimeout(timer); timer = setTimeout(commit, 500); });
      inp.addEventListener('blur', ()=>{ clearTimeout(timer); commit(); });
    });
    // Star hit-zones (half / full).
    host.querySelectorAll('.refl-star-hit').forEach(hit=>{
      hit.addEventListener('click', ()=>{
        const star = hit.closest('.refl-star');
        const key = star.dataset.key;
        const val = parseFloat(hit.dataset.val);
        saveReflectRating(key, val, body);
      });
    });
    // Clear all ratings for the day.
    const rClear = host.querySelector('#reflRatingClear');
    if(rClear) rClear.addEventListener('click', ()=> clearReflectRatings(body));
  }

  async function clearReflectRatings(body){
    const cur = reflectOf(reflectDay);
    delete cur.ratings;
    commitReflect(cur);
    await saveReflect();
    renderReflectBody(body);
  }

  async function saveReflectField(key, text){
    const cur = reflectOf(reflectDay);
    if(text.trim() === ''){ delete cur[key]; } else { cur[key] = text; }
    commitReflect(cur);
    await saveReflect();
    renderReflectCircles(bodyOfReflect());   // update the yellow circle only
  }
  async function saveReflectGrat(idx, text){
    const cur = reflectOf(reflectDay);
    const grat = cur.grat || ['','',''];
    grat[idx] = text;
    if(grat.some(g=> g && g.trim())) cur.grat = grat; else delete cur.grat;
    commitReflect(cur);
    await saveReflect();
    renderReflectCircles(bodyOfReflect());
  }
  async function saveReflectRating(key, val, body){
    const cur = reflectOf(reflectDay);
    const ratings = cur.ratings || {};
    // Tapping the same value clears it.
    if(ratings[key] === val) delete ratings[key]; else ratings[key] = val;
    if(Object.keys(ratings).length) cur.ratings = ratings; else delete cur.ratings;
    commitReflect(cur);
    await saveReflect();
    renderReflectBody(body);   // re-render to repaint stars
  }
  function commitReflect(cur){
    if(Object.keys(cur).length) reflect[reflectDay] = cur; else delete reflect[reflectDay];
  }
  // The reflect body lives under #jigsawRoot; grab it for circle-only refreshes.
  function bodyOfReflect(){ return document.getElementById('diaryBody'); }

  /* ================= Weekly Reflection page ================= */
  const WEEK_LEFT = ['leavingBehind','weeklyWin','lesson'];       // The Discovery
  const WEEK_RIGHT = ['wordsNext','intentions','noteToSelf'];     // Looking Forward

  function weekReflectOf(idx){ return weekReflect[idx] || {}; }

  async function renderWeeklyReflectPage(body){
    await loadWeekReflect();
    const weeks = weeksOfMonth(period);
    const maxWeek = maxSelectableWeek();
    if(!weekReflectIdx || weekReflectIdx > maxWeek){ weekReflectIdx = maxWeek > 0 ? maxWeek : 1; }
    const years = availableYears();
    const months = Array.from({length:12}, (_,i)=> String(i+1).padStart(2,'0'));
    const weekOpts = weeks.filter(w=> w.index <= maxWeek).map(w=>
      `<option value="${w.index}" ${w.index===weekReflectIdx?'selected':''}>${T('week.label').replace('{n}', w.index)} (${w.from}-${w.to})</option>`).join('');

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('wreflect.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="wreflYearSel">${years.map(y=> `<option value="${y}" ${y===yearOf(period)?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('sum.month'))}</span>
              <select id="wreflMonthSel">${months.map(m=> `<option value="${m}" ${m===period.slice(5,7)?'selected':''}>${esc(window.monthName(parseInt(m,10)))}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('habit.week'))}</span>
              <select id="wreflWeekSel">${weekOpts}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="wreflExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>
        <p class="setting-desc">${esc(T('wreflect.desc'))}</p>
        <div id="wreflCircles"></div>
        <div id="wreflBody"></div>
      </div>`;

    body.querySelector('#wreflYearSel').addEventListener('change', async (e)=>{ period = e.target.value + '-' + period.slice(5,7); weekReflectIdx = 0; await renderWeeklyReflectPage(body); });
    body.querySelector('#wreflMonthSel').addEventListener('change', async (e)=>{ period = yearOf(period) + '-' + e.target.value; weekReflectIdx = 0; await renderWeeklyReflectPage(body); });
    body.querySelector('#wreflWeekSel').addEventListener('change', (e)=>{ weekReflectIdx = parseInt(e.target.value,10); renderWeekReflectBody(body); });
    body.querySelector('#wreflExport').addEventListener('click', ()=> openReflectExportModal(async (scope)=>{
      if(scope === 'month'){ printDiaryPanel(body.querySelector('.panel'), T('wreflect.title') + ' — ' + monthLabel(period)); return; }
      await exportWeeklyYear(yearOf(period));
    }));

    renderWeekReflectBody(body);
  }

  function weekReflectHasData(idx){
    const w = weekReflect[idx];
    if(!w) return false;
    return ['highlight', ...WEEK_LEFT, ...WEEK_RIGHT].some(f=> w[f] && w[f].trim());
  }

  function renderWeekReflectCircles(body){
    const host = body.querySelector('#wreflCircles');
    if(!host) return;
    const weeks = weeksOfMonth(period);
    const maxWeek = maxSelectableWeek();
    const circles = weeks.map(w=>{
      const has = weekReflectHasData(w.index);
      const isSel = w.index === weekReflectIdx;
      const future = w.index > maxWeek;
      return `<button type="button" class="wrefl-week-circle ${has?'has-data':''} ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''} data-wrefl-week="${w.index}" title="${T('week.label').replace('{n}', w.index)} (${w.from}-${w.to})">
        <span class="wrefl-week-n">${T('week.short').replace('{n}', w.index)}</span>
        <span class="wrefl-week-range">${w.from}-${w.to}</span>
      </button>`;
    }).join('');
    host.innerHTML = `<div class="wrefl-weeks">${circles}</div>`;
    host.querySelectorAll('[data-wrefl-week]:not([disabled])').forEach(c=> c.addEventListener('click', ()=>{
      weekReflectIdx = parseInt(c.dataset.wreflWeek,10);
      const sel = body.querySelector('#wreflWeekSel'); if(sel) sel.value = weekReflectIdx;
      renderWeekReflectBody(body);
    }));
  }

  function renderWeekReflectBody(body){
    renderWeekReflectCircles(body);
    const host = body.querySelector('#wreflBody');
    if(!host) return;
    const w = weekReflectOf(weekReflectIdx);

    const field = (key)=> `
      <div class="refl-field">
        <label class="refl-label">${esc(T('wreflect.'+key))}</label>
        <textarea class="refl-input" data-wrefl="${key}" rows="3" placeholder="${esc(T('reflect.ph'))}">${esc(w[key] || '')}</textarea>
      </div>`;

    host.innerHTML = `
      ${field('highlight')}
      <div class="refl-pair wrefl-pair">
        <div class="wrefl-col">
          <h4 class="wrefl-col-title">${esc(T('wreflect.discovery'))}</h4>
          ${WEEK_LEFT.map(field).join('')}
        </div>
        <div class="wrefl-col">
          <h4 class="wrefl-col-title">${esc(T('wreflect.forward'))}</h4>
          ${WEEK_RIGHT.map(field).join('')}
        </div>
      </div>`;

    host.querySelectorAll('[data-wrefl]').forEach(ta=>{
      let timer = null;
      ta.addEventListener('input', ()=>{ clearTimeout(timer); timer = setTimeout(()=> saveWeekReflectField(ta.dataset.wrefl, ta.value), 500); });
      ta.addEventListener('blur', ()=>{ clearTimeout(timer); saveWeekReflectField(ta.dataset.wrefl, ta.value); });
    });
  }

  async function saveWeekReflectField(key, text){
    const cur = weekReflectOf(weekReflectIdx);
    if(text.trim() === ''){ delete cur[key]; } else { cur[key] = text; }
    if(Object.keys(cur).length) weekReflect[weekReflectIdx] = cur; else delete weekReflect[weekReflectIdx];
    await saveWeekReflect();
    renderWeekReflectCircles(bodyOfReflect());   // update yellow circle only
  }

  /* ================= Monthly Reflection page ================= */
  // Six fields arranged as three rows of two (left, right).
  const MONTH_ROWS = [
    ['milestones','notPlanned'],
    ['obstacle','improve'],
    ['thankYou','futureSelf']
  ];

  async function renderMonthlyReflectPage(body){
    await loadMonthReflect();
    const years = availableYears();
    const months = Array.from({length:12}, (_,i)=> String(i+1).padStart(2,'0'));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('mreflect.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="mreflYearSel">${years.map(y=> `<option value="${y}" ${y===yearOf(period)?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('sum.month'))}</span>
              <select id="mreflMonthSel">${months.map(m=> `<option value="${m}" ${m===period.slice(5,7)?'selected':''}>${esc(window.monthName(parseInt(m,10)))}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="mreflExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>
        <div id="mreflCircles"></div>
        <div id="mreflBody"></div>
      </div>`;

    body.querySelector('#mreflYearSel').addEventListener('change', async (e)=>{ period = e.target.value + '-' + period.slice(5,7); await renderMonthlyReflectPage(body); });
    body.querySelector('#mreflMonthSel').addEventListener('change', async (e)=>{ period = yearOf(period) + '-' + e.target.value; await renderMonthlyReflectPage(body); });
    body.querySelector('#mreflExport').addEventListener('click', ()=> openReflectExportModal(async (scope)=>{
      if(scope === 'month'){ printDiaryPanel(body.querySelector('.panel'), T('mreflect.title') + ' — ' + monthLabel(period)); return; }
      await exportMonthlyYear(yearOf(period));
    }));

    renderMonthReflectCircles(body);
    renderMonthReflectBody(body);
  }

  // A month "has reflection" if any of the six fields is filled. Needs to peek
  // at each month's own storage key, so this reads them for the chosen year.
  async function monthReflectHasData(monthNum){
    const p = yearOf(period) + '-' + String(monthNum).padStart(2,'0');
    const saved = await window.Store.get(K_MONTHREFLECT(p));
    if(!saved || typeof saved !== 'object') return false;
    return Object.values(saved).some(v=> v && String(v).trim());
  }

  async function renderMonthReflectCircles(body){
    const host = body.querySelector('#mreflCircles');
    if(!host) return;
    const maxMonth = maxSelectableMonth();
    const selMonth = parseInt(period.slice(5,7), 10);
    // Check which months have data (parallel reads).
    const flags = await Promise.all(Array.from({length:12}, (_,i)=> monthReflectHasData(i+1)));
    const circles = Array.from({length:12}, (_,i)=>{
      const m = i+1;
      const has = flags[i];
      const isSel = m === selMonth;
      const future = m > maxMonth;
      return `<button type="button" class="water-day mrefl-circle ${has?'has-data':''} ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''} data-mrefl-month="${m}" title="${esc(window.monthName(m))}"><span class="water-day-num">${m}</span></button>`;
    }).join('');
    host.innerHTML = `<div class="water-circles mrefl-circles">${circles}</div>`;
    host.querySelectorAll('[data-mrefl-month]:not([disabled])').forEach(c=> c.addEventListener('click', async ()=>{
      period = yearOf(period) + '-' + String(c.dataset.mreflMonth).padStart(2,'0');
      await renderMonthlyReflectPage(body);
    }));
  }

  function renderMonthReflectBody(body){
    const host = body.querySelector('#mreflBody');
    if(!host) return;
    const r = monthReflect;

    const field = (key)=> `
      <div class="refl-field">
        <label class="refl-label">${esc(T('mreflect.'+key))}</label>
        <textarea class="refl-input" data-mrefl="${key}" rows="3" placeholder="${esc(T('reflect.ph'))}">${esc(r[key] || '')}</textarea>
      </div>`;

    host.innerHTML = MONTH_ROWS.map(row=>
      `<div class="refl-pair mrefl-pair">${row.map(field).join('')}</div>`).join('');

    host.querySelectorAll('[data-mrefl]').forEach(ta=>{
      let timer = null;
      ta.addEventListener('input', ()=>{ clearTimeout(timer); timer = setTimeout(()=> saveMonthReflectField(ta.dataset.mrefl, ta.value), 500); });
      ta.addEventListener('blur', ()=>{ clearTimeout(timer); saveMonthReflectField(ta.dataset.mrefl, ta.value); });
    });
  }

  async function saveMonthReflectField(key, text){
    if(text.trim() === ''){ delete monthReflect[key]; } else { monthReflect[key] = text; }
    await saveMonthReflect();
    // Refresh circles so the current month's yellow state stays accurate.
    const host = document.getElementById('diaryBody');
    if(host) renderMonthReflectCircles(host);
  }

  /* ================= Goal Planner page ================= */
  // A4 at 96dpi. The canvas keeps this aspect; elements live in these coords.
  const A4 = { portrait: { w: 794, h: 1123 }, landscape: { w: 1123, h: 794 } };
  const VBOARD_MAX = 5;

  function makeBoard(over){
    return Object.assign({
      id: 'vb_' + Math.random().toString(36).slice(2, 9),
      name: '', orient: 'portrait', elements: [], createdAt: Date.now()
    }, over || {});
  }

  async function renderGoalPlannerPage(body){
    await loadVisionBoards();
    await loadGoalPlans();
    // If a vision board is open, show its canvas editor.
    if(openBoardId){
      const board = visionBoards.find(b=> b.id === openBoardId);
      if(board){ renderBoardEditor(body, board); return; }
      openBoardId = null;
    }
    // If a goal planner sheet is open, show its form.
    if(openPlanId){
      const plan = goalPlans.find(p=> p.id === openPlanId);
      if(plan){ renderPlanForm(body, plan); return; }
      openPlanId = null;
    }
    // Otherwise show all three: Vision Board + Goal Planner sheets + Monthly Goal.
    body.innerHTML = `<div id="vbSection"></div><div id="planSection" style="margin-top:20px;"></div><div id="monthGoalSection" style="margin-top:20px;"></div>`;
    renderGoalGallery(body.querySelector('#vbSection'));
    renderPlanGallery(body.querySelector('#planSection'));
    if(!monthGoalPeriod) monthGoalPeriod = currentPeriod();
    await renderMonthGoalSection(body.querySelector('#monthGoalSection'));
  }

  function renderGoalGallery(body){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="vb-section-head">
          <div>
            <h3 class="setting-title">${esc(T('vb.title'))}</h3>
            <p class="setting-desc">${esc(T('vb.desc'))}</p>
          </div>
          <button type="button" class="btn btn-primary" id="vbAddBtn" ${visionBoards.length>=VBOARD_MAX?'disabled':''}>${esc(T('vb.add'))}</button>
        </div>
        <div class="vb-count">${visionBoards.length}/${VBOARD_MAX}</div>
        <div id="vbGallery"></div>
      </div>`;
    body.querySelector('#vbAddBtn').addEventListener('click', ()=>{ if(visionBoards.length<VBOARD_MAX) openBoardCreateModal(body); });
    renderVbGallery(body);
  }

  function renderVbGallery(body){
    const host = body.querySelector('#vbGallery');
    if(!host) return;
    if(!visionBoards.length){
      host.innerHTML = `<p class="setting-desc">${esc(T('vb.none'))}</p>`;
      return;
    }
    host.innerHTML = `<div class="vb-grid">${visionBoards.map(vbThumbCard).join('')}</div>`;
    host.querySelectorAll('[data-vb-open]').forEach(c=> c.addEventListener('click', async ()=>{ openBoardId = c.dataset.vbOpen; const db = document.getElementById('diaryBody'); await renderGoalPlannerPage(db); }));
    host.querySelectorAll('[data-vb-del]').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); deleteBoard(b.dataset.vbDel, document.getElementById('diaryBody')); }));
    host.querySelectorAll('[data-vb-export]').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); exportVisionBoard(b.dataset.vbExport); }));
  }

  // A gallery card. The thumbnail mirrors the board's orientation; for portrait
  // boards we crop the top (per the spec), landscape shows the whole thing.
  function vbThumbCard(b){
    const dim = A4[b.orient] || A4.portrait;
    // Thumb width in px (matches CSS): portrait square crops top; landscape full.
    // We scale a mini A4 down to the thumb width so elements sit in real ratio.
    const thumbW = 150;
    const scale = thumbW / dim.w;
    const bg = b.bgImage ? `url('${b.bgImage}') center/cover no-repeat` : (b.bg || '#FFFFFF');
    const mini = `<div class="vb-thumb-canvas" style="width:${dim.w}px; height:${dim.h}px; background:${b.bgImage ? bg : esc(bg)}; transform:scale(${scale}); transform-origin:top left;">${b.elements.map(thumbEl).join('')}</div>`;
    const hasContent = b.elements.length || b.bgImage;
    return `<div class="vb-card" data-vb-open="${b.id}">
      <div class="vb-thumb vb-thumb-${b.orient}">
        <div class="vb-thumb-inner">${hasContent ? mini : `<span class="vb-thumb-empty">${esc(T('vb.empty'))}</span>`}</div>
      </div>
      <div class="vb-card-foot">
        <span class="vb-card-name">${esc(b.name || T('vb.untitled'))}</span>
        <div class="vb-card-actions">
          <button type="button" class="goal-del-btn" data-vb-export="${b.id}" title="${esc(T('exp.button'))}">🖨️</button>
          <button type="button" class="goal-del-btn" data-vb-del="${b.id}" title="${esc(T('delete'))}">🗑️</button>
        </div>
      </div>
    </div>`;
  }

  // A static (non-interactive) copy of an element for the thumbnail.
  function thumbEl(el){
    const rot = el.rotation || 0;
    const common = `position:absolute; left:${el.x}px; top:${el.y}px; width:${el.w}px; height:${el.h}px; transform:rotate(${rot}deg);`;
    const stroke = el.strokeW ? `border:${el.strokeW}px solid ${el.color};` : '';
    const shadow = el.shadow ? 'filter:drop-shadow(0 4px 6px rgba(0,0,0,0.35));' : '';
    const tStyle = (el.type==='text'||el.type==='textbox') ? `font-weight:${el.bold?'700':'400'}; font-style:${el.italic?'italic':'normal'}; text-decoration:${el.underline?'underline':'none'}; ${el.font?`font-family:${el.font};`:''}` : '';
    if(el.type === 'rect') return `<div style="${common} background:${el.fill}; ${stroke} ${shadow} border-radius:4px;"></div>`;
    if(el.type === 'ellipse') return `<div style="${common} background:${el.fill}; ${stroke} ${shadow} border-radius:50%;"></div>`;
    if(el.type === 'text') return `<div style="${common} color:${el.color}; font-size:${el.fontSize}px; display:flex; align-items:center; justify-content:${alignFlex(el.align)}; text-align:${el.align||'left'}; ${tStyle} ${shadow} overflow:hidden;">${esc(el.text||'')}</div>`;
    if(el.type === 'textbox') return `<div style="${common} background:${el.fill}; color:${el.color}; font-size:${el.fontSize}px; text-align:${el.align||'left'}; padding:8px 10px; box-sizing:border-box; border-radius:6px; ${tStyle} ${stroke} ${shadow} overflow:hidden;">${esc(el.text||'')}</div>`;
    if(el.type === 'image') return `<img src="${esc(el.src||'')}" style="${common} object-fit:fill; opacity:${el.opacity!=null?el.opacity:1}; ${shadow}" alt="">`;
    if(el.type === 'emoji') return `<div style="${common} font-size:${el.fontSize||64}px; display:flex; align-items:center; justify-content:center; ${shadow}">${esc(el.text||'')}</div>`;
    return '';
  }

  function openBoardCreateModal(body){
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(T('vb.newBoard'))}</h3>
          <button type="button" class="acc-modal-close" id="vbmClose">✕</button>
        </div>
        <div class="acc-modal-body">
          <label class="goal-modal-label">${esc(T('vb.name'))}</label>
          <input type="text" id="vbmName" class="goal-input" placeholder="${esc(T('vb.namePh'))}">
          <label class="goal-modal-label">${esc(T('vb.orient'))}</label>
          <div class="vb-orient-pick" id="vbmOrient">
            <button type="button" class="vb-orient-btn active" data-orient="portrait">
              <span class="vb-orient-ico vb-orient-ico-portrait"></span>${esc(T('vb.portrait'))}
            </button>
            <button type="button" class="vb-orient-btn" data-orient="landscape">
              <span class="vb-orient-ico vb-orient-ico-landscape"></span>${esc(T('vb.landscape'))}
            </button>
          </div>
        </div>
        <div class="acc-modal-foot">
          <button type="button" class="btn btn-ghost" id="vbmCancel">${esc(T('cancel'))}</button>
          <button type="button" class="btn btn-primary" id="vbmCreate">${esc(T('vb.create'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    let orient = 'portrait';
    const close = ()=> overlay.remove();
    overlay.querySelector('#vbmClose').addEventListener('click', close);
    overlay.querySelector('#vbmCancel').addEventListener('click', close);
    overlay.addEventListener('click', (e)=>{ if(e.target === overlay) close(); });
    overlay.querySelectorAll('[data-orient]').forEach(b=> b.addEventListener('click', ()=>{
      orient = b.dataset.orient;
      overlay.querySelectorAll('.vb-orient-btn').forEach(x=> x.classList.toggle('active', x === b));
    }));
    overlay.querySelector('#vbmCreate').addEventListener('click', async ()=>{
      const name = overlay.querySelector('#vbmName').value.trim();
      const board = makeBoard({ name, orient });
      visionBoards.push(board);
      await saveVisionBoards();
      close();
      openBoardId = board.id;         // jump straight into the new canvas
      await renderGoalPlannerPage(document.getElementById('diaryBody'));
    });
    overlay.querySelector('#vbmName').focus();
  }

  // Export a single Vision Board as a full-page A4 image (static render).
  function exportVisionBoard(id){
    const b = visionBoards.find(x=> x.id === id);
    if(!b) return;
    const dim = A4[b.orient] || A4.portrait;
    const bg = b.bgImage ? `url('${b.bgImage}') center/cover no-repeat` : (b.bg || '#FFFFFF');
    const wrap = document.createElement('div');
    wrap.className = 'diary-year-print vb-print-wrap';
    // Full A4 canvas with all elements; print CSS scales it to fit the page.
    wrap.innerHTML = `<div class="vb-print-canvas vb-print-${b.orient}" style="width:${dim.w}px; height:${dim.h}px; background:${b.bgImage ? bg : esc(bg)};">${(b.elements||[]).map(thumbEl).join('')}</div>`;
    document.body.appendChild(wrap);
    printDiaryPanel(wrap, (b.name || T('vb.untitled')));
    setTimeout(()=>{ if(wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
  }

  async function deleteBoard(id, body){
    const b = visionBoards.find(x=> x.id === id);
    if(!b) return;
    if(!window.confirm(T('vb.delConfirm').replace('{name}', b.name || T('vb.untitled')))) return;
    visionBoards = visionBoards.filter(x=> x.id !== id);
    await saveVisionBoards();
    await renderGoalPlannerPage(document.getElementById('diaryBody'));
  }

  // Default styling for new elements.
  // Popular emoji for the sticker picker.
  const EMOJI_SET = ['😀','😄','😍','🥰','😎','🤩','😊','😇','🙂','😌','🥳','😢','😭','😤','😱','🤔','😴','🤗',
    '❤️','🧡','💛','💚','💙','💜','🖤','🤍','💖','💗','💓','💞','💕','💘','💝',
    '⭐','🌟','✨','💫','🔥','⚡','🌈','☀️','🌙','☁️','❄️','💧','🌊',
    '🎯','🏆','🥇','🎖️','🏅','👑','💎','🎁','🎉','🎊','🎈','🚀','💡','📌','📍','🔑','🗝️',
    '🌱','🌿','🍀','🌸','🌺','🌻','🌷','🌹','🌵','🌴','🍎','🍓','☕','🍵',
    '💪','🙏','👍','👏','🤝','✌️','🫶','👀','🧠','💰','💵','📈','📚','✏️','🎨','🎵','⏰','🏠','✈️','🗺️'];
  const VB_COLORS = ['#2B2B2B','#E23D3D','#EF8A3C','#F4C430','#6DBE45','#4FA3C7','#9B72CF','#E08DAE','#FFFFFF'];
  // Text presets: choosing one sets the font size, but the slider can fine-tune after.
  const TEXT_PRESETS = { h1: 48, h2: 36, h3: 28, h4: 22, body: 16 };
  function makeEl(type, over){
    const base = { id: 'el_' + Math.random().toString(36).slice(2, 9), type, x: 100, y: 100, rotation: 0 };
    const presets = {
      rect:    { w: 200, h: 140, fill: '#F4C430', color: '#000000', strokeW: 0 },
      ellipse: { w: 160, h: 160, fill: '#6DBE45', color: '#000000', strokeW: 0 },
      text:    { w: 240, h: 60,  fill: 'transparent', color: '#2B2B2B', text: T('vb.defaultText'), fontSize: 32, align: 'left', preset: 'h2', bold: true, italic: false, underline: false, font: '' },
      textbox: { w: 240, h: 120, fill: '#FFFFFF', color: '#2B2B2B', text: T('vb.defaultTextbox'), fontSize: 18, align: 'left', preset: 'body', bold: false, italic: false, underline: false, font: '' },
      image:   { w: 250, h: 250, src: '', ratio: 1 },
      emoji:   { w: 80, h: 80, text: '⭐', fontSize: 64 }
    };
    return Object.assign(base, presets[type] || {}, over || {});
  }

  function boardById(id){ return visionBoards.find(b=> b.id === id); }
  function selEl(board){ return board.elements.find(e=> e.id === vbSelId) || null; }
  function alignFlex(a){ return a === 'center' ? 'center' : a === 'right' ? 'flex-end' : 'flex-start'; }

  function renderBoardEditor(body, board){
    const dim = A4[board.orient] || A4.portrait;
    if(!board.bg) board.bg = '#FFFFFF';
    body.innerHTML = `
      <div class="panel settings-panel vb-editor-panel">
        <div class="vb-editor-head">
          <button type="button" class="btn btn-ghost" id="vbBack">← ${esc(T('vb.back'))}</button>
          <input type="text" id="vbEditName" class="vb-name-input" value="${esc(board.name)}" placeholder="${esc(T('vb.untitled'))}">
          <span class="vb-editor-orient">${esc(T('vb.'+board.orient))} · A4</span>
        </div>
        <div class="vb-toolbar">
          <div class="vb-tool-group">
            <button type="button" class="vb-tool-btn" data-add="rect" title="${esc(T('vb.rect'))}">▭</button>
            <button type="button" class="vb-tool-btn" data-add="ellipse" title="${esc(T('vb.ellipse'))}">⬭</button>
            <button type="button" class="vb-tool-btn" data-add="text" title="${esc(T('vb.text'))}">T</button>
            <button type="button" class="vb-tool-btn" data-add="textbox" title="${esc(T('vb.textbox'))}">▢T</button>
            <button type="button" class="vb-tool-btn" id="vbAddImg" title="${esc(T('vb.image'))}">🖼️</button>
            <input type="file" id="vbImgInput" accept="image/*" style="display:none;">
            <button type="button" class="vb-tool-btn" id="vbAddEmoji" title="${esc(T('vb.emoji'))}">😀</button>
          </div>
          <div class="vb-tool-group vb-storage-group">
            <span class="vb-tool-label">${esc(T('vb.imgCount').replace('{n}', board.elements.filter(e=>e.type==='image').length))}</span>
            <div class="vb-storage-mini" id="vbStorageMini"></div>
          </div>
          <div class="vb-tool-group">
            <label class="vb-tool-label">${esc(T('vb.canvasBg'))}</label>
            <input type="color" id="vbBgColor" class="vb-color-input" value="${esc(board.bg)}">
            <button type="button" class="vb-tool-btn" id="vbBgImg" title="${esc(T('vb.bgImage'))}">🖼️</button>
            ${board.bgImage ? `<button type="button" class="vb-tool-btn" id="vbBgImgClear" title="${esc(T('vb.bgClear'))}">✕</button>` : ''}
            <input type="file" id="vbBgInput" accept="image/*" style="display:none;">
          </div>
          <div class="vb-tool-group vb-zoom-group">
            <span class="vb-tool-label">${esc(T('vb.zoom'))}</span>
            <input type="range" id="vbZoomRange" min="25" max="200" value="${Math.round(vbZoom*100)}" class="vb-zoom-range">
            <span id="vbZoomPct" class="vb-zoom-pct">${Math.round(vbZoom*100)}%</span>
          </div>
        </div>
        <div class="vb-editor-main">
          <div class="vb-canvas-scroll vb-scroll-${board.orient}" id="vbScroll">
            <div class="vb-canvas-sizer" id="vbSizer">
              <div class="vb-canvas vb-canvas-${board.orient}" id="vbCanvas" style="width:${dim.w}px; height:${dim.h}px; background:${board.bgImage ? `url('${board.bgImage}') center/cover no-repeat` : esc(board.bg)}; transform:scale(${vbZoom}); transform-origin:top left;"></div>
            </div>
          </div>
          <div class="vb-inspector" id="vbInspector"></div>
        </div>
      </div>`;

    body.querySelector('#vbBack').addEventListener('click', async ()=>{
      if(vbKeyHandler){ document.removeEventListener('keydown', vbKeyHandler); vbKeyHandler = null; }
      vbUndo = []; openBoardId = null; vbSelId = null;
      await renderGoalPlannerPage(body);
    });
    const nameInp = body.querySelector('#vbEditName');
    let nt = null;
    const commitName = async ()=>{ board.name = nameInp.value.trim(); await saveVisionBoards(); };
    nameInp.addEventListener('input', ()=>{ clearTimeout(nt); nt = setTimeout(commitName, 500); });
    nameInp.addEventListener('blur', ()=>{ clearTimeout(nt); commitName(); });

    // Add element buttons.
    body.querySelectorAll('[data-add]').forEach(btn=> btn.addEventListener('click', async ()=>{
      pushUndo(board);
      const el = makeEl(btn.dataset.add);
      // Drop near the visible top-left, nudged so stacked adds don't overlap exactly.
      el.x = 60 + (board.elements.length % 5) * 24;
      el.y = 60 + (board.elements.length % 5) * 24;
      board.elements.push(el);
      vbSelId = el.id;
      await saveVisionBoards();
      paintCanvas(body, board);
      renderInspector(body, board);
    }));

    // Canvas background colour (only applies when there's no background image).
    body.querySelector('#vbBgColor').addEventListener('input', async (e)=>{
      board.bg = e.target.value;
      if(!board.bgImage) body.querySelector('#vbCanvas').style.background = board.bg;
      await saveVisionBoards();
    });

    // Full-A4 background image: upload (compressed) or clear back to the colour.
    const bgInput = body.querySelector('#vbBgInput');
    body.querySelector('#vbBgImg').addEventListener('click', ()=>{ bgInput.value = ''; bgInput.click(); });
    bgInput.addEventListener('change', async ()=>{
      const file = bgInput.files && bgInput.files[0];
      if(!file) return;
      if(file.size > 10 * 1024 * 1024){ window.alert(T('vb.imgTooBig')); return; }
      try{
        const { dataUrl } = await compressImage(file, 1200, 0.8);
        board.bgImage = dataUrl;
        await saveVisionBoards();
        renderBoardEditor(body, board);   // re-render so the clear button appears
      }catch(err){ window.alert(T('vb.imgFail')); }
    });
    const bgClear = body.querySelector('#vbBgImgClear');
    if(bgClear) bgClear.addEventListener('click', async ()=>{
      delete board.bgImage;
      await saveVisionBoards();
      renderBoardEditor(body, board);
    });

    // Image upload: validate size/count, compress, then add as an element.
    const imgInput = body.querySelector('#vbImgInput');
    body.querySelector('#vbAddImg').addEventListener('click', ()=>{
      const imgCount = board.elements.filter(e=> e.type === 'image').length;
      if(imgCount >= 7){ window.alert(T('vb.imgMax')); return; }
      imgInput.value = '';
      imgInput.click();
    });
    imgInput.addEventListener('change', async ()=>{
      const file = imgInput.files && imgInput.files[0];
      if(!file) return;
      if(file.size > 10 * 1024 * 1024){ window.alert(T('vb.imgTooBig')); return; }
      try{
        const { dataUrl, w, h } = await compressImage(file, 1200, 0.75);
        pushUndo(board);
        // Fit into the canvas: start ~250px wide, keep aspect ratio.
        const dim = A4[board.orient] || A4.portrait;
        let ew = 250, eh = Math.round(250 * h / w);
        if(eh > dim.h - 40){ eh = dim.h - 40; ew = Math.round(eh * w / h); }
        const el = makeEl('image', { src: dataUrl, ratio: w / h, w: ew, h: eh, x: 60, y: 60 });
        board.elements.push(el);
        vbSelId = el.id;
        await saveVisionBoards();
        paintCanvas(body, board);
        renderInspector(body, board);
        refreshVbToolbarMeta(body, board);
      }catch(err){ window.alert(T('vb.imgFail')); }
    });
    refreshVbStorage(body);

    // Emoji sticker picker: a small popover of emoji; click to add as an element.
    body.querySelector('#vbAddEmoji').addEventListener('click', (e)=>{
      const existing = document.getElementById('vbEmojiPop');
      if(existing){ existing.remove(); return; }
      const pop = document.createElement('div');
      pop.id = 'vbEmojiPop';
      pop.className = 'vb-emoji-pop';
      pop.innerHTML = EMOJI_SET.map(em=> `<button type="button" class="vb-emoji-opt" data-emoji="${em}">${em}</button>`).join('');
      const rect = e.currentTarget.getBoundingClientRect();
      pop.style.left = rect.left + 'px';
      pop.style.top = (rect.bottom + 6) + 'px';
      document.body.appendChild(pop);
      const closePop = (ev)=>{ if(!pop.contains(ev.target) && ev.target !== e.currentTarget){ pop.remove(); document.removeEventListener('pointerdown', closePop); } };
      setTimeout(()=> document.addEventListener('pointerdown', closePop), 0);
      pop.querySelectorAll('[data-emoji]').forEach(b=> b.addEventListener('click', async ()=>{
        pushUndo(board);
        const el = makeEl('emoji', { text: b.dataset.emoji, x: 80, y: 80 });
        board.elements.push(el);
        vbSelId = el.id;
        await saveVisionBoards();
        paintCanvas(body, board);
        renderInspector(body, board);
        pop.remove();
        document.removeEventListener('pointerdown', closePop);
      }));
    });

    // Zoom: slider + Ctrl/⌘+wheel (zoom toward the cursor).
    const zRange = body.querySelector('#vbZoomRange');
    zRange.addEventListener('input', ()=> applyZoom(body, board, parseInt(zRange.value,10)/100));
    const scroll = body.querySelector('#vbScroll');
    scroll.addEventListener('wheel', (e)=>{
      if(!(e.ctrlKey || e.metaKey)) return;   // plain scroll stays scroll
      e.preventDefault();
      const rect = scroll.getBoundingClientRect();
      const mx = scroll.scrollLeft + (e.clientX - rect.left);
      const my = scroll.scrollTop + (e.clientY - rect.top);
      const prev = vbZoom;
      const next = Math.min(2, Math.max(0.25, vbZoom * (e.deltaY < 0 ? 1.1 : 0.9)));
      applyZoom(body, board, next);
      // Keep the point under the cursor stable.
      const ratio = next / prev;
      scroll.scrollLeft = mx * ratio - (e.clientX - rect.left);
      scroll.scrollTop = my * ratio - (e.clientY - rect.top);
    }, { passive: false });

    // Click empty canvas → deselect.
    body.querySelector('#vbCanvas').addEventListener('pointerdown', (e)=>{
      if(e.target.id === 'vbCanvas'){ vbSelId = null; paintCanvas(body, board); renderInspector(body, board); }
    });

    // Keyboard: Delete removes the selected element; Ctrl/⌘+Z undoes (up to 5).
    // Ignore keys while typing in an input/textarea so text editing isn't hijacked.
    if(vbKeyHandler) document.removeEventListener('keydown', vbKeyHandler);
    vbKeyHandler = (e)=>{
      if(!openBoardId) return;
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
      if((e.key === 'Delete' || e.key === 'Backspace') && vbSelId && !typing){
        e.preventDefault();
        deleteSelected(body, board);
      } else if((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')){
        e.preventDefault();
        doUndo(body, board);
      }
    };
    document.addEventListener('keydown', vbKeyHandler);

    paintCanvas(body, board);
    renderInspector(body, board);
  }

  // Snapshot current elements before a mutation (cap history at 5).
  function pushUndo(board){
    vbUndo.push(JSON.stringify(board.elements));
    if(vbUndo.length > 5) vbUndo.shift();
  }
  async function doUndo(body, board){
    if(!vbUndo.length) return;
    board.elements = JSON.parse(vbUndo.pop());
    vbSelId = null;
    await saveVisionBoards();
    paintCanvas(body, board);
    renderInspector(body, board);
    refreshVbToolbarMeta(body, board);
  }
  async function deleteSelected(body, board){
    if(!vbSelId) return;
    pushUndo(board);
    board.elements = board.elements.filter(x=> x.id !== vbSelId);
    vbSelId = null;
    await saveVisionBoards();
    paintCanvas(body, board);
    renderInspector(body, board);
    refreshVbToolbarMeta(body, board);
  }

  function applyZoom(body, board, z){
    vbZoom = Math.min(2, Math.max(0.25, z));
    const cv = body.querySelector('#vbCanvas');
    if(cv) cv.style.transform = `scale(${vbZoom})`;
    const sizer = body.querySelector('#vbSizer');
    const dim = A4[board.orient] || A4.portrait;
    if(sizer){ sizer.style.width = (dim.w * vbZoom) + 'px'; sizer.style.height = (dim.h * vbZoom) + 'px'; }
    const pct = body.querySelector('#vbZoomPct'); if(pct) pct.textContent = Math.round(vbZoom*100) + '%';
    const rng = body.querySelector('#vbZoomRange'); if(rng) rng.value = Math.round(vbZoom*100);
  }

  // Render all elements into the canvas as absolutely-positioned nodes.
  function paintCanvas(body, board){
    const cv = body.querySelector('#vbCanvas');
    if(!cv) return;
    const dim = A4[board.orient] || A4.portrait;
    const sizer = body.querySelector('#vbSizer');
    if(sizer){ sizer.style.width = (dim.w * vbZoom) + 'px'; sizer.style.height = (dim.h * vbZoom) + 'px'; }
    cv.innerHTML = board.elements.map(el=> elHtml(el)).join('');
    // Wire each element: select, drag body, resize handle.
    board.elements.forEach(el=>{
      const node = cv.querySelector(`[data-el="${el.id}"]`);
      if(!node) return;
      wireElement(node, el, board, body, cv);
    });
  }

  function elHtml(el){
    const sel = el.id === vbSelId;
    const rot = el.rotation || 0;
    const common = `left:${el.x}px; top:${el.y}px; width:${el.w}px; height:${el.h}px; transform:rotate(${rot}deg);`;
    const stroke = el.strokeW ? `border:${el.strokeW}px solid ${el.color};` : '';
    const tStyle = (el.type==='text'||el.type==='textbox') ? `font-weight:${el.bold?'700':'400'}; font-style:${el.italic?'italic':'normal'}; text-decoration:${el.underline?'underline':'none'}; ${el.font?`font-family:${el.font};`:''}` : '';
    // Drop shadow via filter so it hugs the real shape (incl. ellipse & image).
    const shadow = el.shadow ? 'filter:drop-shadow(0 4px 6px rgba(0,0,0,0.35));' : '';
    let inner = '';
    if(el.type === 'rect') inner = `<div class="vb-el-shape" style="background:${el.fill}; ${stroke} ${shadow} border-radius:4px;"></div>`;
    else if(el.type === 'ellipse') inner = `<div class="vb-el-shape" style="background:${el.fill}; ${stroke} ${shadow} border-radius:50%;"></div>`;
    else if(el.type === 'text') inner = `<div class="vb-el-text" style="color:${el.color}; font-size:${el.fontSize}px; justify-content:${alignFlex(el.align)}; text-align:${el.align||'left'}; ${tStyle} ${shadow}">${esc(el.text||'')}</div>`;
    else if(el.type === 'textbox') inner = `<div class="vb-el-textbox" style="background:${el.fill}; color:${el.color}; font-size:${el.fontSize}px; text-align:${el.align||'left'}; ${tStyle} ${stroke} ${shadow}">${esc(el.text||'')}</div>`;
    else if(el.type === 'image') inner = `<img class="vb-el-img" src="${esc(el.src||'')}" style="opacity:${el.opacity!=null?el.opacity:1}; ${shadow}" draggable="false" alt="">`;
    else if(el.type === 'emoji') inner = `<div class="vb-el-emoji" style="font-size:${el.fontSize||64}px; ${shadow}">${esc(el.text||'')}</div>`;
    return `<div class="vb-el ${sel?'is-sel':''}" data-el="${el.id}" style="${common}">
      ${inner}
      ${sel ? '<span class="vb-el-handle" data-handle="'+el.id+'"></span><span class="vb-el-rotate" data-rotate="'+el.id+'"></span>' : ''}
    </div>`;
  }

  // Pointer drag (move) + handle drag (resize). All deltas divide by zoom so the
  // element tracks the cursor exactly at any zoom level.
  function wireElement(node, el, board, body, cv){
    node.addEventListener('pointerdown', (e)=>{
      if(e.target.classList.contains('vb-el-handle')) return;   // handled below
      if(e.target.classList.contains('vb-el-rotate')) return;
      e.stopPropagation();
      vbSelId = el.id;
      paintCanvas(body, board);
      renderInspector(body, board);
      pushUndo(board);
      const startX = e.clientX, startY = e.clientY;
      const ox = el.x, oy = el.y;
      const dim = A4[board.orient] || A4.portrait;
      const move = (ev)=>{
        let nx = ox + (ev.clientX - startX) / vbZoom;
        let ny = oy + (ev.clientY - startY) / vbZoom;
        nx = Math.max(0, Math.min(nx, dim.w - el.w));
        ny = Math.max(0, Math.min(ny, dim.h - el.h));
        el.x = Math.round(nx); el.y = Math.round(ny);
        const n = cv.querySelector(`[data-el="${el.id}"]`);
        if(n){ n.style.left = el.x+'px'; n.style.top = el.y+'px'; }
      };
      const up = async ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); await saveVisionBoards(); };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
    // Resize handle.
    const handle = node.querySelector('.vb-el-handle');
    if(handle){
      handle.addEventListener('pointerdown', (e)=>{
        e.stopPropagation();
        pushUndo(board);
        const startX = e.clientX, startY = e.clientY;
        const ow = el.w, oh = el.h;
        const dim = A4[board.orient] || A4.portrait;
        const move = (ev)=>{
          let nw = ow + (ev.clientX - startX) / vbZoom;
          let nh = oh + (ev.clientY - startY) / vbZoom;
          // Images keep their aspect ratio; drive off width.
          if(el.type === 'image' && el.ratio){
            nw = Math.max(24, Math.min(nw, dim.w - el.x));
            nh = nw / el.ratio;
            if(el.y + nh > dim.h){ nh = dim.h - el.y; nw = nh * el.ratio; }
          } else {
            nw = Math.max(24, Math.min(nw, dim.w - el.x));
            nh = Math.max(24, Math.min(nh, dim.h - el.y));
          }
          el.w = Math.round(nw); el.h = Math.round(nh);
          const n = cv.querySelector(`[data-el="${el.id}"]`);
          if(n){ n.style.width = el.w+'px'; n.style.height = el.h+'px'; }
        };
        const up = async ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); await saveVisionBoards(); };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });
    }
    // Rotate handle: angle from the element's centre to the pointer.
    const rotHandle = node.querySelector('.vb-el-rotate');
    if(rotHandle){
      rotHandle.addEventListener('pointerdown', (e)=>{
        e.stopPropagation();
        pushUndo(board);
        const rect = node.getBoundingClientRect();
        const cx = rect.left + rect.width/2;
        const cy = rect.top + rect.height/2;
        const move = (ev)=>{
          let deg = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90;
          deg = Math.round((deg + 360) % 360);
          if(ev.shiftKey) deg = Math.round(deg / 15) * 15;   // Shift = snap 15°
          el.rotation = deg;
          const n = cv.querySelector(`[data-el="${el.id}"]`);
          if(n){ n.style.transform = `rotate(${deg}deg)`; }
          const rr = body.querySelector('#vbElRotate'); if(rr) rr.value = deg;
          const rn = body.querySelector('#vbElRotNum'); if(rn) rn.value = deg;
        };
        const up = async ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); await saveVisionBoards(); };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });
    }
  }

  // Draw the image onto a canvas capped at maxSide, export as JPEG. Keeps
  // aspect ratio. Returns { dataUrl, w, h } of the compressed result.
  function compressImage(file, maxSide, quality){
    return new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onerror = ()=> reject(new Error('read'));
      reader.onload = ()=>{
        const img = new Image();
        img.onerror = ()=> reject(new Error('decode'));
        img.onload = ()=>{
          let { width, height } = img;
          const scale = Math.min(1, maxSide / Math.max(width, height));
          width = Math.round(width * scale); height = Math.round(height * scale);
          const cv = document.createElement('canvas');
          cv.width = width; cv.height = height;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve({ dataUrl: cv.toDataURL('image/jpeg', quality), w: width, h: height });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function refreshVbStorage(body){
    const host = body.querySelector('#vbStorageMini');
    if(!host) return;
    let u;
    try{ u = await window.Store.usage(); }catch(e){ host.innerHTML = ''; return; }
    const tight = u.pct >= 80;
    host.innerHTML = `<div class="vb-storage-track"><span class="vb-storage-used ${tight?'tight':''}" style="width:${u.pct.toFixed(1)}%"></span></div><span class="vb-storage-pct ${tight?'tight':''}">${u.pct.toFixed(0)}%</span>`;
  }
  function refreshVbToolbarMeta(body, board){
    const label = body.querySelector('.vb-storage-group .vb-tool-label');
    if(label) label.textContent = T('vb.imgCount').replace('{n}', board.elements.filter(e=>e.type==='image').length);
    refreshVbStorage(body);
  }

  // Right-hand inspector: colour/text controls for the selected element.
  function renderInspector(body, board){
    const host = body.querySelector('#vbInspector');
    if(!host) return;
    const el = selEl(board);
    if(!el){ host.innerHTML = `<p class="vb-insp-empty">${esc(T('vb.selectHint'))}</p>`; return; }
    const isText = el.type === 'text' || el.type === 'textbox';
    const isImage = el.type === 'image';
    const isEmoji = el.type === 'emoji';
    const hasFill = el.type !== 'text' && !isImage && !isEmoji;
    host.innerHTML = `
      <div class="vb-insp-head">
        <span>${esc(T('vb.type.'+el.type))}</span>
        <button type="button" class="vb-insp-del" id="vbElDel">🗑️</button>
      </div>
      ${isText ? `
        <label class="vb-insp-label">${esc(T('vb.textType'))}</label>
        <select id="vbElPreset" class="vb-preset-sel">
          <option value="h1" ${el.preset==='h1'?'selected':''}>${esc(T('vb.h1'))}</option>
          <option value="h2" ${el.preset==='h2'?'selected':''}>${esc(T('vb.h2'))}</option>
          <option value="h3" ${el.preset==='h3'?'selected':''}>${esc(T('vb.h3'))}</option>
          <option value="h4" ${el.preset==='h4'?'selected':''}>${esc(T('vb.h4'))}</option>
          <option value="body" ${el.preset==='body'||!el.preset?'selected':''}>${esc(T('vb.bodyText'))}</option>
        </select>
        <label class="vb-insp-label">${esc(T('doc.font'))}</label>
        <select id="vbElFont2" class="vb-preset-sel">
          ${DOC_FONTS.map(f=> `<option value="${f.css}" ${el.font===f.css?'selected':''} style="font-family:${f.css||'inherit'}">${esc(T('doc.font.'+f.key))}</option>`).join('')}
        </select>
        <label class="vb-insp-label">${esc(T('vb.textContent'))}</label>
        <textarea id="vbElText" class="goal-input" rows="2">${esc(el.text||'')}</textarea>
        <label class="vb-insp-label">${esc(T('vb.style'))}</label>
        <div class="vb-style-row">
          <button type="button" class="vb-style-btn ${el.bold?'on':''}" data-style="bold" title="${esc(T('vb.bold'))}" style="font-weight:800;">B</button>
          <button type="button" class="vb-style-btn ${el.italic?'on':''}" data-style="italic" title="${esc(T('vb.italic'))}" style="font-style:italic;">I</button>
          <button type="button" class="vb-style-btn ${el.underline?'on':''}" data-style="underline" title="${esc(T('vb.underline'))}" style="text-decoration:underline;">U</button>
        </div>
        <label class="vb-insp-label">${esc(T('vb.fontSize'))} <span class="vb-insp-val">${el.fontSize||24}</span></label>
        <input type="range" id="vbElFont" min="8" max="120" value="${el.fontSize||24}" class="vb-zoom-range">
        <label class="vb-insp-label">${esc(T('vb.align'))}</label>
        <div class="vb-align-row">
          <button type="button" class="vb-align-btn ${(el.align||'left')==='left'?'on':''}" data-align="left" title="${esc(T('vb.alignLeft'))}">◧</button>
          <button type="button" class="vb-align-btn ${el.align==='center'?'on':''}" data-align="center" title="${esc(T('vb.alignCenter'))}">▣</button>
          <button type="button" class="vb-align-btn ${el.align==='right'?'on':''}" data-align="right" title="${esc(T('vb.alignRight'))}">◨</button>
        </div>
      ` : ''}
      ${hasFill ? `
        <label class="vb-insp-label">${esc(T('vb.fill'))}</label>
        <div class="vb-swatches" id="vbFillSw">${VB_COLORS.map(c=> `<button type="button" class="vb-sw ${el.fill===c?'on':''}" data-fill="${c}" style="background:${c}"></button>`).join('')}
          <input type="color" class="vb-color-input" id="vbFillCustom" value="${el.fill==='transparent'?'#ffffff':esc(el.fill)}">
        </div>` : ''}
      ${(!isImage && !isEmoji) ? `
      <label class="vb-insp-label">${esc(isText ? T('vb.textColor') : T('vb.strokeColor'))}</label>
      <div class="vb-swatches" id="vbColorSw">${VB_COLORS.map(c=> `<button type="button" class="vb-sw ${el.color===c?'on':''}" data-color="${c}" style="background:${c}"></button>`).join('')}
        <input type="color" class="vb-color-input" id="vbColorCustom" value="${esc(el.color||'#000000')}">
      </div>` : ''}
      ${(!isText && !isImage && !isEmoji) ? `
        <label class="vb-insp-label">${esc(T('vb.strokeWidth'))}</label>
        <input type="range" id="vbElStroke" min="0" max="12" value="${el.strokeW||0}" class="vb-zoom-range">
      ` : ''}
      ${isImage ? `
        <label class="vb-insp-label">${esc(T('vb.opacity'))} <span class="vb-insp-val">${Math.round((el.opacity!=null?el.opacity:1)*100)}%</span></label>
        <input type="range" id="vbElOpacity" min="10" max="100" value="${Math.round((el.opacity!=null?el.opacity:1)*100)}" class="vb-zoom-range">
      ` : ''}
      ${isEmoji ? `
        <label class="vb-insp-label">${esc(T('vb.emojiSize'))} <span class="vb-insp-val">${el.fontSize||64}</span></label>
        <input type="range" id="vbElEmojiSize" min="16" max="200" value="${el.fontSize||64}" class="vb-zoom-range">
      ` : ''}
      <label class="vb-insp-label">${esc(T('vb.shadow'))}</label>
      <button type="button" class="vb-shadow-toggle ${el.shadow?'on':''}" id="vbElShadow">${esc(el.shadow ? T('vb.shadowOn') : T('vb.shadowOff'))}</button>
      <label class="vb-insp-label">${esc(T('vb.rotation'))}</label>
      <div class="vb-rot-row">
        <input type="range" id="vbElRotate" min="0" max="359" value="${el.rotation||0}" class="vb-zoom-range">
        <input type="number" id="vbElRotNum" min="0" max="359" value="${el.rotation||0}" class="vb-rot-num">
      </div>`;

    const repaint = async ()=>{ await saveVisionBoards(); paintCanvas(body, board); };
    const delBtn = host.querySelector('#vbElDel');
    if(delBtn) delBtn.addEventListener('click', ()=> deleteSelected(body, board));
    const txt = host.querySelector('#vbElText');
    if(txt){ let tt=null; txt.addEventListener('input', ()=>{ el.text = txt.value; clearTimeout(tt); tt=setTimeout(repaint,300); }); }
    const font = host.querySelector('#vbElFont');
    if(font) font.addEventListener('input', ()=>{
      el.fontSize = parseInt(font.value,10);
      const v = host.querySelector('.vb-insp-val'); if(v) v.textContent = el.fontSize;
      const n = body.querySelector(`[data-el="${el.id}"] .vb-el-text, [data-el="${el.id}"] .vb-el-textbox`);
      if(n) n.style.fontSize = el.fontSize + 'px';
      clearTimeout(font._t); font._t = setTimeout(()=> saveVisionBoards(), 300);
    });
    const preset = host.querySelector('#vbElPreset');
    if(preset) preset.addEventListener('change', ()=>{
      el.preset = preset.value;
      el.fontSize = TEXT_PRESETS[preset.value] || 16;   // preset sets size; slider can retune
      repaint(); renderInspector(body, board);
    });
    const fontSel = host.querySelector('#vbElFont2');
    if(fontSel) fontSel.addEventListener('change', ()=>{ el.font = fontSel.value; repaint(); });
    host.querySelectorAll('[data-style]').forEach(b=> b.addEventListener('click', ()=>{
      const k = b.dataset.style;
      el[k] = !el[k];
      repaint(); renderInspector(body, board);
    }));
    const opacity = host.querySelector('#vbElOpacity');
    if(opacity) opacity.addEventListener('input', ()=>{
      el.opacity = parseInt(opacity.value,10) / 100;
      const v = host.querySelector('.vb-insp-val'); if(v) v.textContent = Math.round(el.opacity*100) + '%';
      const n = body.querySelector(`[data-el="${el.id}"] .vb-el-img`); if(n) n.style.opacity = el.opacity;
      clearTimeout(opacity._t); opacity._t = setTimeout(()=> saveVisionBoards(), 300);
    });
    const emojiSize = host.querySelector('#vbElEmojiSize');
    if(emojiSize) emojiSize.addEventListener('input', ()=>{
      el.fontSize = parseInt(emojiSize.value,10);
      repaint();
    });
    const shadowBtn = host.querySelector('#vbElShadow');
    if(shadowBtn) shadowBtn.addEventListener('click', ()=>{ el.shadow = !el.shadow; repaint(); renderInspector(body, board); });
    const stroke = host.querySelector('#vbElStroke');
    if(stroke) stroke.addEventListener('input', ()=>{ el.strokeW = parseInt(stroke.value,10); repaint(); });
    host.querySelectorAll('[data-align]').forEach(b=> b.addEventListener('click', ()=>{ el.align = b.dataset.align; repaint(); renderInspector(body, board); }));
    const rotate = host.querySelector('#vbElRotate');
    const rotNum = host.querySelector('#vbElRotNum');
    const applyRot = (deg)=>{
      deg = Math.max(0, Math.min(359, isNaN(deg) ? 0 : deg));
      el.rotation = deg;
      if(rotate) rotate.value = deg;
      if(rotNum) rotNum.value = deg;
      const n = body.querySelector(`[data-el="${el.id}"]`); if(n) n.style.transform = `rotate(${deg}deg)`;
      clearTimeout(el._rt); el._rt = setTimeout(()=> saveVisionBoards(), 300);
    };
    if(rotate) rotate.addEventListener('input', ()=> applyRot(parseInt(rotate.value,10)));
    if(rotNum) rotNum.addEventListener('input', ()=> applyRot(parseInt(rotNum.value,10)));
    host.querySelectorAll('[data-fill]').forEach(b=> b.addEventListener('click', ()=>{ el.fill = b.dataset.fill; repaint(); renderInspector(body, board); }));
    host.querySelectorAll('[data-color]').forEach(b=> b.addEventListener('click', ()=>{ el.color = b.dataset.color; repaint(); renderInspector(body, board); }));
    const fc = host.querySelector('#vbFillCustom');
    if(fc) fc.addEventListener('input', ()=>{ el.fill = fc.value; repaint(); });
    const cc = host.querySelector('#vbColorCustom');
    if(cc) cc.addEventListener('input', ()=>{ el.color = cc.value; repaint(); });
  }

  /* ================= Goal Planner sheets (form) ================= */
  const GOALPLAN_MAX = 10;
  // The 5 "My Goals" categories from the reference.
  const PLAN_CATS = [
    { key: 'personal', icon: '🌱' },
    { key: 'health',   icon: '💪' },
    { key: 'career',   icon: '💼' },
    { key: 'relation', icon: '❤️' },
    { key: 'fun',      icon: '✈️' }
  ];

  function makePlan(over){
    return Object.assign({
      id: 'gp_' + Math.random().toString(36).slice(2, 9),
      name: '', date: '', focus: '',
      vision: '',
      goals: { personal: '', health: '', career: '', relation: '', fun: '' },
      goalsDone: { personal: false, health: false, career: false, relation: false, fun: false },
      breakGoal: '',
      steps: Array.from({length:6}, ()=> ({ action: '', why: '', target: '', done: false })),
      timeline: Array.from({length:6}, ()=> ({ text: '', date: '' })),
      achieve: '',
      motivation: '',
      notes: '',
      createdAt: Date.now()
    }, over || {});
  }

  function renderPlanGallery(body){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="vb-section-head">
          <div>
            <h3 class="setting-title">${esc(T('plan.title'))}</h3>
            <p class="setting-desc">${esc(T('plan.desc'))}</p>
          </div>
          <button type="button" class="btn btn-primary" id="planAddBtn" ${goalPlans.length>=GOALPLAN_MAX?'disabled':''}>${esc(T('plan.add'))}</button>
        </div>
        <div class="vb-count">${goalPlans.length}/${GOALPLAN_MAX}</div>
        <div id="planGallery"></div>
      </div>`;
    body.querySelector('#planAddBtn').addEventListener('click', ()=>{ if(goalPlans.length<GOALPLAN_MAX) openPlanCreateModal(); });
    const host = body.querySelector('#planGallery');
    if(!goalPlans.length){ host.innerHTML = `<p class="setting-desc">${esc(T('plan.none'))}</p>`; return; }
    host.innerHTML = `<div class="vb-grid">${goalPlans.map(planCard).join('')}</div>`;
    host.querySelectorAll('[data-plan-open]').forEach(c=> c.addEventListener('click', async ()=>{ openPlanId = c.dataset.planOpen; await renderGoalPlannerPage(document.getElementById('diaryBody')); }));
    host.querySelectorAll('[data-plan-del]').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); deletePlan(b.dataset.planDel); }));
    host.querySelectorAll('[data-plan-export]').forEach(b=> b.addEventListener('click', async (e)=>{ e.stopPropagation(); await exportPlanSheet(b.dataset.planExport); }));
  }

  // Export one Goal Planner sheet: render its form into an off-screen panel
  // (so autosave handlers there are harmless), then print.
  async function exportPlanSheet(id){
    const plan = goalPlans.find(x=> x.id === id);
    if(!plan) return;
    const wrap = document.createElement('div');
    wrap.className = 'diary-year-print';
    document.body.appendChild(wrap);
    renderPlanForm(wrap, plan);
    // Hide the "back" bar and any editor chrome inside the print target.
    printDiaryPanel(wrap.querySelector('.panel') || wrap, (plan.name || T('plan.untitled')));
    setTimeout(()=>{ if(wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
  }

  function planCard(p){
    return `<div class="vb-card plan-card" data-plan-open="${p.id}">
      <div class="vb-thumb plan-thumb"><span class="plan-thumb-ico">📋</span></div>
      <div class="vb-card-foot">
        <span class="vb-card-name">${esc(p.name || T('plan.untitled'))}</span>
        <div class="vb-card-actions">
          <button type="button" class="goal-del-btn" data-plan-export="${p.id}" title="${esc(T('exp.button'))}">🖨️</button>
          <button type="button" class="goal-del-btn" data-plan-del="${p.id}" title="${esc(T('delete'))}">🗑️</button>
        </div>
      </div>
    </div>`;
  }

  function openPlanCreateModal(){
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(T('plan.newPlan'))}</h3>
          <button type="button" class="acc-modal-close" id="pmClose">✕</button>
        </div>
        <div class="acc-modal-body">
          <label class="goal-modal-label">${esc(T('plan.name'))}</label>
          <input type="text" id="pmName" class="goal-input" placeholder="${esc(T('plan.namePh'))}">
        </div>
        <div class="acc-modal-foot">
          <button type="button" class="btn btn-ghost" id="pmCancel">${esc(T('cancel'))}</button>
          <button type="button" class="btn btn-primary" id="pmCreate">${esc(T('vb.create'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = ()=> overlay.remove();
    overlay.querySelector('#pmClose').addEventListener('click', close);
    overlay.querySelector('#pmCancel').addEventListener('click', close);
    overlay.addEventListener('click', (e)=>{ if(e.target === overlay) close(); });
    overlay.querySelector('#pmCreate').addEventListener('click', async ()=>{
      const plan = makePlan({ name: overlay.querySelector('#pmName').value.trim() });
      goalPlans.push(plan);
      await saveGoalPlans();
      close();
      openPlanId = plan.id;
      await renderGoalPlannerPage(document.getElementById('diaryBody'));
    });
    overlay.querySelector('#pmName').focus();
  }

  async function deletePlan(id){
    const p = goalPlans.find(x=> x.id === id);
    if(!p) return;
    if(!window.confirm(T('plan.delConfirm').replace('{name}', p.name || T('plan.untitled')))) return;
    goalPlans = goalPlans.filter(x=> x.id !== id);
    await saveGoalPlans();
    await renderGoalPlannerPage(document.getElementById('diaryBody'));
  }

  // The printable-style form. Debounced autosave on every field.
  function renderPlanForm(body, plan){
    const cat = (c)=> `
      <div class="plan-goal-card plan-cat-${c.key}">
        <div class="plan-goal-head">${c.icon} ${esc(T('plan.cat.'+c.key))}</div>
        <div class="plan-goal-sub">${esc(T('plan.catDesc.'+c.key))}</div>
        <textarea class="plan-input plan-goal-input" data-goal="${c.key}" rows="3" placeholder="...">${esc(plan.goals[c.key]||'')}</textarea>
        <label class="plan-check"><input type="checkbox" data-goaldone="${c.key}" ${plan.goalsDone[c.key]?'checked':''}> ${esc(T('plan.done'))}</label>
      </div>`;

    const stepRow = (s, i)=> `
      <div class="plan-step-row">
        <span class="plan-step-num">${i+1}</span>
        <input type="text" class="plan-input plan-step-cell" data-step="${i}" data-field="action" value="${esc(s.action||'')}" placeholder="${esc(T('plan.actionSteps'))}">
        <input type="text" class="plan-input plan-step-cell" data-step="${i}" data-field="why" value="${esc(s.why||'')}" placeholder="${esc(T('plan.whyMatters'))}">
        <input type="text" class="plan-input plan-step-target" data-step="${i}" data-field="target" value="${esc(s.target||'')}" placeholder="__/__">
        <label class="plan-check plan-step-done"><input type="checkbox" data-stepdone="${i}" ${s.done?'checked':''}></label>
      </div>`;

    const tlRow = (t, i)=> `
      <div class="plan-tl-row">
        <span class="plan-tl-dot"></span>
        <input type="text" class="plan-input plan-tl-text" data-tl="${i}" data-field="text" value="${esc(t.text||'')}" placeholder="${esc(T('plan.milestone'))}">
        <input type="text" class="plan-input plan-tl-date" data-tl="${i}" data-field="date" value="${esc(t.date||'')}" placeholder="__/__">
      </div>`;

    body.innerHTML = `
      <div class="panel settings-panel plan-form-panel">
        <div class="plan-form-head">
          <button type="button" class="btn btn-ghost" id="planBack">← ${esc(T('vb.back'))}</button>
          <input type="text" id="planName" class="vb-name-input" value="${esc(plan.name)}" placeholder="${esc(T('plan.untitled'))}">
        </div>
        <div class="plan-sheet">
          <div class="plan-title-row">
            <h2 class="plan-big-title">${esc(T('plan.sheetTitle'))}</h2>
          </div>
          <div class="plan-tagline">${esc(T('plan.tagline'))}</div>

          <div class="plan-block plan-vision">
            <div class="plan-block-title">👁️ ${esc(T('plan.vision'))}</div>
            <div class="plan-block-sub">${esc(T('plan.visionSub'))}</div>
            <textarea class="plan-input plan-vision-input" data-meta="vision" rows="3" placeholder="...">${esc(plan.vision||'')}</textarea>
          </div>

          <div class="plan-section-label">— ${esc(T('plan.myGoals'))} —</div>
          <div class="plan-goals-grid">${PLAN_CATS.map(cat).join('')}</div>

          <div class="plan-two-col">
            <div class="plan-block plan-breakdown">
              <div class="plan-block-title">📋 ${esc(T('plan.breakdown'))}</div>
              <label class="plan-goal-line">${esc(T('plan.goal'))} <input type="text" class="plan-input" data-meta="breakGoal" value="${esc(plan.breakGoal||'')}"></label>
              <div class="plan-step-head">
                <span></span><span>${esc(T('plan.actionSteps'))}</span><span>${esc(T('plan.whyMatters'))}</span><span>${esc(T('plan.target'))}</span><span>${esc(T('plan.doneShort'))}</span>
              </div>
              ${plan.steps.map(stepRow).join('')}
            </div>
            <div class="plan-block plan-timeline">
              <div class="plan-block-title">📅 ${esc(T('plan.timeline'))}</div>
              <div class="plan-block-sub">${esc(T('plan.timelineSub'))}</div>
              ${plan.timeline.map(tlRow).join('')}
            </div>
          </div>

          <div class="plan-two-col">
            <div class="plan-block plan-achieve">
              <div class="plan-block-title">🏆 ${esc(T('plan.achieve'))}</div>
              <div class="plan-block-sub">${esc(T('plan.achieveSub'))}</div>
              <textarea class="plan-input plan-achieve-input" data-meta="achieve" rows="4" placeholder="...">${esc(plan.achieve||'')}</textarea>
            </div>
            <div class="plan-block plan-motivation">
              <div class="plan-block-title">⭐ ${esc(T('plan.motivation'))}</div>
              <div class="plan-block-sub">${esc(T('plan.motivationSub'))}</div>
              <textarea class="plan-input plan-motiv-input" data-meta="motivation" rows="4" placeholder="...">${esc(plan.motivation||'')}</textarea>
            </div>
          </div>

          <div class="plan-block plan-notes">
            <div class="plan-block-title">🗒️ ${esc(T('plan.notes'))}</div>
            <textarea class="plan-input plan-notes-input" data-meta="notes" rows="4" placeholder="...">${esc(plan.notes||'')}</textarea>
          </div>

          <div class="plan-footer">${esc(T('plan.footer'))}</div>
        </div>
      </div>`;

    body.querySelector('#planBack').addEventListener('click', async ()=>{ openPlanId = null; await renderGoalPlannerPage(document.getElementById('diaryBody')); });

    const nameInp = body.querySelector('#planName');
    let nt = null;
    const commitName = async ()=>{ plan.name = nameInp.value.trim(); await saveGoalPlans(); };
    nameInp.addEventListener('input', ()=>{ clearTimeout(nt); nt = setTimeout(commitName, 500); });
    nameInp.addEventListener('blur', ()=>{ clearTimeout(nt); commitName(); });

    // Generic debounced autosave binding.
    let st = null;
    const save = ()=>{ clearTimeout(st); st = setTimeout(()=> saveGoalPlans(), 400); };
    const saveNow = ()=>{ clearTimeout(st); saveGoalPlans(); };

    body.querySelectorAll('[data-meta]').forEach(inp=>{
      const set = ()=>{ plan[inp.dataset.meta] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
    body.querySelectorAll('[data-goal]').forEach(inp=>{
      const set = ()=>{ plan.goals[inp.dataset.goal] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
    body.querySelectorAll('[data-goaldone]').forEach(cb=>{
      cb.addEventListener('change', ()=>{ plan.goalsDone[cb.dataset.goaldone] = cb.checked; saveNow(); });
    });
    body.querySelectorAll('[data-step]').forEach(inp=>{
      const set = ()=>{ plan.steps[parseInt(inp.dataset.step,10)][inp.dataset.field] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
    body.querySelectorAll('[data-stepdone]').forEach(cb=>{
      cb.addEventListener('change', ()=>{ plan.steps[parseInt(cb.dataset.stepdone,10)].done = cb.checked; saveNow(); });
    });
    body.querySelectorAll('[data-tl]').forEach(inp=>{
      const set = ()=>{ plan.timeline[parseInt(inp.dataset.tl,10)][inp.dataset.field] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
  }

  /* ================= Monthly Goal section ================= */
  const MG_FOCUS = ['personal','health','career','relation'];  // fixed 4 focus areas

  async function renderMonthGoalSection(host){
    if(!host) return;
    await loadMonthGoal();
    const years = availableYears();
    const selYear = monthGoalPeriod.slice(0,4);
    const selMonth = parseInt(monthGoalPeriod.slice(5,7), 10);
    // Which months have a saved goal (for the chosen year) → yellow dot.
    const flags = await Promise.all(Array.from({length:12}, (_,i)=> monthGoalHasData(i+1)));
    const circles = Array.from({length:12}, (_,i)=>{
      const m = i+1;
      return `<button type="button" class="water-day mg-circle ${flags[i]?'has-data':''} ${m===selMonth?'is-sel':''}" data-mg-month="${m}" title="${esc(window.monthName(m))}"><span class="water-day-num">${m}</span></button>`;
    }).join('');

    host.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('mg.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="mgYearSel">${years.map(y=> `<option value="${y}" ${y===selYear?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="mgExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>
        <p class="setting-desc">${esc(T('mg.desc'))}</p>
        <div class="water-circles mg-circles">${circles}</div>
        <div id="mgBody"></div>
      </div>`;

    host.querySelector('#mgYearSel').addEventListener('change', async (e)=>{
      monthGoalPeriod = e.target.value + '-' + monthGoalPeriod.slice(5,7);
      await renderMonthGoalSection(host);
    });
    host.querySelector('#mgExport').addEventListener('click', ()=> openReflectExportModal(async (scope)=>{
      if(scope === 'month'){ printDiaryPanel(host.querySelector('.panel'), T('mg.title') + ' — ' + monthLabel(monthGoalPeriod)); return; }
      await exportMonthGoalYear(selYear);
    }));
    host.querySelectorAll('[data-mg-month]').forEach(c=> c.addEventListener('click', async ()=>{
      monthGoalPeriod = selYear + '-' + String(c.dataset.mgMonth).padStart(2,'0');
      await renderMonthGoalSection(host);
    }));

    renderMonthGoalBody(host);
  }

  // Export all 12 months of Monthly Goal for a year (skips empty months).
  async function exportMonthGoalYear(year){
    let html = `<h2 class="diary-print-h1">${esc(T('mg.title'))} — ${esc(year)}</h2>`;
    for(let m=1; m<=12; m++){
      const period = year + '-' + String(m).padStart(2,'0');
      const saved = await window.Store.get(K_MONTHGOAL(period));
      const g = (saved && typeof saved === 'object') ? saved : {};
      const hasGoal = g.goal && g.goal.trim();
      const hasInt = Array.isArray(g.intentions) && g.intentions.some(x=> x && x.trim());
      const hasFocus = g.focus && Object.values(g.focus).some(x=> x && x.trim());
      if(!hasGoal && !hasInt && !hasFocus) continue;
      html += `<section class="diary-print-month"><h3 class="diary-print-mtitle">${esc(window.monthName(m))} Goal ${esc(year)}</h3><div class="diary-print-block">`;
      if(hasGoal) html += `<p class="diary-print-line"><strong>${esc(T('mg.goal'))}:</strong> ${esc(g.goal)}</p>`;
      if(hasInt){
        html += `<p class="diary-print-line"><strong>${esc(T('mg.intentions'))}:</strong></p>`;
        g.intentions.forEach((it,i)=>{ if(it && it.trim()) html += `<p class="diary-print-line">${i+1}. ${esc(it)}</p>`; });
      }
      if(hasFocus){
        html += `<p class="diary-print-line"><strong>${esc(T('mg.focus'))}:</strong></p>`;
        MG_FOCUS.forEach(k=>{ if(g.focus[k] && g.focus[k].trim()) html += `<p class="diary-print-line"><strong>${esc(T('mg.focus.'+k))}:</strong> ${esc(g.focus[k])}</p>`; });
      }
      html += `</div></section>`;
    }
    printYearHtml(html, T('mg.title') + ' — ' + year);
  }

  async function monthGoalHasData(monthNum){
    const p = monthGoalPeriod.slice(0,4) + '-' + String(monthNum).padStart(2,'0');
    const saved = await window.Store.get(K_MONTHGOAL(p));
    if(!saved || typeof saved !== 'object') return false;
    if(saved.goal && saved.goal.trim()) return true;
    if(Array.isArray(saved.intentions) && saved.intentions.some(x=> x && x.trim())) return true;
    if(saved.focus && Object.values(saved.focus).some(x=> x && x.trim())) return true;
    return false;
  }

  function renderMonthGoalBody(host){
    const body = host.querySelector('#mgBody');
    if(!body) return;
    const g = monthGoal;
    const monthNum = parseInt(monthGoalPeriod.slice(5,7), 10);
    const year = monthGoalPeriod.slice(0,4);
    // Auto title: "<Month> Goal <Year>".
    const title = window.monthName(monthNum) + ' Goal ' + year;
    const intentions = Array.isArray(g.intentions) ? g.intentions : ['','',''];
    const focus = g.focus || {};

    body.innerHTML = `
      <div class="mg-sheet">
        <h4 class="mg-sheet-title">${esc(title)}</h4>
        <div class="mg-block">
          <label class="mg-label">${esc(T('mg.goal'))}</label>
          <textarea class="refl-input mg-input" data-mg="goal" rows="2" placeholder="${esc(T('reflect.ph'))}">${esc(g.goal||'')}</textarea>
        </div>
        <div class="mg-block">
          <label class="mg-label">${esc(T('mg.intentions'))}</label>
          ${[0,1,2].map(i=> `<div class="mg-intention"><span class="mg-int-num">${i+1}</span><input type="text" class="refl-input mg-input" data-mg-int="${i}" value="${esc(intentions[i]||'')}" placeholder="..."></div>`).join('')}
        </div>
        <div class="mg-block">
          <label class="mg-label">${esc(T('mg.focus'))}</label>
          <div class="mg-focus-grid">
            ${MG_FOCUS.map(k=> `<div class="mg-focus-item">
              <span class="mg-focus-label">${esc(T('mg.focus.'+k))}</span>
              <textarea class="refl-input mg-input" data-mg-focus="${k}" rows="2" placeholder="...">${esc(focus[k]||'')}</textarea>
            </div>`).join('')}
          </div>
        </div>
      </div>`;

    let t = null;
    const save = ()=>{ clearTimeout(t); t = setTimeout(saveMonthGoalRefresh, 400); };
    const saveNow = ()=>{ clearTimeout(t); saveMonthGoalRefresh(); };

    body.querySelector('[data-mg="goal"]').addEventListener('input', (e)=>{ monthGoal.goal = e.target.value; save(); });
    body.querySelector('[data-mg="goal"]').addEventListener('blur', (e)=>{ monthGoal.goal = e.target.value; saveNow(); });
    body.querySelectorAll('[data-mg-int]').forEach(inp=>{
      const set = ()=>{ if(!Array.isArray(monthGoal.intentions)) monthGoal.intentions = ['','','']; monthGoal.intentions[parseInt(inp.dataset.mgInt,10)] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
    body.querySelectorAll('[data-mg-focus]').forEach(inp=>{
      const set = ()=>{ if(!monthGoal.focus) monthGoal.focus = {}; monthGoal.focus[inp.dataset.mgFocus] = inp.value; };
      inp.addEventListener('input', ()=>{ set(); save(); });
      inp.addEventListener('blur', ()=>{ set(); saveNow(); });
    });
  }

  async function saveMonthGoalRefresh(){
    await saveMonthGoal();
    // Refresh the month dots so the current month's yellow state stays accurate.
    const sec = document.getElementById('monthGoalSection');
    if(sec){
      const flags = await Promise.all(Array.from({length:12}, (_,i)=> monthGoalHasData(i+1)));
      sec.querySelectorAll('[data-mg-month]').forEach((c,i)=> c.classList.toggle('has-data', flags[i]));
    }
  }

  /* ================= My Diary (Doc editor) ================= */
  const DIARYBOOK_MAX = 3;
  const DOC_FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40];
  // Thai-friendly Google Fonts (loaded in index.html). value = CSS font-family.
  const DOC_FONTS = [
    { key: 'default', css: '' },
    { key: 'sarabun', css: "'Sarabun', sans-serif" },
    { key: 'prompt', css: "'Prompt', sans-serif" },
    { key: 'kanit', css: "'Kanit', sans-serif" },
    { key: 'mitr', css: "'Mitr', sans-serif" },
    { key: 'chakra', css: "'Chakra Petch', sans-serif" },
    { key: 'baijam', css: "'Bai Jamjuree', sans-serif" }
  ];

  function makeBook(over){
    return Object.assign({
      id: 'db_' + Math.random().toString(36).slice(2, 9),
      name: '', bg: '', pages: [{ html: '<p><br></p>', elements: [] }], createdAt: Date.now()
    }, over || {});
  }

  // Old books stored pages as plain HTML strings; upgrade to {html, elements}.
  function normalizeBookPages(book){
    if(!Array.isArray(book.pages) || !book.pages.length){ book.pages = [{ html: '<p><br></p>', elements: [] }]; return; }
    book.pages = book.pages.map(p=> typeof p === 'string' ? { html: p, elements: [] } : { html: p.html || '<p><br></p>', elements: Array.isArray(p.elements) ? p.elements : [] });
  }

  async function renderDiaryBookPage(body){
    await loadDiaryBooks();
    if(openBookId){
      const book = diaryBooks.find(b=> b.id === openBookId);
      if(book){ renderDocEditor(body, book); return; }
      openBookId = null;
    }
    renderBookGallery(body);
  }

  function renderBookGallery(body){
    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="vb-section-head">
          <div>
            <h3 class="setting-title">${esc(T('doc.title'))}</h3>
            <p class="setting-desc">${esc(T('doc.desc'))}</p>
          </div>
          <button type="button" class="btn btn-primary" id="dbAddBtn" ${diaryBooks.length>=DIARYBOOK_MAX?'disabled':''}>${esc(T('doc.add'))}</button>
        </div>
        <div class="vb-count">${diaryBooks.length}/${DIARYBOOK_MAX}</div>
        <div id="dbGallery"></div>
      </div>`;
    body.querySelector('#dbAddBtn').addEventListener('click', ()=>{ if(diaryBooks.length<DIARYBOOK_MAX) openBookCreateModal(body); });
    const host = body.querySelector('#dbGallery');
    if(!diaryBooks.length){ host.innerHTML = `<p class="setting-desc">${esc(T('doc.none'))}</p>`; return; }
    host.innerHTML = `<div class="vb-grid">${diaryBooks.map(bookCard).join('')}</div>`;
    host.querySelectorAll('[data-db-open]').forEach(c=> c.addEventListener('click', async ()=>{ openBookId = c.dataset.dbOpen; openPageIdx = 0; await renderDiaryBookPage(body); }));
    host.querySelectorAll('[data-db-del]').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); deleteBook(b.dataset.dbDel, body); }));
    host.querySelectorAll('[data-db-export]').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); exportDiaryBook(b.dataset.dbExport); }));
  }

  function bookCard(b){
    const pageCount = b.pages ? b.pages.length : 1;
    return `<div class="vb-card" data-db-open="${b.id}">
      <div class="vb-thumb vb-thumb-portrait"><div class="vb-thumb-inner"><span class="db-thumb-ico">📖</span></div></div>
      <div class="vb-card-foot">
        <span class="vb-card-name">${esc(b.name || T('doc.untitled'))}</span>
        <div class="vb-card-actions">
          <button type="button" class="goal-del-btn" data-db-export="${b.id}" title="${esc(T('exp.button'))}">🖨️</button>
          <button type="button" class="goal-del-btn" data-db-del="${b.id}" title="${esc(T('delete'))}">🗑️</button>
        </div>
      </div>
      <div class="db-card-pages">${T('doc.pageCount').replace('{n}', pageCount)}</div>
    </div>`;
  }

  function openBookCreateModal(body){
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(T('doc.newBook'))}</h3>
          <button type="button" class="acc-modal-close" id="dbmClose">✕</button>
        </div>
        <div class="acc-modal-body">
          <label class="goal-modal-label">${esc(T('doc.name'))}</label>
          <input type="text" id="dbmName" class="goal-input" placeholder="${esc(T('doc.namePh'))}">
        </div>
        <div class="acc-modal-foot">
          <button type="button" class="btn btn-ghost" id="dbmCancel">${esc(T('cancel'))}</button>
          <button type="button" class="btn btn-primary" id="dbmCreate">${esc(T('vb.create'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = ()=> overlay.remove();
    overlay.querySelector('#dbmClose').addEventListener('click', close);
    overlay.querySelector('#dbmCancel').addEventListener('click', close);
    overlay.addEventListener('click', (e)=>{ if(e.target === overlay) close(); });
    overlay.querySelector('#dbmCreate').addEventListener('click', async ()=>{
      const book = makeBook({ name: overlay.querySelector('#dbmName').value.trim() });
      diaryBooks.push(book);
      await saveDiaryBooks();
      close();
      openBookId = book.id; openPageIdx = 0;
      await renderDiaryBookPage(body);
    });
    overlay.querySelector('#dbmName').focus();
  }

  // Export a whole diary book: one printed page per book page, with the text
  // content and the floating elements layered exactly as on screen.
  function exportDiaryBook(id){
    const book = diaryBooks.find(x=> x.id === id);
    if(!book) return;
    normalizeBookPages(book);
    const pageBg = book.bg ? esc(book.bg) : 'var(--c-panel)';
    const savedSel = vbSelId; vbSelId = null;   // render elements without selection handles
    const pagesHtml = book.pages.map((pg)=>{
      const overlay = (pg.elements || []).map(el=> elHtml(el)).join('');
      return `<div class="doc-print-page" style="background:${pageBg};">
        <div class="doc-print-content">${pg.html || ''}</div>
        <div class="doc-print-overlay">${overlay}</div>
      </div>`;
    }).join('');
    vbSelId = savedSel;
    const wrap = document.createElement('div');
    wrap.className = 'diary-year-print doc-print-wrap';
    wrap.innerHTML = pagesHtml;
    document.body.appendChild(wrap);
    printDiaryPanel(wrap, (book.name || T('doc.untitled')));
    setTimeout(()=>{ if(wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
  }

  async function deleteBook(id, body){
    const b = diaryBooks.find(x=> x.id === id);
    if(!b) return;
    if(!window.confirm(T('doc.delConfirm').replace('{name}', b.name || T('doc.untitled')))) return;
    diaryBooks = diaryBooks.filter(x=> x.id !== id);
    await saveDiaryBooks();
    renderBookGallery(body);
  }

  function renderDocEditor(body, book){
    normalizeBookPages(book);
    if(openPageIdx >= book.pages.length) openPageIdx = book.pages.length - 1;
    if(openPageIdx < 0) openPageIdx = 0;
    const pageBg = book.bg ? esc(book.bg) : 'var(--c-panel)';
    const bgPickerVal = book.bg || '#ffffff';
    const curPage = book.pages[openPageIdx];
    docSelId = null;   // reset floating-element selection on (re)render

    const navBar = (pos)=> `
      <div class="doc-page-nav doc-page-nav-${pos}">
        <button type="button" class="doc-nav-arrow" data-nav="first" ${openPageIdx===0?'disabled':''} title="${esc(T('doc.firstPage'))}">⏮</button>
        <button type="button" class="doc-nav-arrow" data-nav="prev" ${openPageIdx===0?'disabled':''}>◄ ${esc(T('doc.prevPage'))}</button>
        <select class="doc-page-select" data-pagesel>
          ${book.pages.map((_, i)=> `<option value="${i}" ${i===openPageIdx?'selected':''}>${esc(T('doc.pageXofY').replace('{a}', i+1).replace('{b}', book.pages.length))}</option>`).join('')}
        </select>
        <button type="button" class="doc-nav-arrow" data-nav="next" ${openPageIdx===book.pages.length-1?'disabled':''}>${esc(T('doc.nextPage'))} ►</button>
        <button type="button" class="doc-nav-arrow" data-nav="last" ${openPageIdx===book.pages.length-1?'disabled':''} title="${esc(T('doc.lastPage'))}">⏭</button>
        ${pos==='bottom' ? `<button type="button" class="btn btn-ghost doc-addpage" id="docAddPage">+ ${esc(T('doc.addPage'))}</button><button type="button" class="doc-delpage" id="docDelPage" title="${esc(T('doc.delPage'))}">🗑️</button>` : ''}
      </div>`;

    body.innerHTML = `
      <div class="panel settings-panel doc-editor-panel">
        <div class="doc-editor-head">
          <button type="button" class="btn btn-ghost" id="docBack">← ${esc(T('vb.back'))}</button>
          <input type="text" id="docName" class="vb-name-input" value="${esc(book.name)}" placeholder="${esc(T('doc.untitled'))}">
        </div>
        <div class="doc-toolbar">
          <div class="vb-tool-group">
            <select id="docHeading" class="vb-preset-sel" title="${esc(T('vb.textType'))}">
              <option value="p">${esc(T('doc.normal'))}</option>
              <option value="h1">${esc(T('vb.h1'))}</option>
              <option value="h2">${esc(T('vb.h2'))}</option>
              <option value="h3">${esc(T('vb.h3'))}</option>
              <option value="h4">${esc(T('vb.h4'))}</option>
            </select>
          </div>
          <div class="vb-tool-group">
            <button type="button" class="vb-tool-btn" data-cmd="bold" title="${esc(T('vb.bold'))}" style="font-weight:800;">B</button>
            <button type="button" class="vb-tool-btn" data-cmd="italic" title="${esc(T('vb.italic'))}" style="font-style:italic;">I</button>
            <button type="button" class="vb-tool-btn" data-cmd="underline" title="${esc(T('vb.underline'))}" style="text-decoration:underline;">U</button>
          </div>
          <div class="vb-tool-group">
            <select id="docFontFamily" class="vb-preset-sel" title="${esc(T('doc.font'))}">
              ${DOC_FONTS.map(f=> `<option value="${f.css}" style="font-family:${f.css||'inherit'}">${esc(T('doc.font.'+f.key))}</option>`).join('')}
            </select>
            <select id="docFontSize" class="vb-preset-sel" title="${esc(T('vb.fontSize'))}">
              ${DOC_FONT_SIZES.map(sz=> `<option value="${sz}">${sz}</option>`).join('')}
            </select>
            <input type="color" id="docFontColor" class="vb-color-input" title="${esc(T('doc.fontColor'))}">
          </div>
          <div class="vb-tool-group">
            <button type="button" class="vb-tool-btn" data-cmd="justifyLeft" title="${esc(T('vb.alignLeft'))}">◧</button>
            <button type="button" class="vb-tool-btn" data-cmd="justifyCenter" title="${esc(T('vb.alignCenter'))}">▣</button>
            <button type="button" class="vb-tool-btn" data-cmd="justifyRight" title="${esc(T('vb.alignRight'))}">◨</button>
          </div>
          <div class="vb-tool-group">
            <button type="button" class="vb-tool-btn" data-cmd="insertUnorderedList" title="${esc(T('doc.bullet'))}">•</button>
            <button type="button" class="vb-tool-btn" data-cmd="insertOrderedList" title="${esc(T('doc.numbered'))}">1.</button>
          </div>
          <div class="vb-tool-group">
            <button type="button" class="vb-tool-btn" data-doc-add="textbox" title="${esc(T('vb.textbox'))}">▢T</button>
            <button type="button" class="vb-tool-btn" data-doc-add="rect" title="${esc(T('vb.rect'))}">▭</button>
            <button type="button" class="vb-tool-btn" data-doc-add="ellipse" title="${esc(T('vb.ellipse'))}">⬭</button>
            <button type="button" class="vb-tool-btn" id="docAddEmoji" title="${esc(T('vb.emoji'))}">😀</button>
          </div>
          <div class="vb-tool-group">
            <label class="vb-tool-label">${esc(T('vb.canvasBg'))}</label>
            <input type="color" id="docBgColor" class="vb-color-input" value="${bgPickerVal}">
          </div>
          <div class="vb-tool-group vb-zoom-group">
            <span class="vb-tool-label">${esc(T('vb.zoom'))}</span>
            <input type="range" id="docZoomRange" min="50" max="200" value="${Math.round(docZoom*100)}" class="vb-zoom-range">
            <span id="docZoomPct" class="vb-zoom-pct">${Math.round(docZoom*100)}%</span>
          </div>
        </div>
        <div class="doc-scroll" id="docScroll">
          ${navBar('top')}
          <div class="doc-page-wrap" id="docPageWrap" style="transform:scale(${docZoom}); transform-origin:top center;">
            <div class="doc-page" id="docPage" contenteditable="true" style="background:${pageBg};">${curPage.html}</div>
            <div class="doc-overlay" id="docOverlay"></div>
          </div>
          ${navBar('bottom')}
        </div>
        <div class="doc-inspector" id="docInspector"></div>
      </div>`;

    body.querySelector('#docBack').addEventListener('click', async ()=>{ openBookId = null; docZoom = 1; await renderDiaryBookPage(body); });

    const nameInp = body.querySelector('#docName');
    let nt = null;
    const commitName = async ()=>{ book.name = nameInp.value.trim(); await saveDiaryBooks(); };
    nameInp.addEventListener('input', ()=>{ clearTimeout(nt); nt = setTimeout(commitName, 500); });
    nameInp.addEventListener('blur', ()=>{ clearTimeout(nt); commitName(); });

    const page = body.querySelector('#docPage');
    const fc = body.querySelector('#docFontColor');
    if(fc){
      const themeText = getComputedStyle(document.documentElement).getPropertyValue('--c-text').trim() || '#2B2B2B';
      if(/^#[0-9a-fA-F]{6}$/.test(themeText)) fc.value = themeText;
    }

    // Autosave current page html (debounced).
    let pt = null;
    const saveCurrentPage = ()=>{
      curPage.html = page.innerHTML;
      clearTimeout(pt); pt = setTimeout(()=> saveDiaryBooks(), 500);
    };

    body.querySelectorAll('[data-cmd]').forEach(btn=> btn.addEventListener('click', ()=>{
      page.focus();
      document.execCommand(btn.dataset.cmd, false, null);
      saveCurrentPage();
    }));
    body.querySelector('#docHeading').addEventListener('change', (e)=>{
      page.focus();
      document.execCommand('formatBlock', false, e.target.value);
      saveCurrentPage();
    });
    body.querySelector('#docFontFamily').addEventListener('change', (e)=>{
      page.focus();
      document.execCommand('fontName', false, e.target.value || 'inherit');
      saveCurrentPage();
    });
    body.querySelector('#docFontSize').addEventListener('change', (e)=>{
      page.focus();
      document.execCommand('fontSize', false, '7');
      body.querySelectorAll('#docPage font[size="7"]').forEach(f=>{ f.removeAttribute('size'); f.style.fontSize = e.target.value + 'px'; });
      saveCurrentPage();
    });
    body.querySelector('#docFontColor').addEventListener('input', (e)=>{
      page.focus();
      document.execCommand('foreColor', false, e.target.value);
      saveCurrentPage();
    });
    body.querySelector('#docBgColor').addEventListener('input', async (e)=>{
      book.bg = e.target.value;
      page.style.background = book.bg;
      await saveDiaryBooks();
    });

    const applyDocZoom = (z)=>{
      docZoom = Math.min(2, Math.max(0.5, z));
      const wrap = body.querySelector('#docPageWrap');
      if(wrap) wrap.style.transform = `scale(${docZoom})`;
      const pct = body.querySelector('#docZoomPct'); if(pct) pct.textContent = Math.round(docZoom*100) + '%';
      const rng = body.querySelector('#docZoomRange'); if(rng) rng.value = Math.round(docZoom*100);
    };
    body.querySelector('#docZoomRange').addEventListener('input', (e)=> applyDocZoom(parseInt(e.target.value,10)/100));
    body.querySelector('#docScroll').addEventListener('wheel', (e)=>{
      if(!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      applyDocZoom(docZoom * (e.deltaY < 0 ? 1.1 : 0.9));
    }, { passive: false });

    page.addEventListener('input', ()=>{ handleAutoList(page); saveCurrentPage(); });
    page.addEventListener('blur', ()=>{ curPage.html = page.innerHTML; saveDiaryBooks(); });
    // Clicking into the text area (or anywhere that isn't a floating element)
    // deselects the current element so its handles disappear.
    page.addEventListener('pointerdown', ()=>{
      if(docSelId){ docSelId = null; paintDocOverlay(body, book, curPage); renderDocInspector(body, book, curPage); }
    });

    // Page navigation (both bars): first / prev / next / last + dropdown jump.
    const goToPage = (target)=>{
      if(target < 0 || target >= book.pages.length || target === openPageIdx) return;
      curPage.html = page.innerHTML;
      saveDiaryBooks();
      openPageIdx = target;
      renderDocEditor(body, book);
    };
    body.querySelectorAll('[data-nav]').forEach(btn=> btn.addEventListener('click', ()=>{
      const k = btn.dataset.nav;
      if(k === 'first') goToPage(0);
      else if(k === 'last') goToPage(book.pages.length - 1);
      else if(k === 'next') goToPage(openPageIdx + 1);
      else if(k === 'prev') goToPage(openPageIdx - 1);
    }));
    body.querySelectorAll('[data-pagesel]').forEach(sel=> sel.addEventListener('change', (e)=> goToPage(parseInt(e.target.value, 10))));
    body.querySelector('#docAddPage').addEventListener('click', async ()=>{
      curPage.html = page.innerHTML;
      book.pages.push({ html: '<p><br></p>', elements: [] });
      openPageIdx = book.pages.length - 1;
      await saveDiaryBooks();
      renderDocEditor(body, book);
    });
    const delPage = body.querySelector('#docDelPage');
    if(delPage) delPage.addEventListener('click', async ()=>{
      if(book.pages.length <= 1){ window.alert(T('doc.needOne')); return; }
      if(!window.confirm(T('doc.delPageConfirm').replace('{n}', openPageIdx+1))) return;
      book.pages.splice(openPageIdx, 1);
      if(openPageIdx >= book.pages.length) openPageIdx = book.pages.length - 1;
      await saveDiaryBooks();
      renderDocEditor(body, book);
    });

    // Floating elements: add buttons + emoji + render overlay.
    body.querySelectorAll('[data-doc-add]').forEach(btn=> btn.addEventListener('click', async ()=>{
      const el = makeEl(btn.dataset.docAdd);
      el.x = 60; el.y = 60;
      curPage.elements.push(el);
      docSelId = el.id;
      await saveDiaryBooks();
      paintDocOverlay(body, book, curPage);
      renderDocInspector(body, book, curPage);
    }));
    body.querySelector('#docAddEmoji').addEventListener('click', (e)=> openDocEmojiPicker(e, body, book, curPage));

    paintDocOverlay(body, book, curPage);
    renderDocInspector(body, book, curPage);
  }

  // Render floating elements into the overlay (reuses Vision Board's elHtml).
  function paintDocOverlay(body, book, pageObj){
    const ov = body.querySelector('#docOverlay');
    if(!ov) return;
    const savedSel = vbSelId;   // borrow VB element machinery by aliasing selection
    vbSelId = docSelId;
    ov.innerHTML = pageObj.elements.map(el=> elHtml(el)).join('');
    pageObj.elements.forEach(el=>{
      const node = ov.querySelector(`[data-el="${el.id}"]`);
      if(node) wireDocElement(node, el, book, pageObj, body, ov);
    });
    vbSelId = savedSel;
  }

  // "1." / "-" / "*" at the start of a line + Space → turn into a list.
  function handleAutoList(page){
    const sel = window.getSelection();
    if(!sel || !sel.rangeCount) return;
    const node = sel.anchorNode;
    if(!node || node.nodeType !== 3) return;
    const text = node.textContent;
    if(/^\s*(1\.|-|\*)\s$/.test(text)){
      const ordered = /^\s*1\.\s$/.test(text);
      node.textContent = '';
      document.execCommand(ordered ? 'insertOrderedList' : 'insertUnorderedList', false, null);
    }
  }

  // Drag/resize/rotate a floating doc element. Divides deltas by docZoom.
  function wireDocElement(node, el, book, pageObj, body, ov){
    const save = ()=> saveDiaryBooks();
    node.addEventListener('pointerdown', (e)=>{
      if(e.target.classList.contains('vb-el-handle') || e.target.classList.contains('vb-el-rotate')) return;
      e.stopPropagation();
      docSelId = el.id;
      paintDocOverlay(body, book, pageObj);
      renderDocInspector(body, book, pageObj);
      const sx = e.clientX, sy = e.clientY, ox = el.x, oy = el.y;
      const move = (ev)=>{
        el.x = Math.round(ox + (ev.clientX - sx) / docZoom);
        el.y = Math.round(oy + (ev.clientY - sy) / docZoom);
        el.x = Math.max(0, el.x); el.y = Math.max(0, el.y);
        const n = ov.querySelector(`[data-el="${el.id}"]`);
        if(n){ n.style.left = el.x+'px'; n.style.top = el.y+'px'; }
      };
      const up = ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); save(); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    });
    const handle = node.querySelector('.vb-el-handle');
    if(handle) handle.addEventListener('pointerdown', (e)=>{
      e.stopPropagation();
      const sx = e.clientX, sy = e.clientY, ow = el.w, oh = el.h;
      const move = (ev)=>{
        let nw = ow + (ev.clientX - sx) / docZoom;
        let nh = oh + (ev.clientY - sy) / docZoom;
        el.w = Math.round(Math.max(24, nw)); el.h = Math.round(Math.max(24, nh));
        const n = ov.querySelector(`[data-el="${el.id}"]`);
        if(n){ n.style.width = el.w+'px'; n.style.height = el.h+'px'; }
      };
      const up = ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); save(); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    });
    const rotHandle = node.querySelector('.vb-el-rotate');
    if(rotHandle) rotHandle.addEventListener('pointerdown', (e)=>{
      e.stopPropagation();
      const rect = node.getBoundingClientRect();
      const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
      const move = (ev)=>{
        let deg = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90;
        deg = Math.round((deg + 360) % 360);
        if(ev.shiftKey) deg = Math.round(deg/15)*15;
        el.rotation = deg;
        const n = ov.querySelector(`[data-el="${el.id}"]`);
        if(n) n.style.transform = `rotate(${deg}deg)`;
      };
      const up = ()=>{ document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); save(); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    });
  }

  function openDocEmojiPicker(e, body, book, pageObj){
    const existing = document.getElementById('docEmojiPop');
    if(existing){ existing.remove(); return; }
    const pop = document.createElement('div');
    pop.id = 'docEmojiPop'; pop.className = 'vb-emoji-pop';
    pop.innerHTML = EMOJI_SET.map(em=> `<button type="button" class="vb-emoji-opt" data-emoji="${em}">${em}</button>`).join('');
    const rect = e.currentTarget.getBoundingClientRect();
    pop.style.left = rect.left + 'px'; pop.style.top = (rect.bottom + 6) + 'px';
    document.body.appendChild(pop);
    const closePop = (ev)=>{ if(!pop.contains(ev.target) && ev.target !== e.currentTarget){ pop.remove(); document.removeEventListener('pointerdown', closePop); } };
    setTimeout(()=> document.addEventListener('pointerdown', closePop), 0);
    pop.querySelectorAll('[data-emoji]').forEach(b=> b.addEventListener('click', async ()=>{
      const el = makeEl('emoji', { text: b.dataset.emoji, x: 60, y: 60 });
      pageObj.elements.push(el);
      docSelId = el.id;
      await saveDiaryBooks();
      paintDocOverlay(body, book, pageObj);
      renderDocInspector(body, book, pageObj);
      pop.remove(); document.removeEventListener('pointerdown', closePop);
    }));
  }

  // Inspector for the selected floating doc element (reuses VB inspector logic
  // by aliasing vbSelId and calling a slim version). Kept simple: fill/color/
  // text/size/opacity(n/a)/shadow/rotation + delete.
  function renderDocInspector(body, book, pageObj){
    const host = body.querySelector('#docInspector');
    if(!host) return;
    const el = pageObj.elements.find(e=> e.id === docSelId);
    if(!el){ host.innerHTML = ''; host.classList.remove('open'); return; }
    host.classList.add('open');
    const isText = el.type === 'text' || el.type === 'textbox';
    const isEmoji = el.type === 'emoji';
    const hasFill = !isText && !isEmoji;
    host.innerHTML = `
      <div class="vb-insp-head">
        <span>${esc(T('vb.type.'+el.type))}</span>
        <button type="button" class="vb-insp-del" id="docElDel">🗑️</button>
      </div>
      ${isText ? `
        <label class="vb-insp-label">${esc(T('vb.textContent'))}</label>
        <textarea id="docElText" class="goal-input" rows="2">${esc(el.text||'')}</textarea>
        <label class="vb-insp-label">${esc(T('vb.fontSize'))} <span class="vb-insp-val">${el.fontSize||18}</span></label>
        <input type="range" id="docElFont" min="8" max="120" value="${el.fontSize||18}" class="vb-zoom-range">` : ''}
      ${isEmoji ? `
        <label class="vb-insp-label">${esc(T('vb.emojiSize'))} <span class="vb-insp-val">${el.fontSize||64}</span></label>
        <input type="range" id="docElEmojiSize" min="16" max="200" value="${el.fontSize||64}" class="vb-zoom-range">` : ''}
      ${hasFill ? `
        <label class="vb-insp-label">${esc(T('vb.fill'))}</label>
        <div class="vb-swatches" id="docFillSw">${VB_COLORS.map(c=> `<button type="button" class="vb-sw ${el.fill===c?'on':''}" data-fill="${c}" style="background:${c}"></button>`).join('')}
          <input type="color" class="vb-color-input" id="docFillCustom" value="${el.fill==='transparent'?'#ffffff':esc(el.fill)}"></div>` : ''}
      ${(isText||hasFill) ? `
        <label class="vb-insp-label">${esc(isText ? T('vb.textColor') : T('vb.strokeColor'))}</label>
        <div class="vb-swatches" id="docColorSw">${VB_COLORS.map(c=> `<button type="button" class="vb-sw ${el.color===c?'on':''}" data-color="${c}" style="background:${c}"></button>`).join('')}
          <input type="color" class="vb-color-input" id="docColorCustom" value="${esc(el.color||'#000000')}"></div>` : ''}
      <label class="vb-insp-label">${esc(T('vb.shadow'))}</label>
      <button type="button" class="vb-shadow-toggle ${el.shadow?'on':''}" id="docElShadow">${esc(el.shadow ? T('vb.shadowOn') : T('vb.shadowOff'))}</button>
      <label class="vb-insp-label">${esc(T('vb.rotation'))}</label>
      <div class="vb-rot-row">
        <input type="range" id="docElRotate" min="0" max="359" value="${el.rotation||0}" class="vb-zoom-range">
        <input type="number" id="docElRotNum" min="0" max="359" value="${el.rotation||0}" class="vb-rot-num"></div>`;

    const repaint = async ()=>{ await saveDiaryBooks(); paintDocOverlay(body, book, pageObj); };
    host.querySelector('#docElDel').addEventListener('click', async ()=>{
      pageObj.elements = pageObj.elements.filter(x=> x.id !== el.id);
      docSelId = null; await saveDiaryBooks(); paintDocOverlay(body, book, pageObj); renderDocInspector(body, book, pageObj);
    });
    const txt = host.querySelector('#docElText');
    if(txt){ let tt=null; txt.addEventListener('input', ()=>{ el.text = txt.value; clearTimeout(tt); tt=setTimeout(repaint,300); }); }
    const font = host.querySelector('#docElFont');
    if(font) font.addEventListener('input', ()=>{ el.fontSize = parseInt(font.value,10); const v=host.querySelector('.vb-insp-val'); if(v)v.textContent=el.fontSize; repaint(); });
    const esz = host.querySelector('#docElEmojiSize');
    if(esz) esz.addEventListener('input', ()=>{ el.fontSize = parseInt(esz.value,10); const v=host.querySelector('.vb-insp-val'); if(v)v.textContent=el.fontSize; repaint(); });
    host.querySelectorAll('[data-fill]').forEach(b=> b.addEventListener('click', ()=>{ el.fill = b.dataset.fill; repaint(); renderDocInspector(body, book, pageObj); }));
    host.querySelectorAll('[data-color]').forEach(b=> b.addEventListener('click', ()=>{ el.color = b.dataset.color; repaint(); renderDocInspector(body, book, pageObj); }));
    const fc = host.querySelector('#docFillCustom');
    if(fc) fc.addEventListener('input', ()=>{ el.fill = fc.value; repaint(); });
    const cc = host.querySelector('#docColorCustom');
    if(cc) cc.addEventListener('input', ()=>{ el.color = cc.value; repaint(); });
    const shadowBtn = host.querySelector('#docElShadow');
    if(shadowBtn) shadowBtn.addEventListener('click', ()=>{ el.shadow = !el.shadow; repaint(); renderDocInspector(body, book, pageObj); });
    const rot = host.querySelector('#docElRotate');
    const rotN = host.querySelector('#docElRotNum');
    const applyRot = (deg)=>{ deg = Math.max(0, Math.min(359, isNaN(deg)?0:deg)); el.rotation = deg; if(rot)rot.value=deg; if(rotN)rotN.value=deg; const n=body.querySelector(`#docOverlay [data-el="${el.id}"]`); if(n)n.style.transform=`rotate(${deg}deg)`; clearTimeout(el._rt); el._rt=setTimeout(()=>saveDiaryBooks(),300); };
    if(rot) rot.addEventListener('input', ()=> applyRot(parseInt(rot.value,10)));
    if(rotN) rotN.addEventListener('input', ()=> applyRot(parseInt(rotN.value,10)));
  }

  /* ================= Export / print (5 pages) ================= */
  // Print the given panel via the browser dialog (Save as PDF). Theme colours
  // are kept by forcing color-adjust so backgrounds/accents print as shown.
  function printDiaryPanel(panel, title){
    if(!panel) return;
    const prevTitle = document.title;
    document.title = title || 'My Diary';
    panel.classList.add('diary-print-target');
    document.body.classList.add('diary-printing');
    const cleanup = ()=>{
      document.body.classList.remove('diary-printing');
      panel.classList.remove('diary-print-target');
      document.title = prevTitle;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  }

  // Build a monthly label like "กรกฎาคม 2026".
  function monthLabel(period){ return window.monthName(parseInt(period.slice(5,7),10)) + ' ' + period.slice(0,4); }

  // Build a read-only year export for Weekly Reflection: each month, each week's
  // fields that have content. Prints to PDF via the shared helper.
  async function exportWeeklyYear(year){
    let html = `<h2 class="diary-print-h1">${esc(T('wreflect.title'))} — ${esc(year)}</h2>`;
    for(let m=1; m<=12; m++){
      const period = year + '-' + String(m).padStart(2,'0');
      const saved = await window.Store.get(K_WEEKREFLECT(period));
      const data = (saved && typeof saved === 'object') ? saved : {};
      const weekKeys = Object.keys(data).filter(k=> data[k] && Object.keys(data[k]).length);
      if(!weekKeys.length) continue;   // skip empty months
      html += `<section class="diary-print-month"><h3 class="diary-print-mtitle">${esc(window.monthName(m))} ${esc(year)}</h3>`;
      weekKeys.sort((a,b)=> a-b).forEach(wk=>{
        const w = data[wk];
        html += `<div class="diary-print-block"><h4 class="diary-print-wk">${esc(T('habit.week'))} ${parseInt(wk,10)+1}</h4>`;
        [...WEEK_LEFT, ...WEEK_RIGHT, 'highlight'].forEach(key=>{
          if(w[key] && w[key].trim()) html += `<p class="diary-print-line"><strong>${esc(T('wreflect.'+key))}:</strong> ${esc(w[key])}</p>`;
        });
        html += `</div>`;
      });
      html += `</section>`;
    }
    printYearHtml(html, T('wreflect.title') + ' — ' + year);
  }

  async function exportMonthlyYear(year){
    let html = `<h2 class="diary-print-h1">${esc(T('mreflect.title'))} — ${esc(year)}</h2>`;
    for(let m=1; m<=12; m++){
      const period = year + '-' + String(m).padStart(2,'0');
      const saved = await window.Store.get(K_MONTHREFLECT(period));
      const data = (saved && typeof saved === 'object') ? saved : {};
      const keys = Object.keys(data).filter(k=> data[k] && String(data[k]).trim());
      if(!keys.length) continue;
      html += `<section class="diary-print-month"><h3 class="diary-print-mtitle">${esc(window.monthName(m))} ${esc(year)}</h3><div class="diary-print-block">`;
      MONTH_ROWS.flat().forEach(key=>{
        if(data[key] && String(data[key]).trim()) html += `<p class="diary-print-line"><strong>${esc(T('mreflect.'+key))}:</strong> ${esc(data[key])}</p>`;
      });
      html += `</div></section>`;
    }
    printYearHtml(html, T('mreflect.title') + ' — ' + year);
  }

  function printYearHtml(html, title){
    const wrap = document.createElement('div');
    wrap.className = 'panel settings-panel diary-year-print';
    wrap.innerHTML = html || `<p class="setting-desc">${esc(T('exp.empty'))}</p>`;
    document.body.appendChild(wrap);
    printDiaryPanel(wrap, title);
    setTimeout(()=>{ if(wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
  }

  // Small modal to pick month vs year before exporting a Reflection page.
  function openReflectExportModal(onPick){
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(T('exp.chooseScope'))}</h3>
          <button type="button" class="acc-modal-close" id="expClose">✕</button>
        </div>
        <div class="acc-modal-body">
          <p class="setting-desc">${esc(T('exp.chooseDesc'))}</p>
          <div class="exp-scope-row">
            <button type="button" class="btn btn-ghost exp-scope-btn" data-scope="month">${esc(T('exp.month'))}</button>
            <button type="button" class="btn btn-primary exp-scope-btn" data-scope="year">${esc(T('exp.year'))}</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = ()=> overlay.remove();
    overlay.querySelector('#expClose').addEventListener('click', close);
    overlay.addEventListener('click', (e)=>{ if(e.target === overlay) close(); });
    overlay.querySelectorAll('[data-scope]').forEach(b=> b.addEventListener('click', ()=>{ const s = b.dataset.scope; close(); onPick(s); }));
  }

  /* ================= Summary page ================= */
  let summaryYear = null;   // which year the summary shows
  const SVG_NS_D = 'http://www.w3.org/2000/svg';
  function sEl(name, attrs){ const el = document.createElementNS(SVG_NS_D, name); for(const k in attrs) el.setAttribute(k, attrs[k]); return el; }
  function polarD(cx, cy, r, frac){ const a = frac*2*Math.PI - Math.PI/2; return [cx + r*Math.cos(a), cy + r*Math.sin(a)]; }

  // Read every month of a year for a given storage-key builder into {period:data}.
  async function readYear(keyFn){
    if(!summaryYear) summaryYear = zoneTodayYear();
    const out = {};
    for(let m=1; m<=12; m++){
      const period = summaryYear + '-' + String(m).padStart(2,'0');
      const saved = await window.Store.get(keyFn(period));
      out[period] = (saved && typeof saved === 'object') ? saved : {};
    }
    return out;
  }
  function zoneTodayYear(){ return new Intl.DateTimeFormat('en-CA',{ year:'numeric' }).format(new Date()); }
  function daysInMonthNum(year, m){ return new Date(parseInt(year,10), m, 0).getDate(); }

  async function renderSummaryPage(body){
    if(!summaryYear) summaryYear = zoneTodayYear();
    await loadHabits();   // need the habit list for daily/weekly grouping
    await loadFeltCfg();
    const years = availableYears();

    body.innerHTML = `
      <div class="panel settings-panel" id="sumPanel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('sum.title'))}</h3>
          <div class="sum-head-actions">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="sumYearSel">${years.map(y=> `<option value="${y}" ${y===summaryYear?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="sumExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>

        <h4 class="sum-group-title">${esc(T('sum.habitGroup'))}</h4>
        <div class="sum-card sum-card-wide">
          <div class="sum-card-title">${esc(T('sum.water'))}</div>
          <div class="sum-water-row">
            <div class="sum-water-donut"><div class="sum-water-donut-label">${esc(T('sum.waterActual'))}</div><div id="sumWaterActual"></div></div>
            <div class="sum-water-donut"><div class="sum-water-donut-label">${esc(T('sum.waterYear'))}</div><div id="sumWaterYear"></div></div>
          </div>
        </div>
        <div class="sum-grid">
          <div class="sum-card"><div class="sum-card-title">${esc(T('sum.dailyHabits'))}</div><div id="sumDailyBars"></div></div>
          <div class="sum-card"><div class="sum-card-title">${esc(T('sum.weeklyHabits'))}</div><div id="sumWeeklyBars"></div></div>
        </div>

        <h4 class="sum-group-title" style="margin-top:26px;">${esc(T('sum.moodGroup'))}</h4>
        <div class="sum-card sum-card-wide">
          <div class="sum-card-title">${esc(T('mood.sleepQuality'))}</div>
          <div id="sumSleep"></div>
        </div>
        <div class="sum-grid">
          <div class="sum-card"><div class="sum-card-title">${esc(T('mood.energyLevel'))}</div><div id="sumEnergy"></div></div>
          <div class="sum-card"><div class="sum-card-title">${esc(T('mood.stressLevel'))}</div><div id="sumStress"></div></div>
        </div>
        <div class="sum-grid sum-cal-grid" style="margin-top:16px;">
          <div class="sum-card"><div class="sum-card-title">${esc(T('sum.moodCalendar'))}</div><div id="sumMoodCal"></div></div>
          <div class="sum-card"><div class="sum-card-title">${esc(T('sum.feltCalendar'))}</div><div id="sumFeltCal"></div></div>
        </div>
      </div>`;

    body.querySelector('#sumYearSel').addEventListener('change', async (e)=>{ summaryYear = e.target.value; await renderSummaryPage(body); });
    body.querySelector('#sumExport').addEventListener('click', ()=>{
      const panel = body.querySelector('#sumPanel');
      printDiaryPanel(panel, T('sum.title') + ' — ' + summaryYear);
    });

    await renderHabitSummary(body);
    await renderMoodSummary(body);
  }

  async function renderHabitSummary(body){
    const ticksYear = await readYear(K_TICKS);
    const waterYear = await readYear(K_WATER);

    // Daily habits: sum done across the year vs sum of monthly goals.
    const daily = habits.filter(h=> h.kind === 'daily' && !h.hidden);
    const dailyItems = daily.map(h=>{
      let done = 0, goal = 0;
      for(let m=1; m<=12; m++){
        const period = summaryYear + '-' + String(m).padStart(2,'0');
        const t = ticksYear[period] || {};
        done += Array.isArray(t[h.id]) ? t[h.id].length : 0;
        goal += goalDaysFor(h);
      }
      const pct = goal > 0 ? Math.round(done/goal*100) : 0;
      return { name: h.name, pct, done, goal };
    });
    renderPctBars(body.querySelector('#sumDailyBars'), dailyItems, '#5B9BD5');

    // Weekly habits: same idea, using weekly goal per month summed.
    const weekly = habits.filter(h=> h.kind === 'weekly' && !h.hidden);
    const weeklyItems = weekly.map(h=>{
      let done = 0, goal = 0;
      for(let m=1; m<=12; m++){
        const period = summaryYear + '-' + String(m).padStart(2,'0');
        const t = ticksYear[period] || {};
        done += Array.isArray(t[h.id]) ? t[h.id].length : 0;
        goal += weeksInMonthNum(summaryYear, m);   // 1 tick target per week
      }
      const pct = goal > 0 ? Math.round(done/goal*100) : 0;
      return { name: h.name, pct, done, goal };
    });
    renderPctBars(body.querySelector('#sumWeeklyBars'), weeklyItems, '#7FB8A4');

    // Water: two donuts.
    //  - Actual: over days that HAD water, how full (8/day = 100%).
    //  - Year:   over every day of the year, how full (8 * 365 = 100%).
    // Glass 9 is "over" — counted separately as dark-blue overflow (within the ring).
    let baseActual = 0, overActual = 0, daysDrank = 0;
    let baseYear = 0, overYear = 0, yearDays = 0;
    for(let m=1; m<=12; m++){
      const period = summaryYear + '-' + String(m).padStart(2,'0');
      const w = waterYear[period] || {};
      const dim = daysInMonthNum(summaryYear, m);
      yearDays += dim;
      for(let d=1; d<=dim; d++){
        const g = w[d] || 0;
        const base = Math.min(g, 8);      // 1–8 glasses
        const over = Math.max(0, g - 8);  // glass 9 (overflow)
        baseYear += base; overYear += over;
        if(g > 0){ daysDrank++; baseActual += base; overActual += over; }
      }
    }
    renderWaterDonut(body.querySelector('#sumWaterActual'), baseActual, overActual, daysDrank * 8);
    renderWaterDonut(body.querySelector('#sumWaterYear'), baseYear, overYear, yearDays * 8);
  }

  function weeksInMonthNum(year, m){
    // Number of ISO-ish weeks touched by the month (approx: ceil(days/7) + offset).
    const dim = daysInMonthNum(year, m);
    const first = new Date(parseInt(year,10), m-1, 1).getDay();
    return Math.ceil((dim + first) / 7);
  }

  // Horizontal % bars, one per habit (1 row = 1 bar).
  function renderPctBars(host, items, color){
    if(!host) return;
    if(!items.length){ host.innerHTML = `<p class="sum-empty">${esc(T('sum.noHabits'))}</p>`; return; }
    host.innerHTML = items.map(it=> `
      <div class="sum-bar-row">
        <div class="sum-bar-label" title="${esc(it.name)}">${esc(it.name)}</div>
        <div class="sum-bar-track"><div class="sum-bar-fill" style="width:${Math.min(it.pct,100)}%; background:${color};"></div></div>
        <div class="sum-bar-pct">${it.pct}%</div>
      </div>`).join('');
  }

  // Water donut: base (light blue 1–8) + overflow (dark blue, glass 9) + track.
  // capacity = 8 * days. pct shown = base/capacity (overflow shown as extra ring).
  function renderWaterDonut(host, base, over, capacity){
    if(!host) return;
    if(capacity === 0){ host.innerHTML = `<p class="sum-empty">${esc(T('sum.noData'))}</p>`; return; }
    const pct = Math.round(base/capacity*100);
    const overPct = Math.round(over/capacity*100);
    const size = 168, cx = size/2, cy = size/2, rOut = 70, rIn = 46;
    const rMid = (rOut+rIn)/2, circ = 2*Math.PI*rMid, sw = rOut-rIn;
    const svg = sEl('svg', { viewBox:`0 0 ${size} ${size}`, class:'sum-donut-svg' });
    // Track (grey).
    svg.appendChild(sEl('circle', { cx, cy, r:rMid, fill:'none', stroke:'var(--c-border)', 'stroke-width':sw }));
    // Base arc (light blue) from 12 o'clock.
    if(base > 0) svg.appendChild(sEl('circle', { cx, cy, r:rMid, fill:'none', stroke:'#5B9BD5', 'stroke-width':sw,
      'stroke-dasharray':`${circ*Math.min(pct,100)/100} ${circ}`, transform:`rotate(-90 ${cx} ${cy})` }));
    // Overflow arc (dark blue) continues after the base.
    if(over > 0) svg.appendChild(sEl('circle', { cx, cy, r:rMid, fill:'none', stroke:'#1E3A5F', 'stroke-width':sw,
      'stroke-dasharray':`${circ*Math.min(overPct,100)/100} ${circ}`, 'stroke-dashoffset':`${-circ*Math.min(pct,100)/100}`, transform:`rotate(-90 ${cx} ${cy})` }));
    const label = sEl('text', { x:cx, y:cy-4, 'text-anchor':'middle', 'dominant-baseline':'central', 'font-size':'26', 'font-weight':'800', fill:'var(--c-text)' });
    label.textContent = pct + '%';
    svg.appendChild(label);
    const sub = sEl('text', { x:cx, y:cy+18, 'text-anchor':'middle', 'dominant-baseline':'central', 'font-size':'10.5', fill:'var(--c-muted)' });
    sub.textContent = (base + over) + ' / ' + capacity;
    svg.appendChild(sub);
    host.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'sum-donut-wrap';
    wrap.appendChild(svg);
    // Legend (only shows overflow row when there is any).
    const legend = document.createElement('div');
    legend.className = 'sum-donut-legend';
    legend.innerHTML = `<div class="sum-leg-item"><span class="sum-leg-dot" style="background:#5B9BD5"></span>${esc(T('sum.waterBase'))}</div>` +
      (over > 0 ? `<div class="sum-leg-item"><span class="sum-leg-dot" style="background:#1E3A5F"></span>${esc(T('sum.waterOver'))}</div>` : '');
    const col = document.createElement('div'); col.className = 'sum-donut-col';
    col.appendChild(wrap); col.appendChild(legend);
    host.appendChild(col);
  }

  /* ---- Mood summary ---- */
  const SLEEP_COLORS = ['#E6DCF2','#C9B3E6','#A98BD4','#8863BE','#5E3A9E'];  // veryPoor(light)→excellent(dark) purple

  async function renderMoodSummary(body){
    const moodYear = await readYear(K_MOOD);
    // Flatten all days of the year into a list of day-records with month/day.
    const allDays = [];  // {month, day, rec}
    for(let m=1; m<=12; m++){
      const period = summaryYear + '-' + String(m).padStart(2,'0');
      const md = moodYear[period] || {};
      const dim = daysInMonthNum(summaryYear, m);
      for(let d=1; d<=dim; d++){ allDays.push({ month:m, day:d, rec: md[d] || {} }); }
    }

    // --- Sleep: % per level (1–5) + donut + average with purple star ---
    const sleepCounts = [0,0,0,0,0];
    let sleepSum = 0, sleepN = 0;
    allDays.forEach(({rec})=>{ if(rec.sleep){ sleepCounts[rec.sleep-1]++; sleepSum += rec.sleep; sleepN++; } });
    renderSleepSummary(body.querySelector('#sumSleep'), sleepCounts, sleepN, sleepN ? sleepSum/sleepN : 0);

    // --- Energy / Stress: average battery (1–10) ---
    let eSum=0, eN=0, sSum=0, sN=0;
    allDays.forEach(({rec})=>{ if(rec.energy){ eSum+=rec.energy; eN++; } if(rec.stress){ sSum+=rec.stress; sN++; } });
    renderBattery(body.querySelector('#sumEnergy'), eN ? eSum/eN : 0, 10, '#6DBE45', eN);
    renderBattery(body.querySelector('#sumStress'), sN ? sSum/sN : 0, 10, '#D7565B', sN);

    // --- Mood calendar (emoji from morning+evening mix) ---
    renderMoodCalendar(body.querySelector('#sumMoodCal'), allDays, 'mix');
    // --- Felt calendar (colour from felt) ---
    renderMoodCalendar(body.querySelector('#sumFeltCal'), allDays, 'felt');
  }

  function renderSleepSummary(host, counts, total, avg){
    if(!host) return;
    if(total === 0){ host.innerHTML = `<p class="sum-empty">${esc(T('sum.noData'))}</p>`; return; }
    // Donut of the 5 levels.
    const size = 168, cx = size/2, cy = size/2, rOut = 70, rIn = 46;
    const rMid = (rOut+rIn)/2, circ = 2*Math.PI*rMid, sw = rOut-rIn;
    const svg = sEl('svg', { viewBox:`0 0 ${size} ${size}`, class:'sum-donut-svg' });
    svg.appendChild(sEl('circle', { cx, cy, r:rMid, fill:'none', stroke:'var(--c-border)', 'stroke-width':sw }));
    let acc = 0;
    counts.forEach((c,i)=>{
      if(!c) return;
      const frac = c/total;
      svg.appendChild(sEl('circle', { cx, cy, r:rMid, fill:'none', stroke:SLEEP_COLORS[i], 'stroke-width':sw,
        'stroke-dasharray':`${circ*frac} ${circ}`, 'stroke-dashoffset':`${-circ*acc}`, transform:`rotate(-90 ${cx} ${cy})` }));
      acc += frac;
    });
    // Center: "3.4 ★" as one centred text (number + purple star via tspan),
    // so the whole group sits dead-centre in the donut.
    const line = sEl('text', { x:cx, y:cy-6, 'text-anchor':'middle', 'dominant-baseline':'central', 'font-size':'24', 'font-weight':'800' });
    const numSpan = sEl('tspan', { fill:'var(--c-text)' }); numSpan.textContent = avg.toFixed(1) + ' ';
    const starSpan = sEl('tspan', { fill:'#7E5BB5' }); starSpan.textContent = '★';
    line.appendChild(numSpan); line.appendChild(starSpan);
    svg.appendChild(line);
    const sub = sEl('text', { x:cx, y:cy+16, 'text-anchor':'middle', 'dominant-baseline':'central', 'font-size':'9.5', fill:'var(--c-muted)' });
    sub.textContent = T('sum.avgOf5');
    svg.appendChild(sub);

    // Per-level % rows.
    const rows = SLEEP_LEVELS.map((lv,i)=>{
      const pct = Math.round(counts[i]/total*100);
      return `<div class="sum-sleep-row">
        <span class="sum-sleep-dot" style="background:${SLEEP_COLORS[i]}"></span>
        <span class="sum-sleep-name">${esc(T('mood.sleep.'+lv))}</span>
        <div class="sum-bar-track sum-sleep-track"><div class="sum-bar-fill" style="width:${pct}%; background:${SLEEP_COLORS[i]};"></div></div>
        <span class="sum-sleep-pct">${pct}%</span>
      </div>`;
    }).join('');

    host.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'sum-sleep-wrap';
    const donutCol = document.createElement('div'); donutCol.className = 'sum-donut-wrap'; donutCol.appendChild(svg);
    const rowsCol = document.createElement('div'); rowsCol.className = 'sum-sleep-rows'; rowsCol.innerHTML = rows;
    wrap.appendChild(donutCol); wrap.appendChild(rowsCol);
    host.appendChild(wrap);
  }

  // Battery gauge: horizontal cell with a fill proportional to avg/max.
  function renderBattery(host, avg, max, color, n){
    if(!host) return;
    if(n === 0){ host.innerHTML = `<p class="sum-empty">${esc(T('sum.noData'))}</p>`; return; }
    const pct = Math.round(avg/max*100);
    host.innerHTML = `
      <div class="sum-battery-wrap">
        <div class="sum-battery">
          <div class="sum-battery-fill" style="width:${pct}%; background:${color};"></div>
          <span class="sum-battery-text">${avg.toFixed(1)} / ${max}</span>
        </div>
        <div class="sum-battery-cap"></div>
      </div>
      <div class="sum-battery-sub">${esc(T('sum.avgFrom').replace('{n}', n))}</div>`;
  }

  // Calendar grid: 12 month columns × 31 day rows + a KEY panel on the right.
  // mode 'mix' → emoji in circle + emoji key (6). mode 'felt' → colour circle + colour key (22).
  function renderMoodCalendar(host, allDays, mode){
    if(!host) return;
    const map = {};
    allDays.forEach(o=>{ map[o.month+'-'+o.day] = o.rec; });
    const monthLabels = ['J','F','M','A','M','J','J','A','S','O','N','D'];
    let grid = '<div class="sum-cal"><div class="sum-cal-corner"></div>';
    monthLabels.forEach(l=> grid += `<div class="sum-cal-mhead">${l}</div>`);
    for(let d=1; d<=31; d++){
      grid += `<div class="sum-cal-dhead">${d}</div>`;
      for(let m=1; m<=12; m++){
        const rec = map[m+'-'+d];
        const validDay = d <= daysInMonthNum(summaryYear, m);
        if(!validDay){ grid += `<div class="sum-cal-cell sum-cal-void"></div>`; continue; }
        if(mode === 'mix'){
          const res = rec ? mixResult(rec.morning, rec.evening) : null;
          grid += `<div class="sum-cal-cell" title="${m}/${d}">${res ? `<span class="sum-cal-emoji">${FACE_EMOJI[res]}</span>` : `<span class="sum-cal-c sum-cal-c-empty"></span>`}</div>`;
        }else{
          const col = (rec && rec.felt) ? feltColor(rec.felt) : '';
          grid += `<div class="sum-cal-cell" title="${m}/${d}${rec&&rec.felt?' · '+T('mood.felt.'+rec.felt):''}"><span class="sum-cal-c" style="${col?`background:${col};border-color:${col};`:''}"></span></div>`;
        }
      }
    }
    grid += '</div>';

    // KEY panel (single tall column).
    let key = '<div class="sum-cal-key"><div class="sum-cal-key-title">KEY</div>';
    if(mode === 'mix'){
      ['happy','okay','neutral','sad','angry','weary'].forEach(k=>{
        key += `<div class="sum-key-item"><span class="sum-key-emoji">${FACE_EMOJI[k]}</span><span class="sum-key-name">${esc(T('mood.face.'+k))}</span></div>`;
      });
    }else{
      FELT.forEach(f=>{
        key += `<div class="sum-key-item"><span class="sum-key-sq" style="background:${f.color}"></span><span class="sum-key-name">${esc(T('mood.felt.'+f.key))}</span></div>`;
      });
    }
    key += '</div>';

    host.innerHTML = `<div class="sum-cal-layout"><div class="sum-cal-scroll">${grid}</div><div class="sum-cal-gap"></div>${key}</div>`;
  }

  /* ================= Setting page ================= */
  async function renderSettingPage(body){
    await loadFeltCfg();
    const daily = habits.filter(h=> h.kind === 'daily');
    const weekly = habits.filter(h=> h.kind === 'weekly');
    const moodHabit = habits.find(h=> h.system && h.name === 'Mood Tracker');

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('set.title'))}</h3>
          <button class="btn btn-primary" id="diaryAddHabit">${esc(T('set.add'))}</button>
        </div>
        <p class="setting-desc">${esc(T('set.desc'))}</p>

        <div class="diary-set-group">
          <h4 class="diary-section-title">${esc(T('habit.daily'))}</h4>
          <div class="diary-set-list">${daily.map(setRowHtml).join('') || `<p class="setting-desc">${esc(T('set.none'))}</p>`}</div>
        </div>

        <div class="diary-set-group">
          <h4 class="diary-section-title">${esc(T('habit.weekly'))}</h4>
          <div class="diary-set-list">${weekly.map(setRowHtml).join('') || `<p class="setting-desc">${esc(T('set.none'))}</p>`}</div>
        </div>

        <div class="diary-set-group">
          <h4 class="diary-section-title">${esc(T('set.moodSection'))}</h4>
          ${moodHabit ? `
          <label class="set-mood-toggle">
            <span class="set-switch">
              <input type="checkbox" id="moodHideChk" ${moodHabit.hidden?'checked':''}>
              <span class="set-switch-slider"></span>
            </span>
            <span>${esc(T('set.hideMoodRow'))}</span>
          </label>` : ''}
          <div class="set-mood-colors-title">${esc(T('set.feltColors'))}</div>
          <div class="set-felt-grid">
            ${FELT.map(f=> `<label class="set-felt-item">
              <input type="color" class="set-felt-color" data-felt="${f.key}" value="${esc(feltColor(f.key))}">
              <span class="set-felt-name">${esc(T('mood.felt.'+f.key))}</span>
            </label>`).join('')}
          </div>
          <button type="button" class="btn btn-ghost set-felt-reset" id="feltReset">${esc(T('set.resetColors'))}</button>
        </div>
      </div>`;

    body.querySelector('#diaryAddHabit').addEventListener('click', ()=> openHabitModal(null));
    body.querySelectorAll('[data-edit-habit]').forEach(el=>
      el.addEventListener('click', ()=> openHabitModal(el.dataset.editHabit)));
    body.querySelectorAll('[data-del-habit]').forEach(el=>
      el.addEventListener('click', ()=> deleteHabit(el.dataset.delHabit)));
    body.querySelectorAll('[data-hide-habit]').forEach(el=>
      el.addEventListener('click', ()=> toggleHide(el.dataset.hideHabit)));

    const moodChk = body.querySelector('#moodHideChk');
    if(moodChk) moodChk.addEventListener('change', async ()=>{
      if(moodHabit){ moodHabit.hidden = moodChk.checked; await saveHabits(); }
    });
    body.querySelectorAll('[data-felt]').forEach(inp=> inp.addEventListener('input', async ()=>{
      feltCfg[inp.dataset.felt] = inp.value;
      await saveFeltCfg();
    }));
    body.querySelector('#feltReset').addEventListener('click', async ()=>{
      if(!window.confirm(T('set.resetConfirm'))) return;
      feltCfg = {};
      await saveFeltCfg();
      renderSettingPage(body);
    });
  }

  function setRowHtml(h){
    const goalLabel = h.goalMode === 'percent'
      ? (h.goalPercent || 0) + '%'
      : (h.goalDays || 0) + ' ' + T('set.daysUnit');
    return `<div class="diary-set-row ${h.hidden?'is-hidden':''}">
      <div class="diary-set-name">
        ${esc(h.name)}
        ${h.system ? `<span class="diary-sys-tag">${esc(T('habit.system'))}</span>` : ''}
        ${h.hidden ? `<span class="diary-hidden-tag">${esc(T('set.hidden'))}</span>` : ''}
      </div>
      <div class="diary-set-goal">${esc(goalLabel)}</div>
      <div class="diary-set-actions">
        ${h.system ? `<button class="acc-icon" data-hide-habit="${h.id}" title="${esc(T('set.hideToggle'))}">${h.hidden?'👁':'🚫'}</button>` : ''}
        <button class="acc-icon" data-edit-habit="${h.id}" title="${esc(T('edit'))}">✎</button>
        ${h.system ? '' : `<button class="acc-icon diary-del" data-del-habit="${h.id}" title="${esc(T('delete'))}">✕</button>`}
      </div>
    </div>`;
  }

  async function toggleHide(id){
    const h = habits.find(x=> x.id === id);
    if(!h) return;
    h.hidden = !h.hidden;
    await saveHabits();
    render();
  }

  async function deleteHabit(id){
    const h = habits.find(x=> x.id === id);
    if(!h || h.system) return;   // system habits can't be deleted
    if(!window.confirm(T('set.delConfirm').replace('{name}', h.name))) return;
    habits = habits.filter(x=> x.id !== id);
    await saveHabits();
    render();
  }

  function render(){ window.getModuleRender(ID)(); }

  /* ================= Mood page ================= */
  const SLEEP_LEVELS = ['veryPoor','poor','fair','good','excellent'];

  // Face moods, 1–5. The combined result of morning+evening comes from a lookup
  // table the user designed (not a formula). Angry+Sad yields a new mood,
  // "weary". Keys are morning*10+evening; values are result keys.
  const FACES = ['angry','sad','neutral','okay','happy'];           // 1..5 by index+1
  const FACE_EMOJI = { angry:'😠', sad:'😢', neutral:'😐', okay:'🙂', happy:'😄', weary:'😞' };
  const MOOD_MIX = {
    // morning \ evening : 1=angry 2=sad 3=neutral 4=okay 5=happy
    11:'angry', 12:'weary', 13:'angry', 14:'neutral', 15:'neutral',
    21:'weary', 22:'sad',   23:'sad',   24:'neutral', 25:'neutral',
    31:'angry', 32:'sad',   33:'neutral', 34:'neutral', 35:'neutral',
    41:'neutral', 42:'neutral', 43:'neutral', 44:'okay', 45:'okay',
    51:'neutral', 52:'neutral', 53:'neutral', 54:'okay', 55:'happy'
  };
  function mixResult(morning, evening){
    if(!morning || !evening) return null;
    return MOOD_MIX[morning*10 + evening] || null;
  }

  // "Today I Felt" — 22 single-select feelings, each with its own colour used
  // to paint that day's calendar circle. Keys are stable; labels come from i18n.
  const FELT = [
    { key:'happy',        color:'#4CAF50' },
    { key:'excited',      color:'#F58A3C' },
    { key:'calm',         color:'#7FB8A4' },
    { key:'relaxed',      color:'#8CC7B0' },
    { key:'proud',        color:'#E08DAE' },
    { key:'motivated',    color:'#EF6F53' },
    { key:'focused',      color:'#5B9BD5' },
    { key:'energetic',    color:'#F2C14E' },
    { key:'loved',        color:'#F28FB1' },
    { key:'grateful',     color:'#C9A227' },
    { key:'stressed',     color:'#C25B56' },
    { key:'anxious',      color:'#B5651D' },
    { key:'worried',      color:'#A47148' },
    { key:'confused',     color:'#9B8BB4' },
    { key:'distracted',   color:'#A0A0A0' },
    { key:'angry',        color:'#D7565B' },
    { key:'upset',        color:'#C56A78' },
    { key:'bored',        color:'#9EA3A8' },
    { key:'disappointed', color:'#8A7A9B' },
    { key:'drained',      color:'#7A7A85' },
    { key:'grief',        color:'#5E6B7E' },
    { key:'heartbroken',  color:'#6B4E71' }
  ];
  // Felt colour: user overrides (mod_diary_moodcfg) win over the FELT default.
  const feltColor = (key)=> (feltCfg && feltCfg[key]) || (FELT.find(f=> f.key === key) || {}).color || 'transparent';

  function moodOf(day){ return mood[day] || {}; }

  async function renderMoodPage(body){
    await loadMood();
    await loadTicks();
    await loadFeltCfg();
    const maxDay = maxSelectableDay();
    if(!moodDay || moodDay > maxDay){
      moodDay = maxDay > 0 ? maxDay : 1;
    }
    const days = daysInMonth(period);
    const years = availableYears();
    const months = Array.from({length:12}, (_,i)=> String(i+1).padStart(2,'0'));

    body.innerHTML = `
      <div class="panel settings-panel">
        <div class="acc-sum-head">
          <h3 class="setting-title">${esc(T('mood.title'))}</h3>
          <div class="acc-sum-pickers">
            <label class="acc-sum-picker"><span>${esc(T('sum.year'))}</span>
              <select id="moodYearSel">${years.map(y=> `<option value="${y}" ${y===yearOf(period)?'selected':''}>${y}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('sum.month'))}</span>
              <select id="moodMonthSel">${months.map(m=> `<option value="${m}" ${m===period.slice(5,7)?'selected':''}>${esc(window.monthName(parseInt(m,10)))}</option>`).join('')}</select>
            </label>
            <label class="acc-sum-picker"><span>${esc(T('water.day'))}</span>
              <select id="moodDaySel">${Array.from({length:maxDay}, (_,i)=> `<option value="${i+1}" ${i+1===moodDay?'selected':''}>${i+1}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-ghost diary-export-btn" id="moodExport">🖨️ ${esc(T('exp.button'))}</button>
          </div>
        </div>
        <p class="setting-desc">${esc(T('mood.desc'))}</p>
        <div id="moodBlocks"></div>
      </div>`;

    body.querySelector('#moodYearSel').addEventListener('change', async (e)=>{ period = e.target.value + '-' + period.slice(5,7); await renderMoodPage(body); });
    body.querySelector('#moodMonthSel').addEventListener('change', async (e)=>{ period = yearOf(period) + '-' + e.target.value; await renderMoodPage(body); });
    body.querySelector('#moodExport').addEventListener('click', ()=>{ printDiaryPanel(body.querySelector('.panel'), T('mood.title') + ' — ' + monthLabel(period)); });
    body.querySelector('#moodDaySel').addEventListener('change', (e)=>{ moodDay = parseInt(e.target.value,10); renderMoodBlocks(body); });

    renderMoodBlocks(body);
  }

  function renderMoodBlocks(body){
    const host = body.querySelector('#moodBlocks');
    if(!host) return;
    const m = moodOf(moodDay);

    const sleepBtns = SLEEP_LEVELS.map((lv,i)=>
      `<button type="button" class="mood-level-btn ${m.sleep===i+1?'sel':''}" data-sleep="${i+1}">
        <span class="mood-level-txt">${esc(T('mood.sleep.'+lv))}</span>
        <span class="mood-level-stars">${'★'.repeat(i+1)}${'☆'.repeat(4-i)}</span>
      </button>`).join('');
    const energyBtns = Array.from({length:10}, (_,i)=>{
      const n=i+1; const on = (m.energy||0) >= n;
      return `<button type="button" class="mood-scale-btn ${on?'on':''}" data-energy="${n}"><span class="mood-scale-icon">🔋</span><span class="mood-scale-num">${n}</span></button>`;
    }).join('');
    const stressBtns = Array.from({length:10}, (_,i)=>{
      const n=i+1; const on = (m.stress||0) >= n;
      return `<button type="button" class="mood-scale-btn ${on?'on':''}" data-stress="${n}"><span class="mood-scale-icon">💥</span><span class="mood-scale-num">${n}</span></button>`;
    }).join('');

    host.innerHTML = `
      <div class="mood-blocks-row">
        <div class="mood-block">
          <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.sleepQuality'))}</h4>${clearBtnHtml('sleep', m)}</div>
          <div class="mood-level-row">${sleepBtns}</div>
          ${calendarCirclesHtml('sleep', 5)}
        </div>
        <div class="mood-block">
          <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.energyLevel'))}</h4>${clearBtnHtml('energy', m)}</div>
          <div class="mood-scale-row">${energyBtns}</div>
          ${calendarCirclesHtml('energy', 10)}
        </div>
        <div class="mood-block">
          <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.stressLevel'))}</h4>${clearBtnHtml('stress', m)}</div>
          <div class="mood-scale-row">${stressBtns}</div>
          ${calendarCirclesHtml('stress', 10)}
        </div>
      </div>
      <div class="mood-block mood-faces-block">
        <div class="mood-faces-cols">
          <div class="mood-faces-col">
            <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.morning'))}</h4>${clearBtnHtml('morning', m)}</div>
            <div class="mood-faces-row">${faceBtns('morning', m.morning)}</div>
          </div>
          <div class="mood-faces-col">
            <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.evening'))}</h4>${clearBtnHtml('evening', m)}</div>
            <div class="mood-faces-row">${faceBtns('evening', m.evening)}</div>
          </div>
        </div>
        <div class="mood-mix-note">${esc(T('mood.mixNote'))}</div>
        ${mixCirclesHtml()}
      </div>
      <div class="mood-block">
        <div class="mood-block-head"><h4 class="diary-section-title">${esc(T('mood.felt'))}</h4>${clearBtnHtml('felt', m)}</div>
        <div class="mood-felt-grid">${feltBtns(m.felt)}</div>
        ${feltCirclesHtml()}
      </div>`;

    host.querySelectorAll('[data-sleep]').forEach(b=> b.addEventListener('click', ()=> setMoodField('sleep', parseInt(b.dataset.sleep,10), body)));
    host.querySelectorAll('[data-energy]').forEach(b=> b.addEventListener('click', ()=> setMoodField('energy', parseInt(b.dataset.energy,10), body)));
    host.querySelectorAll('[data-stress]').forEach(b=> b.addEventListener('click', ()=> setMoodField('stress', parseInt(b.dataset.stress,10), body)));
    host.querySelectorAll('[data-clear]').forEach(b=> b.addEventListener('click', ()=> clearMoodField(b.dataset.clear, body)));
    host.querySelectorAll('[data-face]').forEach(b=> b.addEventListener('click', ()=> setMoodField(b.dataset.face, parseInt(b.dataset.val,10), body)));
    host.querySelectorAll('[data-felt]').forEach(b=> b.addEventListener('click', ()=> setMoodFelt(b.dataset.felt, body)));
    host.querySelectorAll('[data-mood-day]:not([disabled])').forEach(c=> c.addEventListener('click', ()=>{ moodDay = parseInt(c.dataset.moodDay,10); const sel=body.querySelector('#moodDaySel'); if(sel) sel.value=moodDay; renderMoodBlocks(body); }));
  }

  // 22 feeling buttons; the selected one shows its colour. Single-select.
  function feltBtns(cur){
    return FELT.map(f=>{
      const sel = cur === f.key;
      return `<button type="button" class="mood-felt-btn ${sel?'sel':''}" data-felt="${f.key}"
        style="${sel?`background:${f.color};border-color:${f.color};color:#fff;`:''}">${esc(T('mood.felt.'+f.key))}</button>`;
    }).join('');
  }

  // Calendar row painted with each day's feeling colour (solid, not a percent).
  function feltCirclesHtml(){
    const days = daysInMonth(period);
    const maxDay = maxSelectableDay();
    const circles = Array.from({length:days}, (_,i)=>{
      const day = i+1;
      const felt = (mood[day] || {}).felt;
      const isSel = day === moodDay;
      const future = day > maxDay;
      const bg = felt ? feltColor(felt) : '';
      const title = day + (felt ? ' · ' + T('mood.felt.'+felt) : '');
      return `<button type="button" class="mood-felt-circle ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''} data-mood-day="${day}" title="${esc(title)}" style="${bg?`background:${bg};`:''}"><span class="mood-felt-num ${felt?'on-color':''}">${day}</span></button>`;
    }).join('');
    return `<div class="mood-felt-circles">${circles}</div>`;
  }

  // Feeling is single-select: tapping the same one clears it.
  async function setMoodFelt(key, body){
    const cur = moodOf(moodDay);
    if(cur.felt === key){ delete cur.felt; }
    else { cur.felt = key; }
    if(Object.keys(cur).length) mood[moodDay] = cur; else delete mood[moodDay];
    await saveMood();
    await syncMoodTick(moodDay);
    renderMoodBlocks(body);
  }

  // Five face buttons for morning/evening. `field` is 'morning'|'evening',
  // `cur` the currently selected value (1..5) for this day.
  function faceBtns(field, cur){
    return FACES.map((key,i)=>{
      const val = i+1;
      const sel = cur === val;
      return `<button type="button" class="mood-face-btn ${sel?'sel':''}" data-face="${field}" data-val="${val}" title="${esc(T('mood.face.'+key))}">${FACE_EMOJI[key]}</button>`;
    }).join('');
  }

  // Month row of circles showing the combined morning+evening result per day.
  // A day only shows a face once both morning and evening are set.
  function mixCirclesHtml(){
    const days = daysInMonth(period);
    const maxDay = maxSelectableDay();
    const circles = Array.from({length:days}, (_,i)=>{
      const day = i+1;
      const m = mood[day] || {};
      const res = mixResult(m.morning, m.evening);
      const isSel = day === moodDay;
      const future = day > maxDay;
      const face = res ? FACE_EMOJI[res] : '';
      return `<button type="button" class="mood-mix-circle ${isSel?'is-sel':''} ${future?'is-future':''} ${res?'has-face':''}" ${future?'disabled':''} data-mood-day="${day}" title="${day}${res?' · '+T('mood.face.'+res):''}">
        <span class="mood-mix-face">${face}</span>
        <span class="mood-mix-num">${day}</span>
      </button>`;
    }).join('');
    return `<div class="mood-mix-circles">${circles}</div>`;
  }

  // A small "clear" button shown only when the field has a value for this day.
  function clearBtnHtml(field, m){
    if(!m || m[field] == null) return '';
    return `<button type="button" class="mood-clear-btn" data-clear="${field}" title="${esc(T('mood.clear'))}">${esc(T('mood.clear'))}</button>`;
  }

  async function clearMoodField(field, body){
    const cur = moodOf(moodDay);
    delete cur[field];
    if(Object.keys(cur).length) mood[moodDay] = cur; else delete mood[moodDay];
    await saveMood();
    await syncMoodTick(moodDay);   // removing the last value unticks the day
    renderMoodBlocks(body);
  }

  // A month row of circles for one numeric field, filled by value/max.
  function calendarCirclesHtml(field, max){
    const days = daysInMonth(period);
    const maxDay = maxSelectableDay();
    const circles = Array.from({length:days}, (_,i)=>{
      const day = i+1;
      const val = (mood[day] && mood[day][field]) || 0;
      const pct = Math.min(100, Math.round(val / max * 100));
      const isSel = day === moodDay;
      const future = day > maxDay;   // future days show but can't be selected
      return `<button type="button" class="water-day mood-circle-${field} ${isSel?'is-sel':''} ${future?'is-future':''}" ${future?'disabled':''} data-mood-day="${day}" title="${day}: ${val}/${max}" style="--fill:${pct}%"><span class="water-day-num">${day}</span></button>`;
    }).join('');
    return `<div class="water-circles mood-circles">${circles}</div>`;
  }

  async function setMoodField(field, value, body){
    const cur = moodOf(moodDay);
    if(cur[field] === value){ delete cur[field]; }
    else { cur[field] = value; }
    if(Object.keys(cur).length) mood[moodDay] = cur; else delete mood[moodDay];
    await saveMood();
    await syncMoodTick(moodDay);
    renderMoodBlocks(body);
  }

  /* ---- Add / Edit habit modal ---- */
  function openHabitModal(id){
    const h = id ? habits.find(x=> x.id === id) : null;
    const overlay = document.createElement('div');
    overlay.className = 'acc-modal-overlay';
    overlay.innerHTML = `
      <div class="acc-modal">
        <div class="acc-modal-head">
          <h3>${esc(id ? T('set.editHabit') : T('set.addHabit'))}</h3>
          <button class="acc-modal-close" id="dhClose">&times;</button>
        </div>
        <div class="acc-modal-body">
          <div class="acc-field">
            <label>${esc(T('set.habitName'))}</label>
            <input type="text" id="dhName" value="${h ? esc(h.name) : ''}" placeholder="${esc(T('set.namePlaceholder'))}" ${h && h.system ? 'disabled' : ''}>
          </div>
          <div class="acc-field">
            <label>${esc(T('set.kind'))}</label>
            <select id="dhKind" ${h ? 'disabled' : ''}>
              <option value="daily" ${h && h.kind==='daily' ? 'selected' : ''}>${esc(T('habit.daily'))}</option>
              <option value="weekly" ${h && h.kind==='weekly' ? 'selected' : ''}>${esc(T('habit.weekly'))}</option>
            </select>
            ${h ? `<span class="acc-field-hint">${esc(T('set.kindLocked'))}</span>` : ''}
          </div>
          <div class="acc-field">
            <label>${esc(T('set.goalMode'))}</label>
            <select id="dhMode">
              <option value="percent" ${!h || h.goalMode==='percent' ? 'selected' : ''}>${esc(T('set.modePercent'))}</option>
              <option value="days" ${h && h.goalMode==='days' ? 'selected' : ''}>${esc(T('set.modeDays'))}</option>
            </select>
          </div>
          <div class="acc-field" id="dhPctField">
            <label>${esc(T('set.percent'))}</label>
            <input type="number" id="dhPct" min="1" max="100" value="${h && h.goalMode==='percent' ? h.goalPercent : 100}">
            <span class="acc-field-hint">${esc(T('set.percentHint'))}</span>
          </div>
          <div class="acc-field" id="dhDaysField">
            <label>${esc(T('set.days'))}</label>
            <input type="number" id="dhDays" min="1" max="31" value="${h && h.goalMode==='days' ? h.goalDays : 15}">
          </div>
          <div class="acc-modal-err" id="dhErr"></div>
        </div>
        <div class="acc-modal-foot">
          <button class="btn btn-ghost" id="dhCancel">${esc(T('cancel'))}</button>
          <button class="btn btn-primary" id="dhSave">${esc(T('save'))}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const modeSel = overlay.querySelector('#dhMode');
    const pctField = overlay.querySelector('#dhPctField');
    const daysField = overlay.querySelector('#dhDaysField');
    const syncMode = ()=>{
      const pct = modeSel.value === 'percent';
      pctField.style.display = pct ? '' : 'none';
      daysField.style.display = pct ? 'none' : '';
    };
    modeSel.addEventListener('change', syncMode);
    syncMode();

    const close = ()=> overlay.remove();
    overlay.querySelector('#dhClose').addEventListener('click', close);
    overlay.querySelector('#dhCancel').addEventListener('click', close);
    overlay.addEventListener('click', (ev)=>{ if(ev.target === overlay) close(); });

    overlay.querySelector('#dhSave').addEventListener('click', async ()=>{
      const name = overlay.querySelector('#dhName').value.trim();
      const kind = overlay.querySelector('#dhKind').value;
      const mode = modeSel.value;
      const pct = parseInt(overlay.querySelector('#dhPct').value, 10);
      const days = parseInt(overlay.querySelector('#dhDays').value, 10);
      const err = overlay.querySelector('#dhErr');

      if(!name){ err.textContent = T('set.err.name'); return; }
      if(mode === 'percent' && (!Number.isInteger(pct) || pct < 1 || pct > 100)){ err.textContent = T('set.err.percent'); return; }
      if(mode === 'days' && (!Number.isInteger(days) || days < 1 || days > 31)){ err.textContent = T('set.err.days'); return; }

      if(id){
        const habit = habits.find(x=> x.id === id);
        if(habit){
          if(!habit.system) habit.name = name;   // system habit name is fixed
          habit.goalMode = mode;
          habit.goalPercent = mode === 'percent' ? pct : habit.goalPercent;
          habit.goalDays = mode === 'days' ? days : habit.goalDays;
        }
      }else{
        habits.push(makeHabit({
          name, kind, goalMode: mode,
          goalPercent: mode === 'percent' ? pct : 100,
          goalDays: mode === 'days' ? days : 0
        }));
      }
      await saveHabits();
      close();
      render();
    });
  }

  /* ================= i18n ================= */
  function registerAccountingIndependentI18n(){
    window.registerModuleI18n(ID, {
      th: {
        'title': 'ไดอารี่ของฉัน',
        'crumb': 'ติดตามนิสัย อารมณ์ และบันทึกประจำวัน',
        'tab.habit': 'นิสัย', 'tab.mood': 'อารมณ์',
        'tab.dailyReflect': 'สะท้อนรายวัน', 'tab.weeklyReflect': 'สะท้อนรายสัปดาห์', 'tab.monthlyReflect': 'สะท้อนรายเดือน',
        'tab.goalPlanner': 'วางแผนเป้าหมาย',
        'tab.diary': 'ไดอารี่', 'tab.summary': 'สรุป', 'tab.setting': 'ตั้งค่า',
        'sum.year': 'ปี', 'sum.month': 'เดือน',
        'habit.title': 'ติดตามนิสัย',
        'habit.daily': 'นิสัยรายวัน', 'habit.name': 'นิสัย', 'habit.system': 'ระบบ', 'habit.auto': 'อัตโนมัติ', 'habit.autoHint': 'ติ๊กอัตโนมัติเมื่อบันทึกที่หน้าอารมณ์ — กดที่นี่ไม่ได้', 'habit.progress': 'ความคืบหน้า', 'habit.goal': 'เป้า', 'habit.done': 'ทำได้',
        'water.title': 'ดื่มน้ำ', 'water.day': 'วันที่', 'water.glasses': 'แก้ว', 'water.over': 'เกินเป้า! 💪', 'water.tapHint': 'แตะแก้วเพื่อบันทึกจำนวนที่ดื่ม', 'water.bonusHint': 'แก้วโบนัส — ดื่มเกิน 8 แก้ว', 'water.bonusNote': '⭐ แก้วที่ 9 = ดื่มเกินเป้า 8 แก้ว',
        'mood.title': 'อารมณ์', 'mood.desc': 'เลือกวันแล้วบันทึกอารมณ์ · ทุกบล็อกจะแสดงวันเดียวกัน · การบันทึกจะติ๊ก Mood Tracker ให้อัตโนมัติ',
        'mood.clear': 'ล้าง', 'mood.sleepQuality': 'คุณภาพการนอน', 'mood.energyLevel': 'ระดับพลังงาน', 'mood.stressLevel': 'ระดับความเครียด',
        'mood.sleep.veryPoor': 'แย่มาก', 'mood.sleep.poor': 'แย่', 'mood.sleep.fair': 'พอใช้', 'mood.sleep.good': 'ดี', 'mood.sleep.excellent': 'ดีมาก',
        'mood.morning': 'อารมณ์ตอนเช้า', 'mood.evening': 'อารมณ์ตอนเย็น',
        'mood.mixNote': 'วงกลมแสดงอารมณ์รวมของแต่ละวัน (ผสมเช้า+เย็น) · ต้องเลือกทั้งเช้าและเย็นก่อน',
        'mood.face.angry': 'โกรธ', 'mood.face.sad': 'เศร้า', 'mood.face.neutral': 'เฉย ๆ', 'mood.face.okay': 'ยิ้มปกติ', 'mood.face.happy': 'ยิ้มร่า', 'mood.face.weary': 'ท้อแท้',
        'mood.felt': 'วันนี้ฉันรู้สึก', 'mood.felt.happy': 'มีความสุข', 'mood.felt.excited': 'ตื่นเต้น', 'mood.felt.calm': 'สงบ', 'mood.felt.relaxed': 'ผ่อนคลาย', 'mood.felt.proud': 'ภูมิใจ', 'mood.felt.motivated': 'มีแรงบันดาลใจ', 'mood.felt.focused': 'มีสมาธิ', 'mood.felt.energetic': 'กระปรี้กระเปร่า', 'mood.felt.loved': 'รู้สึกถูกรัก', 'mood.felt.grateful': 'รู้สึกขอบคุณ', 'mood.felt.stressed': 'เครียด', 'mood.felt.anxious': 'วิตกกังวล', 'mood.felt.worried': 'กังวลใจ', 'mood.felt.confused': 'สับสน', 'mood.felt.distracted': 'วอกแวก', 'mood.felt.angry': 'โกรธ', 'mood.felt.upset': 'ไม่พอใจ', 'mood.felt.bored': 'เบื่อ', 'mood.felt.disappointed': 'ผิดหวัง', 'mood.felt.drained': 'หมดแรง', 'mood.felt.grief': 'โศกเศร้า', 'mood.felt.heartbroken': 'ใจสลาย',
        'habit.noneDaily': 'ยังไม่มีนิสัยรายวัน เพิ่มได้ที่หน้าตั้งค่า',
        'habit.weekly': 'นิสัยรายสัปดาห์', 'habit.week': 'สัปดาห์',
        'habit.weekNote': 'นับสัปดาห์ตามปฏิทินจริง (จันทร์–อาทิตย์) · ตัวเลขในวงเล็บคือช่วงวันที่ของเดือนนี้ · สัปดาห์แรกและสุดท้ายอาจคาบเกี่ยวเดือนอื่น',
        'habit.noneWeekly': 'ยังไม่มีนิสัยรายสัปดาห์ เพิ่มได้ที่หน้าตั้งค่า',
        'edit': 'แก้ไข', 'delete': 'ลบ', 'cancel': 'ยกเลิก', 'save': 'บันทึก',
        'set.title': 'ตั้งค่านิสัย', 'set.moodSection': 'ตั้งค่าอารมณ์ (Mood)', 'set.hideMoodRow': 'ซ่อนแถว Mood Tracker ในหน้านิสัย', 'set.feltColors': 'สีของ Today I Felt', 'set.resetColors': 'รีเซ็ตสีทั้งหมด', 'set.resetConfirm': 'รีเซ็ตสีทั้งหมดกลับค่าเริ่มต้น?', 'set.add': 'เพิ่มนิสัย', 'set.none': 'ยังไม่มี',
        'set.desc': 'เพิ่ม แก้ไข หรือลบนิสัย · ตั้งเป้าเป็นเปอร์เซ็นต์ของเดือน (คำนวณจำนวนวันให้อัตโนมัติ) หรือกำหนดจำนวนวันเอง · Mood Tracker เป็นนิสัยของระบบ ลบไม่ได้แต่ซ่อนได้',
        'set.daysUnit': 'วัน', 'set.hidden': 'ซ่อนอยู่', 'set.hideToggle': 'ซ่อน/แสดง',
        'set.addHabit': 'เพิ่มนิสัย', 'set.editHabit': 'แก้ไขนิสัย',
        'set.habitName': 'ชื่อนิสัย', 'set.namePlaceholder': 'เช่น ออกกำลังกาย, อ่านหนังสือ',
        'set.kind': 'ประเภท', 'set.kindLocked': 'เปลี่ยนประเภทไม่ได้หลังสร้างแล้ว',
        'set.goalMode': 'วิธีตั้งเป้า', 'set.modePercent': 'เปอร์เซ็นต์ของเดือน', 'set.modeDays': 'จำนวนวันแน่นอน',
        'set.percent': 'เปอร์เซ็นต์', 'set.percentHint': 'ระบบจะคำนวณจำนวนวันตามเดือนนั้นให้ (เกินครึ่งปัดขึ้น)',
        'set.days': 'จำนวนวัน/สัปดาห์',
        'set.delConfirm': 'ลบนิสัย "{name}"? ประวัติการติ๊กของนิสัยนี้จะหายไปด้วย',
        'set.err.name': 'กรุณาใส่ชื่อนิสัย', 'set.err.percent': 'เปอร์เซ็นต์ต้องอยู่ระหว่าง 1-100', 'set.err.days': 'จำนวนต้องอยู่ระหว่าง 1-31',
        'reflect.title': 'สะท้อนรายวัน', 'reflect.ph': 'เขียนได้เลย...',
        'reflect.howDay': 'วันนี้เป็นยังไงบ้าง?', 'reflect.discovered': 'ฉันค้นพบสิ่งนี้เกี่ยวกับตัวเอง',
        'reflect.learned': 'วันนี้ฉันได้เรียนรู้อะไร?', 'reflect.grateful': 'วันนี้ฉันขอบคุณสามสิ่งนี้',
        'reflect.goodThing': 'เรื่องดี ๆ ที่เกิดขึ้นและฉันรู้สึกซาบซึ้ง', 'reflect.adversity': 'เมื่อเจออุปสรรค ฉันรับมือแบบนี้',
        'reflect.ratingsTitle': 'ให้คะแนนวันนี้', 'reflect.rating.personal': 'การพัฒนาตัวเอง', 'reflect.rating.social': 'ความสัมพันธ์ทางสังคม', 'reflect.rating.family': 'ความสัมพันธ์ในครอบครัว',
        'reflect.words': 'คำที่หัวใจอยากได้ยินวันนี้',
        'week.label': 'สัปดาห์ที่ {n}', 'week.short': 'สัปดาห์ {n}',
        'wreflect.title': 'สะท้อนรายสัปดาห์', 'wreflect.desc': 'เลือกสัปดาห์แล้วทบทวน · สัปดาห์นับตามปฏิทินจริง (จันทร์–อาทิตย์)',
        'wreflect.highlight': 'ไฮไลต์ของสัปดาห์นี้',
        'wreflect.discovery': 'สิ่งที่ค้นพบ', 'wreflect.forward': 'มองไปข้างหน้า',
        'wreflect.leavingBehind': 'สิ่งที่ฉันจะทิ้งไว้ข้างหลัง', 'wreflect.weeklyWin': 'ชัยชนะของสัปดาห์', 'wreflect.lesson': 'บทเรียนที่ได้',
        'wreflect.wordsNext': 'คำที่จะพกไปสัปดาห์หน้า', 'wreflect.intentions': 'ตั้งใจไว้สำหรับสัปดาห์หน้า', 'wreflect.noteToSelf': 'โน้ตถึงตัวเองไว้คราวหน้า',
        'mreflect.title': 'สะท้อนรายเดือน',
        'exp.button': 'Export PDF',
        'sum.title': 'สรุปภาพรวม', 'sum.habitGroup': 'นิสัย (Habit)', 'sum.dailyHabits': 'นิสัยรายวัน — % ความสำเร็จทั้งปี', 'sum.weeklyHabits': 'นิสัยรายสัปดาห์ — % ทั้งปี', 'sum.water': 'การดื่มน้ำ', 'sum.waterActual': 'เฉพาะวันที่ดื่ม', 'sum.waterYear': 'ทั้งปี (365 วัน)', 'sum.waterBase': 'ดื่ม 1-8 แก้ว', 'sum.waterOver': 'เกิน 8 แก้ว', 'sum.moodGroup': 'อารมณ์ (Mood)', 'sum.avgOf5': 'เฉลี่ย /5', 'sum.avgFrom': 'เฉลี่ยจาก {n} วัน', 'sum.moodCalendar': 'ปฏิทินอารมณ์ (Emoji สรุปวัน)', 'sum.feltCalendar': 'Today I Felt (สีตามความรู้สึก)', 'sum.noHabits': 'ยังไม่มีนิสัย', 'sum.noData': 'ยังไม่มีข้อมูล', 'exp.chooseScope': 'เลือกช่วงที่จะ Export', 'exp.chooseDesc': 'ต้องการ Export เฉพาะเดือนนี้ หรือทั้งปี?', 'exp.month': 'เฉพาะเดือนนี้', 'exp.year': 'ทั้งปี', 'exp.empty': 'ยังไม่มีข้อมูลในปีนี้',
        'mreflect.milestones': 'ก้าวสำคัญ 3 อันดับแรกของเดือนนี้', 'mreflect.notPlanned': 'อะไรที่ไม่เป็นไปตามแผน?',
        'mreflect.obstacle': 'อุปสรรคที่ใหญ่ที่สุดที่เจอ', 'mreflect.improve': 'อะไรที่ฉันต้องปรับปรุง?',
        'mreflect.thankYou': 'จดหมายขอบคุณถึงตัวเอง', 'mreflect.futureSelf': 'โน้ตถึงตัวเองในอนาคต',
        'goal.title': 'วางแผนเป้าหมาย', 'goal.desc': 'กำลังสร้างหน้านี้ทีละขั้น',
        'vb.title': 'Vision Board', 'vb.desc': 'กระดานภาพเป้าหมายของฉัน · สร้างได้สูงสุด 5 อัน', 'vb.add': '+ สร้างบอร์ด',
        'vb.none': 'ยังไม่มีบอร์ด — กดสร้างบอร์ดเพื่อเริ่ม', 'vb.untitled': '(ยังไม่ตั้งชื่อ)', 'vb.empty': 'ว่างเปล่า',
        'vb.newBoard': 'สร้าง Vision Board', 'vb.name': 'ชื่อบอร์ด', 'vb.namePh': 'เช่น เป้าหมายปีนี้',
        'vb.orient': 'แนวกระดาษ', 'vb.portrait': 'แนวตั้ง', 'vb.landscape': 'แนวนอน', 'vb.create': 'สร้าง',
        'vb.back': 'กลับ', 'vb.delConfirm': 'ลบบอร์ด "{name}"?',
        'vb.rect': 'สี่เหลี่ยม', 'vb.ellipse': 'วงกลม', 'vb.text': 'ข้อความ', 'vb.textbox': 'กล่องข้อความ',
        'vb.canvasBg': 'สีพื้น', 'vb.zoom': 'ซูม', 'vb.selectHint': 'เลือกวัตถุเพื่อปรับแต่ง',
        'vb.type.rect': 'สี่เหลี่ยม', 'vb.type.ellipse': 'วงกลม', 'vb.type.text': 'ข้อความ', 'vb.type.textbox': 'กล่องข้อความ',
        'vb.textContent': 'ข้อความ', 'vb.fontSize': 'ขนาดตัวอักษร', 'vb.fill': 'สีพื้น', 'vb.textColor': 'สีข้อความ', 'vb.strokeColor': 'สีเส้นขอบ', 'vb.strokeWidth': 'ความหนาเส้นขอบ', 'vb.rotation': 'หมุน', 'vb.defaultText': 'ข้อความ', 'vb.defaultTextbox': 'พิมพ์ข้อความ...', 'vb.align': 'จัดข้อความ', 'vb.alignLeft': 'ชิดซ้าย', 'vb.alignCenter': 'กึ่งกลาง', 'vb.alignRight': 'ชิดขวา',
        'vb.textType': 'ประเภทข้อความ', 'vb.h1': 'หัวข้อ 1', 'vb.h2': 'หัวข้อ 2', 'vb.h3': 'หัวข้อ 3', 'vb.h4': 'หัวข้อ 4', 'vb.bodyText': 'ข้อความปกติ',
        'vb.style': 'สไตล์', 'vb.bold': 'ตัวหนา', 'vb.italic': 'ตัวเอียง', 'vb.underline': 'ขีดเส้นใต้',
        'vb.bgImage': 'รูปพื้นหลัง A4', 'vb.bgClear': 'ลบรูปพื้นหลัง', 'vb.emoji': 'อีโมจิ', 'vb.type.emoji': 'อีโมจิ', 'vb.emojiSize': 'ขนาดอีโมจิ', 'vb.shadow': 'เงา', 'vb.shadowOn': 'เปิดเงา ✓', 'vb.shadowOff': 'ปิดเงา',
        'plan.title': 'Goal Planner', 'plan.desc': 'แผ่นวางแผนเป้าหมาย (กรอกข้อความ) · สูงสุด 10 แผ่น', 'plan.add': '+ สร้างแผ่น',
        'plan.none': 'ยังไม่มีแผ่น — กดสร้างแผ่นเพื่อเริ่ม', 'plan.untitled': '(ยังไม่ตั้งชื่อ)',
        'plan.newPlan': 'สร้าง Goal Planner', 'plan.name': 'ชื่อแผ่น', 'plan.namePh': 'เช่น เป้าหมายปี 2026', 'plan.delConfirm': 'ลบแผ่น "{name}"?',
        'plan.sheetTitle': 'GOAL PLANNER', 'plan.tagline': 'Dream it. Plan it. Achieve it.', 'plan.date': 'วันที่:', 'plan.focus': 'โฟกัสวันนี้:',
        'plan.vision': 'MY BIG VISION', 'plan.visionSub': 'ฉันเห็นตัวเองเป็นอย่างไรในอนาคต? อยากสร้างชีวิตแบบไหน?',
        'plan.myGoals': 'MY GOALS',
        'plan.cat.personal': 'PERSONAL GROWTH', 'plan.catDesc.personal': 'เป็นตัวเองในเวอร์ชันที่ดีขึ้น',
        'plan.cat.health': 'HEALTH & WELLNESS', 'plan.catDesc.health': 'สุขภาพ พลังงาน และความเป็นอยู่ที่ดี',
        'plan.cat.career': 'CAREER & FINANCE', 'plan.catDesc.career': 'เป้าหมายด้านอาชีพและการเงิน',
        'plan.cat.relation': 'RELATIONSHIPS', 'plan.catDesc.relation': 'ความสัมพันธ์ที่มีความหมาย',
        'plan.cat.fun': 'FUN & EXPERIENCES', 'plan.catDesc.fun': 'การผจญภัย การเดินทาง ความทรงจำใหม่ ๆ',
        'plan.done': 'เสร็จแล้ว', 'plan.doneShort': 'เสร็จ',
        'plan.breakdown': 'GOAL BREAKDOWN', 'plan.goal': 'เป้าหมาย:', 'plan.actionSteps': 'ขั้นตอนการลงมือ', 'plan.whyMatters': 'ทำไมถึงสำคัญ', 'plan.target': 'วันเป้าหมาย',
        'plan.timeline': 'TIMELINE', 'plan.timelineSub': 'หมุดหมายสำคัญบนเส้นทางของฉัน', 'plan.milestone': 'หมุดหมาย',
        'plan.achieve': 'WHEN I ACHIEVE MY GOALS...', 'plan.achieveSub': 'ฉันจะฉลองอย่างไร และมันจะเปิดโอกาสอะไรให้ฉัน?',
        'plan.motivation': 'MOTIVATION & REMINDERS', 'plan.motivationSub': 'คำที่คอยให้กำลังใจฉัน',
        'mg.title': 'เป้าหมายรายเดือน', 'mg.desc': 'เลือกเดือน (วางแผนล่วงหน้าได้) แล้วกำหนดเป้าหมายของเดือนนั้น',
        'mg.goal': 'เป้าหมายของเดือนนี้', 'mg.intentions': 'Top 3 ความตั้งใจ', 'mg.focus': 'จุดโฟกัสของเดือนนี้',
        'mg.focus.personal': 'Personal Growth', 'mg.focus.health': 'Health / Wellness', 'mg.focus.career': 'Career / Business', 'mg.focus.relation': 'Relationship',
        'doc.title': 'ไดอารี่ของฉัน', 'doc.desc': 'สมุดบันทึกเขียนยาว (A4) · สร้างได้สูงสุด 3 เล่ม', 'doc.add': '+ สร้างเล่ม',
        'doc.none': 'ยังไม่มีเล่ม — กดสร้างเล่มเพื่อเริ่ม', 'doc.untitled': '(ยังไม่ตั้งชื่อ)', 'doc.pageCount': '{n} หน้า',
        'doc.newBook': 'สร้างสมุดบันทึก', 'doc.name': 'ชื่อเล่ม', 'doc.namePh': 'เช่น ไดอารี่ปี 2026', 'doc.delConfirm': 'ลบเล่ม "{name}"?',
        'doc.addPage': 'เพิ่มหน้า', 'doc.fontColor': 'สีตัวอักษร', 'doc.normal': 'ข้อความปกติ',
        'doc.font': 'ฟอนต์', 'doc.font.default': 'ค่าเริ่มต้น', 'doc.font.sarabun': 'Sarabun', 'doc.font.prompt': 'Prompt', 'doc.font.kanit': 'Kanit', 'doc.font.mitr': 'Mitr', 'doc.font.chakra': 'Chakra Petch', 'doc.font.baijam': 'Bai Jamjuree', 'doc.prevPage': 'ก่อนหน้า', 'doc.nextPage': 'ถัดไป', 'doc.firstPage': 'หน้าแรก', 'doc.lastPage': 'หน้าสุดท้าย', 'doc.pageXofY': 'หน้า {a} / {b}', 'doc.delPage': 'ลบหน้านี้', 'doc.delPageConfirm': 'ลบหน้า {n}?', 'doc.needOne': 'ต้องมีอย่างน้อย 1 หน้า', 'doc.bullet': 'หัวข้อย่อย', 'doc.numbered': 'หัวข้อตัวเลข',
        'plan.notes': 'NOTES', 'plan.footer': 'ก้าวเล็ก ๆ ทุกวันนำไปสู่ผลลัพธ์ที่ยิ่งใหญ่ · โฟกัส สม่ำเสมอ แล้วเธอจะทำได้', 'vb.image': 'เพิ่มรูป', 'vb.imgCount': 'รูป {n}/7', 'vb.imgMax': 'แปะได้สูงสุด 7 รูปต่อบอร์ด', 'vb.imgTooBig': 'ไฟล์ใหญ่เกิน 10MB', 'vb.imgFail': 'เพิ่มรูปไม่สำเร็จ', 'vb.opacity': 'ความโปร่งใส',
        'soon': 'หน้านี้กำลังจะมา'
      },
      en: {
        'title': 'My Diary',
        'crumb': 'Track habits, mood, and daily notes',
        'tab.habit': 'Habit', 'tab.mood': 'Mood',
        'tab.dailyReflect': 'Daily Reflection', 'tab.weeklyReflect': 'Weekly Reflection', 'tab.monthlyReflect': 'Monthly Reflection',
        'tab.goalPlanner': 'Goal Planner',
        'tab.diary': 'My Diary', 'tab.summary': 'Summary', 'tab.setting': 'Setting',
        'sum.year': 'Year', 'sum.month': 'Month',
        'habit.title': 'Habit Tracker',
        'habit.daily': 'Daily habits', 'habit.name': 'Habit', 'habit.system': 'system', 'habit.auto': 'auto', 'habit.autoHint': 'Ticks automatically when you log on the Mood page — not clickable here', 'habit.progress': 'Progress', 'habit.goal': 'Goal', 'habit.done': 'Done',
        'water.title': 'Water', 'water.day': 'Day', 'water.glasses': 'glasses', 'water.over': 'Over goal! 💪', 'water.tapHint': 'Tap a glass to log how much you drank', 'water.bonusHint': 'Bonus glass — over 8', 'water.bonusNote': '⭐ 9th glass = over the 8-glass goal',
        'mood.title': 'Mood', 'mood.desc': 'Pick a day and log your mood · all blocks show the same day · logging auto-ticks the Mood Tracker',
        'mood.clear': 'Clear', 'mood.sleepQuality': 'Sleep Quality', 'mood.energyLevel': 'Energy Level', 'mood.stressLevel': 'Stress Level',
        'mood.sleep.veryPoor': 'Very Poor', 'mood.sleep.poor': 'Poor', 'mood.sleep.fair': 'Fair', 'mood.sleep.good': 'Good', 'mood.sleep.excellent': 'Excellent',
        'mood.morning': 'Morning Mood', 'mood.evening': 'Evening Mood',
        'mood.mixNote': 'Circles show each day\u2019s combined mood (morning + evening) · set both morning and evening first',
        'mood.face.angry': 'Angry', 'mood.face.sad': 'Sad', 'mood.face.neutral': 'Neutral', 'mood.face.okay': 'Okay', 'mood.face.happy': 'Happy', 'mood.face.weary': 'Weary',
        'mood.felt': 'Today I Felt', 'mood.felt.happy': 'Happy', 'mood.felt.excited': 'Excited', 'mood.felt.calm': 'Calm', 'mood.felt.relaxed': 'Relaxed', 'mood.felt.proud': 'Proud', 'mood.felt.motivated': 'Motivated', 'mood.felt.focused': 'Focused', 'mood.felt.energetic': 'Energetic', 'mood.felt.loved': 'Loved', 'mood.felt.grateful': 'Grateful', 'mood.felt.stressed': 'Stressed', 'mood.felt.anxious': 'Anxious', 'mood.felt.worried': 'Worried', 'mood.felt.confused': 'Confused', 'mood.felt.distracted': 'Distracted', 'mood.felt.angry': 'Angry', 'mood.felt.upset': 'Upset', 'mood.felt.bored': 'Bored', 'mood.felt.disappointed': 'Disappointed', 'mood.felt.drained': 'Drained', 'mood.felt.grief': 'Grief', 'mood.felt.heartbroken': 'Heartbroken',
        'habit.noneDaily': 'No daily habits yet — add them in Setting',
        'habit.weekly': 'Weekly habits', 'habit.week': 'Week',
        'habit.weekNote': 'Weeks follow the real calendar (Mon–Sun) · numbers in parentheses are this month\u2019s day range · the first and last weeks may span another month',
        'habit.noneWeekly': 'No weekly habits yet — add them in Setting',
        'edit': 'Edit', 'delete': 'Delete', 'cancel': 'Cancel', 'save': 'Save',
        'set.title': 'Habit Setting', 'set.moodSection': 'Mood Settings', 'set.hideMoodRow': 'Hide Mood Tracker row in Habit page', 'set.feltColors': 'Today I Felt colours', 'set.resetColors': 'Reset all colours', 'set.resetConfirm': 'Reset all colours to default?', 'set.add': 'Add habit', 'set.none': 'None yet',
        'set.desc': 'Add, edit, or remove habits · set the goal as a percent of the month (days computed automatically) or a fixed number of days · Mood Tracker is a system habit — it can be hidden but not deleted',
        'set.daysUnit': 'days', 'set.hidden': 'hidden', 'set.hideToggle': 'Hide / show',
        'set.addHabit': 'Add habit', 'set.editHabit': 'Edit habit',
        'set.habitName': 'Habit name', 'set.namePlaceholder': 'e.g. Workout, Read',
        'set.kind': 'Type', 'set.kindLocked': 'Type can\u2019t change after creation',
        'set.goalMode': 'Goal by', 'set.modePercent': 'Percent of month', 'set.modeDays': 'Fixed days',
        'set.percent': 'Percent', 'set.percentHint': 'Days are computed per month (\u2265.5 rounds up)',
        'set.days': 'Days / weeks',
        'set.delConfirm': 'Delete habit "{name}"? Its tick history will be lost too',
        'set.err.name': 'Enter a habit name', 'set.err.percent': 'Percent must be 1-100', 'set.err.days': 'Value must be 1-31',
        'reflect.title': 'Daily Reflection', 'reflect.ph': 'Write here...',
        'reflect.howDay': 'How was my day?', 'reflect.discovered': 'I discovered this about myself',
        'reflect.learned': 'What did I learn today?', 'reflect.grateful': 'Today I am grateful for these three things',
        'reflect.goodThing': 'Good thing happened to me and I appreciate it', 'reflect.adversity': 'When adversity strikes, this is how I handle it',
        'reflect.ratingsTitle': 'Rate today', 'reflect.rating.personal': 'Personal Development', 'reflect.rating.social': 'Social Relations', 'reflect.rating.family': 'Family Relations',
        'reflect.words': 'Words my heart needs to hear today',
        'week.label': 'Week {n}', 'week.short': 'Week {n}',
        'wreflect.title': 'Weekly Reflection', 'wreflect.desc': 'Pick a week and reflect · weeks follow the real calendar (Mon\u2013Sun)',
        'wreflect.highlight': 'This Week\u2019s Highlight',
        'wreflect.discovery': 'The Discovery', 'wreflect.forward': 'Looking Forward',
        'wreflect.leavingBehind': 'What I am leaving behind', 'wreflect.weeklyWin': 'Weekly win', 'wreflect.lesson': 'Lesson learned',
        'wreflect.wordsNext': 'Words to carry into next week', 'wreflect.intentions': 'Next week intentions', 'wreflect.noteToSelf': 'Note to self for next time',
        'mreflect.title': 'Monthly Reflection',
        'exp.button': 'Export PDF',
        'sum.title': 'Summary', 'sum.habitGroup': 'Habits', 'sum.dailyHabits': 'Daily Habits — % done this year', 'sum.weeklyHabits': 'Weekly Habits — % this year', 'sum.water': 'Water', 'sum.waterActual': 'Days you drank', 'sum.waterYear': 'Whole year (365 days)', 'sum.waterBase': '1-8 glasses', 'sum.waterOver': 'Over 8 glasses', 'sum.moodGroup': 'Mood', 'sum.avgOf5': 'avg /5', 'sum.avgFrom': 'avg from {n} days', 'sum.moodCalendar': 'Mood Calendar (daily emoji)', 'sum.feltCalendar': 'Today I Felt (colour by feeling)', 'sum.noHabits': 'No habits yet', 'sum.noData': 'No data yet', 'exp.chooseScope': 'Choose export range', 'exp.chooseDesc': 'Export only this month, or the whole year?', 'exp.month': 'This month', 'exp.year': 'Whole year', 'exp.empty': 'No data for this year yet',
        'mreflect.milestones': 'Top 3 Milestones this month', 'mreflect.notPlanned': 'What didn\u2019t go as planned?',
        'mreflect.obstacle': 'Biggest Obstacle Faced', 'mreflect.improve': 'What I need to improve?',
        'mreflect.thankYou': 'A thank-you note to myself', 'mreflect.futureSelf': 'A note to my future self',
        'goal.title': 'Goal Planner', 'goal.desc': 'Building this page step by step',
        'vb.title': 'Vision Board', 'vb.desc': 'My goal image boards · up to 5', 'vb.add': '+ New board',
        'vb.none': 'No boards yet — tap New board to start', 'vb.untitled': '(untitled)', 'vb.empty': 'Empty',
        'vb.newBoard': 'New Vision Board', 'vb.name': 'Board name', 'vb.namePh': 'e.g. This year\u2019s goals',
        'vb.orient': 'Orientation', 'vb.portrait': 'Portrait', 'vb.landscape': 'Landscape', 'vb.create': 'Create',
        'vb.back': 'Back', 'vb.delConfirm': 'Delete board "{name}"?',
        'vb.rect': 'Rectangle', 'vb.ellipse': 'Ellipse', 'vb.text': 'Text', 'vb.textbox': 'Text box',
        'vb.canvasBg': 'Background', 'vb.zoom': 'Zoom', 'vb.selectHint': 'Select an object to edit',
        'vb.type.rect': 'Rectangle', 'vb.type.ellipse': 'Ellipse', 'vb.type.text': 'Text', 'vb.type.textbox': 'Text box',
        'vb.textContent': 'Text', 'vb.fontSize': 'Font size', 'vb.fill': 'Fill', 'vb.textColor': 'Text color', 'vb.strokeColor': 'Stroke color', 'vb.strokeWidth': 'Stroke width', 'vb.rotation': 'Rotate', 'vb.defaultText': 'Text', 'vb.defaultTextbox': 'Type text...', 'vb.align': 'Align', 'vb.alignLeft': 'Left', 'vb.alignCenter': 'Center', 'vb.alignRight': 'Right',
        'vb.textType': 'Text type', 'vb.h1': 'Heading 1', 'vb.h2': 'Heading 2', 'vb.h3': 'Heading 3', 'vb.h4': 'Heading 4', 'vb.bodyText': 'Body text',
        'vb.style': 'Style', 'vb.bold': 'Bold', 'vb.italic': 'Italic', 'vb.underline': 'Underline',
        'vb.bgImage': 'A4 background image', 'vb.bgClear': 'Remove background', 'vb.emoji': 'Emoji', 'vb.type.emoji': 'Emoji', 'vb.emojiSize': 'Emoji size', 'vb.shadow': 'Shadow', 'vb.shadowOn': 'Shadow on ✓', 'vb.shadowOff': 'Shadow off',
        'plan.title': 'Goal Planner', 'plan.desc': 'Goal planning sheets (text form) · up to 10', 'plan.add': '+ New sheet',
        'plan.none': 'No sheets yet — tap New sheet to start', 'plan.untitled': '(untitled)',
        'plan.newPlan': 'New Goal Planner', 'plan.name': 'Sheet name', 'plan.namePh': 'e.g. 2026 Goals', 'plan.delConfirm': 'Delete sheet "{name}"?',
        'plan.sheetTitle': 'GOAL PLANNER', 'plan.tagline': 'Dream it. Plan it. Achieve it.', 'plan.date': 'Date:', 'plan.focus': 'Today\u2019s Focus:',
        'plan.vision': 'MY BIG VISION', 'plan.visionSub': 'Where do I see myself in the future? What kind of life do I want to create?',
        'plan.myGoals': 'MY GOALS',
        'plan.cat.personal': 'PERSONAL GROWTH', 'plan.catDesc.personal': 'Becoming a better version of me.',
        'plan.cat.health': 'HEALTH & WELLNESS', 'plan.catDesc.health': 'My health, energy and well-being.',
        'plan.cat.career': 'CAREER & FINANCE', 'plan.catDesc.career': 'My professional life and financial goals.',
        'plan.cat.relation': 'RELATIONSHIPS', 'plan.catDesc.relation': 'The connections that matter.',
        'plan.cat.fun': 'FUN & EXPERIENCES', 'plan.catDesc.fun': 'Adventures, travel and new memories.',
        'plan.done': 'Done', 'plan.doneShort': 'Done',
        'plan.breakdown': 'GOAL BREAKDOWN', 'plan.goal': 'Goal:', 'plan.actionSteps': 'Action Steps', 'plan.whyMatters': 'Why It Matters', 'plan.target': 'Target Date',
        'plan.timeline': 'TIMELINE', 'plan.timelineSub': 'Key milestones on my journey.', 'plan.milestone': 'Milestone',
        'plan.achieve': 'WHEN I ACHIEVE MY GOALS...', 'plan.achieveSub': 'How will I celebrate and what will achieving these goals allow me to create?',
        'plan.motivation': 'MOTIVATION & REMINDERS', 'plan.motivationSub': 'Words to keep me going.',
        'mg.title': 'Monthly Goal', 'mg.desc': 'Pick a month (plan ahead too) and set that month\u2019s goals',
        'mg.goal': 'Goal This Month', 'mg.intentions': 'Top 3 Intentions', 'mg.focus': 'Focus Area This Month',
        'mg.focus.personal': 'Personal Growth', 'mg.focus.health': 'Health / Wellness', 'mg.focus.career': 'Career / Business', 'mg.focus.relation': 'Relationship',
        'doc.title': 'My Diary', 'doc.desc': 'Long-form writing books (A4) · up to 3', 'doc.add': '+ New book',
        'doc.none': 'No books yet — tap New book to start', 'doc.untitled': '(untitled)', 'doc.pageCount': '{n} pages',
        'doc.newBook': 'New diary book', 'doc.name': 'Book name', 'doc.namePh': 'e.g. 2026 Diary', 'doc.delConfirm': 'Delete book "{name}"?',
        'doc.addPage': 'Add page', 'doc.fontColor': 'Font color', 'doc.normal': 'Normal text',
        'doc.font': 'Font', 'doc.font.default': 'Default', 'doc.font.sarabun': 'Sarabun', 'doc.font.prompt': 'Prompt', 'doc.font.kanit': 'Kanit', 'doc.font.mitr': 'Mitr', 'doc.font.chakra': 'Chakra Petch', 'doc.font.baijam': 'Bai Jamjuree', 'doc.prevPage': 'Prev', 'doc.nextPage': 'Next', 'doc.firstPage': 'First page', 'doc.lastPage': 'Last page', 'doc.pageXofY': 'Page {a} / {b}', 'doc.delPage': 'Delete this page', 'doc.delPageConfirm': 'Delete page {n}?', 'doc.needOne': 'At least one page is required', 'doc.bullet': 'Bullet list', 'doc.numbered': 'Numbered list',
        'plan.notes': 'NOTES', 'plan.footer': 'Small steps every day lead to big results. · Stay focused. Stay consistent. You\u2019ve got this.', 'vb.image': 'Add image', 'vb.imgCount': 'Images {n}/7', 'vb.imgMax': 'Up to 7 images per board', 'vb.imgTooBig': 'File is larger than 10MB', 'vb.imgFail': 'Could not add image', 'vb.opacity': 'Opacity',
        'soon': 'This page is coming soon'
      }
    });
  }
})();
