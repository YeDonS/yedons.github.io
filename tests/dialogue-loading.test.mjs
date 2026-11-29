import test from 'node:test';
import assert from 'node:assert/strict';
import {gpuLoadStep} from '../advice/dialogue-run.mjs';

test('GPU progress distinguishes completed files from startup, device loading and shader compilation',()=>{
  assert.deepEqual(gpuLoadStep({text:'Start to fetch params',progress:0}),{phase:'weights'});
  assert.deepEqual(gpuLoadStep({text:'Initialization',progress:0}),{phase:'runtime'});
  const step=gpuLoadStep({text:'Fetching param cache[4/62]: 414MB fetched.',progress:.25});
  assert.deepEqual([step.phase,step.files,step.totalFiles,step.loadedBytes,step.totalBytes],
    ['weights',4,62,434046976,1736187904]);
  assert.deepEqual(gpuLoadStep({text:'Loading model from cache[1/62]: 32MB loaded.',progress:.08}),
    {phase:'device',progress:.08});
  assert.deepEqual(gpuLoadStep({text:'Loading GPU shader modules[4/4]: 100% completed',progress:1}),
    {phase:'compile',progress:1});
  assert.deepEqual(gpuLoadStep({text:'Finish loading on WebGPU - apple',progress:1}),{phase:'ready'});
});
