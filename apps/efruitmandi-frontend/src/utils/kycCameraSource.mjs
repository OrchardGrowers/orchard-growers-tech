import { documentViewport, DOCUMENT_ASPECT } from "./kycScannerGuidance.mjs";
export const ANALYSIS_WIDTH = 480;
export const DETAIL_WIDTH = 960;
export const REAR_CAMERA_CONSTRAINTS = {audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:3840},height:{ideal:2160}}};
const read = (track, method) => {try{return track?.[method]?.() || {};}catch{return {};}};
export async function openRearCamera(mediaDevices) {
  try {return await mediaDevices.getUserMedia(REAR_CAMERA_CONSTRAINTS);}
  catch(error) {
    if(!["OverconstrainedError","TypeError"].includes(error.name))throw error;
    return mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"}}});
  }
}
export async function configureRearCamera(track) {
  const caps=read(track,"getCapabilities"),settings=read(track,"getSettings");
  let dimensions={};
  if(settings.width>0 && settings.height>0)dimensions={width:{ideal:settings.width},height:{ideal:settings.height}};
  const automatic=[];
  const width=caps.width?.max,height=caps.height?.max;
  if(Number.isFinite(width) && Number.isFinite(height) && width>0 && height>0) {
    // Bound mobile canvas memory and leave room for existing rotation padding.
    const scale=Math.min(1,Math.sqrt(12000000/(width*height)));
    const targetWidth=Math.floor(width*scale),targetHeight=Math.floor(height*scale);
    if(targetWidth*targetHeight>(settings.width||0)*(settings.height||0)) {
      const constraints={width:{ideal:targetWidth},height:{ideal:targetHeight}};
      if(caps.resizeMode?.includes("none"))constraints.resizeMode={ideal:"none"};
      try {await track.applyConstraints(constraints);dimensions=constraints;}catch{/* Keep the working stream. */}
    }
  }
  // Independently optional controls; one unsupported control cannot block another.
  for(const key of ["focusMode","exposureMode","whiteBalanceMode"]) {
    if(caps[key]?.includes("continuous")) {
      try {await track.applyConstraints({...dimensions,advanced:[...automatic,{[key]:"continuous"}]});automatic.push({[key]:"continuous"});}catch{}
    }
  }
}
export function cameraDiagnostic(video,track) {
  const settings=read(track,"getSettings"),caps=read(track,"getCapabilities");
  return {videoWidth:video.videoWidth,videoHeight:video.videoHeight,width:settings.width,height:settings.height,facingMode:settings.facingMode,maxWidth:caps.width?.max,maxHeight:caps.height?.max,focusMode:settings.focusMode};
}
export function cameraFrame(video,analysisWidth,createCanvas=()=>document.createElement("canvas")) {
  const crop=documentViewport(video.videoWidth,video.videoHeight),canvas=createCanvas();
  canvas.width=Math.max(1,Math.floor(Math.min(analysisWidth||crop.width,crop.width)));
  canvas.height=Math.max(1,Math.floor(Math.min(canvas.width/DOCUMENT_ASPECT,crop.height)));
  canvas.getContext("2d").drawImage(video,crop.x,crop.y,crop.width,crop.height,0,0,canvas.width,canvas.height);
  return canvas;
}
const jpeg=(canvas,quality)=>new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
export async function encodeDocumentJpeg(source,createCanvas=()=>document.createElement("canvas")) {
  const limit=10*1024*1024;
  for(const quality of [.95,.92,.88,.84]) {
    const blob=await jpeg(source,quality);
    if(!blob)throw new Error("Image encoding failed");
    if(blob.size<=limit)return blob;
  }
  // Only oversized JPEGs reach this path. Always resample from the original.
  for(let scale=.9;Math.min(source.width,source.height)*scale>=720;scale*=.9) {
    const resized=createCanvas();resized.width=Math.floor(source.width*scale);resized.height=Math.floor(source.height*scale);
    resized.getContext("2d").drawImage(source,0,0,resized.width,resized.height);
    for(const quality of [.95,.92,.88,.84]) {
      const blob=await jpeg(resized,quality);
      if(!blob)throw new Error("Image encoding failed");
      if(blob.size<=limit)return blob;
    }
  }
  throw new Error("Image exceeds upload limit");
}
