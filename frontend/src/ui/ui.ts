import VersesDB from '../core/database';
import Manage from './manage/index';
import Theme from './theme';
import StatsView from './stats/StatsView';
import { TRANSLATIONS_META } from '../constants/bibleData';
import { $, escapeHtml } from '../utils/helpers';
import Dashboard from './dashboard/index';
import GameSetup from './game-setup/index';

const UI = {
	init(): void {
		GameSetup.init();
		this.renderTranslationFilter();
		this.updateVerseFilter();
		this.renderStats();
		Dashboard.render();
	},

	showScreen(id: string): void {
		const screens = document.querySelectorAll('.screen');
		screens.forEach(s => s.classList.toggle('active', s.id === id));

		const navBtns = document.querySelectorAll('.nav-btn');
		let activeIndex = 0;
		navBtns.forEach((b, index) => {
			const btn = b as HTMLElement;
			const isActive = btn.dataset.screen === id;
			btn.classList.toggle('active', isActive);
			if (isActive) activeIndex = index;
		});

		const indicator = $('navIndicator');
		if (indicator) {
			indicator.style.transform = `translateX(${activeIndex * 100}%)`;
		}

		if (id === 'screenStats') this.renderStats();
		if (id === 'screenManage') Manage.renderVerseList();
		if (id === 'screenProfile') {
			const sw = $('themeSwitcher');
			if (sw) sw.innerHTML = Theme.renderSwitcher();
		}

		window.scrollTo(0, 0);
	},

	navigate(screenId: string): void {
		this.showScreen(screenId);
	},

	selectMode(el: HTMLElement): void {
		document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('selected'));
		el.classList.add('selected');
	},

	renderTranslationFilter(): void {
		const sel = $<HTMLSelectElement>('filterTranslation');
		if (!sel) return;
		sel.innerHTML = TRANSLATIONS_META.map(t =>
			`<option value="${t.key}">${t.name}</option>`
		).join('');
	},

	updateVerseFilter(selectedVerseId?: string): void {
		const transSel = $<HTMLSelectElement>('filterTranslation');
		const sel = $<HTMLSelectElement>('filterVerse');
		if (!transSel || !sel) return;

		const allVerses = VersesDB.getAll();
		let transKey = transSel.value;
		const targetId = selectedVerseId || sel.value;

		// If a specific verse was requested and lacks the current translation, switch to its translation
		if (selectedVerseId && selectedVerseId !== 'all') {
			const targetVerse = VersesDB.getById(selectedVerseId);
			if (targetVerse && !targetVerse.translations[transKey]) {
				const firstTrans = Object.keys(targetVerse.translations)[0];
				if (firstTrans) {
					transKey = firstTrans;
					transSel.value = firstTrans;
				}
			}
		}

		// If current translation has 0 verses in library, auto-switch to the first translation that has verses
		if (allVerses.length > 0 && !allVerses.some(v => Boolean(v.translations[transKey]))) {
			const availableTrans = TRANSLATIONS_META.find(t =>
				allVerses.some(v => Boolean(v.translations[t.key]))
			);
			if (availableTrans) {
				transKey = availableTrans.key;
				transSel.value = availableTrans.key;
			} else {
				const fallbackKey = Object.keys(allVerses[0].translations)[0];
				if (fallbackKey) {
					transKey = fallbackKey;
					transSel.value = fallbackKey;
				}
			}
		}

		let html = '<option value="all">Всі вірші (випадковий)</option>';
		allVerses
			.filter(v => v.translations[transKey])
			.forEach(v => {
				html += `<option value="${escapeHtml(v.id.toString())}">${escapeHtml(VersesDB.getReference(v))}</option>`;
			});

		sel.innerHTML = html;
		if (targetId && sel.querySelector(`option[value="${targetId}"]`)) {
			sel.value = targetId;
		}
	},

	renderStats(): void {
		StatsView.render();
	}
};

export default UI;
