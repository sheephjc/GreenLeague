// Tenhou monthly yaku statistics, January–October 2026. Counts are calculated
// from each month's published win count and percentage, then summed by table size.
// https://cdn.tenhou.net/sc/2026/03/prof.html (prof.js, groups 0 and 16)
const art = {
  天和: { file: "heaven", four: 116, three: 305 },
  地和: { file: "earth", four: 366, three: 223 },
  大三元: { file: "dragon", four: 10892, three: 24414 },
  四暗刻: { file: "crane", four: 13798, three: 47839 },
  四暗刻单骑: { file: "tanki", four: 1895, three: 5222 },
  字一色: { file: "honors", four: 1415, three: 3034 },
  绿一色: { file: "bamboo", four: 384, three: 1460 },
  清老头: { file: "terminals", four: 332, three: 1297 },
  九莲宝灯: { file: "gates", four: 242, three: 1585 },
  纯正九莲宝灯: { file: "gates-pure", four: 17, three: 91 },
  国士无双: { file: "kokushi", four: 9439, three: 55309 },
  国士无双十三面: { file: "kokushi13", four: 146, three: 891 },
  大四喜: { file: "winds-great", four: 157, three: 166 },
  小四喜: { file: "winds-small", four: 3425, three: 2611 },
  四杠子: { file: "kans", four: 6, three: 19 },
};

export function awardArtwork(parts, size) {
  const field = size === 3 ? "three" : "four";
  const chosen = parts.reduce((best, part) => {
    const a = art[part],
      b = art[best];
    return a[field] < b[field] || (a[field] === b[field] && a.file < b.file) ? part : best;
  });
  return "/art/" + art[chosen].file + ".webp";
}
