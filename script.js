const STAT_KO={hp:"HP",attack:"공격",defense:"방어","special-attack":"특공","special-defense":"특방",speed:"스피드"};
const TYPE_KO={normal:"노말",fire:"불",water:"물",electric:"전기",grass:"풀",ice:"얼음",fighting:"격투",poison:"독",ground:"땅",flying:"비행",psychic:"에스퍼",bug:"벌레",rock:"바위",ghost:"유령",dragon:"드래곤",dark:"악",steel:"강철",fairy:"페어리"};
const TYPE_COLOR={normal:"#A8A77A",fire:"#EE8130",water:"#6390F0",electric:"#F7D02C",grass:"#7AC74C",ice:"#96D9D6",fighting:"#C22E28",poison:"#A33EA1",ground:"#E2BF65",flying:"#A98FF3",psychic:"#F95587",bug:"#A6B91A",rock:"#B6A136",ghost:"#735797",dragon:"#6F35FC",dark:"#705746",steel:"#B7B7CE",fairy:"#D685AD"};

const TOTAL_SPECIES = 1025;
const cache = [];
let filteredList = [], visibleCount = 40;
let compareMode = false, compareSelection = [];

(async () => {
  try {
    const response = await axios.get(`https://pokeapi.co/api/v2/pokemon-species?limit=${TOTAL_SPECIES}`);
    const results = await Promise.all(response.data.results.map(async (sp) => {
      const s = await axios.get(sp.url);
      const koName = s.data.names.find(n => n.language.name === "ko")?.name || s.data.name;
      const forms = await Promise.all(s.data.varieties.map(async (v) => {
        const p = await axios.get(v.pokemon.url);
        let suffix = v.pokemon.name.includes("-mega") ? " (메가진화)" : v.pokemon.name.includes("-gmax") ? " (거다이맥스)" : "";
        if (!v.is_default && !suffix) return null; 
        return {
          id: s.data.id, name: koName + suffix,
          sprite: p.data.sprites.other["official-artwork"].front_default || p.data.sprites.front_default,
          generation: s.data.generation.name, types: p.data.types.map(t => t.type.name),
          stats: p.data.stats, height: p.data.height, weight: p.data.weight,
        };
      }));
      return forms.filter(f => f !== null);
    }));
    results.forEach(f => cache.push(...f));
    document.getElementById("loader").style.display = "none";
    reset();
  } catch (err) { console.error(err); }
})();

function render() {
  const resultDiv = document.getElementById("result");
  resultDiv.innerHTML = "";
  filteredList.slice(0, visibleCount).forEach(p => {
    const isSelected = compareSelection.includes(p);
    const card = document.createElement("div");
    card.className = `card ${isSelected ? 'selected' : ''}`;
    card.style.borderColor = TYPE_COLOR[p.types[0]] + "55";
    
    card.innerHTML = `
      <div class="dexBadge">No.${p.id}</div>
      <div class="check-badge">✓</div>
      <img src="${p.sprite}" loading="lazy" style="width:100%">
      <div class="pokemon-name">${p.name}</div>
      <div>${p.types.map(t => `<span class="badge" style="background:${TYPE_COLOR[t]}">${TYPE_KO[t]}</span>`).join("")}</div>
    `;
    
    card.onclick = () => selectPokemon(p);
    resultDiv.appendChild(card);
  });
}

async function getEvolutionChain(id) {
  try {
    const species = await axios.get(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
    const chainRes = await axios.get(species.data.evolution_chain.url);
    const chain = [];
    async function parse(node) {
      const pRes = await axios.get(`https://pokeapi.co/api/v2/pokemon/${node.species.name}`);
      const sRes = await axios.get(`https://pokeapi.co/api/v2/pokemon-species/${node.species.name}`);
      chain.push({ id: sRes.data.id, name: sRes.data.names.find(n => n.language.name === "ko")?.name, sprite: pRes.data.sprites.other["official-artwork"].front_default });
      for(let next of node.evolves_to) await parse(next);
    }
    await parse(chainRes.data.chain);
    return chain;
  } catch(e) { return []; }
}

async function calcRelation(types) {
  const result = {};
  for (const tName of types) {
    const { data } = await axios.get(`https://pokeapi.co/api/v2/type/${tName}`);
    data.damage_relations.double_damage_from.forEach(x => result[x.name] = (result[x.name] || 1) * 2);
    data.damage_relations.half_damage_from.forEach(x => result[x.name] = (result[x.name] || 1) * 0.5);
    data.damage_relations.no_damage_from.forEach(x => result[x.name] = 0);
  }
  return result;
}

async function openModal() {
  const area = document.getElementById("compareArea");
  const modal = document.getElementById("pokemonModal");
  document.getElementById("overlay").classList.add("show");
  
  const isComparingTwo = (compareMode && compareSelection.length === 2);
  document.getElementById("prevBtn").style.display = isComparingTwo ? 'none' : 'flex';
  document.getElementById("nextBtn").style.display = isComparingTwo ? 'none' : 'flex';
  
  if (compareSelection.length > 0) {
    const primaryType = compareSelection[0].types[0];
    modal.style.borderColor = isComparingTwo ? "var(--accent)" : TYPE_COLOR[primaryType];
  }

  area.innerHTML = "<div style='padding:40px;'>✨ 포켓몬 데이터를 로드하고 있습니다...</div>";
  
  let cardsHtml = "";
  for (const p of compareSelection) {
    const [rel, evoChain] = await Promise.all([calcRelation(p.types), getEvolutionChain(p.id)]);
    const weak = [], resist = [];
    Object.entries(rel).forEach(([t, v]) => { if (v >= 2) weak.push(t); else if (v > 0 && v < 1) resist.push(t); });

    cardsHtml += `
      <div class="compare-card">
        <div class="modal-title-wrap">
          <h2 style="margin:0; font-size:1.8rem;">${p.name}</h2>
          <div style="display:flex;">
             ${p.types.map(t => `<span class="badge" style="background:${TYPE_COLOR[t]}">${TYPE_KO[t]}</span>`).join("")}
          </div>
        </div>
        <img src="${p.sprite}" width="200">
        <div style="font-size:14px; color:#64748b; margin-bottom:15px;">신장: ${(p.height/10).toFixed(1)}m | 무게: ${(p.weight/10).toFixed(1)}kg</div>
        <div class="stats">
          ${p.stats.map(s => `
            <div class="stat">
              <div class="stat-info"><span>${STAT_KO[s.stat.name]}</span><span>${s.base_stat}</span></div>
              <div class="bar"><span style="width:${Math.min(s.base_stat/2, 100)}%; background:linear-gradient(90deg, ${TYPE_COLOR[p.types[0]]}, #60a5fa)"></span></div>
            </div>`).join("")}
        </div>
        <div style="margin-top:25px; text-align:left;">
          <div style="margin-bottom:10px;"><b>약점</b> ${weak.map(t => `<span class="badge" style="background:${TYPE_COLOR[t]}">${TYPE_KO[t]}</span>`).join("") || "없음"}</div>
          <div><b>저항</b> ${resist.map(t => `<span class="badge" style="background:${TYPE_COLOR[t]}">${TYPE_KO[t]}</span>`).join("") || "없음"}</div>
        </div>
        <div class="evolution">
          <small style="color:#94a3b8; font-weight:bold;">진화 과정</small>
          <div class="evo-list">
            ${evoChain.map((e, idx) => `
              ${idx > 0 ? '<span class="evo-arrow">→</span>' : ''}
              <div class="evo-card ${e.id === p.id ? 'current' : ''}" onclick="moveToPokemon(${e.id})">
                <img src="${e.sprite}" style="width:100%">
                <div style="font-size:10px; font-weight:bold; margin-top:5px;">${e.name}</div>
              </div>`).join("")}
          </div>
        </div>
      </div>`;
  }
  area.innerHTML = cardsHtml;
}

function navPokemon(dir) {
  if (compareSelection.length === 0) return;
  let nextId = compareSelection[0].id + dir;
  if (nextId < 1) nextId = TOTAL_SPECIES;
  if (nextId > TOTAL_SPECIES) nextId = 1;
  const nextPoke = cache.find(p => p.id === nextId);
  if (nextPoke) { compareSelection = [nextPoke]; openModal(); }
}

function selectPokemon(p) {
  if (compareMode) {
    if (compareSelection.includes(p)) {
      compareSelection = compareSelection.filter(x => x !== p);
    } else if (compareSelection.length < 2) {
      compareSelection.push(p);
      if (compareSelection.length === 2) openModal();
    }
  } else {
    compareSelection = [p];
    openModal();
  }
  render();
}

function moveToPokemon(id) { const found = cache.find(p => p.id === id); if (found) { compareSelection = [found]; openModal(); } }
function closeModal() { document.getElementById("overlay").classList.remove("show"); if (!compareMode) compareSelection = []; render(); }
function search() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const gen = document.getElementById("genSelect").value;
  filteredList = cache.filter(p => (!gen || p.generation === gen) && (!q || p.name.includes(q) || p.types.some(t => TYPE_KO[t].includes(q))));
  visibleCount = 40; render();
}
function reset() {
  document.getElementById("searchInput").value = ""; document.getElementById("genSelect").value = "";
  filteredList = [...cache]; compareMode = false; compareSelection = [];
  document.getElementById("compareBtn").innerText = "비교모드ON"; render();
}

document.getElementById("compareBtn").onclick = function() {
  compareMode = !compareMode;
  compareSelection = []; 
  if (compareMode) {
    this.innerText = "비교모드OFF";
    alert("✅ 비교 모드가 활성화되었습니다!\n 첫번째 포켓몬 선택 후, 두번째 포켓몬 선택시 자동으로 비교합니다..");
  } else {
    this.innerText = "비교모드ON";
    alert("✅ 일반 모드로 전환되었습니다.");
  }
  render();
};

document.getElementById("searchBtn").onclick = search;
document.getElementById("resetBtn").onclick = reset;

window.addEventListener("scroll", () => {
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 400) {
    if (visibleCount < filteredList.length) { visibleCount += 24; render(); }
  }
});