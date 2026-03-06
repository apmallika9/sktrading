/**
 * Kite Connect WebSocket – tick stream for real-time LTP.
 * Uses wss://ws.kite.trade, subscribe by instrument_token, parses LTP mode (8-byte packets).
 * Prices in packet are int32 in paise; we return price in rupees (divide by 100).
 */

const KITE_WS_URL = 'wss://ws.kite.trade';

/**
 * Create a Kite WebSocket client. Connect, subscribe to instrument tokens, receive LTP ticks.
 * Usage:
 *   const ws = createKiteWebSocket(apiKey, accessToken);
 *   ws.setOnTick((instrumentToken, lastPriceRupees) => { ... });
 *   await ws.connect();
 *   ws.subscribe([408065]);
 *   // later: ws.unsubscribe([408065]); ws.disconnect();
 */
export function createKiteWebSocket(apiKey, accessToken) {
  let ws = null;
  let onTickCb = null;
  let subscribedTokens = [];

  function setOnTick(callback) {
    onTickCb = callback;
  }

  function connect() {
    return new Promise((resolve, reject) => {
      if (!apiKey || !accessToken) {
        reject(new Error('api_key and access_token required'));
        return;
      }
      const url = `${KITE_WS_URL}?api_key=${encodeURIComponent(apiKey)}&access_token=${encodeURIComponent(accessToken)}`;
      try {
        const socket = new WebSocket(url);
        socket.binaryType = 'arraybuffer';

        socket.onopen = () => {
          ws = socket;
          if (subscribedTokens.length > 0) {
            try {
              socket.send(JSON.stringify({ a: 'mode', v: ['ltp', subscribedTokens] }));
              socket.send(JSON.stringify({ a: 'subscribe', v: subscribedTokens }));
            } catch (e) {}
            }
          resolve();
        };

        socket.onmessage = (event) => {
          if (typeof event.data === 'string') {
            try {
              const msg = JSON.parse(event.data);
              if (msg.type === 'error' && msg.data) console.warn('[Kite WS]', msg.data);
            } catch (_) {}
            return;
          }
          if (!event.data || !onTickCb) return;
          const buffer = event.data instanceof ArrayBuffer ? event.data : event.data.buffer;
          if (!buffer || buffer.byteLength < 2) return;
          const view = new DataView(buffer);
          const numPackets = view.getInt16(0, true);
          let offset = 2;
          for (let i = 0; i < numPackets && offset + 2 <= buffer.byteLength; i++) {
            const packetLen = view.getInt16(offset, true);
            offset += 2;
            if (packetLen >= 8 && offset + packetLen <= buffer.byteLength) {
              const instrumentToken = view.getInt32(offset, true);
              const lastPricePaise = view.getInt32(offset + 4, true);
              const lastPriceRupees = lastPricePaise / 100;
              try {
                onTickCb(instrumentToken, lastPriceRupees);
              } catch (e) {
                console.warn('[Kite WS] onTick error:', e?.message || e);
              }
            }
            offset += packetLen;
          }
        };

        socket.onerror = (err) => {
          reject(err && err.message ? new Error(err.message) : new Error('WebSocket error'));
        };

        socket.onclose = () => {
          ws = null;
        };
      } catch (e) {
        reject(e);
      }
    });
  }

  function subscribe(tokens) {
    subscribedTokens = Array.isArray(tokens) ? [...tokens] : [tokens];
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ a: 'mode', v: ['ltp', subscribedTokens] }));
        ws.send(JSON.stringify({ a: 'subscribe', v: subscribedTokens }));
      } catch (e) {
        console.warn('[Kite WS] subscribe error:', e?.message || e);
      }
    }
  }

  function unsubscribe(tokens) {
    const toRemove = Array.isArray(tokens) ? tokens : [tokens];
    subscribedTokens = subscribedTokens.filter((t) => !toRemove.includes(t));
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ a: 'unsubscribe', v: toRemove }));
      } catch (e) {}
    }
  }

  function disconnect() {
    if (ws) {
      try {
        ws.close();
      } catch (_) {}
      ws = null;
    }
  }

  function isConnected() {
    return ws != null && ws.readyState === WebSocket.OPEN;
  }

  return {
    setOnTick,
    connect,
    subscribe,
    unsubscribe,
    disconnect,
    isConnected,
  };
}
