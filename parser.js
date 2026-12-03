// KUBERLAXMI WHATSAPP GROUP PARSER + TOTAL VERIFIER + WINNING EVALUATOR
const SP_BY_ANK = {"0": ["127", "136", "145", "190", "235", "280", "370", "389", "460", "479", "569", "578"], "1": ["128", "137", "146", "236", "245", "290", "380", "470", "489", "560", "579", "678"], "2": ["129", "138", "147", "156", "237", "246", "345", "390", "480", "570", "589", "679"], "3": ["120", "139", "148", "157", "238", "247", "256", "346", "490", "580", "670", "689"], "4": ["130", "149", "158", "167", "239", "248", "257", "347", "356", "590", "680", "789"], "5": ["140", "159", "168", "230", "249", "258", "267", "348", "357", "456", "690", "780"], "6": ["123", "150", "169", "178", "240", "259", "268", "349", "358", "367", "457", "790"], "7": ["124", "160", "179", "250", "269", "278", "340", "359", "368", "458", "467", "890"], "8": ["125", "134", "170", "189", "260", "279", "350", "369", "378", "459", "468", "567"], "9": ["126", "135", "180", "234", "270", "289", "360", "379", "450", "469", "478", "568"]};
const DP_BY_ANK = {"0": ["118", "226", "244", "299", "334", "488", "550", "668", "677"], "1": ["119", "155", "100", "227", "335", "344", "399", "588", "669"], "2": ["110", "228", "255", "200", "336", "499", "660", "688", "778"], "3": ["166", "229", "337", "355", "300", "445", "599", "779", "788"], "4": ["112", "220", "266", "338", "446", "455", "400", "699", "770"], "5": ["113", "122", "177", "339", "366", "447", "500", "799", "889"], "6": ["114", "277", "330", "448", "466", "556", "600", "880", "899"], "7": ["115", "133", "188", "223", "377", "449", "557", "566", "700"], "8": ["116", "224", "233", "288", "440", "477", "558", "800", "990"], "9": ["117", "144", "199", "225", "388", "559", "577", "667", "900"]};
const TP_ALL = ["111", "222", "333", "444", "555", "666", "777", "888", "999", "000"];
const ALL_SP = Object.values(SP_BY_ANK).flat();
const ALL_DP = Object.values(DP_BY_ANK).flat();
const ALL_PATTIS = [...ALL_SP, ...ALL_DP, ...TP_ALL];
const CD_PATTI_10 = ['123','234','345','456','567','678','789','890','120','190'];
const CUT_MAP = {'0':'5','5':'0','1':'6','6':'1','2':'7','7':'2','3':'8','8':'3','4':'9','9':'4'};

function sortPattiMatka(str) {
  const order = {'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'0':10};
  return String(str).split('').sort((a,b) => order[a] - order[b]).join('');
}
function getAnkOfPatti(p) {
  return String(p).split('').reduce((a,b) => a + parseInt(b,10), 0) % 10;
}
function getPattiFamily(patti) {
  const norm = sortPattiMatka(patti);
  const digits = norm.split('');
  const options = digits.map(d => [d, CUT_MAP[d]]);
  const fam = new Set();
  for (let a of options[0]) for (let b of options[1]) for (let c of options[2]) fam.add(sortPattiMatka(a + b + c));
  return Array.from(fam);
}
function generateMotor(digitsStr, allowDP = false) {
  const unique = Array.from(new Set(digitsStr.split('')));
  const results = new Set();
  const n = unique.length;
  if (!allowDP) {
    for (let i=0; i<n; i++) for (let j=i+1; j<n; j++) for (let k=j+1; k<n; k++) results.add(sortPattiMatka(unique[i]+unique[j]+unique[k]));
  } else {
    for (let i=0; i<n; i++) for (let j=0; j<n; j++) { if (i !== j) results.add(sortPattiMatka(unique[i]+unique[i]+unique[j])); }
  }
  return Array.from(results);
}

function parseGroupChitthi(rawText, defaultSess = 'Open') {
  const rawLines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (rawLines.length === 0) return { valid: false, reason: 'EMPTY' };

  let declaredTotal = null;
  const betLines = [];

  for (const ln of rawLines) {
    const totMatch = ln.match(/^(?:total|tot|एकूण|जमा)\s*[-:=]?\s*(\d+(?:\.\d+)?)$/i);
    if (totMatch) {
      declaredTotal = parseFloat(totMatch[1]);
    } else {
      betLines.push(ln);
    }
  }

  if (betLines.length === 0) return { valid: false, reason: 'NO_BETS' };

  const items = [];
  const seenKeys = new Set();

  for (const origLine of betLines) {
    let s = origLine.toLowerCase();
    let isOtc = false;
    if (s.startsWith('otc ')) { isOtc = true; s = s.slice(4).trim(); }
    else if (s.endsWith(' otc')) { isOtc = true; s = s.slice(0, -4).trim(); }

    const m = s.match(/^(.+?)\s*[-=*]\s*(\d+(?:\.\d+)?)$/);
    if (!m) return { valid: false, reason: 'INVALID_LINE_FORMAT: ' + origLine };

    let body = m[1].trim();
    const amt = parseFloat(m[2]);
    if (!amt || amt <= 0) return { valid: false, reason: 'INVALID_AMT: ' + origLine };

    let tag = 'auto';
    const tagMatch = body.match(/^(sp|dp|tp|spdp|spdpt|dpt|ff|family|ca|spc|dpc|dptc|abr|abrcut|cd|cp|ch|uch|sangam)\s+(.+)$/) ||
                     body.match(/^(.+?)\s+(sp|dp|tp|spdp|spdpt|dpt|ff|family|ca|spc|dpc|dptc|abr|abrcut|cd|cp|ch|uch|sangam)$/);
    if (tagMatch) {
      if (/^(sp|dp|tp|spdp|spdpt|dpt|ff|family|ca|spc|dpc|dptc|abr|abrcut|cd|cp|ch|uch|sangam)$/.test(tagMatch[1])) {
        tag = tagMatch[1]; body = tagMatch[2].trim();
      } else {
        body = tagMatch[1].trim(); tag = tagMatch[2];
      }
    } else if (/^cd$/.test(body)) {
      tag = 'cd'; body = 'ALL';
    }

    const tokens = body.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
    const lineItems = [];

    for (const tok of tokens) {
      const clean = tok.replace(/[xX*]/g, '.');
      if (tag === 'cd') {
        const list = clean === 'ALL' ? CD_PATTI_10 : CD_PATTI_10.filter(p => clean.split('').some(d => p.includes(d)));
        (list.length ? list : CD_PATTI_10).forEach(p => lineItems.push({ patti: p, amt, subType: 'CD Patti' }));
        continue;
      }
      if (clean.includes('.')) {
        const pts = clean.split('.');
        if (pts.length === 2 && /^\d{3}$/.test(pts[0]) && /^\d{3}$/.test(pts[1])) {
          if (sortPattiMatka(pts[0]) !== pts[0] || sortPattiMatka(pts[1]) !== pts[1]) return { valid: false, reason: 'NON_ASCENDING_SANGAM' };
          lineItems.push({ patti: pts[0], closePatti: pts[1], amt, subType: 'Sangam' });
          if (isOtc && pts[0] !== pts[1]) lineItems.push({ patti: pts[1], closePatti: pts[0], amt, subType: 'Sangam' });
        } else if (pts.length >= 2 && /^\d{3}$/.test(pts[0]) && pts.slice(1).every(x => /^\d+$/.test(x))) {
          if (sortPattiMatka(pts[0]) !== pts[0]) return { valid: false, reason: 'NON_ASCENDING_CH' };
          pts.slice(1).join('').split('').forEach(cd => lineItems.push({ patti: pts[0], closeAnk: cd, amt, subType: 'Chavkada' }));
        } else if (pts.length >= 2 && /^\d{3}$/.test(pts[pts.length - 1]) && pts.slice(0, -1).every(x => /^\d+$/.test(x))) {
          const pt = pts[pts.length - 1];
          if (sortPattiMatka(pt) !== pt) return { valid: false, reason: 'NON_ASCENDING_UCH' };
          pts.slice(0, -1).join('').split('').forEach(oa => lineItems.push({ openAnk: oa, patti: pt, amt, subType: 'Ulta Chavkada' }));
        } else {
          return { valid: false, reason: 'INVALID_COMBO: ' + tok };
        }
        continue;
      }

      if (!/^\d+$/.test(clean)) return { valid: false, reason: 'INVALID_NUM: ' + tok };

      if (tag === 'auto') {
        if (clean.length === 1) lineItems.push({ ank: clean, amt, subType: 'Single' });
        else if (clean.length === 2) lineItems.push({ jodi: clean, amt, subType: 'Bracket' });
        else if (clean.length === 3) {
          if (sortPattiMatka(clean) !== clean) return { valid: false, reason: 'NON_ASCENDING_PATTI: ' + clean };
          lineItems.push({ patti: clean, amt, subType: 'Patti' });
        } else return { valid: false, reason: 'INVALID_LEN: ' + clean };
      } else if (tag === 'sp' && clean.length === 1) {
        (SP_BY_ANK[parseInt(clean, 10)] || []).forEach(p => lineItems.push({ patti: p, amt, subType: 'SP' }));
      } else if (tag === 'dp' && clean.length === 1) {
        (DP_BY_ANK[parseInt(clean, 10)] || []).forEach(p => lineItems.push({ patti: p, amt, subType: 'DP' }));
      } else if (tag === 'spdp' && clean.length === 1) {
        const d = parseInt(clean, 10);
        [...(SP_BY_ANK[d]||[]), ...(DP_BY_ANK[d]||[])].forEach(p => lineItems.push({ patti: p, amt, subType: 'SPDP' }));
      } else if (tag === 'spdpt' && clean.length === 1) {
        const d = parseInt(clean, 10);
        const tp = TP_ALL.filter(t => getAnkOfPatti(t) === d);
        [...(SP_BY_ANK[d]||[]), ...(DP_BY_ANK[d]||[]), ...tp].forEach(p => lineItems.push({ patti: p, amt, subType: 'SPDPT' }));
      } else if ((tag === 'ff' || tag === 'family') && clean.length === 3) {
        if (sortPattiMatka(clean) !== clean) return { valid: false, reason: 'NON_ASCENDING_FAMILY' };
        getPattiFamily(clean).forEach(p => lineItems.push({ patti: p, amt, subType: 'Family' }));
      } else if (tag === 'mpsp' && clean.length >= 4) {
        generateMotor(clean, false).forEach(p => lineItems.push({ patti: p, amt, subType: 'MPSP' }));
      } else if (tag === 'mpdp' && clean.length >= 3) {
        generateMotor(clean, true).forEach(p => lineItems.push({ patti: p, amt, subType: 'MPDP' }));
      } else if (tag === 'abr' && clean.length === 1) {
        const d = parseInt(clean, 10), cd = parseInt(CUT_MAP[String(d)], 10);
        [d, cd].forEach(a => [...(SP_BY_ANK[a]||[]), ...(DP_BY_ANK[a]||[]), ...TP_ALL.filter(t => getAnkOfPatti(t) === a)].forEach(p => lineItems.push({ patti: p, amt, subType: 'ABR' })));
      } else if (tag === 'abrcut' && clean.length === 1) {
        const d = parseInt(clean, 10), cd = parseInt(CUT_MAP[String(d)], 10);
        [d, cd].forEach(a => (SP_BY_ANK[a]||[]).forEach(p => lineItems.push({ patti: p, amt, subType: 'ABR Cut' })));
      } else if ((tag === 'ca' || tag === 'spc' || tag === 'dpc') && clean.length >= 1) {
        const digits = Array.from(new Set(clean.split('')));
        const pool = tag === 'spc' ? ALL_SP : tag === 'dpc' ? ALL_DP : ALL_PATTIS;
        pool.filter(p => digits.every(d => p.includes(d))).forEach(p => lineItems.push({ patti: p, amt, subType: tag.toUpperCase() }));
      } else if (tag === 'cp' && clean.length >= 1) {
        ALL_PATTIS.filter(p => clean.split('').every(ch => p.includes(ch))).forEach(p => lineItems.push({ patti: p, amt, subType: 'CP' }));
      } else {
        return { valid: false, reason: 'UNSUPPORTED_TAG_COMBO: ' + origLine };
      }
    }

    if (lineItems.length === 0) return { valid: false, reason: 'NO_EXPANDED_ITEMS' };

    for (const it of lineItems) {
      const k = [it.subType, it.ank||'', it.jodi||'', it.patti||'', it.closePatti||'', it.closeAnk||'', it.openAnk||''].join('|');
      if (seenKeys.has(k)) return { valid: false, reason: 'DUPLICATE_IN_SLIP: ' + k };
      seenKeys.add(k);
      if (isOtc && it.subType !== 'Sangam') {
        items.push({ ...it, itemSess: 'Open', subType: 'OTC ' + it.subType, rawSourceLine: origLine });
        items.push({ ...it, itemSess: 'Close', subType: 'OTC ' + it.subType, rawSourceLine: origLine });
      } else {
        items.push({ ...it, itemSess: defaultSess, rawSourceLine: origLine });
      }
    }
  }

  const computedTotal = items.reduce((sum, x) => sum + (Number(x.amt) || 0), 0);
  if (declaredTotal !== null && Math.abs(declaredTotal - computedTotal) > 0.01) {
    return { valid: false, reason: 'TOTAL_MISMATCH' };
  }

  return { valid: true, items, total: computedTotal, rawLines: betLines };
}

function calcSlipWin(slip, res) {
  if (!res || (!res.openPatti && !res.closePatti)) return 0;
  const openP = res.openPatti || '';
  const closeP = res.closePatti || '';
  const openA = openP.length === 3 ? String(getAnkOfPatti(openP)) : '';
  const closeA = closeP.length === 3 ? String(getAnkOfPatti(closeP)) : '';
  let win = 0;
  (slip.items || []).forEach(it => {
    const sub = String(it.subType || '');
    const isSpec = sub === 'Sangam' || sub === 'Chavkada' || sub === 'Ulta Chavkada';
    const sess = it.itemSess || slip.session || 'Open';
    if (!isSpec && sess === 'Open' && openP) {
      if (it.ank === openA) win += it.amt * 9;
      if (it.patti === openP) win += it.amt * (ALL_SP.includes(openP) ? 150 : ALL_DP.includes(openP) ? 300 : 700);
    }
    if (!isSpec && sess === 'Close' && closeP) {
      if (it.ank === closeA) win += it.amt * 9;
      if (it.patti === closeP) win += it.amt * (ALL_SP.includes(closeP) ? 150 : ALL_DP.includes(closeP) ? 300 : 700);
    }
    if (it.jodi && openA && closeA && it.jodi === (openA + closeA)) win += it.amt * 90;
    if (sub === 'Sangam' && openP && closeP && it.patti === openP && it.closePatti === closeP) win += it.amt * 15000;
    if (sub === 'Chavkada' && openP && closeA && it.patti === openP && it.closeAnk === closeA) win += it.amt * 1200;
    if (sub === 'Ulta Chavkada' && openA && closeP && it.openAnk === openA && it.patti === closeP) win += it.amt * 1200;
  });
  return win;
}

module.exports = { parseGroupChitthi, calcSlipWin };
