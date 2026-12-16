=== Sheetgrove — PDF Catalog Builder for WooCommerce ===
Contributors: hnldigital
Tags: woocommerce, pdf catalog, price list, product catalog, pdf export
Requires at least: 6.8
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.2
License: GPLv3 or later
License URI: https://www.gnu.org/licenses/gpl-3.0.html

Create branded PDF catalogs and price lists from WooCommerce products. Choose items, preview pages and download PDFs in your browser.

== Description ==

Turn selected WooCommerce products into branded PDF catalogs and price lists, without rebuilding product documents by hand. Prepare a photo-led catalog for a customer meeting, a compact price list for a wholesale inquiry, or a printable showroom handout — directly from the WooCommerce admin area.

* Browse published catalog-visible products by name or category. Select items individually or add all matching products across result pages.
* Use Gallery for a photo-led catalog or Price list for a compact layout with separate SKU and price columns.
* Include WooCommerce-formatted prices, featured product photos, SKUs and optional descriptions.
* Add a company name, logo, accent color and document title.
* Review individual pages on A4 or US Letter. On smaller screens, switch between Edit and Preview without losing your settings.
* Download a selectable-text PDF generated in your browser, without an external PDF service. A document can include up to 500 selected products.

Sheetgrove requires WooCommerce. Users with the manage_woocommerce capability, generally administrators and shop managers, can use the builder. The builder reads product records and leaves product, inventory and pricing records unchanged. Photos load from the store's origin. The company logo and document settings stay in the current tab. The plugin uses no telemetry, requires no separate service account and uses no external processing service.

== Installation ==

1. Install and activate WooCommerce.
2. Install and activate Sheetgrove from the Plugins screen, or upload the Sheetgrove ZIP under Plugins > Add New Plugin > Upload Plugin.
3. Open WooCommerce > Sheetgrove.
4. Choose products and customize your document. Use the preview arrows to check the pages.
5. Select Create PDF, then Download PDF. On some mobile browsers, open the PDF and use the system share or save menu.

== Frequently Asked Questions ==

= How does pricing work? =

Prices use WooCommerce display formatting when the product loads, including currency, applicable shop tax settings, sale pricing and variable product ranges. Reopen or refresh the builder for recent price changes. Review pricing before sharing, especially on stores with pricing extensions or customer-specific rules.

= Which products can I select? =

The picker shows published WooCommerce products visible in the catalog. It excludes password-protected, hidden, search-only, private and draft products. Parent categories include their descendants. Documents sort the assortment by name. Long names, SKUs and descriptions may be shortened to fit. If a price cannot fit in full, the builder flags affected products and blocks export.

= Why is a photo missing? =

Use a featured image from the store's media library. If a CDN changes an attachment URL, Sheetgrove can use a readable copy from the site's configured uploads directory when the uploads URL shares the WordPress admin's origin. Photos available only from another origin, oversized photos and unsupported formats may be omitted. The builder surfaces detected omissions.

= Are drafts saved? =

The current assortment, logo and branding remain in the open tab. Download the PDF before leaving. The browser may offer a warning when you close the editor after making changes.

= Where are the source code and dependency notices? =

The application source is included in this plugin. See BUILD.txt for public dependency sources and build instructions and THIRD-PARTY.txt for license notices.

== Screenshots ==

1. Select WooCommerce products and preview a branded A4 Gallery catalog.
2. Generated A4 Gallery PDF with product photos, SKUs, descriptions, sale prices and variable price ranges.
3. Choose the Price list layout and preview a US Letter document with separate SKU and price columns.
4. Generated US Letter Price list PDF with aligned prices, product photos and page numbering.
5. Select products in the Edit view on a smaller screen (390 px emulated viewport).
6. Review the paginated document in Preview and download the PDF (390 px emulated viewport).

== Changelog ==

= 1.0.2 =
* Fixed the local photo fallback to use the site's configured WordPress uploads directory and URL, including custom paths and multisite uploads.

= 1.0.1 =
* Product name updated to Sheetgrove for distribution.
* Added direct local PDF export with shared preview pagination, physical page sizes and document metadata.
* Refined the Gallery and Price list layouts and the mobile Edit and Preview workspace.
* Added undo for clearing the selection, cancellable bulk selection and PDF generation, and clearer media and export feedback.

= 1.0.0 =
* Initial catalog and price list builder with branding, live A4 and US Letter previews, and browser printing.
