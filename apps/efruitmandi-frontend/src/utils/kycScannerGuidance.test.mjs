import {it,expect} from "vitest";
import {documentGuidance,scannerPresentation,documentViewport,retainDocument,focusGuidance,advanceDocumentReadiness} from "./kycScannerGuidance.mjs";
import {advanceScanner} from "./kycCaptureQuality.mjs";
const frame=(x=.2,y=.2,w=.6,h=.6)=>({error:"",corners:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],signature:[80,100,120]});
it.each([
 [frame(.03,.2,.4,.6),'Move camera left'],[frame(.57,.2,.4,.6),'Move camera right'],
 [frame(.2,.03,.6,.4),'Move camera up'],[frame(.2,.57,.6,.4),'Move camera down'],
 [frame(.35,.3,.3,.4),'Move closer'],[frame(.02,.04,.96,.92),'Move back'],
 [frame(0,.2,.5,.5),'Move back'],
 [{...frame(),verticalText:true},'Rotate document'],
])('gives camera-relative guidance', (result,message)=>expect(documentGuidance(result)).toBe(message));
it('never requires phone rotation',()=>expect(documentGuidance(frame(),{portrait:true})).toBe(''));
it('uses the centered horizontal viewport on a portrait camera',()=>{const crop=documentViewport(1080,1920);expect(crop.width/crop.height).toBeCloseTo(1.586);expect(crop.y).toBeGreaterThan(0);expect(crop.x).toBe(0);});
it('holds detected bounds briefly during autofocus without readiness',()=>{let state={...frame(),present:true};for(let i=0;i<2;i++){state=retainDocument(state,{error:'Show document'});expect(state.present).toBe(true);expect(scannerPresentation(state,{ready:true}).ready).toBe(false);}expect(retainDocument(state,{error:'Show document'}).present).toBe(false);});
it('allows a focus settle window before distance guidance',()=>{const soft={...frame(),error:'Hold steady for focus'};expect(focusGuidance(soft,1000,2000).error).toBe('Hold steady for focus');expect(focusGuidance(soft,1000,3000).error).toBe('Move slightly closer');});
it('green and capture availability share consecutive readiness and clear on loss',()=>{
 const result=frame();let state={};
 for(let i=0;i<3;i++){state=advanceScanner(state,result);expect(scannerPresentation(result,state).ready).toBe(i===2);}
 expect(scannerPresentation(result,state).color).toBe('#22c55e');
 for(const error of ['Reduce glare','Image is blurred','Show document']){
   const failed={...result,error};const next=advanceScanner(state,failed);expect(scannerPresentation(failed,next).ready).toBe(false);expect(scannerPresentation(failed,next).color).toBe('#f59e0b');
 }
 expect(scannerPresentation(result,advanceScanner(state,{...result,signature:[200,200,200]})).ready).toBe(false);
 expect(scannerPresentation(frame(0),state).ready).toBe(false);
});

it('requires repeated high-resolution detail success and disables capture on recheck failure',()=>{
 let state=advanceDocumentReadiness({}, {ready:true});expect(state.ready).toBe(false);
 state=advanceDocumentReadiness(state,{ready:true},frame());expect(state.ready).toBe(false);
 state=advanceDocumentReadiness(state,{ready:true},frame());expect(state.ready).toBe(true);
 expect(advanceDocumentReadiness(state,{ready:true},{...frame(),error:"Hold steady for focus"}).ready).toBe(false);
 expect(advanceDocumentReadiness(state,{ready:false},frame()).ready).toBe(false);
});
