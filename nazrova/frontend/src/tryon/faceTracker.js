import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
// Face model (~3.6 MB) from Google. To host it yourself, put it in frontend/public/models/ and change MODEL_URL.
const WASM_PATH = "/mediapipe/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// One shared FaceLandmarker for the whole app (loading it is the slow part).
let landmarkerPromise = null;
let currentMode = "VIDEO";

async function create(delegate) {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export function loadFaceTracker() {
  if (!landmarkerPromise) {
    // GPU is much faster; some phones/browsers don't support it, so fall back to CPU.
    landmarkerPromise = create("GPU").catch((err) => {
      console.warn("GPU delegate failed, using CPU", err);
      return create("CPU");
    });
    landmarkerPromise.catch(() => (landmarkerPromise = null));
  }
  return landmarkerPromise;
}

async function setMode(lm, mode) {
  if (currentMode !== mode) {
    await lm.setOptions({ runningMode: mode });
    currentMode = mode;
  }
}

/** Landmarks for one video frame, or null when no face is visible. */
export async function detectVideo(video, timestampMs) {
  const lm = await loadFaceTracker();
  await setMode(lm, "VIDEO");
  const res = lm.detectForVideo(video, timestampMs);
  return res.faceLandmarks?.[0] ?? null;
}

/** Landmarks for a still image (uploaded or captured photo). */
export async function detectImage(image) {
  const lm = await loadFaceTracker();
  await setMode(lm, "IMAGE");
  const res = lm.detect(image);
  return res.faceLandmarks?.[0] ?? null;
}
