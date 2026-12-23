import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, cents, balance, receipts, paymentStatus, currentApproval, previewImport, parseCSV, toCSV } from './domain.mjs';
import { seededWorkspace } from './seed.mjs';
const owner='Customer approver',coordinator='Billing coordinator';
const at='2026-12-01T12:00:00.000Z';
function ready(){let state=seededWorkspace();return apply(state,'package.request',{id:'b1'},coordinator,at);}
test('money uses exact cents and rejects ambiguous input',()=>{
 assert.equal(cents('24000.10'),2400010);assert.equal(cents('0.01'),1);
 for(const bad of ['1.001','-1','1e4','24,000','NaN','Infinity'])assert.throws(()=>cents(bad));
});
test('customer approval is revision-bound and does not imply submission or receipt',()=>{
 let state=ready();assert.throws(()=>apply(state,'package.approve',{id:'b1'},coordinator,at),/Customer approver/);
 state=apply(state,'package.approve',{id:'b1'},owner,at);let b=state.items[0];
 assert.ok(currentApproval(b));assert.equal(b.workflow,'Ready to submit');assert.equal(b.submissions.length,0);assert.equal(receipts(b),0);
 const next=apply(state,'package.edit',{id:'b1',recipient:'Different portal',subject:'Changed',body:'New details'},coordinator,at);
 assert.equal(currentApproval(next.items[0]),false);assert.equal(next.items[0].approval,null);assert.equal(next.items[0].version,2);
 assert.equal(state.items[0].version,1,'previous state is unchanged');
 assert.throws(()=>apply(next,'submission.add',{id:'b1'},owner,at),/approval/);
});
test('package sources invalidate approval; outcome records preserve the approved package',()=>{
 let s=apply(ready(),'package.approve',{id:'b1'},owner,at);
 s=apply(s,'source.add',{id:'b1',name:'Portal confirmation',content:'Fictional customer record',purpose:'Outcome confirmation'},coordinator,at);
 assert.ok(currentApproval(s.items[0]));assert.equal(s.items[0].version,1);
 s=apply(s,'source.add',{id:'b1',name:'New attachment',content:'Corrected source',purpose:'Package evidence'},coordinator,at);
 assert.equal(currentApproval(s.items[0]),false);assert.equal(s.items[0].version,2);
});
test('submission requires current approval, confirmation fields, source, and customer perspective',()=>{
 let s=ready();assert.throws(()=>apply(s,'submission.add',{id:'b1'},owner,at),/approval/);
 s=apply(s,'package.approve',{id:'b1'},owner,at);
 const p={id:'b1',date:'2026-12-01',channel:'Existing portal',reference:'CONF-DEMO',sourceId:'s1'};
 assert.throws(()=>apply(s,'submission.add',p,coordinator,at));
 assert.throws(()=>apply(s,'submission.add',{...p,reference:''},owner,at));
 s=apply(s,'submission.add',p,owner,at);
 assert.equal(s.items[0].workflow,'Submitted');assert.equal(s.items[0].submissions.length,1);
 assert.equal(receipts(s.items[0]),0);assert.throws(()=>apply(s,'submission.add',p,owner,at),/already recorded/);
});
test('receipt allocation preserves partial balance and blocks overpayment',()=>{
 let s=seededWorkspace();const p={id:'b1',amount:'10000.00',date:'2026-12-01',reference:'SAMPLE-R1',sourceId:'s1'};
 assert.throws(()=>apply(s,'receipt.add',p,coordinator,at));
 s=apply(s,'receipt.add',p,owner,at);assert.equal(balance(s.items[0]),1400000);assert.equal(paymentStatus(s.items[0]),'Partially paid');
 assert.equal(s.items[0].retainageCents,240000,'retainage is a component, not added again');
 assert.throws(()=>apply(s,'receipt.add',{...p,amount:'14000.01'},owner,at),/cannot exceed/);
 assert.throws(()=>apply(s,'receipt.add',p,owner,at),/already recorded/);
 s=apply(s,'receipt.add',{...p,amount:'14000.00',reference:'SAMPLE-R2'},owner,at);assert.equal(balance(s.items[0]),0);assert.equal(paymentStatus(s.items[0]),'Paid');
});
test('issue resolution needs a supporting source and never marks payment received',()=>{
 const s=seededWorkspace(),i=s.issues[0],p={id:i.id,owner:i.owner,due:'2026-12-01',nextAction:'Closed with source',status:'Resolved',resolution:'Customer supplied missing record',sourceId:'s1'};
 assert.throws(()=>apply(s,'issue.update',{...p,sourceId:'not-a-source'},coordinator,at));
 const next=apply(s,'issue.update',p,coordinator,at);assert.equal(next.issues[0].status,'Resolved');assert.equal(balance(next.items[0]),2400000);assert.equal(receipts(next.items[0]),0);
});
test('CSV preview catches duplicates, invalid dates, bad money and unknown jobs',()=>{
 const s=seededWorkspace(),period=s.items[0].period;
 const csv=`project_code,reference,period_ending,billed_amount,retainage\nCED-104,APP-104-10,${period},24000,2400\nCED-104,NEW,2026-12-01,1200.25,60\nCED-104,NEW,2026-12-01,1200.25,60\nMISSING,NEW2,2026-12-01,20,0\nCED-104,NEW3,2026-02-30,20,0\nCED-104,NEW4,2026-12-01,10,20`;
 assert.deepEqual(previewImport(csv,s).map(r=>r.status),['Duplicate','Ready','Duplicate','Needs correction','Needs correction','Needs correction']);
 assert.equal(s.items.length,3,'preview never mutates state');
 assert.deepEqual(parseCSV('a,b\r\n"hello, world","two ""quotes"""'),[['a','b'],['hello, world','two "quotes"']]);
 assert.throws(()=>parseCSV('a,b\n"unclosed'));
});
test('CSV export escapes formulas and embedded quotes',()=>{
 assert.equal(toCSV([['=1+1','a"b','normal']]),'"\'=1+1","a""b","normal"');
});
