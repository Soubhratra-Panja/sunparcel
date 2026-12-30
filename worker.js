'use strict';
importScripts('solar.js');
self.onmessage = ({ data }) => {
  const year = Solar.annual(data, (n) => self.postMessage({ progress: n }));
  self.postMessage({ year }, [
    year.means.buffer,
    year.months.buffer,
    year.totals.buffer,
    year.lengths.buffer,
  ]);
};
