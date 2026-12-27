'use strict';

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const GAME_LIST = [
    { id: 'neon-rally', name: 'Neon Rally', category: 'RACING', players: 'Up to 4 players', description: 'Drift, dodge, and own the neon highway.', icon: '🏎️', thumb: 'linear-gradient(135deg,#7654a0,#e9828e)' },
    { id: 'cosmic-dodge', name: 'Cosmic Dodge', category: 'ACTION', players: 'Up to 4 players', description: 'Survive the asteroid field and top the score.', icon: '✦', thumb: 'linear-gradient(135deg,#325a9e,#9a75d6)' },
    { id: 'paddle-arena', name: 'Paddle Arena', category: 'PARTY', players: '2 players', description: 'A fast duel. First to seven wins.', icon: '◉', thumb: 'linear-gradient(135deg,#2d847e,#6b9ec5)' },
    { id: 'quiz-clash', name: 'Quiz Clash', category: 'PARTY', players: 'Up to 8 players', description: 'Fast questions. Faster fingers.', icon: '?', thumb: 'linear-gradient(135deg,#754b9c,#bd76a7)' }
  ];
  const QUESTIONS = [
    { q: 'Which planet is known as the Red Planet?', a: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1 },
    { q: 'How many sides does a hexagon have?', a: ['Five', 'Seven', 'Six', 'Eight'], correct: 2 },
    { q: 'Which animal is the largest mammal?', a: ['Blue whale', 'Elephant', 'Giraffe', 'Orca'], correct: 0 },
    { q: 'What is the fastest land animal?', a: ['Lion', 'Horse', 'Cheetah', 'Ostrich'], correct: 2 },
    { q: 'Which ocean is the largest?', a: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], correct: 3 }
  ];
  const state = {
    mode: 'home', selectedGame: 'neon-rally', roomCode: '', hostPeer: null, hostReady: false,
    connections: new Map(), players: new Map(), controllerPeer: null, controllerConn: null,
    controllerName: 'Player', controllerId: null, activeGame: null, toastTimer: null,
    engine: null, keys: Object.create(null), localInput: Object.create(null), controllerInput: Object.create(null)
  };

  const views = { home: $('#homeView'), host: $('#hostView'), controller: $('#controllerView') };
  const gameById = id => GAME_LIST.find(game => game.id === id) || GAME_LIST[0];
  const safeText = (element, value) => { if (element) element.textContent = String(value); };
  const showToast = message => {
    const toast = $('#toast');
    safeText(toast, message);
    toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  };
  const showView = mode => {
    state.mode = mode;
    Object.entries(views).forEach(([key, view]) => view.classList.toggle('active', key === mode));
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const randomCode = () => {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < 6; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    return code;
  };
  const getRoomPeerId = code => `airdeck${String(code).toLowerCase()}`;
  const getRoomUrl = code => `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}`;
  const getHostStatus = (text, good = false) => {
    safeText($('#hostConnectionText'), text.toUpperCase());
    const dot = $('.host-connection .live-dot');
    if (dot) dot.style.background = good ? '#7cf0c4' : '#ffbd88';
  };

  function renderGames() {
    const query = ($('#gameSearch')?.value || '').trim().toLowerCase();
    const filter = $('.filter-chip.active')?.dataset.filter || 'all';
    let visible = 0;
    $$('.game-card').forEach(card => {
      const game = gameById(card.dataset.game);
      const matches = (filter === 'all' || card.dataset.category === filter) && `${game.name} ${game.category} ${game.description}`.toLowerCase().includes(query);
      card.classList.toggle('hidden', !matches);
      if (matches) visible += 1;
    });
    $('#emptyGames')?.classList.toggle('hidden', visible !== 0);
  }

  function populatePicker() {
    const picker = $('#pickerGrid');
    picker.replaceChildren();
    GAME_LIST.forEach(game => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'picker-option';
      const art = document.createElement('span');
      art.className = 'picker-art';
      art.style.background = game.thumb;
      art.textContent = game.icon;
      const copy = document.createElement('span');
      const name = document.createElement('b');
      const desc = document.createElement('small');
      name.textContent = game.name;
      desc.textContent = game.players;
      copy.append(name, desc);
      button.append(art, copy);
      button.addEventListener('click', () => {
        state.selectedGame = game.id;
        $('#gamePickerModal').classList.add('hidden');
        updateSelectedGame();
        showToast(`${game.name} selected`);
      });
      picker.append(button);
    });
  }

  function updateSelectedGame() {
    const game = gameById(state.selectedGame);
    safeText($('#selectedGameName'), game.name);
    safeText($('#selectedGamePlayers'), game.players);
    safeText($('#selectedGameThumb'), game.icon);
    safeText($('#liveGameName'), game.name.toUpperCase());
  }

  function setJoinUrl(code) {
    const url = getRoomUrl(code);
    safeText($('#joinUrlText'), url);
    const qr = $('#qrCode');
    qr.replaceChildren();
    if (window.QRCode) {
      try { new window.QRCode(qr, { text: url, width: 135, height: 135, colorDark: '#09111f', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M }); }
      catch (error) { qr.textContent = 'QR unavailable'; }
    } else {
      qr.textContent = 'QR unavailable';
    }
  }

  function renderPlayers() {
    const list = $('#playerList');
    list.replaceChildren();
    const players = Array.from(state.players.values());
    safeText($('#playerCount'), `${players.length} / 8`);
    safeText($('#livePlayerCount'), `${players.length} PLAYERS`);
    if (!players.length) {
      const waiting = document.createElement('div');
      waiting.className = 'waiting-player';
      const plus = document.createElement('span');
      plus.className = 'player-placeholder';
      plus.textContent = '+';
      const text = document.createElement('span');
      text.textContent = 'Waiting for players...';
      waiting.append(plus, text);
      list.append(waiting);
      safeText($('#lobbyNotice'), 'Waiting for the first player to connect. You can also start a solo test.');
    } else {
      players.forEach((player, index) => {
        const chip = document.createElement('div');
        chip.className = 'joined-player';
        const avatar = document.createElement('span');
        avatar.className = 'player-avatar';
        avatar.textContent = String(player.name || 'P').trim().charAt(0).toUpperCase();
        const name = document.createElement('span');
        name.textContent = player.name || `Player ${index + 1}`;
        chip.append(avatar, name);
        list.append(chip);
      });
      safeText($('#lobbyNotice'), `${players.length} player${players.length === 1 ? '' : 's'} connected. Ready when you are.`);
    }
  }

  function closeHostPeer() {
    if (state.engine?.raf) cancelAnimationFrame(state.engine.raf);
    state.engine = null;
    state.connections.forEach(conn => { try { conn.close(); } catch (_) { /* ignore disconnect cleanup */ } });
    state.connections.clear();
    state.players.clear();
    if (state.hostPeer) {
      try { state.hostPeer.destroy(); } catch (_) { /* ignore peer cleanup */ }
    }
    state.hostPeer = null;
    state.hostReady = false;
  }

  function hostRoom(gameId) {
    closeControllerPeer();
    closeHostPeer();
    state.selectedGame = gameId || state.selectedGame;
    state.roomCode = randomCode();
    updateSelectedGame();
    safeText($('#roomCodeDisplay'), state.roomCode);
    safeText($('#miniRoomCode'), state.roomCode);
    setJoinUrl(state.roomCode);
    $('#lobbyPanel').classList.remove('hidden');
    $('#hostGamePanel').classList.add('hidden');
    $('#launchGameBtn').disabled = false;
    renderPlayers();
    showView('host');
    getHostStatus('Starting room');

    if (!window.Peer) {
      getHostStatus('Connection library unavailable');
      safeText($('#lobbyNotice'), 'The online connection library did not load. Refresh this page and try again.');
      return;
    }
    try {
      const peer = new window.Peer(getRoomPeerId(state.roomCode), { debug: 0 });
      state.hostPeer = peer;
      peer.on('open', () => {
        state.hostReady = true;
        getHostStatus('Room is online', true);
        safeText($('#lobbyNotice'), 'Room is online. Scan the QR code or enter the room code on your phone.');
      });
      peer.on('connection', conn => {
        if (state.players.size >= 8) { conn.on('open', () => conn.send({ type: 'room-full' })); conn.on('open', () => conn.close()); return; }
        state.connections.set(conn.peer, conn);
        conn.on('open', () => {
          const id = conn.peer;
          const player = { id, name: 'Player', input: Object.create(null), score: 0, lane: state.players.size % 4 };
          state.players.set(id, player);
          conn.send({ type: 'welcome', roomCode: state.roomCode, gameId: state.selectedGame, slot: state.players.size });
          renderPlayers();
        });
        conn.on('data', data => handleHostPacket(conn, data));
        conn.on('close', () => removePlayer(conn.peer));
        conn.on('error', () => removePlayer(conn.peer));
      });
      peer.on('disconnected', () => getHostStatus('Reconnecting'));
      peer.on('error', error => {
        const message = error?.type === 'unavailable-id' ? 'Room code collision. Create a new room.' : 'Could not open online room. Try refreshing.';
        getHostStatus('Connection issue');
        safeText($('#lobbyNotice'), message);
        console.error('Host peer error:', error);
      });
    } catch (error) {
      getHostStatus('Connection issue');
      safeText($('#lobbyNotice'), 'Could not start the online connection. Check your network and refresh.');
      console.error('Host setup error:', error);
    }
  }

  function removePlayer(peerId) {
    state.connections.delete(peerId);
    state.players.delete(peerId);
    renderPlayers();
  }

  function handleHostPacket(conn, packet) {
    if (!packet || typeof packet !== 'object') return;
    const player = state.players.get(conn.peer);
    if (!player) return;
    if (packet.type === 'hello') {
      const name = String(packet.name || 'Player').trim().slice(0, 14) || 'Player';
      player.name = name;
      conn.send({ type: 'welcome', roomCode: state.roomCode, gameId: state.selectedGame, slot: Math.max(1, Array.from(state.players.keys()).indexOf(conn.peer) + 1) });
      renderPlayers();
    } else if (packet.type === 'input' && packet.input && typeof packet.input === 'object') {
      const allowed = ['left', 'right', 'up', 'down', 'gas', 'brake', 'thrust', 'fire', 'a', 'b', 'x', 'y'];
      const input = Object.create(null);
      allowed.forEach(key => { input[key] = Boolean(packet.input[key]); });
      player.input = input;
    } else if (packet.type === 'quiz-answer' && state.engine?.gameId === 'quiz-clash') {
      const answer = Number(packet.answer);
      if (Number.isInteger(answer) && answer >= 0 && answer <= 3) submitQuizAnswer(player.id, answer);
    }
  }

  function broadcastToPlayers(packet) {
    state.connections.forEach(conn => {
      if (conn.open) {
        try { conn.send(packet); } catch (error) { console.warn('Could not send to player:', error); }
      }
    });
  }

  function closeControllerPeer() {
    if (state.controllerConn) {
      try { state.controllerConn.close(); } catch (_) { /* ignore cleanup */ }
    }
    if (state.controllerPeer) {
      try { state.controllerPeer.destroy(); } catch (_) { /* ignore cleanup */ }
    }
    state.controllerPeer = null;
    state.controllerConn = null;
    state.controllerInput = Object.create(null);
  }

  function openControllerView(code = '') {
    closeHostPeer();
    showView('controller');
    $('#controllerJoinPanel').classList.remove('hidden');
    $('#controllerPadPanel').classList.add('hidden');
    $('#controllerCode').value = code.toUpperCase();
    $('#joinError').textContent = '';
  }

  function connectController(code, name) {
    const normalizedCode = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (normalizedCode.length !== 6) {
      safeText($('#joinError'), 'Enter the 6-character room code.');
      return;
    }
    if (!window.Peer) {
      safeText($('#joinError'), 'Connection library did not load. Refresh and try again.');
      return;
    }
    closeControllerPeer();
    const playerName = String(name || 'Player').trim().slice(0, 14) || 'Player';
    state.controllerName = playerName;
    state.roomCode = normalizedCode;
    safeText($('#joinError'), 'Connecting to room…');
    $('#joinForm button[type="submit"]').disabled = true;
    try {
      const peer = new window.Peer({ debug: 0 });
      state.controllerPeer = peer;
      peer.on('open', () => {
        const conn = peer.connect(getRoomPeerId(normalizedCode), { reliable: true });
        state.controllerConn = conn;
        conn.on('open', () => {
          conn.send({ type: 'hello', name: playerName });
          $('#controllerJoinPanel').classList.add('hidden');
          $('#controllerPadPanel').classList.remove('hidden');
          safeText($('#controllerPlayerName'), playerName.toUpperCase());
          safeText($('#controllerRoomLabel'), `ROOM ${normalizedCode}`);
          safeText($('#controllerGameStatus'), 'CONNECTED TO ROOM');
          safeText($('#controllerGameName'), 'Waiting for host…');
          safeText($('#controllerInstruction'), 'Keep this page open. Your game controls will appear when the host starts.');
          renderControllerControls(null);
          try { localStorage.setItem('airdeck-player-name', playerName); } catch (_) { /* storage optional */ }
          $('#joinForm button[type="submit"]').disabled = false;
        });
        conn.on('data', packet => handleControllerPacket(packet));
        conn.on('close', () => controllerDisconnected('The host ended the room.'));
        conn.on('error', () => controllerDisconnected('Connection lost. Rejoin using the room code.'));
      });
      peer.on('error', error => {
        console.error('Controller peer error:', error);
        $('#joinForm button[type="submit"]').disabled = false;
        safeText($('#joinError'), error?.type === 'peer-unavailable' ? 'Room not found. Check the code and try again.' : 'Could not connect. Check the code and network.');
      });
    } catch (error) {
      console.error('Controller setup error:', error);
      $('#joinForm button[type="submit"]').disabled = false;
      safeText($('#joinError'), 'Could not start the connection. Refresh and try again.');
    }
  }

  function controllerDisconnected(message) {
    closeControllerPeer();
    $('#controllerJoinPanel').classList.remove('hidden');
    $('#controllerPadPanel').classList.add('hidden');
    safeText($('#joinError'), message);
  }

  function handleControllerPacket(packet) {
    if (!packet || typeof packet !== 'object') return;
    if (packet.type === 'welcome') {
      safeText($('#controllerGameStatus'), 'CONNECTED · ROOM ' + state.roomCode);
    } else if (packet.type === 'game-start') {
      const game = gameById(packet.gameId);
      safeText($('#controllerGameName'), game.name);
      safeText($('#controllerGameStatus'), 'NOW PLAYING');
      const instructions = {
        'neon-rally': 'Steer left or right. Hold GAS to build speed. Avoid traffic.',
        'cosmic-dodge': 'Move your ship, dodge asteroids, and hold FIRE to shoot.',
        'paddle-arena': 'Move your paddle up and down. First to seven points wins.',
        'quiz-clash': 'Choose the correct answer as quickly as you can.'
      };
      safeText($('#controllerInstruction'), instructions[game.id] || 'Use the controls below to play.');
      renderControllerControls(game.id);
    } else if (packet.type === 'game-end') {
      safeText($('#controllerGameStatus'), 'MATCH ENDED');
      safeText($('#controllerGameName'), 'Back to the lobby');
      safeText($('#controllerInstruction'), 'Stay connected. The host may start another game.');
      renderControllerControls(null);
    } else if (packet.type === 'room-full') {
      controllerDisconnected('This room is full.');
    }
  }

  function sendControllerInput() {
    if (state.controllerConn?.open) {
      try { state.controllerConn.send({ type: 'input', input: state.controllerInput }); } catch (error) { console.warn('Input send failed:', error); }
    }
  }

  function setControllerAction(action, pressed) {
    if (!action) return;
    if (state.activeGame === 'quiz-clash' && pressed && ['a', 'b', 'x', 'y'].includes(action)) {
      const answerMap = { a: 0, b: 1, x: 2, y: 3 };
      if (state.controllerConn?.open) state.controllerConn.send({ type: 'quiz-answer', answer: answerMap[action] });
      const button = $(`[data-action="${action}"]`, $('#controllerControls'));
      button?.classList.add('pressed');
      setTimeout(() => button?.classList.remove('pressed'), 180);
      return;
    }
    state.controllerInput[action] = pressed;
    const button = $(`[data-action="${action}"]`, $('#controllerControls'));
    button?.classList.toggle('pressed', pressed);
    sendControllerInput();
  }

  function renderControllerControls(gameId) {
    state.activeGame = gameId;
    const controls = $('#controllerControls');
    controls.replaceChildren();
    controls.className = 'controller-controls';
    if (!gameId) {
      controls.classList.add('idle-controls');
      const orbit = document.createElement('div'); orbit.className = 'controller-idle-orbit';
      const phone = document.createElement('div'); phone.className = 'idle-phone'; phone.textContent = '▣';
      const title = document.createElement('b'); title.textContent = 'You’re connected.';
      const sub = document.createElement('span'); sub.textContent = 'Waiting for the host to start.';
      controls.append(orbit, phone, title, sub);
      return;
    }
    const button = (action, label, aria) => {
      const element = document.createElement('button');
      element.type = 'button'; element.className = 'pad-btn'; element.dataset.action = action;
      element.setAttribute('aria-label', aria || label); element.textContent = label;
      element.addEventListener('pointerdown', event => { event.preventDefault(); try { element.setPointerCapture(event.pointerId); } catch (_) { /* capture optional */ } setControllerAction(action, true); });
      const release = event => { event.preventDefault(); setControllerAction(action, false); };
      element.addEventListener('pointerup', release);
      element.addEventListener('pointercancel', release);
      element.addEventListener('lostpointercapture', () => setControllerAction(action, false));
      element.addEventListener('contextmenu', event => event.preventDefault());
      return element;
    };
    if (gameId === 'quiz-clash') {
      controls.classList.add('quiz-controls');
      [['a', 'A'], ['b', 'B'], ['x', 'C'], ['y', 'D']].forEach(([action, label]) => controls.append(button(action, label, `Answer ${label}`)));
    } else {
      const dpad = document.createElement('div'); dpad.className = 'dpad';
      const actions = gameId === 'paddle-arena' ? [['up', '↑'], ['down', '↓']] : gameId === 'neon-rally' ? [['left', '←'], ['right', '→']] : [['up', '↑'], ['left', '←'], ['right', '→'], ['down', '↓']];
      actions.forEach(([action, label]) => dpad.append(button(action, label)));
      controls.append(dpad);
      if (gameId === 'neon-rally') {
        controls.classList.add('race-controls');
        const actionsBox = document.createElement('div'); actionsBox.className = 'action-pad';
        actionsBox.append(button('brake', 'BRAKE'), button('gas', 'GAS'));
        controls.append(actionsBox);
      } else if (gameId === 'cosmic-dodge') {
        const actionsBox = document.createElement('div'); actionsBox.className = 'action-pad';
        actionsBox.append(button('thrust', 'GO'), button('fire', 'FIRE'));
        controls.append(actionsBox);
      }
    }
  }

  function startGame() {
    const game = gameById(state.selectedGame);
    $('#lobbyPanel').classList.add('hidden');
    $('#hostGamePanel').classList.remove('hidden');
    safeText($('#liveGameName'), game.name.toUpperCase());
    broadcastToPlayers({ type: 'game-start', gameId: game.id });
    initGameEngine(game.id);
  }

  function endGame() {
    if (state.engine?.raf) cancelAnimationFrame(state.engine.raf);
    state.engine = null;
    $('#hostGamePanel').classList.add('hidden');
    $('#lobbyPanel').classList.remove('hidden');
    broadcastToPlayers({ type: 'game-end' });
  }

  function togglePause() {
    if (!state.engine) return;
    state.engine.paused = !state.engine.paused;
    const overlay = $('#gameOverlay');
    overlay.classList.toggle('hidden', !state.engine.paused);
    safeText(overlay, state.engine.paused ? 'PAUSED' : '');
  }

  function activePlayers() {
    const players = Array.from(state.players.values());
    if (players.length) return players.slice(0, 8);
    return [{ id: 'host-local', name: 'HOST', input: state.localInput, lane: 0, score: 0 }];
  }

  function initGameEngine(gameId) {
    const canvas = $('#gameCanvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) { showToast('Canvas is not supported by this browser.'); return; }
    const engine = {
      gameId, ctx, canvas, raf: 0, paused: false, last: 0, elapsed: 0, scroll: 0,
      obstacles: [], spawnTimer: 0, bullets: [], asteroids: [], ball: null, scores: [0, 0],
      paddles: [0.5, 0.5], questionIndex: 0, questionTimer: 0, answers: new Map(),
      ships: new Map(), flash: 0, randomSeed: 1
    };
    state.engine = engine;
    if (gameId === 'paddle-arena') engine.ball = { x: 0.5, y: 0.5, vx: 0.39, vy: 0.22, radius: 0.012 };
    if (gameId === 'cosmic-dodge') {
      for (let i = 0; i < 22; i += 1) engine.asteroids.push(makeAsteroid(Math.random() * 1600, Math.random() * 900));
    }
    engine.last = performance.now();
    const render = now => {
      if (state.engine !== engine) return;
      const dt = Math.min(0.05, Math.max(0, (now - engine.last) / 1000));
      engine.last = now;
      if (!engine.paused) {
        engine.elapsed += dt;
        updateGame(engine, dt);
      }
      drawGame(engine);
      engine.raf = requestAnimationFrame(render);
    };
    engine.raf = requestAnimationFrame(render);
  }

  function makeAsteroid(x, y) {
    return { x, y, r: 12 + Math.random() * 24, vx: (Math.random() - 0.5) * 30, vy: 25 + Math.random() * 55, spin: Math.random() * Math.PI * 2, rot: (Math.random() - 0.5) * 1.5 };
  }

  function updateGame(engine, dt) {
    const players = activePlayers();
    if (engine.gameId === 'neon-rally') updateRally(engine, players, dt);
    else if (engine.gameId === 'cosmic-dodge') updateCosmic(engine, players, dt);
    else if (engine.gameId === 'paddle-arena') updatePong(engine, players, dt);
    else if (engine.gameId === 'quiz-clash') updateQuiz(engine, players, dt);
    engine.flash = Math.max(0, engine.flash - dt * 2.5);
  }

  function updateRally(engine, players, dt) {
    engine.scroll += dt * 260;
    engine.spawnTimer -= dt;
    if (engine.spawnTimer <= 0) {
      engine.obstacles.push({ lane: Math.floor(Math.random() * 4), y: -60, type: Math.random() > 0.6 ? 'barrier' : 'cone' });
      engine.spawnTimer = 0.8 + Math.random() * 0.6;
    }
    engine.obstacles.forEach(obstacle => { obstacle.y += dt * 285; });
    engine.obstacles = engine.obstacles.filter(obstacle => obstacle.y < 980);
    players.forEach((player, index) => {
      const input = player.input || {};
      if (!Number.isFinite(player.lane)) player.lane = index % 4;
      player.moveCooldown = Math.max(0, (player.moveCooldown || 0) - dt);
      if (player.moveCooldown <= 0 && (input.left || input.right || state.keys.ArrowLeft || state.keys.ArrowRight)) {
        const move = input.left || state.keys.ArrowLeft ? -1 : 1;
        player.lane = Math.max(0, Math.min(3, player.lane + move));
        player.moveCooldown = 0.22;
      }
      player.speed = Math.max(0.45, Math.min(1.45, (player.speed || 0.6) + ((input.gas || state.keys.Space) ? dt * 1.5 : -dt * 0.65) - ((input.brake) ? dt * 1.4 : 0)));
      player.score = (player.score || 0) + dt * player.speed * 10;
      engine.obstacles.forEach(obstacle => {
        if (obstacle.lane === player.lane && obstacle.y > 710 && obstacle.y < 790 && !obstacle.hitFor?.includes(player.id)) {
          obstacle.hitFor = obstacle.hitFor || [];
          obstacle.hitFor.push(player.id);
          player.speed = 0.45;
          engine.flash = 0.8;
        }
      });
    });
  }

  function updateCosmic(engine, players, dt) {
    players.forEach((player, index) => {
      let ship = engine.ships.get(player.id);
      if (!ship) { ship = { x: 800 + (index - (players.length - 1) / 2) * 150, y: 690, angle: -Math.PI / 2, cooldown: 0, score: 0 }; engine.ships.set(player.id, ship); }
      const input = player.input || {};
      if (input.left || state.keys.ArrowLeft) ship.angle -= dt * 2.5;
      if (input.right || state.keys.ArrowRight) ship.angle += dt * 2.5;
      if (input.thrust || input.up || state.keys.ArrowUp) { ship.x += Math.cos(ship.angle) * dt * 210; ship.y += Math.sin(ship.angle) * dt * 210; }
      if (input.down || state.keys.ArrowDown) { ship.x -= Math.cos(ship.angle) * dt * 90; ship.y -= Math.sin(ship.angle) * dt * 90; }
      ship.x = (ship.x + 1600) % 1600; ship.y = Math.max(100, Math.min(850, ship.y));
      ship.cooldown = Math.max(0, ship.cooldown - dt);
      if ((input.fire || input.a || state.keys.Space) && ship.cooldown <= 0) {
        engine.bullets.push({ x: ship.x + Math.cos(ship.angle) * 25, y: ship.y + Math.sin(ship.angle) * 25, vx: Math.cos(ship.angle) * 580, vy: Math.sin(ship.angle) * 580, owner: player.id });
        ship.cooldown = 0.22;
      }
    });
    engine.bullets.forEach(bullet => { bullet.x += bullet.vx * dt; bullet.y += bullet.vy * dt; });
    engine.bullets = engine.bullets.filter(bullet => bullet.x > -20 && bullet.x < 1620 && bullet.y > -20 && bullet.y < 920);
    engine.asteroids.forEach(asteroid => { asteroid.x += asteroid.vx * dt; asteroid.y += asteroid.vy * dt; asteroid.spin += asteroid.rot * dt; if (asteroid.y > 940) { asteroid.y = -30; asteroid.x = Math.random() * 1600; } if (asteroid.x < -50) asteroid.x = 1650; if (asteroid.x > 1650) asteroid.x = -50; });
    engine.bullets.forEach(bullet => engine.asteroids.forEach(asteroid => { if (Math.hypot(bullet.x - asteroid.x, bullet.y - asteroid.y) < asteroid.r + 8) { asteroid.y = -60; asteroid.x = Math.random() * 1600; const player = players.find(item => item.id === bullet.owner); if (player) player.score = (player.score || 0) + 10; bullet.y = -1000; } }));
  }

  function updatePong(engine, players, dt) {
    const ball = engine.ball;
    const leftInput = players[0]?.input || {};
    const rightInput = players[1]?.input || {};
    if (leftInput.up || state.keys.ArrowUp) engine.paddles[0] = Math.max(0.13, engine.paddles[0] - dt * 0.8);
    if (leftInput.down || state.keys.ArrowDown) engine.paddles[0] = Math.min(0.87, engine.paddles[0] + dt * 0.8);
    if (players.length > 1) {
      if (rightInput.up) engine.paddles[1] = Math.max(0.13, engine.paddles[1] - dt * 0.8);
      if (rightInput.down) engine.paddles[1] = Math.min(0.87, engine.paddles[1] + dt * 0.8);
    } else {
      engine.paddles[1] += (ball.y - engine.paddles[1]) * Math.min(1, dt * 2.5);
    }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.y < 0.025 || ball.y > 0.975) ball.vy *= -1;
    if (ball.x < 0.055 && Math.abs(ball.y - engine.paddles[0]) < 0.13) { ball.x = 0.055; ball.vx = Math.abs(ball.vx) * 1.04; ball.vy += (ball.y - engine.paddles[0]) * 0.8; }
    if (ball.x > 0.945 && Math.abs(ball.y - engine.paddles[1]) < 0.13) { ball.x = 0.945; ball.vx = -Math.abs(ball.vx) * 1.04; ball.vy += (ball.y - engine.paddles[1]) * 0.8; }
    if (ball.x < 0) { engine.scores[1] += 1; resetBall(ball, -1); }
    if (ball.x > 1) { engine.scores[0] += 1; resetBall(ball, 1); }
    if (engine.scores[0] >= 7 || engine.scores[1] >= 7) { engine.paused = true; const overlay = $('#gameOverlay'); overlay.classList.remove('hidden'); safeText(overlay, engine.scores[0] >= 7 ? 'PLAYER 1 WINS' : 'PLAYER 2 WINS'); }
  }

  function resetBall(ball, direction) { ball.x = 0.5; ball.y = 0.5; ball.vx = 0.38 * direction; ball.vy = (Math.random() - 0.5) * 0.45; }

  function updateQuiz(engine, players, dt) {
    engine.questionTimer += dt;
    if (engine.questionTimer > 12) {
      engine.questionIndex = (engine.questionIndex + 1) % QUESTIONS.length;
      engine.questionTimer = 0;
      engine.answers.clear();
    }
  }

  function submitQuizAnswer(playerId, answer) {
    const engine = state.engine;
    if (!engine || engine.gameId !== 'quiz-clash') return;
    if (!engine.answers.has(playerId)) engine.answers.set(playerId, { answer, time: performance.now() });
  }

  function drawGame(engine) {
    const { ctx, gameId } = engine;
    ctx.save();
    if (gameId === 'neon-rally') drawRally(ctx, engine);
    else if (gameId === 'cosmic-dodge') drawCosmic(ctx, engine);
    else if (gameId === 'paddle-arena') drawPong(ctx, engine);
    else if (gameId === 'quiz-clash') drawQuiz(ctx, engine);
    ctx.restore();
  }

  function drawRally(ctx, engine) {
    const sky = ctx.createLinearGradient(0, 0, 0, 900); sky.addColorStop(0, '#152451'); sky.addColorStop(.55, '#643e78'); sky.addColorStop(1, '#ee8c91');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1600, 900);
    ctx.fillStyle = '#ffd0a2'; ctx.shadowColor = '#ffb5a6'; ctx.shadowBlur = 65; ctx.beginPath(); ctx.arc(1250, 205, 85, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    drawRallyCity(ctx);
    ctx.fillStyle = '#263257'; ctx.beginPath(); ctx.moveTo(0, 560); ctx.lineTo(480, 410); ctx.lineTo(1120, 410); ctx.lineTo(1600, 560); ctx.lineTo(1600, 900); ctx.lineTo(0, 900); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0d1830'; ctx.beginPath(); ctx.moveTo(500, 410); ctx.lineTo(1100, 410); ctx.lineTo(1600, 900); ctx.lineTo(0, 900); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(226,236,255,.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(500, 410); ctx.lineTo(0, 900); ctx.moveTo(1100, 410); ctx.lineTo(1600, 900); ctx.stroke();
    for (let lane = 1; lane < 4; lane += 1) {
      const xTop = 500 + lane * 150; const xBottom = lane * 400;
      ctx.strokeStyle = 'rgba(218,229,255,.36)'; ctx.lineWidth = 4; ctx.setLineDash([30, 33]); ctx.lineDashOffset = -engine.scroll * .8;
      ctx.beginPath(); ctx.moveTo(xTop, 410); ctx.lineTo(xBottom, 900); ctx.stroke(); ctx.setLineDash([]);
    }
    engine.obstacles.forEach(obstacle => {
      const scale = .45 + obstacle.y / 900;
      const x = 500 + obstacle.lane * 150 + (obstacle.lane - 1.5) * (obstacle.y / 900) * 100;
      ctx.save(); ctx.translate(x, obstacle.y); ctx.scale(scale, scale);
      ctx.fillStyle = '#ffb178'; ctx.shadowColor = '#ff8b8b'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(18, 23); ctx.lineTo(-18, 23); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff1d1'; ctx.fillRect(-7, 6, 14, 5); ctx.restore();
    });
    const players = activePlayers();
    players.forEach((player, index) => {
      const lane = Number.isFinite(player.lane) ? player.lane : index % 4;
      const x = 300 + lane * 333; const y = 700 + index * 22;
      drawCar(ctx, x, y, index);
      ctx.font = '700 17px "DM Sans"'; ctx.fillStyle = '#f2f6ff'; ctx.textAlign = 'center'; ctx.fillText(player.name || `P${index + 1}`, x, y + 87);
      ctx.font = '600 14px "DM Sans"'; ctx.fillStyle = '#a2f1e3'; ctx.fillText(`${Math.floor(player.score || 0)} PTS`, x, y + 109);
    });
    drawHud(ctx, 'NEON RALLY', 'DODGE THE TRAFFIC', engine.elapsed);
    if (engine.flash > 0) { ctx.fillStyle = `rgba(255,95,124,${engine.flash * .18})`; ctx.fillRect(0, 0, 1600, 900); }
  }

  function drawRallyCity(ctx) {
    const colors = ['#202e58', '#29325f', '#1a2a52'];
    for (let i = 0; i < 34; i += 1) {
      const x = i * 49 - 20; const height = 80 + (i * 37 % 130);
      ctx.fillStyle = colors[i % colors.length]; ctx.fillRect(x, 410 - height, 39, height);
      ctx.fillStyle = 'rgba(159,213,242,.2)';
      for (let row = 0; row < Math.floor(height / 24); row += 1) for (let col = 0; col < 2; col += 1) ctx.fillRect(x + 8 + col * 15, 420 - height + row * 22, 5, 7);
    }
  }

  function drawCar(ctx, x, y, index) {
    const colors = ['#6cf0dc', '#ff9eb2', '#a7a0ff', '#ffd083', '#83beff'];
    const color = colors[index % colors.length];
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 45, 54, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10192d'; ctx.fillRect(-48, 7, 18, 44); ctx.fillRect(30, 7, 18, 44);
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 21;
    ctx.beginPath(); ctx.moveTo(-42, 17); ctx.lineTo(-28, -22); ctx.quadraticCurveTo(0, -42, 28, -22); ctx.lineTo(42, 17); ctx.lineTo(35, 44); ctx.lineTo(-35, 44); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#182b45'; ctx.beginPath(); ctx.moveTo(-22, -18); ctx.lineTo(22, -18); ctx.lineTo(31, 8); ctx.lineTo(-31, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ffff'; ctx.fillRect(-31, 28, 13, 5); ctx.fillRect(18, 28, 13, 5);
    ctx.restore();
  }

  function drawCosmic(ctx, engine) {
    const bg = ctx.createRadialGradient(800, 400, 30, 800, 400, 900); bg.addColorStop(0, '#283d79'); bg.addColorStop(.55, '#111e45'); bg.addColorStop(1, '#070d21');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1600, 900);
    for (let i = 0; i < 130; i += 1) { const x = (i * 157 + engine.elapsed * (10 + i % 18)) % 1600; const y = (i * 83) % 900; ctx.fillStyle = `rgba(211,232,255,${.2 + (i % 5) * .1})`; ctx.fillRect(x, y, i % 7 === 0 ? 3 : 1.5, i % 7 === 0 ? 3 : 1.5); }
    ctx.strokeStyle = 'rgba(120,176,255,.13)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(800, 450, 340, 0, Math.PI * 2); ctx.stroke();
    engine.asteroids.forEach(asteroid => {
      ctx.save(); ctx.translate(asteroid.x, asteroid.y); ctx.rotate(asteroid.spin);
      ctx.fillStyle = '#68739b'; ctx.strokeStyle = '#c3c6e8'; ctx.lineWidth = 3;
      ctx.beginPath(); for (let i = 0; i < 9; i += 1) { const a = i / 9 * Math.PI * 2; const r = asteroid.r * (.78 + .22 * Math.sin(i * 3.1)); const x = Math.cos(a) * r; const y = Math.sin(a) * r; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    });
    engine.bullets.forEach(b => { ctx.fillStyle = '#9df7ed'; ctx.shadowColor = '#77f5e4'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; });
    const players = activePlayers();
    players.forEach((player, index) => {
      const ship = engine.ships.get(player.id); if (!ship) return;
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.angle + Math.PI / 2);
      ctx.shadowColor = '#7de9ff'; ctx.shadowBlur = 25; ctx.fillStyle = ['#a6f6e6', '#b7a7ff', '#ffb3c6', '#ffd38d'][index % 4];
      ctx.beginPath(); ctx.moveTo(0, -31); ctx.lineTo(25, 25); ctx.lineTo(0, 15); ctx.lineTo(-25, 25); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#203d62'; ctx.beginPath(); ctx.arc(0, 2, 8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.textAlign = 'center'; ctx.font = '700 15px "DM Sans"'; ctx.fillStyle = '#e8f4ff'; ctx.fillText(player.name || `P${index + 1}`, ship.x, ship.y + 47);
      ctx.font = '600 12px "DM Sans"'; ctx.fillStyle = '#91e9dc'; ctx.fillText(`${player.score || 0} PTS`, ship.x, ship.y + 65);
    });
    drawHud(ctx, 'COSMIC DODGE', 'DODGE · SHOOT · SURVIVE', engine.elapsed);
  }

  function drawPong(ctx, engine) {
    const gradient = ctx.createLinearGradient(0, 0, 1600, 900); gradient.addColorStop(0, '#112e40'); gradient.addColorStop(.55, '#134a55'); gradient.addColorStop(1, '#111d3b');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1600, 900);
    ctx.strokeStyle = 'rgba(153,245,223,.08)'; ctx.lineWidth = 2;
    for (let x = 0; x <= 1600; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 900); ctx.stroke(); }
    for (let y = 0; y <= 900; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1600, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(202,255,241,.45)'; ctx.setLineDash([18, 20]); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(800, 55); ctx.lineTo(800, 845); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '700 110px "Space Grotesk"'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(229,255,248,.88)'; ctx.fillText(String(engine.scores[0]), 625, 160); ctx.fillText(String(engine.scores[1]), 975, 160);
    const py1 = engine.paddles[0] * 900; const py2 = engine.paddles[1] * 900;
    ctx.shadowBlur = 30; ctx.shadowColor = '#7df0d8'; ctx.fillStyle = '#8af4df'; roundedRect(ctx, 80, py1 - 72, 20, 144, 10); ctx.fill();
    ctx.shadowColor = '#a79dff'; ctx.fillStyle = '#b5a9ff'; roundedRect(ctx, 1500, py2 - 72, 20, 144, 10); ctx.fill(); ctx.shadowBlur = 0;
    const ball = engine.ball; ctx.fillStyle = '#f4fff9'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 25; ctx.beginPath(); ctx.arc(ball.x * 1600, ball.y * 900, 14, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    drawHud(ctx, 'PADDLE ARENA', 'FIRST TO SEVEN WINS', engine.elapsed);
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + width, y, x + width, y + height, r); ctx.arcTo(x + width, y + height, x, y + height, r); ctx.arcTo(x, y + height, x, y, r); ctx.arcTo(x, y, x + width, y, r); ctx.closePath();
  }

  function drawQuiz(ctx, engine) {
    const bg = ctx.createLinearGradient(0, 0, 1600, 900); bg.addColorStop(0, '#1c2453'); bg.addColorStop(.5, '#503975'); bg.addColorStop(1, '#1b244d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1600, 900);
    for (let i = 0; i < 45; i += 1) { ctx.fillStyle = `rgba(224,214,255,${.035 + (i % 4) * .018})`; ctx.beginPath(); ctx.arc((i * 347) % 1600, (i * 191) % 900, 20 + i % 35, 0, Math.PI * 2); ctx.fill(); }
    const question = QUESTIONS[engine.questionIndex];
    ctx.textAlign = 'center'; ctx.fillStyle = '#a7f3e3'; ctx.font = '700 18px "DM Sans"'; ctx.fillText(`QUESTION ${engine.questionIndex + 1} / ${QUESTIONS.length}`, 800, 190);
    ctx.fillStyle = '#fff'; ctx.font = '700 46px "Space Grotesk"'; wrapText(ctx, question.q, 800, 300, 1180, 58);
    const answers = question.a; const colors = ['#4b75c8', '#a45d99', '#2e978c', '#b7884d'];
    answers.forEach((answer, index) => {
      const x = 160 + (index % 2) * 670; const y = 465 + Math.floor(index / 2) * 142;
      ctx.fillStyle = colors[index]; ctx.shadowColor = colors[index]; ctx.shadowBlur = 20; roundedRect(ctx, x, y, 600, 105, 18); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff'; ctx.font = '700 28px "Space Grotesk"'; ctx.textAlign = 'left'; ctx.fillText(`${String.fromCharCode(65 + index)}   ${answer}`, x + 30, y + 64);
    });
    const answered = engine.answers.size; ctx.textAlign = 'center'; ctx.fillStyle = '#d5dcff'; ctx.font = '600 16px "DM Sans"'; ctx.fillText(`${answered} PLAYER${answered === 1 ? '' : 'S'} ANSWERED`, 800, 840);
    drawHud(ctx, 'QUIZ CLASH', 'PICK YOUR ANSWER ON YOUR PHONE', engine.elapsed);
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' '); let line = ''; const lines = [];
    words.forEach(word => { const test = line ? `${line} ${word}` : word; if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test; });
    if (line) lines.push(line);
    lines.forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight));
  }

  function drawHud(ctx, title, subtitle, elapsed) {
    ctx.fillStyle = 'rgba(6,12,29,.7)'; roundedRect(ctx, 35, 32, 390, 78, 12); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = '#eff8ff'; ctx.font = '700 24px "Space Grotesk"'; ctx.fillText(title, 57, 66);
    ctx.fillStyle = '#92a9ca'; ctx.font = '600 11px "DM Sans"'; ctx.fillText(subtitle, 58, 89);
    ctx.textAlign = 'right'; ctx.fillStyle = '#a0f4e6'; ctx.font = '700 19px "Space Grotesk"'; ctx.fillText(`${Math.floor(elapsed)}s`, 1545, 75);
  }

  function setUpEvents() {
    $('#hostTopBtn').addEventListener('click', () => hostRoom(state.selectedGame));
    $('#heroPlayBtn').addEventListener('click', () => hostRoom(state.selectedGame));
    $('#howPlayBtn').addEventListener('click', () => hostRoom(state.selectedGame));
    $('#joinTopBtn').addEventListener('click', () => openControllerView());
    $('#heroJoinBtn').addEventListener('click', () => openControllerView());
    $('#menuBtn').addEventListener('click', () => $('.topbar').classList.toggle('menu-open'));
    $('#hostBackBtn').addEventListener('click', () => { closeHostPeer(); showView('home'); });
    $('#copyCodeBtn').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(state.roomCode); showToast('Room code copied'); }
      catch (_) { showToast(`Room code: ${state.roomCode}`); }
    });
    $('#launchGameBtn').addEventListener('click', startGame);
    $('#endGameBtn').addEventListener('click', endGame);
    $('#changeGameBtn').addEventListener('click', () => $('#gamePickerModal').classList.remove('hidden'));
    $('#hostChangeGameIcon').addEventListener('click', () => $('#gamePickerModal').classList.remove('hidden'));
    $$('[data-close-picker]').forEach(element => element.addEventListener('click', () => $('#gamePickerModal').classList.add('hidden')));
    $('#gameGrid').addEventListener('click', event => {
      const button = event.target.closest('[data-play]');
      if (button) hostRoom(button.dataset.play);
    });
    $('#gameSearch').addEventListener('input', renderGames);
    $$('.filter-chip').forEach(button => button.addEventListener('click', () => { $$('.filter-chip').forEach(chip => chip.classList.toggle('active', chip === button)); renderGames(); }));
    $('#allGamesBtn').addEventListener('click', () => { $('#gameSearch').value = ''; $$('.filter-chip').forEach(chip => chip.classList.toggle('active', chip.dataset.filter === 'all')); renderGames(); });
    $('#joinForm').addEventListener('submit', event => { event.preventDefault(); connectController($('#controllerCode').value, $('#controllerName').value); });
    $('#controllerCode').addEventListener('input', event => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
    $('#controllerLeaveBtn').addEventListener('click', () => { closeControllerPeer(); openControllerView(); });
    document.addEventListener('keydown', event => {
      if (state.mode !== 'host') return;
      if (event.key === 'Escape') { if (state.engine) togglePause(); else showView('home'); }
      state.keys[event.key] = true;
    });
    document.addEventListener('keyup', event => { state.keys[event.key] = false; });
    window.addEventListener('beforeunload', () => { closeControllerPeer(); closeHostPeer(); });
  }

  function init() {
    populatePicker();
    updateSelectedGame();
    setUpEvents();
    try {
      const savedName = localStorage.getItem('airdeck-player-name');
      if (savedName) $('#controllerName').value = savedName;
    } catch (_) { /* storage is optional */ }
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('join');
    if (joinCode) {
      openControllerView(joinCode);
      const savedName = $('#controllerName').value || 'Player';
      connectController(joinCode, savedName);
    } else {
      showView('home');
    }
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Service worker registration failed:', error)));
    }
  }

  init();
})();
