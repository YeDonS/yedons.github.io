import {runDialogueComparison} from './dialogue-model.mjs';
import {withBrowserModel} from './browser-engine.mjs';

const cache = new Map();
let active;

// Both pinned MLC variants of the dialogue model have the same tensor byte
// count. WebLLM reports each transfer only after a whole file is available.
const gpuWeightBytes = 1736187904;
export function gpuLoadStep({text='',progress}={}) {
  if (text.startsWith('Start to fetch params')) return {phase:'weights'};
  if (text.startsWith('Finish loading')) return {phase:'ready'};
  if (text.startsWith('Loading GPU shader modules')) return {phase:'compile',progress};
  if (text.startsWith('Loading model from cache')) return {phase:'device',progress};
  const files=/^Fetching param cache\[(\d+)\/(\d+)\]/.exec(text);
  if (files) return {phase:'weights',progress,loadedBytes:Math.round(progress*gpuWeightBytes),
    totalBytes:gpuWeightBytes,files:Number(files[1]),totalFiles:Number(files[2])};
  return {phase:'runtime'};
}

export async function runLiveDialogue(input,options={}) {
  const {signal} = options;
  signal?.throwIfAborted();
  while (active) {
    if (!active.signal?.aborted) throw Error('A comparison is already running.');
    await active.done.catch(()=>{});
    signal?.throwIfAborted();
  }
  const entry = {signal,done:simulate(input,options)};
  active=entry;
  try { return await entry.done; }
  finally { if (active===entry) active=undefined; }
}

async function simulate(input,{onProgress,onTurn,signal,backend='auto'}) {
  onProgress?.({stage:'load',phase:'check'});
  const adapter = backend === 'cpu' ? null : await navigator.gpu?.requestAdapter().catch(()=>null);
  signal?.throwIfAborted();
  const engine = adapter ? 'gpu' : 'cpu';
  const loading = step => onProgress?.({stage:'load',backend:engine,...step});
  loading({phase:'runtime'});
  const compare = ({infer,model}) => runDialogueComparison(input,{infer,model,cache,signal,onProgress,onTurn});
  if (!adapter) {
    const {withCpuModel} = await import('./dialogue-cpu.mjs');
    return withCpuModel(compare,{signal,onProgress:loading});
  }
  try {
    return await withBrowserModel(compare,{adapter,signal,size:'3B',onProgress:message=>loading(gpuLoadStep(message))});
  } catch (error) {
    signal?.throwIfAborted();
    throw Object.assign(Error(error.message,{cause:error}),{code:'GPU_ENGINE'});
  }
}
