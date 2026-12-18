interface YouTubePlaylistItem {
  snippet?: {
    title?: string;
    resourceId?: {
      videoId?: string;
    };
  };
  contentDetails?: {
    videoId?: string;
  };
}

interface YouTubeVideoItem {
  id?: string;
  contentDetails?: {
    duration?: string;
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { playlistUrl?: unknown };
    if (
      typeof body.playlistUrl !== "string" ||
      body.playlistUrl.trim().length === 0
    ) {
      return Response.json({ error: "Missing playlist URL." }, { status: 400 });
    }

    const playlistId = extractPlaylistId(body.playlistUrl);
    if (!playlistId) {
      return Response.json(
        { error: "Could not find a YouTube playlist ID in that URL." },
        { status: 400 }
      );
    }

    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return Response.json(
        {
          error:
            "Playlist import needs a YouTube Data API key. Add YOUTUBE_API_KEY to .env.local, then restart the dev server.",
        },
        { status: 503 }
      );
    }

    const playlistTitle = await fetchPlaylistTitle(playlistId, apiKey);
    const playlistItems = await fetchPlaylistItems(playlistId, apiKey);
    const videoIds = playlistItems
      .map((item) => item.contentDetails?.videoId || item.snippet?.resourceId?.videoId)
      .filter((id): id is string => Boolean(id));
    const durations = await fetchVideoDurations(videoIds, apiKey);

    const videos = playlistItems
      .map((item) => {
        const videoId =
          item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
        if (!videoId) return null;
        const durationSeconds = durations.get(videoId) || 0;

        return {
          videoId,
          title: item.snippet?.title || "Untitled video",
          duration: formatDuration(durationSeconds),
          durationSeconds,
        };
      })
      .filter((video): video is NonNullable<typeof video> => Boolean(video));

    return Response.json({
      playlistId,
      playlistTitle: playlistTitle || "Imported playlist",
      videos,
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected YouTube import error.",
      },
      { status: 500 }
    );
  }
}

function extractPlaylistId(input: string): string | null {
  try {
    const url = new URL(input);
    const list = url.searchParams.get("list");
    if (list) return list;
  } catch {
    const match = input.match(/[?&]list=([^&]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }

  const fallback = input.match(/[?&]list=([^&]+)/);
  return fallback?.[1] ? decodeURIComponent(fallback[1]) : null;
}

async function fetchPlaylistTitle(playlistId: string, apiKey: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/playlists");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("id", playlistId);
  url.searchParams.set("key", apiKey);

  const response = await fetch(url);
  if (!response.ok) return "";

  const data = (await response.json()) as {
    items?: { snippet?: { title?: string } }[];
  };
  return data.items?.[0]?.snippet?.title || "";
}

async function fetchPlaylistItems(playlistId: string, apiKey: string) {
  const items: YouTubePlaylistItem[] = [];
  let pageToken = "";

  do {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("playlistId", playlistId);
    url.searchParams.set("maxResults", "50");
    url.searchParams.set("key", apiKey);
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(await response.text());
    }

    const data = (await response.json()) as {
      items?: YouTubePlaylistItem[];
      nextPageToken?: string;
    };
    items.push(...(data.items || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return items;
}

async function fetchVideoDurations(videoIds: string[], apiKey: string) {
  const durations = new Map<string, number>();

  for (let index = 0; index < videoIds.length; index += 50) {
    const chunk = videoIds.slice(index, index + 50);
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "contentDetails");
    url.searchParams.set("id", chunk.join(","));
    url.searchParams.set("key", apiKey);

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(await response.text());
    }

    const data = (await response.json()) as { items?: YouTubeVideoItem[] };
    (data.items || []).forEach((item) => {
      if (item.id && item.contentDetails?.duration) {
        durations.set(item.id, parseIsoDuration(item.contentDetails.duration));
      }
    });
  }

  return durations;
}

function parseIsoDuration(duration: string) {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function formatDuration(seconds: number) {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}
