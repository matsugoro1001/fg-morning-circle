/**
 * FG Morning Circle - Main Application Controller
 * 全体タブナビゲーション、ルーレット連携、紙吹雪演出、名簿・やりたいことリストの編集UIを制御
 */

import { store } from './store.js';
import { sound } from './audio.js';
import { RouletteWheel } from './wheel.js';
import { CalendarView } from './calendar.js';

// 自前実装の軽量・高演出パーティクル（紙吹雪）
class ConfettiEffect {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.animationId = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  fire(count = 90) {
    const colors = ['#FFD166', '#EF476F', '#06D6A0', '#118AB2', '#9D4EDD', '#F77F00'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2 - 40,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.8) * 18,
        size: Math.random() * 8 + 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.2,
        opacity: 1,
        life: 0
      });
    }

    if (!this.animationId) {
      this.loop();
    }
  }

  loop() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35; // gravity
      p.vx *= 0.98; // air resistance
      p.rotation += p.rotSpeed;
      p.life++;
      if (p.life > 90) {
        p.opacity -= 0.02;
      }

      if (p.opacity <= 0 || p.y > this.canvas.height) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rotation);
      this.ctx.fillStyle = p.color;
      this.ctx.globalAlpha = Math.max(0, p.opacity);
      this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      this.ctx.restore();
    }

    if (this.particles.length > 0) {
      this.animationId = requestAnimationFrame(() => this.loop());
    } else {
      this.animationId = null;
    }
  }
}

class App {
  constructor() {
    this.currentTab = 'member-roulette';
    this.confetti = new ConfettiEffect(document.getElementById('confetti-canvas'));
    this.initRoulettes();
    this.initCalendar();
    this.initUI();
    this.renderAll();

    store.subscribe(() => {
      this.onStoreUpdate();
    });
  }

  initRoulettes() {
    // 1. 名簿ルーレット
    const memberCanvas = document.getElementById('member-wheel-canvas');
    this.memberWheel = new RouletteWheel(memberCanvas, {
      spinDuration: 5200,
      onSpinStart: () => {
        document.getElementById('spin-member-btn').disabled = true;
        document.getElementById('spin-member-btn').classList.add('opacity-50');
      },
      onSpinEnd: (item) => {
        document.getElementById('spin-member-btn').disabled = false;
        document.getElementById('spin-member-btn').classList.remove('opacity-50');
        if (item) {
          this.confetti.fire(120);
          this.showMemberWinnerModal(item);
        }
      }
    });

    // 2. やりたいことルーレット
    const activityCanvas = document.getElementById('activity-wheel-canvas');
    this.activityWheel = new RouletteWheel(activityCanvas, {
      spinDuration: 5200,
      onSpinStart: () => {
        document.getElementById('spin-activity-btn').disabled = true;
        document.getElementById('spin-activity-btn').classList.add('opacity-50');
      },
      onSpinEnd: (item) => {
        document.getElementById('spin-activity-btn').disabled = false;
        document.getElementById('spin-activity-btn').classList.remove('opacity-50');
        if (item) {
          this.confetti.fire(120);
          this.showActivityWinnerModal(item);
        }
      }
    });
  }

  initCalendar() {
    const calContainer = document.getElementById('calendar-container');
    this.calendarView = new CalendarView(calContainer, {
      onRecordSaved: () => {
        this.updateMemberWheelCandidates();
        this.renderStatsList();
      }
    });
  }

  initUI() {
    // タブ切り替え
    const tabs = document.querySelectorAll('.nav-tab-btn');
    tabs.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        this.switchTab(targetTab);
      });
    });

    // 名簿ルーレット スピンボタン
    document.getElementById('spin-member-btn').addEventListener('click', () => {
      sound.playPop();
      this.memberWheel.spin();
    });

    // やりたいことルーレット スピンボタン
    document.getElementById('spin-activity-btn').addEventListener('click', () => {
      sound.playPop();
      this.activityWheel.spin();
    });

    // サウンドトグルボタン
    const soundToggle = document.getElementById('sound-toggle-btn');
    soundToggle.addEventListener('click', () => {
      const isMuted = !store.settings.soundEnabled;
      store.updateSettings({ soundEnabled: isMuted });
      sound.enabled = isMuted;
      this.updateSoundButtonUI();
    });
    sound.enabled = store.settings.soundEnabled;
    this.updateSoundButtonUI();

    // 巡目限定トグル
    const unservedOnlyCheckbox = document.getElementById('setting-only-unserved');
    if (unservedOnlyCheckbox) {
      unservedOnlyCheckbox.checked = store.settings.onlyUnservedMembers;
      unservedOnlyCheckbox.addEventListener('change', (e) => {
        store.updateSettings({ onlyUnservedMembers: e.target.checked });
        this.updateMemberWheelCandidates();
      });
    }

    // キーボードショートカット (SpaceキーまたはEnterキーで現在のタブのルーレット回転)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        return;
      }
      if (e.code === 'Space' || (e.ctrlKey && e.code === 'Enter') || (e.metaKey && e.code === 'Enter')) {
        e.preventDefault();
        if (this.currentTab === 'member-roulette' && !this.memberWheel.isSpinning) {
          this.memberWheel.spin();
        } else if (this.currentTab === 'activity-roulette' && !this.activityWheel.isSpinning) {
          this.activityWheel.spin();
        }
      }
    });

    // 名簿・やりたいことリストの管理フォームイベント
    this.initManageEvents();

    // データバックアップイベント
    this.initBackupEvents();
  }

  updateSoundButtonUI() {
    const btn = document.getElementById('sound-toggle-btn');
    if (!btn) return;
    if (store.settings.soundEnabled) {
      btn.innerHTML = `
        <svg class="w-5 h-5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"/></svg>
        <span class="text-xs font-semibold text-slate-700 hidden sm:inline">効果音 ON</span>
      `;
    } else {
      btn.innerHTML = `
        <svg class="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15zM17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"/></svg>
        <span class="text-xs font-semibold text-slate-400 hidden sm:inline">効果音 OFF</span>
      `;
    }
  }

  switchTab(tabId) {
    this.currentTab = tabId;
    document.querySelectorAll('.tab-content-panel').forEach(panel => {
      panel.classList.add('hidden');
    });
    const activePanel = document.getElementById(`panel-${tabId}`);
    if (activePanel) activePanel.classList.remove('hidden');

    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      if (btn.dataset.tab === tabId) {
        btn.classList.add('active', 'border-sky-500', 'text-sky-600', 'bg-sky-50/60');
        btn.classList.remove('border-transparent', 'text-slate-600');
      } else {
        btn.classList.remove('active', 'border-sky-500', 'text-sky-600', 'bg-sky-50/60');
        btn.classList.add('border-transparent', 'text-slate-600');
      }
    });

    // タブ切り替え時にホイールの再描画
    if (tabId === 'member-roulette') {
      setTimeout(() => {
        this.memberWheel.setupDpr();
        this.memberWheel.draw();
      }, 50);
    } else if (tabId === 'activity-roulette') {
      setTimeout(() => {
        this.activityWheel.setupDpr();
        this.activityWheel.draw();
      }, 50);
    }
  }

  onStoreUpdate() {
    this.updateMemberWheelCandidates();
    this.updateActivityWheelCandidates();
    this.renderStatsList();
    this.renderManageLists();
  }

  renderAll() {
    this.updateMemberWheelCandidates();
    this.updateActivityWheelCandidates();
    this.renderStatsList();
    this.renderManageLists();
  }

  updateMemberWheelCandidates() {
    const candidates = store.getRouletteCandidates();
    const items = candidates.map(c => ({
      id: c.id,
      text: c.name,
      title: c.name,
      original: c
    }));
    this.memberWheel.setItems(items);

    // 候補数や巡目バッジの更新
    const stats = store.getMemberStats();
    const countBadge = document.getElementById('member-candidates-badge');
    if (countBadge) {
      countBadge.innerHTML = `
        <span class="font-bold text-sky-700">第${stats.currentRound}巡目</span>（候補: <strong>${items.length}</strong> / 全${stats.totalActive}人）
      `;
    }

    const roundNotice = document.getElementById('round-completion-notice');
    if (roundNotice) {
      if (stats.isRoundJustCompleted) {
        roundNotice.classList.remove('hidden');
        roundNotice.innerHTML = `
          <div>
            ✨ <strong>第${stats.currentRound - 1}巡目 全員達成！</strong> 全員の担当が完了しました。自動的に<strong>第${stats.currentRound}巡目</strong>がスタートしています！
          </div>
          <button onclick="this.parentElement.classList.add('hidden')" class="text-xs bg-white/20 hover:bg-white/30 px-2 py-1 rounded">✕</button>
        `;
      } else {
        roundNotice.classList.add('hidden');
      }
    }
  }

  updateActivityWheelCandidates() {
    const activities = store.getActiveActivities();
    const items = activities.map(a => ({
      id: a.id,
      text: a.title,
      title: a.title,
      original: a
    }));
    this.activityWheel.setItems(items);

    const countBadge = document.getElementById('activity-candidates-badge');
    if (countBadge) {
      countBadge.innerHTML = `候補アイテム数: <strong>${items.length}</strong> 件`;
    }
  }

  renderStatsList() {
    const statsContainer = document.getElementById('member-stats-list');
    if (!statsContainer) return;

    const { stats, currentRound, minCount } = store.getMemberStats();
    const members = store.getActiveMembers();

    statsContainer.innerHTML = members.map(m => {
      const st = stats[m.id] || { count: 0, lastDate: null };
      const isServedThisRound = st.count > minCount;
      return `
        <div class="flex items-center justify-between p-2 rounded-xl border ${isServedThisRound ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-sky-100 shadow-2xs'}">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-2 h-2 rounded-full ${isServedThisRound ? 'bg-slate-300' : 'bg-emerald-500'}"></span>
            <span class="font-bold text-slate-800 text-sm truncate">${m.name}</span>
          </div>
          <div class="flex items-center gap-2">
            ${isServedThisRound ? `
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">今巡済</span>
            ` : `
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">未担当</span>
            `}
            <span class="text-xs text-slate-500 font-semibold">${st.count}回</span>
          </div>
        </div>
      `;
    }).join('');
  }

  showMemberWinnerModal(item) {
    const modal = document.getElementById('winner-modal');
    const titleEl = document.getElementById('winner-title');
    const nameEl = document.getElementById('winner-name');
    const subEl = document.getElementById('winner-sub');
    const recordBtn = document.getElementById('winner-record-btn');
    const closeBtn = document.getElementById('winner-close-btn');

    titleEl.textContent = '🎉 今日の担当者が決まりました！';
    nameEl.textContent = item.text;
    nameEl.className = 'text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 my-4 tracking-tight animate-bounce';
    subEl.textContent = `朝サークルをリードして盛り上げましょう！`;

    // 本日の日付
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    recordBtn.textContent = `📅 今日の担当としてカレンダーに記録する`;
    recordBtn.onclick = () => {
      const existing = store.getRecord(todayStr) || {};
      store.setRecord(todayStr, {
        memberId: item.original.id,
        activity: existing.activity || '',
        memo: existing.memo || ''
      });
      modal.classList.add('hidden');
      sound.playCheer();
      alert(`「${item.text}」さんを ${todayStr} の担当としてカレンダーに記録しました！`);
    };

    closeBtn.onclick = () => {
      modal.classList.add('hidden');
    };

    modal.classList.remove('hidden');
  }

  showActivityWinnerModal(item) {
    const modal = document.getElementById('winner-modal');
    const titleEl = document.getElementById('winner-title');
    const nameEl = document.getElementById('winner-name');
    const subEl = document.getElementById('winner-sub');
    const recordBtn = document.getElementById('winner-record-btn');
    const closeBtn = document.getElementById('winner-close-btn');

    titleEl.textContent = '🎯 朝サークルでやることはこれ！';
    nameEl.textContent = item.text;
    nameEl.className = 'text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-600 my-4 tracking-tight animate-bounce';
    subEl.textContent = `みんなで楽しく取り組みましょう！`;

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    recordBtn.textContent = `📅 今日の活動としてカレンダーに記録する`;
    recordBtn.onclick = () => {
      const existing = store.getRecord(todayStr) || {};
      store.setRecord(todayStr, {
        memberId: existing.memberId || null,
        activity: item.text,
        memo: existing.memo || ''
      });
      modal.classList.add('hidden');
      sound.playCheer();
      alert(`「${item.text}」を ${todayStr} の活動としてカレンダーに記録しました！`);
    };

    closeBtn.onclick = () => {
      modal.classList.add('hidden');
    };

    modal.classList.remove('hidden');
  }

  /* ------------------- 管理パネル（名簿・やりたいこと） ------------------- */

  initManageEvents() {
    // 新規メンバー追加
    const addMemberForm = document.getElementById('add-member-form');
    if (addMemberForm) {
      addMemberForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('new-member-name');
        if (input && input.value.trim()) {
          store.addMember(input.value.trim());
          input.value = '';
          sound.playPop();
        }
      });
    }

    // 新規アクティビティ追加
    const addActivityForm = document.getElementById('add-activity-form');
    if (addActivityForm) {
      addActivityForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('new-activity-title');
        if (input && input.value.trim()) {
          store.addActivity(input.value.trim());
          input.value = '';
          sound.playPop();
        }
      });
    }
  }

  renderManageLists() {
    // 1. 名簿一覧
    const memberListEl = document.getElementById('manage-member-list');
    if (memberListEl) {
      const members = store.getMembers();
      memberListEl.innerHTML = members.map((m, idx) => `
        <div class="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white shadow-2xs hover:border-slate-300 transition-colors">
          <div class="flex items-center gap-3">
            <span class="text-xs font-bold text-slate-400 w-5">${idx + 1}</span>
            <span class="font-bold text-slate-800 text-sm">${m.name}</span>
          </div>
          <div class="flex items-center gap-2">
            <label class="flex items-center gap-1 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" class="toggle-member-active rounded text-sky-600 focus:ring-sky-500" data-id="${m.id}" ${m.active ? 'checked' : ''}>
              <span class="text-[11px]">${m.active ? '有効' : '休会'}</span>
            </label>
            <button class="delete-member-btn text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition-colors" data-id="${m.id}" title="削除">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
      `).join('');

      // イベントリスナー
      memberListEl.querySelectorAll('.toggle-member-active').forEach(chk => {
        chk.addEventListener('change', (e) => {
          store.updateMember(e.target.dataset.id, { active: e.target.checked });
        });
      });

      memberListEl.querySelectorAll('.delete-member-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const id = btn.dataset.id;
          const member = store.getMembers().find(m => m.id === id);
          if (confirm(`「${member ? member.name : ''}」さんを名簿から削除しますか？`)) {
            store.deleteMember(id);
          }
        });
      });
    }

    // 2. やりたいこと一覧
    const activityListEl = document.getElementById('manage-activity-list');
    if (activityListEl) {
      const activities = store.getActivities();
      activityListEl.innerHTML = activities.map((a, idx) => `
        <div class="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white shadow-2xs hover:border-slate-300 transition-colors">
          <div class="flex items-center gap-3">
            <span class="text-xs font-bold text-slate-400 w-5">${idx + 1}</span>
            <span class="font-bold text-slate-800 text-sm">${a.title}</span>
          </div>
          <div class="flex items-center gap-2">
            <label class="flex items-center gap-1 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" class="toggle-activity-active rounded text-indigo-600 focus:ring-indigo-500" data-id="${a.id}" ${a.active ? 'checked' : ''}>
              <span class="text-[11px]">${a.active ? '有効' : '除外中'}</span>
            </label>
            <button class="delete-activity-btn text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition-colors" data-id="${a.id}" title="削除">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
      `).join('');

      activityListEl.querySelectorAll('.toggle-activity-active').forEach(chk => {
        chk.addEventListener('change', (e) => {
          store.updateActivity(e.target.dataset.id, { active: e.target.checked });
        });
      });

      activityListEl.querySelectorAll('.delete-activity-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const id = btn.dataset.id;
          const act = store.getActivities().find(a => a.id === id);
          if (confirm(`「${act ? act.title : ''}」をリストから削除しますか？`)) {
            store.deleteActivity(id);
          }
        });
      });
    }
  }

  /* ------------------- バックアップ・インポート ------------------- */

  initBackupEvents() {
    const exportBtn = document.getElementById('export-data-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const json = store.exportDataJSON();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const now = new Date().toISOString().slice(0, 10);
        a.download = `fg_morning_circle_backup_${now}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    const importFile = document.getElementById('import-file-input');
    if (importFile) {
      importFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
          const result = store.importDataJSON(event.target.result);
          if (result.success) {
            alert('データを正常に復元・インポートしました！');
            location.reload();
          } else {
            alert('データの読み込みに失敗しました: ' + result.error);
          }
        };
        reader.readAsText(file);
      });
    }

    const resetBtn = document.getElementById('reset-default-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (confirm('名簿・やりたいことリスト・カレンダー記録をすべて初期状態にリセットしますか？この操作は取り消せません。')) {
          store.resetToDefault();
          alert('初期状態にリセットしました。');
          location.reload();
        }
      });
    }
  }
}

// 起動
window.addEventListener('DOMContentLoaded', () => {
  new App();
});
