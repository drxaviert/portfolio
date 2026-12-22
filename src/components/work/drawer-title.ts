/**
 * The id of the one title every drawer page has. The shell names its dialog by
 * it and moves focus to it, "Top" returns to it.
 *
 * One id, not one per page type: the shell used to guess which from the route,
 * and a page that guessed differently (/about) opened with no accessible name
 * and focus left on the body, silently (pf-h2p.40). `PageHeader` carries it by
 * default. It stays unique because the shell unmounts a view before the next
 * one mounts, and the copy a swap leaves behind has its ids stripped.
 */
export const DRAWER_TITLE_ID = "wd-drawer-title";
