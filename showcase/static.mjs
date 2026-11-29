import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {getContinuityCase} from '../drama/continuity-model.mjs';
import {Preview} from './view.mjs';

const film = getContinuityCase('en');
const recording = JSON.parse(readFileSync(new URL('../advice/dialogue-example-en.json', import.meta.url), 'utf8'));

function sharedSentences(first, second) {
  let prefix = '';
  for (const sentence of first.match(/[^.!?]*[.!?]\s*/g) || []) {
    if (!second.startsWith(prefix + sentence)) break;
    prefix += sentence;
  }
  return prefix;
}

const prefix = sharedSentences(recording.input.original, recording.input.edited);
const modelName = recording.result.model.name.split('-Instruct')[0];
const previews = {
  drama: {
    type: 'drama', title: film.title,
    variants: film.variants.map(({id, title, line, face}) => ({
      id, label: title, line, alternateFace: face !== film.variants[0].face,
      comparison: id === 'original' ? 'Original face & line' : (line === film.variants[0].line ? 'New face · Same line' : 'Same face · New line'),
    })),
  },
  advice: {
    type: 'advice', title: 'After the Talk', modelName,
    variants: ['original', 'edited'].map((id, index) => {
      const branch = recording.result[id];
      const {line, action} = branch.turns[0].morgan;
      return {
        id, label: index === 0 ? 'Offer a correction' : 'Ask Morgan', shared: prefix,
        edit: branch.opening.slice(prefix.length), response: line,
        action: action === 'acknowledge' ? 'Acknowledges' : action.replaceAll('_', ' '),
        sameType: action === recording.result.original.turns[0].morgan.action,
      };
    }),
  },
};

export function renderPreview(type) {
  const data = previews[type];
  if (!data) throw new Error('Unknown project preview: ' + type);
  const markup = renderToString(createElement(Preview, {data}));
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return '<div class="pv-root" data-project-preview><div data-preview-mount>' + markup +
    '</div><script type="application/json">' + json + '</script></div>';
}
