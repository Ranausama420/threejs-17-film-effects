// STEP 17: Final clip - records the DemoCam shot frame by frame (not in real time) into an MP4.
// Open  http://localhost:5173/?record=1  in Chrome or Edge: the finished file is downloaded.
// Or run  node src/step17_record.mjs : it saves the single frames and screenshots/threejs_final.mp4.
export const CLIP = { width: 1920, height: 1080, bitrate: 45e6, codec: 'avc1.640033', keyEvery: 25 };

// ---------- a very small MP4 writer (one H.264 video track, constant frame rate) ----------
const u8 = (...a) => Uint8Array.from(a);
const u16 = (n) => u8(n >> 8 & 255, n & 255), u32 = (n) => u8(n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255);
const join = (parts) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const box = (type, ...parts) => { const body = join(parts); return join([u32(body.length + 8), text(type), body]); };
const list = (a) => join(a.map(u32)), zeros = (n) => new Uint8Array(n);
const MATRIX = list([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]);

function writeMP4({ samples, avcC, colour, width, height, fps }) {
  const n = samples.length, scale = fps * 512, step = 512, ms = Math.round((n * 1000) / fps);
  const primaries = { bt709: 1, smpte170m: 6, bt470bg: 5 }, matrix = { bt709: 1, smpte170m: 6, bt470bg: 5, rgb: 0 };
  const colr = box('colr', text('nclx'), u16(primaries[colour?.primaries] ?? 1), u16(1), u16(matrix[colour?.matrix] ?? 1), u8(colour?.fullRange ? 128 : 0));
  const avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height), list([0x480000, 0x480000, 0]), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', avcC), colr);
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const moov = (offset) => box('moov',
    box('mvhd', list([0, 0, 0, 1000, ms, 0x10000]), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      box('tkhd', list([3, 0, 0, 1, 0, ms, 0, 0]), zeros(8), MATRIX, u32(width * 65536), u32(height * 65536)),
      box('mdia',
        box('mdhd', list([0, 0, 0, scale, n * step]), u16(0x55c4), u16(0)),
        box('hdlr', list([0, 0]), text('vide'), zeros(12), text('Video\0')),
        box('minf', box('vmhd', u32(1), zeros(8)), box('dinf', box('dref', list([0, 1]), box('url ', u32(1)))),
          box('stbl', box('stsd', list([0, 1]), avc1), box('stts', list([0, 1, n, step])), box('stss', u32(0), u32(keys.length), list(keys)),
            box('stsc', list([0, 1, 1, n, 1])), box('stsz', list([0, 0, n]), list(samples.map((s) => s.data.length))), box('stco', list([0, 1, offset])))))));
  const ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  const head = moov(ftyp.length + moov(0).length + 8);             // the index comes first, so players can start at once
  return join([ftyp, head, box('mdat', ...samples.map((s) => s.data))]);
}

// ---------- the recording ----------
export async function recordClip({ renderer, composer, camera, mixer, frames, fps, show }) {
  const { width, height } = CLIP, canvas = renderer.domElement;
  const config = { codec: CLIP.codec, width, height, bitrate: CLIP.bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } };
  if (!globalThis.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('This browser cannot write H.264 - please use Chrome or Edge.');

  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  canvas.style.cssText = 'width:100vw;height:auto;display:block';
  composer.setPixelRatio(1); composer.setSize(width, height);
  camera.aspect = width / height; camera.updateProjectionMatrix();

  const samples = []; let avcC = null, colour = null, failed = null;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      if (meta?.decoderConfig?.description) { const d = meta.decoderConfig.description; avcC = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); colour = meta.decoderConfig.colorSpace; }
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); samples.push({ data, key: chunk.type === 'key' });
    },
    error(e) { failed = e; },
  });
  encoder.configure(config);

  const start = performance.now(), times = [];
  for (let i = 0; i < frames; i++) {
    const t = performance.now();
    mixer.setTime(i / fps);                                        // exactly this frame, no matter how long it takes
    composer.render();
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    encoder.encode(frame, { keyFrame: i % CLIP.keyEvery === 0 }); frame.close();
    if (window.saveFrame) await window.saveFrame(i + 1, canvas.toDataURL('image/jpeg', 0.95).split(',')[1]);
    while (encoder.encodeQueueSize > 2) await new Promise((r) => setTimeout(r, 5));
    if (failed) throw failed;
    times.push(performance.now() - t);
    show(`Recording ${i + 1} / ${frames}`);
    await new Promise((r) => setTimeout(r));                       // let the page breathe
  }
  await encoder.flush(); encoder.close();
  if (failed) throw failed;
  const file = writeMP4({ samples, avcC, colour, width, height, fps });
  const seconds = (performance.now() - start) / 1000;
  show(`Done: ${frames} frames in ${seconds.toFixed(1)} s`);
  return { file, frames: samples.length, seconds, first: times[0] / 1000, perFrame: times.slice(1).reduce((a, b) => a + b, 0) / Math.max(1, times.length - 1) / 1000, colour: colour && { ...(colour.toJSON?.() ?? colour) } };
}

export async function startRecording(options) {
  try {
    const { file, ...info } = await recordClip(options);
    if (window.saveClip) {                                         // started by step17_record.mjs
      for (let i = 0; i < file.length; i += 3e6) await window.saveClip(btoa(Array.from(file.subarray(i, i + 3e6), (b) => String.fromCharCode(b)).join('')));
    } else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([file], { type: 'video/mp4' })), download: 'threejs_final.mp4' });
      a.click();
    }
    window.__recorded = info;
  } catch (e) { options.show(`Recording failed: ${e.message}`); window.__recorded = { error: String(e.stack || e) }; }
}
