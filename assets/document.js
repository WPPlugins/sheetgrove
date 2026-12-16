/* Shared paged document geometry, in PDF points. */
(() => {
	'use strict';

	const { __, sprintf } = window.wp.i18n;
	const ink = '#172824';
	const secondary = '#495750';
	const line = '#d6ddd6';
	const matte = '#f1f1eb';
	const fontFiles = {
		'Sheetgrove Sans': 'NotoSans-Regular.ttf',
		'Sheetgrove Strong': 'NotoSans-Bold.ttf',
		'Sheetgrove Serif': 'NotoSerif-Regular.ttf',
		'Sheetgrove Arabic': 'NotoSansArabic-Regular.ttf',
		'Sheetgrove Hebrew': 'NotoSansHebrew-Regular.ttf',
	};
	const paperSizes = { a4: [210 * 72 / 25.4, 297 * 72 / 25.4], letter: [612, 792] };
	const rtl = /[\u0590-\u08ff\ufb1d-\ufeff]/u;
	const clean = (text) => String(text).replace(/\s+/gu, ' ').trim().normalize('NFC');
	const canvas = document.createElement('canvas').getContext('2d');
	const widths = new Map();
	const photoCache = new Map();
	let cachedBytes = 0;
	const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
	let fontPromise;

	function safeURL(value) {
		const url = new URL(value, location.href);
		if (url.origin !== location.origin || url.username || url.password) {
			throw new Error('Unexpected resource origin');
		}
		return url;
	}

	function fonts() {
		if (!fontPromise) {
			fontPromise = Promise.all(Object.entries(fontFiles).map(async ([name, file]) => {
				const url = safeURL(window.sheetgroveConfig.assets + 'fonts/' + file);
				const reply = await fetch(url, { credentials: 'same-origin', redirect: 'error' });
				if (!reply.ok) {
					throw new Error('Font could not be loaded');
				}
				const bytes = await reply.arrayBuffer();
				document.fonts.add(await new FontFace(name, bytes).load());
				return [name, bytes];
			})).then(Object.fromEntries).catch((error) => {
				fontPromise = null;
				throw error;
			});
		}
		return fontPromise;
	}

	function measure(value, face, size) {
		const key = face + '|' + size + '|' + value;
		const cached = widths.get(key);
		if (cached !== undefined) {
			return cached;
		}
		canvas.font = size + 'px "' + face + '", "Sheetgrove Arabic", "Sheetgrove Hebrew"';
		const width = canvas.measureText(value).width;
		if (widths.size < 9000) {
			widths.set(key, width);
		}
		return width;
	}

	function splitLines(value, width, face, size, maximum) {
		const lines = [];
		let current = '';
		const fits = (value) => measure(value, face, size) <= width - .6;
		for (const word of value.split(' ')) {
			const joined = current ? current + ' ' + word : word;
			if (fits(joined)) {
				current = joined;
				continue;
			}
			if (current) {
				lines.push(current);
				current = '';
			}
			if (lines.length > maximum) {
				return lines;
			}
			if (fits(word)) {
				current = word;
				continue;
			}
			// Keep combining marks with their base character in unusually long tokens.
			const units = segmenter
				? Array.from(segmenter.segment(word), (part) => part.segment)
				: Array.from(word);
			for (const character of units) {
				if (current && !fits(current + character)) {
					lines.push(current);
					current = '';
				}
				if (lines.length > maximum) {
					return lines;
				}
				current += character;
			}
		}
		if (current) {
			lines.push(current);
		}
		return lines;
	}

	function addText(page, text, x, y, width, options = {}) {
		const { size = 10, limit = 1, step = size * 1.24, color = ink, align = 'left', strike = false } = options;
		const value = clean(text);
		if (!value) {
			return 0;
		}
		const face = options.face || 'Sheetgrove Sans';
		const lines = splitLines(value, width, face, size, limit);
		if (lines.length > limit) {
			page.shortened = true;
			lines.length = limit;
			while (measure(lines[limit - 1] + '…', face, size) > width - .6 && lines[limit - 1]) {
				lines[limit - 1] = Array.from(lines[limit - 1]).slice(0, -1).join('').trimEnd();
			}
			lines[limit - 1] += '…';
		}
		lines.forEach((value, index) => {
			page.elements.push({ kind: 'text', value, x, y: y + step * index, w: width, h: step, face, size, color, align, strike });
		});
		return lines.length;
	}

	function rect(page, x, y, w, h, color) {
		page.elements.push({ kind: 'rect', x, y, w, h, color });
	}

	function image(page, x, y, w, h, source, type) {
		if (source) {
			page.elements.push({ kind: 'image', x, y, w, h, source, type });
		}
	}

	function prices(product) {
		if (!product.price) {
			return ['', '—'];
		}
		// Product lookup sanitizes markup to WooCommerce's inline price formatting.
		const parsed = new DOMParser().parseFromString(product.price, 'text/html');
		const previous = Array.from(parsed.body.querySelectorAll('del'), (part) => {
			const value = part.textContent;
			part.remove();
			return value;
		}).join(' ');
		return [clean(previous), clean(parsed.body.textContent) || '—'];
	}

	function price(page, product, x, y, w, available) {
		const [previous, current] = product.prices;
		for (const size of [10.5, 9.5, 8.5, 7.5]) {
			const step = size * 1.26;
			const limit = Math.floor(available / step);
			const oldSize = Math.max(7.5, size - 1);
			const old = previous ? splitLines(previous, w, 'Sheetgrove Sans', oldSize, limit) : [];
			const now = splitLines(current, w, 'Sheetgrove Strong', size, limit);
			if (old.length + now.length <= limit) {
				addText(page, previous, x, y, w, { size: oldSize, step, limit, color: secondary, align: 'right', strike: true });
				addText(page, current, x, y + old.length * step, w, { size, step, limit, face: 'Sheetgrove Strong', align: 'right' });
				return (old.length + now.length) * step;
			}
		}
		page.priceIssue = product.name;
		addText(page, __('Price does not fit', 'sheetgrove'), x, y, w, { size: 8, color: secondary, align: 'right', limit: 2 });
		return 20;
	}

	function shell(page, settings, number, count) {
		const { width, height, margin } = page;
		const content = width - 2 * margin;
		rect(page, margin, 37, content, 3, settings.accent);
		addText(page, settings.company, margin, 51, content - (settings.logo ? 118 : 0), {
			face: 'Sheetgrove Strong', size: 9, limit: 2, color: secondary,
		});
		image(page, width - margin - 105, 47, 105, 29, settings.logo, 'logo');
		addText(page, settings.title, margin, 80, content, { face: 'Sheetgrove Serif', size: 25, step: 29, limit: 2 });
		rect(page, margin, height - 46, content, .8, line);
		addText(page, settings.company, margin, height - 34, content - 120, { size: 8.5, color: secondary });
		/* translators: 1: current page number, 2: total page count. */
		const label = sprintf(__('Page %1$d of %2$d', 'sheetgrove'), number, count);
		addText(page, label, width - margin - 118, height - 34, 118, { size: 8.5, color: secondary, align: 'right' });
		page.label = label;
	}

	function gallery(page, products, descriptions) {
		const { width, height, margin } = page;
		const start = 139;
		const gutter = 18;
		const cardWidth = (width - 2 * margin - gutter) / 2;
		const row = (height - 60 - start) / 3;
		const imageHeight = row - (descriptions ? 82 : 68);
		products.forEach((product, index) => {
			const x = margin + (index % 2) * (cardWidth + gutter);
			const y = start + Math.floor(index / 2) * row;
			const textY = y + imageHeight + 7;
			rect(page, x, y, cardWidth, imageHeight, matte);
			image(page, x + 3, y + 3, cardWidth - 6, imageHeight - 6, product.image, 'gallery');
			const nameLines = addText(page, product.name, x, textY, cardWidth, {
				face: 'Sheetgrove Serif', size: 12, limit: 2, step: 14.5,
			});
			const infoY = textY + nameLines * 14.5 + 2;
			const skuLines = addText(page, product.sku, x, infoY + 1, cardWidth - 145, { size: 8.5, color: secondary, limit: 2 });
			const priceHeight = price(page, product, x + cardWidth - 140, infoY, 140, 27);
			if (descriptions) {
				const descY = infoY + Math.max(priceHeight, 1 + skuLines * 10.6) + 3;
				const limit = Math.max(1, Math.min(2, Math.floor((y + row - 4 - descY) / 10.8)));
				addText(page, product.description, x, descY, cardWidth, { size: 8.75, step: 10.8, limit, color: secondary });
			}
		});
	}

	function ledger(page, products, descriptions) {
		const { width, height, margin } = page;
		const start = 147;
		const content = width - margin * 2;
		const band = 22;
		const right = width - margin;
		const priceWidth = 137;
		const skuWidth = 105;
		const middle = right - priceWidth - skuWidth - 8;
		const nameX = margin + 52;
		const rowHeight = (height - 58 - start - band) / 12;
		rect(page, margin, start, content, band, '#e8ede7');
		addText(page, __('Product', 'sheetgrove'), margin + 9, start + 5.5, 150, { face: 'Sheetgrove Strong', size: 9 });
		addText(page, __('SKU', 'sheetgrove'), middle, start + 5.5, skuWidth, { face: 'Sheetgrove Strong', size: 9 });
		addText(page, __('Price', 'sheetgrove'), right - priceWidth - 9, start + 5.5, priceWidth, {
			face: 'Sheetgrove Strong', size: 9, align: 'right',
		});
		products.forEach((product, index) => {
			const y = start + band + rowHeight * index;
			if (index % 2) {
				rect(page, margin, y, content, rowHeight, '#f7f8f4');
			}
			rect(page, margin, y + rowHeight - .65, content, .65, line);
			const imageY = y + (rowHeight - 32) / 2;
			rect(page, margin + 8, imageY, 36, 32, matte);
			image(page, margin + 9, imageY + 1, 34, 30, product.image, 'ledger');
			const nameLines = addText(page, product.name, nameX, y + 5, middle - nameX - 10, {
				face: 'Sheetgrove Strong', size: 9.75, limit: 2, step: 11.6,
			});
			if (descriptions) {
				addText(page, product.description, nameX, y + 7 + nameLines * 11.6, middle - nameX - 10, {
					size: 8, step: 9.6, color: secondary, limit: nameLines > 1 ? 1 : 2,
				});
			}
			addText(page, product.sku || '—', middle, y + 6, skuWidth - 9, { size: 8.5, color: secondary, limit: 2 });
			price(page, product, right - priceWidth - 9, y + 5, priceWidth, rowHeight - 9);
		});
	}

	function create(products, settings) {
		const [width, height] = paperSizes[settings.paper];
		const perPage = settings.ledger ? 12 : 6;
		const count = Math.ceil(products.length / perPage);
		const pages = [];
		for (let index = 0; index < count; index++) {
			const page = { width, height, margin: 37, elements: [] };
			const items = products.slice(index * perPage, (index + 1) * perPage);
			shell(page, settings, index + 1, count);
			const draw = settings.ledger ? ledger : gallery;
			draw(page, items, settings.descriptions);
			pages.push(page);
		}
		return pages;
	}

	async function fetchPhoto(url, signal) {
		const source = safeURL(url).href;
		const cached = photoCache.get(source);
		if (cached) {
			photoCache.delete(source);
			photoCache.set(source, cached);
			return cached;
		}
		const deadline = new AbortController();
		const abort = () => deadline.abort();
		if (signal?.aborted) {
			abort();
		}
		signal?.addEventListener('abort', abort, { once: true });
		const timer = setTimeout(abort, 12000);
		try {
			const response = await fetch(source, { credentials: 'same-origin', redirect: 'error', signal: deadline.signal });
			const maxBytes = 12 * 1024 * 1024;
			if (!response.ok || +response.headers.get('Content-Length') > maxBytes) {
				throw new Error('Photo could not be loaded');
			}
			const blob = await response.blob();
			if (!/^image\/(?:jpeg|png|gif|webp|avif|bmp|x-ms-bmp|x-icon)$/i.test(blob.type) || blob.size > maxBytes) {
				throw new Error('Unsupported photo');
			}
			if (blob.size <= 2 * 1024 * 1024 && !photoCache.has(source)) {
				photoCache.set(source, blob);
				cachedBytes += blob.size;
				while (cachedBytes > 8 * 1024 * 1024 || photoCache.size > 64) {
					const [key, oldest] = photoCache.entries().next().value;
					cachedBytes -= oldest.size;
					photoCache.delete(key);
				}
			}
			return blob;
		} finally {
			clearTimeout(timer);
			signal?.removeEventListener('abort', abort);
		}
	}

	window.sheetgroveDocument = { fonts, safeURL, create, prices, fetchPhoto, rtl };
})();
