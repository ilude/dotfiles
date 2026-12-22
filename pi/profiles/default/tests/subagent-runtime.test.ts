import { afterEach, describe, expect, it, vi } from "vitest";
import { dirname, join } from "node:path";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { SubagentRuntime, getSubagentRuntime, resetSubagentRuntime, retireSubagentRuntime, type Delivery } from "../lib/subagents/runtime.ts";
import { VisibleChild } from "../lib/subagents/visible.ts";
import { RpcChild } from "../lib/subagents/rpc.ts";
import type { AgentDefinition } from "../lib/subagents/definitions.ts";
const here=dirname(fileURLToPath(import.meta.url));
const oldBin=process.env.PI_SUBAGENT_BIN,oldArgs=process.env.PI_SUBAGENT_BIN_ARGS;
const owners:SubagentRuntime[]=[];
afterEach(async()=>{await Promise.all(owners.splice(0).map(owner=>owner.shutdown("quit")));for(const [key,value] of [["PI_SUBAGENT_BIN",oldBin],["PI_SUBAGENT_BIN_ARGS",oldArgs]]){if(value===undefined)delete process.env[key!];else process.env[key!]=value}});
function fixture(){process.env.PI_SUBAGENT_BIN=process.execPath;process.env.PI_SUBAGENT_BIN_ARGS=JSON.stringify([join(here,"fixtures/fake-subagent-rpc.mjs")]);const runtime=new SubagentRuntime();owners.push(runtime);return runtime}
const definition:AgentDefinition={name:"probe",description:"probe",tools:[],delegates:[],skills:[],prompt:"probe",source:"profile",filePath:"probe.md"};
const input={definition,instructions:"first",cwd:here,model:"openai-codex/test",effort:"low" as const,skills:[],origin:"origin-a",retained:false,surface:"headless" as const};
function syntheticChild(runtime:SubagentRuntime,surface:"headless"|"visible"){
 const role={...definition,name:surface==="visible"?"visible-coordinator":"headless-coordinator",tools:["subagent_parent","subagent_control"]};
 const spec={...input,definition:role,surface,retained:true,displayName:`${surface}-coordinator`,prompt:role.prompt};
 const child=surface==="visible"
  ?new VisibleChild(spec,join(here,"../extensions/subagent-child.ts"),join(here,".."))
  :new RpcChild(spec,join(here,"../extensions/subagent-child.ts"),join(here,".."));
 child.record.status="running";child.record.processState="running";
 if(child instanceof VisibleChild)(child as any).appReady=true;
 (runtime as any).children.set(child.record.id,child);
 (runtime as any).contexts.set(child.record.id,{input:spec,profile:join(here,".."),extension:join(here,"../extensions/subagent-child.ts"),catalog:new Map([[role.name,role]])});
 child.onParentEvent=consumer=>(runtime as any).wakeParentEvents(child.record.id,consumer);
 const identity={child:child.record.id,origin:input.origin,run:"synthetic-run"};
 const dispatch=(message:any,signal=new AbortController().signal)=>(runtime as any).dispatch(identity,message,signal);
 return{child,identity,dispatch};
}

describe("process-local descendant ownership",()=>{
 it("serializes only launch fields, excluding large parent-only dependencies",async()=>{
  const runtime=fixture();
  const previousHerdr=process.env.HERDR_ENV;
  process.env.HERDR_ENV="1";
  let bootstrap:unknown;
  const start=vi.spyOn(VisibleChild.prototype,"start").mockImplementation(async function(this:VisibleChild){
   bootstrap=this.parentMessage({type:"bootstrap"});
   this.record.status="settled";
   this.record.processState="exited";
   return this.snapshot();
  });
  try{
   // An additional enumerable runtime field reproduces the same object-spread
   // failure without manufacturing a native ModelRegistry instance.
   const launchInput={...input,surface:"visible" as const,catalog:new Map([[definition.name,definition]]),progress:vi.fn(),runtimeDependency:"x".repeat(300_000)};
   await runtime.launch(launchInput,join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
   const frame=JSON.stringify({ok:true,result:bootstrap});
   expect(Buffer.byteLength(frame)).toBeLessThan(256*1024);
   expect(bootstrap).toEqual({profile:join(here,".."),spec:{
    definition,instructions:input.instructions,cwd:here,model:input.model,
    effort:input.effort,skills:[],origin:input.origin,retained:false,
    parentId:undefined,surface:"visible",displayName:expect.any(String),prompt:definition.prompt,
   }});
   expect(frame).not.toContain("runtimeDependency");
   expect(frame).not.toContain('"catalog"');
   expect(frame).not.toContain('"progress"');
  }finally{
   start.mockRestore();
   if(previousHerdr===undefined)delete process.env.HERDR_ENV;else process.env.HERDR_ENV=previousHerdr;
  }
 });
 it("reuses released names while keeping historical name aliases disabled",async()=>{
  const runtime=fixture();
  const first=await runtime.launch({...input,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  const second=await runtime.launch({...input,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  expect(first.displayName).toBeTruthy();expect(second.displayName).toBeTruthy();
  expect(first.displayName).not.toBe(second.displayName);
  expect(runtime.get(first.displayName!.toUpperCase(),input.origin).record.id).toBe(first.id);
  expect(()=>runtime.get(first.displayName!,"different-origin")).toThrow(/Unknown/);
  await runtime.get(first.id).cancel();
  const stale=runtime.get(first.id).snapshot();
  expect(()=>runtime.get(first.displayName!,input.origin)).toThrow(/Unknown/);
  const third=await runtime.launch({...input,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  expect(third.displayName).toBe(first.displayName);
  (runtime as any).reconcileCleanup(stale);
  expect(runtime.get(first.displayName!,input.origin).record.id).toBe(third.id);
  expect(()=>runtime.get(first.id)).not.toThrow();
  await runtime.get(second.id).cancel();await runtime.get(third.id).cancel();
 });
 it("ignores stale retention and releases closed names after completion or cancel",async()=>{
  const runtime=fixture();
  const retained=await runtime.launch({...input,retained:true,instructions:"[reject]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(runtime.get(retained.id).record.phase).toBe("settled"),{timeout:7000});
  const name=retained.displayName!;
  expect(runtime.get(retained.id).record.retained).toBe(false);
  expect(()=>runtime.get(name,input.origin)).toThrow(/Unknown/);
  const replacement=await runtime.launch(input,join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  expect(replacement.displayName).toBe(name);
  await runtime.get(replacement.id).cancel();
  const cancellable=await runtime.launch({...input,retained:true,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(runtime.get(cancellable.id).record.processState).toBe("running"),{timeout:7000});
  const cancelledName=cancellable.displayName!;
  await runtime.get(cancellable.id).cancel();
  expect(()=>runtime.get(cancelledName,input.origin)).toThrow(/Unknown/);
 });
 it("routes leaf failure to its coordinator and keeps that process alive until it consumes the outcome",async()=>{
  const runtime=fixture(),delivered:Delivery[]=[],scratch=mkdtempSync(join(tmpdir(),"coordinator-outcomes-"));
  runtime.bind(input.origin,{deliver:r=>{delivered.push(r);return true}});
  try{
   const coordinator={...definition,name:"coordinator",tools:["subagent","subagent_control"],delegates:["probe"]};
   const parent=await runtime.launch({...input,definition:coordinator,instructions:`WAIT_FILE:${join(scratch,"release")}`},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
   await vi.waitFor(()=>expect(runtime.get(parent.id).record.sessionId).toEqual(expect.any(String)));
   const leaf=await runtime.launch({...input,parentId:parent.id,instructions:"[reject]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
   await vi.waitFor(()=>expect(runtime.get(leaf.id).record.phase).toBe("settled"),{timeout:7000});
   writeFileSync(join(scratch,"release"),"ready");
   await vi.waitFor(()=>expect(runtime.get(parent.id).record.phase).toBe("waiting-children"));
   expect(runtime.get(parent.id).record.processState).toBe("running");expect(delivered).toEqual([]);
   // Exercise the authenticated dispatch's ownership/routing after the separately
   // tested transport identity check. Do not mock the runtime or native RPC child.
   const dispatch=(identity:any,message:any)=>(runtime as any).dispatch(identity,message,new AbortController().signal);
   const identity={child:parent.id,origin:input.origin,run:"fixture"};
   const response=await dispatch(identity,{type:"parent-events",payload:{consumer:"headless-app"}});
   expect(response.delivery).toMatchObject({id:leaf.id,outcome:"failed"});
   await expect(dispatch(identity,{type:"control",payload:{action:"inspect",id:runtime.get(leaf.id).record.displayName!.toUpperCase()}})).rejects.toThrow(/direct children/);
   expect(await dispatch(identity,{type:"control",payload:{action:"inspect",id:leaf.id}})).toMatchObject({id:leaf.id});
   await expect(dispatch({...identity,child:leaf.id},{type:"outcome-ack",payload:response.delivery.deliveryId})).rejects.toThrow(/ownership/);
   await dispatch(identity,{type:"outcome-ack",payload:response.delivery.deliveryId});
   await dispatch(identity,{type:"outcome-ack",payload:response.delivery.deliveryId});
   expect((runtime as any).pending.has(response.delivery.deliveryId)).toBe(false);
   await runtime.get(parent.id).command("prompt",{message:"follow-up"});
   await vi.waitFor(()=>expect(delivered).toHaveLength(1),{timeout:7000});
   expect(delivered[0]).toMatchObject({id:parent.id,outcome:"complete",result:"second answer",processState:"exited"});
  }finally{rmSync(scratch,{recursive:true,force:true})}
 });
 it("keeps unread descendant outcomes across direct input and consumes only the represented exchange",async()=>{
  const runtime=fixture();
  const coordinator={...definition,name:"coordinator",tools:["subagent_control"],delegates:[]};
  const parent=new VisibleChild({...input,definition:coordinator,retained:true,surface:"visible",displayName:"visible-coordinator",prompt:"probe"} as any,join(here,"../extensions/subagent-child.ts"),join(here,".."));
  const leaf=new VisibleChild({...input,retained:true,surface:"visible",displayName:"visible-leaf",prompt:"probe"} as any,join(here,"../extensions/subagent-child.ts"),join(here,".."));
  parent.record.status="settled";
  leaf.record.status="settled";leaf.record.parentId=parent.record.id;leaf.record.outcome="complete";leaf.record.result="follow-up result";leaf.record.exchangeKind="follow-up";
  const originalExchange=leaf.record.exchangeId!;
  const followUpExchange="follow-up-exchange";
  leaf.record.exchangeId=followUpExchange;
  leaf.record.originalAssignment=Object.freeze({exchangeId:originalExchange,assignment:"original assignment",outcome:"complete",result:"original result",startedAt:leaf.record.createdAt,finishedAt:leaf.record.updatedAt});
  (runtime as any).children.set(parent.record.id,parent);(runtime as any).children.set(leaf.record.id,leaf);
  (runtime as any).contexts.set(parent.record.id,{input:{...input,definition:coordinator,retained:true,surface:"visible"},profile:join(here,".."),extension:join(here,"../extensions/subagent-child.ts"),catalog:new Map([[coordinator.name,coordinator],[definition.name,definition]])});
  const original={...leaf.snapshot(),parentId:parent.record.id,exchangeId:originalExchange,exchangeKind:"original" as const,id:leaf.record.id,deliveryId:"original-outcome"};
  const followUp={...leaf.snapshot(),parentId:parent.record.id,exchangeId:followUpExchange,exchangeKind:"follow-up" as const,id:leaf.record.id,deliveryId:"follow-up-outcome"};
  (runtime as any).pending.set(original.deliveryId,original);(runtime as any).pending.set(followUp.deliveryId,followUp);
  const dispatch=(message:any)=>(runtime as any).dispatch({child:parent.record.id,origin:input.origin,run:"fixture"},message,new AbortController().signal);

  await dispatch({type:"operator-input",payload:{text:"new operator turn"}});
  expect(parent.snapshot()).toMatchObject({status:"running",assignment:"new operator turn",outcome:undefined,result:undefined});
  const batch=await dispatch({type:"parent-events",payload:{consumer:"visible-app"}});
  expect(batch.delivery).toMatchObject({deliveryId:original.deliveryId,exchangeId:originalExchange});
  batch.delivery.originalAssignment.result="mutated delivery copy";
  expect((runtime as any).pending.get(original.deliveryId).originalAssignment.result).toBe("original result");
  expect((runtime as any).pending.has(original.deliveryId)).toBe(true);
  expect((runtime as any).pending.has(followUp.deliveryId)).toBe(true);

  const inspected=await dispatch({type:"control",payload:{action:"inspect",id:leaf.record.id,consume:true}});
  expect(inspected).toMatchObject({exchangeId:followUpExchange,originalAssignment:{result:"original result"}});
  expect((runtime as any).pending.has(original.deliveryId)).toBe(true);
  expect((runtime as any).pending.has(followUp.deliveryId)).toBe(false);
  await dispatch({type:"outcome-ack",payload:original.deliveryId});
  expect((runtime as any).pending.has(original.deliveryId)).toBe(false);
 });
 it("allows a permitted leaf in a sibling directory while preserving origin and delegate checks",async()=>{
  const runtime=fixture(),scratch=mkdtempSync(join(tmpdir(),"subagent-sibling-"));
  try{
   const coordinator={...definition,name:"coordinator",tools:["subagent"],delegates:["probe"]};
   const parent=await runtime.launch({...input,definition:coordinator,instructions:"[hold]",catalog:new Map([["coordinator",coordinator],["probe",definition]])},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
   await vi.waitFor(()=>expect(runtime.get(parent.id).record.sessionId).toEqual(expect.any(String)));
   const leaf=await runtime.launch({...input,cwd:scratch,parentId:parent.id,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
   expect(leaf.cwd).toBe(scratch);
   await expect(runtime.launch({...input,cwd:scratch,parentId:parent.id,origin:"other-origin",instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true)).rejects.toThrow(/change origin/);
   await expect(runtime.launch({...input,cwd:scratch,parentId:parent.id,definition:{...definition,name:"other"},instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true)).rejects.toThrow(/Delegation is outside frozen authority/);
   await runtime.get(leaf.id).cancel();await runtime.get(parent.id).cancel();
  }finally{rmSync(scratch,{recursive:true,force:true})}
 });
 it("marks a coordinator's foreground leaf wait as attached",async()=>{
  const runtime=fixture();
  const coordinator={...definition,name:"coordinator",tools:["subagent","subagent_control"],delegates:["probe"]};
  const parent=await runtime.launch({...input,definition:coordinator,instructions:"[hold]",catalog:new Map([["coordinator",coordinator],["probe",definition]])},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(runtime.get(parent.id).record).toMatchObject({sessionId:expect.any(String),sessionFile:expect.any(String)}));
  const response=await (runtime as any).dispatch({child:parent.id,origin:input.origin,run:"fixture"},{type:"delegate",payload:{agent:"probe",instructions:"[hold]",model:"openai-codex/test",effort:"low",background:false}});
  expect(response.waitState).toBe("attached");
  const leaf=runtime.list(input.origin).find(record=>record.parentId===parent.id)!;
   expect(await (runtime as any).dispatch({child:parent.id,origin:input.origin,run:"fixture"},{type:"control",payload:{action:"inspect",id:leaf.displayName!.toUpperCase()}})).toMatchObject({id:leaf.id});
  await runtime.get(leaf.id).cancel();
 });
 it("routes a coordinator leaf's user-only approval to the originating user, never factual answering",async()=>{
  const runtime=fixture(),delivered:Delivery[]=[];
  runtime.bind(input.origin,{deliver:r=>{delivered.push(r);return true}});
  const parent=await runtime.launch({...input,definition:{...definition,name:"coordinator",tools:["subagent"],delegates:["probe"]},instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(runtime.get(parent.id).record.sessionId).toEqual(expect.any(String)));
  const leaf=await runtime.launch({...input,parentId:parent.id,instructions:"[approval]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(delivered).toHaveLength(1));
  expect(delivered[0]).toMatchObject({id:leaf.id,phase:"waiting-user",parentId:undefined});
  await expect(runtime.get(leaf.id).answer("yes")).rejects.toThrow(/user approvals/);
 });
 it("delivers an attached parent question immediately and queues its resolution",async()=>{
  const runtime=fixture(),delivered:Delivery[]=[];
  const questionInput={...input,definition:{...input.definition,tools:["subagent_parent"]}};
  runtime.bind(input.origin,{deliver:record=>{delivered.push(record);return true}});
  const controller=new AbortController(),secondController=new AbortController();
  const launching=runtime.launch({...questionInput,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),false,controller.signal);
  const secondLaunching=runtime.launch({...questionInput,instructions:"[hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),false,secondController.signal);
  const child=await vi.waitFor(()=>{
   const records=runtime.list(input.origin).filter(record=>record.status==="running");
   if(records.length<2)throw new Error("children not started");
   return records[0];
  });
  const dispatch=(message:any)=>(runtime as any).dispatch({child:child.id,origin:input.origin,run:"fixture"},message);
  const request=await dispatch({type:"question",payload:{message:"Need parent input",protocol:"question-answer"}});
  await expect(launching).resolves.toMatchObject({status:"waiting",requestId:request.id});
  expect(delivered).toHaveLength(1);expect(delivered[0]).toMatchObject({deliveryKind:"question",requestId:request.id,result:"Need parent input"});
  runtime.acknowledge(input.origin,delivered[0].deliveryId);
  await runtime.get(child.id).answer("input supplied",request.id);
  await vi.waitFor(()=>expect(delivered.some(record=>record.deliveryKind==="question-resolution")).toBe(true));
  expect(delivered.find(record=>record.deliveryKind==="question-resolution")).toMatchObject({questionResolution:{requestId:request.id,outcome:"answered"}});
  controller.abort();await runtime.get(child.id).cancel();
  secondController.abort();await secondLaunching;await runtime.get(runtime.list(input.origin).find(record=>record.id!==child.id&&record.status!=="settled")!.id).cancel();
 });

 it("keeps concurrent activity UI-only and queues failures while the parent is busy",async()=>{
  const runtime=fixture(),delivered:Delivery[]=[],views:any[]=[];let idle=false;
  runtime.bind(input.origin,{deliver:r=>{if(!idle)return false;delivered.push(r);return true},status:records=>views.push(records)});
  const a=await runtime.launch({...input,instructions:"[activity] [hold]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  const b=await runtime.launch({...input,instructions:"[reject]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>{expect(runtime.get(a.id).record.phase).toBe("tool");expect(runtime.get(b.id).record.phase).toBe("settled")},{timeout:7000});
  expect(delivered).toEqual([]);expect(views.some(rs=>rs.some((r:any)=>r.toolName==="bash"))).toBe(true);
  idle=true;runtime.flush(input.origin);expect(delivered).toHaveLength(1);expect(delivered[0].error).toContain("preflight rejected");
  runtime.acknowledge(input.origin,delivered[0].deliveryId);
  const abort=new AbortController(),waiting=runtime.wait(a.id,input.origin,abort.signal);abort.abort();
  expect(await waiting).toMatchObject({id:a.id,status:"running",notice:expect.stringContaining("continues")});
  expect(runtime.get(a.id).record.result).toBeUndefined();
  await runtime.get(a.id).cancel();expect(delivered).toHaveLength(2);expect(delivered[1].outcome).toBe("cancelled");
  runtime.flush(input.origin);expect(delivered).toHaveLength(2);
 });
 it("retains an inactive origin's result and consumes only its acknowledgement",async()=>{
  const runtime=fixture(),other:Delivery[]=[],origin:Delivery[]=[];
  runtime.bind("origin-b",{deliver:record=>{other.push(record);return true}});
  const launched=await runtime.launch(input,join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  await vi.waitFor(()=>expect(runtime.get(launched.id).snapshot().status).toBe("settled"));
  expect(other).toEqual([]);
  const binding={deliver:(record:Delivery)=>{origin.push(record);return true}};
  runtime.bind("origin-a",binding);
  await vi.waitFor(()=>expect(origin).toHaveLength(1),{timeout:7000});
  runtime.unbind("origin-a",binding);
  runtime.bind("origin-a",binding);
  expect(origin).toHaveLength(1);
  runtime.acknowledge("origin-b",origin[0].deliveryId);
  runtime.acknowledge("origin-a",origin[0].deliveryId);
  runtime.flush("origin-a");
  expect(origin).toHaveLength(1);
  expect(()=>runtime.get(launched.id,"origin-b")).toThrow(/Unknown/);
 });
 it("detaches an aborted foreground wait without cancelling its child",async()=>{
  const runtime=fixture(),delivered:Delivery[]=[];
  runtime.bind("origin-a",{deliver:record=>{delivered.push(record);return true}});
  const controller=new AbortController();controller.abort();
  const launched=await runtime.launch(input,join(here,".."),join(here,"../extensions/subagent-child.ts"),false,controller.signal);
  expect(launched.status).toBe("running");
  await vi.waitFor(()=>expect(delivered).toHaveLength(1),{timeout:7000});
  expect(delivered[0].outcome).toBe("complete");
 });
 it("does not silently substitute headless hosting for visible",async()=>{
  const runtime=fixture();
  const previous=process.env.HERDR_ENV;process.env.HERDR_ENV="0";
  try{await expect(runtime.launch({...input,surface:"visible"},here,here,true)).rejects.toThrow(/no headless substitution/)}finally{process.env.HERDR_ENV=previous}
  expect(runtime.list()).toEqual([]);
 });
 it("reloads a settled owner with only names and undelivered outcomes",async()=>{
  process.env.PI_SUBAGENT_BIN=process.execPath;
  process.env.PI_SUBAGENT_BIN_ARGS=JSON.stringify([join(here,"fixtures/fake-subagent-rpc.mjs")]);
  await resetSubagentRuntime();
  const runtime=getSubagentRuntime();
  runtime.bind(input.origin,{deliver:()=>false});
  const first=await runtime.launch({...input,instructions:"[reject]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  let exitedCleanupActive:boolean|undefined;
  const unsubscribe=runtime.subscribe(first.id,input.origin,record=>{
   if(record.processState==="exited"&&record.phase==="cleanup")exitedCleanupActive=runtime.hasActiveResources();
  });
  await vi.waitFor(()=>expect(runtime.get(first.id).record).toMatchObject({status:"settled",processState:"exited",phase:"settled"}),{timeout:7000});
  unsubscribe();
  expect(exitedCleanupActive).toBe(true);
  expect(runtime.hasActiveResources()).toBe(false);
  const firstName=first.displayName;
  await retireSubagentRuntime();
  const replacement=getSubagentRuntime();
  expect(replacement.ownerId).not.toBe(runtime.ownerId);
  expect(replacement.list(input.origin).some(record=>record.id===first.id&&record.outcome==="failed")).toBe(true);
  const carried:Delivery[]=[];
  replacement.bind(input.origin,{deliver:record=>{carried.push(record);return true}});
  expect(carried).toHaveLength(1);
  expect(carried[0]).toMatchObject({id:first.id,outcome:"failed",phase:"settled",processState:"exited"});
  replacement.acknowledge(input.origin,carried[0].deliveryId);
  replacement.flush(input.origin);expect(carried).toHaveLength(1);
  const second=await replacement.launch({...input,instructions:"[reject]"},join(here,".."),join(here,"../extensions/subagent-child.ts"),true);
  expect(second.displayName).toBe(firstName);
  await vi.waitFor(()=>expect(replacement.get(second.id).record.phase).toBe("settled"),{timeout:7000});
  await resetSubagentRuntime();
 });
});

describe("parent-driven event channels",()=>{
 it("wakes an idle headless app once for a nested outcome and does not replay after acknowledgement",async()=>{
  const runtime=fixture(),{child,dispatch}=syntheticChild(runtime,"headless");
  const controller=new AbortController();
  const waiting=dispatch({type:"parent-events",payload:{consumer:"headless-app"}},controller.signal);
  await vi.waitFor(()=>expect((runtime as any).eventWaiters.size).toBe(1));
  await expect(dispatch({type:"parent-events",payload:{consumer:"headless-app"}})).rejects.toThrow(/active request/);
  const descendant=new RpcChild({...input,parentId:child.record.id},join(here,"../extensions/subagent-child.ts"),join(here,".."));
  Object.assign(descendant.record,{status:"settled",outcome:"failed",result:"nested failure",phase:"settled",processState:"exited"});
  (runtime as any).deliver(descendant.record);
  const batch=await waiting;
  expect(batch).toMatchObject({consumer:"headless-app",delivery:{id:descendant.record.id,outcome:"failed",result:"nested failure"}});
  const deliveryId=(batch as any).delivery.deliveryId;
  await dispatch({type:"outcome-ack",payload:deliveryId});
  await dispatch({type:"outcome-ack",payload:deliveryId});
  const nextController=new AbortController();
  const next=dispatch({type:"parent-events",payload:{consumer:"headless-app"}},nextController.signal);
  await vi.waitFor(()=>expect((runtime as any).eventWaiters.size).toBe(1));
  nextController.abort();
  await expect(next).rejects.toThrow(/cancelled/);
  (runtime as any).children.delete(child.record.id);(runtime as any).contexts.delete(child.record.id);
 });

 it("delivers all queued visible commands, accepts acknowledgements, reports activity, and wakes only the host stop channel",async()=>{
  const runtime=fixture(),{child,dispatch}=syntheticChild(runtime,"visible");
  await child.message("first queued command",{delivery:"queued"});
  await child.message("second redirect",{delivery:"immediate"});
  const batch=await dispatch({type:"parent-events",payload:{consumer:"visible-app"}});
  expect(batch).toMatchObject({consumer:"visible-app",commands:[
   {type:"message",message:"first queued command",delivery:"queued"},
   {type:"redirect",message:"second redirect",delivery:"immediate"},
  ]});
  const commands=(batch as any).commands as Array<{id:string}>;
  for(const command of commands)await dispatch({type:"app-ack",payload:command.id});
  await dispatch({type:"app-activity",payload:{phase:"tool",toolName:"bash"}});
  expect(child.snapshot()).toMatchObject({phase:"tool",toolName:"bash"});
  await expect(dispatch({type:"app-activity",payload:{phase:"unknown"}})).rejects.toThrow(/activity phase/);
  const emptyController=new AbortController();
  const idleApp=dispatch({type:"parent-events",payload:{consumer:"visible-app"}},emptyController.signal);
  await vi.waitFor(()=>expect((runtime as any).eventWaiters.size).toBe(1));
  const hostController=new AbortController();
  const host=dispatch({type:"parent-events",payload:{consumer:"visible-host"}},hostController.signal);
  await vi.waitFor(()=>expect((runtime as any).eventWaiters.size).toBe(2));
  const cleanup=child.cancel();
  await expect(host).resolves.toMatchObject({consumer:"visible-host",stop:true,force:true});
  await cleanup;
  emptyController.abort();
  await expect(idleApp).rejects.toThrow(/cancelled/);
  (runtime as any).children.delete(child.record.id);(runtime as any).contexts.delete(child.record.id);
 });

 it("rejects a channel for the wrong child surface",async()=>{
  const runtime=fixture(),{dispatch,child}=syntheticChild(runtime,"headless");
  await expect(dispatch({type:"parent-events",payload:{consumer:"visible-host"}})).rejects.toThrow(/does not match child surface/);
  (runtime as any).children.delete(child.record.id);(runtime as any).contexts.delete(child.record.id);
 });
});
