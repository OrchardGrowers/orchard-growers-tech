import { useEffect, useRef, useState } from "react";
import KycScannerOverlay from "./KycScannerOverlay";
import { checkCaptureQuality } from "../utils/kycCaptureQuality.mjs";
import { openFaceCamera, manualFaceChallenge, FACE_STEPS, faceObservation, advanceFaceChallenge } from "../utils/kycFaceCapture.mjs";
import { recordFace } from "../utils/kycFaceRecording.mjs";
export default function KycFaceCapture({disabled,onCapture,requireVideo=false}) {
  const recording=useRef(null);
  const [consent,setConsent]=useState(false);
  const video=useRef(null),stream=useRef(null),generation=useRef(0),detector=useRef(null),challenge=useRef({}),running=useRef(false),manual=useRef(false);
  const [fallback,setFallback]=useState(false),[open,setOpen]=useState(false),[message,setMessage]=useState(""),[step,setStep]=useState(0),[ratio,setRatio]=useState(3/4);
  const stop=()=>{recording.current?.discard();recording.current=null;manual.current=false;generation.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;detector.current=null;challenge.current={};};
  const close=()=>{stop();setOpen(false);};
  useEffect(()=>()=>stop(),[]);
  useEffect(()=>{if(disabled)close();},[disabled]);
  useEffect(()=>{const hide=()=>{if(document.hidden)close();};document.addEventListener("visibilitychange",hide);return()=>document.removeEventListener("visibilitychange",hide);},[]);
  const start=async()=>{
    stop();setMessage("Position your face inside the frame");setStep(0);setOpen(true);
    const request=generation.current;
    try {
      const {media,detector:availableDetector}=await openFaceCamera(navigator.mediaDevices,window.FaceDetector);
      if(request!==generation.current){media.getTracks().forEach(t=>t.stop());return;}
      detector.current=availableDetector;setFallback(!availableDetector);
      if(!availableDetector)setMessage("Manual live-camera capture. Face movement is not automatically verified.");
      stream.current=media;video.current.srcObject=media;await video.current.play();
      if(request!==generation.current)return;
      if(requireVideo){
        if(!availableDetector){
          stop();setMessage("Face detection with eye and nose landmarks is required. Try a supported browser.");return;
        }
        recording.current=recordFace(media,()=>{
          if(request===generation.current){stop();setMessage("Recording stopped. Restart and complete the movements within 45 seconds.");}
        });
      }
    } catch (error) {if(request===generation.current){stop();setMessage(error.name==="NotAllowedError"?"Camera permission denied. Allow camera access and retry.":"Front camera unavailable. Use HTTPS, close other camera apps and retry.");}}
  };
  useEffect(()=>{
    if(!open)return undefined;
    const timer=setInterval(async()=>{
      const v=video.current;
      if(running.current||!v?.videoWidth||!stream.current||challenge.current.complete)return;
      running.current=true;const request=generation.current;
      try {
        // A single in-memory frame is reused for detection, quality and final capture.
        const canvas=document.createElement("canvas");canvas.width=v.videoWidth;canvas.height=v.videoHeight;canvas.getContext("2d").drawImage(v,0,0);
        let faces;
        if(detector.current) {try {faces=await detector.current.detect(canvas);} catch {if(request!==generation.current)return;detector.current=null;setFallback(true);setMessage("Manual live-camera capture. Face movement is not automatically verified.");}}
        if(request!==generation.current)return;
        let observation=faces?faceObservation(faces,canvas.width,canvas.height):{};
        if(/cannot reliably/.test(observation.error||"")){detector.current=null;setFallback(true);setMessage("Manual live-camera capture. Face movement is not automatically verified.");observation={};}
        if(requireVideo && !detector.current){
          stop();setMessage("Face tracking unavailable. Use a browser with facial landmark detection.");return;
        }
        if(!detector.current && !manual.current)return;
        if(!detector.current)observation.box={x:0,y:0,width:canvas.width,height:canvas.height};
        if(!observation.error){
          const b=observation.box,sample=document.createElement("canvas");sample.width=160;sample.height=160;
          const ctx=sample.getContext("2d");ctx.drawImage(canvas,b.x,b.y,b.width,b.height,0,0,160,160);
          observation.error=checkCaptureQuality(ctx.getImageData(0,0,160,160),canvas.width,canvas.height,false);
        }
        challenge.current=detector.current?advanceFaceChallenge(challenge.current,observation):manualFaceChallenge(challenge.current,manual.current,observation.error);
        manual.current=false;
        setRatio(canvas.width/canvas.height);setMessage(challenge.current.message);setStep(challenge.current.step);
        if(challenge.current.capture){
          setMessage("Capturing...");
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
          if(request!==generation.current)return;
          if(!blob||blob.size>10*1024*1024)throw new Error();
          const clip=requireVideo ? await recording.current.finish() : null;
          if(request!==generation.current)return;
          if(requireVideo && !clip)throw new Error("Video missing");
          const file=new File([blob],"live-face.jpg",{type:"image/jpeg"});file.captureMethod="live-camera";file.documentType="Live Face Capture";
          stream.current.getTracks().forEach(t=>t.stop());stream.current=null;
          const result=await onCapture(file,clip);
          if(request!==generation.current)return;
          setMessage(result===true?detector.current?"Face captured. Face movement completed.":"Face captured. Movement was not automatically verified.":result?.error||"Capture failed. Try again.");
        }
      } catch {if(request===generation.current){stop();setMessage("Face movement could not be checked. Try again on a supported browser.");}}
      finally {running.current=false;}
    },350);
    return()=>clearInterval(timer);
  },[open,onCapture]);
  return <span className="block">
    {requireVideo && !open && <label className="block mb-2"><input type="checkbox" disabled={disabled} checked={consent} onChange={event=>setConsent(event.target.checked)} /> I agree to record and save my face photo and silent video for review by authorized KYC staff.</label>}
    {!open?<button type="button" disabled={disabled || (requireVideo && !consent)} onClick={start} className="rounded bg-green-700 px-3 py-2 text-white">Start Live Face Capture</button>:<KycScannerOverlay orientation="portrait" onClose={close}>
      <h2 className="font-bold">Live Face Capture</h2>
      <p className="text-xs">{requireVideo ? "Recording without audio. Complete all five movements within 45 seconds." : "Optional movement check; not identity verification."}</p>
      <video ref={video} muted playsInline className="mx-auto block" style={{width:`min(100%, calc(65dvh * ${ratio}))`,transform:"scaleX(-1)"}} />
      <p role="status" className="my-2 font-bold">{message}</p>
      {fallback && !requireVideo && <button type="button" className="m-2 rounded bg-green-700 px-3 py-2 text-white" onClick={()=>{manual.current=true;}}>Capture live photo (manual)</button>}
      {!fallback && <p className="text-sm">{FACE_STEPS.map((_,i)=>i<step?"✓":"○").join(" ")}</p>}
      <button type="button" onClick={start} className="m-2 rounded border px-3 py-2">Restart</button>
      <button type="button" onClick={close} className="m-2 rounded bg-green-700 px-3 py-2 text-white">Close</button>
    </KycScannerOverlay>}
  </span>;
}
