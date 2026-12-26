/* ==========================================================================
   app.js — UI контроллер лаунчера в стиле CD Projekt REDlauncher
   ========================================================================== */
'use strict';

(function(){
  const hasWebView = !!(window.chrome && window.chrome.webview);
  let state = {
    githubUser: '',
    githubToken: '',
    installRoot: '',
    selectedId: '',
    busyRepoId: '',
    filterInstalled: false,
    reorderMode: false,
    menuMusicEnabled: true,
    rusyaMode: false,
    progress: { active: false, id: '', text: '', pct: 0 },
    repos: []
  };

  let themeAudio = null;
  let currentThemeUrl = '';
  let glitchTimer = null;
  const GLITCH_CHARS = '!@#$%01X/_?▓▒░*';

  function stopTitleGlitch(){
    if(glitchTimer){
      clearInterval(glitchTimer);
      glitchTimer = null;
    }
    const mainEl = document.querySelector('.rl-main');
    const ov = document.getElementById('rl-glitch-overlay');
    if(mainEl) mainEl.classList.remove('is-glitch');
    if(ov) ov.classList.add('hidden');
  }

  function startTitleGlitch(baseTitle){
    stopTitleGlitch();
    const mainEl = document.querySelector('.rl-main');
    const ov = document.getElementById('rl-glitch-overlay');
    const titleEl = document.getElementById('rl-game-title');
    if(mainEl) mainEl.classList.add('is-glitch');
    if(ov) ov.classList.remove('hidden');
    if(!titleEl) return;

    let tick = 0;
    glitchTimer = setInterval(() => {
      tick++;
      // Показываем чистое название ~85% времени, глитч — короткими вспышками
      const burst = (tick % 14 === 0) || (tick % 14 === 1);
      if(!burst){
        if(titleEl.textContent !== baseTitle) titleEl.textContent = baseTitle;
        return;
      }
      const arr = Array.from(baseTitle);
      const count = 1 + Math.floor(Math.random() * 2);
      for(let i = 0; i < count; i++){
        const pos = Math.floor(Math.random() * arr.length);
        if(arr[pos] !== ' '){
          arr[pos] = GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)];
        }
      }
      titleEl.textContent = arr.join('');
    }, 120);
  }

  function syncThemeAudio(url){
    if(!state.menuMusicEnabled || !url){
      if(themeAudio){
        try{ themeAudio.pause(); }catch(e){}
      }
      return;
    }
    if(!themeAudio){
      themeAudio = new Audio();
      themeAudio.loop = true;
      themeAudio.volume = 0.16;
    }
    if(currentThemeUrl !== url){
      currentThemeUrl = url;
      themeAudio.src = url;
    }
    themeAudio.volume = 0.16;
    if(themeAudio.paused){
      themeAudio.play().catch(() => {});
    }
  }

  function send(type, payload){
    if(hasWebView){
      window.chrome.webview.postMessage(JSON.stringify(Object.assign({ type }, payload || {})));
    } else {
      showToast('Демо-режим браузера: ' + type);
    }
  }

  let toastTimer = null;
  function showToast(msg){
    const el = document.getElementById('rl-toast');
    if(!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
  }

  function getSelected(){
    return state.repos.find(r => r.id === state.selectedId) || state.repos[0] || null;
  }

  function getDisplayTitle(r){
    const raw = (r && (r.title || r.repo)) ? (r.title || r.repo) : '';
    if(!state.rusyaMode) return raw;
    const low = raw.toLowerCase();
    if(low.indexOf('last night') >= 0 || low.indexOf('last-night') >= 0) return 'Last Night - С тётей Русей';
    if(low.indexOf('бабоч') >= 0 || low.indexOf('butterfl') >= 0) return 'Бабочки и Тётя Руся';
    if(low.indexOf('garnitura') >= 0 || low.indexOf('fnag') >= 0) return 'Five Nights at Тётя Руся';
    return raw;
  }

  function applyRusyaBrand(){
    const bt = document.getElementById('rl-brand-title');
    if(bt) bt.textContent = state.rusyaMode ? 'RUSYA LAUNCHER' : 'DARK LAUNCHER';
    document.title = (state.rusyaMode ? 'RUSYA LAUNCHER ' : 'DARK LAUNCHER ') + (state.launcherVersion || 'v1.3.7');
    const ib = document.getElementById('btn-install-launcher');
    if(ib) ib.textContent = state.rusyaMode ? '⬇ Установить RUSYA LAUNCHER' : '⬇ Установить DARK LAUNCHER';
  }

  function renderSidebar(){
    const list = document.getElementById('rl-game-list');
    if(!list) return;
    list.classList.toggle('reorder-on', !!state.reorderMode);
    list.innerHTML = '';
    const visibleRepos = state.filterInstalled ? state.repos.filter(r => !!r.installed) : state.repos;
    if(!visibleRepos.length){
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:14px 8px;color:#7e8699;font-size:12.5px;line-height:1.45;';
      empty.textContent = state.filterInstalled
        ? 'Нет скачанных игр. Отключите фильтр «Скачанные».'
        : 'Библиотека пуста. Нажмите «Поиск игр на ПК».';
      list.appendChild(empty);
      return;
    }

    visibleRepos.forEach((r, idx) => {
      const btn = document.createElement('div');
      btn.role = 'button';
      btn.tabIndex = 0;
      btn.style.animationDelay = Math.min(idx * 45, 270) + 'ms';
      btn.className = 'rl-game-item' + (r.id === (getSelected()?.id) ? ' active' : '');
      const hasUpdate = !!(r.installed && r.remoteVer && r.localVer && r.remoteVer !== r.localVer);
      const dotCls = r.comingSoon ? '' : (r.installed ? (hasUpdate ? 'update' : 'installed') : '');
      const sub = r.comingSoon ? 'Скоро' : (r.installed ? (hasUpdate ? ('Обновление: ' + r.remoteVer) : ('Готово · ' + (r.localVer || ''))) : (r.remoteVer || r.fullName));
      btn.innerHTML =
        '<i class="rl-item-dot ' + dotCls + '"></i>' +
        '<div class="rl-item-meta">' +
          '<b>' + escapeHtml(getDisplayTitle(r)) + '</b>' +
          '<small>' + escapeHtml(sub) + '</small>' +
        '</div>' +
        '<div class="rl-item-order">' +
          '<button type="button" class="rl-ord-btn rl-ord-up" title="Выше">▲</button>' +
          '<button type="button" class="rl-ord-btn rl-ord-dn" title="Ниже">▼</button>' +
        '</div>';
      btn.addEventListener('click', () => {
        state.selectedId = r.id;
        renderAll();
      });
      const moveGame = (dir, ev) => {
        ev.stopPropagation();
        const curIdx = state.repos.findIndex(x => x.id === r.id);
        const targetIdx = curIdx + dir;
        if(curIdx < 0 || targetIdx < 0 || targetIdx >= state.repos.length) return;
        const tmp = state.repos[curIdx];
        state.repos[curIdx] = state.repos[targetIdx];
        state.repos[targetIdx] = tmp;
        renderSidebar();
        send('reorderRepos', { ids: state.repos.map(x => x.id) });
      };
      btn.querySelector('.rl-ord-up').addEventListener('click', ev => moveGame(-1, ev));
      btn.querySelector('.rl-ord-dn').addEventListener('click', ev => moveGame(1, ev));
      list.appendChild(btn);
    });
  }

  function renderMain(){
    const r = getSelected();
    const pill = document.getElementById('rl-repo-pill');
    const badge = document.getElementById('rl-status-badge');
    const title = document.getElementById('rl-game-title');
    const desc = document.getElementById('rl-game-desc');
    const lver = document.getElementById('rl-local-ver');
    const rver = document.getElementById('rl-remote-ver');
    const upd = document.getElementById('rl-updated-at');
    const playBtn = document.getElementById('btn-primary-action');
    const playLbl = document.getElementById('rl-play-label');
    const dirBtn = document.getElementById('btn-open-dir');
    const scBtn = document.getElementById('btn-create-shortcut');
    const delBtn = document.getElementById('btn-uninstall');
    const verBtn = document.getElementById('btn-verify-pc');
    const locBtn = document.getElementById('btn-locate-pc');
    const moreWrap = document.getElementById('rl-more-wrap');
    const notesBody = document.getElementById('rl-notes-body');
    const notesSub = document.getElementById('rl-notes-sub');
    const bgEl = document.getElementById('rl-hero-bg');
    const charStage = document.getElementById('rl-char-stage');
    const charImg = document.getElementById('rl-char-img');
    const heroInfo = document.querySelector('.rl-hero-info');

    if(!r){
      if(pill) pill.textContent = 'GITHUB REPOSITORY';
      badge.className = 'rl-status-badge';
      badge.textContent = 'ДОБРО ПОЖАЛОВАТЬ';
      title.textContent = 'Подключите ваш GitHub';
      desc.textContent = 'Нажмите «⚙ Настройки», введите ваш логин GitHub и загрузите свои репозитории, или добавьте конкретный проект через «＋ Добавить репозиторий».';
      lver.textContent = '—';
      rver.textContent = '—';
      upd.textContent = '—';
      playBtn.className = 'rl-play-btn';
      playLbl.textContent = 'ДОБАВИТЬ РЕПО';
      dirBtn.classList.add('hidden');
      if(scBtn) scBtn.classList.add('hidden');
      delBtn.classList.add('hidden');
      verBtn.classList.add('hidden');
      locBtn.classList.add('hidden');
      if(moreWrap) moreWrap.classList.add('hidden');
      if(charStage) charStage.classList.add('hidden');
      notesBody.innerHTML = '<div class="rl-note-item"><p>После добавления репозитория здесь появятся релизы (GitHub Releases) и последние коммиты.</p></div>';
      return;
    }

    if(pill) pill.textContent = r.fullName;
    const displayTitle = getDisplayTitle(r);
    title.textContent = displayTitle;
    if(r.id === 'dx4r/darknett' || r.comingSoon){
      startTitleGlitch(displayTitle);
    } else {
      stopTitleGlitch();
    }
    desc.textContent = r.description || 'Репозиторий GitHub: ' + r.fullName;
    lver.textContent = r.comingSoon ? 'Скоро' : (r.installed ? (r.localVer || 'Установлено') : 'Не установлена');
    rver.textContent = r.comingSoon ? 'Скоро' : (r.remoteVer || 'Проверка...');
    upd.textContent = r.comingSoon ? 'Скоро' : (r.updatedAt || '—');

    if(r.bannerUrl){
      bgEl.style.backgroundImage = 'url("' + r.bannerUrl + '")';
    } else {
      bgEl.style.backgroundImage = '';
    }
    syncThemeAudio(r.themeUrl || '');

    if(charStage && charImg){
      if(r.characterUrl){
        charImg.src = r.characterUrl;
        charStage.classList.remove('hidden');
        charStage.style.animation = 'none';
        void charStage.offsetWidth;
        charStage.style.animation = '';
      } else {
        charStage.classList.add('hidden');
        charImg.removeAttribute('src');
      }
    }

    if(heroInfo){
      heroInfo.classList.remove('is-entering');
      void heroInfo.offsetWidth;
      heroInfo.classList.add('is-entering');
    }

    const isBusy = state.busyRepoId === r.id;
    const hasUpdate = !!(r.installed && r.remoteVer && r.localVer && r.remoteVer !== r.localVer);

    if(r.comingSoon){
      badge.className = 'rl-status-badge';
      badge.textContent = 'СКОРО';
      playBtn.disabled = true;
      playBtn.className = 'rl-play-btn is-soon';
      playLbl.textContent = 'СКОРО';
      if(moreWrap) moreWrap.classList.add('hidden');
    } else {
      badge.className = 'rl-status-badge' + (r.installed ? (hasUpdate ? ' update' : ' installed') : '');
      badge.textContent = isBusy ? 'ЗАГРУЗКА...' : (r.installed ? (hasUpdate ? 'ДОСТУПНО ОБНОВЛЕНИЕ' : 'УСТАНОВЛЕНО') : 'НЕ УСТАНОВЛЕНО');

      playBtn.disabled = isBusy;
      playBtn.className = 'rl-play-btn' + (r.installed ? (hasUpdate ? ' is-update' : ' is-ready') : '');
      playLbl.textContent = isBusy ? 'ЗАГРУЗКА...' : (r.installed ? (hasUpdate ? 'ОБНОВИТЬ' : 'ИГРАТЬ ▶') : 'УСТАНОВИТЬ');

      dirBtn.classList.toggle('hidden', !r.installed);
      if(scBtn) scBtn.classList.toggle('hidden', !r.installed);
      delBtn.classList.toggle('hidden', !r.installed);
      verBtn.classList.toggle('hidden', !r.installed);
      locBtn.classList.toggle('hidden', !!r.installed);
      if(moreWrap) moreWrap.classList.remove('hidden');
    }

    notesSub.textContent = r.releaseTag ? ('Release ' + r.releaseTag) : 'GitHub Feed';
    notesBody.innerHTML = '';
    const notes = r.notes || [];
    if(!notes.length){
      notesBody.innerHTML = '<div class="rl-note-item"><p>Нет записей о релизах или обновлениях. Нажмите «↻ Проверить обновления».</p></div>';
    } else {
      notes.forEach(n => {
        const item = document.createElement('div');
        item.className = 'rl-note-item';
        item.innerHTML =
          '<b>' + escapeHtml(n.title || '') + '<small>' + escapeHtml(n.date || '') + '</small></b>' +
          '<p>' + escapeHtml(n.body || '') + '</p>';
        notesBody.appendChild(item);
      });
    }
  }

  function renderProgressUI(){
    const wrap = document.getElementById('rl-progress-wrap');
    const mini = document.getElementById('rl-mini-dl');
    const p = state.progress || {};
    const sel = getSelected();

    if(!p.active){
      if(wrap) wrap.classList.add('hidden');
      if(mini) mini.classList.add('hidden');
      return;
    }

    const onSamePage = !p.id || (sel && sel.id === p.id);
    if(onSamePage){
      if(wrap) wrap.classList.remove('hidden');
      if(mini) mini.classList.add('hidden');
      const txt = document.getElementById('rl-progress-text');
      const pct = document.getElementById('rl-progress-pct');
      const fill = document.getElementById('rl-progress-fill');
      if(txt) txt.textContent = p.text || 'Загрузка...';
      if(pct) pct.textContent = (p.pct || 0) + '%';
      if(fill) fill.style.width = Math.max(0, Math.min(100, p.pct || 0)) + '%';
    } else {
      if(wrap) wrap.classList.add('hidden');
      if(mini) mini.classList.remove('hidden');
      const dlRepo = state.repos.find(x => x.id === p.id);
      const nameEl = document.getElementById('rl-mini-dl-name');
      const pctEl = document.getElementById('rl-mini-dl-pct');
      const fillEl = document.getElementById('rl-mini-dl-fill');
      if(nameEl) nameEl.textContent = dlRepo ? getDisplayTitle(dlRepo) : 'Загрузка...';
      if(pctEl) pctEl.textContent = (p.pct || 0) + '%';
      if(fillEl) fillEl.style.width = Math.max(0, Math.min(100, p.pct || 0)) + '%';
    }
  }

  function renderAll(){
    applyRusyaBrand();
    renderSidebar();
    renderMain();
    renderProgressUI();
  }

  function escapeHtml(s){
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function bindEvents(){
    const miniDl = document.getElementById('rl-mini-dl');
    if(miniDl){
      miniDl.addEventListener('click', () => {
        if(state.progress && state.progress.id){
          state.selectedId = state.progress.id;
          renderAll();
        }
      });
    }

    document.getElementById('btn-primary-action').addEventListener('click', () => {
      const r = getSelected();
      if(!r){
        document.getElementById('modal-add').classList.remove('hidden');
        return;
      }
      if(r.comingSoon) return;
      const hasUpdate = !!(r.installed && r.remoteVer && r.localVer && r.remoteVer !== r.localVer);
      if(!r.installed){
        const instModal = document.getElementById('modal-install');
        const instTitle = document.getElementById('install-modal-title');
        const instInp = document.getElementById('inp-game-install-dir');
        if(instModal && instInp){
          if(instTitle) instTitle.textContent = 'Установить «' + getDisplayTitle(r) + '»';
          const base = (state.installRoot || '').replace(/[\\\/]+$/, '');
          const folderName = (r.title || r.repo).replace(/[<>:"/\\|?*]/g, '_');
          instInp.value = base ? (base + '\\' + folderName) : folderName;
          instModal.dataset.repoId = r.id;
          instModal.classList.remove('hidden');
          return;
        }
      }
      if(!r.installed || hasUpdate){
        send('installOrUpdate', { id: r.id });
      } else {
        send('launch', { id: r.id });
      }
    });

    const moreBtn = document.getElementById('btn-more-menu');
    const moreMenu = document.getElementById('rl-more-menu');
    if(moreBtn && moreMenu){
      moreBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        moreMenu.classList.toggle('hidden');
      });
      document.addEventListener('click', (ev) => {
        if(!moreMenu.classList.contains('hidden') && !ev.target.closest('#rl-more-wrap')){
          moreMenu.classList.add('hidden');
        }
      });
    }
    const closeMore = () => { if(moreMenu) moreMenu.classList.add('hidden'); };

    document.getElementById('btn-install-launcher').addEventListener('click', () => send('installLauncherToDisk'));
    document.getElementById('btn-self-update').addEventListener('click', () => send('selfUpdate'));
    document.getElementById('btn-scan-pc').addEventListener('click', () => send('scanLocal'));
    document.getElementById('btn-verify-pc').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('verifyOne', { id: r.id });
    });
    document.getElementById('btn-locate-pc').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('locateExe', { id: r.id });
    });
    document.getElementById('btn-check-updates').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      send('checkUpdates', r ? { id: r.id } : {});
    });
    const notesBtn = document.getElementById('btn-open-notes');
    const notesModal = document.getElementById('modal-notes');
    const notesClose = document.getElementById('btn-notes-close');
    if(notesBtn && notesModal) notesBtn.addEventListener('click', () => { closeMore(); notesModal.classList.remove('hidden'); });
    if(notesClose && notesModal) notesClose.addEventListener('click', () => notesModal.classList.add('hidden'));
    if(notesModal) notesModal.addEventListener('click', (ev) => { if(ev.target === notesModal) notesModal.classList.add('hidden'); });
    document.getElementById('btn-open-github').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('openGithub', { id: r.id });
    });
    const instModal = document.getElementById('modal-install');
    const instBrowse = document.getElementById('btn-browse-install-dir');
    const instConfirm = document.getElementById('btn-install-confirm');
    const instCancel = document.getElementById('btn-install-cancel');
    if(instBrowse){
      instBrowse.addEventListener('click', () => {
        const cur = document.getElementById('inp-game-install-dir').value.trim();
        send('browseInstallFolder', { current: cur });
      });
    }
    if(instCancel && instModal){
      instCancel.addEventListener('click', () => instModal.classList.add('hidden'));
      instModal.addEventListener('click', (ev) => { if(ev.target === instModal) instModal.classList.add('hidden'); });
    }
    if(instConfirm && instModal){
      instConfirm.addEventListener('click', () => {
        const id = instModal.dataset.repoId || (getSelected()?.id || '');
        const targetDir = document.getElementById('inp-game-install-dir').value.trim();
        instModal.classList.add('hidden');
        if(id) send('installOrUpdate', { id, targetDir });
      });
    }

    const gitErrModal = document.getElementById('modal-git-error');
    const gitDriveBtn = document.getElementById('btn-git-gdrive');
    const gitRetryBtn = document.getElementById('btn-git-retry');
    const gitCloseBtn = document.getElementById('btn-git-close');
    if(gitDriveBtn){
      gitDriveBtn.addEventListener('click', () => {
        if(gitErrModal) gitErrModal.classList.add('hidden');
        send('openGDriveBackup');
      });
    }
    if(gitRetryBtn){
      gitRetryBtn.addEventListener('click', () => {
        if(gitErrModal) gitErrModal.classList.add('hidden');
        send('checkUpdates');
      });
    }
    if(gitCloseBtn && gitErrModal){
      gitCloseBtn.addEventListener('click', () => gitErrModal.classList.add('hidden'));
      gitErrModal.addEventListener('click', (ev) => { if(ev.target === gitErrModal) gitErrModal.classList.add('hidden'); });
    }

    document.getElementById('btn-open-dir').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('openDir', { id: r.id });
    });
    const scBtn = document.getElementById('btn-create-shortcut');
    if(scBtn) scBtn.addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('createGameShortcut', { id: r.id });
    });
    document.getElementById('btn-uninstall').addEventListener('click', () => {
      closeMore();
      const r = getSelected();
      if(r) send('uninstall', { id: r.id });
    });

    const sidebar = document.getElementById('rl-sidebar');
    const btnCollapse = document.getElementById('btn-toggle-sidebar');
    const btnOpenSide = document.getElementById('btn-open-sidebar');
    if(sidebar && btnCollapse && btnOpenSide){
      btnCollapse.addEventListener('click', () => {
        sidebar.classList.add('collapsed');
        btnOpenSide.classList.remove('hidden');
      });
      btnOpenSide.addEventListener('click', () => {
        sidebar.classList.remove('collapsed');
        btnOpenSide.classList.add('hidden');
      });
    }

    const filterBtn = document.getElementById('btn-filter-installed');
    if(filterBtn){
      filterBtn.addEventListener('click', () => {
        state.filterInstalled = !state.filterInstalled;
        filterBtn.classList.toggle('active', state.filterInstalled);
        renderSidebar();
      });
    }

    const settingsDrawer = document.getElementById('settings-drawer');
    const chkReorder = document.getElementById('chk-reorder-mode');
    const chkMusic = document.getElementById('chk-menu-music');
    const chkRusya = document.getElementById('chk-rusya-mode');
    if(chkReorder){
      chkReorder.addEventListener('change', () => {
        state.reorderMode = !!chkReorder.checked;
        renderSidebar();
      });
    }
    if(chkMusic){
      chkMusic.addEventListener('change', () => {
        state.menuMusicEnabled = !!chkMusic.checked;
        const sel = getSelected();
        syncThemeAudio(sel ? (sel.themeUrl || '') : '');
      });
    }
    if(chkRusya){
      chkRusya.addEventListener('change', () => {
        state.rusyaMode = !!chkRusya.checked;
        renderAll();
      });
    }
    document.addEventListener('pointerdown', () => {
      const sel = getSelected();
      if(state.menuMusicEnabled && sel && sel.themeUrl) syncThemeAudio(sel.themeUrl);
    }, { once: true });
    document.getElementById('btn-open-settings').addEventListener('click', () => {
      if(!settingsDrawer) return;
      const opening = settingsDrawer.classList.contains('hidden');
      if(opening){
        document.getElementById('inp-install-dir').value = state.installRoot || '';
        const chk = document.getElementById('chk-autostart');
        if(chk) chk.checked = !!state.autoStart;
        const chkMin = document.getElementById('chk-start-minimized');
        if(chkMin) chkMin.checked = !!state.startMinimizedOnBoot;
        const chkUpd = document.getElementById('chk-check-updates-start');
        if(chkUpd) chkUpd.checked = state.checkUpdatesOnStart !== false;
        const chkSc = document.getElementById('chk-shortcut-install');
        if(chkSc) chkSc.checked = !!state.createShortcutOnInstall;
        if(chkReorder) chkReorder.checked = !!state.reorderMode;
        if(chkMusic) chkMusic.checked = state.menuMusicEnabled !== false;
        if(chkRusya) chkRusya.checked = !!state.rusyaMode;
      }
      settingsDrawer.classList.toggle('hidden');
      if(sidebar) sidebar.classList.toggle('settings-open', opening);
    });
    document.getElementById('btn-settings-self-update').addEventListener('click', () => {
      if(settingsDrawer) settingsDrawer.classList.add('hidden');
      if(sidebar) sidebar.classList.remove('settings-open');
      send('selfUpdate');
    });
    const setInstBtn = document.getElementById('btn-set-install-launcher');
    if(setInstBtn){
      setInstBtn.addEventListener('click', () => {
        if(settingsDrawer) settingsDrawer.classList.add('hidden');
        if(sidebar) sidebar.classList.remove('settings-open');
        send('installLauncherToDisk');
      });
    }
    document.getElementById('btn-set-save').addEventListener('click', () => {
      const installRoot = document.getElementById('inp-install-dir').value.trim();
      const chk = document.getElementById('chk-autostart');
      const autoStart = chk ? !!chk.checked : false;
      const chkMin = document.getElementById('chk-start-minimized');
      const startMinimizedOnBoot = chkMin ? !!chkMin.checked : false;
      const chkUpd = document.getElementById('chk-check-updates-start');
      const checkUpdatesOnStart = chkUpd ? !!chkUpd.checked : true;
      const chkSc = document.getElementById('chk-shortcut-install');
      const createShortcutOnInstall = chkSc ? !!chkSc.checked : false;
      const menuMusicEnabled = chkMusic ? !!chkMusic.checked : true;
      const rusyaMode = chkRusya ? !!chkRusya.checked : false;
      state.menuMusicEnabled = menuMusicEnabled;
      state.rusyaMode = rusyaMode;
      if(chkReorder) state.reorderMode = !!chkReorder.checked;
      if(settingsDrawer) settingsDrawer.classList.add('hidden');
      if(sidebar) sidebar.classList.remove('settings-open');
      renderAll();
      const sel = getSelected();
      syncThemeAudio(sel ? (sel.themeUrl || '') : '');
      send('saveSettings', { installRoot, autoStart, startMinimizedOnBoot, checkUpdatesOnStart, createShortcutOnInstall, menuMusicEnabled, rusyaMode });
    });
  }

  if(hasWebView){
    window.chrome.webview.addEventListener('message', ev => {
      let msg;
      try{ msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; }catch(e){ return; }
      if(!msg) return;
      if(msg.type === 'state'){
        state = Object.assign(state, msg.payload || {});
        const instBtn = document.getElementById('btn-install-launcher');
        if(instBtn) instBtn.classList.toggle('hidden', !!state.launcherInstalledOnDisk);
        const setInstBtn = document.getElementById('btn-set-install-launcher');
        if(setInstBtn) setInstBtn.classList.toggle('hidden', !!state.launcherInstalledOnDisk);
        const verCorner = document.getElementById('rl-launcher-ver');
        if(verCorner && state.launcherVersion) verCorner.textContent = state.launcherVersion;
        if(!state.selectedId && state.repos.length) state.selectedId = state.repos[0].id;
        renderAll();
      } else if(msg.type === 'progress'){
        const p = msg.payload || {};
        if(!p.active){
          state.progress = { active: false, id: '', text: '', pct: 0 };
          state.busyRepoId = '';
          renderMain();
          renderProgressUI();
          return;
        }
        state.busyRepoId = p.id || state.busyRepoId;
        state.progress = {
          active: true,
          id: p.id || '',
          text: p.text || 'Загрузка...',
          pct: p.pct || 0
        };
        renderProgressUI();
      } else if(msg.type === 'selfUpdate'){
        const p = msg.payload || {};
        const btn = document.getElementById('btn-self-update');
        const setBtn = document.getElementById('btn-settings-self-update');
        const verNote = document.getElementById('rl-self-ver-note');
        if(btn){
          btn.classList.toggle('hidden', !p.available);
          if(p.available) btn.textContent = '⬇ Обновить лаунчер (' + (p.version || '') + ')';
        }
        if(setBtn){
          setBtn.textContent = p.available
            ? ('⬇ Установить обновление (' + (p.version || '') + ')')
            : '⬇ Проверить и обновить лаунчер';
        }
        if(verNote && p.version && !p.available){
          verNote.textContent = p.version + ' · актуально';
        }
      } else if(msg.type === 'pickedInstallFolder'){
        const p = msg.payload || {};
        const instModal = document.getElementById('modal-install');
        const instInp = document.getElementById('inp-game-install-dir');
        if(p.path && instInp){
          const id = instModal ? instModal.dataset.repoId : '';
          const r = state.repos.find(x => x.id === id) || getSelected();
          const folderName = r ? (r.title || r.repo).replace(/[<>:"/\\|?*]/g, '_') : '';
          const cleanBase = p.path.replace(/[\\\/]+$/, '');
          instInp.value = folderName ? (cleanBase + '\\' + folderName) : cleanBase;
        }
      } else if(msg.type === 'bootStatus'){
        const p = msg.payload || {};
        const st = document.getElementById('rl-boot-status');
        const bar = document.getElementById('rl-boot-bar');
        if(st && p.text) st.textContent = p.text;
        if(bar && p.pct != null) bar.style.width = Math.max(5, Math.min(100, p.pct)) + '%';
      } else if(msg.type === 'bootDone'){
        if(window.__closeBootAnim) window.__closeBootAnim();
      } else if(msg.type === 'gitOffline'){
        const gitErrModal = document.getElementById('modal-git-error');
        if(gitErrModal) gitErrModal.classList.remove('hidden');
      } else if(msg.type === 'toast'){
        showToast(msg.text || '');
      }
    });
  } else {
    // Превью-данные для проверки в обычном браузере
    state.repos = [
      {
        id: 'demo/fnag',
        fullName: 'username/Five-Nights-At-Garnitura',
        repo: 'Five-Nights-At-Garnitura',
        title: "Five Nights at Garnitura's 1.0",
        description: 'Хоррор-игра с 6 ночами, смартфоном, экстра-режимом и 7-главой аниме-новеллой «Бабочки и Цветочки».',
        installed: true,
        localVer: 'v1.0.0',
        remoteVer: 'v1.0.2',
        updatedAt: '25.12.2026',
        releaseTag: 'v1.0.2',
        bannerUrl: 'assets/games/fnag/bg.webp',
        characterUrl: 'assets/games/fnag/char.png',
        notes: [
          { title: 'Release v1.0.2 — Бабочки и Цветочки + Эмоции', date: '25.12.2026', body: 'Добавлены 6 новых глав, разные позы и эмоции персонажей, а также поддержка автообновления через лаунчер.' },
          { title: 'Release v1.0.0 — Стабильный релиз', date: '23.12.2026', body: 'Финальная сборка основной игры.' }
        ]
      },
      {
        id: 'demo/butterflies',
        fullName: 'username/Butterflies-And-Flowers',
        repo: 'Butterflies-And-Flowers',
        title: 'Бабочки и Цветочки',
        description: 'Отдельная школьная визуальная новелла по мотивам FNAG с адвент-календарём.',
        installed: false,
        localVer: '',
        remoteVer: 'v1.0.0',
        updatedAt: '25.12.2026',
        releaseTag: 'v1.0.0',
        bannerUrl: 'assets/games/butterflies/bg.jpg',
        characterUrl: 'assets/games/butterflies/char.png',
        notes: [
          { title: 'Release v1.0.0', date: '25.12.2026', body: 'Первый публичный релиз новеллы.' }
        ]
      }
    ];
    state.selectedId = state.repos[0].id;
  }

  function initBootAnim(){
    const el = document.getElementById('rl-boot-anim');
    if(!el) return;
    const titleEl = document.getElementById('rl-boot-title');
    if(titleEl){
      const txt = titleEl.textContent || 'DARK LAUNCHER';
      titleEl.innerHTML = '';
      Array.from(txt).forEach((ch, idx) => {
        const sp = document.createElement('span');
        sp.style.setProperty('--i', idx);
        if(ch === ' '){
          sp.className = 'space';
          sp.innerHTML = '&nbsp;';
        } else {
          sp.textContent = ch;
        }
        titleEl.appendChild(sp);
      });
    }
    let done = false;
    const close = () => {
      if(done) return;
      done = true;
      el.classList.add('leaving');
      setTimeout(() => el.classList.add('hidden'), 460);
    };
    window.__closeBootAnim = close;
    el.addEventListener('click', close);
    if(!hasWebView){
      const bar = document.getElementById('rl-boot-bar');
      if(bar) setTimeout(() => { bar.style.width = '100%'; }, 100);
      setTimeout(close, 1400);
    } else {
      // Страховочный таймаут на случай медленной сети
      setTimeout(close, 9000);
    }
  }

  initBootAnim();
  bindEvents();
  renderAll();
  if(hasWebView) send('init');
})();
