<?php
/**
 * Plugin Name: Sheetgrove — PDF Catalog Builder for WooCommerce
 * Description: Build branded product catalogs and price lists with a paginated preview and local PDF export.
 * Version: 1.0.2
 * Requires at least: 6.8
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 * Author: Sheetgrove
 * License: GPL-3.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-3.0.html
 * Text Domain: sheetgrove
 *
 * @package Sheetgrove
 */

defined( 'ABSPATH' ) || exit;

function sheetgrove_register() {
	if ( ! class_exists( 'WooCommerce' ) ) {
		return;
	}

	$hook = add_submenu_page(
		'woocommerce',
		__( 'Sheetgrove', 'sheetgrove' ),
		__( 'Sheetgrove', 'sheetgrove' ),
		'manage_woocommerce',
		'sheetgrove',
		'sheetgrove_page'
	);

	if ( $hook ) {
		add_action( 'load-' . $hook, 'sheetgrove_load' );
	}
}
add_action( 'admin_menu', 'sheetgrove_register', 60 );

function sheetgrove_load() {
	add_filter( 'admin_body_class', 'sheetgrove_body_class' );
	add_action( 'admin_enqueue_scripts', 'sheetgrove_assets' );
}

function sheetgrove_body_class( $classes ) {
	return $classes . ' sheetgrove-admin ';
}

function sheetgrove_assets() {
	wp_enqueue_style( 'sheetgrove', plugins_url( 'assets/catalog.css', __FILE__ ), array(), '1.0.2' );
	wp_enqueue_script( 'sheetgrove-document', plugins_url( 'assets/document.js', __FILE__ ), array( 'wp-i18n' ), '1.0.2', true );
	wp_enqueue_script( 'sheetgrove-export', plugins_url( 'assets/export.js', __FILE__ ), array( 'sheetgrove-document' ), '1.0.2', true );
	wp_enqueue_script( 'sheetgrove', plugins_url( 'assets/catalog.js', __FILE__ ), array( 'sheetgrove-export' ), '1.0.2', true );
	wp_set_script_translations( 'sheetgrove-document', 'sheetgrove' );
	wp_set_script_translations( 'sheetgrove', 'sheetgrove' );
	wp_add_inline_script(
		'sheetgrove',
		'window.sheetgroveConfig = ' . wp_json_encode(
			array(
				'endpoint' => admin_url( 'admin-ajax.php' ),
				'assets'   => plugins_url( 'assets/', __FILE__ ),
				'nonce'    => wp_create_nonce( 'sheetgrove_products' ),
			),
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		) . ';',
		'before'
	);
}

function sheetgrove_page() {
	if ( ! current_user_can( 'manage_woocommerce' ) || ! class_exists( 'WooCommerce' ) ) {
		wp_die( esc_html__( 'You cannot access Sheetgrove.', 'sheetgrove' ), '', array( 'response' => 403 ) );
	}

	$categories = get_terms(
		array(
			'taxonomy'   => 'product_cat',
			'hide_empty' => true,
		)
	);
	if ( is_wp_error( $categories ) ) {
		$categories = array();
	}
	require __DIR__ . '/includes/builder.php';
}

require __DIR__ . '/includes/products.php';
