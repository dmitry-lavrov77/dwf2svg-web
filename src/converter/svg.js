'use strict';

import { DEFAULT_CMAP } from './colormap.js';

class SvgWriter {
  constructor(minX, minY, maxX, maxY) {
    this.content = [];
    this.minX = Math.round(minX);
    this.minY = Math.round(minY);
    this.maxX = Math.round(maxX);
    this.maxY = Math.round(maxY);
    this.scaling = 1;
    this.layerOpened = false;
    this.rotallowed = true;
    this.mark_each = true;
    this.visibility = true;
    this.scale_lines = false;
    this.color = 'black';
    this.lineweight = '1.5';
    this.attribute_line = '';
    this.fill = false;
    this.cmode = 0;
    this.iargs = [];
    this.sargs = [];
    this.wstr = '';
    this.fontname = 'Arial';
    this.fontname2 = 'Arial';
    this.fontsize = 0;
    this.fontbold = false;
    this.fontitalic = false;
    this.fontescapement = 0;
    this.CMap = [];
    this.LayerCount = 0;
    this.LayersEnabled = false;
    this.LayersIds = [];
    this.LayersParts = [];
    this.curLayerId = -1;
    this.matrix = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];

    if (this.maxX - this.minX > 50000 || this.maxY - this.minY > 50000) {
      let tt = this.maxX - this.minX;
      if (tt < this.maxY - this.minY) tt = this.maxY - this.minY;
      this.scaling = tt / 50000;
    }

    this.add(
      '<svg width="100%" height="100%" viewBox="0 0 ' +
        this.fmt((this.maxX - this.minX) / this.scaling) + ' ' +
        this.fmt((this.maxY - this.minY) / this.scaling) +
        '" xmlns="http://www.w3.org/2000/svg"  xmlns:xlink="http://www.w3.org/1999/xlink">'
    );
    this.attribute_line = this.makeAttributeLine();
    if (!this.mark_each) this.add('<g ' + this.attribute_line + '>');
  }

  add(s) {
    this.content.push(s);
  }

  fmt(n) {
    if (Number.isInteger(n)) return String(n);
    let s = n.toString();
    if (s.indexOf('e') !== -1 || s.indexOf('E') !== -1) {
      s = n.toFixed(6).replace(/\.?0+$/, '');
    }
    return s;
  }

  x(v) {
    return this.fmt(v / this.scaling - this.minX / this.scaling);
  }

  y(v) {
    return this.fmt(this.maxY / this.scaling - v / this.scaling);
  }

  htmlEncode(w) {
    let res = '';
    for (let i = 0; i < w.length; i++) {
      const k = w.charCodeAt(i);
      if (k < 127 && k !== 38 && k !== 60) res += w[i];
      else res += '&#' + k + ';';
    }
    return res;
  }

  hex2(v) {
    return v.toString(16).toUpperCase().padStart(2, '0');
  }

  StartUnitsDefs() {
    this.add('<g id="UnitsDefs">');
    this.add('<g id="WhipToSVG_minx"><desc>' + this.minX + '</desc></g>');
    this.add('<g id="WhipToSVG_maxx"><desc>' + this.maxX + '</desc></g>');
    this.add('<g id="WhipToSVG_miny"><desc>' + this.minY + '</desc></g>');
    this.add('<g id="WhipToSVG_maxy"><desc>' + this.maxY + '</desc></g>');
    this.add('<g id="WhipToSVG_scaling"><desc>' + this.fmt(this.scaling) + '</desc></g>');
    this.add('<desc>[[' + this.minX + ',' + this.minY + '],[' + this.maxX + ',' + this.maxY + ']]</desc>');
  }

  AddUnitsTextValue(u) {
    this.add('<g id="UnitsTextValue"><desc>');
    this.add(this.htmlEncode(u));
    this.add('</desc></g>');
  }

  StartUnitsMatrix() {
    this.add('<g id="UnitsMatrix">');
  }

  AddUnitsMatrixCell(i, j, v) {
    this.matrix[i][j] = v;
    this.add('<g id="UnitsMatrixCell_' + i + '_' + j + '">');
    this.add('<desc>' + this.fmt(v) + '</desc>');
    this.add('</g>');
  }

  EndUnitsMatrix() {
    let h = '<desc>[';
    for (let i = 0; i < 4; i++) {
      if (i > 0) h += ',';
      h += '[';
      for (let j = 0; j < 4; j++) {
        if (j > 0) h += ',';
        h += this.fmt(this.matrix[i][j]);
      }
      h += ']';
    }
    h += ']</desc></g>';
    this.add(h);
  }

  AddConvenientMatrix() {
    const vals = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        vals.push(this.fmt(this.matrix[i][j]));
      }
    }
    this.add('<g id="ConvenientMatrix">');
    this.add('<desc>[' + vals.join(',') + ']</desc>');
    this.add("</g>");
  }

  AddDWG2SVG() {
    const m = this.matrix;
    const minX = this.minX;
    const maxY = this.maxY;
    const vals = [];
    for (let i = 0; i < 4; i++) {
      vals.push(this.fmt(m[i][0] - m[i][3] * minX));
      vals.push(this.fmt(-m[i][1] + m[i][3] * maxY));
      vals.push(this.fmt(m[i][2]));
      vals.push(this.fmt(m[i][3]));
    }
    this.add('<g id="DWG2SVG">');
    this.add('<desc>[' + vals.join(',') + ']</desc>');
    this.add("</g>");
  }

  EndUnitsDefs() {
    this.add('</g>');
  }

  SaveTitle(text) {
    this.add('<title>');
    this.add(this.htmlEncode(text));
    this.add('</title>');
  }

  StartLayerDefs() {
    this.add('<g id="LayerDefs">');
    this.LayersEnabled = true;
    this.LayersIds = [];
    this.LayersParts = [];
    this.curLayerId = -1;
  }

  addLayer(id, name) {
    if (!this.LayersEnabled) return;
    const aa = this.htmlEncode(name);
    let hh = '<g id="Layer_' + id + '">';
    hh = hh.trimEnd() + '<desc>' + aa + '</desc></g>';
    this.add(hh);
    this.LayerCount++;
    this.LayersIds.push(id);
    this.LayersParts.push(0);
  }

  StopLayerDefs() {
    if (!this.LayersEnabled) return;
    this.add('</g>');
  }

  execOpCode(cn, lid) {
    if (lid !== -1) {
      if (this.curLayerId === -1) {
        for (let i = 0; i < this.LayersIds.length; i++) {
          if (lid === this.LayersIds[i]) {
            const j = this.LayersParts[i];
            this.add('<g id="Layer_' + lid + '_' + j + '">');
            this.LayersParts[i] = j + 1;
            this.layerOpened = true;
            break;
          }
        }
      } else if (this.curLayerId !== lid) {
        this.add('</g>');
        this.layerOpened = false;
        for (let i = 0; i < this.LayersIds.length; i++) {
          if (lid === this.LayersIds[i]) {
            const j = this.LayersParts[i];
            this.add('<g id="Layer_' + lid + '_' + j + '">');
            this.LayersParts[i] = j + 1;
            this.layerOpened = true;
            break;
          }
        }
      }
    } else if (this.curLayerId !== -1) {
      this.add('</g>');
      this.layerOpened = false;
    }
    this.curLayerId = lid;

    if (cn === 'TNamedViewOpCode') this.named_view();
    else if (cn === 'TViewOpCode') this.view();
    else if (cn === 'TColorMapOpCode') this.color_map();
    else if (cn === 'TColorOpCode') this.setcolor();
    else if (cn === 'TLineOpCode') this.line();
    else if (cn === 'TPolyLineOpCode') this.polyline();
    else if (cn === 'TCurrentPointOpCode') this.current_point();
    else if (cn === 'TPolyTriangleOpCode') this.polytriangle();
    else if (cn === 'TCircleOpCode') this.circle();
    else if (cn === 'TFontOpCode') this.font();
    else if (cn === 'TTextOpCode') this.text();
    else if (cn === 'TPolyMarkerOpCode') this.polymarker();
    else if (cn === 'TEllipseOpCode') this.ellipse();
    else if (cn === 'TLineWeightOpCode') this.line_weight();
    else if (cn === 'TVisibilityOpCode') this.set_visibility();
    else if (cn === 'TFontExtensionOpCode') this.fontextension();
    else if (cn === 'TFontNameOpCode') this.font_name();
    else if (cn === 'TFontFlagsOpCode') this.fontflags();
    else if (cn === 'TFontCharSetOpCode') this.fontcharset();
    else if (cn === 'TFontFamilyOpCode') this.fontfamily();
    else if (cn === 'TFontHeightOpCode') this.font_size();
    else if (cn === 'TFontRotationOpCode') this.fontrotation();
    else if (cn === 'TFontStyleOpCode') this.fontstyle();
    else if (cn === 'TFillModeOpCode') this.fillMode();
    else if (cn === 'TGouraudPolyLineOpCode') this.GouraudPolyLine();
    else if (cn === 'TImageOpCode') this.ImageOpCode();
  }

  SaveLink(Name, Alias, Left, Top, Right, Bottom) {
    this.add(
      '<a href="' + Name + '"><rect x="' + this.fmt((Left - this.minX) / this.scaling) +
      '" y="' + this.fmt((this.maxY - Bottom) / this.scaling) +
      '" width="' + this.fmt((Right - Left) / this.scaling) +
      '" height="' + this.fmt((Bottom - Top) / this.scaling) +
      '" fill="rgba(0,0,0,0)" stroke="rgba(0,0,0,0)"/></a>'
    );
  }

  fillMode() {
    if (!this.visibility) return;
    if (this.iargs[0] === 0) this.fill = false;
    else this.fill = true;
  }

  GouraudPolyLine() {
    if (!this.visibility) return;
    let color_g = '';
    if (this.cmode === 1) {
      const c = this.defaultCmap(this.iargs[3]);
      color_g = '#' + this.hex2(c[0]) + this.hex2(c[1]) + this.hex2(c[2]);
    } else {
      color_g = '#' + this.hex2(this.iargs[3]) + this.hex2(this.iargs[4]) + this.hex2(this.iargs[5]);
    }
    let hh = '<polygon points="';
    const delta = this.cmode === 1 ? 3 : 6;
    let i = 1;
    while (i + 1 < this.iargs.length) {
      hh += this.x(this.iargs[i]) + ',' + this.y(this.iargs[i + 1]) + ' ';
      i += delta;
    }
    if (!this.fill) hh = hh.trimEnd() + '" stroke="' + color_g + '" />';
    else hh = hh.trimEnd() + '" fill="' + color_g + '" shape-rendering="crispEdges"/>';
    this.add(hh);
  }

  named_view() {}
  current_point() {}
  view() {}

  color_map() {
    if (!this.visibility) return;
    if (this.CMap.length === this.sargs.length) return;
    for (let i = 0; i < this.sargs.length; i++) {
      if (this.CMap.length - 1 > i) this.CMap[i] = this.parseColorString(this.sargs[i]);
      else this.CMap.push(this.parseColorString(this.sargs[i]));
    }
  }

  parseColorString(s) {
    const parts = String(s).split(',');
    return [
      parseInt(parts[0], 10) || 0,
      parseInt(parts[1], 10) || 0,
      parseInt(parts[2], 10) || 0,
      parseInt(parts[3], 10) || 0,
    ];
  }

  defaultCmap(arg) {
    if (this.CMap.length > arg) return this.CMap[arg];
    return DEFAULT_CMAP[arg] || [0, 0, 0, 255];
  }

  makeAttributeLine() {
    let line = '';
    if (!this.scale_lines) line += ' vector-effect="non-scaling-stroke" ';
    line += ' stroke-width="' + this.lineweight + '" ';
    if (this.mark_each) line += ' stroke="' + this.color + '" ';
    else line += ' color="' + this.color + '" ';
    return line;
  }

  setcolor() {
    if (!this.visibility) return;
    this.color = '';
    if (this.iargs.length === 1) {
      const c = this.defaultCmap(this.iargs[0]);
      this.color = '#' + this.hex2(c[0]) + this.hex2(c[1]) + this.hex2(c[2]);
    } else {
      this.color = '#' + this.hex2(this.iargs[0]) + this.hex2(this.iargs[1]) + this.hex2(this.iargs[2]);
    }
  }

  set_visibility() {
    if (this.iargs[0] === 0) this.visibility = false;
    else this.visibility = true;
  }

  ellipse() {
    if (!this.visibility) return;
    if (this.iargs.length === 7) {
      const phi = this.iargs[6] * 2 * Math.PI / 65535;
      const radx = this.iargs[2];
      const rady = this.iargs[3];
      let start_point = this.iargs[4] * 2 * Math.PI / 65535;
      let end_point = this.iargs[5] * 2 * Math.PI / 65535;
      if (end_point < start_point) {
        while (end_point < start_point) end_point += 2 * Math.PI;
      }
      if (this.iargs[4] === this.iargs[5]) {
        start_point = 0;
        end_point = 2 * Math.PI + 0.001;
      }
      const xx = Math.cos(start_point) * radx;
      const yy = Math.sin(start_point) * rady;
      const xx1 = Math.cos(end_point) * radx;
      const yy1 = Math.sin(end_point) * rady;

      let hh = '<path d="M' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + xx * Math.cos(phi) / this.scaling - yy * Math.sin(phi) / this.scaling) + ',';
      hh += this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling + yy * Math.cos(phi) / this.scaling - xx * Math.sin(phi) / this.scaling);
      hh += ' A' + this.fmt(radx / this.scaling) + ',' + this.fmt(rady / this.scaling);
      hh += ' 0';
      if (end_point - start_point < Math.PI) hh += ' 0';
      else hh = hh.trimEnd() + ' 1';
      hh = hh.trimEnd() + ' 0';
      hh = hh.trimEnd() + ' ' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + xx1 * Math.cos(phi) / this.scaling - yy1 * Math.sin(phi) / this.scaling) + ',';
      hh += this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling + yy1 * Math.cos(phi) / this.scaling - xx1 * Math.sin(phi) / this.scaling);
      if (!this.scale_lines) hh = hh.trimEnd() + '" vector-effect="non-scaling-stroke" shape-rendering="crispEdges" ';
      hh = hh.trimEnd() + ' stroke-width="' + this.lineweight + '" ';
      hh = hh.trimEnd() + ' stroke="' + this.color + '" ';
      hh = hh.trimEnd() + ' fill="none" ';
      hh = hh.trimEnd() + '/>';
      this.add(hh);
    }
    // else: ShowMessage('ellipse count<>7') in Delphi
  }

  circle() {
    if (!this.visibility) return;
    // if fill then ShowMessage('Circle fill!!!!') in Delphi
    let hh = '';
    if (this.iargs.length === 5) {
      const radius = this.iargs[2];
      let start_point = this.iargs[3] * 2 * Math.PI / 65535;
      let end_point = this.iargs[4] * 2 * Math.PI / 65535;
      if (end_point < start_point) {
        while (end_point < start_point) end_point += 2 * Math.PI;
      }
      if (this.iargs[3] === this.iargs[4]) {
        start_point = 0;
        end_point = 2 * Math.PI - 0.0001;
      }
      hh = '<path d="M' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + radius * Math.cos(start_point) / this.scaling) + ',';
      hh += this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling - radius * Math.sin(start_point) / this.scaling);
      hh = hh.trimEnd() + ' A' + this.fmt(radius / this.scaling) + ',' + this.fmt(radius / this.scaling);
      hh = hh.trimEnd() + ' 0';
      if (end_point - start_point < Math.PI) hh = hh.trimEnd() + ' 0';
      else hh = hh.trimEnd() + ' 1';
      hh = hh + ' 0';
      hh = hh + ' ' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + radius * Math.cos(end_point) / this.scaling) + ',';
      hh = hh + this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling - radius * Math.sin(end_point) / this.scaling);
      if (!this.scale_lines) hh = hh.trimEnd() + '" vector-effect="non-scaling-stroke" shape-rendering="crispEdges" ';
      hh = hh + ' stroke="' + this.color + '" ';
      hh = hh + ' fill="none" ';
      hh = hh + ' />';
      this.add(hh);
    } else {
      const radius = this.iargs[2];
      const start_point = 0;
      const end_point = 2 * Math.PI - 0.0001;
      hh = '<path d="M' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + radius * Math.cos(start_point) / this.scaling) + ',';
      hh += this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling - radius * Math.sin(start_point) / this.scaling);
      hh = hh + ' A' + this.fmt(radius / this.scaling) + ',' + this.fmt(radius / this.scaling);
      hh = hh + ' 0';
      if (end_point - start_point < Math.PI) hh = hh + ' 0';
      else hh = hh + ' 1';
      hh = hh + ' 0';
      hh = hh + ' ' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling + radius * Math.cos(end_point) / this.scaling) + ',';
      hh = hh + this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling - radius * Math.sin(end_point) / this.scaling);
      if (!this.scale_lines) hh = hh.trimEnd() + '" vector-effect="non-scaling-stroke" shape-rendering="crispEdges" ';
      hh = hh + ' stroke-width="' + this.lineweight + '" ';
      hh = hh + ' stroke="' + this.color + '" ';
      hh = hh + ' fill="none" ';
      hh = hh + ' />';
      this.add(hh);
    }
  }

  line_weight() {
    if (this.iargs[0] === 0) {
      this.scale_lines = false;
      this.lineweight = '1';
    } else {
      this.lineweight = String(this.iargs[0]);
      this.scale_lines = true;
    }
    this.scale_lines = false;
    this.lineweight = '1.5';
  }

  font() {
    if (!this.visibility) return;
    if (this.iargs.length === 0) {
      return;
    }
    this.fontname = 'Arial';
    this.fontname2 = 'Arial';
    this.rotallowed = true;
    let i = 1;
    if (this.iargs[i] === 1) {
      const nm = this.sargs[0] || '';
      if (nm.length === 0 || nm[0] === '@') {
        this.fontname = 'Arial';
      } else {
        this.fontname = nm;
      }
      i = 2;
    } else {
      i = 2;
    }
    if (this.iargs[i] === 1) { i = i + 2; } else { i = i + 1; } // Charset
    if (this.iargs[i] === 1) { i = i + 2; } else { i = i + 1; } // Pitch
    if (this.iargs[i] === 1) { i = i + 2; } else { i = i + 1; } // Family
    if (this.iargs[i] === 1) { i = i + 2; } else { i = i + 1; } // Style
    if (this.iargs[i] === 1) {
      this.fontsize = this.iargs[i + 1];
      i = i + 2;
    } else {
      i = i + 1;
    }
    if (this.iargs[i] === 1) {
      this.fontescapement = -360 * this.iargs[i + 1] / 65636;
      i = i + 2;
    } else {
      i = i + 1;
    }
    if (this.iargs[i] === 1) { i = i + 2; } else { i = i + 1; } // WidthScale
    if (this.iargs[i] === 1) {
      // Spacing: nothing
    }
  }

  text() {
    if (!this.visibility) return;
    const l = this.fontname.indexOf(' ');
    if (l !== -1) {
      this.fontname2 = this.fontname.substring(0, l);
    }
    let hh = '<text x="' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling) + '" ';
    hh += 'y="' + this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling) + '" ' +
      'style="font-family:\'' + this.fontname + '\',\'' + this.fontname2 + '\';font-size:' + this.fmt(this.fontsize / this.scaling) + 'px;';
    if (this.fontbold) hh += ' font-weight:bold;';
    if (this.fontitalic) hh += ' font-style:italic;';
    hh += '" ' + 'fill="' + this.color + '" ';
    if (this.fontescapement !== 0 && this.rotallowed) {
      hh += 'transform="rotate(' + this.fmt(this.fontescapement) + ' ' + this.fmt(this.iargs[0] / this.scaling - this.minX / this.scaling) + ',' +
        this.fmt(this.maxY / this.scaling - this.iargs[1] / this.scaling) + ')" ';
    }
    hh = hh.trimEnd() + '>';
    const aa = this.htmlEncode(this.wstr);
    hh = hh + aa;
    hh = hh + '</text>';
    this.add(hh);
  }

  fontflags() {
    if (this.iargs[0] === 8192) this.rotallowed = false;
  }

  fontcharset() {
    // do nothing
  }

  font_size() {
    if (!this.visibility) return;
    this.fontsize = this.iargs[0];
  }

  fontstyle() {
    if (!this.visibility) return;
    this.fontbold = false;
    this.fontitalic = false;
    if (this.sargs.length === 2 && this.sargs[1] === 'italic') this.fontitalic = true;
    if (this.sargs[0] === 'italic') this.fontitalic = true;
    if (this.sargs.length === 2 && this.sargs[1] === 'bold') this.fontbold = true;
    if (this.sargs[0] === 'bold') this.fontbold = true;
  }

  fontfamily() {
    if (!this.visibility) return;
    this.rotallowed = true;
    this.fontbold = false;
    this.fontitalic = false;
    this.fontname = this.sargs[0];
  }

  fontrotation() {
    if (!this.visibility) return;
    this.fontescapement = -360 * this.iargs[0] / 65636;
  }

  font_name() {
    if (!this.visibility) return;
    this.rotallowed = true;
    this.fontbold = false;
    this.fontitalic = false;
    const s = this.sargs[0] || '';
    if (s.length >= 2 && s[0] === '@') {
      this.fontname = s.substring(1);
    } else {
      this.fontname = s;
    }
  }

  fontextension() {
    if (!this.visibility) return;
    this.rotallowed = true;
    this.fontbold = false;
    this.fontitalic = false;
    const s = this.sargs[0] || '';
    if (s.length >= 2 && s[0] === '@') {
      this.fontname = s.substring(1);
    } else {
      this.fontname = s;
    }
  }

  polytriangle() {
    if (!this.visibility) return;
    let hh = '<polygon points="';
    let last = false;
    let i = 1;
    while (i + 1 < this.iargs.length) {
      hh += this.x(this.iargs[i]) + ',' + this.y(this.iargs[i + 1]) + ' ';
      if (i + 1 === this.iargs.length - 1) last = true;
      i += 4;
    }
    if (last) i = this.iargs.length - 4;
    else i = this.iargs.length - 2;
    while (i >= 1) {
      hh += this.x(this.iargs[i]) + ',' + this.y(this.iargs[i + 1]) + ' ';
      i -= 4;
    }
    hh += this.x(this.iargs[1]) + ',' + this.y(this.iargs[2]) + ' ';
    hh = hh.trimEnd() + '" ';
    hh += ' fill="' + this.color + '" shape-rendering="crispEdges"/>';
    this.add(hh);
  }

  polymarker() {
    if (!this.visibility) return;
    let hh = '';
    let i = 1;
    while (i + 1 < this.iargs.length) {
      hh += '<line x1="' + this.x(this.iargs[i]) + '" y1="' + this.y(this.iargs[i + 1]) +
        '" x2="' + this.x(this.iargs[i]) + '" y2="' + this.y(this.iargs[i + 1]) +
        '" vector-effect="non-scaling-stroke" shape-rendering="crispEdges" stroke-linecap="round" stroke-width="4" stroke="' + this.color + '" ';
      hh += '/>';
      i += 2;
    }
    this.add(hh);
  }

  polyline() {
    if (!this.visibility) return;
    let hh;
    if (this.fill) hh = '<polygon points="';
    else hh = '<polyline points="';
    let i = 3;
    hh += this.x(this.iargs[1]) + ',' + this.y(this.iargs[2]) + ' ';
    while (i + 1 < this.iargs.length) {
      hh += this.x(this.iargs[i]) + ',' + this.y(this.iargs[i + 1]) + ' ';
      i += 2;
    }
    if (this.fill) hh += ' ' + this.x(this.iargs[1]) + ',' + this.y(this.iargs[2]);
    hh = hh.trimEnd() + '" ';
    if (!this.scale_lines) {
      hh = hh.trimEnd() + ' vector-effect="non-scaling-stroke"';
      if (!this.fill) hh += ' shape-rendering="crispEdges"';
      hh += ' ';
    }
    hh = hh.trimEnd() + ' stroke-width="' + this.lineweight + '" ';
    if (this.fill) hh = hh.trimEnd() + ' fill="' + this.color + '"  shape-rendering="crispEdges" ';
    else hh = hh.trimEnd() + ' fill="none" ';
    hh = hh.trimEnd() + ' stroke="' + this.color + '" ';
    hh = hh.trimEnd() + '/>';
    this.add(hh);
  }

  ImageOpCode() {
    if (!this.visibility) return;
    let hh = '<image  xlink:href="data:image/';
    const size = this.iargs[8] | 0;
    let s = '';
    for (let k = 0; k < Math.min(4, size - 1); k++) {
      s += String.fromCharCode(this.iargs[9 + k] & 0xff);
    }
    if (s.length >= 4 && s.charCodeAt(0) === 0x89 && s.charCodeAt(1) === 0x50 && s.charCodeAt(2) === 0x4e && s.charCodeAt(3) === 0x47) {
      hh += 'png,%';
    } else if (s.length >= 2 && s[0] === 'B' && s[1] === 'M') {
      hh += 'bmp,%';
    } else {
      hh += 'jpg,%';
    }
    const hex = [];
    for (let k = 0; k < size; k++) {
      hex.push(this.hex2(this.iargs[9 + k] & 0xff));
    }
    hh += hex.join('%') + '" x="' + this.x(this.iargs[4]) + '" y="' + this.y(this.iargs[7]) +
      '" width="' + this.fmt(this.iargs[6] / this.scaling - this.iargs[4] / this.scaling) +
      '" height="' + this.fmt(this.iargs[7] / this.scaling - this.iargs[5] / this.scaling) + '"/>';
    this.add(hh);
  }

  line() {
    if (!this.visibility) return;
    let hh = '<polyline points="';
    let i = 2;
    hh += this.x(this.iargs[0]) + ',' + this.y(this.iargs[1]) + ' ';
    while (i + 1 < this.iargs.length) {
      hh += this.x(this.iargs[i]) + ',' + this.y(this.iargs[i + 1]) + ' ';
      i += 2;
    }
    if (this.iargs.length > 4 && this.fill) {
      hh += this.x(this.iargs[0]) + ',' + this.y(this.iargs[1]) + ' ';
    }
    hh = hh.trimEnd() + '" ';
    if (!this.scale_lines) hh = hh.trimEnd() + ' vector-effect="non-scaling-stroke" shape-rendering="crispEdges" ';
    hh = hh.trimEnd() + ' stroke-width="' + this.lineweight + '" ';
    hh = hh.trimEnd() + ' stroke="' + this.color + '" ';
    if (this.iargs.length > 4 && this.fill) hh = hh.trimEnd() + ' fill="' + this.color + '" ';
    else hh = hh.trimEnd() + ' fill="none" ';
    hh = hh + ' stroke-linecap="round" />';
    this.add(hh);
  }

  CloseLayer() {
    if (this.layerOpened) this.add('</g>');
    this.layerOpened = false;
  }

  flush() {
    this.CloseLayer();
    this.add('</svg>');
    return this.content.join('\r\n') + '\r\n';
  }
}

export { SvgWriter };
