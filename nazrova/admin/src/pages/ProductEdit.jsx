import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { CATEGORIES, GENDERS, MATERIALS, RIMS, SHAPES, TINTS, normalizeModel, PHOTO_TUNE, photoTune, designFromPhoto, loadImage, autoPhotoTune, guessSideFacing, backgroundCheck } from "@nazrova/shared";
import { FrameThumb } from "@nazrova/shared/react";
import { api } from "../api.js";
import { useAdmin } from "../App.jsx";
import { swatchStyle } from "../components/ui.jsx";
import ProductPhotos, { canvasToPng, missingPhotos } from "../components/ProductPhotos.jsx";
import { uploadImage } from "../api.js";

const GlassesViewer = lazy(() => import("@nazrova/shared/viewer"));

const BLANK = {
  name: "", slug: "", category: "eyeglasses", gender: "unisex", shape: "rectangle", material: "acetate", rim: "full",
  price: "", comparePrice: "", description: "", featured: false, active: true,
  model: {}, photos: {}, size: { label: "Medium", frameWidth: 140, lensWidth: 52, bridge: 18, temple: 145 },
  variants: [{ colorName: "Jet Black", colorHex: "#141018", sku: "", stock: 10, lowStock: 5 }],
};
const PRESET_COLOURS = [["Jet Black", "#141018"], ["Havana Tortoise", "tortoise"], ["Crystal Clear", "crystal"], ["Gold", "#C9A54C"], ["Silver", "#B8BCC4"], ["Royal Plum", "#6B3FA0"], ["Midnight Navy", "#1F2A5C"], ["Wine", "#7A1F2B"]];

export default function ProductEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const { notify } = useAdmin();
  const [p, setP] = useState(id ? null : BLANK);
  const [vi, setVi] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState({}); // front/side cut-outs (canvases) waiting to be uploaded on save
  const [use3d, setUse3d] = useState("photos"); // which 3D model the preview shows when photos exist
  const [fold, setFold] = useState(0);
  const [view, setView] = useState("angle");
  const [photoColour, setPhotoColour] = useState(null); // frame colour measured from the front photo
  const [designMsg, setDesignMsg] = useState("");
  const [tuneMsg, setTuneMsg] = useState("");
  const [openGroups, setOpenGroups] = useState({ Front: true, Temples: true });
  const accepted = useRef({}); // the latest accepted cut-outs this visit: front, side, sideBase, sideFacing, top
  const autoRanFor = useRef(null);

  useEffect(() => {
    if (!p?.id || autoRanFor.current === p.id) return;
    autoRanFor.current = p.id;
    if (p.photos?.front && !p.photos?.tune) runAutoTune("Auto-tuned from your photos. Press Save product to keep it.");
  }, [p?.id]);

  useEffect(() => {
    if (id) api(`/admin/products/${id}`).then((x) => setP({ ...x, comparePrice: x.comparePrice ?? "" })).catch((e) => setError(e.message));
  }, [id]);
  if (!p) return error ? <div className="err">{error}</div> : <div className="spinner" />;

  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setPhotos = (v) => setP((x) => ({ ...x, photos: typeof v === "function" ? v(x.photos ?? {}) : v }));
  const photos = p.photos ?? {};
  const previewPhotos = { ...photos, front: pending.front ?? photos.front, side: pending.side ?? photos.side };
  const hasPhoto3d = !!previewPhotos.front;
  const photoMode = hasPhoto3d && use3d === "photos";
  const tune = photoTune(photos.tune);
  const setModel = (k, v) => setP((x) => ({ ...x, model: { ...x.model, [k]: v } }));
  const setSize = (k, v) => setP((x) => ({ ...x, size: { ...x.size, [k]: v } }));
  const setVar = (i, k, v) => setP((x) => ({ ...x, variants: x.variants.map((y, j) => (j === i ? { ...y, [k]: v } : y)) }));
  const model = { ...p.model, shape: p.shape, material: p.material, rim: p.rim };
  const nm = normalizeModel(model);
  const cur = p.variants[vi] ?? p.variants[0];

  async function save(e) {
    e.preventDefault();
    setError("");
    // once a product uses photos, the whole set is needed so its 3D is accurate
    if (pending.front || photos.front) {
      const missing = missingPhotos(photos, pending, p.size);
      if (missing.length) {
        setError(`The photo set isn't complete. Still needed: ${missing.join(", ")}. Use "Take all photos (guided)" in Photos.`);
        document.querySelector(".photo-set")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    setBusy(true);
    try {
      const uploaded = { ...photos };
      for (const k of ["front", "side", "top"]) if (pending[k]) uploaded[k] = await uploadImage(await canvasToPng(pending[k]));
      const body = { ...p, photos: uploaded, price: Number(p.price), comparePrice: p.comparePrice ? Number(p.comparePrice) : null };
      const saved = id ? await api(`/admin/products/${id}`, { method: "PUT", body }) : await api("/admin/products", { method: "POST", body });
      setPending({});
      notify("Product saved");
      if (!id) nav(`/products/${saved.id}`, { replace: true });
      else setP({ ...saved, comparePrice: saved.comparePrice ?? "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${p.name}"? If it has orders it will be hidden instead.`)) return;
    const r = await api(`/admin/products/${id}`, { method: "DELETE" });
    notify(r.message || "Product deleted");
    nav("/products");
  }

  // Make the drawn design (outline, sizes, rim) match the front photo
  const applyDesign = (cut) => {
    const d = designFromPhoto(cut);
    if (!d) { setDesignMsg("Couldn't find both lenses in the front photo."); return; }
    setP((x) => ({ ...x, model: { ...x.model, ...d.model } }));
    setPhotoColour(d.color);
    setDesignMsg("Drawn design updated from the front photo.");
  };
  // Automatic tuning: everything that can be measured from the photos and the mm sizes (temple length, front
  // thickness, curve, spread, light, finish). Runs by itself when a front / side / top photo is accepted.
  async function runAutoTune(done) {
    const a = accepted.current;
    const ph = photos;
    const front = a.front ?? pending.front ?? ph.front;
    if (!front) return;
    setTuneMsg("Auto-tuning…");
    try {
      const { tune: measured, notes } = await autoPhotoTune({
        front,
        side: a.side ?? ph.side, sideBase: a.sideBase, sideFacing: a.sideFacing ?? ph.sideFacing,
        top: a.top ?? pending.top ?? ph.top,
        frontBackground: a.frontBackground,
      }, { size: p.size, material: p.material });
      setPhotos((x) => ({ ...x, tune: { ...(x.tune ?? {}), ...measured } }));
      setTuneMsg((done ? done + " " : "Auto-tuned: ") + notes.join(", ") + ".");
    } catch (e) {
      setTuneMsg("Auto-tune: " + e.message);
    }
  }
  const onFrontAccepted = (cut, _base, source) => {
    Object.assign(accepted.current, { front: cut, frontBackground: source ? backgroundCheck(source) : null });
    applyDesign(cut);
    runAutoTune();
  };
  const onSideAccepted = (arm, base) => {
    Object.assign(accepted.current, { side: arm, sideBase: base, sideFacing: guessSideFacing(arm) });
    runAutoTune();
  };
  const onTopAccepted = (cut) => { accepted.current.top = cut; runAutoTune(); };
  const autoTune = () => runAutoTune();

  async function designFromSaved() {
    setDesignMsg("");
    try { applyDesign(pending.front ?? await loadImage(photos.front)); } catch (e) { setDesignMsg(e.message); }
  }

  const drawnControls = (
    <>
      <div style={{ height: 56 }}><FrameThumb model={model} color={cur.colorHex} /></div>
      {hasPhoto3d && (
        <div style={{ display: "grid", gap: 6 }}>
          <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={designFromSaved}>Make the drawn design from the front photo</button>
          {nm.outline && <div className="small muted">Using the lens shape measured from your photo.</div>}
          {designMsg && <div className="small">{designMsg}</div>}
          {photoColour && photoColour !== cur.colorHex && (
            <div className="row small" style={{ gap: 8 }}>
              <span className="sw" style={{ background: photoColour, width: 22, height: 22 }} /> Frame colour in the photo
              <button type="button" className="btn sm ghost" onClick={() => setVar(vi, "colorHex", photoColour)}>Use for "{cur.colorName || "this colour"}"</button>
            </div>
          )}
        </div>
      )}
      {[["lensWidth", "Lens width", 0.32, 0.46, 0.005], ["ratio", "Lens height", 0.4, 1.05, 0.01], ["bridge", "Bridge gap", 0.06, 0.2, 0.005], ["rimThickness", "Rim thickness", 0.008, 0.06, 0.001]].map(([k, label, min, max, step]) => (
        <label key={k} className="f"><span>{label}: {Number(nm[k]).toFixed(3)}</span>
          <input type="range" min={min} max={max} step={step} value={nm[k]} onChange={(e) => setModel(k, Number(e.target.value))} style={{ width: "100%" }} />
        </label>
      ))}
      <button type="button" className="btn sm ghost" onClick={() => set("model", nm.tint !== "clear" ? { tint: nm.tint } : {})}>Reset design to shape defaults</button>
    </>
  );

  const autoSku = (i) => {
    const code = (p.name || "NEW").replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase();
    const col = (p.variants[i].colorName || "COL").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
    setVar(i, "sku", `NZ-${code}-${col}${i ? i + 1 : ""}`);
  };

  return (
    <form onSubmit={save}>
      <div className="page-head">
        <div><div className="small muted"><Link to="/products">Products</Link> /</div><h1>{id ? p.name || "Edit product" : "New product"}</h1></div>
        <span className="spacer" />
        {id && <a className="btn ghost" href={(import.meta.env.DEV ? "http://localhost:5180" : "") + `/p/${p.slug}`} target="_blank" rel="noreferrer">View on website ↗</a>}
        {id && <button type="button" className="btn danger" onClick={remove}>Delete</button>}
        <button className="btn alt" disabled={busy}>{busy ? "Saving…" : "Save product"}</button>
      </div>
      {error && <div className="err" style={{ marginBottom: 14 }} role="alert">{error}</div>}

      <div className="grid g21">
        <div className="stack">
          <div className="card stack">
            <h2>Details</h2>
            <div className="grid g2">
              <label className="f"><span>Name</span><input className="input" required value={p.name} onChange={(e) => set("name", e.target.value)} /></label>
              <label className="f"><span>URL slug (optional)</span><input className="input" value={p.slug} onChange={(e) => set("slug", e.target.value)} placeholder="auto from name" /></label>
            </div>
            <div className="grid g3">
              <label className="f"><span>Category</span><select className="input" value={p.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
              <label className="f"><span>For</span><select className="input" value={p.gender} onChange={(e) => set("gender", e.target.value)}>{GENDERS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
              <label className="f"><span>Size label</span><select className="input" value={p.size.label} onChange={(e) => setSize("label", e.target.value)}>{["Narrow", "Medium", "Wide", "Kids"].map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
            <div className="grid g2">
              <label className="f"><span>Price (Rs)</span><input className="input" type="number" min="1" required value={p.price} onChange={(e) => set("price", e.target.value)} /></label>
              <label className="f"><span>Was price (Rs, optional, shows a sale)</span><input className="input" type="number" min="0" value={p.comparePrice} onChange={(e) => set("comparePrice", e.target.value)} /></label>
            </div>
            <label className="f"><span>Description</span><textarea className="input" value={p.description} onChange={(e) => set("description", e.target.value)} /></label>
            <div className="grid g4">
              {[["frameWidth", "Frame width"], ["lensWidth", "Lens width"], ["bridge", "Bridge"], ["temple", "Temple"]].map(([k, label]) => (
                <label key={k} className="f"><span>{label} (mm)</span><input className="input" type="number" value={p.size[k] ?? ""} onChange={(e) => setSize(k, e.target.value)} /></label>
              ))}
            </div>
            <div className="row">
              <label className="check"><input type="checkbox" checked={p.active} onChange={(e) => set("active", e.target.checked)} /> Show on website</label>
              <label className="check"><input type="checkbox" checked={p.featured} onChange={(e) => set("featured", e.target.checked)} /> Featured (bestsellers on home page)</label>
            </div>
          </div>

          <ProductPhotos photos={photos} onChange={setPhotos} pending={pending} onPending={setPending} onFrontAccepted={onFrontAccepted} onSideAccepted={onSideAccepted} onTopAccepted={onTopAccepted} size={p.size} />

          <div className="card flush">
            <div className="row" style={{ padding: "16px 18px 8px" }}>
              <h2 style={{ margin: 0 }}>Colours & stock</h2><span className="spacer" />
              <button type="button" className="btn sm ghost" onClick={() => { set("variants", [...p.variants, { colorName: "", colorHex: "#141018", sku: "", stock: 0, lowStock: 5 }]); setVi(p.variants.length); }}>+ Add colour</button>
            </div>
            <div className="table-scroll">
              <table className="t">
                <thead><tr><th>Colour</th><th>Name</th><th>Paint</th><th>SKU</th><th>Stock</th><th>Alert at</th><th></th></tr></thead>
                <tbody>
                  {p.variants.map((v, i) => (
                    <tr key={i} style={i === vi ? { background: "var(--lilac-2)" } : null} onClick={() => setVi(i)}>
                      <td><span className="sw" style={{ ...swatchStyle(v.colorHex), width: 24, height: 24 }} /></td>
                      <td><input className="input" required value={v.colorName} onChange={(e) => setVar(i, "colorName", e.target.value)} style={{ minWidth: 120 }} list="colour-names" /></td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <select className="input" style={{ width: 110 }} value={["tortoise", "crystal"].includes(v.colorHex) ? v.colorHex : "solid"}
                            onChange={(e) => setVar(i, "colorHex", e.target.value === "solid" ? "#141018" : e.target.value)} aria-label="Paint type">
                            <option value="solid">Solid</option><option value="tortoise">Tortoise</option><option value="crystal">Crystal</option>
                          </select>
                          {!["tortoise", "crystal"].includes(v.colorHex) && <input type="color" value={v.colorHex} onChange={(e) => setVar(i, "colorHex", e.target.value)} aria-label="Colour" style={{ width: 36, height: 34, border: 0, background: "none" }} />}
                        </div>
                      </td>
                      <td><div className="row" style={{ gap: 4 }}><input className="input" required value={v.sku} onChange={(e) => setVar(i, "sku", e.target.value.toUpperCase())} style={{ minWidth: 140 }} /><button type="button" className="btn sm ghost" onClick={() => autoSku(i)} title="Make a SKU">Auto</button></div></td>
                      <td><input className="input" type="number" min="0" value={v.stock} onChange={(e) => setVar(i, "stock", e.target.value)} style={{ width: 80 }} /></td>
                      <td><input className="input" type="number" min="0" value={v.lowStock} onChange={(e) => setVar(i, "lowStock", e.target.value)} style={{ width: 70 }} /></td>
                      <td>{p.variants.length > 1 && <button type="button" className="btn sm danger" onClick={(e) => { e.stopPropagation(); set("variants", p.variants.filter((_, j) => j !== i)); setVi(0); }} aria-label="Remove colour">✕</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <datalist id="colour-names">{PRESET_COLOURS.map(([n]) => <option key={n} value={n} />)}</datalist>
            </div>
            <p className="small muted" style={{ padding: "0 18px 14px", margin: 0 }}>Stock changes made here are saved in the stock history. For deliveries, use the Stock page.</p>
          </div>
        </div>

        <div className="stack">
          <div className="card stack">
            <h2>3D frame design</h2>
            {hasPhoto3d && (
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className={"btn sm " + (photoMode ? "" : "ghost")} onClick={() => setUse3d("photos")}>3D from photos</button>
                <button type="button" className={"btn sm " + (photoMode ? "ghost" : "")} onClick={() => setUse3d("drawn")}>Drawn 3D</button>
              </div>
            )}
            <div className="preview3d">
              <Suspense fallback={<div className="spinner" />}>
                <GlassesViewer model={model} color={cur.colorHex} view={view} fold={fold} size={p.size}
                  photos={photoMode ? previewPhotos : undefined} />
              </Suspense>
              <div className="row view-chips">
                {[["front", "Front"], ["angle", "Angle"], ["side", "Side"], ["top", "Top"]].map(([v, label]) => (
                  <button key={v} type="button" className={"btn sm " + (view === v ? "" : "ghost")} onClick={() => setView(v)}>{label}</button>
                ))}
                <span className="spacer" />
                <button type="button" className="btn sm ghost" onClick={() => setFold((f) => (f ? 0 : 1))}>{fold ? "Unfold" : "Fold"}</button>
              </div>
            </div>
            {!hasPhoto3d && <p className="small muted" style={{ margin: 0 }}>Upload a front photo (and a side photo) in Photos to see your real frame here in 3D.</p>}

            <div className="grid g3">
              <label className="f"><span>Shape</span><select className="input" value={p.shape} onChange={(e) => set("shape", e.target.value)}>{Object.entries(SHAPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
              <label className="f"><span>Material</span><select className="input" value={p.material} onChange={(e) => set("material", e.target.value)}>{MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
              <label className="f"><span>Rim</span><select className="input" value={p.rim} onChange={(e) => set("rim", e.target.value)}>{RIMS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
            </div>
            <label className="f"><span>Lens tint</span><select className="input" value={nm.tint} onChange={(e) => setModel("tint", e.target.value)}>{Object.entries(TINTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>

            {photoMode ? (
              <>
                <div className="row"><b style={{ flex: 1 }}>Fine-tune the photo 3D</b>
                  <button type="button" className="btn sm" onClick={autoTune}>✨ Auto-tune</button>
                  <button type="button" className="btn sm ghost" onClick={() => { setPhotos((ph) => ({ ...ph, tune: undefined })); setTuneMsg(""); }}>Reset</button>
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  Tuning runs by itself when you add photos: temple length from the mm sizes in Details, front thickness from the
                  side photo, curve and spread from the top photo, light and finish. Press Auto-tune again after changing the mm sizes.
                  The sliders are only for small touch-ups.
                </p>
                {tuneMsg && <div className="small">{tuneMsg}</div>}
                {[...new Set(Object.values(PHOTO_TUNE).map((d) => d.group))].map((group) => (
                  <div key={group} className="tune-group">
                    <button type="button" className="tune-head" aria-expanded={!!openGroups[group]}
                      onClick={() => setOpenGroups((o) => ({ ...o, [group]: !o[group] }))}>
                      <span>{openGroups[group] ? "▾" : "▸"} {group}</span>
                      {Object.entries(PHOTO_TUNE).some(([k, d]) => d.group === group && tune[k] !== d.value) && <span className="small muted">changed</span>}
                    </button>
                    {openGroups[group] && Object.entries(PHOTO_TUNE).filter(([, d]) => d.group === group).map(([k, d]) => (
                      <label key={k} className="f tune-row">
                        <span>{d.label}: <b>{k === "templeLength" && !tune[k] ? "auto (from mm sizes)" : Number(tune[k]).toFixed(d.step < 0.01 ? 3 : d.step < 1 ? 2 : 1)}</b>
                          {tune[k] !== d.value && <button type="button" className="link-btn" onClick={(e) => { e.preventDefault(); setPhotos((ph) => { const t = { ...(ph.tune ?? {}) }; delete t[k]; return { ...ph, tune: t }; }); }}>reset</button>}
                        </span>
                        <input type="range" min={d.min} max={d.max} step={d.step} value={tune[k]} style={{ width: "100%" }}
                          onChange={(e) => setPhotos((ph) => ({ ...ph, tune: { ...(ph.tune ?? {}), [k]: Number(e.target.value) } }))} />
                      </label>
                    ))}
                    {openGroups[group] && group === "AI try-on" && <p className="small muted" style={{ margin: 0 }}>Check these on the website's AI Try-On page with this frame.</p>}
                  </div>
                ))}
                <details>
                  <summary className="small" style={{ cursor: "pointer" }}>Drawn design (only used where there is no photo)</summary>
                  <div className="stack" style={{ marginTop: 10 }}>{drawnControls}</div>
                </details>
              </>
            ) : drawnControls}
          </div>
        </div>
      </div>
    </form>
  );
}
