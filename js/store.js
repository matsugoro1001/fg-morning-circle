/**
 * FG Morning Circle - Data Store & State Management
 * LocalStorageと連携し、名簿・やりたいことリスト・カレンダー記録・巡目計算を管理します。
 */

const STORAGE_KEYS = {
  MEMBERS: 'fg_morning_members_v1',
  ACTIVITIES: 'fg_morning_activities_v1',
  RECORDS: 'fg_morning_records_v1', // key: 'YYYY-MM-DD', value: { date, memberId, activity, memo, createdAt }
  SETTINGS: 'fg_morning_settings_v1',
};

// 初期名簿（ユーザー画像から抽出した21名）
export const INITIAL_MEMBERS = [
  'みはる', 'しらべ', 'そう', 'はーさん', 'ちなつ',
  'りん', 'かいと', 'けんと', 'かずね', 'りおな',
  'けいし', 'ゆうと', 'さくら', 'ふうあ', 'みさき',
  'いち', 'すずほ', 'りょうすけ', 'ようくん', 'ゆうじん', 'ごろう'
].map((name, index) => ({
  id: `mem_${index + 1}_${Date.now()}`,
  name,
  active: true,
  createdAt: new Date().toISOString()
}));

// 初期やりたいことリスト（全34項目）
export const INITIAL_ACTIVITIES = [
  '大富豪', '7並べ', 'ババ抜き', 'ダウト', '伝言ゲーム',
  '爆弾ゲーム', 'なんでもバスケット', 'ハンカチ落とし', 'ono99', 'Ito',
  '人狼', 'カプラ', 'はあっていうゲーム', 'ラジオ体操', '腕相撲',
  '指すま', 'ガーティックフォン', 'キャッツアンドチョコレート', '絵しりとり', 'インディアンポーカー',
  '椅子取りゲーム', '禁止ワード', 'ワードウルフ', '船長さん', '記憶ゲーム',
  'マジカルバナナ', '山手線ゲーム', 'UNO', '筋トレ', 'アンケウタロス',
  'ジェンガ', 'クイズ大会', 'カパラパティ', '瞑想'
].map((title, index) => ({
  id: `act_${index + 1}_${Date.now()}`,
  title,
  active: true,
  createdAt: new Date().toISOString()
}));

class Store {
  constructor() {
    this.members = this.load(STORAGE_KEYS.MEMBERS, INITIAL_MEMBERS);
    this.activities = this.load(STORAGE_KEYS.ACTIVITIES, INITIAL_ACTIVITIES);
    this.records = this.load(STORAGE_KEYS.RECORDS, {}); // 日付キーオブジェクト
    this.settings = this.load(STORAGE_KEYS.SETTINGS, {
      soundEnabled: true,
      onlyUnservedMembers: true, // 1巡全員当たるまで未担当者のみ回す
      theme: 'colorful'
    });
    this.listeners = new Set();
  }

  load(key, fallback) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : fallback;
    } catch (e) {
      console.error(`Failed to load ${key} from localStorage:`, e);
      return fallback;
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(this.members));
      localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(this.activities));
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(this.records));
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
      this.notify();
    } catch (e) {
      console.error('Failed to save data to localStorage:', e);
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      listener(this);
    }
  }

  /* ------------------- 名簿・巡目ロジック ------------------- */

  getMembers() {
    return this.members;
  }

  getActiveMembers() {
    return this.members.filter(m => m.active);
  }

  addMember(name) {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const newMember = {
      id: `mem_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: trimmed,
      active: true,
      createdAt: new Date().toISOString()
    };
    this.members.push(newMember);
    this.save();
    return newMember;
  }

  updateMember(id, updates) {
    const member = this.members.find(m => m.id === id);
    if (member) {
      Object.assign(member, updates);
      this.save();
    }
  }

  deleteMember(id) {
    this.members = this.members.filter(m => m.id !== id);
    this.save();
  }

  /**
   * カレンダー記録から各メンバーの担当履歴・統計を算出
   */
  getMemberStats() {
    const activeMembers = this.getActiveMembers();
    const stats = {};

    activeMembers.forEach(m => {
      stats[m.id] = {
        member: m,
        count: 0,
        dates: [],
        lastDate: null
      };
    });

    // カレンダー記録を日付昇順で走査
    const sortedRecordKeys = Object.keys(this.records).sort();
    sortedRecordKeys.forEach(dateStr => {
      const rec = this.records[dateStr];
      if (rec && rec.memberId && stats[rec.memberId]) {
        stats[rec.memberId].count += 1;
        stats[rec.memberId].dates.push(dateStr);
        stats[rec.memberId].lastDate = dateStr;
      }
    });

    // 巡目（ラウンド）計算
    // 全員有効メンバーの担当回数の最小値が基準
    const counts = activeMembers.map(m => stats[m.id]?.count || 0);
    const minCount = counts.length > 0 ? Math.min(...counts) : 0;
    const maxCount = counts.length > 0 ? Math.max(...counts) : 0;
    const currentRound = minCount + 1;

    // 現在の巡目でまだ担当していないメンバー (担当回数が minCount のメンバー)
    const unservedMembers = activeMembers.filter(m => {
      const c = stats[m.id]?.count || 0;
      return c === minCount;
    });

    const servedCountInRound = activeMembers.filter(m => {
      const c = stats[m.id]?.count || 0;
      return c > minCount;
    }).length;

    // 前回の巡目が全員完了して新巡目に入った直後か（全員の担当回数が均等かつ1回以上）
    const isRoundJustCompleted = minCount > 0 && minCount === maxCount;

    return {
      stats,
      currentRound,
      minCount,
      maxCount,
      totalActive: activeMembers.length,
      unservedMembers,
      servedCountInRound,
      isRoundJustCompleted
    };
  }

  /**
   * ルーレットに表示するメンバーリストを取得
   */
  getRouletteCandidates() {
    const { unservedMembers } = this.getMemberStats();
    if (this.settings.onlyUnservedMembers) {
      // 未担当者がいれば未担当者のみ、もし全員担当完了した直後なら全員
      return unservedMembers.length > 0 ? unservedMembers : this.getActiveMembers();
    }
    return this.getActiveMembers();
  }

  /* ------------------- やりたいことリスト ------------------- */

  getActivities() {
    return this.activities;
  }

  getActiveActivities() {
    return this.activities.filter(a => a.active);
  }

  addActivity(title) {
    const trimmed = title.trim();
    if (!trimmed) return null;
    const newAct = {
      id: `act_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: trimmed,
      active: true,
      createdAt: new Date().toISOString()
    };
    this.activities.push(newAct);
    this.save();
    return newAct;
  }

  updateActivity(id, updates) {
    const act = this.activities.find(a => a.id === id);
    if (act) {
      Object.assign(act, updates);
      this.save();
    }
  }

  deleteActivity(id) {
    this.activities = this.activities.filter(a => a.id !== id);
    this.save();
  }

  /* ------------------- カレンダー記録 ------------------- */

  getRecord(dateStr) {
    return this.records[dateStr] || null;
  }

  getAllRecords() {
    return this.records;
  }

  setRecord(dateStr, data) {
    // data: { memberId, activity, memo }
    if (!data.memberId && !data.activity && !data.memo) {
      // 全て空なら削除
      delete this.records[dateStr];
    } else {
      this.records[dateStr] = {
        date: dateStr,
        memberId: data.memberId || null,
        activity: data.activity || '',
        memo: data.memo || '',
        updatedAt: new Date().toISOString()
      };
    }
    this.save();
  }

  deleteRecord(dateStr) {
    if (this.records[dateStr]) {
      delete this.records[dateStr];
      this.save();
    }
  }

  /* ------------------- 設定 & インポート/エクスポート ------------------- */

  updateSettings(updates) {
    Object.assign(this.settings, updates);
    this.save();
  }

  exportDataJSON() {
    return JSON.stringify({
      version: '1.0',
      exportedAt: new Date().toISOString(),
      members: this.members,
      activities: this.activities,
      records: this.records,
      settings: this.settings
    }, null, 2);
  }

  importDataJSON(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (Array.isArray(data.members)) this.members = data.members;
      if (Array.isArray(data.activities)) this.activities = data.activities;
      if (data.records && typeof data.records === 'object') this.records = data.records;
      if (data.settings && typeof data.settings === 'object') this.settings = Object.assign(this.settings, data.settings);
      this.save();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  resetToDefault() {
    this.members = JSON.parse(JSON.stringify(INITIAL_MEMBERS));
    this.activities = JSON.parse(JSON.stringify(INITIAL_ACTIVITIES));
    this.records = {};
    this.save();
  }
}

export const store = new Store();
