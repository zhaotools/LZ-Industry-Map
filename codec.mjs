// Keep each dated constituent version once. Store row cells in the stable code order.
export function pack({ history, ...batch }) {
  const versions = {},
    sources = [];
  const frames = history.map(({ stocks, industries, rows, ...frame }) => {
    versions[frame.id] ??= { stocks, industries, codes: Object.keys(stocks) };
    const cells = versions[frame.id].codes.map((code) => {
      const r = rows[code];
      if (!r) return null;
      if (!sources.includes(r.source)) sources.push(r.source);
      return [
        r.sub,
        r.weeks,
        r.date === frame.day ? 0 : r.date,
        sources.indexOf(r.source),
      ];
    });
    return { ...frame, cells };
  });
  return { ...batch, format: 1, versions, sources, history: frames };
}
export function unpack(value) {
  if (!value.format) return value;
  const { versions, sources, format, history, ...batch } = value;
  if (format !== 1) throw Error("快照版本不支持");
  return {
    ...batch,
    history: history.map(({ cells, ...frame }) => {
      const { stocks, industries, codes } = versions[frame.id],
        rows = {};
      cells.forEach((cell, i) => {
        if (!cell) return;
        const [sub, weeks, date, source] = cell;
        rows[codes[i]] = {
          stage: Number(sub[1]),
          sub,
          weeks,
          date: date || frame.day,
          source: sources[source],
        };
      });
      return { ...frame, stocks, industries, rows };
    }),
  };
}
