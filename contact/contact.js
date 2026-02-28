const API_BASE = "";

const change = document.getElementById("change");

function transitionTo(url) {
  change.style.display = "block";
  change.style.width = "100%";
  setTimeout(() => {
    window.location.href = url;
  }, 1000);
}

function dischangeAnimation() {
  setTimeout(() => {
    change.style.width = "0vw";
  }, 1);
}

window.addEventListener("load", () => {
  dischangeAnimation();
  loadContactContent();
});

document.getElementById("signupButton").addEventListener("click", () => transitionTo("login.html"));
document.getElementById("index").addEventListener("click", () => transitionTo("index.html"));
document.getElementById("library").addEventListener("click", () => transitionTo("library.html"));
document.getElementById("contact").addEventListener("click", () => transitionTo("contact.html"));
document.getElementById("aboutMe").addEventListener("click", () => transitionTo("about-me.html"));

async function loadContactContent() {
  try {
    const res = await fetch(`${API_BASE}/api/content/contact`);
    if (!res.ok) {
      throw new Error("Failed to load contact content");
    }

    const payload = await res.json();
    const content = payload.content || {};

    setText("contactHeroTitle", content.heroTitle);
    setText("contactHeroSubtitle", content.heroSubtitle);
    setText("contactInfoTitle", content.infoTitle);
    setText("contactEmail", content.email);
    setText("contactPhone", content.phone);
    setText("contactLocation", content.location);
    setText("contactNotice", content.notice);
    setText("contactFooterText", content.footer);
  } catch (_err) {
    setText("contactHeroSubtitle", "Unable to load content from server.");
  }
}

function setText(id, value) {
  if (typeof value !== "string" || !value.trim()) {
    return;
  }
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }
}
