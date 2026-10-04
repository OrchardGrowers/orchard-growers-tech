// Rear-camera semantics: move the camera toward the document's current position.
export function documentGuidance(result) {
  if(result.error)return /blurred|focus/.test(result.error)?"Hold steady for focus":result.error;
  const q=result.corners;
  if(!q?.length)return "Show document edges";
  for(let i=0;i<4;i++)if(q[i].x<.015||q[i].x>.985||q[i].y<.015||q[i].y>.985)return "Move back";
  const xs=q.map(p=>p.x),ys=q.map(p=>p.y),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
  if(w*h>.85)return "Move back";
  if(w*h<.20)return "Move closer";
  if(result.verticalText)return "Rotate document";
  const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
  if(x<.36)return "Move camera left";
  if(x>.64)return "Move camera right";
  if(y<.34)return "Move camera up";
  if(y>.66)return "Move camera down";
  if(Math.abs(result.rotation||0)>22)return "Straighten document";
  return "";
}
export function scannerPresentation(result, stability, options) {
  const guidance=documentGuidance(result,options);
  const ready=!guidance && stability.ready;
  return {ready,color:ready?"#22c55e":"#f59e0b",message:guidance || (ready?"Ready to capture":"Hold steady")};
}

// The same centered crop feeds the CSS cover viewport, analysis and saved image.
export const DOCUMENT_ASPECT = 1.586;
export function documentViewport(width,height) {
  const w=Math.min(width,height*DOCUMENT_ASPECT),h=w/DOCUMENT_ASPECT;
  return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}
export function retainDocument(previous={},result={}) {
  if(result.present)return {...result,misses:0};
  const misses=(previous.misses||0)+1;
  if(previous.present && misses<=2)return {...previous,misses,error:"Hold steady for focus",held:true};
  return {...result,misses,present:false};
}
export function focusGuidance(result,stableSince,now) {
  if(!/focus/.test(result.error||"") || now-stableSince<1800)return result;
  const q=result.corners||[],xs=q.map(p=>p.x),ys=q.map(p=>p.y);
  const area=(Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys));
  return {...result,error:area>.55?"Move slightly farther away":"Move slightly closer"};
}

export function advanceDocumentReadiness(previous={},geometry={},detail) {
  const count=geometry.ready && detail && !documentGuidance(detail)?(previous.count||0)+1:0;
  return {count,ready:count>=2};
}
