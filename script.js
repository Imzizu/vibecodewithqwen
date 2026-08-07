const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const WHEEL_NUMBERS = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
    const NUMBER_LAYOUT = [
      [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
      [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
      [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]
    ];

    // State Variables
    let bankroll = 100.00;
    let selectedChipValue = 0.1;
    let bets = {};
    let lastSpinBets = null;
    let actionHistory = [];
    let targetElements = {};
    let historyList = [];
    let isSpinning = false;
    let totalSpins = 0;
    let totalWagered = 0;
    let totalWinsCount = 0;
    let netPL = 0;
    let isSoundMuted = false;
    let isTurboMode = false;
    let autoSpinCount = 0;

    // Wheel Animation State
    const WHEEL_SECTOR_ARC = (Math.PI * 4) / 37;
    let currentWheelAngle = -Math.PI / 2 - 0.5 * WHEEL_SECTOR_ARC;
    let currentBallAngle = -Math.PI / 2;
    let ballRadiusFraction = 0.86;
    let animReqId = null;

    function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }
    function columnNumbers(c) { return [NUMBER_LAYOUT[0][c], NUMBER_LAYOUT[1][c], NUMBER_LAYOUT[2][c]]; }

    function numbersForKey(key) {
      if (key.startsWith('n')) return [parseInt(key.slice(1), 10)];
      if (key.startsWith('sp_')) return key.slice(3).split('_').map(Number);
      if (key.startsWith('cn_')) return key.slice(3).split('_').map(Number);
      if (key.startsWith('sl_')) {
        const p = key.slice(3).split('_').map(Number);
        return [...columnNumbers(p[0]), ...columnNumbers(p[1])];
      }
      if (key.startsWith('st_')) return columnNumbers(parseInt(key.slice(3), 10));
      if (key === 'd1') return range(1, 12);
      if (key === 'd2') return range(13, 24);
      if (key === 'd3') return range(25, 36);
      if (key === 'c1') return range(1, 36).filter(n => n % 3 === 1);
      if (key === 'c2') return range(1, 36).filter(n => n % 3 === 2);
      if (key === 'c3') return range(1, 36).filter(n => n % 3 === 0);
      if (key === 'low') return range(1, 18);
      if (key === 'high') return range(19, 36);
      if (key === 'even') return range(1, 36).filter(n => n % 2 === 0);
      if (key === 'odd') return range(1, 36).filter(n => n % 2 === 1);
      if (key === 'red') return [...RED_NUMS];
      if (key === 'black') return range(1, 18).concat(range(19, 36)).filter(n => !RED_NUMS.has(n));
      return [];
    }

    function payoutMultiplier(key) {
      if (key.startsWith('n')) return 35;
      if (key.startsWith('sp_')) return 17;
      if (key.startsWith('cn_')) {
        const nums = key.slice(3).split('_');
        if (nums.length === 3) return 11;
        return 8;
      }
      if (key.startsWith('sl_')) return 5;
      if (key.startsWith('st_')) return 11;
      if (key === 'd1' || key === 'd2' || key === 'd3' || key === 'c1' || key === 'c2' || key === 'c3') return 2;
      return 1;
    }

    function formatMoney(x) {
      const sign = x < 0 ? '-' : '';
      return sign + '£' + Math.abs(x).toFixed(2);
    }

    function formatShort(amt) {
      if (amt < 1) return Math.round(amt * 100) + 'p';
      return '£' + (Number.isInteger(amt) ? amt.toFixed(0) : amt.toFixed(2));
    }

    function getChipColorClass(amt) {
      if (amt >= 100) return 'chip-black';
      if (amt >= 50) return 'chip-orange';
      if (amt >= 25) return 'chip-cyan';
      if (amt >= 10) return 'chip-purple';
      if (amt >= 5) return 'chip-gold';
      if (amt >= 2) return 'chip-red';
      if (amt >= 1) return 'chip-blue';
      if (amt >= 0.5) return 'chip-green';
      if (amt >= 0.2) return 'chip-amber';
      return 'chip-silver';
    }

    // Audio Sound Synthesizer
    let audioCtx = null;
    function playClickSound() {
      if (isSoundMuted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(680, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(190, audioCtx.currentTime + 0.035);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.035);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.035);
      } catch (e) { }
    }

    function playWinSound() {
      if (isSoundMuted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.frequency.setValueAtTime(freq, now + i * 0.08);
          gain.gain.setValueAtTime(0.14, now + i * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.28);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + i * 0.08);
          osc.stop(now + i * 0.08 + 0.28);
        });
      } catch (e) { }
    }

    function toggleSound() {
      isSoundMuted = !isSoundMuted;
      const soundEl = document.getElementById('soundIcon');
      if (isSoundMuted) {
        soundEl.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
        showToast('Audio muted');
      } else {
        soundEl.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
        showToast('Audio enabled');
      }
    }

    function toggleTurbo() {
      isTurboMode = !isTurboMode;
      document.getElementById('turboToggleBtn').classList.toggle('active', isTurboMode);
      showToast(isTurboMode ? 'Turbo Mode Enabled' : 'Turbo Mode Disabled');
    }

    function changeAutoSpin(delta) {
      if (isSpinning) return;
      autoSpinCount += delta;
      if (autoSpinCount < 0) autoSpinCount = 0;
      if (autoSpinCount > 100) autoSpinCount = 100;
      updateAutoSpinDisplay();
    }

    function updateAutoSpinDisplay() {
      const display = document.getElementById('autoSpinDisplay');
      if (display) {
        display.textContent = autoSpinCount;
      }
    }

    function switchLeftPanelTab(tab) {
      document.getElementById('tabWheelBtn').classList.toggle('active', tab === 'wheel');
      document.getElementById('tabTelemetryBtn').classList.toggle('active', tab === 'telemetry');

      document.getElementById('wheelTabContent').classList.toggle('active', tab === 'wheel');
      document.getElementById('telemetryTabContent').classList.toggle('active', tab === 'telemetry');

      const leftCard = document.getElementById('leftPanelCard');
      if (tab === 'wheel') {
        leftCard.classList.add('mobile-wheel-active');
        leftCard.classList.remove('mobile-telemetry-active');
      } else {
        leftCard.classList.add('mobile-telemetry-active');
        leftCard.classList.remove('mobile-wheel-active');
      }
    }

    function initBankroll() {
      const saved = localStorage.getItem('roulette_play_bankroll');
      if (saved && !isNaN(parseFloat(saved)) && parseFloat(saved) > 0) {
        bankroll = parseFloat(saved);
        updateBankrollDisplay();
      } else {
        openDepositModal();
      }
    }

    function openDepositModal() {
      document.getElementById('depositModal').classList.add('active');
    }

    function closeDepositModal() {
      document.getElementById('depositModal').classList.remove('active');
    }

    function selectDepositPreset(amt, btnEl) {
      document.querySelectorAll('.preset-chip-btn').forEach(b => b.classList.remove('selected'));
      if (btnEl) btnEl.classList.add('selected');
      document.getElementById('depositInput').value = amt.toFixed(2);
    }

    function confirmDeposit() {
      const inputVal = parseFloat(document.getElementById('depositInput').value);
      if (isNaN(inputVal) || inputVal <= 0) {
        showToast('Please enter a valid deposit amount > £0');
        return;
      }
      bankroll = inputVal;
      localStorage.setItem('roulette_play_bankroll', bankroll.toFixed(2));
      updateBankrollDisplay();
      closeDepositModal();
      showToast('Bankroll updated: ' + formatMoney(bankroll));
    }

    function updateBankrollDisplay() {
      document.getElementById('bankrollDisplay').textContent = formatMoney(bankroll);
      updateBetDisplay();
    }

    function resetPlayStats() {
      totalSpins = 0;
      totalWagered = 0;
      totalWinsCount = 0;
      netPL = 0;
      historyList = [];
      updateStatsDisplay();
      renderHistory();
      updateTelemetry();
      showToast('Session stats & history reset');
    }

    function updateStatsDisplay() {
      document.getElementById('statTotalSpins').textContent = totalSpins;
      document.getElementById('statTotalWagered').textContent = formatMoney(totalWagered);

      const plEl = document.getElementById('statNetPL');
      plEl.textContent = formatMoney(netPL);
      plEl.className = 'metric-val ' + (netPL > 0 ? 'positive' : netPL < 0 ? 'negative' : '');

      const wr = totalSpins > 0 ? ((totalWinsCount / totalSpins) * 100).toFixed(1) : '0.0';
      document.getElementById('statWinRate').textContent = wr + '%';
    }

    function showToast(msg) {
      let toast = document.getElementById('toastMsg');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toastMsg';
        toast.className = 'toast-notification';
        document.body.appendChild(toast);
      }
      toast.textContent = msg;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), 2200);
    }

    function setHoverGlow(key, enable) {
      if (isSpinning && enable) return;
      const nums = numbersForKey(key);
      nums.forEach(n => {
        const cell = document.getElementById('cell-num-' + n);
        if (cell) {
          if (enable) cell.classList.add('hover-glow');
          else cell.classList.remove('hover-glow');
        }
      });
      const targetEl = targetElements[key];
      if (targetEl) {
        const parentCell = targetEl.closest('.col-cell, .dozen-cell, .even-cell');
        if (parentCell) {
          if (enable) parentCell.classList.add('hover-glow');
          else parentCell.classList.remove('hover-glow');
        }
      }
    }

    function clearAllHoverGlows() {
      document.querySelectorAll('.hover-glow').forEach(el => el.classList.remove('hover-glow'));
    }

    document.addEventListener('pointerup', clearAllHoverGlows, { passive: true });
    document.addEventListener('touchend', clearAllHoverGlows, { passive: true });
    document.addEventListener('touchcancel', clearAllHoverGlows, { passive: true });

    function attachPointer(el, key) {
      targetElements[key] = el;
      el.dataset.betKey = key;
      let pressTimer = null, longPressed = false;
      let startX = 0, startY = 0, isDown = false;
      let lastActionTime = 0;

      const start = (e) => {
        if (!isSpinning) setHoverGlow(key, true);
        isDown = true;
        longPressed = false;
        startX = e.clientX || 0;
        startY = e.clientY || 0;
        if (e && e.pointerId && el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
        }
        pressTimer = setTimeout(() => {
          longPressed = true;
          removeBet(key);
          if (navigator.vibrate) navigator.vibrate(18);
        }, 500);
      };

      const cancel = (e) => {
        clearTimeout(pressTimer);
        isDown = false;
        clearAllHoverGlows();
        if (e && e.pointerId && el.releasePointerCapture && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
          try { el.releasePointerCapture(e.pointerId); } catch (err) {}
        }
      };

      const up = (e) => {
        clearTimeout(pressTimer);
        clearAllHoverGlows();
        if (!isDown) return;
        isDown = false;
        if (e && e.pointerId && el.releasePointerCapture && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
          try { el.releasePointerCapture(e.pointerId); } catch (err) {}
        }
        if (longPressed) {
          longPressed = false;
          return;
        }
        const dx = (e.clientX || 0) - startX;
        const dy = (e.clientY || 0) - startY;
        if (Math.hypot(dx, dy) <= 25) {
          lastActionTime = Date.now();
          addBet(key);
        }
      };

      const click = (e) => {
        e.stopPropagation();
        if (Date.now() - lastActionTime < 180) return;
        if (longPressed) { longPressed = false; return; }
        lastActionTime = Date.now();
        addBet(key);
      };

      const contextMenu = (e) => { e.preventDefault(); removeBet(key); };

      el.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        if (!isSpinning) setHoverGlow(key, true);
      });
      el.addEventListener('pointerleave', () => {
        setHoverGlow(key, false);
      });

      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', cancel);
      el.addEventListener('click', click);
      el.addEventListener('contextmenu', contextMenu);
    }

    function buildTable() {
      const wrapper = document.getElementById('tableWrapper');
      wrapper.innerHTML = '';
      targetElements = {};

      const grid = document.createElement('div');
      grid.className = 'table-grid';

      // Zero Cell
      const zeroCell = document.createElement('div');
      zeroCell.className = 'cell-0';
      zeroCell.id = 'cell-num-0';
      const zeroStraight = document.createElement('div');
      zeroStraight.className = 'hitbox-straight';
      zeroStraight.innerHTML = '<span>0</span>';
      attachPointer(zeroStraight, 'n0');
      zeroCell.appendChild(zeroStraight);

      const sp03 = document.createElement('div'); sp03.className = 'hitbox-split-v zero-split-3'; attachPointer(sp03, 'sp_0_3'); zeroCell.appendChild(sp03);
      const sp02 = document.createElement('div'); sp02.className = 'hitbox-split-v zero-split-2'; attachPointer(sp02, 'sp_0_2'); zeroCell.appendChild(sp02);
      const sp01 = document.createElement('div'); sp01.className = 'hitbox-split-v zero-split-1'; attachPointer(sp01, 'sp_0_1'); zeroCell.appendChild(sp01);
      const trio023 = document.createElement('div'); trio023.className = 'hitbox-corner zero-trio-top'; attachPointer(trio023, 'cn_0_2_3'); zeroCell.appendChild(trio023);
      const trio012 = document.createElement('div'); trio012.className = 'hitbox-corner zero-trio-bot'; attachPointer(trio012, 'cn_0_1_2'); zeroCell.appendChild(trio012);
      const ff0123 = document.createElement('div'); ff0123.className = 'hitbox-sixline zero-ff'; attachPointer(ff0123, 'cn_0_1_2_3'); zeroCell.appendChild(ff0123);
      grid.appendChild(zeroCell);

      // Number Grid (3 rows x 12 columns)
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 12; c++) {
          const n = NUMBER_LAYOUT[r][c];
          const cell = document.createElement('div');
          cell.className = 'num-cell ' + (RED_NUMS.has(n) ? 'red' : 'black');
          cell.id = 'cell-num-' + n;
          cell.style.gridColumn = String(c + 2);
          cell.style.gridRow = String(r + 1);

          const straightTarget = document.createElement('div');
          straightTarget.className = 'hitbox-straight';
          straightTarget.innerHTML = '<span>' + n + '</span>';
          attachPointer(straightTarget, 'n' + n);
          cell.appendChild(straightTarget);

          if (c < 11) {
            const nextN = NUMBER_LAYOUT[r][c + 1];
            const splitKey = 'sp_' + Math.min(n, nextN) + '_' + Math.max(n, nextN);
            const splitV = document.createElement('div');
            splitV.className = 'hitbox-split-v';
            attachPointer(splitV, splitKey);
            cell.appendChild(splitV);
          }

          if (r < 2) {
            const nextN = NUMBER_LAYOUT[r + 1][c];
            const splitKey = 'sp_' + Math.min(n, nextN) + '_' + Math.max(n, nextN);
            const splitH = document.createElement('div');
            splitH.className = 'hitbox-split-h';
            attachPointer(splitH, splitKey);
            cell.appendChild(splitH);
          }

          if (r < 2 && c < 11) {
            const cNums = [
              NUMBER_LAYOUT[r][c], NUMBER_LAYOUT[r][c + 1],
              NUMBER_LAYOUT[r + 1][c], NUMBER_LAYOUT[r + 1][c + 1]
            ].sort((a, b) => a - b);
            const cornerKey = 'cn_' + cNums.join('_');
            const corner = document.createElement('div');
            corner.className = 'hitbox-corner';
            attachPointer(corner, cornerKey);
            cell.appendChild(corner);
          }

          if (r === 2) {
            const streetKey = 'st_' + c;
            const street = document.createElement('div');
            street.className = 'hitbox-street';
            attachPointer(street, streetKey);
            cell.appendChild(street);

            if (c < 11) {
              const sixlineKey = 'sl_' + c + '_' + (c + 1);
              const sixline = document.createElement('div');
              sixline.className = 'hitbox-sixline';
              attachPointer(sixline, sixlineKey);
              cell.appendChild(sixline);
            }
          }

          grid.appendChild(cell);
        }
      }

      // Columns (2:1)
      const colKeys = ['c3', 'c2', 'c1'];
      for (let r = 0; r < 3; r++) {
        const key = colKeys[r];
        const cell = document.createElement('div');
        cell.className = 'col-cell';
        cell.style.gridColumn = '14';
        cell.style.gridRow = String(r + 1);
        const target = document.createElement('div');
        target.className = 'hitbox-outside';
        target.innerHTML = '<span>2:1</span>';
        attachPointer(target, key);
        cell.appendChild(target);
        grid.appendChild(cell);
      }

      // Dozens
      const dozens = [['d1', '1st 12'], ['d2', '2nd 12'], ['d3', '3rd 12']];
      dozens.forEach((d, i) => {
        const cell = document.createElement('div');
        cell.className = 'dozen-cell';
        cell.style.gridColumn = (2 + i * 4) + ' / span 4';
        cell.style.gridRow = '4';
        const target = document.createElement('div');
        target.className = 'hitbox-outside';
        target.innerHTML = '<span>' + d[1] + '</span>';
        attachPointer(target, d[0]);
        cell.appendChild(target);
        grid.appendChild(cell);
      });

      // Even-Money
      const evens = [
        ['low', '1–18', ''], ['even', 'EVEN', ''], ['red', 'RED', 'red-label'],
        ['black', 'BLACK', 'black-label'], ['odd', 'ODD', ''], ['high', '19–36', '']
      ];
      evens.forEach((e, i) => {
        const cell = document.createElement('div');
        cell.className = 'even-cell' + (e[2] ? ' ' + e[2] : '');
        cell.style.gridColumn = (2 + i * 2) + ' / span 2';
        cell.style.gridRow = '5';
        const target = document.createElement('div');
        target.className = 'hitbox-outside';
        target.innerHTML = '<span>' + e[1] + '</span>';
        attachPointer(target, e[0]);
        cell.appendChild(target);
        grid.appendChild(cell);
      });

      wrapper.appendChild(grid);
    }

    function selectChip(el) {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
      el.classList.add('selected');
      selectedChipValue = parseFloat(el.dataset.value);
      playClickSound();
    }

    // ========================
    // Drag & Drop Chip System
    // ========================
    const dragState = {
      active: false,
      source: null,       // 'tray' or 'placed'
      chipValue: 0,
      sourceKey: null,     // bet key if dragging a placed chip
      cursorEl: null,      // the floating chip element
      startX: 0,
      startY: 0,
      dragStarted: false,  // only true once threshold passed
      pointerId: null
    };

    const DRAG_THRESHOLD = 8; // px before drag activates

    function createDragCursor(amt) {
      const el = document.createElement('div');
      el.className = 'drag-chip-cursor';
      const graphic = document.createElement('div');
      graphic.className = 'chip-graphic ' + getChipColorClass(amt);
      graphic.textContent = formatShort(amt);
      el.appendChild(graphic);
      document.body.appendChild(el);
      return el;
    }

    function moveDragCursor(x, y) {
      if (dragState.cursorEl) {
        dragState.cursorEl.style.left = x + 'px';
        dragState.cursorEl.style.top = y + 'px';
      }
    }

    function destroyDragCursor() {
      if (dragState.cursorEl) {
        dragState.cursorEl.remove();
        dragState.cursorEl = null;
      }
    }

    function findBetKeyAtPoint(x, y) {
      // Temporarily hide the drag cursor so elementFromPoint hits the real elements
      const cursor = dragState.cursorEl;
      if (cursor) cursor.style.display = 'none';
      const el = document.elementFromPoint(x, y);
      if (cursor) cursor.style.display = '';

      if (!el) return null;

      // Walk up from the hit element to find something with a data-betKey
      let node = el;
      while (node && node !== document.body) {
        if (node.dataset && node.dataset.betKey) {
          return node.dataset.betKey;
        }
        node = node.parentElement;
      }
      return null;
    }

    function isOverFelt(x, y) {
      const felt = document.querySelector('.roulette-felt');
      if (!felt) return false;
      const r = felt.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }

    function handleDragEnd(x, y) {
      if (!dragState.active || !dragState.dragStarted) {
        cancelDrag();
        return;
      }

      const targetKey = findBetKeyAtPoint(x, y);
      const overFelt = isOverFelt(x, y);

      if (dragState.source === 'tray') {
        // Dragging from chip tray — place bet on target
        if (targetKey) {
          addBet(targetKey, dragState.chipValue);
        }
        // If no target key or not over felt, just cancel silently
      } else if (dragState.source === 'placed') {
        if (targetKey && targetKey !== dragState.sourceKey) {
          // Moving bet to a different location
          const currentTotal = Object.values(bets).reduce((a, b) => a + b, 0);
          const movingAmt = dragState.chipValue;
          // The source bet will be removed, so net change is just the moved amount going to the new spot
          // No bankroll check needed — we're just relocating
          delete bets[dragState.sourceKey];
          bets[targetKey] = (bets[targetKey] || 0) + movingAmt;
          actionHistory.push({ type: 'move', fromKey: dragState.sourceKey, toKey: targetKey, amount: movingAmt });
          updateBetDisplay();
        } else if (targetKey === dragState.sourceKey) {
          // Dropped back on same spot — do nothing
        } else if (!overFelt) {
          // Dragged off the felt — remove the bet
          const removed = bets[dragState.sourceKey] || 0;
          delete bets[dragState.sourceKey];
          actionHistory.push({ type: 'clear', key: dragState.sourceKey, amount: removed });
          updateBetDisplay();
        }
        // If over felt but no valid target, cancel silently (chip goes back)
        else {
          // Restore visual (updateBetDisplay will handle it)
          updateBetDisplay();
        }
      }

      cancelDrag();
    }

    function cancelDrag() {
      // Remove source visual hints
      if (dragState.source === 'placed' && dragState.sourceKey) {
        const sourceEl = targetElements[dragState.sourceKey];
        if (sourceEl) {
          const stack = sourceEl.querySelector('.chip-stack-3d');
          if (stack) stack.classList.remove('drag-source');
        }
      }
      destroyDragCursor();
      dragState.active = false;
      dragState.dragStarted = false;
      dragState.source = null;
      dragState.sourceKey = null;
      dragState.chipValue = 0;
      dragState.pointerId = null;
    }

    // Attach drag listeners to chip tray chips
    function initChipTrayDrag() {
      document.querySelectorAll('.chip-tray .chip').forEach(chip => {
        chip.addEventListener('pointerdown', (e) => {
          if (isSpinning) return;
          e.preventDefault();

          dragState.active = true;
          dragState.dragStarted = false;
          dragState.source = 'tray';
          dragState.chipValue = parseFloat(chip.dataset.value);
          dragState.sourceKey = null;
          dragState.startX = e.clientX;
          dragState.startY = e.clientY;
          dragState.pointerId = e.pointerId;

          try { chip.setPointerCapture(e.pointerId); } catch (err) {}
        });

        chip.addEventListener('pointermove', (e) => {
          if (!dragState.active || dragState.source !== 'tray' || dragState.pointerId !== e.pointerId) return;

          const dx = e.clientX - dragState.startX;
          const dy = e.clientY - dragState.startY;

          if (!dragState.dragStarted) {
            if (Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
              dragState.dragStarted = true;
              dragState.cursorEl = createDragCursor(dragState.chipValue);
              moveDragCursor(e.clientX, e.clientY);
            }
          } else {
            moveDragCursor(e.clientX, e.clientY);
          }
        });

        chip.addEventListener('pointerup', (e) => {
          if (!dragState.active || dragState.pointerId !== e.pointerId) return;

          try { chip.releasePointerCapture(e.pointerId); } catch (err) {}

          if (!dragState.dragStarted) {
            // It was a click, not a drag — select the chip
            dragState.active = false;
            dragState.source = null;
            dragState.pointerId = null;
            selectChip(chip);
            return;
          }

          handleDragEnd(e.clientX, e.clientY);
        });

        chip.addEventListener('pointercancel', (e) => {
          if (dragState.active && dragState.pointerId === e.pointerId) {
            try { chip.releasePointerCapture(e.pointerId); } catch (err) {}
            cancelDrag();
          }
        });
      });
    }

    // Attach drag listeners to a placed bet chip stack element
    function attachPlacedChipDrag(chipStackEl, betKey) {
      chipStackEl.addEventListener('pointerdown', (e) => {
        if (isSpinning) return;
        e.preventDefault();
        e.stopPropagation();

        dragState.active = true;
        dragState.dragStarted = false;
        dragState.source = 'placed';
        dragState.chipValue = bets[betKey] || 0;
        dragState.sourceKey = betKey;
        dragState.startX = e.clientX;
        dragState.startY = e.clientY;
        dragState.pointerId = e.pointerId;

        try { chipStackEl.setPointerCapture(e.pointerId); } catch (err) {}
      });

      chipStackEl.addEventListener('pointermove', (e) => {
        if (!dragState.active || dragState.source !== 'placed' || dragState.pointerId !== e.pointerId) return;

        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;

        if (!dragState.dragStarted) {
          if (Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
            dragState.dragStarted = true;
            chipStackEl.classList.add('drag-source');
            dragState.cursorEl = createDragCursor(dragState.chipValue);
            moveDragCursor(e.clientX, e.clientY);
          }
        } else {
          moveDragCursor(e.clientX, e.clientY);
        }
      });

      chipStackEl.addEventListener('pointerup', (e) => {
        if (!dragState.active || dragState.pointerId !== e.pointerId) return;

        try { chipStackEl.releasePointerCapture(e.pointerId); } catch (err) {}

        if (!dragState.dragStarted) {
          // It was a click/tap, not a drag — let the existing click handler deal with it
          dragState.active = false;
          dragState.source = null;
          dragState.pointerId = null;
          return;
        }

        handleDragEnd(e.clientX, e.clientY);
      });

      chipStackEl.addEventListener('pointercancel', (e) => {
        if (dragState.active && dragState.pointerId === e.pointerId) {
          try { chipStackEl.releasePointerCapture(e.pointerId); } catch (err) {}
          cancelDrag();
        }
      });
    }

    function addBet(key, amountOverride = null) {
      if (isSpinning) return;
      const amt = amountOverride !== null ? amountOverride : selectedChipValue;
      const currentTotal = Object.values(bets).reduce((a, b) => a + b, 0);
      if (currentTotal + amt > bankroll + 1e-9) {
        showToast('Insufficient bankroll for bet!');
        return;
      }
      bets[key] = (bets[key] || 0) + amt;
      actionHistory.push({ type: 'add', key, amount: amt });
      playClickSound();
      updateBetDisplay();
    }

    function removeBet(key) {
      if (isSpinning) return;
      const removed = bets[key] || 0;
      if (removed <= 0) return;
      delete bets[key];
      actionHistory.push({ type: 'clear', key, amount: removed });
      updateBetDisplay();
    }

    function undoLastBet() {
      if (isSpinning) return;
      const last = actionHistory.pop();
      if (!last) return;
      if (last.type === 'add') {
        bets[last.key] = (bets[last.key] || 0) - last.amount;
        if (bets[last.key] <= 1e-9) delete bets[last.key];
      } else if (last.type === 'move') {
        // Reverse the move: remove from toKey and put back on fromKey
        const currentAtTo = bets[last.toKey] || 0;
        const remaining = currentAtTo - last.amount;
        if (remaining <= 1e-9) delete bets[last.toKey];
        else bets[last.toKey] = remaining;
        bets[last.fromKey] = (bets[last.fromKey] || 0) + last.amount;
      } else {
        bets[last.key] = (bets[last.key] || 0) + last.amount;
      }
      updateBetDisplay();
    }

    function clearBets() {
      if (isSpinning) return;
      bets = {};
      actionHistory = [];
      updateBetDisplay();
    }

    function doubleBets() {
      if (isSpinning) return;
      const currentTotal = Object.values(bets).reduce((a, b) => a + b, 0);
      if (currentTotal <= 0) return;
      if (currentTotal * 2 > bankroll + 1e-9) {
        showToast('Cannot double: exceeds current bankroll!');
        return;
      }
      for (const k in bets) {
        bets[k] *= 2;
      }
      updateBetDisplay();
    }

    function repeatLastBet() {
      if (isSpinning || !lastSpinBets) return;
      const req = Object.values(lastSpinBets).reduce((a, b) => a + b, 0);
      if (req > bankroll + 1e-9) {
        showToast('Insufficient bankroll to repeat last bet!');
        return;
      }
      bets = { ...lastSpinBets };
      updateBetDisplay();
    }

    function applyPreset(key) {
      if (isSpinning) return;
      clearBets();
      addBet(key);
    }

    function updateBetDisplay() {
      const total = Object.values(bets).reduce((a, b) => a + b, 0);
      document.getElementById('totalBetDisplay').textContent = formatMoney(total);
      document.getElementById('mobileBetDisplay').textContent = formatMoney(total);

      // Clear existing chip elements
      Object.keys(targetElements).forEach(key => {
        const el = targetElements[key];
        if (el) {
          el.classList.remove('has-bet');
          const oldChip = el.querySelector('.chip-stack-3d');
          if (oldChip) oldChip.remove();
        }
      });

      // Render updated chips (with drag support)
      Object.keys(bets).forEach(key => {
        const amt = bets[key];
        if (amt > 0 && targetElements[key]) {
          const el = targetElements[key];
          el.classList.add('has-bet');

          const chipStack = document.createElement('div');
          chipStack.className = 'chip-stack-3d draggable-bet';

          const graphic = document.createElement('div');
          graphic.className = 'chip-graphic ' + getChipColorClass(amt);
          graphic.textContent = formatShort(amt);

          chipStack.appendChild(graphic);
          el.appendChild(chipStack);

          // Attach drag listeners to this placed chip
          attachPlacedChipDrag(chipStack, key);
        }
      });

      // Odds & payout calculations
      const coveredSet = new Set();
      let maxPayout = 0;

      const activeKeys = Object.keys(bets);
      if (activeKeys.length > 0 && total > 0) {
        activeKeys.forEach(key => {
          if (bets[key] > 0) {
            numbersForKey(key).forEach(n => coveredSet.add(n));
          }
        });

        for (let n = 0; n <= 36; n++) {
          let payoutForN = 0;
          activeKeys.forEach(key => {
            const amt = bets[key];
            if (amt > 0 && numbersForKey(key).includes(n)) {
              payoutForN += amt * (payoutMultiplier(key) + 1);
            }
          });
          if (payoutForN > maxPayout) maxPayout = payoutForN;
        }
      }

      let redCount = 0, blackCount = 0, greenCount = 0;
      coveredSet.forEach(n => {
        if (n === 0) greenCount++;
        else if (RED_NUMS.has(n)) redCount++;
        else blackCount++;
      });

      const totalCovered = coveredSet.size;
      const odds = ((totalCovered / 37) * 100).toFixed(1);

      document.getElementById('statNumbersCovered').innerHTML = totalCovered + '/37 (<span class="num-red">' + redCount + '</span>+<span class="num-black">' + blackCount + '</span>+<span class="num-green">' + greenCount + '</span>)';
      document.getElementById('statOdds').textContent = odds + '%';
      document.getElementById('statMaxPayout').textContent = formatMoney(maxPayout);

      const canSpin = !isSpinning && total > 0 && total <= bankroll;
      document.getElementById('spinBtn').disabled = !canSpin;
      document.getElementById('mobileSpinBtn').disabled = !canSpin;
    }

    function initWheelCanvas() {
      const canvas = document.getElementById('rouletteWheel');
      const ctx = canvas.getContext('2d');
      drawWheel(ctx, currentWheelAngle, currentBallAngle, ballRadiusFraction, null);
    }

    function drawWheel(ctx, wheelAngle, ballAngle, ballRadiusPct, winningNum) {
      const width = ctx.canvas.width;
      const height = ctx.canvas.height;
      const cx = width / 2;
      const cy = 240;
      const radius = cx - 14;

      ctx.clearRect(0, 0, width, height);

      // Clip strictly to upper semicircle down to the flat diameter
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2, Math.PI, 2 * Math.PI, false);
      ctx.closePath();
      ctx.clip();

      // 1. Sleek Matte Obsidian Outer Frame & Gold Bezel Ring (Upper Semicircle)
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI, 2 * Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = '#0a0d14';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.6)';
      ctx.stroke();

      // 2. Precision Track Surface (Upper Semicircle)
      const trackRadius = radius * 0.86;
      ctx.beginPath();
      ctx.arc(cx, cy, trackRadius, Math.PI, 2 * Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = '#07090f';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.stroke();

      // Architectural 2D Tick Indices on Outer Track (Chronograph Precision)
      for (let t = 0; t <= 12; t++) {
        const tAngle = Math.PI + (t * Math.PI) / 12;
        const x1 = cx + Math.cos(tAngle) * trackRadius;
        const y1 = cy + Math.sin(tAngle) * trackRadius;
        const x2 = cx + Math.cos(tAngle) * (trackRadius + 6);
        const y2 = cy + Math.sin(tAngle) * (trackRadius + 6);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(212, 168, 83, 0.35)';
        ctx.stroke();
      }

      // 3. Sectors & Pocket Numbers
      const numSectors = 37;
      const sectorArc = (Math.PI * 4) / numSectors; // Double angular width (~19.5 degrees)
      const innerRadius = radius * 0.33;

      for (let i = 0; i < numSectors; i++) {
        const rawCenter = wheelAngle + (i + 0.5) * sectorArc;
        let norm = (rawCenter - (-Math.PI)) % (4 * Math.PI);
        if (norm < 0) norm += 4 * Math.PI;
        const c = -Math.PI + norm;

        if (c >= -Math.PI - sectorArc && c <= 0 + sectorArc) {
          const startAngle = c - sectorArc / 2;
          const endAngle = c + sectorArc / 2;
          const num = WHEEL_NUMBERS[i];

          ctx.beginPath();
          ctx.arc(cx, cy, trackRadius - 1, startAngle, endAngle, false);
          ctx.arc(cx, cy, innerRadius, endAngle, startAngle, true);
          ctx.closePath();

          // Crisp Modern Matte Pocket Colors
          if (num === 0) ctx.fillStyle = '#10b981';
          else if (RED_NUMS.has(num)) ctx.fillStyle = '#e11d48';
          else ctx.fillStyle = '#111522';

          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.stroke();

          // Highlight winning sector if stopped (Radiant LED Gold Glow)
          if (winningNum === num) {
            ctx.fillStyle = 'rgba(212, 168, 83, 0.35)';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#ffd700';
            ctx.stroke();
          }

          // Draw Pocket Numbers (Spacious & Readable)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(c);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '800 21px "JetBrains Mono", monospace';
          ctx.fillStyle = '#f8fafc';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
          ctx.shadowBlur = 4;
          ctx.fillText(num.toString(), (innerRadius + trackRadius) / 2, 0);
          ctx.restore();
        }
      }

      // 4. Clean 2D Concentric Architectural Hub (Upper Semicircle, Empty/Dark Center)
      ctx.beginPath();
      ctx.arc(cx, cy, innerRadius, Math.PI, 2 * Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = '#0b0e16';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.6)';
      ctx.stroke();

      // Precision Concentric Radar/Chronograph Hairlines
      [0.78, 0.56, 0.34].forEach(rRatio => {
        ctx.beginPath();
        ctx.arc(cx, cy, innerRadius * rRatio, Math.PI, 2 * Math.PI, false);
        ctx.lineWidth = 1;
        ctx.strokeStyle = rRatio === 0.56 ? 'rgba(212, 168, 83, 0.25)' : 'rgba(255, 255, 255, 0.06)';
        ctx.stroke();
      });

      ctx.restore();

      // 5. Top 12 O'Clock Precision Gold Pointer (Fixed at Top Center)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy - trackRadius + 2);
      ctx.lineTo(cx - 8, cy - radius - 2);
      ctx.lineTo(cx + 8, cy - radius - 2);
      ctx.closePath();
      ctx.fillStyle = '#ffd700';
      ctx.shadowColor = 'rgba(212, 168, 83, 0.8)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();

      // 6. Luminous 2D Ball with Halo Glow (Full Circular Path)
      const bx = cx + Math.cos(ballAngle) * (radius * ballRadiusPct);
      const by = cy + Math.sin(ballAngle) * (radius * ballRadiusPct);

      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.restore();
    }

    function spinWheel() {
      const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);
      if (totalBet <= 0 || totalBet > bankroll || isSpinning) return;

      isSpinning = true;
      clearAllHoverGlows();
      document.querySelectorAll('.num-cell, .cell-0').forEach(c => c.classList.remove('winning-highlight'));
      lastSpinBets = { ...bets };
      document.getElementById('spinBtn').disabled = true;
      document.getElementById('mobileSpinBtn').disabled = true;

      const winningNumber = Math.floor(Math.random() * 37);
      const winningIdx = WHEEL_NUMBERS.indexOf(winningNumber);

      const canvas = document.getElementById('rouletteWheel');
      const ctx = canvas.getContext('2d');
      const sectorArc = (Math.PI * 4) / 37;

      document.getElementById('resultOutcome').textContent = 'Spinning...';

      if (isTurboMode) {
        currentWheelAngle = -Math.PI / 2 - (winningIdx + 0.5) * sectorArc;
        currentBallAngle = -Math.PI / 2;
        ballRadiusFraction = 0.64;
        drawWheel(ctx, currentWheelAngle, currentBallAngle, ballRadiusFraction, winningNumber);
        isSpinning = false;
        processSpinResult(winningNumber, totalBet);
        return;
      }

      const duration = 3400;
      const startTime = performance.now();

      const initialWheelAngle = currentWheelAngle;
      const baseWheelTarget = -Math.PI / 2 - (winningIdx + 0.5) * sectorArc;
      let wheelDiff = (baseWheelTarget - initialWheelAngle) % (4 * Math.PI);
      if (wheelDiff < 0) wheelDiff += 4 * Math.PI;
      const finalWheelAngle = initialWheelAngle + wheelDiff + 3 * (4 * Math.PI);

      const initialBallAngle = currentBallAngle;
      const ballTarget = -Math.PI / 2;
      let ballDiff = (ballTarget - initialBallAngle) % (2 * Math.PI);
      if (ballDiff < 0) ballDiff += 2 * Math.PI;
      const finalBallAngle = initialBallAngle + ballDiff + 5 * (2 * Math.PI);

      let lastSoundSector = -1;

      function animate(now) {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / duration);
        const easeOut = 1 - Math.pow(1 - p, 3);

        currentWheelAngle = initialWheelAngle + (finalWheelAngle - initialWheelAngle) * easeOut;
        currentBallAngle = initialBallAngle + (finalBallAngle - initialBallAngle) * easeOut;

        if (p < 0.65) {
          ballRadiusFraction = 0.86;
        } else {
          const ballDropProgress = (p - 0.65) / 0.35;
          ballRadiusFraction = 0.86 - (0.86 - 0.64) * Math.sin((ballDropProgress * Math.PI) / 2);
        }

        const sectorPassed = Math.floor(Math.abs(currentBallAngle - currentWheelAngle) / sectorArc);
        if (sectorPassed !== lastSoundSector) {
          playClickSound();
          lastSoundSector = sectorPassed;
        }

        drawWheel(ctx, currentWheelAngle, currentBallAngle, ballRadiusFraction, p >= 1 ? winningNumber : null);

        if (p < 1) {
          animReqId = requestAnimationFrame(animate);
        } else {
          isSpinning = false;
          processSpinResult(winningNumber, totalBet);
        }
      }

      animReqId = requestAnimationFrame(animate);
    }

    function processSpinResult(n, totalWager) {
      document.querySelectorAll('.num-cell, .cell-0').forEach(c => c.classList.remove('winning-highlight'));

      const winCell = document.getElementById('cell-num-' + n);
      if (winCell) winCell.classList.add('winning-highlight');

      let totalReturn = 0;
      for (const key in bets) {
        const betAmt = bets[key];
        if (numbersForKey(key).includes(n)) {
          totalReturn += betAmt * (payoutMultiplier(key) + 1);
        }
      }

      const spinNet = totalReturn - totalWager;
      bankroll += spinNet;
      totalSpins++;
      totalWagered += totalWager;
      netPL += spinNet;

      if (spinNet > 0) totalWinsCount++;

      localStorage.setItem('roulette_play_bankroll', bankroll.toFixed(2));
      updateBankrollDisplay();
      updateStatsDisplay();

      const badge = document.getElementById('winningBadge');
      badge.textContent = n;
      badge.className = 'winning-badge ' + (n === 0 ? 'green' : RED_NUMS.has(n) ? 'red' : 'black');

      const outcomeEl = document.getElementById('resultOutcome');

      if (spinNet > 0) {
        outcomeEl.textContent = '+' + formatMoney(spinNet) + ' WIN!';
        outcomeEl.className = 'result-outcome win';
        playWinSound();
      } else if (spinNet === 0) {
        outcomeEl.textContent = 'EVEN (Push)';
        outcomeEl.className = 'result-outcome push';
      } else {
        outcomeEl.textContent = formatMoney(spinNet) + ' LOSS';
        outcomeEl.className = 'result-outcome loss';
      }

      historyList.unshift({ number: n, net: spinNet });
      if (historyList.length > 50) historyList.pop();
      renderHistory();
      updateTelemetry();

      if (autoSpinCount > 0 && bankroll > 0) {
        autoSpinCount--;
        updateAutoSpinDisplay();

        if (autoSpinCount >= 0) {
          setTimeout(() => {
            if (bankroll >= totalWager) spinWheel();
          }, 800);
        }
      }

      if (bankroll <= 0) {
        setTimeout(() => {
          showToast('Bankroll depleted! Open Cashier to deposit more chips.');
          openDepositModal();
        }, 800);
      }
    }

    function renderHistory() {
      const container = document.getElementById('historyStrip');
      if (historyList.length === 0) {
        container.innerHTML = '<span style="font-size:0.75rem; color:var(--text-dim);">No spins recorded</span>';
        return;
      }
      container.innerHTML = historyList.map(h => {
        const color = h.number === 0 ? 'green' : RED_NUMS.has(h.number) ? 'red' : 'black';
        return '<div class="history-pill ' + color + '" title="Result: ' + h.number + ' (' + formatMoney(h.net) + ')">' + h.number + '</div>';
      }).join('');
    }

    function updateTelemetry() {
      if (historyList.length === 0) {
        document.getElementById('hotNumsList').innerHTML = '<span style="color:var(--text-dim); font-size:0.75rem;">-</span>';
        document.getElementById('coldNumsList').innerHTML = '<span style="color:var(--text-dim); font-size:0.75rem;">-</span>';
        return;
      }

      const freq = {};
      for (let i = 0; i <= 36; i++) freq[i] = 0;
      historyList.forEach(h => freq[h.number]++);

      const sortedByHot = [...WHEEL_NUMBERS].sort((a, b) => freq[b] - freq[a]);
      const hot3 = sortedByHot.slice(0, 3).filter(n => freq[n] > 0);

      const renderPills = (arr) => arr.map(n => {
        const c = n === 0 ? 'green' : RED_NUMS.has(n) ? 'red' : 'black';
        return '<span class="hc-num-pill ' + c + '">' + n + '</span>';
      }).join('');

      document.getElementById('hotNumsList').innerHTML = hot3.length > 0 ? renderPills(hot3) : '<span style="color:var(--text-dim); font-size:0.75rem;">-</span>';

      const sortedByCold = [...WHEEL_NUMBERS].sort((a, b) => freq[a] - freq[b]);
      const cold3 = sortedByCold.slice(0, 3);
      document.getElementById('coldNumsList').innerHTML = renderPills(cold3);

      let redC = 0, blackC = 0, greenC = 0;
      historyList.forEach(h => {
        if (h.number === 0) greenC++;
        else if (RED_NUMS.has(h.number)) redC++;
        else blackC++;
      });
      const total = historyList.length;
      const redPct = ((redC / total) * 100).toFixed(0);
      const greenPct = ((greenC / total) * 100).toFixed(0);
      const blackPct = ((blackC / total) * 100).toFixed(0);

      document.getElementById('redPct').textContent = redPct + '%';
      document.getElementById('greenPct').textContent = greenPct + '%';
      document.getElementById('blackPct').textContent = blackPct + '%';

      document.getElementById('cbRed').style.width = redPct + '%';
      document.getElementById('cbGreen').style.width = greenPct + '%';
      document.getElementById('cbBlack').style.width = blackPct + '%';
    }

    window.addEventListener('DOMContentLoaded', () => {
      buildTable();
      initWheelCanvas();
      initBankroll();
      initChipTrayDrag();
      updateBetDisplay();
      updateTelemetry();
    });

    window.addEventListener('resize', () => {
      initWheelCanvas();
    });
