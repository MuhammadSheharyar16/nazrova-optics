// Camera / photo canvas with the selected frame fitted to the face by AI (MediaPipe).
import { useCallback, useEffect, useRef, useState } from "react";
import { drawFrame2D, drawTemple2D, hingeY, photoTune, preparePhotoFrame, tintedLens, TINTS } from "@nazrova/shared";
import { detectImage, detectVideo, loadFaceTracker } from "./faceTracker.js";
import { computePose, PoseSmoother, FaceShapeEstimator, classifyFace, faceRatios } from "./fit.js";
import { CameraIcon, UploadIcon } from "../components/Icons.jsx";

const MAX_PHOTO_SIDE = 1280;

/**
 * settings: { model, photos, color, tint (lens id from TINTS), size (0.8-1.25), lift (-0.12..0.12) }
 *   when photos.front exists, the real front photo cut-out is drawn instead of the drawn frame
 * onFaceShape(id) is called with "oval" | "round" | ... when the AI has a guess.
 */
export default function TryOnStage({ settings, onFaceShape, onSnapshot }) {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const busyRef = useRef(false);
  const settingsRef = useRef(settings);
  const smoother = useRef(new PoseSmoother());
  const shapeEst = useRef(new FaceShapeEstimator());
  const photoRef = useRef(null);
  const lastShapeAt = useRef(0);
  const photoFrame = useRef(null); // { url, front }: prepared photo cut-out for the current product
  const [photoTick, setPhotoTick] = useState(0);

  const [mode, setMode] = useState("idle"); // idle | loading | live | photo
  const [modelReady, setModelReady] = useState(false);
  const [faceFound, setFaceFound] = useState(true);
  const [error, setError] = useState("");
  settingsRef.current = settings;

  const frontUrl = settings?.photos?.front;
  useEffect(() => {
    let live = true;
    photoFrame.current = null;
    if (frontUrl) {
      preparePhotoFrame({ front: frontUrl })
        .then((p) => { if (live) { photoFrame.current = { url: frontUrl, front: p.front }; setPhotoTick((n) => n + 1); } })
        .catch((e) => console.warn("Photo frame failed, using the drawn frame", e));
    }
    return () => { live = false; };
  }, [frontUrl]);

  useEffect(() => {
    loadFaceTracker()
      .then(() => setModelReady(true))
      .catch((e) => setError("The face AI could not load. Check your internet and refresh. (" + e.message + ")"));
    return () => stopCamera();
  }, []);

  const drawScene = useCallback((source, lm, mirror, smooth) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(source, 0, 0, W, H);
    ctx.restore();
    if (!lm) return;

    const raw = computePose(lm, W, H, mirror);
    const pose = smooth ? smoother.current.push(raw) : raw;
    const { model, color, tint, size, lift, photos, frameMm } = settingsRef.current;
    const photo = photoFrame.current?.url === photos?.front ? photoFrame.current.front : null;
    const tu = photoTune(photos?.tune); // per-product try-on size / height set in the admin
    // real size: an adult face is about 140 mm wide at the temples, so a 130 mm frame is drawn 130/140 of it
    const mm = Number(frameMm) > 80 && Number(frameMm) < 180 ? Number(frameMm) / 140 : 1;
    const FW = pose.width * size * tu.tryonScale * mm;
    const yOff = (lift + tu.tryonLift) * FW;
    const { X, Y, Z } = pose;
    const proj = (u, v, w = 0) => ({ x: pose.x + X.x * u + Y.x * v + Z.x * w, y: pose.y + X.y * u + Y.y * v + Z.y * w });

    // temple arm on the side nearer the camera, from the hinge back to the top of the ear
    const turn = Math.abs(pose.yaw);
    if (turn > 0.08) {
      const s = pose.nearSide === "a" ? -1 : 1;
      const hy = photo ? (photo.hinge - photo.eyeLine) * (FW / Math.max(0.3, (photo.hingeR ?? 1) - (photo.hingeL ?? 0))) * photo.aspect : hingeY(model, FW);
      const from = proj((s * FW) / 2, hy + yOff);
      const to = proj(s * pose.width * 0.48, -pose.width * 0.045, s < 0 ? pose.earDepthA : pose.earDepthB);
      drawTemple2D(ctx, from, to, model, color, FW, Math.min(1, (turn - 0.08) / 0.1));
    }

    ctx.save();
    ctx.setTransform(X.x, X.y, Y.x, Y.y, pose.x, pose.y);
    ctx.translate(0, yOff);
    if (photo) {
      // real photo: the photo's eye line sits on the face's eye line
      // the photo can be wider than the frame (arm tips): scale so the hinges, not the photo edges, span FW
      const between = Math.max(0.3, (photo.hingeR ?? 1) - (photo.hingeL ?? 0));
      const PW = FW / between;
      const left = -((photo.hingeL ?? 0) + between / 2) * PW;
      const PH = PW * photo.aspect;
      const top = -photo.eyeLine * PH;
      ctx.shadowColor = "rgba(0,0,0,0.28)";
      ctx.shadowBlur = FW * 0.025;
      ctx.shadowOffsetY = FW * 0.012;
      const lens = tintedLens(photo, (TINTS[tint ?? model.tint] ?? TINTS.clear).fill);
      if (lens) ctx.drawImage(lens, left, top, PW, PH);
      ctx.drawImage(photo.canvas, left, top, PW, PH);
    } else {
      drawFrame2D(ctx, model, color, FW, { tint });
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    if (mode === "photo" && photoRef.current) {
      const p = photoRef.current;
      drawScene(p.img, p.lm, p.mirror, false);
    }
  }, [settings, mode, drawScene, photoTick]);

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function startCamera() {
    setError("");
    if (!window.isSecureContext) {
      setError("The camera only works on https:// or localhost.");
      return;
    }
    try {
      setMode("loading");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      canvasRef.current.width = video.videoWidth;
      canvasRef.current.height = video.videoHeight;
      smoother.current.reset();
      shapeEst.current.reset();
      setMode("live");
      loop();
    } catch (e) {
      setMode("idle");
      setError(e.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser and try again."
        : e.name === "NotFoundError" ? "No camera found. You can upload a photo instead." : "Could not start the camera: " + e.message);
    }
  }

  function loop() {
    const video = videoRef.current;
    const tick = async () => {
      rafRef.current = requestAnimationFrame(tick);
      if (busyRef.current || video.readyState < 2) return;
      busyRef.current = true;
      try {
        const lm = await detectVideo(video, performance.now());
        drawScene(video, lm, true, true);
        setFaceFound(!!lm);
        if (lm) {
          shapeEst.current.push(lm, video.videoWidth, video.videoHeight);
          const now = performance.now();
          if (shapeEst.current.ready && now - lastShapeAt.current > 1000) {
            lastShapeAt.current = now;
            onFaceShape?.(shapeEst.current.result());
          }
        } else smoother.current.reset();
      } catch (e) {
        console.error(e);
      } finally {
        busyRef.current = false;
      }
    };
    tick();
  }

  async function showPhoto(img, mirror) {
    stopCamera();
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.width, img.height));
    canvasRef.current.width = Math.round(img.width * scale);
    canvasRef.current.height = Math.round(img.height * scale);
    setMode("loading");
    try {
      const lm = await detectImage(img);
      photoRef.current = { img, lm, mirror };
      setFaceFound(!!lm);
      if (lm) onFaceShape?.(classifyFace(faceRatios(lm, img.width, img.height)));
      setMode("photo");
      drawScene(img, lm, mirror, false);
    } catch (e) {
      setMode("idle");
      setError("Could not read the photo: " + e.message);
    }
  }

  async function takePhoto() {
    const video = videoRef.current;
    const c = document.createElement("canvas");
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const g = c.getContext("2d");
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(video, 0, 0);
    showPhoto(await createImageBitmap(c), false);
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      showPhoto(await createImageBitmap(file, { imageOrientation: "from-image" }), false);
    } catch {
      setError("That file could not be opened as an image.");
    }
  }

  const live = mode === "live";
  const hasPicture = live || mode === "photo";

  return (
    <div>
      <div className="tryon-stage">
        <canvas ref={canvasRef} aria-label="Your face with the selected frame" style={{ visibility: hasPicture ? "visible" : "hidden" }} />
        <video ref={videoRef} playsInline muted />
        {!hasPicture && (
          <div className="tryon-empty">
            <div>
              <span className="badge badge-ai">AI MIRROR</span>
              <h2 style={{ color: "#fff", marginTop: 12 }}>
                {mode === "loading" ? "Getting ready…" : modelReady ? "Try frames on your face" : error ? "Face AI couldn't load" : "Loading the face AI…"}
              </h2>
              <p>Start your camera, or upload a clear, front-facing selfie.<br />Your picture never leaves your device.</p>
            </div>
          </div>
        )}
        {hasPicture && !faceFound && <div className="toast" style={{ position: "absolute", bottom: 16 }}>No face found. Look straight at the camera in good light.</div>}
        {live && <div className="tryon-pill"><i />Live</div>}
        {mode === "photo" && <div className="tryon-pill">Photo</div>}
      </div>
      {error && <div className="error-box" role="alert" style={{ marginTop: 12 }}>{error}</div>}
      <div className="row" style={{ marginTop: 14, flexWrap: "wrap" }}>
        {!live ? (
          <button className="btn btn-dark" onClick={startCamera} disabled={!modelReady || mode === "loading"}>
            <CameraIcon width={18} /> {mode === "photo" ? "Back to live camera" : "Start camera"}
          </button>
        ) : (
          <button className="btn btn-dark" onClick={takePhoto}>Take photo</button>
        )}
        <button className="btn btn-ghost" onClick={() => fileRef.current.click()} disabled={!modelReady}><UploadIcon width={18} /> Upload photo</button>
        <button className="btn btn-light" disabled={!hasPicture || !faceFound}
          onClick={() => onSnapshot?.(canvasRef.current.toDataURL("image/jpeg", 0.9))}>Save this look</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
    </div>
  );
}
