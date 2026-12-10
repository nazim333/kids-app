/** Starts recording the microphone. `stop()` resolves with the recorded audio (audio/mp4 on Safari). */
export async function record(): Promise<{ stop(): Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = ['audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported?.(m));
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  rec.start();
  return {
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/mp4' }));
        };
        rec.onerror = (e) => {
          stream.getTracks().forEach((t) => t.stop());
          console.warn('Recording error', e);
          reject(new Error('Recording failed'));
        };
        if (rec.state === 'inactive') rec.onstop?.(new Event('stop'));
        else rec.stop();
      }),
  };
}