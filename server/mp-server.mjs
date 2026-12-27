import { WebSocketServer } from 'ws';
import http from 'http';

/**
 * Lightweight room-based multiplayer relay for Operation Thunder.
 * Handles rooms, teams, player state snapshots, weapon fire, hits, kills, chat & map sync.
 */
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  return code;
}

export function attachMultiplayerRelay(wss) {
  /** @type {Map<string, { code: string, hostId: string, mapId: string, envTime: string, mode: string, clients: Map<string, any> }>} */
  const rooms = new Map();
  let nextClientId = 1;

  function safeSend(ws, obj) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  function broadcast(room, obj, exceptId = null) {
    const raw = JSON.stringify(obj);
    for (const [cid, c] of room.clients) {
      if (cid === exceptId) continue;
      if (c.ws.readyState === 1) c.ws.send(raw);
    }
  }

  function serializePlayers(room) {
    const list = [];
    for (const [id, c] of room.clients) {
      list.push({ id, name: c.name, team: c.team, unitType: c.unitType, kills: c.kills, deaths: c.deaths });
    }
    return list;
  }

  function removeClient(clientId) {
    for (const [code, room] of rooms) {
      if (!room.clients.has(clientId)) continue;
      const c = room.clients.get(clientId);
      room.clients.delete(clientId);
      if (room.clients.size === 0) {
        rooms.delete(code);
      } else {
        if (room.hostId === clientId) {
          room.hostId = room.clients.keys().next().value;
        }
        broadcast(room, {
          type: 'player_left',
          id: clientId,
          name: c.name,
          hostId: room.hostId,
          players: serializePlayers(room),
        });
      }
      break;
    }
  }

  wss.on('connection', (ws) => {
    const clientId = `p_${nextClientId++}`;
    /** @type {any} */
    let currentRoom = null;
    let clientMeta = {
      ws,
      id: clientId,
      name: `SOLDIER-${nextClientId}`,
      team: 'ally',
      unitType: 'soldier',
      kills: 0,
      deaths: 0,
    };

    safeSend(ws, { type: 'welcome', id: clientId });

    ws.on('message', (buf) => {
      let msg;
      try {
        msg = JSON.parse(buf.toString());
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        safeSend(ws, { type: 'pong', t: msg.t });
        return;
      }

      if (msg.type === 'create_room') {
        removeClient(clientId);
        let code = makeRoomCode();
        while (rooms.has(code)) code = makeRoomCode();
        clientMeta.name = String(msg.name || 'COMMANDER').slice(0, 18);
        clientMeta.team = msg.team === 'enemy' ? 'enemy' : 'ally';
        clientMeta.unitType = msg.unitType || 'tank';
        clientMeta.kills = 0;
        clientMeta.deaths = 0;
        const room = {
          code,
          hostId: clientId,
          mapId: msg.mapId || 'monsoon',
          envTime: msg.envTime || 'day',
          mode: msg.mode || 'tank',
          clients: new Map([[clientId, clientMeta]]),
        };
        rooms.set(code, room);
        currentRoom = room;
        safeSend(ws, {
          type: 'room_joined',
          code,
          hostId: room.hostId,
          mapId: room.mapId,
          envTime: room.envTime,
          mode: room.mode,
          players: serializePlayers(room),
        });
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          safeSend(ws, { type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.clients.size >= 12) {
          safeSend(ws, { type: 'error', message: 'Room is full (max 12 players).' });
          return;
        }
        removeClient(clientId);
        clientMeta.name = String(msg.name || 'OPERATIVE').slice(0, 18);
        clientMeta.team = msg.team === 'enemy' ? 'enemy' : 'ally';
        clientMeta.unitType = msg.unitType || 'tank';
        clientMeta.kills = 0;
        clientMeta.deaths = 0;
        room.clients.set(clientId, clientMeta);
        currentRoom = room;

        safeSend(ws, {
          type: 'room_joined',
          code,
          hostId: room.hostId,
          mapId: room.mapId,
          envTime: room.envTime,
          mode: room.mode,
          players: serializePlayers(room),
        });
        broadcast(
          room,
          {
            type: 'player_joined',
            id: clientId,
            name: clientMeta.name,
            team: clientMeta.team,
            players: serializePlayers(room),
          },
          clientId
        );
        return;
      }

      if (msg.type === 'leave_room') {
        removeClient(clientId);
        currentRoom = null;
        return;
      }

      if (!currentRoom) return;

      if (msg.type === 'update_meta') {
        if (typeof msg.name === 'string') clientMeta.name = msg.name.slice(0, 18);
        if (msg.team === 'ally' || msg.team === 'enemy') clientMeta.team = msg.team;
        if (typeof msg.unitType === 'string') clientMeta.unitType = msg.unitType;
        if (currentRoom.hostId === clientId) {
          if (typeof msg.mapId === 'string') currentRoom.mapId = msg.mapId;
          if (typeof msg.envTime === 'string') currentRoom.envTime = msg.envTime;
          if (typeof msg.mode === 'string') currentRoom.mode = msg.mode;
        }
        broadcast(currentRoom, {
          type: 'room_update',
          hostId: currentRoom.hostId,
          mapId: currentRoom.mapId,
          envTime: currentRoom.envTime,
          mode: currentRoom.mode,
          players: serializePlayers(currentRoom),
        });
        return;
      }

      if (msg.type === 'state') {
        broadcast(
          currentRoom,
          {
            type: 'player_state',
            id: clientId,
            name: clientMeta.name,
            team: clientMeta.team,
            unitType: msg.unitType,
            x: msg.x,
            y: msg.y,
            z: msg.z,
            yaw: msg.yaw,
            turretYaw: msg.turretYaw,
            hp: msg.hp,
            maxHp: msg.maxHp,
            speed: msg.speed,
            boosting: msg.boosting,
          },
          clientId
        );
        return;
      }

      if (msg.type === 'fire') {
        broadcast(
          currentRoom,
          {
            type: 'remote_fire',
            id: clientId,
            team: clientMeta.team,
            kind: msg.kind,
            x: msg.x,
            y: msg.y,
            z: msg.z,
            vx: msg.vx,
            vy: msg.vy,
            vz: msg.vz,
          },
          clientId
        );
        return;
      }

      if (msg.type === 'hit_player') {
        const target = currentRoom.clients.get(msg.targetId);
        if (target) {
          safeSend(target.ws, {
            type: 'take_damage',
            fromId: clientId,
            fromName: clientMeta.name,
            damage: Number(msg.damage) || 10,
            isHeadshot: !!msg.isHeadshot,
          });
        }
        return;
      }

      if (msg.type === 'player_killed') {
        clientMeta.deaths++;
        const killer = currentRoom.clients.get(msg.killerId);
        if (killer) killer.kills++;
        broadcast(currentRoom, {
          type: 'kill_event',
          victimId: clientId,
          victimName: clientMeta.name,
          killerId: msg.killerId,
          killerName: killer ? killer.name : msg.killerName || 'OPFOR',
          players: serializePlayers(currentRoom),
        });
        return;
      }

      if (msg.type === 'chat') {
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        broadcast(currentRoom, {
          type: 'chat',
          id: clientId,
          name: clientMeta.name,
          team: clientMeta.team,
          text,
        });
      }
    });

    ws.on('close', () => {
      removeClient(clientId);
      currentRoom = null;
    });
  });

  return rooms;
}

// Allow running standalone via `node server/mp-server.mjs`
const isMain = process.argv[1] && process.argv[1].endsWith('mp-server.mjs');
if (isMain) {
  const port = Number(process.env.MP_PORT || 5176);
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'operation-thunder-mp' }));
  });
  const wss = new WebSocketServer({ server, path: '/ws' });
  attachMultiplayerRelay(wss);
  server.listen(port, '0.0.0.0', () => {
    console.log(`[Operation Thunder MP] WebSocket relay listening on ws://0.0.0.0:${port}/ws`);
  });
}
