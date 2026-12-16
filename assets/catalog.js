(() => {
	'use strict';

	const { __, _n, sprintf } = window.wp.i18n;
	const get = (name) => document.getElementById('ff-' + name);
	const app = get('app');
	if (!app) {
		return;
	}

	const engine = window.sheetgroveDocument;
	const search = get('search');
	const category = get('category');
	const results = get('results');
	const status = get('status');
	const board = get('board');
	const sheets = get('sheets');
	const exportButton = get('export');
	const download = get('download');
	const add = get('add');
	const maximumProducts = 500;
	const selected = new Map();
	const filter = () => ({ search: search.value.trim(), category: category.value });
	const smallScreen = window.matchMedia('(max-width: 860px)');
	const thumbnailSources = new WeakMap();
	let productResult = { products: [], pages: 0, total: 0 };
	let productPage = 1;
	let selectedView = false;
	let loading = true;
	let searchTimer;
	let activeLookup;
	let bulkRequest;
	let pickerPictures;
	let pagePictures;
	let previousSelection;
	let logo;
	let logoVersion = 0;
	let pages = [];
	let currentPage = 0;
	let settings;
	let revision = 0;
	let renderFrame;
	let rendering = false;
	let fontError = false;
	let exportRequest;
	let downloadURL = '';

	function element(tag, className = '', value = '') {
		const node = document.createElement(tag);
		node.className = className;
		node.textContent = value;
		return node;
	}

	function setStatus(node, text, tone = '') {
		if (node.textContent !== text) {
			node.textContent = text;
		}
		node.dataset.tone = tone;
	}

	async function lookup(filters, number, signal) {
		const deadline = new AbortController();
		const abort = () => deadline.abort();
		signal.addEventListener('abort', abort, { once: true });
		const timer = setTimeout(abort, 15000);
		try {
			const endpoint = engine.safeURL(window.sheetgroveConfig.endpoint);
			const body = new URLSearchParams({
				action: 'sheetgrove_products',
				nonce: window.sheetgroveConfig.nonce,
				...filters,
				page: number,
			});
			const reply = await fetch(endpoint, { method: 'POST', credentials: 'same-origin', redirect: 'error', body, signal: deadline.signal });
			const content = await reply.text();
			if (reply.status === 401 || reply.status === 403 || content.trim() === '0') {
				throw new Error('session');
			}
			if (!reply.ok) {
				throw new Error('lookup');
			}
			const result = JSON.parse(content);
			if (!result.success) {
				throw new Error('lookup');
			}
			return result.data;
		} finally {
			clearTimeout(timer);
			signal.removeEventListener('abort', abort);
		}
	}

	function failureMessage(error) {
		return error.message === 'session'
			? __('Your WordPress session may have expired. Download any current work before reloading or signing in again.', 'sheetgrove')
			: __('Products could not be loaded. Check your connection and try again.', 'sheetgrove');
	}

	async function loadPicture(wrapper, source, signal, failed) {
		let objectURL;
		try {
			const blob = source instanceof Blob ? source : await engine.fetchPhoto(source, signal);
			if (signal.aborted) {
				return;
			}
			objectURL = URL.createObjectURL(blob);
			const image = element('img');
			image.alt = '';
			image.src = objectURL;
			await image.decode();
			if (!signal.aborted) {
				wrapper.append(image);
			}
		} catch {
			if (!signal.aborted) {
				failed?.();
			}
		} finally {
			if (objectURL) {
				URL.revokeObjectURL(objectURL);
			}
		}
	}

	const thumbnails = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (entry.isIntersecting) {
				const source = thumbnailSources.get(entry.target);
				if (source) {
					loadPicture(entry.target, source.url, source.signal);
				}
				thumbnails.unobserve(entry.target);
			}
		}
	}, { root: results, rootMargin: '40px' });

	function refreshPicker() {
		const scroll = results.scrollTop;
		const focused = document.activeElement?.dataset.productId;
		const products = selectedView ? Array.from(selected.values()) : productResult.products;
		pickerPictures?.abort();
		pickerPictures = new AbortController();
		thumbnails.disconnect();
		const fragment = document.createDocumentFragment();
		for (const product of products) {
			const item = element('label', 'ff-row');
			const choice = element('input', 'ff-check');
			choice.type = 'checkbox';
			choice.dataset.productId = product.id;
			choice.checked = selected.has(product.id);
			choice.disabled = Boolean(bulkRequest);
			item.dataset.selected = String(choice.checked);
			const picture = element('span', 'ff-thumb');
			picture.setAttribute('aria-hidden', 'true');
			if (product.image) {
				thumbnailSources.set(picture, { url: product.image, signal: pickerPictures.signal });
				thumbnails.observe(picture);
			}

			choice.addEventListener('change', () => {
				if (choice.checked) {
					if (selected.size >= maximumProducts) {
						choice.checked = false;
						/* translators: %d is the maximum product count per document. */
						setStatus(status, sprintf(__('Choose up to %d products per document.', 'sheetgrove'), maximumProducts), 'warning');
						return;
					}
					selected.set(product.id, product);
				} else {
					selected.delete(product.id);
				}
				previousSelection = undefined;
				item.dataset.selected = String(choice.checked);
				if (selectedView) {
					const adjacent = item.nextElementSibling?.querySelector('input') ??
						item.previousElementSibling?.querySelector('input');
					refreshPicker();
					const nextID = adjacent?.dataset.productId;
					if (nextID) {
						results.querySelector('[data-product-id="' + nextID + '"]')?.focus();
					} else {
						get('selected-tab').focus();
					}
				}
				setStatus(status, choice.checked ? __('Product added.', 'sheetgrove') : __('Product removed.', 'sheetgrove'), 'success');
				selectionChanged();
			});
			const labels = element('span', 'ff-row-copy');
			const name = element('strong', '', product.name);
			name.dir = 'auto';
			labels.append(name);
			if (product.sku) {
				const sku = element('small', '', product.sku);
				sku.dir = 'auto';
				labels.append(sku);
			}
			item.append(choice, picture, labels);
			fragment.append(item);
		}

		if (!products.length) {
			let message = __('No products match. Try a different name or category.', 'sheetgrove');
			if (selectedView) {
				message = __('No products selected. Open Browse to choose items.', 'sheetgrove');
			} else if (loading) {
				message = __('Loading products…', 'sheetgrove');
			} else if (status.dataset.tone === 'error') {
				message = __('Product results are unavailable.', 'sheetgrove');
			}
			fragment.append(element('p', 'ff-list-message', message));
		}
		results.replaceChildren(fragment);
		results.scrollTop = scroll;
		if (focused) {
			results.querySelector('[data-product-id="' + focused + '"]')?.focus();
		}
		results.setAttribute('aria-busy', String((!selectedView && loading) || Boolean(bulkRequest)));
		get('pagination').hidden = selectedView || productResult.pages < 2;
		get('prev').disabled = loading || Boolean(bulkRequest) || productPage <= 1;
		get('next').disabled = loading || Boolean(bulkRequest) || productPage >= productResult.pages;
		/* translators: 1: the current page, 2: the total pages. */
		get('page').textContent = sprintf(__('%1$d of %2$d', 'sheetgrove'), productPage, productResult.pages);
		add.disabled = loading || Boolean(bulkRequest) || !productResult.total;
		search.disabled = category.disabled = Boolean(bulkRequest);
		get('browse-tab').disabled = get('selected-tab').disabled = Boolean(bulkRequest);
		get('cancel-add').hidden = !bulkRequest;
		get('retry').hidden = loading || selectedView || status.dataset.tone !== 'error';
		updateSelectionCount();
	}

	function updateSelectionCount() {
		/* translators: %d is the number of selected products. */
		get('count').textContent = sprintf(__('%d selected', 'sheetgrove'), selected.size);
		get('clear').hidden = !selectedView || !selected.size;
		get('undo').hidden = !previousSelection;
	}

	async function load(number = 1, focusResults = false) {
		const controller = new AbortController();
		activeLookup?.abort();
		activeLookup = controller;
		loading = true;
		productResult.products = [];
		setStatus(status, '');
		refreshPicker();
		try {
			const next = await lookup(filter(), number, controller.signal);
			if (activeLookup !== controller || controller.signal.aborted) {
				return;
			}
			productResult = next;
			productPage = number;
			/* translators: %d is the number of results across all pages. */
			setStatus(status, sprintf(_n('%d product found', '%d products found', next.total, 'sheetgrove'), next.total));
		} catch (error) {
			if (activeLookup !== controller || controller.signal.aborted) {
				return;
			}
			productResult = { products: [], pages: 0, total: 0 };
			setStatus(status, failureMessage(error), 'error');
		} finally {
			if (activeLookup === controller) {
				loading = false;
				refreshPicker();
				if (focusResults && document.activeElement === document.body) {
					(results.querySelector('input') || get('retry')).focus();
				}
			}
		}
	}

	function limitStatus() {
		/* translators: %d is the maximum product count per document. */
		setStatus(status, sprintf(__('No products added. Narrow the results or remove items to stay within %d products.', 'sheetgrove'), maximumProducts), 'warning');
	}

	async function addAll() {
		if (productResult.total > maximumProducts) {
			limitStatus();
			return;
		}
		const filters = filter();
		const additions = new Map();
		const controller = new AbortController();
		bulkRequest = controller;
		refreshPicker();
		setStatus(status, __('Adding all results…', 'sheetgrove'));
		get('cancel-add').focus();
		try {
			let number = 1;
			let response;
			do {
				response = await lookup(filters, number++, controller.signal);
				if (controller.signal.aborted) {
					return;
				}
				for (const product of response.products) {
					if (!selected.has(product.id)) {
						additions.set(product.id, product);
					}
				}
				if (additions.size + selected.size > maximumProducts) {
					limitStatus();
					return;
				}
			} while (number <= response.pages);
			for (const [id, product] of additions) {
				selected.set(id, product);
			}
			if (additions.size) {
				previousSelection = undefined;
				selectionChanged();
				/* translators: %d is the number of products added. */
				setStatus(status, sprintf(_n('%d product added.', '%d products added.', additions.size, 'sheetgrove'), additions.size), 'success');
			} else {
				setStatus(status, __('All results are already selected.', 'sheetgrove'));
			}
		} catch (error) {
			if (!controller.signal.aborted) {
				setStatus(status, failureMessage(error), 'error');
			}
		} finally {
			if (controller.signal.aborted) {
				setStatus(status, __('Addition cancelled. Your selection is unchanged.', 'sheetgrove'));
			}
			bulkRequest = undefined;
			const restoreFocus = document.activeElement === get('cancel-add') || document.activeElement === document.body;
			refreshPicker();
			if (restoreFocus) {
				add.focus();
			}
		}
	}

	function setProductView(onlySelected) {
		selectedView = onlySelected;
		get('browse').hidden = onlySelected;
		get('browse-tab').setAttribute('aria-pressed', String(!onlySelected));
		get('selected-tab').setAttribute('aria-pressed', String(onlySelected));
		results.scrollTop = 0;
		refreshPicker();
	}

	function beforeLeave(event) {
		event.preventDefault();
		event.returnValue = '';
	}

	function clearDownload() {
		if (downloadURL) {
			const old = downloadURL;
			setTimeout(() => URL.revokeObjectURL(old), 1500);
			downloadURL = '';
			download.removeAttribute('href');
		}
	}

	function refreshExport() {
		const issue = pages.some((page) => page.priceIssue);
		exportButton.hidden = Boolean(downloadURL);
		download.hidden = !downloadURL;
		exportButton.disabled = rendering || !pages.length || issue || Boolean(exportRequest);
		get('cancel-export').hidden = !exportRequest;
	}

	function exportStatus(text, tone = '') {
		get('export-feedback').hidden = !text;
		setStatus(get('export-status'), text, tone);
	}

	function invalidateDocument() {
		window.addEventListener('beforeunload', beforeLeave);
		const previouslyReady = Boolean(downloadURL);
		clearDownload();
		if (exportRequest) {
			exportRequest.abort();
			exportStatus(__('Document changed. Start a new export when you are ready.', 'sheetgrove'));
		} else if (previouslyReady) {
			exportStatus('');
		}
		queuePreview();
	}

	function selectionChanged() {
		updateSelectionCount();
		invalidateDocument();
	}

	function readSettings() {
		const ledger = app.querySelector('[name="ff-layout"]:checked').value === 'ledger';
		return {
			ledger,
			paper: get('paper').value,
			descriptions: get('description').checked,
			company: get('brand').value.trim(),
			title: get('title').value.trim() || (ledger ? __('Price list', 'sheetgrove') : __('Product catalog', 'sheetgrove')),
			accent: get('accent').value,
			logo,
		};
	}

	function previewNote(extra = '') {
		const notes = [];
		const priceIssue = pages.find((page) => page.priceIssue)?.priceIssue;
		if (priceIssue) {
			/* translators: %s is the product name for which a price does not fit. */
			notes.push(sprintf(__('The full price for %s does not fit. Try the other template or deselect this item before exporting.', 'sheetgrove'), priceIssue));
		}
		if (pages.some((page) => page.shortened)) {
			notes.push(__('Some text was shortened to fit.', 'sheetgrove'));
		}
		if ([...selected.values()].some((product) => product.imageUnavailable) || extra) {
			notes.push(__('Some photos are unavailable from local store media.', 'sheetgrove'));
		}
		const note = get('preview-note');
		setStatus(note, notes.join(' '), priceIssue ? 'error' : 'warning');
		note.hidden = !notes.length;
	}

	function renderPage() {
		pagePictures?.abort();
		pagePictures = new AbortController();
		const signal = pagePictures.signal;
		const page = pages[currentPage];
		sheets.replaceChildren();
		get('empty').hidden = Boolean(page);
		get('doc-pagination').hidden = pages.length < 2;
		get('doc-prev').disabled = currentPage <= 0;
		get('doc-next').disabled = currentPage + 1 >= pages.length;
		/* translators: 1: the current document page, 2: the page count. */
		get('doc-page').textContent = page ? sprintf(__('%1$d of %2$d', 'sheetgrove'), currentPage + 1, pages.length) : '';
		previewNote();

		if (!page) {
			get('zoom').disabled = true;
			return;
		}
		get('zoom').disabled = false;
		const frame = element('div', 'ff-sheet-frame');
		const sheet = element('section', 'ff-sheet');
		sheet.setAttribute('aria-label', page.label);
		for (const item of page.elements) {
			const box = element('div', 'ff-paper-' + item.kind, item.value);
			box.style.left = item.x + 'pt';
			box.style.top = item.y + 'pt';
			box.style.width = item.w + 'pt';
			box.style.height = item.h + 'pt';
			if (item.kind === 'text') {
				box.dir = 'auto';
				box.style.fontFamily = '"' + item.face + '", "Sheetgrove Arabic", "Sheetgrove Hebrew", sans-serif';
				box.style.fontSize = item.size + 'pt';
				box.style.lineHeight = item.h + 'pt';
				box.style.textAlign = item.align;
				box.style.color = item.color;
				box.style.textDecoration = item.strike ? 'line-through' : 'none';
			} else if (item.kind === 'rect') {
				box.style.background = item.color;
				box.setAttribute('aria-hidden', 'true');
			} else {
				loadPicture(box, item.source, signal, () => previewNote('missing'));
			}
			sheet.append(box);
		}
		frame.append(sheet);
		sheets.append(frame);
		updateZoom();
	}

	async function buildPreview(expected) {
		const nextSettings = readSettings();
		const products = Array.from(selected.values());
		if (products.length) {
			try {
				await engine.fonts();
			} catch {
				if (revision === expected) {
					fontError = true;
					rendering = false;
					board.removeAttribute('aria-busy');
					get('empty').querySelector('h3').textContent = __('Preview unavailable', 'sheetgrove');
					pages = [];
					renderPage();
					get('preview-note').hidden = false;
					setStatus(get('preview-note'), __('Document fonts could not load. Use Retry preview to try again.', 'sheetgrove'), 'error');
					get('retry-preview').hidden = false;
					refreshExport();
				}
				return;
			}
		}
		if (revision !== expected) {
			return;
		}
		products.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id - b.id);
		for (const product of products) {
			product.prices ??= engine.prices(product);
		}
		settings = nextSettings;
		pages = engine.create(products, settings);
		currentPage = Math.max(0, Math.min(currentPage, pages.length - 1));
		fontError = false;
		get('retry-preview').hidden = true;
		rendering = false;
		board.removeAttribute('aria-busy');
		get('empty').querySelector('h3').textContent = __('Choose products to start', 'sheetgrove');
		renderPage();
		/* translators: %d is the number of document pages. */
		const count = sprintf(_n('%d page', '%d pages', pages.length, 'sheetgrove'), pages.length);
		/* translators: %d is the number of products in the document. */
		const items = sprintf(_n('%d product', '%d products', products.length, 'sheetgrove'), products.length);
		const paper = settings.paper === 'letter' ? __('US Letter', 'sheetgrove') : __('A4', 'sheetgrove');
		setStatus(get('preview-meta'), [paper, count, items].join(' · '));
		refreshExport();
	}

	function queuePreview() {
		revision++;
		rendering = true;
		if (selected.size && !pages.length) {
			board.setAttribute('aria-busy', 'true');
			get('empty').querySelector('h3').textContent = __('Preparing the preview…', 'sheetgrove');
		}
		refreshExport();
		cancelAnimationFrame(renderFrame);
		renderFrame = requestAnimationFrame(() => { buildPreview(revision); });
	}

	function updateZoom() {
		const page = pages[currentPage];
		const frame = sheets.firstElementChild;
		if (!page || !frame || !board.clientWidth) {
			return;
		}

		const paperWidth = page.width * 4 / 3;
		const paperHeight = page.height * 4 / 3;
		const styles = getComputedStyle(board);
		const horizontalPadding = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
		const verticalPadding = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
		const widthFit = (board.clientWidth - horizontalPadding) / paperWidth;
		const heightFit = (board.clientHeight - verticalPadding) / paperHeight;
		const zoom = get('zoom').value;
		let factor = Number(zoom);
		if (zoom === 'fit' || zoom === 'page') {
			factor = Math.min(1, Math.max(.1, zoom === 'fit' ? widthFit : Math.min(widthFit, heightFit)));
		}
		frame.style.width = paperWidth * factor + 'px';
		frame.style.height = paperHeight * factor + 'px';
		const sheet = frame.firstElementChild;
		sheet.style.width = paperWidth + 'px';
		sheet.style.height = paperHeight + 'px';
		sheet.style.transform = 'scale(' + factor + ')';
	}

	function setWorkspace(preview) {
		app.dataset.view = preview ? 'preview' : 'edit';
		get('edit-view').setAttribute('aria-pressed', String(!preview));
		get('preview-view').setAttribute('aria-pressed', String(preview));
		if (smallScreen.matches) {
			get('editor').hidden = preview;
			get('preview').hidden = !preview;
			if (preview && fontError) {
				get('retry-preview').hidden = false;
			}
		} else {
			get('editor').hidden = get('preview').hidden = false;
		}
		updateZoom();
	}

	async function setLogo() {
		const file = get('logo').files[0];
		if (!file) {
			return;
		}
		const version = ++logoVersion;
		const report = get('logo-status');
		if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
			get('logo').value = '';
			setStatus(report, __('Choose a PNG, JPEG or WebP logo up to 5 MB.', 'sheetgrove'), 'error');
			return;
		}
		const url = URL.createObjectURL(file);
		try {
			const image = new Image();
			image.src = url;
			await image.decode();
			if (image.naturalWidth * image.naturalHeight > 16000000) {
				throw new Error('Logo dimensions');
			}
			if (version === logoVersion) {
				logo = file;
				get('remove-logo').hidden = false;
				setStatus(report, __('Logo ready for this document.', 'sheetgrove'), 'success');
				invalidateDocument();
			}
		} catch {
			if (version === logoVersion) {
				get('logo').value = '';
				setStatus(report, logo
					? __('The new file could not be opened. Your existing logo is still in place.', 'sheetgrove')
					: __('This file could not be opened. Choose a smaller or different image.', 'sheetgrove'), 'error');
			}
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	async function exportDocument() {
		const controller = new AbortController();
		const snapshot = pages;
		exportRequest = controller;
		refreshExport();
		exportStatus(__('Preparing your PDF…', 'sheetgrove'));
		get('cancel-export').focus();
		try {
			const result = await window.sheetgroveExport.generate(snapshot, settings, controller.signal, (completed) => {
				if (!controller.signal.aborted && (completed === 1 || completed % 8 === 0)) {
					/* translators: 1: page being prepared, 2: total document pages. */
					exportStatus(sprintf(__('Preparing page %1$d of %2$d…', 'sheetgrove'), completed, snapshot.length));
				}
			});
			if (controller.signal.aborted) {
				return;
			}
			downloadURL = URL.createObjectURL(result.blob);
			const filename = settings.title.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]+/gu, ' ').trim().replace(/\s+/gu, '-');
			download.href = downloadURL;
			download.download = (filename || 'catalog') + '.pdf';
			/* translators: %d is the number of image URLs that could not be included. */
			const message = result.missing ? sprintf(_n('PDF ready. %d photo could not be included.', 'PDF ready. %d photos could not be included.', result.missing, 'sheetgrove'), result.missing)
				: __('PDF ready to download.', 'sheetgrove');
			exportStatus(message, result.missing ? 'warning' : 'success');
			refreshExport();
			if (document.activeElement === get('cancel-export')) {
				download.focus();
			}
		} catch {
			if (!controller.signal.aborted) {
				exportStatus(__('The PDF could not be created. Your edits are still here. Try again.', 'sheetgrove'), 'error');
			}
		} finally {
			const restoreFocus = document.activeElement === get('cancel-export');
			exportRequest = undefined;
			refreshExport();
			if (restoreFocus && !exportButton.disabled) {
				exportButton.focus();
			}
		}
	}

	search.addEventListener('input', () => {
		clearTimeout(searchTimer);
		activeLookup?.abort();
		activeLookup = undefined;
		loading = true;
		productResult = { products: [], pages: 0, total: 0 };
		setStatus(status, '');
		refreshPicker();
		searchTimer = setTimeout(() => load(), 240);
	});
	category.addEventListener('change', () => {
		clearTimeout(searchTimer);
		load();
	});
	add.addEventListener('click', addAll);
	get('cancel-add').addEventListener('click', () => bulkRequest?.abort());
	get('browse-tab').addEventListener('click', () => setProductView(false));
	get('selected-tab').addEventListener('click', () => setProductView(true));
	get('retry').addEventListener('click', () => load());
	get('prev').addEventListener('click', () => load(productPage - 1, true));
	get('next').addEventListener('click', () => load(productPage + 1, true));
	get('clear').addEventListener('click', () => {
		previousSelection = new Map(selected);
		selected.clear();
		setStatus(status, __('Selection cleared. Undo to bring back your products.', 'sheetgrove'));
		refreshPicker();
		selectionChanged();
		get('undo').focus();
	});
	get('undo').addEventListener('click', () => {
		for (const [id, product] of previousSelection) {
			selected.set(id, product);
		}
		previousSelection = undefined;
		setStatus(status, __('Selection restored.', 'sheetgrove'), 'success');
		refreshPicker();
		selectionChanged();
		get('selected-tab').focus();
	});
	for (const field of ['paper', 'description', 'brand', 'title', 'accent']) {
		get(field).addEventListener('input', invalidateDocument);
	}
	app.querySelectorAll('[name="ff-layout"]').forEach((layout) => layout.addEventListener('change', () => {
		currentPage = 0;
		invalidateDocument();
	}));
	get('zoom').addEventListener('change', () => {
		updateZoom();
		board.scrollTo(0, 0);
	});
	for (const [button, step] of [['doc-prev', -1], ['doc-next', 1]]) {
		get(button).addEventListener('click', () => {
			currentPage += step;
			renderPage();
			board.scrollTo(0, 0);
			if (get(button).disabled) {
				get(step === 1 ? 'doc-prev' : 'doc-next').focus();
			}
		});
	}
	get('edit-view').addEventListener('click', () => setWorkspace(false));
	get('preview-view').addEventListener('click', () => setWorkspace(true));
	smallScreen.addEventListener('change', () => setWorkspace(app.dataset.view === 'preview'));
	get('logo').addEventListener('change', setLogo);
	get('remove-logo').addEventListener('click', () => {
		logoVersion++;
		logo = undefined;
		get('logo').value = '';
		get('remove-logo').hidden = true;
		setStatus(get('logo-status'), __('Logo removed.', 'sheetgrove'));
		get('logo').focus();
		invalidateDocument();
	});
	get('retry-preview').addEventListener('click', queuePreview);
	exportButton.addEventListener('click', exportDocument);
	get('cancel-export').addEventListener('click', () => {
		exportRequest?.abort();
		exportStatus(__('Export cancelled. Your selection is still here.', 'sheetgrove'));
	});
	download.addEventListener('click', () => window.removeEventListener('beforeunload', beforeLeave));
	new ResizeObserver(updateZoom).observe(board);
	const toolbar = app.querySelector('.ff-workbar');
	new ResizeObserver(() => app.style.setProperty('--ff-toolbar-height', toolbar.offsetHeight + 'px')).observe(toolbar);
	setWorkspace(false);
	queuePreview();
	load();
})();
