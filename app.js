"use strict";
const $ = id => document.getElementById(id);
let study, annotator, index = 0, order = [], ties = new Set(), saved = new Map(), dirty = false, dragging;
async function api(path, options) { return window.captionPagesApi(path, options); }
function error(message) { $("error").textContent = message; $("error").hidden = !message; }
function changed() { dirty = true; $("save-state").textContent = "Unsaved changes"; }
function groupsNow() {
  const groups = [];
  order.forEach((id, i) => { if (i && ties.has(id)) groups.at(-1).push(id); else groups.push([id]); });
  return groups;
}
function move(from, to) {
  if (to < 0 || to >= order.length || from === to) return;
  const [id] = order.splice(from, 1); order.splice(to, 0, id);
  ties.clear(); changed(); drawCards();
}
function drawCards() {
  const sample = study.samples[index];
  $("candidates").replaceChildren();
  let rank = 1;
  order.forEach((id, i) => {
    if (!ties.has(id)) rank = i + 1;
    const c = sample.candidates.find(c => c.candidate_id === id);
    const card = document.createElement("li"); card.className = "candidate"; card.draggable = true;
    const badge = document.createElement("span"); badge.className = "rank"; badge.textContent = rank;
    const body = document.createElement("div"), text = document.createElement("p");
    text.textContent = c.text || "[No description generated]";
    const controls = document.createElement("div"); controls.className = "card-controls";
    for (const [label, step] of [["Up", -1], ["Down", 1]]) {
      const button = document.createElement("button"); button.textContent = label;
      button.setAttribute("aria-label", `Move candidate at rank ${i + 1} ${label.toLowerCase()}`);
      button.disabled = i + step < 0 || i + step >= order.length;
      button.onclick = () => move(i, i + step); controls.append(button);
    }
    if (i) {
      const label = document.createElement("label"); label.className = "tie-label";
      const input = document.createElement("input"); input.type = "checkbox"; input.checked = ties.has(id);
      input.onchange = () => { if (input.checked) ties.add(id); else ties.delete(id); changed(); drawCards(); };
      label.append(input, document.createTextNode("Tie with previous")); controls.append(label);
    }
    body.append(text, controls); card.append(badge, body);
    card.ondragstart = e => { dragging = id; e.dataTransfer.setData("text/plain", id); e.dataTransfer.effectAllowed = "move"; card.classList.add("dragging"); };
    card.ondragend = () => { dragging = null; document.querySelectorAll(".candidate").forEach(c => c.classList.remove("dragging", "drop-target")); };
    card.ondragover = e => { e.preventDefault(); card.classList.add("drop-target"); };
    card.ondragleave = () => card.classList.remove("drop-target");
    card.ondrop = e => { e.preventDefault(); const from = order.indexOf(dragging || e.dataTransfer.getData("text/plain")); if (from >= 0) move(from, i); };
    $("candidates").append(card);
  });
}
function show(next) {
  if (dirty && !confirm("Discard unsaved ranking changes?")) return;
  index = next; dirty = false; error("");
  const sample = study.samples[index], existing = saved.get(sample.sample_id);
  order = existing ? existing.groups.flat() : sample.candidates.map(c => c.candidate_id);
  ties = new Set(existing ? existing.groups.flatMap(group => group.slice(1)) : []);
  $("notes").value = existing?.notes || "";
  $("reference-answer").textContent = sample.reference || "No reference answer available.";
  $("sample-title").textContent = `${sample.dataset_name === "ctbench" ? "CT-Bench" : "Omni-CT-Bench"} / Case ${index + 1}`;
  $("reviewer").textContent = `REVIEWER ${annotator}`;
  $("raw").src = "./" + sample.images.raw; $("boxed").src = "./" + sample.images.boxed;
  $("progress").max = study.samples.length; $("progress").value = saved.size;
  $("progress-text").textContent = `${saved.size} / ${study.samples.length} rankings saved`;
  $("save-state").textContent = existing ? "Saved ranking loaded" : "Review all five, then confirm your ranking";
  $("save").textContent = "Save ranking & next";
  $("navigation").replaceChildren();
  study.samples.forEach((s, i) => {
    const button = document.createElement("button"); button.textContent = `${i + 1}${saved.has(s.sample_id) ? " ✓" : ""}`;
    button.className = (saved.has(s.sample_id) ? "done " : "") + (i === index ? "active" : "");
    button.setAttribute("aria-label", `Case ${i + 1}${saved.has(s.sample_id) ? ", saved" : ", not saved"}`);
    button.onclick = () => show(i); $("navigation").append(button);
  });
  drawCards();
}
$("login").onsubmit = async e => {
  e.preventDefault(); annotator = $("annotator").value.trim();
  try {
    const query = "?annotator=" + encodeURIComponent(annotator);
    study = await api("/api/study" + query);
    saved = new Map((await api("/api/rankings" + query)).map(r => [r.sample_id, r]));
    
    $("welcome").hidden = true; $("workspace").hidden = false;
    show(Math.max(0, study.samples.findIndex(s => !saved.has(s.sample_id))));
  } catch (e) { error(e.message); }
};
$("notes").oninput = changed;
$("save").onclick = async () => {
  const payload = {study_id: study.study_id, annotator, sample_id: study.samples[index].sample_id,
    groups: groupsNow(), notes: $("notes").value};
  $("save").disabled = true;
  try {
    await api("/api/rankings", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
    saved.set(payload.sample_id, payload); dirty = false;
    const next = study.samples.findIndex((s, i) => i > index && !saved.has(s.sample_id));
    const first = study.samples.findIndex(s => !saved.has(s.sample_id));
    show(next >= 0 ? next : first >= 0 ? first : index);
    if (saved.size === study.samples.length) $("save-state").textContent = "All rankings saved in this browser. Export JSON and send it to the organizer.";
  } catch (e) { error(e.message); }
  finally { $("save").disabled = false; }
};
$("download").onclick = () => {
  const blob = new Blob([JSON.stringify({study_id: study.study_id, annotator, rankings: [...saved.values()]}, null, 2)], {type:"application/json"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `rankings_${annotator}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("switch").onclick = () => { if (!dirty || confirm("Discard unsaved changes?")) { dirty = false; $("workspace").hidden = true; $("welcome").hidden = false; } };
for (const kind of ["raw", "boxed"]) $(kind + "-button").onclick = () => { $("zoom-image").src = $(kind).src; $("zoom").showModal(); };
$("close-zoom").onclick = () => $("zoom").close();
window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

