const endpoint = new URL('./face-study-v1.json', import.meta.url);

export async function loadFaceStudy() {
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error('Could not load the face study');
  return response.json();
}

function seededRandom(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(values, random) {
  const result = [...values];
  for (let last = result.length - 1; last > 0; last--) {
    const next = Math.floor(random() * (last + 1));
    [result[last], result[next]] = [result[next], result[last]];
  }
  return result;
}

// Two independently measured wardrobe pairs, with visually similar alternatives
// from the gallery. A seed determines the whole set, its lettering and the first pair.
export function makeFaceSet(data, seed, {collection='mixed', difficulty='near'} = {}) {
  const random = seededRandom(seed);
  const choose = values => values[Math.floor(random() * values.length)];
  const cast = new Map();
  const gallery = [];
  data.nodes.forEach((node, index) => {
    if (node.identity.startsWith('c')) {
      if (!cast.has(node.identity)) cast.set(node.identity, []);
      cast.get(node.identity).push(index);
    } else gallery.push(index);
  });
  const score = (i, j) => data.scores[Math.min(i,j)][Math.abs(i-j) - 1] / data.scale;
  const nearest = (i, candidates) => candidates.filter(j => j !== i)
    .sort((a,b) => score(i,b) - score(i,a));
  const groups = shuffled(cast.values(), random);
  function pickAlternatives(anchor, candidates, count) {
    const ranked = nearest(anchor, candidates);
    const limit = difficulty === 'closest' ? count : difficulty === 'near' ? count * 4 : ranked.length;
    return shuffled(ranked.slice(0, limit), random).slice(0, count);
  }
  function sample() {
    if (collection === 'library') {
      const anchor = choose(gallery);
      return [anchor, ...pickAlternatives(anchor, gallery, 7)];
    }
    if (collection === 'costume') {
      const anchor = groups[0];
      const closestToAnchor = group => Math.max(...anchor.flatMap(a => group.map(b => score(a, b))));
      const ranked = groups.slice(1).sort((a,b) => closestToAnchor(b) - closestToAnchor(a));
      const limit = difficulty === 'closest' ? 3 : difficulty === 'near' ? 4 : ranked.length;
      return [...anchor, ...shuffled(ranked.slice(0, limit), random).slice(0, 3).flat()];
    }
    const [first, second, third] = groups;
    const wardrobe = [...first, ...second, choose(third)];
    if (difficulty !== 'near') {
      return [...wardrobe, ...pickAlternatives(choose(wardrobe), gallery, 3)];
    }
    // Keep the original faces-v1 random draws in order so existing links
    // reproduce the same eight stills, labels, selected pair and cosine.
    const anchor = choose(nearest(choose(wardrobe), gallery).slice(0, 12));
    const neighbor = choose(nearest(anchor, gallery).slice(0, 6));
    const extra = choose(gallery.filter(i => i !== anchor && i !== neighbor));
    return [...wardrobe, anchor, neighbor, extra];
  }
  const indices = shuffled(sample(), random);
  const nodes = indices.map((sourceIndex, index) => {
    const letter = String.fromCharCode(65 + index);
    return {...data.nodes[sourceIndex], labelEn:`Still ${letter}`, labelZh:`剧照 ${letter}`};
  });
  const edges = [], same = [], different = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const edge = {id:[a.id,b.id].sort().join('~'), a:a.id, b:b.id,
        score:score(indices[i],indices[j])};
      edges.push(edge);
      (a.identity === b.identity ? same : different).push(edge);
    }
  }
  const ranked = different.sort((a,b) => b.score - a.score);
  const starters = difficulty === 'closest' ? ranked.slice(0, 2)
    : difficulty === 'near' ? ranked.slice(0, 5) : ranked;
  const defaultEdge = choose(random() < 0.5 && same.length ? same : starters);
  return {nodes, edges, defaultEdgeId:defaultEdge.id};
}

export function pairForModel(set, edge, seed) {
  const left = set.nodes.find(node => node.id === edge.a).identity;
  const right = set.nodes.find(node => node.id === edge.b).identity;
  // An explicit scenario heuristic for fictional residents' impressions.
  // Human response counts never use this quantity.
  const cue = Math.max(-0.8, Math.min(0.8, (edge.score - 0.3) * 1.5));
  return {seed, left, right, same:left === right, cue, similarity:edge.score,
    costume:left.startsWith('c') && right.startsWith('c')};
}
