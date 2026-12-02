// Worker : peint une planète sans bloquer l'affichage.
import {paint} from './paint.js';

self.onmessage = e => {
  const {id, p, W, H, segW, segH} = e.data;
  const r = paint(p, W, H, segW, segH);
  self.postMessage({id, ...r}, [r.col.buffer, r.hgt.buffer, r.cld.buffer, r.rel.buffer]);
};
