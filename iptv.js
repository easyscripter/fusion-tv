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
window.IptvChangelog = "# Что нового в FusionTV\n\nНовую версию добавляйте сверху: `## номер` и пункты списком через `- `.\nНомер верхнего раздела становится версией плагина. После правки запустите `./build.sh`.\n\n## 0.10.1\n- Перенос QR-ввода ссылок и отправки логов поддержки с `ntfy.sh` (начал блокировать кросс-доменные `POST` с `403`) на собственный relay в Yandex Cloud Functions (`relay/index.js`) с защитой от гонок (`ETag`/`If-Match`), поддержкой `lampa-log-*` и автоочисткой\n- Новая анонимная статистика и простой HTML-дашборд в Yandex Cloud Functions (`stats/index.js`): DAU, уникальные пользователи, установки, платформы, версии, запуски ТВ и ошибки загрузки плейлиста/EPG (`pl_err`, `epg_err`) с проверкой ключа через `timingSafeEqual`\n- Фоллбэк `logRnd` для генерации анонимного ID статистики на ТВ без `crypto.getRandomValues`, блокировка кнопки в `send.html` при невалидном `#topic`, уточнён срок хранения логов в `log.html` (1 час) и добавлены автотесты `test-relay.js`\n\n## 0.10.0\n- Экран выбора плейлистов в стиле официального IPTV Lampa: кнопка «← К плейлистам», несколько плейлистов с индивидуальными настройками (EPG, QR, архив, 18+, недавнее, переименование включая основной) и подтверждение удаления\n- Бесплатный тестовый плейлист FusionTV (`demo.m3u`): 65 проверенных HTTPS-каналов по категориям «Федеральные», «Кино и сериалы», «Новости», «Спорт» и «Познавательные» с автопривязкой EPG (`epg.pw`)\n- Ежедневное автообновление `demo.m3u` через GitHub Actions с глубокой проверкой потоков до видеосегмента и CORS, публикация на GitHub Pages\n- Пункт «Бесплатный тестовый плейлист FusionTV» в меню «Добавить новый плейлист» для подключения в один клик\n- 2-экранный мультипросмотр в плеере (режимы 50/50 и Основной + PiP) с переключением звука ◀/▶, переключением каналов ▲/▼, сменой окон местами и восстановлением потока при ошибках\n- Обновлённая компактная плашка плеера: меню «⋯ Ещё», всегда видимая кнопка закрытия «✕», картинка в картинке (PiP) и перемотка прямого эфира («↺ С начала» + timeshift)\n- Новогоднее оформление (автоматически с 1 декабря по 15 января, либо принудительно вкл/выкл в настройках) и обновлённая векторная иконка плагина\n- Исправлен `Script error` при синхронном событии `external` в `IptvPlayer`, а также замечания ревью (`mvSwap`, `canPiP`, `plOpt`, `hasSrc` и индивидуальные настройки плейлистов)\n\n## 0.9.2\n- Исправлена вёрстка на iPad в альбомном режиме: интерфейс IPTV и Спорт-центра больше не обрезается в маленькое окно из-за боковой панели навигации\n\n## 0.9.1\n- Расширена поддержка архива: `timeshift` (hls.gd), наследование настроек архива из шапки `#EXTM3U`, а также форматы `flussonic`, `xc`, `append`, `default` и относительные шаблоны `catchup-source`\n- Автоматический переход `http://` → `https://` при загрузке плейлистов с 301-редиректом без CORS-заголовков\n- Раздел «Логи для поддержки» в «О плагине»: просмотр на экране, копирование, скачивание и передача на телефон по QR-коду с автоматической маскировкой токенов и паролей\n- Исправлена прокрутка и навигация в мастере настройки Спорт-центра: кнопки «Назад» и «Далее» закреплены внизу, пульт ТВ проходит весь список команд без перескока\n\n## 0.9\n- Каналы на главной странице Lampa: отдельные строки «FusionTV — Избранное» и «FusionTV — Недавние» с широкоформатными карточками, логотипом, текущей передачей и прогресс-баром из EPG\n- Строка «Fusion TV - Спорт-центр — Сегодня играют» на главной: сегодняшние матчи любимых команд из Спорт-центра с временем начала, живым счётом и переходом к трансляции\n- Запуск канала сразу по нажатию с главной; долгое нажатие открывает меню действий\n- Раздел «На главной» в настройках FusionTV: включение/выключение, выбор источника, показ «Сегодня играют» и позиция (вверху или внизу главной)\n- В плашке плеера появились пауза/воспроизведение (в эфире и архиве, с кнопки и аппаратных клавиш пульта), а также выбор аудиодорожки, субтитров и масштаба экрана\n- Архив из основного таймлайна, меню «Архив» и Спорт-центра теперь открывается в едином плеере FusionTV (с гидом, переключением каналов и кнопкой «Эфир»)\n- Исправлено выравнивание шапки турнирных таблиц в Спорт-центре по колонкам со значениями\n\n## 0.8\n- Анонимная статистика использования через Яндекс Метрику; выключается в «О плагине» переключателем «Анонимная статистика»\n\n## 0.7\n- Группа в Telegram @fusion_iptv_plugin: вопросы и новости\n- При первом запуске подсказки: как добавить плейлист по QR-коду или ссылкой и где что находится\n- Окно «Что нового» показывается один раз после обновления, открыть его снова можно в «О плагине»\n\n## 0.6\n- «Диагностика» в разделе «О плагине»: показывает, почему что-то не загружается\n\n## 0.4\n- Лампа больше не падает при загрузке телепрограммы на ТВ и планшетах\n\n## 0.3\n- Спорт-центр: матчи, таблицы и поиск канала с трансляцией\n";
// Ядро IPTV-плагина без привязки к Лампе: парсер M3U, ссылки архива, потоковый разбор XMLTV.
// Работает и в браузере (window.IptvCore), и в node (module.exports).
(function (root) {
    var HAS = Object.prototype.hasOwnProperty;
    var ATTR = /([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s,"'>]+))/g;
    var XML_ATTR = /([\w-]+)=(?:"([^"]*)"|'([^']*)')/g;

    function attrs(s) {
        var o = Object.create(null), m;
        ATTR.lastIndex = 0;
        while ((m = ATTR.exec(s))) o[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
        return o;
    }

    function xmlAttrs(s) {
        var o = {}, m;
        XML_ATTR.lastIndex = 0;
        while ((m = XML_ATTR.exec(s))) o[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3];
        return o;
    }

    function parseDays(a) {
        var n = +a['catchup-days'];
        if (n > 0 && isFinite(n)) return n;
        n = +a['tvg-rec'];
        if (n > 0 && isFinite(n)) return n;
        n = +a.timeshift;
        return n > 0 && isFinite(n) ? n : 0;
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
        var hType = (head.catchup || head['catchup-type'] || '').toLowerCase();
        var hSrc = head['catchup-source'] || '';
        var hDays = parseDays(head);
        var out = { epg: (head['url-tvg'] || head['x-tvg-url'] || '').split(',')[0], channels: [] };
        var cur = null;

        for (var i = 1; i < lines.length; i++) {
            var l = lines[i].trim();
            if (!l) continue;
            if (l.indexOf('#EXTINF') === 0) {
                var c = /,([^,"]*)$/.exec(l);
                var a = attrs(c ? l.slice(0, c.index) : l);
                var ownType = (a.catchup || a['catchup-type'] || '').toLowerCase();
                var hasDays = ('catchup-days' in a) || ('tvg-rec' in a) || ('timeshift' in a);
                var days = hasDays ? parseDays(a) : hDays;
                var cType = ownType || (hasDays && hType === 'none' ? '' : hType);
                var cSrc = ('catchup-source' in a) ? a['catchup-source'] : hSrc;
                if (cType === 'none') days = 0;
                else if (!days && !hasDays && (cType || cSrc)) days = 7;
                cur = {
                    id: a['tvg-id'] || '',
                    name: ((c && c[1]) || a['tvg-name'] || '').trim(),
                    logo: /^https?:/.test(a['tvg-logo'] || '') ? a['tvg-logo'] : '',
                    group: a['group-title'] || '',
                    // tvg-rec/timeshift без catchup-source означает архив в виде ?utc=&lutc=
                    catchup: days > 0 ? { type: cType || (cSrc ? 'default' : 'shift'), source: cSrc || '', days: days } : null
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

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function splitQuery(url) {
        var i = url.indexOf('?');
        return i < 0 ? { base: url, qs: '' } : { base: url.slice(0, i), qs: url.slice(i) };
    }

    function replaceLastSegment(base, seg) {
        var proto = base.indexOf('://');
        var pathStart = proto < 0 ? 0 : base.indexOf('/', proto + 3);
        if (pathStart < 0) return base + '/' + seg;
        return base.slice(0, base.lastIndexOf('/') + 1) + seg;
    }

    function joinQuery(url, q) {
        var sep = url.indexOf('?') < 0 ? '?' : '&';
        if (q.charAt(0) === '?' || q.charAt(0) === '&') return url + sep + q.slice(1);
        return url + q;
    }

    function datePart(d, f) {
        if (f === 'Y') return String(d.getUTCFullYear());
        if (f === 'm') return pad2(d.getUTCMonth() + 1);
        if (f === 'd') return pad2(d.getUTCDate());
        if (f === 'H') return pad2(d.getUTCHours());
        if (f === 'M') return pad2(d.getUTCMinutes());
        if (f === 'S') return pad2(d.getUTCSeconds());
        return '';
    }

    function expandCatchup(tpl, start, end, now) {
        var dur = Math.max(1, end - start), off = Math.max(0, now - start);
        var map = {
            start: start, utc: start, utcstart: start, begin: start,
            end: end, utcend: end, stop: end,
            duration: dur, dur: dur,
            timestamp: now, lutc: now, now: now,
            offset: off
        };
        var db = null, de = null, dn = null;
        function getDate(w) {
            if (w === 'e') return de || (de = new Date(end * 1000));
            if (w === 'n') return dn || (dn = new Date(now * 1000));
            return db || (db = new Date(start * 1000));
        }
        return tpl.replace(/\$\{(\([ben]\)[YmdHMS]|\w+)\}|\{(\([ben]\)[YmdHMS]|\w+)\}/g, function (m, a, b) {
            var k = a || b;
            if (k.charAt(0) === '(') return datePart(getDate(k.charAt(1)), k.charAt(3));
            if (k.length === 1 && 'YmdHMS'.indexOf(k) >= 0) return datePart(getDate('b'), k);
            var low = k.toLowerCase();
            return HAS.call(map, low) ? map[low] : m;
        });
    }

    function resolveRelative(baseUrl, rel) {
        rel = rel.trim();
        if (/^https?:\/\//i.test(rel)) return rel;
        if (rel.indexOf('//') === 0) {
            var sc = /^https?:/i.exec(baseUrl);
            return (sc ? sc[0] : 'http:') + rel;
        }
        if (rel.charAt(0) === '?' || rel.charAt(0) === '&') return joinQuery(baseUrl, rel);
        var sp = splitQuery(baseUrl), res;
        if (rel.charAt(0) === '/') {
            var orig = /^https?:\/\/[^/]+/i.exec(sp.base);
            res = (orig ? orig[0] : '') + rel;
        } else {
            res = replaceLastSegment(sp.base, rel);
        }
        return sp.qs && res.indexOf('?') < 0 ? res + sp.qs : res;
    }

    function flussonicUrl(url, start, end, tsOnly) {
        var dur = Math.max(1, end - start), sp = splitQuery(url), base = sp.base, qs = sp.qs;
        if (tsOnly || /\/mpegts$/i.test(base) || /\.ts$/i.test(base)) {
            return replaceLastSegment(base, 'timeshift_abs-' + start + '.ts') + qs;
        }
        var m = /\/(index|mono)\.m3u8$/i.exec(base);
        if (m) return replaceLastSegment(base, m[1] + '-' + start + '-' + dur + '.m3u8') + qs;
        if (/\.m3u8$/i.test(base)) return replaceLastSegment(base, 'archive-' + start + '-' + dur + '.m3u8') + qs;
        return base.replace(/\/$/, '') + '/archive-' + start + '-' + dur + '.m3u8' + qs;
    }

    function xcUrl(url, start, end, now) {
        var m = /^(https?:\/\/[^/]+)(?:\/live)?\/([^/]+)\/([^/]+)\/(\d+)(?:\.(ts|m3u8))?(\?.*)?$/i.exec(url);
        if (!m) return joinQuery(url, '?utc=' + start + '&lutc=' + now);
        var durMin = Math.max(1, Math.round((end - start) / 60)), d = new Date(start * 1000);
        var stamp = datePart(d, 'Y') + '-' + datePart(d, 'm') + '-' + datePart(d, 'd') + ':' + datePart(d, 'H') + '-' + datePart(d, 'M');
        return m[1] + '/timeshift/' + m[2] + '/' + m[3] + '/' + durMin + '/' + stamp + '/' + m[4] + '.' + (m[5] || 'ts') + (m[6] || '');
    }

    // start/end — секунды unix. Поддержка shift/timeshift, append, default, flussonic(-hls/-ts)/fs, xc.
    function catchupUrl(ch, start, end, now) {
        var c = ch.catchup;
        if (!c) return '';
        now = now || Math.floor(Date.now() / 1000);
        var type = (c.type || '').toLowerCase();
        var src = c.source ? expandCatchup(c.source, start, end, now).trim() : '';
        if (src) return type === 'append' ? joinQuery(ch.url, src) : resolveRelative(ch.url, src);
        if (type === 'flussonic' || type === 'flussonic-hls' || type === 'flussonic-ts' || type === 'fs') {
            return flussonicUrl(ch.url, start, end, type === 'flussonic-ts');
        }
        if (type === 'xc') return xcUrl(ch.url, start, end, now);
        return joinQuery(ch.url, '?utc=' + start + '&lutc=' + now);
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

    // V8: подстрока держит в памяти всю строку, из которой вырезана, то есть весь сетевой кусок XMLTV.
    // Без настоящей копии фильтр не экономит память, и WebView на ТВ и планшетах падает.
    function own(s) { return JSON.parse(JSON.stringify(s)); }

    // обрезка без половинки суррогатной пары (эмодзи на границе) в конце
    function cut(s, n) {
        if (s.length <= n) return s;
        var c = s.charCodeAt(n - 1);
        return s.slice(0, c >= 0xD800 && c <= 0xDBFF ? n - 1 : n);
    }

    var MAX_BUF = 4 * 1024 * 1024; // одна передача не бывает больше: защита от бесконечного потока без </programme>

    // Потоковый разбор. opts: {fetch, accept(channelId, start, end), onBatch(arr), onProgress(bytes), signal, max, stallMs}
    // В onBatch попадают только принятые программы, поэтому память не растёт.
    // Чтобы не вешать интерфейс и не убивать WebView на слабых ТВ: разбор нарезан по времени с отдачей управления,
    // число принятых передач ограничено (opts.max), оборванный поток (opts.stallMs без данных) отменяется.
    function loadEpg(url, opts) {
        var f = opts.fetch || fetch;
        var batch = [], buf = '', bytes = 0, total = 0, max = opts.max || 400000, stallMs = opts.stallMs || 60000;
        var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, stalled = false, timer = null, reader = null;

        function stop() { clearTimeout(timer); }
        function kick() {
            clearTimeout(timer);
            timer = setTimeout(function () { stalled = true; if (ctl) ctl.abort(); if (reader) try { reader.cancel(); } catch (e) { } }, stallMs);
        }
        function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

        function take(chunk, last) {
            buf += chunk;
            var pos = 0, a, b;
            while ((a = buf.indexOf('<programme ', pos)) >= 0 && (b = buf.indexOf('</programme>', a)) >= 0) {
                var el = buf.slice(a, b);
                pos = b + 12;
                try {
                    var h = xmlAttrs(el.slice(0, el.indexOf('>')));
                    if (!h.channel || (opts.channel && !opts.channel(h.channel))) continue;
                    var st = xmltvTime(h.start), en = xmltvTime(h.stop);
                    if (!st || !en || !opts.accept(h.channel, st, en)) continue;
                    var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(el), d = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(el);
                    batch.push({ ch: own(h.channel), start: st, end: en, title: own(cut(unesc((t && t[1]) || ''), 200)), desc: own(cut(unesc((d && d[1]) || ''), 300)) });
                    total++;
                } catch (e) { /* битая передача не должна ронять весь разбор */ }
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

        function fail(e) {
            stop();
            if (reader) try { reader.cancel(); } catch (x) { }
            throw stalled ? new Error('EPG: сервер не отвечает') : e;
        }

        if (opts.signal && ctl) opts.signal.addEventListener('abort', function () { ctl.abort(); });
        kick();
        return f(url, { signal: ctl ? ctl.signal : opts.signal }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var gz = /\.gz($|\?)/.test(url), dec = new TextDecoder(), slice = Date.now();
            var body = r.body;
            if (gz && typeof DecompressionStream === 'undefined') throw new Error('Нет DecompressionStream: используйте EPG в .xml');
            // старые WebView отдают ответ без потока: читаем целиком, но разбираем кусками
            if (!body || !body.getReader) {
                if (gz) throw new Error('Этот браузер не умеет потоковое чтение: используйте EPG в .xml');
                stop(); // таймаут зависшего потока тут неприменим: r.text() молчит, пока качает всё тело
                return r.text().then(function (txt) {
                    var i = 0, STEP = 1 << 20;
                    return (function next() {
                        if (i >= txt.length) { take('', true); return total; }
                        take(txt.slice(i, i += STEP), false);
                        bytes = i; if (opts.onProgress) opts.onProgress(bytes);
                        kick();
                        return total >= max ? (take('', true), total) : tick().then(next);
                    })();
                });
            }
            if (gz) body = body.pipeThrough(new DecompressionStream('gzip'));
            reader = body.getReader();
            return (function pump() {
                return reader.read().then(function (x) {
                    kick();
                    if (stalled) throw new Error('stalled');
                    if (x.done) { take(dec.decode(), true); return total; }
                    bytes += x.value.length;
                    take(dec.decode(x.value, { stream: true }), false);
                    if (opts.onProgress) opts.onProgress(bytes);
                    if (total >= max) { take('', true); try { reader.cancel(); } catch (e) { } return total; }
                    // раз в ~30 мс отдаём управление, иначе поток данных заморозит интерфейс
                    if (Date.now() - slice > 30) { slice = Date.now(); return tick().then(pump); }
                    return pump();
                });
            })();
        }).then(function (n) { stop(); return n; }, fail);
    }

    // Диагностика для «О плагине»: на ТВ нет консоли. info собирает интерфейс, результат — строки [что, состояние].
    // info: {menu: [{name, loaded, found, hidden}], playlist: {url, count, error}, epg: {updated, channels, error, unfinished, busy}, missing: [], plugins: []}
    function diagnose(info) {
        var out = [], lost = false;
        info.menu.forEach(function (m) {
            if (m.loaded && (!m.found || m.hidden)) lost = true;
            out.push([m.name, !m.loaded ? 'не загрузился' : !m.found ? 'пункта в меню нет' : m.hidden ? 'пункт меню скрыт' : 'в порядке']);
        });
        var p = info.playlist, e = info.epg;
        out.push(['Плейлист', !p.url ? 'ссылка не задана' : p.error ? p.error : p.count ? 'каналов: ' + p.count : 'ещё не загружался']);
        out.push(['Телепрограмма', e.busy ? 'загружается' : e.unfinished ? 'прошлая загрузка не завершилась (Lampa закрылась или упала)' :
            e.error ? e.error : e.updated ? 'обновлена ' + e.updated + ', каналов: ' + e.channels : 'не загружена']);
        out.push(['Устройство', info.missing.length ? 'не поддерживает: ' + info.missing.join(', ') : 'всё нужное есть']);
        out.push(['Другие расширения', info.plugins.length ? info.plugins.join(', ') : 'нет']);
        if (lost) out.push(['Совет', 'пункт меню может убирать другое расширение: отключайте их по одному и перезапускайте Lampa']);
        return out;
    }

    // Анонимная статистика: каждый сигнал не чаще раза в день и раза в месяц по местному времени.
    function stat(kind, o) {
        if (!o.on) return;
        var month = o.date.getFullYear() + '-' + (o.date.getMonth() + 1);
        [['day', 'd' + month + '-' + o.date.getDate()], ['month', 'm' + month]].forEach(function (p) {
            var key = 'iptv_lite_stat_' + kind + '_' + p[0];
            if (o.get(key, '') === p[1]) return;
            o.set(key, p[1]);
            o.send(kind + '/' + p[0]);
        });
    }

    // Маскировка токенов, логинов и паролей в URL перед записью/отправкой лога.
    function sanitizeUrl(text) {
        return String(text == null ? '' : text).replace(/https?:\/\/[^\s"'<>]+/gi, function (u) {
            u = u.replace(/^(https?:\/\/)[^/\s@]+@/i, '$1***@');
            u = u.replace(/([?&](?:token|key|api_key|apikey|pass|password|pwd|auth|hash|sig|sign|secret|user|username|login|sid|session|device|u|p)=)[^&#]*/gi, '$1***');
            u = u.replace(/([?&]q=)[^&#]{16,}/gi, '$1***');
            u = u.replace(/(\/(?:live|timeshift)\/)[^/?#]+\/[^/?#]+(\/)/i, '$1***/***$2');
            var sp = splitQuery(u), base = sp.base, proto = base.indexOf('://'), p0 = proto < 0 ? -1 : base.indexOf('/', proto + 3);
            if (p0 >= 0) {
                var host = base.slice(0, p0), segs = base.slice(p0 + 1).split('/');
                if (segs.length === 3 && /^\d+(?:\.(?:ts|m3u8))?$/i.test(segs[2]) && !/^(?:pl|live|timeshift|hls|thls|epg|api|v\d+)$/i.test(segs[0])) {
                    segs[0] = '***';
                    segs[1] = '***';
                }
                for (var i = 0; i < segs.length; i++) {
                    var s = segs[i];
                    var mExt = /^([A-Za-z0-9_-]{10,})(\.(?:m3u8?|xml(?:\.gz)?))?$/i.exec(s);
                    if (mExt && !/^(?:archive-|index-|mono-|timeshift|dvr-|ch\d+$)/i.test(mExt[1])) segs[i] = '***' + (mExt[2] || '');
                }
                base = host + '/' + segs.join('/');
            }
            return base + sp.qs;
        });
    }

    function utf8Len(s) {
        var n = 0, i, c;
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            if (c < 0x80) n += 1;
            else if (c < 0x800) n += 2;
            else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; }
            else n += 3;
        }
        return n;
    }

    // Нарезка текста по строкам на куски не больше maxBytes в UTF-8 (для лимита 4 КБ в ntfy.sh).
    function chunkText(text, maxBytes) {
        maxBytes = maxBytes || 3200;
        var lines = String(text || '').split('\n'), out = [], cur = '', curB = 0;
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i], lb = utf8Len(ln);
            if (lb > maxBytes) { ln = cut(ln, Math.floor(maxBytes / 3)); lb = utf8Len(ln); }
            if (cur && curB + 1 + lb > maxBytes) { out.push(cur); cur = ln; curB = lb; }
            else { cur = cur ? cur + '\n' + ln : ln; curB = cur ? (curB ? curB + 1 + lb : lb) : 0; }
        }
        if (cur) out.push(cur);
        return out;
    }

    // Кольцевой буфер логов фиксированного размера: не растёт в памяти на слабых ТВ.
    function createLogger(max) {
        max = max > 0 ? max : 120;
        var entries = [];
        return {
            push: function (tag, msg) {
                entries.push({ t: Math.floor(Date.now() / 1000), tag: String(tag || 'app'), msg: cut(sanitizeUrl(String(msg == null ? '' : msg)), 240) });
                if (entries.length > max) entries.shift();
            },
            size: function () { return entries.length; },
            list: function () { return entries.slice(); },
            clear: function () { entries.length = 0; },
            format: function (header) {
                var out = [];
                if (Array.isArray(header) && header.length) {
                    for (var h = 0; h < header.length; h++) out.push(sanitizeUrl(header[h]));
                    out.push('');
                }
                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i], d = new Date(e.t * 1000);
                    out.push(pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + ' [' + e.tag + '] ' + e.msg);
                }
                return out.join('\n');
            }
        };
    }

    var api = { stat: stat, diagnose: diagnose, parseM3U: parseM3U, catchupUrl: catchupUrl, loadEpg: loadEpg, xmltvTime: xmltvTime, groupInfo: groupInfo, sanitizeUrl: sanitizeUrl, chunkText: chunkText, createLogger: createLogger };
    if (typeof module !== 'undefined') module.exports = api;
    else root.IptvCore = api;
})(typeof window !== 'undefined' ? window : this);
// Собственный экран плеера для эфира: плашка с телегидом, «О канале/О передаче», гид на весь экран с таймлайном и архивом,
// карусель каналов, избранное. Управление и с пульта, и касаниями (планшет).
// Видео играет штатный плеер Лампы, а его панель скрыта (класс fp-open). ES5, как и остальной плагин.
window.IptvPlayer = (function () {
    var CTRL = 'iptv_player', HIDE_MS = 6000, ZAP_MS = 450, NUM_MS = 1500, CAR_MS = 2500, RETRY_MS = 3000, RETRIES = 2, SEEK = 10, SWIPE_SEEK = 30;
    var GROWS = 8, GSPAN = 3 * 3600, DAYSEC = 86400;
    var st = null, styled = false, registered = false;

    // порядок кнопок на плашке: только основные действия; остальное — в меню «⋯ Ещё»
    // «Гид» стоит под рукой: при открытии плашки фокус на нём
    var BTNS = [['retry', 'Повторить'], ['pause', 'Пауза'], ['prev', '◀'], ['next', '▶'], ['guide', 'Гид'], ['restart', '↺ С начала'], ['live', 'Эфир'], ['fav', '♡'], ['menu', '⋯ Ещё'], ['close', '✕']];
    var SIZES = [['default', 'По умолчанию'], ['cover', 'Обрезать (на весь экран)'], ['fill', 'Растянуть'], ['s115', 'Увеличить 115%'], ['s130', 'Увеличить 130%'], ['v115', 'Вертикально 115%'], ['v130', 'Вертикально 130%']];
    var MV_TIP_KEY = 'iptv_lite_mv_tip';

    var CSS = '.fp-open .player-panel,.fp-open .player-info,.fp-open .player-footer,.fp-open .player-video__paused{display:none!important}' +
        '.fp{position:fixed;left:0;top:0;right:0;bottom:0;z-index:52;color:#fff;line-height:1.3;pointer-events:none;-webkit-user-select:none;user-select:none}' +
        '.fp-tap{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:auto;touch-action:none}' +
        '.fp-osd{position:absolute;top:2em;left:2.5em;padding:.6em 1em;background:rgba(26,27,28,.92);border-radius:.8em;font-size:1.3em;opacity:0;transition:opacity .15s;pointer-events:none}' +
        '.fp-osd--show{opacity:1}.fp-osd b{font-size:1.8em;margin-right:.5em}' +
        '.fp-info{position:absolute;left:2.5em;right:2.5em;bottom:2em;padding:1.2em 1.5em;background:rgba(26,27,28,.94);border-radius:1em;opacity:0;transform:translateY(1em);transition:opacity .2s,transform .2s;pointer-events:none}' +
        '.fp-info--show{opacity:1;transform:none;pointer-events:auto}' +
        '.fp-main{display:flex;align-items:center}' +
        '.fp-logo{width:7em;height:5em;margin-right:1.5em;flex-shrink:0;border-radius:.6em;background:rgba(255,255,255,.06) center/contain no-repeat}' +
        '.fp-body{flex-grow:1;min-width:0}.fp-line{display:flex;align-items:center;opacity:.85;font-size:1.1em}.fp-ch{flex-grow:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-badge{margin-left:.6em;padding:.1em .5em;border-radius:.3em;background:#e53935;font-size:.8em;font-weight:600;white-space:nowrap}.fp-badge--err{background:#6d1d1d}.fp-badge--q{background:rgba(255,255,255,.2)}.fp-badge--wait{background:#8a6d00}.fp-badge--pause{background:#1976d2}' +
        '.fp-left{margin-left:1em;opacity:.8;white-space:nowrap}.fp-clock{margin-left:1em}' +
        '.fp-title{font-size:1.6em;font-weight:600;margin:.2em 0 .4em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
        '.fp-prog{display:flex;align-items:center;opacity:.85}.fp-prog span{min-width:3em}.fp-barw{flex-grow:1;padding:.7em .8em;cursor:pointer}.fp-bar{height:.3em;border-radius:.15em;background:rgba(255,255,255,.18);overflow:hidden}' +
        '.fp-bar i{display:block;height:100%;width:0;background:#fff}.fp-next{margin-top:.2em;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
        '.fp-btns{margin-top:.6em;display:flex;align-items:center;flex-wrap:wrap;gap:.45em}.fp-btn{display:inline-flex;align-items:center;justify-content:center;padding:.5em 1.05em;margin:0;border-radius:.45em;background:rgba(255,255,255,.12);cursor:pointer;white-space:nowrap}.fp-btn.focus{background:#fff;color:#000}.fp--touch .fp-btn{padding:.75em 1.2em}' +
        '.fp-more{display:none;margin-top:1em;padding-top:1em;border-top:1px solid rgba(255,255,255,.12)}.fp-info--more .fp-more{display:block}' +
        '.fp-more h3{margin:0 0 .3em;font-size:1.4em}.fp-more p{margin:.2em 0;line-height:1.45;max-height:8.7em;overflow:hidden}.fp-dim{opacity:.6}' +
        '.fp-car{position:absolute;left:0;right:0;bottom:15em;text-align:center;white-space:nowrap;opacity:0;visibility:hidden;transition:opacity .15s;pointer-events:none}.fp-car--show{opacity:1;visibility:visible}' +
        '.fp-car__card{display:inline-block;vertical-align:bottom;width:9em;margin:0 .4em;padding:.6em .5em;box-sizing:border-box;border-radius:.8em;border:.2em solid transparent;background:rgba(26,27,28,.88);opacity:.7;pointer-events:auto;cursor:pointer}' +
        '.fp-car__card--cur{opacity:1;border-color:#fff}.fp-car__logo{height:3.6em;border-radius:.4em;background:rgba(255,255,255,.06) center/contain no-repeat;line-height:3.6em;font-weight:600}' +
        '.fp-car__name,.fp-car__prog{margin-top:.3em;overflow:hidden;text-overflow:ellipsis}.fp-car__prog{opacity:.6;font-size:.85em}' +
        '.fp-guide{display:none;flex-direction:column;position:absolute;left:0;top:0;right:0;bottom:0;padding:1.5em 2em;background:rgba(12,13,14,.97);pointer-events:auto;box-sizing:border-box;touch-action:none}' +
        '.fp-g-top{position:relative;height:7em;flex-shrink:0;overflow:hidden;padding-right:3em}.fp-g-title{font-size:1.7em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fp-g-meta{margin-top:.2em;opacity:.8}.fp-g-desc{margin-top:.3em;opacity:.6;max-height:2.7em;overflow:hidden}' +
        '.fp-g-close{position:absolute;right:0;top:0;width:2em;height:2em;line-height:2em;text-align:center;font-size:1.5em;cursor:pointer}' +
        '.fp-g-head{display:flex;height:2.2em;flex-shrink:0;align-items:center}.fp-g-ruler{position:relative;flex-grow:1;height:100%}.fp-g-tick{position:absolute;top:.4em;padding-left:.4em;border-left:.1em solid rgba(255,255,255,.25);opacity:.7;white-space:nowrap}' +
        '.fp-g-body{position:relative;flex-grow:1;overflow:hidden}.fp-g-row{display:flex;height:3.2em;margin-bottom:.3em}.fp-g-ch{width:22%;flex-shrink:0;display:flex;align-items:center;box-sizing:border-box;padding:0 .8em;margin-right:.3em;border-radius:.4em;background:rgba(255,255,255,.06);cursor:pointer}' +
        '.fp-g-cat{justify-content:space-between}.fp-g-catname{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fp-g-arrow{padding:0 .5em;opacity:.6}.fp-g-cat--focus{background:#fff!important;color:#000}.fp-g-day{position:absolute;right:0;top:.4em;opacity:.5}' +
        '.fp-g-row--sel .fp-g-ch{background:rgba(255,255,255,.25)}.fp-g-row--cur .fp-g-name{font-weight:600}.fp-g-num{width:2.4em;opacity:.55}.fp-g-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-g-tl{position:relative;flex-grow:1;overflow:hidden}.fp-g-p{position:absolute;top:0;bottom:0;box-sizing:border-box;padding:0 .7em;border-right:.25em solid transparent;background-clip:padding-box;background-color:rgba(255,255,255,.09);border-radius:.4em;display:flex;align-items:center;white-space:nowrap;overflow:hidden;cursor:pointer}' +
        '.fp-g-p--past{color:rgba(255,255,255,.6)}.fp-g-p--noarch{color:rgba(255,255,255,.3);background-color:rgba(255,255,255,.04)}.fp-g-p--now{background-color:rgba(255,255,255,.18)}.fp-g-p--sel{background-color:#fff!important;color:#000!important}' +
        '.fp-g-empty{padding:.9em .8em;opacity:.4}.fp-g-nowbox{position:absolute;top:0;bottom:0;left:22%;right:0;margin-left:.3em;pointer-events:none}.fp-g-now{position:absolute;top:0;bottom:0;width:.12em;background:#e53935;pointer-events:none}' +
        '.fp--ny .fp-info{border:1px solid rgba(251,191,36,.35);box-shadow:0 0 18px rgba(251,191,36,.12)}' +
        '.fp--ny .fp-bar i{background:linear-gradient(90deg,#ef4444,#fbbf24,#22c55e)}' +
        '.fp-mv{position:absolute;left:0;top:0;right:0;bottom:0;background:#050608;pointer-events:auto;z-index:2;overflow:hidden;touch-action:none}' +
        '.fp-mv--split{display:flex;align-items:center;justify-content:center}' +
        '.fp-mv-pane{position:relative;background:#000;overflow:hidden;box-sizing:border-box;cursor:pointer}' +
        '.fp-mv--split .fp-mv-pane{flex:1;height:100%;border:3px solid transparent;transition:border-color .15s}' +
        '.fp-mv--split .fp-mv-pane--act{border-color:#fbbf24}' +
        '.fp-mv--pip .fp-mv-pane--main{position:absolute;left:0;top:0;right:0;bottom:0;border:2px solid transparent}' +
        '.fp-mv--pip .fp-mv-pane--pip{position:absolute;right:2em;bottom:4.5em;width:32%;height:32%;min-width:180px;min-height:110px;border-radius:.7em;border:3px solid rgba(255,255,255,.45);box-shadow:0 12px 32px rgba(0,0,0,.75);z-index:4}' +
        '.fp-mv--pip .fp-mv-pane--act{border-color:#fbbf24}' +
        '.fp-mv-vid{width:100%;height:100%;object-fit:contain;background:#000;display:block}' +
        '.fp-mv-hud{position:absolute;left:.7em;right:.7em;top:.6em;display:flex;align-items:center;gap:.4em;pointer-events:none;z-index:3}' +
        '.fp-mv-pill{background:rgba(16,18,22,.82);color:#fff;padding:.25em .6em;border-radius:.35em;font-size:.9em;max-width:75%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-mv-sound{margin-left:auto;background:rgba(16,18,22,.82);padding:.2em .5em;border-radius:.35em;font-size:.85em}' +
        '.fp-mv-err{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(10,12,16,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:1em;z-index:5;gap:.6em}' +
        '.fp-mv-err__t{font-size:1em;max-width:90%;opacity:.92}' +
        '.fp-mv-err__btns{display:flex;gap:.6em;flex-wrap:wrap;justify-content:center}' +
        '.fp-mv-bar{position:absolute;left:50%;bottom:1em;transform:translateX(-50%);display:flex;gap:.5em;padding:.4em .6em;background:rgba(16,18,22,.86);border-radius:.6em;z-index:6;opacity:.92;pointer-events:auto}' +
        '.fp-mv-bar .fp-btn{margin:0;padding:.4em .85em;font-size:.9em}' +
        '.fp-mv-note{position:absolute;left:50%;top:1em;transform:translateX(-50%);background:rgba(16,18,22,.88);padding:.35em .9em;border-radius:.4em;font-size:.85em;z-index:7;pointer-events:none;white-space:nowrap}' +
        '.fp-mv-pane--pip .fp-mv-hud{font-size:.82em}';

    function el(cls, html) { var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; }
    function div(cls, text) { var d = el(cls); if (text != null) d.textContent = text; return d; }
    function txt(n, s) { n.textContent = s == null ? '' : s; }
    function pick(arr, i) { return i >= 0 && i < arr.length ? arr[i] : null; }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function logoCss(ch) { return ch.logo ? 'url("' + String(ch.logo).replace(/"/g, '%22') + '")' : ''; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
    function video() { return Lampa.PlayerVideo.video ? Lampa.PlayerVideo.video() : null; }

    function cur() { return st.list[st.idx]; }
    function progs() { return st.env.progs(cur()); }
    function at(a, t) { for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return i; return -1; }
    function curI(a) { if (st.arch) { for (var j = 0; j < a.length; j++) if (a[j][0] === st.arch[0]) return j; return -1; } return at(a, st.env.now()); }
    function canArchive(ch, p) { var t = st.env.now(), d = st.env.archiveDays(ch); return d > 0 && p[1] <= t && p[0] >= t - d * DAYSEC; }
    function canRestart(ch, p) { var t = st.env.now(), d = st.env.archiveDays(ch); return !!(d > 0 && p && p[0] < t && t < p[1] && p[0] >= t - d * DAYSEC); }
    function curLiveProg() { var a = progs(); return pick(a, at(a, st.env.now())); }
    function restartCurrent() {
        if (!st) return;
        var ch = cur(), p = curLiveProg();
        if (!canRestart(ch, p)) return Lampa.Noty.show('Перемотка эфира недоступна для этого канала');
        st.arch = [p[0], p[1], p[2], p[3] || ''];
        st.tsOffset = 0;
        start();
        if (st) { osd('↺', 'С начала'); showInfo(true); }
    }
    function liveSeekBack(sec) {
        if (!st || st.arch) return false;
        var ch = cur(), p = curLiveProg(), t = st.env.now();
        if (!canRestart(ch, p)) return false;
        var target = Math.max(p[0], t - Math.max(10, sec));
        st.arch = [p[0], p[1], p[2], p[3] || ''];
        st.tsOffset = Math.max(0, target - p[0]);
        start();
        if (st) { osd('−' + Math.round(t - target), 'сек'); showInfo(true); }
        return true;
    }
    function leftText(sec) { if (sec <= 0) return ''; var m = Math.ceil(sec / 60); return 'ещё ' + (m >= 60 ? Math.floor(m / 60) + ' ч ' + two(m % 60) + ' мин' : m + ' мин'); }
    function qualText(w, h) { return (h >= 2160 ? '4K' : h >= 1080 ? 'FHD' : h >= 720 ? 'HD' : 'SD') + ' ' + w + '×' + h; }

    // ───── порядок кнопок на плашке ─────
    function visible(k) {
        if (k === 'retry') return st.error;
        if (k === 'restart') return !st.arch && canRestart(cur(), curLiveProg());
        if (k === 'live') return !!st.arch;
        return true;
    }
    function focusBtn(k) {
        st.focus = k;
        BTNS.forEach(function (b) { st.btnEls[b[0]].className = 'fp-btn' + (b[0] === k ? ' focus' : ''); });
    }
    function moveFocus(d) {
        var ks = BTNS.map(function (b) { return b[0]; }).filter(visible), i = ks.indexOf(st.focus);
        focusBtn(ks[Math.max(0, Math.min(ks.length - 1, (i < 0 ? 0 : i) + d))]);
    }

    function renderInfo() {
        var ch = cur(), a = progs(), i = curI(a), p = st.arch || pick(a, i), nx = pick(a, i + 1), t = st.env.now(), v = video(), sec = 0;
        st.logo.style.backgroundImage = logoCss(ch);
        txt(st.chName, (st.idx + 1) + '  ' + ch.name);
        txt(st.clock, st.env.hm(t));
        txt(st.title, p ? p[2] : 'Нет данных о передаче');
        txt(st.t0, p ? st.env.hm(p[0]) : '');
        txt(st.t1, p ? st.env.hm(p[1]) : '');
        var elapsed = st.arch ? (v && v.currentTime) || 0 : p ? t - p[0] : 0;
        st.val.style.width = p && p[1] > p[0] ? Math.max(0, Math.min(100, elapsed / (p[1] - p[0]) * 100)) + '%' : '0';
        if (p) sec = p[1] - p[0] - elapsed;
        txt(st.left, leftText(sec));
        txt(st.next, nx ? 'Далее: ' + st.env.hm(nx[0]) + '  ' + nx[2] : '');
        // метки: ошибка / переподключение / пауза / архив
        var b = st.error ? ['fp-badge fp-badge--err', 'Ошибка потока'] : st.wait ? ['fp-badge fp-badge--wait', 'Переподключение…'] : st.paused ? ['fp-badge fp-badge--pause', st.arch ? 'Пауза · Архив' : 'Пауза'] : st.arch ? ['fp-badge', 'Архив'] : null;
        st.badge.style.display = b ? '' : 'none';
        if (b) { st.badge.className = b[0]; txt(st.badge, b[1]); }
        st.qual.style.display = st.q ? '' : 'none';
        txt(st.qual, st.q);
        BTNS.forEach(function (x) { st.btnEls[x[0]].style.display = visible(x[0]) ? '' : 'none'; });
        txt(st.btnEls.pause, st.paused ? 'Плей' : 'Пауза');
        txt(st.btnEls.fav, st.env.isFav(ch) ? '♥' : '♡');
        if (!visible(st.focus)) focusBtn('guide');
        if (st.more) renderMore();
    }

    function renderMore() {
        var ch = cur(), a = progs(), i = curI(a), p = st.arch || pick(a, i), nx = pick(a, i + 1), h;
        if (st.more === 'program' || st.more === 'nextp') {
            var q = st.more === 'nextp' ? nx : p;
            h = q ? '<h3>' + esc(q[2]) + '</h3><p class="fp-dim">' + esc(st.env.dayLabel(q[0]) + ', ' + st.env.hm(q[0]) + '–' + st.env.hm(q[1])) + '</p><p>' + esc(q[3] || 'Описание отсутствует') + '</p>'
                : '<h3>Нет данных о передаче</h3><p class="fp-dim">Для этого канала нет телегида. Проверьте ссылку EPG в настройках.</p>';
        } else {
            var days = st.env.archiveDays(ch);
            h = '<h3>' + esc(ch.name) + '</h3><p class="fp-dim">Номер ' + (st.idx + 1) + ' из ' + st.list.length + ' · ' + esc(ch.group || 'без группы') + (st.q ? ' · ' + esc(st.q) : '') + '</p>' +
                '<p>Архив: ' + (days ? days + ' дн.' : 'нет') + '</p>' +
                (p ? '<p>Сейчас: ' + esc(st.env.hm(p[0]) + ' ' + p[2]) + '</p>' : '') + (nx ? '<p>Далее: ' + esc(st.env.hm(nx[0]) + ' ' + nx[2]) + '</p>' : '');
        }
        st.moreBox.innerHTML = h;
    }

    function osd(num, name) {
        st.osd.innerHTML = '<b></b><span></span>';
        txt(st.osd.firstChild, num);
        txt(st.osd.lastChild, name);
        st.osd.className = 'fp-osd fp-osd--show';
        clearTimeout(st.osdTimer);
        st.osdTimer = setTimeout(function () { st.osd.className = 'fp-osd'; }, 1500);
    }

    // карусель соседних каналов при переключении
    function showCarousel(center) {
        var box = st.car; box.innerHTML = '';
        for (var d = -2; d <= 2; d++) {
            var i = center + d, ch = st.list[i]; if (!ch) continue;
            var a = st.env.progs(ch), p = pick(a, at(a, st.env.now())), card = div('fp-car__card' + (d === 0 ? ' fp-car__card--cur' : '')), lg = div('fp-car__logo', ch.logo ? '' : ch.name.slice(0, 3));
            lg.style.backgroundImage = logoCss(ch);
            card.appendChild(lg); card.appendChild(div('fp-car__name', (i + 1) + ' ' + ch.name)); card.appendChild(div('fp-car__prog', p ? p[2] : ''));
            card.onclick = (function (n) { return function () { go(n); }; })(i);
            box.appendChild(card);
        }
        box.className = 'fp-car fp-car--show';
        clearTimeout(st.carTimer);
        st.carTimer = setTimeout(hideCarousel, CAR_MS);
    }
    function hideCarousel() { if (st) { clearTimeout(st.carTimer); st.car.className = 'fp-car'; } }

    // ───── телегид на весь экран: таймлайн, прошедшие передачи играются из архива ─────
    function status(ch, p) {
        var t = st.env.now();
        return p[0] <= t && t < p[1] ? 'В эфире' : p[1] <= t ? (canArchive(ch, p) ? 'Архив: OK — смотреть' : 'Архива нет') : 'Ещё не началась';
    }
    function pct(g, t) { return (t - g.ws) / GSPAN * 100; }

    function renderGuide() {
        var g = st.guide, box = st.guideBox, now = st.env.now(), n = g.list.length, we = g.ws + GSPAN, rows = g.zone === 'rows';
        var top = Math.max(0, Math.min(g.sel - (GROWS >> 1), n - GROWS));
        var sch = g.list[g.sel], sa = sch ? st.env.progs(sch) : [], sp = pick(sa, at(sa, g.t));
        box.innerHTML = '';
        var info = div('fp-g-top');
        if (st.touch) { var x = div('fp-g-close', '✕'); x.onclick = closeGuide; info.appendChild(x); }
        if (!sch) { info.appendChild(div('fp-g-title', 'В категории нет каналов')); box.appendChild(info); return; }
        info.appendChild(div('fp-g-title', sp ? sp[2] : sch.name));
        info.appendChild(div('fp-g-meta', sp ? sch.name + ' · ' + st.env.dayLabel(sp[0]) + ', ' + st.env.hm(sp[0]) + '–' + st.env.hm(sp[1]) + ' · ' + status(sch, sp) : sch.name + ' · нет данных телегида'));
        info.appendChild(div('fp-g-desc', sp ? sp[3] || '' : ''));
        box.appendChild(info);
        // шапка: категория и линейка времени
        var head = div('fp-g-head'), ruler = div('fp-g-ruler'), cat = div('fp-g-ch fp-g-cat' + (rows ? '' : ' fp-g-cat--focus'));
        var l = div('fp-g-arrow', '◀'), r = div('fp-g-arrow', '▶');
        l.onclick = function () { guideCat(-1); }; r.onclick = function () { guideCat(1); };
        cat.appendChild(l); cat.appendChild(div('fp-g-catname', g.groups[g.cat] ? g.groups[g.cat].name : 'Текущий список')); cat.appendChild(r);
        head.appendChild(cat); head.appendChild(ruler); ruler.appendChild(div('fp-g-day', st.env.dayLabel(g.ws)));
        for (var s = Math.ceil(g.ws / 1800) * 1800; s < we; s += 1800) { var tk = div('fp-g-tick', st.env.hm(s)); tk.style.left = pct(g, s) + '%'; ruler.appendChild(tk); }
        box.appendChild(head);
        // строки каналов
        var body = div('fp-g-body');
        for (var k = top; k < Math.min(n, top + GROWS); k++) {
            var ch = g.list[k], a = st.env.progs(ch), gi = at(a, g.t);
            var row = div('fp-g-row' + (rows && k === g.sel ? ' fp-g-row--sel' : '') + (ch === cur() ? ' fp-g-row--cur' : '')), tl = div('fp-g-tl'), name = div('fp-g-ch');
            name.appendChild(div('fp-g-num', k + 1)); name.appendChild(div('fp-g-name', ch.name));
            name.onclick = (function (kk) { return function () { guideTapChannel(kk); }; })(k);
            row.appendChild(name);
            for (var j = 0; j < a.length; j++) {
                var p = a[j]; if (p[1] <= g.ws || p[0] >= we) continue;
                var lf = Math.max(0, pct(g, p[0])), w = Math.min(100, pct(g, p[1])) - lf;
                if (w < 0.8) continue;
                var b = div('fp-g-p' + (p[1] <= now ? ' fp-g-p--past' : p[0] <= now ? ' fp-g-p--now' : '') + (p[1] <= now && !canArchive(ch, p) ? ' fp-g-p--noarch' : '') + (rows && k === g.sel && j === gi ? ' fp-g-p--sel' : ''), p[2]);
                b.style.left = lf + '%'; b.style.width = w + '%';
                b.onclick = (function (kk, jj) { return function () { guideTapProgram(kk, jj); }; })(k, j);
                tl.appendChild(b);
            }
            if (!a.length) tl.appendChild(div('fp-g-empty', 'Нет данных телегида'));
            row.appendChild(tl); body.appendChild(row);
        }
        if (now >= g.ws && now < we) { var nb = div('fp-g-nowbox'), nl = div('fp-g-now'); nl.style.left = pct(g, now) + '%'; nb.appendChild(nl); body.appendChild(nb); }
        box.appendChild(body);
    }
    function openGuide() {
        showInfo(false); hideCarousel();
        var t = st.env.now(), groups = st.env.groups ? st.env.groups() : [], cat = -1;
        groups.forEach(function (x, i) { if (cat < 0 && x.list.length === st.list.length && x.list[0] === st.list[0]) cat = i; });
        st.guide = { sel: st.idx, t: t, ws: Math.floor((t - GSPAN / 4) / 1800) * 1800, tick: 0, list: st.list, groups: groups, cat: cat, zone: 'rows' };
        st.guideBox.style.display = 'flex';
        renderGuide();
    }
    function closeGuide() { st.guide = null; st.guideBox.style.display = 'none'; }
    function toggleGuide() { if (st.guide) closeGuide(); else openGuide(); }
    function guideMove(d) {
        var g = st.guide;
        if (g.zone === 'cat') { if (d > 0) g.zone = 'rows'; }
        else if (d < 0 && g.sel === 0 && g.groups.length) g.zone = 'cat';
        else g.sel = Math.max(0, Math.min(g.list.length - 1, g.sel + d));
        renderGuide();
    }
    function guideScroll(d) { var g = st.guide; g.zone = 'rows'; g.sel = Math.max(0, Math.min(g.list.length - 1, g.sel + d)); renderGuide(); }
    function guideCat(dir) {
        var g = st.guide, n = g.groups.length; if (!n) return;
        g.cat = g.cat < 0 ? (dir > 0 ? 0 : n - 1) : (g.cat + dir + n) % n;
        g.list = g.groups[g.cat].list;
        var i = g.list.indexOf(cur()); g.sel = i < 0 ? 0 : i;
        renderGuide();
    }
    function guideFollow(g) { if (g.t < g.ws || g.t >= g.ws + GSPAN) g.ws = Math.floor((g.t - GSPAN / 4) / 1800) * 1800; }
    // соседняя передача выбранного канала; без данных курсор времени сдвигается на полчаса
    function guideStep(dir) {
        var g = st.guide; if (g.zone === 'cat') return guideCat(dir);
        var a = st.env.progs(g.list[g.sel]), i = at(a, g.t), j;
        if (i >= 0) j = i + dir;
        else if (dir > 0) { for (j = 0; j < a.length && a[j][0] <= g.t; j++); }
        else { for (j = a.length - 1; j >= 0 && a[j][1] > g.t; j--); }
        if (a.length && a[j]) g.t = a[j][0]; else if (!a.length) g.t += dir * 1800; else return;
        guideFollow(g); renderGuide();
    }
    // окно времени двигается жестом: dir > 0 — к более раннему
    function guideShift(dir) {
        var g = st.guide; g.ws += (dir > 0 ? -1 : 1) * 3600;
        if (g.t < g.ws) g.t = g.ws; else if (g.t >= g.ws + GSPAN) g.t = g.ws + GSPAN - 1;
        renderGuide();
    }
    function guideTapProgram(k, j) {
        var g = st.guide, a = st.env.progs(g.list[k]), p = a[j];
        if (g.sel === k && at(a, g.t) === j) return guideEnter();
        g.zone = 'rows'; g.sel = k; g.t = Math.max(p[0], g.ws);
        renderGuide();
    }
    function guideTapChannel(k) { var g = st.guide; g.zone = 'rows'; g.sel = k; g.t = st.env.now(); guideEnter(); }
    function guideEnter() {
        var g = st.guide; if (g.zone === 'cat') { g.zone = 'rows'; return renderGuide(); }
        var ch = g.list[g.sel], a = st.env.progs(ch), p = pick(a, at(a, g.t)), t = st.env.now();
        if (p && p[1] <= t && !canArchive(ch, p)) return Lampa.Noty.show('Для этой передачи нет архива');
        if (p && p[0] > t) return Lampa.Noty.show('Передача ещё не началась');
        closeGuide();
        st.list = g.list; st.idx = g.sel; st.arch = p && p[1] <= t ? p : null;
        start(); if (st) showInfo(true);
    }

    // ───── показ плашки ─────
    function showInfo(on) {
        if (!st) return;
        clearTimeout(st.hideTimer);
        st.shown = on;
        if (on) hideCarousel();
        st.info.className = 'fp-info' + (on ? ' fp-info--show' : '') + (on && st.more ? ' fp-info--more' : '');
        if (on) { renderInfo(); focusBtn(st.focus); if (!st.more) st.hideTimer = setTimeout(function () { if (st) showInfo(false); }, HIDE_MS); }
    }
    function toggleMore(kind) {
        st.more = st.more === kind ? null : kind;
        showInfo(true);
    }

    // ───── воспроизведение и переключение ─────
    function plog(msg) { if (st && st.env && st.env.log) st.env.log('player', msg); }
    // auto — повтор после ошибки: счётчик попыток не сбрасывается
    function start(auto) {
        if (!st) return;
        var ch = cur(), ar = st.arch, nowSec = st.env.now();
        var tsStart = ar ? Math.min(nowSec - 1, ar[0] + (st.tsOffset || 0)) : 0;
        var tsEnd = ar ? Math.min(ar[1], nowSec) : 0;
        var url = ar ? st.env.catchupUrl(ch, tsStart, tsEnd > tsStart ? tsEnd : ar[1]) : ch.url;
        if (!ar) st.tsOffset = 0;
        var item = { url: url, title: ar ? ch.name + ' — ' + ar[2] : ch.name, thumbnail: ch.logo, iptv: true, tv: true };
        if (ar) item.need_check_live_stream = true;
        var mode = ar ? 'archive(' + (ch.catchup ? ch.catchup.type + ',' + ch.catchup.days + 'd' : 'none') + ' ' + ar[0] + '-' + ar[1] + ')' : 'live';
        plog((auto ? 'retry#' + st.retry + ' ' : '') + mode + ' [' + (ch.id || '-') + '] ' + ch.name + ' -> ' + url);
        clearTimeout(st.retryTimer); st.retryTimer = null;
        if (!auto) { st.retry = 0; st.wait = false; }
        st.error = false; st.paused = false; st.tracks = []; st.subs = []; st.q = ''; st.lastWarn = '';
        if (st.env.onPlay) st.env.onPlay(ch);
        if (st.started && Lampa.Player.opened()) { Lampa.PlayerVideo.destroy(); Lampa.PlayerVideo.url(url); }
        else {
            var runas = Lampa.Storage && typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field('player_iptv') : '';
            if (Lampa.Player.runas) Lampa.Player.runas(runas);
            Lampa.Player.play(item);
            if (!st) return; // внешний плеер мог синхронно закрыть IptvPlayer через событие external
            if (Lampa.Player.runas) Lampa.Player.runas(runas);
            st.started = true;
            Lampa.Controller.toggle(CTRL);
        }
    }
    function go(idx) {
        if (idx < 0 || idx >= st.list.length) return;
        st.idx = idx; st.arch = null; st.paused = false;
        osd(idx + 1, cur().name);
        if (st.guide) return;
        showCarousel(idx);
        if (st.shown) renderInfo();
        clearTimeout(st.zapTimer);
        st.zapTimer = setTimeout(function () { if (!st) return; start(); if (st) showInfo(true); }, ZAP_MS);
    }
    function digit(n) {
        st.num = (st.num || '') + n;
        var i = +st.num - 1, ch = st.list[i];
        osd(st.num, ch ? ch.name : 'Нет такого канала');
        if (ch) showCarousel(i);
        clearTimeout(st.numTimer);
        st.numTimer = setTimeout(function () { st.num = ''; if (ch) go(i); }, NUM_MS);
    }
    function seek(d) {
        var v = video(); if (!v || !st.arch) return;
        Lampa.PlayerVideo.to(Math.max(0, (v.currentTime || 0) + d));
        osd(d > 0 ? '+' + d : '−' + (-d), 'сек');
    }
    var pauseEv = false;
    function onPause() { pauseEv = true; if (st) { st.paused = true; if (st.shown) renderInfo(); } }
    function onPlay() { pauseEv = true; if (st) { st.paused = false; if (st.shown) renderInfo(); } }
    function togglePause(want) {
        if (!st) return;
        var pv = Lampa.PlayerVideo, v = video(), curPaused = st.paused || !!(v && v.paused);
        if (want === false && !curPaused) return;
        pauseEv = false;
        if (want === false && pv && typeof pv.play === 'function') {
            pv.play();
            if (!pauseEv) st.paused = false;
        } else if (pv && typeof pv.playpause === 'function') {
            pv.playpause();
            if (!pauseEv) st.paused = (v && typeof v.paused === 'boolean' && v.paused !== curPaused) ? v.paused : !curPaused;
        } else if (v) {
            if (curPaused) {
                if (typeof v.play !== 'function') return;
                v.play();
                if (!pauseEv) st.paused = (typeof v.paused === 'boolean') ? v.paused : false;
            } else {
                if (typeof v.pause !== 'function') return;
                v.pause();
                if (!pauseEv) st.paused = (typeof v.paused === 'boolean') ? v.paused : true;
            }
        } else return;
        osd(st.paused ? '❚❚' : '▶', st.paused ? 'Пауза' : 'Плей');
        if (st.shown) renderInfo();
    }
    function toggleFav() {
        var ch = cur(); st.env.toggleFav(ch);
        Lampa.Noty.show(st.env.isFav(ch) ? 'Канал добавлен в избранное' : 'Канал убран из избранного');
        showInfo(true);
    }

    // ───── аудиодорожки, субтитры и масштаб экрана прямо из плашки FusionTV ─────
    function onTracks(e) { if (st) st.tracks = (e && e.tracks) ? e.tracks : (Array.isArray(e) ? e : []); }
    function onSubs(e) { if (st) st.subs = (e && e.subs) ? e.subs : (Array.isArray(e) ? e : []); }
    function triggerPanelBtn(sel) {
        var btn = null;
        if (Lampa.PlayerPanel && typeof Lampa.PlayerPanel.render === 'function') {
            var r = Lampa.PlayerPanel.render();
            if (r && typeof r.find === 'function') btn = r.find(sel);
        }
        if ((!btn || !btn.length) && typeof window.$ === 'function') btn = window.$(sel);
        if (btn && btn.length && !(typeof btn.hasClass === 'function' && btn.hasClass('hide'))) {
            showInfo(false);
            btn.trigger('hover:enter');
            return true;
        }
        return false;
    }
    function trackName(t, i, def) {
        return (t && ((t.extra && (t.extra.name || t.extra.title)) || t.name || t.label || t.language)) || (def + ' ' + (i + 1));
    }
    function openTracks() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__tracks')) return;
        var v = video(), list = st.tracks && st.tracks.length ? st.tracks : (v && v.audioTracks && v.audioTracks.length ? Array.prototype.slice.call(v.audioTracks) : []);
        if (!list.length) return Lampa.Noty.show('Нет доступных аудиодорожек');
        var items = list.map(function (t, i) {
            return { title: esc(trackName(t, i, 'Дорожка')), selected: !!(t.selected || t.enabled), index: i };
        });
        showInfo(false);
        Lampa.Select.show({
            title: 'Аудиодорожка',
            items: items,
            onSelect: function (a) {
                list.forEach(function (t, i) {
                    var on = i === a.index;
                    if ('selected' in t) t.selected = on;
                    if ('enabled' in t && typeof t.enabled === 'boolean') t.enabled = on;
                });
                if (st) { Lampa.Controller.toggle(CTRL); osd('♪', trackName(list[a.index], a.index, 'Дорожка')); }
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }
    function openSubs() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__subs')) return;
        var v = video(), list = st.subs && st.subs.length ? st.subs : (v && v.textTracks && v.textTracks.length ? Array.prototype.slice.call(v.textTracks) : []);
        if (!list.length) return Lampa.Noty.show('Нет доступных субтитров');
        var anyOn = list.some(function (t) { return !!(t.selected || t.mode === 'showing'); });
        var items = [{ title: 'Выключить', selected: !anyOn, index: -1 }].concat(list.map(function (t, i) {
            return { title: esc(trackName(t, i, 'Субтитры')), selected: !!(t.selected || t.mode === 'showing'), index: i };
        }));
        showInfo(false);
        Lampa.Select.show({
            title: 'Субтитры',
            items: items,
            onSelect: function (a) {
                list.forEach(function (t, i) {
                    var on = i === a.index;
                    if ('selected' in t) t.selected = on;
                    if ('mode' in t) t.mode = on ? 'showing' : 'disabled';
                });
                if (st) { Lampa.Controller.toggle(CTRL); osd('CC', a.index < 0 ? 'Выкл' : trackName(list[a.index], a.index, 'Субтитры')); }
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }
    function openSize() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__size')) return;
        var curSize = (Lampa.Storage && typeof Lampa.Storage.field === 'function' && Lampa.Storage.field('player_size')) || st.size || 'default';
        st.size = curSize;
        var items = SIZES.map(function (x) { return { title: x[1], val: x[0], selected: curSize === x[0] }; });
        showInfo(false);
        Lampa.Select.show({
            title: 'Масштаб экрана',
            items: items,
            onSelect: function (a) {
                if (!st) return;
                st.size = a.val;
                if (Lampa.PlayerVideo && typeof Lampa.PlayerVideo.size === 'function') Lampa.PlayerVideo.size(a.val);
                else {
                    var v = video();
                    if (v && v.style) {
                        v.style.objectFit = a.val === 'cover' ? 'cover' : a.val === 'fill' ? 'fill' : 'contain';
                        v.style.transform = a.val === 's115' ? 'scale(1.15)' : a.val === 's130' ? 'scale(1.3)' : a.val === 'v115' ? 'scaleY(1.15)' : a.val === 'v130' ? 'scaleY(1.3)' : '';
                    }
                }
                if (Lampa.Storage && typeof Lampa.Storage.set === 'function') Lampa.Storage.set('player_size', a.val);
                Lampa.Controller.toggle(CTRL);
                osd('⤢', a.title);
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }

    // ───── мультипросмотр (2 экрана: 50/50 и Основной + PiP) ─────
    function mvGetStore(k, def) {
        if (st && st.env && st.env.getStore) return st.env.getStore(k, def);
        return Lampa.Storage && typeof Lampa.Storage.get === 'function' ? Lampa.Storage.get(k, def) : def;
    }
    function mvSetStore(k, v) {
        if (st && st.env && st.env.setStore) return st.env.setStore(k, v);
        if (Lampa.Storage && typeof Lampa.Storage.set === 'function') Lampa.Storage.set(k, v);
    }
    function mvAllList() {
        var all = st && st.env && st.env.allChannels ? st.env.allChannels() : null;
        return all && all.length ? all : (st ? st.list : []);
    }
    function mvBackCtrl() {
        if (st && Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle(CTRL);
    }
    function mvSources() {
        var out = [], seen = {};
        function add(name, list) {
            if (!list || !list.length || seen[name]) return;
            seen[name] = 1;
            out.push({ title: esc(name) + ' (' + list.length + ')', name: name, list: list });
        }
        var fav = st.env.favChannels ? st.env.favChannels() : [];
        var rec = st.env.recentChannels ? st.env.recentChannels() : [];
        add('Избранное', fav);
        add('Недавние', rec);
        if (st.env.groups) {
            st.env.groups().forEach(function (g) {
                if (g.name !== 'Избранное') add(g.name, g.list);
            });
        }
        add('Все каналы', mvAllList());
        return out;
    }
    function pickMvChannel(title, onPick, onCancel) {
        if (!st) return;
        var cats = mvSources();
        if (!cats.length) {
            Lampa.Noty.show('Нет доступных каналов');
            if (onCancel) onCancel();
            return;
        }
        showInfo(false);
        function pickFrom(cat) {
            var items = cat.list.slice(0, 500).map(function (c, i) {
                var pl = c.playlistName ? ' · ' + esc(c.playlistName) : '';
                return { title: esc((i + 1) + '. ' + c.name) + pl, ch: c, list: cat.list };
            });
            Lampa.Select.show({
                title: esc(cat.name),
                items: items,
                onSelect: function (a) { mvBackCtrl(); if (st) onPick(a.ch, a.list); },
                onBack: function () { setTimeout(pickCat, 0); }
            });
        }
        function pickCat() {
            Lampa.Select.show({
                title: title,
                items: cats,
                onSelect: function (a) { setTimeout(function () { pickFrom(a); }, 0); },
                onBack: function () { mvBackCtrl(); if (onCancel) onCancel(); }
            });
        }
        pickCat();
    }
    function promptMultiview() {
        if (!st) return;
        if (!mvGetStore(MV_TIP_KEY, '')) {
            mvSetStore(MV_TIP_KEY, '1');
            Lampa.Noty.show('Открывается 2 потока одновременно: нужен тариф на 2 устройства или каналы из разных плейлистов');
        }
        pickMvChannel('2-й экран: выберите канал', function (ch, list) {
            if (st) openMultiview(ch, list);
        }, function () {
            if (st && !st.mv) showInfo(true);
        });
    }
    function mvNote(msg) {
        if (!st || !st.mv) return;
        var m = st.mv;
        txt(m.note, msg);
        m.note.style.display = '';
        clearTimeout(m.noteTimer);
        m.noteTimer = setTimeout(function () { if (st && st.mv) st.mv.note.style.display = 'none'; }, 2400);
    }
    function mvDestroyPaneStream(p) {
        p.gen = (p.gen || 0) + 1;
        if (p.hls) {
            try { p.hls.destroy(); } catch (e) { }
            p.hls = null;
        }
        if (p.vid) {
            try { if (p.vid.pause) p.vid.pause(); } catch (e) { }
            try {
                if (typeof p.vid.removeAttribute === 'function') p.vid.removeAttribute('src');
                else p.vid.src = '';
                if (p.vid.load) p.vid.load();
            } catch (e) { }
        }
    }
    function mvShowPaneError(idx, msg) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p) return;
        p.err = msg || 'Поток не поддерживается или декодер недоступен';
        txt(p.errText, p.err);
        p.errBox.style.display = 'flex';
        plog('mv pane#' + idx + ' error: ' + p.err);
    }
    function mvHidePaneError(idx) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p) return;
        p.err = '';
        p.errBox.style.display = 'none';
    }
    function mvAttachStream(idx) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p || !p.ch) return;
        mvDestroyPaneStream(p);
        var gen = p.gen = (p.gen || 0) + 1;
        function curIdx() { return st && st.mv ? st.mv.panes.indexOf(p) : -1; }
        function alive() { return st && st.mv && p.gen === gen && curIdx() >= 0; }
        mvHidePaneError(idx);
        var url = p.ch.url;
        var vid = p.vid;
        vid.muted = (idx !== st.mv.active);
        vid.autoplay = true;
        vid.playsInline = true;
        if (vid.setAttribute) {
            vid.setAttribute('playsinline', '');
            vid.setAttribute('webkit-playsinline', '');
        }
        function tryPlay() {
            if (!alive() || p.vid !== vid || typeof vid.play !== 'function') return;
            try {
                var pr = vid.play();
                if (pr && typeof pr.catch === 'function') {
                    pr.catch(function (err) {
                        if (!alive()) return;
                        if (!vid.muted) {
                            vid.muted = true;
                            try {
                                var pr2 = vid.play();
                                if (pr2 && typeof pr2.catch === 'function') pr2.catch(function () { var ci = curIdx(); if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток'); });
                            } catch (e2) {
                                var ci2 = curIdx(); if (ci2 >= 0) mvShowPaneError(ci2, 'Не удалось запустить поток');
                            }
                        } else if (err && err.name !== 'AbortError') {
                            var ci = curIdx(); if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток');
                        }
                    });
                }
            } catch (e) {
                var ci = curIdx();
                if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток');
            }
        }
        function fallbackNative() {
            if (!alive() || p.ch.url !== url) return;
            mvDestroyPaneStream(p);
            gen = p.gen = (p.gen || 0) + 1;
            try {
                vid.src = url;
                if (typeof vid.load === 'function') vid.load();
                tryPlay();
            } catch (e) {
                var ci = curIdx();
                if (ci >= 0) mvShowPaneError(ci, 'Ошибка декодера: ' + (e && e.message || e));
            }
        }
        try {
            var isHls = /\.m3u8(\?|$|#)/i.test(url) || !/\.(mp4|mkv|webm|ts)(\?|$|#)/i.test(url);
            if (isHls && typeof window.Hls === 'function' && window.Hls.isSupported && window.Hls.isSupported()) {
                var E = window.Hls.Events || {};
                var T = window.Hls.ErrorTypes || {};
                var hls = new window.Hls({
                    enableWorker: false,
                    lowLatencyMode: false,
                    backBufferLength: 30,
                    maxBufferLength: 20,
                    maxMaxBufferLength: 40
                });
                var mediaRetries = 0, netRetries = 0;
                p.hls = hls;
                hls.on(E.MANIFEST_PARSED || 'hlsManifestParsed', function () {
                    if (alive() && p.hls === hls) tryPlay();
                });
                hls.on(E.ERROR || 'hlsError', function (ev, data) {
                    if (!alive() || p.hls !== hls || !data || !data.fatal) return;
                    var ci = curIdx();
                    if (ci < 0) return;
                    var type = data.type;
                    if (type === (T.MEDIA_ERROR || 'mediaError')) {
                        if (mediaRetries === 0) {
                            mediaRetries++;
                            plog('mv pane#' + ci + ' hls recoverMediaError');
                            try { hls.recoverMediaError(); return; } catch (e) { }
                        } else if (mediaRetries === 1) {
                            mediaRetries++;
                            plog('mv pane#' + ci + ' hls swapAudioCodec + recoverMediaError');
                            try { hls.swapAudioCodec(); hls.recoverMediaError(); return; } catch (e) { }
                        }
                        // на части ТВ/Safari нативный <video> переваривает кодек, который отклонил MSE/Hls.js
                        if (typeof vid.canPlayType === 'function' && vid.canPlayType('application/vnd.apple.mpegurl')) {
                            plog('mv pane#' + ci + ' fallback native after mediaError');
                            return fallbackNative();
                        }
                        mvShowPaneError(ci, 'Ошибка потока (HLS: mediaError)');
                    } else if (type === (T.NETWORK_ERROR || 'networkError') && netRetries < 2) {
                        netRetries++;
                        plog('mv pane#' + ci + ' hls startLoad retry=' + netRetries);
                        try { hls.startLoad(); } catch (e) { mvShowPaneError(ci, 'Ошибка сети (HLS)'); }
                    } else {
                        mvShowPaneError(ci, 'Ошибка потока (HLS' + (type ? ': ' + type : '') + ')');
                    }
                });
                hls.loadSource(url);
                hls.attachMedia(vid);
            } else {
                vid.src = url;
                tryPlay();
            }
        } catch (e) {
            var ci = curIdx();
            if (ci >= 0) mvShowPaneError(ci, 'Ошибка декодера: ' + (e && e.message || e));
        }
    }
    function mvDiffPlaylists() {
        if (!st || !st.mv) return false;
        var a = st.mv.panes[0].ch, b = st.mv.panes[1].ch;
        return !!(a && b && a.playlistName && b.playlistName && a.playlistName !== b.playlistName);
    }
    function mvRender() {
        if (!st || !st.mv) return;
        var m = st.mv, diffPl = mvDiffPlaylists();
        m.box.className = 'fp-mv fp-mv--' + m.layout;
        m.panes.forEach(function (p, i) {
            var isAct = i === m.active;
            var role = m.layout === 'pip' ? (i === m.main ? ' fp-mv-pane--main' : ' fp-mv-pane--pip') : '';
            p.el.className = 'fp-mv-pane' + role + (isAct ? ' fp-mv-pane--act' : '');
            if (p.vid) p.vid.muted = !isAct;
            var plTag = diffPl && p.ch.playlistName ? ' [' + p.ch.playlistName + ']' : '';
            txt(p.label, p.ch.name + plTag);
            txt(p.sound, isAct ? '🔊' : '🔇');
        });
        txt(m.btnLayout, m.layout === 'split' ? 'PiP' : '50/50');
    }
    function mvFocus(i) {
        if (!st || !st.mv || i < 0 || i > 1) return;
        st.mv.active = i;
        mvRender();
        var p = st.mv.panes[i];
        mvNote('Звук: ' + p.ch.name);
    }
    function mvZap(dir) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[st.mv.active];
        var list = p.list && p.list.length ? p.list : mvAllList();
        if (!list.length) return;
        var idx = list.indexOf(p.ch);
        if (idx < 0) idx = 0;
        var nextIdx = (idx + dir + list.length) % list.length;
        p.ch = list[nextIdx];
        p.list = list;
        mvRender();
        mvAttachStream(st.mv.active);
        mvNote((nextIdx + 1) + ' ' + p.ch.name);
    }
    function mvToggleLayout() {
        if (!st || !st.mv) return;
        st.mv.layout = st.mv.layout === 'split' ? 'pip' : 'split';
        mvRender();
    }
    function mvSwap() {
        if (!st || !st.mv) return;
        var m = st.mv;
        if (m.layout === 'pip') {
            m.main = m.main === 0 ? 1 : 0;
        } else {
            var tmp = m.panes[0];
            m.panes[0] = m.panes[1];
            m.panes[1] = tmp;
            m.active = m.active === 0 ? 1 : 0;
            if (m.panes[0].el.parentNode) m.panes[0].el.parentNode.insertBefore(m.panes[0].el, m.panes[1].el);
        }
        mvRender();
    }
    function mvMenu() {
        if (!st || !st.mv) return;
        var m = st.mv, act = m.panes[m.active];
        var items = [
            { title: 'Развернуть на весь экран', act: 'full' },
            { title: m.layout === 'split' ? 'Раскладка: Основной + PiP' : 'Раскладка: 50 / 50', act: 'layout' },
            { title: 'Поменять местами', act: 'swap' },
            { title: 'Выбрать канал (' + esc(act.ch.name) + ')', act: 'pick' },
            { title: 'Закрыть 2-й экран', act: 'close' }
        ];
        Lampa.Select.show({
            title: 'Мультипросмотр',
            items: items,
            onBack: mvBackCtrl,
            onSelect: function (a) {
                if (!st || !st.mv) return;
                if (a.act === 'full' || a.act === 'close') closeMultiview(false);
                else if (a.act === 'layout') { mvBackCtrl(); mvToggleLayout(); }
                else if (a.act === 'swap') { mvBackCtrl(); mvSwap(); }
                else if (a.act === 'pick') {
                    setTimeout(function () {
                        pickMvChannel('Выберите канал для окна ' + (st.mv.active + 1), function (ch, list) {
                            if (!st || !st.mv) return;
                            var p = st.mv.panes[st.mv.active];
                            p.ch = ch; p.list = list;
                            mvRender();
                            mvAttachStream(st.mv.active);
                        });
                    }, 0);
                }
            }
        });
    }
    function buildMvPane(idx, ch, list) {
        var pane = el('fp-mv-pane'), vid = document.createElement('video');
        vid.className = 'fp-mv-vid';
        vid.playsInline = true;
        if (vid.setAttribute) {
            vid.setAttribute('playsinline', '');
            vid.setAttribute('webkit-playsinline', '');
        }
        var hud = el('fp-mv-hud'), label = div('fp-mv-pill', ch.name), sound = div('fp-mv-sound', idx === 0 ? '🔊' : '🔇');
        hud.appendChild(label); hud.appendChild(sound);
        var errBox = el('fp-mv-err'), errText = div('fp-mv-err__t', ''), errBtns = el('fp-mv-err__btns');
        errBox.style.display = 'none';
        var bRetry = div('fp-btn selector', 'Повторить'), bClose = div('fp-btn selector', 'Закрыть 2-й экран');
        bRetry.onclick = function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            if (!st || !st.mv) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx >= 0) mvAttachStream(curIdx);
        };
        bClose.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); closeMultiview(false); };
        errBtns.appendChild(bRetry); errBtns.appendChild(bClose);
        errBox.appendChild(errText); errBox.appendChild(errBtns);
        vid.addEventListener('error', function () {
            if (!st || !st.mv || !obj.ch) return;
            // игнорируем ложное событие error после очистки src в mvDestroyPaneStream
            var hasSrc = !!(obj.hls || (typeof vid.getAttribute === 'function' ? vid.getAttribute('src') : vid.src));
            if (!hasSrc) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx >= 0) mvShowPaneError(curIdx, 'Ошибка воспроизведения потока');
        });
        pane.appendChild(vid); pane.appendChild(hud); pane.appendChild(errBox);
        pane.onclick = function () {
            if (!st || !st.mv) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx < 0) return;
            if (st.mv.active !== curIdx) mvFocus(curIdx);
            else mvMenu();
        };
        swipe(pane, function (kind) {
            if (!st || !st.mv || kind === 'tap') return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx < 0) return;
            if (kind === 'up' || kind === 'down') {
                st.mv.active = curIdx;
                mvZap(kind === 'up' ? 1 : -1);
            }
        });
        var obj = { el: pane, vid: vid, label: label, sound: sound, errBox: errBox, errText: errText, ch: ch, list: list, hls: null, err: '' };
        return obj;
    }
    function openMultiview(ch2, list2) {
        if (!st) return;
        if (st.mv) closeMultiview(true);
        showInfo(false); hideCarousel(); closeGuide();
        // ставим фоновое видео Лампы на паузу, чтобы не занимать 3-й видеодекодер на слабых ТВ
        var bgv = video();
        if (bgv && typeof bgv.pause === 'function') { try { bgv.pause(); } catch (e) { } }
        var box = el('fp-mv fp-mv--split');
        var p0 = buildMvPane(0, cur(), st.list);
        var p1 = buildMvPane(1, ch2, list2 && list2.length ? list2 : mvAllList());
        var bar = el('fp-mv-bar');
        var bLayout = div('fp-btn selector', 'PiP'), bSwap = div('fp-btn selector', '⇄'), bPick = div('fp-btn selector', 'Канал'), bClose = div('fp-btn selector', '✕');
        bLayout.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); mvToggleLayout(); };
        bSwap.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); mvSwap(); };
        bPick.onclick = function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            pickMvChannel('Выберите канал для окна ' + (st.mv.active + 1), function (ch, list) {
                if (!st || !st.mv) return;
                var p = st.mv.panes[st.mv.active];
                p.ch = ch; p.list = list;
                mvRender();
                mvAttachStream(st.mv.active);
            });
        };
        bClose.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); closeMultiview(false); };
        [bLayout, bSwap, bPick, bClose].forEach(function (b) { bar.appendChild(b); });
        var note = div('fp-mv-note', ''); note.style.display = 'none';
        box.appendChild(p0.el); box.appendChild(p1.el); box.appendChild(bar); box.appendChild(note);
        st.root.appendChild(box);
        st.mv = { box: box, panes: [p0, p1], layout: 'split', active: 0, main: 0, btnLayout: bLayout, note: note, noteTimer: null };
        mvRender();
        mvAttachStream(0);
        mvAttachStream(1);
        var extP = Lampa.Storage && typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field('player_iptv') : '';
        if (extP && extP !== 'inner' && extP !== 'html5' && extP !== 'hls') {
            mvNote('Внешний плеер выбран в Lampa — мультипросмотр открыт через HTML5/Hls.js');
        }
        Lampa.Controller.toggle(CTRL);
    }
    function closeMultiview(closingPlayer) {
        if (!st || !st.mv) return;
        var m = st.mv;
        st.mv = null;
        clearTimeout(m.noteTimer);
        var activePane = m.panes[m.active] || m.panes[0];
        m.panes.forEach(mvDestroyPaneStream);
        if (m.box.parentNode) m.box.parentNode.removeChild(m.box);
        if (!closingPlayer && activePane && activePane.ch) {
            var nextList = activePane.list && activePane.list.indexOf(activePane.ch) >= 0 ? activePane.list : [activePane.ch];
            st.list = nextList;
            st.idx = nextList.indexOf(activePane.ch);
            st.arch = null;
            start();
            if (st) showInfo(true);
        }
    }

    // ───── Picture-in-Picture (iPadOS Safari / Chrome / Edge / PC) ─────
    function canPiP() {
        var v = video();
        if (!v) return false;
        if (typeof v.requestPictureInPicture === 'function' && document.pictureInPictureEnabled !== false) return true;
        if (typeof v.webkitSetPresentationMode === 'function') {
            if (!v.webkitSupportsPresentationMode || v.webkitSupportsPresentationMode('picture-in-picture')) return true;
        }
        return false;
    }
    function togglePiP() {
        var v = video();
        if (!v) return Lampa.Noty.show('PiP недоступен');
        try {
            if (document.pictureInPictureElement && typeof document.exitPictureInPicture === 'function') {
                document.exitPictureInPicture();
                return;
            }
            if (typeof v.requestPictureInPicture === 'function') {
                var p = v.requestPictureInPicture();
                if (p && typeof p.catch === 'function') p.catch(function () { Lampa.Noty.show('Не удалось включить PiP'); });
                return;
            }
            if (typeof v.webkitSetPresentationMode === 'function') {
                var curMode = v.webkitPresentationMode;
                v.webkitSetPresentationMode(curMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
                return;
            }
            Lampa.Noty.show('PiP не поддерживается на этом устройстве');
        } catch (e) {
            Lampa.Noty.show('Не удалось включить PiP');
        }
    }
    function openPlayerMenu() {
        if (!st) return;
        var a = progs(), nx = pick(a, curI(a) + 1);
        var items = [
            { title: 'Режим просмотра', separator: true },
            { title: '2-й экран (мультипросмотр)', act: 'mv' }
        ];
        if (canPiP()) {
            var inPip = !!(document.pictureInPictureElement || (video() && video().webkitPresentationMode === 'picture-in-picture'));
            items.push({ title: inPip ? 'Выйти из PiP' : 'Картинка в картинке (PiP)', act: 'pip' });
        }
        items.push(
            { title: 'Звук и экран', separator: true },
            { title: 'Аудиодорожка', act: 'tracks' },
            { title: 'Субтитры', act: 'subs' },
            { title: 'Масштаб экрана', act: 'size' },
            { title: 'Информация', separator: true },
            { title: 'О канале', act: 'channel' },
            { title: 'О передаче', act: 'program' }
        );
        if (nx) items.push({ title: 'Далее: ' + esc(nx[2]), act: 'nextp' });
        showInfo(false);
        Lampa.Select.show({
            title: 'Меню плеера',
            items: items,
            onBack: function () { if (st) { Lampa.Controller.toggle(CTRL); showInfo(true); } },
            onSelect: function (item) {
                if (!st) return;
                if (item.act === 'mv') setTimeout(promptMultiview, 0);
                else if (item.act === 'pip') { Lampa.Controller.toggle(CTRL); togglePiP(); }
                else if (item.act === 'tracks') setTimeout(openTracks, 0);
                else if (item.act === 'subs') setTimeout(openSubs, 0);
                else if (item.act === 'size') setTimeout(openSize, 0);
                else { Lampa.Controller.toggle(CTRL); toggleMore(item.act); }
            }
        });
    }

    // ───── управление: пульт ─────
    function activate() {
        if (!st) return;
        if (!st.shown) return showInfo(true);
        var k = st.focus;
        if (k === 'retry') { start(); return showInfo(true); }
        if (k === 'pause') { togglePause(); return showInfo(true); }
        if (k === 'prev') go(st.idx - 1);
        else if (k === 'next') go(st.idx + 1);
        else if (k === 'guide') openGuide();
        else if (k === 'menu') openPlayerMenu();
        else if (k === 'fav') toggleFav();
        else if (k === 'restart') restartCurrent();
        else if (k === 'live') { st.arch = null; st.tsOffset = 0; start(); if (st) showInfo(true); }
        else if (k === 'close') close();
        else toggleMore(k);
    }
    function back() {
        if (!st) return;
        if (st.mv) return closeMultiview(false);
        if (st.guide) return closeGuide();
        if (st.more) { st.more = null; return showInfo(true); }
        if (st.shown) return showInfo(false);
        close();
    }
    function onKey(e) {
        if (!st) return;
        var curCtrl = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        if (curCtrl && /^(select|modal|input)/i.test(curCtrl)) return;
        var c = e.code, n = c >= 48 && c <= 57 ? c - 48 : c >= 96 && c <= 105 ? c - 96 : -1;
        if (st.mv) {
            if (c === 33 || c === 427) mvZap(1);
            else if (c === 34 || c === 428) mvZap(-1);
            else if (c === 403 || c === 458 || c === 71) { if (e.event) e.event.preventDefault(); mvMenu(); }
            return;
        }
        if (c === 403 || c === 458 || c === 71) { if (e.event) e.event.preventDefault(); return toggleGuide(); }   // красная, «Guide», G
        if (st.guide) { if (c === 33 || c === 427) guideMove(-GROWS); else if (c === 34 || c === 428) guideMove(GROWS); return; }
        if (c === 32 || c === 179 || c === 10252 || c === 19) { if (e.event) e.event.preventDefault(); return togglePause(); }
        if (c === 415) { if (e.event) e.event.preventDefault(); return togglePause(false); }
        if (c === 405) toggleFav();                                       // жёлтая
        else if (c === 457) showInfo(!st.shown);                          // «Info»
        else if (n >= 0) { if (e.event) e.event.preventDefault(); digit(n); }
        else if (c === 33 || c === 427) go(st.idx + 1);
        else if (c === 34 || c === 428) go(st.idx - 1);
    }
    function side(d) {
        if (!st) return;
        if (st.mv) return mvFocus(d < 0 ? 0 : 1);
        if (st.guide) return guideStep(d);
        if (st.shown) { moveFocus(d); return showInfo(true); }
        if (st.arch) return seek(d * SEEK);                               // в архиве без плашки стрелки перематывают
        if (d < 0 && liveSeekBack(SEEK)) return;                          // в прямом эфире с catchup стрелка влево включает timeshift
        showInfo(true);
    }
    function register() {
        if (registered) return;
        registered = true;
        Lampa.Controller.add(CTRL, {
            invisible: true,
            toggle: function () { },
            up: function () { if (!st) return; if (st.mv) mvZap(1); else if (st.guide) guideMove(-1); else go(st.idx + 1); },       // вверх, как CH+, и свайп вверх — следующий канал
            down: function () { if (!st) return; if (st.mv) mvZap(-1); else if (st.guide) guideMove(1); else go(st.idx - 1); },
            left: function () { side(-1); },
            right: function () { side(1); },
            enter: function () { if (!st) return; if (st.mv) mvMenu(); else if (st.guide) guideEnter(); else activate(); },
            back: back
        });
    }

    // ───── управление: касания (планшет) ─────
    // fn(kind, delta): 'tap' | 'up' | 'down' | 'left' | 'right'
    function swipe(node, fn) {
        var x = 0, y = 0;
        node.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; x = t.clientX; y = t.clientY; });
        node.addEventListener('touchend', function (e) {
            var t = e.changedTouches[0], dx = t.clientX - x, dy = t.clientY - y, ax = Math.abs(dx), ay = Math.abs(dy);
            if (ax < 40 && ay < 40) return fn('tap', 0, e);
            if (ay >= ax) fn(dy < 0 ? 'up' : 'down', ay, e); else fn(dx < 0 ? 'left' : 'right', ax, e);
        });
    }
    function bindTouch() {
        // по видео: касание — плашка, вверх/вниз — канал, вправо/влево — перемотка архива
        swipe(st.tap, function (kind, d, e) {
            if (kind === 'tap') { e.preventDefault(); showInfo(!st.shown); }
            else if (kind === 'up') go(st.idx + 1);
            else if (kind === 'down') go(st.idx - 1);
            else if (st.arch) seek((kind === 'right' ? 1 : -1) * SWIPE_SEEK);
            else if (kind === 'left') liveSeekBack(SWIPE_SEEK);
        });
        st.tap.addEventListener('click', function () { showInfo(!st.shown); });   // мышь
        // по гиду: вверх/вниз — каналы, вправо/влево — время
        swipe(st.guideBox, function (kind, d) {
            if (!st.guide) return;
            if (kind === 'up' || kind === 'down') guideScroll((kind === 'up' ? 1 : -1) * Math.max(1, Math.round(d / 50)));
            else if (kind !== 'tap') guideShift(kind === 'right' ? 1 : -1);
        });
        st.guideBox.addEventListener('wheel', function (e) { if (st.guide) { e.preventDefault(); guideScroll(e.deltaY > 0 ? 1 : -1); } });
    }

    // ───── события видео ─────
    function onError(e) {
        if (!st) return;
        var detail = e ? (e.message || e.error || e.type || (e.code != null ? 'code ' + e.code : '')) : '';
        if (e && e.fatal === false) {
            if (detail !== st.lastWarn) { st.lastWarn = detail; plog('warn(non-fatal) ' + detail); }
            return;
        } // нефатальные сбои hls Лампа переживает сама
        if (st.retryTimer) return;
        plog('error retry=' + st.retry + '/' + RETRIES + (detail ? ' ' + detail : ''));
        if (st.retry < RETRIES) {
            st.retry++; st.wait = true;
            st.retryTimer = setTimeout(function () { if (st) start(true); }, RETRY_MS);
        } else { st.wait = false; st.error = true; st.focus = 'retry'; }
        showInfo(true);
    }
    function onLoaded() { if (st) { st.wait = false; st.retry = 0; } }
    function onSize(e) {
        if (st && e && e.width) {
            var q = qualText(e.width, e.height);
            if (st.q !== q) plog('video ' + q);
            st.q = q; onLoaded(); if (st.shown) renderInfo();
        }
    }
    // архивная передача закончилась: идём к следующей из архива, а если она уже в эфире — в эфир
    function onEnded() {
        if (!st || !st.arch) return;
        var a = progs(), nx = pick(a, curI(a) + 1), t = st.env.now();
        if (!nx || nx[0] > t) return;
        st.arch = nx[1] <= t ? (canArchive(cur(), nx) ? nx : null) : null;
        plog('ended -> ' + (st.arch ? 'next archive' : 'live'));
        start(); if (st) showInfo(true);
    }

    // ───── жизненный цикл ─────
    function close(keepPlayer) {
        if (!st) return;
        if (st.mv) closeMultiview(true);
        var s = st; st = null;
        [s.hideTimer, s.zapTimer, s.numTimer, s.osdTimer, s.carTimer, s.retryTimer].forEach(clearTimeout);
        clearInterval(s.tick);
        Lampa.Keypad.listener.remove('keydown', onKey);
        Lampa.Player.listener.remove('destroy', onDestroy);
        Lampa.Player.listener.remove('external', onExternal);
        Lampa.Controller.listener.remove('toggle', onToggle);
        Lampa.PlayerVideo.listener.remove('error', onError);
        Lampa.PlayerVideo.listener.remove('videosize', onSize);
        Lampa.PlayerVideo.listener.remove('loadeddata', onLoaded);
        Lampa.PlayerVideo.listener.remove('ended', onEnded);
        Lampa.PlayerVideo.listener.remove('pause', onPause);
        Lampa.PlayerVideo.listener.remove('play', onPlay);
        Lampa.PlayerVideo.listener.remove('tracks', onTracks);
        Lampa.PlayerVideo.listener.remove('subs', onSubs);
        document.body.classList.remove('fp-open');
        if (s.root.parentNode) s.root.parentNode.removeChild(s.root);
        if (!keepPlayer && Lampa.Player.opened()) Lampa.Player.close();
        if (!keepPlayer && Lampa.Player.runas) Lampa.Player.runas('');
        Lampa.Controller.toggle(s.prev);
    }
    function onExternal() { if (st) close(true); }                   // воспроизведение ушло во внешний плеер: не закрываем сам Lampa.Player
    function onDestroy() { if (st && st.started) close(); }          // штатный плеер закрыт (например, внешней кнопкой)
    function onToggle(e) {                                           // Лампа сама переключает контроллер на 'player': возвращаем наш
        if (st && st.started && e.name !== CTRL && /^player/.test(e.name)) setTimeout(function () { if (st) Lampa.Controller.toggle(CTRL); }, 0);
    }
    function isTouch() {
        if (Lampa.Platform && Lampa.Platform.tv && Lampa.Platform.tv()) return false;
        return 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    }

    // env: { progs(ch), now(), hm(t), dayLabel(t), archiveDays(ch), catchupUrl(ch, s, e), groups(), isFav(ch), toggleFav(ch), onPlay(ch) }
    function open(ch, list, env, arch) {
        if (st) close();
        if (!styled) { var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
        list = list && list.indexOf(ch) >= 0 ? list : [ch];
        var ny = !!(env && env.newYear && env.newYear());
        var touch = isTouch(), root = el('fp' + (touch ? ' fp--touch' : '') + (ny ? ' fp--ny' : '')), info = el('fp-info'), main = el('fp-main'), body = el('fp-body'), line = el('fp-line');
        st = {
            env: env, list: list, idx: list.indexOf(ch), root: root, info: info, touch: touch, shown: false, more: null, focus: 'guide', started: false, error: false, wait: false, paused: false, tracks: [], subs: [], size: (Lampa.Storage && Lampa.Storage.field && Lampa.Storage.field('player_size')) || 'default', retry: 0, q: '',
            prev: Lampa.Controller.enabled().name, tap: el('fp-tap'), osd: el('fp-osd'), car: el('fp-car'), logo: el('fp-logo'), chName: el('fp-ch'), badge: el('fp-badge'), qual: el('fp-badge fp-badge--q'),
            left: el('fp-left'), clock: el('fp-clock'), title: el('fp-title'), t0: document.createElement('span'), t1: document.createElement('span'), val: document.createElement('i'),
            next: el('fp-next'), moreBox: el('fp-more'), guideBox: el('fp-guide'), guide: null, arch: arch || null, btnEls: {}
        };
        var bar = el('fp-bar'), barw = el('fp-barw'), prog = el('fp-prog'), btns = el('fp-btns');
        bar.appendChild(st.val); barw.appendChild(bar);
        barw.onclick = function (e) {                                   // касание полосы перематывает архивную передачу или прямой эфир (timeshift)
            var r = barw.getBoundingClientRect();
            var ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            var p = st.arch, v = video();
            if (p && v) {
                Lampa.PlayerVideo.to(ratio * (p[1] - p[0]));
            } else if (!p) {
                var lp = curLiveProg();
                if (canRestart(cur(), lp)) {
                    var t = st.env.now();
                    var target = lp[0] + ratio * (lp[1] - lp[0]);
                    if (target < t - 5) {
                        st.arch = [lp[0], lp[1], lp[2], lp[3] || ''];
                        st.tsOffset = Math.max(0, Math.floor(target - lp[0]));
                        start();
                        if (st) showInfo(true);
                    }
                }
            }
        };
        prog.appendChild(st.t0); prog.appendChild(barw); prog.appendChild(st.t1);
        line.appendChild(st.chName); line.appendChild(st.badge); line.appendChild(st.qual); line.appendChild(st.left); line.appendChild(st.clock);
        st.title.onclick = function () { toggleMore('program'); };
        st.next.onclick = function () { toggleMore('nextp'); };
        body.appendChild(line); body.appendChild(st.title); body.appendChild(prog); body.appendChild(st.next);
        BTNS.forEach(function (b) {
            var n = el('fp-btn selector', b[1]); n.onclick = function () { focusBtn(b[0]); activate(); };
            st.btnEls[b[0]] = n; btns.appendChild(n);
        });
        body.appendChild(btns);
        main.appendChild(st.logo); main.appendChild(body);
        info.appendChild(main); info.appendChild(st.moreBox);
        [st.tap, st.osd, st.car, info, st.guideBox].forEach(function (n) { root.appendChild(n); });
        document.body.appendChild(root);
        document.body.classList.add('fp-open');
        register(); bindTouch();
        Lampa.Keypad.listener.follow('keydown', onKey);
        Lampa.Player.listener.follow('destroy', onDestroy);
        Lampa.Player.listener.follow('external', onExternal);
        Lampa.Controller.listener.follow('toggle', onToggle);
        Lampa.PlayerVideo.listener.follow('error', onError);
        Lampa.PlayerVideo.listener.follow('videosize', onSize);
        Lampa.PlayerVideo.listener.follow('loadeddata', onLoaded);
        Lampa.PlayerVideo.listener.follow('ended', onEnded);
        Lampa.PlayerVideo.listener.follow('pause', onPause);
        Lampa.PlayerVideo.listener.follow('play', onPlay);
        Lampa.PlayerVideo.listener.follow('tracks', onTracks);
        Lampa.PlayerVideo.listener.follow('subs', onSubs);
        st.tick = setInterval(function () { if (!st || st.mv) return; if (st.guide) { if (++st.guide.tick % 30 === 0) renderGuide(); } else if (st.shown) renderInfo(); }, 1000);
        start();
        if (st) showInfo(true);
    }

    return { open: open, close: close };
})();
// Ядро спорт-центра без привязки к Лампе: каталог видов спорта и лиг, разбор событий двух источников, загрузка с кэшем.
// Работает и в браузере (window.SportCore), и в node (module.exports). Код на ES5: Лампа живёт на старых ТВ.
//
// Источники (оба без ключа и с открытым CORS):
//  - ESPN (site.api.espn.com): большинство лиг мира, счёт и статус вживую, команды с логотипами;
//  - TheSportsDB (бесплатный ключ): лиги СНГ, которых нет в ESPN. Выдаёт ближайшие и прошедшие 15 матчей лиги,
//    лимит ~30 запросов в минуту, поэтому его запросы идут по одному и с паузой;
//  - официальный бэкенд мобильного приложения КХЛ (khl.api.webcaster.pro): календарь, счёт и команды КХЛ на русском.
(function (root) {
    var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
    var TSDB = 'https://www.thesportsdb.com/api/v1/json/123/';
    var ESPN2 = 'https://site.api.espn.com/apis/v2/sports/';
    var KHL = 'https://khl.api.webcaster.pro/api/khl_mobile/';
    var DAY = 86400;
    // выбор КХЛ из TheSportsDB (прежний источник) переезжает на официальный; команды старого источника не подходят
    var LEGACY = { 't:4920': 'k:khl' };

    // l: [идентификатор в источнике, название, источник]; 'e' — ESPN (идентификатор «вид/слаг»), 't' — TheSportsDB (числовой id лиги), 'k' — официальный API КХЛ
    var SPORTS = [
        { id: 'soccer', name: 'Футбол', teams: true, leagues: [
            ['soccer/rus.1', 'Россия · РПЛ', 'e'], ['5193', 'Россия · Кубок', 't', 'Russia_Cup'], ['4354', 'Украина · УПЛ', 't', 'Ukrainian_Premier_League'], ['4649', 'Казахстан · Премьер-лига', 't', 'Kazakhstan_Premier_League'],
            ['4622', 'Беларусь · Высшая лига', 't', 'Belarus_Vyscha_Liga'], ['4638', 'Грузия · Эровнули', 't', 'Georgian_Erovnuli_Liga'], ['4619', 'Армения · Премьер-лига', 't', 'Armenian_Premier_League'],
            ['4693', 'Азербайджан · Премьер-лига', 't', 'Azerbaijani_Premier_League'], ['4794', 'Узбекистан · Суперлига', 't', 'Uzbekistan_Super_League'],
            ['soccer/eng.1', 'Англия · АПЛ', 'e'], ['soccer/eng.2', 'Англия · Чемпионшип', 'e'], ['soccer/eng.fa', 'Англия · Кубок FA', 'e'],
            ['soccer/esp.1', 'Испания · Ла Лига', 'e'], ['soccer/esp.2', 'Испания · Сегунда', 'e'], ['soccer/esp.copa_del_rey', 'Испания · Кубок короля', 'e'],
            ['soccer/ger.1', 'Германия · Бундеслига', 'e'], ['soccer/ger.2', 'Германия · 2. Бундеслига', 'e'],
            ['soccer/ita.1', 'Италия · Серия A', 'e'], ['soccer/ita.2', 'Италия · Серия B', 'e'],
            ['soccer/fra.1', 'Франция · Лига 1', 'e'], ['soccer/fra.2', 'Франция · Лига 2', 'e'],
            ['soccer/ned.1', 'Нидерланды · Эредивизи', 'e'], ['soccer/por.1', 'Португалия · Примейра', 'e'], ['soccer/tur.1', 'Турция · Суперлига', 'e'],
            ['soccer/sco.1', 'Шотландия · Премьершип', 'e'], ['soccer/bel.1', 'Бельгия · Про-лига', 'e'], ['soccer/gre.1', 'Греция · Суперлига', 'e'],
            ['soccer/aut.1', 'Австрия · Бундеслига', 'e'], ['soccer/sui.1', 'Швейцария · Суперлига', 'e'], ['soccer/den.1', 'Дания · Суперлига', 'e'],
            ['soccer/swe.1', 'Швеция · Аллсвенскан', 'e'], ['soccer/nor.1', 'Норвегия · Элитсерия', 'e'], ['soccer/cze.1', 'Чехия · Первая лига', 'e'],
            ['soccer/uefa.champions', 'Лига чемпионов УЕФА', 'e'], ['soccer/uefa.europa', 'Лига Европы УЕФА', 'e'], ['soccer/uefa.europa.conf', 'Лига конференций УЕФА', 'e'],
            ['soccer/uefa.nations', 'Лига наций УЕФА', 'e'], ['soccer/uefa.euro', 'Чемпионат Европы', 'e'], ['soccer/fifa.world', 'Чемпионат мира', 'e'],
            ['soccer/usa.1', 'США · MLS', 'e'], ['soccer/bra.1', 'Бразилия · Серия A', 'e'], ['soccer/arg.1', 'Аргентина · Примера', 'e'],
            ['soccer/mex.1', 'Мексика · Лига MX', 'e'], ['soccer/jpn.1', 'Япония · J-лига', 'e'], ['soccer/chn.1', 'Китай · Суперлига', 'e'],
            ['soccer/conmebol.libertadores', 'Кубок Либертадорес', 'e']
        ] },
        { id: 'hockey', name: 'Хоккей', teams: true, leagues: [['khl', 'КХЛ', 'k'], ['hockey/nhl', 'НХЛ', 'e']] },
        { id: 'basketball', name: 'Баскетбол', teams: true, leagues: [['basketball/nba', 'НБА', 'e'], ['basketball/wnba', 'WNBA', 'e']] },
        { id: 'football', name: 'Американский футбол', teams: true, leagues: [['football/nfl', 'НФЛ', 'e']] },
        { id: 'baseball', name: 'Бейсбол', teams: true, leagues: [['baseball/mlb', 'MLB', 'e']] },
        { id: 'tennis', name: 'Теннис', teams: false, leagues: [['tennis/atp', 'ATP', 'e'], ['tennis/wta', 'WTA', 'e']] },
        { id: 'mma', name: 'MMA', teams: false, leagues: [['mma/ufc', 'UFC', 'e']] },
        { id: 'racing', name: 'Автоспорт', teams: true, leagues: [['racing/f1', 'Формула 1', 'e']] },
        { id: 'golf', name: 'Гольф', teams: false, leagues: [['golf/pga', 'PGA Tour', 'e']] }
    ];

    var BY_LEAGUE = {};
    SPORTS.forEach(function (s) {
        s.leagues = s.leagues.map(function (l) {
            // идентификатор лиги в приложении: «источник:идентификатор в источнике»
            var o = { id: l[2] + ':' + l[0], ref: l[0], name: l[1], src: l[2], q: l[3] || '', sport: s.id, sportName: s.name, teams: s.teams };
            BY_LEAGUE[o.id] = o;
            return o;
        });
    });

    function sportInfo(id) { for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i].id === id) return SPORTS[i]; return null; }
    function leagueInfo(id) { return BY_LEAGUE[id] || null; }

    // сохранённые настройки приводим к допустимому виду: чужие/устаревшие лиги и команды отбрасываем
    function normalizeCfg(c) {
        c = c && typeof c === 'object' ? c : {};
        c = { sports: c.sports, leagues: (Array.isArray(c.leagues) ? c.leagues : []).map(function (id) { return LEGACY[id] || id; }), teams: (Array.isArray(c.teams) ? c.teams : []).filter(function (t) { return !(t && LEGACY[t.lg]); }) };
        var sports = (Array.isArray(c.sports) ? c.sports : []).filter(function (id, i, a) { return sportInfo(id) && a.indexOf(id) === i; });
        var leagues = (Array.isArray(c.leagues) ? c.leagues : []).filter(function (id, i, a) { return BY_LEAGUE[id] && a.indexOf(id) === i && sports.indexOf(BY_LEAGUE[id].sport) >= 0; });
        var seen = {};
        var teams = (Array.isArray(c.teams) ? c.teams : []).filter(function (t) {
            if (!t || !BY_LEAGUE[t.lg] || !t.id || leagues.indexOf(t.lg) < 0) return false;
            var k = t.lg + '|' + t.id;
            return seen[k] ? false : (seen[k] = true);
        }).map(function (t) { return { lg: t.lg, id: String(t.id), name: String(t.name || ''), logo: String(t.logo || '') }; });
        return { sports: sports, leagues: leagues, teams: teams };
    }

    // ---------- время ----------
    function two(n) { return (n < 10 ? '0' : '') + n; }
    // «2026-12-06T14:00Z» и «2026-12-07T11:00:00» (TheSportsDB, UTC без Z) → секунды; Date.parse на старых ТВ с неполным ISO ненадёжен
    function isoSec(s) {
        var m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?/.exec(String(s || ''));
        if (!m) return 0;
        return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) / 1000);
    }
    function dayStart(t) { var d = new Date(t * 1000); return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000); }
    function ymd(t) { var d = new Date(t * 1000); return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }

    // ---------- разбор событий ----------
    function safeImg(u) { u = String(u || ''); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
    function scoreOf(v) { return v === undefined || v === null || v === '' ? '' : String(v); }

    function isTbd(t) { return /^(TBD|TBA)$/i.test(String(t.displayName || t.name || t.abbreviation || '')) || Number(t.id) < 0; }

    function espnLabel(state, type) {
        var n = type.name || '', sd = type.shortDetail || type.detail || '';
        if (/POSTPONED/.test(n)) return 'Перенесён';
        if (/CANCEL/.test(n)) return 'Отменён';
        if (/DELAY|SUSPEND/.test(n)) return 'Задержка';
        if (state === 'in') return 'LIVE' + (sd ? ' · ' + sd : '');
        if (state === 'post') return !sd || /^(FT|Final)$/i.test(sd) ? 'Завершён' : 'Завершён · ' + sd;
        return '';
    }

    // событие ESPN → общий вид. Командные игры: home/away; турниры, гонки и бои без двух сторон: tour = true, показываем название
    function parseEspn(e, lg, nowSec) {
        if (!e || !e.id) return null;
        var start = isoSec(e.date);
        if (!start) return null;
        var comp = (e.competitions && e.competitions[0]) || {};
        var type = ((e.status || comp.status || {}).type) || {};
        var cs = comp.competitors || [], home = null, away = null;
        cs.forEach(function (c) {
            if (!c || !c.team) return;
            // ещё не определённая сторона плей-офф и кубков приходит заглушкой «TBD» с отрицательным id
            var tbd = isTbd(c.team);
            var side = tbd ? { id: '', name: 'Определится', logo: '', score: '' } : { id: String(c.team.id || ''), name: c.team.displayName || c.team.name || '', logo: safeImg(c.team.logo), score: scoreOf(c.score) };
            side.tbd = tbd;
            if (c.homeAway === 'away') away = away || side; else if (c.homeAway === 'home') home = home || side;
        });
        var end = isoSec(e.endDate);
        var state = type.state === 'pre' || type.state === 'in' || type.state === 'post' ? type.state : (end && nowSec >= start && nowSec <= end ? 'in' : nowSec > (end || start + 3 * 3600) ? 'post' : 'pre');
        var tv = [];
        (comp.broadcasts || []).forEach(function (b) { (b.names || []).forEach(function (n) { if (n && tv.indexOf(n) < 0) tv.push(n); }); });
        // обе стороны неизвестны (финал кубка до решающих игр): показываем как событие с названием, а не двумя «TBD»
        var note = ((comp.notes || [])[0] || {}).headline || '', both = !!(home && away && home.tbd && away.tbd);
        return {
            id: lg.id + '#' + e.id, lg: lg.id, name: both ? (note || 'Матч') + ' · участники определятся' : (e.name || e.shortName || ''), start: start, end: end,
            state: state, status: espnLabel(state, type), home: both ? null : home, away: both ? null : away, tour: both || !(home && away),
            venue: (comp.venue && comp.venue.fullName) || '', tv: tv
        };
    }

    // событие TheSportsDB → общий вид
    function parseTsdb(e, lg, nowSec) {
        if (!e || !e.idEvent) return null;
        var start = isoSec(e.strTimestamp) || isoSec((e.dateEvent || '') + 'T' + (e.strTime || '00:00:00'));
        if (!start) return null;
        var hs = scoreOf(e.intHomeScore), as = scoreOf(e.intAwayScore), st = String(e.strStatus || '');
        var postponed = /postp/i.test(String(e.strPostponed || '')) || /postp/i.test(st);
        var finished = /^(FT|AET|PEN|AOT|Match Finished|Finished|Final)/i.test(st) || (hs !== '' && as !== '' && nowSec > start + 4 * 3600);
        var live = !finished && !postponed && nowSec >= start && nowSec <= start + 4 * 3600 && (hs !== '' || /^(1H|2H|HT|LIVE|P\d|OT|ET)/i.test(st));
        var state = finished ? 'post' : live ? 'in' : 'pre';
        var label = postponed ? 'Перенесён' : state === 'in' ? 'LIVE' : state === 'post' ? 'Завершён' : '';
        var hn = e.strHomeTeam || '', an = e.strAwayTeam || '';
        if (!hn || !an) return null;
        return {
            id: lg.id + '#' + e.idEvent, lg: lg.id, name: e.strEvent || (hn + ' vs ' + an), start: start, end: 0,
            state: state, status: label, tour: false,
            home: { id: String(e.idHomeTeam || ''), name: hn, logo: safeImg(e.strHomeTeamBadge), score: hs },
            away: { id: String(e.idAwayTeam || ''), name: an, logo: safeImg(e.strAwayTeamBadge), score: as },
            venue: e.strVenue || '', tv: []
        };
    }

    // событие КХЛ → общий вид. type_id 18 — игра, 24 — трансляция той же игры: id берём по матчу, дубли потом уберёт общий фильтр
    function parseKhl(x, lg, nowSec) {
        var e = x && x.event;
        if (!e || !e.team_a || !e.team_b || !e.start_at) return null;
        var start = Math.floor(+e.start_at / 1000);
        if (!start) return null;
        var key = String(e.game_state_key || ''), sc = /^([0-9]+):([0-9]+)$/.exec(String(e.score || ''));
        var finished = /finish|end|final/i.test(key) || +e.period === -1;
        var postponed = /postpon|cancel|move/i.test(key);
        var pre = /not_yet|schedul|announc|wait/i.test(key);
        // неизвестный статус давно начавшейся игры считаем завершённой: иначе она осталась бы «LIVE» навсегда
        var state = finished ? 'post' : postponed || pre ? 'pre' : nowSec > start + 4 * 3600 ? 'post' : nowSec >= start ? 'in' : 'pre';
        var label = postponed ? (/cancel/i.test(key) ? 'Отменён' : 'Перенесён') : state === 'post' ? 'Завершён' + (e.scores && e.scores.bullitt ? ' · по буллитам' : e.scores && e.scores.overtime ? ' · в овертайме' : '') : state === 'in' ? 'LIVE' + (+e.period > 0 ? ' · ' + e.period + ' пер.' : '') : '';
        function side(t, n) { return { id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image), score: sc && state !== 'pre' ? sc[n] : '' }; }
        return {
            id: lg.id + '#' + (e.match_id || e.khl_id || e.id), lg: lg.id, name: e.name || (e.team_a.name + ' - ' + e.team_b.name), start: start, end: 0,
            state: state, status: label, tour: false, home: side(e.team_a, 1), away: side(e.team_b, 2), venue: e.location || '', tv: [], prio: +e.type_id === 18 ? 1 : 0
        };
    }

    // ---------- загрузка ----------
    // deps: { get(url) → Promise<json>, now() → секунды, wait(ms) → Promise }
    var cache = {};
    function cached(key, ttl, force, nowSec, fn) {
        var c = cache[key];
        if (!force && c && nowSec - c.t < ttl) return Promise.resolve(c.v);
        return fn().then(function (v) { cache[key] = { t: nowSec, v: v }; return v; });
    }
    // ответ из кэша: очереди с паузой между запросами не ждут, если сети не касались
    function hit(key, ttl, force, nowSec) { var c = cache[key]; return !force && !!c && nowSec - c.t < ttl; }
    function clearCache() { cache = {}; }

    // очередь с ограничением параллельности; сбой одной задачи не останавливает остальные
    // task.cached() == true — ответ придёт из кэша, паузу gap после него не держим; после последней задачи пауза тоже не нужна
    function pool(tasks, n, gap, wait) {
        var res = new Array(tasks.length), i = 0, active = 0;
        return new Promise(function (done) {
            if (!tasks.length) return done(res);
            function next() {
                while (active < n && i < tasks.length) {
                    (function (k) {
                        var free = tasks[k].cached && tasks[k].cached();
                        active++;
                        tasks[k]().then(function (v) { res[k] = { ok: true, v: v }; }, function (e) { res[k] = { ok: false, e: e }; })
                            .then(function () { return gap && !free && i < tasks.length ? wait(gap) : null; })
                            .then(function () { active--; if (i >= tasks.length && !active) done(res); else next(); });
                    })(i++);
                }
            }
            next();
        });
    }

    function espnDay(deps, lg, t, force, nowSec) {
        var day = ymd(t), today = dayStart(nowSec), ttl = t < today ? 1800 : 90;
        return cached('e|' + lg.ref + '|' + day, ttl, force, nowSec, function () {
            return deps.get(ESPN + lg.ref + '/scoreboard?dates=' + day).then(function (j) {
                return (j && j.events || []).map(function (e) { return parseEspn(e, lg, nowSec); }).filter(Boolean);
            });
        });
    }
    function khlEvents(deps, lg, from, to, force, nowSec) {
        return cached('k|' + lg.ref + '|' + from, 90, force, nowSec, function () {
            var out = [];
            function page(n) {
                var u = KHL + 'events_v2.json?locale=ru&order_direction=asc&page=' + n + '&q%5Bstart_at_gt_time_from_unixtime%5D=' + from + '&q%5Bstart_at_lt_time_from_unixtime%5D=' + to;
                return deps.get(u).then(function (j) {
                    var a = Array.isArray(j) ? j : [];
                    a.forEach(function (x) { var ev = parseKhl(x, lg, nowSec); if (ev) out.push(ev); });
                    // страница — 16 игр; короткая значит последняя
                    return a.length >= 16 && n < 12 ? page(n + 1) : out;
                });
            }
            return page(1);
        });
    }
    function tsdbList(deps, lg, kind, force, nowSec) {
        return cached('t|' + lg.ref + '|' + kind, 600, force, nowSec, function () {
            return deps.get(TSDB + (kind === 'next' ? 'eventsnextleague.php?id=' : 'eventspastleague.php?id=') + lg.ref).then(function (j) {
                return (j && j.events || []).map(function (e) { return parseTsdb(e, lg, nowSec); }).filter(Boolean);
            });
        });
    }

    // События выбранных лиг в окне [сегодня − back, сегодня + fwd] дней. Возвращает { events, failed, total }:
    // failed — сколько запросов не удалось (часть данных может быть неполной), total — сколько всего
    function loadLeagues(deps, ids, opts) {
        opts = opts || {};
        var nowSec = deps.now(), back = opts.back === undefined ? 1 : opts.back, fwd = opts.fwd === undefined ? 6 : opts.fwd;
        var from = dayStart(nowSec) - back * DAY, to = dayStart(nowSec) + (fwd + 1) * DAY;
        // КХЛ и TheSportsDB отдают календарь списком, а не по дням, поэтому смотрим дальше: в перерывах сезона ближайшие игры бывают через 2-3 недели
        var far = dayStart(nowSec) + (opts.farDays || 21) * DAY;
        var espnTasks = [], tsdbTasks = [];
        ids.forEach(function (id) {
            var lg = BY_LEAGUE[id];
            if (!lg) return;
            if (lg.src === 'k') {
                espnTasks.push(function () { return khlEvents(deps, lg, from, far, opts.force, nowSec); });
            } else if (lg.src === 'e') {
                for (var d = -back; d <= fwd; d++) (function (off) { espnTasks.push(function () { return espnDay(deps, lg, nowSec + off * DAY, opts.force, nowSec); }); })(d);
            } else {
                ['past', 'next'].forEach(function (kind) {
                    var t = function () { return tsdbList(deps, lg, kind, opts.force, nowSec); };
                    t.cached = function () { return hit('t|' + lg.ref + '|' + kind, 600, opts.force, nowSec); };
                    tsdbTasks.push(t);
                });
            }
        });
        var gap = opts.tsdbGap === undefined ? 2200 : opts.tsdbGap;
        var espnP = pool(espnTasks, 6, 0, deps.wait), tsdbP = pool(tsdbTasks, 1, gap, deps.wait);
        // ESPN и КХЛ отдаём сразу (opts.partial), не дожидаясь медленной очереди TheSportsDB
        if (opts.partial && tsdbTasks.length) espnP.then(function (r0) { opts.partial(build(r0)); });
        return Promise.all([espnP, tsdbP]).then(function (r) { return build(r[0].concat(r[1])); });
        function build(all) {
            var seen = {}, events = [], failed = 0;
            all.forEach(function (x) {
                if (!x.ok) return failed++;
                x.v.slice().sort(function (a, b) { return (b.prio || 0) - (a.prio || 0); }).forEach(function (ev) {
                    // событие одного дня запрашивается из соседних суток ESPN и TheSportsDB: id убирает дубли
                    // турнир, начавшийся раньше окна, но ещё идущий, остаётся в ленте
                    var lgSrc = BY_LEAGUE[ev.lg] && BY_LEAGUE[ev.lg].src;
                    if (seen[ev.id] || (ev.end || ev.start) < from || ev.start >= (lgSrc === 'e' ? to : far)) return;
                    seen[ev.id] = true; events.push(ev);
                });
            });
            events.sort(function (a, b) { return a.start - b.start || (a.name < b.name ? -1 : 1); });
            return { events: events, failed: failed, total: all.length };
        }
    }

    // команды лиги для выбора любимой
    function loadTeams(deps, lgId) {
        var lg = BY_LEAGUE[lgId], nowSec = deps.now();
        if (!lg || !lg.teams) return Promise.resolve([]);
        return cached('teams|' + lgId, 6 * 3600, false, nowSec, function () {
            if (lg.src === 'e' && lg.sport === 'racing') return f1Favorites(deps, lg);
            if (lg.src === 'k') {
                return deps.get(KHL + 'teams_v2.json?locale=ru').then(function (j) {
                    return (Array.isArray(j) ? j : []).map(function (x) { var t = (x && x.team) || {}; return { id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image) }; });
                });
            }
            if (lg.src === 'e') return espnTeams(deps, lg);
            // lookup_all_teams на бесплатном ключе игнорирует id и всегда отдаёт одну и ту же английскую лигу, поэтому ищем по названию лиги.
            // Поиск выдаёт лишь 10 команд, остальные добираем из ближайших и прошедших матчей лиги
            var seen = {}, out = [];
            function put(id, name, logo) { id = String(id || ''); if (id && name && !seen[id]) { seen[id] = true; out.push({ id: id, name: name, logo: safeImg(logo) }); } }
            function fromEvents(kind) {
                return deps.get(TSDB + (kind === 'next' ? 'eventsnextleague.php?id=' : 'eventspastleague.php?id=') + lg.ref).then(function (j) {
                    ((j && j.events) || []).forEach(function (e) { put(e.idHomeTeam, e.strHomeTeam, e.strHomeTeamBadge); put(e.idAwayTeam, e.strAwayTeam, e.strAwayTeamBadge); });
                });
            }
            function search() {
                if (!lg.q) return Promise.resolve();
                return deps.get(TSDB + 'search_all_teams.php?l=' + lg.q).then(function (j) {
                    ((j && j.teams) || []).forEach(function (t) { if (String(t.strLeague || '').split(' ').join('_') === lg.q) put(t.idTeam, t.strTeam, t.strBadge || t.strTeamBadge); });
                });
            }
            var pause = function () { return deps.wait ? deps.wait(2200) : Promise.resolve(); };
            var fails = 0, soft = function () { fails++; };
            return search().catch(soft).then(pause).then(function () { return fromEvents('next'); }).catch(soft).then(pause)
                .then(function () { return fromEvents('past'); }).catch(soft).then(function () { if (fails === 3) throw new Error('Команды недоступны'); return out; });
        }).then(function (list) {
            return list.filter(function (t) { return t.id && t.name; }).sort(function (a, b) { var ga = a.group || '', gb = b.group || ''; return ga < gb ? -1 : ga > gb ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
        });
    }

    // ---------- турнирные таблицы ----------
    // Таблица — { cols: [заголовки], groups: [{ name, rows: [{ pos, id, name, logo, v: [значения по cols] }] }] }.
    // id строки совпадает с id команды (или пилота) в событиях и в списке любимых.
    function statMap(e) { var m = {}; ((e && e.stats) || []).forEach(function (x) { m[x.name] = x; }); return m; }
    function sv(m, k) { var x = m[k]; return x === undefined || x === null ? '' : (x.displayValue !== undefined && x.displayValue !== null ? String(x.displayValue) : String(x.value === undefined ? '' : x.value)); }
    function nv(m, k) { var x = m[k], n = x && x.value !== undefined && x.value !== '' ? Number(x.value) : NaN; return n; }
    var ESPN_TABLE = {
        soccer: { cols: ['И', 'В', 'Н', 'П', 'Мячи', 'О'], row: function (m) { return [sv(m, 'gamesPlayed'), sv(m, 'wins'), sv(m, 'ties'), sv(m, 'losses'), sv(m, 'pointsFor') + ':' + sv(m, 'pointsAgainst'), sv(m, 'points')]; } },
        hockey: { cols: ['И', 'В', 'П', 'ПО', 'О'], row: function (m) { return [sv(m, 'gamesPlayed'), sv(m, 'wins'), sv(m, 'losses'), sv(m, 'otLosses'), sv(m, 'points')]; } },
        basketball: { cols: ['В', 'П', '%', 'Серия'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'winPercent'), sv(m, 'streak')]; } },
        football: { cols: ['В', 'П', 'Н', '%'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'ties'), sv(m, 'winPercent')]; } },
        baseball: { cols: ['В', 'П', '%', 'Отст.'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'winPercent'), sv(m, 'gamesBehind')]; } },
        racing: { cols: ['Очки'], row: function (m) { return [sv(m, 'championshipPts') || sv(m, 'points')]; } }
    };
    function logoOf(t) { return safeImg((t.logos && t.logos[0] && t.logos[0].href) || t.logo || (t.flag && t.flag.href)); }

    // место: официальное (rank / playoffSeed), иначе порядок после сортировки по очкам или проценту побед
    function rankRows(rows) {
        var ranked = rows.some(function (r) { return isFinite(r.rank); });
        rows.sort(function (a, b) {
            if (ranked) return (isFinite(a.rank) ? a.rank : 1e9) - (isFinite(b.rank) ? b.rank : 1e9);
            return (isFinite(b.score) ? b.score : -1e9) - (isFinite(a.score) ? a.score : -1e9);
        });
        return rows.map(function (r, i) { return { pos: isFinite(r.rank) ? r.rank : i + 1, id: r.id, name: r.name, logo: r.logo, v: r.v }; });
    }

    function parseEspnTable(j, sport) {
        var spec = ESPN_TABLE[sport];
        if (!spec) return null;
        var groups = [];
        (function walk(node) {
            var entries = node && node.standings && node.standings.entries;
            if (entries && entries.length) {
                var rows = entries.map(function (e) {
                    var who = e.team || e.athlete || {}, m = statMap(e);
                    var rk = nv(m, 'rank'); if (!isFinite(rk)) rk = nv(m, 'playoffSeed');
                    var sc = nv(m, 'points'); if (!isFinite(sc)) sc = nv(m, 'championshipPts'); if (!isFinite(sc)) sc = nv(m, 'winPercent');
                    return { id: String(who.id || ''), name: who.displayName || who.name || '', logo: logoOf(who), rank: rk, score: sc, v: spec.row(m) };
                }).filter(function (r) { return r.id && r.name; });
                if (rows.length) groups.push({ name: node.name || '', rows: rankRows(rows) });
            }
            (node && node.children || []).forEach(walk);
        })(j);
        if (!groups.length) return null;
        // у одной группы с названием лиги заголовок повторял бы название вкладки
        if (groups.length === 1) groups[0].name = '';
        // F1: два зачёта подряд — «Личный зачёт» и «Кубок конструкторов»
        if (sport === 'racing') groups.forEach(function (g) { g.name = /constructor/i.test(g.name) ? 'Кубок конструкторов' : /driver/i.test(g.name) ? 'Личный зачёт' : g.name; });
        return { cols: spec.cols, groups: groups };
    }

    var TSDB_COLS = ['И', 'В', 'Н', 'П', 'Мячи', 'О'];
    function parseTsdbTable(j) {
        var rows = ((j && j.table) || []).map(function (r) {
            return { id: String(r.idTeam || ''), name: r.strTeam || '', logo: safeImg(r.strBadge), rank: Number(r.intRank), score: Number(r.intPoints), v: [String(r.intPlayed || ''), String(r.intWin || ''), String(r.intDraw || ''), String(r.intLoss || ''), (r.intGoalsFor || '0') + ':' + (r.intGoalsAgainst || '0'), String(r.intPoints || '')] };
        }).filter(function (r) { return r.id && r.name; });
        return rows.length ? { cols: TSDB_COLS, groups: [{ name: '', rows: rankRows(rows) }] } : null;
    }

    // КХЛ: последний сезон, регулярный чемпионат, по конференциям; сортировка по очкам, затем по проценту очков
    function parseKhlTable(j) {
        var seasons = (Array.isArray(j) ? j : []).filter(function (x) { return x && x.stages; });
        seasons.sort(function (a, b) { return parseInt(String(b.season), 10) - parseInt(String(a.season), 10); });
        var st = seasons[0] && seasons[0].stages.filter(function (x) { return x.type === 'regular'; })[0];
        var list = st && st.regular || [];
        if (!list.length) return null;
        var by = {}, order = [];
        list.forEach(function (t) {
            var k = t.conference || '';
            if (!by[k]) { by[k] = []; order.push(k); }
            var n = function (v) { return Number(v) || 0; };
            by[k].push({ id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image), score: n(t.pts) + n(t.pts_pct) / 1000,
                v: [String(t.gp || ''), String(n(t.w) + n(t.otw) + n(t.sow)), String(n(t.otl) + n(t.sol)), String(t.l || ''), (t.gf || '0') + ':' + (t.ga || '0'), String(t.pts || '')] });
        });
        var groups = order.map(function (k) { return { name: k, rows: rankRows(by[k].filter(function (r) { return r.id && r.name; })) }; });
        if (groups.length === 1) groups[0].name = '';
        return { cols: ['И', 'В', 'ПО', 'П', 'Ш', 'О'], groups: groups };
    }

    function hasTable(lgId) {
        var lg = BY_LEAGUE[lgId];
        return !!lg && (lg.src !== 'e' || !!ESPN_TABLE[lg.sport]);
    }

    // TheSportsDB знает сезон строкой: «2026-2027» у сезонов через новый год и «2026» у календарных лиг; перебираем варианты
    function tsdbTable(deps, lg, nowSec) {
        var d = new Date(nowSec * 1000), y = d.getFullYear(), split = d.getMonth() >= 5 ? y + '-' + (y + 1) : (y - 1) + '-' + y;
        var cands = [split, String(y), String(y - 1)], i = 0, answered = false, lastErr = null;
        var pause = function () { return deps.wait ? deps.wait(2200) : Promise.resolve(); };
        function next() {
            // ошибка одного сезона (лимит запросов, таймаут) не отменяет остальные; отказ только если не ответил ни один
            if (i >= cands.length) return answered ? Promise.resolve(null) : Promise.reject(lastErr || new Error('Таблица недоступна'));
            var season = cands[i++];
            return deps.get(TSDB + 'lookuptable.php?l=' + lg.ref + '&s=' + season).then(function (j) {
                answered = true;
                var t = parseTsdbTable(j);
                return t || pause().then(next);
            }, function (e) { lastErr = e; return pause().then(next); });
        }
        return next();
    }

    // Таблица лиги или null, если у лиги таблицы нет
    function loadTable(deps, lgId, force) {
        var lg = BY_LEAGUE[lgId], nowSec = deps.now();
        if (!lg || !hasTable(lgId)) return Promise.resolve(null);
        return cached('table|' + lgId, 900, force, nowSec, function () {
            if (lg.src === 'k') return deps.get(KHL + 'tables_v2.json?locale=ru').then(parseKhlTable);
            if (lg.src === 't') return tsdbTable(deps, lg, nowSec);
            return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) { return parseEspnTable(j, lg.sport); });
        });
    }

    // строки любимых команд лиги в таблице: [{ pos, name, group, v }]
    function favInTable(table, teams, lgId) {
        var out = [];
        if (!table) return out;
        table.groups.forEach(function (g) {
            g.rows.forEach(function (r) {
                for (var i = 0; i < teams.length; i++) if (teams[i].lg === lgId && teams[i].id === r.id) { out.push({ pos: r.pos, id: r.id, name: r.name, logo: r.logo, group: g.name, v: r.v }); break; }
            });
        });
        return out;
    }

    // Участники таблицы: [{ id, name, logo, group }]. Эндпоинт «teams» у ESPN не отдаёт CORS и из браузера не читается,
    // а таблица (apis/v2/.../standings) читается; в ней есть и команды, и пилоты F1
    function standingsEntities(j) {
        var out = [];
        (function walk(node) {
            var entries = node && node.standings && node.standings.entries;
            (entries || []).forEach(function (e) {
                var who = e.team || e.athlete || {}, id = String(who.id || ''), name = who.displayName || who.name || '';
                if (id && name) out.push({ id: id, name: name, logo: logoOf(who), node: node.name || '' });
            });
            ((node && node.children) || []).forEach(walk);
        })(j);
        return out;
    }

    function espnTeams(deps, lg) {
        function fromStandings() {
            return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) { return standingsEntities(j).map(function (t) { return { id: t.id, name: t.name, logo: t.logo }; }); }).catch(function () { return []; });
        }
        function fromTeams() {
            return deps.get(ESPN + lg.ref + '/teams?limit=200').then(function (j) {
                var l = j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0];
                return ((l && l.teams) || []).map(function (x) { var t = x.team || {}; return { id: String(t.id || ''), name: t.displayName || t.name || '', logo: logoOf(t) }; });
            }).catch(function () { return []; });
        }
        // у кубков без таблицы остаются команды из ближайших матчей
        function fromEvents() {
            return loadLeagues(deps, [lg.id], { back: 7, fwd: 14 }).then(function (r) {
                var out = [], seen = {};
                r.events.forEach(function (e) { [e.home, e.away].forEach(function (t) { if (t && t.id && !seen[t.id]) { seen[t.id] = 1; out.push({ id: t.id, name: t.name, logo: t.logo }); } }); });
                return out;
            }).catch(function () { return []; });
        }
        return fromStandings().then(function (l) { return l.length ? l : fromTeams(); }).then(function (l) { return l.length ? l : fromEvents(); }).then(function (l) { if (!l.length) throw new Error('Список недоступен'); return l; });
    }

    // F1: любимые — команды (конструкторы) и пилоты, у каждой записи group для заголовка в списке
    function f1Favorites(deps, lg) {
        return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) {
            var out = standingsEntities(j).map(function (t) { return { id: t.id, name: t.name, logo: t.logo, group: /driver/i.test(t.node) ? 'Пилоты' : 'Команды' }; });
            if (!out.length) throw new Error('Список недоступен');
            return out;
        });
    }

    // ---------- где смотреть: матч → передача в телепрограмме плейлиста пользователя ----------
    // Названия команд в источниках английские, а в телепрограмме русские («Everton» и «Эвертон», «Liverpool» и «Ливерпуль»).
    // Сравниваем «скелеты» слов: русские и латинские буквы приводятся к общему звучанию, гласные выбрасываются, повторы схлопываются;
    // небольшие расхождения (Southampton и «Саутгемптон») прощаются расстоянием Левенштейна.
    var CYR = { 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ж': 'J', 'з': 's', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'ф': 'f', 'х': 'h', 'ц': 's', 'ч': 'X', 'ш': 'W', 'щ': 'W' };
    var LAT = 'bdfghklmnprstv';
    // диакритика: «München», «Atlético», «Saint-Étienne»
    var FOLD = { 'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'æ': 'ae', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ø': 'o', 'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y', 'ñ': 'n', 'ç': 'c', 'ß': 'ss', 'ł': 'l', 'š': 's', 'ž': 'z', 'č': 'c', 'ć': 'c', 'đ': 'd', 'ő': 'o', 'ű': 'u', 'ğ': 'g', 'ş': 's', 'ı': 'i' };
    function fold(t) { return String(t || '').toLowerCase().replace(/[^ -~а-яё]/g, function (c) { return FOLD[c] !== undefined ? FOLD[c] : ' '; }); }
    function skel(word) {
        var w = fold(word).split('ё').join('е');
        // w в начале слова — «в» (Wolverhampton), внутри — гласная (Newcastle, Swansea); gh перед t и на конце немое (Brighton)
        w = w.replace(/^w/, 'v').replace(/gh(?=t)|gh$/g, '').replace(/kh/g, 'h').replace(/cht/g, 'ht').replace(/gn/g, 'n').replace(/gl(?=i)/g, 'l').replace(/cc(?=[ei])/g, 'X').replace(/sch/g, 'W').replace(/sh/g, 'W').replace(/ch/g, 'X').replace(/zh/g, 'J').replace(/ts/g, 's').replace(/tz/g, 's').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/w/g, '').replace(/x/g, 'ks');
        var out = '', last = '', i, c, m;
        for (i = 0; i < w.length; i++) {
            c = w.charAt(i);
            m = CYR[c] || (c === 'z' ? 's' : (LAT.indexOf(c) >= 0 || c === 'W' || c === 'X' || c === 'J' ? c : ''));
            if (m) { if (m !== last) out += m; last = m; }
        }
        return out;
    }
    // ключ слова: скелет, а для слишком коротких скелетов («Lille» → «l») само слово — иначе «Ле-Ман» совпало бы с «Lille»
    function wkey(p) { var k = skel(p); return k.length < 2 ? (k ? '=' + fold(p) : '') : k; }
    function words(text) { return fold(text).split(/[^a-zа-яё0-9]+/).filter(Boolean); }
    function dist(a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1;
        var prev = [], cur, i, j;
        for (j = 0; j <= b.length; j++) prev[j] = j;
        for (i = 1; i <= a.length; i++) {
            cur = [i];
            for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
            prev = cur;
        }
        return prev[b.length];
    }
    // слово есть в тексте: точно или с поправкой (одна буква у слов от 5 знаков, две — от 8; первая буква совпадает)
    function has(ts, k) {
        if (ts.set[k]) return true;
        var nv = k.replace(/v/g, '');
        if (nv.length >= 3 && ts.set2[nv]) return true;   // «Ипсвич» и Ipswich: латинская w пропадает, русская «в» нет
        var max = k.length >= 9 ? 2 : k.length >= 6 ? 1 : 0, i, t;
        if (!max) return false;
        for (i = 0; i < ts.arr.length; i++) { t = ts.arr[i]; if (t.length >= 4 && t.charAt(0) === k.charAt(0) && dist(t, k, max) <= max) return true; }
        return false;
    }
    // служебные приставки клубов, которых нет в телепрограмме
    var GENERIC = { fc: 1, cf: 1, ac: 1, as: 1, sc: 1, fk: 1, bk: 1, hc: 1, afc: 1, sv: 1, vfl: 1, vfb: 1, fsv: 1, cd: 1, ud: 1, sd: 1, rc: 1, ca: 1, ss: 1, kv: 1, hk: 1, club: 1, stade: 1, de: 1, the: 1, of: 1, 'фк': 1, 'хк': 1 };
    // слова, которые в телепрограмме обычно опускают: «Лестер», а не «Leicester City»
    var OPTIONAL = { city: 1, united: 1, utd: 1, town: 1, rovers: 1, wanderers: 1, albion: 1, hotspur: 1, county: 1 };
    // города с несколькими клубами: там отличает именно второе слово, поэтому требуем название целиком
    var MULTI = { makhachkala: 1, manchester: 1, madrid: 1, sheffield: 1, nottingham: 1, milan: 1, london: 1, bristol: 1 };
    // сокращения и названия, которые транслитерация не покрывает; в телепрограмме должны быть все слова варианта
    var ALIAS = [['bayern', 'бавария'], ['paris saint', 'псж'], ['paris saint', 'пари сен жермен'], ['cska', 'цска'], ['atletico madrid', 'атлетико'], ['real madrid', 'реал'],
        ['manchester united', 'ман юнайтед'], ['manchester united', 'ман юнайтед'], ['manchester city', 'ман сити'], ['inter milan', 'интер'], ['internazionale', 'интер'], ['newcastle', 'ньюкасл'],
        ['wolverhampton', 'вулверхэмптон'], ['wolverhampton', 'вулвз'], ['tottenham', 'тоттенхэм'], ['brighton', 'брайтон'], ['leverkusen', 'байер'], ['rb leipzig', 'лейпциг'],
        ['getafe', 'хетафе'], ['cologne', 'кёльн'], ['hamburg', 'гамбург'], ['stuttgart', 'штутгарт'], ['werder', 'вердер'], ['genoa', 'дженоа'], ['auxerre', 'осер'], ['angers', 'анже'],
        ['le havre', 'гавр'], ['le mans', 'ле ман'], ['lorient', 'лорьян'], ['rennais', 'ренн'], ['troyes', 'труа'], ['akhmat', 'ахмат'], ['lille', 'лилль']];
    // когда в тексте есть эти слова, команда с таким названием не подходит (aliasOnly — только для коротких форм: «Реал» — это не обязательно Мадрид)
    var NEG = [['athletic club', 'madrid мадрид', false], ['atletico madrid', 'bilbao бильбао', true], ['dinamo moscow', 'makhachkala махачкала', false],
        ['real madrid', 'sociedad сосьедад betis бетис mallorca майорка мальорка oviedo овьедо valladolid вальядолид zaragoza сарагоса', true]];
    // слова названия, которые обязаны быть в тексте; loose — достаточно первого слова (российские лиги: город опускают)
    function needWords(name, loose) {
        var items = words(name).filter(function (p) { return !GENERIC[p]; }).map(function (p) { return { p: p, k: wkey(p) }; }).filter(function (x) { return x.k; });
        if (!items.length) return [];
        if (!items.some(function (x) { return MULTI[x.p]; }) && loose) { var f = items.filter(function (x) { return x.k.length >= 3 && x.k.charAt(0) !== '='; })[0] || items[0]; return [f.k]; }
        if (items.some(function (x) { return MULTI[x.p]; })) return items.map(function (x) { return x.k; });
        var core = items.filter(function (x) { return !OPTIONAL[x.p]; });
        var long = core.filter(function (x) { return x.k.length >= 3 && x.k.charAt(0) !== '='; });
        return (long.length ? long : core.length ? core : items).map(function (x) { return x.k; });
    }
    function teamWords(name) { return needWords(name, false); }
    function teamMatcher(name, loose) {
        var need = needWords(name, loose), low = fold(name), alts = [], deny = [], denyAlias = [];
        ALIAS.forEach(function (a) { if (low.indexOf(a[0]) >= 0) alts.push(words(a[1]).map(wkey).filter(Boolean)); });
        NEG.forEach(function (n) { if (low.indexOf(n[0]) >= 0) (n[2] ? denyAlias : deny).push.apply(n[2] ? denyAlias : deny, words(n[1]).map(wkey).filter(Boolean)); });
        return function (ts) {
            if (deny.some(function (k) { return ts.set[k]; })) return false;
            if (need.length && need.every(function (k) { return has(ts, k); })) return true;
            if (denyAlias.some(function (k) { return ts.set[k]; })) return false;
            return alts.some(function (ws) { return ws.length && ws.every(function (k) { return has(ts, k); }); });
        };
    }
    var textCache = {};
    function textSet(title, desc) {
        var key = title + '|' + desc, c = textCache[key];
        if (c) return c;
        c = { set: {}, set2: {}, arr: [] };
        words(title + ' ' + (desc || '')).forEach(function (p) { var k = wkey(p); if (k && !c.set[k]) { c.set[k] = 1; c.set2[k.replace(/v/g, '')] = 1; c.arr.push(k); } });
        return (textCache[key] = c);
    }
    // команда встречается в тексте передачи (для проверки названий)
    function matchTeam(name, text, loose) { return teamMatcher(name, loose)(textSet(String(text), '')); }
    var SPORT_CH = /(матч|match|спорт|sport|футбол|football|хоккей|hockey|кхл|khl|eurosport|евроспорт|setanta|сетанта|viasat|nba|nhl|ufc|единоборств|fight|бокс|box|формул|f1|arena|баскет|basket|теннис|tennis|motor|авто)/i;
    // описание передачи учитываем, только если по названию это спорт: в выпуске новостей команды могут просто упоминаться
    var SPORT_TITLE = /(футбол|хоккей|баскет|теннис|матч|чемпионат|лига|кубок|кхл|нба|нхл|трансляц|football|hockey|basketball|league|cup|live)/i;
    // обзоры и записи — не прямой эфир: показываем их после настоящих трансляций
    var RECAP = /(обзор|повтор|запись|итоги|лучшие моменты|highlights|replay|review)/i;
    var NOT_SPORT = /(news|новост|18\+|adult|xxx)/i;

    // Для каждого события находит передачи в телепрограмме каналов: обе команды в названии/описании и начало рядом со временем матча.
    // channels: [{ id, name, group }], progsOf(ch) → [[начало, конец, название, описание]] (по возрастанию начала).
    // Возвращает { byEvent: { id события: [{ ch, prog }] }, sport: [каналы спортивной тематики] }
    function findBroadcasts(events, channels, progsOf, nowSec) {
        var byEvent = {}, sport = [];
        textCache = {}; // кэш разбора текстов живёт только в пределах одного поиска, иначе растёт за сессию
        var list = events.filter(function (e) { return !e.tour && e.home && e.away; }).map(function (e) { var loose = /^e:soccer[/]rus[.]1$|^t:/.test(e.lg); return { e: e, a: teamMatcher(e.home.name, loose), b: teamMatcher(e.away.name, loose), out: [] }; });
        channels.forEach(function (ch) {
            if (SPORT_CH.test(ch.name + ' ' + (ch.group || '')) && !NOT_SPORT.test(ch.name + ' ' + (ch.group || ''))) sport.push(ch);
            var progs = progsOf(ch);
            if (!progs || !progs.length || !list.length) return;
            list.forEach(function (x) {
                var st = x.e.start;
                // первая передача, заканчивающаяся после начала матча (минус запас на раннюю трансляцию)
                var lo = 0, hi = progs.length;
                while (lo < hi) { var mid = (lo + hi) >> 1; if (progs[mid][1] > st - 1800) hi = mid; else lo = mid + 1; }
                for (var i = lo; i < progs.length && progs[i][0] <= st + 1800; i++) {
                    var p = progs[i];
                    if (p[1] < st + 600) continue;
                    var title = p[2] || '', set = textSet(title, ''), ok = x.a(set) && x.b(set);
                    if (!ok && p[3] && SPORT_TITLE.test(title)) { set = textSet(title, p[3]); ok = x.a(set) && x.b(set); }
                    if (ok) { x.out.push({ ch: ch, prog: p, recap: RECAP.test(title) }); break; }
                }
            });
        });
        list.forEach(function (x) {
            if (!x.out.length) return;
            x.out.sort(function (m, n) { return (m.recap ? 1 : 0) - (n.recap ? 1 : 0) || Math.abs(m.prog[0] - x.e.start) - Math.abs(n.prog[0] - x.e.start) || (m.ch.name < n.ch.name ? -1 : 1); });
            byEvent[x.e.id] = x.out.slice(0, 8);
        });
        return { byEvent: byEvent, sport: sport };
    }

    // ---------- выборки ----------
    function isFav(ev, teams) {
        for (var i = 0; i < teams.length; i++) {
            var t = teams[i];
            if (t.lg === ev.lg && ((ev.home && ev.home.id === t.id) || (ev.away && ev.away.id === t.id))) return true;
        }
        return false;
    }
    // события по локальным дням; внутри дня — по времени
    function groupByDay(events) {
        var by = {}, out = [];
        events.forEach(function (e) {
            var d = dayStart(e.start);
            if (!by[d]) { by[d] = { ts: d, events: [] }; out.push(by[d]); }
            by[d].events.push(e);
        });
        out.forEach(function (g) { g.events.sort(function (a, b) { return a.start - b.start; }); });
        return out.sort(function (a, b) { return a.ts - b.ts; });
    }

    var api = {
        SPORTS: SPORTS, sportInfo: sportInfo, leagueInfo: leagueInfo, normalizeCfg: normalizeCfg,
        parseEspn: parseEspn, parseTsdb: parseTsdb, parseKhl: parseKhl, findBroadcasts: findBroadcasts, skel: skel, teamWords: teamWords, matchTeam: matchTeam, parseEspnTable: parseEspnTable, parseTsdbTable: parseTsdbTable, parseKhlTable: parseKhlTable, hasTable: hasTable, loadTable: loadTable, favInTable: favInTable, loadLeagues: loadLeagues, loadTeams: loadTeams, clearCache: clearCache,
        isFav: isFav, groupByDay: groupByDay, dayStart: dayStart, isoSec: isoSec, ymd: ymd
    };
    if (typeof module !== 'undefined') module.exports = api;
    else root.SportCore = api;
})(typeof window !== 'undefined' ? window : this);
// Спорт-центр для Лампы: выбор видов спорта, лиг и любимых команд, лента событий. Использует SportCore (собирается в один файл через build.sh).
(function () {
    if (window.fusion_sport_ready || typeof Lampa === 'undefined' || !window.SportCore) return;
    window.fusion_sport_ready = true;

    var SC = window.SportCore;
    var KEY = 'fusion_sport_cfg', NAME = 'Fusion TV - Спорт-центр';
    var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

    function now() { return Math.floor(Date.now() / 1000); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }
    function esc(s) { return $('<i>').text(s).html(); }
    function dayLabel(t) {
        var diff = Math.round((SC.dayStart(t) - SC.dayStart(now())) / 86400), d = new Date(t * 1000);
        return (diff === 0 ? 'Сегодня' : diff === -1 ? 'Вчера' : diff === 1 ? 'Завтра' : WD[d.getDay()]) + ', ' + dm(t);
    }
    function getCfg() { return SC.normalizeCfg(Lampa.Storage.get(KEY, '{}')); }
    function saveCfg(c) { Lampa.Storage.set(KEY, SC.normalizeCfg(c)); }
    function clone(c) { return JSON.parse(JSON.stringify(c)); }

    // ---------- сеть ----------
    function getJson(url) {
        return new Promise(function (res, rej) {
            var done = false, timer = setTimeout(function () { if (!done) { done = true; rej(new Error('Таймаут')); } }, 15000);
            function ok(v) { if (done) return; done = true; clearTimeout(timer); res(v); }
            function fail(e) { if (done) return; done = true; clearTimeout(timer); rej(e instanceof Error ? e : new Error('Ошибка загрузки')); }
            if (typeof window.fetch === 'function') {
                window.fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(ok, fail);
            } else {
                new Lampa.Reguest().native(url, function (t) { try { ok(typeof t === 'string' ? JSON.parse(t) : t); } catch (e) { fail(e); } }, fail, false, { dataType: 'text' });
            }
        });
    }
    var DEPS = { get: getJson, now: now, wait: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); } };

    var CSS = '.sprt{display:flex;flex-direction:column;padding:0 1.5em;box-sizing:border-box}' +
        '.sprt__menu{flex-shrink:0;position:relative;margin-bottom:.6em}.sprt__main{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column}' +
        '.sprt__scr{flex:1;min-height:0;position:relative;overflow:hidden}.sprt__scr .scroll{height:100%}.sprt__scr .scroll__content{height:100%;max-height:100%;-webkit-overflow-scrolling:touch;touch-action:pan-y}.sprt__scr .scroll__body{padding-bottom:5em;box-sizing:border-box}.sprt__menu .scroll__body{display:flex;flex-wrap:nowrap}' +
        '.sprt__foot{flex-shrink:0;padding:.6em 0 .3em;display:none}.sprt__foot .sprt-bar{margin-top:0}' +
        '.sprt-cat{padding:.55em 1.1em;border-radius:2em;font-size:1em;display:flex;align-items:center;white-space:nowrap;margin-right:.5em;flex-shrink:0;background:rgba(255,255,255,.06)}.sprt-cat.sub{font-size:.92em;opacity:.85}' +
        '.sprt-cat.active{background:rgba(59,130,246,.45)}.sprt-cat.focus{background:#fff;color:#000;opacity:1}.sprt-cat span{opacity:.5;margin-left:.5em}' +
        '.sprt-head{margin-bottom:.6em}.sprt-head__t{font-size:1.6em;font-weight:600}.sprt-head__s{opacity:.6;margin-top:.2em;font-size:.95em}' +
        '.sprt-day{font-size:1.1em;font-weight:600;margin:.9em 0 .4em;opacity:.8}' +
        // сетка карточек: три в ряд, «главное сегодня» — по две крупных
        '.sprt-cards{display:flex;flex-wrap:wrap;gap:.6em;margin-bottom:.4em}' +
        '.sprt-card{box-sizing:border-box;width:calc(33.333% - .4em);padding:.7em .9em;border-radius:.5em;background:rgba(255,255,255,.08);border:2px solid transparent;display:flex;flex-direction:column}' +
        '.sprt-card.big{width:calc(50% - .3em);padding:.9em 1.1em;background:rgba(251,191,36,.14);border-color:rgba(251,191,36,.55)}' +
        '.sprt-card.fav{border-color:rgba(251,191,36,.55)}.sprt-card.focus{background:#fff;color:#000;border-color:#fff}' +
        '.sprt-card__top{display:flex;justify-content:space-between;align-items:baseline;font-size:.8em;opacity:.75;margin-bottom:.4em}.sprt-card__top b{font-size:1.25em;opacity:1}' +
        '.sprt-card__lg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-right:.6em}.sprt-card__st{white-space:nowrap}' +
        '.sprt-card.live .sprt-card__st{color:#ef4444;font-weight:700;opacity:1}.sprt-card.focus.live .sprt-card__st{color:#b91c1c}' +
        '.sprt-tm{display:flex;align-items:center;height:2.3em}.sprt-tm img{width:1.8em;height:1.8em;object-fit:contain;margin-right:.7em;flex-shrink:0}.sprt-card.big .sprt-tm{height:2.8em;font-size:1.15em}' +
        '.sprt-tm__n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sprt-tm__s{font-weight:700;font-size:1.25em;margin-left:.8em;min-width:1.5em;text-align:right}' +
        '.sprt-card__title{font-size:1.1em;line-height:1.3;min-height:4.6em;display:flex;align-items:center}' +
        '.sprt-card__foot.has{color:#4ade80;opacity:1;font-weight:600}.sprt-card.focus .sprt-card__foot.has{color:#15803d}' +
        '.sprt-card__foot{margin-top:.4em;font-size:.75em;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:1.2em}' +
        '@media (max-width:1100px){.sprt-card{width:calc(50% - .3em)}}@media (max-width:700px){.sprt-card,.sprt-card.big{width:100%}.sprt-tr{padding:.35em .5em}.sprt-tr__c{width:2.7em;font-size:.88em}}' +
        // таблицы: выбор лиги, карточки «мои команды», строки с колонками
        '.sprt-chips{display:flex;flex-wrap:wrap;gap:.5em;margin-bottom:.4em}.sprt-chip{padding:.5em 1em;border-radius:2em;background:rgba(255,255,255,.1);font-size:.95em}.sprt-chip.on{background:rgba(59,130,246,.55)}.sprt-chip.focus{background:#fff;color:#000}' +
        '.sprt-mine__pos{font-size:1.6em;font-weight:700;margin-left:.6em;white-space:nowrap}' +
        '.sprt-tr{display:flex;align-items:center;padding:.35em .8em;border-radius:.4em;margin-bottom:.2em;background:rgba(255,255,255,.06);border:2px solid transparent;box-sizing:border-box}.sprt-tr.hd{background:none;opacity:.6}' +
        '.sprt-tr.fav{background:rgba(251,191,36,.16);border-color:rgba(251,191,36,.5)}.sprt-tr.focus{background:#fff;color:#000;border-color:#fff}' +
        '.sprt-tr__p{width:2.4em;flex-shrink:0;opacity:.8}.sprt-tr__n{flex:1;min-width:0;display:flex;align-items:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sprt-tr__n img{width:1.5em;height:1.5em;object-fit:contain;margin-right:.6em;flex-shrink:0}' +
        '.sprt-tr__c{width:4.2em;flex-shrink:0;text-align:right;white-space:nowrap}.sprt-tr__c:last-child{font-weight:700}' +
        '.sprt-empty{padding:2em;opacity:.7;line-height:1.5}.sprt-sub{font-size:1.1em;font-weight:600;margin:1em 0 .5em}' +
        '.sprt-grid{display:flex;flex-wrap:wrap;gap:.5em}.sprt-tile{display:flex;align-items:center;padding:.7em 1.1em;border-radius:.4em;background:rgba(255,255,255,.08);font-size:1.05em}' +
        '.sprt-tile img{width:1.6em;height:1.6em;object-fit:contain;margin-right:.6em}.sprt-tile.on{background:rgba(59,130,246,.55)}.sprt-tile.focus{background:#fff;color:#000}' +
        '.sprt-tile.on::before{content:"✓ ";margin-right:.3em}' +
        '.sprt-bar{display:flex;gap:.6em;margin-top:1.4em}.sprt-btn{padding:.7em 1.4em;border-radius:.4em;background:rgba(255,255,255,.14)}.sprt-btn.focus{background:#fff;color:#000}';

    function Comp() {
        var self = this;
        var html = $('<div class="sprt"><div class="sprt__menu"></div><div class="sprt__main"><div class="sprt-head"></div><div class="sprt__scr"></div><div class="sprt__foot"></div></div></div>');
        var box = html.find('.sprt__main'), foot = html.find('.sprt__foot');
        var menuScroll = new Lampa.Scroll({ horizontal: true, mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        html.find('.sprt__menu').append(menuScroll.render());
        html.find('.sprt__scr').append(listScroll.render());

        var cfg = getCfg(), view = 'feed', events = [], failed = 0, total = 0, updated = 0, sig = '', loading = false, loadSeq = 0;
        var lastMenu = null, lastCard = null, lastFoot = null, inFoot = false, menuEls = {}, zone = 'sport_menu', inited = false, timer = null;
        var dr = null, steps = [], si = 0, setupSeq = 0; // состояние мастера настройки
        var bc = {}, sportCh = [], cardIndex = {}, scanKey = ''; // где смотреть: передачи плейлиста по событиям, спортивные каналы, карточки по id

        var fitCtl = window.FusionIptv && window.FusionIptv.bindFit ? window.FusionIptv.bindFit(html[0]) : { fit: function () { }, destroy: function () { } };

        function toMenu() { zone = 'sport_menu'; Lampa.Controller.toggle('sport_menu'); }
        function toList() { zone = 'sport_list'; Lampa.Controller.toggle('sport_list'); }
        function clearFoot() { inFoot = false; lastFoot = null; foot.empty().hide(); }
        function focusFoot(el) {
            inFoot = true;
            var target = el || lastFoot || foot.find('.selector')[0] || false;
            Lampa.Controller.collectionSet(foot);
            Lampa.Controller.collectionFocus(target, foot);
        }
        function focusScroll(el) {
            inFoot = false;
            var sr = listScroll.render();
            Lampa.Controller.collectionSet(sr);
            Lampa.Controller.collectionFocus(el || lastCard || false, sr);
        }
        function head(title, sub) { box.find('.sprt-head').empty().append($('<div class="sprt-head__t"></div>').text(title)).append($('<div class="sprt-head__s"></div>').text(sub || '')); }
        function empty(text) { clearFoot(); listScroll.clear(); listScroll.reset(); lastCard = null; listScroll.append($('<div class="sprt-empty"></div>').text(text)); }

        // ---------- меню ----------
        function viewName(v) {
            if (v === 'feed') return 'Моя лента';
            if (v === 'fav') return '★ Мои команды';
            if (v === 'live') return '● Сейчас в эфире';
            if (v === 'setup') return 'Настройка';
            if (v === 'tables') return 'Таблицы';
            if (v.indexOf('sport:') === 0) { var s = SC.sportInfo(v.slice(6)); return s ? s.name : ''; }
            var l = SC.leagueInfo(v.slice(3)); return l ? l.name : '';
        }
        function pick(v) {
            if (v === 'feed') return events;
            if (v === 'fav') return events.filter(function (e) { return SC.isFav(e, cfg.teams); });
            if (v === 'live') return events.filter(function (e) { return e.state === 'in'; });
            if (v.indexOf('sport:') === 0) return events.filter(function (e) { var l = SC.leagueInfo(e.lg); return l && l.sport === v.slice(6); });
            return events.filter(function (e) { return e.lg === v.slice(3); });
        }
        function buildMenu() {
            var list = [{ id: 'feed', name: 'Моя лента', n: pick('feed').length }, { id: 'fav', name: '★ Мои команды', n: pick('fav').length }, { id: 'live', name: '● Сейчас в эфире', n: pick('live').length }, { id: 'tables', name: '▤ Таблицы', n: '' }];
            cfg.sports.forEach(function (sid) {
                var s = SC.sportInfo(sid), ls = cfg.leagues.filter(function (l) { return SC.leagueInfo(l).sport === sid; });
                list.push({ id: 'sport:' + sid, name: s.name, n: pick('sport:' + sid).length });
                if (ls.length > 1) ls.forEach(function (l) { list.push({ id: 'lg:' + l, name: SC.leagueInfo(l).name, n: pick('lg:' + l).length, sub: true }); });
            });
            list.push({ id: 'refresh', name: '⟳ Обновить', n: '' }, { id: 'setup', name: '⚙ Настроить', n: '' });
            // перестройка заменяет все вкладки: запоминаем, на какой стоял курсор, и возвращаем его на новую
            var keepId = null;
            Object.keys(menuEls).forEach(function (id) { if (menuEls[id][0] === lastMenu) keepId = id; });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            list.forEach(function (e) {
                var el = $('<div class="sprt-cat selector"><div></div><span></span></div>').toggleClass('sub', !!e.sub);
                el.children().first().text(e.name); el.children().last().text(e.n);
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () {
                    if (e.id === 'setup') { startSetup(false); return toList(); }
                    if (e.id === 'refresh') return load(true);
                    // вкладка переключает раздел, курсор остаётся на ней: чтобы листать вкладки дальше; вниз — в содержимое
                    show(e.id, false);
                });
                menuEls[e.id] = el; menuScroll.append(el);
            });
            markCat();
            if (keepId && menuEls[keepId]) {
                lastMenu = menuEls[keepId][0];
                if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'sport_menu') {
                    Lampa.Controller.collectionSet(menuScroll.render());
                    Lampa.Controller.collectionFocus(lastMenu, menuScroll.render());
                }
            }
        }
        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === view); }); }

        // ---------- лента ----------
        function statusLine() {
            var s = updated ? 'обновлено ' + hm(updated) : '';
            if (failed) s += (s ? ' · ' : '') + 'часть данных не загрузилась (' + failed + ' из ' + total + ')';
            return s;
        }

        // «▶ Матч! Футбол 1»: матч найден в телепрограмме плейлиста пользователя
        function applyBadge(ev, el) {
            var m = bc[ev.id];
            if (!m || !m.length) return;
            var names = m.slice(0, 2).map(function (x) { return x.ch.name; }).join(', ') + (m.length > 2 ? ' +' + (m.length - 2) : '');
            el.find('.sprt-card__foot').addClass('has').text('▶ ' + names);
        }

        function eventCard(ev, big) {
            var lg = SC.leagueInfo(ev.lg), fav = SC.isFav(ev, cfg.teams);
            var el = $('<div class="sprt-card selector"><div class="sprt-card__top"><span class="sprt-card__lg"></span><span class="sprt-card__st"></span></div><div class="sprt-card__body"></div><div class="sprt-card__foot"></div></div>')
                .toggleClass('live', ev.state === 'in').toggleClass('fav', fav).toggleClass('big', !!big);
            el.find('.sprt-card__lg').text(lg ? lg.name : '');
            // время всегда, статус (LIVE, завершён) рядом; у многодневных турниров вместо времени — дата
            el.find('.sprt-card__st').empty().append($('<b></b>').text(ev.tour && ev.end ? dm(ev.start) : hm(ev.start))).append(ev.status ? $('<span></span>').text(' · ' + ev.status) : '');
            var body = el.find('.sprt-card__body');
            if (ev.tour) {
                body.append($('<div class="sprt-card__title"></div>').text(ev.name));
            } else {
                [ev.home, ev.away].forEach(function (t) {
                    var row = $('<div class="sprt-tm"></div>');
                    if (t.logo) row.append($('<img loading="lazy">').attr('src', t.logo).on('error', function () { $(this).remove(); }));
                    var star = SC.isFav({ lg: ev.lg, home: t, away: null }, cfg.teams);
                    row.append($('<div class="sprt-tm__n"></div>').text((star ? '★ ' : '') + t.name));
                    row.append($('<div class="sprt-tm__s"></div>').text(ev.state === 'pre' ? '' : t.score));
                    body.append(row);
                });
            }
            var foot = [];
            if (ev.venue) foot.push(ev.venue);
            if (ev.tv.length) foot.push('📺 ' + ev.tv.join(', '));
            el.find('.sprt-card__foot').text(foot.join(' · '));
            cardIndex[ev.id] = el; applyBadge(ev, el);
            el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter hover:long', function () { eventMenu(ev); });
            return el;
        }

        function renderFeed(keepIdx) {
            cardIndex = {};
            var list = pick(view), t = now(), today = SC.dayStart(t);
            head(viewName(view), (list.length ? list.length + ' событий' : '') + (statusLine() ? (list.length ? ' · ' : '') + statusLine() : ''));
            listScroll.clear(); listScroll.reset(); lastCard = null;
            if (!list.length) {
                empty(loading ? 'Загрузка...' : view === 'fav' ? (cfg.teams.length ? 'У ваших команд нет матчей в ближайшие дни' : 'Любимых команд пока нет. Выберите их в «Настроить» или удерживайте OK на матче') : view === 'live' ? 'Сейчас нет матчей в прямом эфире' : 'Событий в ближайшие дни нет');
                return;
            }
            // главное: сегодняшние матчи любимых команд — сверху, крупными карточками (идущие, затем по времени)
            var main = list.filter(function (e) { return SC.dayStart(e.start) === today && SC.isFav(e, cfg.teams); });
            main.sort(function (a, b) { return (b.state === 'in') - (a.state === 'in') || (a.state === 'post') - (b.state === 'post') || a.start - b.start; });
            // идущие турниры, начавшиеся раньше сегодняшнего дня, собираем отдельно, чтобы они не терялись среди вчерашних дат
            var ongoing = list.filter(function (e) { return e.tour && e.state === 'in' && e.start < today && main.indexOf(e) < 0; });
            var rest = list.filter(function (e) { return ongoing.indexOf(e) < 0 && main.indexOf(e) < 0; });
            var cards = [], firstUpcoming = null;
            function section(title, evs, big, upcoming) {
                if (!evs.length) return;
                listScroll.append($('<div class="sprt-day"></div>').text(title));
                var g = $('<div class="sprt-cards"></div>');
                evs.forEach(function (e) {
                    var c = eventCard(e, big);
                    g.append(c); cards.push(c);
                    if (!firstUpcoming && (upcoming === true || (upcoming === 'auto' && e.state !== 'post'))) firstUpcoming = c;
                });
                listScroll.append(g);
            }
            section('★ Сегодня играют ваши команды', main, true, true);
            section('Идут сейчас', ongoing, false, true);
            SC.groupByDay(rest).forEach(function (g) { section(dayLabel(g.ts), g.events, false, g.ts >= today ? 'auto' : false); });
            // без запомненной позиции начинаем с главного, затем с ближайшего незавершённого события, а не с вчерашних результатов
            var pick0 = keepIdx !== undefined && cards[keepIdx] ? cards[keepIdx] : (firstUpcoming || cards[0]);
            lastCard = pick0 ? pick0[0] : null;
        }

        function focusIdx() { var all = listScroll.render().find('.sprt-card'); return all.index(all.filter('.focus')); }

        // поиск матчей в телепрограмме плейлиста: один раз на набор событий, карточки обновляются на месте
        function scanBroadcast() {
            var I = window.FusionIptv;
            if (!I || !I.configured()) return;
            var evs = events.filter(function (e) { return !e.tour; });
            var key = evs.map(function (e) { return e.id; }).join('|');
            if (key === scanKey) return;
            I.ready().then(function () {
                var r = SC.findBroadcasts(evs, I.channels(), I.programs, now());
                bc = r.byEvent; sportCh = r.sport; scanKey = key;
                evs.forEach(function (e) { if (cardIndex[e.id]) applyBadge(e, cardIndex[e.id]); });
            }, function () { });
        }

        // «Где смотреть»: передачи с этим матчем в плейлисте, а если точной передачи нет — спортивные каналы
        function whereMenu(ev) {
            var I = window.FusionIptv;
            var back = function () { toList(); };
            if (!I || !I.configured()) { Lampa.Noty.show('Добавьте плейлист в Настройки → FusionTV'); return back(); }
            Lampa.Noty.show('Ищу в плейлисте...');
            I.ready().then(function () {
                var r = SC.findBroadcasts([ev], I.channels(), I.programs, now()), m = r.byEvent[ev.id] || [], items, title;
                if (m.length) {
                    title = 'Где смотреть: ' + ev.name;
                    items = m.map(function (x) { return { title: esc(x.ch.name + ' · ' + hm(x.prog[0]) + ' ' + (x.prog[2] || '')), ch: x.ch, prog: x.prog }; });
                } else {
                    title = 'Точной передачи в программе нет. Спортивные каналы';
                    var t = ev.start;
                    items = r.sport.slice(0, 15).map(function (c) {
                        var cur = I.programs(c).filter(function (p) { return p[0] <= t && t < p[1]; })[0];
                        return { title: esc(c.name + (cur ? ' · ' + cur[2] : '')), ch: c, prog: ev.state === 'post' ? cur : null };
                    });
                }
                if (!items.length) { Lampa.Noty.show('В плейлисте нет подходящих каналов'); return back(); }
                Lampa.Select.show({ title: esc(title), items: items, onBack: back, onSelect: function (a) { back(); I.watch(a.ch, a.prog); } });
            }, function (e) { Lampa.Noty.show(esc('Плейлист: ' + (e && e.message || 'не загрузился'))); back(); });
        }

        function eventMenu(ev) {
            var items = [{ title: '▶ Где смотреть', act: 'where' }], lg = SC.leagueInfo(ev.lg);
            if (!ev.tour && lg && lg.teams) {
                [ev.home, ev.away].forEach(function (t) {
                    if (!t.id) return;
                    var on = SC.isFav({ lg: ev.lg, home: t, away: null }, cfg.teams);
                    items.push({ title: esc((on ? 'Убрать из любимых: ' : '★ В любимые: ') + t.name), act: 'fav', t: t });
                });
            }
            items.push({ title: 'Подробности', act: 'info' });
            var idx = focusIdx();
            Lampa.Select.show({
                title: esc(ev.name), items: items, onBack: function () { toList(); },
                onSelect: function (a) {
                    if (a.act === 'where') return whereMenu(ev);
                    if (a.act === 'info') {
                        Lampa.Noty.show(esc(ev.name + ' · ' + dayLabel(ev.start) + ' ' + hm(ev.start) + (ev.venue ? ' · ' + ev.venue : '') + (ev.tv.length ? ' · ' + ev.tv.join(', ') : '')));
                        return toList();
                    }
                    var t = a.t, k = cfg.teams.filter(function (x) { return !(x.lg === ev.lg && x.id === t.id); });
                    if (k.length === cfg.teams.length) k.push({ lg: ev.lg, id: t.id, name: t.name, logo: t.logo });
                    cfg.teams = k; saveCfg(cfg); cfg = getCfg();
                    buildMenu(); renderFeed(idx < 0 ? undefined : idx); finishRender();
                    toList();
                }
            });
        }

        // перерисовка списка: новые элементы попадают в набор навигации Лампы
        function finishRender() {
            var sr = listScroll.render();
            Lampa.Controller.collectionSet(sr);
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'sport_list') Lampa.Controller.collectionFocus(lastCard || false, sr);
        }

        function show(v, focusList) {
            view = v; markCat(); clearFoot();
            if (v === 'tables') { renderTables(); if (focusList) toList(); return; }
            renderFeed();
            finishRender();
            scanBroadcast();
            if (focusList) toList();
        }

        // ---------- таблицы ----------
        var tblLg = null, tblSeq = 0;
        function tableLeagues() { return cfg.leagues.filter(function (l) { return SC.hasTable(l); }); }
        function ordinalName(r) { return r.pos + '-е место'; }

        // atChip: после выбора лиги или правки любимых остаёмся у вкладок, а при входе в раздел — вверху экрана
        var tblAtChip = false;
        function renderTables(atChip) {
            tblAtChip = !!atChip;
            var seq = ++tblSeq, lgs = tableLeagues();
            head('Таблицы', '');
            listScroll.clear(); listScroll.reset(); lastCard = null;
            if (!lgs.length) { empty('У выбранных лиг нет турнирных таблиц'); finishRender(); return; }
            if (!tblLg || lgs.indexOf(tblLg) < 0) {
                var favLg = cfg.teams.filter(function (t) { return lgs.indexOf(t.lg) >= 0; })[0];
                tblLg = favLg ? favLg.lg : lgs[0];
            }
            var favLgs = [];
            cfg.teams.forEach(function (t) { if (lgs.indexOf(t.lg) >= 0 && favLgs.indexOf(t.lg) < 0) favLgs.push(t.lg); });
            var need = favLgs.slice(); if (need.indexOf(tblLg) < 0) need.push(tblLg);
            listScroll.append($('<div class="sprt-empty"></div>').text('Загрузка таблиц...'));
            finishRender();
            var tables = {};
            // сначала выбранная лига, остальные следом: источники с лимитом запросов (TheSportsDB) не должны задерживать показ
            // таблицы TheSportsDB (лимит запросов) идут по одной, остальные источники — параллельно
            var tsdbChain = Promise.resolve();
            Promise.all(need.map(function (id) {
                var run = function () { return SC.loadTable(DEPS, id).then(function (t) { tables[id] = t; }, function () { tables[id] = undefined; }); };
                if (SC.leagueInfo(id).src !== 't') return run();
                return (tsdbChain = tsdbChain.then(run));
            })).then(function () {
                if (seq !== tblSeq || view !== 'tables') return;
                drawTables(lgs, favLgs, tables);
            });
        }

        function drawTables(lgs, favLgs, tables) {
            listScroll.clear(); listScroll.reset(); lastCard = null;
            head('Таблицы', SC.leagueInfo(tblLg).name);
            var firstFocus = null, firstMine = null;
            // выбор лиги
            var chips = $('<div class="sprt-chips"></div>');
            lgs.forEach(function (id) {
                var c = $('<div class="sprt-chip selector"></div>').text(SC.leagueInfo(id).name).toggleClass('on', id === tblLg);
                c.on('hover:focus', function () { lastCard = c[0]; listScroll.update(c); }).on('hover:enter', function () { tblLg = id; renderTables(true); });
                if (id === tblLg) firstFocus = c;
                chips.append(c);
            });

            // мои команды во всех таблицах
            var mine = [];
            cfg.teams.forEach(function (t) {
                var tb = tables[t.lg]; if (!tb) return;
                SC.favInTable(tb, [t], t.lg).forEach(function (r) { mine.push({ lg: t.lg, row: r, cols: tb.cols }); });
            });
            if (mine.length) {
                listScroll.append($('<div class="sprt-day"></div>').text('★ Мои команды в таблицах'));
                var cards = $('<div class="sprt-cards"></div>');
                mine.forEach(function (m) {
                    var el = $('<div class="sprt-card fav selector"><div class="sprt-card__top"><span class="sprt-card__lg"></span><span></span></div><div class="sprt-card__body"></div><div class="sprt-card__foot"></div></div>');
                    el.find('.sprt-card__lg').text(SC.leagueInfo(m.lg).name + (m.row.group ? ' · ' + m.row.group : ''));
                    var row = $('<div class="sprt-tm"></div>');
                    if (m.row.logo) row.append($('<img loading="lazy">').attr('src', m.row.logo).on('error', function () { $(this).remove(); }));
                    row.append($('<div class="sprt-tm__n"></div>').text(m.row.name)).append($('<div class="sprt-mine__pos"></div>').text(ordinalName(m.row)));
                    el.find('.sprt-card__body').append(row);
                    el.find('.sprt-card__foot').text(m.cols.map(function (c, i) { return c + ' ' + m.row.v[i]; }).join(' · '));
                    el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter', function () { tblLg = m.lg; renderTables(true); });
                    if (!firstMine) firstMine = el;
                    cards.append(el);
                });
                listScroll.append(cards);
            }

            // вкладки лиг и полная таблица выбранной лиги — под блоком «мои команды»
            listScroll.append($('<div class="sprt-day"></div>').text('Таблицы лиг'));
            listScroll.append(chips);
            var tb = tables[tblLg];
            if (!tb) {
                listScroll.append($('<div class="sprt-empty"></div>').text(tb === undefined ? 'Не удалось загрузить таблицу' : 'У этой лиги нет таблицы или сезон ещё не начался'));
            } else {
                var favIds = {};
                cfg.teams.forEach(function (t) { if (t.lg === tblLg) favIds[t.id] = 1; });
                tb.groups.forEach(function (g) {
                    if (g.name) listScroll.append($('<div class="sprt-day"></div>').text(g.name));
                    var hd = $('<div class="sprt-tr hd"><span class="sprt-tr__p">#</span><span class="sprt-tr__n"></span></div>');
                    tb.cols.forEach(function (c) { hd.append($('<span class="sprt-tr__c"></span>').text(c)); });
                    var box = $('<div></div>').append(hd);
                    g.rows.forEach(function (r) {
                        var on = !!favIds[r.id];
                        var el = $('<div class="sprt-tr selector"><span class="sprt-tr__p"></span><span class="sprt-tr__n"><span></span></span></div>').toggleClass('fav', on);
                        el.find('.sprt-tr__p').text(r.pos);
                        if (r.logo) el.find('.sprt-tr__n').prepend($('<img loading="lazy">').attr('src', r.logo).on('error', function () { $(this).remove(); }));
                        el.find('.sprt-tr__n span').text((on ? '★ ' : '') + r.name);
                        r.v.forEach(function (v) { el.append($('<span class="sprt-tr__c"></span>').text(v)); });
                        el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter hover:long', function () { rowMenu(r); });
                        box.append(el);
                    });
                    listScroll.append(box);
                });
            }
            // фокус: при входе — первая карточка «мои команды» (экран остаётся вверху), иначе вкладка выбранной лиги
            var f = tblAtChip ? firstFocus : (firstMine || firstFocus);
            lastCard = f ? f[0] : null;
            finishRender();
        }

        function rowMenu(r) {
            var lg = SC.leagueInfo(tblLg);
            if (!lg || !lg.teams) return;
            var on = cfg.teams.some(function (t) { return t.lg === tblLg && t.id === r.id; });
            Lampa.Select.show({
                title: esc(r.name), onBack: function () { toList(); },
                items: [{ title: on ? 'Убрать из любимых' : '★ В любимые' }],
                onSelect: function () {
                    var k = cfg.teams.filter(function (t) { return !(t.lg === tblLg && t.id === r.id); });
                    if (k.length === cfg.teams.length) k.push({ lg: tblLg, id: r.id, name: r.name, logo: r.logo });
                    cfg.teams = k; saveCfg(cfg); cfg = getCfg();
                    buildMenu(); renderTables(true); toList();
                }
            });
        }

        // ---------- загрузка ----------
        function load(force, quiet) {
            var ids = cfg.leagues.slice();
            if (!ids.length) { events = []; buildMenu(); return startSetup(true); }
            var seq = ++loadSeq;
            loading = true;
            if (!quiet && view !== 'setup' && view !== 'tables') { renderFeed(); finishRender(); }
            // ESPN и КХЛ показываем сразу (partial), медленная очередь TheSportsDB дополнит ленту позже
            function apply(r, partial) {
                if (seq !== loadSeq) return;
                var s = r.events.map(function (e) { return e.id + e.state + e.status + (e.home ? e.home.score + ':' + e.away.score : ''); }).join('|') + '#' + r.failed;
                var changed = s !== sig;
                sig = s; events = r.events; failed = r.failed; total = r.total; updated = now(); loading = !!partial;
                if (view === 'tables') { buildMenu(); return; }
                if (view === 'setup') return;
                if (quiet && !changed) { scanBroadcast(); return; }
                var idx = quiet ? focusIdx() : -1;
                buildMenu(); renderFeed(idx >= 0 ? idx : undefined); finishRender();
                scanBroadcast();
            }
            // при фоновом обновлении с готовой лентой частичный результат не показываем: без матчей TheSportsDB лента мигала бы
            var usePartial = !quiet || !events.length;
            return SC.loadLeagues(DEPS, ids, { force: !!force, partial: usePartial ? function (r) { apply(r, true); } : undefined }).then(function (r) { apply(r, false); }).catch(function (e) { loading = false; if (seq === loadSeq && !quiet && view !== 'setup' && view !== 'tables') empty('Не удалось загрузить: ' + (e && e.message || e)); });
        }

        // ---------- мастер настройки: вид спорта → лига → любимая команда ----------
        function effectiveLeagues() { return dr.leagues.filter(function (l) { return dr.sports.indexOf(SC.leagueInfo(l).sport) >= 0; }); }
        function computeSteps() {
            var st = [{ t: 'sports' }];
            if (dr.sports.some(function (id) { return SC.sportInfo(id).leagues.length > 1; })) st.push({ t: 'leagues' });
            effectiveLeagues().forEach(function (l) { if (SC.leagueInfo(l).teams) st.push({ t: 'teams', lg: l }); });
            return st;
        }
        function startSetup(first) {
            cfg = getCfg(); dr = clone(cfg); si = 0; steps = computeSteps(); view = 'setup'; markCat();
            renderStep(first);
        }
        function tile(label, on, onToggle, logo) {
            var el = $('<div class="sprt-tile selector"></div>').toggleClass('on', on);
            if (logo) el.append($('<img loading="lazy">').attr('src', logo).on('error', function () { $(this).remove(); }));
            el.append($('<span></span>').text(label));
            el.on('hover:focus', function () {
                lastCard = el[0];
                if (inFoot) { inFoot = false; Lampa.Controller.collectionSet(listScroll.render()); }
                listScroll.update(el);
            }).on('hover:enter', function () { el.toggleClass('on', onToggle()); });
            return el;
        }
        function toggleIn(arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); return i < 0; }

        function renderStep(first) {
            var seq = ++setupSeq, step = steps[si];
            listScroll.clear(); listScroll.reset(); lastCard = null; inFoot = false; lastFoot = null;
            var title = 'Шаг ' + (si + 1) + ' из ' + steps.length + ': ';
            var body = $('<div></div>');
            listScroll.append(body);

            function bar() {
                var b = $('<div class="sprt-bar"></div>');
                var last = si === steps.length - 1;
                if (si || !first) {
                    var back = $('<div class="sprt-btn selector"></div>').text(si ? '‹ Назад' : 'Отмена');
                    back.on('hover:focus', function () { lastFoot = back[0]; inFoot = true; }).on('hover:enter', function () { if (si) { si--; steps = computeSteps(); renderStep(first); } else cancel(); });
                    b.append(back);
                }
                var next = $('<div class="sprt-btn selector"></div>').text(last ? 'Готово' : 'Далее ›');
                next.on('hover:focus', function () { lastFoot = next[0]; inFoot = true; }).on('hover:enter', function () { advance(first); });
                b.append(next);
                return b;
            }
            // кнопки Назад/Далее закреплены внизу вне прокрутки — на телефонах всегда доступны без прокрутки длинного списка команд
            function ready() { finishList(first); }
            foot.empty().append(bar()).show();

            if (step.t === 'sports') {
                head(title + 'виды спорта', 'Отметьте, за чем следите (OK — выбрать)');
                var g = $('<div class="sprt-grid"></div>');
                SC.SPORTS.forEach(function (s) {
                    g.append(tile(s.name, dr.sports.indexOf(s.id) >= 0, function () {
                        var on = toggleIn(dr.sports, s.id);
                        // лиги вида спорта сбрасываем; при включении сразу выбираем первую в списке как подсказку
                        dr.leagues = dr.leagues.filter(function (id) { return SC.leagueInfo(id).sport !== s.id; });
                        if (on) dr.leagues.push(s.leagues[0].id);
                        steps = computeSteps();
                        return on;
                    }));
                });
                body.append(g); ready();
            } else if (step.t === 'leagues') {
                head(title + 'лиги', 'Чемпионаты разных стран, включая Россию и страны СНГ');
                dr.sports.forEach(function (sid) {
                    var s = SC.sportInfo(sid);
                    if (s.leagues.length < 2) return;
                    body.append($('<div class="sprt-sub"></div>').text(s.name));
                    var g = $('<div class="sprt-grid"></div>');
                    s.leagues.forEach(function (l) { g.append(tile(l.name, dr.leagues.indexOf(l.id) >= 0, function () { var on = toggleIn(dr.leagues, l.id); steps = computeSteps(); return on; })); });
                    body.append(g);
                });
                ready();
            } else {
                var lg = SC.leagueInfo(step.lg);
                head(title + 'любимые команды', lg.name + ' — по желанию, можно пропустить');
                body.append($('<div class="sprt-empty"></div>').text('Загрузка команд...'));
                SC.loadTeams(DEPS, step.lg).then(function (list) { return list; }, function () { return null; }).then(function (list) {
                    if (seq !== setupSeq) return;
                    body.empty();
                    if (!list || !list.length) body.append($('<div class="sprt-empty"></div>').text(list ? 'Список команд пуст' : 'Не удалось загрузить команды. Можно продолжить без них'));
                    else {
                        var g = $('<div class="sprt-grid"></div>'), cur = null;
                        list.forEach(function (t) {
                            // у F1 в одном списке команды и пилоты: у каждой группы свой заголовок
                            if (t.group && t.group !== cur) { cur = t.group; if (g.children().length) body.append(g); body.append($('<div class="sprt-sub"></div>').text(cur)); g = $('<div class="sprt-grid"></div>'); }
                            g.append(tile(t.name, dr.teams.some(function (x) { return x.lg === step.lg && x.id === t.id; }), function () {
                                var k = dr.teams.filter(function (x) { return !(x.lg === step.lg && x.id === t.id); });
                                if (k.length === dr.teams.length) k.push({ lg: step.lg, id: t.id, name: t.name, logo: t.logo });
                                var on = k.length > dr.teams.length; dr.teams = k; return on;
                            }, t.logo));
                        });
                        body.append(g);
                    }
                    ready();
                });
            }
        }

        function finishList(first) {
            if (first || zone === 'sport_list') toList();
        }
        function advance(first) {
            var step = steps[si];
            if (step.t === 'sports' && !dr.sports.length) return Lampa.Noty.show('Выберите хотя бы один вид спорта');
            if (step.t === 'leagues') {
                var bad = dr.sports.filter(function (sid) { return !dr.leagues.some(function (l) { return SC.leagueInfo(l).sport === sid; }); });
                if (bad.length) return Lampa.Noty.show(esc('Выберите лигу: ' + SC.sportInfo(bad[0]).name));
            }
            steps = computeSteps();
            if (si < steps.length - 1) { si++; return renderStep(first); }
            saveCfg(dr); cfg = getCfg(); dr = null; view = 'feed'; sig = ''; clearFoot();
            Lampa.Noty.show('Спорт-центр настроен');
            buildMenu(); load(false); lastMenu = menuEls.feed && menuEls.feed[0]; toMenu();
        }
        function cancel() { dr = null; view = 'feed'; clearFoot(); buildMenu(); renderFeed(); finishRender(); toMenu(); }

        // ---------- жизненный цикл ----------
        this.create = function () {
            if (window.FusionIptv && window.FusionIptv.stat) window.FusionIptv.stat('used');
            return html;
        };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fitCtl.fit();
            // вкладки сверху: влево/вправо по вкладкам (с первой — боковое меню Лампы), вниз — в содержимое
            Lampa.Controller.add('sport_menu', {
                toggle: function () { zone = 'sport_menu'; Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: function () { Lampa.Controller.toggle('head'); },
                down: function () { if (box.find('.selector').length) toList(); },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('sport_list', {
                toggle: function () {
                    zone = 'sport_list';
                    var hasScroll = listScroll.render().find('.selector').length > 0;
                    var hasFoot = foot.find('.selector').length > 0;
                    if (hasFoot && (!hasScroll || inFoot)) focusFoot();
                    else focusScroll();
                },
                up: function () {
                    if (inFoot) {
                        if (listScroll.render().find('.selector').length) focusScroll(lastCard || listScroll.render().find('.selector').last()[0]);
                        else toMenu();
                    } else if (Navigator.canmove('up')) Navigator.move('up');
                    else toMenu();
                },
                down: function () {
                    if (Navigator.canmove('down')) Navigator.move('down');
                    else if (!inFoot && foot.find('.selector').length) focusFoot();
                },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                back: function () { toMenu(); }
            });
            // боковое меню Лампы и закрытые окна возвращают управление в 'content'
            Lampa.Controller.add('content', {
                toggle: function () { zone === 'sport_list' && box.find('.selector').length ? toList() : toMenu(); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            if (!inited) {
                inited = true;
                buildMenu();
                if (!cfg.leagues.length) { this.activity.loader(false); startSetup(true); }
                else { this.activity.loader(true); load(false).then(function () { self.activity.loader(false); }, function () { self.activity.loader(false); }); toMenu(); }
            } else Lampa.Controller.toggle(zone);
            // живые счёт и статус обновляем раз в минуту, пока экран открыт
            clearInterval(timer);
            timer = setInterval(function () { if (view !== 'setup' && view !== 'tables' && cfg.leagues.length && !Lampa.Player.opened()) load(false, true); }, 60000);
        };

        this.pause = function () { clearInterval(timer); };
        this.stop = function () { clearInterval(timer); };
        this.destroy = function () { clearInterval(timer); fitCtl.destroy(); loadSeq++; setupSeq++; menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.4 4.4H9.6l-1.4-4.4z"/><path d="M12 3v4.5M15.8 10.3L20 9M14.4 14.7l2.6 3.5M9.6 14.7l-2.6 3.5M8.2 10.3L4 9"/></svg>';

    function openSport() {
        Lampa.Activity.push({ url: '', title: NAME, component: 'fusion_sport', page: 1 });
    }

    // «Где смотреть» для запуска матча с главной страницы Lampa
    function whereFromHome(ev) {
        var I = window.FusionIptv;
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        if (!I || !I.configured()) { Lampa.Noty.show('Добавьте плейлист в Настройки → FusionTV'); return back(); }
        Lampa.Noty.show('Ищу в плейлисте...');
        I.ready().then(function () {
            var r = SC.findBroadcasts([ev], I.channels(), I.programs, now()), m = r.byEvent[ev.id] || [], items, title;
            if (m.length) {
                title = 'Где смотреть: ' + ev.name;
                items = m.map(function (x) { return { title: esc(x.ch.name + ' · ' + hm(x.prog[0]) + ' ' + (x.prog[2] || '')), ch: x.ch, prog: x.prog }; });
            } else {
                title = 'Точной передачи в программе нет. Спортивные каналы';
                var t = ev.start;
                items = r.sport.slice(0, 15).map(function (c) {
                    var cur = I.programs(c).filter(function (p) { return p[0] <= t && t < p[1]; })[0];
                    return { title: esc(c.name + (cur ? ' · ' + cur[2] : '')), ch: c, prog: ev.state === 'post' ? cur : null };
                });
            }
            if (!items.length) { Lampa.Noty.show('В плейлисте нет подходящих каналов'); return back(); }
            Lampa.Select.show({ title: esc(title), items: items, onBack: back, onSelect: function (a) { back(); I.watch(a.ch, a.prog); } });
        }, function (e) { Lampa.Noty.show(esc('Плейлист: ' + (e && e.message || 'не загрузился'))); back(); });
    }

    // Мост для главной страницы Lampa: сегодняшние матчи любимых команд из Спорт-центра
    window.FusionSport = {
        hasFavTeams: function () { return getCfg().teams.length > 0; },
        todayFavEvents: function () {
            var cfg = getCfg();
            if (!cfg.teams.length) return Promise.resolve([]);
            var lgIds = [];
            cfg.teams.forEach(function (t) { if (t && t.lg && lgIds.indexOf(t.lg) < 0) lgIds.push(t.lg); });
            if (!lgIds.length) return Promise.resolve([]);
            var today = SC.dayStart(now());
            // back: 1 и fwd: 1 нужны из-за разницы часовых поясов (например, матчи НХЛ/НБА в 03:00–06:00 МСК лежат в вчерашней дате ESPN)
            return SC.loadLeagues(DEPS, lgIds, { back: 1, fwd: 1 }).then(function (r) {
                var list = (r && r.events || []).filter(function (e) {
                    return e && SC.isFav(e, cfg.teams) && (SC.dayStart(e.start) === today || e.state === 'in');
                });
                list.sort(function (a, b) {
                    return (b.state === 'in') - (a.state === 'in') || (a.state === 'post') - (b.state === 'post') || a.start - b.start;
                });
                return list;
            });
        },
        isFavTeam: function (lg, team) { return SC.isFav({ lg: lg, home: team, away: null }, getCfg().teams); },
        leagueName: function (lg) { var info = SC.leagueInfo(lg); return info ? info.name : ''; },
        whereMenu: whereFromHome,
        openSport: openSport
    };

    function add() {
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('fusion_sport', Comp);
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ICON + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', openSport);
        $('.menu .menu__list').eq(0).append(item);
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
// Интерфейс IPTV-плагина для Лампы. Использует IptvCore и IptvQR (собираются в один файл через build.sh).
(function () {
    if (window.iptv_lite_ready || typeof Lampa === 'undefined') return;
    window.iptv_lite_ready = true;

    var C = window.IptvCore, QR = window.IptvQR;
    var DAY = 86400, PAGE = 48;
    var K = { url: 'iptv_lite_url', playlists: 'iptv_lite_playlists', activePl: 'iptv_lite_active_pl', plOpts: 'iptv_lite_pl_opts', epg: 'iptv_lite_epg', fav: 'iptv_lite_fav', hist: 'iptv_lite_hist', cat: 'iptv_lite_cat', auto: 'iptv_lite_auto', every: 'iptv_lite_every', arch: 'iptv_lite_arch', adult: 'iptv_lite_adult', recent: 'iptv_lite_recent', recentAdult: 'iptv_lite_recent_adult', epgRun: 'iptv_lite_epg_run', seen: 'iptv_lite_seen', stats: 'iptv_lite_stats', home: 'iptv_lite_home', homeSource: 'iptv_lite_home_source', homePos: 'iptv_lite_home_pos', homeSport: 'iptv_lite_home_sport', newYear: 'iptv_lite_newyear' };
    // номер счётчика Яндекс Метрики; JS-код Метрики не подключаем, только запрос картинки
    var METRIKA = '114935785';
    // CHANGELOG.md встраивает build.sh: «## версия», под ней пункты «- текст»; новая версия сверху, окно «Что нового» покажется один раз после обновления
    var CHANGELOG = [];
    String(window.IptvChangelog || '').split('\n').forEach(function (l) {
        var m = l.match(/^##\s+(\S+)/);
        if (m) CHANGELOG.push([m[1], []]);
        else if ((m = l.match(/^[-*]\s+(.+)/)) && CHANGELOG.length) CHANGELOG[CHANGELOG.length - 1][1].push(m[1].trim());
    });
    var NAME = 'FusionTV', VERSION = CHANGELOG.length ? CHANGELOG[0][0] : '?', AUTHOR = 'easyscripter', TG = 'fusion_iptv_plugin';
    // страницы отправки ссылок и получения логов лежат рядом с плагином
    var BASE_URL = (function () { try { return document.currentScript.src.replace(/[^\/]*$/, ''); } catch (e) { return ''; } })();
    var SENDER = BASE_URL ? BASE_URL + 'send.html' : '';
    var LOG_PAGE = (BASE_URL || 'https://easyscripter.github.io/fusion-tv/') + 'log.html';
    var NTFY = 'https://functions.yandexcloud.net/d4e35o9r9v52gm639df9?topic=';
    var STATS_URL = 'https://functions.yandexcloud.net/d4ekm5asftr1f26ccd98';
    var LOG = C.createLogger(120);
    function log(tag, msg) { try { LOG.push(tag, msg); } catch (e) { } }

    var S = { channels: [], epgUrl: '', epg: {}, epgUpdated: 0, busy: false, onEpg: null, dirty: false, plStatus: {} };

    // индивидуальные настройки плейлиста (хранятся по pl.id, с откатом на глобальные значения для совместимости)
    function plOptsAll() {
        var o = Lampa.Storage.get(K.plOpts, '{}');
        if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = {}; } }
        return o && typeof o === 'object' ? o : {};
    }
    function plOpt(plId, field, def) {
        var all = plOptsAll();
        if (plId && Object.prototype.hasOwnProperty.call(all, plId) && all[plId] && Object.prototype.hasOwnProperty.call(all[plId], field)) return all[plId][field];
        return def;
    }
    function setPlOpt(plId, field, val) {
        var all = plOptsAll();
        if (!all[plId] || typeof all[plId] !== 'object') all[plId] = {};
        all[plId][field] = val;
        Lampa.Storage.set(K.plOpts, all);
    }
    function boolVal(v) { return v === true || v === 'true' || v === '1' || v === 1; }
    function autoOn(plId) { return boolVal(plOpt(plId, 'auto', Lampa.Storage.get(K.auto, 'true'))); }
    // срок архива в днях и период автообновления EPG в часах — индивидуально под плейлист
    var ARCH_MAX = 30;
    function archiveSettingFor(plId) { var n = +plOpt(plId, 'arch', Lampa.Storage.get(K.arch, 'auto')); return n > 0 ? Math.min(n, ARCH_MAX) : 0; }
    function archiveDaysFor(ch) { if (!ch || !ch.catchup) return 0; return archiveSettingFor(ch.playlistId) || Math.min(ch.catchup.days || 0, ARCH_MAX); }
    function everyHours(plId) { var n = +plOpt(plId, 'every', Lampa.Storage.get(K.every, '24')); return n > 0 ? n : 24; }
    function hideAdult(plId) { return boolVal(plOpt(plId, 'adult', Lampa.Storage.get(K.adult, 'false'))); }
    var ADULT = /взросл|(^|[^\d])18\s*\+|\+\s*18|for\s*adults?|adults?\s*only|^\s*adults?\s*$|xxx|эрот|erotic|porn|порно/i;
    function flag(k, def) { return boolVal(Lampa.Storage.get(k, def)); }
    function recentOn(plId) { return boolVal(plOpt(plId, 'recent', Lampa.Storage.get(K.recent, 'true'))); }
    function recentAdultOn(plId) { return boolVal(plOpt(plId, 'recentAdult', Lampa.Storage.get(K.recentAdult, 'true'))); }
    function isNewYearOn() {
        var mode = String(Lampa.Storage.get(K.newYear, 'auto'));
        if (mode === 'on' || mode === 'true') return true;
        if (mode === 'off' || mode === 'false') return false;
        var d = new Date(), m = d.getMonth(), day = d.getDate();
        return m === 11 || (m === 0 && day <= 15);
    }
    function statUid() {
        var u = String(Lampa.Storage.get('iptv_lite_uid', '') || '').trim();
        if (!u) {
            u = logRnd(12);
            Lampa.Storage.set('iptv_lite_uid', u);
        }
        return u;
    }
    function errCode(msg) {
        var s = String(msg || '').toLowerCase();
        var m = /http\s*(\d{3})/.exec(s);
        if (m) return 'http_' + m[1];
        if (/timeout|не отвечает|abort/.test(s)) return 'timeout';
        if (/decompress|gzip|потоковое чтение/.test(s)) return 'gzip';
        if (/нет подходящих передач/.test(s)) return 'no_match';
        if (/cors|fetch|network|failed/.test(s)) return 'network';
        return 'other';
    }
    function sendStat(ev, meta) {
        try {
            if (!STATS_URL || !flag(K.stats, 'true') || typeof fetch !== 'function') return;
            var pf = Lampa.Platform && Lampa.Platform.current ? String(Lampa.Platform.current() || '') : '';
            var body = JSON.stringify({ e: ev, v: VERSION, p: pf || 'unknown', u: statUid(), m: meta || '' });
            fetch(STATS_URL, { method: 'POST', body: body }).catch(function () { });
        } catch (e) { }
    }
    function stat(kind) {
        // сбой счётчика не должен мешать плагину
        try {
            if (kind === 'installed') sendStat('install', '');
            else if (kind === 'used') sendStat('open', '');
            if (!METRIKA) return;
            C.stat(kind, {
                on: flag(K.stats, 'true'), date: new Date(),
                get: function (k, def) { return Lampa.Storage.get(k, def); },
                set: function (k, v) { Lampa.Storage.set(k, v); },
                send: function (path) {
                    var img = new Image();
                    // без cookies и Referer: оба свойства должны быть заданы до src
                    img.crossOrigin = 'anonymous';
                    img.referrerPolicy = 'no-referrer';
                    img.src = 'https://mc.yandex.ru/watch/' + METRIKA + '?page-url=' +
                        encodeURIComponent('https://easyscripter.github.io/fusion-tv/ping/' + path) + '&rnd=' + Date.now();
                }
            });
        } catch (e) { }
    }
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
    function favChannels() {
        var fav = arr(K.fav);
        return S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
    }
    // недавние: ключи в порядке просмотра, новые сверху
    function recentChannels() {
        var act = activePlaylistId();
        if (act !== 'all' && !recentOn(act)) return [];
        var by = {};
        S.channels.forEach(function (c) { by[key(c)] = c; });
        return arr(K.hist).map(function (k) { return by[k]; }).filter(function (c) { return c && recentOn(c.playlistId) && (recentAdultOn(c.playlistId) || !ADULT.test(c.group || '')); });
    }
    var homeListeners = [];
    function homeConfig() {
        var src = String(Lampa.Storage.get(K.homeSource, 'both'));
        if (src !== 'fav' && src !== 'recent') src = 'both';
        var pos = String(Lampa.Storage.get(K.homePos, 'top'));
        if (pos !== 'bottom') pos = 'top';
        return { enabled: flag(K.home, 'true'), source: src, position: pos, sportLive: flag(K.homeSport, 'true') };
    }
    function notifyHome() {
        var cfg = homeConfig();
        homeListeners.forEach(function (fn) { try { fn(cfg); } catch (e) { } });
    }
    function openPlugin() {
        Lampa.Activity.push({ url: '', title: NAME, component: 'iptv_lite', page: 1 });
    }
    function homeCardMenu(ch, list, onChanged) {
        var fav = isFav(ch);
        var items = [{ title: 'Смотреть', act: 'play' }, { title: fav ? 'Убрать из избранного' : 'В избранное', act: 'fav' }];
        if (ch.catchup) items.push({ title: 'Архив (' + archiveDaysFor(ch) + ' дн.)', act: 'arch' });
        items.push({ title: 'Открыть ' + NAME, act: 'open' });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        Lampa.Select.show({
            title: esc(ch.name), items: items, onBack: back,
            onSelect: function (a) {
                if (a.act === 'play') { back(); playLive(ch, list && list.length ? list : S.channels); }
                else if (a.act === 'arch') archiveMenu(ch, back, list && list.length ? list : S.channels);
                else if (a.act === 'open') { back(); openPlugin(); }
                else {
                    toggleFav(ch);
                    Lampa.Noty.show(fav ? 'Убрано из избранного' : 'Добавлено в избранное');
                    if (typeof onChanged === 'function') onChanged();
                    back();
                }
            }
        });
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
            r.onblocked = function () { rej(new Error('IndexedDB занята')); };
            r.onsuccess = function () {
                var db = r.result;
                try {
                    var t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
                    t.oncomplete = function () { var v = q && q.result; db.close(); res(v); };
                    // квота или сбой записи: без onabort промис висел бы вечно
                    t.onabort = t.onerror = function () { db.close(); rej(t.error || new Error('Транзакция отменена')); };
                } catch (e) { db.close(); rej(e); }
            };
        });
    }

    function loadEpgCache() {
        return kv('readonly', function (s) { return s.get('epg'); }).then(function (d) {
            if (d && d.map && typeof d.map === 'object') { S.epg = d.map; S.epgUpdated = +d.updated || 0; S.bounds = null; }
        }).catch(function () { });
    }

    // ---------- плейлист ----------
    // S.raw — все загруженные плейлисты, S.channels — то, что видит пользователь (активный плейлист и без категорий 18+, если так настроено)
    function activePlaylistId() {
        var id = String(Lampa.Storage.get(K.activePl, 'all') || 'all');
        if (id === 'all') return 'all';
        var ok = allPlaylists().some(function (p) { return p.enabled !== false && p.id === id; });
        return ok ? id : 'all';
    }
    function activePlaylistName() {
        var id = activePlaylistId();
        if (id === 'all') return 'Все плейлисты';
        var hit = allPlaylists().filter(function (p) { return p.id === id; })[0];
        return hit ? hit.name : 'Все плейлисты';
    }
    function setActivePlaylist(id) {
        Lampa.Storage.set(K.activePl, id || 'all');
        applyFilters();
        if (S.refresh) S.refresh();
    }
    function applyFilters() {
        var act = activePlaylistId();
        var base = S.raw || [];
        if (act !== 'all') base = base.filter(function (c) { return c.playlistId === act; });
        S.channels = base.filter(function (c) { return !hideAdult(c.playlistId) || !ADULT.test(c.group); });
    }

    // настройки применяются сразу, без перезагрузки Лампы: экран плагина (если открыт) перестраивается через S.refresh,
    // а если экрана нет, при следующем открытии всё загрузится заново
    var applyTimer = null, applyReload = false, loadSeq = 0;
    function applyOffscreen(rl) {
        S.dirty = true;
        if (rl) { loadSeq++; S.raw = []; S.channels = []; readyP = null; }
        else applyFilters();
    }
    function applySettings(reload) {
        applyReload = applyReload || !!reload;
        clearTimeout(applyTimer);
        if (!S.refresh) { var rl0 = applyReload; applyReload = false; return applyOffscreen(rl0); }
        applyTimer = setTimeout(function () {
            var rl = applyReload; applyReload = false;
            if (!S.refresh) return applyOffscreen(rl);
            S.dirty = false;
            if (!rl) { applyFilters(); return S.refresh(); }
            Lampa.Noty.show('Плейлист: загрузка...');
            loadPlaylist().then(function (p) { if (p && p.stale) return; Lampa.Noty.show('Плейлист обновлён: ' + S.channels.length + ' каналов'); S.refresh(); })
                .catch(function (e) { Lampa.Noty.show(esc(String(e && e.message || e))); });
        }, 300);
    }
    // ручное обновление: работает и при закрытом экране плагина, и при открытом (тогда экран перестраивается)
    var plBusy = false;
    function refreshPlaylist() {
        if (plBusy) { Lampa.Noty.show('Плейлист уже обновляется'); return Promise.resolve(); }
        plBusy = true;
        Lampa.Noty.show('Плейлист: загрузка...');
        return loadPlaylist().then(function (p) {
            if (p && p.stale) return;
            Lampa.Noty.show('Плейлист обновлён: ' + S.channels.length + ' каналов');
            if (S.refresh) S.refresh();
            // новая ссылка на EPG из плейлиста; если EPG ещё не грузили, подтягиваем
            if (!S.epgUpdated && epgUrl() && !S.busy) updateEpg();
        }).catch(function (e) { Lampa.Noty.show(esc(String(e && e.message || e))); })
            .then(function () { plBusy = false; });
    }
    function fetchPlaylistText(url, seq) {
        function req(u) {
            return new Promise(function (res, rej) {
                new Lampa.Reguest().native(u, res, function (e) { rej(e || {}); }, false, { dataType: 'text' });
            });
        }
        function fail(e) {
            throw new Error('Не удалось загрузить плейлист' + (e && e.status ? ' [' + e.status + ']' : ''));
        }
        return req(url).catch(function (e) {
            if (seq === loadSeq && (!e || !e.status) && /^http:\/\//i.test(url)) {
                var httpsUrl = url.replace(/^http:\/\//i, 'https://');
                log('playlist', 'retry https ' + httpsUrl);
                return req(httpsUrl).catch(fail);
            }
            fail(e);
        });
    }
    function loadPlaylist() {
        var pls = allPlaylists().filter(function (x) { return x.enabled !== false && x.url; });
        if (!pls.length) return Promise.reject(new Error('Ссылка на плейлист не задана'));
        var seq = ++loadSeq;
        S.plStatus = {};
        log('playlist', 'load count=' + pls.length + ' ' + pls.map(function (x) { return x.name + ':' + x.url; }).join(' | '));
        var tasks = pls.map(function (pl) {
            return fetchPlaylistText(pl.url, seq).then(function (txt) {
                var p = C.parseM3U(String(txt));
                if (!p.channels.length) throw new Error('В плейлисте нет каналов');
                p.channels.forEach(function (c) { c.playlistId = pl.id; c.playlistName = pl.name; });
                return { pl: pl, ok: true, parsed: p };
            }).catch(function (e) {
                return { pl: pl, ok: false, error: String(e && e.message || e) };
            });
        });
        return Promise.all(tasks).then(function (results) {
            if (seq !== loadSeq) return { channels: S.channels, epg: S.epgUrl, stale: true };
            var allCh = [], epg = '', firstErr = '', okCount = 0;
            results.forEach(function (r) {
                if (r.ok) {
                    okCount++;
                    S.plStatus[r.pl.id] = { ok: true, count: r.parsed.channels.length, error: '', epg: r.pl.epg || r.parsed.epg || '' };
                    allCh = allCh.concat(r.parsed.channels);
                    if (!epg && (r.pl.epg || r.parsed.epg)) epg = r.pl.epg || r.parsed.epg;
                } else {
                    S.plStatus[r.pl.id] = { ok: false, count: 0, error: r.error, epg: r.pl.epg || '' };
                    if (!firstErr) firstErr = r.error;
                    log('playlist', 'err [' + r.pl.name + '] ' + r.error);
                }
            });
            if (!okCount) throw new Error(firstErr || 'Не удалось загрузить плейлист');
            S.raw = allCh; applyFilters();
            S.epgUrl = epg; S.plUpdated = Date.now(); S.plError = okCount < results.length ? ('Ошибок: ' + (results.length - okCount)) : '';
            var types = Object.create(null), archCnt = 0;
            allCh.forEach(function (c) { if (c.catchup) { archCnt++; types[c.catchup.type] = (types[c.catchup.type] || 0) + 1; } });
            var ts = Object.keys(types).map(function (k) { return k + ':' + types[k]; }).join(', ');
            log('playlist', 'ok pl=' + okCount + '/' + results.length + ' ch=' + allCh.length + ' arch=' + archCnt + (ts ? ' (' + ts + ')' : '') + (epg ? ' epg=' + epg : ''));
            return { channels: allCh, epg: epg, partial: okCount < results.length };
        }).catch(function (e) { var msg = String(e && e.message || e); if (seq === loadSeq) S.plError = msg; sendStat('pl_err', errCode(msg)); log('playlist', 'err ' + msg); throw e; });
    }
    var DEMO_PLAYLIST_URL = 'https://easyscripter.github.io/fusion-tv/demo.m3u';
    var DEMO_PLAYLIST_NAME = 'FusionTV — Бесплатный тест';

    function addDemoPlaylist() {
        var existing = allPlaylists().filter(function (p) { return p.url === DEMO_PLAYLIST_URL; })[0];
        if (existing) {
            if (existing.enabled === false) {
                var lst = extraPlaylists().map(function (p) {
                    if (String(p.url || '').trim() === DEMO_PLAYLIST_URL) p.enabled = true;
                    return p;
                });
                saveExtraPlaylists(lst);
                Lampa.Noty.show('Тестовый плейлист снова включён');
                return { id: existing.id, changed: true };
            }
            Lampa.Noty.show('Тестовый плейлист уже добавлен');
            return { id: existing.id, changed: false };
        }
        var mainUrl = String(Lampa.Storage.get(K.url, '') || '').trim();
        if (!mainUrl) {
            Lampa.Storage.set(K.url, DEMO_PLAYLIST_URL);
            setPlOpt('main', 'name', DEMO_PLAYLIST_NAME);
            return { id: 'main', changed: true };
        }
        var list = extraPlaylists();
        var id = 'pl_' + Date.now();
        list.push({ id: id, name: DEMO_PLAYLIST_NAME, url: DEMO_PLAYLIST_URL, epg: '', enabled: true });
        saveExtraPlaylists(list);
        return { id: id, changed: true };
    }

    function extraPlaylists() {
        return arr(K.playlists).filter(function (x) { return x && typeof x === 'object' && String(x.url || '').trim(); });
    }
    function saveExtraPlaylists(list) {
        Lampa.Storage.set(K.playlists, list);
    }
    function allPlaylists() {
        var out = [];
        var mainUrl = String(Lampa.Storage.get(K.url, '') || '').trim();
        if (mainUrl) out.push({ id: 'main', name: String(plOpt('main', 'name', 'Основной') || 'Основной').trim(), url: mainUrl, epg: String(Lampa.Storage.get(K.epg, '') || '').trim(), enabled: true, primary: true });
        extraPlaylists().forEach(function (p, i) {
            out.push({
                id: p.id || ('pl_' + (i + 1)),
                name: String(p.name || ('Плейлист ' + (i + 2))).trim(),
                url: String(p.url || '').trim(),
                epg: String(p.epg || '').trim(),
                enabled: p.enabled !== false,
                primary: false
            });
        });
        return out;
    }

    // ---------- EPG ----------
    function epgUrl() {
        var act = activePlaylistId();
        if (act !== 'all') {
            var st = S.plStatus && S.plStatus[act];
            if (st && st.epg) return st.epg;
            var hit = allPlaylists().filter(function (p) { return p.id === act; })[0];
            if (hit && hit.epg) return hit.epg;
        }
        return Lampa.Storage.get(K.epg, '') || S.epgUrl;
    }

    function updateEpg() {
        var url = epgUrl();
        if (S.busy) return Lampa.Noty.show('EPG уже обновляется');
        if (!url) return Lampa.Noty.show('Нет ссылки на EPG');
        if (typeof window.fetch !== 'function') return Lampa.Noty.show('EPG: браузер не поддерживает fetch');
        S.busy = true; S.epgError = '';
        Lampa.Storage.set(K.epgRun, Date.now());
        // избранное и недавние: весь архив; остальные: сутки назад и двое суток вперёд (после суточного автообновления остаётся запас).
        // Словари без прототипа: id канала вроде «constructor» или «__proto__» иначе ломает разбор.
        var keep = Object.create(null), favs = Object.create(null), known = Object.create(null);
        arr(K.fav).concat(arr(K.hist)).forEach(function (k) { favs[k] = 1; });
        (S.raw || S.channels).forEach(function (c) { if (c.id) known[c.id] = 1; });
        S.channels.forEach(function (c) { if (favs[key(c)]) keep[c.id || key(c)] = Math.max(archiveDaysFor(c), 1); });
        Object.keys(favs).forEach(function (k) { if (!keep[k]) keep[k] = 1; });
        var t = now(), map = Object.create(null), shown = 0, MAXCH = 700;
        var haveKnown = Object.keys(known).length > 0, epgStart = Date.now();
        log('epg', 'load ' + url);
        Lampa.Noty.show('EPG: загрузка...');
        C.loadEpg(url, {
            fetch: window.fetch.bind(window),
            // самый дешёвый отсев первым: каналов, которых нет в плейлисте, EPG не хранит вовсе (их в XMLTV бывает в разы больше)
            channel: function (id) { return keep[id] || !haveKnown || known[id]; },
            accept: function (id, s, e) { return keep[id] ? (e >= t - keep[id] * DAY && s <= t + 2 * DAY) : (e >= t - DAY && s <= t + 2 * DAY); },
            onBatch: function (b) {
                b.forEach(function (p) {
                    var a = map[p.ch] || (map[p.ch] = []);
                    if (a.length >= MAXCH && !keep[p.ch]) return; // у избранного лимита нет: иначе длинный архив вытеснил бы эфир
                    // описание нужно только для ещё не прошедших передач, и только ближайших 12 часов у обычных каналов
                    var d = p.end <= t || (!keep[p.ch] && p.start > t + 12 * 3600) ? '' : p.desc;
                    a.push([p.start, p.end, p.title, d]);
                });
            },
            onProgress: function (n) { var m = Math.floor(n / 52428800); if (m > shown) { shown = m; Lampa.Noty.show('EPG: обработано ' + (m * 50) + ' МБ'); } }
        }).then(function () {
            if (!Object.keys(map).length) throw new Error('в файле нет подходящих передач (проверьте ссылку и id каналов)');
            var plain = {};
            Object.keys(map).forEach(function (k) {
                var a = map[k].sort(function (x, y) { return x[0] - y[0]; }), o = [];
                // дубли (несколько источников в одном файле) убираем: одинаковое начало = одна передача
                a.forEach(function (p) { if (!o.length || o[o.length - 1][0] !== p[0]) o.push(p); });
                plain[k] = o;
            });
            map = plain;
            S.epg = map; S.epgUpdated = Date.now(); S.bounds = null;
            log('epg', 'ok ch=' + Object.keys(map).length + ' ' + ((Date.now() - epgStart) / 1000).toFixed(1) + 's');
            sendStat('epg_ok', '');
            Lampa.Noty.show('EPG обновлён');
            // ошибка перерисовки экрана не должна мешать сохранению и показываться как ошибка загрузки
            try { if (S.onEpg) S.onEpg(); } catch (e) { }
            // без IndexedDB EPG просто живёт до закрытия Лампы
            return kv('readwrite', function (s) { return s.put({ updated: S.epgUpdated, map: map }, 'epg'); }).catch(function () { });
        }).catch(function (e) {
            map = null;
            S.epgError = String(e && e.message || e).replace(/^EPG:\s*/, '');
            sendStat('epg_err', errCode(S.epgError));
            log('epg', 'err ' + S.epgError);
            Lampa.Noty.show('EPG: ' + esc(S.epgError));
        }).then(function () { S.busy = false; Lampa.Storage.set(K.epgRun, 0); });
    }

    // реальные границы загруженного EPG: дальше них таймлайн листать незачем, там пусто
    function epgBounds() {
        if (S.bounds) return S.bounds;
        var lo = Infinity, hi = 0;
        Object.keys(S.epg).forEach(function (k) { var a = S.epg[k]; if (a.length) { lo = Math.min(lo, a[0][0]); hi = Math.max(hi, a[a.length - 1][1]); } });
        return (S.bounds = lo === Infinity ? { lo: now() - DAY, hi: now() + DAY } : { lo: lo, hi: hi });
    }

    // прошедшие передачи в пределах срока архива канала (из плейлиста или заданного пользователем)
    function pastPrograms(ch) {
        var t = now(), days = archiveDaysFor(ch);
        return (S.epg[ch.id] || []).filter(function (p) { return p[1] <= t && p[0] >= t - days * DAY; });
    }

    // ---------- воспроизведение ----------
    function remember(ch) {
        if (!recentOn(ch.playlistId) || (!recentAdultOn(ch.playlistId) && ADULT.test(ch.group || ''))) return;
        var h = arr(K.hist).filter(function (k) { return k !== key(ch); });
        h.unshift(key(ch));
        Lampa.Storage.set(K.hist, h.slice(0, 30));
    }

    // list — каналы текущей категории: по ним переключают каналы стрелки вверх/вниз, PgUp/PgDn и цифры
    function playLive(ch, list, arch) {
        sendStat('play', arch ? 'archive' : 'live');
        IptvPlayer.open(ch, list, {
            progs: function (c) { return S.epg[c.id] || []; },
            now: now, hm: hm, dayLabel: dayLabel, archiveDays: archiveDaysFor, catchupUrl: C.catchupUrl, onPlay: remember, isFav: isFav, toggleFav: toggleFav, log: log,
            favChannels: favChannels,
            recentChannels: recentChannels,
            // для 2-го экрана отдаём каналы из всех включённых плейлистов, чтобы удобно было брать разные источники
            allChannels: function () {
                var base = S.raw && S.raw.length ? S.raw : S.channels;
                return base.filter(function (c) { return !hideAdult(c.playlistId) || !ADULT.test(c.group); });
            },
            getStore: function (k, def) { return Lampa.Storage.get(k, def); },
            setStore: function (k, v) { Lampa.Storage.set(k, v); },
            newYear: isNewYearOn,
            // категории для гида: все, избранное и группы плейлиста в порядке плейлиста
            groups: function () {
                var fav = arr(K.fav), by = {}, ord = {}, names = [];
                var out = [{ name: 'Все каналы', list: S.channels }];
                var fv = S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
                if (fv.length) out.push({ name: 'Избранное', list: fv });
                S.channels.forEach(function (c) { if (!by[c.group]) { by[c.group] = []; ord[c.group] = c.groupOrder; names.push(c.group); } by[c.group].push(c); });
                names.sort(function (a, b) { return ord[a] - ord[b]; }).forEach(function (g) { out.push({ name: g, list: by[g] }); });
                return out;
            }
        }, arch);
    }

    function playArchive(ch, list, i, chList) {
        if (!list || !list[i]) return;
        playLive(ch, chList && chList.length ? chList : S.channels, list[i]);
    }

    // архив до 30 дней: сначала выбор дня, затем передачи этого дня, чтобы в списке не было сотен пунктов
    function archiveMenu(ch, back, chList) {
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
                onSelect: function (a) { back(); playArchive(ch, list, list.indexOf(a.p), chList); },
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

    function qrFlow(done, targetPl) {
        if (!SENDER || !(window.crypto && window.crypto.getRandomValues)) { Lampa.Noty.show('QR-ввод недоступен на этом устройстве'); return done(); }
        var topic = 'lampa-iptv-' + rnd(20);
        var link = SENDER + '#' + topic;
        var box = $('<div style="text-align:center"></div>');
        box.append(qrBox(link));
        box.append('<div style="margin-top:1em">' + (targetPl ? 'Отправьте ссылку и/или EPG для «' + esc(targetPl.name || 'Плейлист') + '»' : 'Наведите камеру телефона и отправьте ссылки') + '</div>');
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var stop = false, timer, until = Date.now() + 10 * 60 * 1000;

        function close(next) { stop = true; clearTimeout(timer); Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); if (next) next(); else done(); }
        function poll() {
            if (stop) return;
            if (Date.now() > until) return close();
            fetch(NTFY + encodeURIComponent(topic)).then(function (r) { return r.text(); }).then(function (t) {
                var got = null;
                t.split('\n').forEach(function (l) {
                    if (!l) return;
                    try { var m = JSON.parse(l); if (m.event === 'message') got = JSON.parse(m.message); } catch (e) { }
                });
                if (got) {
                    var pl = safeUrl(got.playlist), ep = safeUrl(got.epg);
                    if (targetPl && !targetPl.primary) {
                        var list = extraPlaylists();
                        for (var i = 0; i < list.length; i++) {
                            if ((list[i].id || ('pl_' + (i + 1))) === targetPl.id) {
                                if (pl) list[i].url = pl;
                                if (ep) list[i].epg = ep;
                                saveExtraPlaylists(list);
                                break;
                            }
                        }
                    } else {
                        if (pl) Lampa.Storage.set(K.url, pl);
                        if (ep) Lampa.Storage.set(K.epg, ep);
                    }
                    Lampa.Noty.show(pl || ep ? 'Ссылки получены' : 'Ссылки не приняты: нужен адрес http(s)');
                    return close(function () { done(!!(pl || ep)); });
                }
                timer = setTimeout(poll, 3000);
            }).catch(function () { timer = setTimeout(poll, 5000); });
        }
        Lampa.Modal.open({ title: targetPl ? 'QR: ' + esc(targetPl.name || 'Плейлист') : 'Ссылки с телефона', html: box, size: 'small', onBack: function () { close(); } });
        poll();
    }

    function openExternal(link) {
        var pf = Lampa.Platform;
        // в приложении под Android window.open не уводит из WebView
        if (pf && pf.is && pf.is('android') && Lampa.Android && Lampa.Android.openBrowser) Lampa.Android.openBrowser(link);
        else window.open(link, '_blank', 'noopener,noreferrer');
    }
    function qrBox(link) {
        var q = QR(0, 'M'); q.addData(link); q.make();
        // ширина от высоты экрана: иначе Лампа растягивает SVG на всё окно и верх кода уезжает за край
        return $('<div style="display:inline-block;width:32vh;background:#fff;padding:12px;border-radius:8px"></div>')
            .html(q.createSvgTag({ margin: 0, scalable: true }).replace('<svg', '<svg style="display:block;height:auto"'));
    }

    // на ТВ ссылку открыть нечем, поэтому там только QR; на телефоне и компьютере есть ещё кнопка
    function showTelegram() {
        var link = 'https://t.me/' + TG;
        var box = $('<div style="text-align:center"></div>');
        box.append(qrBox(link));
        box.append('<div style="margin-top:1em">Вопросы и новости о плагине. Наведите камеру телефона или найдите в Telegram</div>');
        box.append($('<div style="margin-top:.5em;font-size:1.3em;font-weight:bold"></div>').text('@' + TG));
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var params = { title: 'Мы в Telegram', html: box, size: 'small', onBack: function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); } };
        var pf = Lampa.Platform;
        // кнопка вне прокрутки: иначе фокус на ней увозит верх QR-кода за край окна
        params.buttons_position = 'outside';
        if (!(pf && pf.tv && pf.tv())) params.buttons = [{
            name: 'Открыть Telegram',
            onSelect: function () { openExternal(link); }
        }];
        Lampa.Modal.open(params);
    }

    // ---------- первый запуск и «Что нового» ----------
    var WELCOME = [
        ['1. Добавьте плейлист', 'Нужна ссылка M3U или M3U8 от вашего провайдера. Удобнее всего отправить её с телефона по QR-коду'],
        ['2. Смотрите', 'Слева категории, справа телегид. Прошедшие передачи открываются из архива, если он есть у канала'],
        ['3. Спорт-центр', 'Отдельный пункт бокового меню: матчи, таблицы и где смотреть'],
        ['Настройки', 'Настройки → FusionTV. Вопросы и новости: Telegram @' + TG]
    ];

    function infoModal(title, rows, buttons) {
        var box = $('<div class="iptvl-modal-body"></div>');
        rows.forEach(function (row) {
            // selector: чтобы длинный текст листался пультом
            box.append($('<div class="iptvl-diag selector"></div>').append($('<b></b>').text(row[0]), $('<div></div>').text(row[1])));
        });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var close = function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); };
        var params = { title: title, html: box, size: 'medium', buttons_position: 'outside', onBack: close };
        if (buttons) params.buttons = buttons.map(function (b) { return { name: b[0], onSelect: function () { close(); if (b[1]) b[1](); } }; });
        Lampa.Modal.open(params);
    }

    function showChangelog() {
        var rows = CHANGELOG.map(function (v) { return ['Версия ' + v[0], '• ' + v[1].join('\n• ')]; });
        infoModal('Что нового в ' + NAME, rows, [['Понятно']]);
    }

    // новому пользователю (нет плейлиста) — первые шаги, обновившемуся — список изменений; каждое один раз
    function showIntro(reload) {
        var seen = String(Lampa.Storage.get(K.seen, ''));
        // 'v' нужен: Storage превращает «0.10» в число 0.1
        if (seen === 'v' + VERSION) return;
        Lampa.Storage.set(K.seen, 'v' + VERSION);
        if (seen || Lampa.Storage.get(K.url, '')) return showChangelog();
        // после отмены ссылки нет: перезагрузка только снова покажет ту же ошибку
        var reloadIfUrl = function () { if (Lampa.Storage.get(K.url, '')) reload(); };
        infoModal('Добро пожаловать в ' + NAME, WELCOME, [
            ['Загрузить по QR', function () { qrFlow(reloadIfUrl); }],
            ['Ввести ссылку', function () { editUrl(K.url, 'Ссылка на плейлист', reloadIfUrl); }],
            ['Позже']
        ]);
    }

    // ---------- экран: слева категории, справа телегид-таймлайн ----------
    // окно телегида шириной SPAN листается по границам передач
    var SPAN = 4 * 3600, STEP = SPAN, ROWS = 24;
    var CSS = '.iptvl{display:flex;padding:0 1.5em;box-sizing:border-box}' +
        '.iptvl__menu{width:14em;flex-shrink:0;position:relative}' +
        '.iptvl__list{flex:1;min-width:0;padding-left:1em;display:flex;flex-direction:column}.iptvl__scr{flex:1;min-height:0;position:relative;overflow:hidden}' +
        // у .scroll высота по содержимому, поэтому он не знал, где край, и не прокручивался
        '.iptvl__menu .scroll,.iptvl__scr .scroll{height:100%}' +
        '.iptvl__menu .scroll__content,.iptvl__scr .scroll__content{height:100%;max-height:100%;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
        '.iptvl__menu .scroll__body,.iptvl__scr .scroll__body{padding-bottom:4.5em;box-sizing:border-box}' +
        '.iptvl-cat{padding:.7em 1em;border-radius:.4em;font-size:1.1em;display:flex;justify-content:space-between}' +
        '.iptvl-cat.active{background:rgba(255,255,255,.12)}.iptvl-cat.focus{background:#fff;color:#000}.iptvl-cat span{opacity:.5;margin-left:.5em}' +
        '.iptvl-cat--pl{background:rgba(59,130,246,.22);border:1px solid rgba(96,165,250,.35);margin-bottom:.45em;font-weight:600}' +
        '.iptvl-cat--pl.focus{background:#fff;color:#000;border-color:#fff}' +
        '.iptvl-pls{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2.5em 2em;box-sizing:border-box;width:100%;height:100%;overflow-y:auto}' +
        '.iptvl-pls__ico{width:3.8em;height:3.8em;opacity:.92;margin-bottom:.8em}' +
        '.iptvl-pls__ico svg{width:100%;height:100%}' +
        '.iptvl-pls__title{font-size:2em;font-weight:600;margin-bottom:.4em;text-align:center}' +
        '.iptvl-pls__desc{max-width:34em;text-align:center;opacity:.75;line-height:1.45;margin-bottom:1.8em;font-size:1.05em}' +
        '.iptvl-pls__desc span{display:inline-block;padding:.1em .45em;border-radius:.3em;background:rgba(255,255,255,.12);color:#fff}' +
        '.iptvl-pls__list{width:100%;max-width:44em;display:flex;flex-direction:column;gap:.7em;box-sizing:border-box}' +
        '.iptvl-pls__item{display:flex;align-items:center;justify-content:space-between;width:100%;padding:1.15em 1.5em;border-radius:.7em;background:rgba(255,255,255,.08);cursor:pointer;box-sizing:border-box;font-size:1.05em}' +
        '.iptvl-pls__item.focus{background:#fff;color:#000}' +
        '.iptvl-pls__name{font-size:1.05em;font-weight:600}' +
        '.iptvl-pls__meta{font-size:.88em;opacity:.65;margin-left:1em;white-space:nowrap}' +
        '.iptvl-pls__add{width:100%;max-width:44em;margin-top:.7em;padding:1.15em 1.5em;border-radius:.7em;background:rgba(255,255,255,.14);text-align:center;font-size:1.05em;font-weight:500;cursor:pointer;box-sizing:border-box}' +
        '.iptvl-pls__add.focus{background:#fff;color:#000}' +
        '.iptvl-pls__hint{margin-top:1em;font-size:.88em;opacity:.5;text-align:center}' +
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
        '.iptvl-empty{padding:2em;opacity:.7;line-height:1.5}' +
        '.iptvl-diag{padding:.5em .7em;border-radius:.4em;line-height:1.4;white-space:pre-line}.iptvl-diag.focus{background:#fff;color:#000}' +
        '.iptvl-modal-body{padding-bottom:4.5em;box-sizing:border-box}' +
        '.iptvl-ny{position:relative}' +
        '.iptvl-ny .iptvl-cat.active{background:rgba(251,191,36,.2);box-shadow:inset 3px 0 0 #fbbf24}' +
        '.iptvl-ny-badge{margin:.3em 0 .6em;padding:.45em .8em;border-radius:.4em;background:linear-gradient(90deg,rgba(220,38,38,.35),rgba(251,191,36,.25));border:1px solid rgba(251,191,36,.35);font-size:.9em;text-align:center;color:#fef3c7}' +
        '.iptvl-ny-garland{position:absolute;left:1.5em;right:1.5em;top:0;height:6px;display:flex;justify-content:space-around;pointer-events:none;z-index:4}' +
        '.iptvl-ny-garland i{width:6px;height:6px;border-radius:50%;display:block;animation:iptvlNyTwinkle 2.4s infinite alternate}' +
        '.iptvl-ny-garland i:nth-child(4n+1){background:#ef4444;box-shadow:0 0 6px #ef4444}' +
        '.iptvl-ny-garland i:nth-child(4n+2){background:#fbbf24;box-shadow:0 0 6px #fbbf24;animation-delay:.6s}' +
        '.iptvl-ny-garland i:nth-child(4n+3){background:#22c55e;box-shadow:0 0 6px #22c55e;animation-delay:1.2s}' +
        '.iptvl-ny-garland i:nth-child(4n+4){background:#38bdf8;box-shadow:0 0 6px #38bdf8;animation-delay:1.8s}' +
        '.iptvl-ny-snow{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:3}' +
        '.iptvl-ny-snow span{position:absolute;top:-12px;width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.55);animation:iptvlNyFall linear infinite}' +
        '@keyframes iptvlNyTwinkle{from{opacity:.45}to{opacity:1}}' +
        '@keyframes iptvlNyFall{0%{transform:translateY(0) translateX(0);opacity:0}15%{opacity:.55}85%{opacity:.4}100%{transform:translateY(82vh) translateX(22px);opacity:0}}' +
        '@media (prefers-reduced-motion:reduce){.iptvl-ny-garland i,.iptvl-ny-snow span{animation:none!important}.iptvl-ny-snow{display:none}}';

    // прокрутка не работала без явной высоты: считаем её от верха блока до низа экрана;
    // offsetTop не зависит от transform, кэшируем последнюю высоту и троттлим resize
    function bindFit(node) {
        var fitTimer = null, orientTimer = null, fitTimers = [], lastH = 0;
        function navBarHeight(vh) {
            var nav = document.querySelector('.navigation-bar');
            if (!nav || !nav.getBoundingClientRect) return 0;
            var cs = window.getComputedStyle ? window.getComputedStyle(nav) : null;
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0)) return 0;
            var r = nav.getBoundingClientRect();
            // вычитаем только видимую горизонтальную нижнюю панель (на iPad в альбомном режиме она вертикальная или скрыта)
            if (r.height > 0 && r.width > r.height && r.height < vh * 0.35 && r.top >= vh * 0.5 && r.top < vh) {
                return Math.max(0, Math.min(r.height, vh - r.top));
            }
            return 0;
        }
        function fit() {
            if (!node || !document.body || !document.body.contains(node)) return;
            var top = 0, e = node;
            while (e) { top += e.offsetTop || 0; e = e.offsetParent; }
            var vv = window.visualViewport;
            var vh = (vv && vv.height && (!vv.scale || Math.abs(vv.scale - 1) < 0.05)) ? vv.height : window.innerHeight;
            var navH = navBarHeight(vh);
            var h = Math.max(200, Math.floor(vh - top - navH - 8));
            if (h !== lastH) { lastH = h; node.style.height = h + 'px'; }
        }
        function scheduleFit() {
            clearTimeout(fitTimer);
            fitTimer = setTimeout(function () { fitTimer = null; fit(); }, 80);
        }
        function onOrient() {
            scheduleFit();
            clearTimeout(orientTimer);
            // на iPadOS Safari размеры после поворота стабилизируются с задержкой
            orientTimer = setTimeout(function () { orientTimer = null; fit(); }, 350);
        }
        $(window).on('resize', scheduleFit).on('orientationchange', onOrient);
        if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', scheduleFit);
        [300, 1000, 2500].forEach(function (ms) { fitTimers.push(setTimeout(fit, ms)); });
        return {
            fit: fit,
            destroy: function () {
                clearTimeout(fitTimer);
                clearTimeout(orientTimer);
                fitTimers.forEach(clearTimeout);
                $(window).off('resize', scheduleFit).off('orientationchange', onOrient);
                if (window.visualViewport && window.visualViewport.removeEventListener) window.visualViewport.removeEventListener('resize', scheduleFit);
            }
        };
    }

    function decorateNewYear(html) {
        html.find('.iptvl-ny-garland,.iptvl-ny-snow').remove();
        html.toggleClass('iptvl-ny', isNewYearOn());
        if (!isNewYearOn()) return;
        var gar = $('<div class="iptvl-ny-garland"></div>');
        for (var i = 0; i < 16; i++) gar.append('<i></i>');
        html.prepend(gar);
        var snow = $('<div class="iptvl-ny-snow"></div>');
        for (var j = 0; j < 12; j++) {
            var left = ((j * 8.3 + 3) % 97).toFixed(1);
            var dur = (8 + (j % 5) * 2.2).toFixed(1);
            var delay = (-(j * 1.1)).toFixed(1);
            var sz = 3 + (j % 3) * 1.5;
            snow.append($('<span></span>').css({ left: left + '%', width: sz + 'px', height: sz + 'px', animationDuration: dur + 's', animationDelay: delay + 's' }));
        }
        html.append(snow);
    }

    function Comp() {
        var html = $('<div class="iptvl"><div class="iptvl-pls"></div><div class="iptvl__menu"></div><div class="iptvl__list"><div class="iptvl-head"></div><div class="iptvl__scr"></div></div></div>');
        decorateNewYear(html);
        var plsBox = html.find('.iptvl-pls');
        var menuWrap = html.find('.iptvl__menu');
        var listBox = html.find('.iptvl__list');
        var menuScroll = new Lampa.Scroll({ mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        var mode = 'playlists', lastPlEl = null, zone = 'iptv_pls';
        var lastMenu, lastCard, cat = 'fav', chans = [], shown = 0, grid, inited = false, wsAbs = null, moved = false, refRow = null, menuEls = {}, query = '', tls = [], self = this;

        function setMode(next) {
            mode = next;
            if (next === 'playlists') {
                plsBox.show();
                menuWrap.hide();
                listBox.hide();
            } else {
                plsBox.hide();
                menuWrap.show();
                listBox.show();
            }
        }
        function showPlaylistsScreen(focusCtrl) {
            setMode('playlists');
            renderPlaylistsScreen();
            if (focusCtrl !== false) Lampa.Controller.toggle('iptv_pls');
        }
        function openSelectedPlaylist(pl) {
            setActivePlaylist(pl.id);
            setMode('guide');
            var saved = Lampa.Storage.get(K.cat, 'fav');
            cat = (saved === 'fav' && !favChannels().length) || (saved === 'recent' && !recentOn(pl.id)) || (saved.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === saved; })) ? 'all' : saved;
            buildMenu();
            showCat(cat, false);
            Lampa.Controller.toggle('iptv_menu');
        }
        function renderPlaylistsScreen() {
            var pls = allPlaylists();
            plsBox.empty();
            var ico = $('<div class="iptvl-pls__ico"></div>').html(ICON_COLOR);
            var title = $('<div class="iptvl-pls__title">Выберите плейлист</div>');
            var desc = $('<div class="iptvl-pls__desc"></div>');
            if (!pls.length) {
                desc.html('Для того чтобы добавить свой плейлист, нажмите кнопку ниже и укажите ссылку <span>M3U / M3U8</span> или отправьте её по QR-коду.');
            } else {
                desc.text('Нажмите OK, чтобы открыть телегид выбранного плейлиста. Удерживайте OK для настроек плейлиста.');
            }
            plsBox.append(ico, title, desc);
            if (pls.length) {
                var listEl = $('<div class="iptvl-pls__list"></div>');
                pls.forEach(function (pl) {
                    var st = S.plStatus && S.plStatus[pl.id];
                    var meta = pl.enabled === false ? 'Выключен' : st ? (st.ok ? st.count + ' кан.' : 'Ошибка загрузки') : '';
                    var item = $('<div class="iptvl-pls__item selector"><div class="iptvl-pls__name"></div><div class="iptvl-pls__meta"></div></div>');
                    item.find('.iptvl-pls__name').text(pl.name || 'Плейлист');
                    item.find('.iptvl-pls__meta').text(meta);
                    item.on('hover:focus', function () { lastPlEl = item[0]; });
                    item.on('hover:enter', function () {
                        if (pl.enabled === false) {
                            Lampa.Noty.show('Плейлист выключен. Удерживайте OK, чтобы включить');
                            return;
                        }
                        if (!S.raw || !S.raw.length) {
                            self.activity.loader(true);
                            loadPlaylist().then(function () {
                                self.activity.loader(false);
                                openSelectedPlaylist(pl);
                            }).catch(function (e) {
                                self.activity.loader(false);
                                renderPlaylistsScreen();
                                Lampa.Noty.show(esc(String(e && e.message || e || 'Не удалось загрузить плейлист')));
                            });
                        } else {
                            openSelectedPlaylist(pl);
                        }
                    });
                    item.on('hover:long', function () {
                        openPlaylistSettingsMenu(pl, function () {
                            renderPlaylistsScreen();
                            Lampa.Controller.toggle('iptv_pls');
                        });
                    });
                    item.on('contextmenu', function (e) {
                        e.preventDefault();
                        openPlaylistSettingsMenu(pl, function () {
                            renderPlaylistsScreen();
                            Lampa.Controller.toggle('iptv_pls');
                        });
                    });
                    listEl.append(item);
                });
                plsBox.append(listEl);
            }
            var addBtn = $('<div class="iptvl-pls__add selector">Добавить новый плейлист</div>');
            addBtn.on('hover:focus', function () { lastPlEl = addBtn[0]; });
            addBtn.on('hover:enter', function () {
                Lampa.Select.show({
                    title: 'Добавить новый плейлист',
                    items: [
                        { title: 'Бесплатный тестовый плейлист FusionTV', act: 'demo' },
                        { title: 'Ввести ссылку M3U/M3U8', act: 'url' },
                        { title: 'Отправить с телефона (QR-код)', act: 'qr' }
                    ],
                    onBack: function () { Lampa.Controller.toggle('iptv_pls'); },
                    onSelect: function (a) {
                        if (a.act === 'demo') {
                            var demoRes = addDemoPlaylist();
                            if (demoRes.changed) { sendStat('playlist_add', 'demo'); self.load(); }
                            else Lampa.Controller.toggle('iptv_pls');
                        } else if (a.act === 'qr') {
                            qrFlow(function (got) {
                                if (got) {
                                    sendStat('playlist_add', 'qr');
                                    self.load();
                                } else {
                                    renderPlaylistsScreen();
                                    Lampa.Controller.toggle('iptv_pls');
                                }
                            });
                        } else {
                            setTimeout(function () {
                                Lampa.Input.edit({ title: 'Ссылка на плейлист M3U/M3U8', free: true, nosave: true, value: '' }, function (u) {
                                    var url = String(u || '').trim();
                                    if (!url) { renderPlaylistsScreen(); return Lampa.Controller.toggle('iptv_pls'); }
                                    setTimeout(function () {
                                        var mainUrl = String(Lampa.Storage.get(K.url, '') || '').trim();
                                        if (!mainUrl) {
                                            Lampa.Storage.set(K.url, url);
                                            sendStat('playlist_add', 'url');
                                            self.load();
                                            return;
                                        }
                                        var list = extraPlaylists();
                                        Lampa.Input.edit({ title: 'Название плейлиста', free: true, nosave: true, value: 'Плейлист ' + (list.length + 2) }, function (nm) {
                                            var id = 'pl_' + Date.now();
                                            list.push({ id: id, name: String(nm || '').trim() || ('Плейлист ' + (list.length + 2)), url: url, epg: '', enabled: true });
                                            saveExtraPlaylists(list);
                                            sendStat('playlist_add', 'url');
                                            self.load();
                                        });
                                    }, 0);
                                });
                            }, 0);
                        }
                    }
                });
            });
            plsBox.append(addBtn);
            if (pls.length) {
                plsBox.append('<div class="iptvl-pls__hint">Долгое нажатие OK на плейлисте — настройки</div>');
            }
        }
        function openPlaylistSettingsMenu(pl, done) {
            var list = extraPlaylists();
            var isMain = !!pl.primary;
            var extraIdx = -1;
            if (!isMain) {
                for (var i = 0; i < list.length; i++) if ((list[i].id || ('pl_' + (i + 1))) === pl.id) { extraIdx = i; break; }
            }
            var every = everyHours(pl.id);
            var isAuto = autoOn(pl.id);
            var archVal = String(plOpt(pl.id, 'arch', Lampa.Storage.get(K.arch, 'auto')));
            var archLabels = { 'auto': 'Из плейлиста', '1': '1 день', '3': '3 дня', '7': '7 дней', '14': '14 дней', '30': '30 дней' };
            var isAdultHidden = hideAdult(pl.id);
            var isRec = recentOn(pl.id);
            var isRecAdult = recentAdultOn(pl.id);
            var items = [
                { title: 'Синхронизация', separator: true },
                { title: 'Обновить сейчас', subtitle: 'Перезагрузить плейлист и сбросить кеш', act: 'cache' },
                { title: 'Обновить EPG сейчас', subtitle: S.epgUpdated ? 'Обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) : 'Загрузить телепрограмму', act: 'epg_now' },
                { title: 'Автообновление EPG', subtitle: isAuto ? 'Включено (каждые ' + every + ' ч.)' : 'Выключено', act: 'auto' },
                { title: 'Периодичность', subtitle: 'Каждые ' + every + ' ч.', act: 'every' },
                { title: 'Источники', separator: true },
                { title: 'Изменить ссылку', subtitle: 'Адрес плейлиста M3U / M3U8', act: 'url' },
                { title: 'Ссылка на EPG', subtitle: pl.epg ? esc(pl.epg) : 'Из плейлиста', act: 'epg' },
                { title: 'Отправить через QR-код', subtitle: 'Ссылка и EPG с телефона', act: 'qr' },
                { title: 'Архив', separator: true },
                { title: 'Срок архива', subtitle: archLabels[archVal] || 'Из плейлиста', act: 'arch' },
                { title: 'Каналы и вид', separator: true },
                { title: 'Скрыть категории 18+', subtitle: isAdultHidden ? 'Включено' : 'Выключено', act: 'adult' },
                { title: 'Недавнее', subtitle: isRec ? 'Включено' : 'Выключено', act: 'recent' },
                { title: 'Каналы 18+ в недавнем', subtitle: isRecAdult ? 'Включено' : 'Выключено', act: 'recentAdult' },
                { title: 'Плейлист', separator: true },
                { title: 'Изменить название', act: 'name' }
            ];
            if (!isMain) items.push({ title: pl.enabled !== false ? 'Выключить' : 'Включить', subtitle: 'Скрыть или показать в списке', act: 'toggle' });
            items.push({ title: 'Удалить плейлист', subtitle: 'С подтверждением', act: 'del' });
            Lampa.Select.show({
                title: 'Настройки: ' + esc(pl.name || 'Плейлист'),
                items: items,
                onBack: done,
                onSelect: function (a) {
                    var reopen = function () { setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0); };
                    if (a.act === 'epg_now') {
                        updateEpg();
                        reopen();
                    } else if (a.act === 'auto') {
                        setPlOpt(pl.id, 'auto', !isAuto);
                        reopen();
                    } else if (a.act === 'every') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Периодичность обновления',
                                items: [['6', 'Каждые 6 часов'], ['12', 'Каждые 12 часов'], ['24', 'Раз в сутки'], ['72', 'Раз в 3 суток']].map(function (x) {
                                    return { title: x[1], val: x[0], selected: String(every) === x[0] };
                                }),
                                onBack: reopen,
                                onSelect: function (opt) { setPlOpt(pl.id, 'every', opt.val); reopen(); }
                            });
                        }, 0);
                    } else if (a.act === 'arch') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Срок архива',
                                items: [['auto', 'Из плейлиста'], ['1', '1 день'], ['3', '3 дня'], ['7', '7 дней'], ['14', '14 дней'], ['30', '30 дней']].map(function (x) {
                                    return { title: x[1], val: x[0], selected: archVal === x[0] };
                                }),
                                onBack: reopen,
                                onSelect: function (opt) { setPlOpt(pl.id, 'arch', opt.val); reopen(); }
                            });
                        }, 0);
                    } else if (a.act === 'adult') {
                        setPlOpt(pl.id, 'adult', !isAdultHidden);
                        applyFilters();
                        reopen();
                    } else if (a.act === 'recent') {
                        setPlOpt(pl.id, 'recent', !isRec);
                        reopen();
                    } else if (a.act === 'recentAdult') {
                        setPlOpt(pl.id, 'recentAdult', !isRecAdult);
                        reopen();
                    } else if (a.act === 'epg') {
                        Lampa.Input.edit({ title: 'Ссылка на EPG (пусто — из плейлиста)', free: true, nosave: true, value: pl.epg || '' }, function (v) {
                            if (v !== undefined && v !== null) {
                                var val = String(v).trim();
                                if (isMain) Lampa.Storage.set(K.epg, val);
                                else if (extraIdx >= 0) { list[extraIdx].epg = val; saveExtraPlaylists(list); }
                            }
                            done();
                        });
                    } else if (a.act === 'qr') {
                        qrFlow(function (got) {
                            if (got) self.load();
                            else done();
                        }, pl);
                    } else if (a.act === 'cache') {
                        S.plStatus = {};
                        refreshPlaylist().then(done);
                    } else if (a.act === 'toggle' && extraIdx >= 0) {
                        list[extraIdx].enabled = !(list[extraIdx].enabled !== false);
                        saveExtraPlaylists(list);
                        self.load();
                    } else if (a.act === 'name') {
                        Lampa.Input.edit({ title: 'Название плейлиста', free: true, nosave: true, value: pl.name || '' }, function (v) {
                            var nm = String(v || '').trim();
                            if (nm) {
                                if (isMain) setPlOpt('main', 'name', nm);
                                else if (extraIdx >= 0) { list[extraIdx].name = nm; saveExtraPlaylists(list); }
                                (S.raw || []).forEach(function (c) { if (c.playlistId === pl.id) c.playlistName = nm; });
                            }
                            done();
                        });
                    } else if (a.act === 'url') {
                        Lampa.Input.edit({ title: 'Ссылка M3U/M3U8', free: true, nosave: true, value: pl.url || '' }, function (v) {
                            var u = String(v || '').trim();
                            if (u) {
                                if (isMain) Lampa.Storage.set(K.url, u);
                                else if (extraIdx >= 0) { list[extraIdx].url = u; saveExtraPlaylists(list); }
                                self.load();
                            } else done();
                        });
                    } else if (a.act === 'del') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Удалить плейлист «' + esc(pl.name || 'Плейлист') + '»?',
                                items: [
                                    { title: 'Да, удалить', act: 'yes' },
                                    { title: 'Отмена', act: 'no' }
                                ],
                                onBack: function () { setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0); },
                                onSelect: function (c) {
                                    if (c.act !== 'yes') return setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0);
                                    if (activePlaylistId() === pl.id) Lampa.Storage.set(K.activePl, 'all');
                                    if (isMain) Lampa.Storage.set(K.url, '');
                                    else if (extraIdx >= 0) { list.splice(extraIdx, 1); saveExtraPlaylists(list); }
                                    self.load();
                                }
                            });
                        }, 0);
                    }
                }
            });
        }
        setMode('playlists');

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

        var fitCtl = bindFit(html[0]);

        function buildMenu() {
            var groups = {}, order = {};
            S.channels.forEach(function (c) { groups[c.group] = (groups[c.group] || 0) + 1; order[c.group] = c.groupOrder; });
            var list = [{ id: 'back_pls', name: '← К плейлистам', n: '' }];
            list.push({ id: 'search', name: 'Поиск', n: query }, { id: 'fav', name: '★ Избранное', n: favChannels().length }, { id: 'all', name: 'Все', n: S.channels.length });
            if (recentOn(activePlaylistId())) list.splice(list.length - 1, 0, { id: 'recent', name: 'Недавнее', n: recentChannels().length });
            Object.keys(groups).sort(function (a, b) { return order[a] - order[b]; }).forEach(function (g) { list.push({ id: 'g:' + g, name: g, n: groups[g] }); });
            list.push({ id: 'reload', name: '⟳ Обновить плейлист', n: '' });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            if (isNewYearOn()) menuScroll.append($('<div class="iptvl-ny-badge">❄ С Новым годом!</div>'));
            list.forEach(function (e) {
                var el = $('<div class="iptvl-cat selector' + (e.id === 'back_pls' ? ' iptvl-cat--pl' : '') + '"><div></div><span></span></div>');
                el.children().first().text(e.name); el.children().last().text(e.n);
                if (e.id === 'search') {
                    el.children().first().prepend('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="display:inline-block!important;width:1.1em!important;height:1.1em!important;max-width:none!important;vertical-align:-.15em;margin-right:.45em"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>');
                }
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () {
                    if (e.id === 'back_pls') showPlaylistsScreen(true);
                    else if (e.id === 'search') search();
                    else if (e.id === 'reload') refreshPlaylist().then(function () { if (menuEls.reload) { lastMenu = menuEls.reload[0]; toMenu(); } });
                    else showCat(e.id, true);
                });
                menuEls[e.id] = el;
                menuScroll.append(el);
            });
            markCat();
        }

        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === cat); }); }

        function header(ws) {
            var h = listBox.find('.iptvl-head').empty();
            var hl = $('<div class="iptvl-hl"></div>'), ax = $('<div class="iptvl-ax"></div>');
            [['◀ Раньше', -STEP], ['К эфиру', 0], ['Позже ▶', STEP]].forEach(function (b) {
                var el = $('<div class="iptvl-btn selector"></div>').text(b[0]);
                el.on('hover:enter', function () { b[1] ? moveWindow(b[1]) : toNow(); });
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
                    if (p[1] <= t) { var pl = pastPrograms(ch), i = pl.indexOf(p); return i >= 0 ? playArchive(ch, pl, i, chans) : Lampa.Noty.show('Архив для этой передачи недоступен'); }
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
        // окно времени возвращается к текущему эфиру, фокус — на передачу в эфире первой строки
        function toNow() {
            var was = winStart();
            wsAbs = null; moved = false;
            if (winStart() === was) return;
            header(winStart());
            tls.forEach(function (x) { fillTl(x.tl, x.ch); });
            var n = listBox.find('.iptvl-row').first().find('.iptvl-pr.now');
            lastCard = n.length ? n[0] : null;
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list') Lampa.Controller.toggle('iptv_list');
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
                    if (a.act === 'play') { back(); playLive(ch, chans); }
                    else if (a.act === 'arch') archiveMenu(ch, back, chans);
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
            var pls = allPlaylists().filter(function (x) { return x.enabled !== false && x.url; });
            if (!pls.length) {
                S.raw = []; S.channels = []; S.plStatus = {};
                renderPlaylistsScreen();
                setMode('playlists');
                self.activity.loader(false);
                self.start();
                return;
            }
            this.activity.loader(true);
            loadPlaylist().then(function () {
                var act = activePlaylistId();
                if (autoOn(act) && Date.now() - S.epgUpdated > everyHours(act) * 3600000 && epgUrl()) { clearTimeout(S.epgTimer); S.epgTimer = setTimeout(updateEpg, 3000); }
            }).catch(function () {
                S.raw = []; S.channels = [];
            }).then(function () {
                self.activity.loader(false);
                renderPlaylistsScreen();
                // сразу показываем экран выбора плейлиста (не смешиваем каналы из всех плейлистов!)
                setMode('playlists');
                self.start();
            });
        };

        this.create = function () { stat('used'); return html; };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fitCtl.fit();
            if (inited && S.dirty) { S.dirty = false; return this.load(); }
            if (!inited) {
                inited = true;
                S.onEpg = function () { if (mode === 'guide') { showCat(cat, false); buildMenu(); } };
                S.refresh = function () {
                    decorateNewYear(html);
                    if (mode === 'playlists') return renderPlaylistsScreen();
                    if (cat === 'recent' && !recentOn(activePlaylistId())) cat = 'all';
                    if (cat.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === cat; })) cat = 'all';
                    buildMenu(); showCat(cat, false);
                };
                loadEpgCache().then(function () { self.load(); });
                return;
            }
            var up = function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); };
            Lampa.Controller.add('iptv_pls', {
                toggle: function () { zone = 'iptv_pls'; Lampa.Controller.collectionSet(plsBox); Lampa.Controller.collectionFocus(lastPlEl || false, plsBox); },
                up: up, down: function () { Navigator.move('down'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('iptv_menu', {
                toggle: function () { zone = 'iptv_menu'; Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (chans.length) Lampa.Controller.toggle('iptv_list'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { showPlaylistsScreen(true); }
            });
            Lampa.Controller.add('iptv_list', {
                toggle: function () { zone = 'iptv_list'; Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard || false, listBox); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (!edgeShift(1) && Navigator.canmove('right')) Navigator.move('right'); },
                left: function () {
                    // с первой передачи строки фокус уходит на карточку канала (окно времени листают кнопка «Раньше», свайп и колесо)
                    var foc = listBox.find('.iptvl-pr.focus');
                    if (foc.length && foc[0] === foc.closest('.iptvl-row').find('.iptvl-pr').first()[0]) {
                        var cell = foc.closest('.iptvl-row').find('.iptvl-ch');
                        Lampa.Controller.collectionFocus(cell[0], listBox);
                    } else if (Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('iptv_menu');
                },
                back: function () { Lampa.Controller.toggle('iptv_menu'); }
            });
            // боковое меню Лампы, закрытие плеера и модальных окон возвращают управление в 'content';
            // без него из бокового меню нельзя вернуться на экран плагина
            Lampa.Controller.add('content', {
                toggle: function () {
                    if (mode === 'playlists') return Lampa.Controller.toggle('iptv_pls');
                    Lampa.Controller.toggle(zone === 'iptv_list' && chans.length ? 'iptv_list' : 'iptv_menu');
                },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { if (mode === 'guide') showPlaylistsScreen(true); else Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle(mode === 'playlists' ? 'iptv_pls' : 'iptv_menu');
            showIntro(function () { self.load(); });
        };

        this.pause = function () { };
        this.stop = function () { };
        this.destroy = function () { fitCtl.destroy(); $(window).off('mouseup', mouseUp); S.onEpg = null; S.refresh = null; menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M3.1 18.7A10.6 10.6 0 1 1 20.9 18.7A8.95 8.95 0 1 0 3.1 18.7Z" fill="currentColor"/>' +
        '<path d="M5.6 18.1A7.75 7.75 0 1 1 18.4 18.1A6.55 6.55 0 1 0 5.6 18.1Z" fill="currentColor" fill-opacity="0.58"/>' +
        '<path d="M9.6 11.4c0-.8.9-1.3 1.6-.88l4.55 2.75c.67.41.67 1.38 0 1.79l-4.55 2.75c-.7.42-1.6-.08-1.6-.88z" fill="currentColor"/>' +
        '</svg>';
    var ICON_COLOR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="ftv-ico-g" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">' +
        '<stop offset="0%" stop-color="#b43cf7"/><stop offset="50%" stop-color="#3a6ff8"/><stop offset="100%" stop-color="#2ee4f5"/>' +
        '</linearGradient></defs>' +
        '<rect x="0" y="0" width="24" height="24" rx="5.5" fill="url(#ftv-ico-g)"/>' +
        '<path d="M5.4 17.6A8.4 8.4 0 1 1 18.6 17.6A7.1 7.1 0 1 0 5.4 17.6Z" fill="#fff"/>' +
        '<path d="M7.3 17.1A6.2 6.2 0 1 1 16.7 17.1A5.25 5.25 0 1 0 7.3 17.1Z" fill="#fff" fill-opacity="0.62"/>' +
        '<path d="M10.1 11.7c0-.65.72-1.05 1.28-.71l3.65 2.2c.54.33.54 1.11 0 1.44l-3.65 2.2c-.56.34-1.28-.06-1.28-.71z" fill="#fff"/>' +
        '</svg>';

    function menuState(name, loaded) {
        var item = $('.menu .menu__item').filter(function () { return $(this).find('.menu__text').text().trim() === name; });
        return { name: name, loaded: loaded, found: item.length > 0, hidden: item.hasClass('hidden') };
    }
    // имя файла расширения без параметров: в них бывают токены
    function pluginNames() {
        var list = Lampa.Storage.get('plugins', '[]');
        return (Array.isArray(list) ? list : []).filter(function (p) { return p && p.url && p.status !== 0; })
            .map(function (p) { return p.name || String(p.url).split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop(); });
    }
    function diagnostics() {
        var missing = [];
        if (typeof window.fetch !== 'function') missing.push('fetch');
        if (typeof window.ReadableStream === 'undefined') missing.push('потоковое чтение (большой EPG может уронить Lampa)');
        if (typeof window.DecompressionStream === 'undefined') missing.push('распаковку .gz');
        if (!window.indexedDB) missing.push('IndexedDB (EPG не сохраняется)');
        return C.diagnose({
            menu: [menuState(NAME, true), menuState('Fusion TV - Спорт-центр', !!window.fusion_sport_ready)],
            playlist: { url: !!Lampa.Storage.get(K.url, ''), count: (S.raw || []).length, error: S.plError },
            epg: { busy: S.busy, unfinished: !!+Lampa.Storage.get(K.epgRun, 0), error: S.epgError, channels: Object.keys(S.epg).length,
                updated: S.epgUpdated ? dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) : '' },
            missing: missing, plugins: pluginNames()
        });
    }

    // сначала заново грузим плейлист (так видна его текущая ошибка), потом открываем окно с итогами
    var diagBusy = false;
    function runDiagnostics() {
        if (diagBusy) return;
        diagBusy = true;
        Lampa.Noty.show('Диагностика...');
        loadPlaylist().catch(function () { }).then(function () {
            diagBusy = false;
            var box = $('<div class="iptvl-modal-body"></div>');
            diagnostics().forEach(function (row) {
                // selector: чтобы длинный список листался пультом
                box.append($('<div class="iptvl-diag selector"></div>').append($('<b></b>').text(row[0] + ': '), $('<span></span>').text(row[1])));
            });
            var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
            Lampa.Modal.open({ title: 'Диагностика FusionTV ' + VERSION, html: box, size: 'medium', onBack: function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); } });
        });
    }

    // ---------- сбор и отправка логов (ТВ, приставки, телефоны, планшеты, браузер) ----------
    function logRnd(n) {
        if (window.crypto && window.crypto.getRandomValues) return rnd(n);
        var out = '', chars = '0123456789abcdefghijklmnopqrstuvwxyz';
        for (var i = 0; i < n; i++) out += chars.charAt(Math.floor(Math.random() * 36));
        return out;
    }

    function postText(url, body) {
        return new Promise(function (res, rej) {
            var done = false, x = null, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var timer = setTimeout(function () {
                if (done) return;
                done = true;
                if (ctl) try { ctl.abort(); } catch (e) { }
                if (x) try { x.abort(); } catch (e) { }
                rej(new Error('Таймаут отправки'));
            }, 15000);
            function ok() { if (done) return; done = true; clearTimeout(timer); res(); }
            function fail(e) { if (done) return; done = true; clearTimeout(timer); rej(e); }
            if (typeof window.fetch === 'function') {
                fetch(url, ctl ? { method: 'POST', body: body, signal: ctl.signal } : { method: 'POST', body: body })
                    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); })
                    .then(ok, fail);
                return;
            }
            x = new XMLHttpRequest();
            x.open('POST', url, true);
            x.timeout = 15000;
            x.onload = function () { if (x.status >= 200 && x.status < 300) ok(); else fail(new Error('HTTP ' + x.status)); };
            x.onerror = function () { fail(new Error('Нет сети')); };
            x.ontimeout = function () { fail(new Error('Таймаут отправки')); };
            x.send(body);
        });
    }

    function tzLabel(d) {
        var off = -d.getTimezoneOffset(), sign = off >= 0 ? '+' : '-', a = Math.abs(off);
        return 'UTC' + sign + two(Math.floor(a / 60)) + ':' + two(a % 60);
    }

    function buildLogText() {
        var d = new Date(), pf = Lampa.Platform;
        var plat = pf && pf.current ? pf.current() : '?';
        var tv = !!(pf && pf.tv && pf.tv());
        var scr = typeof window.innerWidth === 'number' ? window.innerWidth + 'x' + window.innerHeight : '?';
        var header = [
            NAME + ' ' + VERSION + ' | ' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ' (' + tzLabel(d) + ')',
            'Platform: ' + plat + ', tv=' + tv + ', screen=' + scr + ', player_iptv=' + (Lampa.Storage.field ? Lampa.Storage.field('player_iptv') : '?') + ', arch=' + Lampa.Storage.get(K.arch, 'auto'),
            'UA: ' + (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent.slice(0, 200) : '?')
        ];
        diagnostics().forEach(function (row) { header.push(row[0] + ': ' + row[1]); });
        return LOG.format(header);
    }

    function copyText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(function () { Lampa.Noty.show('Логи скопированы'); }, function () { copyFallback(text); });
        } else copyFallback(text);
    }

    function copyFallback(text) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
            document.body.appendChild(ta);
            ta.focus(); ta.select();
            var ok = document.execCommand && document.execCommand('copy');
            document.body.removeChild(ta);
            Lampa.Noty.show(ok ? 'Логи скопированы' : 'Копирование недоступно на этом устройстве — используйте QR');
        } catch (e) { Lampa.Noty.show('Копирование недоступно — используйте QR'); }
    }

    function downloadLog(text) {
        try {
            var d = new Date();
            var name = 'fusiontv-log-' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' + two(d.getHours()) + two(d.getMinutes()) + '.txt';
            var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            var url = window.URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click();
            document.body.removeChild(a);
            setTimeout(function () { try { window.URL.revokeObjectURL(url); } catch (e) { } }, 5000);
            Lampa.Noty.show('Файл ' + name + ' скачан');
        } catch (e) { Lampa.Noty.show('Скачивание недоступно — используйте QR'); }
    }

    var logBusy = false;
    function sendLogsQr(back) {
        if (logBusy) return;
        logBusy = true;
        var text = buildLogText(), chunks = C.chunkText(text, 3200);
        var topic = 'lampa-log-' + logRnd(20);
        Lampa.Noty.show('Отправка логов...');
        var i = 0;
        (function next() {
            if (i >= chunks.length) {
                logBusy = false;
                var link = LOG_PAGE + '#' + topic;
                var box = $('<div style="text-align:center"></div>');
                box.append(qrBox(link));
                box.append('<div style="margin-top:1em">Отсканируйте QR телефоном: откроется страница с логом (токены скрыты), его можно скопировать или скачать и прислать в @' + TG + '</div>');
                box.append($('<div style="margin-top:.5em;font-size:.9em;opacity:.75;word-break:break-all"></div>').text(topic));
                var pf = Lampa.Platform;
                var params = { title: 'Логи ' + NAME + ' ' + VERSION, html: box, size: 'small', buttons_position: 'outside', onBack: function () { Lampa.Modal.close(); back(); } };
                if (!(pf && pf.tv && pf.tv())) params.buttons = [{
                    name: 'Открыть страницу лога',
                    onSelect: function () { openExternal(link); }
                }];
                Lampa.Modal.open(params);
                return;
            }
            postText(NTFY + encodeURIComponent(topic), chunks[i++]).then(next, function (e) {
                logBusy = false;
                Lampa.Noty.show('Не удалось отправить логи: ' + esc(String(e && e.message || e)));
                back();
            });
        })();
    }

    function showLogsScreen(back) {
        var lines = buildLogText().split('\n').filter(Boolean);
        var box = $('<div class="iptvl-modal-body"></div>');
        for (var i = 0; i < lines.length; i += 6) {
            box.append($('<div class="iptvl-diag selector" style="font-size:.9em;word-break:break-all"></div>').text(lines.slice(i, i + 6).join('\n')));
        }
        Lampa.Modal.open({ title: 'Логи ' + NAME + ' (' + LOG.size() + ')', html: box, size: 'medium', onBack: function () { Lampa.Modal.close(); back(); } });
    }

    function showLogs() {
        var pf = Lampa.Platform, isTv = !!(pf && pf.tv && pf.tv());
        var items = [
            { title: 'Получить на телефон (QR-код)', act: 'qr' },
            { title: 'Посмотреть на экране (' + LOG.size() + ' записей)', act: 'view' }
        ];
        if (!isTv) items.push({ title: 'Скопировать в буфер', act: 'copy' });
        if (!isTv && typeof Blob !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
            items.push({ title: 'Скачать файл (.txt)', act: 'dl' });
        }
        items.push({ title: 'Очистить логи', act: 'clear' });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        Lampa.Select.show({
            title: 'Логи ' + NAME,
            items: items,
            onBack: back,
            onSelect: function (a) {
                if (a.act === 'qr') sendLogsQr(back);
                else if (a.act === 'view') showLogsScreen(back);
                else if (a.act === 'copy') { copyText(buildLogText()); back(); }
                else if (a.act === 'dl') { downloadLog(buildLogText()); back(); }
                else { LOG.clear(); Lampa.Noty.show('Логи очищены'); back(); }
            }
        });
    }

    function addSettings() {
        var C0 = 'iptv_lite', api = Lampa.SettingsApi;
        if (!api) return;
        var P = function (comp, param, field, extra) { api.addParam(Object.assign({ component: comp, param: param, field: field }, extra || {})); };
        var stamp = function () { return S.epgUpdated ? ' (обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) + ')' : ''; };
        var label = function (text) { return function (item) { item.find('.settings-param__name').text(text()); }; };
        var dirty = function () { applySettings(false); };
        api.addComponent({ component: C0, name: NAME, icon: ICON });

        // главная страница настроек — только общие разделы плагина;
        // ссылки, EPG, архив и отображение каналов настраиваются индивидуально у каждого плейлиста (долгое нажатие OK)
        var sections = [
            ['appearance', 'Оформление', function (c) {
                P(c, { name: K.newYear, type: 'select', values: { 'auto': 'Авто (зима/Новый год)', 'on': 'Всегда включено', 'off': 'Выключено' }, default: 'auto' }, { name: 'Новогоднее настроение', description: 'Лёгкая гирлянда, снежинки и праздничный акцент' }, { onChange: dirty });
                P(c, { type: 'button' }, { name: 'Обновить все плейлисты', description: 'Архив, EPG и фильтры настраиваются индивидуально для каждого плейлиста (долгое нажатие OK)' }, { onRender: label(function () { return 'Обновить все плейлисты' + (S.plUpdated ? ' (обновлён ' + dm(S.plUpdated / 1000) + ' ' + hm(S.plUpdated / 1000) + ')' : ''); }), onChange: function () { refreshPlaylist().then(refreshSettings); } });
            }],
            ['home', 'На главной', function (c) {
                P(c, { name: K.home, type: 'trigger', default: true }, { name: 'Показывать на главной', description: 'Строки избранных и недавних каналов на главной странице Lampa' }, { onChange: notifyHome });
                P(c, { name: K.homeSource, type: 'select', values: { 'both': 'Избранное и недавние', 'fav': 'Только избранное', 'recent': 'Только недавние' }, default: 'both' }, { name: 'Какие каналы' }, { onChange: notifyHome });
                P(c, { name: K.homeSport, type: 'trigger', default: true }, { name: 'Сегодня играют (Спорт)', description: 'Матчи любимых команд из Спорт-центра на сегодня' }, { onChange: notifyHome });
                P(c, { name: K.homePos, type: 'select', values: { 'top': 'Вверху главной', 'bottom': 'Внизу главной' }, default: 'top' }, { name: 'Позиция на главной' }, { onChange: notifyHome });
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
                P(c, { type: 'button' }, { name: 'Диагностика', description: 'Проверить, почему что-то не загружается' }, { onChange: runDiagnostics });
                P(c, { type: 'button' }, { name: 'Логи для поддержки', description: 'Снять и передать логи с ТВ, телефона или браузера (токены скрываются)' }, { onChange: showLogs });
                P(c, { type: 'button' }, { name: 'Мы в Telegram', description: 'Вопросы и новости: @' + TG }, { onChange: showTelegram });
                P(c, { type: 'button' }, { name: 'Что нового' }, { onChange: showChangelog });
                P(c, { name: K.stats, type: 'trigger', default: true }, { name: 'Анонимная статистика', description: 'Собирать ли анонимную статистику для улучшения работы плагина' });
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

    // Доступ для спорт-центра: каналы и телепрограмма пользовательского плейлиста, воспроизведение
    var readyP = null;
    window.FusionIptv = {
        stat: stat,
        bindFit: bindFit,
        configured: function () { return allPlaylists().some(function (x) { return x.enabled !== false && x.url; }); },
        playlists: allPlaylists,
        activePlaylist: activePlaylistId,
        setActivePlaylist: setActivePlaylist,
        reload: function () { applySettings(true); },
        // плейлист и EPG загружаются, даже если экран IPTV ещё не открывали
        ready: function () {
            if (S.raw && S.raw.length && S.epgUpdated) return Promise.resolve();
            if (!readyP) {
                readyP = (S.epgUpdated ? Promise.resolve() : loadEpgCache()).then(function () { return S.raw && S.raw.length ? null : loadPlaylist(); })
                    .then(function () { readyP = null; }, function (e) { readyP = null; throw e; });
            }
            return readyP;
        },
        channels: function () { return S.channels; },
        favChannels: favChannels,
        recentChannels: recentChannels,
        isFav: isFav,
        toggleFav: toggleFav,
        play: function (ch, list) { playLive(ch, list && list.length ? list : S.channels); },
        cardMenu: homeCardMenu,
        openPlugin: openPlugin,
        homeConfig: homeConfig,
        onHomeChange: function (fn) { if (typeof fn === 'function') homeListeners.push(fn); },
        programs: function (ch) { return (ch.id && S.epg[ch.id]) || []; },
        // передача p (из programs) на канале ch: идущую и будущую открывает в эфире, прошедшую — из архива, если он есть
        watch: function (ch, p) {
            if (p && p[1] <= now()) {
                var pl = pastPrograms(ch), i = pl.indexOf(p);
                if (i >= 0) return playArchive(ch, pl, i, S.channels);
                return Lampa.Noty.show('Архив для этой передачи недоступен');
            }
            // передача ещё не началась: открываем канал, но предупреждаем, что сейчас в эфире другое
            if (p && p[0] > now()) Lampa.Noty.show('Передача начнётся в ' + hm(p[0]) + ', сейчас в эфире другая');
            playLive(ch, S.channels);
        }
    };

    function add() {
        var pf = Lampa.Platform;
        log('init', NAME + ' ' + VERSION + ' plat=' + (pf && pf.current ? pf.current() : '?') + ' tv=' + !!(pf && pf.tv && pf.tv()) +
            ' fetch=' + (typeof window.fetch === 'function') + ' stream=' + (typeof window.ReadableStream !== 'undefined') + ' gz=' + (typeof window.DecompressionStream !== 'undefined'));
        var errCnt = 0;
        if (window.addEventListener) {
            window.addEventListener('error', function (e) {
                if (errCnt++ < 20 && e) log('js', (e.message || 'error') + (e.filename ? ' @' + String(e.filename).split(/[?#]/)[0].split('/').pop() + ':' + (e.lineno || 0) : ''));
            });
            window.addEventListener('unhandledrejection', function (e) {
                if (errCnt++ < 20 && e) log('js', 'rejection ' + String(e.reason && e.reason.message || e.reason || ''));
            });
        }
        addSettings();
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('iptv_lite', Comp);
        var ico = ICON;
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ico + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', openPlugin);
        $('.menu .menu__list').eq(0).append(item);
        stat('installed');
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
// Строки каналов FusionTV на главной странице Lampa (строго ES5).
(function () {
    if (window.iptv_home_ready) return;

    var CSS = '.iptvh-card{width:21em;flex-shrink:0;margin-right:1.5em;position:relative;box-sizing:border-box}' +
        '.iptvh-card:last-child{margin-right:0}' +
        '.iptvh-card__view{position:relative;width:100%;padding-bottom:56.25%;border-radius:1em;background:rgba(255,255,255,.08);overflow:hidden;transition:transform .15s,background .15s,box-shadow .15s}' +
        '.iptvh-card.focus .iptvh-card__view{background:rgba(255,255,255,.15);box-shadow:0 0 0 .25em #fff;transform:scale(1.02)}' +
        '.iptvh-card__logo{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;padding:1em;box-sizing:border-box}' +
        '.iptvh-card__logo img{width:100%;height:100%;object-fit:contain;display:block}' +
        '.iptvh-card__mono{font-weight:700;font-size:2.4em;letter-spacing:.06em;opacity:.85}' +
        '.iptvh-card__bar{position:absolute;left:0;right:0;bottom:0;height:.28em;background:rgba(0,0,0,.45);overflow:hidden}' +
        '.iptvh-card__fill{height:100%;background:#fff}' +
        '.iptvh-card__meta{margin-top:.7em}' +
        '.iptvh-card__name{font-size:1.15em;font-weight:600;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-card__prog{margin-top:.22em;font-size:.92em;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport .iptvh-card__view{background:linear-gradient(135deg,rgba(251,191,36,.18),rgba(255,255,255,.08))}' +
        '.iptvh-sport__in{position:absolute;top:0;left:0;right:0;bottom:0;padding:.85em 1em;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between}' +
        '.iptvh-sport__top{display:flex;justify-content:space-between;align-items:center;gap:.5em;font-size:.82em}' +
        '.iptvh-sport__lg{opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport__live{color:#ef4444;font-weight:700;white-space:nowrap;flex-shrink:0}' +
        '.iptvh-sport__st{opacity:.82;font-weight:600;white-space:nowrap;flex-shrink:0}' +
        '.iptvh-sport__body{display:flex;flex-direction:column;gap:.45em;margin:auto 0}' +
        '.iptvh-sport__tm{display:flex;align-items:center;gap:.55em}' +
        '.iptvh-sport__tm img{width:1.65em;height:1.65em;object-fit:contain;flex-shrink:0;display:block}' +
        '.iptvh-sport__tn{flex:1;min-width:0;font-size:1em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport__sc{font-size:1.15em;font-weight:700;flex-shrink:0;margin-left:.3em}' +
        '.iptvh-sport__tour{font-size:1.05em;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}';

    var inited = false;
    var MAX_HOME = 40;
    var sportRow = null;
    var favRow = null;
    var recentRow = null;

    function monogram(name) {
        var s = String(name || '').replace(/^\s+|\s+$/g, '');
        if (!s) return 'TV';
        var parts = s.split(/\s+/);
        if (parts.length >= 2) return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        return s.slice(0, 2).toUpperCase();
    }

    function epgNow(programs, nowSec) {
        if (!Array.isArray(programs) || !programs.length) return null;
        var t = typeof nowSec === 'number' ? nowSec : Math.floor(Date.now() / 1000);
        for (var i = 0; i < programs.length; i++) {
            var p = programs[i];
            if (p && p[0] <= t && t < p[1]) {
                var dur = p[1] - p[0];
                var pct = dur > 0 ? Math.round(((t - p[0]) / dur) * 100) : 0;
                if (pct < 0) pct = 0;
                if (pct > 100) pct = 100;
                return {
                    start: p[0],
                    end: p[1],
                    title: String(p[2] || ''),
                    desc: String(p[3] || ''),
                    percent: pct
                };
            }
        }
        return null;
    }

    function buildCard(ch, list) {
        var el = null;
        var card = {
            create: function () {
                if (el) return;
                var api = window.FusionIptv;
                el = $('<div class="iptvh-card selector"></div>');
                var view = $('<div class="iptvh-card__view"></div>');
                var logoBox = $('<div class="iptvh-card__logo"></div>');
                var showMono = function () {
                    logoBox.empty().append($('<div class="iptvh-card__mono"></div>').text(monogram(ch.name)));
                };
                if (ch && ch.logo) {
                    var img = $('<img loading="lazy">').attr('src', ch.logo).on('error', function () {
                        img.remove();
                        showMono();
                    });
                    logoBox.append(img);
                } else {
                    showMono();
                }
                view.append(logoBox);

                var progs = api && api.programs && ch ? api.programs(ch) : [];
                var cur = epgNow(progs);
                if (cur) {
                    var barEl = $('<div class="iptvh-card__bar"></div>');
                    var fillEl = $('<div class="iptvh-card__fill"></div>').css('width', cur.percent + '%');
                    barEl.append(fillEl);
                    view.append(barEl);
                }
                el.append(view);

                var meta = $('<div class="iptvh-card__meta"></div>');
                var nameEl = $('<div class="iptvh-card__name"></div>').text((ch && ch.name) || '');
                meta.append(nameEl);
                if (cur) {
                    var progEl = $('<div class="iptvh-card__prog"></div>').text(cur.title);
                    meta.append(progEl);
                }
                el.append(meta);

                el.on('hover:focus', function () {
                    if (typeof card.onFocus === 'function') card.onFocus(el[0], ch);
                });
                el.on('hover:enter', function () {
                    var curApi = window.FusionIptv;
                    if (curApi && curApi.play) curApi.play(ch, list);
                });
                el.on('hover:long', function () {
                    var curApi = window.FusionIptv;
                    if (curApi && curApi.cardMenu) curApi.cardMenu(ch, list);
                });
            },
            render: function (js) {
                if (!el) card.create();
                return js ? el[0] : el;
            },
            use: function () { return card; },
            visible: function () { },
            destroy: function () {
                if (el) {
                    el.remove();
                    el = null;
                }
            }
        };
        return card;
    }

    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }

    function buildSportCard(ev) {
        var el = null;
        var card = {
            create: function () {
                if (el) return;
                var sportApi = window.FusionSport;
                el = $('<div class="iptvh-card iptvh-sport selector"></div>');
                var view = $('<div class="iptvh-card__view"></div>');
                var inner = $('<div class="iptvh-sport__in"></div>');

                var top = $('<div class="iptvh-sport__top"></div>');
                var lgName = sportApi && sportApi.leagueName ? sportApi.leagueName(ev.lg) : '';
                top.append($('<div class="iptvh-sport__lg"></div>').text(lgName));
                if (ev.state === 'in') {
                    var liveText = '● LIVE' + (ev.status && !/^live$/i.test(ev.status) ? ' · ' + ev.status : '');
                    top.append($('<div class="iptvh-sport__live"></div>').text(liveText));
                } else {
                    var timeStr = ev.start ? (ev.tour && ev.end ? dm(ev.start) : hm(ev.start)) : '';
                    var stText = timeStr + (ev.status ? (timeStr ? ' · ' : '') + ev.status : '');
                    top.append($('<div class="iptvh-sport__st"></div>').text(stText));
                }
                inner.append(top);

                var body = $('<div class="iptvh-sport__body"></div>');
                if (ev.tour) {
                    body.append($('<div class="iptvh-sport__tour"></div>').text(ev.name || ''));
                } else {
                    [ev.home, ev.away].forEach(function (t) {
                        if (!t) return;
                        var row = $('<div class="iptvh-sport__tm"></div>');
                        if (t.logo) {
                            var img = $('<img loading="lazy">').attr('src', t.logo).on('error', function () { img.remove(); });
                            row.append(img);
                        }
                        var star = sportApi && sportApi.isFavTeam && sportApi.isFavTeam(ev.lg, t);
                        row.append($('<div class="iptvh-sport__tn"></div>').text((star ? '★ ' : '') + (t.name || '')));
                        var sc = ev.state === 'pre' ? '' : (t.score !== undefined && t.score !== null ? String(t.score) : '');
                        row.append($('<div class="iptvh-sport__sc"></div>').text(sc));
                        body.append(row);
                    });
                }
                inner.append(body);
                view.append(inner);
                el.append(view);

                var meta = $('<div class="iptvh-card__meta"></div>');
                meta.append($('<div class="iptvh-card__name"></div>').text(ev.name || ''));
                var sub = [];
                if (ev.tv && ev.tv.length) sub.push('📺 ' + ev.tv.join(', '));
                if (ev.venue) sub.push(ev.venue);
                if (sub.length) meta.append($('<div class="iptvh-card__prog"></div>').text(sub.join(' · ')));
                el.append(meta);

                el.on('hover:focus', function () {
                    if (typeof card.onFocus === 'function') card.onFocus(el[0], ev);
                });
                el.on('hover:enter', function () {
                    var curSport = window.FusionSport;
                    if (curSport && curSport.whereMenu) curSport.whereMenu(ev);
                });
                el.on('hover:long', function () {
                    var curSport = window.FusionSport;
                    if (!window.Lampa || !Lampa.Select || !curSport) return;
                    var prev = Lampa.Controller && Lampa.Controller.enabled && Lampa.Controller.enabled().name;
                    var back = function () { if (prev && Lampa.Controller) Lampa.Controller.toggle(prev); };
                    Lampa.Select.show({
                        title: $('<i>').text(ev.name || '').html(),
                        items: [
                            { title: '▶ Где смотреть', act: 'where' },
                            { title: 'Открыть Спорт-центр', act: 'open' }
                        ],
                        onBack: back,
                        onSelect: function (a) {
                            if (a.act === 'where' && curSport.whereMenu) { back(); curSport.whereMenu(ev); }
                            else if (a.act === 'open' && curSport.openSport) { back(); curSport.openSport(); }
                        }
                    });
                });
            },
            render: function (js) {
                if (!el) card.create();
                return js ? el[0] : el;
            },
            use: function () { return card; },
            visible: function () { },
            destroy: function () {
                if (el) {
                    el.remove();
                    el = null;
                }
            }
        };
        return card;
    }

    function makeSportCall(title) {
        return function () {
            return function (done) {
                var api = window.FusionIptv;
                var sportApi = window.FusionSport;
                var cfg = api && api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top', sportLive: true };
                if (!cfg.enabled || cfg.sportLive === false) return done({ results: [] });
                if (!sportApi || !sportApi.hasFavTeams || !sportApi.hasFavTeams()) return done({ results: [] });
                var p;
                try {
                    p = sportApi.todayFavEvents();
                } catch (e) {
                    return done({ results: [] });
                }
                Promise.resolve(p).then(function (events) {
                    if (!events || !events.length) return done({ results: [] });
                    var items = events.slice(0, MAX_HOME).map(function (ev) {
                        return {
                            name: ev.name || '',
                            title: ev.name || '',
                            params: {
                                createInstance: function () {
                                    return buildSportCard(ev);
                                }
                            }
                        };
                    });
                    done({
                        title: title,
                        results: items,
                        params: {
                            items: {
                                view: items.length,
                                mapping: 'line'
                            }
                        },
                        onMore: function () {
                            if (sportApi.openSport) sportApi.openSport();
                        }
                    });
                }).catch(function () {
                    done({ results: [] });
                });
            };
        };
    }

    function makeCall(kind, title) {
        return function () {
            return function (done) {
                var api = window.FusionIptv;
                if (!api || !api.configured || !api.configured()) return done({ results: [] });
                var cfg = api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top' };
                if (!cfg.enabled) return done({ results: [] });
                if (kind === 'fav' && cfg.source === 'recent') return done({ results: [] });
                if (kind === 'recent' && cfg.source === 'fav') return done({ results: [] });
                var p;
                try {
                    p = api.ready();
                } catch (e) {
                    return done({ results: [] });
                }
                Promise.resolve(p).then(function () {
                    var list = kind === 'fav' ? api.favChannels() : api.recentChannels();
                    if (!list || !list.length) return done({ results: [] });
                    var items = list.slice(0, MAX_HOME).map(function (ch) {
                        return {
                            name: ch.name,
                            title: ch.name,
                            params: {
                                createInstance: function () {
                                    return buildCard(ch, list);
                                }
                            }
                        };
                    });
                    done({
                        title: title,
                        results: items,
                        params: {
                            items: {
                                view: items.length,
                                mapping: 'line'
                            }
                        },
                        onMore: function () {
                            if (api.openPlugin) api.openPlugin();
                        }
                    });
                }).catch(function () {
                    done({ results: [] });
                });
            };
        };
    }

    function syncRows() {
        var api = window.FusionIptv;
        var cfg = api && api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top', sportLive: true };
        var bottom = cfg.position === 'bottom';
        if (sportRow) sportRow.index = bottom ? 97 : 0;
        if (favRow) favRow.index = bottom ? 98 : 1;
        if (recentRow) recentRow.index = bottom ? 99 : 2;
    }

    function init() {
        if (inited || window.iptv_home_ready) return;
        if (!window.Lampa || !Lampa.ContentRows || typeof Lampa.ContentRows.add !== 'function') return;
        inited = true;
        window.iptv_home_ready = true;

        if (typeof $ === 'function') {
            $('head').append('<style id="iptvh-css">' + CSS + '</style>');
        }

        sportRow = {
            name: 'fusion_tv_sport_today',
            title: 'Fusion TV - Спорт-центр — Сегодня играют',
            index: 0,
            screen: ['main'],
            call: makeSportCall('Fusion TV - Спорт-центр — Сегодня играют')
        };
        favRow = {
            name: 'fusion_tv_fav',
            title: 'FusionTV — Избранное',
            index: 1,
            screen: ['main'],
            call: makeCall('fav', 'FusionTV — Избранное')
        };
        recentRow = {
            name: 'fusion_tv_recent',
            title: 'FusionTV — Недавние',
            index: 2,
            screen: ['main'],
            call: makeCall('recent', 'FusionTV — Недавние')
        };

        syncRows();
        Lampa.ContentRows.add(sportRow);
        Lampa.ContentRows.add(favRow);
        Lampa.ContentRows.add(recentRow);

        var api = window.FusionIptv;
        if (api && typeof api.onHomeChange === 'function') {
            api.onHomeChange(syncRows);
        }
    }

    window.IptvHome = {
        epgNow: epgNow,
        buildCard: buildCard,
        buildSportCard: buildSportCard,
        syncRows: syncRows,
        init: init
    };

    if (window.Lampa) {
        if (window.appready) init();
        else if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            Lampa.Listener.follow('app', function (e) { if (e && e.type == 'ready') init(); });
        }
    }
})();
