// Privacy-friendly video embeds (YouTube no-cookie, Vimeo do-not-track, own MP4 / WebM uploads): story videos
// (components/stories/VideoStories) and the site explainer videos (components/site/SiteVideo). Pure.
export type Embed = { kind: 'iframe'; src: string; provider: 'YouTube' | 'Vimeo'; thumb: string | null } | { kind: 'file'; src: string };

/** Privacy-friendly player of a story video: YouTube (no-cookie) / Vimeo (do-not-track) or an uploaded MP4 / WebM. */
export const storyEmbed = (url: string | null | undefined): Embed | null => {
  if (!url) return null;
  if (/^\/uploads\/[\w.-]+\.(mp4|webm)$/i.test(url)) return { kind: 'file', src: url };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] || null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] ?? null;
  if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1`, provider: 'YouTube', thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vid = u.pathname.match(/(\d{6,12})/)?.[1];
    if (vid) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vid}?dnt=1&autoplay=1`, provider: 'Vimeo', thumb: null };
  }
  return null;
};
