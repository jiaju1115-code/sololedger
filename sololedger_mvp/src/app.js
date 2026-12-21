/* SoloLedger app layer: local UI, storage, import, exports and classroom interactions. */
(() => {
'use strict';
const E=LedgerEngine, SAMPLE=window.SOLOLEDGER_SAMPLE, STORE='sololedger.mvp.v2';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=E.money, signed=E.signed, fmt=E.fmt;
const iconPaths={
 logo:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 8h10M7 12h10M7 16h6"/>',
 import:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 reconcile:'<path d="M8 6h12M8 12h12M8 18h12M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
 chart:'<path d="M3 3v18h18M8 16v-4M13 16V7M18 16v-7"/>',
 shield:'<path d="M12 22s8-3 8-11V5l-8-3-8 3v6c0 8 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
 layers:'<path d="m12 2 10 6-10 6L2 8 12 2Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>',
 caret:'<path d="m6 9 6 6 6-6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',
 undo:'<path d="M4 10h10a5 5 0 0 1 0 10H9M4 10l5-5M4 10l5 5"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 alert:'<path d="M12 3 2 21h20L12 3ZM12 9v5m0 3h.01"/>',
 x:'<path d="m6 6 12 12M18 6 6 18"/>',
 paper:'<path d="M6 3h9l3 3v15H6V3Z"/><path d="M14 3v4h4M9 11h6M9 15h6"/>',
 link:'<path d="M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-5.5l-2 2M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 6 5.5l2-2"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 sparkle:'<path d="M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 file:'<path d="M5 3h10l4 4v14H5V3Zm9 0v5h5M8 12h8M8 16h8"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 14-2l1 6M4 12l1 6a8 8 0 0 0 14-2"/>',
 folder:'<path d="M3 6h7l2 3h9v12H3V6Z"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',
};
const icon=(name,cl='')=>`<svg class="icon ${cl}" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]||iconPaths.info}</svg>`;
const chip=(label,type='')=>`<span class="chip ${type}">${esc(label)}</span>`;
const btn=(label,action,style='',extra='')=>`<button type="button" class="btn ${style}" data-action="${action}" ${extra}>${label}</button>`;
const test=id=>`data-testid="${id}"`;
const views=[
 ['reconcile','账单确认','reconcile'],['match','去重核对','layers'],['audit','流水查询','search'],
 ['dashboard','经营看板','chart'],['quote','报价测算','paper'],['handover','会计交接','shield'],['import','账单导入','import']
];
let state;let storageOK=true;
try{state=E.normalizeState(JSON.parse(localStorage.getItem(STORE)||'null'));}catch(_){storageOK=false;}
if(!state)state=E.stateFor(SAMPLE,false);
const ui={menu:false,filter:'all',imports:[],importErrors:[],replaceImport:false,showPersonal:false,auditTab:'raw',source:'all',status:'all',search:'',page:1,openDetails:new Set(),modal:null,storageWarn:false};
let d=E.derive(state);
function save(){try{localStorage.setItem(STORE,JSON.stringify(state));storageOK=true;}catch(_){storageOK=false;}}
function toast(message,warning=false){const el=document.createElement('div');el.className='toast'+(warning?' warning':'');el.innerHTML=`${icon(warning?'alert':'check')}<span class="toast-message">${esc(message)}</span><button aria-label="关闭提示">${icon('x','small-icon')}</button>`;el.querySelector('button').onclick=()=>el.remove();const region=$('#toasts');while(region.children.length>=2)region.firstElementChild.remove();region.appendChild(el);setTimeout(()=>el.remove(),3600);}
function snapshot(includeRaw=false){const keys=['merged','usage','confirmed','ratio','hours','extra','proof','version','tax','missingBank','mode','view'];const snap=Object.fromEntries(keys.map(k=>[k,E.clone(state[k])]));if(includeRaw)snap.raw=E.clone(state.raw);return snap;}
function auditMetrics(v){return {raw:v.raw.count,effective:v.dedup.count,pending:v.pendingQueue+v.otherPending,cash:v.op.net,project:v.project.contribution,cost:v.project.cost};}
function apply(action,mutator,message,{includeRaw=false,quiet=false,inline=false}={}){
 const before=E.derive(state),prev=snapshot(includeRaw);
 try{mutator();const after=E.derive(state);state.history.push({action,snapshot:prev});if(state.history.length>35)state.history.shift();state.audit.push({id:Date.now()+Math.random(),at:new Date().toISOString(),action,before:auditMetrics(before),after:auditMetrics(after)});if(state.audit.length>100)state.audit.shift();save();if(inline){d=after;if($('[data-testid=global-undo]'))$('[data-testid=global-undo]').disabled=false;previewDashboard({});}else render();if(message&&!quiet)toast(message);}
 catch(err){Object.assign(state,prev);save();render();toast('操作未完成：'+err.message,true);}
}
function undo(){if(!state.history.length){toast('当前没有可以撤回的操作',true);return;}const before=E.derive(state),entry=state.history.pop();Object.assign(state,entry.snapshot);const after=E.derive(state);state.audit.push({id:Date.now(),at:new Date().toISOString(),action:`撤回：${entry.action}`,before:auditMetrics(before),after:auditMetrics(after)});save();render();toast(`已撤回 ${entry.action}`);}
function navigate(view){closeMenu();if(view==='reconcile')ui.filter='all';state.view=view;ui.menu=false;save();render();window.scrollTo({top:0,behavior:'auto'});}
function scene(which){const before=E.derive(state),prev=snapshot(true),history=state.history,audit=state.audit;let next;
 if(which==='clear'){next=E.stateFor([]);ui.replaceImport=true;ui.imports=[];ui.importErrors=[];}
 else{next=E.stateFor(SAMPLE,which!=='initial');if(which==='allocation'){next.ratio=100;next.view='dashboard';}else if(which==='revoke'){next.confirmed.R02=false;next.view='dashboard';}else if(which==='complete')next.view='dashboard';}
 const action={initial:'重置为初始演示态',complete:'进入完整确认态',allocation:'老师追问 A：分摊 100%',revoke:'老师追问 B：撤回尾款',clear:'清空数据并等待 CSV 导入'}[which];
 Object.assign(ui,{auditTab:'raw',handTab:'check',matchTab:'pairs',status:'all',source:'all',search:'',page:1,draft:'',imports:[],importErrors:[],showPersonal:false,replaceImport:which==='clear'});state=next;state.history=[...history,{action,snapshot:prev}].slice(-35);state.audit=[...audit,{id:Date.now(),at:new Date().toISOString(),action,before:auditMetrics(before),after:auditMetrics(E.derive(next))}].slice(-100);ui.filter='all';ui.menu=false;save();render();window.scrollTo(0,0);toast(action+(which==='allocation'?'，银行未发生新扣款':'，可撤回本次切换'));
}
const title=(h,sub='',a='')=>`<div class="page-head"><h1>${h}</h1><div class="row">${a}</div></div>`;
function tabs(key,options){
 return `<div class="tabs">${options.map(([id,label])=>`<button data-action="tab" data-key="${key}" data-value="${id}" aria-pressed="${ui[key]===id}" ${test(id+'-tab')}>${label}</button>`).join('')}</div>`;
}
Object.assign(ui,{filter:'all',matchTab:'pairs',handTab:'check',menu:'',sort:'date',mobile:false,draft:''});
const modes=[['local','本地离线'],['consent','逐次授权'],['review','专业复核']];
const jump=(view,label,style='')=>btn(label+icon('arrow'),'navigate',style,`data-value="${view}" ${test('go-'+view)}`);
const closeMenu=()=>{ui.menu='';ui.mobile=false;};
function menu(id,label,items){
 return `<div class="presenter-control">${btn(label+icon('caret','small-icon'),id,'ghost',`${test(id)} aria-expanded="${ui.menu===id}"`)}${ui.menu===id?`<div class="presenter-menu">${items.map(([k,t])=>btn((id==='privacy'&&state.mode===k?icon('check'):'')+t,id==='privacy'?'mode':'scene','ghost',`data-value="${k}" ${test((id==='privacy'?'mode-':'scene-')+k)}`)).join('')}</div>`:''}</div>`;
}

function sourceSymbol(src){const c=src==='微信'?'wx':src==='支付宝'?'ali':'bank';return `<span class="source-symbol ${c}">${esc(src[0])}</span>`;}
function statusText(s){return {operating:'经营',personal:'个人',pending:'待确认',duplicate:'重复已并',transfer:'内部划转',missing:'未覆盖'}[s]||s;}
function statusChip(s){return chip(statusText(s),s==='operating'?'green':s==='pending'||s==='missing'?'orange':s==='duplicate'||s==='transfer'?'purple':'');}
function bankWarning(){return d.activeRaw.length&&!d.sources['银行']?`<div class="banner" ${test('bank-warning')}>${icon('alert')}<div><strong>银行流水未覆盖</strong>无法完整检查绑卡重复项（如 S01 及 L01–L15），未覆盖的收支不能视为零。</div></div>`:'';}
function renderHeader(){
 $('#topbar').innerHTML=`<div class="brand">${btn('<svg class="icon" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg>','mobile','ghost mobile','aria-label="导航"')}
 <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#660874"/><path d="M10 10h13c4 0 6 3 6 6v15H16c-4 0-6-2-6-6z" fill="#fff"/><path d="M15 10v21M19 16h6M19 21h4" fill="none" stroke="#660874" stroke-width="2" stroke-linecap="round"/></svg>
 <strong>壹人账</strong><b>SoloLedger</b></div>
 <div class="account">林溪工作室 <i></i> 2026 年 11 月</div>
 <div class="top-actions">${btn(icon('undo')+'<span>撤回</span>','undo','ghost',`aria-label="撤回上一步" ${test('global-undo')} ${state.history.length?'':'disabled'}`)}
 ${menu('privacy',icon('lock')+modes.find(x=>x[0]===state.mode)[1],modes)}
 ${menu('presenter','演示场景',[['initial','重置为初始状态'],['complete','全部确认'],['allocation','工具费分摊 100%'],['revoke','撤回尾款确认'],['clear','清空并导入 CSV']])}</div>`;
}
function renderSidebar(){
 const n=d.pendingQueue+d.otherPending;
 $('#sidebar').classList.toggle('open',ui.mobile);
 $('#sidebar').innerHTML=`<nav>${views.map(([id,label,ico],i)=>
 (i===3||i===6?'<hr>':'')+`<button data-action="navigate" data-value="${id}" aria-current="${state.view===id?'page':'false'}" ${test('nav-'+id)}>${icon(ico)}${label}${id==='reconcile'&&n?`<b>${n}</b>`:''}</button>`).join('')}</nav>
 <div class="ledger-stats"><div class="spread">原始流水<b ${test('side-raw')}>${d.raw.count} 条</b></div>
 <div class="spread">去重后<b ${test('side-dedup')}>${d.dedup.count} 条</b></div>
 <div class="spread">待确认<b ${test('side-pending')}>${n} 项</b></div><hr>
 <div>经营净流入${d.provisional?'（暂计）':''}</div><strong ${test('side-cash')}>${money(d.op.net)}</strong></div>`;
}
function render(){
 d=E.derive(state);renderHeader();renderSidebar();
 const fn={import:renderImport,reconcile:renderReconcile,match:renderMatch,dashboard:renderDashboard,quote:renderQuote,handover:renderHandover,audit:renderAudit}[state.view]||renderReconcile;
 $('#content').innerHTML=(!storageOK?'<div class="banner">仅在内存中保存，请及时导出账本。</div>':'')+fn();renderModal();
}
function resetModal(){ui.modal=null;renderModal();}
function openModal(kind,props={}){ui.modal={kind,...props};renderModal();}
function fileDateRange(rows){const dates=rows.map(r=>r.date).sort();return dates.length?`${dates[0].slice(0,10)} 至 ${dates.at(-1).slice(0,10)}`:'—';}
function renderImport(){
 const coverage=E.SOURCES.map(src=>{const rows=d.activeRaw.filter(r=>r.source===src);return `<div class="summary-row"><strong>${src}</strong><span>${rows.length?fileDateRange(rows)+'　CNY':'未覆盖'}</span><b>${rows.length} 条</b></div>`}).join('');
 const mappedCount=ui.imports.reduce((a,f)=>a+E.parseMapped(f.parsed,f.mapping,f.name,f.source).records.length,0);
 const selected=ui.imports.map((f,i)=>renderFileTile(f,i)).join('');
 return `${title('账单导入','',btn('载入示例','load-sample','',test('load-sample')))}${bankWarning()}
 <div class="dropzone" id="dropzone" ${test('dropzone')}>${icon('upload','large-icon')}<h2>拖入 1 至 3 份 CSV 账单</h2>${btn('选择文件','select-files',d.raw.count||selected?'':'primary',test('select-files'))}<input type="file" accept=".csv,text/csv" multiple id="csv-input" class="sr-only" ${test('csv-input')}></div>${selected?`<div class="panel section"><div class="panel-title"><h2>字段映射与解析预览</h2><div class="row">${chip(`${ui.imports.length} 份文件`,'purple')}${chip(`${mappedCount} 条有效记录`,'green')}</div></div><div class="panel-body">${selected}<div class="spread wrap-row" style="margin-top:14px"><label class="toggle-line"><input type="checkbox" id="replace-import" ${ui.replaceImport?'checked':''}>替换当前账套（关闭则追加并检查编号冲突）</label>${btn('确认导入有效记录','process-import','primary',test('process-import'))}</div></div></div>`:''}${ui.importErrors.length?`<div class="banner">${icon('alert')}<div class="grow"><strong>${ui.importErrors.length} 行未成功解析或存在编号冲突</strong>${esc(ui.importErrors[0].file)} · ${esc(ui.importErrors[0].error)}</div>${btn(icon('download')+'下载失败行','error-download','warning sm',test('error-download'))}</div>`:''}
 <section class="panel panel-pad"><div class="spread"><h2>当前账套</h2>${d.raw.count&&!selected?btn('去核对'+icon('arrow'),'run-rules','primary',test('run-rules')):''}</div>
 ${coverage}<label class="toggle-line"><input type="checkbox" ${state.missingBank?'checked':''} id="missing-bank" ${test('missing-bank')}>模拟缺少银行流水</label></section>`;
}
const mappingLabels={raw_id:'记录编号',source:'来源',date:'日期/时间',summary:'摘要',direction:'收支方向',amount:'金额（元）',amount_cents:'金额（分）',currency:'币种',payment_method:'支付方式',card_tail:'卡尾号',transaction_no:'交易单号',order_ref:'关联订单/证据组'};
function renderFileTile(f,i){const parsed=E.parseMapped(f.parsed,f.mapping,f.name,f.source),cols=f.parsed.columns;
 const selector=k=>`<div class="field"><label for="map-${i}-${k}">${mappingLabels[k]}</label><select id="map-${i}-${k}" data-map-index="${i}" data-map-key="${k}"><option value="-1">未映射</option>${cols.map((v,j)=>`<option value="${j}" ${f.mapping[k]===j?'selected':''}>${esc(v)}</option>`).join('')}</select></div>`;
 return `<div class="file-tile"><div class="spread"><div class="row">${icon('file')}<strong class="wrap">${esc(f.name)}</strong>${chip(`${parsed.records.length} 有效`,'green')}${parsed.errors.length?chip(`${parsed.errors.length} 异常`,'orange'):''}</div>${btn(icon('x','small-icon'),'remove-import','ghost',`data-index="${i}" aria-label="移除文件"`)}</div><details><summary>修改字段映射</summary><div class="mapping-grid">${['source','date','summary','amount','direction','amount_cents'].map(selector).join('')}<div class="field"><label for="src-${i}">来源预设（字段缺失时）</label><select id="src-${i}" data-map-source="${i}"><option value="">按文件名识别</option>${E.SOURCES.map(x=>`<option ${f.source===x?'selected':''}>${x}</option>`).join('')}</select></div></div><details><summary class="text-purple small">高级映射（记录编号、银行卡、订单、币种）</summary><div class="mapping-grid">${['raw_id','currency','payment_method','card_tail','transaction_no','order_ref'].map(selector).join('')}</div></details></details><details><summary>预览前 5 行</summary><div class="table-wrap"><table class="mini-table"><thead><tr><th>日期</th><th>来源</th><th>摘要</th><th class="amount">金额</th></tr></thead><tbody>${parsed.records.slice(0,5).map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.source)}</td><td>${esc(r.summary)}</td><td class="amount">${signed(r.amount_cents)}</td></tr>`).join('')||'<tr><td colspan="4">没有可用预览，检查映射。</td></tr>'}</tbody></table></div></details>${parsed.errors.length?`<div class="small text-orange" style="margin-top:8px">首个异常：第 ${parsed.errors[0].line} 行 · ${esc(parsed.errors[0].error)}（不会以 0 替代）</div>`:''}</div>`;
}
async function loadFiles(files){const list=[...files].slice(0,3);if(files.length>3)toast('一次最多选择 3 份 CSV，已保留前三份。',true);ui.imports=[];ui.importErrors=[];for(const file of list){try{if(!/\.csv$/i.test(file.name))throw new Error('仅支持 CSV 文件');const parsed=E.parseCsvString(await file.text());ui.imports.push({name:file.name,parsed,mapping:E.inferMapping(parsed.columns),source:E.normalizeSource(file.name)});}catch(err){ui.importErrors.push({file:file.name,line:'—',error:err.message,raw:''});}}render();toast(`已读取 ${ui.imports.length} 份文件，检查字段映射后确认导入。`);}
function processImport(){const incoming=[],errs=[...ui.importErrors];for(const f of ui.imports){const p=E.parseMapped(f.parsed,f.mapping,f.name,f.source);incoming.push(...p.records);errs.push(...p.errors);}const res=E.mergeImports(ui.replaceImport?[]:state.raw,incoming);errs.push(...res.errors);ui.importErrors=errs;if(!incoming.length){render();toast('没有可导入的有效行，请检查字段映射。',true);return;}
 apply('导入本地 CSV',()=>{const full=E.isFullSample(res.records);const prior=stateForImport(res.records);if(ui.replaceImport||!state.raw.length){Object.assign(state,prior);}else{state.raw=res.records;if(full&&state.history.length<3)state.confirmed={...state.confirmed,R02:true,R03:true};state.missingBank=false;}state.view='import';},`已导入 ${incoming.length-res.duplicated-res.errors.length} 条新记录${res.duplicated?`，跳过 ${res.duplicated} 条重复导入`:''}${errs.length?`；${errs.length} 行异常可下载`:''}`,{includeRaw:true});ui.draft='';ui.filter='all';ui.showPersonal=false;ui.imports=[];render();}
function stateForImport(rows){const n=E.stateFor(rows,false);return {raw:n.raw,merged:n.merged,usage:n.usage,confirmed:n.confirmed,ratio:n.ratio,hours:n.hours,extra:n.extra,proof:n.proof,version:n.version,tax:n.tax,missingBank:false};}
// Workbench view.

function landscape(){
 return `<svg class="landscape" viewBox="0 0 620 240" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
 <defs>
 <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#ab88bf"/><stop offset="1" stop-color="#ebdef4"/></linearGradient>
 <linearGradient id="shore" x2="0" y2="1"><stop stop-color="#8c5fa7"/><stop offset="1" stop-color="#b99bcf"/></linearGradient>
 <linearGradient id="fade"><stop stop-color="#f4edf9"/><stop offset="1" stop-color="#f4edf9" stop-opacity="0"/></linearGradient>
 </defs>
 <circle cx="372" cy="93" r="57" fill="#fff" opacity=".83"/>
 <path fill="#dfceee" d="M0 165Q140 151 205 115L239 102Q269 77 296 94L367 127 428 95 460 92Q516 32 570 69L620 89V186H0Z"/>
 <path fill="url(#mist)" d="M0 165L105 129Q174 86 236 125L280 141Q305 144 337 133T413 112L467 132 620 57V181H0Z"/>
 <path fill="url(#shore)" d="M620 81Q593 77 565 109T501 143Q459 150 435 163L397 170H620Z"/>
 <path fill="#946aad" opacity=".56" d="M0 105Q108 100 175 144T318 173H0Z"/>
 <path fill="#d8c3e9" d="M0 175h620v65H0z"/>
 <path fill="#fff" opacity=".58" d="M0 175H565L403 181 502 184 331 195 433 197 251 211 331 215 160 240H0Z"/>
 <g stroke="#fff" stroke-width="1.5" opacity=".85" stroke-linecap="round"><path d="M274 180h116m-83 9h47m122 2h64m-195 17h75m-122 10h43m83-16h41"/></g>
 <path fill="#9065ab" d="M620 161Q557 156 527 180T438 210L385 226H620Z"/>
 <path fill="#603b81" d="M620 178Q598 177 568 195T497 216Q427 218 383 240H620Z"/>
 <g fill="#603b81">${[548,565,575,594,603,612].map((x,i)=>`<path transform="translate(${x} ${207-i*5}) scale(${[.55,.82,.62,1,.76,1.18][i]})" d="M0 0v-13l-10 3 6-10-4 1 6-11h-3l6-16 6 16H4l6 11-4-1 6 10-10-3V0Z"/>`).join('')}</g>
 <path d="M356 185h42l-9 6h-25zM378 183v-45l-18 44z" fill="#623a80"/><path d="M381 144l14 38h-14Z" fill="#fff"/>
 <path d="M255 59q7-1 10 4 3-7 10-8m8 18q6-1 9 3 2-5 8-7m-3-23q4-1 7 3 2-5 7-6" stroke="#764990" stroke-width="2" stroke-linecap="round" fill="none"/>
 <rect width="305" height="240" fill="url(#fade)"/></svg>`;
}
function emptyState(){return `<div class="panel empty"><h2>尚未导入账单</h2>${jump('import','导入账单','primary')}</div>`;}
const itemNames={R12:'微信转账',R08:'设计软件月费',R02:'品牌改版尾款',R03:'画师外包费'};
function tasks(){
 const list=d.queue.concat(d.events.filter(r=>!E.QUEUE.includes(r.raw_id)&&(r.usage==='pending'||Object.hasOwn(state.usage,r.key))).map(row=>({row,confirmed:row.usage!=='pending',proposal:'待判断用途'})));
 return list.sort((a,b)=>Number(a.confirmed)-Number(b.confirmed));
}
function renderReconcile(){
 if(!d.activeRaw.length)return title('账单确认')+bankWarning()+emptyState();
 const list=tasks(),n=list.filter(q=>!q.confirmed).length,total=list.length,done=total-n;
 const filtered=list.filter(q=>ui.filter==='all'||q.confirmed===(ui.filter==='done'));
 return `${bankWarning()}<section class="hero">${landscape()}<div>
 <h1>${n?`还有 <em>${n}</em> 笔待确认`:'本月账单已确认'}</h1>
 <div class="progress-line"><progress max="${total||1}" value="${total?done:1}"></progress>${total?`已确认 ${done} / ${total} 笔`:'暂无待处理交易'}</div>
 ${n?btn('开始确认'+icon('arrow'),'start-review','primary',test('start-review')):jump('dashboard','查看经营看板','primary')}</div></section>
 <section class="panel queue" ${test('queue-panel')}><div class="list-head"><h2>确认清单</h2>${tabs('filter',[['all','全部'],['pending','待确认'],['done','已确认']])}</div>
 ${filtered.map(({row:r,confirmed:ok})=>{
 const id=esc(r.raw_id);
 return `<button class="task" data-action="review" data-id="${id}" ${test('queue-'+id)}>
 <span class="task-icon">${icon(({R02:'paper',R03:'folder',R08:'layers',R12:'undo'})[id]||'file')}</span>
 <strong>${esc(id==='R02'&&!ok?'无备注入账':Object.hasOwn(itemNames,id)?itemNames[id]:r.summary)}</strong><span class="date">${esc(r.date.slice(5,10).replace('-',' / '))}</span><span class="src">${esc(r.source)}</span>
 <b class="amount">${signed(r.amount_cents)}</b><span class="status-circle ${ok?'confirmed':''}">${icon(ok?'check':'clock')}${ok?'已确认':'待确认'}</span>${icon('chevron')}</button>`;}).join('')||'<div class="empty">这里没有符合条件的账单</div>'}</section>`;
}
function renderMatch(){
 const s01=d.groups.find(g=>g.label==='S01'),same=['R08','R11'].map(id=>d.rows.find(r=>r.raw_id===id));
 return title('去重核对','',jump('reconcile','账单确认','primary'))+bankWarning()+
 `<div class="metrics">${[['原始记录',d.raw.count+' 条'],['已合并',d.mergedCount+' 组'],['去重后',d.dedup.count+' 条'],['减少重复支出',money(d.removed)]].map(([l,v],i)=>`<div>${l}<b ${i===2?test('dedup-count'):''}>${v}</b></div>`).join('')}</div>
 ${tabs('matchTab',[['pairs','重复支付'],['counter','同额交易'],['others','划转与退款']])}
 ${ui.matchTab==='pairs'?renderS01(s01):ui.matchTab==='counter'?renderCounter(same)||'<div class="panel empty">没有同额示例</div>':''}
 ${ui.matchTab==='counter'?'':renderDisclosures(d.groups.filter(g=>g.life),E.matchRefunds(d.activeRaw))}`;
}

function transactionRow(r,purpose=''){if(!r)return '';return `<div class="transaction-row"><div class="record-info">${sourceSymbol(r.source)}<div><strong>${esc(r.raw_id)} · ${esc(r.source)}</strong><div class="record-meta">${esc(purpose||r.summary)}</div></div></div><span class="amount ${r.amount_cents>0?'text-green':''}">${signed(r.amount_cents)}</span></div>`;}
function renderS01(group){if(!group)return `<div class="panel panel-pad"><div class="spread"><h2>证据组 S01</h2>${chip('待补来源','orange')}</div><p class="muted small" style="margin-top:8px">只有同方向、同金额、卡尾号与支付路径互证才能提出合并。银行未覆盖时不推断重复。</p></div>`;
 return `<div class="evidence-card" ${test('s01-card')}><div class="evidence-header"><div><h2>设计素材授权 · S01</h2></div>${chip(group.merged?'已配对':'保留两笔',group.merged?'green':'orange')}</div><div class="evidence-body">${transactionRow(group.primary,'设计素材授权 · 银行卡尾号 8842')}${transactionRow(group.secondary,'微信支付扣款 · 卡尾号 8842')}<div class="attachment-row">${icon('paper','small-icon')}<span>附件 · 电子发票 INV-S01</span><span class="amount">¥299</span></div><div class="match-tags">${chip('金额一致','green')}${chip('方向一致','green')}${chip(`时间差 ${group.delta} 秒`,'green')}${chip('卡尾号 '+group.primary.card_tail+' 互证','green')}</div><div class="spread" style="margin-top:12px"><span>当前计入支出</span><strong class="text-green" ${test('s01-cost')}>${money(group.amount*(group.merged?1:2))}</strong></div><div class="evidence-actions">${btn(icon('check','small-icon')+'确认为单笔 ¥299','group-merge','',`data-group="${esc(group.key)}" ${test('merge-s01')}`)}${btn('拆开保留两笔','group-split','',`data-group="${esc(group.key)}" ${test('split-s01')}`)}</div></div></div>`;
}
function renderCounter(rs){if(rs.some(r=>!r))return '';return `<div class="evidence-card warn" ${test('same-amount-card')}><div class="evidence-header"><div><h2>同额反例 · 金额相同但用途不同</h2><div class="small muted">仅金额相同不足以合并</div></div>${chip('保持独立','orange')}</div><div class="evidence-body"><div class="twocol">${rs.map((r,i)=>`<div class="same-card"><div class="row">${sourceSymbol(r.source)}<strong class="small">${esc(r.raw_id)} · ${esc(r.source)}</strong></div><span class="amount">${signed(r.amount_cents)}</span><div class="small muted">${i?'项目专用商用授权':'软件工具月费 · 经营共用'}</div></div>`).join('')}</div>${btn('分别保留：合计 ¥1,200 '+icon('info','small-icon'),'counter-info','warning full',`${test('same-amount-info')} style="margin-top:10px"`)}</div></div>`;}
function details(id,header,body){return `<details class="disclosure" data-details="${id}" ${ui.openDetails.has(id)?'open':''}><summary><span>${header}</span>${icon('chevron','small-icon disclosure-arrow')}</summary><div class="disclosure-body">${body}</div></details>`;}
function renderDisclosures(life,refunds){const transferBody=d.transfers.length?d.transfers.map(t=>`${transactionRow(t.out)}${transactionRow(t.in)}<div class="hint-line">已配对 · 内部划转不进入经营汇总。</div>`).join(''):'<p class="small muted">暂无完整提现配对。</p>';
 const refundBody=refunds.length?refunds.map(r=>`${transactionRow(r.purchase)}${transactionRow(r.refund)}<div class="spread" style="margin-top:9px"><span>冲减后净额</span><b class="text-purple">${money(r.net)}</b></div>`).join(''):'<p class="small muted">暂无可关联退款。</p>';
 const lifeBody=life.length?`<div class="spread" style="margin-bottom:8px"><span class="small muted">${life.filter(g=>g.merged).length} / ${life.length} 组已合并</span>${btn('批量确认全部','life-merge','primary sm',test('merge-life'))}</div>${life.map(g=>`<div class="compact-row"><div><strong>${esc(g.label)}</strong> · ${money(g.amount)}<br><span class="muted small">${esc(g.primary.summary)} / ${esc(g.secondary.raw_id)}</span></div>${btn(g.merged?'拆开':'合并',g.merged?'group-split':'group-merge','sm',`data-group="${esc(g.key)}"`)}</div>`).join('')}`:'<p class="small muted">暂无绑卡个人重复组。</p>';
 const other=d.groups.filter(g=>g.label!=='S01'&&!g.life);
 return ui.matchTab==='others'?details('transfer',`提现配对（${d.transfers.length} 组）`,transferBody)+details('refund','退款冲减',refundBody):details('life',`绑卡重复（${life.length} 组）`,lifeBody)+(other.length?details('other-groups',`其他匹配证据（${other.length} 组）`,other.map(g=>`<div class="compact-row"><span>${esc(g.label)} · ${money(g.amount)}</span>${btn(g.merged?'拆开':'合并',g.merged?'group-split':'group-merge','sm',`data-group="${esc(g.key)}"`)}</div>`).join('')):'');}
const COST_LABELS={outsource:'外包',license:'专用授权',font:'字体净额',shared:'共用分摊',material:'素材',other:'其他经营支出'};
function kpiValues(val){const p=val.project,guard=val.blocked;return {cash:money(val.op.net),cashFormula:`实收 ${fmt(p.revenue)} − 本月经营净支出 ${fmt(p.revenue-val.op.net)}`,contribution:guard?'待补确认':money(p.contribution),contributionFormula:guard?'待确认经营项暂缓生成最终项目贡献':`实收 ${fmt(p.revenue)} − 归集成本 ${fmt(p.cost)}`,ratio:`${p.ratio}%`,allocated:money(p.buckets.shared),unallocated:money(p.unallocated),delta:guard?'待补确认':signed(p.difference),cost:money(p.cost),hour:guard?'待确认':p.perHour===null?'尚未填写工时':money(p.perHour,2)+'/h',newHour:guard?'待确认':p.nextPerHour===null?'尚未填写工时':money(p.nextPerHour,2)+'/h',quote:guard?'待确认':p.reference===null?'尚未填写工时':money(p.reference),hourFormula:guard?'待补确认':p.perHour===null?'请输入实际工时':`${fmt(p.contribution)} ÷ ${p.hours}h`,newFormula:guard?'待补确认':p.nextPerHour===null?'请输入工时':`${fmt(p.contribution)} ÷ ${p.newHours}h${p.decline!==null?' · ↓'+p.decline+'%':''}`,quoteFormula:guard?'待补确认':p.reference===null?'请输入工时':`${fmt(p.cost)} + ${p.newHours} × ${fmt(p.perHour,2)}`,newHours:p.newHours==null?'—':`${p.newHours}h`};}
const bind=(key,values,cl='',id='')=>`<span data-bind="${key}" class="${cl}" ${id?test(id):''}>${esc(values[key])}</span>`;

function caution(){
 return bankWarning()+(d.blocked?`<div class="banner" ${test('blocked-banner')}>${icon('alert')}<div class="grow">已确认实收 ${money(d.project.revenue)}，请先核对经营项，再查看贡献和报价。</div>${jump('reconcile','去确认')}</div>`:d.provisional?`<div class="banner">${icon('info')}当前金额为暂计，仍有账单或来源待核对。${jump('reconcile','去确认')}</div>`:'');
}
function renderDashboard(){
 const p=d.project,v=kpiValues(d);
 if(!d.activeRaw.length)return title('经营看板')+emptyState();
 return `${title('经营看板','',jump('quote','测算报价','primary'))}${caution()}
 <section class="metrics main-kpi">
 <div>经营现金净流入<b>${bind('cash',v,'','cash-value')}</b>${bind('cashFormula',v)}</div>
 <div>项目贡献额<b>${bind('contribution',v,'','contribution-value')}</b>${bind('contributionFormula',v)}</div>
 ${btn('差额 '+bind('delta',v,'','delta-value')+icon('info'),'delta','',test('delta-button'))}</section>
 <div class="twocol">
 <section class="panel panel-pad"><div class="spread"><h2>项目成本</h2><strong class="value">${bind('cost',v,'','cost-value')}</strong></div>
 <div class="costs">${Object.entries(p.buckets).filter(([k,x])=>k!=='other'||x!==0).map(([k,x])=>`<button data-action="trace" data-value="${k}" ${test('trace-'+k)}>${COST_LABELS[k]}<i><span data-cost-bar="${k}" style="width:${barWidth(p,x)}%"></span></i><strong data-cost-value="${k}">${money(x)}</strong>${icon('chevron')}</button>`).join('')}</div></section>
 <section class="panel panel-pad"><div class="spread"><h2>共用费用分摊</h2><strong class="value">${bind('ratio',v,'','ratio-value')}</strong></div>
 <div class="spread spaced">共用费用合计<b>${money(p.sharedTotal)}</b></div>
 <input type="range" min="0" max="100" value="${p.ratio}" id="ratio-range" ${test('ratio-range')} aria-label="共用费用分摊比例">
 <div class="quick-ratio">${[0,50,100].map(x=>btn(x+'%','ratio-set',p.ratio===x?'selected':'',`data-value="${x}" ${test('ratio-'+x)}`)).join('')}</div>
 <hr><div class="spread">本项目承担<b>${bind('allocated',v,'','allocated-value')}</b></div><div class="spread spaced">未分配费用<b>${bind('unallocated',v,'','unallocated-value')}</b></div>
 </section></div>
 ${details('definitions','项目贡献和现金流怎么算？','经营现金净流入按实际收付计算，包含本月全部共用费用。项目贡献只扣分配给本项目的成本，尚未扣除经营者自身劳动与税费，不能视为会计净利润。')}`;
}
const barWidth=(p,x)=>Math.max(0,x)/Math.max(1,...Object.values(p.buckets))*100;
function scenarios(data){
 const p=data.project;
 if(data.blocked||!p.hours||p.newHours===null)return '';
 const extra=Number((p.newHours-p.hours).toFixed(6));const extras=[0,5,10,20,extra];
 return `<div class="table-wrap"><table><thead><tr><th>总工时</th><th class="amount">原价下每小时贡献</th><th class="amount">参考报价</th><th></th></tr></thead><tbody>${[...new Set(extras)].sort((a,b)=>a-b).map(x=>{
 const h=p.hours+x;
 return `<tr class="${x===extra?'current':''}"><td>${Number(h.toFixed(4))} h</td><td class="amount">${money(Math.round(p.contribution/h),2)}</td><td class="amount">${money(Math.round(p.cost+p.contribution*h/p.hours))}</td><td class="amount">${x===extra?'当前方案':btn('采用','choose-hours','ghost',`data-value="${x}" ${test('choose-'+x)}`)}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function renderQuote(){
 if(!d.activeRaw.length)return title('报价测算')+emptyState();
 const v=kpiValues(d);
 return `${title('报价测算','',jump('dashboard','查看成本'))}${caution()}
 <div class="panel panel-pad section"><div class="twocol">
 <label class="field">实际工时（小时）<input type="number" min="0.1" max="100000" step="0.5" id="hours" value="${esc(state.hours)}" ${test('hours')}></label>
 <label class="field">下次增加工时（小时）<input type="number" min="0" max="100000" step="0.5" id="extra" value="${esc(state.extra)}" ${test('extra-hours')}></label></div>
 <div class="metrics quote-stats">${[['当前每小时贡献','hour','hour-value'],['维持原价时每小时贡献','newHour','next-hour-value'],['保持每小时贡献的报价','quote','quote-value']].map(([l,k,id])=>`<div>${l}<b>${bind(k,v,'',id)}</b></div>`).join('')}</div></div>
 <div class="panel panel-pad"><h2>工时方案对比</h2><div id="scenarios">${scenarios(d)||'请先确认经营项并填写有效工时。'}</div></div>
 ${details('math','查看计算依据',`项目成本 ${money(d.project.cost)}，本次项目贡献 ${bind('contribution',v)}。参考报价按项目成本加上预计总工时乘以当前每小时贡献计算，采用未舍入数值。`)}`;
}
function previewDashboard(changes){
 const data=E.derive({...state,...changes}),v=kpiValues(data);
 document.querySelectorAll('[data-bind]').forEach(el=>el.textContent=v[el.dataset.bind]);
 document.querySelectorAll('[data-cost-bar]').forEach(el=>{el.style.width=barWidth(data.project,data.project.buckets[el.dataset.costBar])+'%';});
 document.querySelectorAll('[data-cost-value]').forEach(el=>el.textContent=money(data.project.buckets[el.dataset.costValue]||0));
 if($('#scenarios'))$('#scenarios').innerHTML=scenarios(data)||'请先确认经营项并填写有效工时。';
}

function isTaxReady(){const t=state.tax;return t.identity==='individual'&&t.income==='business'&&t.method==='account'&&t.period==='quarter'&&state.proof.complete&&!d.blocked&&!d.provisional;}
function renderHandover(){const t=state.tax,ready=isTaxReady(),missingProof=d.operating.some(r=>r.raw_id==='R03'&&r.kind==='outsource')&&!state.proof.complete;
 const opts=(value,choices)=>choices.map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${v}</option>`).join('');
 const conditions=[['identity','登记身份',[['individual','查账征收个体工商户'],['natural','未登记自然人'],['company','一人有限公司'],['pending','待核']]],['income','收入性质',[['business','经营所得'],['pending','待核']]],['method','征收方式',[['account','查账征收'],['assessed','核定征收'],['pending','待核']]],['period','纳税人类型与期间',[['quarter','小规模 · 2026Q4 按季'],['other','其他或待核']]]];
 const receipts=d.operating.filter(r=>r.kind==='revenue');const expenses=d.operating.filter(r=>r.kind!=='revenue');const personalHidden=d.personal.length;
 const check=`<section class="panel panel-pad"><div class="spread"><h2>财税条件</h2>${btn(icon('info')+'政策依据','policy','ghost',test('policy-open'))}</div>
 <div class="conditions">${conditions.map(([id,l,list])=>`<label class="field">${l}<select data-tax="${id}" ${test('tax-'+id)}>${opts(t[id],list)}</select></label>`).join('')}</div>
 ${ready?`<div class="banner" ${test('tax-ready')}>${icon('check')}凭证已补齐，可交由会计复核。</div>`:`<div class="banner" ${test('tax-warning')}>${icon('info')}条件或凭证待核，暂缓生成确定税额。</div>`}</section>`;
 return title('会计交接','',ui.handTab==='check'?btn('预览交接包'+icon('arrow'),'tab',ready?'primary':'','data-key="handTab" data-value="package"'):'')+
 tabs('handTab',[['check','条件与凭证'],['package','预览与导出']])+
 (ui.handTab==='check'?`<div class="twocol">${check}<div class="panel panel-pad"><div class="spread"><h2>验收凭证</h2>${chip(`v1.${state.version}`,'purple')}</div><div class="proof-card ${state.proof.complete?'done':''}" style="margin-top:12px" ${test('proof-state')}><h3>${state.proof.complete?'待补事项（0 项）':missingProof?'待补事项（1 项）':'暂未发现该外包经营记录'}</h3>${state.proof.complete?`<p class="small">R03 外包验收说明已补齐。</p><p class="small wrap" style="margin-top:6px">${esc(state.proof.text)}</p>`:missingProof?'<p>R03 外包 ¥3,000 缺少验收材料</p><div class="field" style="margin-top:12px"><label for="proof-text">补充验收说明</label><textarea id="proof-text" rows="3" placeholder="例如：客户已验收并确认完成，备存交付记录。" '+test('proof-text')+'>'+esc(ui.draft)+'</textarea></div>'+btn('保存验收说明','proof-submit','primary',test('proof-submit')):'<p class="small muted">先确认经营用途，再核对相关凭证。</p>'}</div>${state.version?`<p class="small text-purple">如旧版已发给会计，请发送 v1.${state.version} 替换。</p>`:''}</div></div>`:`<div class="twocol"><div class="panel"><div class="panel-title"><h2>会计交接预览</h2>${chip(`v1.${state.version}`,'purple')}</div><div class="panel-body"><div class="toggle-line"><input type="checkbox" id="show-personal" aria-label="预览默认隐藏的个人流水" ${ui.showPersonal?'checked':''} ${test('show-personal')}>在本机查看个人流水</div><p class="small muted" style="margin-top:5px">交接文件排除 ${personalHidden} 条个人记录${d.personal.some(r=>r.raw_id==='R12')?'，含朋友还款 ¥500':''}。</p><div class="separator"></div><div class="stack-sm">${[['收款明细',receipts.length,receipts.reduce((a,r)=>a+r.amount_cents,0)],['经营支出及退款表',expenses.length,expenses.reduce((a,r)=>a+r.amount_cents,0)],['共用费用分摊依据表',d.operating.filter(r=>r.kind==='shared').length,pendingShared()],['原始凭证索引',d.operating.length,null]].map(([label,count,sum],i)=>`<details class="disclosure" data-details="handover-${i}" ${ui.openDetails.has('handover-'+i)?'open':''}><summary><span>${label} · ${count} 项</span><span class="row">${sum!==null?`<b class="text-purple">${signed(sum)}</b>`:''}${icon('chevron','small-icon disclosure-arrow')}</span></summary><div class="disclosure-body">${renderHandoverDetail(i,receipts,expenses)}</div></details>`).join('')}</div>${ui.showPersonal?`<div class="separator"></div><h3>被隐藏的个人记录（${personalHidden} 条）</h3><div class="table-wrap" style="max-height:250px;margin-top:8px"><table><thead><tr><th>记录</th><th>摘要</th><th class="amount">金额</th></tr></thead><tbody>${d.personal.map(r=>`<tr><td>${esc(r.raw_id)}</td><td>${esc(maskSummary(r.summary))}</td><td class="amount">${signed(r.amount_cents)}</td></tr>`).join('')||'<tr><td colspan="3">当前无个人记录</td></tr>'}</tbody></table></div>`:''}</div></div><section class="panel panel-pad"><h2>交接文件</h2><div class="export-buttons">
 ${btn(icon('download')+'下载交接包 ZIP','export-zip','primary',test('export-zip'))}
 ${btn('合并明细 CSV','export-csv','',test('export-csv'))}
 ${btn('可打印报告 HTML','export-report','',test('export-html'))}</div>
 <hr><h3>个人备份</h3><p>含全部个人流水和操作记录，请单独保管。</p>${btn('下载完整账本 JSON','export-json','',test('export-json'))}</section></div>`);
}
function pendingShared(){return -d.project.buckets.shared;}
function maskSummary(s){return String(s).replace(/[（(](?:对方|联系人|客户)[:：][^）)]+[）)]/g,'（已脱敏）').replace(/(?:卡尾号|尾号)\s*\d{4}/g,'卡尾号 ****').replace(/\d{7,}/g,'••••');}
function renderHandoverDetail(i,receipts,expenses){const rows=i===0?receipts:i===1?expenses:d.operating;
 if(i===2)return `<div class="spread"><span>经营共用工具费用</span><b>${money(d.project.sharedTotal)}</b></div><div class="spread" style="margin-top:8px"><span>项目分摊 ${d.project.ratio}%</span><b>${money(d.project.buckets.shared)}</b></div><div class="spread" style="margin-top:8px"><span>未分配共用费用</span><b>${money(d.project.unallocated)}</b></div>`;
 return `<div class="table-wrap"><table class="mini-table"><thead><tr><th>编号</th><th>${i===3?'凭证/证据':'摘要'}</th><th class="amount">金额</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.raw_id)}</td><td>${esc(i===3?(r.raw_id==='R04'?'电子发票 INV-S01':r.raw_id==='R03'?(state.proof.complete?'验收说明已补齐':'验收材料待补'):`原始交易 ${r.transaction_no}`):maskSummary(r.summary))}</td><td class="amount">${signed(r.amount_cents)}</td></tr>`).join('')||'<tr><td colspan="3">无相关已确认记录</td></tr>'}</tbody></table></div>`;
}
function waterfallChart(data){let running=data.raw.net;const steps=[{label:'原始合并',v:running,total:true},{label:'去重',v:data.removed},{label:'去重后',v:data.dedup.net,total:true},{label:'提现配对',v:-data.transferStats.net},{label:'剥离个人',v:-data.person.net}];if(data.pend.count)steps.push({label:'剥离待确认',v:-data.pend.net});steps.push({label:'经营现金净流入',v:data.op.net,total:true});
 const points=[];running=0;for(const x of steps){let start=x.total?0:running,end=x.total?x.v:running+x.v;points.push({...x,start,end});running=end;}
 const max=Math.max(1,...points.flatMap(x=>[x.start,x.end])),min=Math.min(0,...points.flatMap(x=>[x.start,x.end])),span=Math.max(1,max-min),padding=span*.08;const ymin=min-padding,ymax=max+padding, y=v=>20+(ymax-v)/(ymax-ymin)*207;const xstep=850/points.length,bw=Math.min(88,xstep*.62), startX=90;
 const ticks=Array.from({length:5},(_,i)=>min+(max-min)*i/4);
 return `<svg class="waterfall" viewBox="0 0 970 270" role="img" aria-label="动态流水收敛瀑布图" ${test('waterfall-svg')}>${ticks.map(v=>`<line x1="72" x2="952" y1="${y(v)}" y2="${y(v)}" stroke="#e6e3e9" stroke-width="1"/><text x="65" y="${y(v)+4}" text-anchor="end" class="axis-label">${fmt(Math.round(v))}</text>`).join('')}<line x1="72" x2="952" y1="${y(0)}" y2="${y(0)}" stroke="#c8c1cd"/>${points.map((p,i)=>{const x=startX+i*xstep,top=Math.min(y(p.start),y(p.end)),height=Math.max(3,Math.abs(y(p.start)-y(p.end))),col=p.total?(i===points.length-1?'#660874':i===0?'#c6a7d7':'#aa7cc1'):'#753186';return `${i<points.length-1?`<line x1="${x+bw}" x2="${x+xstep}" y1="${y(p.end)}" y2="${y(p.end)}" stroke="#8f7399" stroke-dasharray="4 4"/>`:''}<rect x="${x}" y="${top}" width="${bw}" height="${height}" fill="${col}" rx="2"/><text x="${x+bw/2}" y="${Math.max(12,top-7)}" text-anchor="middle" fill="${p.total?'#3b0a45':col}" class="svg-value">${p.total?fmt(p.v):p.v===0?'±0':(p.v>0?'+':'−')+fmt(Math.abs(p.v))}</text><text x="${x+bw/2}" y="250" class="svg-category" text-anchor="middle">${esc(p.label)}</text>`;}).join('')}</svg>`;}
function allRows(){const by=new Map(d.rows.map(r=>[r.raw_id,r]));return state.raw.map(r=>by.get(r.raw_id)||({...r,status:'missing',usage:'pending',reason:'来源覆盖测试：原始记录保留',group:''}));}
function filteredRows(){const q=ui.search.trim().toLowerCase();return allRows().filter(r=>(ui.source==='all'||r.source===ui.source)&&(ui.status==='all'||r.status===ui.status)&&(!q||`${r.raw_id} ${r.summary} ${r.transaction_no} ${r.order_ref} ${r.amount_cents/100}`.toLowerCase().includes(q))).sort((a,b)=>ui.sort==="amount"?Math.abs(b.amount_cents)-Math.abs(a.amount_cents):b.date.localeCompare(a.date));}
function renderRawTable(){
 const rows=filteredRows(),size=12,pages=Math.max(1,Math.ceil(rows.length/size));ui.page=Math.min(ui.page,pages);
 const show=rows.slice((ui.page-1)*size,ui.page*size);
 return `<div class="table-wrap"><table><thead><tr><th>日期</th><th>来源</th><th>交易摘要</th><th class="amount">金额</th><th>用途</th><th></th></tr></thead><tbody>${show.map(r=>`<tr><td>${esc(r.date.slice(5,10))}</td><td>${esc(r.source)}</td><td>${esc(r.summary)}</td><td class="amount">${signed(r.amount_cents)}</td><td>${statusText(r.status)}</td><td>${btn('详情','record','ghost',`data-id="${esc(r.raw_id)}" ${test('record-'+r.raw_id)}`)}</td></tr>`).join('')||'<tr><td colspan="6">没有符合筛选条件的记录</td></tr>'}</tbody></table></div><div class="pager"><span ${test('raw-table-count')}>${rows.length} / ${state.raw.length} 条原始记录 · 第 ${ui.page} / ${pages} 页</span><div class="row">${btn('上一页','table-prev','sm',ui.page===1?'disabled':'')}${btn('下一页','table-next','sm',ui.page>=pages?'disabled':'')}</div></div>`;}
function recordDetail(id){
 const r=allRows().find(r=>r.raw_id===id);
 if(!r)return '';
 const editor=r.status==='missing'||r.usage==='transfer'?'':`<label class="field">修改用途${r.status==='duplicate'?'（同时修改关联交易）':''}<select data-reclassify="${esc(r.raw_id)}" aria-label="改判 ${esc(r.raw_id)}" ${test('reclassify-'+r.raw_id)}><option value="">改判用途…</option><option value="personal">个人往来 / 消费</option><option value="operating">经营（品牌改版）</option><option value="shared">经营共用</option><option value="pending">待确认</option></select></label>`;
 return modalShell('流水详情',`<h2>${esc(r.summary)}</h2>${facts([['金额',signed(r.amount_cents)],['记录编号',r.raw_id],['来源',r.source],['时间',r.date],['交易单号',r.transaction_no],['关联证据',r.group||r.order_ref||'无'],['用途',statusText(r.status)],['判断依据',r.reason]])}${editor}`,'',false,true);
}

function renderAuditLog(){return state.audit.length?`<div class="panel" style="border-radius:8px">${[...state.audit].reverse().map(a=>`<div class="audit-row"><div class="muted small">${esc(new Date(a.at).toLocaleString('zh-CN',{hour12:false}))}</div><strong>${esc(a.action)}</strong><div class="audit-values">去重 ${a.before.effective} → ${a.after.effective} 条<br>经营现金 ${money(a.before.cash)} → ${money(a.after.cash)}<br>项目贡献 ${money(a.before.project)} → ${money(a.after.project)}</div></div>`).join('')}</div>`:'<div class="empty compact"><strong>暂无操作日志</strong><p>每次合并、拆开、确认、改分摊及补证都会记录时间和数值变化。</p></div>';}
function renderAudit(){
 const raw=ui.auditTab==='raw';
 const action=raw?btn(icon('download')+'导出筛选结果','export-filtered','',test('export-filtered')):ui.auditTab==='logs'?btn(icon('undo')+'撤回上一步','undo','',`${test('log-undo')} ${state.history.length?'':'disabled'}`):'';
 const head=title('流水查询','',action)+tabs('auditTab',[['raw','原始流水'],['flow','资金溯源'],['logs','操作记录']]);
 if(ui.auditTab==='flow')return head+`<div class="layer-grid">${[['L1 原始记录',state.raw.length,'条原始流水（包括未覆盖）'],['L2 实际交易',d.dedup.count,'条去重记录（含内部划转）'],['L3 经营用途',d.operating.length,'条有效经营事件'],['L4 双口径输出',money(d.op.net),'经营现金净流入']].map(([h,v,b])=>`<div class="layer-cell"><strong>${h}</strong><b>${v}</b><p>${b}</p></div>`).join('')}</div><div class="panel chart-panel"><div class="spread"><h2>流水收敛瀑布图（元）</h2>${chip(`${d.mergedCount} 组已去重`,'purple')}</div><div class="chart-scroll">${waterfallChart(d)}</div><div class="spread small muted"><span>原始 ${d.raw.count} 条 · 去重后 ${d.dedup.count} 条 · 排除划转后 ${d.noTransfer.count} 条</span><span>个人 ${d.person.count} 条｜经营 ${d.op.count} 条｜待判定 ${d.pend.count} 条</span></div></div>`;
 if(!raw)return head+`<div ${test('audit-log')}>${renderAuditLog()}</div>`;
 return head+`<div class="panel panel-pad"><div class="table-toolbar"><input type="text" placeholder="搜索流水" value="${esc(ui.search)}" id="raw-search" aria-label="搜索摘要、交易单号、ID 或金额" ${test('raw-search')}><select id="raw-source" aria-label="来源" ${test('raw-source')}><option value="all">全部来源</option>${E.SOURCES.map(x=>`<option ${ui.source===x?'selected':''}>${x}</option>`).join('')}</select><select id="raw-status" aria-label="用途" ${test('raw-status')}><option value="all">全部状态</option>${['operating','personal','duplicate','transfer','pending','missing'].map(x=>`<option value="${x}" ${ui.status===x?'selected':''}>${statusText(x)}</option>`).join('')}</select><select id="raw-sort" aria-label="排序方式"><option value="date">日期从新到旧</option><option value="amount" ${ui.sort==='amount'?'selected':''}>金额从大到小</option></select></div><div id="raw-table">${renderRawTable()}</div></div>`;}
function facts(entries){return `<div class="facts">${entries.map(([k,v])=>`<div><span>${k}</span><strong>${esc(v)}</strong></div>`).join('')}</div>`;}
function review(m){
 const q=tasks().find(q=>q.row.raw_id===m.id);if(!q)return '';
 const r=q.row,id=r.raw_id,ok=q.confirmed;
 const options=[['operating','项目经营'],['personal','个人往来'],...(r.amount_cents<0?[['shared','经营共用']]:[])];
 const proposed=id==='R12'?'personal':id==='R08'?'shared':'operating';
 const actual=r.kind==='shared'?'shared':r.usage;
 const choice=ok?actual:proposed;
 const fields=`<label class="field">交易用途<select id="decision" ${test('decision')}>${options.map(([v,l])=>`<option value="${v}" ${v===choice?'selected':''}>${l}</option>`).join('')}</select></label>
 <label class="field" id="allocation-option" ${choice==='shared'?'':'hidden'}>共用费用分摊比例（%）<input id="review-ratio" type="number" min="0" max="100" step="1" value="${state.ratio}"></label>`;
 const body=`<div class="review-label">${esc(r.summary)}</div><strong class="review-amount">${signed(r.amount_cents)}</strong>
 ${facts([['来源',r.source+' · '+id],['时间',r.date],[ok?'确认用途':'建议用途',ok?options.find(([v])=>v===choice)?.[1]:q.proposal]])}
 ${fields}${id==='R02'?btn(icon('paper')+'核对报价单（AI 模拟）','ai-open','ghost',test('ai-open')):''}`;
 const next=m.sequence&&tasks().filter(q=>!q.confirmed).length>1;
 return modalShell(ok?'已确认账单':'确认交易',body,
 (ok?btn('撤回确认','revoke','',`data-id="${esc(id)}" ${test('revoke-'+id)}`):btn('稍后处理','close-modal'))+
 btn(ok?'保存修改':next?'确认并继续':'确认用途','decide','primary',test('confirm-'+id)),false,true);
}
function decide(){
 const m=ui.modal,id=m.id,kind=$('#decision').value,x=$('#review-ratio');
 if(kind==='shared'&&(!x.value||!x.checkValidity())){x.focus();toast('请输入 0 至 100 的整数。',true);return;}
 const ratio=Number(x.value);
 resetModal();
 apply('确认用途 '+id,()=>{
   if(kind==='shared')state.ratio=ratio;
   if(E.QUEUE.includes(id))E.setConfirm(state,id,true);
   const original=E.derive(state).rows.find(r=>r.raw_id===id);
   if((original.kind==='shared'?'shared':original.usage)!==kind)
     E.setUsage(state,id,kind==='shared'?'operating':kind,kind==='shared'?'shared':original.kind==='shared'?'other':undefined);
 },'');
 const next=tasks().find(q=>!q.confirmed);
 if(m.sequence&&next)openModal('reviewItem',{id:next.row.raw_id,sequence:true});
 else toast(next?'已保存用途':'账单已全部确认');
}

const QUOTE_FIXTURE={project:'品牌改版',total:'20,000 元',terms:'交付结清四成',customer:'示例客户甲',phone:'13800000000',account:'6222000000008842'};
function quotePaper(redacted){const fields=[['客户',QUOTE_FIXTURE.customer],['手机号',QUOTE_FIXTURE.phone],['银行卡号',QUOTE_FIXTURE.account],['项目',QUOTE_FIXTURE.project],['总价',QUOTE_FIXTURE.total],['结算条件',QUOTE_FIXTURE.terms]];return '<div class="quote-paper"><h3>设计服务报价单</h3>'+fields.map(([k,v],i)=>'<div class="paper-line"><span>'+k+'</span>'+(redacted&&i<3?'<span class="blackout" aria-label="字段已涂黑"></span>':'<b>'+esc(v)+'</b>')+'</div>').join('')+'<p class="tiny muted" style="margin-top:9px">课堂模拟凭证</p></div>';}
function modalShell(name,body,footer='',drawer=false,small=false){
 return `<div class="modal-backdrop ${drawer?'drawer-backdrop':''}"><section class="modal ${drawer?'drawer':''} ${small?'narrow':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><h2 id="modal-title">${name}</h2>${btn(icon('x'),'close-modal','icon-only','aria-label="关闭"')}</div><div class="modal-body">${body}</div>${footer?'<div class="modal-footer">'+footer+'</div>':''}</section></div>`;
}
function exampleExtract(snippet){
 const total=snippet.match(/总价\s*([\d,]+)\s*元/),share=snippet.match(/结清([一二三四五六七八九])成/),project=snippet.match(/项目：([^，]+)/);
 if(!total||!share||!project)throw new Error('示例报价单缺少可解析字段');
 const cents=Number(total[1].replace(/,/g,''))*100,bps=('一二三四五六七八九'.indexOf(share[1])+1)*1000;
 return {project:project[1],cents,bps,balance:Math.round(cents*bps/10000)};
}
const snippet=`项目：${QUOTE_FIXTURE.project}，总价 ${QUOTE_FIXTURE.total}，${QUOTE_FIXTURE.terms}`;
function traceBody(key){const p=d.project;const list=d.operating.filter(r=>r.kind===key);const rawIDs=new Set(list.map(r=>r.raw_id));const groups=d.groups.filter(g=>list.some(r=>r.raw_id===g.primary.raw_id||r.raw_id===g.secondary.raw_id));for(const g of groups){rawIDs.add(g.primary.raw_id);rawIDs.add(g.secondary.raw_id);}
 const traceRows=d.activeRaw.filter(r=>rawIDs.has(r.raw_id));const evidence=key==='material'&&traceRows.some(r=>r.raw_id==='R04')?'电子发票 INV-S01 · ¥299（附件）':key==='font'?'同源订单 F01：原采购 −¥401，部分退款 +¥100':key==='shared'?`共用费用 ${money(p.sharedTotal)} × ${p.ratio}%`:'交易编号与原始记录';
 const step=(h,body)=>`<div class="trace-step"><div class="trace-label">${h}</div>${body}</div>`;
 return step('L4 · 经营分析',`<p>${COST_LABELS[key]} ${money(p.buckets[key])}</p>`)+step('L3 · 经营用途',`<p>${key==='shared'?'经营共用 · 分配至品牌改版':'品牌改版项目'}</p>`)+step('L2 · 实际交易',`<p>${esc(evidence)}</p>${groups.map(g=>`<div class="small muted">${esc(g.label)} · ${g.merged?'同一次支付，已合并':'保留两笔'}</div>`).join('')}`)+step('L1 · 原始记录',traceRows.map(r=>transactionRow(r)).join('')||'<p class="small muted">当前没有相关原始记录。</p>');
}
function renderModal(){
 const m=ui.modal;const host=$('#modal-root');if(!m){host.innerHTML='';return;}
 if(m.kind==='reviewItem')host.innerHTML=review(m);else if(m.kind==='record')host.innerHTML=recordDetail(m.id);else  if(m.kind==='ai'){
  const row=d.rows.find(r=>r.raw_id==='R02');
  if(m.step===2){
   const v=exampleExtract(snippet),matched=row&&row.amount_cents===v.balance;
   const body=`<div class="stepper"><span><b>1</b>授权预览</span>${icon('chevron','small-icon')}<span class="current"><b>2</b>提取与核算</span></div><div class="banner green">${icon('lock')}<div>课堂本地模拟 · 本次未向外部服务发送数据</div></div><div class="snippet"><strong>提取位置：报价单「项目 / 总价 / 结算条件」</strong><p><mark>${esc(snippet)}</mark></p></div><div class="trace-step" style="margin-top:12px"><div class="trace-label">规则核算</div><p ${test('ai-calculation')}>${fmt(v.cents)} × ${v.bps/100}% = ${fmt(v.balance)} 元</p><div class="small muted">${matched?'与 R02 无备注入账同额，等待本人核对。':'未匹配到同额 R02。'}</div></div><div class="banner">${icon('alert')}<div>如同额多单，仍由林溪核对付款人。</div></div>`;
   host.innerHTML=modalShell('报价单提取与尾款核对',body,btn('返回预览','ai-open','')+btn('确认入账','ai-confirm','primary',`${test('ai-confirm')} ${matched?'':'disabled'}`));
  }else{
   const body=`<div class="stepper"><span class="current"><b>1</b>外发前预览</span>${icon('chevron','small-icon')}<span><b>2</b>提取与核算</span></div><div class="banner purple">${icon('lock')}<div>${state.mode==='local'?'当前为本地基础模式。若使用增强，需单独授权本次必要片段。':'每次增强均需要确认本次传送范围。'}课堂演示在设备内模拟，无外部连接。</div></div><div class="twocol"><div>${quotePaper(false)}</div><div class="snippet" ${test('ai-redacted')}><strong>拟发送的脱敏片段</strong><div class="separator"></div><p>客户：<span class="blackout" aria-label="已涂黑"></span></p><p>手机号：<span class="blackout" aria-label="已涂黑"></span></p><p>银行卡号：<span class="blackout" aria-label="已涂黑"></span></p><div class="separator"></div><p>${esc(snippet)}</p></div></div>`;
   host.innerHTML=modalShell('授权 AI 读取报价单',body,btn('拒绝外发 · 手工归类','ai-reject','',test('ai-reject'))+btn('同意发送必要片段','ai-allow','primary',test('ai-allow')));
  }
 }else if(m.kind==='manual'){
  host.innerHTML=modalShell('手工核对 R02','<p>请核对付款人及原始凭证。确认后，¥8,000 归入品牌改版尾款。</p>',btn('暂不确认','close-modal','')+btn('手工确认入账','ai-confirm','primary',test('manual-confirm')),false,true);
 }else if(m.kind==='counter'){
  host.innerHTML=modalShell('为什么这两笔 ¥600 要分别保留？','<div class="stack"><p><strong>R08 银行：</strong>自动扣款的设计软件月费，属于经营共用费用。</p><p><strong>R11 支付宝：</strong>独立商用授权订单，属于品牌改版专用成本。</p><p>没有同一支付路径或匹配订单，不能仅凭相同金额合并。</p></div>',btn('确认分别保留','close-modal','primary'),false,true);
 }else if(m.kind==='delta'){
  const p=d.project;
  host.innerHTML=modalShell('项目贡献与现金流的差额',`<p>${money(p.sharedTotal)} 工具月费中，本项目承担 ${money(p.buckets.shared)}，其余 ${money(p.unallocated)} 计入未分配经营费用。</p><div class="separator"></div><p>分摊只改变项目归集，银行没有发生新扣款，经营现金净流入保持 ${money(d.op.net)}。</p>`,btn('关闭','close-modal','primary'),false,true);
 }else if(m.kind==='trace'){
  host.innerHTML=modalShell('L4 → L1 一键下钻溯源',traceBody(m.key),btn('关闭','close-modal','primary'),true);
 }else if(m.kind==='policy'){
  host.innerHTML=modalShell('政策口径小助手',`<div class="trace-step"><div class="trace-label">个体工商户经营所得</div><p>2023–2027 年，年应纳税所得额不超过 200 万元的部分按公告减半征收个人所得税。计算基于应纳税所得额，营业流水不能直接乘税率。</p><div class="small muted">财政部、税务总局公告 2023 年第 12 号</div></div><div class="trace-step"><div class="trace-label">混用支出与内部归集</div><p>生产经营与个人、家庭生活混用且难以分清的费用，按第 16 条的 40% 口径处理。本例 50% 是经营共用工具的项目内部归集比例，两者适用目的不同。</p><div class="small muted">《个体工商户个人所得税计税办法》第十六条</div></div><div class="trace-step"><div class="trace-label">2026Q4 小规模纳税人按季示例</div><p>季度销售额起征点为 30 万元。假设同一季度内已发生纳税义务，26 万元已开票与 5 万元未开票合计 31 万元。延迟开票不改变已发生纳税义务的所属期。</p><div class="small muted">财政部、税务总局公告 2026 年第 10 号</div></div>`,btn('关闭','close-modal','primary'),true);
 }else if(m.kind==='review'){
  host.innerHTML=modalShell('按单专业复核','<p>可在本机预览当前交接包，并按经营收支、分摊与凭证范围导出。个人生活流水默认不进入交接文件。需要会计复核时，由本人选择接收人并手工交接。</p>',btn('关闭','close-modal','')+btn('预览交接包','review-open','primary'),false,true);
 }
 const focus=host.querySelector('button');if(focus)focus.focus({preventScroll:true});
}
function download(data,type,filename){const blob=new Blob([data],{type});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const versionName=()=>`v1.${state.version}`;
function safeCell(v){return typeof v==='string'&&/^[\t\r\n ]*[=+@\-]/.test(v)?"'"+v:v;}
function exportCsv(rows){return E.csv(rows.map(r=>r.map(safeCell)));}
function handoverData(){
 const business=d.operating;
 const cols=['记录编号','渠道','时间','摘要','金额（元）','用途','凭证状态'];
 const rows=list=>[cols,...list.map(r=>[r.raw_id,r.source,r.date,maskSummary(r.summary),r.amount_cents/100,r.kind==='shared'?'经营共用':'品牌改版',r.raw_id==='R03'?(state.proof.complete?'已补齐':'验收材料待补'):r.raw_id==='R04'?'INV-S01':'可查原始记录'])];
 return [
 ['01_收款明细.csv',rows(business.filter(r=>r.kind==='revenue'))],
 ['02_经营支出与退款.csv',rows(business.filter(r=>r.kind!=='revenue'))],
 ['03_共用费用分摊.csv',[['费用类别','本月共用费用（元）','分摊比例','项目承担（元）','未分配（元）','确认状态'],['设计软件工具',d.project.sharedTotal/100,d.project.ratio+'%',d.project.buckets.shared/100,d.project.unallocated/100,state.confirmed.R08?'已确认':'待确认']]],
 ['04_凭证与记录索引.csv',[['交易编号','来源编号','证据','状态'],...business.map(r=>[r.raw_id,r.linked?.merged?`${r.linked.primary.raw_id} / ${r.linked.secondary.raw_id}`:r.raw_id,r.raw_id==='R04'?'INV-S01':r.raw_id==='R03'?'验收说明':'原始流水',r.raw_id==='R03'&&!state.proof.complete?'待补齐':'可核对'])]],
 ['05_待补事项.csv',[['交接版本','记录编号','事项','状态','验收说明'],...(business.some(x=>x.raw_id==='R03'&&x.kind==='outsource')?[[versionName(),'R03','外包验收材料',state.proof.complete?'已补齐':'待补齐',state.proof.complete?maskSummary(state.proof.text):'']]:[])]]
 ];
}
// Standards-compliant store-only ZIP. The CRC checksum is for archive integrity.
function zipStore(files){
 const enc=new TextEncoder(),locals=[],central=[];let offset=0,centralLength=0;
 function block(n){const bytes=new Uint8Array(n);return {bytes,d:new DataView(bytes.buffer)};}
 function crc32(bytes){let reg=0xffffffff;for(const x of bytes){reg^=x;for(let b=0;b<8;b++)reg=(reg>>>1)^((reg&1)?0xedb88320:0);}return (reg^0xffffffff)>>>0;}
 for(const [basename,text] of files){
  const name=enc.encode(basename),body=enc.encode(text),crc=crc32(body),{bytes:l,d:a}=block(30),{bytes:c,d:b}=block(46);
  a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,2048,true);a.setUint16(12,33,true);a.setUint32(14,crc,true);a.setUint32(18,body.length,true);a.setUint32(22,body.length,true);a.setUint16(26,name.length,true);
  b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);b.setUint16(6,20,true);b.setUint16(8,2048,true);b.setUint16(14,33,true);b.setUint32(16,crc,true);b.setUint32(20,body.length,true);b.setUint32(24,body.length,true);b.setUint16(28,name.length,true);b.setUint32(42,offset,true);
  locals.push(l,name,body);central.push(c,name);offset+=l.length+name.length+body.length;centralLength+=c.length+name.length;
 }
 const {bytes:end,d}=block(22);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,centralLength,true);d.setUint32(16,offset,true);
 return new Blob([...locals,...central,end],{type:'application/zip'});
}
function exportHandover(kind){
 const data=handoverData(),name=`林溪工作室_会计交接_${versionName()}`;
 if(kind==='zip')download(zipStore(data.map(([f,v])=>[f,exportCsv(v)])),'application/zip',name+'.zip');
 else if(kind==='csv')download(exportCsv(data.flatMap(([f,rows])=>[[f],...rows,[]])),'text/csv;charset=utf-8',name+'.csv');
 else if(kind==='json'){
  download(JSON.stringify({version:versionName(),exportedAt:new Date().toISOString(),ledger:state,rules:{currency:'CNY',money:'integer cents',duplicate:'微信绑卡与银行微信扣款；同币种、同方向、同金额、同卡尾，时间差小于60秒，双向唯一',transfer:'微信提现与银行到账；同币种、反方向同金额、同卡尾，时间差不超过120秒',refund:'同渠道同关联订单',layers:['原始记录','实际交易','经营用途','双口径输出']},summary:auditMetrics(d)},null,2),'application/json;charset=utf-8',`SoloLedger_完整账本_${versionName()}.json`);
 }else{
  const table=list=>'<table>'+list.map((r,i)=>'<tr>'+r.map(v=>i===0?'<th>'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table>';
  const body=data.map(([f,rows])=>'<h2>'+esc(f.replace(/^\d+_|\.csv$/g,''))+'</h2>'+table(rows)).join('');
  const proof=state.proof.complete?'<p>外包验收说明已补齐，见待补事项附表。</p>':'';
  const info=d.blocked?'资料不全，暂缓生成最终项目贡献。':`内部项目贡献：${money(d.project.contribution)}${d.provisional?'（暂计）':''}。`;
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${esc(name)}</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#111827;max-width:1000px;margin:36px auto;padding:0 20px}h1,h2{color:#660874}h2{font-size:16px;margin-top:24px}table{border-collapse:collapse;width:100%;font-size:16px}td,th{padding:7px;border:1px solid #ddd;text-align:left}th{background:#f4eef6}tr{break-inside:avoid}@media print{body{margin:8mm;max-width:none}}</style><h1>壹人账 · 会计交接报告 ${versionName()}</h1><p>林溪工作室 · 2026 年 11 月</p><p>经营现金净流入：${money(d.op.net)}。${info} 个人生活流水与无关身份字段默认隐藏。</p>${proof}${body}</html>`;
  download(html,'text/html;charset=utf-8',name+'.html');
 }
 toast('已生成本地交接文件。');
}
function ratioUpdate(value){const ratio=Math.min(100,Math.max(0,Number(value)));if(!Number.isFinite(ratio)||ratio===state.ratio)return;apply(`分摊比例 ${state.ratio}% → ${ratio}%`,()=>{state.ratio=ratio;if(d.rows.some(r=>r.raw_id==='R08'))state.confirmed.R08=true;},`项目分摊已更新为 ${ratio}%，银行未发生新扣款。`);}
function hourUpdate(key,value,inline=false){const n=value===''?'':Number(value);if(n!==''&&(!Number.isFinite(n)||n>100000||(key==='hours'?n<=0:n<0))){toast('请填写范围内的有效工时。',true);render();return;}if(state[key]!==n)apply(key==='hours'?'修改实际工时':'修改下次增加工时',()=>state[key]=n,'',{quiet:true,inline});}
function confirmItem(id,yes){
 if(!d.rows.some(r=>r.raw_id===id))return;
 apply(`${yes?'确认':'撤回确认'} ${id}`,()=>E.setConfirm(state,id,yes),yes?`已确认 ${id}，账本已重算。`:`已撤回 ${id}，账本已重算。`);
}
document.addEventListener('click',e=>{
 if(e.target.classList.contains('modal-backdrop')){resetModal();return;}
 const b=e.target.closest('[data-action]');
 if(ui.mobile&&!e.target.closest("#sidebar,.mobile")){ui.mobile=false;renderSidebar();}if(!b){if(ui.menu&&!e.target.closest('.presenter-control')){ui.menu=false;renderHeader();}return;}
 const a=b.dataset.action,v=b.dataset.value,id=b.dataset.id,g=b.dataset.group;
 if(!['presenter','privacy'].includes(a)&&ui.menu){ui.menu='';renderHeader();}
 switch(a){
  case 'mobile':ui.mobile=!ui.mobile;renderSidebar();break;
  case 'tab':ui[b.dataset.key]=v;render();break;
  case 'start-review':openModal('reviewItem',{id:tasks().find(q=>!q.confirmed).row.raw_id,sequence:true});break;
  case 'review':openModal('reviewItem',{id});break;
  case 'decide':decide();break;
  case 'choose-hours':hourUpdate('extra',v);break;
  case 'record':openModal('record',{id});break;
  case 'export-filtered':{
   const rows=filteredRows();
   if(!rows.length){toast('没有符合筛选条件的流水。');break;}
   download(exportCsv([['编号','来源','日期','摘要','金额（元）','状态','交易单号','证据组'],...rows.map(r=>[r.raw_id,r.source,r.date,r.summary,r.amount_cents/100,statusText(r.status),r.transaction_no,r.group])]),'text/csv;charset=utf-8','原始流水_筛选结果.csv');break;
  }
  case 'navigate':navigate(v);break;
  case 'privacy':case 'presenter':ui.menu=ui.menu===a?'':a;renderHeader();break;
  case 'scene':scene(v);break;
  case 'undo':undo();break;
  case 'mode':
   if(state.mode!==v){state.mode=v;save();render();toast(v==='local'?'已切换至本地基础模式。':v==='consent'?'增强仅在单次授权流程中模拟。':'已切换至按单专业复核模式。');}
   if(v==='review')openModal('review');break;
  case 'review-open':resetModal();ui.handTab="package";navigate('handover');break;
  case 'load-sample':ui.draft='';ui.showPersonal=false;ui.replaceImport=false;ui.imports=[];ui.importErrors=[];apply('载入示例账单',()=>{Object.assign(state,stateForImport(SAMPLE));state.view='import';},'已载入 150 条示例账单。',{includeRaw:true});break;
  case 'select-files':$('#csv-input').click();break;
  case 'remove-import':ui.imports.splice(Number(b.dataset.index),1);render();break;
  case 'process-import':processImport();break;
  case 'error-download':download(exportCsv([['文件','行号','失败原因','原始内容'],...ui.importErrors.map(x=>[x.file,x.line,x.error,x.raw])]),'text/csv;charset=utf-8','SoloLedger_解析失败行.csv');break;
  case 'run-rules':ui.matchTab='pairs';navigate('match');toast(`已核对 ${d.raw.count} 条流水，识别 ${d.groups.length} 组重复。`);break;
  case 'filter':ui.filter=v;render();break;
  case 'group-merge':
  case 'group-split':{
   const group=d.groups.find(x=>x.key===g);if(!group)break;const merge=a==='group-merge';
   apply(`${merge?'合并':'拆开'} ${group.label}`,()=>E.setGroup(state,g,merge),merge?`${group.label} 已归集为单笔 ${money(group.amount)}。`:`${group.label} 已拆开，保留两笔并重算。`);break;
  }
  case 'life-merge':apply('批量确认绑卡个人重复',()=>d.groups.filter(x=>x.life).forEach(x=>E.setGroup(state,x.key,true)),'已确认全部生活绑卡重复组。');break;
  case 'confirm':confirmItem(id,true);break;
  case 'revoke':resetModal();confirmItem(id,false);break;
  case 'ai-open':openModal('ai',{step:1});break;
  case 'ai-allow':openModal('ai',{step:2});break;
  case 'ai-reject':openModal('manual');break;
  case 'ai-confirm':resetModal();confirmItem('R02',true);break;
  case 'counter-info':openModal('counter');break;
  case 'delta':openModal('delta');break;
  case 'trace':if(Object.hasOwn(COST_LABELS,v))openModal('trace',{key:v});break;
  case 'ratio-set':ratioUpdate(v);break;
  case 'policy':openModal('policy');break;
  case 'close-modal':resetModal();break;
  case 'proof-submit':{const value=$('#proof-text')?.value.trim();if(!value){toast('请填写验收说明。',true);$('#proof-text')?.focus();break;}
   apply('补齐 R03 外包验收说明',()=>{ui.draft='';state.proof={complete:true,text:value.slice(0,3000)};state.version++;},`验收材料已补齐，交接版本已更新为 v1.${state.version+1}。`);break;}
  case 'export-zip':case 'export-csv':case 'export-json':case 'export-report':exportHandover(a.slice(7));break;
  case 'audit-pending':ui.auditTab='raw';ui.status='pending';ui.source='all';ui.search='';ui.page=1;navigate('audit');break;
  case 'audit-tab':ui.auditTab=v;render();break;
  case 'table-next':ui.page++;$('#raw-table').innerHTML=renderRawTable();window.scrollTo(0,0);break;
  case 'table-prev':ui.page--;$('#raw-table').innerHTML=renderRawTable();window.scrollTo(0,0);break;
 }
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='decision'){$('#allocation-option').hidden=el.value!=='shared';return;}
 if(el.id==='raw-sort'){ui.sort=el.value;ui.page=1;$('#raw-table').innerHTML=renderRawTable();return;}
 if(el.id==='csv-input'){loadFiles(el.files);return;}
 if(el.id==='replace-import'){ui.replaceImport=el.checked;return;}
 if(el.id==='missing-bank'){const off=el.checked;apply(off?'模拟移除银行来源':'恢复银行来源',()=>state.missingBank=off,off?'银行来源已从本次核对排除，原始记录保留。':'已恢复银行来源及其配对。');return;}
 if(el.dataset.mapKey){const f=ui.imports[Number(el.dataset.mapIndex)];if(f){f.mapping[el.dataset.mapKey]=Number(el.value);render();}return;}
 if(el.dataset.mapSource!==undefined){const f=ui.imports[Number(el.dataset.mapSource)];if(f){f.source=el.value;render();}return;}
 if(el.id==='ratio-range'){ratioUpdate(el.value);return;}
 if(el.id==='hours'||el.id==='extra'){hourUpdate(el.id,el.value,true);return;}
 if(el.dataset.tax){const k=el.dataset.tax,v=el.value;apply('更新财税前置判断',()=>state.tax[k]=v,'',{quiet:true});return;}
 if(el.id==='show-personal'){ui.showPersonal=el.checked;render();return;}
 if(el.id==='raw-source'||el.id==='raw-status'){ui[el.id==='raw-source'?'source':'status']=el.value;ui.page=1;$('#raw-table').innerHTML=renderRawTable();return;}
 if(el.dataset.reclassify&&el.value){const id=el.dataset.reclassify,v=el.value;const old=d.rows.find(r=>r.raw_id===id);resetModal();apply(`改判 ${id} → ${statusText(v==='shared'?'operating':v)}`,()=>E.setUsage(state,id,v==='shared'?'operating':v,v==='shared'?'shared':old?.kind==='shared'?'other':undefined),`${id} 已改判，全部结果已重算。`);}
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='proof-text')ui.draft=el.value;
 if(el.id==='ratio-range'){previewDashboard({ratio:Number(el.value)});return;}
 if(el.id==='hours'||el.id==='extra'){previewDashboard({[el.id]:el.value!==''&&(+el.value>100000||+el.value<0)?'':el.value});return;}
 if(el.id==='raw-search'){ui.search=el.value;ui.page=1;$('#raw-table').innerHTML=renderRawTable();}
});
document.addEventListener('toggle',e=>{const id=e.target.dataset.details;if(id){if(e.target.open)ui.openDetails.add(id);else ui.openDetails.delete(id);}},true);
document.addEventListener('dragover',e=>{if(e.target.closest('#dropzone')){e.preventDefault();$('#dropzone').classList.add('dragover');}});
document.addEventListener('dragleave',e=>{if(e.target.id==='dropzone'&&!e.target.contains(e.relatedTarget))e.target.classList.remove('dragover');});
document.addEventListener('drop',e=>{if(e.target.closest('#dropzone')){e.preventDefault();$('#dropzone').classList.remove('dragover');loadFiles(e.dataTransfer.files);}});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(ui.modal)resetModal();else if(ui.mobile){ui.mobile=false;renderSidebar();}else if(ui.menu){ui.menu=false;renderHeader();}}
 if(e.key==='Tab'&&ui.modal){const focusable=[...document.querySelectorAll('#modal-root button:not(:disabled),#modal-root input,#modal-root select')];if(focusable.length){const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
});
save();render();
})();
