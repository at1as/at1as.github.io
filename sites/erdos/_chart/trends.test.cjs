const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const T=require('../trends-data.js');
const site=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(site,'insights.json')));
const history=JSON.parse(fs.readFileSync(path.join(site,'history.json')));

test('current problem records reproduce each chart and the union without double counting',()=>{
  const catalog=JSON.parse(fs.readFileSync(path.join(site,'problems.json')));
  const {sources,problems}=catalog;
  assert.equal(new Set(problems.map(p=>p.number)).size,problems.length);
  for (const selection of [...sources.map(s=>s.id),'combined']) {
    const active=selection==='combined'?sources:sources.filter(s=>s.id===selection);
    const present=problems.filter(p=>active.some(s=>p.sources[s.id]));
    const resolved=p=>active.some(s=>s.resolved_statuses.includes(p.sources[s.id]?.status));
    const lean=p=>active.some(s=>p.sources[s.id]?.lean_solution);
    const last=T.rollup(catalog,selection).points.at(-1);
    assert.equal(last.total,present.length);
    assert.equal(last.resolved,present.filter(resolved).length);
    assert.equal(last.lean,present.filter(lean).length);
    assert.equal(last.resolved_lean,present.filter(p=>resolved(p)&&lean(p)).length);
    assert.equal(last.statements,present.filter(p=>active.some(s=>p.sources[s.id]?.lean_statement)).length);
  }
});

test('every identity-matched interval and monthly total reconciles to the Sankey snapshots',()=>{
  T.validate(data);
  for(const [i,p] of data.points.entries()) {
    const s=history.snapshots[i];
    assert.equal(p.commit,s.commit); assert.equal(p.total,s.total);
    assert.equal(p.resolved,s.statuses.proved+s.statuses.disproved+s.statuses.solved);
    assert.equal(p.resolved_lean,Object.values(s.lean).reduce((a,b)=>a+b,0));
    assert.equal(p.lean,s.attributes.solutions); assert.equal(p.statements,s.attributes.statements);
  }
  for(const metric of ['resolved','lean','statements']) {
    const rows=T.monthly(data,metric);
    assert.equal(rows.reduce((sum,r)=>sum+r.net,0),data.points.at(-1)[metric]-data.points[0][metric]);
    for(const r of rows) assert.equal(r.gained+r.added+r.lost+r.removed+r.unmatched,r.net);
  }
  const totals=data.intervals.reduce((a,i)=>{
    for(const k of ['gained','lost','added','removed']) a[k]+=i.changes.resolved[k].length;
    return a;
  },{gained:0,lost:0,added:0,removed:0});
  assert.equal(totals.gained+totals.added-totals.lost-totals.removed,data.points.at(-1).resolved-data.points[0].resolved);
});

test('rolling rates use actual elapsed time across gaps and do not treat additions as gains',()=>{
  for(const days of [7,30,90]) {
    for(const row of T.rolling(data,'resolved',days)) {
      assert.ok(row.days>=days);
      const expected=data.intervals.filter(i=>i.end>row.start&&i.end<=row.date).reduce((n,i)=>n+i.changes.resolved.gained.length,0);
      assert.equal(row.events,expected);
      assert.equal(T.events(data,'resolved',row,['gained']).length,expected);
      assert.equal(row.value,expected/((T.time(row.date)-T.time(row.start))/T.DAY));
      const next=data.points.find(p=>p.date>row.start);
      assert.ok(T.time(next.date)>T.time(row.date)-days*T.DAY,'Baseline is the last snapshot on/before the intended start');
    }
  }
  assert.ok(T.rolling(data,'resolved',7).some(r=>r.days>7));
});

test('release windows suppress rates outside available history',()=>{
  const recent=T.releaseWindow(data,data.points.at(-1).date,'resolved');
  assert.equal(recent.before.complete,true); assert.equal(recent.after.complete,false); assert.equal(recent.after.rate,null);
  const old=T.releaseWindow(data,data.points[0].date,'resolved'); assert.equal(old.before.complete,false);
});

test('release comparisons show bounded rates and link boundary evidence without an exact multiplier',async()=>{
  // Keep the incomplete-window case fixed as the live dataset grows past it.
  const cutoff='2026-09-28';
  const earlier={...data,points:data.points.filter(p=>p.date<=cutoff),intervals:data.intervals.filter(i=>i.end<=cutoff)};
  const app=await boot(false,'',earlier);
  try {
    app.change('#trend-metric','lean');app.change('#compare-release','opus-4-6');
    assert.equal(app.q('#before-rate').textContent,'0.87–1.97/day');
    assert.equal(app.q('#after-rate').textContent,'0.50–1.67/day');
    assert.match(app.q('#before-count').textContent,/26–59 observed Lean solution additions/);
    assert.match(app.q('#after-count').textContent,/15–50 observed Lean solution additions/);
    assert.match(app.q('#window-verdict').textContent,/possible counts overlap.*no exact multiplier/i);
    assert.doesNotMatch(app.q('#window-verdict').textContent,/1\.74|×/);
    assert.equal(app.q('#window-uncertainty').hidden,false);
    const rows=[...app.w.document.querySelectorAll('#window-intervals li')];
    assert.equal(rows.length,3);
    const gap=rows.find(row=>row.textContent.includes('Jan 30, 2026'));
    assert.match(gap.textContent,/Feb 14, 2026.*32.*release date/);
    const interval=data.intervals.find(i=>i.start==='2026-01-30'&&i.end==='2026-02-14');
    assert.equal(gap.querySelector('a').href,`https://github.com/teorth/erdosproblems/compare/${interval.before}...${interval.after}`);
    app.change('#compare-release','gpt-5-1');
    assert.equal(app.q('#before-rate').textContent,'0.07/day');
    assert.equal(app.q('#after-rate').textContent,'0.53/day');
    assert.match(app.q('#window-verdict').textContent,/8\.00×.*observed/);
    assert.equal(app.q('#window-uncertainty').hidden,true);
    assert.equal(app.q('#window-intervals').children.length,0);
    app.change('#compare-release','astra');
    assert.equal(app.q('#after-rate').textContent,'Incomplete');
    assert.match(app.q('#after-count').textContent,/available history/);
    assert.doesNotMatch(app.q('#window-verdict').textContent,/×/);
  } finally {app.dom.window.close();}
});

async function boot(fail=false,hash='',payload=data,html=fs.readFileSync(path.join(site,'trends/index.html'),'utf8')) {
  const dom=new JSDOM(html,{url:'https://example.com/sites/erdos/trends/'+hash,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  w.fetch=async()=>{if(fail)throw Error('offline');return{ok:true,json:async()=>structuredClone(payload)};};
  w.matchMedia=()=>({matches:true});w.AbortSignal.timeout=()=>new w.AbortController().signal;
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  if(!w.HTMLDialogElement.prototype.showModal) w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  for(const name of ['d3.min.js','trends-data.js','trends-charts.js','source-comparison.js','source-picker.js','trends.js']) w.eval(fs.readFileSync(path.join(site,name),'utf8'));
  for(let i=0;i<5;i++) await new Promise(setImmediate);
  const q=s=>w.document.querySelector(s);
  const change=(s,value)=>{q(s).value=value;q(s).dispatchEvent(new w.Event('change',{bubbles:true}));};
  return {dom,w,q,change};
}

test('old versioned links retain the selected source, campaign, and section', async () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(site, 'problems.json'), 'utf8'));
  const app = await boot(false, '?v=b3185d70a303&source=combined&utm_source=chatgpt.com#methodology', catalog);
  try {
    assert.equal(app.w.location.search, '?source=combined&utm_source=chatgpt.com');
    assert.equal(app.w.location.hash, '#methodology');
    assert.deepEqual(Array.from(app.q('#problem-source').options, opt => opt.value), ['bloom-tao', 'plasma', 'combined']);
    assert.deepEqual(Array.from(app.q('.source-segments').children, button => button.textContent), ['Bloom–Tao', 'Plasma', 'Combined']);
    assert.equal(app.q('#problem-source').value, 'combined');
    assert.equal(app.q('[data-source-option="combined"]').getAttribute('aria-pressed'), 'true');
    assert.equal(app.q('#methodology').open, true);
    assert.equal(app.q('.explorer-tabs a').getAttribute('href'), '../?source=combined');
  } finally {
    app.dom.window.close();
  }
});

test('the global source selection rebuilds charts, evidence and current results from one catalog', async () => {
  const repository = 'https://example.com/source';
  const snapshots = rows => rows.map(([date,changes],i) => ({date,changes,commit:String(i+1).repeat(40)}));
  const sources = [
    {id:'bloom-tao', label:'Bloom–Tao', date:'2026-11-16', repository, url:repository,
      resolved_statuses:['proved'], metrics:['resolved','lean','statements'], history:snapshots([
        ['2026-09-01', {'1':[[]],'2':[['resolved','statements']],'3':[[]],'4':[[]],'5':[[]],'6':[[]]}],
        ['2026-09-04', {'1':[['resolved']]}], ['2026-10-08', {'6':[['resolved']]}],
        ['2026-10-11', {'4':[['statements']]}], ['2026-11-16', {}]
      ])},
    {id:'plasma', label:'Plasma', date:'2026-11-16', repository:repository+'/plasma', url:repository+'/plasma',
      resolved_statuses:['proved','disproved','independent'], metrics:['resolved','lean'], history:snapshots([
        ['2026-10-08', {'1':[['resolved','lean']],'2':[[]],'3':[[]],'4':[[]],'5':[['resolved']],'6':[['resolved']]}],
        ['2026-10-09', {'3':[['resolved','lean']]}], ['2026-11-16', {}]
      ])}
  ];
  const resolved = (date, lean_solution = false, dateField = 'terminal_on') => ({status:'proved', lean_solution,
    [dateField]:date, terminal_commit:'a'.repeat(40)});
  const open = {status:'open', lean_solution:false};
  const proof = repository+'/proof/blob/'+'b'.repeat(40)+'/Erdos1.lean';
  const cited = {kind:'lean_proof', url:proof, scope:'full', revision:'b'.repeat(40), verification:['lean'],
    record_url:repository+'/plasma/blob/'+'1'.repeat(40)+'/claims/1.md'};
  const problems = [
    {number:1, sources:{'bloom-tao':resolved('2026-09-04'), plasma:{...resolved('2026-10-08', true, 'terminal_by'), evidence:[cited]}}},
    {number:2, sources:{'bloom-tao':resolved('2026-09-01'), plasma:open}},
    {number:3, sources:{'bloom-tao':open, plasma:{...resolved('2026-10-09', true), status:'independent'}}},
    {number:4, sources:{'bloom-tao':open, plasma:open}},
    {number:5, sources:{'bloom-tao':open, plasma:resolved('2026-10-08', false, 'terminal_by')}},
    {number:6, sources:{'bloom-tao':{...resolved('2026-10-08'),record_line:42},
      plasma:{...resolved('2026-10-08', false, 'terminal_by'), status:'disproved'}}}
  ];
  const catalog = {schema_version:T.catalogVersion, sources, problems};
  const combined = T.rollup(catalog, 'combined');
  const joined = combined.intervals.find(i=>i.end==='2026-10-08');
  assert.deepEqual(joined.changes.resolved.baseline, ['5']);
  assert.deepEqual(joined.changes.resolved.gained, ['6']);
  assert.deepEqual(joined.changes.lean.baseline, ['1']);
  assert.equal(T.rolling(combined,'resolved').find(p=>p.date==='2026-10-08').events, 1);
  const app = await boot(false, '', catalog);
  try {
    assert.equal(app.q('#problem-source').value, 'bloom-tao');
    assert.equal(app.q('.view-meta time').dateTime, '2026-09-01');
    app.change('#problem-source', 'combined');
    assert.equal(app.q('.view-meta time').dateTime, '2026-09-01');
    assert.equal(app.q('#source-comparison-count').textContent, '5 resolved · 2 with a Lean solution');
    assert.equal(app.q('#source-comparison').open, false);
    assert.equal(app.q('#source-problem-rows').rows.length, 0);
    app.q('#source-comparison > summary').click();
    await new Promise(resolve=>app.w.setTimeout(resolve,0));
    assert.equal(app.q('#source-problem-rows').rows.length, 5);
    assert.match(app.q('.count-reconciliation').textContent, /^1 initially resolved \+ 3 changes to resolved.*\+ 1 from later catalog baselines/);
    assert.match(app.q('#formal').closest('.chart-card').querySelector('.chart-readout').textContent, /5 resolved · 2 of those in Lean/);
    app.change('#records-month', '2026-10');
    assert.match(app.q('#record-rows').textContent, /#3.*Marked resolved/);
    assert.equal(app.q('#record-rows td a').href, `${repository}/plasma/compare/${'1'.repeat(40)}...${'2'.repeat(40)}`);
    const imported = Array.from(app.q('#record-rows').rows).find(row=>row.textContent.startsWith('#5'));
    assert.match(imported.textContent, /From catalog baseline/);
    assert.equal(imported.querySelector('td a').href, `${repository}/plasma/commit/${'1'.repeat(40)}`);
    assert.equal(app.q('[data-baseline-key]').hidden, false);
    assert.match(app.q('.baseline-guide').textContent,/first snapshot.*Combined totals/);
    assert.equal(app.q('.baseline-guide').hidden,false);
    const input = app.q('#source-problem-number');
    input.value = '#1';
    input.dispatchEvent(new app.w.Event('input'));
    const row = app.q('#source-problem-rows').rows[0];
    assert.deepEqual(Array.from(row.querySelectorAll('time'), el => el.dateTime), ['2026-09-04', '2026-10-08']);
    assert.match(row.querySelectorAll('time')[1].textContent, /^≤ /);
    assert.equal(row.querySelector('time a').href, `${repository}/commit/${'a'.repeat(40)}`);
    assert.equal(row.querySelector('a[href$="Erdos1.lean"]').href, proof);
    row.querySelector('.source-evidence').click();
    assert.equal(app.q('#source-evidence-dialog').open,true);
    assert.equal(app.q('#source-evidence-items a:last-child').href,cited.record_url);
    app.change('#problem-source', 'bloom-tao');
    assert.equal(app.q('#source-comparison-count').textContent, '1 problem · 1 resolved · 0 with a Lean solution');
    input.value = '';
    input.dispatchEvent(new app.w.Event('input'));
    assert.equal(app.q('#source-comparison-count').textContent, '3 resolved · 0 with a Lean solution');
    assert.equal(app.q('[data-baseline-key]').hidden, true);
    app.change('#trend-metric', 'statements');
    app.change('#problem-source', 'plasma');
    assert.equal(app.q('#trend-metric').value, 'resolved');
    assert.equal(app.q('#trend-metric [value="statements"]').disabled, true);
    assert.equal(app.q('.view-meta time').dateTime, '2026-10-08');
    assert.equal(app.q('#source-comparison-count').textContent, '4 resolved · 2 with a Lean solution');
    assert.equal(app.q('#pace-window').value, '7', 'Short histories default to 7-day lookback');
    assert.equal(app.q('#after-rate').textContent, 'Incomplete');
    app.change('#pace-window','30');
    assert.equal(app.q('#show-pace-changes').disabled,false);
    app.change('#pace-window','90');
    const readout=app.q('#pace').closest('.chart-card').querySelector('.chart-readout');
    const empty=readout.textContent;
    assert.equal(app.q('#show-pace-changes').disabled,true);
    for (const key of ['ArrowLeft','Enter']) {
      app.q('#pace').dispatchEvent(new app.w.KeyboardEvent('keydown',{key,bubbles:true}));
      assert.equal(readout.textContent,empty);
      assert.equal(app.q('#show-pace-changes').disabled,true);
    }
    input.value = '4';
    input.dispatchEvent(new app.w.Event('input'));
    assert.match(app.q('#source-problem-rows').textContent, /#4Open/);
    // Filter chips work for disagreements in Combined mode.
    app.q('[data-source-option="combined"]').click();
    assert.equal(app.q('#problem-source').value, 'combined');
    app.q('[data-filter="disagreements"]').click();
    assert.equal(app.q('#source-problem-rows').rows.length, 3);
    app.q('[data-filter="bloom-tao-only"]').click();
    assert.equal(app.q('#source-problem-rows').rows.length, 1);
    app.q('[data-filter="plasma-only"]').click();
    assert.equal(app.q('#source-problem-rows').rows.length, 2);
    app.q('[data-filter="opposite"]').click();
    assert.equal(app.q('#source-problem-rows').rows.length, 1);
    assert.match(app.q('#source-problem-rows').textContent, /#6Proved.*Disproved/);
    assert.equal(app.q('#source-problem-rows td a').href, repository+'#L42');
  } finally { app.dom.window.close(); }
});

test('cached HTML without the uncertainty section still loads and explains release comparisons',async()=>{
  const html=fs.readFileSync(path.join(site,'trends/index.html'),'utf8')
    .replace(/<details id="window-uncertainty"[\s\S]*?<\/details>/,'')
    .replace('Release day + 29 days','30 days after');
  assert.ok(!html.includes('id="window-uncertainty"'));
  const app=await boot(false,'',data,html);
  try {
    assert.equal(app.q('#trends-message').hidden,true);
    assert.equal(app.q('#trend-metric').disabled,false);
    app.change('#trend-metric','lean');app.change('#compare-release','opus-4-6');
    assert.equal(app.q('#window-uncertainty').hidden,false);
    assert.equal(app.q('#window-intervals').children.length,3);
    assert.match(app.q('#window-uncertainty p').textContent,/do not add the upper counts/);
    assert.match(app.q('#release-comparison .chart-note').textContent,/UTC dates, not launch times/);
    assert.equal(app.q('#after-rate').previousElementSibling.textContent,'Release day + 29 days');
  } finally {app.dom.window.close();}
});

function nextMonthData() {
  const payload=structuredClone(data),last=payload.points.at(-1);
  const nextDate=new Date(T.time(last.date));
  nextDate.setUTCDate(1);nextDate.setUTCMonth(nextDate.getUTCMonth()+1);
  const next={...last,date:T.iso(+nextDate),commit:'f'.repeat(40),total:last.total+3,
    resolved:last.resolved+2,resolved_lean:last.resolved_lean+1,lean:last.lean+1,statements:last.statements+1};
  payload.points.push(next);
  payload.intervals.push({start:last.date,end:next.date,days:(T.time(next.date)-T.time(last.date))/T.DAY,
    before:last.commit,after:next.commit,ambiguous_ids:[],changes:Object.fromEntries(
      ['resolved','lean','statements'].map(metric=>[metric,{gained:metric==='resolved'?['9001','9002']:['9001'],
        lost:[],added:[],removed:[],unmatched:0}]))});
  return payload;
}

test('fresh data updates cached summary figures, coverage dates, and the reconciliation',async()=>{
  const payload=nextMonthData(),first=payload.points[0],last=payload.points.at(-1);
  const app=await boot(false,'',payload);
  try {
    assert.equal(app.q('.view-meta time:last-of-type').dateTime,last.date);
    assert.equal(app.q('#dataset-citation time').dateTime,last.date);
    const stats=[...app.w.document.querySelectorAll('.trend-stats article')];
    assert.equal(stats[0].querySelector('strong').textContent,last.resolved.toLocaleString('en-US'));
    assert.equal(stats[0].querySelector('p').textContent,`+${last.resolved-first.resolved} since the first snapshot`);
    const gains=payload.intervals.flatMap(i=>i.changes.resolved.gained);
    assert.equal(stats[1].querySelector('strong').textContent,String(gains.length));
    assert.equal(stats[1].querySelector('p').textContent,`${new Set(gains).size} distinct problems since start`);
    assert.equal(stats[2].querySelector('strong').textContent,`${(100*last.resolved_lean/last.resolved).toFixed(1)}%`);
    assert.equal(stats[3].querySelector('strong').textContent,String(last.resolved-last.resolved_lean));
    assert.ok(app.q('.trend-finding').textContent.includes(`grew by ${last.total-first.total} problems`));
    assert.ok(app.q('.trend-finding').textContent.endsWith(`to ${last.total-last.resolved}.`));
    assert.ok(app.q('.count-reconciliation').textContent.includes(`+ ${gains.length} changes to resolved`));
    assert.ok(app.q('.count-reconciliation').textContent.includes(`= ${last.resolved} currently resolved`));
    assert.equal(app.q('#trends-message').hidden,true);
  } finally {app.dom.window.close();}
});

test('a new month in fresh data is selectable from its bar and survives metric changes',async()=>{
  const payload=nextMonthData(),month=payload.points.at(-1).date.slice(0,7);
  const app=await boot(false,'',payload),errors=[];
  app.w.addEventListener('error',event=>{errors.push(event.message);event.preventDefault();});
  try {
    const bars=app.w.document.querySelectorAll('#composition g[role="button"]');
    bars[bars.length-1].dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    assert.deepEqual(errors,[]);
    assert.equal(app.q('#records-month').value,month);
    assert.equal(app.q('#record-rows').children.length,2);
    assert.match(app.q('#records-count').textContent,/^2 changes across 2 distinct problems$/);
    assert.equal(app.w.document.activeElement,app.q('#changes-title'));
    app.change('#trend-metric','lean');
    assert.equal(app.q('#records-month').value,month);
    assert.equal(app.q('#record-rows').children.length,1);
    assert.equal(app.q('#record-rows a').textContent,'#9001');
    assert.deepEqual(errors,[]);
  } finally {app.dom.window.close();}
});

test('selecting a release marker transfers focus to the comparison selector',async()=>{
  const app=await boot();
  try {
    for(const key of ['Enter',' ',null]) {
      const marker=app.q('#pace .release-reference');
      marker.focus();assert.equal(app.w.document.activeElement,marker);
      marker.dispatchEvent(key===null?new app.w.MouseEvent('click',{bubbles:true}):
        new app.w.KeyboardEvent('keydown',{key,bubbles:true}));
      assert.equal(app.q('#compare-release').value,marker.dataset.release);
      assert.equal(app.w.document.activeElement,app.q('#compare-release'));
    }
  } finally {app.dom.window.close();}
});

test('trends controls render all measures, period evidence, and release comparisons with real D3',async()=>{
  const app=await boot();
  assert.equal(app.q('#trends-message').hidden,true);
  for(const metric of ['resolved','lean','statements']) {
    app.change('#trend-metric',metric);
    for(const window of ['7','30','90']) {
      app.change('#pace-window',window);
      assert.match(app.q('#pace-title').textContent,/How often/);
      assert.ok(app.q('#pace-description').textContent.includes(`previous ${window} days`));
      assert.ok(app.q('#pace-note').textContent.includes('existing problems'));
      const latest=T.rolling(data,metric,Number(window)).at(-1);
      const readout=app.q('#pace').closest('.chart-card').querySelector('.chart-readout').textContent;
      const counted=app.w.ErdosTrendCharts.copy[metric][latest.events===1?'countedSingular':'counted'];
      assert.ok(readout.includes(`${latest.events} ${counted} in the previous ${latest.days} days`));
      assert.ok(readout.endsWith(`${latest.value.toFixed(2)} per day on average`));
      const records=T.events(data,metric,latest,['gained']);
      assert.equal(app.q('#records-month').value,'recent');
      assert.equal(app.q('#record-rows').children.length,records.length||1);
      assert.match(app.q('#records-count').textContent,new RegExp(`^${records.length} changes? across ${new Set(records.map(e=>e.number)).size} distinct problems?`));
    }
    for(const path of app.w.document.querySelectorAll('.trend-plot path')) assert.doesNotMatch(path.getAttribute('d')||'',/NaN|Infinity/);
    app.change('#cumulative-mode','share');
    assert.match(app.q('#cumulative').getAttribute('aria-label'),/share of all problems/);
    app.change('#cumulative-mode','counts');
    app.change('#records-month','2025-10');
    const events=T.events(data,metric,'2025-10');
    assert.equal(app.q('#record-rows').children.length,events.length||1);
    assert.match(app.q('#monthly-rows').textContent,/partial/);
  }
  app.change('#compare-release','astra');
  const astraWindow=T.releaseWindow(data,'2026-09-03',app.q('#trend-metric').value);
  assert.equal(app.q('#after-rate').textContent,!astraWindow.after.complete?'Incomplete':
    astraWindow.after.uncertain?`${astraWindow.after.minRate.toFixed(2)}–${astraWindow.after.maxRate.toFixed(2)}/day`:`${astraWindow.after.rate.toFixed(2)}/day`);
  if(!astraWindow.after.complete) assert.match(app.q('#window-verdict').textContent,/Not enough/);
  else if(astraWindow.after.rate===null) assert.match(app.q('#window-verdict').textContent,/exact multiplier/);
  app.change('#compare-release','gpt-5-6');
  assert.doesNotMatch(app.q('#after-rate').textContent,/Incomplete/);
  assert.ok(app.q('#release-source a').href.startsWith('https://developers.openai.com/'));
  app.change('#formal-mode','coverage');
  assert.match(app.q('#formal').getAttribute('aria-label'),/Share of resolved/);
  assert.match(app.q('#formal-description').textContent,/Share of resolved problems.*at each date/);
  assert.equal(app.q('#formal-total-key').hidden,true);
  const monthButton=app.q('#composition g[role="button"]');
  monthButton.dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.equal(app.q('#problem-changes').tagName,'SECTION');
  assert.equal(app.q('#records-month').value,'2025-09');
  assert.equal(app.w.document.activeElement,app.q('#changes-title'));
  const marker=app.q('#pace .release-reference');
  marker.dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.equal(app.q('#compare-release').value,'sonnet-4-5');
  app.dom.window.close();
});

test('every model release has a readable label on its date, with no label collisions at narrow or wide widths',async()=>{
  const app=await boot();
  const releases=JSON.parse(app.q('#model-releases').textContent);
  const latest=data.points.at(-1).date;
  const allVisible=releases.filter(r=>r.date>=data.points[0].date&&T.time(r.date)<=T.time(latest)+30*T.DAY);
  const featuredVisible=allVisible.filter(r=>r.featured!==false);
  const extentEnd=[latest,...allVisible.map(r=>r.date)].sort().at(-1);
  for(const mode of ['featured','all']) {
    app.change('#pace-releases',mode);
    const visible=mode==='all'?allVisible:featuredVisible;
    for(const width of [240,268,314,340,480,768,960,1400]) {
      const plot=app.q('#pace');
      plot.getBoundingClientRect=()=>({width});
      for(const selected of ['astra','gpt-5-6']) {
        app.change('#compare-release',selected);
        const markers=[...plot.querySelectorAll('.release-reference')];
        assert.equal(markers.length,visible.length);
        assert.equal(plot.querySelectorAll('[aria-pressed="true"]').length,1);
        const boxes=markers.map(marker=> {
          const release=visible.find(r=>r.id===marker.dataset.release);
          assert.ok(release);
          const line=plot.querySelector(`.release-line[data-release="${release.id}"]`);
          const expected=52+(T.time(release.date)-T.time(data.points[0].date))/(T.time(extentEnd)-T.time(data.points[0].date))*(width-72);
          assert.ok(Math.abs(Number(line.getAttribute('x1'))-expected)<1e-6,'Vertical line stays on the release date');
          assert.equal(line.getAttribute('x1'),line.getAttribute('x2'));
          const label=marker.querySelector('.release-name');
          assert.ok(label.textContent.length>0);
          assert.equal(label.getAttribute('fill'),release.id===selected?'#74559d':'#5b687e');
          const box=marker.querySelector('.release-label-hit');
          const x=Number(box.getAttribute('x')), y=Number(box.getAttribute('y'));
          const right=x+Number(box.getAttribute('width')),bottom=y+Number(box.getAttribute('height'));
          assert.ok(x>=52&&right<=width-20,'Label fits inside the chart');
          assert.ok(bottom<Number(line.getAttribute('y1')),'Label is above the data');
          return {x,y,right,bottom};
        });
        boxes.forEach((a,i)=>boxes.slice(i+1).forEach(b=>assert.ok(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,'Release labels do not overlap')));
      }
    }
  }
  app.dom.window.close();
});

test('failed loading preserves charts, recent evidence, and readable methodology; retry recovers',async()=>{
  const app=await boot(true,'#methodology');
  assert.equal(app.q('#retry-trends').hidden,false); assert.equal(app.q('#trend-metric').disabled,true);
  assert.ok(app.q('#pace path')); assert.ok(app.q('#monthly-rows tr'));
  assert.equal(app.q('#methodology').open,true);
  const latest=T.rolling(data,'resolved',30).at(-1);
  assert.equal(app.q('#record-rows').children.length,latest.events||1);
  if(latest.events) {
    assert.ok(app.q('#record-rows a').href.startsWith('https://www.erdosproblems.com/'));
  } else {
    assert.equal(app.q('#record-rows').textContent,'No changes in this period');
    assert.equal(app.q('#record-rows a'),null);
    assert.equal(app.q('#record-rows td').colSpan,5);
  }
  assert.doesNotMatch(app.q('#record-rows').textContent,/Loading/);
  app.w.fetch=async()=>({ok:true,json:async()=>structuredClone(data)});
  app.q('#retry-trends').click();
  for(let i=0;i<5;i++)await new Promise(setImmediate);
  assert.equal(app.q('#retry-trends').hidden,true);assert.equal(app.q('#trend-metric').disabled,false);
  app.dom.window.close();
});

test('rate evidence retains repeated changes, excludes imports, and follows the exact snapshot boundaries',()=>{
  const intervals=[
    {start:'2026-01-01',end:'2026-01-02',changes:{resolved:{gained:['1'],added:['2'],lost:[],removed:[]}}},
    {start:'2026-01-02',end:'2026-01-03',changes:{resolved:{gained:[],added:[],lost:['1'],removed:[]}}},
    {start:'2026-01-03',end:'2026-01-04',changes:{resolved:{gained:['1'],added:[],lost:[],removed:[]}}}
  ];
  const records=T.events({intervals},'resolved',{start:'2026-01-01',date:'2026-01-04'},['gained']);
  assert.equal(records.length,2);
  assert.equal(new Set(records.map(e=>e.number)).size,1);
  assert.equal(T.events({intervals},'resolved',{start:'2026-01-02',date:'2026-01-03'},['gained']).length,0);
  assert.equal(T.events({intervals},'resolved','2026-01').length,4);
});

test('a rate point opens the matching problem and revision evidence by keyboard, pointer, or button',async()=>{
  const app=await boot();
  const recordsFor=point=>T.events(data,'resolved',point,['gained']);
  const check=point=> {
    const records=recordsFor(point);
    assert.equal(app.q('#records-month').value,'selected');
    assert.equal(app.q('#record-rows').children.length,records.length||1);
    assert.ok(app.q('#records-selected').textContent.includes(`${point.days} days`));
    assert.ok(app.q('#records-scope').textContent.includes(`(${point.days} days)`));
    records.forEach((record,i)=> {
      const links=app.q('#record-rows').children[i].querySelectorAll('a');
      assert.equal(links[0].href,`https://www.erdosproblems.com/${record.number}`);
      assert.equal(links[1].href,`https://github.com/teorth/erdosproblems/compare/${record.before}...${record.after}`);
    });
  };
  const series=T.rolling(data,'resolved',30);
  app.q('#pace').dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
  app.q('#pace').dispatchEvent(new app.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  check(series.at(-2));
  const point=series.find(p=>p.days>30&&p.events>0);
  const x=52+(T.time(point.date)-T.time(data.points[0].date))/(T.time(data.points.at(-1).date)-T.time(data.points[0].date))*888;
  app.q('#pace .chart-inspect-hit').dispatchEvent(new app.w.MouseEvent('click',{clientX:x,clientY:160,bubbles:true}));
  check(point);
  app.change('#pace-window','7');
  assert.equal(app.q('#records-month').value,'recent');
  assert.equal(app.q('#records-selected').hidden,true);
  app.q('#show-pace-changes').click();
  const latest=T.rolling(data,'resolved',7).at(-1);
  check(latest);
  // Returning from a hover preview restores the point selected through the button.
  app.q('#pace .chart-inspect-hit').dispatchEvent(new app.w.MouseEvent('pointermove',{clientX:200,clientY:160,bubbles:true}));
  app.q('#pace .chart-inspect-hit').dispatchEvent(new app.w.MouseEvent('pointerleave',{bubbles:true}));
  app.q('#show-pace-changes').click();
  check(latest);
  app.q('.methodology-link').click();
  assert.equal(app.q('#methodology').open,true);
  app.dom.window.close();
});
