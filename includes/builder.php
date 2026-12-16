<?php
/**
 * Catalog builder screen.
 *
 * @package Sheetgrove
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="wrap ff-app" id="ff-app">
	<header class="ff-top">
		<div class="ff-brandmark" aria-hidden="true">
			<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5h11l5 5v17H8zM19 5v5h5M12 15h8M12 19h8M12 23h5"/></svg>
		</div>
		<div>
			<h1><?php esc_html_e( 'Sheetgrove', 'sheetgrove' ); ?></h1>
			<p><?php esc_html_e( 'Turn your WooCommerce products into a branded catalog or price list.', 'sheetgrove' ); ?></p>
		</div>
	</header>

	<div class="ff-workbar">
		<div class="ff-worknav ff-switch" role="group" aria-label="<?php esc_attr_e( 'Workspace view', 'sheetgrove' ); ?>">
			<button type="button" id="ff-edit-view" aria-controls="ff-editor" aria-pressed="true"><?php esc_html_e( 'Edit', 'sheetgrove' ); ?></button>
			<button type="button" id="ff-preview-view" aria-controls="ff-preview" aria-pressed="false"><?php esc_html_e( 'Preview', 'sheetgrove' ); ?></button>
		</div>
		<p class="ff-session"><?php esc_html_e( 'Changes stay in this tab. Download a PDF to keep your document.', 'sheetgrove' ); ?></p>
		<div class="ff-export">
			<button class="ff-button ff-primary" id="ff-export" type="button" disabled>
				<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v10m-3-3 3 3 3-3M4 13v4h12v-4"/></svg>
				<?php esc_html_e( 'Create PDF', 'sheetgrove' ); ?>
			</button>
			<a class="ff-button ff-primary" id="ff-download" hidden download><?php esc_html_e( 'Download PDF', 'sheetgrove' ); ?></a>
		</div>
		<div id="ff-export-feedback" class="ff-export-feedback" hidden>
			<p id="ff-export-status" class="ff-status" role="status"></p>
			<button class="ff-button ff-quiet" id="ff-cancel-export" type="button" hidden><?php esc_html_e( 'Cancel', 'sheetgrove' ); ?></button>
		</div>
	</div>

	<div class="ff-workspace">
		<div class="ff-controls" id="ff-editor">
			<section class="ff-panel" aria-labelledby="ff-products-heading">
				<div class="ff-panel-head">
					<h2 id="ff-products-heading"><?php esc_html_e( 'Products', 'sheetgrove' ); ?></h2>
					<span id="ff-count" class="ff-count"><?php esc_html_e( '0 selected', 'sheetgrove' ); ?></span>
				</div>
				<div class="ff-switch" role="group" aria-label="<?php esc_attr_e( 'Product view', 'sheetgrove' ); ?>">
					<button type="button" id="ff-browse-tab" aria-pressed="true" aria-controls="ff-results"><?php esc_html_e( 'Browse', 'sheetgrove' ); ?></button>
					<button type="button" id="ff-selected-tab" aria-pressed="false" aria-controls="ff-results"><?php esc_html_e( 'Selected', 'sheetgrove' ); ?></button>
				</div>
				<div id="ff-browse" class="ff-filters">
					<label class="screen-reader-text" for="ff-search"><?php esc_html_e( 'Search product names', 'sheetgrove' ); ?></label>
					<input type="search" autocomplete="off" maxlength="100" id="ff-search" placeholder="<?php esc_attr_e( 'Search product names', 'sheetgrove' ); ?>">
					<label class="screen-reader-text" for="ff-category"><?php esc_html_e( 'Product category', 'sheetgrove' ); ?></label>
					<select id="ff-category">
						<option value="0"><?php esc_html_e( 'All categories', 'sheetgrove' ); ?></option>
						<?php foreach ( $categories as $sheetgrove_category ) : ?>
							<option value="<?php echo esc_attr( $sheetgrove_category->term_id ); ?>"><?php echo esc_html( $sheetgrove_category->name ); ?></option>
						<?php endforeach; ?>
					</select>
					<button class="ff-button" id="ff-add" type="button" disabled><?php esc_html_e( 'Add all results', 'sheetgrove' ); ?></button>
					<button class="ff-button ff-quiet" id="ff-cancel-add" type="button" hidden><?php esc_html_e( 'Cancel', 'sheetgrove' ); ?></button>
				</div>
				<div id="ff-results" class="ff-results" role="group" aria-label="<?php esc_attr_e( 'Product results', 'sheetgrove' ); ?>"></div>
				<div class="ff-pagination" id="ff-pagination" role="group" aria-label="<?php esc_attr_e( 'Product result pages', 'sheetgrove' ); ?>" hidden>
					<button class="ff-button ff-quiet" type="button" id="ff-prev"><?php esc_html_e( 'Prev', 'sheetgrove' ); ?><span class="screen-reader-text"> <?php esc_html_e( 'results page', 'sheetgrove' ); ?></span></button>
					<span id="ff-page"></span>
					<button class="ff-button ff-quiet" type="button" id="ff-next"><?php esc_html_e( 'Next', 'sheetgrove' ); ?><span class="screen-reader-text"> <?php esc_html_e( 'results page', 'sheetgrove' ); ?></span></button>
				</div>
				<div class="ff-product-actions">
					<button class="ff-button ff-quiet" type="button" id="ff-retry" hidden><?php esc_html_e( 'Retry', 'sheetgrove' ); ?></button>
					<button class="ff-button ff-quiet" type="button" id="ff-clear" hidden><?php esc_html_e( 'Clear selection', 'sheetgrove' ); ?></button>
					<button class="ff-button ff-quiet" type="button" id="ff-undo" hidden><?php esc_html_e( 'Undo clear', 'sheetgrove' ); ?></button>
				</div>
				<p id="ff-status" class="ff-status" role="status" aria-atomic="true"></p>
			</section>

			<section class="ff-panel" aria-labelledby="ff-document-heading">
				<div class="ff-panel-head"><h2 id="ff-document-heading"><?php esc_html_e( 'Document', 'sheetgrove' ); ?></h2></div>
				<fieldset class="ff-layouts">
					<legend class="screen-reader-text"><?php esc_html_e( 'Template', 'sheetgrove' ); ?></legend>
					<label><input name="ff-layout" type="radio" value="gallery" checked><span><svg aria-hidden="true" viewBox="0 0 24 20" width="24" height="20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="2" width="8" height="6"/><rect x="14" y="2" width="8" height="6"/><rect x="2" y="12" width="8" height="6"/><rect x="14" y="12" width="8" height="6"/></svg><?php esc_html_e( 'Gallery', 'sheetgrove' ); ?></span></label>
					<label><input name="ff-layout" type="radio" value="ledger"><span><svg aria-hidden="true" viewBox="0 0 24 20" width="24" height="20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 4h13m3 0h4M2 10h13m3 0h4M2 16h13m3 0h4"/></svg><?php esc_html_e( 'Price list', 'sheetgrove' ); ?></span></label>
				</fieldset>
				<label class="ff-field" for="ff-paper"><?php esc_html_e( 'Paper size', 'sheetgrove' ); ?>
					<select id="ff-paper"><option value="a4"><?php esc_html_e( 'A4 · 210 × 297 mm', 'sheetgrove' ); ?></option><option value="letter"><?php esc_html_e( 'US Letter · 8.5 × 11 in', 'sheetgrove' ); ?></option></select>
				</label>
				<label class="ff-toggle"><input class="ff-check" type="checkbox" id="ff-description" checked><?php esc_html_e( 'Include description excerpts', 'sheetgrove' ); ?></label>
			</section>

			<section class="ff-panel" aria-labelledby="ff-brand-heading">
				<div class="ff-panel-head"><h2 id="ff-brand-heading"><?php esc_html_e( 'Branding', 'sheetgrove' ); ?></h2></div>
				<label class="ff-field" for="ff-brand"><?php esc_html_e( 'Company name', 'sheetgrove' ); ?>
					<input type="text" maxlength="80" id="ff-brand" value="<?php echo esc_attr( get_bloginfo( 'name' ) ); ?>">
				</label>
				<label class="ff-field" for="ff-title"><?php esc_html_e( 'Document title', 'sheetgrove' ); ?>
					<input type="text" maxlength="80" id="ff-title" placeholder="<?php esc_attr_e( 'Use the template title', 'sheetgrove' ); ?>">
				</label>
				<div class="ff-brand-assets">
					<label class="ff-field" for="ff-accent"><?php esc_html_e( 'Accent', 'sheetgrove' ); ?><input type="color" value="#15605a" id="ff-accent"></label>
					<div class="ff-field">
						<label for="ff-logo"><?php esc_html_e( 'Company logo', 'sheetgrove' ); ?></label>
						<input type="file" id="ff-logo" accept="image/png,image/jpeg,image/webp" aria-describedby="ff-logo-hint">
						<small class="ff-hint" id="ff-logo-hint"><?php esc_html_e( 'PNG, JPEG or WebP, up to 5 MB', 'sheetgrove' ); ?></small>
						<button class="ff-button ff-quiet" id="ff-remove-logo" type="button" hidden><?php esc_html_e( 'Remove logo', 'sheetgrove' ); ?></button>
					</div>
				</div>
				<p id="ff-logo-status" class="ff-status" role="status"></p>
			</section>
		</div>

		<section class="ff-preview" id="ff-preview" aria-labelledby="ff-preview-heading">
			<div class="ff-preview-bar">
				<div><h2 id="ff-preview-heading"><?php esc_html_e( 'Live preview', 'sheetgrove' ); ?></h2><p id="ff-preview-meta" class="ff-hint" role="status" aria-atomic="true"></p></div>
				<div class="ff-preview-tools">
					<div class="ff-preview-pagination" id="ff-doc-pagination" role="group" aria-label="<?php esc_attr_e( 'Document pages', 'sheetgrove' ); ?>" hidden>
						<button class="ff-button ff-icon" type="button" id="ff-doc-prev" aria-label="<?php esc_attr_e( 'Previous document page', 'sheetgrove' ); ?>"><span aria-hidden="true">‹</span></button>
						<span id="ff-doc-page"></span>
						<button class="ff-button ff-icon" type="button" id="ff-doc-next" aria-label="<?php esc_attr_e( 'Next document page', 'sheetgrove' ); ?>"><span aria-hidden="true">›</span></button>
					</div>
					<label class="screen-reader-text" for="ff-zoom"><?php esc_html_e( 'Preview zoom', 'sheetgrove' ); ?></label>
					<select id="ff-zoom"><option value="page"><?php esc_html_e( 'Fit page', 'sheetgrove' ); ?></option><option value="fit"><?php esc_html_e( 'Fit width', 'sheetgrove' ); ?></option><option value="1">100%</option><option value="0.75">75%</option><option value="0.5">50%</option></select>
				</div>
			</div>
			<p id="ff-preview-note" class="ff-preview-note" role="status" hidden></p>
			<button class="ff-button ff-quiet ff-preview-retry" id="ff-retry-preview" type="button" hidden><?php esc_html_e( 'Retry preview', 'sheetgrove' ); ?></button>
			<div class="ff-board" id="ff-board" aria-label="<?php esc_attr_e( 'Document preview canvas', 'sheetgrove' ); ?>" role="region" tabindex="0">
				<div id="ff-empty" class="ff-empty">
					<svg aria-hidden="true" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5h17l8 8v30H12zM29 5v9h8M18 22h13m-13 6h13m-13 6h9"/></svg>
					<h3><?php esc_html_e( 'Choose products to start', 'sheetgrove' ); ?></h3>
					<p><?php esc_html_e( 'Your selected products will appear here as a paginated document.', 'sheetgrove' ); ?></p>
				</div>
				<div id="ff-sheets" class="ff-sheets"></div>
			</div>
		</section>
	</div>
</div>
