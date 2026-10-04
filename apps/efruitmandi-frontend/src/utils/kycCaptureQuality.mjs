// Quality heuristics only; these do not identify or authenticate a document.
export function checkCaptureQuality({ data, width, height }, sourceWidth, sourceHeight, requireText = true) {
  if (Math.min(sourceWidth, sourceHeight) < 720) return "Move closer or use a higher resolution camera";
  let sum = 0, dark = 0, light = 0, edges = 0, edgeSquares = 0, count = 0;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const v = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    gray[i] = v; sum += v; dark += v < 35; light += v > 248;
  }
  if (sum / gray.length < 65 || dark / gray.length > 0.65) return "Improve lighting";
  if (light / gray.length > 0.9) return "Reduce glare";
  const regions = [0, 0, 0, 0];
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    const edge = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
    if (Math.abs(edge) > 25) regions[(y >= height / 2 ? 2 : 0) + (x >= width / 2 ? 1 : 0)]++;
    edges += edge; edgeSquares += edge * edge; count++;
  }
  if (!count || edgeSquares / count - (edges / count) ** 2 < 90) return "Image is blurred. Hold camera steady";
  if (requireText && regions.filter((amount) => amount > count * 0.005).length < 3) return "Move document inside frame";
  return "";
}

export const CAPTURE_GUIDANCE = {
  "Trade Licence": "Show the complete Trade Licence with its licence number and issuing authority.",
  "PAN Card": "Place your PAN Card inside the frame.",
  Aadhaar: "Place your Aadhaar Card inside the frame.",
  "Voter ID": "Place your Voter ID Card inside the frame.",
  "Driving Licence": "Place your Driving Licence inside the frame.",
  Passport: "Open the passport photo/details page and place it inside the frame.",
  "GST Certificate": "Place the GST registration certificate/document inside the frame.",
  "Bank Passbook": "Open the account-details page of the passbook and place it inside the frame.",
  "Cancelled Cheque": "Place the complete cancelled cheque inside the frame.",
};

// Geometry establishes presence; fine detail gates readiness separately.
export function inspectDocumentFrame(frame, sourceWidth, sourceHeight, {fast=false}={}) {
  const {width:w,height:h,data}=frame;
  const quality=checkCaptureQuality(frame,sourceWidth,sourceHeight);
  const gray=new Float32Array(w*h); let mean=0;
  for(let i=0;i<gray.length;i++){gray[i]=.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2];mean+=gray[i];}
  const threshold=Math.min(175,Math.max(55,mean/gray.length-30));
  function components(predicate) {
    const seen=new Uint8Array(w*h),out=[];
    for(let i=0;i<seen.length;i++) {
      if(seen[i] || !predicate(gray[i])) continue;
      const queue=[i]; seen[i]=1; let minX=w,maxX=0,minY=h,maxY=0; const corners=[null,null,null,null];
      for(let n=0;n<queue.length;n++) {
        const at=queue[n],x=at%w,y=Math.floor(at/w);
        const point={x,y};
        if(!corners[0]||x+y<corners[0].x+corners[0].y)corners[0]=point;
        if(!corners[1]||x-y>corners[1].x-corners[1].y)corners[1]=point;
        if(!corners[2]||x+y>corners[2].x+corners[2].y)corners[2]=point;
        if(!corners[3]||x-y<corners[3].x-corners[3].y)corners[3]=point;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const a=x+dx,b=y+dy,k=b*w+a;
          if(a>=0 && a<w && b>=0 && b<h && !seen[k] && predicate(gray[k])){seen[k]=1;queue.push(k);}
        }
      }
      out.push({x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1,count:queue.length,corners});
    }
    return out;
  }
  const page=components(v=>v>175).filter(c=>c.count/(c.width*c.height)>.60 && c.width*c.height>w*h*.09 && c.width*c.height<w*h*.96 && c.width/c.height>.4 && c.width/c.height<4).sort((a,b)=>b.count-a.count)[0];
  const presence=page ? {present:true,corners:page.corners.map(p=>({x:p.x/w,y:p.y/h})),signature:Array.from({length:128},(_,i)=>gray[Math.floor(i*gray.length/128)])} : {present:false};
  const reject=error=>({...presence,error});
  if(!page)return reject("Show document");
  if(quality)return reject(/blurred|frame/.test(quality)?"Hold steady for focus":quality);
  if(fast)return {...presence,error:"",verticalText:page.height>page.width*1.25};
  const chars=components(v=>v<threshold).filter(c=>c.x>=page.x && c.y>=page.y && c.x+c.width<=page.x+page.width && c.y+c.height<=page.y+page.height && c.count>=3 && c.width>=2 && c.width<w*.065 && c.height>=2 && c.height<h*.12 && c.count/(c.width*c.height)>.18);
  if(chars.length<12 || chars.length>650) return reject(gray.filter(v=>v>248).length/gray.length>.35 ? "Reduce glare" : "Hold steady for focus");
  let best={score:0,angle:0};
  for(let degrees=-90;degrees<=90;degrees+=5){
    const angle=degrees*Math.PI/180,rows=new Map();
    for(const c of chars){const y=(c.y+c.height/2)*Math.cos(angle)-(c.x+c.width/2)*Math.sin(angle);const bin=Math.round(y/7);rows.set(bin,(rows.get(bin)||0)+1);}
    const lines=[...rows.values()].filter(n=>n>=4);
    const score=lines.length>=3?lines.reduce((a,b)=>a+b,0):0;
    if(score>best.score || (score===best.score && Math.abs(degrees)<Math.abs(best.angle)))best={score,angle:degrees};
  }
  if(best.score<12 || best.score<chars.length*.55) return reject("Hold steady for focus");
  const minX=Math.min(...chars.map(c=>c.x)),maxX=Math.max(...chars.map(c=>c.x+c.width));
  const minY=Math.min(...chars.map(c=>c.y)),maxY=Math.max(...chars.map(c=>c.y+c.height));
  if((maxX-minX)*(maxY-minY)<w*h*.06) return reject("Move closer");
  let bounds={x:0,y:0,width:1,height:1};
  if(page){const x=Math.max(0,page.x-w*.035),y=Math.max(0,page.y-h*.035);bounds={x:x/w,y:y/h,width:(Math.min(w,page.x+page.width+w*.035)-x)/w,height:(Math.min(h,page.y+page.height+h*.035)-y)/h};}
  if(Math.min(sourceWidth*bounds.width,sourceHeight*bounds.height)<720) bounds={x:0,y:0,width:1,height:1};
  return {...presence,error:"",bounds,corners:page?.corners.map(p=>({x:p.x/w,y:p.y/h})),verticalText:page.height>page.width*1.25 || Math.abs(best.angle)>60,rotation:Math.abs(best.angle)<=60?best.angle:0, signature:Array.from({length:128},(_,i)=>gray[Math.floor(i*gray.length/128)])};
}

export function canUseCapture({ checked, busy, disabled, expected, capturedType }) {
  return Boolean(checked && !busy && !disabled && expected === capturedType);
}

export async function requestContinuousFocus(track) {
  try {
    if (track?.getCapabilities?.().focusMode?.includes("continuous")) {
      await track.applyConstraints({ advanced: [{ focusMode:"continuous" }] });
    }
  } catch { /* Optional camera control; preserve camera on unsupported devices. */ }
}

export function advanceScanner(previous = {}, result = {}) {
  const a=previous.signature || [],b=result.signature || [];
  const motion=a.length===b.length && a.length ? a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length : Infinity;
  const count=result.error ? 0 : motion<12 ? (previous.count||0)+1 : 1;
  return {count,signature:b,ready:count>=3 && !result.error};
}
