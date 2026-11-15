/**
 * The offscreen recorder: records the simulator's tab, cropped to one rectangle, when the
 * simulator's own page can't take the tab. It has no page of its own to show, so it only works
 * for the worker's messages. See src/shared/offscreen.ts for the protocol.
 */
import { pickFormat, type VideoFormat } from "@/simulator/recording/recorder";
import { chunkBase64, type OffscreenOut, type OffscreenStart } from "@/shared/offscreen";

type Session = {
  start: OffscreenStart;
  stream: MediaStream;
  video: HTMLVideoElement;
  canvasTracks: MediaStreamTrack[];
  drawTimer: ReturnType<typeof setInterval>;
  audio: AudioContext | null;
  recording: MediaStream | null;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  format: VideoFormat;
  startedAt: number;
  durationMs: number;
};

const sessions = new Map<string, Session>();

function send(message: OffscreenOut): void {
  void chrome.runtime.sendMessage(message).catch(() => undefined);
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

function waitForFrame(video: HTMLVideoElement): Promise<void> {
  if (video.videoWidth > 0) return Promise.resolve();
  return new Promise((resolve) => {
    video.onloadedmetadata = () => resolve();
  });
}

async function prepare(start: OffscreenStart): Promise<void> {
  const format = pickFormat((type) => MediaRecorder.isTypeSupported(type));
  if (!format) throw new Error("This browser can't record video.");

  const source = { chromeMediaSource: "tab", chromeMediaSourceId: start.streamId };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: source },
      video: { mandatory: source },
    } as unknown as MediaStreamConstraints);
  } catch {
    // A tab with no sound has no audio to take; the video alone is still the tab.
    stream = await navigator.mediaDevices.getUserMedia({
      video: { mandatory: source },
    } as unknown as MediaStreamConstraints);
  }

  const video = document.createElement("video");
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  await waitForFrame(video);

  // The tab's own pixels, per CSS pixel of the viewport.
  const scale = video.videoWidth / start.viewport.width;
  const { rect, dpr } = start;
  const canvas = document.createElement("canvas");
  canvas.width = even(rect.width * dpr);
  canvas.height = even(rect.height * dpr);
  const context = canvas.getContext("2d", { alpha: false })!;
  // A timer, not requestAnimationFrame: a hidden extension page may never get a frame.
  const drawTimer = setInterval(() => {
    context.drawImage(
      video,
      rect.x * scale,
      rect.y * scale,
      rect.width * scale,
      rect.height * scale,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, 1000 / start.fps);
  const canvasStream = canvas.captureStream(start.fps);

  // Chrome silences a captured tab's sound, so it is played on as well as recorded.
  let audio: AudioContext | null = null;
  let recording: MediaStream | null = null;
  const sound = stream.getAudioTracks();
  if (sound.length > 0) {
    audio = new AudioContext();
    const input = audio.createMediaStreamSource(new MediaStream(sound));
    const out = audio.createMediaStreamDestination();
    input.connect(out);
    input.connect(audio.destination);
    recording = new MediaStream([...canvasStream.getVideoTracks(), ...out.stream.getAudioTracks()]);
  }

  sessions.set(start.id, {
    start,
    stream,
    video,
    canvasTracks: canvasStream.getVideoTracks(),
    drawTimer,
    audio,
    recording,
    recorder: null,
    chunks: [],
    format,
    startedAt: 0,
    durationMs: 0,
  });
}

function go(id: string): void {
  const session = sessions.get(id);
  if (!session) return;
  const recording = session.recording ?? new MediaStream(session.canvasTracks);
  session.recorder = new MediaRecorder(recording, {
    mimeType: session.format.mimeType,
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 128_000,
  });
  session.recorder.ondataavailable = (event) => {
    if (event.data.size > 0) session.chunks.push(event.data);
  };
  session.recorder.start(1000);
  session.startedAt = performance.now();
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // The MIME type can hold commas (`codecs=vp9,opus`), so cut after the `;base64,` marker.
    reader.onload = () => {
      const text = String(reader.result);
      resolve(text.slice(text.indexOf(";base64,") + ";base64,".length));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function cleanup(id: string, session: Session): void {
  clearInterval(session.drawTimer);
  session.stream.getTracks().forEach((track) => track.stop());
  session.canvasTracks.forEach((track) => track.stop());
  session.video.srcObject = null;
  void session.audio?.close();
  sessions.delete(id);
}

async function finish(id: string): Promise<void> {
  const session = sessions.get(id);
  if (!session) return;
  const { format } = session;
  const deliver = async () => {
    const blob = new Blob(session.chunks, { type: format.mimeType });
    const chunks = blob.size > 0 ? chunkBase64(await toBase64(blob)) : [];
    for (const [index, data] of chunks.entries()) {
      send({ __offscreenOut: "chunk", id, index, data });
    }
    send({
      __offscreenOut: "done",
      id,
      mimeType: format.mimeType,
      durationMs: session.durationMs,
      chunks: chunks.length,
    });
    cleanup(id, session);
  };
  if (!session.recorder || session.recorder.state === "inactive") {
    await deliver();
    return;
  }
  session.recorder.onstop = () => {
    session.durationMs = performance.now() - session.startedAt;
    void deliver();
  };
  session.recorder.stop();
}

chrome.runtime.onMessage.addListener((message: unknown) => {
  const m = message as { __offscreen?: unknown; id?: unknown } | null;
  if (!m || typeof m.__offscreen !== "string" || typeof m.id !== "string") return false;
  const id = m.id;
  if (m.__offscreen === "start") {
    prepare(message as OffscreenStart)
      .then(() => send({ __offscreenOut: "ready", id }))
      .catch((error: unknown) =>
        send({
          __offscreenOut: "error",
          id,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
  } else if (m.__offscreen === "go") {
    go(id);
  } else if (m.__offscreen === "stop") {
    void finish(id);
  }
  return false;
});
