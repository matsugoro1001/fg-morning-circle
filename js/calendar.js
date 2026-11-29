/**
 * FG Morning Circle - Calendar Component
 * 朝サークルの担当者とやったことを月間グリッドで閲覧・記録・編集するUI。
 */

import { store } from './store.js';

export class CalendarView {
  constructor(container, options = {}) {
    this.container = container;
    this.options = Object.assign({
      onSelectDate: (dateStr) => {},
      onRecordSaved: (record) => {},
    }, options);

    const now = new Date();
    this.currentYear = now.getFullYear();
    this.currentMonth = now.getMonth(); // 0-indexed
    this.selectedDateStr = null;

    this.render();
    store.subscribe(() => {
      this.updateView();
    });
  }

  prevMonth() {
    this.currentMonth--;
    if (this.currentMonth < 0) {
      this.currentMonth = 11;
      this.currentYear--;
    }
    this.updateView();
  }

  nextMonth() {
    this.currentMonth++;
    if (this.currentMonth > 11) {
      this.currentMonth = 0;
      this.currentYear++;
    }
    this.updateView();
  }

  goToToday() {
    const now = new Date();
    this.currentYear = now.getFullYear();
    this.currentMonth = now.getMonth();
    this.updateView();
  }

  formatDateKey(year, month, day) {
    const m = String(month + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${year}-${m}-${d}`;
  }

  render() {
    this.container.innerHTML = `
      <div class="calendar-wrapper bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <!-- カレンダー上部ヘッダー -->
        <div class="calendar-header p-4 sm:p-5 flex flex-wrap items-center justify-between border-b border-slate-100 gap-3 bg-gradient-to-r from-sky-50/50 to-indigo-50/30">
          <div class="flex items-center gap-3">
            <h2 id="calendar-title" class="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight"></h2>
            <button id="cal-today-btn" class="px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-100 hover:bg-sky-200 rounded-lg transition-colors">今日</button>
          </div>
          
          <div class="flex items-center gap-2">
            <button id="cal-prev-btn" class="p-2 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg border border-slate-200 shadow-sm transition-all" title="前月">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <button id="cal-next-btn" class="p-2 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg border border-slate-200 shadow-sm transition-all" title="翌月">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>
        </div>

        <!-- 巡目サマリーバー -->
        <div id="round-summary-bar" class="px-4 py-2.5 bg-amber-50/70 border-b border-amber-100/80 flex flex-wrap items-center justify-between text-xs sm:text-sm text-amber-900">
          <!-- JSで動的更新 -->
        </div>

        <!-- 曜日ヘッダー -->
        <div class="grid grid-cols-7 text-center font-bold text-xs py-2.5 bg-slate-50 border-b border-slate-200 text-slate-600">
          <div class="text-rose-500">日</div>
          <div>月</div>
          <div>火</div>
          <div>水</div>
          <div>木</div>
          <div>金</div>
          <div class="text-sky-500">土</div>
        </div>

        <!-- 日付セルグリッド -->
        <div id="calendar-days-grid" class="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 bg-slate-100">
          <!-- JSで描画 -->
        </div>
      </div>
    `;

    // イベントリスナーの登録
    this.container.querySelector('#cal-prev-btn').addEventListener('click', () => this.prevMonth());
    this.container.querySelector('#cal-next-btn').addEventListener('click', () => this.nextMonth());
    this.container.querySelector('#cal-today-btn').addEventListener('click', () => this.goToToday());

    this.updateView();
  }

  updateView() {
    const titleEl = this.container.querySelector('#calendar-title');
    const gridEl = this.container.querySelector('#calendar-days-grid');
    const summaryBar = this.container.querySelector('#round-summary-bar');
    if (!titleEl || !gridEl) return;

    // タイトル
    titleEl.textContent = `${this.currentYear}年 ${this.currentMonth + 1}月`;

    // 巡目サマリーの表示
    const stats = store.getMemberStats();
    summaryBar.innerHTML = `
      <div class="flex items-center gap-2">
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-200 text-amber-900">
          第${stats.currentRound}巡目 進行中
        </span>
        <span>未担当: <strong>${stats.unservedMembers.length}</strong> / ${stats.totalActive}人 (担当済: ${stats.servedCountInRound}人)</span>
      </div>
      <div class="text-xs text-amber-800">
        ${stats.isRoundJustCompleted ? `🎉 第${stats.currentRound - 1}巡目が完了し、第${stats.currentRound}巡目がスタートしました！` : `残り: ${stats.unservedMembers.slice(0, 5).map(m => m.name).join('、')}${stats.unservedMembers.length > 5 ? '…' : ''}`}
      </div>
    `;

    // 日付グリッドの構築
    const firstDay = new Date(this.currentYear, this.currentMonth, 1);
    const startDayOfWeek = firstDay.getDay(); // 0(日) - 6(土)
    const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(this.currentYear, this.currentMonth, 0).getDate();

    const today = new Date();
    const todayStr = this.formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

    const membersMap = {};
    store.getMembers().forEach(m => { membersMap[m.id] = m; });
    const records = store.getAllRecords();

    gridEl.innerHTML = '';

    // 前月の余白セル
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const cell = document.createElement('div');
      cell.className = 'min-h-[92px] p-1.5 bg-slate-50/50 text-slate-300 opacity-60';
      cell.innerHTML = `<span class="text-xs font-semibold">${dayNum}</span>`;
      gridEl.appendChild(cell);
    }

    // 当月のセル
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = this.formatDateKey(this.currentYear, this.currentMonth, day);
      const record = records[dateStr];
      const isToday = dateStr === todayStr;
      const dayOfWeek = (startDayOfWeek + day - 1) % 7;

      const cell = document.createElement('div');
      let baseClass = 'min-h-[92px] sm:min-h-[105px] p-1.5 bg-white transition-all cursor-pointer hover:bg-sky-50/50 flex flex-col justify-between group relative ';
      if (isToday) {
        baseClass += ' ring-2 ring-inset ring-sky-500 bg-sky-50/30';
      }
      cell.className = baseClass;
      cell.dataset.date = dateStr;

      let memberBadge = '';
      if (record && record.memberId) {
        const member = membersMap[record.memberId];
        const mName = member ? member.name : '不明';
        memberBadge = `
          <div class="mt-1 flex items-center gap-1 text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded truncate shadow-xs" title="担当: ${mName}">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
            <span class="truncate">${mName}</span>
          </div>
        `;
      }

      let activityBadge = '';
      if (record && record.activity) {
        activityBadge = `
          <div class="mt-0.5 flex items-center gap-1 text-[11px] font-medium bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded truncate border border-indigo-100" title="内容: ${record.activity}">
            <span class="text-[10px]">🎯</span>
            <span class="truncate">${record.activity}</span>
          </div>
        `;
      }

      let memoBadge = '';
      if (record && record.memo) {
        memoBadge = `<span class="text-[10px] text-amber-500" title="メモあり">📝</span>`;
      }

      // 日付テキストの色（日曜日は赤、土曜日は青）
      let numColor = 'text-slate-700';
      if (dayOfWeek === 0) numColor = 'text-rose-600';
      if (dayOfWeek === 6) numColor = 'text-sky-600';

      cell.innerHTML = `
        <div>
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold ${numColor} ${isToday ? 'bg-sky-500 text-white rounded-full w-5 h-5 inline-flex items-center justify-center -ml-0.5' : ''}">${day}</span>
            ${memoBadge}
          </div>
          <div class="mt-1 space-y-1">
            ${memberBadge}
            ${activityBadge}
          </div>
        </div>
        <div class="text-[10px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity text-right">
          編集
        </div>
      `;

      cell.addEventListener('click', () => {
        this.openEditModal(dateStr);
      });

      gridEl.appendChild(cell);
    }

    // 翌月の余白セル
    const totalFilled = startDayOfWeek + daysInMonth;
    const nextDays = (7 - (totalFilled % 7)) % 7;
    for (let day = 1; day <= nextDays; day++) {
      const cell = document.createElement('div');
      cell.className = 'min-h-[92px] p-1.5 bg-slate-50/50 text-slate-300 opacity-60';
      cell.innerHTML = `<span class="text-xs font-semibold">${day}</span>`;
      gridEl.appendChild(cell);
    }
  }

  openEditModal(dateStr) {
    this.selectedDateStr = dateStr;
    const record = store.getRecord(dateStr) || { memberId: '', activity: '', memo: '' };
    const members = store.getActiveMembers();
    const activities = store.getActiveActivities();

    const [y, m, d] = dateStr.split('-');
    const dateObj = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
    const dayStr = dayNames[dateObj.getDay()];

    const modalOverlay = document.getElementById('record-modal-overlay');
    const modalContent = document.getElementById('record-modal-body');
    if (!modalOverlay || !modalContent) return;

    modalContent.innerHTML = `
      <div class="p-6">
        <div class="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <span class="text-xs font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full">活動記録・予定</span>
            <h3 class="text-lg font-bold text-slate-800 mt-1">${y}年${parseInt(m)}月${parseInt(d)}日 (${dayStr})</h3>
          </div>
          <button id="modal-close-btn" class="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <form id="record-form" class="mt-4 space-y-4">
          <!-- 担当者選択 -->
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              朝サークル担当者
            </label>
            <select id="modal-member-select" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 bg-white">
              <option value="">-- 未定 / なし --</option>
              ${members.map(mem => `
                <option value="${mem.id}" ${record.memberId === mem.id ? 'selected' : ''}>${mem.name}</option>
              `).join('')}
            </select>
          </div>

          <!-- やったこと / 活動内容 -->
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              やったこと（活動内容）
            </label>
            <div class="flex gap-2">
              <input type="text" id="modal-activity-input" value="${record.activity || ''}" placeholder="例: 大富豪、伝言ゲーム、人狼" class="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500">
            </div>
            <!-- クイック選択タグ -->
            <div class="mt-2">
              <span class="text-[11px] text-slate-400">候補から選択:</span>
              <div class="flex flex-wrap gap-1 mt-1 max-h-24 overflow-y-auto p-1 bg-slate-50 rounded-lg border border-slate-200">
                ${activities.slice(0, 15).map(act => `
                  <button type="button" class="quick-act-tag text-xs px-2 py-0.5 bg-white hover:bg-indigo-50 hover:text-indigo-600 rounded border border-slate-200 text-slate-700 transition-colors" data-title="${act.title}">
                    ${act.title}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- メモ -->
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              メモ・ふりかえり（任意）
            </label>
            <textarea id="modal-memo-input" rows="2" placeholder="感想、次回への引き継ぎ、欠席者など" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500">${record.memo || ''}</textarea>
          </div>

          <div class="pt-3 flex items-center justify-between border-t border-slate-100">
            ${record.memberId || record.activity || record.memo ? `
              <button type="button" id="modal-delete-btn" class="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors">
                この日の記録を削除
              </button>
            ` : '<div></div>'}
            
            <div class="flex gap-2">
              <button type="button" id="modal-cancel-btn" class="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                キャンセル
              </button>
              <button type="submit" class="px-5 py-2 text-xs font-bold text-white bg-sky-500 hover:bg-sky-600 rounded-xl shadow-sm transition-colors">
                保存する
              </button>
            </div>
          </div>
        </form>
      </div>
    `;

    // クイックタグクリックで入力欄に反映
    modalContent.querySelectorAll('.quick-act-tag').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = modalContent.querySelector('#modal-activity-input');
        if (input) input.value = btn.dataset.title;
      });
    });

    // モーダルを閉じる
    const closeModal = () => {
      modalOverlay.classList.add('hidden');
    };

    modalContent.querySelector('#modal-close-btn').addEventListener('click', closeModal);
    modalContent.querySelector('#modal-cancel-btn').addEventListener('click', closeModal);
    modalOverlay.onclick = (e) => {
      if (e.target === modalOverlay) closeModal();
    };

    // 削除
    const deleteBtn = modalContent.querySelector('#modal-delete-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        if (confirm(`${dateStr} の記録を削除してもよろしいですか？`)) {
          store.deleteRecord(dateStr);
          closeModal();
          this.updateView();
        }
      });
    }

    // 保存
    modalContent.querySelector('#record-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const memberId = modalContent.querySelector('#modal-member-select').value;
      const activity = modalContent.querySelector('#modal-activity-input').value.trim();
      const memo = modalContent.querySelector('#modal-memo-input').value.trim();

      store.setRecord(dateStr, { memberId, activity, memo });
      closeModal();
      this.updateView();
      this.options.onRecordSaved({ date: dateStr, memberId, activity, memo });
    });

    modalOverlay.classList.remove('hidden');
  }
}
