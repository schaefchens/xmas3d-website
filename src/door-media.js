const aspectRatios = { landscape: 16 / 9, portrait: 9 / 16, square: 1 };

export function mediaAspect(format) {
  return Object.hasOwn(aspectRatios, format) ? aspectRatios[format] : null;
}

export function rewardImage(content) {
  return content?.image || (content?.extraType?.startsWith('image/') ? content.extra : null);
}

export function destinationUrl(source) {
  if (!source) return null;
  try {
    const url = new URL(source);
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) return url.href;
  } catch {
    // Older or manually edited calendar records can contain invalid URLs.
  }
  return null;
}
