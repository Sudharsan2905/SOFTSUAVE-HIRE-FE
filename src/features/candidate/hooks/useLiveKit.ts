import { useCallback, useEffect, useRef, useState, RefObject } from "react";
import {
  LocalVideoTrack,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
} from "livekit-client";
import api from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";
import { CONFIG } from "@/constants/config";

// ─── Candidate publisher ──────────────────────────────────────────────────────

interface PublisherOptions {
  submissionId: string | null;
  enabled: boolean;
  screenStreamRef?: RefObject<MediaStream | null>;
}

interface PublisherState {
  isPublishing: boolean;
  startPublishing: () => Promise<void>;
  stopPublishing: () => void;
}

// Screen share is capped: text stays readable at 720p and 5 fps, at ~1/4 of the 1080p default bitrate.
const SCREEN_MAX_WIDTH = 1280;
const SCREEN_MAX_HEIGHT = 720;
const SCREEN_MAX_FPS = 5;
const SCREEN_MAX_BITRATE = 600_000;

const PUBLISH_RETRY_BASE_MS = 1_000;
const PUBLISH_RETRY_MAX_MS = 30_000;

/** Exponential back-off with jitter so 1000 candidates never retry in lock-step. */
export function publishBackoffMs(attempt: number): number {
  const ceiling = Math.min(PUBLISH_RETRY_BASE_MS * 2 ** attempt, PUBLISH_RETRY_MAX_MS);
  return Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
}

export function useLiveKitPublisher({
  submissionId,
  enabled,
  screenStreamRef,
}: PublisherOptions): PublisherState {
  const roomRef = useRef<Room | null>(null);
  const publishedTracksRef = useRef<LocalVideoTrack[]>([]);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(0);
  const wantedRef = useRef(false); // true between startPublishing() and stopPublishing()
  const connectingRef = useRef(false);
  const screenEndedCleanupRef = useRef<(() => void) | null>(null);
  const connectRef = useRef<() => Promise<void>>(async () => undefined);
  const [isPublishing, setIsPublishing] = useState(false);

  /** Stop only the publisher's CLONES; the shared raw tracks (MediaPipe, recorder,
   * screenshots) keep running. */
  const teardownRoom = useCallback(() => {
    publishedTracksRef.current.forEach((t) => t.stop());
    publishedTracksRef.current = [];
    screenEndedCleanupRef.current?.();
    screenEndedCleanupRef.current = null;
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      room.removeAllListeners();
      void room.disconnect();
    }
  }, []);

  // submissionId intentionally excluded — it is only used for logging, not logic.
  const stopPublishing = useCallback(() => {
    wantedRef.current = false;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    teardownRoom();
    setIsPublishing(false);
  }, [teardownRoom]);

  const scheduleRetry = useCallback(() => {
    if (!wantedRef.current || retryTimerRef.current) return;
    const delay = publishBackoffMs(attemptRef.current);
    attemptRef.current += 1;
    console.warn(`[LiveKit] Retrying publish in ${delay}ms (attempt ${attemptRef.current})`);
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      void connectRef.current();
    }, delay);
  }, []);

  /** Publish a capped clone of the screen track. Camera and mic are NOT sent to LiveKit:
   * nobody views them and they are recorded locally for evidence clips. */
  const publishScreen = useCallback(
    async (room: Room, raw: MediaStreamTrack | undefined, name: string) => {
      if (!raw) return;
      // Clone: stopping/unpublishing the clone never touches the shared original.
      const clone = raw.clone();
      try {
        await clone.applyConstraints({
          width: { max: SCREEN_MAX_WIDTH },
          height: { max: SCREEN_MAX_HEIGHT },
          frameRate: { max: SCREEN_MAX_FPS },
        });
      } catch {
        /* constraints unsupported — the encoding caps below still apply */
      }
      const track = new LocalVideoTrack(clone);
      publishedTracksRef.current.push(track);
      await room.localParticipant.publishTrack(track, {
        name,
        source: Track.Source.ScreenShare,
        simulcast: false,
        videoEncoding: { maxBitrate: SCREEN_MAX_BITRATE, maxFramerate: SCREEN_MAX_FPS },
      });
      console.warn(`[LiveKit] Published screen track: ${name}`);
    },
    []
  );

  const connectAndPublish = useCallback(async () => {
    if (!enabled || !submissionId || !wantedRef.current || connectingRef.current) return;
    connectingRef.current = true;
    teardownRoom();
    console.warn(`[LiveKit] Connecting: submission=${submissionId}`);
    try {
      const { data } = await api.post(
        API_ENDPOINTS.CANDIDATE.SUBMISSION_LIVEKIT_TOKEN(submissionId)
      );
      const { token } = data.data as { token: string };

      const room = new Room({ dynacast: true });
      roomRef.current = room;
      room.on(RoomEvent.Disconnected, () => {
        if (roomRef.current !== room || !wantedRef.current) return;
        console.warn("[LiveKit] Publisher disconnected — scheduling re-publish");
        setIsPublishing(false);
        teardownRoom();
        scheduleRetry();
      });
      await room.connect(CONFIG.LIVEKIT_URL, token);

      const screenRaw = screenStreamRef?.current?.getVideoTracks()[0];
      await publishScreen(room, screenRaw, `screen-${submissionId}`);
      if (screenRaw) {
        // The user ending the share is a real stop: nothing left to publish.
        const onEnded = () => stopPublishing();
        screenRaw.addEventListener("ended", onEnded);
        screenEndedCleanupRef.current = () => screenRaw.removeEventListener("ended", onEnded);
      }
      attemptRef.current = 0;
      setIsPublishing(true);
    } catch (err) {
      console.error(`[LiveKit] Publish failed: submission=${submissionId}`, err);
      teardownRoom();
      setIsPublishing(false);
      scheduleRetry();
    } finally {
      connectingRef.current = false;
    }
  }, [
    enabled,
    submissionId,
    teardownRoom,
    scheduleRetry,
    publishScreen,
    stopPublishing,
    screenStreamRef,
  ]);

  useEffect(() => {
    connectRef.current = connectAndPublish;
  }, [connectAndPublish]);

  const startPublishing = useCallback(async () => {
    if (!enabled || !submissionId || isPublishing || wantedRef.current) return;
    wantedRef.current = true;
    attemptRef.current = 0;
    await connectAndPublish();
  }, [enabled, submissionId, isPublishing, connectAndPublish]);

  useEffect(() => {
    return () => stopPublishing();
  }, [stopPublishing]);

  return { isPublishing, startPublishing, stopPublishing };
}

// ─── Admin viewer ─────────────────────────────────────────────────────────────

interface ViewerOptions {
  targetSubmissionId: string | null;
}

interface ViewerState {
  screenTrack: RemoteTrack | null;
  isConnected: boolean;
  connectionError: string | null;
}

/**
 * Each candidate publishes into their own room, so the viewer joins exactly one room and
 * subscribes to that candidate's screen track.
 */
function subscribeToScreen(room: Room): void {
  for (const participant of room.remoteParticipants.values()) {
    for (const pub of participant.trackPublications.values()) {
      if (pub.source === Track.Source.ScreenShare && !pub.isSubscribed) pub.setSubscribed(true);
    }
  }
}

export function useLiveKitViewer({ targetSubmissionId }: ViewerOptions): ViewerState {
  const [screenTrack, setScreenTrack] = useState<RemoteTrack | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // One room per candidate: reconnect whenever the selected candidate changes.
  useEffect(() => {
    if (!targetSubmissionId) return;

    let active = true;
    setConnectionError(null);

    // adaptiveStream sizes the stream to the video element; dynacast lets the server pause
    // publishers nobody is watching.
    const room = new Room({ adaptiveStream: true, dynacast: true });

    room.on(RoomEvent.Connected, () => {
      if (!active) return;
      setIsConnected(true);
      subscribeToScreen(room);
    });

    room.on(RoomEvent.Disconnected, () => {
      setIsConnected(false);
      setScreenTrack(null);
    });

    // Candidate may publish after the admin has joined.
    room.on(RoomEvent.TrackPublished, (pub: RemoteTrackPublication) => {
      if (active && pub.source === Track.Source.ScreenShare) pub.setSubscribed(true);
    });

    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, _pub: RemoteTrackPublication, _participant: RemoteParticipant) => {
        if (active && track.source === Track.Source.ScreenShare) setScreenTrack(track);
      }
    );

    room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      setScreenTrack((prev) => (prev === track ? null : prev));
    });

    api
      .post(API_ENDPOINTS.LIVE_MONITORING.LIVEKIT_TOKEN, { submission_id: targetSubmissionId })
      .then(({ data }) => {
        if (!active) return;
        // autoSubscribe: false — subscribe to the screen track only, never camera/mic.
        return room.connect(CONFIG.LIVEKIT_URL, data.data.token as string, {
          autoSubscribe: false,
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err) || "Unknown connection error";
        console.error("[LiveKit] Viewer: connection failed:", err);
        setConnectionError(msg);
      });

    return () => {
      active = false;
      room.removeAllListeners();
      void room.disconnect();
      setScreenTrack(null);
      setIsConnected(false);
      setConnectionError(null);
    };
  }, [targetSubmissionId]);

  return { screenTrack, isConnected, connectionError };
}
