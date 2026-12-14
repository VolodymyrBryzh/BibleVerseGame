import UI from '../ui';
import { $ } from '../../utils/helpers';

const GameSetup = {
	init(): void {
		if ($('screenGame')) return;
		const html = `
			<div class="container">
				<div class="dash-section">
					<div class="section-head">
						<span class="section-head-step">01</span>
						<div class="section-head-title">Обери режим</div>
					</div>
					<div class="mode-grid" id="gameModeGrid">
						<div class="mode-card selected" data-mode="word-order">
							<div class="mode-icon">
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>
							</div>
							<div class="mode-info">
								<h3>Складання слів</h3>
								<p><span class="mode-difficulty easy">Легко</span> · <span class="mode-xp">+30 XP</span></p>
							</div>
						</div>
						<div class="mode-card" data-mode="fill-gaps">
							<div class="mode-icon">
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
							</div>
							<div class="mode-info">
								<h3>Заповни пропуски</h3>
								<p><span class="mode-difficulty medium">Середньо</span> · <span class="mode-xp">+45 XP</span></p>
							</div>
						</div>
						<div class="mode-card" data-mode="continue">
							<div class="mode-icon">
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 10H3"/><path d="M21 6H3"/><path d="M21 14H3"/><path d="M17 18H3"/></svg>
							</div>
							<div class="mode-info">
								<h3>Продовж вірш</h3>
								<p><span class="mode-difficulty hard">Складно</span> · <span class="mode-xp">+60 XP</span></p>
							</div>
						</div>
					</div>
				</div>

				<div class="dash-section">
					<div class="section-head">
						<span class="section-head-step">02</span>
						<div class="section-head-title">Налаштування</div>
					</div>
					<div class="filter-row">
						<div class="filter-label">Переклад</div>
						<select id="filterTranslation"></select>
					</div>
					<div class="filter-row">
						<div class="filter-label">Вірш</div>
						<select id="filterVerse">
							<option value="all">Всі вірші (випадковий)</option>
						</select>
					</div>
				</div>

				<div class="dash-cta">
					<button class="btn btn-primary btn-block" id="btnGameStart">
						<span>Почати гру</span>
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="margin-left:6px;vertical-align:-3px;"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
					</button>
				</div>
			</div>
		`;

		const screen = document.createElement('div');
		screen.id = 'screenGame';
		screen.className = 'screen';
		screen.innerHTML = html;

		const appEl = document.querySelector('.app');
		if (appEl) appEl.appendChild(screen);

		this._bindEvents();
	},

	_bindEvents(): void {
		const modeGrid = $('gameModeGrid');
		if (modeGrid) {
			modeGrid.addEventListener('click', (e) => {
				const card = (e.target as HTMLElement).closest('.mode-card') as HTMLElement;
				if (card) UI.selectMode(card);
			});
		}

		const startBtn = $('btnGameStart');
		if (startBtn) {
			startBtn.addEventListener('click', () => {
				(window as any).Game.start();
			});
		}

		const transSel = $<HTMLSelectElement>('filterTranslation');
		if (transSel) {
			transSel.addEventListener('change', () => UI.updateVerseFilter());
		}
	}
};

export default GameSetup;
