// The linked market resident is independent of a visitor’s answers or a speaker being inspected.
export function linkedResident(address = location.href) {
  const id = new URL(address).searchParams.get('person');
  return /^p[1-8]$/.test(id) ? id : null;
}

export function replayAddress(base = location.href) {
  const address = new URL(base);
  const person = linkedResident(address);
  address.search = '';
  if (person) address.searchParams.set('person', person);
  return address;
}
