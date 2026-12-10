// Small MP3 helpers for build-clips.mjs: frame parsing, voiced-span measurement and frame-level trimming.
import { MPEGDecoder } from 'mpg123-decoder';

const BITRATES = {
  // [version 1][layer III], [version 2/2.5][layer III] in kbps
  v1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** Skips an ID3v2 tag if present; returns the offset of the first byte after it. */
function skipId3(buf) {
  if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const size = (buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9];
    return 10 + size;
  }
  return 0;
}

/**
 * Lists the Layer III frames of an MP3 buffer: { offset, length, samples, sampleRate }.
 * Throws if the data has no frames or a frame header is broken.
 */
export function mp3Frames(buf) {
  const frames = [];
  let i = skipId3(buf);
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) {
      if (frames.length === 0) { i++; continue; } // junk before the first frame
      throw new Error(`Broken MP3 frame at byte ${i}`);
    }
    const ver = (buf[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const layer = (buf[i + 1] >> 1) & 3; // 1 = Layer III
    const brIdx = buf[i + 2] >> 4;
    const srIdx = (buf[i + 2] >> 2) & 3;
    const pad = (buf[i + 2] >> 1) & 1;
    if (ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) {
      throw new Error(`Unsupported MP3 frame header at byte ${i}`);
    }
    const sampleRate = RATES[ver][srIdx];
    const kbps = (ver === 3 ? BITRATES.v1 : BITRATES.v2)[brIdx];
    const samples = ver === 3 ? 1152 : 576;
    const length = Math.floor(((samples / 8) * kbps * 1000) / sampleRate) + pad;
    if (i + length > buf.length) break; // truncated last frame: ignore it
    frames.push({ offset: i, length, samples, sampleRate });
    i += length;
  }
  if (frames.length === 0) throw new Error('No MP3 frames found');
  return frames;
}

/** Total duration in seconds from the frame headers. */
export function mp3Duration(buf) {
  return mp3Frames(buf).reduce((s, f) => s + f.samples / f.sampleRate, 0);
}

/** Decodes to mono PCM with a fresh decoder (so concurrent callers never share decoder state). */
async function decode(buf) {
  const dec = new MPEGDecoder();
  try {
    await dec.ready;
    return dec.decode(new Uint8Array(buf));
  } finally {
    dec.free();
  }
}

/**
 * Decodes the MP3 and finds where the voice starts and ends: the first and last 10 ms window whose RMS is
 * above `threshold` (relative to the loudest window). The default 0.5% (about -46 dB) keeps quiet final
 * consonants such as the f of قَاف (around 1-2% of the peak); the service's silence sits near 0.1%.
 * Returns seconds { total, start, end, voiced }.
 */
export async function voicedSpan(buf, threshold = 0.005) {
  const { channelData, samplesDecoded, sampleRate, errors } = await decode(buf);
  if (errors?.length) throw new Error(`MP3 decode errors: ${errors.map((e) => e.message).join('; ')}`);
  if (!samplesDecoded) throw new Error('MP3 decoded to no samples');
  const pcm = channelData[0];
  const win = Math.round(sampleRate / 100);
  const rms = [];
  for (let s = 0; s + win <= pcm.length; s += win) {
    let sum = 0;
    for (let k = s; k < s + win; k++) sum += pcm[k] * pcm[k];
    rms.push(Math.sqrt(sum / win));
  }
  const peak = Math.max(...rms);
  const total = pcm.length / sampleRate;
  if (peak === 0) return { total, start: 0, end: 0, voiced: 0 };
  const loud = rms.map((r) => r / peak >= threshold);
  const first = loud.indexOf(true);
  const last = loud.lastIndexOf(true);
  const start = first * 0.01;
  const end = (last + 1) * 0.01;
  return { total, start, end, voiced: end - start };
}

/**
 * Cuts whole frames of leading and trailing silence, keeping `margin` seconds around the voiced span.
 * Frame-level cut (no re-encoding); the margin keeps any bit-reservoir glitch in the first kept frame silent.
 */
export function trimFrames(buf, span, margin = 0.1) {
  const frames = mp3Frames(buf);
  let t = 0;
  const kept = [];
  for (const f of frames) {
    const d = f.samples / f.sampleRate;
    if (t + d >= span.start - margin && t <= span.end + margin) kept.push(f);
    t += d;
  }
  if (kept.length === 0) throw new Error('Trimming would leave no frames');
  return Buffer.concat(kept.map((f) => buf.subarray(f.offset, f.offset + f.length)));
}
