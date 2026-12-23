export function seed() {
  const now = new Date();
  const day = offset => { const d = new Date(now); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const item = (id, projectId, ref, amount, retainage, workflow, sourceIds) => ({id,projectId,ref,period:day(-30),cents:amount,retainageCents:retainage,version:1,workflow,sourceIds,packageSourceIds:[...sourceIds],draft:{recipient:'GC billing desk · existing customer portal',subject:`${ref} · corrected package for review`,body:'Please review the billing package and linked supporting records. Confirm the figures and exact revision before your team submits through its existing channel.'},approval:null,submissions:[],payments:[]});
  return {
    schema:1, company:'Blue Heron Mechanical',
    projects:[{id:'p1',name:'Cedar Medical Fit-Out',code:'CED-104',gc:'Cedar Ridge Construction',cutoff:day(4),status:'Active'},{id:'p2',name:'Riverbend Offices',code:'RIV-208',gc:'Potomac Build Group',cutoff:day(9),status:'Active'},{id:'p3',name:'Oak Street Retail',code:'OAK-312',gc:'District Commercial',cutoff:day(14),status:'Closeout'}],
    items:[item('b1','p1','APP-104-10',2400000,240000,'Preparing',['s1']),item('b2','p2','APP-208-06',3800000,190000,'Needs customer review',['s2','s3']),item('b3','p3','APP-312-09',1800000,180000,'Submitted',['s4'])],
    issues:[{id:'i1',itemId:'b1',title:'Missing stored-material backup',category:'Missing backup',status:'Needs action',owner:'Jamie Morgan',due:day(0),nextAction:'Link the stored-material supporting document, then prepare the corrected package.',sourceId:'s1',resolution:''},{id:'i2',itemId:'b2',title:'Corrected package needs customer review',category:'Customer approval',status:'Needs action',owner:'Alex Chen',due:day(1),nextAction:'Review revision 1 against the approved change-order reference.',sourceId:'s2',resolution:''},{id:'i3',itemId:'b3',title:'Confirm retainage release checklist',category:'Retainage',status:'Waiting',owner:'Jamie Morgan',due:day(7),nextAction:'Check with the customer for the documented release trigger. No legal due date has been inferred.',sourceId:'s4',resolution:''}],
    sources:[
      {id:'s1',itemId:'b1',projectId:'p1',name:'GC return notice · missing backup',kind:'Sample note',content:'FICTIONAL SAMPLE\nApplication APP-104-10 was returned with the comment: Please attach the stored-material backup before resubmitting.\nSource context: illustrative GC response supplied for the demo.',dataUrl:'',createdAt:now.toISOString()},
      {id:'s2',itemId:'b2',projectId:'p2',name:'Customer change-order confirmation',kind:'Sample note',content:'FICTIONAL SAMPLE\nCustomer confirmed CO-17 is included in the current billing package. This record supports package review; it does not establish GC approval or payment.',dataUrl:'',createdAt:now.toISOString()},
      {id:'s3',itemId:'b2',projectId:'p2',name:'Corrected package checklist · revision 1',kind:'Sample note',content:'FICTIONAL SAMPLE\nReference: APP-208-06\nBilled amount: $38,000.00\nRetainage included: $1,900.00\nChange-order reference: CO-17\nCustomer review required before submission.',dataUrl:'',createdAt:now.toISOString()},
      {id:'s4',itemId:'b3',projectId:'p3',name:'Customer submission and receipt confirmation',kind:'Sample note',content:'FICTIONAL SAMPLE\nCustomer recorded the existing portal submission for APP-312-09. A separate customer-confirmed receipt of $10,000 was recorded against this $18,000 application. Outstanding billed balance is $8,000, including $1,800 identified retainage. Release terms remain unconfirmed.',dataUrl:'',createdAt:now.toISOString()}
    ],
    events:[{id:'seed',at:now.toISOString(),actor:'Demo setup',action:'demo.loaded',entityId:'demo',detail:'Loaded fictional company, projects, billing items and source notes. No real customers, submissions or receipts are represented.'}],
    startedAt:now.toISOString()
  };
}
export function seededWorkspace() {
  const state=seed(), item=state.items[2];
  item.payments.push({id:'sample-receipt',cents:1000000,date:new Date().toISOString().slice(0,10),reference:'SAMPLE-RECEIPT-001',sourceId:'s4',recordedAt:new Date().toISOString()});
  item.submissions.push({id:'sample-submission',version:1,date:new Date().toISOString().slice(0,10),channel:'Customer portal (sample)',reference:'SAMPLE-SUB-312',sourceId:'s4',recordedAt:new Date().toISOString()});
  return state;
}
