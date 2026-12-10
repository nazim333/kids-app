/** Starts recording the microphone. `stop()` resolves with the recorded audio (audio/mp4 on Safari). */
export async function record(): Promise<{ stop(): Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  /** Turns the microphone off. */
  const release = () => stream.getTracks().forEach((t) => t.stop());
  const mimeType = ['audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported?.(m));
  const chunks: Blob[] = [];
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.start();
  } catch (err) {
    // Never leave the microphone on when recording could not start.
    release();
    throw err;
  }
  return {
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        rec.onstop = () => {
          release();
          resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/mp4' }));
        };
        rec.onerror = (e) => {
          release();
          console.warn('Recording error', e);
          reject(new Error('Recording failed'));
        };
        try {
          if (rec.state === 'inactive') rec.onstop?.(new Event('stop'));
          else rec.stop();
        } catch (err) {
          release();
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }),
  };
}
