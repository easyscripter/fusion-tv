window.IptvQR = (function(){
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));
return qrcode; })();
// Ядро IPTV-плагина без привязки к Лампе: парсер M3U, ссылки архива, потоковый разбор XMLTV.
// Работает и в браузере (window.IptvCore), и в node (module.exports).
(function (root) {
    var ATTR = /([\w-]+)="([^"]*)"/g;

    function attrs(s) {
        var o = {}, m;
        ATTR.lastIndex = 0;
        while ((m = ATTR.exec(s))) o[m[1].toLowerCase()] = m[2];
        return o;
    }

    // "10. Sport/Спорт" -> {order: 10, name: "Sport/Спорт"}
    function groupInfo(g) {
        var m = /^\s*(\d+)\.\s*(.*)$/.exec(g || '');
        return m ? { order: +m[1], name: m[2] } : { order: 9999, name: (g || '').trim() };
    }

    function parseM3U(text) {
        var lines = text.split(/\r?\n/);
        if (lines[0].replace(/^﻿/, '').indexOf('#EXTM3U') !== 0) throw new Error('Playlist is not valid');
        var head = attrs(lines[0]);
        var out = { epg: (head['url-tvg'] || head['x-tvg-url'] || '').split(',')[0], channels: [] };
        var cur = null;

        for (var i = 1; i < lines.length; i++) {
            var l = lines[i].trim();
            if (!l) continue;
            if (l.indexOf('#EXTINF') === 0) {
                var a = attrs(l), c = /,([^,"]*)$/.exec(l);
                var days = +a['catchup-days'] || +a['tvg-rec'] || 0;
                cur = {
                    id: a['tvg-id'] || '',
                    name: ((c && c[1]) || a['tvg-name'] || '').trim(),
                    logo: /^https?:/.test(a['tvg-logo'] || '') ? a['tvg-logo'] : '',
                    group: a['group-title'] || '',
                    // tvg-rec без catchup-source у tvteam означает архив в виде ?utc=&lutc=
                    catchup: days ? { type: a.catchup || (a['catchup-source'] ? 'default' : 'shift'), source: a['catchup-source'] || '', days: days } : null
                };
            } else if (cur && l.indexOf('#EXTGRP:') === 0) {
                if (!cur.group) cur.group = l.slice(8);
            } else if (cur && l.indexOf('#EXTVLCOPT:') === 0) {
                var kv = /^#EXTVLCOPT:http-(referrer|user-agent)=(.*)$/i.exec(l);
                if (kv) cur[kv[1].toLowerCase() === 'referrer' ? 'referer' : 'ua'] = kv[2];
            } else if (cur && l.charAt(0) !== '#') {
                if (/^https?:\/\//.test(l)) {
                    var parts = l.split('|');
                    cur.url = parts[0];
                    parts.slice(1).join('|').split('&').forEach(function (p) {
                        var e = /^([^=]+)=(.*)$/.exec(p); // значение может содержать «=» (user-agent)
                        if (!e) return;
                        if (/^referer$/i.test(e[1])) cur.referer = e[2];
                        if (/^user-agent$/i.test(e[1])) cur.ua = e[2];
                    });
                    var g = groupInfo(cur.group);
                    cur.group = g.name;
                    cur.groupOrder = g.order;
                    out.channels.push(cur);
                }
                cur = null;
            }
        }
        return out;
    }

    // start/end — секунды unix. shortcut: flussonic/xc-шаблоны не разбираем, добавить когда появится провайдер с ними.
    function catchupUrl(ch, start, end, now) {
        var c = ch.catchup;
        if (!c) return '';
        now = now || Math.floor(Date.now() / 1000);
        if (c.type === 'shift' || c.type === 'timeshift') {
            return ch.url + (ch.url.indexOf('?') < 0 ? '?' : '&') + 'utc=' + start + '&lutc=' + now;
        }
        var map = { start: start, utc: start, end: end, utcend: end, duration: end - start, timestamp: now, lutc: now, offset: now - start };
        var src = c.source.replace(/\$\{(\w+)\}|\{(\w+)\}/g, function (m, a, b) {
            var k = a || b;
            return k in map ? map[k] : m;
        });
        if (c.type === 'append') return ch.url + src;
        return /^https?:/.test(src) ? src : ch.url;
    }

    // "20261129123445 +0300" -> unix секунды
    function xmltvTime(s) {
        var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-])?(\d\d)?(\d\d)?/.exec(s || '');
        if (!m) return 0;
        var t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000;
        var off = m[7] ? (m[7] === '-' ? -1 : 1) * ((+m[8] || 0) * 3600 + (+m[9] || 0) * 60) : 0;
        return t - off;
    }

    // CDATA отдаём как есть, сущности раскрываем. Результат — обычный текст: в HTML его нужно экранировать на выводе.
    function unesc(s) {
        return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(?:(amp|lt|gt|quot|apos|nbsp)|#(\d+)|#x([0-9a-f]+));/gi, function (m, cdata, name, dec, hex) {
            if (cdata !== undefined) return cdata;
            if (name) return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[name.toLowerCase()];
            var cp = dec ? +dec : parseInt(hex, 16);
            return cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : m;
        });
    }

    var MAX_BUF = 4 * 1024 * 1024; // одна передача не бывает больше: защита от бесконечного потока без </programme>

    // Потоковый разбор. opts: {fetch, accept(channelId, start, end), onBatch(arr), onProgress(bytes), signal}
    // В onBatch попадают только принятые программы, поэтому память не растёт.
    function loadEpg(url, opts) {
        var f = opts.fetch || fetch;
        var batch = [], buf = '', bytes = 0, total = 0;

        function take(chunk, last) {
            buf += chunk;
            var pos = 0, a, b;
            while ((a = buf.indexOf('<programme ', pos)) >= 0 && (b = buf.indexOf('</programme>', a)) >= 0) {
                var el = buf.slice(a, b);
                pos = b + 12;
                var h = attrs(el.slice(0, el.indexOf('>')));
                var st = xmltvTime(h.start), en = xmltvTime(h.stop);
                if (!opts.accept(h.channel, st, en)) continue;
                var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(el), d = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(el);
                batch.push({ ch: h.channel, start: st, end: en, title: unesc((t && t[1]) || ''), desc: unesc((d && d[1]) || '') });
                total++;
            }
            if (last) buf = '';
            else {
                // оставляем только недочитанную передачу или хвост, в котором мог начаться «<programme »;
                // иначе блок <channel> перед передачами копился бы и пересканировался целиком
                buf = buf.slice(a >= 0 ? a : Math.max(pos, buf.length - 10));
                if (buf.length > MAX_BUF) throw new Error('Некорректный EPG: слишком большой элемент');
            }
            if (batch.length >= 500 || (last && batch.length)) { opts.onBatch(batch); batch = []; }
        }

        return f(url, { signal: opts.signal }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var body = r.body;
            if (/\.gz($|\?)/.test(url)) {
                if (typeof DecompressionStream === 'undefined') throw new Error('Нет DecompressionStream');
                body = body.pipeThrough(new DecompressionStream('gzip'));
            }
            var reader = body.getReader(), dec = new TextDecoder();
            return (function pump() {
                return reader.read().then(function (x) {
                    if (x.done) { take(dec.decode(), true); return total; }
                    bytes += x.value.length;
                    take(dec.decode(x.value, { stream: true }), false);
                    if (opts.onProgress) opts.onProgress(bytes);
                    return pump();
                });
            })();
        });
    }

    var api = { parseM3U: parseM3U, catchupUrl: catchupUrl, loadEpg: loadEpg, xmltvTime: xmltvTime, groupInfo: groupInfo };
    if (typeof module !== 'undefined') module.exports = api;
    else root.IptvCore = api;
})(typeof window !== 'undefined' ? window : this);
// Интерфейс IPTV-плагина для Лампы. Использует IptvCore и IptvQR (собираются в один файл через build.sh).
(function () {
    if (window.iptv_lite_ready || typeof Lampa === 'undefined') return;
    window.iptv_lite_ready = true;

    var C = window.IptvCore, QR = window.IptvQR;
    var DAY = 86400, PAGE = 48;
    var K = { url: 'iptv_lite_url', epg: 'iptv_lite_epg', fav: 'iptv_lite_fav', hist: 'iptv_lite_hist', cat: 'iptv_lite_cat', auto: 'iptv_lite_auto', every: 'iptv_lite_every', arch: 'iptv_lite_arch', adult: 'iptv_lite_adult', recent: 'iptv_lite_recent', recentAdult: 'iptv_lite_recent_adult' };
    var NAME = 'FusionTV', VERSION = '0.3', AUTHOR = 'easyscripter';
    // страница отправки с телефона лежит рядом с плагином
    var SENDER = (function () { try { return document.currentScript.src.replace(/[^\/]*$/, '') + 'send.html'; } catch (e) { return ''; } })();
    var NTFY = 'https://ntfy.sh/';

    var S = { channels: [], epgUrl: '', epg: {}, epgUpdated: 0, busy: false, onEpg: null, dirty: false };

    function autoOn() { var v = Lampa.Storage.get(K.auto, 'true'); return !(v === false || v === 'false' || v === '0' || v === 0); }
    // срок архива в днях и период автообновления EPG в часах — из настроек
    // срок архива: «авто» — из плейлиста (catchup-days у канала), иначе число дней, заданное пользователем; больше месяца не грузим
    var ARCH_MAX = 30;
    function archiveSetting() { var n = +Lampa.Storage.get(K.arch, 'auto'); return n > 0 ? Math.min(n, ARCH_MAX) : 0; }
    function archiveDaysFor(ch) { if (!ch || !ch.catchup) return 0; return archiveSetting() || Math.min(ch.catchup.days || 0, ARCH_MAX); }
    function everyHours() { var n = +Lampa.Storage.get(K.every, '24'); return n > 0 ? n : 24; }
    function hideAdult() { var v = Lampa.Storage.get(K.adult, 'false'); return v === true || v === 'true' || v === '1' || v === 1; }
    var ADULT = /взросл|(^|[^\d])18\s*\+|\+\s*18|for\s*adults?|adults?\s*only|^\s*adults?\s*$|xxx|эрот|erotic|porn|порно/i;
    function flag(k, def) { var v = Lampa.Storage.get(k, def); return v === true || v === 'true' || v === '1' || v === 1; }
    function recentOn() { return flag(K.recent, 'true'); }
    function recentAdultOn() { return flag(K.recentAdult, 'true'); }
    function arr(k) { var v = Lampa.Storage.get(k, '[]'); return Array.isArray(v) ? v : []; }
    function key(ch) { return ch.id || ch.name; }
    function now() { return Math.floor(Date.now() / 1000); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }
    // Noty и Select вставляют текст в DOM как HTML, а названия каналов и передач приходят из внешних файлов: всё это экранируем
    function esc(s) { return $('<i>').text(s).html(); }
    var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    // «Сегодня, 03.12» / «Вчера, 02.12» / «Пн, 30.11»: по заголовку видно, за какой день листается телегид
    function dayLabel(t) {
        var d = new Date(t * 1000), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = new Date(), b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
        var diff = Math.round((a - b) / 86400000);
        return (diff === 0 ? 'Сегодня' : diff === -1 ? 'Вчера' : diff === 1 ? 'Завтра' : WD[d.getDay()]) + ', ' + dm(t);
    }
    function range(p) { return hm(p[0]) + '–' + hm(p[1]); }
    function isFav(ch) { return arr(K.fav).indexOf(key(ch)) >= 0; }
    function toggleFav(ch) {
        var all = arr(K.fav), k = key(ch), rest = all.filter(function (x) { return x !== k; });
        Lampa.Storage.set(K.fav, rest.length === all.length ? all.concat([k]) : rest);
    }
    function refreshSettings() { if (Lampa.Settings.update) Lampa.Settings.update(); }
    // ссылки от телефона принимаем только http(s)
    function safeUrl(v) { v = String(v || '').trim(); return /^https?:\/\/\S+$/i.test(v) ? v : ''; }
    // тема ntfy.sh публична: угадавший её мог бы подменить плейлист, поэтому только криптослучайные символы
    function rnd(n) {
        var a = new Uint8Array(n);
        window.crypto.getRandomValues(a);
        return Array.prototype.map.call(a, function (b) { return (b % 36).toString(36); }).join('');
    }

    // ---------- хранилище EPG (IndexedDB, один ключ) ----------
    function kv(mode, fn) {
        return new Promise(function (res, rej) {
            if (!window.indexedDB) return rej(new Error('Нет IndexedDB'));
            var r = indexedDB.open('iptv_lite', 1);
            r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
            r.onerror = function () { rej(r.error); };
            r.onsuccess = function () {
                var t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv'));
                t.oncomplete = function () { var v = q && q.result; r.result.close(); res(v); };
                t.onerror = function () { rej(t.error); };
            };
        });
    }

    function loadEpgCache() {
        return kv('readonly', function (s) { return s.get('epg'); }).then(function (d) {
            if (d) { S.epg = d.map; S.epgUpdated = d.updated; S.bounds = null; }
        }).catch(function () { });
    }

    // ---------- плейлист ----------
    // S.raw — весь плейлист, S.channels — то, что видит пользователь (без категорий 18+, если так настроено)
    function applyFilters() { S.channels = hideAdult() ? (S.raw || []).filter(function (c) { return !ADULT.test(c.group); }) : (S.raw || []); }

    // настройки применяются сразу, без перезагрузки Лампы: экран плагина (если открыт) перестраивается через S.refresh,
    // а если экрана нет, при следующем открытии всё загрузится заново
    var applyTimer = null, applyReload = false;
    function applySettings(reload) {
        applyReload = applyReload || !!reload;
        clearTimeout(applyTimer);
        applyTimer = setTimeout(function () {
            var rl = applyReload; applyReload = false;
            if (!S.refresh) { S.dirty = true; return; }
            S.dirty = false;
            if (!rl) { applyFilters(); return S.refresh(); }
            Lampa.Noty.show('Плейлист: загрузка...');
            loadPlaylist().then(function () { Lampa.Noty.show('Плейлист обновлён: ' + S.channels.length + ' каналов'); S.refresh(); })
                .catch(function (e) { Lampa.Noty.show(esc(String(e && e.message || e))); });
        }, 300);
    }
    function loadPlaylist() {
        var url = Lampa.Storage.get(K.url, '');
        if (!url) return Promise.reject(new Error('Ссылка на плейлист не задана'));
        return new Promise(function (res, rej) {
            new Lampa.Reguest().native(url, res, function (e) { rej(new Error('Не удалось загрузить плейлист' + (e && e.status ? ' [' + e.status + ']' : ''))); }, false, { dataType: 'text' });
        }).then(function (txt) {
            var p = C.parseM3U(String(txt));
            S.raw = p.channels; applyFilters();
            S.epgUrl = p.epg;
            return p;
        });
    }

    // ---------- EPG ----------
    function epgUrl() { return Lampa.Storage.get(K.epg, '') || S.epgUrl; }

    function updateEpg() {
        var url = epgUrl();
        if (S.busy) return Lampa.Noty.show('EPG уже обновляется');
        if (!url) return Lampa.Noty.show('Нет ссылки на EPG');
        S.busy = true;
        // избранное и недавние: весь архив; остальные: сутки назад и сутки вперёд, чтобы вместить 4000 каналов
        var keep = {}, favs = {};
        arr(K.fav).concat(arr(K.hist)).forEach(function (k) { favs[k] = 1; });
        S.channels.forEach(function (c) { if (favs[key(c)]) keep[c.id || key(c)] = Math.max(archiveDaysFor(c), 1); });
        Object.keys(favs).forEach(function (k) { if (!keep[k]) keep[k] = 1; });
        var t = now(), map = {}, shown = 0;
        Lampa.Noty.show('EPG: загрузка...');
        C.loadEpg(url, {
            fetch: window.fetch.bind(window),
            accept: function (id, s, e) { return keep[id] ? (e >= t - keep[id] * DAY && s <= t + 2 * DAY) : (e >= t - DAY && s <= t + DAY); },
            onBatch: function (b) { b.forEach(function (p) { (map[p.ch] = map[p.ch] || []).push([p.start, p.end, p.title, p.end <= t ? '' : p.desc.slice(0, 300)]); }); },
            onProgress: function (n) { var m = Math.floor(n / 52428800); if (m > shown) { shown = m; Lampa.Noty.show('EPG: обработано ' + (m * 50) + ' МБ'); } }
        }).then(function () {
            Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a[0] - b[0]; }); });
            S.epg = map; S.epgUpdated = Date.now(); S.bounds = null;
            Lampa.Noty.show('EPG обновлён');
            if (S.onEpg) S.onEpg();
            // без IndexedDB EPG просто живёт до закрытия Лампы
            return kv('readwrite', function (s) { return s.put({ updated: S.epgUpdated, map: map }, 'epg'); }).catch(function () { });
        }).catch(function (e) {
            Lampa.Noty.show('EPG: ' + esc(String(e && e.message || e)));
        }).then(function () { S.busy = false; });
    }

    // реальные границы загруженного EPG: дальше них таймлайн листать незачем, там пусто
    function epgBounds() {
        if (S.bounds) return S.bounds;
        var lo = Infinity, hi = 0;
        Object.keys(S.epg).forEach(function (k) { var a = S.epg[k]; if (a.length) { lo = Math.min(lo, a[0][0]); hi = Math.max(hi, a[a.length - 1][1]); } });
        return (S.bounds = lo === Infinity ? { lo: now() - DAY, hi: now() + DAY } : { lo: lo, hi: hi });
    }
    function progIndex(id, t) {
        var a = S.epg[id] || [];
        for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return i;
        return -1;
    }

    // прошедшие передачи в пределах срока архива канала (из плейлиста или заданного пользователем)
    function pastPrograms(ch) {
        var t = now(), days = archiveDaysFor(ch);
        return (S.epg[ch.id] || []).filter(function (p) { return p[1] <= t && p[0] >= t - days * DAY; });
    }

    // ---------- воспроизведение ----------
    function remember(ch) {
        if (!recentOn() || (!recentAdultOn() && ADULT.test(ch.group || ''))) return;
        var h = arr(K.hist).filter(function (k) { return k !== key(ch); });
        h.unshift(key(ch));
        Lampa.Storage.set(K.hist, h.slice(0, 30));
    }

    // list — каналы текущей категории: по ним Лампа переключает каналы клавишами CH+/CH−, PgUp/PgDn и цифрами
    function playLive(ch, list) {
        remember(ch);
        if (!Lampa.Player.iptv || !Lampa.Player.programReady) return Lampa.Player.play({ title: ch.name, url: ch.url });
        list = list && list.indexOf(ch) >= 0 ? list : [ch];
        Lampa.Player.iptv({
            url: ch.url, locked: false, position: list.indexOf(ch), total: list.length,
            onGetChannel: function (pos) {
                var c = list[pos] || ch;
                // каждый раз новый объект: Лампа сравнивает каналы по ссылке и иначе не переключится
                var out = { name: c.name, group: c.group, url: c.url, icons: [], original: c };
                Lampa.Player.programReady({ channel: out, position: Math.max(0, progIndex(c.id, now())), total: (S.epg[c.id] || []).length });
                return out;
            },
            onPlay: function (c) { remember(c.original); },
            onGetProgram: function (c, pos, box) {
                box = $(box).empty();
                (S.epg[c.original.id] || []).slice(pos, pos + 2).forEach(function (p) {
                    box.append($('<div style="padding:.2em 0"></div>').text(range(p) + '  ' + p[2]));
                });
            },
            onMenu: function () { }
        });
    }

    function playArchive(ch, list, i) {
        var conv = function (p) { return { title: ch.name + ' — ' + p[2], url: C.catchupUrl(ch, p[0], p[1]), need_check_live_stream: true }; };
        Lampa.Player.play(conv(list[i]));
        Lampa.Player.playlist(list.slice(i, i + 20).map(conv));
    }

    // архив до 30 дней: сначала выбор дня, затем передачи этого дня, чтобы в списке не было сотен пунктов
    function archiveMenu(ch, back) {
        var list = pastPrograms(ch);
        if (!list.length) { Lampa.Noty.show('Нет программы в EPG. Добавьте канал в избранное и обновите EPG'); return back(); }
        var days = [], by = {};
        list.slice().reverse().forEach(function (p) {
            var d = dayLabel(p[0]);
            if (!by[d]) { by[d] = []; days.push(d); }
            by[d].push(p);
        });
        function pickDay() {
            Lampa.Select.show({
                title: 'Архив: ' + esc(ch.name),
                items: days.map(function (d) { return { title: esc(d) + ' (' + by[d].length + ')', d: d }; }),
                onSelect: function (a) { setTimeout(function () { pickProgram(a.d); }, 0); },
                onBack: back
            });
        }
        function pickProgram(d) {
            Lampa.Select.show({
                title: esc(ch.name + ' · ' + d),
                items: by[d].map(function (p) { return { title: esc(hm(p[0]) + '  ' + p[2]), p: p }; }),
                onSelect: function (a) { playArchive(ch, list, list.indexOf(a.p)); },
                onBack: function () { setTimeout(pickDay, 0); }
            });
        }
        pickDay();
    }

    // ---------- ввод ссылок: пульт и QR ----------
    function editUrl(storeKey, title, done) {
        Lampa.Input.edit({ title: title, free: true, nosave: true, value: Lampa.Storage.get(storeKey, '') }, function (v) {
            if (v !== undefined && v !== null) Lampa.Storage.set(storeKey, String(v).trim());
            done();
        });
    }

    function qrFlow(done) {
        if (!SENDER || !(window.crypto && window.crypto.getRandomValues)) { Lampa.Noty.show('QR-ввод недоступен на этом устройстве'); return done(); }
        var topic = 'lampa-iptv-' + rnd(20);
        var link = SENDER + '#' + topic;
        var q = QR(0, 'M'); q.addData(link); q.make();
        var box = $('<div style="text-align:center"></div>');
        box.append($('<div style="display:inline-block;background:#fff;padding:12px;border-radius:8px"></div>').html(q.createSvgTag(6, 0)));
        box.append('<div style="margin-top:1em">Наведите камеру телефона и отправьте ссылки</div>');
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var stop = false, timer, until = Date.now() + 10 * 60 * 1000;

        function close(next) { stop = true; clearTimeout(timer); Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); if (next) next(); else done(); }
        function poll() {
            if (stop) return;
            if (Date.now() > until) return close();
            fetch(NTFY + topic + '/json?poll=1&since=all').then(function (r) { return r.text(); }).then(function (t) {
                var got = null;
                t.split('\n').forEach(function (l) {
                    if (!l) return;
                    try { var m = JSON.parse(l); if (m.event === 'message') got = JSON.parse(m.message); } catch (e) { }
                });
                if (got) {
                    var pl = safeUrl(got.playlist), ep = safeUrl(got.epg);
                    if (pl) Lampa.Storage.set(K.url, pl);
                    if (ep) Lampa.Storage.set(K.epg, ep);
                    Lampa.Noty.show(pl || ep ? 'Ссылки получены' : 'Ссылки не приняты: нужен адрес http(s)');
                    return close(function () { done(!!(pl || ep)); });
                }
                timer = setTimeout(poll, 3000);
            }).catch(function () { timer = setTimeout(poll, 5000); });
        }
        Lampa.Modal.open({ title: 'Ссылки с телефона', html: box, size: 'small', onBack: function () { close(); } });
        poll();
    }

    // ---------- экран: слева категории, справа телегид-таймлайн ----------
    // окно телегида шириной SPAN листается по границам передач
    var SPAN = 4 * 3600, STEP = SPAN, ROWS = 24;
    var CSS = '.iptvl{display:flex;padding:0 1.5em;box-sizing:border-box}' +
        '.iptvl__menu{width:14em;flex-shrink:0;position:relative}' +
        '.iptvl__list{flex:1;min-width:0;padding-left:1em;display:flex;flex-direction:column}.iptvl__scr{flex:1;min-height:0;position:relative;overflow:hidden}' +
        // у .scroll высота по содержимому, поэтому он не знал, где край, и не прокручивался
        '.iptvl__menu .scroll,.iptvl__scr .scroll{height:100%}' +
        '.iptvl-cat{padding:.7em 1em;border-radius:.4em;font-size:1.1em;display:flex;justify-content:space-between}' +
        '.iptvl-cat.active{background:rgba(255,255,255,.12)}.iptvl-cat.focus{background:#fff;color:#000}.iptvl-cat span{opacity:.5;margin-left:.5em}' +
        '.iptvl-head{display:flex;height:3.8em;align-items:stretch;margin-bottom:.4em}' +
        '.iptvl-hl{width:12em;flex-shrink:0;display:flex;gap:.4em;padding-right:.5em}' +
        '.iptvl-btn{flex:1;border-radius:.4em;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:.95em}.iptvl-btn.focus{background:#fff;color:#000}' +
        '.iptvl-ax{flex:1;position:relative}.iptvl-date{position:absolute;top:0;left:0;right:0;height:1.5em;font-weight:600;font-size:1em;display:flex;align-items:center}.iptvl-tick{position:absolute;top:1.5em;bottom:0;border-left:1px solid rgba(255,255,255,.25);padding-left:.4em;font-size:.9em;opacity:.8;display:flex;align-items:center}' +
        '.iptvl-row{display:flex;height:4.4em;margin-bottom:.35em}' +
        '.iptvl-ch{width:12em;flex-shrink:0;display:flex;align-items:center;padding:0 .6em;border-radius:.4em;background:rgba(255,255,255,.08);margin-right:.5em;position:relative}.iptvl-ch.focus{background:#fff;color:#000}' +
        '.iptvl-ch__img{width:3.2em;height:3em;flex-shrink:0;display:flex;align-items:center;justify-content:center;margin-right:.6em}.iptvl-ch__img img{max-width:100%;max-height:100%;object-fit:contain}' +
        '.iptvl-ch__name{font-size:.95em;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
        '.iptvl-star{position:absolute;top:.1em;right:.3em;color:#fbbf24;font-size:.8em}' +
        '.iptvl-tl{flex:1;position:relative;overflow:hidden;border-radius:.4em;background:rgba(255,255,255,.04)}' +
        '.iptvl-pr{position:absolute;top:2px;bottom:2px;box-sizing:border-box;border-radius:.3em;background:rgba(255,255,255,.1);border:1px solid rgba(0,0,0,.35);padding:.3em .5em;overflow:hidden;white-space:nowrap}' +
        '.iptvl-pr.past{opacity:.6}.iptvl-pr.now{background:rgba(59,130,246,.45)}.iptvl-pr.focus{background:#fff;color:#000;opacity:1}' +
        '.iptvl-pr__t{font-size:.8em;opacity:.7}.iptvl-pr__n{overflow:hidden;text-overflow:ellipsis}' +
        '.iptvl-now{position:absolute;top:0;bottom:0;width:2px;background:#ef4444;z-index:2;pointer-events:none}' +
        '.iptvl-empty{padding:2em;opacity:.7;line-height:1.5}';

    function Comp() {
        var html = $('<div class="iptvl"><div class="iptvl__menu"></div><div class="iptvl__list"><div class="iptvl-head"></div><div class="iptvl__scr"></div></div></div>');
        var listBox = html.find('.iptvl__list');
        var menuScroll = new Lampa.Scroll({ mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        var lastMenu, lastCard, cat = 'fav', chans = [], shown = 0, grid, inited = false, wsAbs = null, moved = false, refRow = null, menuEls = {}, query = '', tls = [], self = this;

        // подгрузка строк при прокрутке колесом/мышью, где фокус не двигается
        function ensure() {
            if (!grid || shown >= chans.length) return;
            var last = grid.children().last();
            if (last.length && last.offset().top < listBox.offset().top + listBox.height() + 400) more();
        }
        listScroll.onEnd = ensure;
        html.on('wheel touchmove', function () { setTimeout(ensure, 50); setTimeout(ensure, 300); });

        html.find('.iptvl__menu').append(menuScroll.render());
        html.find('.iptvl__scr').append(listScroll.render());

        // прокрутка не работала без явной высоты: считаем её от верха блока до низа экрана
        // offsetTop не зависит от transform: при открытии экран анимируется, и offset() давал завышенный верх (пустота внизу)
        function fit() {
            var top = 0, e = html[0];
            while (e) { top += e.offsetTop || 0; e = e.offsetParent; }
            html.css('height', Math.max(200, window.innerHeight - top - 8) + 'px');
        }
        $(window).on('resize', fit);
        [300, 1000, 2500].forEach(function (ms) { setTimeout(function () { if (html.closest('body').length) fit(); }, ms); });

        function favChannels() {
            var fav = arr(K.fav);
            return S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
        }

        // недавние: ключи в порядке просмотра, новые сверху
        function recentChannels() {
            var by = {};
            S.channels.forEach(function (c) { by[key(c)] = c; });
            return arr(K.hist).map(function (k) { return by[k]; }).filter(function (c) { return c && (recentAdultOn() || !ADULT.test(c.group || '')); });
        }

        function buildMenu() {
            var groups = {}, order = {};
            S.channels.forEach(function (c) { groups[c.group] = (groups[c.group] || 0) + 1; order[c.group] = c.groupOrder; });
            var list = [{ id: 'search', name: 'Поиск', n: query }, { id: 'fav', name: '★ Избранное', n: favChannels().length }, { id: 'all', name: 'Все', n: S.channels.length }];
            if (recentOn()) list.splice(2, 0, { id: 'recent', name: 'Недавнее', n: recentChannels().length });
            Object.keys(groups).sort(function (a, b) { return order[a] - order[b]; }).forEach(function (g) { list.push({ id: 'g:' + g, name: g, n: groups[g] }); });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            list.forEach(function (e) {
                var el = $('<div class="iptvl-cat selector"><div></div><span></span></div>');
                el.children().first().text(e.name); el.children().last().text(e.n);
                if (e.id === 'search') {
                    el.children().first().prepend('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="display:inline-block!important;width:1.1em!important;height:1.1em!important;max-width:none!important;vertical-align:-.15em;margin-right:.45em"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>');
                }
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () { e.id === 'search' ? search() : showCat(e.id, true); });
                menuEls[e.id] = el;
                menuScroll.append(el);
            });
            markCat();
        }

        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === cat); }); }

        function header(ws) {
            var h = listBox.find('.iptvl-head').empty();
            var hl = $('<div class="iptvl-hl"></div>'), ax = $('<div class="iptvl-ax"></div>');
            [['◀ Раньше', -STEP], ['Позже ▶', STEP]].forEach(function (b) {
                var el = $('<div class="iptvl-btn selector"></div>').text(b[0]);
                el.on('hover:enter', function () { moveWindow(b[1]); });
                el.on('hover:focus', function () { lastCard = el[0]; });
                hl.append(el);
            });
            var first = Math.ceil(ws / 3600) * 3600;
            for (var t = first; t < ws + SPAN; t += 3600) {
                $('<div class="iptvl-tick"></div>').css('left', ((t - ws) / SPAN * 100) + '%').text(hm(t) + (hm(t) === '00:00' ? ' ' + dm(t) : '')).appendTo(ax);
            }
            var d1 = dayLabel(ws), d2 = dayLabel(ws + SPAN - 1);
            $('<div class="iptvl-date"></div>').text(d1 === d2 ? d1 : d1 + ' → ' + d2).prependTo(ax);
            h.append(hl).append(ax);
        }

        function showCat(id, focusList) {
            // начало окна пересчитываем, пока пользователь сам не листал (EPG мог прийти позже) и при смене категории
            if (id !== cat || !moved) { wsAbs = null; moved = false; }
            refRow = null;
            cat = id;
            if (id !== 'search') Lampa.Storage.set(K.cat, id);
            var q = query.toLowerCase();
            chans = id === 'fav' ? favChannels() : id === 'recent' ? recentChannels() : id === 'all' ? S.channels : id === 'search' ? S.channels.filter(function (c) { return c.name.toLowerCase().indexOf(q) >= 0; }) : S.channels.filter(function (c) { return 'g:' + c.group === id; });
            listScroll.clear(); listScroll.reset();
            shown = 0; lastCard = null; tls = [];
            header(winStart());
            grid = $('<div></div>');
            listScroll.append(grid);
            if (!chans.length) grid.append($('<div class="iptvl-empty"></div>').text(id === 'fav' ? 'Избранное пусто. Удерживайте OK на канале, чтобы добавить.' : id === 'recent' ? 'Пока ничего не смотрели' : id === 'search' ? 'Ничего не найдено по запросу «' + query + '»' : S.channels.length ? 'Нет каналов' : 'Плейлист не загружен. Добавьте плейлист в Настройки → FusionTV.и задайте ссылку.'));
            more();
            markCat();
            if (focusList && chans.length) Lampa.Controller.toggle('iptv_list');
        }

        // начало окна — начало передачи, а не круглый час: сначала передача, идущая сейчас на первом канале списка
        function initialStart() {
            var t = now(), a = chans.length ? (S.epg[chans[0].id] || []) : [];
            for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return a[i][0] > t - SPAN + 900 ? a[i][0] : t - 3600;
            return Math.floor((t - 3600) / 900) * 900;
        }
        function winStart() { if (wsAbs === null) wsAbs = initialStart(); return wsAbs; }

        function row(ch) {
            var fav = isFav(ch);
            var el =$('<div class="iptvl-row"><div class="iptvl-ch selector"><div class="iptvl-ch__img"></div><div class="iptvl-ch__name"></div></div><div class="iptvl-tl"></div></div>');
            var cell = el.find('.iptvl-ch');
            cell.find('.iptvl-ch__name').text(ch.name);
            if (ch.logo) { var img = $('<img loading="lazy">').attr('src', ch.logo).on('error', function () { img.remove(); }); cell.find('.iptvl-ch__img').append(img); }
            if (fav) cell.append('<div class="iptvl-star">★</div>');

            cell.on('hover:focus', focusOf(cell)).on('hover:enter', function () { playLive(ch, chans); }).on('hover:long', function () { cardMenu(ch); });

            var tl = el.find('.iptvl-tl');
            tls.push({ ch: ch, tl: tl });
            fillTl(tl, ch);
            return el;
        }

        function focusOf(n) { return function () { lastCard = n[0]; refRow = n.closest('.iptvl-row')[0] || refRow; listScroll.update(n); if (n.closest('.iptvl-row').index() >= shown - 6) more(true); }; }

        // таймлайн одного канала; перерисовывается на месте при сдвиге окна, чтобы не терять вертикальную прокрутку
        function fillTl(tl, ch) {
            var t = now(), ws = winStart(), we = ws + SPAN;
            tl.empty();
            (S.epg[ch.id] || []).forEach(function (p) {
                if (p[1] <= ws || p[0] >= we) return;
                var l = Math.max(p[0], ws), r = Math.min(p[1], we);
                var b = $('<div class="iptvl-pr selector"><div class="iptvl-pr__t"></div><div class="iptvl-pr__n"></div></div>')
                    .css({ left: ((l - ws) / SPAN * 100) + '%', width: ((r - l) / SPAN * 100) + '%' })
                    .data('p', p).toggleClass('past', p[1] <= t).toggleClass('now', p[0] <= t && t < p[1]);
                b.find('.iptvl-pr__t').text(range(p));
                b.find('.iptvl-pr__n').text(p[2]);
                b.on('hover:focus', focusOf(b)).on('hover:long', function () { cardMenu(ch); }).on('hover:enter', function () {
                    if (p[0] <= t && t < p[1]) return playLive(ch, chans);
                    if (p[1] <= t) { var pl = pastPrograms(ch), i = pl.indexOf(p); return i >= 0 ? playArchive(ch, pl, i) : Lampa.Noty.show('Архив для этой передачи недоступен'); }
                    Lampa.Noty.show(esc(hm(p[0]) + ' ' + p[2] + (p[3] ? ': ' + p[3] : '')));
                });
                tl.append(b);
            });
            if (t >= ws && t < we) tl.append($('<div class="iptvl-now"></div>').css('left', ((t - ws) / SPAN * 100) + '%'));
        }

        // листание по передачам: окно перескакивает к границе следующей (или предыдущей) передачи канала в фокусе, а не на фиксированное число часов
        // dir — знак сдвига; keep — строка в фокусе (пульт): по её программе считаем границу и в ней же остаётся фокус
        function nextStart(ref, dir) {
            var ws = winStart(), we = ws + SPAN, a = S.epg[ref.id] || [], ns = null, i;
            if (dir > 0) { for (i = 0; i < a.length; i++) if (a[i][1] > we) { ns = a[i][0] > ws ? a[i][0] : we; break; } }
            else { for (i = a.length - 1; i >= 0; i--) if (a[i][0] < ws) { ns = a[i][0]; break; } }
            if (ns === null) ns = ws + dir * SPAN;
            if (Math.abs(ns - ws) < 900) ns = ws + dir * 900;
            return clampStart(ns, ref);
        }
        // окно не уходит глубже архива опорного канала (его срок и его EPG) и дальше его EPG вперёд, но и не выталкивает текущее положение
        function clampStart(ns, ref) {
            var ws = winStart(), a = (ref && S.epg[ref.id]) || [], b = a.length ? { lo: a[0][0], hi: a[a.length - 1][1] } : epgBounds();
            var depth = Math.max(archiveDaysFor(ref), 1) * DAY;
            var lo = Math.min(ws, Math.max(now() - depth, b.lo)), hi = Math.max(ws, Math.min(now() + 2 * DAY, b.hi - 900));
            return Math.max(lo, Math.min(hi, ns));
        }
        function moveWindow(delta, keep, target) {
            if (!delta) return;
            var dir = delta > 0 ? 1 : -1, ref = chans[0];
            if (keep && keep.length) { var x = tls.filter(function (y) { return y.tl[0] === keep.find('.iptvl-tl')[0]; })[0]; if (x) ref = x.ch; }
            if (!(keep && keep.length) && refRow) { var y = tls.filter(function (z) { return z.tl.closest('.iptvl-row')[0] === refRow; })[0]; if (y) ref = y.ch; }
            if (!ref) return;
            var next = target ? clampStart(target[0], ref) : nextStart(ref, dir);
            if (next === winStart()) return;
            wsAbs = next; moved = true; lastCard = null;
            header(winStart());
            tls.forEach(function (x) { fillTl(x.tl, x.ch); });
            if (keep && keep.length) {
                // с пульта фокус переходит на соседнюю передачу (target); при листании кнопкой — на текущую, иначе на крайнюю
                var prs = keep.find('.iptvl-pr'), cur = prs.filter('.now');
                var n = target ? prs.filter(function () { return $(this).data('p') === target; }) : (cur.length ? cur : dir > 0 ? prs.first() : prs.last());
                if (!n.length) n = dir > 0 ? prs.first() : prs.last();
                lastCard = (n.length ? n : keep.find('.iptvl-ch'))[0];
            }
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list') Lampa.Controller.toggle('iptv_list');
        }

        // пульт: у края окна стрелка сдвигает таймлайн, если дальше в EPG есть передачи
        function focusRow() { return listBox.find('.iptvl-pr.focus').closest('.iptvl-row'); }
        // стрелка двигает фокус на соседнюю передачу; окно листается, только когда соседней передачи в нём нет:
        // тогда следующая (предыдущая) передача становится первой в окне
        function edgeShift(dir) {
            var row = focusRow();
            if (!row.length) return false;
            var prs = row.find('.iptvl-pr'), foc = prs.filter('.focus'), cur = foc.data('p');
            if (!cur || !(dir > 0 ? foc[0] === prs.last()[0] : foc[0] === prs.first()[0])) return false;
            var a = S.epg[tls.filter(function (x) { return x.tl[0] === row.find('.iptvl-tl')[0]; })[0].ch.id] || [], i = a.indexOf(cur), q = a[i + dir];
            if (!q) return false;
            moveWindow(dir, row, q);
            return true;
        }

        // свайп пальцем и перетаскивание мышью: один жест листает один блок; вертикальную прокрутку не трогаем
        var drag = null, dragged = false;
        function dragStart(x, y, target) {
            drag = $(target).closest('.iptvl-tl, .iptvl-ax').length ? { x: x, y: y } : null;
        }
        function dragEnd(x, y) {
            var s = drag; drag = null;
            if (!s) return;
            var dx = x - s.x, dy = y - s.y;
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            dragged = true; setTimeout(function () { dragged = false; }, 0);
            moveWindow(dx < 0 ? STEP : -STEP);
        }
        html.on('touchstart', function (e) { var t = e.originalEvent.touches; if (t.length === 1) dragStart(t[0].clientX, t[0].clientY, e.target); else drag = null; });
        html.on('touchend touchcancel', function (e) { var t = e.originalEvent.changedTouches; if (t && t.length) dragEnd(t[0].clientX, t[0].clientY); else drag = null; });
        html.on('mousedown', function (e) { if (e.which === 1) dragStart(e.clientX, e.clientY, e.target); });
        $(window).on('mouseup', mouseUp);
        function mouseUp(e) { if (drag) dragEnd(e.clientX, e.clientY); }
        // после перетаскивания мышью не считаем отпускание кнопки кликом по передаче
        html[0].addEventListener('click', function (e) { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

        // горизонтальное колесо или Shift+колесо
        var wheelAt = 0;
        html.on('wheel', function (e) {
            var o = e.originalEvent, d = Math.abs(o.deltaX) > Math.abs(o.deltaY) ? o.deltaX : (o.shiftKey ? o.deltaY : 0);
            if (!d) return;
            e.preventDefault();
            if (Date.now() - wheelAt < 150) return;
            wheelAt = Date.now();
            moveWindow(d > 0 ? STEP : -STEP);
        });

        // «Все» — 4000+ каналов, поэтому строки рисуем порциями по мере прокрутки
        function more(refocus) {
            if (shown >= chans.length) return;
            chans.slice(shown, shown + ROWS).forEach(function (c) { grid.append(row(c)); });
            shown = Math.min(chans.length, shown + ROWS);
            // новые строки должны попасть в набор элементов навигации, иначе пульт упрётся в прежнюю последнюю строку;
            // подгрузка может прийти от прокрутки (onEnd), а не от фокуса, поэтому проверяем активный контроллер
            var inList = Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list';
            if (refocus || (inList && lastCard)) { Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard, listBox); }
        }

        function cardMenu(ch) {
            var fav = isFav(ch);
            var items = [{ title: 'Смотреть', act: 'play' }, { title: fav ? 'Убрать из избранного' : 'В избранное', act: 'fav' }];
            if (ch.catchup) items.push({ title: 'Архив (' + archiveDaysFor(ch) + ' дн.)', act: 'arch' });
            var back = function () { Lampa.Controller.toggle('iptv_list'); };
            Lampa.Select.show({
                title: esc(ch.name), items: items, onBack: back,
                onSelect: function (a) {
                    if (a.act === 'play') playLive(ch, chans);
                    else if (a.act === 'arch') archiveMenu(ch, back);
                    else {
                        toggleFav(ch);
                        if (!fav) Lampa.Noty.show('Добавлено. Обновите EPG, чтобы загрузить архив этого канала');
                        buildMenu(); showCat(cat, false); back();
                    }
                }
            });
        }

        function resetSearch() {
            query = '';
            var prev = Lampa.Storage.get(K.cat, 'all');
            buildMenu();
            lastMenu = menuEls.search[0];
            showCat(prev === 'search' ? 'all' : prev, false);
            toMenu();
        }

        function search() {
            var edit = function () {
                Lampa.Input.edit({ title: 'Поиск канала', free: true, nosave: true, value: query }, function (v) {
                    var q = String(v || '').trim();
                    if (!q) return query ? resetSearch() : toMenu();
                    query = q;
                    buildMenu();
                    lastMenu = menuEls.search[0];
                    showCat('search', true);
                });
            };
            if (!query) return edit();
            pick('Поиск: «' + esc(query) + '»', [{ title: 'Изменить запрос', act: 'edit' }, { title: 'Сбросить поиск', act: 'reset' }],
                function (a) { a.act === 'edit' ? later(edit) : resetSearch(); }, toMenu);
        }

        // Select внутри onSelect другого Select открываем на следующем тике, чтобы первый успел закрыться
        function later(fn) { setTimeout(fn, 0); }
        function pick(title, items, onSelect, onBack) { Lampa.Select.show({ title: title, items: items, onSelect: onSelect, onBack: onBack }); }
        function toMenu() { Lampa.Controller.toggle('iptv_menu'); }
        function reload(changed) { if (changed !== false) self.load(); else toMenu(); }


        this.load = function () {
            this.activity.loader(true);
            loadPlaylist().then(function () {
                var saved = Lampa.Storage.get(K.cat, 'fav');
                cat = (saved === 'fav' && !favChannels().length) || (saved === 'recent' && !recentOn()) || (saved.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === saved; })) ? 'all' : saved;
                buildMenu(); showCat(cat, false);
                if (autoOn() && Date.now() - S.epgUpdated > everyHours() * 3600000 && epgUrl()) updateEpg();
            }).catch(function (e) {
                S.raw = []; S.channels = []; buildMenu(); showCat('all', false);
                grid.empty().append($('<div class="iptvl-empty"></div>').text(e.message + '. Добавьте плейлист в Настройки → FusionTV.'));
            }).then(function () { self.activity.loader(false); self.start(); });
        };

        this.create = function () { return html; };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fit();
            if (inited && S.dirty) { S.dirty = false; return this.load(); }
            if (!inited) {
                inited = true;
                S.onEpg = function () { showCat(cat, false); buildMenu(); };
                S.refresh = function () {
                    if (cat === 'recent' && !recentOn()) cat = 'all';
                    if (cat.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === cat; })) cat = 'all';
                    buildMenu(); showCat(cat, false);
                };
                loadEpgCache().then(function () { self.load(); });
                return;
            }
            var up = function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); };
            Lampa.Controller.add('iptv_menu', {
                toggle: function () { Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (chans.length) Lampa.Controller.toggle('iptv_list'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('iptv_list', {
                toggle: function () { Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard || false, listBox); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (!edgeShift(1) && Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (edgeShift(-1)) return; if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('iptv_menu'); },
                back: function () { Lampa.Controller.toggle('iptv_menu'); }
            });
            // боковое меню Лампы, закрытие плеера и модальных окон возвращают управление в 'content';
            // без него из бокового меню нельзя вернуться на экран плагина
            Lampa.Controller.add('content', {
                toggle: function () { Lampa.Controller.toggle('iptv_menu'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('iptv_menu');
        };

        this.pause = function () { };
        this.stop = function () { };
        this.destroy = function () { $(window).off('resize', fit).off('mouseup', mouseUp); S.onEpg = null; S.refresh = null; menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4"/><path d="M10.5 8.5v5l4-2.5z" fill="currentColor"/></svg>';

    function addSettings() {
        var C0 = 'iptv_lite', api = Lampa.SettingsApi;
        if (!api) return;
        var P = function (comp, param, field, extra) { api.addParam(Object.assign({ component: comp, param: param, field: field }, extra || {})); };
        var stamp = function () { return S.epgUpdated ? ' (обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) + ')' : ''; };
        var label = function (text) { return function (item) { item.find('.settings-param__name').text(text()); }; };
        var dirty = function () { applySettings(false); }, reloadList = function () { applySettings(true); };
        api.addComponent({ component: C0, name: NAME, icon: ICON });

        // главная страница настроек — разделы; каждый раздел открывается как отдельная страница, «назад» возвращает сюда
        var sections = [
            ['playlist', 'Плейлист', function (c) {
                P(c, { name: K.url, type: 'input', values: '', default: '', placeholder: 'https://.../playlist.m3u8' }, { name: 'Загрузка по ссылке', description: 'M3U или M3U8' }, { onChange: reloadList });
                P(c, { type: 'button' }, { name: 'Загрузка через QR-код', description: 'Ввести ссылки с телефона' }, { onChange: function () { qrFlow(function (got) { if (got) { applySettings(true); refreshSettings(); } }); } });
                P(c, { name: K.recent, type: 'trigger', default: true }, { name: 'Недавнее', description: 'Запоминать просмотренные каналы и показывать раздел «Недавнее»' }, { onChange: dirty });
                P(c, { name: K.recentAdult, type: 'trigger', default: true }, { name: 'Каналы 18+ в недавнем', description: 'Если выключено, каналы для взрослых не попадают в «Недавнее»' }, { onChange: dirty });
                P(c, { name: K.adult, type: 'trigger', default: false }, { name: 'Скрыть категории для взрослых', description: 'Группы «18+», «Для взрослых», «Эротика» и т. п.' }, { onChange: dirty });
            }],
            ['epg', 'Телепрограмма', function (c) {
                P(c, { name: K.epg, type: 'input', values: '', default: '', placeholder: 'пусто: из плейлиста' }, { name: 'Ссылка на EPG', description: '.xml или .xml.gz. Если пусто, берётся адрес из плейлиста' });
                P(c, { type: 'button' }, { name: 'Обновить EPG сейчас' }, { onRender: label(function () { return 'Обновить EPG сейчас' + stamp(); }), onChange: updateEpg });
                P(c, { name: K.auto, type: 'trigger', default: true }, { name: 'Автообновление EPG' });
                P(c, { name: K.every, type: 'select', values: { '6': 'Каждые 6 часов', '12': 'Каждые 12 часов', '24': 'Раз в сутки', '72': 'Раз в 3 суток' }, default: '24' }, { name: 'Периодичность обновления' });
            }],
            ['archive', 'Архив', function (c) {
                P(c, { name: K.arch, type: 'select', values: { 'auto': 'Из плейлиста', '1': '1 день', '3': '3 дня', '7': '7 дней', '14': '14 дней', '30': '30 дней' }, default: 'auto' }, { name: 'Срок архива', description: '«Из плейлиста» — по catchup-days каждого канала. Свой срок действует для всех каналов с архивом. Применяется после обновления EPG' });
            }],
            ['clear', 'Очистка', function (c) {
                [['Очистить недавние', K.hist], ['Очистить избранное', K.fav]].forEach(function (b) {
                    P(c, { type: 'button' }, { name: b[0] }, {
                        onRender: label(function () { return b[0] + ' (' + arr(b[1]).length + ')'; }),
                        onChange: function () { Lampa.Storage.set(b[1], []); applySettings(false); Lampa.Noty.show('Готово'); refreshSettings(); }
                    });
                });
            }],
            ['about', 'О плагине', function (c) {
                P(c, { type: 'static' }, { name: 'Версия' }, { onRender: label(function () { return 'Версия: ' + VERSION; }) });
                P(c, { type: 'static' }, { name: 'Автор' }, { onRender: label(function () { return 'Сделано ' + AUTHOR; }) });
            }]
        ];
        // addComponent добавляет папку в общий список настроек Лампы: страницы разделов открываем только из FusionTV, поэтому их папки убираем
        var hideFolders = function (e) {
            if (e && e.body && e.body.find) e.body.find('.settings-folder').filter(function () { return /^iptv_lite_/.test($(this).data('component') || ''); }).remove();
        };
        if (Lampa.Settings && Lampa.Settings.listener) Lampa.Settings.listener.follow('open', hideFolders);
        sections.forEach(function (sec) {
            var comp = C0 + '_' + sec[0];
            api.addComponent({ component: comp, name: sec[1], icon: ICON });
            sec[2](comp);
            P(C0, { type: 'button' }, { name: sec[1] }, {
                onChange: function () { Lampa.Settings.create(comp, { onBack: function () { Lampa.Settings.create(C0); } }); }
            });
        });
    }

    function add() {
        addSettings();
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('iptv_lite', Comp);
        var ico = ICON;
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ico + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', function () { Lampa.Activity.push({ url: '', title: NAME, component: 'iptv_lite', page: 1 }); });
        $('.menu .menu__list').eq(0).append(item);
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
