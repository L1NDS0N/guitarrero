import { transcribe } from './transcribe.js';
onmessage = e => {
  try { postMessage({ chart: transcribe(e.data.pcm, e.data.lead, v => postMessage({ v })) }); }
  catch (x) { postMessage({ error: x.code || String(x) }); }
};
