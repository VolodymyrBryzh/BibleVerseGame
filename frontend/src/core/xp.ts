import { auth } from './firebase';
import { apiClient } from './api';
import { GAME_CONFIG } from '../constants/config';
import { $ } from '../utils/helpers';

const XP = {
  _total: 0,

  init(): void {
    this._total = parseInt(localStorage.getItem(GAME_CONFIG.STORAGE_KEYS.XP) || '0', 10);
  },

  getTotal(): number {
    return this._total;
  },

  setTotal(value: number): void {
    this._total = Math.max(0, value);
    localStorage.setItem(GAME_CONFIG.STORAGE_KEYS.XP, this._total.toString());
    const xpEl = $('xpCount');
    if (xpEl) xpEl.textContent = this._total.toString();
  },

  getReward(mode: string): number {
    return GAME_CONFIG.XP_REWARDS[mode] || GAME_CONFIG.DEFAULT_XP_REWARD;
  },

  award(mode: string): number {
    const amount = this.getReward(mode);
    this.setTotal(this._total + amount);
    return amount;
  },

  deductHint(): boolean {
    if (this._total < GAME_CONFIG.HINT_COST) return false;
    const previous = this._total;
    this.setTotal(previous - GAME_CONFIG.HINT_COST);

    if (auth.currentUser) {
      apiClient.stats
        .deductHint()
        .then((res) => {
          this.setTotal(res.xp);
        })
        .catch(() => {
          // Roll back optimistic deduction if server rejects
          this.setTotal(previous);
        });
    }

    return true;
  },
};

export default XP;
