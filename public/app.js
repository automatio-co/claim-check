const get = (id) => document.getElementById(id);
const form = document.querySelector("form");
const button = form.querySelector("button");
const result = document.querySelector("article");
const STEPS = { research: "The model searches and reads. This takes one to three minutes.", quotes: "Code looks for each quote on its page." };
const STANCE = { supports: "Supports the claim", refutes: "Speaks against the claim", context: "Background" };

function element(tag, text, name) {
  const made = document.createElement(tag);
  made.textContent = text; // text of strangers never becomes HTML
  if (name) made.className = name;
  return made;
}

function show(check) {
  get("verdict").textContent = { supported: "Supported", refuted: "Refuted", "not settled": "Not settled" }[check.verdict];
  get("verdict").dataset.verdict = check.verdict;
  get("summary").textContent = check.summary;
  get("lowered").hidden = !check.lowered;
  get("lowered").textContent = check.lowered ? `The model said "${check.modelVerdict}", but fewer than two sites have a confirmed quote for it.` : "";
  get("sources").replaceChildren(...check.sources.map((source) => {
    const item = element("li", "");
    const link = element("a", source.title);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const state = source.found ? "Quote found on the page" : source.opened ? "Quote not found on the page" : "Page could not be opened again";
    item.append(element("span", `${STANCE[source.stance]} · ${new URL(source.url).hostname.replace(/^www\./, "")}`, "stance"), link, element("blockquote", source.quote), element("span", state, source.found ? "found" : "missing"));
    return item;
  }));
  const confirmed = check.sources.filter((source) => source.found).length;
  get("made").textContent = `${confirmed} of ${check.sources.length} quotes confirmed. Researched by ${check.model}.`;
  result.hidden = false;
}

async function ask(path, options) {
  const response = await fetch(path, options);
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  result.hidden = true;
  try {
    let check = await ask("/checks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claim: form.claim.value }) });
    while (STEPS[check.step]) {
      get("state").textContent = STEPS[check.step];
      await new Promise((done) => setTimeout(done, 2000));
      check = await ask(`/checks/${check.id}`);
    }
    if (check.step === "failed") throw new Error(check.error);
    get("state").textContent = "";
    show(check);
  } catch (error) {
    get("state").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
