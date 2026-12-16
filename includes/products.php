<?php
/**
 * Read-only product lookup for the builder.
 *
 * @package Sheetgrove
 */

defined( 'ABSPATH' ) || exit;

function sheetgrove_text( $value ) {
	$text = html_entity_decode( wp_strip_all_tags( $value ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	return trim( preg_replace( '/\s+/u', ' ', $text ) ?? '' );
}

function sheetgrove_same_origin( $url ) {
	$image = wp_parse_url( $url );
	$admin = wp_parse_url( admin_url() );
	if (
		empty( $image['host'] ) ||
		empty( $admin['host'] ) ||
		strtolower( $image['host'] ) !== strtolower( $admin['host'] ) ||
		( $image['scheme'] ?? '' ) !== ( $admin['scheme'] ?? '' ) ||
		( $image['port'] ?? null ) !== ( $admin['port'] ?? null ) ||
		isset( $image['user'] ) ||
		isset( $image['pass'] )
	) {
		return '';
	}
	return esc_url_raw( $url, array( 'https', 'http' ) );
}

function sheetgrove_image( $attachment_id ) {
	if ( ! $attachment_id ) {
		return '';
	}
	$url = wp_get_attachment_image_url( $attachment_id, 'medium_large' );
	if ( $url ) {
		$local_url = sheetgrove_same_origin( $url );
		if ( $local_url ) {
			return $local_url;
		}
	}

	// An offload/CDN filter may change the attachment URL while retaining a local copy.
	$uploads  = wp_get_upload_dir();
	$base_dir = $uploads['basedir'] ?? '';
	$base_url = $uploads['baseurl'] ?? '';
	if ( ! empty( $uploads['error'] ) || ! is_string( $base_dir ) || '' === $base_dir || ! is_string( $base_url ) ) {
		return '';
	}
	$base_url = sheetgrove_same_origin( $base_url );
	if ( ! $base_url || null !== wp_parse_url( $base_url, PHP_URL_QUERY ) || null !== wp_parse_url( $base_url, PHP_URL_FRAGMENT ) ) {
		return '';
	}

	$root = realpath( $base_dir );
	$file = get_attached_file( $attachment_id, true );
	$path = $file ? realpath( $file ) : false;
	if ( ! $root || ! is_dir( $root ) || ! $path || ! is_file( $path ) || ! is_readable( $path ) ) {
		return '';
	}

	// Compare canonical paths with the native separator before mapping to a URL.
	$prefix = rtrim( $root, DIRECTORY_SEPARATOR ) . DIRECTORY_SEPARATOR;
	if ( 0 !== strpos( $path, $prefix ) ) {
		return '';
	}

	$local = $path;
	$data  = wp_get_attachment_metadata( $attachment_id, true );
	$size  = $data['sizes']['medium_large']['file'] ?? '';
	if ( is_string( $size ) && '' !== $size && wp_basename( $size ) === $size && false === strpos( $size, '\\' ) ) {
		$thumbnail = realpath( dirname( $path ) . DIRECTORY_SEPARATOR . $size );
		if ( $thumbnail && 0 === strpos( $thumbnail, $prefix ) && is_file( $thumbnail ) && is_readable( $thumbnail ) ) {
			$local = $thumbnail;
		}
	}

	$relative = implode( '/', array_map( 'rawurlencode', explode( DIRECTORY_SEPARATOR, substr( $local, strlen( $prefix ) ) ) ) );
	return sheetgrove_same_origin( trailingslashit( $base_url ) . $relative );
}

function sheetgrove_price( $product ) {
	$price = $product->get_price_html();
	// WooCommerce supplies additional spoken sale text. Retain the visible amount and sale styling.
	$price = preg_replace( '~<span\b[^>]*class=["\x27]screen-reader-text["\x27][^>]*>.*?</span>~is', '', $price ) ?? '';
	return wp_kses(
		$price,
		array(
			'del'   => array(),
			'ins'   => array(),
			'bdi'   => array(),
			'span'  => array(),
			'small' => array(),
		)
	);
}

function sheetgrove_products() {
	if ( ! current_user_can( 'manage_woocommerce' ) || ! function_exists( 'wc_get_product' ) ) {
		wp_send_json_error( array( 'message' => __( 'You cannot access catalog products.', 'sheetgrove' ) ), 403 );
	}
	check_ajax_referer( 'sheetgrove_products', 'nonce' );

	$search   = isset( $_POST['search'] ) && is_string( $_POST['search'] ) ? sanitize_text_field( wp_unslash( $_POST['search'] ) ) : '';
	$category = isset( $_POST['category'] ) && is_scalar( $_POST['category'] ) ? absint( $_POST['category'] ) : 0;
	$page     = isset( $_POST['page'] ) && is_scalar( $_POST['page'] ) ? max( 1, absint( $_POST['page'] ) ) : 1;
	$terms    = array(
		array(
			'taxonomy' => 'product_visibility',
			'field'    => 'slug',
			'terms'    => array( 'exclude-from-catalog' ),
			'operator' => 'NOT IN',
		),
	);
	if ( $category ) {
		$terms[] = array(
			'taxonomy' => 'product_cat',
			'field'    => 'term_id',
			'terms'    => array( $category ),
		);
	}

	$query = new WP_Query(
		array(
			'post_type'           => 'product',
			'post_status'         => 'publish',
			'has_password'        => false,
			'posts_per_page'      => 24,
			'paged'               => $page,
			'orderby'             => array(
			'title' => 'ASC',
			'ID'    => 'ASC',
			),
			's'                   => $search,
			'search_columns'      => array( 'post_title' ),
			'tax_query'           => $terms, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- Filter the published assortment by category and visibility.
			'ignore_sticky_posts' => true,
		)
	);

	$products = array();
	foreach ( $query->posts as $post ) {
		$product = wc_get_product( $post->ID );
		if ( ! $product ) {
			continue;
		}

		$short_description = $product->get_short_description();
		$description       = $short_description ? $short_description : $product->get_description();
		$image_id          = $product->get_image_id();
		$image             = sheetgrove_image( $image_id );
		$products[]        = array(
			'id'               => $product->get_id(),
			'name'             => sheetgrove_text( $product->get_name() ),
			'sku'              => sheetgrove_text( $product->get_sku() ),
			'price'            => sheetgrove_price( $product ),
			'description'      => wp_html_excerpt( sheetgrove_text( strip_shortcodes( $description ) ), 360, '…' ),
			'image'            => $image,
			'imageUnavailable' => (bool) $image_id && '' === $image,
		);
	}

	wp_send_json_success(
		array(
			'products' => $products,
			'pages'    => (int) $query->max_num_pages,
			'total'    => (int) $query->found_posts,
		)
	);
}
add_action( 'wp_ajax_sheetgrove_products', 'sheetgrove_products' );
