'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('./src/engine.js');
const sample = require('./src/sample_data.json');
const cash = E.stateFor(sample, true), model = E.derive(cash);
const full = [
  [model.raw,150,2160000,924400,1235600],
  [model.dedup,134,2160000,849500,1310500],
  [model.noTransfer,132,2060000,749500,1310500],
  [model.person,124,50000,259500,-209500],
  [model.op,8,2010000,490000,1520000],
];
for (const [a,count,positive,negative,net] of full) assert.deepEqual(a,{count,positive,negative,net});
assert.deepEqual(model.sources,{'微信':74,'支付宝':57,'银行':19});
assert.equal(model.groups.length,16);
assert.equal(model.lifeRaw,138);
assert.equal(model.removed,74900);
assert.equal(model.transfers.length,1);
assert.equal(E.matchRefunds(sample)[0].net,30100);
assert.deepEqual([model.project.revenue,model.project.cost,model.project.contribution,model.project.difference,model.project.perHour,model.project.nextPerHour,model.project.reference,model.project.decline],[2000000,450000,1550000,30000,38750,31000,2387500,20]);
let staged=E.stateFor(sample);
assert.equal(E.derive(staged).pendingQueue,2);
staged=E.stateFor(sample,true);staged.ratio=100;
let a=E.derive(staged);
assert.deepEqual([a.op.net,a.project.cost,a.project.contribution,a.project.perHour,a.project.difference],[1520000,480000,1520000,38000,0]);
staged=E.stateFor(sample,true);E.setGroup(staged,model.groups[0].key,false);a=E.derive(staged);
assert.deepEqual([a.dedup.count,a.op.net,a.project.contribution],[135,1490100,1520100]);
E.setConfirm(staged,'R02',false);a=E.derive(staged);
assert.equal(a.blocked,true);assert.equal(a.project.revenue,1200000);
staged=E.stateFor(sample,true);staged.missingBank=true;a=E.derive(staged);
assert.equal(a.raw.count,131);assert.equal(a.groups.length,0);assert.equal(a.transfers.length,0);
assert.equal(staged.raw.length,150);
staged=E.stateFor(sample,true);E.setUsage(staged,'R12','operating');assert.equal(E.derive(staged).op.net,1570000);
const all=[];
for(const file of fs.readdirSync(path.join(__dirname,'sample_csvs'))){
 const parsed=E.parseCsvString(fs.readFileSync(path.join(__dirname,'sample_csvs',file),'utf8'));
 const result=E.parseMapped(parsed,E.inferMapping(parsed.columns),file);
 assert.equal(result.errors.length,0);
 all.push(...result.records);
}
const sort=x=>[...x].sort((a,b)=>a.raw_id.localeCompare(b.raw_id));
assert.deepEqual(sort(all),sort(sample));
assert.equal(E.derive(E.stateFor(all,true)).op.net,1520000);
assert.equal(E.mergeImports(sample,all).duplicated,150);
const malformed=E.parseCsvString('日期,摘要,金额,收支方向\r\n2026-11-02,"食物,饮品",15.05,支出\r\n2026-11-03,坏金额,Err,支出');
const parsed=E.parseMapped(malformed,E.inferMapping(malformed.columns),'微信.csv');
assert.equal(parsed.records[0].summary,'食物,饮品');
assert.equal(parsed.records[0].amount_cents,-1505);
assert.equal(parsed.errors.length,1);
console.log('Engine: all arithmetic invariants and CSV edge cases passed.');
