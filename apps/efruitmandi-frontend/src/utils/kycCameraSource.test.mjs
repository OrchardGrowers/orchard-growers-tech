import {it,expect,vi} from "vitest";
import {openRearCamera,configureRearCamera,cameraDiagnostic,cameraFrame,encodeDocumentJpeg,ANALYSIS_WIDTH,DETAIL_WIDTH} from "./kycCameraSource.mjs";
it('requests ideal 4K rear video and falls back only for constraint failures',async()=>{
 const media={};const getUserMedia=vi.fn().mockRejectedValueOnce({name:"OverconstrainedError"}).mockResolvedValue(media);
 expect(await openRearCamera({getUserMedia})).toBe(media);
 expect(getUserMedia.mock.calls[0][0]).toEqual({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:3840},height:{ideal:2160}}});
 expect(getUserMedia.mock.calls[1][0].video).toEqual({facingMode:{ideal:"environment"}});
 getUserMedia.mockReset().mockRejectedValue({name:"NotAllowedError"});await expect(openRearCamera({getUserMedia})).rejects.toMatchObject({name:"NotAllowedError"});expect(getUserMedia).toHaveBeenCalledTimes(1);
});
it('uses exposed higher dimensions and only explicitly supported automatic controls',async()=>{
 const applyConstraints=vi.fn().mockResolvedValue();
 await configureRearCamera({getSettings:()=>({width:1920,height:1080}),getCapabilities:()=>({width:{max:3840},height:{max:2160},focusMode:["continuous"],whiteBalanceMode:["manual"],exposureMode:["continuous"],resizeMode:["none"]}),applyConstraints});
 expect(applyConstraints.mock.calls.map(c=>c[0])).toEqual([{width:{ideal:3840},height:{ideal:2160},resizeMode:{ideal:"none"}},{width:{ideal:3840},height:{ideal:2160},resizeMode:{ideal:"none"},advanced:[{focusMode:"continuous"}]},{width:{ideal:3840},height:{ideal:2160},resizeMode:{ideal:"none"},advanced:[{focusMode:"continuous"},{exposureMode:"continuous"}]}]);
});
it('keeps startup safe when capability/control APIs are missing or fail',async()=>{
 await expect(configureRearCamera({})).resolves.toBeUndefined();
 await expect(configureRearCamera({getCapabilities:()=>{throw Error();}})).resolves.toBeUndefined();
 const applyConstraints=vi.fn().mockRejectedValue(Error());await expect(configureRearCamera({getCapabilities:()=>({width:{max:3840},height:{max:2160},focusMode:["continuous"],whiteBalanceMode:["continuous"]}),applyConstraints})).resolves.toBeUndefined();expect(applyConstraints).toHaveBeenCalledTimes(3);
});
it('does not renegotiate a stream already at exposed dimensions',async()=>{
 const applyConstraints=vi.fn();await configureRearCamera({getSettings:()=>({width:3840,height:2160}),getCapabilities:()=>({width:{max:3840},height:{max:2160}}),applyConstraints});expect(applyConstraints).not.toHaveBeenCalled();
});
const canvas=()=>{const drawImage=vi.fn();return {getContext:()=>({drawImage}),drawImage};};
it('separates 480/960 analysis from native viewport capture and never upscales',()=>{
 const video={videoWidth:3840,videoHeight:2160};
 expect(cameraFrame(video,ANALYSIS_WIDTH,canvas).width).toBe(480);expect(cameraFrame(video,DETAIL_WIDTH,canvas).width).toBe(960);
 const captured=cameraFrame(video,undefined,canvas);expect(captured.width).toBeGreaterThan(3000);expect(captured.height).toBeGreaterThan(2000);expect(captured.drawImage.mock.calls[0][0]).toBe(video);
 const small=cameraFrame({videoWidth:640,videoHeight:480},960,canvas);expect(small.width).toBe(640);expect(small.height).toBeLessThanOrEqual(480);
 const portrait=cameraFrame({videoWidth:2160,videoHeight:3840},undefined,canvas);expect(portrait.width).toBe(2160);expect(portrait.height).toBeGreaterThan(1300);
});
it('encodes at .95 and reduces quality before resizing',async()=>{
 const qualities=[],create=vi.fn();const source={width:3840,height:2160,toBlob:(cb,type,q)=>{qualities.push(q);expect(type).toBe("image/jpeg");cb({size:q>.88?11000000:9000000});}};
 expect((await encodeDocumentJpeg(source,create)).size).toBe(9000000);expect(qualities).toEqual([.95,.92,.88]);expect(create).not.toHaveBeenCalled();
});
it('resizes only oversized images from original pixels, never below minimum',async()=>{
 const source={width:3840,height:2160,toBlob:cb=>cb({size:11000000})};const resized=canvas();resized.toBlob=cb=>cb({size:9000000});
 await encodeDocumentJpeg(source,()=>resized);expect(resized.width).toBe(3456);expect(resized.height).toBe(1944);expect(resized.drawImage.mock.calls[0][0]).toBe(source);
 await expect(encodeDocumentJpeg({...source,width:720,height:720},vi.fn())).rejects.toThrow("limit");
});
it('diagnostics whitelist camera properties and omit device identifiers',()=>{
 const report=cameraDiagnostic({videoWidth:3840,videoHeight:2160},{getSettings:()=>({width:3840,height:2160,facingMode:"environment",deviceId:"private",groupId:"private",focusMode:"continuous"}),getCapabilities:()=>({width:{max:4096},height:{max:2160},deviceId:"private"})});
 expect(report.focusMode).toBe("continuous");expect(JSON.stringify(report)).not.toContain("private");expect(report.videoWidth).toBe(3840);
});
