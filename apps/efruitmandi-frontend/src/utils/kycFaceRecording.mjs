// Keep the recording in memory until the movement challenge succeeds.
export function recordFace(stream, onFailure) {
  if (!globalThis.MediaRecorder || stream.getAudioTracks().length) {
    throw new Error("Video recording without audio is required.");
  }
  const mimeType = ["video/webm;codecs=vp8", "video/webm", "video/mp4"]
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("Use a browser with WebM or MP4 recording.");
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 950000 });
  const chunks = [];
  let bytes = 0, finishing = false, discarded = false;
  let resolve;
  const result = new Promise(done => { resolve = done; });
  const discard = () => {
    clearTimeout(timer);
    discarded = true;
    chunks.length = 0;
    if (recorder.state !== "inactive") recorder.stop();
    resolve(null);
  };
  const fail = () => {
    if (discarded) return;
    discard();
    onFailure();
  };
  recorder.ondataavailable = ({ data }) => {
    if (discarded || !data.size) return;
    bytes += data.size;
    if (bytes > 8 * 1024 * 1024) return fail();
    chunks.push(data);
  };
  recorder.onerror = fail;
  recorder.onstop = () => {
    if (discarded) return;
    if (!finishing || !bytes) return fail();
    resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
    chunks.length = 0;
  };
  recorder.start(1000);
  const timer = setTimeout(fail, 45000);
  return {
    discard,
    finish() {
      finishing = true;
      clearTimeout(timer);
      if (recorder.state !== "inactive") recorder.stop();
      return result;
    },
  };
}
