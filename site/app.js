
const topicsUrl = "topics.json";
let allArticles = [], topics = [];

const $ = s => document.querySelector(s);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

async function init() {
  try {
    const [a, t] = await Promise.all([
      fetch("articles.json").then(r => r.ok ? r.json() : []),
      fetch(topicsUrl).then(r => {
        if (!r.ok) throw new Error("topics.json introuvable");
        return r.json();
      })
    ]);

    allArticles = a;
    topics = t;
    $("#total").textContent = a.length;
    populate();
    render();
  } catch (e) {
    $("#articles").innerHTML =
      '<div class="empty">La bibliothèque sera disponible après la première exécution du moteur de veille.</div>';
  }
}

function populate() {
  const cats = [...new Set(topics.map(t => t.category))];

  $("#categories").innerHTML =
    '<div class="cat active" data-cat="">Toutes les catégories</div>' +
    cats.map(c =>
      `<div class="cat" data-cat="${esc(c)}">${esc(c)}</div>`
    ).join("");

  cats.forEach(c => $("#category").add(new Option(c, c)));

  [...new Set(allArticles.map(a => a.year).filter(Boolean))]
    .sort((a, b) => b - a)
    .forEach(y => $("#year").add(new Option(y, y)));

  [...new Set(allArticles.flatMap(a => a.sources || [a.source]).filter(Boolean))]
    .sort()
    .forEach(s => $("#source").add(new Option(s, s)));

  document.querySelectorAll(".cat").forEach(el =>
    el.addEventListener("click", () => {
      document.querySelectorAll(".cat").forEach(x => x.classList.remove("active"));
      el.classList.add("active");
      $("#category").value = el.dataset.cat;
      render();
    })
  );
}

function render() {
  const q = $("#search").value.toLowerCase();
  const cat = $("#category").value;
  const year = $("#year").value;
  const source = $("#source").value;

  const filtered = allArticles.filter(a => {
    const text = [
      a.title,
      (a.authors || []).join(" "),
      a.journal,
      a.abstract,
      (a.topic_ids || []).map(id =>
        topics.find(t => t.id === id)?.name
      ).join(" ")
    ].join(" ").toLowerCase();

    const topicCats = (a.topic_ids || []).map(id =>
      topics.find(t => t.id === id)?.category
    );

    return (!q || text.includes(q)) &&
      (!cat || topicCats.includes(cat)) &&
      (!year || String(a.year) === year) &&
      (!source || (a.sources || [a.source]).includes(source));
  });

  $("#count").textContent = `${filtered.length} résultat(s)`;

  $("#articles").innerHTML = filtered.length
    ? filtered.map(a => {
        const names = (a.topic_ids || [])
          .map(id => topics.find(t => t.id === id)?.name)
          .filter(Boolean);

        return `<article class="article">
          <h4>${esc(a.title)}</h4>
          <div class="meta">
            ${esc((a.authors || []).slice(0, 4).join(", "))}
            ${(a.authors || []).length > 4 ? " et al." : ""}
            · ${esc(a.year || "Date inconnue")}
            · ${esc(a.journal || "Revue non renseignée")}
          </div>
          <div class="tags">
            ${names.map(n => `<span class="tag">${esc(n)}</span>`).join("")}
          </div>
          <p class="abstract">
            ${esc((a.abstract || "Résumé non disponible").slice(0, 420))}
            ${(a.abstract || "").length > 420 ? "…" : ""}
          </p>
          <a href="${esc(a.url || "#")}" target="_blank" rel="noopener">
            Consulter la publication ↗
          </a>
        </article>`;
      }).join("")
    : '<div class="empty">Aucun article ne correspond à ces filtres.</div>';
}

["search", "category", "year", "source"].forEach(id =>
  $("#" + id).addEventListener(
    id === "search" ? "input" : "change",
    render
  )
);

init();
