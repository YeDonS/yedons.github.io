import {createElement as h, useState} from 'react';

function Controls({data, onChange}) {
  const groupName = 'pv-' + data.type;
  return h('fieldset', {className: 'pv-controls'},
    h('legend', {className: 'pv-sr'}, data.type === 'drama' ? 'Choose a cut of Last Bus' : 'Choose Avery’s opening'),
    data.variants.map((variant, index) => h('label', {key: variant.id},
      h('input', {type: 'radio', name: groupName, value: variant.id, defaultChecked: index === 0, onChange: () => onChange(variant.id)}),
      h('span', null, variant.label)
    )));
}

function Film({data, choice, Evidence}) {
  return h('div', {className: 'pv-film-frame'},
    h('div', {className: 'pv-face-original', 'aria-hidden': 'true'}),
    h('div', {className: 'pv-face-alternate', 'aria-hidden': 'true'}),
    h('div', {className: 'pv-film-shade'}),
    data.variants.map(variant => h('div', {key: variant.id, className: 'pv-cut', 'data-version': variant.id},
      h('div', {className: 'pv-topline'}, h('i', null, data.title), h('span', null, variant.comparison)),
      h('div', {className: 'pv-caption'},
        h('span', {className: 'pv-speaker'}, 'Aya'),
        h(Evidence, {active: choice.id === variant.id && (choice.prior === 'rewrite' || choice.id === 'rewrite')},
          h('p', null, '“' + variant.line + '”'))
      ),
      h('span', {className: 'pv-sr'}, variant.alternateFace ? 'A different actor’s face at the bus window.' : 'Aya at the bus window.')
    )));
}

function Dialogue({data, choice, Evidence}) {
  return h('div', {className: 'pv-transcript'},
    h('div', {className: 'pv-topline'}, h('i', null, data.title), h('span', null, 'Round 1')),
    h('div', {className: 'pv-sheet'},
      data.variants.map(variant => h('div', {key: variant.id, className: 'pv-exchange', 'data-version': variant.id},
        h('div', {className: 'pv-turn pv-opening'},
          h('span', {className: 'pv-speaker'}, 'Avery'),
          h(Evidence, {active: choice.id === variant.id && !!choice.prior},
            h('p', null, variant.shared, h('strong', null, variant.edit)))),
        h('div', {className: 'pv-turn'},
          h('div', {className: 'pv-attribution'}, h('span', {className: 'pv-speaker'}, 'Morgan'), h('span', null, 'Recorded model reply')),
          h(Evidence, {active: choice.id === variant.id && !!choice.prior, delay: .07},
            h('p', null, variant.response))),
        h('div', {className: 'pv-coding'},
          h('span', null, data.modelName),
          h('span', null, variant.id === 'original' ? 'Model label · ' : (variant.sameType ? 'Same model label · ' : 'Changed model label · '), h('b', null, variant.action)))
      ))));
}

function PlainFrame({children}) {
  return h('div', {className: 'pv-stage'}, children);
}

function PlainEvidence({children}) {
  return h('div', null, children);
}

export function Preview({data, Motion = PlainFrame, Evidence = PlainEvidence}) {
  const [choice, setChoice] = useState({id: data.variants[0].id, prior: null});
  const choose = id => setChoice(current => id === current.id ? current : {id, prior: current.id});
  return h('div', {className: 'pv pv-' + data.type},
    h(Motion, {type: data.type, selected: choice.id}, h(data.type === 'drama' ? Film : Dialogue, {data, choice, Evidence})),
    h(Controls, {data, onChange: choose})
  );
}
