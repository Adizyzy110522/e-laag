// In a narrow tile Android may split a long hyphenated word mid-word ("Air-condition / ed").
// An invisible zero-width space after each hyphen marks a proper place to wrap, so it reads
// "Air- / conditioned" instead. Only for display; the stored label is unchanged.
export const breakAfterHyphens = (label: string) => label.replace(/-/g, "-​");
