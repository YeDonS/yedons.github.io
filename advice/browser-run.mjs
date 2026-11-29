import {normalizeIntervention, simulateIntervention} from './intervention.mjs';
import {withBrowserModel} from './browser-engine.mjs';
import {lang} from '../lab-ui/language.mjs';

const comparisonCache = new Map();

export async function runBrowserIntervention(replay, input, {onProgress, signal} = {}) {
  const outputLanguage = lang();
  const intervention = normalizeIntervention(replay, input);
  onProgress?.('Preparing the browser model…');
  return withBrowserModel(({model,infer}) => simulateIntervention(replay, intervention, {
    model,infer,signal,comparisonCache,outputLanguage,
    onProgress:({key,calls}) => onProgress?.('Browser model · decision '+calls+' · '+key),
  }), {signal,onProgress:message => onProgress?.(message.text)});
}
