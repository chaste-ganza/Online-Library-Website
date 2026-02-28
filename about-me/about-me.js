const API_BASE = "";

const change = document.getElementById("change");

function transitionTo(url) {
  change.style.display = "block";
  change.style.width = "100%";
  setTimeout(() => {
    window.location.href = url;
  }, 600);
}

function dischangeAnimation() {
  setTimeout(() => {
    change.style.width = "0vw";
  }, 1);
}

window.addEventListener("load", () => {
  dischangeAnimation();
  loadAboutContent();
});

document.getElementById("signupButton").addEventListener("click", () => transitionTo("login.html"));
document.getElementById("index").addEventListener("click", () => transitionTo("index.html"));
document.getElementById("library").addEventListener("click", () => transitionTo("library.html"));
document.getElementById("contact").addEventListener("click", () => transitionTo("contact.html"));
document.getElementById("aboutMe").addEventListener("click", () => transitionTo("about-me.html"));
document.getElementById("ctaButton").addEventListener("click", () => transitionTo("library.html"));

async function loadAboutContent() {
  try {
    const res = await fetch(`${API_BASE}/api/content/about`);
    if (!res.ok) {
      throw new Error("Failed to load about content");
    }

    const payload = await res.json();
    const content = payload.content || {};

    setText("aboutHeroTitle", content.heroTitle);
    setText("aboutHeroText", content.heroText);
    setText("aboutWhoTitle", content.whoTitle);
    setText("aboutWhoText", content.whoText);
    setText("aboutMissionTitle", content.missionTitle);
    setText("aboutMissionText", content.missionText);
    setText("aboutOffersTitle", content.offersTitle);
    setText("aboutValuesTitle", content.valuesTitle);
    setText("aboutCreatorTitle", content.creatorTitle);
    setText("aboutCreatorName", content.creatorName);
    setText("aboutCreatorBio", content.creatorBio);
    setText("aboutCtaTitle", content.ctaTitle);
    setText("aboutCtaText", content.ctaText);

    const offers = Array.isArray(content.offers) ? content.offers : [];
    const offersList = document.getElementById("aboutOffersList");
    offersList.innerHTML = "";
    offers.forEach((offer) => {
      const li = document.createElement("li");
      li.textContent = offer;
      offersList.appendChild(li);
    });

    const values = Array.isArray(content.values) ? content.values : [];
    const valuesGrid = document.getElementById("aboutValuesGrid");
    valuesGrid.innerHTML = "";
    values.forEach((entry) => {
      const card = document.createElement("div");
      card.className = "value-card";
      card.innerHTML = `<h3>${escapeHtml(entry.title || "")}</h3><p>${escapeHtml(entry.text || "")}</p>`;
      valuesGrid.appendChild(card);
    });
  } catch (_err) {
    const fallback = "Unable to load content from server.";
    setText("aboutHeroText", fallback);
  }
}

function setText(id, value) {
  if (typeof value !== "string" || !value.trim()) {
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.textContent = value;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
