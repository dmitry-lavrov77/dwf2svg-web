import { parseDWF } from './parser.js';
import { SvgWriter } from './svg.js';

// Convert a W2D (DWF) byte stream to an SVG string.
// `data` and `dictionary` are Uint8Array.
export function convertToSvg(data, dictionary) {
  const doc = parseDWF(data, dictionary);

  const view = doc.theView;
  const svg = new SvgWriter(view.left, view.top, view.right, view.bottom);

  if (doc.title) {
    svg.SaveTitle(doc.title);
  }

  svg.StartUnitsDefs();
  svg.AddUnitsTextValue(doc.units || '');
  svg.StartUnitsMatrix();
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      svg.AddUnitsMatrixCell(i, j, doc.mUnits[i][j]);
    }
  }
  svg.EndUnitsMatrix();
  svg.AddConvenientMatrix();
  svg.AddDWG2SVG();
  svg.EndUnitsDefs();

  svg.StartLayerDefs();
  for (const layer of doc.layers) {
    svg.addLayer(layer.id, layer.name || '');
  }
  svg.StopLayerDefs();

  for (const op of doc.opcodes) {
    svg.iargs = op.iargs.slice();
    svg.sargs = op.sargs.slice();
    svg.wstr = op.wstr;
    svg.cmode = op.cmode;
    if (op.layerId !== -1) {
      svg.execOpCode(op.className, op.layerId);
    } else {
      svg.execOpCode(op.className, -1);
    }
  }

  svg.CloseLayer();
  for (const link of doc.links) {
    svg.SaveLink(link.name || '', link.alias || '', link.left, link.top, link.right, link.bottom);
  }

  return svg.flush();
}
