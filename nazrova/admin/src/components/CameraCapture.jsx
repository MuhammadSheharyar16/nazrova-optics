// Live camera for product photos.
// Only the bright box in the middle is used: everything outside it (the room) is dimmed and ignored, and the
// photo is cropped to the box. Several times a second the box is checked: the background is removed, the frame
// is found and its outline is drawn on the picture (red while something is wrong, green when the view is exactly
// right). After it stays green for a moment the photo is taken by itself.
import { useEffect, useRef, useState } from "react";
import {
  autoTempleRect, checkFrontPhoto, checkSidePhoto, checkTopPhoto, cropCanvas, cropToContent, cutOutFrame, guessSideFacing,
  onWhite, cleanProductPhoto,
} from "@nazrova/shared";

const LIVE_MAX = 420; // size of the picture that is checked live (small = fast)
const HOLD = 3; // good checks in a row before the photo is taken
const EVERY_MS = 250;
const GREEN = "#2fd27a", RED = "#ff5a5a";

/** The part of the camera picture that is used, per view (fractions of the picture). */
const REGIONS = {
  front: { x: 0.1, y: 0.2, w: 0.8, h: 0.5 },
  side: { x: 0.05, y: 0.28, w: 0.9, h: 0.38 },
  top: { x: 0.2, y: 0.06, w: 0.6, h: 0.88 },
  plain: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
};

const GUIDES = {
  front: "Put the frame inside the bright box, straight in front of the camera, temples open, in front of a plain wall or paper.",
  side: "Put the frame inside the bright box exactly side-on (the lens is a thin line, only one arm shows), in front of a plain wall or paper.",
  top: "Hold the camera straight above the frame, temples open, with the frame inside the bright box on a plain surface.",
  plain: "Any good view of the frame inside the bright box, in front of a plain surface. The background is turned white.",
};

/** Copy the box part of the video into a canvas, longest side at most `max`. */
function grab(v, r, max) {
  const sx = r.x * v.videoWidth, sy = r.y * v.videoHeight, sw = r.w * v.videoWidth, sh = r.h * v.videoHeight;
  const s = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * s));
  c.height = Math.max(1, Math.round(sh * s));
  c.getContext("2d").drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** Background removed. Lens openings are cleared for every view; arms seen through the lens only for the front. */
const cutFor = (kind, src, crop = true) => cutOutFrame(src, { clearLenses: true, throughLens: kind === "front", crop });

/** Side: check the arm that is found automatically (the same one the slot will use). */
function sideChecks(small, cut) {
  const r = autoTempleRect(cut);
  const arm = r ? cropCanvas(cut, r) : cut;
  return checkSidePhoto(small, cut, arm, guessSideFacing(arm));
}

/** How much of the box the found shape covers, and where it is (box fractions). */
function found(layer) {
  const { width: w, height: h } = layer;
  const d = layer.getContext("2d").getImageData(0, 0, w, h).data;
  let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] < 40) continue;
    n++;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { share: n / (w * h), box: x1 < 0 ? null : { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h } };
}

/** The outline of the found shape as a coloured line, same size as the box picture. */
function outlineOf(layer, colour) {
  const { width: w, height: h } = layer;
  const d = layer.getContext("2d").getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 40;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d");
  const img = g.createImageData(w, h);
  const [r, gg, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y) || (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) continue;
    const i = (y * w + x) * 4;
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

export default function CameraCapture({ kind, title, onCapture, onClose }) {
  const video = useRef(null);
  const overlay = useRef(null);
  const whiteView = useRef(null);
  const stream = useRef(null);
  const hold = useRef(0);
  const done = useRef(false);
  const last = useRef({ outline: null, box: null, good: false });
  const [checks, setChecks] = useState([]);
  const [message, setMessage] = useState("");
  const [held, setHeld] = useState(0);
  const [hasFrame, setHasFrame] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const region = REGIONS[kind];

  useEffect(() => {
    let timer, raf, live = true;
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("The camera only works on https:// or on localhost.");
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
        });
        if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        video.current.srcObject = s;
        await video.current.play();
        setReady(true);
        timer = setInterval(tick, EVERY_MS);
        const loop = () => { paint(); raf = requestAnimationFrame(loop); };
        loop();
      } catch (e) {
        setError(e.name === "NotAllowedError" ? "Camera permission was denied. Allow the camera in the browser and try again."
          : e.name === "NotFoundError" ? "No camera found on this device." : "Could not start the camera: " + e.message);
      }
    })();
    return () => { live = false; clearInterval(timer); cancelAnimationFrame(raf); stream.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  /** Draw the dimmed room, the bright box and the frame's outline over the video. */
  function paint() {
    const v = video.current, c = overlay.current;
    if (!v || !c || !v.videoWidth) return;
    const ew = v.clientWidth, eh = v.clientHeight;
    if (c.width !== ew || c.height !== eh) { c.width = ew; c.height = eh; }
    const s = Math.min(ew / v.videoWidth, eh / v.videoHeight);
    const cw = v.videoWidth * s, ch = v.videoHeight * s, ox = (ew - cw) / 2, oy = (eh - ch) / 2;
    const bx = ox + region.x * cw, by = oy + region.y * ch, bw = region.w * cw, bh = region.h * ch;
    const g = c.getContext("2d");
    g.clearRect(0, 0, ew, eh);
    // dim everything outside the box
    g.fillStyle = "rgba(10, 6, 16, 0.55)";
    g.beginPath();
    g.rect(0, 0, ew, eh);
    g.roundRect(bx, by, bw, bh, 14);
    g.fill("evenodd");
    const { outline, box, good } = last.current;
    const colour = kind === "plain" ? "#ffffff" : good ? GREEN : RED;
    g.lineWidth = 3;
    g.strokeStyle = box ? colour : "rgba(255,255,255,0.85)";
    g.setLineDash(box ? [] : [8, 6]);
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 14);
    g.stroke();
    g.setLineDash([]);
    if (outline) {
      // the frame's own outline, a little thicker
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) g.drawImage(outline, bx + dx, by + dy, bw, bh);
    }
    if (box) {
      const fx = bx + box.x * bw, fy = by + box.y * bh, fw = box.w * bw, fh = box.h * bh;
      g.strokeStyle = colour;
      g.lineWidth = 2;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.roundRect(fx - 6, fy - 6, fw + 12, fh + 12, 10);
      g.stroke();
      g.setLineDash([]);
      const label = kind !== "plain" && good ? "✓ Exactly right" : "Frame found";
      g.font = "600 13px system-ui, sans-serif";
      const tw = g.measureText(label).width + 14;
      g.fillStyle = colour;
      g.beginPath();
      g.roundRect(fx - 6, Math.max(0, fy - 30), tw, 22, 6);
      g.fill();
      g.fillStyle = "#10140f";
      g.fillText(label, fx + 1, Math.max(15, fy - 14));
    }
  }

  function take() {
    if (done.current || !video.current) return;
    done.current = true;
    const boxPhoto = grab(video.current, region, 2400);
    setFlash(true);
    // main / gallery photos are saved on white straight away; front / side / top are cut out by their slot
    setTimeout(() => onCapture(kind === "plain" ? cleanProductPhoto(boxPhoto).canvas : boxPhoto), 180);
  }

  function tick() {
    const v = video.current;
    if (!v || v.readyState < 2 || done.current) return;
    const small = grab(v, region, LIVE_MAX);
    let list = [], msg = "", good = false, frameSeen = false;
    try {
      const layer = cutFor(kind, small, false);
      const f = found(layer);
      if (!f.box || f.share < 0.004) msg = "No frame in the box yet. " + GUIDES[kind];
      else if (f.share > 0.55 || (f.box.w > 0.98 && f.box.h > 0.98)) msg = "The box isn't plain: hold the frame in front of a plain wall or paper, with nothing else inside the box.";
      else frameSeen = true;
      const cut = cropToContent(layer);
      if (frameSeen && kind !== "plain") {
        list = (kind === "front" ? checkFrontPhoto(small, cut).checks : kind === "side" ? sideChecks(small, cut) : checkTopPhoto(small, cut).checks).slice(1);
        good = list.every((c) => c.ok);
        msg = good ? "" : list.find((c) => !c.ok)?.fix ?? "";
      }
      last.current = frameSeen
        ? { outline: outlineOf(layer, kind === "plain" ? "#ffffff" : good ? GREEN : RED), box: f.box, good }
        : { outline: null, box: null, good: false };
      if (frameSeen) drawWhite(cut);
    } catch {
      msg = GUIDES[kind];
      last.current = { outline: null, box: null, good: false };
    }
    setChecks(list);
    setMessage(msg);
    setHasFrame(frameSeen);
    if (kind === "plain") return;
    hold.current = good ? hold.current + 1 : 0;
    setHeld(hold.current);
    if (hold.current >= HOLD) take();
  }

  /** Show how the photo will look with the background turned white. */
  function drawWhite(cut) {
    const c = whiteView.current;
    if (!c) return;
    const pic = onWhite(cut);
    const s = Math.min(c.width / pic.width, c.height / pic.height);
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(pic, (c.width - pic.width * s) / 2, (c.height - pic.height * s) / 2, pic.width * s, pic.height * s);
  }

  const good = kind === "plain" ? ready && hasFrame : checks.length > 0 && checks.every((c) => c.ok);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal camera-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0, flex: 1 }}>{title}</h2>
          <button type="button" className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {error ? <div className="err">{error}</div> : (
          <div className="camera-layout">
            <div className={"camera-view " + (kind === "plain" ? "" : good ? "good" : hasFrame ? "bad" : "") + (flash ? " flash" : "")}>
              <video ref={video} playsInline muted />
              <canvas ref={overlay} className="camera-overlay" aria-hidden="true" />
              <div className="camera-status" role="status">
                {!ready ? "Starting the camera…"
                  : kind !== "plain" && good ? `Hold still… taking the photo ${"●".repeat(held)}${"○".repeat(Math.max(0, HOLD - held))}`
                  : message || (kind === "plain" ? "Press Take photo when it looks right." : "Checking…")}
              </div>
            </div>
            <div className="stack">
              <div>
                <div className="small"><b>The photo will look like this</b></div>
                <canvas ref={whiteView} width="280" height="160" className="white-view" aria-label="Preview with a white background" />
              </div>
              <p className="small muted" style={{ margin: 0 }}>{GUIDES[kind]}</p>
              {kind !== "plain" && checks.length > 0 && (
                <ul className="live-checks">
                  {checks.map((c) => <li key={c.text} className={c.ok ? "ok" : "bad"}><span aria-hidden="true">{c.ok ? "✓" : "✗"}</span> {c.text}</li>)}
                </ul>
              )}
              <button type="button" className="btn" disabled={!good} onClick={take}>Take photo</button>
              {kind !== "plain" && <p className="small muted" style={{ margin: 0 }}>The outline turns green when the view is exactly right, and the photo is taken by itself.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
