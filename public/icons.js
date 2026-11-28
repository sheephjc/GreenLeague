const shapes = {
  edit: '<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  tile: '<rect x="7" y="3" width="13" height="17" rx="2"/><path d="m4 7-1 13a2 2 0 0 0 2 2h10m-2-15v9m-3-6 3 2 3-3"/>',
  people:
    '<circle cx="9" cy="8" r="3.2"/><path d="M2 20v-2c0-5 14-5 14 0v2m0-15a3.3 3.3 0 0 1 0 6m2 3c3 .5 4 2 4 5"/>',
  trophy:
    '<path d="M7 4h10v5a5 5 0 0 1-10 0zm0 2H3v2a4 4 0 0 0 5 4m9-6h4v2a4 4 0 0 1-5 4m-4 2v5m-4 2h8"/>',
  crown: '<path d="m3 7 5 4 4-7 4 7 5-4-2 11H5zm3 14h12"/>',
  medal: '<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7"/>',
  history:
    '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4m8-4v4M4 9h16m-12 4h8m-8 4h5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  chart: '<path d="M3 21h18M5 18v-6h3v6m3 0V4h3v14m3 0V8h3v10"/>',
  book: '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  person: '<circle cx="9" cy="8" r="3.2"/><path d="M2 20v-2c0-5 13-5 13 0v2m4-13v6m-3-3h6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  flag: '<path d="M5 22V4c5-4 9 3 15 0v11c-6 3-10-4-15 0"/>',
  ink: '<path d="m12 2 8 8-8 12-8-12zM4 10h16m-8-8-3 8 3 12 3-12z"/>',
};
export const icon = (key, sz = 18) =>
  '<svg class="ico" width="' +
  sz +
  '" height="' +
  sz +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  (shapes[key] || "") +
  "</svg>";
