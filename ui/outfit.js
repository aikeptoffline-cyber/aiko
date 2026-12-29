// What she wears, for both ways of drawing her. Each item fills one slot (a new item replaces the one already there)
// and moves with its layer: head, upper or lower. A mode's item (tape while taped, sunglasses in incognito) wins
// while the mode is on, then your own pick comes back.
const ITEMS = {
  sunglasses: { label: 'Sunglasses', slot: 'eyes', layer: 'head' },
  tape: { label: 'Tape', slot: 'mouth', layer: 'head', mute: true }, // no mouth under there to flap
};
const LAYERS = ['head', 'upper', 'lower'];

/// added(name, item) runs for every new item, changed(worn) when what she wears changes: worn is { name: item }.
export function outfit(added, changed) {
  const items = {}, picked = {}, forced = {}; // picked, forced: slot -> name
  const put = (name, a) => {
    items[name] = { label: a.label ?? name, slot: a.slot ?? name, layer: LAYERS.includes(a.layer) ? a.layer : 'head', mute: !!a.mute,
      src: a.src ?? `sprites/acc-${name}.png` };
    added(name, items[name]);
  };
  const dress = () => changed(Object.fromEntries(Object.entries(items).filter(([name, it]) => (forced[it.slot] ?? picked[it.slot]) === name)));
  const set = (slots) => (name, on) => {
    const slot = items[name]?.slot;
    if (!slot) return;
    if (on) slots[slot] = name;
    else if (slots[slot] === name) delete slots[slot];
    dress();
  };
  for (const [name, a] of Object.entries(ITEMS)) put(name, a);
  return {
    wear: set(forced), // a mode puts an item on or takes it off
    choose: set(picked), // you put an item on or take it off
    // more items: [{ name, label, slot, layer, src }], e.g. your own from her data folder
    add(list) { for (const a of list) put(a.name, a); dress(); },
    wardrobe: () => Object.entries(items).map(([name, it]) => ({ name, label: it.label, slot: it.slot, on: picked[it.slot] === name })),
  };
}
