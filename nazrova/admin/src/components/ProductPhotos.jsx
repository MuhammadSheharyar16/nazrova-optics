// Product photos: front + side + top photos (the 3D model and the try-on are built from them), the main (listing)
// photo, and extra gallery photos. Each slot shows an example, checks that the photo is exactly the right view,
// and can take the photo with the live camera, which takes it by itself when the view is right.
// Front / side / top cut-outs are kept as canvases ("pending") and uploaded when the product is saved.
import { useEffect, useRef, useState } from "react";
import {
  autoTempleRect, cleanProductPhoto, checkFrontPhoto, checkPlainPhoto, checkSidePhoto, checkTopPhoto, cropCanvas, cutOutFrame, guessSideFacing, loadImage, toCanvas,
} from "@nazrova/shared";
import { uploadImage } from "../api.js";
import CameraCapture from "./CameraCapture.jsx";
import {
  AngleExample, Example, FrontExample, FrontTurnedExample, GALLERY_EXAMPLES, SideExample, SideWrongExample, TopExample,
} from "./PhotoExamples.jsx";

/** Read a picked file as a canvas (EXIF rotation applied). */
async function fileToCanvas(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const c = toCanvas(bmp, 2400);
  bmp.close?.();
  return c;
}

/**
 * Check a normal photo, clean it up (white background, light and colour from the background) and shrink it to a
 * JPEG for fast pages. Throws with the reason when it fails a check. Returns { blob, note }.
 */
async function compressCanvas(full, name = "Photo", clean = true) {
  const bad = checkPlainPhoto(full).filter((c) => !c.ok);
  if (bad.length) throw new Error(`${name}: ${bad.map((c) => c.fix).join(" ")}`);
  const done = clean ? cleanProductPhoto(full) : { canvas: full, note: "" };
  const c = toCanvas(done.canvas, 1600);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not read that image");
  return { blob, note: done.note, cleaned: !!done.cleaned };
}

export const canvasToPng = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not save the cut-out"))), "image/png"));

function Picker({ label, multiple, onFiles, disabled }) {
  const ref = useRef(null);
  return (
    <>
      <button type="button" className="btn sm ghost" disabled={disabled} onClick={() => ref.current.click()}>{label}</button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple={multiple} hidden
        onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) onFiles(f); }} />
    </>
  );
}

/** ✓ / ✗ list of photo checks. Failed checks say how to fix them. */
function Checklist({ checks }) {
  if (!checks?.length) return null;
  const ok = checks.every((c) => c.ok);
  return (
    <div className={"checklist" + (ok ? " ok" : " bad")} role="status">
      <b>{ok ? "Photo is right" : "This photo can't be used yet"}</b>
      <ul>
        {checks.map((c) => (
          <li key={c.text} className={c.ok ? "ok" : "bad"}>
            <span aria-hidden="true">{c.ok ? "✓" : "✗"}</span> {c.text}
            {!c.ok && c.fix && <div className="fix">{c.fix}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Drag on the picture to draw a box. rect is in fractions (0-1) of the picture. */
function BoxPicker({ src, rect, onRect }) {
  const ref = useRef(null);
  const start = useRef(null);
  const at = (e) => {
    const b = ref.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))];
  };
  const move = (e) => {
    if (!start.current) return;
    const [x0, y0] = start.current, [x1, y1] = at(e);
    onRect({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
  };
  return (
    <div ref={ref} className="box-picker white"
      onPointerDown={(e) => { e.preventDefault(); ref.current.setPointerCapture(e.pointerId); start.current = at(e); }}
      onPointerMove={move}
      onPointerUp={(e) => { move(e); start.current = null; }}>
      <img src={src} alt="Side photo" draggable={false} />
      {rect && <div className="box" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }} />}
    </div>
  );
}

const SLOTS = {
  front: {
    title: "1. Front photo (3D + try-on)",
    hint: "Exactly from the front at lens height, temples open, on plain white. Both lenses must look the same size.",
    examples: [["Like this: straight front", FrontExample, true], ["Not turned (lenses differ)", FrontTurnedExample, false]],
  },
  side: {
    title: "2. Side photo (3D temples)",
    hint: "Exactly from the side, temple open, on plain white: the lens is a thin line and only one arm shows.",
    examples: [["Like this: only one arm", SideExample, true], ["Not angled (both arms)", SideWrongExample, false]],
  },
  top: {
    title: "3. Top photo (front curve)",
    hint: "Straight from above, temples open, on plain white. Sets how much the 3D front curves and the arms splay.",
    examples: [["Like this: from above", TopExample, true]],
  },
};

/** One front / side / top slot: photo or camera, background removal, (side) temple box, checks, preview. */
function CutoutSlot({ kind, url, pending, onPending, onRemove, facing, onFacing, onAccepted, openCamera, onCameraClosed }) {
  const [source, setSource] = useState(null); // the photo as picked / taken
  const [base, setBase] = useState(null); // background removed
  const [baseUrl, setBaseUrl] = useState(null);
  const [rect, setRect] = useState(null); // side: box around one temple
  const [autoRect, setAutoRect] = useState(null); // the box that was found automatically (null = not found)
  const [tolerance, setTolerance] = useState(42);
  const [clearLenses, setClearLenses] = useState(kind === "front");
  const [preview, setPreview] = useState(null);
  const [checks, setChecks] = useState(null);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);
  useEffect(() => { if (openCamera) setCamera(true); }, [openCamera]);
  const guessedFor = useRef(null);
  const side = kind === "side";
  const slot = SLOTS[kind];

  // 1. background removal
  useEffect(() => {
    if (!source) return;
    const t = setTimeout(() => {
      try {
        const cut = cutOutFrame(source, { tolerance, clearLenses });
        setBase(cut);
        setBaseUrl(cut.toDataURL("image/png"));
        if (side) { const r = autoTempleRect(cut); setAutoRect(r); setRect(r); }
      } catch (e) {
        setError(e.message);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [source, tolerance, clearLenses]);

  // 2. (side) keep only the boxed temple, check the view; only a photo that passes every check is used and uploaded
  useEffect(() => {
    if (!base) return;
    const boxed = side && rect && rect.w > 0.03 && rect.h > 0.02;
    let out = boxed ? cropCanvas(base, rect) : base;
    let list;
    if (kind === "front") ({ checks: list, cut: out } = checkFrontPhoto(source ?? base, out));
    else if (side) list = checkSidePhoto(source ?? base, base, out, guessSideFacing(out));
    else ({ checks: list, cut: out } = checkTopPhoto(source ?? base, out));
    setPreview(out.toDataURL("image/png"));
    setChecks(list);
    if (!list.every((c) => c.ok)) { onPending(undefined); return; }
    onPending(out);
    onAccepted?.(out, base, source);
    // guess the side photo's direction once per new photo (the admin can change it after)
    if (side && guessedFor.current !== base) { guessedFor.current = base; onFacing(guessSideFacing(out)); }
  }, [base, rect]);

  async function editSaved() {
    setError("");
    try {
      const c = toCanvas(await loadImage(url));
      const r = autoTempleRect(c);
      setSource(null);
      setAutoRect(r);
      setRect(r);
      setBase(c);
      setBaseUrl(c.toDataURL("image/png"));
    } catch (e) {
      setError(e.message);
    }
  }

  const useNew = (c) => { setError(""); setRect(null); setChecks(null); setSource(c); };
  const trying = !!base;
  const shown = trying ? preview : url;
  return (
    <div className="photo-row" id={`photo-${kind}`}>
      <div className="photo-slot">
        <div className="row">
          <b style={{ flex: 1 }}>{slot.title}</b>
          {pending && <span className="badge" style={{ background: "#fff4dc", color: "#8a5a00" }}>Not saved yet</span>}
        </div>
        <div className="small muted">{slot.hint}</div>

        {side && base ? (
          <>
            <div className="small">
              {autoRect ? <><b>Temple found automatically</b> (purple outline). If it's wrong, drag a new box around the arm.</>
                : <><b>Couldn't find the arm by itself.</b> Drag a box around one temple arm, from the hinge to the tip.</>}
              {autoRect && rect !== autoRect && <> <button type="button" className="btn sm ghost" onClick={() => setRect(autoRect)}>Use the automatic outline</button></>}
            </div>
            <BoxPicker src={baseUrl} rect={rect} onRect={setRect} />
            <div className="small muted">Used for the 3D temples:</div>
            <div className="photo-box white short">{preview && <img src={preview} alt="Temple used in 3D" />}</div>
          </>
        ) : (
          <div className="photo-box white">{shown ? <img src={shown} alt={slot.title} /> : <span className="small muted">No photo yet</span>}</div>
        )}

        {error && <div className="err small">{error}</div>}
        {trying && <Checklist checks={checks} />}
        <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
          <button type="button" className="btn sm" onClick={() => setCamera(true)}>📷 Use camera</button>
          <Picker label={shown ? "Replace from file" : "Upload file"} onFiles={async ([f]) => {
            try { useNew(await fileToCanvas(f)); } catch { setError("That file could not be opened as an image."); }
          }} />
          {side && url && !base && <button type="button" className="btn sm ghost" onClick={editSaved}>Find the temple again</button>}
          {trying && url && <button type="button" className="btn sm ghost" onClick={() => { setSource(null); setBase(null); setRect(null); setChecks(null); onPending(undefined); }}>Keep the saved photo</button>}
          {(shown || url) && <button type="button" className="btn sm danger" onClick={() => { setSource(null); setBase(null); setRect(null); setPreview(null); setChecks(null); onRemove(); }}>Remove</button>}
        </div>
        {source && (
          <div className="stack" style={{ marginTop: 6 }}>
            <label className="f"><span>Background removal: {tolerance} (lower it if parts of the frame disappear)</span>
              <input type="range" min="8" max="110" value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            {kind === "front" && <label className="check small"><input type="checkbox" checked={clearLenses} onChange={(e) => setClearLenses(e.target.checked)} /> Clear the lenses (background and arms seen through them)</label>}
          </div>
        )}
        {side && shown && (
          <label className="f"><span>Hinge end of the arm is on the</span>
            <select className="input" value={facing} onChange={(e) => onFacing(e.target.value)}>
              <option value="left">Left of the photo</option><option value="right">Right of the photo</option>
            </select>
          </label>
        )}
      </div>
      <div className="examples">
        {slot.examples.map(([caption, Pic, ok]) => <Example key={caption} caption={caption} ok={ok}><Pic /></Example>)}
      </div>
      {camera && <CameraCapture kind={kind} title={slot.title} onClose={() => { setCamera(false); onCameraClosed?.(); }} onCapture={(c) => { setCamera(false); useNew(c); }} />}
    </div>
  );
}

/** The photos a product needs for an accurate 3D model, in the order they are taken. */
export const PHOTO_SET = [
  { key: "front", label: "Front photo", how: "Exactly from the front, temples open" },
  { key: "side", label: "Side photo", how: "Exactly from the side, only one arm showing" },
  { key: "top", label: "Top photo", how: "Straight from above, temples open (recommended: makes the 3D curve exact)", optional: true },
  { key: "main", label: "Main photo", how: "Your best shot for the shop list (45° view)" },
];

/** What is still missing before the product can be saved (the top photo is recommended, not required). */
export function missingPhotos(photos = {}, pending = {}, size = {}) {
  const has = (k) => !!(pending[k] || photos[k]);
  const out = PHOTO_SET.filter((s) => !s.optional && !has(s.key)).map((s) => s.label.toLowerCase());
  const mm = ["frameWidth", "lensWidth", "temple"].filter((k) => !(Number(size[k]) > 0));
  if (mm.length) out.push("the frame sizes in mm (frame width, lens width, temple)");
  return out;
}

export default function ProductPhotos({ photos = {}, onChange, pending, onPending, onFrontAccepted, onSideAccepted, onTopAccepted, size = {} }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(null); // "main" | "gallery"
  const [guided, setGuided] = useState(null); // step of the guided photo session: front → side → top → main
  const [guideDone, setGuideDone] = useState(false);
  const has = (k) => !!(pending[k] || photos[k]);
  const sizesOk = ["frameWidth", "lensWidth", "temple"].every((k) => Number(size[k]) > 0);
  const quality = !has("front") ? 0 : !has("side") ? 1 : !has("top") ? 2 : 3;

  // guided session: open each step's camera in turn; a step is skipped when that photo is already there
  const [retake, setRetake] = useState(false);
  const nextStep = (after) => {
    const order = PHOTO_SET.map((x) => x.key);
    for (let i = after ? order.indexOf(after) + 1 : 0; i < order.length; i++) if (retake || !has(order[i])) return order[i];
    return null;
  };
  const goTo = (step) => {
    setGuided(step);
    if (!step) { setGuideDone(true); return; }
    document.getElementById(`photo-${step}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (step === "main") setCamera("main");
  };
  const stepDone = (kind) => { if (guided === kind) goTo(nextStep(kind)); };
  const wrap = (kind, fn) => (...args) => { fn?.(...args); stepDone(kind); };
  const set = (patch) => onChange((ph) => ({ ...ph, ...patch }));
  const gallery = photos.gallery ?? [];
  const has3d = !!(pending.front || photos.front);

  const [cleanMsg, setCleanMsg] = useState("");
  async function uploadCanvases(items, apply) {
    setError("");
    setBusy("Cleaning up and uploading…");
    try {
      const urls = [], notes = [];
      for (const [canvas, name] of items) {
        const { blob, note } = await compressCanvas(canvas, name);
        urls.push(await uploadImage(blob));
        notes.push(note);
      }
      apply(urls);
      setCleanMsg(notes.length === 1 ? `Photo ${notes[0]}.` : `${notes.filter((n) => !n.startsWith("kept")).length} of ${notes.length} photos cleaned up.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  // Clean up the main and gallery photos that were saved before (only the ones that can be improved are replaced)
  async function cleanSaved() {
    setError("");
    setBusy("Cleaning up saved photos…");
    try {
      let fixed = 0;
      const one = async (url) => {
        const { blob, cleaned } = await compressCanvas(toCanvas(await loadImage(url), 2400), "Saved photo");
        if (!cleaned) return url;
        fixed++;
        return uploadImage(blob);
      };
      const main = photos.main ? await one(photos.main) : undefined;
      const gal = [];
      for (const u of photos.gallery ?? []) gal.push(await one(u));
      onChange((ph) => ({ ...ph, main, gallery: gal.length ? gal : ph.gallery }));
      setCleanMsg(fixed ? `${fixed} saved photo${fixed > 1 ? "s" : ""} cleaned up. Press Save product to keep them.` : "Nothing to clean up: the saved photos have no plain background to correct against.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  const uploadFiles = async (files, apply) => {
    try { uploadCanvases(await Promise.all(files.map(async (f) => [await fileToCanvas(f), f.name])), apply); }
    catch { setError("A file could not be opened as an image."); }
  };
  const addMain = ([u]) => set({ main: u });
  const addGallery = (urls) => onChange((ph) => ({ ...ph, gallery: [...(ph.gallery ?? []), ...urls].slice(0, 12) }));

  return (
    <div className="card stack">
      <div className="row"><h2 style={{ margin: 0, flex: 1 }}>Photos</h2>{busy && <span className="small muted">{busy}</span>}</div>
      {error && <div className="err" role="alert">{error}</div>}

      <div className="photo-set">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <b style={{ flex: 1 }}>Photo set for an accurate 3D</b>
          <span className={"quality q" + quality}>3D quality: {["None yet", "Basic", "Good", "Best"][quality]}</span>
        </div>
        <ol className="set-list">
          {PHOTO_SET.map((x) => (
            <li key={x.key} className={has(x.key) ? "done" : ""}>
              <span aria-hidden="true">{has(x.key) ? "✓" : "○"}</span> <b>{x.label}</b>{x.optional && <span className="badge" style={{ marginLeft: 6, background: "#eef", color: "#335" }}>recommended</span>} <span className="muted">— {x.how}</span>
              {!has(x.key) && <button type="button" className="link-btn" onClick={() => goTo(x.key)}>take now</button>}
            </li>
          ))}
          <li className={sizesOk ? "done" : ""}>
            <span aria-hidden="true">{sizesOk ? "✓" : "○"}</span> <b>Sizes in mm</b> <span className="muted">— frame width, lens width and temple in Details (printed inside the temple, e.g. 52□18 145)</span>
          </li>
        </ol>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn" onClick={() => {
            const all = PHOTO_SET.every((x) => has(x.key));
            setRetake(all);
            setGuideDone(false);
            goTo(all ? "front" : PHOTO_SET.find((x) => !has(x.key)).key);
          }}>
            📷 {PHOTO_SET.every((x) => has(x.key)) ? "Retake all photos (guided)" : "Take all photos (guided)"}
          </button>
          <span className="small muted">Opens the camera for each photo in turn. Each one is taken by itself when the view is exactly right.</span>
        </div>
        {guided && <div className="small"><b>Step {PHOTO_SET.findIndex((x) => x.key === guided) + 1} of {PHOTO_SET.length}:</b> {PHOTO_SET.find((x) => x.key === guided)?.how}. <button type="button" className="link-btn" onClick={() => setGuided(null)}>stop</button></div>}
        {guideDone && !guided && <div className="small" style={{ color: "#2f855a" }}><b>All photos taken.</b> Check the 3D on the right, then press Save product.</div>}
      </div>

      <details className="photo-guide" open={!photos.main && !has3d}>
        <summary>How to take the photos</summary>
        <ul>
          <li><b>Easiest:</b> press <b>📷 Use camera</b>. The box turns green when the frame is seen exactly right, and the photo is taken by itself.</li>
          <li><b>Background:</b> any plain surface of one colour (white paper, a table, a cloth), even light, nothing else around. It is turned white automatically.</li>
          <li><b>Camera:</b> the normal 1× lens (not wide-angle), 40–50 cm away, frame filling about half of the picture or more.</li>
          <li><b>Front:</b> straight in front of the bridge at lens height. Both lenses must look the same size.</li>
          <li><b>Side:</b> exactly side-on: the lens looks like a thin line and only <b>one</b> arm shows.</li>
          <li><b>Top:</b> straight above, temples open, front of the frame at the top or bottom of the picture.</li>
          <li><b>Main photo:</b> your best shot for the shop list, e.g. a 45° view.</li>
        </ul>
        <p className="small muted" style={{ margin: 0 }}>Front, side and top photos are only accepted when they pass every check.</p>
      </details>

      <CutoutSlot kind="front" url={photos.front} pending={pending.front} onAccepted={wrap("front", onFrontAccepted)}
        openCamera={guided === "front"} onCameraClosed={() => guided === "front" && setGuided(null)}
        onPending={(c) => onPending((p) => ({ ...p, front: c }))}
        onRemove={() => { onPending((p) => ({ ...p, front: undefined })); set({ front: undefined }); }} />

      <CutoutSlot kind="side" url={photos.side} pending={pending.side} onAccepted={wrap("side", onSideAccepted)}
        openCamera={guided === "side"} onCameraClosed={() => guided === "side" && setGuided(null)}
        facing={photos.sideFacing ?? "left"} onFacing={(v) => set({ sideFacing: v })}
        onPending={(c) => onPending((p) => ({ ...p, side: c }))}
        onRemove={() => { onPending((p) => ({ ...p, side: undefined })); set({ side: undefined }); }} />

      <CutoutSlot kind="top" url={photos.top} pending={pending.top} onAccepted={wrap("top", onTopAccepted)}
        openCamera={guided === "top"} onCameraClosed={() => guided === "top" && setGuided(null)}
        onPending={(c) => onPending((p) => ({ ...p, top: c }))}
        onRemove={() => { onPending((p) => ({ ...p, top: undefined })); set({ top: undefined }); }} />

      <div className="row" style={{ flexWrap: "wrap", gap: 8, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
        <span className="small muted" style={{ flex: 1 }}>
          Main and gallery photos are cleaned up automatically when added (camera or file): white background, light and colour fixed.
        </span>
        {(photos.main || (photos.gallery ?? []).length > 0) && <button type="button" className="btn sm ghost" disabled={!!busy} onClick={cleanSaved}>✨ Clean up saved photos</button>}
      </div>
      {cleanMsg && <div className="small" style={{ color: "#2f855a" }}>{cleanMsg}</div>}

      <div className="photo-row" id="photo-main">
        <div className="photo-slot">
          <b>4. Main photo (shop list)</b>
          <div className="small muted">Shown on the product cards and first in the gallery.</div>
          <div className="photo-box">{photos.main ? <img src={photos.main} alt="Main" /> : <span className="small muted">No photo, the drawn frame is shown</span>}</div>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn sm" disabled={!!busy} onClick={() => setCamera("main")}>📷 Use camera</button>
            <Picker label={photos.main ? "Replace from file" : "Upload file"} disabled={!!busy} onFiles={(f) => uploadFiles(f.slice(0, 1), addMain)} />
            {photos.main && <button type="button" className="btn sm danger" onClick={() => set({ main: undefined })}>Remove</button>}
          </div>
        </div>
        <div className="examples"><Example caption="Like this: 45° angle"><AngleExample /></Example></div>
      </div>

      <div className="photo-slot">
        <div className="row"><b style={{ flex: 1 }}>5. More photos (gallery, up to 12)</b>
          <button type="button" className="btn sm" disabled={!!busy || gallery.length >= 12} onClick={() => setCamera("gallery")}>📷 Use camera</button>
          <Picker label="+ Add files" multiple disabled={!!busy || gallery.length >= 12} onFiles={(f) => uploadFiles(f.slice(0, 12 - gallery.length), addGallery)} />
        </div>
        {gallery.length > 0 && (
          <div className="photo-strip">
            {gallery.map((u, i) => (
              <div key={u} className="photo-thumb">
                <img src={u} alt={`Photo ${i + 1}`} />
                <button type="button" aria-label="Remove photo" onClick={() => set({ gallery: gallery.filter((x) => x !== u) })}>✕</button>
              </div>
            ))}
          </div>
        )}
        <div className="small muted">Good extra shots:</div>
        <div className="example-strip">
          {GALLERY_EXAMPLES.map(([caption, Pic]) => <Example key={caption} caption={caption}><Pic /></Example>)}
        </div>
      </div>

      {camera && (
        <CameraCapture kind="plain" title={camera === "main" ? "Main photo" : "More photos"} onClose={() => { setCamera(null); if (guided === "main") setGuided(null); }}
          onCapture={(c) => {
            const which = camera;
            setCamera(null);
            uploadCanvases([[c, "Camera photo"]], (urls) => { (which === "main" ? addMain : addGallery)(urls); if (which === "main") stepDone("main"); });
          }} />
      )}
    </div>
  );
}
