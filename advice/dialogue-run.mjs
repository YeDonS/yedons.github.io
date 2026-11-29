import {runDialogueComparison} from './dialogue-model.mjs';
import {withBrowserModel} from './browser-engine.mjs';

const cache = new Map();
let active;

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
  const adapter = backend === 'cpu' ? null : await navigator.gpu?.requestAdapter().catch(()=>null);
  signal?.throwIfAborted();
  const engine = adapter ? 'gpu' : 'cpu';
  const loading = progress => onProgress?.({stage:'load',backend:engine,progress});
  loading(0);
  const compare = ({infer,model}) => runDialogueComparison(input,{infer,model,cache,signal,onProgress,onTurn});
  if (!adapter) {
    const {withCpuModel} = await import('./dialogue-cpu.mjs');
    return withCpuModel(compare,{signal,onProgress:loading});
  }
  try {
    return await withBrowserModel(compare,{adapter,signal,size:'3B',onProgress:({progress})=>loading(progress)});
  } catch (error) {
    signal?.throwIfAborted();
    throw Object.assign(Error(error.message,{cause:error}),{code:'GPU_ENGINE'});
  }
}
