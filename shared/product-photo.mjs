export const placeholderPhoto = '/images/product-placeholder.svg'

/** Source transition for the future image-error handler, without browser globals.
 * Stop retrying if the bundled placeholder itself fails (leave alt text visible).
 * @param {string | undefined} failedSource
 * @returns {string | undefined}
 */
export function productPhotoAfterError(failedSource) {
  return failedSource === placeholderPhoto ? undefined : placeholderPhoto
}
