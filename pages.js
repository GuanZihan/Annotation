"use strict";
(() => {
  let data;
  const idPattern = /^[A-Za-z0-9_.-]{1,64}$/;
  const storageKey = (reviewer) => `ct-caption-pages:${data.study_id}:${reviewer}`;
  const object = value => value && typeof value === "object" && !Array.isArray(value);

  function validate(record, reviewer) {
    if (!object(record) || record.study_id !== data.study_id || record.annotator !== reviewer || !idPattern.test(reviewer))
      throw new Error("Study or annotator ID does not match. Log in with the ID used in the file.");
    const sample = data.samples.find(s => s.sample_id === record.sample_id);
    if (!sample) throw new Error("Unknown sample in rankings file.");
    const groups = record.groups;
    if (!Array.isArray(groups) || !groups.length || groups.some(g => !Array.isArray(g) || !g.length))
      throw new Error("Invalid rank groups.");
    const ids = groups.flat(), expected = new Set(sample.candidates.map(c => c.candidate_id));
    if (ids.length !== expected.size || new Set(ids).size !== expected.size || ids.some(id => !expected.has(id)))
      throw new Error("Rank every candidate exactly once.");
    const notes = record.notes ?? "";
    if (typeof notes !== "string" || notes.length > 2000) throw new Error("Invalid notes.");
    if (record.updated_at !== undefined && (typeof record.updated_at !== "string" || !Number.isFinite(Date.parse(record.updated_at))))
      throw new Error("Invalid ranking timestamp.");
    return {study_id: data.study_id, annotator: reviewer, sample_id: sample.sample_id,
      groups, notes, ...(record.updated_at ? {updated_at: record.updated_at} : {})};
  }

  function records(value, reviewer) {
    if (!Array.isArray(value)) throw new Error("Rankings must be a list.");
    const result = value.map(r => validate(r, reviewer));
    if (new Set(result.map(r => r.sample_id)).size !== result.length) throw new Error("Duplicate sample rankings.");
    return result;
  }

  function read(reviewer) {
    const value = localStorage.getItem(storageKey(reviewer));
    return value ? records(JSON.parse(value), reviewer) : [];
  }

  function write(reviewer, rows) {
    try { localStorage.setItem(storageKey(reviewer), JSON.stringify(rows)); }
    catch (_) { throw new Error("Could not save in this browser. Storage may be blocked or full. Keep this page open and export your existing rankings."); }
  }

  function shuffle(items, label) {
    let seed = 2166136261;
    for (const char of label) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      seed += 0x6D2B79F5;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      const j = Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  window.captionPagesApi = async (path, options = {}) => {
    if (!data) {
      const response = await fetch("./study.json", {cache: "no-store"});
      if (!response.ok) throw new Error("Cannot load study.json. Open the hosted site, not a local HTML file.");
      data = await response.json();
    }
    const url = new URL(path, location.origin);
    if (options.method === "POST") {
      const input = JSON.parse(options.body), reviewer = input.annotator;
      const record = {...validate(input, reviewer), updated_at: new Date().toISOString()};
      const rows = read(reviewer).filter(r => r.sample_id !== record.sample_id);
      rows.push(record); write(reviewer, rows);
      return {saved: true, updated_at: record.updated_at};
    }
    const reviewer = url.searchParams.get("annotator");
    if (!idPattern.test(reviewer || "")) throw new Error("Enter a valid anonymous annotator ID.");
    if (url.pathname === "/api/rankings") return read(reviewer);
    if (url.pathname !== "/api/study") throw new Error("Unknown static request.");
    const samples = data.samples.map(s => ({...s,
      candidates: shuffle(s.candidates, `${data.study_id}:${reviewer}:${s.sample_id}`)}));
    return {study_id: data.study_id, samples: shuffle(samples, `${data.study_id}:${reviewer}:order`)};
  };

  document.addEventListener("DOMContentLoaded", () => {
    $("download").onclick = () => {
      try {
        if (dirty) throw new Error("Save the current ranking before exporting, or navigate away and discard its unsaved changes.");
        const rows = read(annotator);
        if (!rows.length) throw new Error("No saved rankings to export yet.");
        if (rows.length < study.samples.length && !confirm(`Only ${rows.length}/${study.samples.length} samples are saved. Download a partial backup?`)) return;
        const payload = {schema_version: 1, study_id: study.study_id, annotator,
          exported_at: new Date().toISOString(), total_samples: study.samples.length, rankings: rows};
        const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
        a.download = `rankings_${study.study_id}_${annotator}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        $("save-state").textContent = "Export requested. Check your Downloads folder and send the JSON file to the organizer.";
        error("");
      } catch (e) { error(e.message); }
    };
    $("import").onclick = () => $("import-file").click();
    $("import-file").onchange = async event => {
      const file = event.target.files[0];
      try {
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) throw new Error("File is too large (maximum 2 MB).");
        if (dirty) throw new Error("Save or discard the current changes before importing.");
        const input = JSON.parse(await file.text());
        if (!object(input) || (input.schema_version !== undefined && input.schema_version !== 1)
            || input.study_id !== study.study_id || input.annotator !== annotator)
          throw new Error("Wrong study, annotator ID, or export version.");
        const incoming = records(input.rankings, annotator);
        if (!incoming.length) throw new Error("No rankings in this file.");
        const merged = new Map(read(annotator).map(r => [r.sample_id, r]));
        const conflicts = incoming.filter(r => merged.has(r.sample_id) &&
          JSON.stringify([r.groups, r.notes]) !== JSON.stringify([merged.get(r.sample_id).groups, merged.get(r.sample_id).notes]));
        if (conflicts.length && !confirm(`Replace ${conflicts.length} existing rankings with the imported versions?`)) return;
        incoming.forEach(r => merged.set(r.sample_id, r));
        write(annotator, [...merged.values()]); saved = merged;
        show(index); $("save-state").textContent = `Imported ${incoming.length} rankings. Saved in this browser.`;
      } catch (e) { error(e.message); }
      finally { event.target.value = ""; }
    };
  });
})();
