import type { LibraryResourceKind } from '../types';

export type MediaPlayerMode = 'native_video' | 'iframe_video' | 'pdf_reader' | 'iframe_book';

export interface NormalizedMediaResolution {
  mediaUrl: string;
  embedUrl: string;
  playerMode: MediaPlayerMode;
  sourceLabel: string;
  isPlaylist: boolean;
}

export function convertMediaUrlToEmbed(
  rawUrl: string,
  kind: LibraryResourceKind
): NormalizedMediaResolution {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) {
    return {
      mediaUrl: '',
      embedUrl: '',
      playerMode: kind === 'book' ? 'pdf_reader' : 'native_video',
      sourceLabel: 'Direct Source',
      isPlaylist: false,
    };
  }

  // Local uploaded streams and documents
  if (cleanUrl.startsWith('/api/streams/')) {
    return {
      mediaUrl: cleanUrl,
      embedUrl: cleanUrl,
      playerMode: 'native_video',
      sourceLabel: 'Uploaded MP4 Lecture Stream',
      isPlaylist: false,
    };
  }

  if (cleanUrl.startsWith('/api/docs/')) {
    return {
      mediaUrl: cleanUrl,
      embedUrl: cleanUrl,
      playerMode: 'pdf_reader',
      sourceLabel: 'Uploaded Academy PDF Book',
      isPlaylist: false,
    };
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    parsed = null;
  }

  if (parsed) {
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname;

    // 1. YouTube Playlists, Watch Links, Shorts, Live, and youtu.be
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const listId = parsed.searchParams.get('list')?.trim() || '';
      const vId = parsed.searchParams.get('v')?.trim() || '';

      if (pathname.startsWith('/playlist') && listId) {
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0&modestbranding=1`,
          playerMode: 'iframe_video',
          sourceLabel: 'YouTube Playlist (In-App Theater)',
          isPlaylist: true,
        };
      }

      if (vId) {
        const listQuery = listId ? `&list=${encodeURIComponent(listId)}` : '';
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vId)}?rel=0&modestbranding=1${listQuery}`,
          playerMode: 'iframe_video',
          sourceLabel: listId ? 'YouTube Playlist Series' : 'YouTube Lecture Player',
          isPlaylist: Boolean(listId),
        };
      }

      const pathMatch = pathname.match(/^\/(embed|shorts|live)\/([a-zA-Z0-9_-]+)/);
      if (pathMatch) {
        const vid = pathMatch[2];
        if (vid === 'videoseries' && listId) {
          return {
            mediaUrl: cleanUrl,
            embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0&modestbranding=1`,
            playerMode: 'iframe_video',
            sourceLabel: 'YouTube Playlist (In-App Theater)',
            isPlaylist: true,
          };
        }
        const listQuery = listId ? `&list=${encodeURIComponent(listId)}` : '';
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0&modestbranding=1${listQuery}`,
          playerMode: 'iframe_video',
          sourceLabel: listId ? 'YouTube Playlist Series' : 'YouTube Lecture Player',
          isPlaylist: Boolean(listId),
        };
      }
    }

    if (host === 'youtu.be') {
      const vid = pathname.replace(/^\/+/, '').split('/')[0];
      const listId = parsed.searchParams.get('list')?.trim() || '';
      if (vid) {
        const listQuery = listId ? `&list=${encodeURIComponent(listId)}` : '';
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0&modestbranding=1${listQuery}`,
          playerMode: 'iframe_video',
          sourceLabel: listId ? 'YouTube Playlist Series' : 'YouTube Lecture Player',
          isPlaylist: Boolean(listId),
        };
      }
    }

    // 2. Vimeo Links
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const vimeoMatch = pathname.match(/(?:\/video)?\/(\d+)/);
      if (vimeoMatch) {
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
          playerMode: 'iframe_video',
          sourceLabel: 'Vimeo Lecture Stream',
          isPlaylist: false,
        };
      }
    }

    // 3. Google Drive Links (Videos or PDFs/Books)
    if (host === 'drive.google.com') {
      const fileMatch = pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idParam = parsed.searchParams.get('id')?.trim();
      const driveId = fileMatch?.[1] || idParam;
      if (driveId) {
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
          playerMode: kind === 'book' ? 'iframe_book' : 'iframe_video',
          sourceLabel: kind === 'book' ? 'Google Drive Book Reader' : 'Google Drive Lecture Player',
          isPlaylist: false,
        };
      }
    }

    // 4. Internet Archive Texts & Audio/Video
    if (host === 'archive.org') {
      const detailsMatch = pathname.match(/^\/(?:details|embed)\/([^/?#]+)/);
      if (detailsMatch) {
        return {
          mediaUrl: cleanUrl,
          embedUrl: `https://archive.org/embed/${encodeURIComponent(detailsMatch[1])}`,
          playerMode: kind === 'book' ? 'iframe_book' : 'iframe_video',
          sourceLabel: kind === 'book' ? 'Internet Archive Book Reader' : 'Archive Media Stream',
          isPlaylist: false,
        };
      }
    }

    // 5. Direct MP4/WebM URLs (including Firebase Storage download URLs)
    const lowerPath = pathname.toLowerCase();
    const decodedFull = decodeURIComponent(cleanUrl).toLowerCase();
    if (
      lowerPath.endsWith('.mp4') ||
      lowerPath.endsWith('.webm') ||
      lowerPath.endsWith('.m4v') ||
      decodedFull.includes('.mp4?') ||
      decodedFull.includes('/recordings/')
    ) {
      return {
        mediaUrl: cleanUrl,
        embedUrl: cleanUrl,
        playerMode: 'native_video',
        sourceLabel: 'Direct MP4 Stream',
        isPlaylist: false,
      };
    }

    // 6. Direct PDF URLs (including Firebase Storage PDF URLs)
    if (
      lowerPath.endsWith('.pdf') ||
      decodedFull.includes('.pdf?') ||
      decodedFull.includes('/books/')
    ) {
      return {
        mediaUrl: cleanUrl,
        embedUrl: cleanUrl,
        playerMode: 'pdf_reader',
        sourceLabel: 'Direct PDF Book Reader',
        isPlaylist: false,
      };
    }
  }

  return {
    mediaUrl: cleanUrl,
    embedUrl: cleanUrl,
    playerMode: kind === 'book' ? 'iframe_book' : 'iframe_video',
    sourceLabel: kind === 'book' ? 'In-Website Book Viewer' : 'Embedded Media Stream',
    isPlaylist: kind === 'playlist',
  };
}
