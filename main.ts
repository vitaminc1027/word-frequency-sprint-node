const fs = require('node:fs');

function run() {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

  const files = fs.readdirSync(inputDir);
  let inFile = '';
  for (let i = 0; i < files.length; i++) {
    if (files[i].endsWith('.in')) {
      inFile = files[i];
      break;
    }
  }
  if (!inFile) throw new Error('No .in file found');

  const id = inFile.slice(0, -3);
  const buf = fs.readFileSync(inputDir + '/' + inFile);
  const n = buf.length;
  const u8 = new Uint8Array(buf.buffer, buf.byteOffset, n);

  let cap = n <= 4096 ? 1024 : n <= 65536 ? 16384 : 262144;
  let mask = cap - 1;
  let maxWords = cap >>> 1;

  let slots = new Int32Array(cap);
  let wordOff = new Int32Array(maxWords);
  let wordLen = new Int32Array(maxWords);
  let wordCnt = new Int32Array(maxWords);
  let wordHash = new Int32Array(maxWords);
  let numWords = 0;

  function grow() {
    const newCap = cap << 1;
    const newMask = newCap - 1;
    const newMax = newCap >>> 1;
    const newSlots = new Int32Array(newCap);

    const newOff = new Int32Array(newMax);
    const newLen = new Int32Array(newMax);
    const newCnt = new Int32Array(newMax);
    const newHash = new Int32Array(newMax);

    newOff.set(wordOff);
    newLen.set(wordLen);
    newCnt.set(wordCnt);
    newHash.set(wordHash);

    for (let wid = 1; wid <= numWords; wid++) {
      const h = newHash[wid];
      let s = (h ^ (h >>> 16)) & newMask;
      while (newSlots[s] !== 0) s = (s + 1) & newMask;
      newSlots[s] = wid;
    }

    cap = newCap;
    mask = newMask;
    maxWords = newMax;
    slots = newSlots;
    wordOff = newOff;
    wordLen = newLen;
    wordCnt = newCnt;
    wordHash = newHash;
  }

  let i = 0;
  while (i < n) {
    while (i < n && u8[i] < 97) i++;
    if (i >= n) break;

    const start = i;
    let h = 0x811c9dc5 | 0;
    while (i < n) {
      const b = u8[i];
      if (b < 97) break;
      h = Math.imul(h ^ b, 0x9e3779b1);
      i++;
    }
    const len = i - start;

    let s = (h ^ (h >>> 16)) & mask;
    while (true) {
      const wid = slots[s];
      if (wid === 0) {
        if (numWords + 1 >= maxWords) {
          grow();
          s = (h ^ (h >>> 16)) & mask;
          while (slots[s] !== 0) s = (s + 1) & mask;
        }
        const nextId = ++numWords;
        slots[s] = nextId;
        wordOff[nextId] = start;
        wordLen[nextId] = len;
        wordCnt[nextId] = 1;
        wordHash[nextId] = h;
        break;
      }
      if (wordHash[wid] === h && wordLen[wid] === len) {
        const o = wordOff[wid];
        if (u8[o] === u8[start] && u8[o + len - 1] === u8[start + len - 1]) {
          let eq = true;
          for (let k = 1; k < len - 1; k++) {
            if (u8[o + k] !== u8[start + k]) {
              eq = false;
              break;
            }
          }
          if (eq) {
            wordCnt[wid]++;
            break;
          }
        }
      }
      s = (s + 1) & mask;
    }
  }

  function cmpWord(idA, idB) {
    const oA = wordOff[idA];
    const oB = wordOff[idB];
    const lA = wordLen[idA];
    const lB = wordLen[idB];
    const minL = lA < lB ? lA : lB;
    for (let k = 0; k < minL; k++) {
      const d = u8[oA + k] - u8[oB + k];
      if (d !== 0) return d;
    }
    return lA - lB;
  }

  const topId = new Int32Array(10);
  const topCnt = new Int32Array(10);
  let topLen = 0;

  for (let wid = 1; wid <= numWords; wid++) {
    const c = wordCnt[wid];
    if (topLen < 10) {
      let pos = topLen;
      while (
        pos > 0 &&
        (c > topCnt[pos - 1] || (c === topCnt[pos - 1] && cmpWord(wid, topId[pos - 1]) < 0))
      ) {
        topId[pos] = topId[pos - 1];
        topCnt[pos] = topCnt[pos - 1];
        pos--;
      }
      topId[pos] = wid;
      topCnt[pos] = c;
      topLen++;
    } else {
      const lastC = topCnt[9];
      if (c > lastC || (c === lastC && cmpWord(wid, topId[9]) < 0)) {
        let pos = 9;
        while (
          pos > 0 &&
          (c > topCnt[pos - 1] || (c === topCnt[pos - 1] && cmpWord(wid, topId[pos - 1]) < 0))
        ) {
          topId[pos] = topId[pos - 1];
          topCnt[pos] = topCnt[pos - 1];
          pos--;
        }
        topId[pos] = wid;
        topCnt[pos] = c;
      }
    }
  }

  let out = '';
  for (let k = 0; k < topLen; k++) {
    const wid = topId[k];
    out += buf.toString('latin1', wordOff[wid], wordOff[wid] + wordLen[wid]) + ' ' + topCnt[k] + '\n';
  }

  fs.writeFileSync(outputDir + '/' + id + '.out', out);
}

run();
