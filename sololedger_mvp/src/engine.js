/* SoloLedger: deterministic local ledger. All monetary values are signed integer cents. */
const LedgerEngine = (() => {
  'use strict';
  const SOURCES=['微信','支付宝','银行'];
  const QUEUE=['R02','R03','R12','R08'];
  const FIELDS=['raw_id','source','date','summary','direction','amount','amount_cents','currency','payment_method','card_tail','transaction_no','order_ref'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const integer=x=>Number.isSafeInteger(x);
  const fmt=(cents, digits=0)=>new Intl.NumberFormat('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:2}).format(cents/100);
  const money=(cents,digits=0)=>`${cents<0?'−':''}¥${fmt(Math.abs(cents),digits)}`;
  const signed=(cents,digits=0)=>`${cents>0?'+':cents<0?'−':''}¥${fmt(Math.abs(cents),digits)}`;
  const summarize=rows=>rows.reduce((s,r)=>{s.count++; if(r.amount_cents>0)s.positive+=r.amount_cents;else s.negative-=r.amount_cents;s.net+=r.amount_cents;return s;},{count:0,positive:0,negative:0,net:0});
  function normalizeDate(input){
    const text=String(input).trim().replace(/年|\//g,'-').replace(/月/g,'-').replace(/日/g,'');
    const m=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if(!m)return null;
    const [year,month,day,hour,minute,second]=m.slice(1).map(v=>Number(v||0));
    const stamp=new Date(Date.UTC(year,month-1,day,hour,minute,second));
    if(stamp.getUTCFullYear()!==year||stamp.getUTCMonth()!==month-1||stamp.getUTCDate()!==day||
       stamp.getUTCHours()!==hour||stamp.getUTCMinutes()!==minute||stamp.getUTCSeconds()!==second)return null;
    const pad=n=>String(n).padStart(2,'0');
    return {value:year+'-'+pad(month)+'-'+pad(day)+(m[4]!==undefined?' '+pad(hour)+':'+pad(minute)+':'+pad(second):''),stamp:stamp.getTime()};
  }
  const time=r=>normalizeDate(r.date)?.stamp??NaN;
  const isFullSample=rows=>rows.length===150 && ['R01','R02','R03','R04','R05','R06','R07','R08','R09','R10','R11','R12'].every(id=>rows.some(r=>r.raw_id===id)) && summarize(rows).net===1235600;
  const stateFor=(rows, complete=false)=>({schema:2,raw:clone(rows),view:rows.length?'reconcile':'import',mode:'local',merged:{},usage:{},confirmed:isFullSample(rows)?{R02:true,R03:true,R12:complete,R08:complete}:{},ratio:50,hours:40,extra:10,proof:{complete:false,text:''},version:0,tax:{identity:'individual',income:'business',method:'account',period:'quarter'},missingBank:false,history:[],audit:[]});
  function normalizeState(raw){
    if(!raw||raw.schema!==2||!Array.isArray(raw.raw))return null;
    if(raw.raw.some(r=>!r.raw_id||!integer(r.amount_cents)))return null;
    return {...stateFor([]),...raw,raw:clone(raw.raw),tax:{...stateFor([]).tax,...raw.tax},proof:{...stateFor([]).proof,...raw.proof}};
  }
  function duplicateGroups(rows){
    const wx=rows.filter(r=>r.source==='微信'&&r.amount_cents<0&&r.card_tail&&/银行卡|绑卡/.test(r.payment_method+' '+r.summary));
    const bank=rows.filter(r=>r.source==='银行'&&r.amount_cents<0&&r.card_tail&&/微信支付扣款/.test(r.payment_method+' '+r.summary));
    const candidates=(a,bs)=>bs.filter(b=>a.amount_cents===b.amount_cents&&a.card_tail===b.card_tail&&a.currency===b.currency&&Number.isFinite(time(a))&&Number.isFinite(time(b))&&Math.abs(time(a)-time(b))<60000);
    const result=[];
    for(const a of wx){
      const matches=candidates(a,bank);
      if(matches.length!==1)continue;
      const b=matches[0];
      if(candidates(b,wx).length!==1)continue;
      const label=a.order_ref&&a.order_ref===b.order_ref?a.order_ref:`D-${a.raw_id}`;
      result.push({key:`${a.raw_id}|${b.raw_id}`,label,primary:a,secondary:b,amount:-a.amount_cents,life:/日常消费|生活消费/.test(a.summary),delta:Math.abs(time(a)-time(b))/1000});
    }
    return result.sort((a,b)=>a.label==='S01'?-1:b.label==='S01'?1:a.label.localeCompare(b.label));
  }
  function transferPairs(rows){
    const neg=rows.filter(r=>r.amount_cents<0&&r.source==='微信'&&/提现/.test(r.summary));
    const pos=rows.filter(r=>r.amount_cents>0&&r.source==='银行'&&/提现/.test(r.summary));
    const pairs=[];
    for(const a of neg){
      const list=pos.filter(b=>a.amount_cents===-b.amount_cents&&a.card_tail&&a.card_tail===b.card_tail&&a.currency===b.currency&&Math.abs(time(a)-time(b))<=120000);
      if(list.length===1&&!pairs.some(p=>p.in.raw_id===list[0].raw_id))pairs.push({label:a.order_ref&&a.order_ref===list[0].order_ref?a.order_ref:`T-${a.raw_id}`,out:a,in:list[0]});
    }
    return pairs;
  }
  function automatic(r,state){
    const s=r.summary;
    if(/日常消费|生活消费/.test(s))return {usage:'personal',kind:'personal',project:'',reason:'日常消费摘要规则'};
    if(/设计首款/.test(s))return {usage:'operating',kind:'revenue',project:'品牌改版',reason:'首款订单线索'};
    if(/无备注入账/.test(s))return {usage:state.confirmed[r.raw_id]?'operating':'pending',kind:'revenue',project:'品牌改版',reason:'同额尾款需本人确认'};
    if(/转账给画师|外包/.test(s))return {usage:state.confirmed[r.raw_id]?'operating':'pending',kind:'outsource',project:'品牌改版',reason:'外包用途需本人确认'};
    if(/设计素材授权/.test(s))return {usage:'operating',kind:'material',project:'品牌改版',reason:'素材授权'};
    if(/字体授权/.test(s))return {usage:'operating',kind:'font',project:'品牌改版',reason:r.amount_cents>0?'部分退款冲减订单':'项目字体授权'};
    if(/软件工具月费/.test(s))return {usage:'operating',kind:'shared',project:'经营共用',reason:state.confirmed[r.raw_id]?'分摊已确认':'经营共用，分摊比例待确认'};
    if(/项目专用商用授权/.test(s))return {usage:'operating',kind:'license',project:'品牌改版',reason:'独立授权订单'};
    if(/微信转账（对方：陈某）/.test(s))return {usage:state.confirmed[r.raw_id]?'personal':'pending',kind:'personal',project:'',reason:'本人确认亲友往来'};
    return {usage:'pending',kind:r.amount_cents>0?'revenue':'other',project:'品牌改版',reason:'未匹配到明确用途，等待人工判断'};
  }
  function normalizeUsage(base,override,r){
    if(!override)return base;
    if(override.usage==='personal')return {usage:'personal',kind:'personal',project:'',reason:'人工改判'};
    if(override.usage==='pending')return {...base,usage:'pending',reason:'人工撤回或待核'};
    if(override.usage==='operating')return {usage:'operating',kind:override.kind||((base.kind==='personal'||base.kind==='transfer')?(r.amount_cents>0?'revenue':'other'):base.kind),project:override.kind==='shared'?'经营共用':(override.project||'品牌改版'),reason:'人工确认用途'};
    return base;
  }
  function derive(state){
    const activeRaw=state.raw.filter(r=>!state.missingBank||r.source!=='银行');
    const groups=duplicateGroups(activeRaw).map(g=>({...g,merged:state.merged[g.key]!==false}));
    const transfers=transferPairs(activeRaw),pairById=new Map(),transferById=new Map();
    for(const g of groups){pairById.set(g.primary.raw_id,{g,secondary:false});pairById.set(g.secondary.raw_id,{g,secondary:true});}
    for(const t of transfers){transferById.set(t.out.raw_id,t);transferById.set(t.in.raw_id,t);}
    const rows=[],events=[];
    for(const r of activeRaw){
      const m=pairById.get(r.raw_id),tr=transferById.get(r.raw_id);
      const primary=m?m.g.primary:r;
      let base=tr?{usage:'transfer',kind:'transfer',project:'',reason:'提现两端配对'}:automatic(primary,state);
      const key=m&&m.g.merged?m.g.primary.raw_id:r.raw_id;
      if(!tr)base=normalizeUsage(base,Object.hasOwn(state.usage,key)?state.usage[key]:null,r);
      const excluded=Boolean(m&&m.secondary&&m.g.merged);
      const entry={...r,...base,key,group:m?.g.label||tr?.label||'',status:excluded?'duplicate':base.usage,linked:m?.g||null};
      rows.push(entry);
      if(!excluded)events.push(entry);
    }
    const raw=summarize(activeRaw),dedup=summarize(events),noTransfer=summarize(events.filter(e=>e.usage!=='transfer'));
    const operating=events.filter(e=>e.usage==='operating'),personal=events.filter(e=>e.usage==='personal'),pending=events.filter(e=>e.usage==='pending'),transfer=events.filter(e=>e.usage==='transfer');
    const buckets={outsource:0,license:0,font:0,shared:0,material:0,other:0};
    let revenue=0,sharedTotal=0;
    for(const e of operating){
      if(e.kind==='revenue')revenue+=e.amount_cents;
      else if(e.kind==='shared')sharedTotal-=e.amount_cents;
      else{const k=Object.hasOwn(buckets,e.kind)?e.kind:'other';buckets[k]-=e.amount_cents;}
    }
    const ratio=Math.max(0,Math.min(100,Number(state.ratio)||0));
    buckets.shared=Math.round(sharedTotal*ratio/100);
    const cost=Object.values(buckets).reduce((a,b)=>a+b,0),contribution=revenue-cost,op=summarize(operating),person=summarize(personal),pend=summarize(pending),transferStats=summarize(transfer);
    const hours=state.hours===''?null:Number(state.hours), extra=state.extra===''?null:Number(state.extra), newHours=hours>0&&extra!==null&&extra>=0?hours+extra:null;
    const perHour=hours>0?Math.round(contribution/hours):null;
    const nextPerHour=newHours>0?Math.round(contribution/newHours):null;
    const reference=newHours>0&&hours>0?Math.round(cost+contribution*newHours/hours):null;
    const decline=perHour!==null&&perHour!==0&&nextPerHour!==null?Math.round((1-hours/newHours)*1000)/10:null;
    const queue=QUEUE.filter(id=>activeRaw.some(r=>r.raw_id===id)).map(id=>{const row=rows.find(r=>r.raw_id===id);return {row,confirmed:state.confirmed[id]===true,proposal:id==='R02'?'品牌改版尾款':id==='R03'?'品牌改版外包':id==='R12'?'朋友归还借款':'经营共用软件分摊比例'};});
    const pendingQueue=queue.filter(x=>!x.confirmed).length;
    const blocked=activeRaw.some(r=>['R02','R03'].includes(r.raw_id)&&!state.confirmed[r.raw_id])||pending.some(e=>e.kind!=='personal'&&!['R08'].includes(e.raw_id));
    const otherPending=pending.filter(e=>!QUEUE.includes(e.raw_id)).length;
    const sources=Object.fromEntries(SOURCES.map(k=>[k,activeRaw.filter(r=>r.source===k).length]));
    const lifeRaw=activeRaw.filter(r=>/日常消费|生活消费/.test(r.summary)).length;
    return {activeRaw,rows,events,groups,transfers,raw,dedup,noTransfer,operating,personal,pending,transfer,op,person,pend,transferStats,sources,lifeRaw,removed:dedup.net-raw.net,mergedCount:groups.filter(g=>g.merged).length,queue,pendingQueue,otherPending,blocked,provisional:pendingQueue>0||otherPending>0||!sources['银行'],project:{revenue,sharedTotal,ratio,buckets,cost,contribution,unallocated:sharedTotal-buckets.shared,difference:contribution-op.net,hours,newHours,perHour,nextPerHour,reference,decline}};
  }
  function setGroup(state,key,merged){state.merged[key]=merged;}
  function setConfirm(state,id,value){
    state.confirmed[id]=value;
    delete state.usage[id];
  }
  function setUsage(state,id,usage,kind){
    const d=derive(state),entry=d.rows.find(r=>r.raw_id===id);
    if(!entry||entry.usage==='transfer')return false;
    Object.defineProperty(state.usage,entry.key,{value:{usage,kind:kind||undefined,project:kind==='shared'?'经营共用':'品牌改版'},enumerable:true,configurable:true,writable:true});
    if(QUEUE.includes(id))state.confirmed[id]=usage!=='pending';
    return true;
  }
  function matchRefunds(rows){
    return rows.filter(r=>r.amount_cents>0&&/退款/.test(r.summary)&&r.order_ref).flatMap(refund=>rows.filter(r=>r.amount_cents<0&&r.source===refund.source&&r.order_ref===refund.order_ref).map(purchase=>({purchase,refund,net:-purchase.amount_cents-refund.amount_cents})));
  }
  // CSV parser understands quoted commas, escaped quotes, CRLF and multiline text.
  function parseCsvString(text){
    text=String(text).replace(/^\uFEFF/,'');
    const first=text.split(/\r?\n/).find(x=>x.trim())||'';
    const delimiter=first.includes(',')?',':first.includes('\t')?'\t':first.includes(';')?';':',';
    const lines=[];let row=[],cell='',quoted=false,line=1,rowLine=1;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else{cell+=c;if(c==='\n')line++;}}
      else if(c==='"'&&cell==='')quoted=true;
      else if(c===delimiter){row.push(cell);cell='';}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()!==''))lines.push({line:rowLine,cells:row});row=[];cell='';line++;rowLine=line;}
      else cell+=c;
    }
    if(quoted)throw new Error(`第 ${rowLine} 行引号未闭合`);
    row.push(cell);if(row.some(v=>v.trim()!==''))lines.push({line:rowLine,cells:row});
    if(!lines.length)throw new Error('文件为空');
    const columns=lines.shift().cells.map(x=>x.trim());
    if(new Set(columns).size!==columns.length)throw new Error('表头有重复字段');
    return {columns,rows:lines};
  }
  const aliases={raw_id:['raw_id','记录编号','流水编号','id'],source:['source','来源','渠道','平台'],date:['date','日期','时间','交易时间','交易日期','入账时间'],summary:['summary','摘要','描述','交易说明','商品说明','备注','商品'],direction:['direction','收支方向','收/支','收支','交易类型'],amount:['amount','金额','金额(元)','金额（元）','交易金额','收支金额'],amount_cents:['amount_cents','金额分','金额（分）'],currency:['currency','币种'],payment_method:['payment_method','支付方式','付款方式','交易方式'],card_tail:['card_tail','卡尾号','银行卡尾号'],transaction_no:['transaction_no','交易单号','交易号','流水号','订单号'],order_ref:['order_ref','关联订单','关联编号','证据组']};
  function inferMapping(columns){
    const norm=x=>String(x).trim().toLowerCase().replace(/\s+/g,'');
    return Object.fromEntries(Object.entries(aliases).map(([k,a])=>[k,columns.findIndex(c=>a.some(v=>norm(v)===norm(c)))]));
  }
  function normalizeSource(s){s=String(s||'').trim();if(/微信|wechat|weixin/i.test(s))return '微信';if(/支付宝|alipay/i.test(s))return '支付宝';if(/银行|bank/i.test(s))return '银行';return '';}
  function parseAmount(value, direction, inCents){
    let raw=String(value??'').trim().replace(/[¥￥,\s]/g,'').replace(/[−–—]/g,'-');if(/^\(.+\)$/.test(raw))raw='-'+raw.slice(1,-1);
    if(!(inCents?/^[+-]?\d+$/:/^[+-]?\d+(?:\.\d{1,2})?$/).test(raw))throw new Error('金额格式无效');
    const n=Number(raw),abs=inCents?Math.abs(n):Math.round(Math.abs(n)*100);if(!integer(abs)||abs===0||abs>100000000000)throw new Error('金额需为非零有效数值');
    const d=String(direction||'').trim();let sign=d?(/收入|入账|收款|^收$|^in$|credit|^\+$/i.test(d)?1:/支出|出账|付款|^支$|^out$|debit|^\-$/i.test(d)?-1:0):0;
    if(d&&!sign)throw new Error('收支方向无法识别');
    if(!sign)sign=n<0?-1:1;
    if(n<0&&sign>0||raw.startsWith('+')&&sign<0)throw new Error('金额符号与收支方向冲突');
    return abs*sign;
  }
  function parseMapped(parsed,mapping,filename,defaultSource=''){
    const records=[],errors=[];const baseSource=normalizeSource(defaultSource)||normalizeSource(filename);
    for(const item of parsed.rows){
      try{
        if(item.cells.length!==parsed.columns.length)throw new Error('列数与表头不一致');
        const get=k=>mapping[k]>=0?String(item.cells[mapping[k]]??'').trim():'';
        const explicitSource=get('source');const source=explicitSource?normalizeSource(explicitSource):baseSource;if(!source)throw new Error('来源未识别，请手工映射');
        const date=normalizeDate(get('date'));
        if(!date)throw new Error('日期无效');
        if(!date.value.startsWith('2026-11-'))throw new Error('超出当前账套范围（2026 年 11 月）');
        const summary=get('summary');if(!summary)throw new Error('摘要为空');
        const inCents=mapping.amount<0&&mapping.amount_cents>=0;
        if(mapping.amount<0&&!inCents)throw new Error('没有金额字段');
        const cents=parseAmount(get(inCents?'amount_cents':'amount'),get('direction'),inCents);
        if(mapping.amount_cents>=0&&mapping.amount>=0&&get('amount_cents')&&Number(get('amount_cents'))!==cents)throw new Error('金额与分字段不一致');
        const currency=get('currency')||'CNY';if(!['CNY','人民币','RMB','¥','元'].includes(currency))throw new Error('本示例只处理人民币，不混算外币');
        const raw_id=get('raw_id')||`${source}-${get('transaction_no')||filename+'-'+item.line}`;
        records.push({raw_id,source,date:date.value,summary,direction:cents>0?'收入':'支出',amount:(Math.abs(cents)/100).toFixed(2),amount_cents:cents,currency:'CNY',payment_method:get('payment_method'),card_tail:get('card_tail'),transaction_no:get('transaction_no')||raw_id,order_ref:get('order_ref')});
      }catch(e){errors.push({file:filename,line:item.line,error:e.message,raw:item.cells.join(' | ')});}
    }
    return {records,errors};
  }
  function mergeImports(current,incoming){
    const records=[...current],byId=new Map(records.map(r=>[r.raw_id,r])),errors=[];let duplicated=0;
    for(const r of incoming){const before=byId.get(r.raw_id);if(before){if(FIELDS.every(k=>String(before[k])===String(r[k])))duplicated++;else errors.push({file:'导入冲突',line:r.raw_id,error:'相同记录编号但内容不同，未覆盖原始流水',raw:r.summary});}else{records.push(r);byId.set(r.raw_id,r);}}
    return {records,errors,duplicated};
  }
  function csvEscape(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
  function csv(rows){return '\uFEFF'+rows.map(row=>row.map(csvEscape).join(',')).join('\r\n')+'\r\n';}
  return {SOURCES,QUEUE,FIELDS,clone,fmt,money,signed,summarize,stateFor,normalizeState,derive,duplicateGroups,transferPairs,matchRefunds,setGroup,setConfirm,setUsage,parseCsvString,inferMapping,normalizeSource,parseMapped,mergeImports,csv,isFullSample};
})();
if(typeof module!=='undefined')module.exports=LedgerEngine;
