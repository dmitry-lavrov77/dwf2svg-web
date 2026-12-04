import { W2DReader } from './reader.js';

function parseDWF(data, dictionary) {
  if (data.length < 6 || data[0] !== 0x28 || data[1] !== 0x44 || data[2] !== 0x57 ||
      data[3] !== 0x46 || data[4] !== 0x20 || data[5] !== 0x56) {
    throw new Error('Не является W2D/DWF-файлом (заголовок не "(DWF V")');
  }
  const reader = new W2DReader(data, dictionary);
  reader.skipTrailer();

  const state = {
    opcodeList: [],
    layerList: [],
    linkList: [],
    theView: null,
    viewIsSet: false,
    currLayer: null,
    currLink: null,
    currentLinks: [],
    units: '',
    title: '',
    mUnits: [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    layerBase: 0,
    discontinue: false,
    fileVersionPrefix: reader.fileVersionPrefix,
    fileVersionIndex: reader.fileVersionIndex,
    nUnknownLayers: 0,
    currentPointX: 0,
    currentPointY: 0,
  };

  readDWF(reader, state);

  if (!state.theView) {
    state.theView = { left: 0, top: 0, right: 2147483647, bottom: 2147483647 };
  }

  return {
    fileVersionPrefix: state.fileVersionPrefix,
    fileVersionIndex: state.fileVersionIndex,
    units: state.units,
    title: state.title,
    mUnits: state.mUnits,
    opcodes: state.opcodeList,
    layers: state.layerList,
    links: state.linkList,
    theView: state.theView,
  };
}

function readDWF(reader, state) {
  while (!reader.myEof) {
    const symbol = reader.smartRead();
    if (reader.isWhiteSpace(symbol)) continue;
    if (state.discontinue) break;
    skipOpCode(reader, state, symbol);
  }
}

function skipOpCode(reader, state, symbol) {
  if (state.discontinue) return;
  if (symbol === 0x7b) {
    const size = reader.readUL();
    const opcode = reader.readUS();
    skipExtBinaryOpCode(reader, state, opcode, size);
  } else if (symbol === 0x28) {
    let opcodeStr = '';
    while (true) {
      if (reader.isWhiteSpace(symbol)) break;
      opcodeStr += String.fromCharCode(symbol);
      symbol = reader.smartRead();
      if (reader.myEof) break;
      if (symbol === 0x28) {
        skipExtAsciiOpCode(reader, state, '(NestedData');
      }
      if (opcodeStr === '(EndOfDWF' && symbol === 0x29) return;
      if (symbol === 0x29) {
        reader.smartStepBack();
        break;
      }
    }
    skipExtAsciiOpCode(reader, state, opcodeStr);
  } else {
    skipSimpleOpCode(reader, state, symbol);
  }
}

function shiftCurrentPoint(state, a, b, cmode) {
  state.currentPointX = cmode * state.currentPointX + a;
  state.currentPointY = cmode * state.currentPointY + b;
}

function absolutize(state, tp) {
  const cn = tp.className;
  const cmode = tp.cmode;
  const ia = tp.iargs;

  if (cn === 'TLineOpCode') {
    shiftCurrentPoint(state, ia[0], ia[1], cmode);
    ia[0] = state.currentPointX;
    ia[1] = state.currentPointY;
    for (let i = 2; i + 1 < ia.length; i += 2) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  } else if (cn === 'TPolyLineOpCode') {
    for (let i = 1; i + 1 < ia.length; i += 2) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  } else if (cn === 'TPolyTriangleOpCode') {
    for (let i = 1; i + 1 < ia.length; i += 2) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  } else if (cn === 'TCircleOpCode') {
    shiftCurrentPoint(state, ia[0], ia[1], cmode);
    ia[0] = state.currentPointX;
    ia[1] = state.currentPointY;
  } else if (cn === 'TEllipseOpCode') {
    if (!(tp.sargs.length === 1 && tp.sargs[0] === 'a')) {
      shiftCurrentPoint(state, ia[0], ia[1], cmode);
      ia[0] = state.currentPointX;
      ia[1] = state.currentPointY;
    }
  } else if (cn === 'TPolyMarkerOpCode') {
    for (let i = 1; i + 1 < ia.length; i += 2) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  } else if (cn === 'TCurrentPointOpCode') {
    state.currentPointX = ia[0];
    state.currentPointY = ia[1];
  } else if (cn === 'TTextOpCode') {
    if (ia.length === 4) {
      shiftCurrentPoint(state, ia[2], ia[3], cmode);
      ia[2] = state.currentPointX;
      ia[3] = state.currentPointY;
    } else {
      shiftCurrentPoint(state, ia[0], ia[1], cmode);
      ia[0] = state.currentPointX;
      ia[1] = state.currentPointY;
      if (ia.length > 2) {
        shiftCurrentPoint(state, ia[2], ia[3], cmode);
        shiftCurrentPoint(state, ia[4], ia[5], cmode);
        shiftCurrentPoint(state, ia[6], ia[7], cmode);
        shiftCurrentPoint(state, ia[8], ia[9], cmode);
      }
    }
  } else if (cn === 'TContourSetOpCode') {
    const n = ia[0];
    shiftCurrentPoint(state, ia[n + 1], ia[n + 2], cmode);
    ia[n + 1] = state.currentPointX;
    ia[n + 2] = state.currentPointY;
    for (let j = n + 3; j + 1 < ia.length; j += 2) {
      shiftCurrentPoint(state, ia[j], ia[j + 1], cmode);
      ia[j] = state.currentPointX;
      ia[j + 1] = state.currentPointY;
    }
  } else if (cn === 'TGouraudPolyLineOpCode') {
    const delta = cmode === 1 ? 3 : 6;
    for (let i = 1; i + 1 < ia.length; i += delta) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  } else if (cn === 'TGouraudPolyTriangleOpCode') {
    for (let i = 1; i + 1 < ia.length; i += 3) {
      shiftCurrentPoint(state, ia[i], ia[i + 1], cmode);
      ia[i] = state.currentPointX;
      ia[i + 1] = state.currentPointY;
    }
  }
}

function addOpCode(state, tp) {
  absolutize(state, tp);
  for (let i = 0; i < state.currentLinks.length; i++) {
    const wl = state.currentLinks[i];
    const wl1 = {
      id: wl.id,
      name: wl.name,
      alias: wl.alias,
      left: tp.left || 0,
      top: tp.top || 0,
      right: tp.right || 0,
      bottom: tp.bottom || 0,
    };
    if (tp.top > tp.bottom) {
      wl1.right = tp.right;
      wl1.bottom = tp.top;
    } else {
      wl1.left = tp.left;
      wl1.top = tp.top;
      wl1.right = tp.right;
      wl1.bottom = tp.bottom;
    }
    state.linkList.push(wl1);
  }
  state.opcodeList.push(tp);
}

function makeOpCode(className, cmode, state) {
  return {
    className,
    iargs: [],
    sargs: [],
    wstr: '',
    layerId: state.currLayer ? state.currLayer.id : -1,
    cmode,
  };
}

function deleteBrs(txt) {
  let result = '';
  for (let i = 0; i < txt.length; i++) {
    if (txt[i] !== '(' && txt[i] !== ')') result += txt[i];
  }
  return result;
}

function convertHexSymbolToInt(c) {
  const code = c.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 70) return code - 65 + 10;
  if (code >= 97 && code <= 102) return code - 97 + 10;
  return 0;
}

function readIntFromString(strRef) {
  let i = 0;
  let hh = '';
  while (i < strRef.str.length) {
    const c = strRef.str[i];
    i++;
    if (c < '0' || c > '9') {
      if (hh === '') continue;
      else break;
    }
    hh += c;
  }
  strRef.str = strRef.str.substring(i - 1);
  return parseInt(hh, 10) || 0;
}

function mySetBounds(state, bounds) {
  const hh = { str: bounds };
  readIntFromString(hh);
  readIntFromString(hh);
  const x2 = readIntFromString(hh);
  const y2 = readIntFromString(hh);
  readIntFromString(hh);
  readIntFromString(hh);
  readIntFromString(hh);
  readIntFromString(hh);
  const tp = makeOpCode('TCurrentPointOpCode', 0, state);
  tp.iargs.push(x2, y2);
  addOpCode(state, tp);
}

function readAndSetMatrixCell(reader, state, i, j) {
  let aa;
  do {
    aa = deleteBrs(reader.readText()).trim();
  } while (aa === '');
  state.mUnits[i][j] = parseFloat(aa.replace(',', '.'));
}

function addUnits(state, f) {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      state.mUnits[i][j] = f[i * 3 + j];
    }
  }
}

function loadImageOpcode(reader, state) {
  const tp = makeOpCode('TImageOpCode', 0, state);
  tp.sargs.push(reader.readText());
  tp.iargs.push(reader.readInt());
  let symbol = reader.smartRead();
  while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
  symbol = reader.smartRead();
  if (symbol !== 0x28) {
    tp.iargs.push(1);
    reader.smartStepBack();
    reader.smartStepBack();
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out)); // Col
    tp.iargs.push(out.value);               // Row
    tp.iargs.push(reader.readIntPair(out)); // TopLeft x
    tp.iargs.push(out.value);               // TopLeft y
    tp.iargs.push(reader.readIntPair(out)); // BottomRight x
    tp.iargs.push(out.value);               // BottomRight y
  } else {
    tp.iargs.push(0, 0, 0, 0, 0, 0);
  }
  symbol = reader.smartRead();
  while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
  if (symbol === 0x28) {
    symbol = reader.smartRead();
    let isColormap = (symbol === 0x43 || symbol === 0x63);
    let j;
    if (isColormap) {
      while (!reader.isWhiteSpace(reader.smartRead()));
      j = reader.readInt();
      if (j === 0) j = 256;
      tp.iargs.push(j);
      for (let i = 0; i < j; i++) {
        tp.sargs.push(reader.readInt() + ',' + reader.readInt() + ',' + reader.readInt() + ',' + reader.readInt());
      }
      while (symbol !== 0x29) symbol = reader.smartRead();
      symbol = reader.smartRead();
      while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
      if (symbol === 0x28) symbol = reader.smartRead();
      reader.smartStepBack();
    } else {
      reader.smartStepBack();
    }
    j = reader.readInt();
    tp.iargs.push(j); // Size
    symbol = reader.smartRead();
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
    let i = 0;
    let rr = convertHexSymbolToInt(String.fromCharCode(symbol));
    while (i < 2 * j - 1) {
      symbol = reader.smartRead();
      const r1 = convertHexSymbolToInt(String.fromCharCode(symbol));
      const c = String.fromCharCode(symbol);
      if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
        if (rr !== -1) {
          tp.iargs.push(rr * 16 + r1);
          rr = -1;
        } else {
          rr = r1;
        }
        i++;
      }
    }
    symbol = reader.smartRead();
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
  }
  addOpCode(state, tp);
}

function pushDecompressed(reader, str) {
  reader.smartStrings.push(str);
  if (reader.readMode === 0) {
    reader.smartRead();
  } else {
    reader.stringPosition++;
    reader.lastByte = 125;
  }
  reader.oldPosition = reader.stringPosition;
  reader.stringPosition = 1;
  reader.readMode = 1;
  reader.myEof = false;
}

function skipExtBinaryOpCode(reader, state, opcode, size) {
  if (opcode === 666) {
    for (let i = 0; i < size - 7; i++) {
      reader.smartRead();
    }
    reader.smartRead();
    return;
  } else if (opcode === 0x0001) {
    const tp = makeOpCode('TColorMapOpCode', 0, state);
    tp.layerId = -1;
    let c = reader.smartRead();
    if (c === 0) c = 256;
    tp.iargs.push(c);
    for (let i = 0; i < c; i++) {
      const aa = reader.smartRead() + ',' + reader.smartRead() + ',' + reader.smartRead() + ',' + reader.smartRead();
      tp.sargs.push(aa);
    }
    addOpCode(state, tp);
    reader.smartRead();
    return;
  } else if (opcode === 0x0008) {
    const tp = makeOpCode('TImageOpCode', 0, state);
    tp.sargs.push('JPEG');
    tp.iargs.push(0);
    tp.iargs.push(1);
    const c = reader.readUS();
    const r = reader.readUS();
    const x1 = reader.readL();
    const y1 = reader.readL();
    const x2 = reader.readL();
    const y2 = reader.readL();
    const i = reader.readL();
    tp.iargs.push(i);
    tp.iargs.push(c);
    tp.iargs.push(r);
    tp.iargs.push(x1);
    tp.iargs.push(y1);
    tp.iargs.push(x2);
    tp.iargs.push(y2);
    const dsize = reader.readL();
    tp.iargs.push(dsize);
    for (let k = 0; k < dsize; k++) {
      tp.iargs.push(reader.smartRead());
    }
    addOpCode(state, tp);
    reader.smartRead();
    return;
  } else if (opcode === 0x11) {
    const aa = reader.unpackZlib();
    pushDecompressed(reader, aa);
    return;
  } else if (opcode === 0x123 || opcode === 0x10) {
    const aa = reader.unpack();
    pushDecompressed(reader, aa);
    return;
  }

  if (size === 0) return;
  let symbol = 0;
  for (let i = 0; i < size - 2; i++) {
    symbol = reader.smartRead();
  }
  if (symbol !== 0x7d) {
    for (let i = 0; i < size + 1; i++) reader.smartRead();
  }
}

function skipExtAsciiOpCode(reader, state, opcodeStr) {
  if (opcodeStr === '(EndOfDWF') return;

  if (opcodeStr === '(Image' || opcodeStr === '(Group4PNGImage') {
    loadImageOpcode(reader, state);
  }

  if (opcodeStr === '(Units') {
    state.units = reader.readText();
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        readAndSetMatrixCell(reader, state, i, j);
      }
    }
    reader.readText();
    reader.readText();
  }

  if (opcodeStr === '(LineWeight') {
    const tp = makeOpCode('TLineWeightOpCode', 0, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Layer') {
    let lr = null;
    const r1 = reader.readInt() + state.layerBase;
    for (let i = 0; i < state.layerList.length; i++) {
      if (state.layerList[i].id === r1) {
        state.currLayer = state.layerList[i];
        lr = state.currLayer;
        break;
      }
    }
    let aa = '';
    if (lr === null) {
      if (reader.lastByte !== 41) {
        const n = reader.readMode === 0 ? reader.pos : reader.stringPosition;
        aa = reader.readText();
        if (aa === ')') {
          state.nUnknownLayers++;
          aa = ' безымянный слой ' + state.nUnknownLayers;
          if (reader.readMode === 0) reader.pos = n;
          else reader.stringPosition = n;
          reader.lastByte = 41;
        }
      }
      lr = { id: r1, name: aa, visible: true };
      state.currLayer = lr;
      state.layerList.push(lr);
    }
  } else if (opcodeStr === '(View') {
    const out = { value: 0 };
    const l = reader.readIntPair(out);
    const t = out.value;
    const r = reader.readIntPair(out);
    const b = out.value;
    let aa = '';
    if (reader.lastByte !== 41) aa = reader.readText();
    state.theView = { left: l, top: t, right: r, bottom: b, name: aa };
    state.initialView = { left: l, top: t, right: r, bottom: b };
    state.viewIsSet = true;
    const tp = makeOpCode('TViewOpCode', 0, state);
    tp.iargs.push(Math.round(l), Math.round(t), Math.round(r), Math.round(b));
    addOpCode(state, tp);
  } else if (opcodeStr === '(Title') {
    state.title = reader.readText();
  } else if (opcodeStr === '(NamedView') {
    const out = { value: 0 };
    const l = reader.readIntPair(out);
    const t = out.value;
    const r = reader.readIntPair(out);
    const b = out.value;
    const aa = reader.readText();
    const tp = makeOpCode('TNamedViewOpCode', 0, state);
    tp.iargs.push(Math.round(l), Math.round(t), Math.round(r), Math.round(b));
    tp.sargs.push(aa);
    addOpCode(state, tp);
  } else if (opcodeStr === '(Circle') {
    const tp = makeOpCode('TCircleOpCode', 0, state);
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readInt());
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    addOpCode(state, tp);
  } else if (opcodeStr === '(Color') {
    const tp = makeOpCode('TColorOpCode', 0, state);
    tp.layerId = -1;
    tp.iargs.push(reader.readInt(), reader.readInt(), reader.readInt(), reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(ColorMap') {
    const tp = makeOpCode('TColorMapOpCode', 0, state);
    tp.layerId = -1;
    let k = reader.readInt();
    if (k === 0) k = 256;
    tp.iargs.push(k);
    for (let i = 0; i < k; i++) {
      tp.sargs.push(reader.readInt() + ',' + reader.readInt() + ',' + reader.readInt() + ',' + reader.readInt());
    }
    addOpCode(state, tp);
  }
  else if (opcodeStr === '(Ellipse') {
    const tp = makeOpCode('TEllipseOpCode', 0, state);
    tp.sargs.push('a');
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Family') {
    const tp = makeOpCode('TFontFamilyOpCode', 0, state);
    tp.sargs.push(reader.readText());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Pitch') {
    reader.readText();
  } else if (opcodeStr === '(Flags') {
    const tp = makeOpCode('TFontFlagsOpCode', 0, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Rotation') {
    const tp = makeOpCode('TFontRotationOpCode', 0, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Widthscale') {
    reader.readInt();
  } else if (opcodeStr === '(Spacing') {
    reader.readInt();
  } else if (opcodeStr === '(Oblique') {
    reader.readInt();
  } else if (opcodeStr === '(Height') {
    const tp = makeOpCode('TFontHeightOpCode', 0, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Charset') {
    const tp = makeOpCode('TFontCharSetOpCode', 0, state);
    tp.sargs.push(reader.readText());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Style') {
    const tp = makeOpCode('TFontStyleOpCode', 0, state);
    let symbol = reader.smartRead();
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
    if (symbol === 41) { tp.sargs.push(''); addOpCode(state, tp); return; }
    reader.smartStepBack();
    let aa = reader.readText();
    symbol = reader.smartRead();
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
    if (symbol === 41) { tp.sargs.push(aa); addOpCode(state, tp); return; }
    reader.smartStepBack();
    aa = reader.readText();
    tp.sargs.push(aa);
    addOpCode(state, tp);
  } else if (opcodeStr === '(Name') {
    const tp = makeOpCode('TFontNameOpCode', 0, state);
    tp.sargs.push(reader.readText());
    addOpCode(state, tp);
  } else if (opcodeStr === '(FontExtension') {
    const tp = makeOpCode('TFontExtensionOpCode', 0, state);
    tp.sargs.push(reader.readText());
    tp.sargs.push(reader.readText());
    addOpCode(state, tp);
  } else if (opcodeStr === '(Font') {
    let symbol = reader.smartRead();
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
    if (symbol === 41) return;
    skipOpCode(reader, state, symbol);
    while (true) {
      symbol = reader.smartRead();
      if (reader.myEof) break;
      while (symbol !== 40 && symbol !== 41 && !reader.myEof) symbol = reader.smartRead();
      if (reader.myEof) break;
      if (symbol === 40) {
        skipOpCode(reader, state, symbol);
      } else {
        const tp = makeOpCode('TFontOpCode', 0, state);
        addOpCode(state, tp);
        return;
      }
    }
  } else if (opcodeStr === '(Text') {
    const tp = makeOpCode('TTextOpCode', 0, state);
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.wstr = reader.readTextWide();
    addOpCode(state, tp);
  } else if (opcodeStr === '(Author') {
    // not used
  } else if (opcodeStr === '(Copyright') {
    // not used
  } else if (opcodeStr === '(Created') {
    // not used
  } else if (opcodeStr === '(Creator') {
    // not used
  } else if (opcodeStr === '(Comments') {
    // not used
  } else if (opcodeStr === '(Comment') {
    // not used
  } else if (opcodeStr === '(Modified') {
    // not used
  } else if (opcodeStr === '(SourceCreated') {
    // not used
  } else if (opcodeStr === '(SourceFilename') {
    // not used
  } else if (opcodeStr === '(SourceModified') {
    // not used
  } else if (opcodeStr === '(Time') {
    // not used
  } else if (opcodeStr === '(Psswd') {
    // not used
  } else if (opcodeStr === '(Description') {
    // not used
  } else if (opcodeStr === '(Keywords') {
    // not used
  } else if (opcodeStr === '(Background') {
    // not used
  } else if (opcodeStr === '(GourLine') {
    const tp = makeOpCode('TGouraudPolyLineOpCode', 0, state);
    const i = reader.readInt();
    tp.iargs.push(i);
    for (let j = 0; j < i; j++) {
      tp.iargs.push(reader.readInt()); // x
      tp.iargs.push(reader.readInt()); // y
      tp.iargs.push(reader.readInt()); // r
      tp.iargs.push(reader.readInt()); // g
      tp.iargs.push(reader.readInt()); // b
      tp.iargs.push(reader.readInt()); // a
    }
    addOpCode(state, tp);
  } else if (opcodeStr === '(Gouraud') {
    const i = reader.readInt();
    if (i === 3) {
      const tp = makeOpCode('TGouraudPolyLineOpCode', 0, state);
      tp.iargs.push(i);
      for (let j = 0; j < i; j++) {
        tp.iargs.push(reader.readInt());
        tp.iargs.push(reader.readInt());
        tp.iargs.push(reader.readInt());
        tp.iargs.push(reader.readInt());
        tp.iargs.push(reader.readInt());
        tp.iargs.push(reader.readInt());
      }
      addOpCode(state, tp);
    }
  } else if (opcodeStr === '(Contour') {
    const tp = makeOpCode('TContourSetOpCode', 0, state);
    const i = reader.readInt();
    tp.iargs.push(i);
    let k = 0;
    for (let j = 0; j < i; j++) {
      const d = reader.readInt();
      tp.iargs.push(d);
      k += d;
    }
    for (let j = 0; j < k; j++) {
      tp.iargs.push(reader.readInt());
      tp.iargs.push(reader.readInt());
    }
    addOpCode(state, tp);
  } else if (opcodeStr === '(URL') {
    state.currentLinks = [];
    let symbol = 32;
    while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
    if (symbol === 41) return;
    if (reader.fileVersion !== '0.36' && reader.fileVersion !== '') {
      if (symbol !== 40) {
        reader.smartStepBack();
        const i = reader.readInt();
        for (let j = 0; j < state.linkList.length; j++) {
          const wl = state.linkList[j];
          if (wl.id === i) {
            state.currentLinks.push({ id: wl.id, name: wl.name, alias: wl.alias, left: wl.left, top: wl.bottom, right: wl.right, bottom: wl.top });
            break;
          }
        }
      } else {
        while (true) {
          const i = reader.readInt();
          symbol = 32;
          while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
          if (symbol === 41) {
            for (let j = 0; j < state.linkList.length; j++) {
              const wl = state.linkList[j];
              if (wl.id === i) {
                state.currentLinks.push({ id: wl.id, name: wl.name, alias: wl.alias, left: wl.left, top: wl.bottom, right: wl.right, bottom: wl.top });
                break;
              }
            }
            continue;
          }
          reader.smartStepBack();
          const aa = reader.readText();
          const bb = reader.readText();
          state.currentLinks.push({ id: i, name: aa, alias: bb, left: -100, top: -100, right: -100, bottom: -100 });
          if (bb === '' || !(bb[bb.length - 1] === ')' && reader.currentTextFormat === 0)) {
            while (symbol !== 41) symbol = reader.smartRead();
          }
          symbol = 32;
          while (reader.isWhiteSpace(symbol)) symbol = reader.smartRead();
          if (symbol === 41) return;
        }
      }
    }
    if (reader.fileVersion === '0.36' || reader.fileVersion === '') {
      reader.smartStepBack();
      const aa = reader.readText();
      state.currentLinks.push({ id: 0, name: aa, alias: '', left: -100, top: -100, right: -100, bottom: -100 });
    }
  }

  let br = 1;
  let qw = 0;
  let hh = '';
  while (true) {
    if (br === 0 && hh.indexOf('(Bounds') !== -1) mySetBounds(state, hh);
    if (br === 0 || opcodeStr === 'NestedData)') break;
    const s = reader.smartRead();
    if (reader.myEof) break;
    hh += String.fromCharCode(s);
    if (qw === 1 && s === 0x5c) {
      reader.smartRead();
      continue;
    }
    if (s === 0x27) {
      if (qw === 1) { qw = 0; continue; }
      else { qw = 1; continue; }
    }
    if (qw === 1) continue;
    if (s === 0x28) br++;
    else if (s === 0x29) br--;
    else if (s === 0x7b) {
      const size = reader.readUL();
      const opcode = reader.readUS();
      skipExtBinaryOpCode(reader, state, opcode, size);
    }
  }
}

function skipSimpleOpCode(reader, state, opcode) {
  if (state.discontinue) return;

  function count() {
    let sze = reader.smartRead();
    if (sze === 0) sze = reader.readUS() + 256;
    return sze;
  }

  if (opcode === 0x4c) {
    const tp = makeOpCode('TLineOpCode', 0, state);
    tp.sargs.push('a');
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    addOpCode(state, tp);
  } else if (opcode === 0x54) {
    const tp = makeOpCode('TPolyTriangleOpCode', 0, state);
    tp.sargs.push('a');
    const sze = reader.readInt();
    tp.iargs.push(sze);
    const out = { value: 0 };
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readIntPair(out));
      tp.iargs.push(out.value);
    }
    addOpCode(state, tp);
  } else if (opcode === 0x50) {
    const tp = makeOpCode('TPolyLineOpCode', 0, state);
    tp.sargs.push('a');
    const sze = reader.readInt();
    tp.iargs.push(sze);
    const out = { value: 0 };
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readIntPair(out));
      tp.iargs.push(out.value);
    }
    addOpCode(state, tp);
  } else if (opcode === 0x02) {
    const tp = makeOpCode('TBezierOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readS());
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x03) {
    const tp = makeOpCode('TColorOpCode', 1, state);
    tp.layerId = -1;
    tp.iargs.push(reader.smartRead(), reader.smartRead(), reader.smartRead(), reader.smartRead());
    addOpCode(state, tp);
  } else if (opcode === 0x06) {
    const tp = makeOpCode('TFontOpCode', 1, state);
    if (state.fileVersionPrefix === 0 && state.fileVersionIndex < 31) {
      const tmp = reader.smartRead();
      let aa = '';
      for (let i = 0; i < tmp; i++) {
        aa += String.fromCharCode(reader.smartRead());
      }
      tp.iargs.push(1);
      tp.sargs.push(aa);
      reader.smartRead();
      reader.readUL();
      reader.readUL();
      for (let i = 0; i < 10; i++) tp.iargs.push(0);
    } else {
      const sze = reader.readUS();
      tp.iargs.push(sze);
      if (sze & 0x0001) { tp.iargs.push(1); tp.sargs.push(reader.readText()); }
      else tp.iargs.push(0);
      if (sze & 0x0002) { tp.iargs.push(1); tp.iargs.push(reader.smartRead()); }
      else tp.iargs.push(0);
      if (sze & 0x0004) { tp.iargs.push(1); tp.iargs.push(reader.smartRead()); }
      else tp.iargs.push(0);
      if (sze & 0x0008) { tp.iargs.push(1); tp.iargs.push(reader.smartRead()); }
      else tp.iargs.push(0);
      if (sze & 0x0010) { tp.iargs.push(1); tp.iargs.push(reader.smartRead()); }
      else tp.iargs.push(0);
      if (sze & 0x0020) { tp.iargs.push(1); tp.iargs.push(reader.readUL()); }
      else tp.iargs.push(0);
      if (sze & 0x0040) { tp.iargs.push(1); tp.iargs.push(reader.readUS()); }
      else tp.iargs.push(0);
      if (sze & 0x0080) { tp.iargs.push(1); tp.iargs.push(reader.readUS()); }
      else tp.iargs.push(0);
      if (sze & 0x0100) { tp.iargs.push(1); tp.iargs.push(reader.readUS()); }
      else tp.iargs.push(0);
      if (sze & 0x0200) { tp.iargs.push(1); tp.iargs.push(reader.readUS()); }
      else tp.iargs.push(0);
      if (sze & 0x0400) { tp.iargs.push(1); tp.iargs.push(reader.readUL()); }
      else tp.iargs.push(0);
    }
    addOpCode(state, tp);
  } else if (opcode === 0x07) {
    const tp = makeOpCode('TGouraudPolyTriangleOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readUL());
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readUL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x0b) {
    const tp = makeOpCode('TContourSetOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    const szes = [];
    for (let i = 0; i < sze; i++) {
      const s1 = count();
      szes.push(s1);
      tp.iargs.push(s1);
    }
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readS());
    for (let i = 0; i < sze; i++) {
      for (let j = 0; j < szes[i]; j++) {
        tp.iargs.push(reader.readS());
        tp.iargs.push(reader.readS());
      }
    }
    addOpCode(state, tp);
  } else if (opcode === 0x0c) {
    const tp = makeOpCode('TLineOpCode', 1, state);
    tp.iargs.push(reader.readS(), reader.readS(), reader.readS(), reader.readS());
    addOpCode(state, tp);
  } else if (opcode === 0x0e) {
    const tp = makeOpCode('TObjectNodeOpCode', 1, state);
    addOpCode(state, tp);
  } else if (opcode === 0x10) {
    const tp = makeOpCode('TPolyLineOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x11) {
    const tp = makeOpCode('TGouraudPolyLineOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readUL());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readUL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x12) {
    const tp = makeOpCode('TCircleOpCode', 1, state);
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readS());
    tp.iargs.push(reader.readUS());
    addOpCode(state, tp);
  } else if (opcode === 0x14) {
    const tp = makeOpCode('TPolyTriangleOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x17) {
    const tp = makeOpCode('TLineWeightOpCode', 1, state);
    tp.iargs.push(reader.readL());
    addOpCode(state, tp);
  } else if (opcode === 0x18) {
    const tp = makeOpCode('TTextOpCode', 1, state);
    if (state.fileVersionPrefix === 0 && state.fileVersionIndex < 31) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      const sze = count();
      let waa = '';
      for (let i = 0; i < sze; i++) {
        waa += String.fromCharCode(reader.readUS());
      }
      tp.wstr = waa;
    } else {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.wstr = reader.readTextWide();
      let sze = count();
      if (sze !== 1) { /* empty loop */ }
      sze = count();
      if (sze !== 1) { /* empty loop */ }
      for (let i = 0; i < 8; i++) tp.iargs.push(reader.readL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x43) {
    const tp = makeOpCode('TColorOpCode', 0, state);
    tp.layerId = -1;
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcode === 0x45) {
    const tp = makeOpCode('TEllipseOpCode', 0, state);
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    addOpCode(state, tp);
  } else if (opcode === 0x46) {
    const tp = makeOpCode('TFillModeOpCode', 1, state);
    tp.layerId = -1;
    tp.iargs.push(1);
    addOpCode(state, tp);
  } else if (opcode === 0x47) {
    const tp = makeOpCode('TMarkerGlyphOpCode', 0, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcode === 0x4d) {
    const tp = makeOpCode('TPolyMarkerOpCode', 0, state);
    const sze = reader.readInt();
    tp.iargs.push(sze);
    const out = { value: 0 };
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readIntPair(out));
      tp.iargs.push(out.value);
    }
    addOpCode(state, tp);
  } else if (opcode === 0x4e) {
    const tp = makeOpCode('TObjectNodeOpCode', 1, state);
    tp.iargs.push(reader.readUL());
    addOpCode(state, tp);
  } else if (opcode === 0x4f) {
    const tp = makeOpCode('TCurrentPointOpCode', 0, state);
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readUL());
    addOpCode(state, tp);
  } else if (opcode === 0x52) {
    const tp = makeOpCode('TCircleOpCode', 0, state);
    const out = { value: 0 };
    tp.iargs.push(reader.readIntPair(out));
    tp.iargs.push(out.value);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcode === 0x53) {
    const tp = makeOpCode('TMarkerSizeOpCode', 1, state);
    tp.iargs.push(reader.readInt());
    addOpCode(state, tp);
  } else if (opcode === 0x56) {
    const tp = makeOpCode('TVisibilityOpCode', 1, state);
    tp.iargs.push(1);
    addOpCode(state, tp);
  } else if (opcode === 0x63) {
    const tp = makeOpCode('TColorOpCode', 1, state);
    tp.layerId = -1;
    tp.iargs.push(reader.smartRead());
    addOpCode(state, tp);
  } else if (opcode === 0x65) {
    const tp = makeOpCode('TEllipseOpCode', 1, state);
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readUS());
    tp.iargs.push(reader.readUS());
    tp.iargs.push(reader.readUS());
    addOpCode(state, tp);
  } else if (opcode === 0x66) {
    const tp = makeOpCode('TFillModeOpCode', 1, state);
    tp.layerId = -1;
    tp.iargs.push(0);
    addOpCode(state, tp);
  } else if (opcode === 0x67) {
    const tp = makeOpCode('TGouraudPolyTriangleOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readUL());
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readUL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x6b) {
    const tp = makeOpCode('TContourSetOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    const szes = [];
    for (let i = 0; i < sze; i++) {
      const s1 = count();
      szes.push(s1);
      tp.iargs.push(s1);
    }
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    for (let i = 0; i < sze; i++) {
      for (let j = 0; j < szes[i]; j++) {
        tp.iargs.push(reader.readL());
        tp.iargs.push(reader.readL());
      }
    }
    addOpCode(state, tp);
  } else if (opcode === 0x6c) {
    const tp = makeOpCode('TLineOpCode', 1, state);
    tp.iargs.push(reader.readL(), reader.readL(), reader.readL(), reader.readL());
    addOpCode(state, tp);
  } else if (opcode === 0x6d) {
    const tp = makeOpCode('TPolyMarkerOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x6e) {
    const tp = makeOpCode('TObjectNodeOpCode', 1, state);
    tp.iargs.push(reader.readS());
    addOpCode(state, tp);
  } else if (opcode === 0x70) {
    const tp = makeOpCode('TPolyLineOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x71) {
    const tp = makeOpCode('TGouraudPolyLineOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readUL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readUL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x72) {
    const tp = makeOpCode('TCircleOpCode', 1, state);
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readUL());
    addOpCode(state, tp);
  } else if (opcode === 0x73) {
    const tp = makeOpCode('TMarkerSizeOpCode', 1, state);
    tp.iargs.push(reader.readUL());
    addOpCode(state, tp);
  } else if (opcode === 0x74) {
    const tp = makeOpCode('TPolyTriangleOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x76) {
    const tp = makeOpCode('TVisibilityOpCode', 1, state);
    tp.iargs.push(0);
    addOpCode(state, tp);
  } else if (opcode === 0x77) {
    const tp = makeOpCode('TTexturedPolytriangleOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x78) {
    const tp = makeOpCode('TTextOpCode', 1, state);
    if (state.fileVersionPrefix === 0 && state.fileVersionIndex < 31) {
      reader.readUS();
      reader.readUS();
      reader.readL();
      reader.readUS();
      let sze = count();
      for (let i = 0; i < sze - 2; i++) {
        if (reader.smartRead() === 0) reader.readUS();
      }
      sze = count();
      for (let i = 0; i < sze - 2; i++) {
        if (reader.smartRead() === 0) reader.readUS();
      }
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      for (let i = 0; i < 8; i++) reader.readL();
      sze = count();
      let waa = '';
      for (let i = 0; i < sze; i++) {
        waa += String.fromCharCode(reader.readUS());
      }
      tp.wstr = waa;
    } else {
      tp.iargs.push(reader.readL());
      tp.iargs.push(reader.readL());
      tp.wstr = reader.readTextWide();
    }
    addOpCode(state, tp);
  } else if (opcode === 0x87) {
    const tp = makeOpCode('TMarkerGlyphOpCode', 1, state);
    tp.iargs.push(reader.readUS());
    addOpCode(state, tp);
  } else if (opcode === 0x8c) {
    const tp = makeOpCode('TLineOpCode', 1, state);
    const sze = reader.smartRead();
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS(), reader.readS(), reader.readS(), reader.readS());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x8d) {
    const tp = makeOpCode('TPolyMarkerOpCode', 1, state);
    const sze = count();
    tp.iargs.push(sze);
    for (let i = 0; i < sze; i++) {
      tp.iargs.push(reader.readS());
      tp.iargs.push(reader.readS());
    }
    addOpCode(state, tp);
  } else if (opcode === 0x92) {
    const tp = makeOpCode('TCircleOpCode', 1, state);
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readL());
    tp.iargs.push(reader.readUL());
    tp.iargs.push(reader.readUS());
    tp.iargs.push(reader.readUS());
    addOpCode(state, tp);
  } else if (opcode === 0xac) {
    const sze = count();
    for (let i = 0; i < state.layerList.length; i++) {
      if (state.layerList[i].id === sze) {
        state.currLayer = state.layerList[i];
        break;
      }
    }
  }
  // else: unknown opcode (Delphi calls StreamError and continues)
}

export { parseDWF };

