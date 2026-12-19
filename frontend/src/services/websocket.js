/**
 * WebSocket service:
 * - Single-use ticket handshake (never exposes raw JWT in URL)
 * - Resets _destroyed on connect() so re-login works cleanly
 * - Exponential backoff reconnect
 */
import api, { resolveWsBase } from '../lib/axios';

class WebSocketService {
  constructor() {
    this.ws = null;
    this.listeners = {};
    this.reconnectDelay = 1000;
    this.maxDelay = 30000;
    this._destroyed = false;
    this._reconnectTimer = null;
    this._connecting = false;
  }

  async connect() {
    this._destroyed = false;
    if (
      this._connecting ||
      this.ws?.readyState === WebSocket.OPEN ||
      this.ws?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    this._connecting = true;
    try {
      const { data } = await api.post('auth/ws-ticket');
      if (this._destroyed) return;

      const wsBase = resolveWsBase();
      const socket = new WebSocket(`${wsBase}/ws?ticket=${encodeURIComponent(data.ticket)}`);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectDelay = 1000;
        this._emit('open');
      };

      socket.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type) this._emit(msg.type, msg);
          this._emit('message', msg);
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onclose = () => {
        if (this.ws === socket) this.ws = null;
        this._scheduleReconnect();
      };

      socket.onerror = () => socket.close();
    } catch {
      this._scheduleReconnect();
    } finally {
      this._connecting = false;
    }
  }

  _scheduleReconnect() {
    if (this._destroyed || this._reconnectTimer) return;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxDelay);
  }

  disconnect() {
    this._destroyed = true;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  sendMessage(data) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  addListener(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    if (!this.listeners[event].includes(cb)) {
      this.listeners[event].push(cb);
    }
  }

  removeListener(event, cb) {
    this.listeners[event] = (this.listeners[event] || []).filter((f) => f !== cb);
  }

  _emit(event, data) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }
}

export const websocketService = new WebSocketService();
