// Cache independent byte ranges so an interrupted multi-gigabyte download can
// resume. Assemble the original pinned GGUF file before passing it to the model.
export async function getModelFile(url,size,{signal:parentSignal,onProgress}={}) {
  parentSignal?.throwIfAborted();
  const controller=new AbortController(), signal=controller.signal;
  const cancel=()=>controller.abort(parentSignal.reason);
  parentSignal?.addEventListener('abort',cancel,{once:true});
  const chunkSize=8*1024*1024;
  const parts=new Array(Math.ceil(size/chunkSize));
  const cache=await globalThis.caches?.open('junlu-dialogue-weights-v1').catch(()=>null);
  let next=0, received=0;
  async function load(index) {
    const start=index*chunkSize, end=Math.min(size,start+chunkSize)-1;
    const key=new URL(url);
    key.searchParams.set('download','true');
    key.searchParams.set('morgan-bytes',start+'-'+end);
    const cached=await cache?.match(key);
    if (cached) {
      const blob=await cached.blob();
      if (blob.size===end-start+1) return blob;
    }
    for (let attempt=0; ; attempt++) {
      signal?.throwIfAborted();
      try {
        const timeout=globalThis.AbortSignal?.timeout?.(90000);
        const deadline=timeout && (!signal || AbortSignal.any) ?
          (signal ? AbortSignal.any([signal,timeout]) : timeout) : signal;
        const response=await fetch(key,{headers:{Range:'bytes='+start+'-'+end},cache:'no-store',signal:deadline});
        if (response.status!==206) {
          await response.body?.cancel();
          throw Error('Could not download part of the model ('+response.status+').');
        }
        const range=response.headers.get('Content-Range');
        if (range && range!=='bytes '+start+'-'+end+'/'+size) {
          await response.body?.cancel();
          throw Error('Unexpected model byte range.');
        }
        const blob=await response.blob();
        if (blob.size!==end-start+1) throw Error('Incomplete model download.');
        await cache?.put(key,new Response(blob)).catch(()=>{});
        return blob;
      } catch (error) {
        signal?.throwIfAborted();
        if (attempt===2) throw error;
      }
    }
  }
  const workers=Array.from({length:Math.min(parts.length,6)},async()=>{
    while (next<parts.length) {
      signal?.throwIfAborted();
      const index=next++;
      parts[index]=await load(index);
      received+=parts[index].size;
      onProgress?.(received/size);
    }
  });
  try {
    await Promise.all(workers);
    signal.throwIfAborted();
    return new Blob(parts,{type:'application/octet-stream'});
  } catch (error) {
    controller.abort();
    await Promise.allSettled(workers);
    throw error;
  } finally {
    parentSignal?.removeEventListener('abort',cancel);
  }
}
