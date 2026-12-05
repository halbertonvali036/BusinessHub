/**
 * Turkish message catalogue.
 *
 * The catalogue is keyed by the exact English source string used in the UI.
 * Keeping the English text as the key makes the translation easy to audit: if a
 * developer changes a label and forgets to update its translation, the English
 * text is shown instead of a raw key such as `nav.settings`.
 *
 * Only user-interface copy belongs here. Business records (campaign names,
 * employee names, task titles, notes) are never translated: they are stored in
 * whatever language the person who created them used.
 */
export const TR_MESSAGES: Record<string, string> = {};

/**
 * Server-side validation messages are written in English by the resolver.
 * These keys let the Custom UI show the same message in Turkish without
 * changing the stored API contract or the audit log.
 */
export const TR_SERVER_MESSAGES: Record<string, string> = {};
