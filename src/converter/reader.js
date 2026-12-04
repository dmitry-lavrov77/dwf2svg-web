'use strict';

import { inflateRaw } from 'pako';

const PageSize = 2048 * 2048;
const PRELOAD_SIZE = 13525;
const DICT_LEN = 11476;

class W2DReader {
  constructor(data, preloadBuf) {
    this.data = data;
    this.preload = preloadBuf;
    this.pos = 1;
    this.myEof = false;
    this.readMode = 0;
    this.smartStrings = [];
    this.stringPosition = 1;
    this.oldPosition = 1;
    this.lastByte = 0;
    this.readModeChanged = false;
    this.fileVersion = '';
    this.fileVersionPrefix = 0;
    this.fileVersionIndex = 0;
    this.rawPos = 0;
    this.currentTextFormat = 0;
  }

  isWhiteSpace(b) {
    return b === 0x20 || b === 0x0d || b === 0x0a || b === 0x09;
  }

  rawRead() {
    if (this.rawPos >= this.data.length) {
      this.myEof = true;
      return 0;
    }
    return this.data[this.rawPos++];
  }

  skipTrailer() {
    for (let i = 0; i < 6; i++) this.rawRead();
    let version = '';
    for (let i = 0; i < 5; i++) {
      version += String.fromCharCode(this.rawRead());
    }
    if (version[0] === '0') version = version.substring(1);
    this.fileVersion = version;
    this.rawRead();
    const parts = version.split('.');
    this.fileVersionPrefix = parseInt(parts[0], 10) || 0;
    this.fileVersionIndex = parseInt(parts[1], 10) || 0;
    this.pos = this.rawPos + 1;
  }

  smartRead() {
    this.readModeChanged = false;
    let res;
    if (this.readMode === 0) {
      if (this.pos > this.data.length) {
        this.myEof = true;
        res = 0;
        this.lastByte = res;
        return res;
      }
      res = this.data[this.pos - 1];
      this.pos++;
    } else {
      const str = this.smartStrings[this.smartStrings.length - 1];
      res = str.charCodeAt(this.stringPosition - 1);
      this.stringPosition++;
      if (str.length < this.stringPosition) {
        this.smartStrings.pop();
        if (this.smartStrings.length === 0) {
          this.readMode = 0;
          this.readModeChanged = true;
        } else {
          this.stringPosition = this.oldPosition;
        }
      }
    }
    this.lastByte = res;
    return res;
  }

  smartStepBack() {
    if (this.readMode === 0 && this.readModeChanged) {
      this.stringPosition = 1;
      this.smartStrings.push(String.fromCharCode(this.lastByte));
      this.readMode = 1;
    }
    if (this.readMode === 0) {
      this.pos--;
      if (this.pos < 1) this.pos = 1;
    } else {
      this.stringPosition--;
    }
  }

  readS() {
    const a = this.smartRead();
    const b = this.smartRead();
    let v = a | (b << 8);
    if (v & 0x8000) v -= 0x10000;
    return v;
  }

  readUS() {
    const a = this.smartRead();
    const b = this.smartRead();
    return a | (b << 8);
  }

  readL() {
    const a = this.smartRead();
    const b = this.smartRead();
    const c = this.smartRead();
    const d = this.smartRead();
    return a | (b << 8) | (c << 16) | (d << 24);
  }

  readUL() {
    const a = this.smartRead();
    const b = this.smartRead();
    const c = this.smartRead();
    const d = this.smartRead();
    return (a | (b << 8) | (c << 16) | (d << 24)) >>> 0;
  }

  hexDigitToDec(c) {
    const code = c.charCodeAt(0);
    if (code >= 48 && code <= 57) return code - 48;
    if (code >= 65 && code <= 70) return code - 65 + 10;
    if (code >= 97 && code <= 102) return code - 97 + 10;
    return 0;
  }

  convertHexSymbolToInt(c) {
    return this.hexDigitToDec(c);
  }

  convertText(hex) {
    let res = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code =
        (this.hexDigitToDec(hex[i]) << 12) |
        (this.hexDigitToDec(hex[i + 1]) << 8) |
        (this.hexDigitToDec(hex[i + 2]) << 4) |
        this.hexDigitToDec(hex[i + 3]);
      res += String.fromCharCode(code);
    }
    return res;
  }

  preloadAt(i) {
    const idx = i - 1;
    if (idx >= 0 && idx < this.preload.length) return this.preload[idx];
    return 0;
  }

  readTextWide() {
    let res = '';
    let symbol = this.smartRead();
    while (this.isWhiteSpace(symbol) && !this.myEof) symbol = this.smartRead();
    if (symbol === 0x22) {
      while (true) {
        symbol = this.smartRead();
        if (this.myEof || symbol === 0x22) break;
        res += String.fromCharCode(symbol);
      }
      res = this.convertText(res);
    } else if (symbol === 0x27) {
      while (true) {
        symbol = this.smartRead();
        if (this.myEof) break;
        if (symbol === 0x5c) { res += String.fromCharCode(this.smartRead()); continue; }
        if (symbol === 0x27) break;
        res += String.fromCharCode(symbol);
      }
    } else if (symbol !== 0x7b) {
      if (!this.isWhiteSpace(symbol)) res += String.fromCharCode(symbol);
      while (true) {
        symbol = this.smartRead();
        if (this.myEof || this.isWhiteSpace(symbol)) break;
        if (symbol === 0x29) { this.smartStepBack(); break; }
        res += String.fromCharCode(symbol);
      }
    } else {
      const size = this.readUL();
      for (let i = 0; i < size; i++) {
        res += String.fromCharCode(this.readS() & 0xffff);
      }
      this.smartRead();
    }
    return res;
  }

  readText() {
    let res = '';
    let symbol = this.smartRead();
    while (this.isWhiteSpace(symbol) && !this.myEof) symbol = this.smartRead();
    if (symbol === 0x22) {
      this.currentTextFormat = 2;
      while (true) {
        symbol = this.smartRead();
        if (this.myEof || symbol === 0x22) break;
        res += String.fromCharCode(symbol);
      }
      res = this.convertText(res);
    } else if (symbol === 0x27) {
      this.currentTextFormat = 1;
      while (true) {
        symbol = this.smartRead();
        if (this.myEof) break;
        if (symbol === 0x5c) { res += String.fromCharCode(this.smartRead()); continue; }
        if (symbol === 0x27) break;
        res += String.fromCharCode(symbol);
      }
    } else if (symbol !== 0x7b) {
      this.currentTextFormat = 0;
      if (!this.isWhiteSpace(symbol)) res += String.fromCharCode(symbol);
      while (true) {
        symbol = this.smartRead();
        if (this.myEof || this.isWhiteSpace(symbol)) break;
        if (symbol === 0x29) { this.smartStepBack(); break; }
        res += String.fromCharCode(symbol);
      }
    } else {
      this.currentTextFormat = 2;
      const size = this.readUL();
      for (let i = 0; i < size; i++) {
        res += String.fromCharCode(this.readS() & 0xffff);
      }
      this.smartRead();
    }
    return res;
  }

  readInt() {
    let symbol = this.smartRead();
    while ((this.isWhiteSpace(symbol) || symbol === 0x2c) && !this.myEof) symbol = this.smartRead();
    if (this.myEof) return 0;
    let res = symbol - 0x30;
    symbol = this.smartRead();
    while (!this.isWhiteSpace(symbol) && symbol !== 0x29 && symbol !== 0x2c && symbol !== 0x28 && !this.myEof) {
      res = res * 10 + symbol - 0x30;
      symbol = this.smartRead();
    }
    if (symbol === 0x29 || symbol === 0x28) this.smartStepBack();
    return res;
  }

  readIntPair(out) {
    let symbol = this.smartRead();
    while (this.isWhiteSpace(symbol) && !this.myEof) symbol = this.smartRead();
    if (this.myEof) { out.value = 0; return 0; }
    let res = symbol - 0x30;
    let sze = 0;
    symbol = this.smartRead();
    while (!this.isWhiteSpace(symbol) && symbol !== 0x29 && symbol !== 0x28 && !this.myEof) {
      if (symbol !== 0x2c) {
        res = res * 10 + symbol - 0x30;
      } else {
        sze = res;
        res = 0;
      }
      symbol = this.smartRead();
    }
    if (symbol === 0x29 || symbol === 0x28) this.smartStepBack();
    out.value = res;
    return sze;
  }

  unpack() {
    let res = '';
    let compressedDataRun = 0;
    let literalDataRun = 0;
    let offset = 0;
    let mode = 'get_compression_code';
    while (true) {
      if (mode === 'get_compression_code') {
        const symbol = this.smartRead();
        if (symbol === 0) break;
        compressedDataRun = symbol >> 4;
        literalDataRun = symbol & 0x0f;
        if (literalDataRun === 0x0f) mode = 'get_ext_literal_code';
        else mode = 'run_literals';
      } else if (mode === 'get_ext_literal_code') {
        literalDataRun = this.smartRead() + 15;
        mode = 'run_literals';
      } else if (mode === 'run_literals') {
        for (let i = 0; i < literalDataRun; i++) {
          res += String.fromCharCode(this.smartRead());
        }
        if (compressedDataRun === 0x0f) mode = 'get_ext_compression_code';
        else if (compressedDataRun === 0) mode = 'get_compression_code';
        else mode = 'get_offset';
      } else if (mode === 'get_ext_compression_code') {
        compressedDataRun = this.smartRead() + 15;
        mode = 'get_offset';
      } else if (mode === 'get_offset') {
        offset = this.readUS() - res.length;
        mode = 'run_compressed_data';
      } else if (mode === 'run_compressed_data') {
        if (offset < 0) {
          res += res.substr(-offset - 1, compressedDataRun + 3);
        } else {
          for (let i = PRELOAD_SIZE - offset - 2; i <= PRELOAD_SIZE - offset + compressedDataRun; i++) {
            res += String.fromCharCode(this.preloadAt(i));
          }
        }
        mode = 'get_compression_code';
      }
    }
    return res;
  }

  unpackZlib() {
    for (let i = 0; i < 6; i++) this.smartRead();
    const chunks = [];
    while (!this.myEof) {
      chunks.push(this.smartRead());
    }
    this.myEof = false;
    const compressed = Uint8Array.from(chunks);
    const dictionary = this.preload.subarray(0, DICT_LEN);
    let dest = null;
    try {
      dest = inflateRaw(compressed, { dictionary });
    } catch (e) {
      for (let trim = 0; trim < 16 && dest === null; trim++) {
        try {
          dest = inflateRaw(compressed.subarray(0, compressed.length - trim), { dictionary });
        } catch (e2) {
          dest = null;
        }
      }
      if (dest === null) throw new Error((e && e.message) || e || 'Ошибка распаковки (zlib)');
    }
    let res = '';
    for (let i = 0; i < dest.length; i++) {
      res += String.fromCharCode(dest[i]);
    }
    return res;
  }
}

export { W2DReader, PageSize, PRELOAD_SIZE, DICT_LEN };


