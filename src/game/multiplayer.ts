import { BattlefieldId, EnvTime, Faction, GameMode, MpFirePacket, MpPlayerMeta, MpStatePacket, PlayerUnitType } from '../types';

export interface MpClientCallbacks {
  onRoomUpdate: (code: string | null, hostId: string, players: MpPlayerMeta[], mapId?: BattlefieldId, envTime?: EnvTime, mode?: GameMode) => void;
  onRemoteState: (p: MpStatePacket) => void;
  onRemoteFire: (f: MpFirePacket) => void;
  onPlayerLeft: (id: string, name: string) => void;
  onTakeDamage: (fromId: string, fromName: string, damage: number) => void;
  onKillEvent: (killerName: string, victimName: string, players: MpPlayerMeta[]) => void;
  onChat: (name: string, team: Faction, text: string) => void;
  onError: (msg: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private clientId = '';
  private roomCode: string | null = null;
  private hostId = '';
  private players: MpPlayerMeta[] = [];
  private pingMs = 0;
  private pingTimer: number | null = null;
  private connected = false;

  constructor(private cb: MpClientCallbacks) {}

  isConnected(): boolean {
    return this.connected;
  }

  getRoomCode(): string | null {
    return this.roomCode;
  }

  getClientId(): string {
    return this.clientId;
  }

  getPing(): number {
    return this.pingMs;
  }

  getPlayers(): MpPlayerMeta[] {
    return this.players;
  }

  isHost(): boolean {
    return !!this.clientId && this.clientId === this.hostId;
  }

  private getWsUrl(): string {
    const customUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_MP_WS_URL;
    if (customUrl) return customUrl;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      try {
        const ws = new WebSocket(this.getWsUrl());
        this.ws = ws;
        const timeout = setTimeout(() => {
          reject(new Error('Online relay not active on this static host. All single-player & mission modes work 100%!'));
        }, 3500);

        ws.onopen = () => {
          clearTimeout(timeout);
          this.connected = true;
          this.cb.onConnectionChange(true);
          this.startPing();
          resolve();
        };

        ws.onmessage = (ev) => this.handleMessage(ev.data);

        ws.onclose = () => {
          this.connected = false;
          this.roomCode = null;
          this.players = [];
          this.stopPing();
          this.cb.onConnectionChange(false);
          this.cb.onRoomUpdate(null, '', []);
        };

        ws.onerror = () => {
          clearTimeout(timeout);
          this.cb.onError('Could not connect to multiplayer relay.');
          reject(new Error('WebSocket error'));
        };
      } catch (e) {
        reject(e);
      }
    });
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', t: performance.now() });
    }, 3000);
  }

  private stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(obj: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  private handleMessage(raw: string) {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === 'welcome') {
      this.clientId = msg.id;
    } else if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
    } else if (msg.type === 'room_joined' || msg.type === 'room_update') {
      this.roomCode = msg.code || this.roomCode;
      this.hostId = msg.hostId;
      this.players = msg.players || [];
      this.cb.onRoomUpdate(this.roomCode, this.hostId, this.players, msg.mapId, msg.envTime, msg.mode);
    } else if (msg.type === 'player_joined') {
      this.players = msg.players || [];
      this.cb.onRoomUpdate(this.roomCode, this.hostId, this.players);
      this.cb.onChat('SYSTEM', 'ally', `${msg.name} joined the battlefield!`);
    } else if (msg.type === 'player_left') {
      this.hostId = msg.hostId;
      this.players = msg.players || [];
      this.cb.onRoomUpdate(this.roomCode, this.hostId, this.players);
      this.cb.onPlayerLeft(msg.id, msg.name);
    } else if (msg.type === 'player_state') {
      this.cb.onRemoteState(msg as MpStatePacket);
    } else if (msg.type === 'remote_fire') {
      this.cb.onRemoteFire(msg as MpFirePacket);
    } else if (msg.type === 'take_damage') {
      this.cb.onTakeDamage(msg.fromId, msg.fromName, msg.damage);
    } else if (msg.type === 'kill_event') {
      this.players = msg.players || this.players;
      this.cb.onKillEvent(msg.killerName, msg.victimName, this.players);
    } else if (msg.type === 'chat') {
      this.cb.onChat(msg.name, msg.team, msg.text);
    } else if (msg.type === 'error') {
      this.cb.onError(msg.message);
    }
  }

  async createRoom(name: string, team: Faction, unitType: PlayerUnitType, mapId: BattlefieldId, envTime: EnvTime, mode: GameMode) {
    await this.ensureConnected();
    this.send({ type: 'create_room', name, team, unitType, mapId, envTime, mode });
  }

  async joinRoom(code: string, name: string, team: Faction, unitType: PlayerUnitType) {
    await this.ensureConnected();
    this.send({ type: 'join_room', code: code.toUpperCase(), name, team, unitType });
  }

  leaveRoom() {
    this.send({ type: 'leave_room' });
    this.roomCode = null;
    this.players = [];
    this.cb.onRoomUpdate(null, '', []);
  }

  updateMeta(name: string, team: Faction, unitType: PlayerUnitType, mapId?: BattlefieldId, envTime?: EnvTime, mode?: GameMode) {
    if (!this.roomCode) return;
    this.send({ type: 'update_meta', name, team, unitType, mapId, envTime, mode });
  }

  sendState(state: Omit<MpStatePacket, 'id' | 'name' | 'team'>) {
    if (!this.roomCode) return;
    this.send({ type: 'state', ...state });
  }

  sendFire(fire: Omit<MpFirePacket, 'id' | 'team'>) {
    if (!this.roomCode) return;
    this.send({ type: 'fire', ...fire });
  }

  sendHitPlayer(targetId: string, damage: number) {
    if (!this.roomCode) return;
    this.send({ type: 'hit_player', targetId, damage });
  }

  sendKilled(killerId: string, killerName: string) {
    if (!this.roomCode) return;
    this.send({ type: 'player_killed', killerId, killerName });
  }

  sendChat(text: string) {
    if (!this.roomCode) return;
    this.send({ type: 'chat', text });
  }
}
