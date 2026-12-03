// KUBERLAXMI VPS/CLOUD WHATSAPP GROUP BRIDGE (ALL 10 RULES)
const fs = require('fs');
const path = require('path');
const pino = require('pino');
const axios = require('axios');
const qrcode = require('qrcode-terminal');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { parseGroupChitthi, calcSlipWin } = require('./parser');

const FIREBASE_BASE = process.env.FIREBASE_BASE || 'https://kubera-77fd6-default-rtdb.firebaseio.com/wa_bridge_DEFAULT';
const FIREBASE_QUERY = process.env.FIREBASE_QUERY || '';
const STATE_FILE = path.join(__dirname, 'bridge_local_guard.json');

let guardState = { processedMsgIds: [], deletedMsgIds: [], msgIndex: {}, notifiedKeys: {} };
try {
  if (fs.existsSync(STATE_FILE)) guardState = Object.assign(guardState, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')));
} catch (e) {}
function saveGuard() {
  try {
    guardState.processedMsgIds = guardState.processedMsgIds.slice(-4000);
    guardState.deletedMsgIds = guardState.deletedMsgIds.slice(-4000);
    fs.writeFileSync(STATE_FILE, JSON.stringify(guardState));
  } catch (e) {}
}

let liveCfg = { ownerPhone: '', queueDelayMs: 900, timeOverMsg: 'Time sampla ahe', groups: [] };
let liveMarkets = { date: '', markets: {} };

const actionQueue = [];
let queueBusy = false;
function enqueueAction(fn) {
  return new Promise((resolve) => {
    actionQueue.push({ fn, resolve });
    drainQueue();
  });
}
async function drainQueue() {
  if (queueBusy || actionQueue.length === 0) return;
  queueBusy = true;
  while (actionQueue.length > 0) {
    const task = actionQueue.shift();
    try { await task.fn(); } catch (e) { console.error('WA Queue Err:', e.message); }
    await new Promise(r => setTimeout(r, Math.max(400, Number(liveCfg.queueDelayMs) || 900)));
  }
  queueBusy = false;
}
function sendReaction(sock, jid, key, emoji) {
  return enqueueAction(() => sock.sendMessage(jid, { react: { text: emoji, key } }));
}

function fbUrl(subPath) {
  return FIREBASE_BASE + subPath + '.json' + FIREBASE_QUERY;
}

async function pullCloudConfigAndMarkets() {
  try {
    const [cRes, mRes] = await Promise.all([
      axios.get(fbUrl('/config')),
      axios.get(fbUrl('/live_markets'))
    ]);
    if (cRes.data && typeof cRes.data === 'object') liveCfg = Object.assign(liveCfg, cRes.data);
    if (mRes.data && typeof mRes.data === 'object') liveMarkets = Object.assign(liveMarkets, mRes.data);
  } catch (e) {}
}

function getActiveMarketForEntry() {
  const mkts = Object.values(liveMarkets.markets || {});
  for (const m of mkts) {
    if (m.forceOff) continue;
    if (!m.isOpenOver && !m.openPatti) return { market: m.market, session: 'Open', date: m.date || liveMarkets.date };
    if (m.isOpenOver && !m.isCloseOver && !m.closePatti) return { market: m.market, session: 'Close', date: m.date || liveMarkets.date };
  }
  return null;
}

async function start() {
  await pullCloudConfigAndMarkets();
  setInterval(pullCloudConfigAndMarkets, 8000);

  const { state, saveCreds } = await useMultiFileAuthState(path.join(__dirname, 'wa_auth_session'));
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    auth: state,
    printQRInTerminal: false,
    syncFullHistory: false
  });

  const pairingPhone = String(process.env.PAIRING_PHONE || liveCfg.ownerPhone || '').replace(/[^0-9]/g, '');
  let pairingRequested = false;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if ((qr || connection === 'connecting') && !sock.authState.creds.registered && pairingPhone && !pairingRequested) {
      pairingRequested = true;
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(pairingPhone);
          console.log('\n🔑 WHATSAPP PAIRING CODE (' + pairingPhone + '): ' + code + '\n');
        } catch (e) {
          console.error('Pairing code error:', e.message);
        }
      }, 2000);
    }
    if (qr && !pairingPhone) {
      console.log('\n📱 Scan this QR with your connected WhatsApp number:\n');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      console.log('✅ Kuberlaxmi WhatsApp Bridge Connected!');
      await axios.put(fbUrl('/bridge_status') + (FIREBASE_QUERY ? '&' : '?') + 'print=silent', {
        connected: true,
        phone: sock.user?.id?.split(':')[0] || '',
        heartbeatTs: Date.now()
      }).catch(() => {});
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      await axios.put(fbUrl('/bridge_status') + (FIREBASE_QUERY ? '&' : '?') + 'print=silent', {
        connected: false,
        heartbeatTs: Date.now()
      }).catch(() => {});
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(start, 4000);
      }
    }
  });

  setInterval(async () => {
    if (sock.user) {
      await axios.put(fbUrl('/bridge_status') + (FIREBASE_QUERY ? '&' : '?') + 'print=silent', {
        connected: true,
        phone: sock.user.id.split(':')[0],
        heartbeatTs: Date.now()
      }).catch(() => {});
    }
    await checkTimeOverAndSessionClose(sock);
  }, 15000);

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    const allowedMap = new Map((liveCfg.groups || []).filter(g => g.active).map(g => [g.id, g]));

    for (const msg of messages) {
      try {
        if (!msg.message || msg.key.fromMe) continue;
        const groupId = msg.key.remoteJid;
        if (!groupId || !allowedMap.has(groupId)) continue;

        const msgId = msg.key.id;
        const senderJid = msg.key.participant || msg.participant || '';

        if (msg.message.protocolMessage?.type === 14) continue;
        if (guardState.processedMsgIds.includes(msgId) || guardState.deletedMsgIds.includes(msgId)) continue;
        guardState.processedMsgIds.push(msgId);
        saveGuard();

        const rawText = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();
        if (!rawText) continue;

        const quotedCtx = msg.message.extendedTextMessage?.contextInfo;
        if (/^delete$/i.test(rawText) && quotedCtx?.stanzaId) {
          const targetId = quotedCtx.stanzaId;
          const slip = guardState.msgIndex[targetId];
          if (!slip || slip.status !== 'ACTIVE') continue;
          if (slip.senderJid !== senderJid) continue;
          const mInfo = (liveMarkets.markets || {})[slip.market] || {};
          const isOver = slip.session === 'Close' ? (mInfo.isCloseOver || !!mInfo.closePatti) : (mInfo.isOpenOver || !!mInfo.openPatti);
          if (isOver) continue;

          await sendReaction(sock, groupId, slip.msgKey, '');
          await sendReaction(sock, groupId, slip.msgKey, '🗑️');
          slip.status = 'DELETED';
          guardState.deletedMsgIds.push(targetId);
          saveGuard();
          await axios.patch(fbUrl('/slips/' + slip.slipId) + (FIREBASE_QUERY ? '&' : '?') + 'print=silent', { status: 'DELETED' });
          continue;
        }

        const activeMkt = getActiveMarketForEntry();
        if (!activeMkt) continue;

        const parsed = parseGroupChitthi(rawText, activeMkt.session);
        if (!parsed.valid || !parsed.items.length) {
          await sendReaction(sock, groupId, msg.key, '🚫');
          continue;
        }

        const grpObj = allowedMap.get(groupId);
        const now = new Date();
        const slipObj = {
          slipId: 'WA' + String(Date.now()).slice(-6),
          groupId,
          groupName: grpObj.name || groupId,
          senderJid,
          msgKey: msg.key,
          market: activeMkt.market,
          session: activeMkt.session,
          date: activeMkt.date,
          time: String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0'),
          items: parsed.items,
          rawLines: parsed.rawLines,
          total: parsed.total,
          status: 'ACTIVE',
          createdAtTs: Date.now()
        };

        await axios.put(fbUrl('/slips/' + slipObj.slipId) + (FIREBASE_QUERY ? '&' : '?') + 'print=silent', slipObj);
        guardState.msgIndex[msgId] = slipObj;
        saveGuard();
        await sendReaction(sock, groupId, msg.key, '✅');
      } catch (err) {
        console.error('Msg error:', err.message);
        if (liveCfg.ownerPhone) {
          await enqueueAction(() => sock.sendMessage(liveCfg.ownerPhone + '@s.whatsapp.net', { text: '🚨 Bridge Alert: ' + err.message }));
        }
      }
    }
  });
}

async function checkTimeOverAndSessionClose(sock) {
  const allowedGroups = (liveCfg.groups || []).filter(g => g.active);
  if (!allowedGroups.length) return;
  const mkts = Object.values(liveMarkets.markets || {});
  const d = liveMarkets.date;

  for (const m of mkts) {
    for (const sess of ['Open', 'Close']) {
      const isOver = sess === 'Open' ? m.isOpenOver : m.isCloseOver;
      const tKey = m.market + '_' + d + '_' + sess + '_TIMEOVER';
      if (isOver && !guardState.notifiedKeys[tKey]) {
        guardState.notifiedKeys[tKey] = true;
        saveGuard();
        for (const g of allowedGroups) {
          await enqueueAction(() => sock.sendMessage(g.id, { text: '⏰ *' + m.market.toUpperCase() + ' (' + sess + ')* — ' + (liveCfg.timeOverMsg || 'Time sampla ahe') }));
        }
      }

      const resReady = sess === 'Open' ? (m.openPatti && m.openPatti.length === 3) : (m.closePatti && m.closePatti.length === 3);
      const cKey = m.market + '_' + d + '_' + sess + '_CLOSEHISAB';
      if (resReady && !guardState.notifiedKeys[cKey]) {
        guardState.notifiedKeys[cKey] = true;
        saveGuard();
        const sRes = await axios.get(fbUrl('/slips')).catch(() => ({ data: {} }));
        const allSlips = Object.values(sRes.data || {}).filter(s => s && s.date === d && s.market === m.market && s.status !== 'DELETED');

        for (const g of allowedGroups) {
          const gSlips = allSlips.filter(s => s.groupId === g.id);
          let totDhanda = 0, totWin = 0;
          for (const sl of gSlips) {
            totDhanda += Number(sl.total) || 0;
            const w = calcSlipWin(sl, { openPatti: m.openPatti, closePatti: m.closePatti });
            if (w > 0) {
              totWin += w;
              if (sl.msgKey) await sendReaction(sock, g.id, sl.msgKey, '🏆');
            }
          }
          const net = totDhanda - totWin;
          const summary =
            '📊 *' + m.market.toUpperCase() + ' (' + sess + ') — GROUP HISAB*\n' +
            'ग्रुप: ' + g.name + ' | तारीख: ' + d + '\n' +
            '━━━━━━━━━━━━━━━━━━\n' +
            '• एकूण चिट्ठ्या: ' + gSlips.length + '\n' +
            '• एकूण धंदा (जमा): *₹' + totDhanda.toLocaleString('en-IN') + '*\n' +
            '• विनिंग पेमेंट (देणे): *₹' + totWin.toLocaleString('en-IN') + '*\n' +
            '• निव्वळ हिशोब: *' + (net >= 0 ? '+' : '-') + '₹' + Math.abs(net).toLocaleString('en-IN') + '*';
          await enqueueAction(() => sock.sendMessage(g.id, { text: summary }));
        }
      }
    }
  }
}

start();
