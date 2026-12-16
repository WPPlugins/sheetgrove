/* PDF export consumes the same page boxes and text lines as the live preview. */
(() => {
	'use strict';

	const engine = window.sheetgroveDocument;
	let rendererPromise;

	function script(file) {
		return new Promise((resolve, reject) => {
			const tag = document.createElement('script');
			tag.src = engine.safeURL(window.sheetgroveConfig.assets + 'vendor/' + file).href;
			tag.onload = resolve;
			tag.onerror = () => {
				tag.remove();
				reject(new Error('PDF library failed to load'));
			};
			document.head.append(tag);
		});
	}

	function renderer() {
		if (!rendererPromise) {
			rendererPromise = Promise.all([
				window.PDFDocument ? Promise.resolve() : script('pdfkit.js'),
				window.bidi_js ? Promise.resolve() : script('bidi.js'),
			]).then(() => {
				if (!window.PDFDocument || !window.bidi_js) {
					throw new Error('PDF library unavailable');
				}
				return window.bidi_js();
			}).catch((error) => {
				rendererPromise = null;
				throw error;
			});
		}
		return rendererPromise;
	}

	function checkCancelled(signal) {
		if (signal.aborted) {
			throw new DOMException('Export cancelled', 'AbortError');
		}
	}

	function fontForCharacter(character, face) {
		if (/[\u0600-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u.test(character)) {
			return 'Sheetgrove Arabic';
		}
		if (/[\u0590-\u05ff\ufb1d-\ufb4f]/u.test(character)) {
			return 'Sheetgrove Hebrew';
		}
		return face;
	}

	function textRuns(value, face, bidi) {
		if (!engine.rtl.test(value)) {
			return [{ value, face }];
		}

		const levels = bidi.getEmbeddingLevels(value);
		const order = bidi.getReorderedIndices(value, levels);
		const runs = [];
		for (let index = 0; index < order.length;) {
			const first = order[index++];
			let last = first;
			const level = levels.levels[first];
			const step = level % 2 ? -1 : 1;
			const partFace = fontForCharacter(value[first], face);
			while (
				order[index] === last + step &&
				levels.levels[order[index]] === level &&
				fontForCharacter(value[order[index]], face) === partFace
			) {
				last = order[index++];
			}
			const part = value.slice(Math.min(first, last), Math.max(first, last) + 1);
			runs.push({ value: part, face: partFace });
		}
		return runs;
	}

	function drawText(pdf, item, bidi) {
		const runs = textRuns(item.value, item.face, bidi);
		pdf.fontSize(item.size).fillColor(item.color);
		const width = runs.reduce((sum, run) => sum + pdf.font(run.face).widthOfString(run.value), 0);
		const scale = Math.min(100, 100 * item.w / (width || 1));
		let x = item.align === 'right' ? item.x + item.w - width * scale / 100 : item.x;
		for (const run of runs) {
			pdf.font(run.face).text(run.value, x, item.y, {
				lineBreak: false, baseline: 'top', strike: item.strike, horizontalScaling: scale,
			});
			x += pdf.widthOfString(run.value) * scale / 100;
		}
	}

	async function raster(item, signal) {
		const logo = item.type === 'logo';
		const blob = logo ? item.source : await engine.fetchPhoto(item.source, signal);
		checkCancelled(signal);
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.src = url;
		let canvas;
		try {
			await img.decode();
			checkCancelled(signal);
			if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 42000000) {
				throw new Error('Image size is unsupported');
			}
			const density = item.type === 'gallery' ? 3.2 : 3;
			const scale = Math.min(1, density * item.w / img.naturalWidth, density * item.h / img.naturalHeight);
			canvas = document.createElement('canvas');
			canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
			canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
			const context = canvas.getContext('2d', { alpha: logo });
			if (!logo) {
				context.fillStyle = '#f1f1eb';
				context.fillRect(0, 0, canvas.width, canvas.height);
			}
			context.imageSmoothingQuality = 'high';
			context.drawImage(img, 0, 0, canvas.width, canvas.height);
			const image = await new Promise((resolve) => canvas.toBlob(resolve, logo ? 'image/png' : 'image/jpeg', .88));
			if (!image) {
				throw new Error('Image conversion failed');
			}
			return image.arrayBuffer();
		} finally {
			URL.revokeObjectURL(url);
			if (canvas) {
				canvas.width = canvas.height = 0;
			}
		}
	}

	async function generate(pages, settings, signal, progress) {
		const [bidi, fonts] = await Promise.all([renderer(), engine.fonts()]);
		checkCancelled(signal);
		const pdf = new window.PDFDocument({
			autoFirstPage: false,
			font: null,
			margin: 0,
			pdfVersion: '1.7',
			info: { Title: settings.title, Author: settings.company, Creator: 'Sheetgrove' },
		});
		for (const [name, bytes] of Object.entries(fonts)) {
			pdf.registerFont(name, bytes);
		}
		const output = [];
		const finished = new Promise((resolve, reject) => {
			pdf.on('data', (chunk) => output.push(chunk));
			pdf.once('end', () => resolve(new Blob(output, { type: 'application/pdf' })));
			pdf.once('error', reject);
		});
		const missing = new Set();
		let logo;
		try {
			if (settings.logo) {
				const slot = pages[0].elements.find((item) => item.type === 'logo');
				logo = pdf.openImage(await raster(slot, signal));
			}
			for (const [index, page] of pages.entries()) {
				checkCancelled(signal);
				pdf.addPage({ size: [page.width, page.height], margin: 0 });
				const photos = page.elements.filter((item) => item.kind === 'image' && item.type !== 'logo');
				const assets = new Map();
				for (let start = 0; start < photos.length; start += 4) {
					const batch = photos.slice(start, start + 4);
					await Promise.all(batch.map(async (item) => {
						try {
							assets.set(item, await raster(item, signal));
						} catch {
							checkCancelled(signal);
							missing.add(item.source);
						}
					}));
				}
				for (const item of page.elements) {
					if (item.kind === 'rect') {
						pdf.rect(item.x, item.y, item.w, item.h).fill(item.color);
					} else if (item.kind === 'text') {
						drawText(pdf, item, bidi);
					} else {
						const asset = item.type === 'logo' ? logo : assets.get(item);
						if (asset) {
							pdf.image(asset, item.x, item.y, { fit: [item.w, item.h], align: 'center', valign: 'center' });
						}
					}
				}
				assets.clear();
				progress(index + 1);
				await new Promise((resolve) => setTimeout(resolve, 0));
			}
			checkCancelled(signal);
			pdf.end();
			return { blob: await finished, missing: missing.size };
		} catch (error) {
			// A cancelled or failed build must never expose an incomplete download.
			finished.catch(() => {});
			pdf.destroy();
			throw error;
		}
	}

	window.sheetgroveExport = { generate };
})();
