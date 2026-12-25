/**
 * Pages with the sign-up form on them. Its server actions post to the page's own
 * address, so a page missing from this list blocks every real visitor.
 * `*` matches anything.
 */
export const BOT_CHECK_PATHS = ["/", "/bins/*"];
